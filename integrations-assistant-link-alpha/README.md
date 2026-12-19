# Alpha 12.4.1 — Basecamp assistant account linking

Authentication-only owner alpha for ChatGPT and Claude. Both 12.4.0 demo
endpoints and production 6.1.15 remain unchanged.

## Separate resources
- MCP: https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/mcp
- OAuth issuer (static RFC 8414 discovery): https://basecamp-ai-link-252782198398.web.app
- Hosted sign-in/consent and connection management:
  https://rymian4.github.io/Basecamp/assistant-link-alpha.html
- Exclusive function codebase and service account; root-level OAuth discovery
  metadata is served as a static JSON file by the isolated Hosting site. All
  dynamic MCP, consent, and OAuth endpoints use the verified Functions gateway
  directly because the Hosting-to-Cloud-Run rewrite returned a Google edge 404.
  The protected-resource challenge advertises the exact resource metadata URL;
  its resource identifier and all token audiences match the new MCP URL.
- Only the existing verified beta owner's Firebase identity is accepted.
  The deploy script reads the configured owner email without printing it.
  Google sign-in is the UI path for this alpha.
- Dedicated service account has only the project-level Firebase Auth
  `firebaseauth.users.get` permission for account status and revocation;
  bucket-scoped object access and secret-scoped signing-key access. This
  identity permission is project-wide, not limited to one account by IAM.
  Application code limits every verified login and link to the configured owner.
  No planner Firestore IAM permissions, Firestore writes, or data tools.
- New private GCS bucket holds code-consumption and link metadata, including
  Basecamp UIDs and category preferences, token hashes, expiry and revocation.
  No Firebase ID/refresh tokens or raw OAuth access/refresh tokens stored.
  Unauthenticated registration and authorization do not write state.
  Conditional generation writes prevent replay and concurrent overwrite.
  Consumed code state expires in two minutes, is deleted after one day;
  link expires at 30 days absolute and bucket lifecycle deletes it after 45 days.
  Revocation replaces the record with a tombstone. No public or client access.
- Dedicated Secret Manager key; no application/provider API keys.
- New Hosting, Functions, Secret Manager and storage resources can incur usage
  charges; max 1 function instance, scale to zero, no scheduled jobs.

## Contract
Use dynamic registration (DCR), public clients with PKCE S256, resource
indicators, exact ChatGPT stable and Claude callback allowlists, issuer
identification, short-lived signed access tokens, rotating refresh tokens,
and independent per-provider revocation. The only scope is `basecamp:link`.
Category preferences are optional and grant no planner read permission. Future
data scopes will require explicit new consent and separately audited data access.
Only `basecamp_link_status` is exposed; its response never includes a UID or email.

## Deploy and test

From the existing 12.4.0 checkout after pulling main:

```sh
bash integrations-assistant-link-alpha/deploy.sh
```

The script runs tests, provisions isolated resources, deploys only one named
function and one separate Hosting site, and verifies public OAuth discovery,
both callback registrations, and rejection of unauthenticated MCP access.
Verify the GitHub Pages consent page is live before testing link flow.

Use OAuth + automatic registration in each assistant with the new MCP URL.
ChatGPT can use a separate private alpha plugin; Claude Free has one custom
connector slot, so replace the demo connector only when ready. Both old demo
and new backend remain independent; to return to the demo use the old URL and
No sign-in, never use No sign-in for the new endpoint.

In each assistant: "Check my secure Basecamp connection." Expected:
linked true, correct provider, optional category preferences, realDataEnabled
false, writesEnabled false, permission basecamp:link. Then visit the management
page and disconnect one provider. It must stop working while the other remains
connected. Reauthorize as desired.

## Limits
Local tests simulate auth and GCS CAS with in-memory adapters and real SDK
auto/legacy MCP transports. Live Firebase Auth/Storage/Hosting integration and
vendor OAuth compatibility need manual validation; do not promote real-data
tools until tested and independently security-reviewed. No production routes,
default hosting or planner security rules changed. No general user onboarding yet.
This is a narrowly scoped private alpha, not a general-purpose OAuth provider.
