import './register-typescript-relative-imports.mjs';
import assert from "node:assert/strict";
const {deriveRace,emptyRace,commitRaceVisit,commitRaceTotal,undoRace,botRaceDarts,validDart} = await import("../src/lib/scoreRace/jdcEngine.ts");
const {assignJdcTeams,jdcFormatValid,jdcTeamsValid,jdcVisitScore,jdcObjectiveForDart,JDC_TOTAL_VISITS,JDC_MAX_SCORE} = await import("../src/lib/scoreRace/jdc.ts");
const {encodeCompactMatch,decodeCompactMatch} = await import("../src/lib/matchCompactCodec.ts");
const base=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"},{id:"d",name:"D"}];
const miss=Array.from({length:3},()=>({v:0,mult:1}));
function ideal(visit){return Array.from({length:3},(_,i)=>{const o=jdcObjectiveForDart(visit*3+i);return o.hit==="bull"?{v:25,mult:2}:o.hit==="double"?{v:o.sector,mult:2}:{v:o.sector,mult:i+1};});}
assert.equal(jdcVisitScore(ideal(0),0).score,160);
assert.equal(jdcVisitScore(ideal(6),6).score,150);
assert.equal(jdcVisitScore(ideal(12),12).score,200);
assert.equal(jdcVisitScore([{v:25,mult:1},{v:25,mult:1},{v:25,mult:1}],12).score,0);
assert.equal(jdcVisitScore([{v:10,mult:1},{v:10,mult:2}],0).score,30);
assert.equal(jdcVisitScore([{v:11,mult:3},{v:10,mult:2},{v:10,mult:1}],0).score,30);
assert.equal(jdcFormatValid("duel",3),false);assert.equal(jdcFormatValid("teams",2),false);
function game(format,n,predicate,alternate=false){
 const players=assignJdcTeams(base.slice(0,n),format);
 const rules={rounds:19,objective:0,format,alternate};
 let state=emptyRace();
 assert.equal(commitRaceTotal("jdc",rules,players,state,180,0),state);
 for(let i=0;i<n*19;i++){
  const r=deriveRace("jdc",rules,players,state.visits);
  assert.equal(r.finished,false);const current=players[r.playerIdx];
  state=commitRaceVisit("jdc",rules,players,state,predicate(current)?ideal(r.stats[r.playerIdx].visits):miss,i+1);
  assert.equal(state.visits.length,i+1);
 }
 const result=deriveRace("jdc",rules,players,state.visits);
 assert.equal(result.finished,true);assert.equal(result.consumed,n*JDC_TOTAL_VISITS);
 assert.ok(result.stats.every(s=>s.darts===57&&s.visits===19));
 assert.equal(result.stats[0].score,JDC_MAX_SCORE);
 assert.deepEqual(result.stats[0].jdcPhaseScores,[1050,1100,1230]);
 assert.equal(result.stats[0].jdcShanghaiCount,12);
 assert.equal(result.stats[0].jdcDoubleHits,20);
 assert.equal(result.stats[0].jdcBullHits,1);
 assert.deepEqual(deriveRace("jdc",rules,players,JSON.parse(JSON.stringify(state.visits))),result);
 const undo=undoRace(state,players);assert.equal(undo.visits.length,n*19-1);
 assert.equal(deriveRace("jdc",rules,players,undo.visits).finished,false);
 const rec={id:"jdc-"+format,kind:"jdc",mode:"jdc",status:"finished",createdAt:1700000000000,players,summary:{mode:"jdc",winnerIds:result.winners,draw:result.draw,teamStandings:result.teamStandings,perPlayer:result.stats},payload:{mode:"jdc",config:rules,players,summary:{mode:"jdc",winnerIds:result.winners,draw:result.draw,teamStandings:result.teamStandings,perPlayer:result.stats},stateSnapshot:{mode:"jdc",players,raceState:state},visitHistory:state.visits}};
 const restored=decodeCompactMatch(encodeCompactMatch(rec));
 assert.equal(restored.kind,"jdc");assert.deepEqual(restored.summary.winnerIds,result.winners);
 assert.deepEqual(restored.summary.teamStandings,result.teamStandings);
 assert.deepEqual(restored.stateSnapshot.raceState,state);
 assert.deepEqual(restored.stateSnapshot.players,JSON.parse(JSON.stringify(players)));
 assert.equal(restored.config.format,format);
 return {result,players};
}
assert.deepEqual(game("duel",2,p=>p.id==="a").result.winners,["a"]);
assert.deepEqual(game("multi",3,p=>p.id==="a",true).result.winners,["a"]);
assert.deepEqual(game("multi",4,p=>p.id==="a"||p.id==="b").result.winners,["a","b"]);
const team=game("teams",4,p=>p.teamId==="A",true);
assert.equal(jdcTeamsValid(team.players),true);
assert.deepEqual(team.result.winners,["a","c"]);assert.equal(team.result.draw,false);
assert.equal(team.result.teamStandings[0].score,6760);
const tied=game("teams",4,()=>true).result;assert.equal(tied.draw,true);assert.equal(tied.winners.length,4);
for(let visit=0;visit<19;visit++)for(const level of ["easy","normal","hard"]){const darts=botRaceDarts("jdc",level,()=>0,visit);assert.ok(darts.every(validDart));assert.equal(darts.length,3);assert.ok(jdcVisitScore(darts,visit).score>0);}
console.log("OK — JDC DUEL/MULTI/TEAMS, 57 darts chacun, objectif par fléchette, phases, Shanghai, équipes/égalité, annulation, reprise et codec.");
