# Alpha 12.4.0 — Personal ChatGPT (synthetic proof of concept)
- Separate, stateless, bounded Streamable HTTP MCP endpoint using official TypeScript SDK.
- Three explicit read-only synthetic tools; strict allowed inputs, fixed sample date, no user identity, no data-store access, no writes, no secret or provider dependency.
- Alpha Connections guide and version banner link to the test. Apple Calendar and Kroger implementation remain unchanged. Production is still 6.1.15.
- Cloud Run deployment is intentionally separate and manual. Dedicated runtime account gets no project data roles. Server enforces exact host and allowed origin, rejects credentials, bounds requests and scales to zero with one-instance cap. Public invoke intentionally exposes only fictional records; infrastructure costs may apply.
- Next: verify a real ChatGPT call in the owner's account, then design OAuth and per-user scopes. Public listing, ChatGPT subscription usage and actual account access are not implemented.
