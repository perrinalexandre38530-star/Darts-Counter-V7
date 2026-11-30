const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const compile=(source,fileName='test.ts')=>ts.transpileModule(source,{fileName,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});
require.extensions['.ts']=(mod,file)=>mod._compile(compile(fs.readFileSync(file,'utf8'),file).outputText,file);
const db=new Map();global.localStorage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,v)};
const prefs=require('../src/training/preferences/trainingFreeSettings.ts');
for(const mode of Object.keys(prefs.FREE_SETTINGS)){
 const a=prefs.freeConfigScope(mode,['a'],false),b=prefs.freeConfigScope(mode,['b'],false);assert.ok(a&&b&&a!==b);assert.equal(prefs.freeConfigScope(mode,['a','b'],false),'');assert.equal(prefs.freeConfigScope(mode,['a'],true),'');
 const initial=prefs.cleanFreeSettings(mode,null),f=prefs.FREE_SETTINGS[mode][0],changed={...initial,[f.key]:f.choices.find(c=>c.value!==f.initial).value};
 prefs.saveFreeSettings(mode,a,changed);assert.deepEqual(prefs.loadFreeSettings(mode,a),changed);assert.deepEqual(prefs.loadFreeSettings(mode,b),initial);assert.deepEqual(prefs.cleanFreeSettings(mode,{[f.key]:'bad',bogus:true}),initial);prefs.saveFreeSettings(mode,'',changed);assert.deepEqual(prefs.loadFreeSettings(mode,''),initial);
}
assert.deepEqual(prefs.freeLaunchRules('training_precision_gauntlet',{preset:'finish'}).targets,['D20','D16','D10','D8','D4','DBULL']);
const registry=fs.readFileSync('src/data/dataRegistry.ts','utf8');for(const prefix of ['dc_training_free_settings_p20','dc_training_program_settings_p18'])assert.ok(registry.includes(`key: "${prefix}", domain: "training", scope: "account", portable: true`));
const {comparisonPrecision,trainingComparisonGroups}=require('../src/training/stats/trainingHistoryCompare.ts');
const row={id:'a',participantId:'p',participantType:'player',modeId:'training_repeat_master',darts:3,hits:2,config:{target:'T20',goal:5},visitHistory:[{darts:[{bed:'T',segment:20},{bed:'T',segment:20},{bed:'MISS'}]}],telemetryCoverage:'exact',endedAt:1};
assert.ok(Math.abs(comparisonPrecision(row).value-200/3)<1e-8);assert.equal(comparisonPrecision({...row,hits:3}),null);assert.equal(comparisonPrecision({...row,telemetryCoverage:'partial'}),null);assert.equal(comparisonPrecision({...row,darts:2}),null);
assert.equal(comparisonPrecision({...row,modeId:'training_super_bull',visitHistory:[{darts:[{bed:'BULL'},{bed:'DBULL'},{bed:'MISS'}]}]}).value,200/3);
assert.equal(trainingComparisonGroups([{...row,modeId:'training_evolution',config:{startLevel:1}},{...row,id:'b',modeId:'training_evolution',config:{startLevel:2}}]).length,2);
const dart=(label)=>({label,score:label==='MISS'?0:40});
function play(name,state,opts,inputs){
 const file=fs.readFileSync('src/training/modes/'+name+'.tsx','utf8'),start=file.indexOf('  const onVisit ='),end=file.indexOf('\n  const data = dataRef.current;',start);assert.ok(start>=0&&end>start);
 const visits=[],finished=[],endedRef={current:false};const env={React:{useCallback:f=>f},dataRef:{current:state},endedRef,visitHistoryRef:{current:visits},appendTrainingVisit:(h,d)=>h.push(d.slice()),rerender:()=>{},trainingDartMatches:(d,t)=>d.label===t,finish:ok=>{finished.push([ok,visits.flat().length,state.darts]);endedRef.current=true;},...opts};
 const fn=new Function(...Object.keys(env),compile(file.slice(start,end)+'\nreturn onVisit;').outputText)(...Object.values(env));fn(inputs.map(dart));return {visits,finished,state};
}
const base=()=>({darts:0,hits:0,points:0,streak:0,bestStreak:0,resets:0,targetIndex:0,currentStreak:0,mistakes:0,round:0,phase:'OUT',doubles:2,sequenceIndex:0});
let r=play('repeat/RepeatMasterPlay',base(),{goal:1,hardcore:false,maxDarts:30,target:'D20'},['D20','MISS','MISS']);assert.deepEqual(r.finished,[[true,1,1]]);
r=play('repeat/RepeatMasterPlay',base(),{goal:5,hardcore:true,maxDarts:30,target:'D20'},['MISS','D20','MISS']);assert.deepEqual(r.finished,[[false,1,1]]);
r=play('repeat/RepeatMasterPlay',base(),{goal:5,hardcore:false,maxDarts:2,target:'D20'},['D20','MISS','MISS']);assert.deepEqual(r.finished,[[false,2,2]]);
r=play('precision/PrecisionGauntletPlay',base(),{targets:['D20','D20'],mistakesAllowed:0},['D20','D20','MISS']);assert.deepEqual(r.finished,[[true,2,2]]);
r=play('precision/PrecisionGauntletPlay',base(),{targets:['D20'],mistakesAllowed:0},['MISS','D20','MISS']);assert.deepEqual(r.finished,[[false,1,1]]);
let hit=false;r=play('double/DoubleInOutPlay',base(),{mode:'DO',targetFor:()=> 'D20',advanceObjective:v=>{hit=v;}},['MISS','D20','MISS']);assert.equal(hit,true);assert.equal(r.visits.flat().length,2);assert.equal(r.state.darts,2);
r=play('challenges/ChallengesPlay',base(),{challengeId:'3_DOUBLES_9',bonusDouble:null,doubles8VisitsMax:24,doublesTargets:[],maxDarts:9,sequence:[],isDoubleDart:d=>d.label.startsWith('D')},['D20','MISS','MISS']);assert.deepEqual(r.finished,[[true,1,1]]);
// The actual shared JSX: both views remain mounted, but only one is visible.
let tab='settings',starts=0;const React={useState:()=>[tab,v=>{tab=v}],createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})};const moduleMock={exports:{}};
new Function('require','module','exports',compile(fs.readFileSync('src/training/ui/TrainingFreeConfig.tsx','utf8'),'config.tsx').outputText)(n=>n==='react'?React:n.includes('trainingFreeSettings')?prefs:{},moduleMock,moduleMock.exports);
const find=(n,p)=>n&&typeof n==='object'?[...(p(n)?[n]:[]),...(n.children||[]).flatMap(c=>find(c,p))]:[];const render=()=>moduleMock.exports.TrainingConfigPanels({title:'Training',header:'header',participants:'players',settings:'settings',participantCount:1,summary:'test',canStart:true,onStart:()=>starts++}).props.body;
let tree=render(),panels=find(tree,n=>n.props.className==='mssTrainingConfigContentP20');assert.deepEqual(panels.map(n=>n.props.hidden),[false,true]);find(tree,n=>n.type==='button'&&n.props['aria-pressed']===false)[0].props.onClick();tree=render();assert.deepEqual(find(tree,n=>n.props.className==='mssTrainingConfigContentP20').map(n=>n.props.hidden),[true,false]);const footer=find(tree,n=>n.type==='footer')[0];const buttons=find(footer,n=>n.type==='button');assert.equal(buttons.length,1);buttons[0].props.onClick();assert.equal(starts,1);
console.log('PASS P20: 8 preference schemas, profile isolation, portable registry, exact target precision, comparison rules, 7 actual early-stop callbacks, shared configuration JSX and single launch.');
