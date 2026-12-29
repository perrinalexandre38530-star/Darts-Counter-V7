import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
// Only the new engine module uses an extensionless TypeScript import, as required by Vite/tsconfig.
registerHooks({resolve(specifier,context,next){if(specifier==="./bowlingEngine"&&context.parentURL?.endsWith("/bowlingTeams.ts"))return next(specifier+".ts",context);return next(specifier,context);}});
const {createBowlingMatch,getBowlingMatchView,playBowlingRoll,undoBowlingRoll}=await import("../src/engine/bowling/bowlingEngine.ts");
const {bowlingTeamOrder,bowlingTeamScores,createBowlingSession,restoreBowlingSession,serializeBowlingSession,validBowlingFormat}=await import("../src/engine/bowling/bowlingTeams.ts");
const players=Array.from({length:8},(_,i)=>({id:"p"+i,name:"Player "+i}));
const makeTeams=n=>[{id:"a", name:"A",playerIds:players.slice(0,n).map(p=>p.id)},{id:"b",name:"B",playerIds:players.slice(n,n*2).map(p=>p.id)}];
assert(validBowlingFormat("solo",1));assert(!validBowlingFormat("solo",2));assert(validBowlingFormat("duel",2));assert(!validBowlingFormat("duel",3));assert(validBowlingFormat("multi",12));assert(!validBowlingFormat("multi",13));
for(const n of [2,3,4]){
  const teams=makeTeams(n),order=bowlingTeamOrder(teams);
  assert.deepEqual(order,Array.from({length:n},(_,i)=>["p"+i,"p"+(i+n)]).flat());
  let s=createBowlingSession(players.slice(0,n*2),teams);
  assert.deepEqual(s.match.players.map(p=>p.id),order);
  // A: perfect games; B: all gutters. Tenth-frame bonus belongs to current player.
  for(let frame=1;frame<=10;frame++)for(const id of order){
    const view=getBowlingMatchView(s.match);assert.equal(view.activePlayerId,id);assert.equal(view.turn.frame,frame);
    const strike=teams[0].playerIds.includes(id);
    const rolls=strike?(frame===10?[10,10,10]:[10]):[0,0];
    for(const count of rolls){
      assert.equal(getBowlingMatchView(s.match).activePlayerId,id);
      s={...s,match:playBowlingRoll(s.match,{playerId:id,roll:{count}})};
      const recovered=restoreBowlingSession(JSON.parse(serializeBowlingSession(s)));
      assert.deepEqual(recovered,s);
    }
    const partial=bowlingTeamScores(getBowlingMatchView(s.match),teams);
    assert.equal(partial.scores[1].total,0);
  }
  const v=getBowlingMatchView(s.match);assert(v.finished);
  const score=bowlingTeamScores(v,teams);assert.deepEqual(score.winnerIds,["a"]);assert.equal(score.scores[0].final,n*300);assert.equal(score.scores[1].final,0);
  const undone={...s,match:undoBowlingRoll(s.match)};assert(!getBowlingMatchView(undone.match).finished);assert.equal(getBowlingMatchView(undone.match).activePlayerId,order.at(-1));assert.deepEqual(bowlingTeamScores(getBowlingMatchView(undone.match),teams).winnerIds,[]);
}
const teams=makeTeams(2);
let tie=createBowlingSession(players.slice(0,4),teams);
while(!getBowlingMatchView(tie.match).finished){const p=getBowlingMatchView(tie.match).activePlayerId;tie={...tie,match:playBowlingRoll(tie.match,{playerId:p,roll:{count:0}})};}
assert.deepEqual(bowlingTeamScores(getBowlingMatchView(tie.match),teams).winnerIds,["a","b"]);
const legacy=createBowlingMatch(players.slice(0,3));assert.deepEqual(restoreBowlingSession(legacy),{match:legacy,teams:[]});
assert.throws(()=>bowlingTeamOrder([{...teams[0],playerIds:["p0","p2"]},teams[1]]));
assert.throws(()=>bowlingTeamOrder([teams[0],{...teams[1],playerIds:["p2"]}]));
assert.throws(()=>createBowlingSession(players,teams));
assert.throws(()=>restoreBowlingSession({...tie.match,teams:[...teams].reverse()}));
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const app=read("src/App.tsx"),ui=read("src/pages/precisionSports/PrecisionSportPage.tsx"),quick=read("src/pages/bowling/BowlingQuick.tsx");
assert(app.includes("const requestedSport = params?.precisionSport"));
assert(app.includes("precisionGamesSection(routeParams?.precisionSection)"));
assert(app.includes('k === "games" && isPrecisionSport(activeSport)'));
assert(ui.includes('sport === "bowling" && (section === "quick"'));
assert(ui.includes('go("games",{precisionSport:sport'));
assert(ui.includes('const playable=ready||mode==="Classic"||mode==="WATL"||mode==="IATF";'));
assert(quick.includes('import PlayerPagedSelector from "../../components/PlayerPagedSelector"'));
assert(quick.includes('import TeamPagedSelector from "../../components/TeamPagedSelector"'));
assert(quick.includes('showProfileStarring={false}'));
assert(quick.includes('showDartOverlay={false}'));
assert(quick.includes('LEGACY_BOWLING_KEY'));
assert(read('src/engine/bowling/bowlingHistory.ts').includes('mss_bowling_tenpin_active_v1'));
console.log("PASS: solo/duel/multi limits, 2v2/3v3/4v4 interleaving, 18 complete individual games, tenth frame, resume each delivery, totals, ties, undo, legacy saves, duplicate/invalid teams; static UI/navigation integration.");
