import assert from "node:assert/strict";
import {deriveRace,emptyRace,commitRaceTotal,commitRaceVisit,undoRace,normalizeRaceFormat,validRaceTotal} from "../src/lib/scoreRace/engine.ts";
const players=[{id:"A",name:"A"},{id:"B",name:"B"}], multi=[...players,{id:"C",name:"C"}];
const rules=(format={},extra={})=>({rounds:1,objective:0,format:normalizeRaceFormat(format),...extra});
const derive=(mode,r,p,s)=>deriveRace(mode,r,p,s.visits);
const play=(mode,r,p,totals,state=emptyRace())=>{
  let s=state;
  for(const n of totals){
    const next=commitRaceTotal(mode,r,p,s,n,1000+s.visits.length);
    assert.notEqual(next,s,"valid score must advance the match");
    s=next;
  }
  return s;
};
// Legacy BO1: identical score and draw semantics.
let r=rules(),s=play("game_170",r,players,[170,170]);
assert.deepEqual(derive("game_170",r,players,s).winners,["A","B"]);
assert.equal(derive("game_170",r,players,s).stats[0].points,170);
assert.equal(validRaceTotal(179),false);
// BO3: two legs, scoreboard reset, cumulative stats, replay from serialized state.
r=rules({legsTarget:3});s=play("happy_mille",r,players,[100,80]);
let d=derive("happy_mille",r,players,s);
assert.deepEqual(d.legsWon,[1,0]);assert.deepEqual(d.legStats.map(x=>x.score),[0,0]);assert.equal(d.finished,false);assert.equal(d.legIndex,1);
s=play("happy_mille",r,players,[60,40],s);d=derive("happy_mille",r,players,s);
assert.equal(d.finished,true);assert.deepEqual(d.winners,["A"]);assert.deepEqual(d.legsWon,[2,0]);assert.equal(d.stats[0].points,160);assert.equal(d.legResults.length,2);
assert.deepEqual(derive("happy_mille",r,players,JSON.parse(JSON.stringify(s))),d);
assert.equal(commitRaceTotal("happy_mille",r,players,s,60,999),s);
// Undo at a leg boundary reopens the prior leg and replay restores it.
let undone=undoRace(s,players);assert.equal(derive("happy_mille",r,players,undone).finished,false);
assert.deepEqual(derive("happy_mille",r,players,play("happy_mille",r,players,[40],undone)),d);
// FT2 sets, FT2 legs each, alternating leg starter.
r=rules({setsEnabled:true,setsMode:"FT",setsTarget:2,legsMode:"FT",legsTarget:2},{alternate:true});
s=play("game_170",r,players,[170,0,0,170]);
d=derive("game_170",r,players,s);assert.deepEqual(d.setsWon,[1,0]);assert.deepEqual(d.setLegsWon,[0,0]);assert.equal(d.setIndex,1);assert.equal(d.legInSet,0);
s=play("game_170",r,players,[170,0,0,170],s);d=derive("game_170",r,players,s);
assert.deepEqual(d.winners,["A"]);assert.deepEqual(d.setsWon,[2,0]);assert.equal(d.stats[0].score,4);assert.equal(d.legResults.length,4);
// Equal legs in series: complete rounds, not first individual throw.
r=rules({legsMode:"FT",legsTarget:2});s=play("game_170",r,multi,[0,0,0,170,170,0]);d=derive("game_170",r,multi,s);
assert.equal(d.prolongation,true);assert.equal(d.playerIdx,0);
s=play("game_170",r,multi,[170,0],s);d=derive("game_170",r,multi,s);
assert.deepEqual(d.legsWon,[1,0,0]);assert.equal(d.finished,false);
// Multiplayer BO3 equal after 3 legs: an additional leg decides.
r=rules({legsTarget:3});s=play("happy_mille",r,multi,[90,40,40,40,90,40,40,40,90]);
d=derive("happy_mille",r,multi,s);assert.equal(d.finished,false);assert.deepEqual(d.legsWon,[1,1,1]);
s=play("happy_mille",r,multi,[90,40,40],s);assert.deepEqual(derive("happy_mille",r,multi,s).winners,["A"]);
// Chrono after one leg: standings before current leg points.
r=rules({legsTarget:3});s=play("happy_mille",r,players,[90,40]);
d=derive("happy_mille",{...r,expiryVisit:2},players,s);assert.equal(d.reason,"timer");assert.deepEqual(d.winners,["A"]);
// Chrono tie: preserved replay marker, full rounds, only validated scores.
r=rules({}, {expiryVisit:0});s=play("game_170",r,players,[170]);d=derive("game_170",r,players,s);
assert.equal(d.finished,false);assert.equal(d.prolongation,true);
s=play("game_170",r,players,[0],s);d=derive("game_170",r,players,s);
assert.deepEqual(d.winners,["A"]);assert.equal(d.reason,"timer_sudden_death");
// Mixed score entry plus direct darts.
r=rules();s=commitRaceVisit("game_170",r,players,emptyRace(),[{v:20,mult:3},{v:20,mult:3},{v:25,mult:2}],100);
s=play("game_170",r,players,[60],s);d=derive("game_170",r,players,s);
assert.equal(d.stats[0].triples,2);assert.equal(d.stats[1].scoreOnlyVisits,1);assert.equal(d.stats[1].singles,0);
// Objective stops a leg early and counts exactly once.
r=rules({legsMode:"FT",legsTarget:2},{objective:100,rounds:5});s=play("happy_mille",r,players,[100,100]);
assert.deepEqual(derive("happy_mille",r,players,s).winners,["A"]);
// BOT rollback must undo its dependent visit and reopen the first leg.
r=rules({legsTarget:3});const withBot=[players[0],{...players[1],isBot:true}];
s=play("happy_mille",r,withBot,[90,20]);
undone=undoRace(s,withBot);d=derive("happy_mille",r,withBot,undone);
assert.equal(undone.visits.length,0);assert.equal(d.playerIdx,0);assert.deepEqual(d.legsWon,[0,0]);
// Corrected journal from an old save without format or leg metadata.
const old={rounds:1,objective:0};
s=play("happy_mille",old,players,[90,60]);const oldVisits=s.visits.map(({setIndex,legIndex,...v})=>v);
assert.deepEqual(deriveRace("happy_mille",old,players,oldVisits).winners,["A"]);
console.log("P3 ScoreRace: 12 scenarios OK");
