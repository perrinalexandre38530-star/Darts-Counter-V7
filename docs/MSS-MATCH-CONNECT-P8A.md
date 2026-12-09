# MSS MATCH CONNECT LIVE — P8A (ZIP 103(2))

## Installation

Deploy the changed frontend and Cloudflare Pages Functions together. Uses the existing private `USER_DATA_BUCKET` R2 binding. No Supabase migration, new secret or Edge Function deployment. Existing R2 spectator publications must be refreshed through the normal competition save/sync workflow after deploying this patch, because the new public snapshot records each fixture's effective LIVE format. Do not delete the old tournament or generate a new QR to do so. If the publication fails, resolve the existing spectator synchronization error first.

## Use

1. Open a published X01 legs competition on the organizer's HTTPS device with its existing private publication key.
2. ADMINISTRATION → match → Saisir → MSS MATCH CONNECT · Import externe → MATCH CONNECT LIVE · RELAIS MANUEL → ACTUALISER LE LIVE.
3. Select the scoring app and enter the actual starting score, legs won, optional remaining scores (both players), last visits (0 is valid) and active player. Publish the score. No account credentials or raw provider payload are accepted by this endpoint.
4. The public competition view reads the provisional overlay on its existing refresh cycle (normally 15 seconds). The organizer sees their own update in match cards. Other local organizer devices do not automatically poll this overlay in P8A.
5. At the winning leg count, clear remaining scores and active player; publish as awaiting validation. Confirm the official result with the existing result workflow. The provisional overlay is excluded from official standings, match history, qualification and statistics. It is hidden on completion, fixture revision/player changes, explicit stop or after 15 minutes without an update. Reopen/restart with a fresh state read if necessary.

## Contract and safety

`POST /api/public-competitions/<publicId>/live` uses the existing `x-competition-publish-key` capability, never included in public URLs. Actions `state`, `publish`, `stop`; require the fixture ID and ordered participant IDs; writes require the expected revision. `publish` takes the explicit `LiveDraft` from `src/lib/matchConnect/live.ts`. The server validates the published per-fixture BO and legs format, whitelists fields and writes a separate R2 ledger with conditional ETag writes. There is a 2-second minimum write interval per fixture and a 64-active-match cap. Expired and stopped entries are not publicly returned; revision tombstones remain in R2 until competition data is removed (no automatic object purge in P8A). The normal public GET adds `record.externalLive` as a read-only optional overlay; a LIVE storage failure does not hide official results. Separate GET `/live` is also read-only. The public view exposes only the provider label, provisional score information and existing fixture identifiers (no external account ID, credential, reports or proof image).

P8A is a manual relay, not an actual integration with DartCounter or any third-party live API. No guest live write, no automatic scoring, no live sets, no native Android bridge, no full per-dart feed or averages yet. The future provider adapter must authenticate separately, bind the external match to the fixture and emit normalized snapshots. Never share the organizer key with a third-party application. TV views using the public tournament page display the same overlay; dedicated TV runtime is not independently modified/tested. Live traffic uses R2 and Pages requests; no promise of zero cost. No new polling loop for public network requests.

## Tests

`tools/test-match-connect-p8a.ts` validates payloads, zero vs unknown, fixture identity/version, expiry, format, final state, access control, concurrent writes (simulated R2 ETags) and isolation from the public official snapshot. Run with the project's TS regression runner or a TS transpiler with Node module resolution. Also retested P1, P6, P6B/C/D, P7/A/B via transpilation. Full application build, real R2 and actual provider/device tests remain necessary.
