// Fail before Vite if an older music component has overwritten the active fix.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const nav = read('src/components/NavigationBackgroundMusic.tsx');
const prefs = read('src/lib/audioPreferences.ts');
const css = read('src/styles/competition-music-dock-p10.css');
const checks = [
  [nav, /const audioOn = !muted && prefs\.masterEnabled\s*;/, 'external player must not depend on navigationMusicEnabled'],
  [nav, /claimExternalMusicFocus\(owner\);\s*suspendNavigationMusicForExternal\(\)/, 'external focus must suspend ambience'],
  [nav, /claimExternalMusicFocus\(focusOwner\.current\);\s*suspendMssMusic\(\);\s*suspendNavigationMusicForExternal\(\)/, 'playback start must suspend ambience'],
  [nav, /audioRef\.current\.muted = true; audioRef\.current\.volume = 0/, 'ambient element must be silenced directly'],
  [nav, /musicProvider:selectedProvider,navigationMusicEnabled:false/, 'external selection must disable ambient music'],
  [nav, /readMusicAccountHint\(musicAuth\.userId\|\|null\)/, 'last-account hint is missing'],
  [nav, /musicPanelOpen&&showExternal\?"has-player"/, 'expanded two-column player is missing'],
  [prefs, /export function suspendNavigationMusicForExternal\(/, 'ambient suspension helper is missing'],
  [css, /left:50%!important;top:50%!important;transform:translate\(-50%,-50%\)/, 'centered player CSS is missing'],
];
const p14Checks = [
  [nav, /mss-music-header-chip/, 'compact mobile launcher is missing'],
  [nav, /<\/section>,document\.body\):null/, 'stable player portal is missing'],
  [nav, /videoAllowed=\{panelVisible\}/, 'YouTube visibility gate is missing'],
  [nav, /const showExternal = musicUiAllowed && !!zone/, 'global navigation playback is missing'],
  [css, /\.mss-music-dock-player\.is-chip-only\{display:none!important/, 'mobile reduced panel must be hidden'],
  [read('src/lib/externalMusic.ts'), /MUSIC_PROVIDERS: MusicProvider\[\]=\['mss','youtube','deezer','plexamp'\]/, 'retired TIDAL must remain absent'],
];
checks.push(...p14Checks);
for (const [source, pattern, message] of checks) assert.match(source, pattern, 'MSS Music regression: ' + message);
console.log('MSS MUSIC GUARD OK — independent ambience, account memory and centered player');
