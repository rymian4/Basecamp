# Alpha 12.5.0 — confirmed Life actions

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades the isolated 12.4.4 function, management/consent page, static OAuth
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
  No list/query, document creation or deletion permission, and no planner security-rules changes. The separately authorized update role below is the only new permission.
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
- Existing GCS bucket contains auth grant/code metadata, short-lived action review hashes and rate-limit counters, never raw planner records, raw task titles or raw tokens. Dedicated service account retains narrow Firebase Auth
  lookup, isolated Storage object access, isolated signing secret access.

## Connection management
- Open the Integrations Alpha planner, then **Settings → Integrations → Connected assistants** (also available in the Connections · Alpha sheet). The trusted settings document opens at top level; its return link reopens the connection sheet. The isolated sample planner does not receive real user IDs, auth state or records.
- Verify the existing Basecamp owner via Google sign-in. View provider status, allowed categories and expiration. Edit one provider’s categories with explicit approval; at least one module is required or disconnect instead.
- Authenticated browser-only `/link/permissions` checks the owner, consent version and opaque permission revision, then uses optimistic compare-and-swap on the existing isolated grant record. Refresh rotations preserve permission revisions; concurrent edits, disconnects and reauthorizations cannot silently overwrite reviewed grants. The live grant is consulted before and after reads. The permission editor can toggle confirmed Life actions only after separately authorizing the new write scope.
- Existing OAuth categories may be changed without re-registering or reauthorizing the provider. Expiry does not extend. Old data already returned to assistants is not deleted. Read consent remains at version 3; write consent is separate and defaults off.
- Disconnected providers can be connected from the assistant with the copyable existing MCP URL. No simulated account linkage.

## Confirmed actions (owner-only)
- New OAuth scope `basecamp:write:life` requires separate explicit opt-in and
  Life read permission, independently for ChatGPT and Claude. Older read grants never gain write access.
  Recreate/reconnect the provider if its existing registration requests only the read scope.
  Removing Life or toggling off actions invalidates outstanding reviews; restoring Life does not enable writes.
- Available tools: `basecamp_preview_action` and `basecamp_confirm_action`. Only add a one-time dated
  To-Do (today–90 days ahead), complete a unique existing dated To-Do due today or before,
  or mark one unique pending built-in habit due today as done. No recurring task updates,
  bulk changes, custom lists, deletes, corrections, workout/nutrition/wellness writes, or arbitrary fields.
- Preview writes no planner data. The assistant must display the exact title, action and date and
  wait for the user's separate affirmative reply. The commit tool requires literal confirmation
  and the unchanged command, bound to the verified owner, provider, grant revision, intended target,
  owner-local date and a one-time five-minute review. The backend cannot independently establish
  that a human sent the chat reply; provider tool confirmation and assistant behavior are separate.
  This is not equivalent to an independently signed Basecamp approval.
- The assistant service account receives a separate custom role containing exactly
  `datastore.entities.update`, scoped by IAM condition to the shared default database.
  IAM cannot constrain the grant to a single document inside that database. Code pins the exact
  owner document and hardcoded native leaf masks, includes an update-time precondition, checks
  scope and permission revision again immediately before the only PATCH, and uses a CAS claim
  to prevent replays. A write already in flight can complete if permission is revoked concurrently.
  No list/query, create, delete, batch, broad datastore role or rule changes.
- Reviews expire in five minutes (GCS lifecycle cleanup); 40 previews and 20 commits per provider/day,
  five of each per minute, with no automatic retry when a response is ambiguous. Check Basecamp
  before trying again. Planner text is untrusted data. No raw content is logged or stored in reviews.

## Deployment and live verification
```sh
BASECAMP_ENABLE_CONFIRMED_WRITES=1 bash integrations-assistant-link-alpha/deploy.sh
```
The script verifies existing native standard default DB, the pinned original
owner UID across five personal sync jobs, IAM roles/conditions, then deploys only
the isolated function and site. It tests public discovery and both registration
and consent redirects with no personal data retrieved.

Existing 12.4.3/12.4.4 OAuth + DCR connections remain read-only. First view both
connections in Integrations Alpha settings, then edit one provider to Fitness
only and check that requesting Life fails. Restore desired categories and
verify the other provider remains unchanged. Reconnect only if expired or
disconnected. Use "Check my secure Basecamp connection",
"Read my Basecamp workout for today including recorded actuals", and
"Summarize my Basecamp wellness over the last seven days". Compare results
against the app. Refresh the connector tool list or use a new chat if needed.
Only fixture data is used by automated tests.
After reconnecting with write scope and opting in, first ask to preview adding a uniquely named
disposable to-do for today, decline and verify nothing was added. Then request the same preview
and explicitly confirm; verify it appears in Basecamp. Ask to complete that exact to-do, explicitly
confirm, and verify completion. Test a due habit only if it was actually performed. Disable action
permission in settings and verify further writes fail; the other provider's permissions do not change.
Repeat with the other assistant. No live records are changed by deployment or smoke tests.
Disconnect one in the management page and verify the other remains connected.
Only signed-in owner, no other users yet.

## Rollback
First disable action permission for both providers, then remove the new role binding
`basecampAssistantPlannerUpdate` (condition `BasecampAssistantWriteDefaultDatabase`)
from the dedicated service account to disable writes. Remove the role binding `basecampAssistantPlannerGet` (condition
`BasecampAssistantDefaultDatabase`) from the dedicated service account to
disable live reads. Do not remove the existing identity role or any production
role. Redeploy the prior authentication-only alpha if needed.
