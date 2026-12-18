#!/usr/bin/env bash
# Run only from the repo checkout in the authenticated owner's Cloud Shell.
# Creates a separate least-privilege identity and two secret resources in the
# existing beta project, and deploys only the catalog callable.
set -euo pipefail
set +x
cd "$(dirname "$0")/.."
PROJECT=basecamp-app-beta
SA_NAME=basecamp-kroger-catalog
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
OWNER_UID="$(gcloud functions describe importDailyWorkout --gen2 --region=us-central1 --project="$PROJECT" --format='value(serviceConfig.environmentVariables.FITNESS_USER_ID)')"
[[ "$OWNER_UID" =~ ^[A-Za-z0-9_-]{1,128}$ ]] || { echo "Could not verify the configured Basecamp owner."; exit 1; }
# Existing calendar owner must be the same as the existing personal sync owner.
CAL_UID="$(gcloud functions describe basecampAppleCalendarProbe --gen2 --region=us-central1 --project="$PROJECT" --format='value(serviceConfig.environmentVariables.BASECAMP_CALENDAR_TESTER_UID)')"
[[ "$CAL_UID" == "$OWNER_UID" ]] || { echo "Existing calendar and personal sync owner configurations differ. Stop for verification."; exit 1; }
npm --prefix integrations-kroger-probe install
npm --prefix integrations-kroger-probe test
node --test review/test-kroger-catalog-ui.cjs
gcloud services enable secretmanager.googleapis.com --project="$PROJECT"
if ! gcloud iam service-accounts describe "$SA" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_NAME" --display-name="Basecamp owner-only Kroger catalog" --project="$PROJECT"
fi
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/firebaseauth.viewer --condition=None --quiet >/dev/null
for NAME in BASECAMP_KROGER_CLIENT_ID BASECAMP_KROGER_CLIENT_SECRET; do
  if ! gcloud secrets describe "$NAME" --project="$PROJECT" >/dev/null 2>&1; then
    read -rs -p "Enter $NAME (hidden): " VALUE; echo
    [[ -n "$VALUE" ]] || { echo "Credential required."; exit 1; }
    printf '%s' "$VALUE" | gcloud secrets create "$NAME" --project="$PROJECT" --replication-policy=automatic --data-file=-
    unset VALUE
  else
    echo "$NAME already exists; reusing existing secret without rotation."
  fi
  gcloud secrets add-iam-policy-binding "$NAME" --project="$PROJECT" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --condition=None --quiet >/dev/null
done
umask 077
printf 'BASECAMP_KROGER_TESTER_UID=%s\n' "$OWNER_UID" > integrations-kroger-probe/.env.basecamp-app-beta
npx -y firebase-tools@latest deploy --project "$PROJECT" --config firebase.kroger-catalog.json --only functions:basecamp-kroger-catalog:basecampKrogerCatalog
