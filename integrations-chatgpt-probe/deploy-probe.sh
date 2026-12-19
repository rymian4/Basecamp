#!/usr/bin/env bash
# Deploy only this isolated, synthetic, read-only MCP probe.
set -euo pipefail
cd "$(dirname "$0")"
PROJECT=basecamp-app-beta
REGION=us-central1
SERVICE=basecamp-chatgpt-probe
SA_ID=basecamp-chatgpt-probe
SA="$SA_ID@$PROJECT.iam.gserviceaccount.com"
npm ci --ignore-scripts --no-audit --no-fund
npm test
if ! gcloud iam service-accounts describe "$SA" --project="$PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_ID" --project="$PROJECT" --display-name="Basecamp synthetic ChatGPT MCP probe (no data roles)"
fi
# Fail if the dedicated account already has direct project roles. Never grant
# Firestore, Firebase Auth, Secrets, or other project data permissions.
ROLES=$(gcloud projects get-iam-policy "$PROJECT" --flatten="bindings[].members" --filter="bindings.members:serviceAccount:$SA" --format="value(bindings.role)")
if [[ -n "$ROLES" ]]; then
  echo "Unexpected project roles on the probe service account; aborting." >&2
  exit 1
fi
gcloud run deploy "$SERVICE" --source=. --project="$PROJECT" --region="$REGION" \
  --service-account="$SA" --port=8080 --cpu=1 --memory=256Mi --timeout=20s \
  --min-instances=0 --max-instances=1 --concurrency=8 --no-allow-unauthenticated --quiet
URL=$(gcloud run services describe "$SERVICE" --project="$PROJECT" --region="$REGION" --format='value(status.url)')
[[ "$URL" =~ ^https://([a-z0-9][a-z0-9.-]*\.run\.app)$ ]]
HOST="${BASH_REMATCH[1]}"
gcloud run services update "$SERVICE" --project="$PROJECT" --region="$REGION" --update-env-vars="MCP_PUBLIC_HOST=$HOST" --quiet
# Public invocation permits discovery of invented samples only.
gcloud run services add-iam-policy-binding "$SERVICE" --project="$PROJECT" --region="$REGION" --member=allUsers --role=roles/run.invoker --quiet
npm run smoke -- "$URL/mcp"
echo "CHATGPT MCP URL: $URL/mcp"
