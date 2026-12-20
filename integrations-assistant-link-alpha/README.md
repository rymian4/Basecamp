# Alpha 12.4.4 — connected assistant management

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades the isolated 12.4.3 function, management/consent page, static OAuth
issuer and Integrations Alpha settings entry. Production 6.1.15 and synthetic
demo endpoints are untouched. Existing 12.4.3 links remain valid (consent version 3).

## Permissions and scope
- PKCE OAuth consent under `basecamp:read` (consent version 3) is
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

## Connection management
- Open the Integrations Alpha planner, then **Settings → Integrations → Connected assistants** (also available in the Connections · Alpha sheet). The trusted settings document opens at top level; its return link reopens the connection sheet. The isolated sample planner does not receive real user IDs, auth state or records.
- Verify the existing Basecamp owner via Google sign-in. View provider status, allowed categories and expiration. Edit one provider’s categories with explicit approval; at least one module is required or disconnect instead.
- Authenticated browser-only `/link/permissions` checks the owner, consent version and opaque permission revision, then uses optimistic compare-and-swap on the existing isolated grant record. Refresh rotations preserve permission revisions; concurrent edits, disconnects and reauthorizations cannot silently overwrite reviewed grants. The live grant is consulted before and after reads. No MCP write or planner-data mutation is exposed. No new IAM.
- Existing OAuth categories may be changed without re-registering or reauthorizing the provider. Expiry does not extend. Old data already returned to assistants is not deleted. No new data fields or consent-version bump in this release.
- Disconnected providers can be connected from the assistant with the copyable existing MCP URL. No simulated account linkage.

## Deployment and live verification
```sh
bash integrations-assistant-link-alpha/deploy.sh
```
The script verifies existing native standard default DB, the pinned original
owner UID across five personal sync jobs, IAM roles/conditions, then deploys only
the isolated function and site. It tests public discovery and both registration
and consent redirects with no personal data retrieved.

Existing 12.4.3 OAuth + DCR connections should remain connected. First view both
connections in Integrations Alpha settings, then edit one provider to Fitness
only and check that requesting Life fails. Restore desired categories and
verify the other provider remains unchanged. Reconnect only if expired or
disconnected. Use "Check my secure Basecamp connection",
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
