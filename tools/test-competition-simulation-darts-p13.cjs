const fs=require('fs');const vm=require('vm');const ts=require('typescript');
const src=fs.readFileSync(__dirname+'/../src/pages/TournamentView.tsx','utf8');const ast=ts.createSourceFile('TournamentView.tsx',src,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TSX);
const names=new Set(['randInt','round2','buildSyntheticVisits','summarizeSyntheticVisits','syntheticDartsForTotal','findSyntheticCombo','padSyntheticDarts','SYNTHETIC_DARTS','SYNTHETIC_FINISHERS']);
const statements=[];function visit(st){if(ts.isFunctionDeclaration(st)&&names.has(st.name?.text)||ts.isVariableStatement(st)&&st.declarationList.declarations.some(d=>ts.isIdentifier(d.name)&&names.has(d.name.text)))statements.push(st);ts.forEachChild(st,visit)}visit(ast); 
const chunks=statements.map(st=>st.getText(ast));const js=ts.transpileModule(chunks.join('\n')+'\n globalThis.testExports={buildSyntheticVisits,summarizeSyntheticVisits,syntheticDartsForTotal};',{fileName:'sim.ts',compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
const sandbox={Math,console};vm.runInNewContext(js,sandbox,{timeout:10000});const {buildSyntheticVisits,summarizeSyntheticVisits}=sandbox.testExports;
function dartValue(label){if(label==='MISS')return 0;if(label==='BULL')return 25;if(label==='DBULL')return 50;const m=label.match(/^([DT])?(\d+)$/);return m?(m[1]==='D'?2:m[1]==='T'?3:1)*+m[2]:NaN;}
const scoreOf=label=>label==='MISS'?0:label==='BULL'?25:label==='DBULL'?50:(label.startsWith('T')?3:label.startsWith('D')?2:1)*Number(label.replace(/^[TD]/,''));
const invalidCombos=Array.from({length:141},(_,n)=>({n,score:sandbox.testExports.syntheticDartsForTotal(n).map(scoreOf).reduce((a,b)=>a+b,0)})).filter(x=>x.n!==x.score); if(invalidCombos.length)throw new Error('Darts combinations invalid: '+JSON.stringify(invalidCombos));
let totalTests=0;let errors=[];
for(let r=4;r<=12;r++)for(let won of [true,false])for(let n=0;n<100;n++){
 let rows=buildSyntheticVisits('user',{visits:r,avg3:60},{rounds:r,wonLeg:won});
 let sum=rows.reduce((s,x)=>s+x.total,0);let stat=summarizeSyntheticVisits('user',rows);
 if(rows.length!==r)errors.push('rounds wrong');
 if(rows[0].remainBefore!==501)errors.push('bad start');
 if(rows.some((x,i)=>x.remainAfter!==x.remainBefore-x.total || i&&x.remainBefore!==rows[i-1].remainAfter))errors.push('remainder mismatch');
 if(rows.some(x=>x.darts.reduce((s,v)=>s+dartValue(v),0)!==x.total))errors.push('darts do not match '+JSON.stringify(rows));
 if(won && (sum!==501||rows.at(-1).remainAfter!==0||!rows.at(-1).checkout))errors.push('checkout bad');
 if(!won&&sum>=501)errors.push('loser checked out');
 if(stat.darts<rows.length||stat.visits!==rows.length)errors.push('stat mismatch');
 totalTests++;
}
console.log({totalTests,errors:errors.length,examples:errors.slice(0,3)});if(errors.length)process.exit(1)
