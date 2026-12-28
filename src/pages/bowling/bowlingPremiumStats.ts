import { getBowlingMatchView, type BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import { createBowlingSession } from "../../engine/bowling/bowlingTeams";
import { newTenpinGame, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import { tenpinSeries } from "./bowlingPresentation";
const round=(n:number)=>Math.round(n*10)/10;
const ratio=(n:number,d:number)=>d?round(100*n/d):null;
export function premiumTenpinMetrics(game:BowlingMatchView["players"][number]["game"]){
  const frames=game.frames.filter(f=>f.complete);
  const closed=frames.filter(f=>f.kind==="strike"||f.kind==="spare").length;
  const scores=game.frames.flatMap(f=>f.score===null?[]:[f.score]);
  const rolls=game.frames.flatMap(f=>f.rolls);
  const firsts=game.frames.flatMap(f=>f.rolls[0]?[f.rolls[0]]:[]);
  const avg=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
  const spareChances=game.frames.filter(f=>f.kind==="spare"||f.kind==="open").length;
  const spares=game.frames.filter(f=>f.kind==="spare").length;
  const series=tenpinSeries(game);
  return {actualStrikes:rolls.filter(r=>r.symbol==="X"&&!r.noTap).length,awardedStrikes:rolls.filter(r=>r.noTap).length,handicap:game.handicap??0,adjustedScore:(game.finalScore??game.confirmedTotal)+(game.handicap??0),score:game.finalScore??game.confirmedTotal,frames:frames.length,closed,closedRate:ratio(closed,frames.length),
    strikes:game.stats.strikes,strikeRate:ratio(game.stats.strikes,game.stats.strikeOpportunities),spares,spareRate:ratio(spares,spareChances),opens:frames.filter(f=>f.kind==="open").length,
    rolls:rolls.length,pins:game.stats.creditedPinfall,pinAvg:rolls.length?round(game.stats.creditedPinfall/rolls.length):null,
    firstAvg:firsts.length?round(firsts.reduce((n,r)=>n+r.count,0)/firsts.length):null,
    gutters:rolls.filter(r=>r.count===0&&!r.foul).length,fouls:game.stats.fouls,bonus:game.stats.bonusRolls,
    averageFrame:avg===null?null:round(avg),regularity:scores.length>=2&&avg!==null?round(Math.sqrt(scores.reduce((sum,s)=>sum+(s-avg)**2,0)/scores.length)):null,
    bestFrame:series.hasConfirmed?series.bestFrame:null,longest:series.longest,doubles:series.doubles,turkeys:series.turkeys,fourPlus:series.fourPlus};
}
/** A revenge preserves roster/team order and mode, but never old events or identity. */
export function createTenpinRematch(game:BowlingHistoryGame){
  if(!getBowlingMatchView(game.session.match).finished)throw new Error("INCOMPLETE_TENPIN");
  return newTenpinGame(createBowlingSession(game.session.match.players,game.session.teams,game.session.match.rules),game.arcade);
}
export function tenpinRecordHolders<T extends {id:string;value:number|null}>(rows:readonly T[]){
  const valid=rows.filter(r=>r.value!==null);
  if(!valid.length)return [];
  const best=Math.max(...valid.map(r=>r.value!));
  return valid.filter(r=>r.value===best);
}
