import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
function setup(service={enabled:true},surface='browser',hasAudio=true){
 let cursor=0,effects=[],seq=0,now=0,hidden=false,active=true,pickers=0,posts=0;
 const slots=[],timers=new Map(),recordings=[],responses=[],streams=[];
 const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
 const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn,deps){const i=cursor++;if(changed(slots[i]?.deps,deps))slots[i]={deps,fn};return slots[i].fn;},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const createTrack=()=>({readyState:'live',stop(){this.readyState='ended';},getSettings:()=>({displaySurface:surface}),addEventListener(_,fn){this.end=fn;}});
 const getDisplayMedia=async(opts)=>{assert.equal(opts.systemAudio,'include');assert.equal(opts.windowAudio,'system');pickers++;const audio=createTrack(),video=createTrack(),stream={getAudioTracks:()=>hasAudio?[audio]:[],getVideoTracks:()=>[video],getTracks:()=>hasAudio?[audio,video]:[video]};streams.push(stream);return stream;};
 const lib={CLIP_MS:10000,MAX_RECOGNITIONS:5,RECOGNITION_INTERVAL:60000,RECOGNITION_PATH:'/api/music/recognize',normalizeRecognition:x=>x||null,recordAudioClip:(_s,signal)=>new Promise((resolve,reject)=>{recordings.push({resolve,reject});signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});})};
 const ex={};runInNewContext(compile('src/hooks/useWebMusicRecognition.ts'),{exports:ex,require:id=>id==='react'?React:lib,navigator:{mediaDevices:{getDisplayMedia}},MediaRecorder:class{},AbortController,Error,document:{get visibilityState(){return hidden?'hidden':'visible';}},Date:{now:()=>now},setTimeout:(fn,delay)=>{timers.set(++seq,{fn,at:now+delay});return seq;},clearTimeout:id=>timers.delete(id),fetch:(_url,opts)=>{if(opts.method!=='POST')return Promise.resolve({ok:true,json:async()=>service});posts++;return new Promise(resolve=>responses.push(resolve));}});
 const render=()=>{cursor=0;const state=ex.useWebMusicRecognition(active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
 const advance=async ms=>{const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();await flush();}now=end;};
 const clip=async()=>{assert.equal(recordings.length,1);recordings.shift().resolve({type:'audio/webm'});await flush();};
 const respond=async(title,status=200,error,headers)=>{assert.equal(responses.length,1);responses.shift()({status,ok:status===200,headers,json:async()=>error?(typeof error==='string'?{error}:error):{track:title?{title,artist:'Artist'}:null}});await flush();return render();};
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
 const t=setup({enabled:false,provider:'AudD'});t.render();await flush();const s=t.render();assert.equal(s.available,false);assert.equal(s.serviceStatus,'outdated');s.detectNow();assert.equal(t.pickers,0);
}
{
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();let s=await t.respond(null,502,'provider');assert.equal(s.status,'provider-error');assert.equal(s.running,false);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
}
{
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();let s=await t.respond(null,429,'daily-quota');assert.equal(s.status,'quota');assert.equal(s.serviceStatus,'daily-quota');assert.equal(s.available,false);
}
{
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();await t.advance(25000);let s=t.render();assert.equal(s.status,'timeout');assert.equal(s.running,false);assert.equal(s.track,null);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
 s=await t.respond('Late after timeout');assert.equal(s.track,null);await t.advance(120000);assert.equal(t.posts,1);
}
{
 const t=setup();t.render();await flush();await t.render().start('manual');await t.clip();const s=await t.respond(null,503,'not-configured');assert.equal(s.available,false);assert.equal(s.serviceStatus,'not-configured');assert.equal(s.running,false);
}
// P15: silence must not consume requests; auto retries locally, manual releases.
{
 const t=setup();t.render();await flush();await t.render().start('auto');t.recordings.shift().reject(Error('silence'));await flush();let s=t.render();assert.equal(s.status,'silence');assert.equal(s.running,true);assert.equal(s.used,0);assert.equal(t.posts,0);assert.equal(s.canSample,true);await t.advance(15000);s=await t.match('After silence');assert.equal(s.track.title,'After silence');assert.equal(t.posts,1);assert.equal(t.pickers,1);s.stop();
}
{
 const t=setup();t.render();await flush();await t.render().start('manual');t.recordings.shift().reject(Error('silence'));await flush();const s=t.render();assert.equal(s.status,'silence');assert.equal(s.running,false);assert.equal(t.posts,0);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
}
for(const p of ['src/hooks/useNativeMusicConnect.ts','src/hooks/useDesktopMusicConnect.ts','src/components/settings/NativeMusicConnectPanel.tsx','src/components/settings/WebMusicRecognitionPanel.tsx','src/components/NavigationBackgroundMusic.tsx'])compile(p);
assert.match(read('src/components/settings/NativeMusicConnectPanel.tsx'),/music.refresh\(\)/);
assert.match(read('src/components/settings/WebMusicRecognitionPanel.tsx'),/r.detectNow/);
console.log('P13: legacy responses, provider failure, daily quota, timeout, late response, configuration change and P9: manual one-shot, automatic repeated recognition, shared quota, immediate manual refresh, expiry, visibility, stop/late reply, 429 and deactivation passed (simulated).');

