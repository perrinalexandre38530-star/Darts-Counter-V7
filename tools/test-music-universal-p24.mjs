import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const base='desktop/music-connect/';const listeners=[];let tabs=[],calls=[],values=new Map();
const chrome={runtime:{onMessage:{addListener:fn=>listeners.push(fn)}},tabs:{query:async()=>tabs},scripting:{executeScript:async o=>{calls.push(o);return [{result:values.get(o.target.tabId)}];}}};
const ctx={chrome,URL,setTimeout,clearTimeout,location:{protocol:'https:',hostname:'www.youtube.com',pathname:'/watch'},navigator:{mediaSession:{metadata:null}},document:{querySelectorAll:()=>[{currentSrc:'blob:test',readyState:4,ended:false,paused:false,muted:false,volume:1}],querySelector:()=>({textContent:'The Transplants - "Diamonds and Guns"'})}};
runInNewContext(read(base+'chromium/background.js'),ctx);const listener=listeners[1];
let track=runInNewContext('readUniversalMedia("www.youtube.com")',ctx);assert.equal(track.artist,'The Transplants');assert.equal(track.title,'Diamonds and Guns');assert.equal(track.playing,true);assert.equal(runInNewContext('readUniversalMedia("open.spotify.com")',ctx),null);
ctx.document.querySelectorAll=()=>[{currentSrc:'x',readyState:4,ended:false,paused:true,muted:false,volume:1}];ctx.navigator.mediaSession.playbackState='playing';assert.equal(runInNewContext('readUniversalMedia("www.youtube.com").playing',ctx),false);
const sender={frameId:0,tab:{id:99},url:'https://multisports-scoring.pages.dev/'};
const ask=(m={},s=sender)=>new Promise(resolve=>listener({type:'mss-browser-read-v1',...m},s,resolve));
assert.equal((await ask({type:'mss-browser-probe-v1'})).protocol,1);assert.equal(calls.length,0);
for(const bad of [{...sender,url:'https://evil.test'},{...sender,frameId:2},{...sender,url:'https://multisports-scoring.pages.dev.evil.test'}])assert.equal(listener({type:'mss-browser-read-v1'},bad,()=>assert.fail()),false);
assert.equal((await ask()).track,undefined);
tabs=[{id:1,url:'https://www.youtube.com/watch?v=x',audible:true},{id:2,url:'https://open.spotify.com/track/x',audible:true},{id:3,url:'https://evil.test',audible:true},{id:4,url:'https://www.deezer.com/track/x',audible:true,incognito:true}];values.set(1,{...track,albumImage:'https://i.ytimg.com/vi/x/hqdefault.jpg?token=hidden'});values.set(2,{title:'Song 2',artist:'Artist 2',playing:true,albumImage:'https://evil.test/a'});
let r=await ask();assert.equal(r.track.source,'YouTube');assert.equal(r.track.albumImage,'https://i.ytimg.com/vi/x/hqdefault.jpg');assert.equal(r.sources.length,2);assert.ok(calls.every(c=>[1,2].includes(c.target.tabId)));
r=await ask({previous:'browser:2'});assert.equal(r.track.title,'Song 2');assert.equal(r.track.albumImage,undefined);r=await ask({preferred:'browser:1',previous:'browser:2'});assert.equal(r.track.source,'YouTube');
values.set(1,{...track,playing:false});assert.equal((await ask({preferred:'browser:1'})).track.source,'Spotify');tabs[1].mutedInfo={muted:true};assert.equal((await ask()).track,undefined);
assert.equal((await ask({type:'mss-browser-probe-v1'},{...sender,frameId:2,url:'https://dartscounterv7-ywyz--5173--9d3f0376.local-corp.webcontainer.io/'})).protocol,1);
for(const kind of ['chromium','firefox']){const m=JSON.parse(read(base+kind+'/manifest.json'));assert.ok(!m.host_permissions.includes('<all_urls>'));assert.equal(m.externally_connectable,undefined);assert.ok(m.optional_host_permissions.includes('https://*.webcontainer.io/*'));assert.ok(!m.host_permissions.includes('https://*.webcontainer.io/*'));assert.equal(m.content_scripts[0].matches.length,2);for(const f of ['background.js','mss.js','popup.js'])assert.equal(read(base+kind+'/'+f),read(base+'chromium/'+f));}
const session=new Map();let installNow=10000;const install={};runInNewContext(compile('src/lib/musicConnectInstall.ts'),{exports:install,URL,Date:{now:()=>installNow},sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)}});
const common={};runInNewContext(compile('src/lib/universalMusic.ts'),{exports:common});
// Actual hook with simulated browser messages, timers and React lifecycle.
let cursor=0,effects=[],slots=[],time=10000,serial=0,hidden=false,pref='0',messages=[],events={},polls=new Map();
const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
const win={location:{origin:'https://multisports-scoring.pages.dev'},crypto:{randomUUID:()=>`id-${++serial}`},postMessage:m=>messages.push(m),addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k],setInterval:f=>{polls.set(++serial,f);return serial;},clearInterval:id=>polls.delete(id)};
const doc={get visibilityState(){return hidden?'hidden':'visible';},addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k]};const nav={userAgent:'Mozilla Windows'};
const hook={};runInNewContext(compile('src/hooks/useBrowserMusicConnect.ts'),{exports:hook,require:id=>id==='react'?React:id.includes('musicConnectInstall')?install:common,window:win,document:doc,navigator:nav,localStorage:{getItem:()=>pref,setItem:(_,v)=>pref=v},Date:{now:()=>time},URL,Math});
const render=(active=true)=>{cursor=0;const state=hook.useBrowserMusicConnect(active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
const tick=(ms=2000)=>{time+=ms;[...polls.values()][0]();};const reply=(result,id=messages.at(-1).id,origin=win.location.origin)=>events.message({source:win,origin,data:{type:'mss-browser-response-v1',id,result}});
render();assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply({protocol:1});let state=render();assert.equal(state.available,true);assert.equal(state.enabled,false);tick();assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply({protocol:1});await state.enable(true);render();reply({protocol:1});tick();assert.equal(messages.at(-1).type,'mss-browser-read-v1');const snap={enabled:true,permission:true,track:{...track,source:'YouTube',sourceId:'browser:1',albumImage:'https://i.ytimg.com/x.jpg?x=y',actions:['pause']}};
reply(snap,'wrong');assert.equal(render().track,undefined);reply(snap,undefined,'https://evil.test');assert.equal(render().track,undefined);reply(snap);state=render();assert.equal(state.track.title,'Diamonds and Guns');assert.equal(state.track.albumImage,'https://i.ytimg.com/x.jpg');assert.equal(state.track.actions,undefined);tick();reply({...snap,track:{...snap.track,title:'Next song'}});assert.equal(render().track.title,'Next song');
tick();const late=messages.at(-1).id;await render().enable(false);render();reply(snap,late);assert.equal(render().track,undefined);assert.equal(pref,'0');assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply({protocol:1});await render().enable(true);render();reply({protocol:1});tick();reply(snap);assert.ok(render().track);tick();tick(6000);assert.equal(render().track,undefined);assert.equal(render().available,false);reply({protocol:1});tick();reply(snap);assert.ok(render().track);hidden=true;events.visibilitychange();assert.equal(render().track,undefined);hidden=false;events.visibilitychange();reply(snap);assert.ok(render().track);render(false);assert.equal(polls.size,0);assert.equal(Object.keys(events).length,0);nav.userAgent='Android';assert.equal(render().available,false);
// Explicit install consent enables once on a valid probe; ordinary installation stays OFF.
nav.userAgent='Mozilla Windows';render(false);pref='0';slots=[];install.beginMusicConnectInstall();render();reply({protocol:1});state=render();assert.equal(state.enabled,true);assert.equal(pref,'1');assert.equal(session.size,0);reply({protocol:1});tick();reply(snap);assert.ok(render().track);await render().enable(false);render();reply({protocol:1});assert.equal(render().enabled,false);render(false);
// Verify adapter selection without changing existing native behavior.
const uni={};let android=false,desktop=false,browser=true,order=[];
runInNewContext(compile('src/hooks/useUniversalMusicConnect.ts'),{exports:uni,require:id=>id.includes('Native')?{useNativeMusicConnect:a=>{order.push(a);return{available:android&&a};}}:id.includes('Desktop')?{useDesktopMusicConnect:a=>{order.push(a);return{available:desktop&&a,platform:'windows'};}}:{useBrowserMusicConnect:a=>{order.push(a);return{available:browser&&a,platform:'browser'};}}});
assert.equal(uni.useUniversalMusicConnect(true).platform,'browser');android=true;assert.equal(uni.useUniversalMusicConnect(true).platform,'android');android=false;desktop=true;assert.equal(uni.useUniversalMusicConnect(true).platform,'windows');assert.deepEqual(order,[true,true,true,true,false,false,true,true,false]);
compile('src/components/settings/NativeMusicConnectPanel.tsx');console.log('P24: metadata, YouTube fallback, origin gates, probe privacy, source priority, cover, ON/OFF, late reply, timeout, visibility, mobile and native priority OK (simulated).');

// Popup: official origin uses existing access, DEV requests only its exact host.
async function popup(url,grant=true,registered=false){
  const calls=[],status={},button={addEventListener:(_event,fn)=>button.click=fn};
  const api={tabs:{query:async()=>[{id:9,url}]},permissions:{request:async arg=>{calls.push(['permission',arg]);return grant;}},scripting:{getRegisteredContentScripts:async()=>registered?[{}]:[],registerContentScripts:async arg=>calls.push(['register',arg]),executeScript:async arg=>{calls.push([arg.func?'probe':'inject',arg]);return [{result:true}];}}};
  runInNewContext(read(base+'chromium/popup.js'),{chrome:api,URL,document:{getElementById:id=>id==='status'?status:button}});
  for(let i=0;i<4;i++)await Promise.resolve();await button.click();return{calls,status};
}
assert.equal((await popup('https://multisports-scoring.pages.dev/')).calls[0][0],'inject');
const dev='https://dartscounterv7-ywyz--5173--9d3f0376.local-corp.webcontainer.io/';
let test=await popup(dev);assert.equal(test.calls[0][1].origins[0],dev+'*');assert.equal(test.calls[1][1][0].persistAcrossSessions,true);assert.equal(test.calls[1][1][0].allFrames,true);assert.equal(test.calls[2][0],'inject');assert.equal(test.calls[3][0],'probe');assert.match(test.status.textContent,/Liaison vérifiée/);
assert.equal((await popup(dev,false)).calls.length,1);assert.equal((await popup(dev,true,true)).calls.length,3);assert.equal((await popup('https://evil.test')).calls.length,0);
// Content script: validates origin, correlation ID, and prevents parallel requests.
const events2=[],posts=[],requests=[];const win2={addEventListener:(_k,f)=>events2.push(f),postMessage:(m,o)=>posts.push({m,o})};
let clock=1000;runInNewContext(read(base+'chromium/mss.js'),{window:win2,setTimeout,clearTimeout,location:{origin:'https://multisports-scoring.pages.dev'},chrome:{runtime:{sendMessage:async m=>{requests.push(m);return{protocol:1};}}},Date:{now:()=>clock}});
const bridge2=events2[1];const evt={source:win2,origin:'https://multisports-scoring.pages.dev',data:{type:'mss-browser-probe-v1',id:'id-1'}};
await bridge2({...evt,origin:'https://evil.test'});await bridge2({...evt,data:{...evt.data,id:'bad id'}});assert.equal(requests.length,0);await bridge2(evt);assert.equal(requests.length,1);assert.equal(posts[0].m.id,'id-1');await bridge2(evt);assert.equal(requests.length,1);clock+=1000;await bridge2({...evt,data:{...evt.data,id:'id-2'}});assert.equal(requests.length,2);
console.log('P24: exact DEV grant, persistent script registration, refused permission, official connection and content bridge origin/ID/rate checks OK (simulated).');

nav.userAgent='Mozilla Android Mobile Chrome/140';nav.platform='Win32';render();assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply({protocol:1});assert.equal(render().available,true);render(false);nav.platform='Linux armv8l';render();assert.equal(render().available,false);render(false);
console.log('V91: extension probe stays available on Windows mobile emulation.');
