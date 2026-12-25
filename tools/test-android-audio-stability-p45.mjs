import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {isMusicVoiceProtected,subscribeMusicVoiceActivity,setMusicVoiceActivity,shouldListenForAwena} from '../src/lib/musicVoiceActivity.ts';

const prefs={enabled:true,visible:true,inGame:false,android:true,musicProtected:true,explicit:false};
assert.equal(shouldListenForAwena(prefs),false);
assert.equal(shouldListenForAwena({...prefs,explicit:true}),true);
assert.equal(shouldListenForAwena({...prefs,musicProtected:false}),true);
assert.equal(shouldListenForAwena({...prefs,android:false}),true);
assert.equal(shouldListenForAwena({...prefs,explicit:true,visible:false}),false);
assert.equal(shouldListenForAwena({...prefs,explicit:true,inGame:true}),false);
const a={},b={}; let notifications=0;
const unsub=subscribeMusicVoiceActivity(()=>notifications++);
setMusicVoiceActivity(a,true); setMusicVoiceActivity(a,true); setMusicVoiceActivity(b,true);
setMusicVoiceActivity(a,false); assert.equal(isMusicVoiceProtected(),true);
setMusicVoiceActivity(b,false); assert.equal(isMusicVoiceProtected(),false); assert.equal(notifications,2); unsub();

const raw=fs.readFileSync(new URL('../src/awena/AwenaSpeechRecognition.ts',import.meta.url),'utf8');
const js=stripTypeScriptTypes(raw.replace(/^import .*?;\n/,'').replace('export const awenaSpeechRecognition','globalThis.controller'),{mode:'strip'}).replace(/export\s+\{\s*\};?/g,'');
function setup(){
  let starts=0,cancels=0,listening=false,permission='granted',statusGate=null;
  const events={},timers=new Map();let id=0;
  const native={
    addListener:async(n,fn)=>{events[n]=fn;return {remove:async()=>{}};},
    getStatus:async()=>{if(statusGate) await statusGate;return {available:true,permission,listening,onDeviceAvailable:true};},
    startListening:async()=>{starts++;listening=true;events.speechState({state:'starting',listening:true});return {started:true};},
    cancel:async()=>{cancels++;listening=false;events.speechState({state:'idle',listening:false});},
    requestMicrophonePermission:async()=>({granted:permission==='granted'}),
  };
  const doc={visibilityState:'visible'};
  const ctx=vm.createContext({Capacitor:{getPlatform:()=> 'android'},registerPlugin:()=>native,document:doc,
    window:{setTimeout:(fn,delay)=>{timers.set(++id,{fn,delay});return id;},clearTimeout:key=>timers.delete(key)}});
  vm.runInContext(js,ctx);
  const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
  return {c:ctx.controller,doc,timers,settle,starts:()=>starts,cancels:()=>cancels,
    permission:p=>permission=p,gate:p=>statusGate=p,
    emit:(state,error)=>{listening=false;events.speechState({state,error,listening:false});},
    result:()=>{listening=false;events.speechResult({text:'Awena lance X01',final:true});},
    fire:async()=>{const [key,t]=timers.entries().next().value;timers.delete(key);t.fn();await settle();}};
}
{
 const t=setup(); await t.c.start(); await t.c.start(); assert.equal(t.starts(),1);
 let results=0;t.c.onResult(()=>results++);
 t.result();t.emit('idle');assert.equal(results,1);assert.equal(t.timers.size,1);
 assert.ok([...t.timers.values()][0].delay>=800);await t.fire();assert.equal(t.starts(),2);
 t.emit('error','busy');assert.equal([...t.timers.values()][0].delay,2000);await t.fire();
 t.emit('error','audio');assert.equal([...t.timers.values()][0].delay,4000);
 await t.c.pause();assert.equal(t.timers.size,0);assert.equal(t.cancels(),1);
 await t.c.pause();assert.equal(t.cancels(),1);await t.c.resume();assert.equal(t.starts(),4);
 await t.c.stop();assert.equal(t.timers.size,0);assert.equal(t.cancels(),2);
 t.emit('idle');assert.equal(t.timers.size,0);
}
{
 const t=setup();t.permission('denied');await t.c.start();assert.equal(t.starts(),0);assert.equal(t.timers.size,0);
 await t.c.stop();t.permission('granted');await t.c.start();assert.equal(t.starts(),1);
 t.doc.visibilityState='hidden';t.emit('idle');assert.equal(t.timers.size,0);await t.c.stop();
}
{
 const t=setup();let release;t.gate(new Promise(r=>release=r));
 const pending=t.c.start();await t.settle();const stop=t.c.stop();release();
 await Promise.all([pending,stop]);assert.equal(t.starts(),0);assert.equal(t.cancels(),1);
}
const nav=fs.readFileSync(new URL('../src/components/NavigationBackgroundMusic.tsx',import.meta.url),'utf8');
assert.match(nav,/if \(requestSerial !== playRequestSerialRef.current\) return;/);
assert.match(nav,/setNativePlaying\(false\),5000/);
assert.match(nav,/connectedTrack&&nativePlaying&&!ownSession/);
const java=fs.readFileSync(new URL('../android/app/src/main/java/com/multisportsscoring/app/AwenaSpeechRecognitionPlugin.java',import.meta.url),'utf8');
assert.match(java,/recognizer == owner && listening/);
assert.match(java,/recognizer != null && listening/);
console.log('PASS P45: audio reservation; explicit voice; native duplicate starts, terminal callbacks, retry backoff, permission, hidden page and stop race; self-session / stale player guards.');
