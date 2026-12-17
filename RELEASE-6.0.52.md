# Basecamp 6.0 closeout — 6.0.52

The 6.0 release series is focused on a dependable mobile-first private beta. This final stabilization build consolidates the remaining polish without changing the underlying planner payload, Firebase project, access rules, schema, or deployed AI functions.

- Home: actionable overdue priorities, distinct upcoming and progress sections, and less unnecessary redraw during active use.
- Notifications: upcoming before flexible today items; fixed header with independently scrolling content, retaining scroll position and focus when reminders update.
- Sync: offline state is explicit, manual saves wait for connectivity, unsaved drafts remain recoverable where browser storage is available, and the UI explains when storage is unavailable.
- Intelligence: automatic briefings do not start offline; cached briefings stay readable. Chat keeps unsent messages and blocks confirmation while offline. A lost connection does not imply a previously dispatched save failed.
- Release communication: a short, grouped What's new sheet is available under Settings → Help. Noteworthy updates may announce once for returning users on a device/account, after the editor is ready and safe to interrupt. New onboarding and deep links are not interrupted. Routine future builds need not have an announcement. 6.1 will add optional interactive walkthroughs.

## Validation and rollout

Run the 6.0.52 regression workflow on the release branch before promoting the exact tested commit to main. It checks the release shell, unchanged editor payload, notification and briefing logic, onboarding, privacy/scope boundaries, demo at a mobile viewport, and the pinned Intelligence client/backend fixtures. The fixtures do not verify live Firebase data or currently deployed rules. Check the signed-in installed iPhone PWA and actual account sync manually before expanding beyond the private beta. A previous verified build remains available in the repository for rollback.

The next feature release is [6.1: Personal command center](ROADMAP-6.1.md). The customizable Home grid and feature walkthrough are intentionally deferred to that release.
