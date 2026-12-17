# Basecamp 6.1.9 — Home detail sheets and finishing pass

- Compact widgets open the original interactive full card in a bottom sheet on mobile. Closing returns to the same Home layout and scroll position; explicitly configured full cards stay inline.
- To-do and habit widgets show the count and next item without a generic completion button. Open the sheet to check off the exact named task or habit; remaining records and dates are preserved.
- The detail sheet has a fixed, opaque header, independently scrolling body, Safe Area padding, reduced-motion support, Escape dismissal, and focus restoration. Native task/meal/workout actions remain available.
- The Home walkthrough and release history explain this change. No automatic release popup.
- Regression coverage includes mobile bottom alignment, stable grid geometry, same scroll position, named completion and stale-click safety. Physical iPhone/PWA verification remains outstanding.
