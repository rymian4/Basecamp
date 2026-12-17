# Basecamp after 6.1 — Integrations Alpha first

**Decision:** Finish 6.1.10, then pause production feature releases while evaluating Apple Calendar and Kroger / King Soopers in a separate integrations alpha. Production 6.1 stays available to beta users. No integration credentials, experimental writes, or schema changes in the 6.1.10 release.

## Proposed Alpha 12

| Milestone | Scope |
|---|---|
| 12.0 | Account-scoped connection framework, settings, explicit authorization, secure server-side credentials, mock providers and test environment |
| 12.1 | Apple Calendar feasibility: validate private iCloud access for the web/PWA; native EventKit is a separate native-app option. Start read-only in effect, with calendar selection and explicit consent. No public calendar sharing requirement. |
| 12.2 | Selected events in Life agenda, Home calendar widget, date/time zone correctness, recurrence, event refresh, account isolation and disconnect |
| 12.3 | Kroger developer setup and OAuth, King Soopers / preferred store, product lookup and clearly labeled store-dependent details |
| 12.4 | Match grocery list entries to products and quantities, user review, explicit transfer to an authorized Kroger cart; checkout stays with Kroger |
| 12.5 | Robust token refresh/revocation, duplicate prevention, failure handling, privacy, testing and criteria for promotion |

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
