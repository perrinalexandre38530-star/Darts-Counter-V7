import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
registerHooks({resolve(s,c,next){if(c.parentURL?.includes("/bowling/")&&(/bowling(Engine|Teams|History)$/.test(s)||s.endsWith("/x01PlayerColors")))return next(s+".ts",c);return next(s,c);}});
const {getBowlingMatchView,playBowlingRoll,undoBowlingRoll}=await import("../src/engine/bowling/bowlingEngine.ts");
const {createBowlingSession}=await import("../src/engine/bowling/bowlingTeams.ts");
const {newTenpinGame,tenpinRecord,restoreTenpinRecord,aggregateTenpin}=await import("../src/engine/bowling/bowlingHistory.ts");
const {completedFramePrefix,planTenpinCheckpoint}=await import("../src/pages/bowling/bowlingCheckpoint.ts");
const {tenpinColors,tenpinFrameLogs,tenpinProgression,tenpinSeries}=await import("../src/pages/bowling/bowlingPresentation.ts");
let s=createBowlingSession([{id:"a",name:"Alice"},{id:"b",name:"Bob"}]),saved=s.match;
const view=()=>getBowlingMatchView(s.match);
const roll=(count,foul=false)=>{s={...s,match:playBowlingRoll(s.match,{playerId:view().activePlayerId,roll:{count,foul}})};return planTenpinCheckpoint(s.match,saved);};
const undo=()=>{s={...s,match:undoBowlingRoll(s.match)};return planTenpinCheckpoint(s.match,saved);};
const save=p=>{assert(p);saved=p;const g=newTenpinGame({...s,match:p},false,1,"test");assert.deepEqual(restoreTenpinRecord(tenpinRecord(g)).session.match,p);};
assert.equal(roll(7),null);assert.equal(undo(),null);
assert.equal(roll(7),null);save(roll(3));assert.equal(saved.events.length,2);
assert.equal(view().activePlayerId,"b");save(roll(10));assert.equal(saved.events.length,3);
assert.equal(roll(4),null);assert.equal(view().players[0].game.confirmedTotal,14);assert.equal(undo(),null);
save(undo());assert.equal(saved.events.length,2);
save(undo());assert.equal(saved.events.length,0);assert.equal(s.match.events.length,1);
save(roll(3));save(roll(10));
assert.equal(roll(5),null);save(roll(2));
const logs=tenpinFrameLogs(s,view());assert.equal(logs[0].frame.kind,"spare");assert.deepEqual(logs[0].rolls.map(x=>x.count),[7,3]);assert.equal(logs[0].frame.score,15);assert.equal(logs[1].frame.score,null);
assert.deepEqual(tenpinProgression(view())[0].scores,[15,null]);
assert.equal(new Set(Object.values(tenpinColors(s))).size,2);
assert.deepEqual(tenpinColors(s),tenpinColors({...s,match:{...s.match,players:[...s.match.players].reverse()}})); // same IDs, stable palette independent of input order
// All tenth-frame variants: two open rolls versus three after spare/strike.
for(const end of [[4,3],[7,3,10],[10,10,10],[10,7,3],[10,0,10]]){
 s=createBowlingSession([{id:"p",name:"P"}]);saved=s.match;
 for(let i=0;i<9;i++)save(roll(10));
 for(let i=0;i<end.length;i++){const p=roll(end[i]);if(i===end.length-1)save(p);else assert.equal(p,null);}
 assert(view().finished);assert.equal(completedFramePrefix(s.match),s.match);
 assert.equal(tenpinFrameLogs(s,view()).at(-1).rolls.length,end.length);
 const g=newTenpinGame(s,false,1,"ended");const r=tenpinRecord(g,true);
 assert.equal(aggregateTenpin([r,r])[0].games,1);assert.equal(aggregateTenpin([r])[0].high,view().players[0].game.finalScore);
 assert.equal(aggregateTenpin([{...r,kind:"bowling",mode:"bowling",payload:{},summary:{mode:"bowling"},game:{mode:"bowling"}}]).length,0);
 const streak=tenpinSeries(view().players[0].game);assert(streak.longest>=9);
 if(end.join()==="10,10,10"){assert.equal(streak.longest,12);assert.equal(view().players[0].game.finalScore,300);}
 const p=undo();assert(p);assert.equal(p.events.length,9);assert.equal(view().finished,false);
}
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const play=read("src/pages/bowling/BowlingTenpinPlay.tsx"),report=read("src/pages/bowling/BowlingTenpinReport.tsx"),chart=read("src/pages/bowling/BowlingTenpinAnalytics.tsx");
assert(play.includes("matchScoreboard={<TenpinSummary")&&!play.includes("tenpin-keypad-status"));
assert(!report.includes("tenpin-current-rolls")&&report.includes("tenpin-rank-table")&&report.includes("tenpinFrameLogs"));
for(const name of ["LineChart","PieChart","BarChart","SparklinePro","History.list()","aggregateTenpin","connectNulls={false}"])assert(chart.includes(name));
console.log("PASS: complete-frame checkpoints, draft/undo/recovery, multi turn order, all tenth-frame bonus variants, 300, pending log scores, historical dedup, palette, chart/panel contracts");