// Regression P16: window audio must work as well as a shared browser tab.
for (const mode of ['manual','auto']) {
 const t=setup({enabled:true},'window');t.render();await flush();await t.render().start(mode);
 assert.equal(t.render().status,'listening');const s=await t.match('Window music');assert.equal(s.track.title,'Window music');assert.equal(t.posts,1);assert.equal(s.running,mode==='auto');s.stop();
}
for(const [surface,hasAudio,status] of [['window',false,'no-audio'],['monitor',true,'unsupported']]){
 const t=setup({enabled:true},surface,hasAudio);t.render();await flush();await t.render().start('auto');const s=t.render();assert.equal(s.status,status);assert.equal(s.running,false);assert.equal(t.posts,0);assert.equal(t.streams[0].getTracks().every(x=>x.readyState==='ended'),true);
}
console.log('P16: window manual/automatic, no audio, and full-screen rejection passed (simulated).');

{
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();let s=await t.respond(null,502,{error:'provider',providerStage:'api',providerCode:500,providerHttp:200});assert.equal(s.status,'provider-error');assert.equal(s.diagnostic.code,500);assert.equal(s.running,false);s.stop();assert.equal(t.render().diagnostic,null);
}
console.log('P17: provider diagnostic preserved, cleared on stop, no automatic retry.');

// P18: preserve a blocked redirect and a legacy transport failure in the UI.
for (const diagnostic of [{providerStage:'redirect',providerHttp:307},{providerStage:'transport'}]) {
 const t=setup();t.render();await flush();await t.render().start('auto');await t.clip();const s=await t.respond(null,502,{error:'provider',...diagnostic});assert.equal(s.status,'provider-error');assert.equal(s.diagnostic.stage,diagnostic.providerStage);assert.equal(s.diagnostic.http,diagnostic.providerHttp);assert.equal(s.running,false);await t.advance(120000);assert.equal(t.posts,1);
}
console.log('P18: redirect and transport diagnostics retained; no paid retry.');

// P19-V37: report the actual relay HTTP and deployed revision without leaking arbitrary headers.
{
 const t=setup({enabled:true,revision:'P19-V37'});t.render();await flush();assert.equal(t.render().serviceRevision,'P19-V37');await t.render().start('manual');await t.clip();
 const headers={get:k=>({'x-mss-music-revision':'P19-V37','cf-ray':'1234567890abcdef-CDG'})[k]};
 const s=await t.respond(null,502,{error:'provider',providerStage:'transport'},headers);assert.equal(s.diagnostic.relayHttp,502);assert.equal(s.diagnostic.revision,'P19-V37');assert.equal(s.diagnostic.ray,'1234567890abcdef-CDG');assert.equal(s.running,false);
}
{
 const t=setup({enabled:true,revision:'<unsafe>'});t.render();await flush();assert.equal(t.render().serviceRevision,undefined);await t.render().start('manual');await t.clip();
 const s=await t.respond(null,502,{error:'provider'}, {get:()=>'<unsafe>'});assert.equal(s.diagnostic.revision,undefined);assert.equal(s.diagnostic.ray,undefined);assert.equal(s.diagnostic.relayHttp,502);
}
console.log('P19-V37: server revision, relay HTTP, safe CF-Ray and untrusted header filtering passed.');
