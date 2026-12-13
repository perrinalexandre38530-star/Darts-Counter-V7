# MSS Music P11.1 — V59

Audit: all ten P11 files are byte-for-byte identical in V59. The screenshot shows the old P10 interface (MUSIQUE heading and independent toggle), which does not match the V59 React source. No access to the actual live deployment was available during this audit; a stale browser shell, an old production commit, or an incorrect deployment remain possible. V59 contains no `dist/` folder.

## Changes
- Running music dock fingerprint `MSS_MUSIC_DOCK_P11_1_V59`, version P11.1 in the note button tooltip and expanded panel.
- Stronger late native play resolution guard for MSS ambience; existing P11 exclusive focus retained.
- Navigation HTML network fetch explicitly bypasses HTTP cache. Existing offline fallback and SW cache namespace retained. No user storage, OAuth, Cloudflare variables, wrangler, or playlists changed.
- Remove obsolete heading CSS rule.
- Local/remote built JS and CSS check, including index/manifest consistency.

## Build and verification
From project root, after extracting this incremental ZIP over V59:

```powershell
npm run build
node tools/verify-mss-music-build.mjs
```

Only after successful build/check, commit and push to the configured Cloudflare Pages production branch. Check Cloudflare Workers & Pages > multisports-scoring > Deployments: production deployment must be successful and correspond to the new commit. Then run:

```powershell
node tools/verify-mss-music-build.mjs https://multisports-scoring.pages.dev
```

The remote checker reads the deployed index, manifest and App static assets without sending credentials. If the check fails, verify the production deployment before altering local data. If it passes but the old interface still appears, close other MSS windows, open Chrome on the official site, F12 > Application > Service Workers > Bypass for network, then Ctrl+Shift+R; reopen the tournament and look for the note tooltip P11.1. Uncheck Bypass for network after the test. Do NOT clear site data, localStorage or IndexedDB. A separate window/tab running an older build can still play its own audio.

## Tests
```powershell
node tools/test-mss-music-dock-p10.cjs
node --experimental-strip-types tools/test-mss-music-dock-p11.mjs
node tools/test-mss-music-p11-hf1.cjs
```
The targeted tests passed in the preparation environment. Full Vite build and real deployed audio playback were not tested there (project dependencies and network unavailable).
