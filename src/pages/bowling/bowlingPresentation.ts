import type { BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import type { BowlingSession } from "../../engine/bowling/bowlingTeams";

/** Stable competition ranking. Equal confirmed scores share the same position. */
export function rankTenpin<T extends {score:number}>(rows:readonly T[]) {
  const sorted=[...rows].sort((a,b)=>b.score-a.score);
  return sorted.map(row=>({...row,rank:sorted.findIndex(other=>other.score===row.score)+1}));
}

/** Replay notation is taken from the evaluated frames, never guessed from pin count. */
export function tenpinLog(session:BowlingSession,view:BowlingMatchView) {
  const byPlayer=new Map(view.players.map(({player,game})=>[player.id,game.frames.flatMap(frame=>frame.rolls.map((roll,i)=>({frame:frame.number,delivery:i+1,symbol:roll.symbol})))]));
  const names=new Map(view.players.map(({player})=>[player.id,player.name]));
  const cursors=new Map<string,number>();
  return session.match.events.map((event,i)=>{
    const index=cursors.get(event.playerId)??0;
    cursors.set(event.playerId,index+1);
    const notation=byPlayer.get(event.playerId)?.[index];
    return {index:i+1,playerId:event.playerId,name:names.get(event.playerId)??event.playerId,frame:notation?.frame,delivery:notation?.delivery,symbol:notation?.symbol??(event.roll.foul?"F":String(event.roll.count)),count:event.roll.count,foul:!!event.roll.foul};
  });
}
