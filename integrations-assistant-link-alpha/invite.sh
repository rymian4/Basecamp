#!/usr/bin/env bash
# Operator-only enrollment. No public invitation endpoint or automatic beta enablement.
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
NUMBER=252782198398
BUCKET=basecamp-assistant-link-252782198398
REGION=us-central1
ACTION="${1:-}"
[[ "$ACTION" == invite || "$ACTION" == revoke || "$ACTION" == revoke-uid ]] || { echo "Usage: bash integrations-assistant-link-alpha/invite.sh invite|revoke|revoke-uid" >&2; exit 1; }
[[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" == "$NUMBER" ]]
curl -fsS --max-time 15 "https://us-central1-$PROJECT.cloudfunctions.net/basecampAssistantLink/healthz" | jq -e '.version=="12.7.3" and .mode=="confirmed-actions-invite-alpha"' >/dev/null
OWNER_UID=$(gcloud functions describe basecampAssistantLink --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.BASECAMP_ASSISTANT_ALPHA_OWNER_UID)')
[[ "$OWNER_UID" =~ ^[-A-Za-z0-9_]{1,128}$ ]]
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
TOKEN=$(gcloud auth print-access-token)
BUCKET_URL="https://storage.googleapis.com/storage/v1/b/$BUCKET"
curl -fsS --max-time 15 -H "Authorization: Bearer $TOKEN" "$BUCKET_URL" | jq -e --arg n "$NUMBER" '(.projectNumber|tostring)==$n and .iamConfiguration.uniformBucketLevelAccess.enabled==true and .iamConfiguration.publicAccessPrevention=="enforced"' >/dev/null
if [[ "$ACTION" == revoke-uid ]]; then
 read -r -p 'Firebase UID to revoke: ' ACCOUNT_UID
else
 read -r -p 'Exact existing Basecamp account email: ' EMAIL
 EMAIL=${EMAIL,,}
 [[ "$EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Invalid email" >&2; exit 1; }
 # Filter the admin response immediately; never store full account metadata.
 ACCOUNT=$(curl -fsS --max-time 15 -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" "https://identitytoolkit.googleapis.com/v1/projects/$PROJECT/accounts:lookup" -d "$(jq -nc --arg email "$EMAIL" '{email:[$email]}')" | jq -ce --arg email "$EMAIL" 'select((.users|length)==1) | .users[0] | select((.email|ascii_downcase)==$email) | {uid:.localId,verified:(.emailVerified==true),active:(.disabled!=true)}')
 ACCOUNT_UID=$(jq -er .uid <<< "$ACCOUNT")
 if [[ "$ACTION" == invite ]]; then
  jq -e '.verified and .active' <<< "$ACCOUNT" >/dev/null || { echo "Account must be verified and active before invitation." >&2; exit 1; }
 fi
fi
[[ "$ACCOUNT_UID" =~ ^[-A-Za-z0-9_]{1,128}$ && "$ACCOUNT_UID" != "$OWNER_UID" ]] || { echo "Invalid or protected owner account." >&2; exit 1; }
OBJECT=$(node --input-type=module -e 'import {inviteKey} from "./identity.mjs";console.log(inviteKey(process.argv[1]))' "$ACCOUNT_UID")
ENCODED=$(jq -rn --arg k "$OBJECT" '$k|@uri')
STATUS=$(curl -sS --max-time 15 -H "Authorization: Bearer $TOKEN" -o "$TMP/meta.json" -w '%{http_code}' "$BUCKET_URL/o/$ENCODED")
case "$STATUS" in
 200) GENERATION=$(jq -er '.generation|select(test("^[0-9]+$"))' "$TMP/meta.json");;
 404) GENERATION=0;;
 *) echo "Invitation state could not be verified (HTTP $STATUS)." >&2; exit 1;;
esac
unset TOKEN
if [[ "$ACTION" == invite ]]; then
 echo "Invite allows this verified account to authorize its own reads and confirmed actions for 30 days. It does not pre-consent to any modules."
 if [[ "$GENERATION" != 0 ]]; then echo "Re-inviting rotates the enrollment and requires reconnecting both assistants."; fi
 read -r -p 'Type INVITE to continue: ' CONFIRM
 [[ "$CONFIRM" == INVITE ]] || { echo 'Cancelled.'; exit 0; }
 ENROLLMENT=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n')
 EXPIRY=$(node -e 'console.log(Date.now()+30*86400000)')
 jq -nc --arg uid "$ACCOUNT_UID" --arg email "$EMAIL" --arg enrollment "$ENROLLMENT" --argjson expiresAt "$EXPIRY" '{version:1,active:true,uid:$uid,email:$email,enrollment:$enrollment,mode:"confirmed",expiresAt:$expiresAt}' > "$TMP/invite.json"
else
 echo "Revoke this account's assistant enrollment. Previously shared conversation data is not deleted. An already in-flight write may finish."
 read -r -p 'Type REVOKE to continue: ' CONFIRM
 [[ "$CONFIRM" == REVOKE ]] || { echo 'Cancelled.'; exit 0; }
 if [[ "$GENERATION" == 0 ]]; then echo 'No invitation exists.'; exit 0; fi
 jq -nc '{version:1,active:false}' > "$TMP/invite.json"
fi
gcloud storage cp "$TMP/invite.json" "gs://$BUCKET/$OBJECT" --project="$PROJECT" --if-generation-match="$GENERATION" --content-type=application/json --cache-control='private, no-store' --quiet >/dev/null 2>&1 || { echo "Invitation change could not be verified. Check state before retrying." >&2; exit 1; }
if [[ "$ACTION" == invite ]]; then
 echo 'Invitation created. Have the tester sign in with that verified Basecamp account; consent is still required in each assistant.'
 echo 'MCP URL: https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp'
else echo 'Invitation revoked; existing tokens will fail on the next authorization check.'
fi
