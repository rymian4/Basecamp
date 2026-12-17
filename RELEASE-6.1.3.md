# Basecamp 6.1.3 — Home first-launch sizing fix

A returning iPhone user reported tall, stretched 2×2 widgets on initial launch that corrected after switching tabs. Compact Home and editor rows now have explicit fixed cell-height tracks from the first render; only full interactive detail cards can grow naturally. Native cards hidden behind compact summaries cannot affect row sizing. No preference, planner data, or backend changes.

Automated browser coverage includes a fresh app launch using saved mixed-size Home preferences, tab navigation, and narrow/wide phone viewport sizes. Physical iOS verification remains needed. This is a maintenance release without a new popup. Purpose-built overview, weekly progress and Intelligence widgets are next.
