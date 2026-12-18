# Integrations Alpha 12.0

This is an isolated, session-local sandbox of the verified Basecamp 6.1.10 planner. The production app and release files remain unchanged. Use **Connections** or native **Settings → Integrations → Connections · Alpha** to open the sheet. Sample profiles A and B have independent connection grants and fictional grocery-list examples. Switch profiles, select permissions, save, check, disconnect and reset. Closing the browser session may discard this test data. No real provider or account is contacted.

## Release scope

- Shared connection descriptors, explicit allowlisted mock grants, connection state, checks and disconnect.
- Profile-scoped fixture storage and sandboxed planner with its original local-only message bridge.
- Phone-first connection sheet with a stationary header and a scrolling body.
- Automated unit, planner composition and browser regression checks.

## Contract for subsequent alpha builds (not deployed in 12.0)

The identifiers in this sandbox are Basecamp semantic permissions, not vendor OAuth scope strings. A real integration backend must translate them to the narrow provider permissions actually supported. Production must never trust a client-supplied UID, simulated grant, or client-side connection status.

Proposed account-scoped server operations:
- List connections: sanitized provider/status, granted semantic scopes, last successful sync/check, and user-actionable error category.
- Start or change authorization: authenticated request, user-selected permissions; server-issued expiring, single-use state bound to the authenticated account and redirect. Use PKCE where supported.
- Complete authorization: validate callback state and provider response; verify account ownership and requested scope; store secrets in server-only protected storage, never client planner documents, browser storage, logs, or AI prompts.
- Check/refresh/sync: authenticate and authorize the account on every call; enforce granted scopes server-side; handle expired tokens and revoked grants; reject stale responses after connection replacement or disconnect.
- Disconnect: revoke access where supported, delete credentials and stop background sync; clarify how previously imported items are handled separately.

A real Apple Calendar implementation requires feasibility work because browser access differs from native EventKit. Start with a narrow read-only agenda; no calendar writes in this alpha foundation. Kroger/King Soopers requires registered developer access and verified OAuth support; start with store and product lookup, then reviewable grocery-to-cart transfer. Purchases and checkout stay with the retailer. No real OAuth endpoints, access tokens, calendar events, retailer inventory, or payment operations exist in 12.0. Before beta, validate account isolation, provider revocation and refresh, consent and retention behavior with real sandbox/test accounts.
