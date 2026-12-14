# MSS Music Connect Android P1 — prototype
Base TOPNAV P3 (d781615). Rebuild/install native APK; Cloudflare Pages or Chrome PWA alone cannot provide this plugin.
1. Open MSS topnav control center. Enable MSS Music Connect and grant Android notification access after reading the disclosure.
2. Start a track in the official YouTube Music app (or another recognized app), then return to MSS. Artist/title and available album art should appear in the existing header. No video in this mode.
3. Test next track, pause, rotation, menu navigation. MSS ambience and embedded playback must stop when the native playing session is detected; ambience does not restart automatically.
4. The Open YouTube Music button uses the selected playlist if available, otherwise opens the official app. Start playback there; background playback depends on subscription and official app behavior.
5. Disable Music Connect or revoke Android permission in system settings. Test existing Plex/YouTube embedded, Bandcamp, game effects, Awena.
Privacy: opt-in device preference only. No notification content callbacks, network calls, credentials, history or artwork URL fetching by the bridge. Only recognized media-session metadata while MSS is visible. Android grants broader notification access than used. Album artwork is not necessarily an artist portrait. The external app controls playback/volume; no hidden iframe or audio extraction. Public Play release requires appropriate privacy disclosures and policy review. Real APK/device testing required.
