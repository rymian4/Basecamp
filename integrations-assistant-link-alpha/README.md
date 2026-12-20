# Alpha 12.5.4 — confirmed Fitness, Nutrition, Life, grocery and combined actions

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades the isolated 12.5.0 function, management/consent page, static OAuth
issuer and Integrations Alpha settings entry. Production 6.1.15 and synthetic
demo endpoints are untouched. Existing 12.5.0 links and permissions remain valid. New permissions default off.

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
  or mark one unique pending built-in habit due today as done. No recurring task updates, bulk changes, custom lists, record deletions, wellness writes, or arbitrary fields. Expanded task management and grocery actions are separately consented below.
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

## Expanded task and grocery permissions (introduced in 12.5.1)
- Existing read and Life write scopes retain their exact 12.5.0 behavior. Within Life write,
  **Allow expanded task management** is a separate explicit opt-in, not enabled by a
  migration. This allows renaming or rescheduling a unique, pending dated native To-Do,
  setting its priority to normal/high, or reopening a unique completed To-Do. Exact
  title and current due date required. Rescheduling may move a pending task to today
  through +90 days, preserves other fields (including time), rejects duplicate targets
  and any completion marker on either date. Reopening removes only that task/date's
  existing completion marker, not the task, notes, or other check-offs.
- **Allow grocery access and confirmed actions** requires the new
  `basecamp:write:groceries` OAuth scope AND explicit Nutrition read selection.
  This is a separate checkbox, independent of Life actions, default off. Recreate
  older assistant connectors if necessary to obtain the new scope, then opt in
  on the Basecamp consent screen. If a prior Life grant already exists, expanded
  tasks can be enabled in its management page without reconnecting.
- The grocery-only tools are `basecamp_read_groceries` (all/open/checked, at most
  120 rows, counts and truncation indicator), `basecamp_grocery_preview_action`
  and `basecamp_grocery_confirm_action`. Operations add one item with optional
  exact quantity text and default Other category, check/uncheck by unique exact name,
  or update quantity. No retailer catalog, purchases, item deletion, bulk action,
  auto-generated groceries, or guessed quantity. Grocery list names, exact quantities,
  categories and checked states are returned; never raw data or record IDs.
- Native groceries are a Firestore array, so the narrow mask is data.groceries,
  not an array index. The implementation preserves each untouched Firestore Value
  verbatim including unknown fields/types and original order, binds the entire reviewed
  array hash and command to the approval, and rejects any intervening list change or
  document update between re-read and PATCH. Malformed or duplicate IDs fail closed.
- Both sets of new operations use the same five-minute one-time review, per-provider
  quota, CAS claim, recheck of permission revision, and updateTime existence precondition.
  For tasks only the exact title, date, priority, or existing completion leaf is patched.
  No additional IAM, rules, service account, secret or production changes.

## Deployment and live verification
```sh
BASECAMP_ENABLE_CONFIRMED_WRITES=1 bash integrations-assistant-link-alpha/deploy.sh
```
The script verifies existing native standard default DB, the pinned original
owner UID across five personal sync jobs, IAM roles/conditions, then deploys only
the isolated function and site. It tests public discovery and both registration
and consent redirects with no personal data retrieved.

Existing 12.5.0 read and Life write grants are unchanged. New expanded-task and grocery permissions are not automatically enabled. First view both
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
Repeat with the other assistant. Then use a uniquely named disposable grocery item:
read groceries, preview adding a single item, confirm, verify it appears unchecked,
preview changing quantity, confirm, verify the exact quantity; preview checking it off
and then unchecking it (separate confirmations). Verify unrelated rows unchanged.
Use a disposable task to test rename, reschedule, priority and reopen, with separate
approvals; verify native records. Disable grocery access and attempt read/preview;
they must fail while Life permissions and the other assistant remain unchanged.
No live records are changed by deployment or smoke tests.
Disconnect one in the management page and verify the other remains connected.
Only signed-in owner, no other users yet.

## Rollback
First disable action permission for both providers, then remove the new role binding
`basecampAssistantPlannerUpdate` (condition `BasecampAssistantWriteDefaultDatabase`)
from the dedicated service account to disable writes. Remove the role binding `basecampAssistantPlannerGet` (condition
`BasecampAssistantDefaultDatabase`) from the dedicated service account to
disable live reads. Do not remove the existing identity role or any production
role. Redeploy the prior authentication-only alpha if needed.

## Complete 12.5 action release (12.5.4)
Existing grants remain valid and do not inherit new action permissions. Recreate both
custom connectors at the same MCP URL with the new fitness and nutrition OAuth scopes,
then separately opt in to each action permission and combined workflows. There is no
change to the production app or database IAM beyond the existing 12.5 update role.

- Fitness: create/replace an unstarted workout, check/uncheck an exact set, log only
  supplied actuals, complete an exercise, skip/restore/add/swap/edit an exercise, finish
  or reopen a session. Protected rest, finished and logged records are not overwritten.
- Nutrition: plan new recipes in empty slots for one day (today through seven days
  ahead); log/unlog a unique meal; record a new named meal with explicitly supplied
  nutrition or no nutrition values. No saved-library changes, recipe replacement,
  deletion, or estimated nutrition.
- Combined workflows: two to four independent changes, no more than one per authorized
  domain, previewed together and persisted in one conditional native-document PATCH.
  No dependent actions, arbitrary batch writes, provider guesses, or wellness writes.
- Each preview is five minutes, bound to the exact plan, account, provider, local date,
  and permission revision. A fresh explicit conversational confirmation is required;
  the server cannot independently verify the conversation or the user's affirmative
  reply. Revocation is checked before commit; a write already in flight may finish.
- Tests use synthetic fixtures and intercepted HTTP. Live owner tests on both clients
  are still required before promotion. The original 12.5.1 grocery live test is pending.

The native workout/nutrition planners are isolated copies of the pure Basecamp native
action planners, with narrow input/output adapters. No provider calls or extra permissions.
