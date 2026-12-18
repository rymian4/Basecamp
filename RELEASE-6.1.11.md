# Basecamp 6.1.11 — Intelligence date accuracy

- Chat, reviewed contextual chat and prior-action discussion pass a separately validated local civil date to the provider. The reviewed data date/range is not the current date. No new permissions, external integrations or storage required.
- A personal recommendation for tomorrow's workout reviews up to seven days of recent training and tomorrow's existing plan in the already-selected Fitness category. Straight lookup requests remain narrow; no write or additional category is granted.
- Existing builds continue to work against the updated callable functions. Deploy the updated three chat functions from the companion backend branch before publishing this UI release.
- Regression coverage reproduces the Colorado/UTC boundary reported December 17 and checks DST, year rollover, multiple time zones, explicit dates, scoped review and strict server authorization.
- No automatic announcement for this maintenance build. A real signed-in provider response and physical device retest remain to be verified after deployment.
