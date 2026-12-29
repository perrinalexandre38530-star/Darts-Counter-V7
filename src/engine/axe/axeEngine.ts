export const AXE_MODE = "axe_throwing_local";
export type AxePlayer = {id:string;name:string};
export type AxeTeam = {id:string;name:string;playerIds:string[]};
export type AxeVariant="classic"|"watl"|"iatf";
export type AxeDetail={call?:number;drop?:boolean};
export const axeVariant=(v:unknown):AxeVariant=>v==="watl"||v==="iatf"?v:"classic";
export const axeVariantName=(v:unknown)=>axeVariant(v)==="watl"?"WATL 2026 · REC":axeVariant(v)==="iatf"?"IATF · STANDARD":"CLASSIC";
export type AxeGame = {id:string;createdAt:number;updatedAt:number;players:AxePlayer[];teams:AxeTeam[];rounds:number;bonus:boolean;throws:number[];variant?:Exclude<AxeVariant,"classic">;details?:AxeDetail[];measurementWinner?:string};
export function newAxeGame(players:AxePlayer[],rounds=10,bonus=false,teams:AxeTeam[]=[],id="axe-"+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2)),variant:AxeVariant="classic"):AxeGame {
  return validateAxe({id,createdAt:Date.now(),updatedAt:Date.now(),players,teams,rounds:variant==="watl"?10:variant==="iatf"?15:rounds,bonus:variant==="classic"?bonus:false,throws:[],...(variant!=="classic"?{variant,details:[]}: {})});
}
const sum=(values:number[])=>values.reduce((n,v)=>n+v,0);
const own=(g:AxeGame,index:number,player=index%g.players.length)=>g.throws.slice(0,index).filter((_,i)=>i%g.players.length===player);
function roundWins(g:AxeGame,index=g.throws.length){
 const scores=[own(g,index,0),own(g,index,1)],wins=[0,0];
 for(let r=0;r<3;r++)if(scores.every(a=>a.length>=(r+1)*5)){
   const a=sum(scores[0]!.slice(r*5,r*5+5)),b=sum(scores[1]!.slice(r*5,r*5+5));
   if(a!==b)wins[a>b?0:1]!++;
 }return wins;
}
function officialWinner(g:AxeGame,index=g.throws.length):number|null{
 if(index<g.rounds*2)return null;
 const a=own(g,index,0),b=own(g,index,1);
 const score=g.variant==="iatf"?roundWins(g,index):[sum(a.slice(0,g.rounds)),sum(b.slice(0,g.rounds))];
 if(score[0]!==score[1])return score[0]!>score[1]!?0:1;
 if(index%2===0&&index>g.rounds*2&&a.at(-1)!==b.at(-1))return a.at(-1)!>b.at(-1)!?0:1;
 if(index===g.throws.length&&g.measurementWinner)return g.players.findIndex(p=>p.id===g.measurementWinner);
 return null;
}
export function axeMeasurementAvailable(g:AxeGame){return g.variant==="watl"&&g.throws.length>=26&&g.throws.length%2===0&&g.throws.slice(-2).every(v=>v===0)&&!g.details?.slice(-2).every(d=>d.drop)&&officialWinner({...g,measurementWinner:undefined})===null;}
export function axeCalls(g:AxeGame,index=g.throws.length):number[]{
 if(!g.variant)return [];
 const player=index%2,n=Math.floor(index/2),details=g.details??[];
 if(g.variant==="watl"){
   if(n>=10){const prev=details[index-2]?.call;return n===10?[0,1,2,3]:prev===undefined?[]:[(prev+1)%4];}
   const previous=details.slice(0,index).map((d,i)=>({d,i})).filter(x=>x.i%2===player);
   const attempts=previous.filter(x=>x.d.call!==undefined).length;
   const drops=previous.filter(x=>x.d.drop).length;
   if(attempts>=2+drops)return [];
   const closed=new Set(previous.filter(x=>g.throws[x.i]!>=7).map(x=>Math.floor(x.d.call!/2)));
   const lastHit=previous.filter(x=>g.throws[x.i]!>=7).at(-1);
   return [0,1,2,3].filter(c=>closed.size===2?Math.floor(c/2)!==Math.floor(lastHit!.d.call!/2):!closed.has(Math.floor(c/2)));
 }
 if(n<15)return n%5===4?[0,1]:[];
 // Big Axe standard: both must bull-in; returning to points or three misses locks again.
 const states=[0,1].map(p=>{let unlocked=false,misses=0;for(let i=30+p;i<index;i+=2){
   const d=details[i],v=g.throws[i];
   if(d?.call!==undefined){if(v===0){misses++;if(misses>=3)unlocked=false;}else misses=0;}
   else {unlocked=v===5;misses=0;}
 }return unlocked;});
 return states.every(Boolean)?[0,1]:[];
}
export function axeAllowed(g:AxeGame,index=g.throws.length,call?:number){
 if(g.variant){
   if(call!==undefined&&!axeCalls(g,index).includes(call))return [];
   if(g.variant==="watl")return call!==undefined?[0,7,8]:Math.floor(index/2)>=10?[]:[0,1,2,3,4,5,6];
   return call!==undefined?[0,7]:[0,1,3,5];
 }
 return g.bonus&&Math.floor(index/g.players.length)>=g.rounds-2?[0,1,2,3,4,5,6,8]:[0,1,2,3,4,5,6];
}
export function axeMeasurementCandidates(g:AxeGame){return axeMeasurementAvailable(g)?g.players.filter((_,i)=>!g.details?.[g.throws.length-2+i]?.drop):[];}
export function axeResolveMeasurement(g:AxeGame,id:string):AxeGame{
 validateAxe(g);if(!axeMeasurementCandidates(g).some(p=>p.id===id)||g.measurementWinner)throw Error("INVALID_MEASUREMENT");
 return {...g,measurementWinner:id,updatedAt:Math.max(Date.now(),g.updatedAt+1)};
}
export function validateAxe(g:AxeGame):AxeGame {
  if(!g||typeof g.id!=="string"||!g.id||!Number.isFinite(g.createdAt)||!Number.isFinite(g.updatedAt)||typeof g.bonus!=="boolean"||![5,10,15,20].includes(g.rounds)||!Array.isArray(g.players)||g.players.length<1||g.players.length>12||g.players.some(p=>!p||typeof p.id!=="string"||!p.id||typeof p.name!=="string"||!p.name.trim())||new Set(g.players.map(p=>p.id)).size!==g.players.length||!Array.isArray(g.throws)||(!g.variant&&(g.throws.length>g.rounds*g.players.length||g.throws.some((v,i)=>!axeAllowed(g,i).includes(v)))))throw Error("INVALID_AXE_GAME");
  if(!Array.isArray(g.teams))throw Error("INVALID_AXE_TEAMS");
  if(g.teams.length){
    const [a,b]=g.teams;
    if(g.teams.length!==2||!a||!b||a.id===b.id||!a.id||!b.id||!a.name||!b.name||!Array.isArray(a.playerIds)||!Array.isArray(b.playerIds)||a.playerIds.length<2||a.playerIds.length!==b.playerIds.length)throw Error("INVALID_AXE_TEAMS");
    const order=a.playerIds.flatMap((id,i)=>[id,b.playerIds[i]]);
    if(order.length!==g.players.length||order.some((id,i)=>id!==g.players[i]!.id))throw Error("INVALID_AXE_ORDER");
  }
  if(g.variant){
    if(!["watl","iatf"].includes(g.variant)||g.players.length!==2||g.teams.length||g.bonus||g.rounds!==(g.variant==="watl"?10:15)||!Array.isArray(g.details)||g.details.length!==g.throws.length||g.throws.length>400)throw Error("INVALID_VARIANT");
    for(let i=0;i<g.throws.length;i++){
      const d=g.details[i];if(!d||typeof d!=="object"||(d.drop!==undefined&&typeof d.drop!=="boolean")||(d.drop&&g.throws[i]!==0)||!axeAllowed(g,i,d.call).includes(g.throws[i]!)||officialWinner({...g,measurementWinner:undefined},i)!==null)throw Error("INVALID_VARIANT_THROW");
    }
    if(g.measurementWinner!==undefined&&(!axeMeasurementCandidates(g).some(p=>p.id===g.measurementWinner)))throw Error("INVALID_MEASUREMENT");
  }
  return g;
}
export function axeEdit(g:AxeGame,value?:number,detail:AxeDetail={}):AxeGame {
  validateAxe(g);
  if(g.variant){
    if(value===undefined){if(g.measurementWinner){const {measurementWinner,...rest}=g;return {...rest,updatedAt:Math.max(Date.now(),g.updatedAt+1)};}if(!g.throws.length)throw Error("NO_THROW");return {...g,updatedAt:Math.max(Date.now(),g.updatedAt+1),throws:g.throws.slice(0,-1),details:g.details!.slice(0,-1)};}
    if(officialWinner(g)!==null||g.throws.length>=400||!axeAllowed(g,g.throws.length,detail.call).includes(value)||detail.drop&&value!==0)throw Error("INVALID_THROW");
    return validateAxe({...g,updatedAt:Math.max(Date.now(),g.updatedAt+1),throws:[...g.throws,value],details:[...g.details!,detail]});
  }
  if(value!==undefined&&(g.throws.length===g.rounds*g.players.length||!axeAllowed(g).includes(value)))throw Error("INVALID_THROW");
  if(value===undefined&&!g.throws.length)throw Error("NO_THROW");
  return {...g,updatedAt:Math.max(Date.now(),g.updatedAt+1),throws:value===undefined?g.throws.slice(0,-1):[...g.throws,value]};
}
export function axeView(g:AxeGame){
  const winner=g.variant?officialWinner(g):null;
  const finished=g.variant?winner!==null:g.throws.length===g.rounds*g.players.length;
  const wins=g.variant==="iatf"?roundWins(g):[0,0];
  const players=g.players.map((p,i)=>{
    const all=g.throws.filter((_,k)=>k%g.players.length===i),throws=all.slice(0,g.rounds),score=sum(throws);
    let streak=0,bestStreak=0;for(const v of throws){streak=v>=(g.variant==="iatf"?5:6)?streak+1:0;bestStreak=Math.max(streak,bestStreak);}
    return {...p,throws,score,average:throws.length?score/throws.length:0,bulls:throws.filter(v=>v===(g.variant==="iatf"?5:6)).length,bonus:throws.filter(v=>g.variant==="iatf"?v===7:v>=7).length,misses:throws.filter(v=>v===0).length,bestStreak,...(g.variant?{roundWins:wins[i]??0,extraThrows:all.slice(g.rounds)}:{})};
  });
  const teams=g.teams.map(t=>({...t,score:players.filter(p=>t.playerIds.includes(p.id)).reduce((n,p)=>n+p.score,0)}));
  const ranked=[...(teams.length?teams:players)].sort((a,b)=>g.variant&&winner!==null?(a.id===g.players[winner]!.id?-1:b.id===g.players[winner]!.id?1:b.score-a.score):g.variant==="iatf"?(wins[g.players.findIndex(p=>p.id===b.id)]??0)-(wins[g.players.findIndex(p=>p.id===a.id)]??0)||b.score-a.score:b.score-a.score);
  const winners=g.variant?(winner===null?[]:[g.players[winner]!.id]):finished?ranked.filter(p=>p.score===ranked[0]!.score).map(p=>p.id):[];
  return {finished,active:finished?null:players[g.throws.length%players.length]!,round:Math.min(g.rounds,Math.floor(g.throws.length/g.players.length)+1),players,teams,ranked,winners,overtime:!!g.variant&&g.throws.length>=g.rounds*2,roundWins:wins};
}
export function axeRecord(g:AxeGame,final=false){
  const v=axeView(validateAxe(g));if(final&&!v.finished)throw Error("INCOMPLETE");
  const status=final?"finished" as const:"in_progress" as const;
  const winnerIds=final?(g.teams.length?g.teams.filter(t=>v.winners.includes(t.id)).flatMap(t=>t.playerIds):v.winners):[];
  const summary={...(g.variant?{variant:g.variant}:{}),sport:"axethrowing",mode:AXE_MODE,status,rounds:g.rounds,bonus:g.bonus,axeStats:v.players,teamScores:v.teams,winnerIds,scoreLine:v.ranked.map(p=>p.name+" "+p.score).join(" · ")};
  return {id:g.id,matchId:g.id,createdAt:g.createdAt,updatedAt:g.updatedAt,kind:AXE_MODE,mode:AXE_MODE,sport:"axethrowing",game:{sport:"axethrowing",mode:AXE_MODE},status,players:g.players,winnerId:winnerIds.length===1?winnerIds[0]:null,winnerIds,summary,payload:{kind:AXE_MODE,mode:AXE_MODE,sport:"axethrowing",state:g,summary},...(!final?{resume:{route:"axe_local_play",modeId:AXE_MODE,state:g,updatedAt:g.updatedAt}}:{})};
}
export function isAxeRecord(r:any){return [r?.kind,r?.mode,r?.game?.mode,r?.payload?.mode,r?.compact?.m,r?.summary?.mode].includes(AXE_MODE);}
export function restoreAxe(r:any):AxeGame{
  if(!isAxeRecord(r))throw Error("NOT_AXE");
  const g=validateAxe(r.status==="finished"?(r.payload?.state??r.payload?.stateSnapshot??r.stateSnapshot??r.compact?.d?.tp?.state??r.payload?.compact?.d?.tp?.state):(r.resume?.state??r.payload?.state??r.payload?.stateSnapshot??r.stateSnapshot??r.compact?.d?.tp?.state??r.payload?.compact?.d?.tp?.state));
  if(g.id!==r.id||(r.status==="finished"&&!axeView(g).finished))throw Error("INVALID_AXE_RECORD");return g;
}
