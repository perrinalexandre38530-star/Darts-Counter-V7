import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
// Use the actual TypeScript sync and pure model with a controlled in-memory transport.
const stub=source=>'data:text/javascript,'+encodeURIComponent(source);
registerHooks({resolve(specifier,context,next){
 if(specifier==='../supabaseClient'&&context.parentURL?.endsWith('/historyCloudSync.ts'))return {url:stub('export const supabase=globalThis.__h9.client'),shortCircuit:true};
 if(specifier==='./historyBridgeStore'&&context.parentURL?.endsWith('/historyCloudSync.ts'))return {url:stub('export const listBridgePartitions=async()=>globalThis.__h9.local;export const saveBridgeHistory=(...a)=>globalThis.__h9.save(...a)'),shortCircuit:true};
 try{return next(specifier,context);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);throw e;}
}});
const {parseHistoryCard}=await import('../src/lib/matchConnect/historyBridge.ts');
const {auditBridgeAccount,mergeBridgeLinkEdits}=await import('../src/lib/matchConnect/historyAccountAudit.ts');
const {bridgeScope,projectBridgePartitions}=await import('../src/lib/matchConnect/historyReadModel.ts');
const {observation,mergeCloudMatch}=await import('../src/lib/matchConnect/historyCloudModel.ts');
const card=['28.03.2026 20:03','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','Sam','Sets:','1','Legs:','0','0','2.','Jo','Sets:','0','Legs:','0','29'];
const m=parseHistoryCard(card),detail={...m,detail:true,players:m.players.map((p,i)=>i? p:{...p,stats:{avg3:34.73,darts:26}})};
const p1=bridgeScope('A','p'),p2=bridgeScope('A','q');
const parts=[{scope:p1,matches:[m],links:{Sam:'p',Jo:'deleted'}},{scope:p2,matches:[detail],links:{Sam:'q'}}];
let audit=auditBridgeAccount(parts,[['Sam','p']],new Set(['p','q']));
assert.equal(audit.unique,1);assert.equal(audit.duplicates,1);assert.equal(audit.localConflicts,1);assert.equal(audit.unlinked,1);
assert.equal(audit.identities.find(x=>x.name==='Jo').missingProfile,true);
assert.equal(projectBridgePartitions(parts).links.Sam,undefined);
let edits=mergeBridgeLinkEdits({Sam:'p',Jo:'q'},{Sam:'p'},{Sam:'new'});assert.deepEqual(edits,{links:{Sam:'new',Jo:'q'},conflicts:[]});
edits=mergeBridgeLinkEdits({Sam:'someone'},{Sam:'p'},{Sam:'new'});assert.deepEqual(edits.conflicts,['Sam']);assert.equal(edits.links.Sam,'someone');
edits=mergeBridgeLinkEdits({Sam:'p',Jo:'q'},{Sam:'p'},{});assert.deepEqual(edits.links,{Jo:'q'});
const state={owner:'A',local:[{scope:p1,matches:[detail],links:{Sam:'p'}}],rows:[],seq:0,fail:false};
state.save=async(scope,matches)=>{let part=state.local.find(p=>p.scope===scope);if(!part){part={scope,matches:[],links:{}};state.local.push(part);}let added=0,updated=0;for(const m of matches){const i=part.matches.findIndex(x=>x.id===m.id);if(i<0){part.matches.push(m);added++;}else{const next=mergeCloudMatch(part.matches[i],m).match;if(JSON.stringify(next)!==JSON.stringify(part.matches[i])){part.matches[i]=next;updated++;}}}return {added,updated};};
state.client={auth:{getSession:async()=>({data:{session:{user:{id:state.owner}}},error:null})},from:()=>({
 select:()=>({eq:(_k,owner)=>({gt:(_k,after)=>({order:()=>({limit:async n=>({data:state.rows.filter(r=>r.owner_id===owner&&r.seq>after).slice(0,n),error:null})})})})}),
 upsert:async rows=>{if(state.fail)return {error:{message:'outage'}};for(const row of rows){assert.equal(row.owner_id,state.owner);if(!state.rows.some(r=>r.owner_id===row.owner_id&&r.partition_id===row.partition_id&&r.digest===row.digest))state.rows.push({...row,seq:++state.seq});}return {error:null};}
})};
globalThis.__h9=state;
const {syncBridgeCloud}=await import('../src/lib/matchConnect/historyCloudSync.ts');
try{
 let r=await syncBridgeCloud('A','p');assert.equal(r.uploaded,2);assert.equal(r.total,1);
 r=await syncBridgeCloud('A','p');assert.equal(r.uploaded,0);
 // Device B restores valid data despite a malformed cloud observation in the same page.
 state.rows.push({owner_id:'A',seq:++state.seq,partition_id:'q',digest:'0'.repeat(64),payload:{kind:'match',match:{id:'invalid'}}});
 state.rows.push({...await observation('q',{kind:'link',name:'Sam',profileId:'q'}),owner_id:'A',seq:++state.seq});
 state.local=[];r=await syncBridgeCloud('A','q');assert.equal(r.added,1);assert.equal(r.invalid,1);assert.equal(r.total,1);assert(r.linkConflicts.includes('Sam'));assert.equal(state.local[0].matches[0].players[0].stats.avg3,34.73);assert.deepEqual(state.local[0].links,{});
 state.owner='B';state.local=[];r=await syncBridgeCloud('B','p');assert.equal(r.total,0);assert.equal(r.invalid,0);await assert.rejects(syncBridgeCloud('A','p'),/Compte MSS/);
 state.owner='A';state.local=[{scope:p2,matches:[detail],links:{}}];state.fail=true;await assert.rejects(syncBridgeCloud('A','q'),/outage/);assert.equal(state.local[0].matches.length,1);
 const store=read('src/lib/matchConnect/historyBridgeStore.ts','utf8');
 assert(store.includes("db.transaction(['matches','links'],'readonly')"));assert(store.includes("db.transaction(['matches','links'],'readwrite')"));assert(store.includes('isBridgeScopeFor(row.scope,owner,profile)'));assert(store.includes('mergeBridgeLinkEdits(current,before,draft)'));
 const panel=read('src/components/matchConnect/HistoryCloudPanel.tsx','utf8');assert(panel.includes('resolveBridgeAccountLink(owner,profile,name,id)'));assert(panel.includes('data.session?.user.id!==owner'));
 console.log('H9 OK — cross-partition audit, exact identity and stale edit conflict, simulated two-device sync, invalid report isolation, retry dedup, account isolation and outage preservation; IDB/React wiring static.');
}finally{delete globalThis.__h9;}
