# MUSIC CONNECT UNIVERSAL P8 — Windows public pilot + web recognition

Base: Darts-Counter-V7(19). P1–P7 remain intact. YouTube remains selectable; direct Deezer remains disabled. No changes to backups, user sync, native permission scopes, main npm dependencies, Android or header sizes.

## Windows (metadata and external controls)

The existing native 0.2.3 binary is not included in this patch. The Windows GitHub workflow builds, checks and tests Rust before packaging NSIS. It runs automatically on a default-branch push changing the workflow or desktop files. Existing manual/desktop-branch pilot runs remain available for maintainers. To publish an **unsigned pilot**, the repository must be public and its owner must explicitly set the repository Actions variable `MSS_DESKTOP_PUBLISH_PILOT=true`. The release step then publishes `MSS-Desktop-Windows-x64.exe`, SHA256 and BUILD-INFO in a versioned prerelease `mss-desktop-v0.2.3`; it does not overwrite existing releases. For another native version, bump the three native version fields and the tag. A public release cannot be downloaded anonymously from a private repository; use a separate trusted public distribution repository if the code repository is private.

One-time web deployment setting for maintainers: `MSS_DESKTOP_RELEASE_REPO=owner/repository` (actual public distribution repository, not a placeholder); optional `MSS_DESKTOP_RELEASE_TAG=mss-desktop-v0.2.3` (default). Add the nonsecret settings to the existing `[vars]` block of `wrangler.toml` when that file is the deployment source of truth. `/api/music/desktop-download` checks the GitHub release and uploaded asset before returning an actual link. The web panel offers a direct download; users do not visit GitHub Actions. A newer published version can be offered from MSS Desktop. This is a manual download/update button, not an unattended updater. Public production distribution should be signed and tested; the pilot is explicitly labelled unsigned.

## Browser recognition (additional method, not a native metadata reader)

The web can only access a user-selected tab after the browser share prompt. On supported browsers, choose an audio-playing Chrome/Edge tab, enable tab audio sharing, and return to MSS. It will record audio only (10 seconds), send it to AudD and show the recognized title/artist/artwork when available in the existing topnav. It never reads the other tab's real MediaSession, cannot control it, cannot determine whether it is still playing, and never records or transmits video. Entire screen/window capture is rejected. The result is labelled as recognized, not live metadata. It is refreshed approximately every minute when MSS is visible, max five samples per consent session. End the share or press stop to clear the title and close all capture tracks. No history or captured audio is stored by MSS. The provider may process/store audio according to its own terms; review those before enabling public use and disclose the processing in the privacy policy. Do not enable this method before obtaining the necessary permissions and confirming acceptable music recognition service costs.

### One-time server configuration (operator only; not per user)

- Create a dedicated D1 quota database (free-tier possible). Run `docs/MSS_MUSIC_RECOGNITION_QUOTA.sql` once. Bind it as `MSS_MUSIC_RECOGNITION_QUOTA` to the Pages project. If Wrangler configuration is authoritative, add a separate `[[d1_databases]]` entry with this binding and its real database name/id; preserve existing bindings.
- Obtain an AudD service token and store **only server-side** as the Pages secret `MSS_AUDD_TOKEN`. Do not put it in React, VITE variables or commit it.
- Set `MSS_MUSIC_RECOGNITION_DAILY_LIMIT` to the desired global daily request cap (integer 1–1000). The server also caps a daily keyed-hash client bucket at 12 requests. Quota is consumed atomically before an upstream call, including failure. Only day/bucket/count are stored; raw IP and audio are not saved by MSS. A distributed attacker could exhaust the daily budget; provider-side hard spending limits and edge rate limits are recommended before broad publication.
- Once privacy and cost checks are complete, set `MSS_MUSIC_RECOGNITION_PUBLIC=true` in the operator's deployment variables. The endpoint remains off without all required settings. No subscriber needs an API key or separate software. No configuration is guessed or committed by P8.
- Deploy Pages Functions with the updated frontend. This mode is not active in StackBlitz unless a real compatible recognition endpoint is served. `GET /api/music/recognize` reports whether the operator configuration is present; a real successful identification must still be verified.

Documentation: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia ; https://docs.audd.io/ ; https://developers.cloudflare.com/pages/functions/bindings/ .

## Acceptance on the public page

1. Windows: once a genuine pilot release is available, the public centre de contrôle offers the direct installer link. After installing and activating native Music Connect, play a song in Chrome and verify the actual metadata in MSS Desktop. The ordinary web page still does not expose Windows native sessions.
2. Web: once the service is configured, open the public centre de contrôle → Music Connect Web → Détecter ma musique. Choose an audio-playing tab and share its audio. Verify recognition, change the song, wait for the next sample, stop sharing, and verify metadata disappears. A match, not only an enabled button, is the acceptance criterion.
3. Retest YouTube, Plexamp, Bandcamp and Android. The Windows build, real browser capture, real provider requests, deployment and real playback must be validated on their target environments.

Local test: `node tools/test-music-universal-p8.mjs` (Node 22+ with experimental SQLite available). The test runs a real in-memory SQLite quota check and simulates capture, AudD and release responses. Existing P1–P6, P16.7 and topnav smoke tests remain applicable.
