# Alpha 12.4.0 — Firebase HTTPS route fallback

The original Cloud Run probe reached Ready and its startup log confirmed the
synthetic MCP server loaded. Both unauthenticated and authenticated requests to
its default URLs received Google's HTML 404 before reaching the container.
The precise Google edge routing cause is not yet established.

This independent Firebase Functions v2 HTTPS route tests the
`cloudfunctions.net` gateway. The original three tool definitions and fixture
data are byte-identical to the 12.4.0 Cloud Run implementation. The only new
logic adapts the HTTP route and Functions Framework's raw body.
There is no Firebase Admin initialization, Firestore access, personal account
linking, or provider secret. The Firebase SDK has its normal dependencies.
The same dedicated runtime service account is checked for direct project roles.
Public invocation accesses **fictional data only**. Both services scale to zero
and are capped at one instance each; Cloud usage may incur charges.

From the repo's current main branch:
```bash
bash integrations-chatgpt-functions-probe/deploy.sh
```
This installs locked packages, runs tests, deploys precisely one function
using `firebase.chatgpt-probe.json`, then verifies live health/tool discovery
and calls over both supported protocol negotiation modes using the public HTTPS
function URL. No existing Firebase function, hosting, rules, production source,
or Kroger service is intentionally changed. No new account permissions are
granted to the runtime. Deployment requires the existing dedicated service
account created by the Cloud Run probe.

If the new route succeeds, use the printed MCP URL in ChatGPT. Do not advance
to real account data until a live ChatGPT call succeeds. If it fails, report the
status and function logs; do not disable organization policy or expose real data.

After confirming the fallback works, the unused Cloud Run probe can be deleted
independently (not required for the test):
```bash
gcloud run services delete basecamp-chatgpt-probe --project=basecamp-app-beta --region=us-central1
```
Keep the dedicated service account because the Firebase probe uses it.
