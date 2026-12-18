# Integrations Alpha 12.2.3

This is an isolated, session-local sandbox of the verified Basecamp 6.1.10 planner. The production app and release files remain unchanged. Use **Connections** or native **Settings → Integrations → Connections · Alpha** to open the sheet. Sample profiles A and B have independent connection grants and fictional grocery-list examples. Switch profiles, select permissions, save, check, disconnect and reset. Closing the browser session may discard this test data. The Alpha sandbox itself does not contact real providers; the separate trusted live calendar document in the Life panel uses the owner-only Apple endpoint.

## Release scope

- Shared connection descriptors, explicit allowlisted mock grants, connection state, checks and disconnect.
- Profile-scoped fixture storage and sandboxed planner with its original local-only message bridge.
- Phone-first connection sheet with a stationary header and a scrolling body.
- Automated unit, planner composition and browser regression checks.

## Contract for subsequent alpha builds (not deployed in 12.0)

The identifiers in this sandbox are Basecamp semantic permissions, not vendor OAuth scope strings. A real integration backend must translate them to the narrow provider permissions actually supported. Production must never trust a client-supplied UID, simulated grant, or client-side connection status.

Proposed account-scoped server operations:
- List connections: sanitized provider/status, granted semantic scopes, last successful sync/check, and user-actionable error category.
- Start or change authorization: authenticated request, user-selected permissions; server-issued expiring, single-use state bound to the authenticated account and redirect. Use PKCE where supported.
- Complete authorization: validate callback state and provider response; verify account ownership and requested scope; store secrets in server-only protected storage, never client planner documents, browser storage, logs, or AI prompts.
- Check/refresh/sync: authenticate and authorize the account on every call; enforce granted scopes server-side; handle expired tokens and revoked grants; reject stale responses after connection replacement or disconnect.
- Disconnect: revoke access where supported, delete credentials and stop background sync; clarify how previously imported items are handled separately.

A real Apple Calendar implementation requires feasibility work because browser access differs from native EventKit. Start with a narrow read-only agenda; no calendar writes in this alpha foundation. Kroger/King Soopers requires registered developer access and verified OAuth support; start with store and product lookup, then reviewable grocery-to-cart transfer. Purchases and checkout stay with the retailer. No real OAuth endpoints, access tokens, calendar events, retailer inventory, or payment operations exist in 12.0. Before beta, validate account isolation, provider revocation and refresh, consent and retention behavior with real sandbox/test accounts.

## Alpha 12.1 — provider-neutral calendar sources

The provider catalog separates **calendar** from **retailer** capabilities. Existing Apple ("calendar") and Kroger IDs remain compatible with 12.0 fixture grants. Google Calendar, Microsoft Outlook, Walmart and Albertsons/Safeway are future candidates only. No API access, approval, partnership or availability is assumed. Real provider adapters should expose connection identity separately from provider ID: multiple accounts per provider, multiple calendars per account, calendar-level inclusion and a distinct store selection per retailer connection. Events are keyed by source identity plus occurrence identity, never title. Retailer products and carts must be scoped to provider, store and authenticated retailer account; Basecamp's grocery list remains retailer-neutral. Never substitute a retailer's product ID for a generic list item.

Under Life → Calendars, connect the Apple sample provider and select Personal, Birthdays or Work independently. The merged agenda is read-only. In addition, you can explicitly import individual .ics calendar exports locally. Apple's Mac Calendar supports File → Export → Export. An import is a **snapshot**, not an account connection, and does not upload events, change the original calendar or require publicly sharing it. The imported event fields are deliberately limited to title, start/end and all-day state; no descriptions, attachments, alarms or links are retained. Snapshots are held only in memory and disappear when you reload or switch test profiles; use non-sensitive data for alpha tests. Sample selection is session-local.

This bounded alpha parser handles ordinary single events, date-only values, UTC, recognized IANA time zones and floating local times. It transparently skips recurrent series/overrides, explicit duration-only events, unsupported times, cancelled and duplicate entries. It is not a general-purpose RFC 5545 parser or full recurrence engine. Full timezone, recurrence/exception support, native-compatible calendar selection and recurring birthday sync are gates for later builds.

