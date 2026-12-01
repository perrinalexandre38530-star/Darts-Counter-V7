import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),ts=require("typescript");
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {createCricketMatch,applyCricketHit,undoLastCricketHit}=require("../src/lib/cricketEngine.ts");
const {cricketDartPosition,cricketPhysicalHit,cricketGoalCredits}=require("../src/lib/cricketProProjection.ts");
const {buildCricketLive}=require("../src/lib/cricketProLive.ts");
const people=[{id:"A",name:"Alice"},{id:"B",name:"Bob"}];
const leg="p2-test";
let state=createCricketMatch(people), events=[];
const model=(teamMode=false)=>buildCricketLive(state,events,leg,teamMode);
function throwDart(target,mult,choice,special) {
  const before=state,idx=before.currentPlayerIndex,playerId=before.players[idx].id;
  const pos=cricketDartPosition(before,playerId);
  state=applyCricketHit(before,target,mult,choice,special);
  assert.equal(state.history.length,before.history.length+1);
  const h=cricketPhysicalHit(target,mult);
  const goalCredits=cricketGoalCredits(before,state,idx);
  events.push({legId:leg,playerId,...pos,segment:target||"MISS",ring:h==="MISS"?"MISS":h==="DBULL"?"DB":h==="SBULL"?"SB":h[0],marks:goalCredits.reduce((n,g)=>n+g.marks,0),goalCredits,rawScore:target*mult,scoredPoints:Math.max(0,state.players[idx].score-before.players[idx].score),beforeMarksOnSegment:0,afterMarksOnSegment:0,closedSegmentNow:goalCredits.some(g=>g.closed),timestamp:events.length+1});
}
assert.equal(model().visits.length,0);
throwDart(20,3);throwDart(1,2);
assert.equal(model().visits[0].complete,false);
assert.deepEqual(model().visits[0].hits,["T20","D1"]);
throwDart(0,1);throwDart(19,2);throwDart(25,2);throwDart(18,1);throwDart(17,1);
let result=model();
assert.equal(result.incomplete,false);
assert.deepEqual(result.visits.map(v=>[v.playerId,v.round,v.hits,v.complete,v.marks]),[
 ["A",1,["T20","D1","MISS"],true,3],["B",1,["D19","DBULL","S18"],true,5],["A",2,["S17"],false,1]
]);
assert.equal(result.players[0].stats.darts,4);
assert.equal(result.players[0].stats.visits,2);
assert.equal(result.players[0].stats.mpr,2);
assert.equal(result.players[0].stats.hitRate,.75);
assert.equal(result.players[1].stats.totalMarks,5);
const before=JSON.stringify({state,events});model();assert.equal(JSON.stringify({state,events}),before);
state=undoLastCricketHit(state);events.pop();
assert.equal(model().visits.length,2);
assert.equal(model().players[0].darts,3);
const event=events[0];events[0]={...event,ring:"D"};
assert.equal(model().players[0].stats,null);
assert.equal(model().visits[0].marks,null);
assert.equal(model().players[1].stats.totalMarks,5);
events[0]=event;
events.push({...events[0]});
assert.equal(model().players[0].stats,null);
events.pop();
assert.equal(model().incomplete,false);
events[0]={...events[0],legId:"old"};
assert.equal(model().players[0].stats,null);
events[0]=event;
state=createCricketMatch(people,{extended:true,targets:[20,25,26,27]});events=[];
throwDart(25,2,"double");
assert.deepEqual(model().visits[0].hits,["DBULL"]);
assert.equal(model().visits[0].marks,1);
assert.equal(model().players[0].stats.perSegment[26].marks,1);
// Early winning dart is complete without fabricated misses.
state=createCricketMatch(people,{targets:[20],withPoints:false});events=[];
throwDart(20,3);
assert.equal(state.winnerId,"A");
assert.deepEqual(model().visits[0].hits,["T20"]);
assert.equal(model().visits[0].complete,true);
assert.deepEqual(model().official,["A"]);
assert.equal(model().ranking[0].id,"A");
// Ranking direction and actual arrival order, including finished/eliminated players.
state=createCricketMatch(people,{cutThroat:true});events=[];
state.players[0].score=40;state.players[1].score=0;
assert.equal(model().ranking[0].id,"B");
state.cutThroat=false;assert.equal(model().ranking[0].id,"A");
state.withPoints=false;assert.equal(model().ranking[0].id,"A");
state.finishOrder=["B"];assert.equal(model().ranking[0].id,"B");
state.finishOrder=[];state.eliminatedIds=["A"];assert.equal(model().ranking[0].id,"B");
state.eliminatedIds=[];state.winnerId="B";assert.equal(model().ranking[0].id,"B");
state=createCricketMatch([...people,{id:"C",name:"Carol"},{id:"D",name:"Dan"}]);events=[];
assert.deepEqual(model(true).players.map(p=>p.team),[1,2,1,2]);
assert.deepEqual(model(false).players.map(p=>p.team),[null,null,null,null]);
state=createCricketMatch(people,{hiddenTargets:true,targets:[1,2,25]});events=[];
assert.equal(model().targetCount,3);
assert.equal(Object.hasOwn(model(),"targets"),false);
// Integration and TS syntax checks.
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sources=["src/lib/cricketProLive.ts","src/components/CricketProLivePanel.tsx","src/components/CricketMasterPlayStage.tsx","src/pages/CricketPlay.tsx"];
for(const file of sources){
 const source=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,file.endsWith(".tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.deepEqual(source.parseDiagnostics.map(d=>d.messageText),[],file);
}
const page=read("src/pages/CricketPlay.tsx"),panel=read("src/components/CricketProLivePanel.tsx");
assert.match(page,/<CricketProLivePanel panel=\{proPanel\}/);
assert.match(page,/tools=\{<CricketProTools/);
assert.match(page,/data-cricket-shove-board-trigger/);
assert.match(page,/id:"players",label:"JOUEURS"/);
assert.match(page,/id:"actions",label:"ACTIONS"/);
assert.match(panel,/X01FloatingStats\.css/);
assert.match(panel,/xfs-end-duel-row/);
assert.match(panel,/createPortal/);
assert.match(panel,/MSS_HIT\.miss/);
console.log("Cricket PRO P2: chronological visits, partial/early finish, player ownership, undo, mismatched journal, extended marks, ranking directions, arrivals, teams, hidden targets, syntax and integration — OK");
