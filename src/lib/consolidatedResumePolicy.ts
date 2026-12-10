import { isArcadeChallengePlayable } from "./challengeArcadeCatalog";
// P12: explicit versioned snapshots, no fallback to a new game.
const obj=(x:any)=>!!x&&typeof x==='object'&&!Array.isArray(x);
const int=(x:any,min:number,max:number)=>Number.isInteger(x)&&x>=min&&x<=max;
const finite=(x:any)=>typeof x==='number'&&Number.isFinite(x);
const ids=(x:any)=>Array.isArray(x)&&x.length>0&&x.every(p=>obj(p)&&typeof p.id==='string'&&p.id.length>0)&&new Set(x.map(p=>p.id)).size===x.length;
const darts=(x:any)=>Array.isArray(x)&&x.length<=3;
export const P12_LIVE_KINDS=new Set(['shanghai','capital','molkky','cricket']);
export function validP12Resume(row:any):boolean {
 const r=row?.resume,s=r?.state,c=r?.config,k=row?.kind;
 if(row?.status!=='in_progress'||!row.id||!obj(s)||!obj(c)||s.finished||s.finishedAt||s.winnerId||r.route!==(k==='cricket'?'cricket':`${k}_play`))return false;
 if(k==='molkky')return s.id===row.id&&!s.winnerPlayerId&&ids(s.players)&&int(s.currentIndex,0,s.players.length-1)&&Array.isArray(s.turns)&&obj(s.config)&&finite(s.startedAt)&&finite(c.targetScore)&&s.config.targetScore===c.targetScore&&s.players.every((p:any)=>finite(p.score)&&finite(p.throws)&&finite(p.consecutiveMisses)&&typeof p.eliminated==='boolean')&&s.turns.every((t:any)=>int(t.value,0,12)&&s.players.some((p:any)=>p.id===t.playerId));
 if(r.version!==12)return false;
 if(k==='cricket'){const e=s.engine;return obj(e)&&!e.winnerId&&!e.forcedFinished&&ids(e.players)&&ids(c.players)&&c.players.map((p:any)=>p.id).join('|')===e.players.map((p:any)=>p.id).join('|')&&int(e.currentPlayerIndex,0,e.players.length-1)&&int(e.remainingDarts,0,3)&&int(e.roundNumber,1,10000)&&Array.isArray(e.history)&&Array.isArray(s.events)&&s.events.length===e.history.length&&typeof s.legId==='string'&&s.events.every((v:any)=>v.legId===s.legId)&&e.players.every((p:any)=>finite(p.score)&&obj(p.marks))&&['points','no-points'].includes(c.scoreMode)&&typeof c.variantId==='string'&&c.variantId!=='english';}
 if(k==='shanghai')return ids(c.players)&&int(c.maxRounds,1,20)&&Array.isArray(c.targetOrder)&&c.targetOrder.length===c.maxRounds&&new Set(c.targetOrder).size===c.maxRounds&&c.targetOrder.every((v:any)=>int(v,1,20))&&int(s.round,1,c.maxRounds)&&int(s.turn,0,c.players.length-1)&&darts(s.currentThrow)&&int(s.multiplier,1,3)&&obj(s.scores)&&obj(s.lastThrowsById)&&obj(s.hitsById)&&obj(s.scoreTimelineById)&&Array.isArray(s.visits)&&c.players.every((p:any)=>finite(s.scores[p.id])&&Array.isArray(s.lastThrowsById[p.id])&&obj(s.hitsById[p.id])&&Array.isArray(s.scoreTimelineById[p.id]));
 if(k==='capital')return !Number(c.turnTimerSec||0)&&c.startOrderApplied===true&&ids(c.playersList)&&Array.isArray(c.selectedIds)&&c.selectedIds.length===c.playersList.length&&c.selectedIds.every((id:any,i:number)=>id===c.playersList[i].id)&&Array.isArray(s.contracts)&&s.contracts.length>0&&int(s.roundIdx,0,s.contracts.length-1)&&int(s.playerIdx,0,c.playersList.length-1)&&Array.isArray(s.scores)&&s.scores.length===c.playersList.length&&s.scores.every(finite)&&Array.isArray(s.visits)&&s.visits.length===s.roundIdx*c.playersList.length+s.playerIdx&&Array.isArray(s.lastContractTotals)&&s.lastContractTotals.length===c.playersList.length&&s.lastContractTotals.every(finite);
 return false;
}
// Only standalone, non-network arcade sessions. Fish/chain drafts and clock are
// not yet durable; keep those local rather than silently dropping a partial visit.
export function validP12Arcade(row:any):boolean {
 const r=row?.resume,s=r?.state,c=r?.config;
 return row?.status==='in_progress'&&r?.route==='challenge_play'&&r.version===12&&obj(c)&&obj(s)&&c.exerciseType==='arcade'&&typeof c.catalogChallengeId==='string'&&isArcadeChallengePlayable(c.catalogChallengeId)&&!['fish-the-fish','dont-break-the-chain'].includes(c.catalogChallengeId)&&Array.isArray(c.playerIds)&&c.playerIds.length>0&&c.playerIds.every((id:any)=>typeof id==='string')&&Array.isArray(s.hits)&&Array.isArray(s.log)&&obj(s.assignments)&&Array.isArray(s.ghost)&&!c.trainingOrigin&&!c.onlineDuelId&&!c.onlineReplayTarget&&!c.onlineBenchmark&&!c.competitionId&&!c.tournamentId&&s.portableStandalone===true&&s.hits.every((h:any)=>obj(h)&&c.playerIds.includes(h.pid));
}
