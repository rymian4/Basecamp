# Basecamp 6.1.1 — Home layout motion

- Lift a tile by its drag handle. Neighboring tiles animate into their new slots as you move, with a floating preview and a dashed placeholder.
- Position from stable grid geometry, including the blank space at the end of a partially filled row. Mixed widget sizes use appropriate horizontal or vertical insertion.
- Hold a tile near the top or bottom of the editor to scroll continuously, without needing to move your finger repeatedly. Scrolling stays within the layout preview.
- Pointer cancellation or Escape restores the pre-gesture draft. Save commits the layout as before; Cancel discards the full draft. Keyboard/Move earlier/later controls use the same order model. Reduced-motion settings skip neighbor animations.
- No schema changes, widget content changes, forced layout reset, or new What's New popup. The 6.1.0 introduction remains available.

The release workflow covers the existing planner/editor regressions, live pointer reorder, rollback, continuous edge scrolling, save/cancel, and mobile browser/demo behavior. Real iPhone touch feel remains a hands-on verification step. The unified size system and purpose-built widget designs follow in 6.1.2 and later.
