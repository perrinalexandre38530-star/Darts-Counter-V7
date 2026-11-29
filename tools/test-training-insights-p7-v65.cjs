// Run with node tools/test-training-insights-p7-v65.cjs after npm install.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {previousExerciseSessions,buildExerciseInsights,buildLivePlanSteps,measuredScore}=require('../src/training/stats/trainingPlayInsights.ts');
const row=(id,startedAt,endedAt,performanceScore,success,darts,points,exerciseId='t20')=>({id,startedAt,endedAt,metrics:{exerciseId,performanceScore},success,darts,points});
const rows=[row('old',10,20,65,true,18,240),row('last',30,40,80,true,12,360),row('failure',21,25,0,false,1,0),row('missing',41,45,null,false,5,0),row('current',50,60,100,true,6,360),row('other',1,2,100,true,1,100,'d20'),row('bad',4,6,'',false,3,0),row('future',80,90,90,true,1,999)];
const previous=previousExerciseSessions(rows,'t20',50);
assert.deepEqual(previous.map(r=>r.id),['missing','last','failure','old','bad']);
assert.deepEqual(rows.map(r=>r.id),['old','last','failure','missing','current','other','bad','future']);
const i=buildExerciseInsights(previous);
assert.equal(i.best.score,80);assert.equal(i.last.score,80);assert.equal(i.average,48);assert.equal(i.measuredCount,3);assert.equal(i.successes,2);assert.equal(i.successRate,40);assert.equal(i.fewestDarts,12);assert.equal(i.maxPoints,360);
assert.equal(measuredScore(0),0);assert.equal(measuredScore("81"),81);for(const v of [null,undefined,'',NaN,Infinity,-1,101,true])assert.equal(measuredScore(v),null);
const empty=buildExerciseInsights([]);for(const k of ['average','best','last','successRate','fewestDarts','maxPoints'])assert.equal(empty[k],null);
assert.equal(buildExerciseInsights([row('failed',1,2,20,false,1,20)]).fewestDarts,null);
const titles=['T20','D20','Bull','Finish','Scoring'];
let steps=buildLivePlanSteps(titles,3,[{success:true,performanceScore:80},{success:false,performanceScore:0}]);
assert.deepEqual(steps.map(s=>s.status),['success','failed','unknown','current','pending']);assert.equal(steps[1].performance,0);assert.equal(steps[2].performance,null);
steps=buildLivePlanSteps(titles,3,[{success:true,performanceScore:80},{success:false,performanceScore:0},null,{success:true,performanceScore:90}]);assert.equal(steps[3].status,'success');assert.equal(steps[3].performance,90);
// Compile changed TS/TSX files and exercise the real layout in the same lightweight runtime as P5.
const files=['src/training/stats/trainingPlayInsights.ts','src/training/ui/TrainingPlayLayout.tsx','src/training/modes/lab/TrainingLabPlay.tsx','src/training/modes/lab/TrainingCustomExercisePlay.tsx'];
for(const f of files){const out=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});assert.deepEqual(out.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[],f);}
const layout=ts.transpileModule(fs.readFileSync(files[1],'utf8'),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
let panel=null,scope;const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:()=>[panel,p=>panel=p],useMemo:f=>f(),useEffect:()=>{}};const stub=()=>null;const mod={exports:{}};
new Function('require','module','exports',layout)(name=>name==='react'?react:name.includes('ThemeContext')?{useTheme:()=>({theme:{bg:'#000',text:'#fff'}})}:name.includes('trainingPlayInsights')?require('../src/training/stats/trainingPlayInsights.ts'):name.includes('trainingStatsHub')?{getTrainingDetailedSessions:f=>(scope=f,rows)}:name.includes('BottomNav')?{BottomNavIcon:stub}:stub,mod,mod.exports);
const render=()=>mod.exports.default({title:'Plan',tickerId:'training_center',onExit:()=>{},target:'T20',participant:{name:'Ninja'},historyParticipantId:'ninja',historyExerciseId:'t20',sessionStartedAt:50,performance:84,planSteps:steps,children:null});
const content=node=>node&&typeof node==='object'?(node.children||[]).map(content).join(' '):String(node??'');
const find=(node,pred)=>node&&typeof node==='object'?[...(pred(node)?[node]:[]),...(node.children||[]).flatMap(x=>find(x,pred))]:[];
let tree=render();assert.equal(scope.participantId,'ninja');assert.ok(content(tree).includes('80/100'));assert.ok(!content(tree).includes('100/100'));
find(tree,n=>n.type==='button'&&n.props.className==='mssTrainingPlanStrip')[0].props.onClick();tree=render();assert.ok(content(tree).includes('À retravailler'));assert.ok(content(tree).includes('Terminée · résultat indisponible'));assert.ok(content(tree).includes('90/100'));
find(tree,n=>n.type==='button'&&content(n).includes('PERFORMANCES'))[0].props.onClick();tree=render();assert.ok(content(tree).includes('+4 pts'));assert.ok(content(tree).includes('48/100'));assert.ok(content(tree).includes('PROVISOIRE'));
find(tree,n=>n.type==='button'&&content(n).includes('RECORDS'))[0].props.onClick();tree=render();assert.ok(content(tree).includes('40 % de réussite'));assert.ok(!content(tree).includes('999'));
console.log('PASS: historical isolation, invalid/zero scores, previous-session comparison, record calculations, restored plan states, three insight panels and four TS/TSX syntax checks.');
