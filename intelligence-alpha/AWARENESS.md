# Alpha 10.5 — Basecamp Awareness (personal, read-only)
Deploy from the existing checkout with the same authorized Firebase CLI, tester email parameter and OPENAI_API_KEY secret. No new dependencies or credentials are needed.

```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-awareness-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```

The preview endpoint reads only the requested fields of the authenticated owner's users/{uid}/planner/main document and does not call the model. UID is derived from the verified auth token; never from the client. No planner writes, notes, IDs, body measurements or medical data are transmitted. Each category/date builds a bounded array of exact reviewed rows. The question endpoint requires the correct review digest and explicit per-question consent, re-reads the same selected scope, rejects changed records and sends only that reduced context and the current question (not prior conversation). The preview/read endpoints share their own quota (10/min, 80/day, 500/month UTC); billable requests share existing global quota with prior Alpha endpoints. Clear or scope change removes the local context. Provider store:false is not a guarantee of zero provider retention. Do not widen user access or add medical data without further privacy and dependency review. Existing production and public demo remain disconnected from personal AI. Verify actual Firebase field-mask behavior, runtime permissions, preview vs production app and first model request live before broader testing.

Test page: https://rymian4.github.io/Basecamp/intelligence-awareness.html
