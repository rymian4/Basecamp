#!/usr/bin/env bash
# Update only existing secure MCP and native Intelligence functions. No IAM,
# secret version, OAuth grant, Hosting, or planner record changes.
set -euo pipefail
set +x
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
REGION=us-central1
SA="basecamp-assistant-link@$PROJECT.iam.gserviceaccount.com"
[[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" == 252782198398 ]]
for FUNCTION in basecampAssistantLink basecampNativeIntelligence; do
  DESC=$(gcloud functions describe "$FUNCTION" --gen2 --region="$REGION" --project="$PROJECT" --format=json)
  [[ "$(jq -r '.state' <<<"$DESC")" == ACTIVE ]]
  [[ "$(jq -r '.serviceConfig.serviceAccountEmail' <<<"$DESC")" == "$SA" ]]
  EMAIL=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL' <<<"$DESC")
  PIN=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_ASSISTANT_ALPHA_OWNER_UID' <<<"$DESC")
  URL=$(jq -r '.serviceConfig.environmentVariables.BASECAMP_CALENDAR_BRIDGE_URL' <<<"$DESC")
  [[ "$EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]
  [[ "$PIN" =~ ^[-A-Za-z0-9_]{1,128}$ ]]
  [[ "$URL" =~ ^https://basecampapplecalendaractions-([a-z0-9-]+-uc\.a|252782198398\.us-central1)\.run\.app$ ]]
  if [[ "$FUNCTION" == basecampAssistantLink ]]; then
    OWNER="$EMAIL"; UID_PIN="$PIN"; BRIDGE="$URL"
    jq -e '.serviceConfig.secretEnvironmentVariables | any(.key=="BASECAMP_ASSISTANT_LINK_KEY")' <<<"$DESC" >/dev/null
  else
    [[ "$OWNER" == "$EMAIL" && "$UID_PIN" == "$PIN" && "$BRIDGE" == "$URL" ]]
    jq -e '.serviceConfig.secretEnvironmentVariables | any(.key=="OPENAI_API_KEY")' <<<"$DESC" >/dev/null
  fi
done
[[ "$BRIDGE" == "$(gcloud functions describe basecampAppleCalendarActions --gen2 --region="$REGION" --project="$PROJECT" --format='value(serviceConfig.uri)')" ]]
umask 077
printf 'BASECAMP_ASSISTANT_ALPHA_OWNER_EMAIL=%s\nBASECAMP_ASSISTANT_ALPHA_OWNER_UID=%s\nBASECAMP_CALENDAR_BRIDGE_URL=%s\n' "$OWNER" "$UID_PIN" "$BRIDGE" > ".env.$PROJECT"
unset DESC EMAIL PIN URL OWNER UID_PIN BRIDGE
npm ci --ignore-scripts --no-audit --no-fund
npm test
cd ..
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.assistant-link-alpha.json --only functions:basecamp-assistant-link-alpha:basecampAssistantLink,functions:basecamp-assistant-link-alpha:basecampNativeIntelligence --non-interactive
node integrations-assistant-link-alpha/smoke.mjs
NATIVE="https://us-central1-$PROJECT.cloudfunctions.net/basecampNativeIntelligence"
curl -fsS --max-time 10 "$NATIVE/healthz" | jq -e '.version=="6.2.0" and .confirmedWrites==true'
STATUS=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'Origin: https://rymian4.github.io' -H 'Content-Type: application/json' -d '{}' "$NATIVE/session")
[[ "$STATUS" == 401 ]]
echo 'Secure assistant 12.8.2 and native workout-order changes deployed. No planner records or grants changed.'
