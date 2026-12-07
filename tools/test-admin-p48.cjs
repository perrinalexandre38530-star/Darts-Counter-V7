const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
const read=f=>fs.readFileSync(f,'utf8');
const files=['src/pages/TournamentView.tsx','src/components/tournament/TournamentAdvancedAdministration.tsx','src/components/tournament/ClassificationStagesPanel.tsx','src/components/tournament/ClassificationPlanEditor.tsx','src/components/tournament/ClassificationStructureEditor.tsx'];
for(const f of files){const diagnostics=ts.transpileModule(read(f),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true}).diagnostics;assert.equal(diagnostics.length,0,f);}
const [view,bracket,phases,plan,structure]=files.map(read);
assert.ok(view.includes('["phases","CONFIGURATEUR"'));
assert.ok(view.includes('adminSection==="phases" ? <ClassificationStagesPanel'));
assert.ok(!bracket.includes('<ClassificationStagesPanel'));
assert.ok(view.includes('options?.adminStructure ? merged : applyStableMeta'));
assert.ok(view.includes('persist(next.tournament,next.matches,{adminStructure:true})'));
assert.ok(view.includes('persist(next as any,nextMatches as any,{adminStructure:true})'));
assert.ok(view.includes('stableMetaRef.current.clear()'));
assert.ok(view.includes('adminMatchPage*8,(adminMatchPage+1)*8'));
assert.ok(phases.includes("tool==='structure'&&<ClassificationStructureEditor"));
assert.ok(phases.includes("tool==='create'&&<details open>"));
assert.ok(plan.includes('<details open>'));assert.ok(structure.includes('<details open>'));
assert.ok(read('src/styles/tournament-admin-p48.css').includes('.mss-admin-p48 .mss-admin-section-nav'));
console.log('PASS P48: TSX syntax, direct configurator route, independent tools, explicit structure persistence, pagination, scoped CSS (static source checks)');
