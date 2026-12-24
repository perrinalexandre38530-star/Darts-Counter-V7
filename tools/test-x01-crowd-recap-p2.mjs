import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,next){try{return next(specifier,context);}catch(error){if(specifier.startsWith(".")&&!/\.[a-z]+$/i.test(specifier))return next(specifier+".ts",context);throw error;}}});
// Native TS import on Node 22.18+; no audio device needed.
const {createX01CrowdCelebration}=await import("../src/lib/x01v3/x01CrowdCelebration.ts");
const created=[];
const controller=createX01CrowdCelebration(()=>{
  const a={volume:0,pauses:0,plays:0,onended:null,onerror:null,play(){this.plays++;return Promise.resolve();},pause(){this.pauses++;}};
  created.push(a);return a;
});
controller.update("match:1:1",.5);
assert.equal(created.length,1);
controller.update(null,.5); // next leg (overlay closes)
assert.equal(created[0].pauses,0);
controller.update(null,.3);
assert.equal(created[0].volume,.3);
controller.update("match:1:1",.3); // no duplicate render
assert.equal(created.length,1);
controller.update("match:1:2",.3); // next win before prior clip ends
assert.equal(created.length,1);
created[0].onended();
assert.equal(created.length,2);
assert.equal(created[1].volume,.3);
controller.update(null,.3); // next set likewise
assert.equal(created[1].pauses,0);
controller.update(null,0);
assert.equal(created[1].pauses,1);
controller.update(null,.3);
assert.equal(created.length,2);
controller.update("match:2:1",.3);
assert.equal(created.length,3);
controller.reset();
assert.equal(created[2].pauses,1);
controller.update("match:2:1",.3);
assert.equal(created.length,4);
controller.reset();
const overlay=readFileSync(new URL("../src/lib/x01v3/x01LegOverlayV3.tsx",import.meta.url),"utf8");
assert.match(overlay,/crowdRef\.current\?\.update\(celebrationKey, crowdVolume\)/);
assert.match(overlay,/\}, \[crowdMatchId\]\)/);
assert.match(overlay,/X01TransitionRecap key=/);
const recap=readFileSync(new URL("../src/components/X01TransitionRecap.tsx",import.meta.url),"utf8");
for(const pattern of [/buildFloatingStats\(/,/summarizeOpeningNine\(/,/l\.set===state\.currentSet/,/<X01RoundTable/,/scoreOnly/,/syntheticDartIndices/])assert.match(recap,pattern);
console.log("X01 crowd: continuation, no duplication/overlap, volume, mute, match cleanup; recap wiring OK");

// Actual replay aggregation: two sets, unequal winner/loser visit counts,
// a one-dart checkout and score-only visit. The next recap excludes old sets.
const {buildFloatingStats,summarizeFloatingVisits,summarizeOpeningNine}=await import("../src/lib/x01FloatingStats.ts");
const config={startScore:301,outMode:"double",inMode:"single",gameMode:"multi",players:["A","B"].map(id=>({id,name:id}))};
let stamp=0;
const v=(pid,set,leg,hits,source="manual")=>{const ts=++stamp;return hits.map(([segment,multiplier])=>({playerId:pid,setNo:set,legInSet:leg,segment,multiplier,source,ts}));};
const win=(pid,set,leg)=>[...v(pid,set,leg,[[20,3],[20,3],[20,3]]),...v(pid,set,leg,[[20,3],[19,3],[0,0]]),...v(pid,set,leg,[[2,2]])];
const history=[...win("A",1,1),...win("B",2,1),...v("A",2,2,[[20,1],[20,1],[20,1]],"visit_score"),...win("B",2,2)];
const model=buildFloatingStats(config,{currentSet:2,currentLeg:2,status:"set_end",scores:{A:241,B:0}},history,d=>d);
assert.equal(model.incomplete,false);
const currentSet=model.legs.filter(l=>l.set===2);
assert.deepEqual(currentSet.map(l=>l.key),["2:1","2:2"]);
assert.equal(currentSet.filter(l=>l.visits.find(v=>v.finish)?.sideId==="player:B").length,2);
const b=summarizeFloatingVisits(currentSet.flatMap(l=>l.visits).filter(v=>v.playerId==="B"),"double");
assert.equal(b.points,602);assert.equal(b.darts,14);assert.equal(b.finishes,2);assert.equal(b.buckets[4],2);
assert.equal(summarizeOpeningNine(currentSet,v=>v.playerId==="B").avg,null);
assert.equal(summarizeFloatingVisits(currentSet.flatMap(l=>l.visits).filter(v=>v.playerId==="A"),"double").estimated,true);
console.log("X01 recap: real replay, set isolation, per-leg winner, weighted totals, absent first nine and estimated score entries OK");
