import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createX01Ambience,X01_AMBIENCE_CLIPS,X01_CHANT_CLIPS,x01AmbiencePlaying,x01AmbienceVolume} from '../src/lib/x01v3/x01Ambience.ts';
class Context {
 currentTime=0;state='running';destination={};sources=[];gains=[];
 createGain(){const g={connect(dest){this.dest=dest;},disconnect(){},gain:{value:1,targets:[],setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(...args){this.targets.push(args);}}};this.gains.push(g);return g;}
 createBufferSource(){const s={connect(dest){this.dest=dest;},disconnect(){},start(...args){this.args=args;},stop(){this.stopped=true;}};this.sources.push(s);return s;}
 async decodeAudioData(id){return {id,duration:30,sampleRate:100,numberOfChannels:1,getChannelData:()=>new Float32Array(3000).fill(.1)};}
 async close(){}
}
const c=new Context(),player=createX01Ambience({context:()=>c,load:async id=>id,random:()=>0,clips:['bed'],chants:X01_CHANT_CLIPS});
const flush=()=>new Promise(r=>setImmediate(r));
try{
 player.update(true,.26);await flush();assert.equal(c.sources.length,2);
 for(let i=0;i<60;i++){c.currentTime=20+i*26;player.retry();await flush();}
 for(const chant of X01_CHANT_CLIPS){
   const source=c.sources.find(s=>s.buffer.id===chant);assert.ok(source,chant);
   // All chants with identical input samples must have identical normalized gain.
   assert.ok(Math.abs(source.dest.dest.gain.value-2.475)<.0001,chant+' gain');
 }
 assert.ok(!X01_CHANT_CLIPS.some(s=>s.includes('crowd-10')));
 assert.equal(X01_CHANT_CLIPS.length,15);
 for(const name of ["zombie","fear-of-the-dark","angels","allez","queen","wonderwall","hey-jude","dont-take-me-home"])assert.ok(X01_CHANT_CLIPS.includes(`/sounds/x01-ambient/chant-${name}.mp3`));
 for(let i=2;i<c.sources.length;i++)assert.ok(Math.abs(c.sources[i-2].args[0]+c.sources[i-2].args[2]-c.sources[i].args[0]-4)<1e-6);
 player.stop();assert.ok(c.sources.every(s=>s.stopped));
}finally{player.dispose();}
const short=new Context();
short.decodeAudioData=async id=>{const duration=id==='short'?7.2:30;return {id,duration,sampleRate:100,numberOfChannels:1,getChannelData:()=>new Float32Array(Math.round(duration*100)).fill(.1)};};
const shortPlayer=createX01Ambience({context:()=>short,load:async id=>id,random:()=>0,clips:['bed'],chants:['short']});
try{shortPlayer.update(true,.26);await flush();assert.ok(short.sources.some(s=>s.buffer.id==='short'));const first=short.sources.find(s=>s.buffer.id==='short');assert.ok(short.sources.some(s=>s!==first&&Math.abs(first.args[0]+first.args[2]-s.args[0]-4)<1e-6));}finally{shortPlayer.dispose();}
assert.equal(x01AmbienceVolume({masterEnabled:true,gameplaySfxVolume:.5}),.13);
assert.equal(x01AmbiencePlaying('playing',true),false);
for(const clip of X01_CHANT_CLIPS)assert.ok(statSync('public'+clip).size>0);
let bytes=0;
for(const clip of X01_AMBIENCE_CLIPS)bytes+=statSync('public'+clip).size;
assert.ok(bytes<4_500_000);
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
 assert.ok(s.includes('crowdAmbienceEnabled'));
 assert.ok(s.includes('crowdAmbienceEnabled'));
}
console.log('P7: cycle audio, volume, arrêt, autoplay, aléatoire, 32 MP3 et 10 WebP OK ('+bytes+' octets audio)');

const mix=new Context();
const mixed=createX01Ambience({context:()=>mix,load:async id=>id,random:()=>0,clips:['bed'],chants:['sweet-caroline']});
try {
 mixed.update(true,.26);await flush();
 const sweet=mix.sources.find(s=>s.buffer.id==='sweet-caroline');
 assert.ok(sweet);
 assert.ok(Math.abs(sweet.dest.dest.gain.value-2.475)<.0001,'Sweet Caroline uses ordinary chant gain');
 mix.currentTime=1;mixed.retry();await flush();
 assert.ok(mix.gains[1].gain.targets.some(a=>a[0]===.50&&a[2]===.35),'soft duck');
 mix.currentTime=20;mixed.retry();await flush();
 const ordinary=mix.sources.filter(s=>s.buffer.id==='bed');
 assert.ok(ordinary.length>=3);
 for(const source of ordinary)assert.equal(source.dest.dest.dest,mix.gains[1],'all ordinary audio routed to duck bus');
 for(const source of mix.sources.filter(s=>s.buffer.id==='sweet-caroline'))assert.equal(source.dest.dest.dest,mix.gains[0],'chant bypasses duck bus');
 mix.currentTime=31;mixed.retry();await flush();
 assert.ok(mix.gains[1].gain.targets.some(a=>a[0]===1&&a[2]===1.0),'soft release');
}finally{mixed.dispose();}
console.log('P23: chant ducking and Sweet Caroline gain parity OK');
