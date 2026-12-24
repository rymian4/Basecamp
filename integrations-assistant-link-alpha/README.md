# Alpha 12.6.0 — invited assistants and settings

ChatGPT and Claude share one MCP backend:
https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp

This upgrades the isolated 12.5.4 function, management/consent page, static OAuth
issuer and Integrations Alpha settings entry. Production 6.1.15 and synthetic
demo endpoints are untouched. Existing 12.5.4 links and permissions remain valid. New permissions default off.

## Permissions and scope
- PKCE OAuth consent under `basecamp:read` (consent version 3) is
  mandatory. Version 2 grants, codes and pending authorizations cannot acquire
  expanded read access. Existing registered `basecamp:read` client IDs remain
  valid; reconnect only if expired or disconnected. Old
  `basecamp:link` clients remain unsupported.
- The original owner remains pinned by verified email and Firebase UID from the existing personal-sync jobs. Individually invited accounts must match an active, unexpired invitation, verified email and exact Firebase UID. No per-request account ID or path.
- User approved live reads. The dedicated custom role contains exactly
  `datastore.entities.get` conditional on the default database. IAM does **not**
  enforce row-level ownership inside that database; the service account could
  technically get other documents if their paths were known. Application guards
  construct a fresh pinned adapter for the signed-in grant’s own planner document on every call; mask selection remains hardcoded.
  No list/query, document creation or deletion permission, and no planner security-rules changes. The existing separately authorized update role below is unchanged.
- Read returns a single detailed day or inclusive range of up to seven days
  (the connection’s explicitly selected calendar timezone, 90 days back through 7 days ahead; legacy owner grants default to America/Denver). Range requests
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
- Open the Integrations Alpha planner, then **Settings → Intelligence & assistants → Connected assistants** (also available in the Connections · Alpha sheet). The trusted settings document opens at top level; its return link reopens the connection sheet. The isolated sample planner does not receive real user IDs, auth state or records.
- Verify the existing Basecamp account via Google sign-in. View provider status, allowed categories and expiration. Edit one provider’s categories with explicit approval; at least one module is required or disconnect instead.
- Authenticated browser-only `/link/permissions` checks the owner, consent version and opaque permission revision, then uses optimistic compare-and-swap on the existing isolated grant record. Refresh rotations preserve permission revisions; concurrent edits, disconnects and reauthorizations cannot silently overwrite reviewed grants. The live grant is consulted before and after reads. The permission editor can toggle confirmed Life actions only after separately authorizing the new write scope.
- Existing OAuth categories may be changed without re-registering or reauthorizing the provider. Expiry does not extend. Old data already returned to assistants is not deleted. Read consent remains at version 3; write consent is separate and defaults off.
- Disconnected providers can be connected from the assistant with the copyable existing MCP URL. No simulated account linkage.

## Confirmed actions (owner or invited, consented account)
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

Existing 12.5.4 grants are unchanged. No new permissions are automatically enabled. First view both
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
No account is automatically invited by deployment. See invitation procedure below.

## Rollback
First disable action permission for both providers, then remove the new role binding
`basecampAssistantPlannerUpdate` (condition `BasecampAssistantWriteDefaultDatabase`)
from the dedicated service account to disable writes. Remove the role binding `basecampAssistantPlannerGet` (condition
`BasecampAssistantDefaultDatabase`) from the dedicated service account to
disable live reads. Do not remove the existing identity role or any production
role. Redeploy the prior authentication-only alpha if needed.

## Previously available 12.5.4 actions
Existing grants remain valid and do not inherit new action permissions. The MCP URL and OAuth scopes are unchanged. No change to production or database IAM.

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
  and invited-tester live tests are required before production promotion.

The native workout/nutrition planners are isolated copies of the pure Basecamp native
action planners, with narrow input/output adapters. No provider calls or extra permissions.

## Individually invited beta testers
After the 12.6.0 deployment, the operator can run:
```sh
bash integrations-assistant-link-alpha/invite.sh invite
```
Enter an exact existing verified Basecamp email, then type INVITE. The script
verifies the project, deployment, private auth bucket, and protects the original
owner account. An invitation enables eligibility for all individually confirmed
action domains, not permissions themselves. The tester creates a custom OAuth
connector in each assistant using the unchanged MCP URL, signs into their own
Basecamp account, and selects categories and action permissions independently.
Invitations expire after 30 days; re-inviting rotates the enrollment and requires
new authorizations. Revoke with `invite.sh revoke` (email) or `invite.sh revoke-uid`
(deleted identity). Revocation takes effect at the next authorization check;
previously shared data or an in-flight save is not erased. Existing owner links
are independent and need not be recreated. Invite metadata is access-controlled
in the same private bucket and is never exposed to assistants.
Test two real consenting accounts before further promotion by reading the same
module, previewing distinct disposable tasks, confirming only the intended
account’s task, and revoking one invite to verify the other still works.

