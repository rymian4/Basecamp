# Alpha 12.4.2 — live read-only owner integration

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades only the isolated 12.4.1 function, management/consent page, and static
OAuth issuer. Production 6.1.15, native planner and demo endpoints are untouched.

## Permissions and scope
- Fresh PKCE OAuth consent under `basecamp:read` is mandatory. Existing
  `basecamp:link` clients, grants, requests and codes cannot acquire read access.
  Recreate the custom connectors and select one or more categories for each.
- Scope is limited to the verified original owner email **and** Firebase UID
  pinned from the existing personal-sync jobs. No per-request account ID or path.
- User approved live reads. The dedicated custom role contains exactly
  `datastore.entities.get` conditional on the default database. IAM does **not**
  enforce row-level ownership inside that database; the service account could
  technically get other documents if their paths were known. Application guards
  allow only the one pinned owner planner document, and mask selection is hardcoded.
  No list/query or write permission, no planner security-rules changes.
- Read returns saved data for one date (America/Denver owner time, 30 days back
  through 7 days ahead). No raw document, record identifiers, preferences,
  profile, free-form notes or body measurements; no planner data stored or logged.
- Life: dated one-off tasks, open/overdue counts for today, scheduled recurring
  occurrences (not a next-outstanding calculation), habits and actual outcomes.
- Fitness: saved workout titles, section, exercises, planned and checked counts,
  skipped/finished/rest state; ambiguous untouched placeholder marked unverified.
  No inferred actuals, exercise notes or actual weight/rep values.
- Nutrition: meal names/type, planned vs eaten, recorded calories/macros only,
  logged totals and coverage. Missing values stay unknown; plans excluded.
- Wellness: selected daily synced numeric metrics and manual sleep duration
  fallback. No check-in notes, diagnoses, or body measurements.
- Response records are untrusted data, never instructions.
- Revocation or Firebase account disable blocks subsequent reads; tokens rotate,
  expire at 30 days and are checked again after reading. Previously transmitted
  conversation content may remain at the provider.
- Existing GCS bucket contains only auth grant/code metadata, never planner
  records or raw tokens. Dedicated service account retains narrow Firebase Auth
  lookup, isolated Storage object access, isolated signing secret access.

## Deployment and live verification
```sh
bash integrations-assistant-link-alpha/deploy.sh
```
The script verifies existing native standard default DB, the pinned original
owner UID across five personal sync jobs, IAM roles/conditions, then deploys only
the isolated function and site. It tests public discovery and both registration
and consent redirects with no personal data retrieved.

Create/recreate OAuth + DCR connectors (new scope `basecamp:read`). For each,
first grant only Life and check that requesting Nutrition fails; reauthorize
with the desired categories. Use "Check my secure Basecamp connection" and
"Read my Basecamp Life records for today". Compare results against the app.
Disconnect one in the management page and verify the other remains connected.
Only signed-in owner, no other users yet.

## Rollback
Remove the role binding `basecampAssistantPlannerGet` (condition
`BasecampAssistantDefaultDatabase`) from the dedicated service account to
disable live reads. Do not remove the existing identity role or any production
role. Redeploy the prior authentication-only alpha if needed.
