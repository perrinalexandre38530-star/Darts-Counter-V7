import { x01PlayerColors } from "../../lib/x01v3/x01PlayerColors";
import { bakerBowler, type BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import type { BowlingSession } from "../../engine/bowling/bowlingTeams";

/** Stable competition ranking. Equal confirmed scores share the same position. */
export function rankTenpin<T extends {score:number}>(rows:readonly T[]) {
  const sorted=[...rows].sort((a,b)=>b.score-a.score);
  return sorted.map(row=>({...row,rank:sorted.findIndex(other=>other.score===row.score)+1}));
}

/** Replay notation is taken from the evaluated frames, never guessed from pin count. */
export function tenpinLog(session:BowlingSession,view:BowlingMatchView) {
  const byPlayer=new Map(view.players.map(({player,game})=>[player.id,game.frames.flatMap(frame=>frame.rolls.map((roll,i)=>({frame:frame.number,delivery:i+1,symbol:roll.noTap?"X*":roll.symbol})))]));
  const names=new Map(view.players.map(({player})=>[player.id,player.name]));
  const cursors=new Map<string,number>();
  return session.match.events.map((event,i)=>{
    const index=cursors.get(event.playerId)??0;
    cursors.set(event.playerId,index+1);
    const notation=byPlayer.get(event.playerId)?.[index];
    return {index:i+1,playerId:event.playerId,name:names.get(event.playerId)??event.playerId,bowler:bakerBowler(session.match,event.playerId,notation?.frame??1),frame:notation?.frame,delivery:notation?.delivery,symbol:notation?.symbol??(event.roll.foul?"F":String(event.roll.count)),count:event.roll.count,foul:!!event.roll.foul};
  });
}

/** One log entry per actual player's frame; bonus values stay null until resolved. */
export function tenpinFrameLogs(session:BowlingSession,view:BowlingMatchView) {
  const groups=new Map<string,{playerId:string;name:string;frame:BowlingMatchView["players"][number]["game"]["frames"][number];rolls:ReturnType<typeof tenpinLog>}>();
  for(const entry of tenpinLog(session,view)){
    const frame=view.players.find(p=>p.player.id===entry.playerId)?.game.frames.find(f=>f.number===entry.frame);
    if(!frame)continue;
    const key=JSON.stringify([entry.playerId,frame.number]);
    const group=groups.get(key)??{playerId:entry.playerId,name:entry.name,frame,rolls:[]};
    group.rolls.push(entry);groups.set(key,group);
  }
  return [...groups.values()];
}

/** X01's stable perceptually spaced palette, keyed by player identity, not turn/rank. */
export function tenpinColors(session:BowlingSession){
  const ids=session.match.players.map(p=>p.id);
  return x01PlayerColors(JSON.stringify([...ids].sort()),ids);
}
export function tenpinProgression(view:BowlingMatchView){
  return Array.from({length:10},(_,i)=>({frame:i+1,scores:view.players.map(p=>p.game.frames[i]?.cumulative??null)}));
}
export function tenpinSeries(game:BowlingMatchView["players"][number]["game"]){
  const runs:number[]=[];let run=0;
  for(const roll of game.frames.flatMap(f=>f.rolls)){
    if(roll.symbol==="X")run++;
    else if(run){runs.push(run);run=0;}
  }
  if(run)runs.push(run);
  return {longest:Math.max(0,...runs),doubles:runs.filter(n=>n===2).length,turkeys:runs.filter(n=>n===3).length,fourPlus:runs.filter(n=>n>=4).length,bestFrame:Math.max(0,...game.frames.map(f=>f.score??0)),hasConfirmed:game.frames.some(f=>f.score!==null)};
}
