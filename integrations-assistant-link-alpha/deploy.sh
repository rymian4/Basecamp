#!/usr/bin/env bash
set -euo pipefail
set +x
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
NUMBER=252782198398
SITE=basecamp-ai-link-252782198398
BUCKET=basecamp-assistant-link-252782198398
SA=basecamp-assistant-link@$PROJECT.iam.gserviceaccount.com
ROLE_ID=basecampAssistantIdentityReader
ROLE=projects/$PROJECT/roles/$ROLE_ID
READ_ROLE_ID=basecampAssistantPlannerGet
READ_ROLE=projects/$PROJECT/roles/$READ_ROLE_ID
READ_CONDITION='resource.name=="projects/basecamp-app-beta/databases/(default)"'
WRITE_ROLE_ID=basecampAssistantPlannerUpdate
WRITE_ROLE=projects/$PROJECT/roles/$WRITE_ROLE_ID
SECRET=BASECAMP_ASSISTANT_LINK_KEY
REGION=us-central1
[[ "${BASECAMP_ENABLE_CONFIRMED_WRITES:-}" == 1 ]] || { echo "Explicit opt-in required: BASECAMP_ENABLE_CONFIRMED_WRITES=1 (Firestore update on shared default database)." >&2; exit 1; }
[[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" == "$NUMBER" ]]
npm ci --ignore-scripts --no-audit --no-fund
npm test
# Reuse the already configured verified owner, without displaying or committing
# their email, and without asking for a user ID.
OWNER=$(gcloud functions describe basecampIntelligenceChat --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.BASECAMP_ALPHA_TESTER_EMAIL)')
[[ "$OWNER" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]
# Pin to the same verified owner used by the private personal-sync jobs.
OWNER_UID=$(gcloud functions describe importDailyWorkout --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.FITNESS_USER_ID)')
[[ "$OWNER_UID" =~ ^[-A-Za-z0-9_]{1,128}$ ]]
for F in syncWorkoutHistory syncHealth syncNutrition syncBasecampProfile; do
  [[ "$(gcloud functions describe "$F" --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.FITNESS_USER_ID)')" == "$OWNER_UID" ]]
done
BRIDGE=$(gcloud functions describe basecampAppleCalendarActions --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.uri)')
[[ "$BRIDGE" =~ ^https://basecampapplecalendaractions-([a-z0-9-]+-uc\.a|252782198398\.us-central1)\.run\.app$ ]] || { echo "Deploy the private calendar bridge first."; exit 1; }
umask 077
printf 'BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL=%s\nBASECAMP_ASSISTANT_ALPHA_OWNER_UID=%s\nBASECAMP_CALENDAR_BRIDGE_URL=%s\n' "$OWNER" "$OWNER_UID" "$BRIDGE" > ".env.$PROJECT"
unset BRIDGE
unset OWNER OWNER_UID
# Existing native (default) database only; do not provision or edit rules.
gcloud firestore databases describe --database='(default)' --project="$PROJECT" --format=json | jq -e '.type=="FIRESTORE_NATIVE" and ((.databaseEdition // "STANDARD")=="STANDARD")' >/dev/null
gcloud services enable firebasehosting.googleapis.com storage.googleapis.com secretmanager.googleapis.com identitytoolkit.googleapis.com --project="$PROJECT"
# All resources are new and separate from the production app. Never modify the
# original probe SA, existing storage buckets, Firestore or existing Hosting.
if ! gcloud iam service-accounts describe "$SA" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create basecamp-assistant-link --display-name="Basecamp assistant authentication alpha" --project="$PROJECT"
fi
gcloud projects get-iam-policy "$PROJECT" --format=json | jq -e --arg member "serviceAccount:$SA" --arg identity "$ROLE" --arg reader "$READ_ROLE" --arg writer "$WRITE_ROLE" --arg expression "$READ_CONDITION" '
  [.bindings[] | select(.members | index($member))] | all(.[]; (.role==$identity and .condition==null) or ((.role==$reader or .role==$writer) and .condition.expression==$expression))
' >/dev/null || { echo "Unexpected direct project roles; aborting." >&2; exit 1; }
if ! gcloud iam roles describe "$ROLE_ID" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam roles create "$ROLE_ID" --project="$PROJECT" --title="Basecamp assistant identity reader" --permissions=firebaseauth.users.get --stage=GA
fi
gcloud iam roles describe "$ROLE_ID" --project="$PROJECT" --format=json | jq -e '.includedPermissions == ["firebaseauth.users.get"] and (.deleted != true)' >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role="$ROLE" --condition=None --quiet >/dev/null
# The user explicitly approved live reads. IAM grants document get on the default
# database (not a document-level ACL). The code pins the exact owner UID and mask.
# Do not add list/query, document creation/deletion, editor or broad datastore permissions.
if ! gcloud iam roles describe "$READ_ROLE_ID" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam roles create "$READ_ROLE_ID" --project="$PROJECT" --title="Basecamp assistant single-document reader" --permissions=datastore.entities.get --stage=GA
fi
gcloud iam roles describe "$READ_ROLE_ID" --project="$PROJECT" --format=json | jq -e '.includedPermissions == ["datastore.entities.get"] and (.deleted != true)' >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role="$READ_ROLE" --condition="expression=$READ_CONDITION,title=BasecampAssistantDefaultDatabase" --quiet >/dev/null
# Explicitly approved update permission. Database-scoped IAM is not a document ACL.
# Keep only the narrow update permission; the function pins owner/path/leaf fields.
if ! gcloud iam roles describe "$WRITE_ROLE_ID" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam roles create "$WRITE_ROLE_ID" --project="$PROJECT" --title="Basecamp assistant confirmed planner update" --permissions=datastore.entities.update --stage=GA
fi
gcloud iam roles describe "$WRITE_ROLE_ID" --project="$PROJECT" --format=json | jq -e '.includedPermissions == ["datastore.entities.update"] and (.deleted != true)' >/dev/null
# Confirm the bucket belongs to this project and is private on every run.
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
TOKEN=$(gcloud auth print-access-token)
BUCKET_URL="https://storage.googleapis.com/storage/v1/b/$BUCKET"
STATUS=$(curl -sS --max-time 20 -o "$TMP/bucket.json" -w '%{http_code}' -H "Authorization: Bearer $TOKEN" "$BUCKET_URL")
if [[ "$STATUS" == 404 ]]; then
  gcloud storage buckets create "gs://$BUCKET" --project="$PROJECT" --location="$REGION" --uniform-bucket-level-access --public-access-prevention
  printf '%s\n' '{"rule":[{"action":{"type":"Delete"},"condition":{"age":1,"matchesPrefix":["code/"]}},{"action":{"type":"Delete"},"condition":{"age":45,"matchesPrefix":["grant/"]}}]}' > "$TMP/lifecycle.json"
  gcloud storage buckets update "gs://$BUCKET" --project="$PROJECT" --lifecycle-file="$TMP/lifecycle.json" --clear-soft-delete
  curl -fsS --max-time 20 -H "Authorization: Bearer $TOKEN" "$BUCKET_URL" > "$TMP/bucket.json"
elif [[ "$STATUS" != 200 ]]; then echo "Unable to verify isolated bucket (HTTP $STATUS)." >&2; exit 1; fi
jq -e --arg number "$NUMBER" '(.projectNumber|tostring)==$number and .iamConfiguration.uniformBucketLevelAccess.enabled==true and .iamConfiguration.publicAccessPrevention=="enforced" and (.lifecycle.rule|length)==2' "$TMP/bucket.json" >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member="serviceAccount:$SA" --role=roles/storage.objectUser --project="$PROJECT" --quiet >/dev/null
# Secret scoped only to the dedicated service account. Never print key bytes.
if ! gcloud secrets describe "$SECRET" --project="$PROJECT" >/dev/null 2>&1; then
  openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n' | gcloud secrets create "$SECRET" --project="$PROJECT" --replication-policy=automatic --data-file=- >/dev/null
fi
gcloud secrets add-iam-policy-binding "$SECRET" --project="$PROJECT" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
cd ..
# Verify or provision a separate Hosting site (not the project's default).
SITE_URL="https://firebasehosting.googleapis.com/v1beta1/projects/$PROJECT/sites/$SITE"
STATUS=$(curl -sS --max-time 20 -o "$TMP/site.json" -w '%{http_code}' -H "Authorization: Bearer $TOKEN" "$SITE_URL")
if [[ "$STATUS" == 404 ]]; then
  npx -y firebase-tools@latest hosting:sites:create "$SITE" --project="$PROJECT" --non-interactive
elif [[ "$STATUS" != 200 ]]; then echo "Unable to verify isolated Hosting site (HTTP $STATUS)." >&2; exit 1; fi
unset TOKEN
# Only the named alpha function and its isolated site.
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.assistant-link-alpha.json --only functions:basecamp-assistant-link-alpha:basecampAssistantLink --non-interactive
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.assistant-link-alpha.json --only hosting --non-interactive
URL="https://us-central1-$PROJECT.cloudfunctions.net/basecampAssistantLink"
for i in {1..12}; do if curl -fsS --max-time 8 "$URL/healthz" | jq -e ' .routing == "direct-functions" ' >/dev/null; then break; fi; sleep 5; done
node integrations-assistant-link-alpha/smoke.mjs
# Grant update only after code and OAuth discovery have deployed and smoke-tested.
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role="$WRITE_ROLE" --condition="expression=$READ_CONDITION,title=BasecampAssistantWriteDefaultDatabase" --quiet >/dev/null
echo "Existing confirmed-action update role verified; no additional permissions or live planner changes."
echo "ALPHA MCP URL: $URL/mcp"
echo "Existing grants remain valid. Recreate both connectors once for the new 12.8 Calendar write scope. No accounts are invited by deploy. Run invite.sh invite for each verified beta tester."