Apple's EventKit reading requires native full calendar access (not available to the PWA); Basecamp should expose only read operations even where OS grants are broader. Apple supports authorizing certain third-party iCloud apps and app-specific passwords for other supported apps. Before any real private iCloud access, verify provider eligibility and secure backend deployment, consent, account binding, secret lifecycle and revoke/refresh behavior. No real Apple login or CalDAV credentials are accepted by this Alpha. Do not make a calendar public to test Basecamp.
- Apple third-party access: https://support.apple.com/en-us/121539
- App-specific passwords: https://support.apple.com/en-us/102654
- Native EventKit permission model: https://developer.apple.com/documentation/EventKit/accessing-the-event-store
- Calendar file export: https://support.apple.com/guide/calendar/import-or-export-calendars-icl1023/mac

## Alpha 12.2 — private owner-only probe

The separate `apple-probe.html` page is a one-time read test, not a persistent live connection. It uses a named, in-memory Firebase Auth instance and a dedicated callable function in the existing beta project, without reading or modifying a planner. The credential form remains hidden and disabled unless the deployed backend verifies the existing owner-only account. Discover private iCloud calendar collections with an Apple-generated app-specific password, choose up to three, provide explicit consent and re-enter the password to read the next seven days. No credential or events made available to the sandbox planner, no credential retention, no background sync and no Apple writes. Clear events, sign out, or leave the page to discard the data; revoke the Apple app-specific password after testing.

Separate backend source and deployment checklist: https://github.com/rymian4/Basecamp/tree/alpha-12.2-apple-backend/integrations-probe-backend . Until deployed and live-verified, the screen correctly reports that the private endpoint is unavailable. The backend's simulated protocol tests do not confirm Apple's live behavior. A later release must address full real recurrence and birthday semantics, credential lifecycle, provider eligibility and secure persistent account connections.

## Alpha 12.2.1 — persistent private Apple connection
The private one-time probe succeeded in the owner live test. The new `apple-sync.html` is a separate, owner-only live connection screen. It keeps the consented credential and selected source colors in one dedicated encrypted Secret Manager secret, reads selected calendars on opening or Refresh, and destroys prior credential versions on disconnect (retry cleanup if needed). Existing planner data is unaffected; no persisted event cache, background sync, full recurrence or additional users yet. The one-time probe remains available at `apple-probe.html`. Live deployment and owner testing of the new endpoint remain required.

## Alpha 12.2.2 — calendar accuracy
Ryan confirmed the live persistent 12.2.1 connection. The persistent endpoint requests server-expanded recurring instances, uses stable opaque occurrence identifiers, honors moved/cancelled instances, preserves all-day dates and duration, and uses the viewer timezone for floating events. If Apple refuses expansion, a limited ordinary read supports a narrow annual all-day rule fallback and reports omitted complex series. No Contacts access: the special Birthdays calendar is only visible if Apple exposes it. Existing connections and consent are retained, and the preview can still use the 12.2.1 backend pending redeployment. Ryan confirmed the 12.2.2 deployment and live calendar accuracy.

## Alpha 12.2.3 — connected calendars in Life
Life → Calendars opens the native Alpha sheet directly to its Connected view. A dedicated first-party calendar document uses the existing owner-only backend (12.2.2), separate in-memory Firebase sign-in, and retained server-side credentials and source preferences. No new backend deployment is required. Switch between Today and Next 7 days without an extra provider request, refresh, or expand calendar management. Samples & files remains separate. The Alpha shell and opaque planner keep their original restricted CSP and message bridge; only trusted-frame visibility/height messages cross to the shell, never event contents, Apple credentials, or owner auth. The live document retains Basecamp sign-in only in memory until the page reloads, clears events and calendar source metadata when the sheet closes or switches away, invalidates pending responses, and refreshes when reopened. No storage, planner or Intelligence integration, no background synchronization, and no provider writes. Live owner sign-in within the sheet still needs real-device verification. The old standalone connection page remains as a diagnostic fallback.
