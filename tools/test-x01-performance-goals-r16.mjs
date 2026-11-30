import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {proDefault}=require('../src/lib/x01ProLongitudinal.ts');
const {buildPerformancePlan}=require('../src/lib/x01PerformanceCoach.ts');
const {createPerformanceGoal,readPerformanceGoal,savePerformanceGoal,removePerformanceGoal,evaluatePerformanceGoal,performanceGoalKey}=require('../src/lib/x01PerformanceGoals.ts');
const date=1700000000000;
const row=(i,patch={})=>({id:`m${i}`,date:date+i*1000,estimated:false,dartSetId:null,opponent:null,won:null,points:400,darts:20,first9Points:0,first9Legs:0,scoringPoints:400,scoringDarts:20,finishPoints:0,finishDarts:0,finishes:0,opportunities:0,bestVisit:100,bestCheckout:0,max180:0,bestLeg:null,milestones:null,doubleAttempts:0,doubleSuccesses:0,doubleComplete:false,doubleTargets:[],pressure:null,hold:null,...patch});
const before=Array.from({length:5},(_,i)=>row(i-6));
const plan=buildPerformancePlan('p1',before,proDefault);assert.ok(plan);assert.equal(plan.metric,'avg3');assert.equal(plan.baseline,60);
const goal=createPerformanceGoal(plan,date);assert.equal(goal.target,63);
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
savePerformanceGoal(goal,'p1',proDefault,storage);assert.deepEqual(readPerformanceGoal('p1',proDefault,storage),goal);assert.equal(readPerformanceGoal('p2',proDefault,storage),null);assert.equal(readPerformanceGoal('p1',{...proDefault,scope:'online'},storage),null);assert.throws(()=>savePerformanceGoal(goal,'p2',proDefault,storage));assert.throws(()=>savePerformanceGoal(goal,'p1',proDefault,storage));
const after=Array.from({length:10},(_,i)=>row(i+1,{points:440}));
let e=evaluatePerformanceGoal(goal,[...before,...after.slice(0,9),after[0],row(22,{estimated:true})],true,date+30000);assert.equal(e.status,'collecting');assert.equal(e.count,9);
e=evaluatePerformanceGoal(goal,[...after,row(11,{points:0}),row(12,{points:0})],true,date+30000);assert.equal(e.status,'achieved');assert.equal(e.value,66);assert.equal(e.matches,10);assert.ok(e.nextPlan);assert.equal(evaluatePerformanceGoal(goal,after,false,date+30000).status,'partial');assert.equal(evaluatePerformanceGoal(goal,after,date===0,date+30000).status,'partial');
e=evaluatePerformanceGoal(goal,after.map(r=>({...r,points:400})),true,date+30000);assert.equal(e.status,'review');assert.equal(e.value,60);
const dp=buildPerformancePlan('p1',before.map(r=>({...r,doubleComplete:true,doubleAttempts:5,doubleSuccesses:1,doubleTargets:[{target:16,attempts:5,successes:1,unknown:0}]})),proDefault);assert.equal(dp.metric,'doubleRate');const dg=createPerformanceGoal(dp,date);assert.equal(dg.target,25);
const doubles=Array.from({length:4},(_,i)=>row(i+1,{doubleComplete:true,doubleAttempts:5,doubleSuccesses:2}));
e=evaluatePerformanceGoal(dg,[...doubles.slice(0,3),row(6,{doubleComplete:false,doubleAttempts:100,doubleSuccesses:99})],true,date+30000);assert.equal(e.count,15);assert.equal(e.status,'collecting');e=evaluatePerformanceGoal(dg,doubles,true,date+30000);assert.equal(e.status,'achieved');assert.equal(e.value,40);
for(const [metric,patch,min] of [['checkout',{opportunities:5,finishes:2},20],['pressureRate',{pressure:{opportunities:5,finishes:2,freeOpportunities:0,freeFinishes:0}},10]]){const g=createPerformanceGoal({...plan,metric,baseline:20},date);const r=Array.from({length:min/5},(_,i)=>row(i+1,patch));assert.equal(evaluatePerformanceGoal(g,r,true,date+30000).status,'achieved');assert.equal(evaluatePerformanceGoal(g,r.slice(1),true,date+30000).status,'collecting');}
const k=performanceGoalKey('p1',proDefault);map.set(k,'broken');assert.throws(()=>readPerformanceGoal('p1',proDefault,storage));assert.throws(()=>savePerformanceGoal(goal,'p1',proDefault,storage));assert.equal(map.get(k),'broken');removePerformanceGoal('p1',proDefault,storage);assert.equal(readPerformanceGoal('p1',proDefault,storage),null);
for(const f of ['src/lib/x01PerformanceGoals.ts','src/components/X01PerformanceGoalPanel.tsx','src/components/X01ProLongitudinalPanel.tsx']){const parsed=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true);assert.equal(parsed.parseDiagnostics.length,0,f);}
console.log('R16: persistent goal, identity & format isolation, immutable baseline, evidence windows, deduplication, estimated/unknown doubles excluded, partial history, storage errors, syntax — OK');
