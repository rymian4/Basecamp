# Basecamp 12.2 — owner-only Apple Calendar probe
Separate Firebase Functions codebase, not the production planner or Intelligence. This is an **experimental one-time read**, not a persistent account connection. It discovers calendar collections and reads up to three explicitly selected calendar collections for a bounded date range via CalDAV. No provider credential, calendar data, calendar URL, or login identifier is stored. No Firestore, secrets, scheduler, AI, write requests or external redirects. Apple app-specific passwords can have broader provider access than our read operations; create a disposable password and revoke it after the test.

## Deployment checklist — existing basecamp-app-beta only
Run in Google Cloud Shell while signed into the project administrator account. Verify project and IAM permissions. Do not deploy against the legacy project. Do not approve deletion of unrelated resources. These commands create a dedicated least-privilege service identity and deploy only the new codebase. A new function may incur usage charges; maxInstances=1 and in-process rate limits are mitigations, not a hard billing cap.

1. Get Ryan's Firebase Authentication **UID** from Firebase console → Authentication → Users in basecamp-app-beta. It is an identifier, not your Apple password. Do not pick another beta tester.
2. Check the dedicated service account doesn't already exist. If it exists, verify its roles first, stop on unexpected privileges. The runtime needs only Firebase Authentication Viewer; no Firestore or Secret Manager access.

```sh
PROJECT=basecamp-app-beta
SA=basecamp-calendar-probe
gcloud iam service-accounts describe "$SA@$PROJECT.iam.gserviceaccount.com" --project "$PROJECT"
# Only if the previous command reports NOT_FOUND:
gcloud iam service-accounts create "$SA" --display-name="Basecamp Calendar Probe" --project "$PROJECT"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA@$PROJECT.iam.gserviceaccount.com" --role="roles/firebaseauth.viewer" --condition=None
```

3. In a dedicated checkout (do NOT change your existing production/Intelligence checkout), fetch the alpha backend branch and test it.

```sh
git clone --single-branch --branch alpha-12.2-apple-backend https://github.com/rymian4/Basecamp.git basecamp-calendar-probe
cd basecamp-calendar-probe
npm --prefix integrations-probe-backend install
npm --prefix integrations-probe-backend test
npx -y firebase-tools@latest deploy --project basecamp-app-beta --config firebase.integrations.json --only functions:basecamp-integrations-probe
```

When prompted for BASECAMP_CALENDAR_TESTER_UID, enter only the verified owner UID. Do not enter an Apple credential in Cloud Shell, CI, chat, or environment config. Stop if dependency tests fail, IAM permissions are unexpected, the function prompts to delete unrelated resources, or deployment uses the wrong project. Inspect Cloud Logging configuration: no request-body logging, debugging proxies or custom payload logs may be enabled. The function emits only sanitized fixed errors and sends credential only to HTTPS Apple CalDAV hosts. Confirm that the service account has no storage roles or inherited broad project access; Auth Viewer is needed for fresh user verification.

4. Open https://rymian4.github.io/Basecamp/integrations-alpha/apple-probe.html in Safari if necessary. Sign in with your existing Basecamp owner account. Only when the deployed backend verifies the exact owner UID will the Apple credential form appear. Generate a disposable app-specific password at https://account.apple.com/ (Sign-In and Security → App-Specific Passwords). Enter it only on the test page, discover calendars, select up to three, re-enter the password and read. Revoke the password at Apple immediately afterward. Clear the displayed events and sign out. Test denied access with a non-owner test account without ever entering an Apple credential.

## Constraints
- The service only uses PROPFIND and REPORT, never calendar writes. Apple discovery uses the CalDAV well-known provider root and follows only explicitly allowed HTTPS iCloud CalDAV shard redirects. No client-supplied URLs. All response sizes, XML nodes, redirects, duration and selected calendar count are bounded. Errors are sanitized; no credential/full response logs.
- CalDAV compatibility is **not confirmed against a real Apple account**. The unit suite simulates a protocol flow, not Apple approval, provider availability or a live account. This parser handles simple events, skips recurrence/exceptions and unsupported duration/timezone formats, and reports skipped counts. Apple birthdays may be device-generated or not exposed through iCloud CalDAV. Work calendars belonging to Google or Microsoft need separate provider adapters and authorization. Read-only semantics are enforced by the adapter, not by an Apple calendar-only password scope.
- Recent sign-in, exact owner UID, verified email/provider, fresh Firebase Auth user and revocation state are required. Named browser auth instance is in-memory; no access to production planner. Credentials reentered for read and discarded; no persistent connection or auto-sync. No new rules or data stores.
- The Alpha needs a separate persistent credential architecture, user-account and provider identity model, rate limits independent of function instance, provider revocation, recurrence/timezone coverage and live verification before release to real users. Do not expand this one-off test's access.
- To stop the test, revoke the password on Apple; delete only `basecampAppleCalendarProbe` in us-central1 from the beta Firebase project's Functions console and remove the dedicated service-account role/identity if no longer used. No existing functions or records need deletion.

References: Apple supported third-party authorization and app-specific passwords (https://support.apple.com/en-us/121539 and https://support.apple.com/en-us/102654); CalDAV RFC 4791 (https://datatracker.ietf.org/doc/html/rfc4791); Firebase callable and codebases (https://firebase.google.com/docs/functions/callable and https://firebase.google.com/docs/functions/organize-functions).

### Live discovery follow-up
The initial owner-only test successfully discovered iCloud calendars. Corrected the event REPORT root to the CalDAV namespace specified by RFC 4791, excluded collections that explicitly advertise no VEVENT support, and added bounded diagnostic reason/stage/HTTP status values only (no raw provider responses, calendar URLs, credentials or event data in errors). Redeploy only this codebase after passing the dependency audit and tests; repeat discovery and event read to verify the fix against Apple.
