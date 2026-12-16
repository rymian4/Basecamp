# Basecamp Intelligence Alpha 10.4 (historical)
See ACTIONS.md for current 10.7 deployment and write-action test details.

Separate read-only synthetic conversation and 10.3 preset endpoints. The public preview and production app remain unchanged. Neither endpoint loads personal records or performs actions.

Update the existing Cloud Shell checkout and deploy this isolated codebase:
```sh
git pull --ff-only
npm --prefix intelligence-alpha test
node test-intelligence-conversation-ui.cjs
npx -y firebase-tools@latest deploy --project meal-planner-e6f56 --config firebase.alpha.json --only functions:basecamp-intelligence-alpha
```
No new secret, account, or dependency is required. The existing tester email parameter and OPENAI_API_KEY secret remain configured. Do not authorize deletion of unrelated functions or changes to Firestore rules.

Both endpoints share the verified Google tester email allowlist and the existing global persistent UTC quota (10/minute, 100/day, 1,000/month as of 10.7). Only reserve quota after validating request/auth. The conversation endpoint requires explicit session consent, exact sample-scope payload, alternating user/assistant turn history, maximum 800 characters per user message and 8,000 total history characters, and rejects obvious credential/email patterns. These checks cannot reliably detect all private information. No Basecamp chat transcript is persisted; each request sends bounded recent context to OpenAI with store:false. Provider processing/retention is governed by its own terms. Clear or disable only clears local conversation state. The model has no tools, no real account records, and no actions. Rendered replies use text nodes and local formatting.

Before expanding to personal data, verify Firestore rules deny client writes to basecampIntelligenceAlphaUsage, review dependency advisories and provider data terms, design selected-field/consent controls and user isolation, then test with explicit permission. Quotas are mitigation, not a hard billing cap.

Live test: https://rymian4.github.io/Basecamp/intelligence-conversation.html
Preset test: https://rymian4.github.io/Basecamp/intelligence-alpha.html

Tests are simulated, not a live deployment or model call. The separate conversation UI test uses a mocked DOM/auth/callable; mobile browser layout and actual Firebase/OpenAI responses need live verification.

## Private beta (new Firebase project)
The dedicated beta runtime account is `basecamp-ai-runtime@basecamp-app-beta.iam.gserviceaccount.com`. Grant it `roles/datastore.user` in the new project and `roles/secretmanager.secretAccessor` only on `OPENAI_API_KEY`. Do not grant the beta AI runtime access to the private GitHub sync token. Deploy this branch only against `basecamp-app-beta`, with the owner email as `BASECAMP_ALPHA_TESTER_EMAIL` and no additional emails until approved. Do not deploy it against the original project.