## Preferred assistant and settings
The isolated Integrations Alpha planner groups settings, keeps native sub-options
and exposes a per-sample-profile preferred assistant selector. Its Intelligence
button opens the built-in demo or a launcher for ChatGPT or Claude. External
launches use fixed HTTPS links; they neither send a prompt nor automatically
share data. Basecamp's real secure connection management is a separate
top-level page. No personal assistant subscription/API credentials are used
inside Basecamp, and production built-in Intelligence does not change. Provider
marks: Simple Icons OpenAI (14.0.0) and Claude (develop); trademark rights belong
to their respective owners.

## Alpha 12.6.1 frontend settings refinement
The assistant backend remains 12.6.0 (no Firebase deploy required). Intelligence
always opens Basecamp's own interface. ChatGPT and Claude are used in their
respective apps, with connection management still accessible in Basecamp.
The preferred-provider launcher introduced in 12.6.0 has been removed.
Profile & interests opens the existing validated setup editor scoped to the
active fictional Alpha profile, not the integrations panel. Appearance,
measurement units, navigation order, notifications, daily Intelligence,
automations, and connection management use clearer settings subviews.
Production 6.1.15 and existing connector grants remain unchanged.

## Alpha 12.7.0 — profile preferences and goals

The same secure MCP endpoint supports both assistants. Two optional read
categories (`profile`, `goals`) and two independent write scopes
(`basecamp:write:profile`, `basecamp:write:goals`) are added. Existing links
and permissions remain valid; re-create the connector to request new write
scopes, then explicitly select the read categories and desired action switches.
Invited read-only accounts cannot enable writes.

- `basecamp_read_profile` reads saved setup choices only (not personal
  demographics, private notes, measurement preferences, or credentials).
- `basecamp_read_goals` reads supported ordinary activity and habit targets.
- `basecamp_profile_preview_action` / `basecamp_profile_confirm_action` update
  one supported native routine choice in an initialized profile.
- `basecamp_goals_preview_action` / `basecamp_goals_confirm_action` update one
  explicitly provided weekly workout, habit completion, steps, exercise minutes,
  or sleep hours target. No dietary, weight, or exercise-performance targets.
  Unsupported or unusually large saved values are not exposed by these new tools.
- Every preview includes previous/new values, and a one-time exact confirmation
  saves only the allowlisted leaf and `updatedAt` with an update-time precondition.
  Changes to granted permissions, account, provider, target or review prevent
  confirmation. Profile and goal actions are not yet combined-workflow domains.
  Baseline Firestore IAM, production hosting, calendar, and built-in Intelligence
  remain unchanged.

Test safely: read profile and goals; choose an existing ordinary preference
and preview a different supported setting; inspect both values, confirm only if
wanted, verify in Basecamp, and optionally restore through a new reviewed
action. Repeat independently with the other assistant. Revoke one write
permission and verify that the assistant can still read its selected category
but cannot preview or confirm a mutation. Do not manually alter tokens or
firestore records to test auth.

## Alpha 12.7.3 — complete 12.7 bundled deployment

Includes 12.7.0 plus the remaining library, list, habit and wellness work. Use
the same deployment and MCP URL once. Recreate both connectors once to ask
for the newly advertised optional scopes. No new Firestore IAM, project,
storage location, Calendar permission, production app or Intelligence change.

Each new category has a separate read opt-in and optional confirmed write
scope. Other grants and beta invite settings keep their existing meaning.

| Module | Confirmed actions |
| --- | --- |
| Fitness library | Create, rename, replace supported template prescriptions, favorite templates, add/update saved exercise catalog records and favorites. Stored as the app's native synchronized JSON leaves; preserve other library rows and storage keys. |
| Nutrition library | Create saved meals and food references, edit food references and standalone saved-meal nutrition, create reusable recipes from exact saved-food names and explicit quantities, rename/favorite meals, foods and recipes. Recipe nutrition is calculated from recorded food values only; missing values remain unknown. Existing snapshots remain unchanged. |
| Custom lists | Create four list types, rename, archive/restore, add/edit/check/uncheck checklist and shopping items, create/edit/complete/reopen one-time custom tasks. |
| Habits & routines | Create daily/weekly/monthly/yearly repeating habits, rename without losing history, edit unstarted schedules, record done/missed/pending on due dates or previously logged dates. |
| Wellness check-ins | Read and record structured sleep duration/quality, energy, soreness and mood; clear individual fields explicitly, without modifying notes, device health data or other fields. |

All writes use an exact five-minute single-use preview, rechecked permissions,
pinned user document, native field masks and an update-time precondition.
New domains are not enabled in combined workflows yet. Library JSON leaves
are replaced atomically because the existing client stores each library as
one serialized string. Other records use leaf patches. No permanent library
deletion, whole-record check-in replacement, modification of logged workout
history, editing component-derived meal nutrition, or retrospective habit
schedule rewrite. The read tools return bounded results and support a name
query (except dated check-ins). Workout history derived exercise entries are
not included in the explicit saved catalog view.

