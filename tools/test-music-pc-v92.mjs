import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base='desktop/music-connect/';
let tabs=[],frames=new Map(),reads=0,handlers=[];
const chrome={runtime:{onMessage:{addListener:fn=>handlers.push(fn)}},tabs:{query:async()=>tabs},scripting:{executeScript:async o=>{reads++;const v=frames.get(o.target.tabId);if(v instanceof Error)throw v;return [{result:v}];}}};
const location={protocol:'https:',hostname:'music.youtube.com',pathname:'/'};
const session={metadata:null,playbackState:'playing'};
const bar={querySelector:s=>s.includes('.title')?{textContent:'Diamonds and Guns'}:{textContent:'The Transplants • Transplants',querySelector:()=>({textContent:'The Transplants'})}};
const document={title:'YouTube Music',querySelectorAll:()=>[],querySelector:s=>s==='ytmusic-player-bar'?bar:null};
const ctx={chrome,URL,setTimeout,clearTimeout,location,navigator:{mediaSession:session},document};
runInNewContext(read(base+'chromium/background.js'),ctx);
const inspect=()=>runInNewContext('readUniversalMedia(location.hostname)',ctx);
let t=inspect();assert.equal(t.title,'Diamonds and Guns');assert.equal(t.artist,'The Transplants');assert.equal(t.playing,true);
session.metadata={title:'Another song',artist:'Another artist'};t=inspect();assert.equal(t.title,'Another song');assert.equal(t.artist,'Another artist');session.metadata=null;
location.hostname='www.youtube.com';location.pathname='/watch';document.querySelector=()=>null;document.title='The Transplants - "Diamonds and Guns" - YouTube';document.querySelectorAll=()=>[{currentSrc:'blob:test',readyState:4,ended:false,paused:false,muted:false,volume:1}];
t=inspect();assert.equal(t.title,'Diamonds and Guns');assert.equal(t.artist,'The Transplants');
document.querySelectorAll=()=>[{currentSrc:'blob:test',readyState:4,ended:false,paused:true,muted:false,volume:1}];assert.equal(inspect().playing,false);
const sender={tab:{id:99},url:'https://multisports-scoring.pages.dev/',frameId:0};
const call=(type='mss-browser-read-v1',s=sender)=>new Promise(resolve=>handlers[1]({type},s,resolve));
assert.equal((await call('mss-browser-probe-v1')).protocol,1);assert.equal(reads,0);
assert.equal((await call()).diagnostic,'no-tab');
tabs=[{id:1,url:'https://music.youtube.com/',audible:true}];frames.set(1,new Error('host denied'));assert.equal((await call()).diagnostic,'blocked');
frames.set(1,{playing:true});assert.equal((await call()).diagnostic,'no-metadata');
frames.set(1,{...t,playing:false});assert.equal((await call()).diagnostic,'paused');
frames.set(1,{...t,playing:true});let result=await call();assert.equal(result.diagnostic,'playing');assert.equal(result.track.title,'Diamonds and Guns');
tabs[0].mutedInfo={muted:true};assert.equal((await call()).track,undefined);
tabs[0].incognito=true;assert.equal((await call()).diagnostic,'no-tab');
assert.equal(handlers[1]({type:'mss-browser-read-v1'},{...sender,tab:{id:99,incognito:true}},()=>assert.fail()),false);
assert.equal(handlers[1]({type:'mss-browser-read-v1'},{...sender,url:'https://evil.test'},()=>assert.fail()),false);
for(const kind of ['chromium','firefox']){
 const m=JSON.parse(read(base+kind+'/manifest.json'));assert.equal(m.version,'0.3.3');assert.deepEqual(m.permissions,['activeTab','scripting']);assert.ok(!m.host_permissions.includes('<all_urls>'));assert.equal(m.externally_connectable,undefined);
 for(const file of ['background.js','popup.js','popup.html'])assert.equal(read(base+kind+'/'+file),read(base+'chromium/'+file));
}
async function link(url,success=true){
 const calls=[],button={addEventListener:(_event,fn)=>button.click=fn},status={};
 const api={tabs:{query:async()=>[{id:9,url}]},permissions:{request:async arg=>{calls.push(['permission',arg]);return true;}},scripting:{getRegisteredContentScripts:async()=>[],registerContentScripts:async arg=>calls.push(['register',arg]),executeScript:async arg=>{calls.push([arg.func?'probe':'inject',arg]);return [{result:arg.func?success:undefined}];}}};
 runInNewContext(read(base+'chromium/popup.js'),{chrome:api,URL,document:{getElementById:id=>id==='status'?status:button}});
 for(let i=0;i<5;i++)await Promise.resolve();await button.click();return{calls,status};
}
assert.match((await link('https://multisports-scoring.pages.dev/')).status.textContent,/Liaison vérifiée/);
assert.match((await link('https://multisports-scoring.pages.dev/',false)).status.textContent,/non confirmé/);
const dev=await link('https://dartscounterv7-ywyz--5173--9d3f0376.local-corp.webcontainer.io/');
assert.deepEqual(dev.calls.map(c=>c[0]),['permission','register','inject','probe']);
assert.match(dev.status.textContent,/Liaison vérifiée/);
assert.equal((await link('https://evil.test/')).calls.length,0);
console.log('PASS PC V92: YouTube/YouTube Music fallback, metadata priority, play/pause, diagnostics, private tabs exclusion, verified link, DEV grants, no new permissions.');
