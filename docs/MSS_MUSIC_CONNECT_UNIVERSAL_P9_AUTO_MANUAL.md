# MSS Music Connect Universal P9 — automatic + manual

Base: Darts-Counter-V7(20), P8. No changes to native binaries, backend, quotas, cloud sync, save data or header layout.

## Web / PWA

- Center de contrôle > Music Connect Web > Activer automatique: user chooses a musical browser tab and enables audio sharing. The first 10-second sample starts when MSS is visible. Further samples start roughly every minute; the currently recognized track is updated through the existing topnav path. Closing the control center does not stop recognition, provided the main music UI remains active.
- Détecter maintenant: if there is no share, starts a one-shot recognition and releases the share as soon as the result is received. In automatic mode it triggers a new sample without another picker, only while idle. It uses the same five-sample session budget and reschedules the next automatic sample.
- No overlapping requests; five requests max in an automatic share, 15-minute share lifetime, existing daily quotas on the server. No audio is uploaded if the MSS page is hidden when a recording finishes. A result expires after 85 seconds, is labelled as a recognition and is not proof of continuous playback. Manual and final automatic results remain temporarily visible after the automatic release of the share. Explicit stop, browser share termination, deactivation or error clear metadata immediately. No images or video sent; no microphone capture.
- The browser requires a new user gesture for every new capture session. There is no permission persistence after page reload. Only selected tabs are supported, not desktop windows. The server still needs the operator configuration described in P8 (AudD token, public enable flag, global cap, quota D1 binding and schema). No key is requested from ordinary users. Recognition is not direct reading of live metadata and cannot give pause state or player controls. Internal/native active players retain display priority as in P8.

## Native Windows / Android

Existing automatic polling remains every 2 seconds while visible and authorized. A manual refresh calls the same guarded polling function. It uses existing native bridge, not AudD. Native binaries need not change for P9; a working P6/P7 or later native build is still required. P8 installer publication remains unchanged.

## Tests

- `node tools/test-music-universal-p9.mjs` (simulated React hooks, browser capture and provider, virtual timers).
- `node tools/test-music-universal-p8.mjs` (existing audio recorder, SQLite quota and server/release contracts).
- `node tools/test-music-universal-p6.mjs`, `node tools/test-bandcamp-queue-p167.mjs`, `node tools/test-topnav-p41-render.mjs`, `node tools/guard-mss-music-player.mjs`.
- Production acceptance: deploy patched web application and ensure the operator configuration is enabled. Launch music in another tab, start automatic sharing, check the recognized title in topnav, change the song, wait for a scheduled check; also verify manual single sample, manual refresh during auto, browser stop, and quota. For native, test a real external session with a compiled app. This patch is source only, not a deployed build or a verified provider connection.
