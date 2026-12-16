# Alpha 10.7.1 — Habits and custom lists

See NUTRITION-ACTIONS.md for the 10.7.2 expansion; existing habit and custom list commands remain supported.

The same authenticated Action Intelligence page now supports five additional closed, locally routed command types in addition to the 10.7 to-do and grocery actions:

- "Complete habit Drink water" — one unique active habit scheduled today.
- "Mark habit Drink water as not done" — explicit same-day not-done outcome. An opposite existing outcome is removed just as in the native app; the review card states if an outcome will change. No implicit toggle.
- "Complete my morning habits" — exact category name, today's active due **pending** habits only, at most 20, preview lists every title and optional scheduled time. Completed and explicitly not-done habits are left unchanged; skipped counts are included. A changed target set invalidates confirmation.
- "Add screws to my hardware list" — one unique existing active custom checklist or shopping list. Adds a native unchecked item with no date, quantity or category. No implicit list creation, no duplicate item names.
- "Check off screws in my hardware list" — unique exact open item in the named checklist/shopping list. Writes only its done flag. Scheduled custom task/habit lists still use their native UI or prior supported actions.

Action previews read only the required planner fields. The server reuses Basecamp's existing date/recurrence and habit-status helpers. Preview proof includes target hashes, specific current outcomes and reviewed update set. Confirm revalidates owner, exact command, expiry, review proof and current data in the existing planner/receipt transaction. The multi-field update uses explicit native FieldPaths and FieldValue.delete only where the opposite outcome exists; a whole batch commits or fails together. The same committed review is replay-safe. No action calls OpenAI or exposes arbitrary model write tools, and context is cleared on success. The new command router is still deterministic, not unrestricted AI understanding.

Deploy the existing codebase:
```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-actions-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

Use https://rymian4.github.io/Basecamp/intelligence-actions.html after deployment. Select an actual due habit and existing custom shopping/checklist list. First cancel a category review and verify nothing changes; then confirm only if every shown habit was completed. Test a single habit's not-done and complete outcomes, add a disposable list item then check it off. Verify native app sync. Existing 10.7 provider/action limits remain unchanged. No new secrets, dependencies, rules or production app code. 

Unit and mocked callable/UI tests plus an actual-source merge logic simulation passed; no live personal records were accessed or mutated by the tests. Actual deployed SDK behavior and mobile rendering remain for the tester to verify. Rules protecting the Alpha usage/review collection still need independent verification before broader access. Concurrent edits to the same occurrence or custom item can trigger existing sync conflict handling; avoid editing the same records on another device during rollout.
