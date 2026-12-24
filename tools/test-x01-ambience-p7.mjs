import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {X01_AMBIENCE_CLIPS,x01AmbiencePlaying,x01AmbienceVolume} from '../src/lib/x01v3/x01Ambience.ts';
// The real player now uses Web Audio; use the current deterministic lifecycle test.
await import('./test-x01-stadium-p13.mjs');
assert.equal(x01AmbienceVolume({masterEnabled:true,gameplaySfxVolume:.5}),.13);
for(const status of ['leg_end','set_end','match_end','waiting'])assert.equal(x01AmbiencePlaying(status,false),false);
assert.equal(x01AmbiencePlaying('playing',false,true),false);
let bytes=0;
for(const clip of X01_AMBIENCE_CLIPS)bytes+=statSync('public'+clip).size;
assert.ok(bytes<1_500_000);
const cards=readFileSync('src/components/X01AchievementCards.tsx','utf8');
for(const id of ['nine','bigFish','max180','score177','score174','score171','score170','score162','tripleBull','highCheckout']){
 assert.ok(cards.includes(id+'.webp'));
 const art=readFileSync('src/assets/x01-achievements/'+id+'.webp');
 assert.equal(art.toString('ascii',8,12),'WEBP');
}
const play=readFileSync('src/pages/X01PlayV3.tsx','utf8');
assert.ok(play.includes('x01AmbiencePlaying(status,summaryOpen'));
assert.ok(play.includes('if(nextState.status!=="playing")stopAmbientCrowd()'));
for(const f of ['X01ConfigV3','X01QuickConfig','X01Setup']){
 const s=readFileSync('src/pages/'+f+'.tsx','utf8');
 assert.ok(s.includes('<X01AmbienceToggle'));
 assert.ok(s.includes('crowdAmbienceEnabled'));
}
console.log('P7/P14: moteur Web Audio, intégration et médias OK ('+bytes+' octets audio)');

const music=readFileSync('src/components/NavigationBackgroundMusic.tsx','utf8');
assert.ok(music.includes('!ownSession&&detectedTrack?.playing===true'),'MSS own media-session exclusion');
assert.ok(music.includes('setNativePlaying(false),3500'),'2s polling debounce');
assert.ok(music.includes('!audio.paused && !audio.ended && !audio.muted'),'avoid duplicate play calls');
console.log('P13 music focus guards retained (device audio verification still required)');
