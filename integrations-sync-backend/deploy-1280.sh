#!/usr/bin/env bash
# Only the two named Alpha functions. No calendar event is created or read by deployment.
set -euo pipefail
set +x
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
REGION=us-central1
NUMBER=252782198398
SA=basecamp-assistant-link@$PROJECT.iam.gserviceaccount.com
[[ "${BASECAMP_ENABLE_CONFIRMED_CALENDAR_WRITES:-}" == 1 ]] || { echo "Explicit opt-in: BASECAMP_ENABLE_CONFIRMED_CALENDAR_WRITES=1 (confirmed actions on one chosen Apple calendar)."; exit 1; }
[[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" == "$NUMBER" ]]
OWNER=$(gcloud functions describe importDailyWorkout --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.FITNESS_USER_ID)')
CURRENT=$(gcloud functions describe basecampAppleCalendarSync --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.BASECAMP_CALENDAR_SYNC_OWNER_UID)')
[[ "$OWNER" =~ ^[-A-Za-z0-9_]{1,128}$ && "$CURRENT" == "$OWNER" ]]
[[ "$(gcloud functions describe basecampAppleCalendarSync --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.serviceAccountEmail)')" == "basecamp-calendar-sync@$PROJECT.iam.gserviceaccount.com" ]]
umask 077
printf 'BASECAMP_CALENDAR_SYNC_OWNER_UID=%s\n' "$OWNER" > ".env.$PROJECT"
unset OWNER CURRENT
npm ci --ignore-scripts --no-fund --no-audit
npm test
cd ..
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.calendar-sync.json --only functions:basecamp-calendar-sync:basecampAppleCalendarSync,functions:basecamp-calendar-sync:basecampAppleCalendarActions --non-interactive
SERVICE=$(gcloud functions describe basecampAppleCalendarActions --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.service)')
[[ "$SERVICE" == "projects/$PROJECT/locations/$REGION/services/basecampapplecalendaractions" ]]
gcloud run services add-iam-policy-binding "${SERVICE##*/}" --region="$REGION" --project="$PROJECT" --member="serviceAccount:$SA" --role=roles/run.invoker --quiet >/dev/null
gcloud run services get-iam-policy "${SERVICE##*/}" --region="$REGION" --project="$PROJECT" --format=json | jq -e --arg member "serviceAccount:$SA" '[.bindings[]? | select(.role=="roles/run.invoker") | .members[]] | index($member)!=null and index("allUsers")==null and index("allAuthenticatedUsers")==null' >/dev/null
echo "Private Calendar bridge deployed. Only the existing assistant runtime is explicitly authorized; Apple credentials remain in the calendar service."
echo "No user calendar permissions enabled. Enable them separately in Basecamp after deployment."
