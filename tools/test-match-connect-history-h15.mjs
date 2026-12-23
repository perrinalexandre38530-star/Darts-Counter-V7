import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {historyChainFixture,runHistoryChainValidation,HISTORY_CHAIN_STEPS}=await import('../src/lib/matchConnect/historyChainValidation.ts');
const {parseHistoryBundle,mergeHistoryStats}=await import('../src/lib/matchConnect/historyBridge.ts');
const {isBridgeScopeFor,bridgeScope}=await import('../src/lib/matchConnect/historyReadModel.ts');
// A deterministic in-memory test double; the app's same runner uses real IndexedDB.
function memory(){
 const partitions=new Map();
 function part(scope){if(!partitions.has(scope))partitions.set(scope,{scope,matches:[],links:{}});return partitions.get(scope);}
 return {
  async saveBridgeHistory(scope,matches){let added=0,updated=0,skipped=0;const p=part(scope);for(const m of matches){const i=p.matches.findIndex(r=>r.id===m.id);if(i<0){p.matches.push(structuredClone(m));added++;}else{const old=p.matches[i];const players=old.players.map((v,j)=>({...v,stats:mergeHistoryStats(v.stats,m.players[j].stats).stats}));if(JSON.stringify(players)!==JSON.stringify(old.players)){p.matches[i]={...old,players,detail:true,detailDate:m.detailDate};updated++;}else skipped++;}}return {added,updated,skipped};},
  async listBridgeHistory(scope){return structuredClone(part(scope).matches);},
  async listBridgePartitions(owner,profile){return structuredClone([...partitions.values()].filter(p=>isBridgeScopeFor(p.scope,owner,profile)));},
  async resolveBridgeAccountLink(owner,profile,name,id){part(bridgeScope(owner,profile));for(const p of partitions.values())if(isBridgeScopeFor(p.scope,owner,profile))p.links[name]=id;},
  async saveBridgeLinks(scope,links){part(scope).links=structuredClone(links);}
 };
}
const fixture=historyChainFixture();const report=parseHistoryBundle(fixture.enriched).matches[0];
assert.equal(report.date,'28.03.2026 20:03');assert.equal(report.players[0].stats.avg3,34.73);
const events=[];const results=await runHistoryChainValidation(memory(),s=>events.push(s));
assert.deepEqual(results,events);assert.equal(results.length,HISTORY_CHAIN_STEPS.length);assert(results.every(s=>s.ok));
const fail=memory();fail.listBridgeHistory=async()=>[];const errors=await runHistoryChainValidation(fail);assert.equal(errors.length,2);assert.equal(errors[1].ok,false);
const isolated=read('src/lib/matchConnect/historyBridgeStore.ts','utf8');
assert(isolated.includes("createBridgeStore(DB,true)"));assert(isolated.includes("createBridgeStore(name,false)"));assert(isolated.includes("DB+'-selftest-'"));assert(isolated.includes('indexedDB.deleteDatabase(name)'));assert(isolated.includes("if(emitUpdates&&typeof window"));
const panel=read('src/components/matchConnect/HistoryChainValidationPanel.tsx','utf8');assert(panel.includes('withIsolatedBridgeHistory(store=>runHistoryChainValidation'));assert(panel.includes('base de test supprimée'));
const bridge=read('src/components/matchConnect/HistoryBridgePanel.tsx','utf8');assert(bridge.includes('HistoryChainValidationPanel disabled={busy||!!status?.running}'));
console.log('H15 OK — 7-step runner with memory double, failure detection, isolated IndexedDB wiring (real browser run pending).');
