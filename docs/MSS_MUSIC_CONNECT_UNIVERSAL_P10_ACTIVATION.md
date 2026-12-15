# MUSIC CONNECT UNIVERSAL P10 — simplified public activation

Base: Darts-Counter-V7(21), P9. Existing Windows/Android native source, controls, auto/manual recognition and YouTube/Deezer availability are preserved. No new npm dependencies, native build or changes to the header, backup/sync or existing Cloudflare configuration.

## Web: activate once for all users

This does not magically enable AudD. The project still needs its own service token and explicit permission to use the service. AudD offers a trial of 300 requests where eligible; it is a paid recognition service after the trial. See https://docs.audd.io/ and https://audd.io/pricing/ and confirm the applicable terms, audio processing/privacy and hard provider-side spending cap before enabling. Do not send private audio or share the API token with clients. The UI explains that a user-authorized 10-second audio sample goes to AudD, not video.

1. Create/get the project token at https://dashboard.audd.io/ and set `MSS_AUDD_TOKEN` as an encrypted production secret in Cloudflare Pages > multisports-scoring > Settings > Variables and Secrets. Never put it in `wrangler.toml`, source, logs or a VITE variable.
2. In the existing `[vars]` section of `wrangler.toml` (the project declares this file its source of truth), set `MSS_MUSIC_RECOGNITION_PUBLIC = "true"` after confirming the terms and cost cap. Deploy the patched frontend and Pages Functions using the existing release process. The patch deliberately does not enable public access on the owner's behalf.

No new D1 database/schema provisioning is necessary on the supplied base: the dedicated `MSS_MUSIC_RECOGNITION_QUOTA` binding remains preferred, but in its absence the service reuses the already configured `CHALLENGE_DB` binding, creating only its own `music_recognition_quota` table with `CREATE TABLE IF NOT EXISTS` after opt-in. It never writes to challenge, profile, backup or sync records. A dedicated DB is still supported. Do not switch bindings or delete the quota table without reviewing outstanding provider spend, because that would change the persistent quota state.

Default limits: 20 requests/day globally, 12/day per keyed IP bucket, 250 requests total globally, and the existing five per browser capture session. Optional positive integer variables `MSS_MUSIC_RECOGNITION_DAILY_LIMIT` (max 1000) and `MSS_MUSIC_RECOGNITION_TOTAL_LIMIT` (max 100000) allow the owner to adjust caps intentionally. Invalid limits disable recognition. The lifetime counter survives daily cleanup and deployments; failed upstream requests count too. The new lifetime counter counts requests since this version, not past provider usage or use of the token elsewhere; choose a lower cap if earlier requests were consumed. Do not treat the cap as a guarantee of zero cost. A daily/global limit is not a defense against all public abuse; provider spending limits and edge rate limits are still recommended.

### Public acceptance — no developer tools for users

Open the public MSS center of control > Music Connect Web. Use the new **Vérifier le service** button if necessary. Readiness is distinguished from a network problem, disabled service, missing setup, quota storage unavailable, daily limit or exhausted total budget. A ready status verifies configuration and quota access only; it is not proof of working AudD credentials or a successful match.

- Play music in another Chrome/Edge tab, press **Détecter maintenant**, choose only that tab with its audio, verify actual artist/title in the topnav. Share ends after one recognition.
- Press **Activer automatique**, select the tab, verify recognition then switch to another track in the same source and wait for the next check (approximately every minute while MSS visible). The existing manual refresh works during automatic mode. Five samples per consent session; a new user gesture is required after stop/reload. Result is a recognition snapshot, not direct system metadata. Do not consider the feature validated until a real result is returned.
- No ordinary user supplies a token or configures Cloudflare.

## Windows publication

P7/P8 build and opt-in release publication remain unchanged. The public download endpoint now automatically chooses the highest numeric MSS desktop version among the latest 30 GitHub releases with a verified uploaded installer (including pilot prereleases), instead of defaulting permanently to 0.2.3. A specific `MSS_DESKTOP_RELEASE_TAG` still pins a version. The operator must set the actual public distribution repo as `MSS_DESKTOP_RELEASE_REPO=owner/repository` once. The existing repo owner opt-in `MSS_DESKTOP_PUBLISH_PILOT=true` and successful Windows build/publish are still required. No installer is included; no GitHub release was created by this patch. A public release link appears only after verification. Unsigned pilot remains marked as such.

## Tests performed

P10 exercises SQLite with isolated challenge data, missing configuration, schema errors, daily and persistent lifetime caps, failure charging, concurrent reservations, dedicated binding precedence, release sorting/filtering and explicit pinning. GitHub and AudD requests are mocked. P1–P6, P8, P9, Bandcamp queue, topnav render and music guard passed. No full Vite build, native build or live public endpoint/provider validation performed in the Linux workspace. Sources only.
