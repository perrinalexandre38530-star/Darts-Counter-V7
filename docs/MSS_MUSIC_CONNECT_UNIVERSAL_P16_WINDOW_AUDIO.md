# Universal P16 — accept authorized window audio

Base: Darts-Counter-V7(27) + P15. Cumulative patch relative to V7(27).

Root cause: P15 rejects every displaySurface except `browser` before checking the actual audio track. Chrome's Window + system audio option is thus closed immediately. P16 accepts `browser` and `window`, requests the system audio option where supported, still rejects full-screen shares, and checks for a live audio track. Browser support and explicit user consent remain mandatory. Prefer the music tab itself; window/system audio can include all PC sounds, including private conversations and notifications. Only audio is passed to the recorder; no images/video are sent. Silence guard, five recognition attempts per session, server limits and trial cutoff remain unchanged. No microphone request. No capture is initiated without an explicit user gesture.

Manual and automatic modes use the same capture path. Terminal errors remain visible in the topnav if no other actual player is displayed; the error alone does not claim audio focus. Native Windows and Android code is unchanged.

Tests run: P9, P13 including P16 window/manual/auto/no-audio/monitor scenarios, P15 meter, P4.1 mocked topnav render, music guard. These are local simulated tests, not a live Chrome capture or an AudD request. Full Vite build not run. Deploy normally; test by selecting the actual music tab or window with audio, not the AudD dashboard. If recognition succeeds it will show the track after the 10-second sample and provider response.
