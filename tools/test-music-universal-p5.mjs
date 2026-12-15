import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const common={};runInNewContext(compile('src/lib/universalMusic.ts'),{exports:common});
const raw=(id,playing=true)=>({enabled:true,permission:true,track:{source:id,sourceId:id,title:'Song '+id,artist:'Artist',playing},sources:[{id:'a',name:'A',playing:true},{id:'b',name:'B',playing:true}]});
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
for(const platform of ['android','windows']){
 let cursor=0,effects=[],seq=0,hidden=false,active=true;
 const slots=[],polls=new Map(),timeouts=new Map(),listeners={},pending=[],actions=[];
 const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
 const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn,deps){const i=cursor++;if(changed(slots[i]?.deps,deps))slots[i]={deps,fn};return slots[i].fn;},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const doc={get visibilityState(){return hidden?'hidden':'visible';},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:k=>delete listeners[k]};
 const win={setTimeout:f=>{timeouts.set(++seq,f);return seq;},clearTimeout:id=>timeouts.delete(id),setInterval:f=>{polls.set(++seq,f);return seq;},clearInterval:id=>polls.delete(id),addEventListener:(k,v)=>listeners[k]=v,removeEventListener:k=>delete listeners[k]};
 const get=(preferredSourceId,previousSourceId)=>new Promise((resolve,reject)=>pending.push({preferredSourceId,previousSourceId,resolve,reject}));
 const set=enabled=>new Promise((resolve,reject)=>actions.push({enabled,resolve,reject}));
 const bridge={getSnapshot:p=>get(p.preferredSourceId,p.previousSourceId),setEnabled:p=>set(p.enabled),openPermissionSettings:async()=>{},openYouTubeMusic:async()=>{},openDeezer:async()=>{}};
 const api={readDesktopMusic:(pref,_host,prev)=>get(pref,prev),setDesktopMusicEnabled:set};
 const hook={}; const name=platform==='android'?'useNativeMusicConnect':'useDesktopMusicConnect';
 runInNewContext(compile('src/hooks/'+name+'.ts'),{exports:hook,require:id=>id==='react'?React:id==='@capacitor/core'?{Capacitor:{getPlatform:()=> 'android',isNativePlatform:()=>true,isPluginAvailable:()=>true},registerPlugin:()=>bridge}:id==='../lib/desktopRuntime'?{readDesktopRuntime:async()=>({musicBridge:true})}:id==='../lib/desktopMusic'?api:common,document:doc,window:win});
 const render=()=>{cursor=0;const state=hook[name](active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
 const tick=()=>{assert.equal(polls.size,1);[...polls.values()][0]();};
 const reply=async val=>{assert.equal(pending.length,1);pending.shift().resolve(common.normalizeUniversalMusicSnapshot(val));await flush();return render();};
 render();await flush();render();let state=await reply(raw('a'));assert.equal(state.track.sourceId,'a');
 tick();assert.equal(pending[0].previousSourceId,'a');assert.equal(pending[0].preferredSourceId,'');
 state.preferSource('b');await reply(raw('a')); // invalidate the in-flight response
 tick();assert.equal(pending[0].preferredSourceId,'b');assert.equal(pending[0].previousSourceId,'a');state=await reply(raw('b'));assert.equal(state.track.sourceId,'b');
 state.preferSource('');assert.equal(pending[0].previousSourceId,'b');state=await reply(raw('b'));
 tick();state=await reply({enabled:true,permission:true,sources:[]});assert.equal(state.track,undefined);
 tick();assert.equal(pending[0].previousSourceId,'');state=await reply(raw('a'));
 // A delayed disable must immediately remove metadata, then never restore a stale read.
 tick();const disable=state.enable(false);assert.equal(render().track,undefined);assert.equal(actions.length,1);
 await reply(raw('b'));assert.equal(render().track,undefined);
 actions.shift().resolve();await disable;await flush();assert.equal(pending[0].previousSourceId,'');state=await reply({enabled:false,permission:true});assert.equal(state.enabled,false);
 // Old action completion must not mutate a reactivated hook.
 const enabling=state.enable(true);active=false;render();active=true;render();await flush();render();actions.shift().resolve();await enabling;await flush();assert.equal(render().enabled,false);
 if(!pending.length)tick();state=await reply(raw('b'));assert.equal(state.track.sourceId,'b');
 tick();state=await reply({...raw('b'),permission:false});assert.equal(state.track,undefined);tick();assert.equal(pending[0].previousSourceId,'');await reply({enabled:true,permission:false});
 active=false;render();console.log(platform+': stable source hint, preference race, source disappearance, immediate disable, lifecycle isolation, revoked permission OK (simulated bridge).');
}
const tmp=mkdtempSync(join(tmpdir(),'mss-p5-'));
try{
 const harness=join(tmp,'StablePriorityTest.java');writeFileSync(harness,`package com.multisportsscoring.app;
 public class StablePriorityTest {
 public static void main(String[] args) {
 int count=0;
 for(int x=1;x<=3;x++)for(int y=1;y<=3;y++)for(String explicit:new String[]{"","a","b","missing"})for(String previous:new String[]{"","a","b","missing"}) {
 boolean expected=x!=y?x>y:explicit.equals("a")?true:explicit.equals("b")?false:!previous.equals("b");
 boolean ab=MusicSessionPriority.preferStable(x,"a",y,"b",explicit,previous);
 boolean ba=MusicSessionPriority.preferStable(y,"b",x,"a",explicit,previous);
 if(ab!=expected||ab==ba)throw new AssertionError("order dependent");count++;
 }
 System.out.println("Java stable priority: "+count+" bidirectional scenarios OK");
 }
 }`);
 const source=new URL('../android/app/src/main/java/com/multisportsscoring/app/MusicSessionPriority.java',import.meta.url).pathname;
 const c=spawnSync('javac',['-d',tmp,source,harness],{encoding:'utf8'});assert.equal(c.status,0,c.stderr||String(c.error));
 const r=spawnSync('java',['-cp',tmp,'com.multisportsscoring.app.StablePriorityTest'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);console.log(r.stdout.trim());
}finally{rmSync(tmp,{recursive:true,force:true});}
compile('src/components/settings/NativeMusicConnectPanel.tsx');compile('src/lib/desktopMusic.ts');
