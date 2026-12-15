import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const common={},runtime={},desktop={};
runInNewContext(compile('src/lib/universalMusic.ts'),{exports:common});
runInNewContext(compile('src/lib/desktopRuntime.ts'),{exports:runtime,setTimeout,clearTimeout});
runInNewContext(compile('src/lib/desktopMusic.ts'),{exports:desktop,require:id=>id==='./desktopRuntime'?runtime:common,setTimeout,clearTimeout});
const raw={enabled:true,permission:true,track:{source:'Chrome',sourceId:'chrome',title:'Song',artist:'Artist',album:'Album',playing:true,albumImage:'data:image/jpeg;base64,AAAA',duration:100,position:101,credentials:'ignore'},sources:[{id:'chrome',name:'Chrome',playing:true},{id:'vlc',name:'VLC',playing:false}]};
const calls=[];let response=raw;
const origin=runtime.MSS_DESKTOP_ORIGIN;
const host=o=>({location:{origin:o},__TAURI__:{core:{invoke:async(cmd,args)=>{calls.push({cmd,args});return response;}}}});
for(const o of ['https://evil.example','https://multisports-scoring.pages.dev.evil.example','http://multisports-scoring.pages.dev','https://multisports-scoring.pages.dev:444'])await assert.rejects(desktop.readDesktopMusic('',host(o)));
await assert.rejects(desktop.readDesktopMusic('',{location:{origin}}));assert.equal(calls.length,0);
const snapshot=await desktop.readDesktopMusic('chrome',host(origin));assert.equal(snapshot.track.title,'Song');assert.equal(snapshot.track.albumImage,'data:image/jpeg;base64,AAAA');assert.equal(snapshot.track.position,100);assert.equal(snapshot.track.credentials,undefined);assert.equal(snapshot.sources.length,2);assert.equal(calls[0].cmd,'desktop_music_snapshot');assert.equal(calls[0].args.preferredSourceId,'chrome');
await desktop.setDesktopMusicEnabled(true,host(origin));assert.equal(calls.at(-1).cmd,'desktop_music_set_enabled');assert.equal(calls.at(-1).args.enabled,true);
for(const gate of [{enabled:false},{permission:false},{unavailable:true}]){response={...raw,...gate};const x=await desktop.readDesktopMusic('',host(origin));assert.equal(x.track,undefined);assert.equal(x.sources,undefined);}
response={...raw,track:{...raw.track,albumImage:'https://example.com/image.jpg'}};assert.equal((await desktop.readDesktopMusic('',host(origin))).track.albumImage,undefined);
// Exercise actual hook with simulated runtime/IPC and basic dependency-aware React hooks.
let cursor=0,effects=[],intervals=[],pending=[],writes=[],hidden=false;const slots=[],listeners={};
const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn,deps){const i=cursor++;const old=slots[i];if(!old||deps.some((d,j)=>d!==old.deps[j]))slots[i]={fn,deps};return slots[i].fn;},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(!old||deps.some((d,j)=>d!==old.deps[j]))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
const doc={get visibilityState(){return hidden?'hidden':'visible';},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:k=>delete listeners[k]};const win={setInterval:f=>{intervals.push(f);return intervals.length;},clearInterval:()=>{},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:k=>delete listeners[k]};
const stub={readDesktopMusic:id=>new Promise((resolve,reject)=>pending.push({id,resolve,reject})),setDesktopMusicEnabled:async on=>{writes.push(on);}};
const hook={};runInNewContext(compile('src/hooks/useDesktopMusicConnect.ts'),{exports:hook,require:id=>id==='react'?React:id==='../lib/desktopRuntime'?{readDesktopRuntime:async()=>({musicBridge:true})}:id==='../lib/desktopMusic'?stub:common,document:doc,window:win});
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function render(){cursor=0;const state=hook.useDesktopMusicConnect(true);const todo=effects;effects=[];todo.forEach(f=>f());return state;}
render();await flush();render();assert.equal(pending.length,1);pending.shift().resolve(common.normalizeUniversalMusicSnapshot({enabled:false,permission:false}));await flush();let state=render();assert.equal(state.available,true);assert.equal(state.enabled,false);
await state.enable(true);assert.deepEqual(writes,[true]);pending.shift().resolve(snapshot);await flush();state=render();assert.equal(state.track.title,'Song');assert.equal(state.platform,'windows');
state.preferSource('vlc');assert.equal(pending[0].id,'vlc');pending.shift().resolve(snapshot);await flush();state=render();assert.equal(state.preferredSourceId,'vlc');
intervals.at(-1)();intervals.at(-1)();assert.equal(pending.length,1);const stale=pending.shift();await state.enable(false);stale.resolve(snapshot);await flush();state=render();assert.equal(state.track,undefined);assert.equal(state.enabled,false);assert.deepEqual(writes,[true,false]);
intervals.at(-1)();pending.shift().reject(Error('timeout'));await flush();assert.equal(render().unavailable,true);
intervals.at(-1)();pending.shift().resolve(snapshot);await flush();assert.equal(render().track.title,'Song');intervals.at(-1)();const request=pending.shift();hidden=true;listeners.visibilitychange();request.resolve({...snapshot,track:{...snapshot.track,title:'Stale'}});await flush();assert.equal(render().track.title,'Song');hidden=false;listeners.visibilitychange();pending.shift().resolve(common.normalizeUniversalMusicSnapshot({enabled:false,permission:false}));await flush();assert.equal(render().track,undefined);
for(const p of ['src/hooks/useUniversalMusicConnect.ts','src/components/settings/NativeMusicConnectPanel.tsx','src/components/NavigationBackgroundMusic.tsx'])compile(p);
const rust=read('desktop/windows/src-tauri/src/main.rs'),adapter=read('desktop/windows/src-tauri/src/windows_music.rs');assert.match(rust,/CONSENT: AtomicU64 = AtomicU64::new\(0\)/);assert.match(rust,/READ_LOCK.try_lock\(\)/);assert.match(rust,/check_origin\(&window\)\?/);assert.match(adapter,/Manager::RequestAsync\(\)/);assert.match(adapter,/TryGetMediaPropertiesAsync/);assert.match(adapter,/msedgewebview2/);assert.match(adapter,/thumbnail\(128, 128\)/);assert.doesNotMatch(adapter,/TryPlayAsync|TryPauseAsync|https?:\/\//);
console.log('P4: origin rejection, IPC mapping, privacy normalization, activation, preference, stale reply, error recovery, visibility and TSX syntax OK (simulated Windows IPC; native compile not tested).');
