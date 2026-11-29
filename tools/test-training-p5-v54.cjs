// Regression tests for P5. Run with node tools/test-training-p5-v54.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const path=require('node:path');
require('./test-training-adaptive-input-v54.cjs');
const {TRAINING_EXERCISE_CATALOG:catalog,isTrainingTechnique,isTrainingProgramExercise,sanitizeTrainingProgramIds}=require('../src/training/catalog/trainingExerciseCatalog.ts');
const {buildTrainingLiveAdaptation}=require('../src/training/profile/trainingLiveCoach.ts');
const {buildCustomProgram,buildCoachProgram,TRAINING_PROGRAMS}=require('../src/training/catalog/trainingProgramCatalog.ts');
const {buildTrainingDailyChallenge}=require('../src/training/profile/trainingDailyChallenge.ts');
const {buildTrainingSkillPath}=require('../src/training/profile/trainingSkillPath.ts');
const {saveTrainingDailyQueue,loadTrainingDailyQueue}=require('../src/training/profile/trainingDailyQueue.ts');
const allowed=catalog.filter(isTrainingProgramExercise), techniques=catalog.filter(isTrainingTechnique);
assert.equal(techniques.length,10);assert.ok(techniques.every(x=>!isTrainingProgramExercise(x)));
const ids=allowed.map(x=>x.id), bad=[techniques[0].id,'unknown',...techniques.slice(1).map(x=>x.id),'lab_jdc'];
const restored=sanitizeTrainingProgramIds([ids[0],...bad,ids[1]],1);
assert.equal(restored.length,bad.length+2);assert.equal(restored[0],ids[0]);assert.equal(restored.at(-1),ids[1]);assert.ok(restored.every(id=>ids.includes(id)));assert.equal(new Set(restored).size,restored.length);
const completed=sanitizeTrainingProgramIds([techniques[0].id,techniques[1].id,ids[0]],1);assert.equal(completed[0],techniques[0].id);assert.ok(ids.includes(completed[1]));
let planCount=0;
const families=['scoring','doubles','checkout','precision','bull','regularity'];
for(const family of ['balanced',...families])for(const durationMin of [15,30,45])for(const intensity of ['accessible','standard','intense']){
 const plan=buildCustomProgram({durationMin,focusFamily:family,intensity});assert.equal(plan.exerciseIds.length,durationMin===15?4:durationMin===30?6:8);assert.ok(plan.exerciseIds.every(id=>ids.includes(id)));planCount++;
}
for(const family of families){assert.ok(buildCoachProgram(family).exerciseIds.every(id=>ids.includes(id)));assert.ok(!isTrainingTechnique(buildTrainingSkillPath(family,[]).recommendedExercise));assert.ok(!techniques.some(x=>x.id===buildTrainingDailyChallenge(family,[],[]).exerciseId));}
assert.ok(TRAINING_PROGRAMS.every(p=>p.exerciseIds.every(id=>ids.includes(id))));
let adaptations=0;
for(const next of allowed)for(const performanceScore of [20,95]){
 const a=buildTrainingLiveAdaptation({exercise:allowed[0],result:{success:performanceScore>50,performanceScore,accuracyPct:performanceScore,completionPct:performanceScore},stepIndex:2,totalSteps:8,nextExercise:next,usedExerciseIds:[allowed[0].id,next.id],adaptive:true});
 if(a.replacementExerciseId){assert.ok(ids.includes(a.replacementExerciseId));assert.notEqual(a.replacementExerciseId,next.id);adaptations++;}
}
assert.ok(adaptations>0);
const storage=new Map();global.window={localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};
const saved=saveTrainingDailyQueue('ninja',[techniques[0].id,ids[0],techniques[1].id,ids[1],ids[2]]);assert.deepEqual(saved.exerciseIds,ids.slice(0,3));
const key=[...storage.keys()][0];storage.set(key,JSON.stringify({...saved,exerciseIds:[techniques[2].id,ids[0],ids[1]]}));assert.deepEqual(loadTrainingDailyQueue('ninja').exerciseIds,ids.slice(0,2));
console.log(`PASS: ${planCount} generated programs, six coach plans, six skill paths/daily challenges, ${adaptations} actual substitutions, saved-plan and daily-queue migration.`);
// Execute the actual finish callback from the TSX file, including the first participant access.
const file=path.join(__dirname,'../src/training/modes/lab/TrainingCustomExercisePlay.tsx');
const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let callback;
function walk(n){if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='finish'&&n.initializer&&ts.isCallExpression(n.initializer))callback=n.initializer.arguments[0];ts.forEachChild(n,walk);}walk(source);assert.ok(callback);
const compiled=ts.transpileModule('const finish = '+callback.getText(source)+';',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
let cleared,recorded,feedback,finalResult;
const mock={finishedRef:{current:false},stateRef:{current:{darts:3,hits:2,points:100,round:1,best:0,aux:{},visitHistory:[]}},participantId:'ninja',participantIds:['ninja'],exercise:{id:'lab',title:'Test',family:'precision',difficulty:2},rule:{kind:'round_score',rounds:1},config:{},startedAt:{current:1},clearTrainingExerciseDraft:(...a)=>cleared=a,evaluateExtendedOutcome:()=>({passed:true,performanceScore:80,metricLabel:'POINTS',metricValue:100}),getTrainingExerciseProgressionSnapshot:()=>null,recordSoloTrainingResult:r=>recorded=r,setExerciseFeedback:r=>feedback=r,buildTrainingExercisePostSessionFeedback:(ex,p)=>p,setResult:r=>finalResult=r,makeTrainingStats:r=>r};
const finish=new Function(...Object.keys(mock),compiled+'return finish;')(...Object.values(mock));finish(true);
assert.deepEqual(cleared,['lab','ninja']);assert.equal(recorded.participantIds[0],'ninja');assert.equal(feedback,'ninja');assert.equal(finalResult.success,true);
console.log('PASS: actual custom exercise finish callback executed (no participant TDZ), draft cleared, result recorded.');
// Render shared play layout using a lightweight React runtime; verify buttons and data isolation.
const layoutFile=path.join(__dirname,'../src/training/ui/TrainingPlayLayout.tsx');
const layoutJS=ts.transpileModule(fs.readFileSync(layoutFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
let panel=null; const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:()=>[panel,p=>panel=p],useMemo:fn=>fn(),useEffect:()=>{}};
let scope;
const fakeHistory=[{metrics:{exerciseId:'repeat_t20_6',performanceScore:81},success:true,points:120},{metrics:{exerciseId:'other',performanceScore:99},success:true,points:900}];
const uiModule={exports:{}};const stub=()=>null;
const req=name=>name==='react'?react:name.includes('ThemeContext')?{useTheme:()=>({theme:{bg:'#000',text:'#fff'}})}:name.includes('trainingPlayInsights')?require('../src/training/stats/trainingPlayInsights.ts'):name.includes('trainingStatsHub')?{getTrainingDetailedSessions:f=>(scope=f,fakeHistory)}:name.includes('BottomNav')?{BottomNavIcon:stub}:name.endsWith('.css')?{}:stub;
new Function('require','module','exports',layoutJS)(req,uiModule,uiModule.exports);
const render=()=>uiModule.exports.default({title:'Test',tickerId:'training_center',onExit:()=>{},target:'T20',participant:{id:'ninja',name:'Ninja'},historyExerciseId:'repeat_t20_6',performance:47,performanceTarget:55,children:null});
const find=(node,pred)=>node&&typeof node==='object'?[...(pred(node)?[node]:[]),...(node.children||[]).flatMap(x=>find(x,pred))]:[];
const content=node=>node&&typeof node==='object'?(node.children||[]).map(content).join(' '):String(node??'');
let tree=render();assert.deepEqual(scope,{modeId:'training_lab',participantId:'ninja'});assert.ok(content(tree).includes('81/100'));assert.ok(!content(tree).includes('99/100'));
const btn=label=>find(tree,n=>n.type==='button'&&content(n).includes(label))[0];btn('RECORDS').props.onClick();tree=render();assert.ok(content(tree).includes('MEILLEURE PERFORMANCE'));assert.ok(content(tree).includes('81/100'));assert.ok(!content(tree).includes('900'));
btn('PERFORMANCES').props.onClick();tree=render();assert.ok(content(tree).includes('47/100'));assert.ok(content(tree).includes('55/100'));btn('STATS').props.onClick();tree=render();assert.ok(content(tree).includes('STATISTIQUES'));
console.log('PASS: actual shared layout renders stats, performance and records controls; exercise and player scope verified.');
