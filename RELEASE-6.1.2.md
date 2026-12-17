# Basecamp 6.1.2 — One Home grid, multiple tile sizes

- Shortcuts are movable tiles in the same four-column grid as data widgets. Choose 1×1, 2×1, 2×2 or 4×1 for shortcuts.
- Summary widgets support 2×1, 2×2, 4×1, 4×2 or an interactive full card. Intelligence and pinned lists retain their full-card layout while their content is redesigned.
- The ordered cell layout places small tiles on either row alongside squares; larger items reserve the corresponding grid cells. Home and its editor use the same placement algorithm.
- Size controls show each footprint visually. Compact widgets preserve their actual summary or metric; native shortcut actions and full-card detail remain accessible. Module coloring distinguishes commonly used shortcuts.
- Layout order, visibility, card settings, themes, and pins carry forward through the existing account-scoped preferences. No database or backend change.
- This is an incremental improvement and does not trigger a new What’s New popup. The 6.1 Home walkthrough remains available.

The layout reflows in saved order rather than retaining arbitrary empty slots. Physical iPhone touch testing remains a separate check.

Next: 6.1.3 — purposeful Daily overview, This week and Intelligence widgets.
