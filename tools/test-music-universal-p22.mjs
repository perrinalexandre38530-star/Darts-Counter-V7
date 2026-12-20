import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const visible={};runInNewContext(compile('src/lib/musicVisibleTitle.ts'),{exports:visible});
const parse=(s,c=96)=>JSON.parse(JSON.stringify(visible.parseVisibleMusicTitle(s,c)));
assert.deepEqual(parse('The Transplants - "Diamonds and Guns"'),{artist:'The Transplants',title:'Diamonds and Guns'});
assert.deepEqual(parse('SKINDRED — Worlds on Fire'),{artist:'SKINDRED',title:'Worlds on Fire'});
assert.deepEqual(parse('The Transplants – “Diamonds and Guns”\nThe Transplants – “Diamonds and Guns”'),{artist:'The Transplants',title:'Diamonds and Guns'});
for(const [s,c] of [['The Transplants - Diamonds and Guns',55],['Diamonds and Guns',99],['Bad Religion - Punk Rock Song\nThe Transplants - Diamonds and Guns',95],['À suivre - Another song',99],['https://evil.example - Song',99],['A - B - C',98]])assert.equal(parse(s,c),null,s);
const crop=visible.visibleTitleCrop(1280,720,'bottom');assert.ok(crop.y>=560);assert.ok(crop.x+crop.w<900);assert.ok(crop.y+crop.h<=720);
const html=read('public/music-ocr-frame.html'),inline=html.match(/<script>([\s\S]*?)<\/script>/)[1];assert.ok(html.includes('sha256-'+createHash('sha256').update(inline).digest('base64')));assert.match(html,/default-src 'none'/);assert.match(inline,/event.source!==parent/);assert.match(inline,/event.origin!==parentOrigin/);assert.match(inline,/cacheMethod:'none'/);assert.match(read('public/_headers'),/sandbox allow-scripts; frame-ancestors 'self'/);assert.match(read('public/sw.js'),/"\/music-ocr-frame.html"/);
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
function setup({surface='browser',enabled=false}={}){
 let cursor=0,effects=[],seq=0,now=0,hidden=false,active=true,pickers=0,posts=0,reads=0,closed=0;
 const slots=[],timers=new Map(),pending=[],streams=[];
 const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
 const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn,deps){const i=cursor++;if(changed(slots[i]?.deps,deps))slots[i]={deps,fn};return slots[i].fn;},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const getDisplayMedia=async opts=>{pickers++;assert.equal(opts.audio,false);const video={readyState:'live',stop(){this.readyState='ended';},getSettings:()=>({displaySurface:surface}),addEventListener(_,fn){this.end=fn;}};const stream={getAudioTracks:()=>[],getVideoTracks:()=>[video],getTracks:()=>[video]};streams.push(stream);return stream;};
 const adapter={...visible,createVisibleTitleReader:()=>({read:region=>{reads++;assert.equal(region,'bottom');return new Promise((resolve,reject)=>pending.push({resolve,reject}));},close:()=>closed++})};
 const lib={CLIP_MS:10000,MAX_RECOGNITIONS:5,RECOGNITION_INTERVAL:60000,RECOGNITION_PATH:'/api/music/recognize',HIGH_QUALITY_REVISION:'P22-V46',normalizeRecognition:x=>x||null};
 const ex={};runInNewContext(compile('src/hooks/useWebMusicRecognition.ts'),{exports:ex,require:id=>id==='react'?React:id.includes('musicVisibleTitle')?adapter:lib,navigator:{mediaDevices:{getDisplayMedia}},MediaRecorder:class{},AbortController,document:{get visibilityState(){return hidden?'hidden':'visible';}},Date:{now:()=>now},setTimeout:(fn,delay)=>{timers.set(++seq,{fn,at:now+delay});return seq;},clearTimeout:id=>timers.delete(id),fetch:(_url,opts)=>{if(opts.method==='POST')posts++;return Promise.resolve({ok:true,json:async()=>({enabled,status:enabled?'ready':'provider-quota',revision:'P22-V46'})});}});
 const render=()=>{cursor=0;const state=ex.useWebMusicRecognition(active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
 const advance=async ms=>{const end=now+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);next[1].fn();await flush();}now=end;};
 const result=async title=>{assert.equal(pending.length,1);pending.shift().resolve(title?{title,artist:'The Transplants'}:null);await flush();return render();};
 return {render,advance,result,pending,streams,get reads(){return reads;},get posts(){return posts;},get pickers(){return pickers;},get closed(){return closed;},hide:v=>{hidden=v;},deactivate:()=>{active=false;render();}};
}
{
 const t=setup();t.render();await flush();let s=t.render();assert.equal(s.available,false);assert.equal(s.visibleSupported,true);assert.equal(s.serviceStatus,'provider-quota');s.detectVisibleNow();await flush();s=await t.result('Diamonds and Guns');assert.equal(s.track.title,'Diamonds and Guns');assert.equal(s.method,'visible');assert.equal(s.running,false);assert.equal(t.closed,1);assert.equal(t.posts,0);await t.advance(30000);assert.equal(t.render().track,null);
}
{
 const t=setup();t.render();await flush();await t.render().startVisible('auto');let s=await t.result('One');assert.equal(s.running,true);assert.equal(s.canSample,true);for(let i=0;i<7;i++){await t.advance(10000);s=await t.result('Track '+i);}assert.equal(s.track.title,'Track 6');assert.equal(t.pickers,1);assert.equal(t.posts,0);s.detectVisibleNow();s.detectVisibleNow();assert.equal(t.pending.length,1);s=await t.result(null);assert.equal(s.track,null);assert.equal(s.status,'title-not-visible');t.hide(true);await t.advance(10000);assert.equal(t.pending.length,0);t.hide(false);await t.advance(3000);assert.equal(t.pending.length,1);t.render().stop();s=await t.result('Late');assert.equal(s.track,null);assert.equal(s.running,false);assert.equal(t.streams[0].getTracks()[0].readyState,'ended');assert.equal(t.posts,0);
}
{
 const t=setup({surface:'window'});t.render();await flush();await t.render().startVisible('auto');assert.equal(t.render().status,'unsupported');assert.equal(t.reads,0);assert.equal(t.streams[0].getTracks()[0].readyState,'ended');
}
{
 const t=setup();t.render();await flush();await t.render().startVisible('manual');t.pending.shift().reject(Error('ocr-unavailable'));await flush();assert.equal(t.render().status,'ocr-unavailable');assert.equal(t.render().running,false);assert.equal(t.posts,0);
}
for(const p of ['src/components/settings/WebMusicRecognitionPanel.tsx','src/components/settings/MusicRecognitionServiceTest.tsx','src/components/NavigationBackgroundMusic.tsx','functions/api/music/recognize.ts'])compile(p);
assert.match(read('src/components/settings/WebMusicRecognitionPanel.tsx'),/r.startVisible\('auto',region\)/);assert.match(read('src/components/NavigationBackgroundMusic.tsx'),/artist:webRecognition.track.artist\|\|L/);
console.log('P22: exact artist/title split, confidence and ambiguity rejection, pinned sandbox/CSP hash, quota-independent manual and 8+ automatic reads, no audio requests, visibility, cleanup, stale result rejection, unsupported window and OCR error (engine simulated).');

assert.deepEqual(parse("L'ENTOURLOOP - En Roue Libre Mix - Special Radio Nova (Official Video)"),{artist:"L'ENTOURLOOP",title:"En Roue Libre Mix - Special Radio Nova (Official Video)"});
assert.match(html,/connect-src https:\/\/cdn\.jsdelivr\.net data:;/);
assert.match(read('src/lib/musicVisibleTitle.ts'),/rev=P26-V91/);
assert.match(read('src/components/NavigationBackgroundMusic.tsx'),/'ocr-unavailable': L\(/);
console.log('V91: isolated WASM data fetch policy, multi-hyphen title and OCR diagnostic.');
