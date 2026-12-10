const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);
const {classifyHistoryParity:inspect}=require('../src/lib/historyParityP13.ts');
const local=(id,updatedAt=10)=>({id,updatedAt,status:'finished'});
const remote=(id,client_updated_at=10,deleted_at=null)=>({document_id:id,client_updated_at,deleted_at});
const tomb=(id,reason='user_delete')=>({id,reason,deletedAt:100});
let a=inspect([local('same'),local('only-local'),local('local-new',20),local('remote-new'),local('quarantine'),{...local('draft'),status:'in_progress'},{...local('copy'),conflictOf:'same'}],[tomb('blocked'),tomb('gap','restore_replace')],[remote('same'),remote('local-new'),remote('remote-new',20),remote('quarantine',1,'2026-01-01'),remote('only-cloud'),remote('blocked'),remote('gap'),remote('cloud-tomb',1,'2026-01-01')],8);
assert.equal(a.local,5);assert.equal(a.remote,6);assert.equal(a.missingLocal,3);assert.equal(a.missingRemote,2);assert.equal(a.remoteQuarantined,2);assert.equal(a.quarantinedWithLocal,1);assert.equal(a.localBlocked,1);assert.equal(a.pullable,2);assert.equal(a.pushable,1);assert.equal(a.localNewer,1);assert.equal(a.remoteNewer,1);assert.equal(a.matchedRevision,1);assert.equal(a.state,'differences');
assert.equal(inspect([local('a')],[],[remote('a')],1).state,'aligned');
assert.equal(inspect([],[],[],0).state,'aligned');
for(const rows of [[remote('a')],[remote('a'),remote('a')],[remote('',1),remote('b')],[remote('a',null),remote('b')]]){const r=inspect([],[],rows,2);assert.equal(r.state,'incomplete');assert.equal(r.missingRemote,null);assert.equal(r.remoteQuarantined,null);}
assert.equal(inspect([],[],[],null).state,'incomplete');
const restored=Array.from({length:130},(_,i)=>local('m'+i));
const cloud=restored.slice(0,44).map(x=>remote(x.id,1,'2026-01-01')).concat([remote('extra')]);
const incident=inspect(restored,[],cloud,45);assert.equal(incident.local,130);assert.equal(incident.quarantinedWithLocal,44);assert.equal(incident.pushable,86);assert.equal(incident.pullable,1);assert.equal(incident.missingRemote,130);assert.equal(incident.state,'differences');
assert.equal(restored.length,130);assert.equal(cloud.length,45);
for(const p of ['src/lib/historyParityP13.ts','src/lib/universalSyncInventory.ts','src/lib/accountOwnedSync.ts','src/components/settings/UniversalSyncCenter.tsx']){
 const result=ts.transpileModule(fs.readFileSync(p,'utf8'),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
}
const inventory=fs.readFileSync('src/lib/universalSyncInventory.ts','utf8');assert.doesNotMatch(inventory,/\.upsert\(|\.insert\(|\.delete\(|\.update\(|\.rpc\(/);assert.match(inventory,/document_id,client_updated_at,deleted_at/);
console.log('PASS P13A: quarantine counts, local blocks, gap, revision differences, incomplete inventories, 130/44 incident, no server writes, TS/TSX syntax.');
