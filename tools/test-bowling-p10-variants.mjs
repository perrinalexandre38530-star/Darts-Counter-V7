import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync,existsSync} from "node:fs";
registerHooks({resolve(s,c,next){if(c.parentURL?.includes("/bowling/")&&(/bowling(Engine|Teams|History|Presentation)$/.test(s)||s.endsWith("/x01PlayerColors")))return next(s+".ts",c);return next(s,c);}});
const {getBowlingMatchView:view,playBowlingRoll:play,undoBowlingRoll:undo,evaluateBowlingGame,bakerBowler,bowlingAdjustedScore}=await import("../src/engine/bowling/bowlingEngine.ts");
const {createBowlingSession,createBakerSession,bowlingTeamScores}=await import("../src/engine/bowling/bowlingTeams.ts");
const {newTenpinGame,tenpinRecord,restoreTenpinRecord,aggregateTenpin,tenpinVariantOfRecord,bakerMemberStats}=await import("../src/engine/bowling/bowlingHistory.ts");
const {createTenpinRematch}=await import("../src/pages/bowling/bowlingPremiumStats.ts");
const {planTenpinCheckpoint}=await import("../src/pages/bowling/bowlingCheckpoint.ts");
const {bowlingVariantFavorites}=await import("../src/pages/bowling/bowlingMenuData.ts");
const {encodeCompactMatch,decodeCompactMatch}=await import("../src/lib/matchCompactCodec.ts");
const {createHistoryModeTickerResolver}=await import("../src/pages/historyModeTicker.ts");
const players=Array.from({length:10},(_,i)=>({id:"p"+i,name:"P"+i}));
const roll=(s,count,foul=false)=>({...s,match:play(s.match,{playerId:view(s.match).activePlayerId,roll:{count,foul}})});
const records=[];
function final(s){const g=newTenpinGame(s),record=tenpinRecord(g,true);assert.deepEqual(restoreTenpinRecord(JSON.parse(JSON.stringify(record))).session,s);assert.deepEqual(restoreTenpinRecord(decodeCompactMatch(encodeCompactMatch(record))).session,s);const revenge=createTenpinRematch(g);assert.notEqual(revenge.id,g.id);assert.equal(revenge.session.match.events.length,0);assert.deepEqual(revenge.session.match.rules,s.match.rules);records.push(record);return record;}
for(const [variant,n] of [["no-tap-9",9],["no-tap-8",8]]){
 let s=createBowlingSession(players.slice(0,1),[],{variant});const original=s.match;s=roll(s,n);assert.equal(view(s.match).turn.frame,2);assert.equal(planTenpinCheckpoint(s.match,original).events.length,1);assert.deepEqual(undo(s.match),original);
 for(let i=1;i<12;i++)s=roll(s,n);
 const v=view(s.match);assert.equal(v.players[0].game.finalScore,300);assert.equal(v.players[0].game.stats.creditedPinfall,n*12);assert.equal(final(s).summary.tenpinStats[0].awardedStrikes,12);
 const tenth=evaluateBowlingGame([...Array(18).fill(0),n,n-1,11-n].map(count=>({count})),n);assert.equal(tenth.finalScore,20);assert.equal(tenth.frames[9].rolls[2].symbol,"/");
 const spare=evaluateBowlingGame([...Array(18).fill(0),n-1,11-n,n].map(count=>({count})),n);assert.equal(spare.finalScore,20);
 assert.throws(()=>evaluateBowlingGame([{count:n-1},{count:n}],n));
 const foul=evaluateBowlingGame([{count:0,foul:true},{count:n}],n);assert.equal(foul.frames[0].kind,"open");
}
for(const size of [2,3,4,5]){
 const roster=players.slice(0,size*2),teams=[{id:"a",name:"A",playerIds:roster.slice(0,size).map(p=>p.id)},{id:"b",name:"B",playerIds:roster.slice(size).map(p=>p.id)}];
 let s=createBakerSession(roster,teams);
 while(!view(s.match).finished){const before=view(s.match),bowler=bakerBowler(s.match,before.activePlayerId,before.turn.frame);const next=roll(s,10);assert.equal(next.match.events.at(-1).bowlerId,bowler.id);const r=tenpinRecord(newTenpinGame(next));assert.deepEqual(restoreTenpinRecord(r).session,next);s=next;}
 assert.deepEqual(view(s.match).players.map(p=>p.game.finalScore),[300,300]);assert.equal(s.match.events.length,24);assert.equal(bakerMemberStats(s).reduce((n,m)=>n+m.frames,0),20);assert.equal(bakerMemberStats(s).reduce((n,m)=>n+m.rolls,0),24);assert.equal(new Set(s.match.events.slice(-6,-3).map(e=>e.bowlerId)).size,1);final(s);
}
let handicap=createBowlingSession(players.slice(0,2),[],{variant:"handicap",reference:200,percent:90,averages:{p0:200,p1:100}});
while(!view(handicap.match).finished){const v=view(handicap.match);handicap=roll(handicap,v.activePlayerId==="p0"?5:3);}
const h=view(handicap.match);assert.deepEqual(h.players.map(p=>p.game.finalScore),[150,60]); // ten spares vs ten open
assert.deepEqual(h.players.map(p=>bowlingAdjustedScore(p.game)),[150,150]);assert.equal(h.winnerIds.length,2);
const hr=final(handicap);assert.equal(hr.summary.tenpinStats[1].adjustedScore,150);
assert.throws(()=>createBowlingSession(players.slice(0,1),[],{variant:"handicap",reference:200,percent:101,averages:{p0:100}}));
const team=createBowlingSession(players.slice(0,4),[{id:"a",name:"A",playerIds:["p0","p1"]},{id:"b",name:"B",playerIds:["p2","p3"]}],{variant:"handicap",reference:200,percent:90,averages:{p0:100,p1:100,p2:200,p3:200}});
assert.equal(bowlingTeamScores(view(team.match),team.teams).scores[0].total,180);
assert.equal(aggregateTenpin(records).length,0);assert.equal(aggregateTenpin(records,"no-tap-9")[0].awardedStrikes,12);assert.equal(aggregateTenpin(records,"handicap").find(p=>p.id==="p1").adjustedAverage,150);
assert(bowlingVariantFavorites(records,"p0").some(([v,n])=>v==="baker"&&n===4));
const resolve=createHistoryModeTickerResolver({"ticker_bowling_baker_fr.webp":"baker","ticker_bowling_classic_fr.webp":"classic","ticker_bowling.png":"darts"});
assert.equal(resolve(records.find(r=>tenpinVariantOfRecord(r)==="baker"),"bowling","fr"),"baker");assert.equal(resolve({kind:"bowling"},"darts","fr"),"darts");
for(const mode of ["no_tap_9","no_tap_8","baker","handicap"])for(const lang of ["fr","en"])assert(existsSync(new URL("../src/assets/tickers/ticker_bowling_"+mode+"_"+lang+".webp",import.meta.url)));
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
assert(read("src/pages/bowling/BowlingTenpinPlay.tsx").includes("<GameplayLayout"));
assert(read("src/pages/bowling/BowlingQuick.tsx").includes("<MssClassicConfigFlow"));
assert(read("src/pages/bowling/BowlingTenpinReport.tsx").includes("<TenpinIconNav"));
console.log("PASS P10: both No Tap thresholds, real pin counts, full/partial bonus racks, foul, undo/checkpoints, Baker rotations 2–5, handicap ties/team totals, compact/history/rematch, favorites, variant artwork and premium layout contracts.");
