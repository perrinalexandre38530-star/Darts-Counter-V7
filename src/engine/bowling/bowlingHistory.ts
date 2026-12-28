import { getBowlingMatchView } from "./bowlingEngine";
import { bowlingTeamScores, restoreBowlingSession, serializeBowlingSession, type BowlingSession } from "./bowlingTeams";
export const BOWLING_TENPIN = "bowling_tenpin";
export const BOWLING_PLAY_ROUTE = "bowling_tenpin_play";
export const LEGACY_BOWLING_KEY = "mss_bowling_tenpin_active_v1";
export type BowlingHistoryGame = {id:string;createdAt:number;updatedAt:number;arcade:boolean;session:BowlingSession};
export function isTenpinRecord(row:any):boolean {
  return [row?.kind,row?.mode,row?.payload?.kind,row?.compact?.m,row?.payload?.compact?.m,row?.game?.mode,row?.summary?.mode,row?.payload?.mode,row?.resume?.modeId].some(v=>v===BOWLING_TENPIN);
}
export function newTenpinGame(session:BowlingSession, arcade=false, now=Date.now(), id="tenpin-"+(globalThis.crypto?.randomUUID?.()??now+"-"+Math.random().toString(36).slice(2))):BowlingHistoryGame {
  return {id,createdAt:now,updatedAt:now,arcade,session};
}
export function updateTenpinGame(game:BowlingHistoryGame,session:BowlingSession,now=Date.now()):BowlingHistoryGame {
  return {...game,session,updatedAt:Math.max(now,game.updatedAt+1)};
}
export function tenpinStats(session:BowlingSession){
  const view=getBowlingMatchView(session.match);
  return view.players.map(({player,game})=>{
    const completed=game.frames.filter(f=>f.complete);
    const firstBalls=game.frames.flatMap(f=>f.rolls[0]?[f.rolls[0]]:[]);
    const spareChances=completed.filter(f=>f.kind==="spare"||f.kind==="open").length;
    return {id:player.id,name:player.name,score:game.finalScore??game.confirmedTotal,finalScore:game.finalScore,
      framesCompleted:completed.length,firstBallCount:firstBalls.length,firstBallPins:firstBalls.reduce((n,r)=>n+r.count,0),
      spareChances,gutters:game.frames.flatMap(f=>f.rolls).filter(r=>r.count===0&&!r.foul).length,...game.stats};
  });
}
export function tenpinRecord(game:BowlingHistoryGame,finalize=false) {
  const view=getBowlingMatchView(game.session.match);
  if(finalize&&!view.finished)throw new Error("INCOMPLETE_TENPIN");
  const finished=finalize&&view.finished;
  const stats=tenpinStats(game.session);
  const teams=bowlingTeamScores(view,game.session.teams);
  const winnerIds=finished?(teams.scores.length?[]:[...view.winnerIds]):[];
  const state=JSON.parse(serializeBowlingSession(game.session));
  const summary={scoreLine:(teams.scores.length?teams.scores.map(s=>s.team.name+" "+(s.final??s.total)):stats.map(s=>s.name+" "+s.score)).join(" · "),sport:"bowling",mode:BOWLING_TENPIN,status:finished?"finished":"in_progress",finished,
    arcade:game.arcade,tenpinStats:stats,teamScores:teams.scores,teamWinnerIds:finished?teams.winnerIds:[],winnerIds,
    scoreByPlayer:Object.fromEntries(stats.map(p=>[p.id,p.score])),rollCount:game.session.match.events.length};
  return {id:game.id,matchId:game.id,kind:BOWLING_TENPIN,mode:BOWLING_TENPIN,sport:"bowling",status:finished?"finished" as const:"in_progress" as const,
    createdAt:game.createdAt,updatedAt:game.updatedAt,game:{sport:"bowling",mode:BOWLING_TENPIN},
    players:game.session.match.players.map(p=>({id:p.id,name:p.name})),winnerId:winnerIds.length===1?winnerIds[0]:null,winnerIds,summary,
    payload:{sport:"bowling",kind:BOWLING_TENPIN,mode:BOWLING_TENPIN,arcade:game.arcade,state,summary},
    ...(!finished?{resume:{route:BOWLING_PLAY_ROUTE,modeId:BOWLING_TENPIN,config:{arcade:game.arcade},state,updatedAt:game.updatedAt}}:{})};
}
export function restoreTenpinRecord(row:any):BowlingHistoryGame {
  if(!isTenpinRecord(row)||!row?.id)throw new Error("NOT_TENPIN");
  const state=row.status==="finished"?(row.payload?.state??row.payload?.stateSnapshot??row.payload?.compact?.d?.tp?.state??row.compact?.d?.tp?.state??row.stateSnapshot??row.resume?.state):(row.resume?.state??row.payload?.state??row.resume?.livePayload?.state??row.stateSnapshot??row.payload?.stateSnapshot??row.compact?.d?.tp?.state??row.payload?.compact?.d?.tp?.state);
  const session=restoreBowlingSession(state);
  if(row.status==="finished"&&!getBowlingMatchView(session.match).finished)throw new Error("INVALID_FINAL_TENPIN");
  return {id:String(row.id),createdAt:Number(row.createdAt)||Date.now(),updatedAt:Number(row.updatedAt)||Number(row.createdAt)||Date.now(),arcade:!!(row.summary?.arcade??row.payload?.arcade??row.resume?.config?.arcade),session};
}
export function aggregateTenpin(rows:readonly any[]){
  const seen=new Set<string>();
  const totals=new Map<string,{id:string;name:string;games:number;wins:number;sum:number;high:number;strikes:number;strikeOpportunities:number;spares:number;spareChances:number;firstBallPins:number;firstBallCount:number;perfect:number;clean:number;points:{date:number;score:number}[]}>();
  for(const row of rows){
    if(!isTenpinRecord(row)||row.status!=="finished"||!row.id||seen.has(String(row.id)))continue;
    const stats=row.summary?.tenpinStats;
    if(!Array.isArray(stats))continue;
    seen.add(String(row.id));
    const winners=new Set<string>(row.summary?.winnerIds??[]);
    const teamWinners=new Set<string>(row.summary?.teamWinnerIds??[]);
    for(const entry of row.summary?.teamScores??[])if(teamWinners.has(entry.team?.id))for(const id of entry.team?.playerIds??[])winners.add(id);
    for(const s of stats){
      if(typeof s.id!=="string"||!Number.isInteger(s.finalScore)||s.finalScore<0||s.finalScore>300||s.framesCompleted!==10)continue;
      const p=totals.get(s.id)??{id:s.id,name:String(s.name??s.id),games:0,wins:0,sum:0,high:0,strikes:0,strikeOpportunities:0,spares:0,spareChances:0,firstBallPins:0,firstBallCount:0,perfect:0,clean:0,points:[]};
      p.games++;p.wins+=stats.length>1&&winners.has(s.id)?1:0;p.sum+=s.finalScore;p.high=Math.max(p.high,s.finalScore);
      p.strikes+=s.strikes||0;p.strikeOpportunities+=s.strikeOpportunities||0;p.spares+=s.spareFrames||0;p.spareChances+=s.spareChances||0;
      p.firstBallPins+=s.firstBallPins||0;p.firstBallCount+=s.firstBallCount||0;p.perfect+=s.finalScore===300?1:0;p.clean+=s.openFrames===0?1:0;
      p.points.push({date:Number(row.createdAt)||0,score:s.finalScore});totals.set(s.id,p);
    }
  }
  return [...totals.values()].map(p=>({...p,average:p.sum/p.games,points:p.points.sort((a,b)=>a.date-b.date)})).sort((a,b)=>b.average-a.average||b.high-a.high);
}
