import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base='desktop/music-connect/';
const delay=(f,ms)=>setTimeout(f,Math.max(1,Math.floor(ms/100)));
let tabs=[],frames=new Map(),reads=[],handlers=[],queryStuck=false;
let never=new Promise(()=>{});
const chrome={runtime:{onMessage:{addListener:fn=>handlers.push(fn)}},tabs:{query:async()=>queryStuck?never:tabs},scripting:{executeScript:async o=>{reads.push(o.target.tabId);const v=frames.get(o.target.tabId);if(v instanceof Error)throw v;return await v;}}};
runInNewContext(read(base+'chromium/background.js'),{chrome,URL,setTimeout:delay,clearTimeout});
const sender={tab:{id:99},url:'https://multisports-scoring.pages.dev/',frameId:0};
const ask=(m={},s=sender)=>new Promise(resolve=>handlers[1]({type:'mss-browser-read-v1',...m},s,resolve));
const ytm={id:1,url:'https://music.youtube.com/',audible:true};
const other={id:2,url:'https://www.youtube.com/watch?v=test',audible:false};
const track={title:'Test track',artist:'Test artist',playing:true};
tabs=[ytm,other];
frames.set(1,[{result:track}]);frames.set(2,never);
assert.equal((await ask({type:'mss-browser-probe-v1'})).version,'0.3.3');assert.equal(reads.length,0);
let result=await ask();assert.equal(result.track.title,track.title);assert.equal(result.diagnostic,'playing');
result=await ask();assert.equal(result.track.title,track.title);assert.equal(reads.filter(x=>x===2).length,1,'avoid repeated hung injection');
frames.set(1,[{result:{...track,playing:false}}]);result=await ask();assert.equal(result.diagnostic,'timeout');assert.equal(result.track,undefined);
tabs=[ytm];result=await ask();assert.equal(result.diagnostic,'paused');assert.equal(result.track,undefined);
tabs=[];assert.equal((await ask()).diagnostic,'no-tab');
queryStuck=true;assert.equal((await ask()).diagnostic,'timeout');queryStuck=false;
tabs=[ytm];frames.set(1,[{result:track}]);assert.equal((await ask()).track.title,track.title);
assert.equal(handlers[1]({type:'mss-browser-read-v1'},{...sender,tab:{id:3,incognito:true}},()=>assert.fail()),false);
// Actual content script. Test independent probe, rejection, bounded read and retry.
const listeners=[],posts=[],requests=[];let clock=1000,stuck=true;
const win={addEventListener:(_event,fn)=>listeners.push(fn),postMessage:m=>posts.push(m)};
runInNewContext(read(base+'chromium/mss.js'),{window:win,location:{origin:sender.url.slice(0,-1)},chrome:{runtime:{sendMessage:async m=>{requests.push(m);return m.type==='mss-browser-probe-v1'?{protocol:1,version:'0.3.3'}:stuck?never:{enabled:true,permission:true,track};}}},Date:{now:()=>clock},setTimeout:delay,clearTimeout});
const origin=sender.url.slice(0,-1);
const msg=(type,id)=>({source:win,origin,data:{type,id}});
const receive=listeners[1];
const reading=receive(msg('mss-browser-read-v1','r-1'));
await receive(msg('mss-browser-read-v1','r-2')); // same slot
await receive(msg('mss-browser-probe-v1','probe-1')); // independent slot
assert.equal(posts[0].id,'probe-1');assert.equal(posts[0].result.version,'0.3.3');
assert.equal(Object.keys(requests[1]).join(','),'type');
await reading;assert.equal(posts[1].id,'r-1');assert.equal(posts[1].result.diagnostic,'timeout');assert.equal(posts[1].result.track,undefined);
clock+=2000;stuck=false;await receive(msg('mss-browser-read-v1','r-3'));assert.equal(posts[2].id,'r-3');assert.equal(posts[2].result.track.title,track.title);
await receive({...msg('mss-browser-read-v1','bad-1'),origin:'https://evil.test'});assert.equal(posts.length,3);
// Execute the actual hook using Node's built-in TS strip + isolated test imports.
const strip=p=>stripTypeScriptTypes(read(p),{mode:'transform'});
const evaluate=(p,context,returnNames)=>runInNewContext(strip(p).replace(/^import .*?;\s*$/gm,'').replace(/\bexport\s+(?=(?:const|function|class)\b)/g,'')+'\n({'+returnNames+'});',context);
const prefs=new Map();
const install=evaluate('src/lib/musicConnectInstall.ts',{URL,Date,sessionStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)}},'consumeMusicConnectInstall,cancelMusicConnectInstall,musicConnectDesktopHost');
const common=evaluate('src/lib/universalMusic.ts',{},'EMPTY_MUSIC_SNAPSHOT,normalizeUniversalMusicSnapshot');
let cursor=0,slots=[],effects=[],time=10000,serial=0,hidden=false,pref='0',messages=[],events={},polls=new Map();
const changed=(a,b)=>!a||a.length!==b.length||b.some((d,j)=>d!==a[j]);
const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
const window={location:{origin},crypto:{randomUUID:()=>`id-${++serial}`},postMessage:m=>messages.push(m),addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k],setInterval:f=>{polls.set(++serial,f);return serial;},clearInterval:id=>polls.delete(id)};
const document={get visibilityState(){return hidden?'hidden':'visible';},addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k]};
const hook=evaluate('src/hooks/useBrowserMusicConnect.ts',{React,...install,...common,empty:common.EMPTY_MUSIC_SNAPSHOT,window,document,navigator:{userAgent:'Mozilla Windows'},localStorage:{getItem:()=>pref,setItem:(_,v)=>pref=v},Date:{now:()=>time},URL,Math},'useBrowserMusicConnect');
const render=(active=true)=>{cursor=0;const state=hook.useBrowserMusicConnect(active);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
const tick=(ms=2000)=>{time+=ms;[...polls.values()][0]();};
const reply=(result,id=messages.at(-1).id)=>events.message({source:window,origin,data:{type:'mss-browser-response-v1',id,result}});
const probe={protocol:1,version:'0.3.3'},snap={enabled:true,permission:true,diagnostic:'playing',track:{...track,source:'YouTube Music',sourceId:'browser:1'}};
render();assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply(probe);let state=render();assert.equal(state.browserVersion,'0.3.3');assert.equal(state.enabled,false);
await state.enable(true);render();reply(probe);tick();assert.equal(messages.at(-1).type,'mss-browser-read-v1');reply(snap);assert.equal(render().track.title,track.title);
tick();reply({enabled:true,permission:true,diagnostic:'timeout',sources:[]});state=render();assert.equal(state.available,true);assert.equal(state.browserDiagnostic,'timeout');assert.equal(state.track,undefined);tick();reply(snap);assert.equal(render().track.title,track.title);
tick();const old=messages.at(-1).id;await render().enable(false);render();reply(snap,old);assert.equal(render().track,undefined);assert.equal(pref,'0');assert.equal(messages.at(-1).type,'mss-browser-probe-v1');reply({protocol:1});assert.equal(render().browserVersion,''); // older 0.3.2 protocol
await render().enable(true);render();reply(probe);tick();reply(snap);hidden=true;events.visibilitychange();assert.equal(render().track,undefined);
hidden=false;events.visibilitychange();reply(snap);assert.ok(render().track);tick();tick(6000);assert.equal(render().available,false);assert.equal(render().browserVersion,'');reply(probe);tick();reply(snap);assert.ok(render().track);
render(false);assert.equal(polls.size,0);
for(const kind of ['chromium','firefox']){
 const m=JSON.parse(read(base+kind+'/manifest.json'));assert.equal(m.version,'0.3.3');assert.deepEqual(m.permissions,['activeTab','scripting']);assert.ok(!m.host_permissions.includes('<all_urls>'));assert.equal(m.externally_connectable,undefined);
 for(const name of ['background.js','mss.js','popup.js','popup.html'])assert.equal(read(base+kind+'/'+name),read(base+'chromium/'+name));
}
console.log('PASS V105 P44: bounded reads/query/runtime, active tab survives stalled tab, deduplicated injection, probe independence, transport recovery, actual hook diagnostics/version, OFF/visibility/old bridge compatibility, unchanged permission model.');
