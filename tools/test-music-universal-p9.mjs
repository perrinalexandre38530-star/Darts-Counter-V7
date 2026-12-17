import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
function setup(revision){
 let cursor=0,effects=[],seq=0,now=0,hidden=false,active=true,pickers=0,posts=0;
 const slots=[],timers=new Map(),recordings=[],responses=[],streams=[];
 const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
 const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn,deps){const i=cursor++;if(changed(slots[i]?.deps,deps))slots[i]={deps,fn};return slots[i].fn;},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const createTrack=()=>({readyState:'live',stop(){this.readyState='ended';},getSettings:()=>({displaySurface:'browser'}),addEventListener(_,fn){this.end=fn;}});
 const getDisplayMedia=async()=>{pickers++;const audio=createTrack(),video=createTrack(),stream={getAudioTracks:()=>[audio],getVideoTracks:()=>[video],getTracks:()=>[audio,video]};streams.push(stream);return stream;};
 const lib={CLIP_MS:10000,MAX_RECOGNITIONS:5,RECOGNITION_INTERVAL:60000,RECOGNITION_PATH:'/api/music/recognize',normalizeRecognition:x=>x||null,HIGH_QUALITY_REVISION:'P21-V45',inspectRecognitionWav:async()=>({durationMs:12000,sampleRate:44100,channels:2,rmsDb:-17,activePercent:100}),recordAudioClip:(_s,signal,highQuality)=>new Promise((resolve,reject)=>{recordings.push({resolve,reject,highQuality});signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});})};
 const ex={};runInNewContext(compile('src/hooks/useWebMusicRecognition.ts'),{exports:ex,require:id=>id==='react'?React:lib,navigator:{mediaDevices:{getDisplayMedia}},MediaRecorder:class{},AbortController,document:{get visibilityState(){return hidden?'hidden':'visible';}},Date:{now:()=>now},setTimeout:(fn,delay)=>{timers.set(++seq,{fn,at:now+delay});return seq;},clearTimeout:id=>timers.delete(id),fetch:(_url,opts)=>{if(opts.method!=='POST')return Promise.resolve({ok:true,json:async()=>({enabled:true,revision})});posts++;return new Promise(resolve=>responses.push(resolve));}});
 const render=()=>{cursor=0;const state=ex.useWebMusicRecognition(active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
 const advance=async ms=>{const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();await flush();}now=end;};
 const clip=async()=>{assert.equal(recordings.length,1);recordings.shift().resolve({type:'audio/webm'});await flush();};
 const respond=async(title,status=200)=>{assert.equal(responses.length,1);responses.shift()({status,ok:status===200,json:async()=>({track:title?{title,artist:'Artist'}:null})});await flush();return render();};
 const match=async title=>{await clip();return respond(title);};
 return {render,advance,match,clip,respond,streams,recordings,responses,get posts(){return posts;},get pickers(){return pickers;},hide:v=>{hidden=v;},deactivate:()=>{active=false;render();}};
}
{
 const t=setup();t.render();await flush();let s=t.render();assert.equal(s.available,true);s.detectNow();await flush();s=t.render();assert.equal(s.mode,'manual');assert.equal(s.running,true);s=await t.match('Manual');assert.equal(s.running,false);assert.equal(s.track.title,'Manual');assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);await t.advance(90000);assert.equal(t.posts,1);assert.equal(t.render().track,null);
}
{
 const t=setup();t.render();await flush();let s=t.render();await s.start('auto');s=await t.match('First');assert.equal(s.mode,'auto');assert.equal(s.canSample,true);assert.equal(s.used,1);await t.advance(60000);s=await t.match('Second');assert.equal(s.track.title,'Second');s.detectNow();s.detectNow();assert.equal(t.recordings.length,1);s=await t.match('Third');assert.equal(t.pickers,1);assert.equal(s.used,3);await t.advance(60000);s=await t.match('Fourth');await t.advance(60000);s=await t.match('Fifth');assert.equal(s.status,'limit');assert.equal(s.running,false);assert.equal(t.posts,5);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);await t.advance(120000);assert.equal(t.posts,5);assert.equal(t.render().track,null);
}
{
 const t=setup();t.render();await flush();let s=t.render();await s.start('auto');s=await t.match('First');t.hide(true);await t.advance(60000);assert.equal(t.render().status,'waiting');assert.equal(t.posts,1);t.hide(false);await t.advance(3000);await t.clip();t.render().stop();s=await t.respond('Late');assert.equal(s.track,null);assert.equal(s.running,false);await t.advance(120000);assert.equal(t.posts,2);
}
{
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();const s=await t.respond(null,429);assert.equal(s.status,'quota');assert.equal(s.running,false);assert.equal(s.track,null);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
}
{
 const t=setup();t.render();await flush();await t.render().start('auto');t.deactivate();await flush();assert.equal(t.render().running,false);assert.equal(t.render().track,null);assert.equal(t.posts,0);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
}
{
 const t=setup('P21-V45');t.render();await flush();await t.render().start('auto');assert.equal(t.recordings[0].highQuality,true);let s=await t.match(null);assert.equal(s.status,'not-found');assert.equal(s.diagnostic.capture.sampleRate,44100);assert.equal(s.running,true);s.stop();
}
{
 const t=setup('P20-V42');t.render();await flush();await t.render().start('manual');assert.equal(t.recordings[0].highQuality,false);t.render().stop();await flush();
}
for(const p of ['src/hooks/useNativeMusicConnect.ts','src/hooks/useDesktopMusicConnect.ts','src/components/settings/NativeMusicConnectPanel.tsx','src/components/settings/WebMusicRecognitionPanel.tsx','src/components/NavigationBackgroundMusic.tsx'])compile(p);
assert.match(read('src/components/settings/NativeMusicConnectPanel.tsx'),/music.refresh\(\)/);
assert.match(read('src/components/settings/WebMusicRecognitionPanel.tsx'),/r.detectNow/);
console.log('P9: manual one-shot, automatic repeated recognition, shared quota, immediate manual refresh, expiry, visibility, stop/late reply, 429 and deactivation passed (simulated).');
