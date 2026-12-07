import type { normalizeHistoryMatch } from './history.ts';
type Match=ReturnType<typeof normalizeHistoryMatch>;
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
/** Only server-normalized, identity-checked matches enter the archive. */
export function archiveRow(match:Match,externalId:string){
 const index=match.players.findIndex(p=>p.externalUserId===externalId);
 if(index<0)throw Error('Owner missing');
 const me=match.players[index]!,opponent=match.players[1-index]!;
 const own=object(me);const all=Array.isArray(match.legs)?match.legs:[];
 const visits:number[]=Array.isArray(own.visits)?own.visits.slice():[];
 let complete=all.length===me.score+opponent.score&&all.length>0, darts=0, wins=0, losses=0;
 for(const leg of all){const row=object(leg),p=object(Array.isArray(row.players)?row.players[index]:null);
  const vs=Array.isArray(p.visits)?p.visits as number[]:[]; visits.push(...vs);
  const d=p.darts;
  if(row.winnerIndex===index){wins++;if(vs.reduce((a,b)=>a+b,0)<=0)complete=false;}else if(row.winnerIndex===1-index)losses++;else complete=false;
  if(!vs.length||typeof d!=='number'||d<(vs.length-1)*3+1||d>vs.length*3)complete=false;
  else darts+=d;
 }
 complete=complete&&wins===me.score&&losses===opponent.score;
 return {external_match_id:match.externalMatchId,external_user_id:externalId,opponent_name:opponent.name,legs_won:me.score,legs_lost:opponent.score,
  best_visit:visits.length?visits.reduce((max,v)=>Math.max(max,v),0):null,observed_180s:visits.length?visits.filter(v=>v===180).length:null,
  fastest_leg:typeof own.fastestLeg==='number'?own.fastestLeg:null,complete_points:complete?visits.reduce((a,b)=>a+b,0):null,complete_darts:complete?darts:null,
  payload:match};
}
