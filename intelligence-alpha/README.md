# Basecamp Intelligence Alpha 10.3
Server-only, synthetic-data live test. No personal planner records, arbitrary prompt input, tools, actions or conversation persistence.

Deploy from the repository root using your own authenticated Firebase CLI:
```sh
npm --prefix intelligence-alpha install
npm --prefix intelligence-alpha test
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```
Runtime: Node.js 22. At the parameter prompt, enter your exact Google email used to sign into Basecamp. The CLI stores that parameter in the local ignored environment file. Do not commit that file. The existing OPENAI_API_KEY Secret Manager secret is bound by the deployed function; no key needs to be supplied or printed. Do not allow removal or modification of any other function or existing Firestore rules. This config only covers the new codebase.

The endpoint is a Firebase callable with verified Google email allowlisting, exact preset prompt validation and a global Firestore transactional quota (3/minute, 20/day, 200/month UTC). It reserves a slot before the provider request. The usage collection is separate from planner records and stores counters only. Confirm existing Firestore rules deny client writes to basecampIntelligenceAlphaUsage; do not relax existing rules. Quotas mitigate usage but are not a guaranteed monetary cap. The function uses an existing default Firestore database and requires its runtime service account to be able to write the counter document. If it cannot reserve quota, the request fails closed before calling OpenAI.

The default model is GPT-6.1 Terra, subject to API project model availability; requests use a bounded output and store:false. That does not imply zero provider data retention. Client displays generated text, not HTML. No public demo or production app changes.

Tests use mock responses; deployment and live provider access must be verified separately. Use the separate tester page: https://rymian4.github.io/Basecamp/intelligence-alpha.html . No other account should receive live responses.

Official references:
- https://firebase.google.com/docs/functions/callable
- https://firebase.google.com/docs/functions/config-env
- https://developers.openai.com/api/reference/resources/responses/methods/create
