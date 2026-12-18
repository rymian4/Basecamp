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
