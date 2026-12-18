# Basecamp Alpha 12.3.0 — Kroger catalog access preflight

Separate read-only Cloud Shell probe. No deployment, Firebase permissions, user OAuth, planner edits, or cart writes. Credentials and application tokens are kept only in the running subprocess, never saved or printed. A ZIP code and product search are sent only to Kroger's fixed official API endpoints. Do not paste credentials into chat, commit them, or enable shell tracing.

1. Sign in at https://developer.kroger.com/ and register the Basecamp test application. Select the public Locations and Products APIs, using the Production environment for live King Soopers catalog data (not a Basecamp production release). Do not request private APIs or customer Cart access for this probe. No redirect URL is used in the client-credentials grant. If the portal requires a redirect URI or registration differs, pause and confirm before creating it.
2. From the repository root, run the simulated regression tests: `node --test integrations-kroger-probe/catalog.test.cjs`.
3. Run the interactive probe in a subshell (the hidden input is not in command history):

```bash
(
set +x
read -rs -p "Kroger Client ID: " KROGER_CLIENT_ID; echo
read -rs -p "Kroger Client Secret: " KROGER_CLIENT_SECRET; echo
export KROGER_CLIENT_ID KROGER_CLIENT_SECRET
node integrations-kroger-probe/cli.cjs
)
```

Choose a ZIP, a returned store and a grocery item. Verify the store, product sizes, regular/promo prices and reported availability. Unknown values are never treated as zero or unavailable. No live success is claimed until this succeeds. For Basecamp, use a later separate owner-only backend identity, narrowly scoped Secret Manager access, and authenticated read-only catalog endpoint before enabling a UI. Customer authorization, selected product matching, reviewed cart transfer, and revocation are separate milestones.

Official reference: https://developer.kroger.com/ and https://www.postman.com/kroger/the-kroger-co-s-public-workspace/collection/ki6utqb/kroger-public-apis

## Alpha 12.3.1 — private owner catalog screen

Live CLI preflight passed on December 18 against the owner's chosen King Soopers location. The isolated callable and browser catalog route now support the same store/product search. No changes to the production Basecamp shell, planner or calendar integration. The OAuth application credentials are held in two dedicated Secret Manager secrets with access granted only to the catalog service account. The service account has Firebase Auth Viewer for live verification of the existing owner UID, but no planner/Firestore/GitHub/AI privileges.

From a fresh checkout of this branch on the owner's authenticated Cloud Shell, run `bash integrations-kroger-probe/deploy-owner-catalog.sh`. It creates only the separate runtime identity and two secrets if not present; existing secrets are reused (never rotated automatically). It reads the owner UID from the deployed personal importer, matches it against the existing calendar probe, and deploys only the new callable. Confirm the prompt values privately; never send credentials to chat. If either existing owner check fails, stop. No unrelated function deployment, Firestore rules change, or new Firebase project.

After deployment and publishing the Alpha UI, open `integrations-alpha/kroger-catalog.html` from the Connections screen, sign in as the verified owner, enter a ZIP, choose a store and search a product. The selected store/results live only in the open page and are cleared on sign-out or page exit. The real iPhone screen and provider-to-browser chain must be tested after deployment; unit tests use simulated provider and Firebase auth responses.
