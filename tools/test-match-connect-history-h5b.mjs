// Run: node tools/test-match-connect-history-h5b.mjs [real-bundle.json]
// Isolated in-memory backend: never contacts Supabase or IndexedDB.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
const tmp=mkdtempSync(join(tmpdir(),'mss-h5b-'));
try{
 const sources=['historyBridge','historyArchiveTransfer','historyProfileLinks','historyReadModel','historyCloudModel','historyCloudSync'];
 for(const n of sources){
  const dest=join(tmp,'matchConnect',n+'.js');mkdirSync(dirname(dest),{recursive:true});
  const result=ts.transpileModule(readFileSync('src/lib/matchConnect/'+n+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);writeFileSync(dest,result.outputText);
 }
 writeFileSync(join(tmp,'supabaseClient.js'),`exports.supabase=global.__bridgeMock.client;`);
 writeFileSync(join(tmp,'matchConnect','historyBridgeStore.js'),`exports.listBridgePartitions=async()=>global.__bridgeMock.local;exports.saveBridgeHistory=async(scope,matches)=>{const a=global.__bridgeMock.local;let p=a.find(x=>x.scope===scope);if(!p){p={scope,matches:[],links:{}};a.push(p);}let added=0,updated=0;for(const m of matches){const old=p.matches.find(x=>x.id===m.id);if(!old){p.matches.push(m);added++;}else{const next=require('./historyCloudModel').mergeCloudMatch(old,m).match;if(JSON.stringify(next)!==JSON.stringify(old)){p.matches[p.matches.indexOf(old)]=next;updated++;}}}return {added,updated,skipped:0};};`);
 const state={owner:'owner-a',local:[],rows:[],seq:0,fail:false};
 state.client={auth:{getSession:async()=>({data:{session:{user:{id:state.owner}}},error:null})},from:()=>({
  select:()=>{let owner,after;return {eq:(_k,v)=>{owner=v;return {gt:(_k,c)=>{after=c;return {order:()=>({limit:async n=>({data:state.rows.filter(r=>r.owner_id===owner&&r.seq>after).slice(0,n),error:null})})};}};}};},
  upsert:async rows=>{if(state.fail)return {error:{message:'simulated outage'}};for(const r of rows){assert.equal(r.owner_id,state.owner);if(!state.rows.some(x=>x.owner_id===r.owner_id&&x.partition_id===r.partition_id&&x.digest===r.digest))state.rows.push({...r,seq:++state.seq});}return {error:null};}
 })};global.__bridgeMock=state;
 const load=n=>require(join(tmp,'matchConnect',n+'.js'));
 const {parseHistoryCard,parseHistoryBundle}=load('historyBridge'),{mergeCloudMatch,cloudLinkProposals,observation,validateCloudPayload}=load('historyCloudModel'),{syncBridgeCloud}=load('historyCloudSync');
 const card=['28.03.2026 19:55','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','Alex','Sets:','1','Legs:','0','0','2.','Sam','Sets:','0','Legs:','0','26'];
 const summary=parseHistoryCard(card);assert(summary);
 const detail=structuredClone(summary);detail.detail=true;detail.players[0].stats={avg3:34.73,darts:26};detail.detailDate='20.12.2026 19:03';
 const conflicting=structuredClone(detail);conflicting.players[0].stats.avg3=35;conflicting.players[0].stats.bestVisit=63;
 assert.equal(mergeCloudMatch(detail,summary).match.players[0].stats.avg3,34.73);
 const merged=mergeCloudMatch(detail,conflicting);assert.equal(merged.conflicts,1);assert.equal(merged.match.players[0].stats.avg3,34.73);assert.equal(merged.match.players[0].stats.bestVisit,63);
 assert.deepEqual(cloudLinkProposals([['Alex','p'],['Alex','q'],['Sam','p']],{},new Set(['p','q'])),{proposals:{Sam:'p'},conflicts:['Alex']});
 assert.deepEqual(cloudLinkProposals([['Alex','q']],{Alex:'p'},new Set(['p','q'])).proposals,{});
 assert.throws(()=>validateCloudPayload({kind:'match',match:{...summary,id:'forged'}}));
 assert.equal((await observation('p',{kind:'link',name:'Alex',profileId:'p'})).digest,(await observation('p',{profileId:'p',name:'Alex',kind:'link'})).digest);
 state.local=[{scope:'["owner-a","p"]',matches:[detail],links:{Alex:'p'}}];
 let r=await syncBridgeCloud('owner-a','p');assert.equal(r.uploaded,2);assert.equal(r.total,1);
 r=await syncBridgeCloud('owner-a','p');assert.equal(r.uploaded,0);assert.equal(state.rows.length,2);
 // A second device has no archive, receives actual stored report and link proposals only.
 state.local=[];r=await syncBridgeCloud('owner-a','other');assert.equal(r.added,1);assert.equal(r.total,1);assert.equal(state.local[0].matches[0].players[0].stats.avg3,34.73);assert.deepEqual(state.local[0].links,{});assert.deepEqual(r.links,[['Alex','p']]);
 state.owner='owner-b';state.local=[];r=await syncBridgeCloud('owner-b','p');assert.equal(r.total,0);await assert.rejects(syncBridgeCloud('owner-a','p'),/Compte MSS/);
 state.owner='owner-a';state.local=[{scope:'["owner-a","p"]',matches:[conflicting],links:{Alex:'q'}}];r=await syncBridgeCloud('owner-a','p');assert(r.conflicts>0);assert(r.linkConflicts.includes('Alex'));assert.equal(state.local[0].matches[0].players[0].stats.avg3,35);
 state.local=[{scope:'["owner-a","new"]',matches:[detail],links:{}}];state.fail=true;await assert.rejects(syncBridgeCloud('owner-a','new'),/simulated outage/);assert.equal(state.local[0].matches.length,1);state.fail=false;
 // >200 observations exercise cursor pagination.
 state.owner='owner-c';state.local=[];for(let i=0;i<205;i++){const o=await observation('p',{kind:'link',name:'player'+i,profileId:'p'});state.rows.push({...o,owner_id:'owner-c',seq:++state.seq});}
 r=await syncBridgeCloud('owner-c','p');assert.equal(r.links.length,205);
 if(process.argv[2]){const real=parseHistoryBundle(JSON.parse(readFileSync(process.argv[2],'utf8')));assert.equal(real.matches.length,2);for(const match of real.matches){const p=validateCloudPayload({kind:'match',match});assert.equal(p.match.id,match.id);}console.log('Real XML-derived bundle: 2 reports validated.');}
 const sql=readFileSync('supabase/migrations/20261221100000_bridge_history_cloud_h5b.sql','utf8');assert(sql.includes('enable row level security'));assert(sql.includes('owner_id = (select auth.uid())'));assert(!/grant\s+(?:update|delete)/i.test(sql));
 console.log('H5B: upload/download, retry deduplication, conflict preservation, pagination, owner isolation, outage and archive validation OK (mock backend).');
}finally{delete global.__bridgeMock;rmSync(tmp,{recursive:true,force:true});}
