import assert from 'node:assert/strict';
import {createX01Ambience,prepareStadiumClip,x01AmbiencePlaying,x01AmbienceVolume} from '../src/lib/x01v3/x01Ambience.ts';
class Param {
  value=1; calls=[];
  setValueAtTime(...args){this.calls.push(['set',...args]);}
  linearRampToValueAtTime(...args){this.calls.push(['ramp',...args]);}
  setValueCurveAtTime(...args){this.calls.push(['curve',...args]);}
  cancelScheduledValues(...args){this.calls.push(['cancel',...args]);}
  setTargetAtTime(...args){this.calls.push(['target',...args]);}
}
class Context {
  currentTime=0; state='running'; destination={}; sources=[]; gains=[];
  createGain(){const g={gain:new Param(),connect(){},disconnect(){}};this.gains.push(g);return g;}
  createBufferSource(){const s={connect(){},disconnect(){},start(...a){this.started=a;},stop(){this.stopped=true;}};this.sources.push(s);return s;}
  async decodeAudioData(data){return buffer(data.id);}
  async resume(){this.state='running';}
  async close(){this.state='closed';}
}
function buffer(id='test',amp=.1,fade=false){
  const samples=new Float32Array(3000).fill(amp);
  if(fade){for(let i=0;i<200;i++){samples[i]=0;samples[2999-i]=0;}}
  return {id,duration:30,sampleRate:100,numberOfChannels:1,getChannelData:()=>samples};
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const flush=async()=>{await wait();await wait();};
assert.equal(x01AmbiencePlaying('playing',false),true);
assert.equal(x01AmbiencePlaying('playing',true),false);
assert.equal(x01AmbienceVolume({masterEnabled:false,gameplaySfxVolume:1}),0);
assert.ok(prepareStadiumClip(buffer('quiet',.05)).gain>prepareStadiumClip(buffer('loud',.2)).gain);
assert.ok(prepareStadiumClip(buffer('baked',.1,true)).offset>=1.8);
const c=new Context(),loads=[];
const p=createX01Ambience({context:()=>c,load:async id=>{loads.push(id);return {id};},random:()=>0,clips:['bed1','bed2'],chants:['chant1','chant2']});
try {
  p.update(true,.26);await flush();
  assert.equal(c.sources.length,2);
  assert.deepEqual(c.sources.map(s=>s.buffer.id),['bed1','chant1']);
  assert.ok(loads.includes('bed1'),'preloaded ordinary layer');
  // Preload is decoded and scheduled well before outgoing ends.
  c.currentTime=20;p.retry();await flush();
  assert.equal(c.sources.length,4);
  for(let i=0;i<2;i++){
    const a=c.sources[i],b=c.sources[i+2];
    assert.ok(Math.abs((a.started[0]+a.started[2])-b.started[0]-4)<1e-8);
  }
  const fadeCalls=c.gains.flatMap(g=>g.gain.calls.filter(x=>x[0]==='curve'));
  assert.equal(fadeCalls.length,4);
  for(const [,curve,time,duration] of fadeCalls){
    assert.equal(duration,2);
    assert.ok(Math.abs(time-28.03)<1e-8);
    assert.ok(curve[0]===1||curve[0]===.25);
  }
  assert.equal(c.sources[3].buffer.id,'bed1');
  c.currentTime=46;p.retry();await flush();
  assert.equal(c.sources[5].buffer.id,'chant2');
  c.currentTime=72;p.retry();await flush();
  c.currentTime=98;p.retry();await flush();
  assert.equal(c.sources[9].buffer.id,'chant1','classic chant repeats');
  p.stop();assert.ok(c.sources.every(s=>s.stopped));
}finally{p.dispose();}
const d=new Context();
let tries=0;
const fallback=createX01Ambience({context:()=>d,clips:['bed'],chants:[],load:async id=>{
  tries++;return {id};
}});
try{
  fallback.update(true,.26);await flush();
  // Repeat decoded ambience during next transition, including cache hit.
  d.currentTime=25.5;fallback.retry();await flush();
  assert.ok(d.sources.length>=4);
  assert.ok(d.sources.every(s=>s.buffer.id==='bed'));
  assert.equal(tries,1,'deduplicated decode');
}finally{fallback.dispose();}
const slow=new Context();
let draws=0;
const delayed=createX01Ambience({context:()=>slow,clips:['bed1','bed2'],chants:[],random:()=>draws++<2?0:.99,load:async (id,signal)=>{
  if(id==='bed2')return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
  return {id};
}});
try{
  delayed.update(true,.26);await flush();
  slow.currentTime=25.5;delayed.retry();await flush();
  assert.equal(slow.sources.length,4,'a delayed download does not stop the bed');
  for(const s of slow.sources.slice(2)){
    assert.equal(s.buffer.id,'bed1');
    assert.ok(Math.abs(s.started[0]-26.03)<1e-8);
  }
}finally{delayed.dispose();await flush();}
const e=new Context();e.state='suspended';
const suspended=createX01Ambience({context:()=>e,clips:['bed'],chants:[],load:async id=>({id})});
try{suspended.update(true,.26);await flush();assert.equal(e.state,'running');assert.equal(e.sources.length,2);}
finally{suspended.dispose();}
console.log('STADIUM P14: 4-second overlap, gain normalization, preload, repeated chants and lifecycle OK');
