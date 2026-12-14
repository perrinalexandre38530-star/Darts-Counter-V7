import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {claimExternalMusicFocus,releaseExternalMusicFocus,registerMssAmbientStop,isExternalMusicFocused} from '../src/lib/musicPlaybackFocus.ts';
// Exercise the real session arbitration with two ambient instances and a late mount.
const fake=()=>({playing:true,muted:false,stops:0,stop(){this.muted=true;this.playing=false;this.stops++;}});
const a=fake(),b=fake(),one={},two={};
const disposeA=registerMssAmbientStop(()=>a.stop()),disposeB=registerMssAmbientStop(()=>b.stop());
assert.equal(isExternalMusicFocused(),false);
claimExternalMusicFocus(one);assert.ok(a.muted&&b.muted&&!a.playing&&!b.playing);assert.equal(isExternalMusicFocused(),true);
const late=fake();const disposeLate=registerMssAmbientStop(()=>late.stop());assert.ok(late.muted&&!late.playing);
claimExternalMusicFocus(two);releaseExternalMusicFocus(one);assert.equal(isExternalMusicFocused(),true);
releaseExternalMusicFocus(two);assert.equal(isExternalMusicFocused(),false);
assert.ok(!a.playing&&!b.playing); // no unsolicited resume
const stops=a.stops;disposeA();claimExternalMusicFocus(one);assert.equal(a.stops,stops);releaseExternalMusicFocus(one);disposeB();disposeLate();
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nav=read('src/components/NavigationBackgroundMusic.tsx'),yt=read('src/components/settings/ExternalPlaylistPlayer.tsx'),plex=read('src/components/settings/PlexMusicPlayer.tsx'),preview=read('src/components/settings/AudioSettingsPanel.tsx'),css=read('src/styles/competition-music-dock-p10.css');
assert.match(nav,/return !isExternalMusicFocused\(\) && !!zoneRef.current/);
assert.match(nav,/audioRef.current.muted = true/);assert.match(nav,/registerMssAmbientStop\(suspendMssMusic\)/);assert.match(nav,/audio.addEventListener\("play", onPlayGuard\)/);
assert.match(nav,/React.useLayoutEffect\(\(\)=>\{\s*const owner=focusOwner.current;\s*if\(!showExternal\)return;\s*focusActiveRef.current=true;\s*claimExternalMusicFocus\(owner\)/);
assert.match(nav,/releaseExternalMusicFocus\(owner\)/);assert.match(nav,/if\(!focusActiveRef.current\)return/);
assert.match(preview,/registerMssAmbientStop/);assert.match(preview,/if \(isExternalMusicFocused\(\) \|\| !prefs.masterEnabled/);
assert.match(read("src/components/GlobalTopNav.tsx"),/mss-top-track/);assert.doesNotMatch(nav,/mss-music-dock-heading/);assert.match(nav,/name="music"/);assert.match(nav,/name="volume"/);assert.match(nav,/volume=\{muted\|\|externalMuted\?0:externalVolume\}/);assert.match(nav,/muted=\{muted\|\|externalMuted\}/);
assert.match(yt,/p.setVolume\(/);assert.match(yt,/p.mute\(\);else p.unMute\(\)/);assert.match(yt,/minimized\?200:/);assert.match(yt,/minWidth:provider==='youtube'\?200/);assert.match(plex,/audio.current.volume/);assert.match(css,/grid-template-areas:'video actions'/);
console.log('P11 OK — exclusive session focus, late-mounted ambience, independent volume/mute, compact dock contracts');
