# Alpha 10.6 — Contextual Intelligence

Question-first, authenticated, read-only Alpha. The browser uses local deterministic topic and date rules to suggest one or more categories; the tester may change these selections before approving. The preview callable reads the authenticated tester's planner with the union of selected field masks and returns only bounded context rows with per-context digests. It does not call OpenAI. The contextual callable revalidates authentication, consent marker, date, scopes and message bounds; it re-reads and checks digests before reserving shared provider quota and calling OpenAI. The browser clears conversation history upon new approval, clear or sign-out. Follow-ups reuse unchanged approved context plus bounded recent conversation. The raw context for each call is limited to that call's selected category set; recent chat may contain previously approved facts. No actions, no stored chat, no model tools. The service requests store:false; this is not a guarantee of no provider retention. This personal Alpha is not a commercial privacy implementation.

Supported dates: today and preceding seven days, selected as a single date. Context is limited to a maximum 16 rows and approximately 5,000 characters per selected category; incomplete data and truncation are signaled. Scope inference is heuristic, not an AI router. Review limit and global provider quotas are shared with previous Alpha tests. Existing single-category, sample, and conversation endpoints remain available.

Test: `npm --prefix intelligence-alpha test` and `node test-intelligence-context-ui.cjs`.

Deploy the existing codebase (no new secrets or dependencies):
```sh
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

Use `intelligence-context.html` on GitHub Pages after deploying. Ask "How am I doing today?", approve the selected data, then ask "How many steps today?" and "How many more until I hit my goal?" A new review is required for previously unapproved scopes, a different date, or changed records.
