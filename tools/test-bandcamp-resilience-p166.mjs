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
function load(name){if(cache.has(name))return cache.get(name);assert.ok(['bandcampPilot','bandcampPlayback','musicPlaybackFocus'].includes(name));const exports={};cache.set(name,exports);const code=ts.transpileModule(readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(code.diagnostics.length,0);runInNewContext(code.outputText,{exports,require:id=>load(id.replace(/^\.\//,'')),Audio:FakeAudio,URL,URLSearchParams,crypto:webcrypto,TextEncoder,Uint8Array,DataView,ArrayBuffer,setTimeout:setTimer,clearTimeout:clearTimer});return exports;}
const p=load('bandcampPlayback'),f=load('musicPlaybackFocus'),state=p.getBandcampPlayback;
const tracks=[{id:'one',title:'One',artist:'A',album:'A',duration:120,coverArt:'cover'},{id:'two',title:'Two',artist:'B',album:'B'}],c={username:'test',password:'secret'};
mode='pending';p.startBandcampPlayback(tracks,0,c);const a=audios.at(-1);assert.equal(state().status,'loading');assert.equal(timers.size,1);[...timers.values()][0]();assert.equal(state().error,'timeout');assert.equal(timers.size,0);assert.equal(a.paused,true);
mode='play';p.retryBandcampPlayback();const b=audios.at(-1);assert.notEqual(a,b);assert.equal(a.src,'');assert.equal(state().status,'playing');assert.equal(state().error,undefined);a.reject(new Error('late rejection'));await Promise.resolve();assert.equal(state().status,'playing');assert.equal(timers.size,0);
b.currentTime=32.9;b.ontimeupdate();assert.equal(state().position,32);assert.equal(state().seekable,true);p.seekBandcampPlayback(75);assert.equal(b.currentTime,75);assert.equal(state().position,75);p.seekBandcampPlayback(999);assert.equal(b.currentTime,120);p.seekBandcampPlayback(NaN);assert.equal(b.currentTime,120);p.seekBandcampPlayback(45);
b.onwaiting();assert.equal(state().status,'loading');assert.equal(timers.size,1);p.setBandcampInterrupted(true);assert.equal(state().status,'paused');assert.equal(timers.size,0);p.setBandcampInterrupted(false);assert.equal(state().status,'playing');assert.equal(timers.size,0);
b.error={code:2};b.onerror();assert.equal(state().error,'network');p.retryBandcampPlayback();const d=audios.at(-1);d.onloadedmetadata();assert.equal(d.currentTime,45);d.error={code:4};d.onerror();assert.equal(state().error,'unsupported');p.nextBandcampTrack();assert.equal(state().track.id,'two');assert.equal(state().art,undefined);assert.equal(state().error,undefined);
// An obsolete play rejection from an earlier attempt on the *same* element cannot cancel a later one.
mode='pending';p.startBandcampPlayback(tracks,0,c);const e=audios.at(-1),reject=e.reject;p.toggleBandcampPlayback();assert.equal(state().status,'paused');assert.equal(timers.size,0);mode='play';p.toggleBandcampPlayback();reject(new Error('obsolete attempt'));await Promise.resolve();assert.equal(state().status,'playing');assert.equal(timers.size,0);
p.stopBandcampPlayback();assert.equal(state().track,null);assert.equal(state().art,undefined);assert.equal(state().position,0);assert.equal(state().duration,0);assert.equal(f.isExternalMusicFocused(),false);assert.equal(e.src,'');assert.equal(timers.size,0);
console.log('P16.6: timeout, retry, stale promise, buffering/Awena, seek, network/format, progress and stop OK (simulated audio)');
