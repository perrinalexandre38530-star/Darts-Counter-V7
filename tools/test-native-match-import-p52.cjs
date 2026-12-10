const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {readSavedX01Score,parseNativeMatchPack}=require('../src/lib/tournaments/nativeMatchImport.ts');
const {parseExternalScoreFile}=require('../src/lib/tournaments/scoreCapture.ts');
const r={id:'match-1',kind:'x01',status:'finished',players:[{id:'a'},{id:'b'}],winnerId:'a',matchFormat:{unit:'legs'},summary:{legsByPlayer:{a:3,b:1},setsByPlayer:{a:0,b:0}},payload:{replay:'a'.repeat(2200000)}};
const parsed=parseNativeMatchPack(JSON.stringify({version:1,match:r,profiles:[],dartsets:[]}));
assert.equal(parsed.payload.replay.length,2200000);
assert.equal(readSavedX01Score(parsed,'b','a','legs',5).scoreB,3);
assert.throws(()=>readSavedX01Score(parsed,'a','b','legs',3));
assert.throws(()=>readSavedX01Score(parsed,'a','c','legs',5));
assert.throws(()=>readSavedX01Score({...parsed,winnerId:'b'},'a','b','legs',5));
assert.throws(()=>parseNativeMatchPack(JSON.stringify({...r,status:'in_progress'})));
assert.equal(parseExternalScoreFile(JSON.stringify({format:'mss-score-import-v1',padding:'x'.repeat(2200000),match:{scoreA:3,scoreB:1}}),'test.json').scoreA,3);
const files=['src/pages/TournamentView.tsx','src/components/tournament/TournamentAdvancedAdministration.tsx','src/components/tournament/MatchEvidencePanel.tsx','src/lib/tournaments/scoreCapture.ts','src/lib/tournaments/storeLocal.ts','src/lib/tournaments/nativeMatchImport.ts','src/lib/matchConnect/normalize.ts'];
for(const f of files){const diagnostics=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true}).diagnostics;assert.equal(diagnostics.length,0,f);}
console.log('PASS P52: native pack >2MB, score orientation, BO, participants, winner, status, large score JSON, syntax');