Suggested owner checks on both assistants (review only first):
- Read the saved fitness and nutrition library, filter by a known record.
- Preview creating a disposable workout template, a disposable custom list
  and a daily habit. Confirm only intentionally, then verify in the app.
- Preview a check-in field change using an actual self-reported value.
- Revoke one new write permission and verify read access is still available
  for that selected category, but action preview is denied.
- Check that existing 12.5/12.6 actions remain available.

The server enforces the exact review, revision and single-use token, but cannot
independently inspect the external assistant's conversation to verify the
user's affirmative reply. The client is instructed to wait for explicit
confirmation of each preview.

## Alpha 12.8.0 — Apple Calendar (owner-only)
 
This release adds a distinct Calendar read category and optional
`basecamp:write:calendar` scope. The existing verified owner is the only
account eligible; invited users retain their existing planner permissions
without Apple Calendar access. Recreate ChatGPT and Claude once to request
the new write scope. The existing MCP URL is unchanged.

Deploy the private calendar bridge first (see integrations-sync-backend),
then the assistant backend and discovery site. No secret values are copied
to the assistant runtime. The assistant runtime's dedicated identity gets
only a service-level Cloud Run invocation grant; the calendar runtime
retains exclusive access to the existing Apple connection. A separate
audience-bound Google identity token is verified inside the bridge.
No existing planner IAM or production app changes.

In Basecamp open Connections > Connected assistants > Apple Calendar
assistant access. Sign in, enable reading selected calendars, and optionally
choose **one personal calendar** for confirmed writes. Calendar access is
off by default, and changing selected calendars, rediscovering or
disconnecting Apple revokes it. Enable Calendar read/write separately for
each connector; both gates must pass for actions. A shared calendar can
show changes to other members: use a dedicated personal test calendar.

- Read selected Apple calendar events, with bounded one-to-seven day
  ranges and a maximum of 100 returned events. No attendees, details,
  notes, provider URLs or credentials.
- Create one timed event using explicit timezone offset / UTC times,
  or an all-day event with an exclusive end date. Edit or cancel a
  single simple event identified by an opaque calendar and event ID
  and exact start date. Only UTC timed/all-day simple objects with
  supported properties are mutable; recurring, invited, local-TZID,
  alarm, description and other complex objects remain read-only.
- No invitation sending, bulk actions, recurrence edits, calendar creation,
  external calendar providers, combined planner/calendar workflows,
  or native Intelligence write dispatch yet. Intelligence follows in 12.9.
- Preview contains exact calendar, date, previous/new values; one-time
  review expires in five minutes and is bound to the grant revision and
  Apple connection revision. The review stores only the narrowed preview
  and opaque provider proof in the existing one-day code lifecycle;
  Apple credentials and raw event bodies are not stored there.
- Create uses an unguessable new .ics resource and If-None-Match:*;
  update/delete require strong ETag via If-Match and reread unchanged
  object before mutation (RFC 4791). No write redirects or retries after
  an unknown outcome. Connection/permission changes are rechecked before
  sending the write, but no database transaction can span Apple and
  Basecamp. A provider request already in flight cannot be recalled.
- The server cannot independently verify an external assistant's chat
  reply. Client must show exact preview and wait for the user's explicit
  affirmative reply, then call confirm once.
 
After deployment verify read-only first, then create a harmless titled
event on the chosen personal test calendar with exact start/end; refresh
Apple Calendar and Basecamp. Read back, preview rescheduling, confirm
only intentionally, then preview and confirm cancellation. Repeat with
Claude; test revoke of master and per-connector permission. No real event
is read or modified by the deployment script or mocked CI tests.

## 12.8.1 — Connector reauthorization recovery

The discoverable `basecamp_request_action_access` tool is available on write-eligible accounts even when individual action tools are absent. It requests the supported OAuth scopes using tool security metadata and an insufficient-scope challenge. It does not modify grants, read planner records or execute actions. The client may prompt for authorization, or require a newly registered connector. All requested scopes are still limited by the registered client and selected consent; calendar remains owner-only. Check actual permissions with `basecamp_link_status` after consent. Basecamp's review/confirmation requirements are unchanged.

## 12.8.2 — Post a workout from conversation

The focused `basecamp_workout_plan_preview_action` and `basecamp_workout_plan_confirm_action` tools use the existing fitness OAuth scope and the same per-action review/confirmation service. Drafts in natural-language conversations or JSON are mapped to the structured ordered exercise array, with no upload required. Existing logged or finished sessions cannot be replaced; individual prescription edits still preserve logged sets. Both native and external assistant workout validators retain the supplied order, including separate runs of the same section and adjacent supersets. Nonadjacent singleton superset members are rejected rather than silently relocated.

Run `bash integrations-assistant-link-alpha/deploy-workout-625.sh` from the existing checkout. It reads only the already deployed configuration, tests the code, updates only the two existing functions and runs unauthenticated smoke tests. No new OAuth scopes, IAM permissions, or secret values are required. Refresh the connector tool catalog if the client has cached the older tools. Test a preview without confirming if you only want to check discovery.
