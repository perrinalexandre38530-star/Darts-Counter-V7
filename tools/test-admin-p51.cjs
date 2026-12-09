const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {assertExemptionEditSafe,swapQualifiedSeedCodes}=require('../src/lib/tournaments/adminStructure.ts');
const tour={viewKind:'groups_ko',stages:[{groups:3,qualifiersPerGroup:2}],meta:{}};
const rows=Array.from({length:4},(_,i)=>({id:String(i),phase:'ko',roundIndex:0,orderIndex:i,status:'pending',aPlayerId:'__TBD__',bPlayerId:'__TBD__'}));
assert.doesNotThrow(()=>assertExemptionEditSafe(tour,rows,'ko'));
const swapped=swapQualifiedSeedCodes(tour,rows,'0','a','BYE');
assert.equal(swapped.tournament.meta.openingDraw.ko[0],'BYE');
assert.equal(swapped.tournament.meta.openingDraw.ko.filter(x=>x==='BYE').length,2);
assert.equal(new Set(swapped.tournament.meta.openingDraw.ko.filter(x=>x!=='BYE')).size,6);
assert.throws(()=>assertExemptionEditSafe(tour,[{...rows[0],status:'done',aPlayerId:'p1',bPlayerId:'p2'}],'ko'));
assert.throws(()=>assertExemptionEditSafe(tour,[...rows,{id:'p',phase:'placement',aFromLoserMatchId:'0',status:'pending'}],'ko'));
assert.throws(()=>assertExemptionEditSafe(tour,[{...rows[0],historyMatchId:'h'}],'ko'));
assert.throws(()=>assertExemptionEditSafe({...tour,viewKind:'double_ko'},rows,'ko'));
for(const f of ['src/components/tournament/TournamentAdvancedAdministration.tsx','src/lib/tournaments/adminStructure.ts']){
 const d=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true}).diagnostics;assert.equal(d.length,0,f);
}
console.log('PASS P51: exemption exchange, protections, TSX syntax');
