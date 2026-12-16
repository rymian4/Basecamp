# Basecamp 6.0.1 private beta — staging only

Do not share the link or merge this branch until the live Firebase rules, authenticated data isolation, and AI endpoints have been verified on the actual project.

## First run
1. In Safari, visit `beta.html`.
2. Sign in with the already invited, verified Google account.
3. Review the beta notice; the server (not the browser) authorizes the invitation and initializes only that account's empty planner.
4. Take or skip the five-part guided tour, then open the regular app.
5. From the main app page, use Safari Share → Add to Home Screen.

The beta backend is staged separately on `beta-6.0.1-backend`. It preserves the original owner email parameter and adds an optional server-managed extra email list. Never commit actual email addresses, Firebase credentials, or AI keys. Existing owner data and owner-only GPT/Google Cloud sync are deliberately unchanged.

## Go/no-go gates
- Read existing deployed Firestore rules and preserve all required owner paths; ensure only the authenticated, verified enrolled UID can read/write its planner. Deny unauthorized creation, wildcard reads, writes to membership or Intelligence quota/review documents, and cross-account writes. Do not publish a replacement without confirming compatibility and testing in an emulator.
- Deploy the beta Intelligence codebase alone; do not remove or redeploy unrelated owner sync functions. Existing single-owner configuration must stay intact until owner membership and rules changes can be verified safely.
- Enroll the original owner without replacing their saved planner. Create two disposable beta accounts/records with explicit owner approval and verify cross-account denial, unknown/revoked invite denial, no sample data, per-user quotas and the original owner's automations with real Firebase.
- Verify onboarding and Google popup sign-in on iPhone Safari/PWA, reload, sign-out, account switch, AI scope selection and save/refresh. Confirm no previous user's records or AI context leak.
- Review provider terms, privacy notice, beta data export/deletion support and cost monitoring; invite two friends only when all gates pass.

## Scope
Current AI permission remembering is per account and browser, not synchronized across devices. Personal workout/nutrition/health sync jobs are intentionally **not** shared with friends. Friends can use their own planner and optional account-scoped Intelligence once approved; they do not require personal ChatGPT accounts or provider API keys. The guided onboarding is an in-app walkthrough, not a recorded video; record a clean synthetic-account walkthrough after live testing.

## Firebase cutover staging
The beta shell, onboarding, and connected Intelligence pages target `basecamp-app-beta`. The new versioned 6.0.1 assets and editor checksum are separate from the unchanged 6.0.0 release. Classic remains an archived owner-only legacy entry against the original project; it is not reachable through the beta planner navigation. Legacy imports, outstanding drafts, and the original owner's personal scheduled jobs must be reviewed before cutover. AI access choices are re-established for the new project; drafts and preferences are isolated by project and UID. Do not publish this branch before migration and real cross-account checks.
