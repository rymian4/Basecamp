# Alpha 12.4.3 — richer live read-only owner integration

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades only the isolated 12.4.2 function, management/consent page, and static
OAuth issuer. Production 6.1.15, native planner and demo endpoints are untouched.

## Permissions and scope
- Fresh PKCE OAuth consent under `basecamp:read` (consent version 3) is
  mandatory. Version 2 grants, codes and pending authorizations cannot acquire
  expanded read access. Existing registered `basecamp:read` client IDs remain
  valid; reconnect each provider and select categories again. Old
  `basecamp:link` clients remain unsupported.
- Scope is limited to the verified original owner email **and** Firebase UID
  pinned from the existing personal-sync jobs. No per-request account ID or path.
- User approved live reads. The dedicated custom role contains exactly
  `datastore.entities.get` conditional on the default database. IAM does **not**
  enforce row-level ownership inside that database; the service account could
  technically get other documents if their paths were known. Application guards
  allow only the one pinned owner planner document, and mask selection is hardcoded.
  No list/query or write permission, no planner security-rules changes.
- Read returns a single detailed day or inclusive range of up to seven days
  (America/Denver owner time, 90 days back through 7 days ahead). Range requests
  use one masked document GET and return daily summaries and recorded-only
  aggregates; optional exact exercise name returns checked set history. No raw document, record identifiers, preferences,
  profile, free-form notes or body measurements; no planner data stored or logged.
- Life: dated one-off tasks, open/overdue counts for today, scheduled recurring
  occurrences (not a next-outstanding calculation), habits, actual outcomes and
  current habit target. Historical overdue state is not reconstructed.
- Fitness: saved workout titles, section, exercises, planned and checked counts,
  skipped/finished/rest state; ambiguous untouched placeholder marked unverified.
  Recorded numeric actuals from checked sets only (canonical lb, reps, seconds,
  miles), bounded per-exercise and per-response; unchecked values, notes and
  inferred actuals excluded. Current weekly and non-archived exercise targets
  returned separately; targets are not actuals.
- Nutrition: meal names/type, planned vs eaten, recorded calories/macros only,
  logged totals and coverage; structured recipe servings, portion and bounded
  ingredients/quantities/units, plus current nutrition targets. No recipe
  instructions or notes. Missing values stay unknown; plans excluded from totals.
- Wellness: selected daily synced numeric metrics and manual sleep duration
  fallback; recorded-only means with days recorded, and current steps, exercise
  and sleep targets. No check-in notes, diagnoses, weight targets or body measurements.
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

Reconnect existing OAuth + DCR connectors (same scope `basecamp:read`). For
each, select only Fitness and check that requesting Life fails; reauthorize
with desired categories. Use "Check my secure Basecamp connection",
"Read my Basecamp workout for today including recorded actuals", and
"Summarize my Basecamp wellness over the last seven days". Compare results
against the app. Refresh the connector tool list or use a new chat if needed.
Only fixture data is used by automated tests.
Disconnect one in the management page and verify the other remains connected.
Only signed-in owner, no other users yet.

## Rollback
Remove the role binding `basecampAssistantPlannerGet` (condition
`BasecampAssistantDefaultDatabase`) from the dedicated service account to
disable live reads. Do not remove the existing identity role or any production
role. Redeploy the prior authentication-only alpha if needed.
