# MSS Music P16.3 — Bandcamp

Base: Darts-Counter-V7(4).zip. P4.2 YouTube is retained.

Bandcamp Subsonic calls now use a same-origin POST `/api/music/bandcamp` (Pages Function in production, Vite middleware in development/preview). The relay forwards only ping, getPlaylists and getPlaylist to the fixed official HTTPS host. It receives the Subsonic username, salted MD5 authentication token and salt, not the plaintext password. These parameters are sensitive and must not be logged. No storage, cookies, redirect following, or arbitrary target URL. Responses are uncached and bounded. No streaming, playlist modifications, or additional database. The relay is not an authenticated MSS-only endpoint: if publicly deployed, consider Cloudflare rate limiting to protect the quota.

## Installation
Copy all files at the project root (preserve paths). Restart Vite/StackBlitz because vite.config.ts changed. For the production site, deploy the whole project including the new Pages Function, not just static assets. Open Control Center > Bandcamp, enter newly generated dedicated Subsonic credentials and test. A 404/HTML error indicates missing relay deployment. An upstream error indicates that Bandcamp or the server network still requires investigation. API remains beta; live account compatibility is not verified. Do not share credentials in screenshots.

## Regression tests
Run with Node 22:
- node --experimental-strip-types tools/test-mss-music-bandcamp-p16.mjs
- node --experimental-strip-types tools/test-bandcamp-relay-p163.mjs
- node --experimental-strip-types tools/test-mss-music-topnav-p2.mjs
- node tools/guard-mss-music-player.mjs
- node --experimental-strip-types tools/test-youtube-handoff-p42.mjs
- node --experimental-strip-types tools/test-youtube-header-dock-p4.mjs

All listed tests passed in the isolated source tree. Bandcamp requests were mocked; no real user credentials were used, no full Vite build or deployment was performed. No changes to the YouTube size or visibility gate, audio providers, or backups.
