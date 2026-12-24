import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createX01Ambience,X01_AMBIENCE_CLIPS,x01AmbiencePlaying,x01AmbienceVolume} from '../src/lib/x01v3/x01Ambience.ts';
const made=[];
let reject=false;
const player=createX01Ambience(src=>{
 const a={src,volume:0,paused:false,preload:'',onended:null,onerror:null,play(){return reject?Promise.reject(new Error('autoplay')):Promise.resolve();},pause(){this.paused=true;}};
 made.push(a);return a;
},()=>0.5);
assert.equal(x01AmbienceVolume({masterEnabled:true,gameplaySfxVolume:.5}),.13);
assert.equal(x01AmbienceVolume({masterEnabled:false,gameplaySfxVolume:1}),0);
assert.equal(x01AmbiencePlaying('playing',false),true);
for(const status of ['leg_end','set_end','match_end','waiting'])assert.equal(x01AmbiencePlaying(status,false),false);
assert.equal(x01AmbiencePlaying('playing',true),false);
assert.equal(x01AmbiencePlaying('playing',false,true),false);
player.update(true,.2);
assert.equal(made.length,1);
player.update(true,.12);assert.equal(made.length,1);assert.equal(made.at(-1).volume,.12);
player.setDuck(.5);assert.equal(made.at(-1).volume,.06);player.setDuck(1);
for(let i=0;i<12;i++)made.at(-1).onended();
assert.equal(new Set(made.slice(0,12).map(a=>a.src)).size,12);
assert.notEqual(made[11].src,made[12].src);
const old=made.at(-1), stale=old.onended;
player.stop();assert.equal(old.paused,true);stale();assert.equal(made.length,13);
player.update(true,.2);assert.equal(made.length,14);
player.update(true,0);assert.equal(made.at(-1).paused,true);
player.update(true,.2);assert.equal(made.length,15);
player.stop();
reject=true;player.update(true,.2);await Promise.resolve();assert.equal(made.at(-1).paused,true);
let cnt=made.length;player.update(true,.2);assert.equal(made.length,cnt);
reject=false;player.retry();assert.equal(made.length,cnt+1);
for(let i=0;i<12;i++)made.at(-1).onerror();
cnt=made.length;player.update(true,.2);assert.equal(made.length,cnt);player.stop();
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
console.log('P7: cycle audio, volume, arrêt, autoplay, aléatoire, 12 MP3 et 10 WebP OK ('+bytes+' octets audio)');
