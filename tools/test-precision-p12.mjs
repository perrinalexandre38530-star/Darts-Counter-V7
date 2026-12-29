import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,next){if(c.parentURL?.includes("/bowling/")&&/bowling(Engine|Teams|History)$/.test(s))return next(s+".ts",c);return next(s,c);}});
const {newAxeGame,axeEdit,axeRecord,axeView,restoreAxe,axeAllowed}=await import("../src/engine/axe/axeEngine.ts");
const {createCompetition,reserveAttempt,scoreFixture,competitionFinished,competitionStandings}=await import("../src/engine/axe/precisionCompetition.ts");
const {encodeCompactMatch,decodeCompactMatch}=await import("../src/lib/matchCompactCodec.ts");
const p=Array.from({length:4},(_,i)=>({id:"p"+i,name:"P"+i}));
let g=newAxeGame(p,5,true,[{id:"a",name:"A",playerIds:["p0","p2"]},{id:"b",name:"B",playerIds:["p1","p3"]}],"axe-test");
assert.throws(()=>axeEdit(g,8));assert.throws(()=>axeEdit(g,7));
g=axeEdit(g,6);assert.equal(axeView(g).active.id,"p1");
assert.deepEqual(axeEdit(g).throws,[]);
assert.deepEqual(restoreAxe(axeRecord(g)),g);
while(!axeView(g).finished)g=axeEdit(g,axeView(g).active.id==="p0"?axeAllowed(g).at(-1):0);
assert.deepEqual(axeView(g).winners,["a"]);assert.equal(axeView(g).players[0].score,34);assert.throws(()=>axeEdit(g,0));
const r=axeRecord(g,true),compact=encodeCompactMatch(r),decoded=decodeCompactMatch(compact);
assert.equal(compact.m,"axe_throwing_local");assert.equal(decoded.sport,"axethrowing");assert.deepEqual(restoreAxe(decoded),g);assert.deepEqual(decoded.summary.axeStats,r.summary.axeStats);
let l=createCompetition("bowling","League","league",p);assert.equal(l.fixtures.length,6);
for(const f of l.fixtures){l=reserveAttempt(l,f.id,f.id+"-attempt");l=scoreFixture(l,f.id,f.id+"-attempt",100,100);}
assert(competitionFinished(l));assert(competitionStandings(l).every(x=>x.points===3&&x.draws===3));
let k=createCompetition("axethrowing","Cup","knockout",p);const a=k.fixtures[0],b=k.fixtures[1];
k=reserveAttempt(k,a.id,"a1");assert.equal(scoreFixture(k,a.id,"a1",10,10),k);
k=reserveAttempt(k,a.id,"a2");assert.throws(()=>scoreFixture(k,a.id,"a1",10,0));k=scoreFixture(k,a.id,"a2",10,0);
k=reserveAttempt(k,b.id,"b1");k=scoreFixture(k,b.id,"b1",20,0);assert.equal(k.fixtures.length,3);const f=k.fixtures[2];assert.deepEqual([f.a,f.b],["p0","p2"]);assert(!competitionFinished(k));
k=reserveAttempt(k,f.id,"f1");k=scoreFixture(k,f.id,"f1",25,20);assert(competitionFinished(k));
console.log("PASS axe rotation, teams, bonus, undo, checkpoint, codec, league, knockout, replay");
const {createBowlingSession}=await import("../src/engine/bowling/bowlingTeams.ts");
const {getBowlingMatchView,playBowlingRoll}=await import("../src/engine/bowling/bowlingEngine.ts");
const {newTenpinGame,tenpinRecord,restoreTenpinRecord}=await import("../src/engine/bowling/bowlingHistory.ts");
for(const variant of ["classic","no-tap-9","no-tap-8"]){
 let s=createBowlingSession(p.slice(0,2),[],variant==="classic"?undefined:{variant});
 while(!getBowlingMatchView(s.match).finished){const v=getBowlingMatchView(s.match);s={...s,match:playBowlingRoll(s.match,{playerId:v.activePlayerId,roll:{count:v.activePlayerId==="p0"?10:0}})};}
 const g=newTenpinGame(s,false,100,"fixture-"+variant);const row=tenpinRecord(g,true);
 assert.deepEqual(restoreTenpinRecord(decodeCompactMatch(encodeCompactMatch(row))).session,s);
 let c=createCompetition("bowling",variant,"league",p.slice(0,2),variant),f=c.fixtures[0];
 c=reserveAttempt(c,f.id,row.id);c=scoreFixture(c,f.id,row.id,row.summary.tenpinStats[0].finalScore,row.summary.tenpinStats[1].finalScore);
 assert.equal(competitionStandings(c)[0].id,"p0");assert(competitionFinished(c));
}
console.log("PASS classic, No Tap 9/8 real bowling scoring to competition result");
