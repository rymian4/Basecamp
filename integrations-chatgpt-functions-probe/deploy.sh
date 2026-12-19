#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
REGION=us-central1
SA=basecamp-chatgpt-probe@basecamp-app-beta.iam.gserviceaccount.com
npm ci --ignore-scripts --no-audit --no-fund
npm test
gcloud iam service-accounts describe "$SA" --project="$PROJECT" >/dev/null
ROLES=$(gcloud projects get-iam-policy "$PROJECT" --flatten="bindings[].members" --filter="bindings.members:serviceAccount:$SA" --format="value(bindings.role)")
if [[ -n "$ROLES" ]]; then
  echo "Unexpected project roles on probe service account; aborting." >&2
  exit 1
fi
cd ..
npx -y firebase-tools@latest deploy --project="$PROJECT" --config firebase.chatgpt-probe.json --only functions:basecamp-chatgpt-functions-probe:basecampChatGPTProbe --non-interactive
cd integrations-chatgpt-functions-probe
URL="https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampChatGPTProbe"
# Wait briefly for the new gateway URL to become reachable. No retries on
# invalid tool calls; only a bounded health check.
for i in {1..12}; do
  if curl --fail --silent --max-time 8 "$URL/healthz" >/dev/null; then break; fi
  sleep 5
done
npm run smoke -- "$URL/mcp"
echo "CHATGPT MCP URL: $URL/mcp"
