# Alpha 10.7.2.1 — Conversational meal logging

Examples:
- "For dinner I had a carne asada burrito" → proposes a described eaten meal.
- "I had a Wendy's spicy chicken sandwich and medium fries" → asks for the meal type; the combined description remains one meal record. It does not invent or look up verified restaurant values.
- "I ate a burrito for lunch yesterday" → explicit dated eaten meal.
- "Unlog it" or "Undo that meal log" → targets the last confirmed meal log in the current chat; review exact meal/date and confirm status back to Planned. If no last log is remembered, ask for an explicit type/name ("Unlog my lunch", "Unlog carne asada burrito"). The remembered receipt is cleared on clear/sign-out or a subsequent non-log action. Unlogging does not restore a previous replaced meal or remove a saved library copy.

The local command router recognizes supported food-report phrases. No-type descriptions open a compact meal selector with date, editable description, and optional nutrition/library controls. Type-specified descriptions proceed directly to review. Default today is local device date, prior seven days supported; future eaten meals blocked. User can edit review details, enter known values, opt to save a reusable library entry, or choose to keep the existing plan.

Server validates the exact new command schema and reads only mealEntries/mealLibrary for preview. A unique matching planned meal is logged without duplication. Same-name, same-type eaten meal is rejected. A unique exact saved library match supplies native details and recorded nutrition, not an estimate; multiple saved matches are not silently chosen. With exactly one differently named planned meal of the same type and no eaten meal of that type, review explicitly proposes replacing it in the same slot. Keep planned instead adds a separate eaten entry. Multiple matching planned meals are rejected; if multiple differently named planned meals exist, a new entry is proposed and the plan remains unchanged. Date and slot ordering preserved. Library saving is optional and avoids duplicate saved names. Review and confirm retain exact target/source/matching-set proofs, no arbitrary write paths; status, native meal record, optional new library entry and receipt are written atomically. Unrelated records and other days preserved. A retry of a committed review does not duplicate the meal.

Optional estimate: the user explicitly selects Estimate nutrition during an action review, with the notice that only the food description is sent to OpenAI. The server verifies owner and exact consent envelope, reserves existing global model quota, calls the existing Responses provider with the food description alone (store:false, no tools, no planner/date/goal/conversation), and accepts only four bounded numeric-or-null totals. No current restaurant-label retrieval or personalized diet advice; results are approximate and can fail. Estimated values then trigger a new review, with native macroSource "estimated". User can use manually entered nutrition instead (macroSource "user-provided"); unknown macro fields stay unknown. Editing an estimate retains estimated provenance; changing the description clears the prior estimate, and clearing values lets users enter their own. No estimate is required to log. Estimates do not execute any writes and are not verified restaurant nutrition. Optional library copy preserves source label. Provider quota and existing review/action counters are unchanged; estimating alone consumes a global model request. No new secret, dependency or production code change.

Deploy:
```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-actions-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

Test Alpha 10.7.2.1 at https://rymian4.github.io/Basecamp/intelligence-actions.html. Try both explicit meal type and omitted type, cancel a review first, check actual record only after confirmation, then ask "unlog it" and confirm Planned. Test optional estimate with a disposable meal, and check source status before confirming. Test keep-plan and library opt-in on disposable data. Automatic post-log portion-adjustment follow-ups are not implemented; edit the actual meal in Basecamp for now. 

71 automated backend tests and simulated browser flows passed; production merge code simulation preserved the meal/library copy alongside unrelated changes. No live personal records were accessed or altered during tests. Actual deployed Firebase, OpenAI estimate quality, and mobile UI still require testing; rules preventing client writes to the usage/review collection need independent review before broader access. Avoid simultaneous edits to the same meal. Public Alpha sandbox remains offline and production code untouched.
