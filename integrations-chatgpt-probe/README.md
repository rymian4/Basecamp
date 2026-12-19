# Alpha 12.4.0 — Personal ChatGPT MCP connectivity
This is a synthetic, stateless integration probe, not a real connected account. It uses the maintained v2 Model Context Protocol TypeScript server SDK with Streamable HTTP and its legacy stateless compatibility. The server registers exactly three read-only tools and does not depend on Firebase Admin, Firestore, Firebase Auth, OpenAI API keys, calendar credentials, or Kroger credentials.

Tool | Input | Result
---|---|---
`basecamp_demo_connection` | empty strict object | Alpha version, fiction-only scope, no account, no writes
`basecamp_demo_overview` | section: all/life/fitness/nutrition | invented synthetic date and selected section aggregates
`basecamp_demo_tasks` | state: all/open/completed | invented tasks, bounded to three

All results have the fixed fictional date 2030-01-15, explicit synthetic mode, and no account link. Errors and invalid schema values do not cause data access or writes. Health & Wellness is deliberately excluded.

## Local verification
Use Node 22 and the committed dependency lock.
```bash
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm start
# from another shell in this directory:
npm run smoke -- http://127.0.0.1:8080/mcp
```
The smoke test negotiates both protocol generations and verifies actual tool calls. See the official [MCP server guide](https://developers.openai.com/plugins/build/mcp-server), [SDK HTTP guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md), and [ChatGPT plugin connection guide](https://developers.openai.com/plugins/deploy/connect-chatgpt).

## Deploy in Cloud Shell
From the Basecamp repository on the current main branch:
```bash
bash integrations-chatgpt-probe/deploy-probe.sh
```
The script tests the locked project, creates/uses a dedicated no-data-role service account, deploys a separate Cloud Run service in `basecamp-app-beta`/`us-central1`, configures the exact service hostname, grants public **invocation of sample records only**, and smoke-tests the returned endpoint. It does not deploy Firebase rules, production Hosting, Intelligence, or Kroger; it does not use real user identifiers. Public Cloud Run requests can incur infrastructure costs, so the service scales down to zero and is capped at one instance. Cloud Build and Run permissions may be required. The command prints the actual HTTPS MCP URL after a successful smoke test.

If a Cloud Run organization policy blocks public invocation, stop there; do not bypass it. For rollback:
```bash
gcloud run services delete basecamp-chatgpt-probe --region=us-central1 --project=basecamp-app-beta
```
This deletes only the probe service, not Basecamp data or other integrations. The dedicated service account remains. The static Alpha guide stays available.

### Real ChatGPT test
On ChatGPT web, Plugins → + → Add custom MCP server, if your account supports it. Enter the URL from the smoke test, select no authentication **only for this synthetic server**, review and install. Invoke the plugin explicitly, ask for a connection check, full fictional overview, and open sample tasks. Verify 2030-01-15, 2 open tasks, no account link, and writes disabled. Account access and private MCP features vary; public plugin submission is not part of this release.

Do not move to 12.4.1 until at least one live client call has been verified. The next build needs scoped OAuth, real Firebase identity mapping and per-call authorization, token expiry/revocation, narrow field allowlists, and user isolation tests. No health data or mutation tools until their separate consent and policy reviews.
