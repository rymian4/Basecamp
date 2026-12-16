# Alpha 10.7.2 — Nutrition Intelligence

See DESCRIBED-MEALS.md for the 10.7.2.1 conversational food logging and optional estimated nutrition expansion; prior exact planned/library commands remain supported.

The owner-only Alpha uses the same authenticated preview/confirm callables and closed local command router. Five new actions support native dated meal records.

- "Log my lunch" / "I ate my lunch": log the unique matching planned meal as eaten. Confirm card shows exact meal, date, and recorded nutrition (missing values remain missing). Log only when the user has actually eaten the planned meal.
- "Unlog my lunch" / "Mark lunch as planned": reverse the eaten status without removing the meal details.
- "Remove my afternoon snack" / "I skipped my afternoon snack": remove only a unique matching unlogged planned meal. Eaten records are protected from remove or swap.
- "Swap tonight's dinner for Chicken and rice": replace an unlogged planned meal with a uniquely named saved meal, retaining date, slot, meal type and order. Copy validated saved notes, recipe, portion and existing macros/source; no nutrition estimation or stale old meal macros. Review shows both old and new meal. Use the exact name from the library.
- "Plan Simple soup for breakfast tomorrow": schedule a uniquely named saved meal, with a specific standard meal type and a new native extra-UUID slot. Refuses an already occupied meal type; swap or use the normal editor for multiple same-type meals.

Dates default to the device's local today. Today/yesterday/tomorrow, tonight, possessive date phrases and explicit YYYY-MM-DD dates are recognized. Server validates today and limits dates to seven days on either side of today; unlog/log cannot target future dates, scheduling cannot target past dates. Match by meal type or explicit exact meal name (e.g. "Log meal Chicken wrap"); ambiguous results are rejected, including multiple same-type slots and duplicate library names. No unplanned meal generation, nutrition advice, quantity/portion editing or automatic macro estimation; the actual editor remains available.

Preview selects only mealEntries and (for saved-meal actions) mealLibrary; it never calls OpenAI. Review stores hashes/receipt metadata, not nutrition records. Confirmation revalidates auth, exact command, expiry, target/source hashes and current occupied slots with existing atomic transaction. Log/unlog changes only status, removal deletes only the exact dated entry, swaps replace only that entry, scheduling creates only its new entry; explicit FieldPaths preserve other meals and days. Existing native mealOrder is not changed, matching Basecamp's normal removal/scheduling logic. Repeated confirmed reviews are replay-safe. Read-only consent/context is cleared after success so later questions review fresh data.

```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-actions-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

Test client: https://rymian4.github.io/Basecamp/intelligence-actions.html
- Use a disposable planned meal to test log, then unlog if it was not actually eaten.
- Preview a planned snack removal; cancel first, verify unchanged; confirm only if genuinely skipped or disposable.
- Swap a disposable planned meal with a real saved meal: confirm previous and replacement names, date, type and recorded values. Verify meal order and status.
- Plan a saved meal into an empty meal type, then verify in Home/Nutrition. No real data changes happen without tester confirmation.

Existing provider/action/context limits and credentials stay unchanged. Unit/mocked callable and UI tests passed (62 backend tests), as did a simulation using production merge, meal-order and logged-nutrition functions. The deployed SDK, mobile UI and actual sync need the tester to verify; no live records were accessed in tests. Same-slot concurrent changes can prompt native sync conflict recovery, so avoid editing the same meal simultaneously. Alpha review/usage collection client-write rules still need independent verification before broader access. Production source and public sandbox network isolation are unchanged.
