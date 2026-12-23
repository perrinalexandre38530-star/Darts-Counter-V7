import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkoutSheetGroups,raceResumeDraft,enqueueRaceSave} from "../src/lib/scoreRace/presentation.ts";
import {encodeCompactMatch,decodeCompactMatch} from "../src/lib/matchCompactCodec.ts";

const t={v:20,mult:3},d={v:20,mult:2};
const segments=[
 {attempt:1,before:170,after:40,points:130,darts:[t,t,{v:10,mult:1}],closed:false,bust:false,playerId:"a"},
 {attempt:1,before:40,after:0,points:40,darts:[d],closed:true,bust:false,playerId:"b"},
 {attempt:2,before:170,after:50,points:120,darts:[t,t],closed:false,bust:false,playerId:"b"},
 {attempt:2,before:50,after:50,points:0,darts:[t],closed:false,bust:true,playerId:"a"}
];
const groups=checkoutSheetGroups(segments,4,1,null);
assert.deepEqual(groups.map(g=>[g.attempt,g.closed,g.rows.length]),[[1,true,2],[2,false,2]]);
assert.equal(groups[1].rows[1].after,50);
assert.equal(groups[0].rows[1].playerId,"b");
assert.deepEqual(checkoutSheetGroups(segments,4,1,1)[0].rows,segments.slice(0,2));
assert.equal(checkoutSheetGroups(segments,4,1,4)[0].notStarted,true);
assert.deepEqual(checkoutSheetGroups([],20,0,null).map(g=>g.attempt),[1]);
assert.equal(checkoutSheetGroups(segments,2,2,null).length,2);
// A 170 completed on dart 1 may create a second segment within the same visit.
// The display must keep both without attributing the second to another player.
assert.equal(groups[0].rows[1].playerId,groups[1].rows[0].playerId);
for(const value of ["0","18","180","179"])assert.equal(raceResumeDraft({scoreDraft:value},"score",false,false),value);
for(const value of ["", "1800","-1","1e2",180,null])assert.equal(raceResumeDraft({scoreDraft:value},"score",false,false),"");
assert.equal(raceResumeDraft({scoreDraft:"80"},"keypad",false,false),"");
assert.equal(raceResumeDraft({scoreDraft:"80"},"score",true,false),"");
assert.equal(raceResumeDraft({scoreDraft:"80"},"score",false,true),"");
const players=[{id:"a",name:"A"},{id:"b",name:"B"}];
const snapshot={mode:"happy_mille",players,raceState:{visits:[],currentThrow:[],multiplier:1},scoreDraft:"17"};
const summary={mode:"happy_mille",perPlayer:[],scores:[0,0]};
const rec={id:"p5",kind:"happy_mille",mode:"happy_mille",status:"in_progress",createdAt:1700000000000,players,summary,payload:{mode:"happy_mille",players,summary,config:{inputMethod:"score"},stateSnapshot:snapshot,visitHistory:[]}};
const restored=decodeCompactMatch(encodeCompactMatch(rec));
assert.equal(restored.stateSnapshot.scoreDraft,"17");
assert.equal(raceResumeDraft(restored.stateSnapshot,"score",false,false),"17");
// Promise queue: a slow / failed draft cannot overwrite the final record.
let release;
const order=[];
const first=enqueueRaceSave(Promise.resolve(),async()=>{order.push("draft-start");await new Promise(r=>release=r);order.push("draft-end");throw Error("disk");});
const last=enqueueRaceSave(first,async()=>{order.push("final");return "saved";});
await new Promise(r=>setImmediate(r));
assert.deepEqual(order,["draft-start"]);
release();
assert.equal(await last,"saved");
assert.deepEqual(order,["draft-start","draft-end","final"]);
// Static wiring: views use the same component and save queue, no other mode altered.
const source=n=>readFileSync(new URL("../src/"+n,import.meta.url),"utf8");
const live=source("pages/Checkout170Play.tsx"),summaryPage=source("pages/ScoreRaceSummary.tsx"),race=source("pages/ScoreRacePlay.tsx");
for(const view of [live,summaryPage])assert.match(view,/<Checkout170Sheet/);
for(const view of [live,race])assert.match(view,/enqueueRaceSave\(saveQueue.current/);
assert.match(live,/onSelect=\{i=>inspect\(i,"table"\)\}/);
assert.match(summaryPage,/<RacePremiumDialog/);
assert.match(summaryPage,/<RacePremiumPlayers/);
assert.match(race,/race-series-board/);
assert.match(race,/scoreDraft:method==="score"/);
console.log("P5 OK — trame continue/onglets, coéquipiers, bust, reprises du score, compact, ordre des sauvegardes et branchement des panneaux.");
