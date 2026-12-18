# Basecamp after 6.1 — Integrations Alpha first

**Decision:** Finish 6.1.10, then pause production feature releases while evaluating Apple Calendar and Kroger / King Soopers in a separate integrations alpha. Production 6.1 stays available to beta users. No integration credentials, experimental writes, or schema changes in the 6.1.10 release.

## Proposed Alpha 12

| Milestone | Scope |
|---|---|
| 12.0 | Account-scoped connection framework, settings, explicit authorization, secure server-side credentials, mock providers and test environment |
| 12.1 | Provider-neutral catalog, calendar source selection, Apple mock and local .ics snapshot test. Validate private iCloud authorization for PWA; no public sharing or credentials in static client. |
| 12.2 | Owner-only private Apple CalDAV one-time probe: deployed and live-tested by Ryan. |
| 12.2.1 | Separate persistent owner connection, encrypted credential retention, chosen calendars/colors, on-open and manual read, disconnect/credential cleanup. Deployed and live persistent connection confirmed by Ryan. |
| 12.2.2 | Calendar accuracy: server-expanded recurrence and exceptions, annual birthday fallback, all-day dates, time zones, duration, and clear partial-data warnings. Existing connection preserved; deployed and live-tested by Ryan. |
| 12.2.3 | Native Life calendar sheet with private connected agenda, Today / Next 7 days, retained calendar management, and isolated sample/import view. No new backend deployment. |
| 12.2.4 | Optional Calendar widget and shortcut in Home, separate consented local Intelligence calendar preview; no external AI, production or backend changes. |
| 12.2.5 | Calendar command center: real today and week widgets in Home, customizable Calendar module in Life, seven-day date selector, separate detailed agenda permission. |
| 12.2.6 | Calendar workspace: day, week, month and agenda views; navigate dates, query bounded date windows, event search/filter, provider colors, all-day/multi-day layout. Validate backend range and recurrence before live deployment. |
| 12.2.7 | Life planning: combined read-only schedule of calendar events, tasks, habits, workout and meal plans; calendar-aware Home briefings and optional Intelligence context. Distinguish external events from editable Basecamp items. |
| 12.2.8 | Calendar reliability and promotion: explicit sync preferences, refresh/staleness/error UX, provider-neutral account model, revoke/deletion, iPhone and existing beta isolation checks. Any write/calendar-account expansion requires separate approval and verification. |
| 12.3.0 | Kroger developer setup, public application OAuth and live store-scoped catalog preflight. Confirmed live Dec 18 at Ryan's chosen King Soopers. |
| 12.3.1 | Separate owner-only Firebase catalog endpoint and mobile catalog screen, manual ZIP/store/product search, prices/stock/aisle; deployed. Owner auth confirmed. |
| 12.3.2–12.3.3 | Safe diagnostics and conventional HTTPS transport deployed. OAuth succeeds; Locations HTTP 403 HTML (Akamai edge) from Cloud Run while identical credentials succeed in Cloud Shell. Await provider-approved resolution before promoting the live catalog. |
| 12.4 | Match grocery list entries to products and quantities, user review, explicit transfer to an authorized Kroger cart; checkout stays with Kroger |
| 12.5 | Robust token refresh/revocation, duplicate prevention, failure handling, privacy, testing and criteria for promotion |
| 12.6 | Bring-your-own ChatGPT feasibility after Kroger: authorized account-scoped read/write workflows, explicit user permissions, isolated AI integration, and validation of available ChatGPT connection surfaces. |

Build provider-neutral modules: one provider can have multiple connected accounts, one calendar account can have multiple individually selected calendars, and different providers can appear in one agenda. Apple first; Google and Microsoft Outlook are future candidates. Groceries remains a generic list with optional retailer-specific product matches and cart transfer. Kroger first; Walmart and Albertsons/Safeway are future candidates subject to actual API access.

Use the existing beta's test/sandbox path only where isolated. If a separate Firebase project or developer registration is necessary, get explicit approval for new resources or credentials. Store secrets exclusively in appropriately secured backend storage, not browser code, logs, Firestore client documents, or GitHub. Never ask the user to paste Apple Account passwords or Kroger client secrets in chat. Make integrations optional; confirm actual provider terms, supported APIs and access before implementation or accepting real data.

Reference documentation:
- Apple EventKit access: https://developer.apple.com/documentation/EventKit/accessing-the-event-store
- Apple third-party iCloud authorization: https://support.apple.com/en-us/121539
- Kroger official public developer APIs: https://www.postman.com/kroger/the-kroger-co-s-public-workspace/collection/ki6utqb/kroger-public-apis

## Proposed production roadmap after the alpha

This sequence is subject to integration feasibility, beta feedback, and readiness. The alpha does not automatically promote experimental code.

- 6.2 — Life: unified daily agenda, calendar, tasks, habits, recurring schedules and custom lists.
- 6.3 — Fitness: workout planning, library/templates, history, performance goals.
- 6.4 — Nutrition: meal logging, planning, recipes, groceries; retailer integration if qualified.
- 6.5 — Health & Wellness: readings, check-ins, recovery, trends and privacy-aware presentation.
- 6.6 — Intelligence: linked goals, actionable cross-module advice and user-approved operations.
- 6.7 — User experience: onboarding, personalization, account controls and discoverability.
- 6.8 — Cross-device: first-class desktop/browser and tablet, ambient dashboards.
- 6.9 — Launch readiness: privacy, accessibility, reliability, scalability and broader beta evaluation.

Security, consent, account isolation, deletion and appropriate handling of private data are ongoing requirements, not deferred until 6.9. Major releases may have a selective in-context walkthrough; routine maintenance should not interrupt users.
