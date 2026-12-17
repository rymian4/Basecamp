# Basecamp 6.0.9 — private beta automations

Deploy only to `basecamp-app-beta`. This adds a server-only settings/result collection, one authenticated callable, and one scheduled function. The existing personal/GitHub sync jobs, planner rules, and AI secret stay unchanged.

## Behavior
- All schedules default off. Each verified beta account manages only its own settings. Membership and current Firebase Auth record are rechecked before generating. Settings and latest results are inaccessible to direct Firestore clients.
- One Cloud Scheduler tick every 15 minutes (UTC), with local-hour/day matching per user's IANA time zone. Repeated DST hours, overlaps and retriggers are fenced by local-date claims. A missed hour (e.g. outage or DST spring-forward) is not backfilled. Maximum four model attempts per tick, bounded lifetime, existing persistent provider quotas. No automatic retry of failed model requests.
- Workout drafts use create-only mode and skip existing, paused or rest-day records. Meal drafts fill only available slots; weekly plans start tomorrow and cover seven days. Neither writes to the planner until the user opens the normal action preview and confirms.
- Optional reduced history is explicitly selected for recurring requests. Workout context is recent recorded training; meal context is saved meals and recent meal names. No other user's data or personal ChatGPT job is involved. A separate selected-category daily briefing uses only Firebase records, not OpenAI. This recurring consent is separate from device-local chat access. Pausing clears results and stops future requests; already submitted provider calls cannot be recalled. No push notification or silent auto-save.
- Only the latest result per kind is retained on the server; dismissing or changing its settings removes the result, preserving the date claim. Results can be stale, and the app refuses to review expired dates as if current. Existing usage limits mitigate, not guarantee, cost.

## Deployment
Grant the existing `basecamp-ai-runtime@basecamp-app-beta.iam.gserviceaccount.com` service account `roles/firebaseauth.viewer` in the beta project so scheduled runs can check whether an account is still enabled and verified; do not grant Auth admin. Existing Datastore access and the secret-scoped OpenAI key access are sufficient otherwise. Reuse existing tester and invited-email parameters, not stale fixture values.

`npx -y firebase-tools@latest deploy --project basecamp-app-beta --config firebase.alpha.json --only functions:basecampIntelligenceAutomations,functions:basecampIntelligenceAutomationTick`

Check the new Firebase-created Scheduler job in us-central1. With all schedules off, forcing the tick should produce only aggregate counters and no OpenAI calls or planner changes. Publish frontend 6.0.9 only after confirming the new endpoints and job deploy. Test in an actual beta account before enabling schedules for anyone else.

## Validation
`npm --prefix intelligence-alpha test` exercises deterministic time-zone handling, duplicate claims, per-account settings, membership and identity checks, pause fencing, selected-scope reads, existing workout skip and weekly dates. It does not invoke live OpenAI, Firebase, or Cloud Scheduler.
