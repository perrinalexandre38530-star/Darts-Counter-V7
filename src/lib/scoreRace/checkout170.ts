import { type RaceDart, type RacePlayer, validDart, dartPoints, raceGroups, raceTurnIndices, validRaceTeams } from "./engine";
export type Checkout170Options={target:number;carry:boolean;teamsEnabled?:boolean};
export const CHECKOUT_TARGETS=[1,2,3,4,5,6,7,8,9,10,15,20];
export function checkoutOptions(raw:any):Checkout170Options {
 return {target:CHECKOUT_TARGETS.includes(Number(raw?.target))?Number(raw.target):3,carry:raw?.carry!==false,teamsEnabled:raw?.teamsEnabled===true};
}
export type CheckoutTurn={playerId:string;darts:RaceDart[];at:number};
export type CheckoutState={visits:CheckoutTurn[];currentThrow:RaceDart[];multiplier:1|2|3};
export const emptyCheckout=():CheckoutState=>({visits:[],currentThrow:[],multiplier:1});
type Segment={playerId?:string;attempt:number;before:number;after:number;points:number;darts:RaceDart[];bust:boolean;closed:boolean};
type Player={id:string;closed:number;remaining:number;points:number;credited:number;darts:number;visits:number;bestVisit:number;singles:number;doubles:number;triples:number;bulls:number;dbulls:number;misses:number;segments:Segment[]};
export function evaluateCheckout(p:Pick<Player,"closed"|"remaining">,darts:RaceDart[],rules:Checkout170Options){
 let closed=p.closed,remaining=p.remaining,begin=remaining,used=0,stopped=false,bust=false;
 let segment:RaceDart[]=[];const segments:Segment[]=[];
 for(const d of darts){
  if(stopped||used===3||!validDart(d))break;
  used++;segment.push(d);const next=remaining-dartPoints(d),attempt=closed+1;
  if(next<0||next===1||(next===0&&d.mult!==2)){
   remaining=begin;bust=true;stopped=true;
   segments.push({attempt,before:begin,after:begin,points:0,darts:segment,bust:true,closed:false});segment=[];break;
  }
  remaining=next;
  if(next===0){
   segments.push({attempt,before:begin,after:0,points:begin,darts:segment,bust:false,closed:true});
   segment=[];closed++;if(closed>=rules.target){stopped=true;break;}
   remaining=170;begin=170;
   if(!rules.carry){stopped=true;break;}
  }
 }
 if(segment.length)segments.push({attempt:closed+1,before:begin,after:remaining,points:begin-remaining,darts:segment,bust:false,closed:false});
 return {closed,remaining,segments,bust,used,stopped:stopped||used===3,won:closed>=rules.target};
}
export function deriveCheckout(players:RacePlayer[],rules:Checkout170Options,visits:CheckoutTurn[]){
 const stats:Player[]=players.map(p=>({id:p.id,closed:0,remaining:170,points:0,credited:0,darts:0,visits:0,bestVisit:0,singles:0,doubles:0,triples:0,bulls:0,dbulls:0,misses:0,segments:[]}));
 const teams=!!rules.teamsEnabled&&validRaceTeams(players,true),groups=raceGroups(players,teams),order=raceTurnIndices(players,teams);
 const shared=groups.map(()=>({closed:0,remaining:170,segments:[] as Segment[]}));
 const group=(i:number)=>groups.findIndex(g=>g.includes(i));
 let consumed=0,winnerId:string|undefined;
 const turns:{visit:CheckoutTurn;segments:Segment[];bust:boolean;score:number;visitIndex:number}[]=[];
 for(const v of visits){
  if(!stats.length||winnerId||!v||v.playerId!==stats[order[consumed%stats.length]!]?.id||!Array.isArray(v.darts)||!v.darts.length||v.darts.length>3||!v.darts.every(validDart))break;
  const i=order[consumed%stats.length]!,p=stats[i]!,progress=shared[group(i)]!,r=evaluateCheckout(progress,v.darts,rules);
  if(!r.stopped||r.used!==v.darts.length)break;
  const raw=v.darts.reduce((a,d)=>a+dartPoints(d),0);
  turns.push({visit:v,segments:r.segments,bust:r.bust,score:raw,visitIndex:p.visits});
  progress.remaining=r.remaining;progress.closed=r.closed;progress.segments.push(...r.segments.map(seg=>({...seg,playerId:p.id})));p.remaining=r.remaining;p.closed+=r.segments.filter(seg=>seg.closed).length;p.points+=raw;p.credited+=r.segments.reduce((a,x)=>a+x.points,0);
  p.visits++;p.darts+=r.used;p.bestVisit=Math.max(p.bestVisit,raw);p.segments.push(...r.segments);
  for(const d of v.darts){if(!d.v)p.misses++;else if(d.v===25)d.mult===2?p.dbulls++:p.bulls++;else if(d.mult===3)p.triples++;else if(d.mult===2)p.doubles++;else p.singles++;}
  consumed++;if(r.won)winnerId=p.id;
 }
 const playerIdx=stats.length?order[consumed%stats.length]!:0;
 const progressByPlayer=stats.map((p,i)=>({...p,...shared[group(i)]}));
 const ranking=progressByPlayer.map((p,i)=>({...p,index:i})).sort((a,b)=>b.closed-a.closed||a.remaining-b.remaining||a.index-b.index).map((p,_,rows)=>({...p,rank:teams?1+shared.filter(x=>x.closed>p.closed||x.closed===p.closed&&x.remaining<p.remaining).length:rows.findIndex(x=>x.closed===p.closed&&x.remaining===p.remaining)+1}));
 const winnerIds=winnerId?groups[group(players.findIndex(p=>p.id===winnerId))]!.map(i=>players[i]!.id):[];
 const teamStandings=teams?groups.map((g,i)=>({teamId:players[g[0]!]!.teamId!,playerIds:g.map(j=>players[j]!.id),...shared[i]!,rank:ranking.find(r=>r.index===g[0])!.rank})):[];
 return {stats,progressByPlayer,teamStandings,winnerIds,turns,consumed,playerIdx,winnerId,ranking,finished:!!winnerId};
}
export function pushCheckout(players:RacePlayer[],rules:Checkout170Options,state:CheckoutState,d:RaceDart):CheckoutState{
 const r=deriveCheckout(players,rules,state.visits),p=r.progressByPlayer[r.playerIdx];
 if(!p||r.finished||r.consumed!==state.visits.length||!validDart(d)||evaluateCheckout(p,state.currentThrow,rules).stopped)return state;
 return {...state,currentThrow:[...state.currentThrow,d],multiplier:1};
}
export function commitCheckout(players:RacePlayer[],rules:Checkout170Options,state:CheckoutState,at:number):CheckoutState{
 const r=deriveCheckout(players,rules,state.visits),p=r.progressByPlayer[r.playerIdx];
 if(!p||r.finished||r.consumed!==state.visits.length||!state.currentThrow.every(validDart))return state;
 const trial=evaluateCheckout(p,state.currentThrow,rules);
 if(!trial.stopped||trial.used!==state.currentThrow.length)return state;
 return {...emptyCheckout(),visits:[...state.visits,{playerId:p.id,darts:state.currentThrow.map(d=>({...d})),at}]};
}
export function undoCheckout(state:CheckoutState,players:RacePlayer[]):CheckoutState{
 if(state.currentThrow.length)return {...state,currentThrow:state.currentThrow.slice(0,-1),multiplier:1};
 let i=state.visits.length-1;
 while(i>=0&&players.find(p=>p.id===state.visits[i]?.playerId)?.isBot)i--;
 if(i<0)return state;
 return {...emptyCheckout(),visits:state.visits.slice(0,i),currentThrow:state.visits[i]!.darts.slice(0,-1)};
}
const beds:RaceDart[]=[{v:25,mult:2},{v:25,mult:1},...Array.from({length:20},(_,i)=>20-i).flatMap(v=>([3,2,1] as const).map(mult=>({v,mult})))];
export function botCheckoutDart(remaining:number,left:number,level:string,random=Math.random):RaceDart {
 const path=(n:number,k:number):RaceDart|undefined=>{
  if(k<=0)return undefined;
  const finish=beds.find(d=>d.mult===2&&dartPoints(d)===n);
  if(finish)return finish;
  if(k>1)for(const d of beds){const next=n-dartPoints(d);if(next>=2&&path(next,k-1))return d;}
  return undefined;
 };
 const aim=path(remaining,left)||beds.filter(d=>remaining-dartPoints(d)>=2).sort((a,b)=>dartPoints(b)-dartPoints(a))[0]||{v:0,mult:1};
 const skill=/hard|expert|pro|elite|legend/i.test(level) ? .78 : /easy|rookie|facile/i.test(level) ? .35 : .58;
 if(random()<skill)return aim;
 return random()<.2?{v:0,mult:1}:{v:aim.v,mult:1};
}
