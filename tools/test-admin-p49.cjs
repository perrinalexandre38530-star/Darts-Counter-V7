const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {previewAdminChanges}=require('../src/lib/tournaments/adminChangePreview.ts');
const a={id:'a',phase:'ko',roundIndex:0,aPlayerId:'1',bPlayerId:'2',status:'done',scoreA:3,scoreB:1};
const b={id:'b',phase:'ko',roundIndex:1,aFromMatchId:'a',status:'pending'};
const c={id:'c',phase:'ko',roundIndex:0,status:'pending'};
const d={id:'d',phase:'placement',roundIndex:2,status:'pending'};
const before=[a,b,c];const after=[{...a,updatedAt:10},{...b,aFromMatchId:'z'},d];
const diff=previewAdminChanges(before,after);assert.equal(diff.unchanged,1);assert.deepEqual(diff.changed.map(x=>x.id),['b']);assert.deepEqual(diff.removed.map(x=>x.id),['c']);assert.deepEqual(diff.added.map(x=>x.id),['d']);assert.equal(before[0].scoreA,3);assert.equal(previewAdminChanges(before,[{...a,scoreA:2},b,c]).changed.length,1);
for(const f of ['src/pages/TournamentView.tsx','src/components/tournament/TournamentAdvancedAdministration.tsx']){const diagnostics=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true}).diagnostics;assert.equal(diagnostics.length,0,f);}
const panel=fs.readFileSync('src/components/tournament/TournamentAdvancedAdministration.tsx','utf8');assert.ok(panel.includes('review.base!==matches||review.baseTour!==tournament'));assert.ok(panel.includes('onClick={()=>setReview(null)}'));assert.ok(panel.includes('await onSave(review.tournament,review.matches)'));assert.ok(panel.includes('onClick={()=>onEditMatch(match)}'));
console.log('PASS P49: change diff, score changes, non-mutation, TSX syntax, confirmation and cancel wiring (static checks)');
