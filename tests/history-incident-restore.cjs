// Incident regression: run the actual restore methods against a transactional IndexedDB double.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const read = p => fs.readFileSync(p, 'utf8');
const compile = (s,p) => {const result=ts.transpileModule(s,{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);return result.outputText;};
const v4=read('src/lib/historyV4.ts'),cloud=read('src/lib/historyCloud.ts');
const extract=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const fn=extract(v4,'export async function restoreHistoryV4Additive(','export async function importHistoryV4Snapshot(').replace(/void import\('\.\/x01CanonicalIndexStoreV2'\)[\s\S]*?\.catch\(\(\) => \{\}\);/,'');
const cloudFn=extract(cloud,'export function prepareIncidentHistoryRows(','  const db = await openDB();\n  // Une restauration').concat('\nthrow Error("Unexpected legacy restore");\n}');
const ids=['headers','payloads','index','tombs','legacyHeaders','legacyDetails'];
const row=(id,score=501,status='finished')=>({id,matchId:id,status,kind:'x01',createdAt:100,updatedAt:score,payloadCompressed:JSON.stringify({score})});
function harness(){
 let owner='A',failWrite=false; const stores=Object.fromEntries(ids.map(s=>[s,new Map()])); const ledger=new Map();
 const cleanId=x=>String(x??'').trim();const decodePayload=x=>{try{return JSON.parse(x)}catch{return null}};
 const toCanonicalHeader=r=>{const out={...r};delete out.payloadCompressed;delete out.payload;return out};
 const toCanonicalPayload=(id,r,compressed)=>({id,payloadCompressed:compressed});
 const toCanonicalIndex=(id,r,revision,deleted)=>({id,kind:'match',status:r.status,revision,deleted});
 const db={get name(){return 'db:'+owner},transaction(names,mode){assert.equal(mode,'readwrite');const copy=Object.fromEntries(names.map(n=>[n,new Map(stores[n])]));let aborted=false;const queue=[];const tx={error:null,objectStore(n){assert(names.includes(n));return{get(id){const req={result:undefined};queue.push(()=>{req.result=copy[n].get(id);req.onsuccess?.()});return req;},put(value){if(failWrite&&value.id==='bad-write')throw Error('quota');copy[n].set(value.id,JSON.parse(JSON.stringify(value)));},delete(id){copy[n].delete(id);}}},abort(){if(aborted)return;aborted=true;tx.onabort?.()}};queueMicrotask(()=>{for(const task of queue){if(aborted)break;task();}if(!aborted){for(const n of names)stores[n]=copy[n];tx.oncomplete?.()}});return tx;}};
 const active=()=>[...stores.headers.values()].filter(r=>!stores.tombs.has(r.id)&&!stores.index.get(r.id)?.deleted).map(r=>({...r,payloadCompressed:stores.payloads.get(r.id)?.payloadCompressed}));
 const ctx={exports:{},HISTORY_INCIDENT_LOCAL_ONLY:true,getCanonicalAccountScopeId:()=>owner,ensureHistoryV4Backfill:async()=>{},openHistoryV4Db:async()=>db,historyV4DbName:()=>db.name,txDone:tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(Error('aborted'));}),HISTORY_V4_HEADERS:'headers',HISTORY_V4_PAYLOADS:'payloads',HISTORY_V4_INDEX:'index',HISTORY_V4_TOMBSTONES:'tombs',LEGACY_HEADERS:'legacyHeaders',LEGACY_DETAILS:'legacyDetails',cleanId,decodePayload,toCanonicalHeader,toCanonicalPayload,toCanonicalIndex,isFinished:r=>r.status==='finished',listCanonicalHistoryV4:async()=>active(),encodeHistoryPayloadCompressed:p=>p?JSON.stringify(p):'',decodeHistoryPayloadCompressed:decodePayload,HISTORY_DELETED_IDS_KEY:'journal',localStorage:{getItem:k=>ledger.get(k)||null,setItem:(k,v)=>ledger.set(k,v)},Error,JSON,Set,Map,Date};
 vm.runInNewContext(compile(read('src/lib/tournaments/competitionHistoryPolicy.ts'),'competitionHistoryPolicy.ts'),ctx);
 ctx.isNonPlayedCompetitionHistory=ctx.exports.isNonPlayedCompetitionHistory;
 vm.runInNewContext(compile(fn+'\n'+cloudFn,'incident.ts'),ctx);
 return {...ctx.exports,active,stores,ledger,changeOwner:()=>{owner='B'},fail:()=>{failWrite=true}};
}
(async()=>{
 const h=harness();const seed=Object.fromEntries(Array.from({length:172},(_,i)=>[String(i),row(String(i),1000+i)]));await h.restoreHistoryV4Additive(seed,'A');
 for(let i=0;i<44;i++)h.stores.tombs.set(String(i),{id:String(i)});h.stores.tombs.set('171',{id:'171'});
 assert.equal(h.active().length,127);h.ledger.set('journal',JSON.stringify({'0':1,'171':1}));
 const archive=Object.fromEntries(Array.from({length:157},(_,i)=>[String(i),row(String(i),100+i)]));
 const administrative='manual-tour_61c06e9f59749_1a24aa3a3f16-placement_manual_mxd9ehx8_edp3a4n-1796650687343';
 archive[administrative]={id:administrative,status:'finished',payloadCompressed:''};
 const prepared=h.prepareIncidentHistoryRows({rows:archive,tombstones:{'160':{id:'160'}}});
 assert.equal(Object.keys(prepared.rows).length,157);assert.deepEqual(Array.from(prepared.excludedAdministrativeIds),[administrative]);assert.equal(archive[administrative].payloadCompressed,'');
 await h.importHistoryDump({_v:1,rows:archive,tombstones:{'160':{id:'160'}}},{replace:true});
 assert(!h.stores.headers.has(administrative));assert(!h.stores.tombs.has(administrative));
 assert.equal(h.active().length,171);assert.equal(JSON.parse(h.stores.payloads.get('100').payloadCompressed).score,1100);assert(h.active().some(x=>x.id==='160'));assert(!h.active().some(x=>x.id==='171'));assert(!JSON.parse(h.ledger.get('journal'))['0']);assert(JSON.parse(h.ledger.get('journal'))['171']);
 await h.importHistoryDump({_v:1,rows:{}},{replace:true});assert.equal(h.active().length,171);
 const badId='30f15ef7-337e-4f1d-a6b6-1ef75bd4d6d6';
 const mixed={good:row('good'),[badId]:{id:badId,status:'finished',payloadCompressed:''}, broken:{id:'broken',payloadCompressed:'not JSON'}, fallback:{id:'fallback',status:'finished',payloadCompressed:'broken',payload:{score:301}}};
 const inventory=h.prepareIncidentHistoryRows({rows:mixed});assert.deepEqual(Array.from(inventory.unreadableHistoryIds),[badId,'broken']);assert.deepEqual(Object.keys(inventory.rows),['good','fallback']);assert.equal(mixed.fallback.payloadCompressed,'broken');
 await h.importHistoryDump({_v:1,rows:mixed},{replace:true});assert.equal(h.active().length,173);assert(h.stores.legacyHeaders.has('good'));assert(!h.stores.headers.has(badId));assert(!h.stores.headers.has('broken'));assert.equal(JSON.parse(h.stores.payloads.get('fallback').payloadCompressed).score,301);
 await assert.rejects(h.importHistoryDump({_v:1,rows:{[badId]:mixed[badId]}},{replace:true}),/Aucune partie lisible/);assert.equal(h.active().length,173);
 await h.importHistoryDump({_v:1,rows:{'100':{id:'100',payloadCompressed:''},good:row('good')}},{replace:true});assert.equal(JSON.parse(h.stores.payloads.get('100').payloadCompressed).score,1100);assert.equal(h.active().length,173);
 await assert.rejects(h.restoreHistoryV4Additive({bad:{id:'bad'}},'A'),/bad/);assert.equal(h.active().length,173);
 await h.restoreHistoryV4Additive({draft:row('draft',100,'in_progress')},'A');await h.importHistoryDump({_v:1,rows:{draft:row('draft',101,'finished')}},{replace:true});assert.equal(h.active().find(x=>x.id==='draft').status,'finished');
 const linked={...row('manual-tour_actual'),payloadCompressed:JSON.stringify({meta:{matchConnect:true},score:501})};assert.equal(Object.keys(h.prepareIncidentHistoryRows({rows:{linked}}).rows).length,1);
 h.fail();await assert.rejects(h.restoreHistoryV4Additive({new:row('new'),'bad-write':row('bad-write')},'A'),/quota/);assert.equal(h.active().length,174);assert(!h.stores.legacyHeaders.has('new'));
 h.changeOwner();await assert.rejects(h.restoreHistoryV4Additive({foreign:row('foreign')},'A'),/Compte modifié/);
 const entrypoints=['src/lib/accountOwnedSync.ts','src/lib/sync/syncOrchestrator.ts','src/lib/backup/accountBackupCoordinator.ts','src/lib/remoteSnapshotRestore.ts','src/lib/incrementalRestore.ts','src/lib/cloudAccountBackup.ts','src/lib/matchAutoBackup.ts','src/lib/incrementalRemoteSync.ts','src/lib/storageVault.ts','src/lib/cloudBackup/restoreBackup.ts','src/lib/storage.ts','src/pages/StorageVaultPage.tsx','src/lib/historyV4.ts','src/lib/historyCloud.ts','src/lib/historyIncidentMode.ts','src/components/settings/UniversalSyncCenter.tsx'];
 for(const p of entrypoints){const s=read(p);compile(s,p);assert.match(s,/HISTORY_INCIDENT_LOCAL_ONLY/)}
 assert.match(read('src/lib/historyIncidentMode.ts'),/HISTORY_INCIDENT_LOCAL_ONLY: boolean = true/);assert.match(read('src/lib/storage.ts'),/p\.missingIds\.length > 0 \|\| p\.missingFinishedIds\.length > 0/);assert.match(read('src/pages/StorageVaultPage.tsx'),/summary\.matches = actual\.length/);assert.match(read('src/lib/storage.ts'),/if \(!HISTORY_INCIDENT_LOCAL_ONLY\) assertCrossDeviceReleaseManifest/);assert.match(read('src/lib/storage.ts'),/incidentInventory\?\.rows \|\| incomingRowsObject/);
 console.log('PASS incident restore: 127 active + 44 recovered = 171, unrelated deletion preserved, existing local score retained, empty archive, administrative result excluded, actual Match Connect preserved, mixed archive partial recovery + unreadable IDs + real payload fallback + all-invalid refusal + corrupt direct transaction rollback, quota rollback, draft promotion, account isolation; transactional IndexedDB double, TypeScript syntax.');
})().catch(err=>{console.error(err);process.exitCode=1;});
