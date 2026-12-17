# Basecamp 6.1 — Home as a personal command center

The 6.1 series is iPhone-first and focused on Home. Build numbers are proposed milestones, not mandatory releases; consolidate where appropriate.

| Build | Focus |
|---|---|
| 6.1.0 | Existing Home grid foundation: shortcut and widget picker, resizing, synced layouts, guided release announcement |
| 6.1.1 | Live drag-and-drop and animated reflow, predictable mixed-size placement, edge scrolling and safe cancellation |
| 6.1.2 | Unified shortcut/widget sizes, flexible mixed placement, including 1×1, 2×1, 2×2, 4×1, 4×2 and flexible full-width cards as appropriate |
| 6.1.3 | First-launch Home geometry fix, fixed cell rows for compact widgets |
| 6.1.4 | Purpose-built Daily overview, weekly progress and Intelligence widgets; meaningful metrics and actionable priority items |
| 6.1.5 | Fitness and Nutrition widgets |
| 6.1.6 | Life and Health & Wellness widgets |
| 6.1.7 | Per-widget content and appearance preferences; preserve existing customization |
| 6.1.8 | Widget gallery and direct Home editing experience, onboarding and optional walkthrough refinements |
| 6.1.9 | Bottom-sheet widget details, named task and habit check-offs, stable Home scroll |
| 6.1.10 | Final Home quality pass: responsive layouts, long names and empty states, consistent previews, accessibility and persistence |

## Design requirements

- One four-column grid; shortcuts belong to the same layout as data widgets. Allow users to mix sizes on a row and place their controls where they are most useful.
- Give each widget size a purposeful design, not an oversized summary sentence. Use real recorded values, meaningful progress and appropriate empty states; no fabricated goals or records.
- Let users act directly on relevant tasks, habits, meals and workouts when the native action supports it; preserve existing detail views.
- Preserve visibility, order, pins and content preferences across releases. Edits stay in a draft until Save, with Cancel and reset. Provide keyboard and touch-friendly movement.
- Maintain Basecamp's own colors, typography, module cues and accessibility; phone home screens are a conceptual inspiration rather than an exact UI reproduction.
- Keep a useful personalized default and support larger screens later.

## Selective announcements

Only noteworthy releases announce automatically. Routine 6.1.x maintenance should not interrupt users. Make significant functionality discoverable through a short “What's new” summary and optional in-context walkthrough; retain release history and walkthrough access in Settings. Preserve account isolation and avoid interrupting active workouts, editing or onboarding.

After 6.1.10, pause the production feature series for a separate Integrations Alpha. Real-device iPhone validation is ongoing. See ROADMAP-6.X.md.
