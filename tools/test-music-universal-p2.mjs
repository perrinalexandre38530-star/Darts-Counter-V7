import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const common={};runInNewContext(compile('src/lib/universalMusic.ts'),{exports:common});
const raw={enabled:true,permission:true,track:{source:'VLC',sourceId:'org.videolan.vlc',title:'Song',artist:'Artist',playing:true},sources:[{id:'org.videolan.vlc',name:'VLC',playing:true,secret:'no'},{id:'deezer.android.app',name:'Deezer',playing:false},{id:'org.videolan.vlc',name:'Duplicate'},null,{}, {id:'x',name:''}]};
const valid=common.normalizeUniversalMusicSnapshot(raw);
assert.equal(valid.track.sourceId,'org.videolan.vlc');assert.equal(valid.sources.length,2);assert.equal(valid.sources[0].secret,undefined);assert.equal(valid.sources[1].playing,false);
for(const gate of [{enabled:false},{permission:false},{unavailable:true}]){const x=common.normalizeUniversalMusicSnapshot({...raw,...gate});assert.equal(x.track,undefined);assert.equal(x.sources,undefined);}
assert.equal(common.normalizeUniversalMusicSnapshot({...raw,track:undefined}).sources.length,2);
assert.equal(common.normalizeUniversalMusicSnapshot({...raw,sources:Array.from({length:200},(_,i)=>({id:String(i),name:'Player'}))}).sources.length,128);
// Exercise the actual Java priority function with the standard JDK, no Android mocks.
const tmp=mkdtempSync(join(tmpdir(),'mss-music-p2-'));
try{
 const javaPath='android/app/src/main/java/com/multisportsscoring/app/MusicSessionPriority.java';
 const harness=join(tmp,'PriorityTest.java');writeFileSync(harness,`package com.multisportsscoring.app;
 public class PriorityTest {
 public static void main(String[] args) {
 int count=0;
 for(int next=0;next<=3;next++)for(int best=0;best<=3;best++)for(String chosen:new String[]{"", "a", "b"}) {
 boolean expected=next>0&&(next>best||(next==best&&chosen.equals("a")));
 if(MusicSessionPriority.prefer(next,"a",best,"b",chosen)!=expected)throw new AssertionError("priority");count++;
 }
 if(MusicSessionPriority.prefer(3,"a",3,"a","a"))throw new AssertionError("same player");
 System.out.println("Java priority: "+(count+1)+" cases OK");
 }
 }`);
 const c=spawnSync('javac',['-d',tmp,new URL('../'+javaPath,import.meta.url).pathname,harness],{encoding:'utf8'});assert.equal(c.status,0,c.stderr||String(c.error));
 const r=spawnSync('java',['-cp',tmp,'com.multisportsscoring.app.PriorityTest'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);console.log(r.stdout.trim());
}finally{rmSync(tmp,{recursive:true,force:true});}
// Exercise the actual hook against a fake Capacitor bridge and React hook lifecycle.
let cursor=0, effects=[], pending=[], intervals=[], timeouts=new Map(), seq=0, hidden=false;
const slots=[];const listeners={};const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn){cursor++;return fn;},useEffect(fn){const i=cursor++;if(!(i in slots)){slots[i]=true;effects.push(fn);}}};
const bridge={getSnapshot:p=>new Promise((resolve,reject)=>pending.push({p,resolve,reject})),setEnabled:async()=>{},openPermissionSettings:async()=>{},openYouTubeMusic:async()=>{},openDeezer:async()=>{}};
const doc={get visibilityState(){return hidden?'hidden':'visible';},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:()=>{}};
const win={setTimeout:f=>{const id=++seq;timeouts.set(id,f);return id;},clearTimeout:id=>timeouts.delete(id),setInterval:f=>{intervals.push(f);return 1;},clearInterval:()=>{},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:()=>{}};
const hook={};runInNewContext(compile('src/hooks/useNativeMusicConnect.ts'),{exports:hook,require:id=>id==='react'?React:id==='@capacitor/core'?{Capacitor:{getPlatform:()=> 'android',isNativePlatform:()=>true,isPluginAvailable:()=>true},registerPlugin:()=>bridge}:common,document:doc,window:win});
function render(){cursor=0;return hook.useNativeMusicConnect(true);}
let state=render();const cleanup=effects.map(f=>f());assert.equal(pending.length,1);pending.shift().resolve(raw);await flush();state=render();assert.equal(state.track.title,'Song');
state.preferSource('deezer.android.app');assert.equal(pending.length,1);assert.equal(pending[0].p.preferredSourceId,'deezer.android.app');pending.shift().resolve(raw);await flush();state=render();assert.equal(state.preferredSourceId,'deezer.android.app');
intervals[0]();assert.equal(pending.length,1);intervals[0]();assert.equal(pending.length,1);const stale=pending.shift();const disabling=state.enable(false);await disabling;stale.resolve(raw);await flush();state=render();assert.equal(state.track,undefined);assert.equal(state.enabled,false);assert.equal(state.preferredSourceId,'');
intervals[0]();const stalled=pending.shift();assert.equal(timeouts.size,1);[...timeouts.values()][0]();await flush();state=render();assert.equal(state.unavailable,true);stalled.resolve(raw);await flush();assert.equal(render().track,undefined);
intervals[0]();pending.shift().resolve(raw);await flush();assert.equal(render().track.title,'Song');
intervals[0]();const hiddenRequest=pending.shift();hidden=true;listeners.visibilitychange();hiddenRequest.resolve({...raw,track:{...raw.track,title:'Stale'}});await flush();assert.equal(render().track.title,'Song');hidden=false;listeners.visibilitychange();pending.shift().resolve({...raw,permission:false});await flush();assert.equal(render().track,undefined);assert.equal(render().sources,undefined);cleanup.forEach(f=>f?.());
compile('src/components/settings/NativeMusicConnectPanel.tsx');
console.log('Universal P2: source normalization, preference, no parallel poll, disable race, timeout recovery, hidden callback invalidation and permission revocation OK (simulated bridge).');
