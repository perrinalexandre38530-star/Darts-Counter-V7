export type BowlingDrill="strikes"|"spares"|"precision"|"consistency";
export type BowlingPractice={id:string;player:{id:string;name:string};drill:BowlingDrill;target:number;attempts:number;rolls:number[];createdAt:number;updatedAt:number};
export const BOWLING_DRILLS:BowlingDrill[]=["strikes","spares","precision","consistency"];
export function newPractice(player:BowlingPractice["player"],drill:BowlingDrill,attempts=10,target=8):BowlingPractice{
 const now=Date.now();return validatePractice({id:"bowling-practice-"+(globalThis.crypto?.randomUUID?.()??now+"-"+Math.random()),player:{id:player.id,name:player.name},drill,attempts,target,rolls:[],createdAt:now,updatedAt:now});
}
export function practiceView(g:BowlingPractice){
 const rows:{rolls:number[];success:boolean;complete:boolean;opportunity:boolean}[]=[];
 let i=0;
 while(i<g.rolls.length){
  const first=g.rolls[i++]!;
  if(g.drill==="spares"){
   if(first===10){rows.push({rolls:[10],success:false,complete:true,opportunity:false});continue;}
   const next=g.rolls[i];if(next===undefined){rows.push({rolls:[first],success:false,complete:false,opportunity:true});break;}
   i++;rows.push({rolls:[first,next],success:first+next===10,complete:true,opportunity:true});
  }else rows.push({rolls:[first],success:g.drill==="strikes"?first===10:g.drill==="precision"?first===g.target:first>=g.target,complete:true,opportunity:true});
 }
 const completed=rows.filter(r=>r.complete),opportunities=completed.filter(r=>r.opportunity).length,successes=completed.filter(r=>r.success).length;
 let streak=0,bestStreak=0;for(const row of completed){if(!row.opportunity)continue;streak=row.success?streak+1:0;bestStreak=Math.max(bestStreak,streak);}
 const draft=rows.at(-1),waiting=!!draft&&!draft.complete;
 return {rows,completed:completed.length,opportunities,successes,bestStreak,rate:opportunities?100*successes/opportunities:null,finished:completed.length===g.attempts,maxPins:waiting?10-draft!.rolls[0]!:10,waiting,average:rows.length?rows.reduce((n,r)=>n+r.rolls[0]!,0)/rows.length:null};
}
export function validatePractice(g:BowlingPractice):BowlingPractice{
 if(!g||!g.id||!g.player?.id||!g.player.name||!BOWLING_DRILLS.includes(g.drill)||![5,10,20,30].includes(g.attempts)||!Number.isInteger(g.target)||g.target<1||g.target>10||!Array.isArray(g.rolls)||g.rolls.length>g.attempts*2||!Number.isFinite(g.createdAt)||!Number.isFinite(g.updatedAt))throw Error("INVALID_PRACTICE");
 for(let i=0;i<g.rolls.length;i++){const view=practiceView({...g,rolls:g.rolls.slice(0,i)});if(view.finished||!Number.isInteger(g.rolls[i])||g.rolls[i]!<0||g.rolls[i]!>view.maxPins)throw Error("INVALID_ROLL");}
 return g;
}
export function practiceEdit(g:BowlingPractice,n?:number){
 validatePractice(g);
 if(n===undefined&&!g.rolls.length)throw Error("EMPTY");
 return validatePractice({...g,updatedAt:Math.max(Date.now(),g.updatedAt+1),rolls:n===undefined?g.rolls.slice(0,-1):[...g.rolls,n]});
}
