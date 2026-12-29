import assert from "node:assert/strict";
import {newAxeGame,axeEdit,axeView,axeCalls,axeAllowed,axeResolveMeasurement,axeMeasurementAvailable,axeRecord,restoreAxe} from "../src/engine/axe/axeEngine.ts";
import {encodeCompactMatch,decodeCompactMatch} from "../src/lib/matchCompactCodec.ts";
import {newPractice,practiceEdit,practiceView,validatePractice} from "../src/engine/bowling/bowlingTraining.ts";
const p=[{id:"a",name:"A"},{id:"b",name:"B"}];
let w=newAxeGame(p,10,false,[],"watl","watl");
assert.throws(()=>axeEdit(w,8));w=axeEdit(w,8,{call:0});w=axeEdit(w,6);
assert.deepEqual(axeCalls(w),[2,3]);w=axeEdit(w,7,{call:2});w=axeEdit(w,6);
assert.deepEqual(axeCalls(w),[]);w=axeEdit(w,0,{drop:true});w=axeEdit(w,6);
assert(axeCalls(w).length>0);
while(w.throws.length<20)w=axeEdit(w,axeView(w).active.id==="a"?6:0);
assert.deepEqual(axeView(w).winners,["a"]);assert.deepEqual(restoreAxe(decodeCompactMatch(encodeCompactMatch(axeRecord(w,true)))),w);
let tie=newAxeGame(p,10,false,[],"tie","watl");
while(tie.throws.length<20)tie=axeEdit(tie,0);
assert(!axeView(tie).finished);
assert.throws(()=>axeEdit(tie,1));
for(let round=0;round<3;round++)for(let j=0;j<2;j++)tie=axeEdit(tie,0,{call:round});
assert(axeMeasurementAvailable(tie));tie=axeResolveMeasurement(tie,"b");assert.deepEqual(axeView(tie).winners,["b"]);assert.equal(axeView(axeEdit(tie)).finished,false);
let i=newAxeGame(p,15,false,[],"iatf","iatf");
assert.throws(()=>axeEdit(i,7,{call:0}));
for(let n=0;n<30;n++){let r=Math.floor(n/10);i=axeEdit(i,n%2===0?(r===2?0:3):(r===2?5:1));}
assert.deepEqual(axeView(i).roundWins,[2,1]);assert.deepEqual(axeView(i).winners,["a"]);assert(axeView(i).players[0].score<axeView(i).players[1].score);
assert.deepEqual(restoreAxe(decodeCompactMatch(encodeCompactMatch(axeRecord(i,true)))),i);
let it=newAxeGame(p,15,false,[],"iatf-tie","iatf");for(let j=0;j<30;j++)it=axeEdit(it,1);it=axeEdit(it,5);it=axeEdit(it,5);assert.deepEqual(axeCalls(it),[0,1]);it=axeEdit(it,7,{call:0});it=axeEdit(it,0,{call:1});assert.deepEqual(axeView(it).winners,["a"]);assert.equal(axeView(it).players[0].score,15);
let s=newPractice(p[0],"spares",5);s=practiceEdit(s,10);s=practiceEdit(s,7);assert.throws(()=>practiceEdit(s,4));s=practiceEdit(s,3);s=practiceEdit(s,5);s=practiceEdit(s,0);s=practiceEdit(s,0);s=practiceEdit(s,10);s=practiceEdit(s,10);
let v=practiceView(s);assert(v.finished);assert.equal(v.successes,2);assert.equal(v.opportunities,3);assert.equal(v.completed,5);assert(!practiceView(practiceEdit(s)).finished);assert.throws(()=>practiceEdit(s,0));assert.deepEqual(validatePractice(JSON.parse(JSON.stringify(s))),s);
for(const [d,score,want] of [["strikes",10,true],["precision",8,true],["precision",9,false],["consistency",9,true]]){const g=practiceEdit(newPractice(p[0],d,5,8),score);assert.equal(practiceView(g).rows[0].success,want);}
console.log("PASS WATL calls/closure/drop/tiebreak/measurement, IATF round wins/Big Axe, compact/undo, Bowling four drills/spare/validation");
assert.deepEqual(axeCalls(w,6),[0,1]); // extra drop after both heights hit: opposite latest hit
let drops=newAxeGame(p,10,false,[],"drops","watl");
while(drops.throws.length<20)drops=axeEdit(drops,0);
for(let round=0;round<3;round++)for(let j=0;j<2;j++)drops=axeEdit(drops,0,{call:round,drop:j===0});
assert(axeMeasurementAvailable(drops));assert.throws(()=>axeResolveMeasurement(drops,"a"));assert.deepEqual(axeView(axeResolveMeasurement(drops,"b")).winners,["b"]);
assert.deepEqual(newPractice({...p[0],avatar:"large-data"},"strikes").player,p[0]);
const {readFileSync}=await import("node:fs");
const text=path=>readFileSync(new URL("../"+path,import.meta.url));
for(const [sport,variants] of [["axe",["watl","iatf"]],["bowling_practice",["training","strikes","spares","precision","consistency"]]])for(const variant of variants)for(const lang of ["fr","en"]){
 const data=text("src/assets/tickers/ticker_"+sport+"_"+variant+"_"+lang+".webp");assert.equal(data.toString("ascii",8,12),"WEBP");
}
assert(text("src/pages/axe/AxeLocal.tsx").includes("GameplayLayout"));assert(text("src/pages/bowling/BowlingTraining.tsx").includes("PlayerPagedSelector"));
console.log("PASS measurement excludes dropped axes, profile snapshot, 14 FR/EN WebP tickers, shared UI source");
