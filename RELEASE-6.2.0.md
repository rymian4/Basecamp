# Basecamp 6.2.0 — Intelligence
The production planner opens the new native Intelligence experience for the verified owner, using the existing signed-in planner account. The same-origin parent makes authenticated requests; the embedded chat receives no Firebase credential. Classic remains available, and other beta accounts retain Classic. The new native backend is still owner-only. External ChatGPT and Claude connection grants, planner data and existing automations are unchanged.
 
## Access
- Choose a preset or customize the exact permissions. Settings > Intelligence permissions opens the same editor without starting a chat.
- Saving choices is optional and explicitly confirmed. Saved permission templates expire after 30 days, can be forgotten, and do not authorize requests or start sessions. Session consent is separate and explicitly required. Older local preferences are not silently migrated.
- Sessions last 10 minutes; every mutation still requires exact reviewed confirmation. Saving or forgetting account choices invalidates existing native sessions and pending reviews; active pre-6.2 sessions must restart.
- Existing Firebase sign-in is accepted by the owner-only native handler after revocation, active user, verified email and UID checks. External OAuth retains its existing recent-authentication requirement. No new IAM access.
- Older backend versions fall back to Classic, with the previous New preview available while the backend is updated.

## Deploy
From the existing Cloud Shell checkout:
```sh
(
  set -e
  cd "$HOME/basecamp-chatgpt-1240.hEVLUC"
  git pull --ff-only origin main
  BASECAMP_ENABLE_NATIVE_INTELLIGENCE=1 bash integrations-assistant-link-alpha/deploy-native-1290.sh
)
```
This deploys only the native Intelligence function. No connector recreation, calendar deployment, Firestore migration or permission expansion is required.

## Owner smoke test
1. With the production iPhone PWA signed in, update to 6.2.0 and open Intelligence. Confirm no separate sign-in.
2. Pick a preset, save choices and start a session. Ask for a saved workout and check the result. Close and reopen: choices should load, but a fresh session must start explicitly.
3. Request a disposable task preview, cancel it and check nothing saved. Retry, confirm the exact review, and verify the planner refresh.
4. Open Settings > Intelligence permissions. Forget saved choices, reopen Intelligence and confirm no choices are preselected. Verify Classic works.
5. Verify another beta account still receives Classic. Do not broaden native access before testing isolation and cost controls for invited testers.
