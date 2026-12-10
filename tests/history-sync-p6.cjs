// Exercise the actual P6 bootstrap and write functions against a deterministic
// PostgREST simulation. SQL itself must additionally be validated on PostgreSQL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const read = p => fs.readFileSync(p, 'utf8');
const compile = source => {
  const result = ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
  return result.outputText;
};
const exportsPolicy = {};
vm.runInNewContext(compile(read('src/lib/historySyncPolicy.ts')), {exports:exportsPolicy});
const {historySyncDecision,historySyncDeletion,historySyncEligible} = exportsPolicy;
assert.equal(historySyncDecision(null,9,false),'pull');
assert.equal(historySyncDecision(9,null,false),'push');
assert.equal(historySyncDecision(4,9,false),'pull');
assert.equal(historySyncDecision(9,4,false),'push');
assert.equal(historySyncDecision(9,9,false),'none');
assert.equal(historySyncDecision(99,4,true),'none');
assert.equal(historySyncDeletion({id:'m',deletedAt:5,reason:'restore_replace'}),false);
assert.equal(historySyncDeletion({id:'m',deletedAt:5,reason:'user_clear'}),true);
assert.equal(historySyncEligible({status:'in_progress'}),false);
assert.equal(historySyncEligible({status:'finished',conflictOf:'m'}),false);
const source = read('src/lib/accountOwnedSync.ts');
const extract = (start,end) => source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const runtimeCode = compile(extract('  const applyHistoryRow =','  const applyRemoteRow =') + extract('  const fetchAllHistoryRows =','  const refreshRemoteDocuments =') + '\nmodule.exports={bootstrapHistory,upsertHistoryRowsResilient,applyHistoryRow};');
const clone = v => JSON.parse(JSON.stringify(v));
const record=(id,updatedAt,score=0,kind='x01')=>({id,matchId:id,updatedAt,status:'finished',kind,payload:{score}});
const row=(record,owner='A')=>({owner_user_id:owner,document_type:'history_match',document_id:record.id,client_updated_at:record.updatedAt,payload:record,deleted_at:null});
const tomb=(id,ts)=>({id,deletedAt:ts,reason:'user_delete'});
function harness({local=[],remote=[],tombstones=[],inventoryError=false,failWrite=false,ignoreImport=false}={}) {
  const l = new Map(local.map(r=>[r.id,clone(r)]));
  const r = new Map(remote.map(v=>[v.document_id,clone(v)]));
  const t = new Map(tombstones.map(v=>[v.id,clone(v)]));
  const revisions = new Map(); const signals=[]; let reads=0, writes=0, fetches=0, active=true, quota=failWrite, fail=inventoryError;
  const supabase={from(){
    const eq={};let cursor='',limit=250;
    return {select(){return this},eq(k,v){eq[k]=v;return this},order(){return this},limit(v){limit=v;return this},gt(k,v){cursor=v;return this},
      then(resolve){reads++;const data=[...r.values()].filter(v=>v.owner_user_id===eq.owner_user_id&&v.document_id>cursor).sort((a,b)=>a.document_id.localeCompare(b.document_id)).slice(0,limit).map(({payload,...v})=>v);return Promise.resolve(fail?{error:{message:'unavailable'}}:{data}).then(resolve)},
      upsert(batch){writes++;return {select:async()=>{
        if(quota)return {error:{message:'MSS_HISTORY_GLOBAL_QUOTA'}};
        const data=[];for(const x of batch){const previous=r.get(x.document_id);if(previous?.deleted_at||(!x.deleted_at&&previous&&x.client_updated_at<=previous.client_updated_at))continue;
          const next=clone(x);if(next.deleted_at&&previous)next.client_updated_at=Math.max(next.client_updated_at,previous.client_updated_at+1);r.set(x.document_id,next);data.push({document_id:x.document_id,client_updated_at:next.client_updated_at});}return {data};}}}
    };}};
  const History={listFinished:async()=>[...l.values()].filter(v=>!t.has(v.id)),getCanonicalV4:async id=>t.has(id)?null:l.get(id)||null,
    removeFromCloud:async id=>{l.delete(id);t.set(id,tomb(id,1000));},
    reviveRestoreGapForAccountSync:async id=>{if(t.get(id)?.reason==='restore_replace'){t.delete(id);return true;}return false;},
    upsertFromCloud:async v=>{if(!ignoreImport&&!t.has(v.id))l.set(v.id,clone(v));}};
  const ctx={...exportsPolicy,History,supabase,TABLE:'account_sync_documents',DOC:{historyMatch:'history_match'},userId:'A',HISTORY_BATCH_SIZE:10,
    historyScopeCurrent:()=>active,remotePaused:()=>false,restoreInProgress:()=>false,tableUnavailable:false,cleanId:v=>String(v??'').trim(),
    toTimestamp:v=>Number(v)||0,historyUpdatedAt:v=>v.updatedAt||1,normalizeSyncRow:(v,uid)=>v.owner_user_id===uid?v:null,
    listHistoryV4Tombstones:async()=>[...t.values()],fetchDocument:async(_,id)=>{fetches++;return r.get(id)||null;},
    runRemoteApply:async fn=>fn(),scheduleStatsIndexRefresh:()=>{},setRevision:(_,id,ts)=>revisions.set(id,ts),
    markOutbound:()=>{},clearOutbound:()=>{},noteSupabaseError:()=>{},emitStatus:v=>signals.push(v),serializeHistory:clone,cloudSafe:clone,
    sanitizeUnicodeScalarString:v=>v,isAccountSyncFinishedMatch:v=>v.status==='finished',TextEncoder,Date,JSON,Map,Set,Promise,setTimeout,module:{exports:{}}};
  vm.runInNewContext(runtimeCode,ctx);
  return {...ctx.module.exports,l,r,t,revisions,signals,counts:()=>({reads,writes,fetches}),stop:()=>{active=false;},fail:()=>{fail=true;}};
}
(async()=>{
  const a=harness({local:[record('local',2,1,'babyfoot'),record('shared',1),record('deleted',99)],remote:[row(record('remote',2,3,'petanque')),row(record('shared',3,4)),{...row(record('deleted',1)),deleted_at:'2026-01-01'}]});
  await assert.rejects(a.bootstrapHistory(),/quarantaine/);
  assert.deepEqual([...a.l.keys()].sort(),['deleted','local','remote','shared']);assert.equal(a.l.get('shared').payload.score,4);assert.equal(a.r.get('local').payload.kind,'babyfoot');
  const prior=a.counts();await assert.rejects(a.bootstrapHistory(),/quarantaine/);assert.equal(a.counts().writes,prior.writes);assert.equal(a.counts().fetches,prior.fetches);
  const b=harness({remote:[row(record('removed',50)),row(record('gap',8)),row(record('newest',9))],local:[record('gap',2)],tombstones:[tomb('removed',3),{id:'gap',deletedAt:6,reason:'restore_replace'}]});
  await b.bootstrapHistory();assert.equal(b.signals.at(-1).state,"history-pending");assert.ok(!b.r.get('removed').deleted_at);assert.equal(b.r.get('removed').client_updated_at,50);assert.equal(b.l.get('gap').updatedAt,8);assert.ok(b.l.has('newest'));assert.ok(!b.r.get('gap').deleted_at);
  const c=harness({local:[record('local',1)],inventoryError:true});await assert.rejects(c.bootstrapHistory());assert.equal(c.counts().writes,0);assert.ok(c.l.has('local'));
  const d=harness({local:[record('local',1)],failWrite:true});await assert.rejects(d.bootstrapHistory());assert.equal(d.counts().writes,1);assert.equal(d.revisions.size,0);assert.ok(d.l.has('local'));await assert.rejects(d.bootstrapHistory());assert.equal(d.counts().writes,1);
  const e=harness({remote:[row(record('same',8,8))]});let result=await e.upsertHistoryRowsResilient([row(record('same',3,3))],'stale');assert.equal(result.written,0);assert.equal(result.failedIds.length,1);assert.equal(e.r.get('same').payload.payload.score,8);assert.equal(e.revisions.size,0);
  const f=harness({remote:Array.from({length:260},(_,i)=>row(record('m'+String(i).padStart(3,'0'),2)))});await f.bootstrapHistory();assert.equal(f.l.size,260);assert.equal(f.counts().reads,2);f.stop();await assert.rejects(f.bootstrapHistory());
  const g=harness();await g.applyHistoryRow(row(record('foreign',8),'B'));assert.equal(g.l.size,0);
  const h=harness({local:[record('huge',2)]});result=await h.upsertHistoryRowsResilient([row({...record('huge',2),payload:{text:'x'.repeat(600000)}})],'oversized');assert.equal(result.failedIds.length,1);assert.equal(h.counts().writes,0);
  // 130 restored local games, 44 legacy remote tombstones, plus one remote-only game.
  const restored=Array.from({length:130},(_,i)=>record('restore-'+i,100+i));
  const remoteDeleted=restored.slice(0,44).map(v=>({...row(record(v.id,1)),deleted_at:'2026-01-01',payload:{}}));
  const incident=harness({local:restored,remote:[...remoteDeleted,row(record('remote-only',5))]});
  await assert.rejects(incident.bootstrapHistory(),/quarantaine/);
  assert.equal(incident.l.size,131);assert.equal(incident.t.size,0);
  for(const deletion of remoteDeleted)await incident.applyHistoryRow(deletion);
  assert.equal(incident.l.size,131);assert.equal(incident.t.size,0);
  await assert.rejects(incident.bootstrapHistory(),/quarantaine/);assert.equal(incident.l.size,131);
  const rejected=await incident.upsertHistoryRowsResilient([remoteDeleted[0]],'legacy-delete');assert.equal(rejected.written,0);
  const ignored=harness({remote:[row(record('unpersisted',8))],ignoreImport:true});
  await assert.rejects(ignored.bootstrapHistory(),/non confirmés/);assert.equal(ignored.revisions.size,0);assert.equal(ignored.signals.at(-1).state,'history-pending');
  const mismatch=harness({remote:[{...row(record('expected',8)),payload:record('wrong',8)}]});
  await assert.rejects(mismatch.bootstrapHistory(),/non confirmés/);assert.equal(mismatch.l.size,0);assert.equal(mismatch.revisions.size,0);
  const guard=read('supabase/migrations/20261210115000_history_sync_emergency_guard.sql');assert.match(guard,/new\.document_type = 'history_match' and new\.deleted_at is not null/);assert.match(guard,/before insert or update/);
  assert.ok(!read('src/lib/incrementalRestore.ts').includes('await History.removeFromCloud'));
  assert.match(read('src/lib/historyCloud.ts'),/incomingTombstones = replace \? snapshotTombstones : \{\}/);
  const sql=read('supabase/migrations/20261209203000_history_sync_p6.sql');assert.match(sql,/before insert or update/i);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/previous\.deleted_at is not null then return null/);assert.match(sql,/new\.client_updated_at <= previous\.client_updated_at/);
  const force=extract('  const forcePushHistoryReplacement =','  const collectReferencedAccountMediaKeys');assert.ok(force.includes('await bootstrapHistory()'));assert.ok(!force.includes('deleted_at:'));
  for(const name of ['src/lib/history.ts','src/lib/historyV4.ts','src/lib/accountOwnedSync.ts'])compile(read(name));
  console.log('PASS P6: actual bootstrap with simulated PostgREST, union across sports, latest revision, quarantined deletion, 130 restored matches protected, restore gap, no-op, failed inventory, quota backoff, stale write, 260-row pagination, scope isolation, oversized item; TypeScript transpilation. SQL checked statically only.');
})().catch(err=>{console.error(err);process.exitCode=1;});
