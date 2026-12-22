import type { X01ConfigV3, X01MatchStateV3 } from "../../types/x01v3";
export type X01TimerEvent = {
  dartCount:number; at:number; currentSet:number; currentLeg:number;
  beforeStatus:"playing"|"leg_end"|"set_end";
  remaining:Record<string,number>; tied:boolean; policy?:"stop"|"bull"; bullWinnerSideId?:string;
};
export type X01TimerResult = {
  reason:"timer"|"timer_sudden_death"|"timer_draw"|"timer_bull"; winnerSideId:string|null; winnerPlayerId:string|null;
  remainingAtExpiry:Record<string,number>; expiredAt:number;
};
export type X01ClockSnapshot = { matchDeadline:number|null; visitDeadline:number|null; visitKey:string|null; };
export function normalizeX01TimerSeconds(value:unknown):number {
  const n=Number(value);
  return Number.isFinite(n) && n>0 ? Math.min(43200,Math.max(1,Math.floor(n))) : 0;
}
/** BO1 means a single leg, not a single set containing several legs. */
export function isX01SingleLegFormat(config: Pick<X01ConfigV3,"legsPerSet"|"setsToWin"|"legFormat"|"setFormat">):boolean {
  return Number(config.legsPerSet)===1 && Number(config.setsToWin)===1 &&
    (config.legFormat?.target===undefined||Number(config.legFormat.target)===1) &&
    (config.setFormat?.target===undefined||Number(config.setFormat.target)===1);
}
export function x01MatchTimerSeconds(config:X01ConfigV3):number {
  return config.matchTimerScope==="bo1"&&!isX01SingleLegFormat(config)?0:normalizeX01TimerSeconds(config.matchTimerSeconds);
}
export function sideRemaining(config:X01ConfigV3,state:X01MatchStateV3) {
  // A team's X01 total is shared, not the sum of each member's displayed score.
  const sides=config.gameMode==="teams"?(config.teams??[]).map(t=>({id:t.id,name:t.name,players:t.players})):
    config.players.map(p=>({id:p.id,name:p.name,players:[p.id]}));
  return sides.map(s=>{
    const values=s.players.map(p=>state.scores[p]);
    const remaining=values[0];
    if (remaining===undefined||values.some(v=>v===undefined||!Number.isFinite(v)||v<0)||values.some(v=>v!==remaining)) throw new Error("X01_TIMER_INCONSISTENT_SCORE");
    return {...s,remaining};
  }).sort((a,b)=>a.remaining-b.remaining);
}
export function makeX01TimerEvent(config:X01ConfigV3,state:X01MatchStateV3,dartCount:number,at:number):X01TimerEvent {
  if ((state.status==="match_end"||state.status==="timer_bull")||state.timerEvent||!x01MatchTimerSeconds(config)) throw new Error("X01_TIMER_INVALID_EXPIRY");
  const sides=sideRemaining(config,state);
  const first=sides[0], second=sides[1];
  if (!first) throw new Error("X01_TIMER_NO_SIDES");
  return {policy:"bull",dartCount,at,currentSet:state.currentSet,currentLeg:state.currentLeg,beforeStatus:state.status,
    remaining:Object.fromEntries(sides.map(s=>[s.id,s.remaining])),tied:second!==undefined&&first.remaining===second.remaining};
}
export function finishX01TimedMatch(config:X01ConfigV3,state:X01MatchStateV3,winnerSideId:string,reason:X01TimerResult["reason"]):X01MatchStateV3 {
  const m=structuredClone(state), sides=sideRemaining(config,m);
  const winner=sides.find(s=>s.id===winnerSideId);
  if(!winner||!m.timerEvent)throw new Error("X01_TIMER_UNKNOWN_WINNER");
  const winnerPlayerId=winner.players[0];
  if(!winnerPlayerId)throw new Error("X01_TIMER_UNKNOWN_WINNER_PLAYER");
  const result:X01TimerResult={reason,winnerSideId,winnerPlayerId,remainingAtExpiry:{...m.timerEvent.remaining},expiredAt:m.timerEvent.at};
  const ordered=[winner,...sides.filter(s=>s.id!==winner.id)];
  const rankings=ordered.flatMap(s=>s.players.map(id=>({
    id,name:config.players.find(p=>p.id===id)?.name??id,
    legsWon:m.legsWon[id]??0,setsWon:m.setsWon[id]??0,score:s.remaining
  })));
  m.timerResult=result;
  m.status="match_end";
  Object.assign(m,{lastWinnerId:winnerPlayerId,lastWinningPlayerId:winnerPlayerId,winnerId:winnerPlayerId,
    summary:{...(m as any).summary,rankings,winnerId:winnerPlayerId,winnerName:winner.name,terminationReason:reason,timerResult:result,finished:true}});
  return m;
}
export function applyX01TimerEvent(config:X01ConfigV3,state:X01MatchStateV3,event:X01TimerEvent):X01MatchStateV3 {
  const expected=makeX01TimerEvent(config,state,event.dartCount,event.at);
  if(expected.currentSet!==event.currentSet||expected.currentLeg!==event.currentLeg||expected.beforeStatus!==event.beforeStatus||
    expected.tied!==event.tied||Object.keys(expected.remaining).length!==Object.keys(event.remaining).length||
    Object.entries(expected.remaining).some(([id,v])=>v!==event.remaining[id]))throw new Error("X01_TIMER_REPLAY_DIVERGENCE");
  const m={...state,timerEvent:event};
  // Events saved by earlier versions keep their historical replay semantics.
  if(event.tied && !event.policy)return m;
  if(event.policy==="bull" && event.tied) {
    const pending:X01MatchStateV3={...m,status:"timer_bull"};
    return event.bullWinnerSideId !== undefined ? resolveX01TimerBull(config,pending,event.bullWinnerSideId) : pending;
  }
  if(event.bullWinnerSideId!==undefined)throw new Error("X01_TIMER_INVALID_BULL_EVENT");
  if(event.tied){
    const draw=structuredClone(m);
    const sides=sideRemaining(config,draw);
    const result:X01TimerResult={reason:"timer_draw",winnerSideId:null,winnerPlayerId:null,remainingAtExpiry:{...event.remaining},expiredAt:event.at};
    const rankings=sides.flatMap(s=>s.players.map(id=>({id,name:config.players.find(p=>p.id===id)?.name??id,legsWon:draw.legsWon[id]??0,setsWon:draw.setsWon[id]??0,score:s.remaining})));
    draw.timerResult=result;
    draw.status="match_end";
    Object.assign(draw,{lastWinnerId:null,lastWinningPlayerId:null,winnerId:null,
      summary:{...(draw as any).summary,rankings,winnerId:null,winnerName:"Match nul",terminationReason:result.reason,timerResult:result,finished:true}});
    return draw;
  }
  const first=sideRemaining(config,m)[0];
  if(!first)throw new Error("X01_TIMER_NO_SIDES");
  return finishX01TimedMatch(config,m,first.id,"timer");
}
/** Only sides sharing the lowest frozen score may enter the bull-off. */
export function timerBullCandidates(config:X01ConfigV3,state:X01MatchStateV3) {
  const event=state.timerEvent;
  if(!event || event.policy!=="bull" || !event.tied)return [];
  const min=Math.min(...Object.values(event.remaining));
  return sideRemaining(config,state).filter(s=>event.remaining[s.id]===min);
}
/** The dart at the bull is a separate physical decision, not a scored X01 dart. */
export function resolveX01TimerBull(config:X01ConfigV3,state:X01MatchStateV3,winnerSideId:string):X01MatchStateV3 {
  if(state.status!=="timer_bull" || !state.timerEvent || !timerBullCandidates(config,state).some(s=>s.id===winnerSideId))
    throw new Error("X01_TIMER_INVALID_BULL_WINNER");
  if(state.timerEvent.bullWinnerSideId!==undefined && state.timerEvent.bullWinnerSideId!==winnerSideId)
    throw new Error("X01_TIMER_BULL_REPLAY_DIVERGENCE");
  const pending={...state,timerEvent:{...state.timerEvent,bullWinnerSideId:winnerSideId}};
  return finishX01TimedMatch(config,pending,winnerSideId,"timer_bull");
}
export function x01VisitClockKey(state:X01MatchStateV3,dartCount:number):string|null {
  if(state.status!=="playing")return null;
  return [state.currentSet,state.currentLeg,state.activePlayer,dartCount-(state.visit?.darts.length??0)].join(":");
}
export function syncX01Clock(config:X01ConfigV3,state:X01MatchStateV3,dartCount:number,previous:X01ClockSnapshot|null,now:number):X01ClockSnapshot {
  const match=x01MatchTimerSeconds(config),visit=normalizeX01TimerSeconds(config.visitTimerSeconds);
  const key=x01VisitClockKey(state,dartCount);
  return {
    matchDeadline:match?(previous?.matchDeadline??now+match*1000):null,
    visitDeadline:visit&&key?(previous?.visitKey===key&&previous.visitDeadline!=null?previous.visitDeadline:now+visit*1000):null,
    visitKey:key
  };
}
export function x01TimeLabel(ms:number):string{
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
