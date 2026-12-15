import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const src=readFileSync(new URL('../src/lib/webMusicRecognition.ts',import.meta.url),'utf8');
const result=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
async function sample({amplitude=0,frames=100,meterAvailable=true,abort=false}={}){
 const exports={},timers=new Map(),intervals=new Map();let seq=0,closed=0;
 const audio={readyState:'live'};
 class Stream{constructor(tracks){assert.deepEqual(tracks,[audio]);}}
 class Recorder{static isTypeSupported(v){return v==='audio/webm;codecs=opus';}constructor(stream){assert.ok(stream instanceof Stream);this.state='inactive';}start(){this.state='recording';}stop(){this.state='inactive';this.ondataavailable?.({data:new Blob([new Uint8Array(2048)])});this.onstop?.();}}
 class Meter{state='running';createMediaStreamSource(stream){assert.ok(stream instanceof Stream);return {connect(){},disconnect(){}};}createAnalyser(){return {fftSize:2048,getFloatTimeDomainData(a){a.fill(amplitude);},disconnect(){}};}close(){closed++;return Promise.resolve();}}
 runInNewContext(result.outputText,{exports,MediaRecorder:Recorder,MediaStream:Stream,AudioContext:meterAvailable?Meter:undefined,Blob,Error,setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq;},clearTimeout:id=>timers.delete(id),setInterval:fn=>{intervals.set(++seq,fn);return seq;},clearInterval:id=>intervals.delete(id)});
 const c=new AbortController();const promise=exports.recordAudioClip({getAudioTracks:()=>[audio]},c.signal);
 for(let i=0;i<frames;i++)for(const fn of intervals.values())fn();
 if(abort)c.abort();else [...timers.values()].find(x=>x.ms===10000).fn();
 if(abort)await assert.rejects(promise,/cancelled/);else if(meterAvailable&&frames>=20&&amplitude<0.001)await assert.rejects(promise,/silence/);else assert.equal((await promise).size,2048);
 assert.equal(intervals.size,0);assert.equal(timers.size,0);assert.equal(closed,meterAvailable?1:0);
}
await sample();await sample({amplitude:.02});await sample({frames:5});await sample({meterAvailable:false});await sample({abort:true});
console.log('P15: silence, audible input, insufficient measurement, missing Web Audio and abort cleanup passed (simulated).');
