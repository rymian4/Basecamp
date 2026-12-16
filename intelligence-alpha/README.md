# Alpha 10.3 - Intelligence provider (staged, not deployed)

This standalone server-only OpenAI Responses API adapter is the first component for the live sample-data test. It has no Firebase or browser dependencies, no API key, no personal data, no tools and no data writes. The public 10.2.1 preview and production are unchanged.

Run mock tests with Node 20+:

```sh
node --test intelligence-alpha/openai-provider.test.cjs
```

The provider accepts only four enumerated sample prompt IDs, maps them to fixed fictional context server-side, limits output, disables response-object storage, and maps timeouts and provider errors to generic messages. It uses GPT-6.1 Terra, a configurable server-side model; account availability still needs a live check. No API request is made by these tests. Setting store=false does not guarantee zero retention; review provider processing and retention terms before adding personal data.

Before deploying the next component:

- Use the existing OPENAI_API_KEY Secret Manager secret in project meal-planner-e6f56. Never write the key into source, GitHub, client config or logs.
- Add a separate authenticated callable entry point, with an explicit tester allowlist, transactional persistent request caps, bounded concurrency, and ingress validation of the exact sample prompt schema. Deny unidentified callers and every other payload without calling the model.
- Keep the public sample-only iframe network-disabled; expose the live test in a separate authenticated surface, explicitly labeled live synthetic mode. Render model output as text, never HTML.
- Run unauthorized/quota/invalid-input tests and a single actual provider request from the authorized tester before reporting a live deployment.
- Do not attach real account records, send free-form potentially personal user content, enable actions or release the endpoint to friends without additional review and consent.

Official reference: https://developers.openai.com/api/reference/resources/responses/methods/create
Model: https://developers.openai.com/api/docs/models/gpt-6.1-terra
