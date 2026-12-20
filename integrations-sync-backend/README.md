# Apple Calendar persistent connection (Alpha 12.2.6)
This is a separate, owner-only, read-only Firebase callable. It does not modify any existing planner, production function, or one-time test. Use the beta project only.

## Deployment
Create a dedicated runtime service identity `basecamp-calendar-sync@basecamp-app-beta.iam.gserviceaccount.com` with project-level Firebase Authentication Viewer, and an empty Secret Manager secret `basecamp-apple-owner-connection-v12` with automatic replication. Grant only that identity the secret-level Secret Accessor, Secret Version Manager and a custom role with `secretmanager.secrets.get,secretmanager.secrets.update`. Never grant project-wide Secret Manager access. Never paste an Apple password in Cloud Shell, logs, Firebase parameters or Git.
Run `npm --prefix integrations-sync-backend ci`, `npm --prefix integrations-sync-backend audit --omit=dev --audit-level=moderate`, and `npm --prefix integrations-sync-backend test`. Deploy with `npx -y firebase-tools@latest deploy --project basecamp-app-beta --config firebase.calendar-sync.json --only functions:basecamp-calendar-sync`. Set BASECAMP_CALENDAR_SYNC_OWNER_UID to the verified existing Basecamp owner UID. Do not grant other beta users access.

## Data and limitations
The owner gate checks exact UID, fresh verified sign-in, current user record and revoked tokens before touching storage or Apple. The dedicated secret contains Apple account email and app-specific password, chosen source IDs/names/colors and a connection identity. Secret Manager encrypts it at rest. On connect, verify Apple before committing an encrypted version. Active alias updates use ETags; old versions are destroyed on successful mutations. A disconnected tombstone blocks further reads even if version cleanup fails; retry cleanup and revoke the dedicated app-specific password via Apple Account. An ambiguous response requires status re-check. A credential can be revoked by Apple at any time. Existing administrators with sufficient project permissions can access or change the secret. No event cache, background scheduler, planner write or Apple write. Each refresh reads selected calendar IDs from server storage only; up to three, bounded next-seven-day display by default or an explicitly requested 1–42-day viewer range within one year on either side of today. Requests standard CalDAV expansion for selected calendars, supports distinct occurrences, moved and cancelled instances, and bounded single yearly all-day rule fallback; other raw recurrence forms are omitted with a warning. Contacts-generated birthdays are only visible if exposed as a calendar; no Contacts access, no support for other owners/providers or multiple Apple accounts until later design and security review. Sign-out clears page data but intentionally keeps the saved connection.
The probe guard remains byte-for-byte identical to the isolated probe; the CalDAV adapter and snapshot parser intentionally diverge for persistent calendar recurrence. CI checks both variants. Existing 12.2.1 encrypted connection records and consent remain compatible. Before widening access, review secret lifecycle, quotas, IAM, data retention, recurrence, provider integration and background refresh.

## Calendar assistant actions (Alpha 12.8.0)

Keep the existing 12.2.6 callable and credential-store schema; old stored
connections are accepted with assistant access disabled. The authenticated
owner can set the exact `assistant-access` operation with current revision,
read boolean, one selected write calendar ID or null, confirmed=true.
Selection changes or rediscovery disable this gate. No new credential secret.

The new private Gen2 `basecampAppleCalendarActions` function uses the
existing calendar service account. Only the assistant runtime receives
a service-level invocation grant. In addition to Cloud Run IAM it verifies
a separately audience-bound signed Google service identity token and
owner UID. No Apple password, raw iCalendar, provider URL or credential
secret is exposed to that assistant runtime. Only the approved calendar
can be changed, and its connection revision and strong ETag are checked
again before dispatch. Read-only base sync remains read-only.

Deploy from the main checkout with:
```bash
BASECAMP_ENABLE_CONFIRMED_CALENDAR_WRITES=1 bash integrations-sync-backend/deploy-1280.sh
BASECAMP_ENABLE_CONFIRMED_WRITES=1 bash integrations-assistant-link-alpha/deploy.sh
```

The first script compares the existing calendar owner against the private
sync owner and checks the existing dedicated runtime account, so no user
ID needs to be pasted. It deploys only the two calendar functions and
verifies the bridge's private invocation permission. The second deploys
only the existing assistant function and isolated OAuth Hosting site.
The service-account invocation path and CalDAV mutation are fixture
tested; live Apple/Google connectivity requires deployment and an owner
test. Do not enable broad Cloud Run access if an invocation fails.
