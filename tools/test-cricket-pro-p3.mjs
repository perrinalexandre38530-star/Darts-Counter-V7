import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),ts=require("typescript");
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {summarizeCricketPerformance:summary}=require("../src/lib/cricketProPerformance.ts");
const {buildCricketLive}=require("../src/lib/cricketProLive.ts");
const {createCricketMatch,applyCricketHit,undoLastCricketHit}=require("../src/lib/cricketEngine.ts");
const {cricketDartPosition,cricketPhysicalHit,cricketGoalCredits}=require("../src/lib/cricketProProjection.ts");
let state=createCricketMatch([{id:"a",name:"A"},{id:"b",name:"B"}]),events=[];
function hit(target,mult,choice,special){
  const before=state,idx=before.currentPlayerIndex,playerId=before.players[idx].id;
  const pos=cricketDartPosition(before,playerId);
  state=applyCricketHit(before,target,mult,choice,special);
  assert.equal(state.history.length,before.history.length+1);
  const h=cricketPhysicalHit(target,mult),goalCredits=cricketGoalCredits(before,state,idx);
  events.push({legId:"leg",playerId,...pos,segment:target||"MISS",ring:h==="MISS"?"MISS":h==="DBULL"?"DB":h==="SBULL"?"SB":h[0],marks:goalCredits.reduce((n,g)=>n+g.marks,0),goalCredits,scoredPoints:Math.max(0,state.players[idx].score-before.players[idx].score),timestamp:events.length+1});
}
const get=()=>buildCricketLive(state,events,"leg").players[0].performance;
hit(20,3);hit(1,2);hit(0,1);
hit(19,1);hit(18,1);hit(25,1);
hit(25,2);
let r=get();
assert.equal(r.physical.darts,4);
assert.equal(r.physical.triples,1);assert.equal(r.physical.doubles,1);assert.equal(r.physical.dbull,1);assert.equal(r.physical.miss,1);
assert.deepEqual(r.physical.segments[0],[0,1,0]);
assert.equal(r.credits.totalMarks,5);assert.equal(r.credits.efficiency,.5);
assert.equal(r.credits.mpr3,3.75);assert.equal(r.credits.completedMpr,3);
assert.equal(r.credits.bins[3],1);assert.equal(r.credits.completedCount,1);
assert.equal(r.credits.bestCompleted,3);
state=undoLastCricketHit(state);events.pop();
assert.equal(get().physical.dbull,0);assert.equal(get().credits.totalMarks,3);
events[0]={...events[0],ring:"D"};
assert.equal(get().credits,null);assert.equal(get().physical.triples,1);
events[0]={...events[0],ring:"T",goalCredits:[null]};
assert.equal(get().credits,null);
state=createCricketMatch([{id:"a",name:"A"},{id:"b",name:"B"}],{targets:[20],withPoints:false});events=[];
hit(20,3);r=get();assert.equal(r.credits.completedCount,1);assert.equal(r.credits.bins[3],1);assert.equal(r.credits.mpr3,9);assert.equal(r.physical.darts,1);assert.equal(r.physical.miss,0);
state=createCricketMatch([{id:"a",name:"A"},{id:"b",name:"B"}],{extended:true});events=[];
hit(20,3);r=get();assert.equal(r.physical.triples,1);assert.ok(r.credits.byGoal.some(g=>g.segment===27));
const v={key:0,playerId:"a",round:1,hits:["T20","T19","T18"],complete:true,marks:12};
const j=[4,4,4].map(marks=>({marks}));
r=summary([v],j,true);assert.equal(r.credits.bins[10],1);assert.equal(r.credits.bins[9],0);assert.equal(r.credits.byGoal,null);
assert.equal(summary([v],j,false).credits,null);
assert.equal(summary([{...v,hits:["T20","?","T18"]}],j,true).credits,null);
assert.equal(summary([v],[{marks:4,goalCredits:[]},...j.slice(1)],true).credits,null);
assert.equal(summary([],[],true).credits.mpr3,null);
const files=["src/lib/cricketProPerformance.ts","src/lib/cricketProLive.ts","src/components/CricketProLivePanel.tsx","src/components/MssSectorHeatmap.tsx","src/components/X01FloatingStats.tsx"];
for(const file of files){
 const ast=ts.createSourceFile(file,fs.readFileSync(file,"utf8"),ts.ScriptTarget.Latest,true);
 assert.deepEqual(ast.parseDiagnostics.map(d=>d.messageText),[],file);
 for(const n of ast.statements)if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)&&n.moduleSpecifier.text.startsWith(".")){
  const base=path.resolve(path.dirname(file),n.moduleSpecifier.text);
  assert.ok([base,base+".ts",base+".tsx",base+".js",path.join(base,"index.ts"),path.join(base,"index.tsx")].some(p=>fs.existsSync(p)),`${file} ${n.moduleSpecifier.text}`);
 }
}
const panel=fs.readFileSync("src/components/CricketProLivePanel.tsx","utf8");
assert.match(panel,/marksGame&&!hiddenTargets&&c\?\.byGoal/);
assert.match(panel,/<MssSectorHeatmap/);
assert.match(fs.readFileSync("src/components/X01FloatingStats.tsx","utf8"),/import SectorHeatmap from '.\/MssSectorHeatmap'/);
require("postcss").parse(fs.readFileSync("src/components/CricketProLivePanel.css","utf8"));
console.log("Cricket PRO P3: physical/credited separation, partial/early finish, normalized MPR, bins >9, undo, invalid journal, legacy, hidden targets, shared heatmap, syntax/imports/CSS — OK");
