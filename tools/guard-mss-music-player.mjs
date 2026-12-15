// Fail before Vite if an older music component has overwritten the active fix.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const nav = read('src/components/NavigationBackgroundMusic.tsx');
const prefs = read('src/lib/audioPreferences.ts');
const css = read('src/styles/global-top-nav.css');
const top = read('src/components/GlobalTopNav.tsx');
const checks = [
  [nav, /const\s*\[playerEngaged\s*,\s*setPlayerEngaged\]\s*=\s*React\.useState\(false\)/, 'external playback state must be declared before render'],
  [nav, /const audioOn = !muted && prefs\.masterEnabled\s*;/, 'external player must not depend on navigationMusicEnabled'],
  [nav, /claimExternalMusicFocus\(owner\);\s*suspendNavigationMusicForExternal\(\)/, 'external focus must suspend ambience'],
  [nav, /claimExternalMusicFocus\(focusOwner\.current\);\s*suspendMssMusic\(\);\s*suspendNavigationMusicForExternal\(\)/, 'playback start must suspend ambience'],
  [nav, /audioRef\.current\.muted = true; audioRef\.current\.volume = 0/, 'ambient element must be silenced directly'],
  [nav, /musicProvider:selectedProvider,navigationMusicEnabled:false/, 'external selection must disable ambient music'],
  [nav, /readMusicAccountHint\(musicAuth\.userId\|\|null\)/, 'last-account hint is missing'],
  [top, /mss-control-music/, 'full-width control center player missing'],
  [prefs, /export function suspendNavigationMusicForExternal\(/, 'ambient suspension helper is missing'],
  [css, /left:50%;transform:translateX\(-50%\)/, 'centered player CSS is missing'],
];
const p14Checks = [
  [top, /mss-top-track/, 'compact centered launcher is missing'],
  [top, /hidden=\{!open&&!compactVideo\}/, 'stable player container is missing'],
  [nav, /const panelVisible=\(musicPanelOpen\|\|compactVideo\)&&musicPageVisible/, 'YouTube must remain visible and suspend when hidden'],
  [css, /\.mss-control-center\.is-video-dock/, 'visible desktop mini-video layout missing'],
  [nav, /const compactVideo=[^;]+&&headerVideoPosition\?\.mode==="video";/, 'video dock requires real header clearance'],
  [nav, /useYoutubeHeaderDock\(route,/, 'responsive header geometry missing'], 
  [nav, /<MusicProviderIcon provider="bandcamp-pilot"\/>/, 'recognizable Bandcamp icon missing'],
  [nav, /musicPanelOpen&&bandcampSelected&&<BandcampPilot\b/, 'Bandcamp topnav missing'],
  [nav, /videoAllowed=\{panelVisible\}/, 'YouTube visibility gate is missing'],
  [nav, /const showExternal = musicUiAllowed && playerEngaged && authorizedExternal/, 'persistent navigation playback is missing'],
  [nav, /volume=\{muted\|\|externalMuted\?0:externalVolume\}/, 'master mute must preserve Plex position'],
  [css, /\.mss-control-center\[hidden\]\{display:none!important/, 'closed control panel must be hidden'],
  [read('src/lib/externalMusic.ts'), /MUSIC_PROVIDERS: MusicProvider\[\]=\['mss','youtube','deezer','plexamp'\]/, 'retired TIDAL must remain absent'],
];
checks.push(...p14Checks);
checks.push([nav,/authorizedExternal && !nativePlaying/,'native music must exclude embedded playback'],[nav,/useUniversalMusicConnect\(musicUiAllowed\)/,'universal music bridge missing'],[read('src/hooks/useUniversalMusicConnect.ts'),/useNativeMusicConnect\(active\)/,'Android adapter missing'],[read('src/hooks/useUniversalMusicConnect.ts'),/useDesktopMusicConnect\(active&&!android.available\)/,'Windows adapter missing'],[nav,/nativeTrack \|\|/,'native track must appear in topnav'],[read('android/app/src/main/AndroidManifest.xml'),/\.MusicConnectListenerService[\s\S]*BIND_NOTIFICATION_LISTENER_SERVICE/,'native permission service missing']);
for (const [source, pattern, message] of checks) assert.match(source, pattern, 'MSS Music regression: ' + message);
console.log('MSS MUSIC GUARD OK — independent ambience, account memory and centered player');
