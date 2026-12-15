import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript');
const cache=new Map(),audios=[],timers=new Map();let seq=0,mode='play';
const setTimer=(fn,ms)=>{assert.equal(ms,20000);timers.set(++seq,fn);return seq;};
const clearTimer=id=>timers.delete(id);
class FakeAudio {
  currentTime=0;duration=120;seekable={length:1};volume=1;error=null;src='';paused=true;
  constructor(){audios.push(this);}
  play(){if(mode==='pending')return new Promise((_res,rej)=>this.reject=rej);this.paused=false;this.onplaying?.();return Promise.resolve();}
  pause(){this.paused=true;this.onpause?.();}
  removeAttribute(k){if(k==='src')this.src='';}
  load(){}
}
const handlers=new Map();const media={metadata:null,playbackState:'none',position:null,setActionHandler(action,handler){if(action==='seekbackward')throw Error('unsupported action');if(handler)handlers.set(action,handler);else handlers.delete(action);},setPositionState(value){this.position=value??null;}};
class Metadata {constructor(value){Object.assign(this,value);}}
function load(name){if(cache.has(name))return cache.get(name);assert.ok(['bandcampPilot','bandcampPlayback','musicPlaybackFocus'].includes(name));const exports={};cache.set(name,exports);const code=ts.transpileModule(readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(code.diagnostics.length,0);runInNewContext(code.outputText,{exports,require:id=>load(id.replace(/^\.\//,'')),Audio:FakeAudio,navigator:{mediaSession:media},MediaMetadata:Metadata,URL,URLSearchParams,crypto:webcrypto,TextEncoder,Uint8Array,DataView,ArrayBuffer,setTimeout:setTimer,clearTimeout:clearTimer});return exports;}
const p=load('bandcampPlayback'),state=p.getBandcampPlayback;
const tracks=['a','b','c','d'].map(id=>({id,title:id,artist:'Artist',album:'Album',duration:120,coverArt:'cover'}));const creds={username:'test-user',password:'test-secret'};
const ids=()=>Array.from(state().items,t=>t.id);
p.startBandcampPlayback(tracks,0,creds);const a=audios.at(-1);assert.equal(media.playbackState,'playing');assert.equal(media.metadata.title,'a');assert.equal(media.metadata.artwork,undefined);assert.ok(!JSON.stringify(media.metadata).includes('test-user'));assert.ok(handlers.has('play'));assert.ok(handlers.has('seekto'));
handlers.get('pause')();handlers.get('pause')();assert.equal(state().status,'paused');handlers.get('play')();handlers.get('play')();assert.equal(state().status,'playing');assert.equal(audios.length,1);
handlers.get('seekto')({seekTime:42});assert.equal(a.currentTime,42);assert.equal(media.position.position,42);handlers.get('seekforward')({seekOffset:5});assert.equal(a.currentTime,47);
let b=state().items[1];p.moveBandcampUpcoming(1,1,b);assert.deepEqual(ids(),['a','c','b','d']);p.removeBandcampUpcoming(1,b);assert.deepEqual(ids(),['a','c','b','d']);p.removeBandcampUpcoming(2,b);assert.deepEqual(ids(),['a','c','d']);p.appendBandcampUpcoming([tracks[1]],true);p.appendBandcampUpcoming([tracks[0]]);assert.deepEqual(ids(),['a','b','c','d','a']);assert.equal(audios.at(-1),a);assert.equal(a.currentTime,47);
p.setBandcampShuffle(true);p.setBandcampShuffle(false);assert.deepEqual(ids(),['a','b','c','d','a']);handlers.get('nexttrack')();assert.equal(state().track.id,'b');assert.equal(media.metadata.title,'b');p.jumpBandcampUpcoming(3,state().items[3]);assert.equal(state().track.id,'d');assert.equal(media.metadata.title,'d');
p.setBandcampInterrupted(true);handlers.get('pause')();p.setBandcampInterrupted(false);assert.equal(state().status,'paused');handlers.get('play')();assert.equal(state().status,'playing');handlers.get('stop')();assert.equal(state().track,null);assert.equal(state().items.length,0);assert.equal(handlers.size,0);assert.equal(media.metadata,null);assert.equal(media.playbackState,'none');assert.equal(media.position,null);
p.setBandcampShuffle(true);p.startBandcampShuffled(tracks,0,creds);p.setBandcampShuffle(false);assert.deepEqual(ids(),['a','b','c','d']);p.stopBandcampPlayback();
console.log('P16.7: system media commands, metadata privacy, unsupported action, queue changes without restart, shuffle baseline, stale edits, cleanup OK (simulated audio/media session)');
