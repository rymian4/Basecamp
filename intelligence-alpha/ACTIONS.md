# Alpha 10.7 — Action Intelligence (foundation)

See LIFE-ACTIONS.md for the 10.7.1 expansion and current test steps. The three actions described below remain available.

Personal, allowlisted Firebase Alpha. The public sandbox stays offline and production code remains unchanged; confirmed actions do change the signed-in tester's real synchronized planner.

- Supported: add a one-time to-do (today, tomorrow or an ISO date); complete one unique open due/overdue one-time to-do by exact name; add one new grocery item in Other. Duplicate names/dates, ambiguous or changed targets, future completion targets, recurring items and habits are not mutated. The initial 10.7 implementation had no deletion, logging, bulk actions, notifications or workout/meal changes. 10.7.1 adds bounded category habit check-ins and custom list actions.
- The local command router recognizes supported requests before the read-only OpenAI chat path. No model or provider request is used for action preparation or execution. Users see the exact proposed description and must confirm. Model output is never authorized to write.
- Preview reads targeted fields only and stores a per-user review ID, expiry (five minutes), hashes and receipt status in the existing Alpha usage collection. It holds no raw command or planner values. Only one review is current per user across devices. Confirm independently validates the tester's verified Google account and exact closed command schema, re-reads the latest planner in a transaction, verifies the reviewed mutation, and writes only the specific reviewed native field(s) plus the receipt atomically. A retry of the same current committed review returns the receipt, not another mutation. A new review replaces the old receipt. Unrelated changes are preserved, and no action writes the entire planner.
- Commands and receipt text are not sent to OpenAI as conversation history. Successful changes clear approved read context and recent model history so later answers review current data. Clear/sign-out clears the UI; closing does not undo a previously confirmed or interrupted commit. No additional secret, provider action costs or npm dependencies.
- Provider quota: 10 requests/minute, 100/day, 1,000/month; context review quota (including checks): 25/minute, 250/day, 2,500/month; separate action quota (preview and confirm calls): 20/minute, 100/day, 1,000/month. All UTC counters persist in the existing usage collection. Quotas are not a billing cap.
- Before broader testing, verify Firestore rules prohibit client writes to basecampIntelligenceAlphaUsage. Rules and deployed SDK behavior have not been verified here. The server uses Admin SDK, exact authenticated UID and existing tester allowlist; do not widen rules or allowlist. Production currently treats the grocery array as a single merge field, so avoid concurrent unsynced grocery edits across devices; the app can pause sync on a two-sided grocery conflict rather than lose changes. Test with a unique disposable to-do and grocery item and check the real app after each confirm.

```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-actions-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

Test client: https://rymian4.github.io/Basecamp/intelligence-actions.html
- "Add a to-do to Basecamp action test today" → review, cancel first, then confirm. Verify in live To-Dos.
- "Mark Basecamp action test as done" → review exact date, confirm. Verify checked.
- "Add eggs to my grocery list" → review name, confirm only if desired; if already present, choose a different item. Verify in Groceries.
- "How many steps today?" → existing reviewed context chat remains supported.

The tests use mocked Firebase SDK/transactions and browser/auth/callables plus unit tests. No live personal records were read or modified by our tests. Actual Firebase deployment, mobile rendering, and sync require tester verification.
