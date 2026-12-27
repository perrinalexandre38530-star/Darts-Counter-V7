import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for(const kind of ['chromium','firefox']){
 const base=`desktop/music-connect/${kind}/`;
 const context=vm.createContext({chrome:{runtime:{onMessage:{addListener(){}}}},URL,location:{protocol:'https:',hostname:'www.deezer.com'},navigator:{mediaSession:{metadata:{title:'Diamonds and Guns',artist:'Transplants'},playbackState:'playing'}},document:{querySelectorAll:()=>[],querySelector:()=>null}});
 vm.runInContext(fs.readFileSync(base+'background.js','utf8'),context);
 assert.equal(vm.runInContext('readUniversalMedia("www.deezer.com").title',context),'Diamonds and Guns');
 assert.equal(vm.runInContext('readUniversalMedia("www.deezer.com").artist',context),'Transplants');
 assert.equal(vm.runInContext('readUniversalMedia("evil.test")',context),null);
 context.navigator.mediaSession.metadata=null;
 context.document.querySelector=()=>({querySelector:s=>({textContent:s.includes('track-title')?'Test title':'Test artist'})});
 assert.equal(vm.runInContext('readUniversalMedia("www.deezer.com").title',context),'Test title');
 assert.equal(vm.runInContext('readUniversalMedia("www.deezer.com").artist',context),'Test artist');
 assert.equal(vm.runInContext('cleanBrowserTrack({title:"x",playing:true},{url:"https://www.deezer.com/",id:1,mutedInfo:{muted:true}}).playing',context),false);
 assert.equal(JSON.parse(fs.readFileSync(base+'manifest.json')).version,'0.3.4');
}
console.log('PASS P47: 14 assertions (simulated browser metadata, fallback, host, mute, version).');
