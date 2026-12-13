const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const nav=read('src/components/NavigationBackgroundMusic.tsx');
const tour=read('src/pages/TournamentView.tsx');
const css=read('src/styles/competition-music-dock-p10.css');
const yt=read('src/components/settings/ExternalPlaylistPlayer.tsx');
const plex=read('src/components/settings/PlexMusicPlayer.tsx');
for(const path of ['src/components/NavigationBackgroundMusic.tsx','src/pages/TournamentView.tsx','src/components/settings/PlexMusicPlayer.tsx','src/components/settings/ExternalPlaylistPlayer.tsx']){
 const sf=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(sf.parseDiagnostics.length,0,path);
}
assert.match(tour,/!publicSpectator && <div className="mss-competition-music-dock" data-mss-music-dock="true"/);
assert.match(nav,/createPortal\(<>/);assert.match(nav,/headerDock\.element\):null/);
assert.match(nav,/musicPanelOpen\|\|showExternal/);assert.doesNotMatch(nav,/const showExternal = [^;]*musicPanelOpen/);
assert.match(css,/orientation:landscape.*min-width:1000px/);assert.match(css,/grid-column:3/);assert.match(css,/mss-music-desktop-reserve/);assert.match(nav,/document\.body\):null/);
assert.match(nav,/prefsRef.current = next;\s*if \(isExternalMusicFocused\(\) \|\| next.musicProvider !== "mss"[^\n]*suspendMssMusic\(\)/);
assert.match(nav,/const suspendMssMusic = React.useCallback\(\(\) => \{[\s\S]*?audioRef.current\?\.pause\(\)/);
assert.match(nav,/const onPlaying = \(\) => \{\s*if \([^\n]*!canPlay\(\)\) \{ audio.muted=true; try \{ audio.pause\(\)/);
assert.match(nav,/if\(parsed\)\{suspendMssMusic\(\)/);
assert.equal((nav.match(/onPlaybackStart=\{onExternalPlaybackStart\}/g)||[]).length,2);
assert.match(plex,/onPlay=\{\(\)=>\{onPlaybackStart\?\.\(\)/);assert.match(plex,/artistImage/);assert.match(plex,/albumImage/);
assert.match(yt,/if\(!wasPlaying\)playbackStart.current\?\.\(\)/);assert.match(yt,/minimized\?200:/);assert.match(yt,/IntersectionObserver/);
console.log('P10 OK — TSX syntax, reserved header dock, same portal across reduction, immediate MSS pause and late-play guard, official visible YouTube embed');
