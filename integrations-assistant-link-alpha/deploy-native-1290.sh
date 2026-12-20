#!/usr/bin/env bash
set -euo pipefail
set +x
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
REGION=us-central1
SA="basecamp-assistant-link@$PROJECT.iam.gserviceaccount.com"
[[ "${BASECAMP_ENABLE_NATIVE_INTELLIGENCE:-}" == 1 ]] || { echo 'Set BASECAMP_ENABLE_NATIVE_INTELLIGENCE=1 to enable the existing OpenAI secret for the isolated native Intelligence endpoint.' >&2; exit 1; }
[[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" == 252782198398 ]]
npm ci --ignore-scripts --no-audit --no-fund
npm test
# Reuse the deployed secure assistant owner and bridge configuration, not caller values.
DESC=$(gcloud functions describe basecampAssistantLink --gen2 --region="$REGION" --project="$PROJECT" --format=json)
[[ "$(jq -r '.serviceConfig.serviceAccountEmail' <<<"$DESC")" == "$SA" ]]
OWNER=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL' <<<"$DESC")
UID_PIN=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_ASSISTANT_ALPHA_OWNER_UID' <<<"$DESC")
BRIDGE=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_CALENDAR_BRIDGE_URL' <<<"$DESC")
[[ "$OWNER" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]
[[ "$UID_PIN" =~ ^[-A-Za-z0-9_]{1,128}$ ]]
[[ "$UID_PIN" == "$(gcloud functions describe importDailyWorkout --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.environmentVariables.FITNESS_USER_ID)')" ]]
[[ "$BRIDGE" =~ ^https://basecampapplecalendaractions-([a-z0-9-]+-uc\.a|252782198398\.us-central1)\.run\.app$ ]]
[[ "$BRIDGE" == "$(gcloud functions describe basecampAppleCalendarActions --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.uri)')" ]]
umask 077
printf 'BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL=%s\nBASECAMP_ASSISTANT_ALPHA_OWNER_UID=%s\nBASECAMP_CALENDAR_BRIDGE_URL=%s\n' "$OWNER" "$UID_PIN" "$BRIDGE" > ".env.$PROJECT"
unset DESC OWNER UID_PIN BRIDGE
# No new Firestore, IAM project roles or Apple secret access.
gcloud secrets versions describe latest --secret=OPENAI_API_KEY --project="$PROJECT" --format='value(state)' | grep -qx ENABLED
gcloud secrets add-iam-policy-binding OPENAI_API_KEY --project="$PROJECT" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
cd ..
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.assistant-link-alpha.json --only functions:basecamp-assistant-link-alpha:basecampNativeIntelligence --non-interactive
URL="https://us-central1-$PROJECT.cloudfunctions.net/basecampNativeIntelligence"
for i in {1..12}; do
 if curl -fsS --max-time 8 "$URL/healthz" | jq -e '.version=="12.9.3" and .mode=="native-owner-alpha"' >/dev/null; then break; fi
 sleep 5
done
curl -fsS --max-time 10 "$URL/healthz" | jq -e '.version=="12.9.3" and .confirmedWrites==true'
STATUS=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'Origin: https://rymian4.github.io' -H 'Content-Type: application/json' -d '{}' "$URL/session")
[[ "$STATUS" == 401 ]]
echo 'Native Intelligence endpoint deployed; no live data or model calls in smoke test. Existing ChatGPT and Claude connectors unchanged.'
