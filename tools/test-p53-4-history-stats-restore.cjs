const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.env.MSS_TYPESCRIPT || 'typescript');
const root = path.resolve(__dirname,'..');
function load(file, deps) {
  const source = fs.readFileSync(path.join(root,file),'utf8');
  const result = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const module={exports:{}};
  vm.runInNewContext(result.outputText,{module,exports:module.exports,require:id=>{if(!(id in deps))throw Error(id);return deps[id];},console});
  return module.exports;
}
const policy=load('src/lib/tournaments/competitionHistoryPolicy.ts',{});
const rows=[{id:'real-A',status:'finished'},{id:'real-B',status:'finished'},{id:'manual-tour_fixture',status:'finished'},{id:'sim-fixture',status:'finished'},{id:'quick',status:'finished',quickParty:true}];
const authority={fingerprint:'test',activeRows:5,finishedRows:5,revisionSum:5};
let index={meta:{historySchemaVersion:4,historyFingerprint:'test',historyCount:5,historyFinishedCount:5,historyRevisionSum:5},totals:{matches:2},matchIdsByMode:{x01:['real-A','real-B']}};
const stats={loadStatsIndex:async()=>index};
const gate=load('src/lib/historyIntegrityGate.ts',{
 './canonicalAccountScope':{getCanonicalAccountScopeId:()=> 'test'},
 './historyV4':{listCanonicalHistoryV4:async()=>rows,getHistoryV4AuthorityStamp:async()=>authority},
 './quickParty':{isQuickPartyRecord:r=>r.quickParty===true},
 './tournaments/competitionHistoryPolicy':policy,
 './stats/rebuildStatsFromHistory':stats
});
(async()=>{
 const report=await gate.assertLocalDataIntegrityReleaseGate();
 assert.equal(report.stats.expectedCount,2);
 assert.equal(report.history.manifest.activeCount,5);
 const modern=gate.buildCrossDeviceReleaseManifest(rows);
 assert.equal(modern.stats.expectedCount,2);
 assert.equal(gate.assertCrossDeviceReleaseManifest(modern,report).ok,true);
 const legacy={...modern,stats:{...modern.stats,expectedCount:4,expectedIdsHash:gate.hashHistoryIdSet(['real-A','real-B','manual-tour_fixture','sim-fixture'])}};
 assert.equal(gate.assertCrossDeviceReleaseManifest(legacy,report).ok,true);
 assert.throws(()=>gate.assertCrossDeviceReleaseManifest({...legacy,history:{...legacy.history,activeIdsHash:'wrong'}},report));
 assert.throws(()=>gate.assertCrossDeviceReleaseManifest({...legacy,stats:{...legacy.stats,expectedIdsHash:'wrong'}},report));
 index={...index,totals:{matches:1},matchIdsByMode:{x01:['real-A']}};
 await assert.rejects(gate.assertLocalDataIntegrityReleaseGate(),/real-B/);
 index={...index,totals:{matches:3},matchIdsByMode:{x01:['real-A','real-B','manual-tour_fixture']}};
 await assert.rejects(gate.assertLocalDataIntegrityReleaseGate(),/manual-tour_fixture/);
 console.log('PASS: new and legacy manifest; real missing ID rejected; synthetic extra rejected; history and stats hashes protected.');
})().catch(e=>{console.error(e);process.exitCode=1;});
