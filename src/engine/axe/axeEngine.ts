export const AXE_MODE = "axe_throwing_local";
export type AxePlayer = {id:string;name:string};
export type AxeTeam = {id:string;name:string;playerIds:string[]};
export type AxeGame = {id:string;createdAt:number;updatedAt:number;players:AxePlayer[];teams:AxeTeam[];rounds:number;bonus:boolean;throws:number[]};
export function newAxeGame(players:AxePlayer[],rounds=10,bonus=false,teams:AxeTeam[]=[],id="axe-"+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2))):AxeGame {
  return validateAxe({id,createdAt:Date.now(),updatedAt:Date.now(),players,teams,rounds,bonus,throws:[]});
}
export function axeAllowed(g:AxeGame,index=g.throws.length){return g.bonus&&Math.floor(index/g.players.length)>=g.rounds-2?[0,1,2,3,4,5,6,8]:[0,1,2,3,4,5,6];}
export function validateAxe(g:AxeGame):AxeGame {
  if(!g||typeof g.id!=="string"||!g.id||!Number.isFinite(g.createdAt)||!Number.isFinite(g.updatedAt)||typeof g.bonus!=="boolean"||![5,10,15,20].includes(g.rounds)||!Array.isArray(g.players)||g.players.length<1||g.players.length>12||g.players.some(p=>!p||typeof p.id!=="string"||!p.id||typeof p.name!=="string"||!p.name.trim())||new Set(g.players.map(p=>p.id)).size!==g.players.length||!Array.isArray(g.throws)||g.throws.length>g.rounds*g.players.length||g.throws.some((v,i)=>!axeAllowed(g,i).includes(v)))throw Error("INVALID_AXE_GAME");
  if(!Array.isArray(g.teams))throw Error("INVALID_AXE_TEAMS");
  if(g.teams.length){
    const [a,b]=g.teams;
    if(g.teams.length!==2||!a||!b||a.id===b.id||!a.id||!b.id||!a.name||!b.name||!Array.isArray(a.playerIds)||!Array.isArray(b.playerIds)||a.playerIds.length<2||a.playerIds.length!==b.playerIds.length)throw Error("INVALID_AXE_TEAMS");
    const order=a.playerIds.flatMap((id,i)=>[id,b.playerIds[i]]);
    if(order.length!==g.players.length||order.some((id,i)=>id!==g.players[i]!.id))throw Error("INVALID_AXE_ORDER");
  }
  return g;
}
export function axeEdit(g:AxeGame,value?:number):AxeGame {
  validateAxe(g);
  if(value!==undefined&&(g.throws.length===g.rounds*g.players.length||!axeAllowed(g).includes(value)))throw Error("INVALID_THROW");
  if(value===undefined&&!g.throws.length)throw Error("NO_THROW");
  return {...g,updatedAt:Math.max(Date.now(),g.updatedAt+1),throws:value===undefined?g.throws.slice(0,-1):[...g.throws,value]};
}
export function axeView(g:AxeGame){
  const finished=g.throws.length===g.rounds*g.players.length;
  const players=g.players.map((p,i)=>{
    const throws=g.throws.filter((_,k)=>k%g.players.length===i),score=throws.reduce((n,v)=>n+v,0);
    let streak=0,bestStreak=0;for(const v of throws){streak=v>=6?streak+1:0;bestStreak=Math.max(streak,bestStreak);}
    return {...p,throws,score,average:throws.length?score/throws.length:0,bulls:throws.filter(v=>v===6).length,bonus:throws.filter(v=>v===8).length,misses:throws.filter(v=>v===0).length,bestStreak};
  });
  const teams=g.teams.map(t=>({...t,score:players.filter(p=>t.playerIds.includes(p.id)).reduce((n,p)=>n+p.score,0)}));
  const ranked=[...(teams.length?teams:players)].sort((a,b)=>b.score-a.score);
  const winners=finished?ranked.filter(p=>p.score===ranked[0]!.score).map(p=>p.id):[];
  return {finished,active:finished?null:players[g.throws.length%players.length]!,round:Math.min(g.rounds,Math.floor(g.throws.length/g.players.length)+1),players,teams,ranked,winners};
}
export function axeRecord(g:AxeGame,final=false){
  const v=axeView(validateAxe(g));if(final&&!v.finished)throw Error("INCOMPLETE");
  const status=final?"finished" as const:"in_progress" as const;
  const winnerIds=final?(g.teams.length?g.teams.filter(t=>v.winners.includes(t.id)).flatMap(t=>t.playerIds):v.winners):[];
  const summary={sport:"axethrowing",mode:AXE_MODE,status,rounds:g.rounds,bonus:g.bonus,axeStats:v.players,teamScores:v.teams,winnerIds,scoreLine:v.ranked.map(p=>p.name+" "+p.score).join(" · ")};
  return {id:g.id,matchId:g.id,createdAt:g.createdAt,updatedAt:g.updatedAt,kind:AXE_MODE,mode:AXE_MODE,sport:"axethrowing",game:{sport:"axethrowing",mode:AXE_MODE},status,players:g.players,winnerId:winnerIds.length===1?winnerIds[0]:null,winnerIds,summary,payload:{kind:AXE_MODE,mode:AXE_MODE,sport:"axethrowing",state:g,summary},...(!final?{resume:{route:"axe_local_play",modeId:AXE_MODE,state:g,updatedAt:g.updatedAt}}:{})};
}
export function isAxeRecord(r:any){return [r?.kind,r?.mode,r?.game?.mode,r?.payload?.mode,r?.compact?.m,r?.summary?.mode].includes(AXE_MODE);}
export function restoreAxe(r:any):AxeGame{
  if(!isAxeRecord(r))throw Error("NOT_AXE");
  const g=validateAxe(r.status==="finished"?(r.payload?.state??r.payload?.stateSnapshot??r.stateSnapshot??r.compact?.d?.tp?.state??r.payload?.compact?.d?.tp?.state):(r.resume?.state??r.payload?.state??r.payload?.stateSnapshot??r.stateSnapshot??r.compact?.d?.tp?.state??r.payload?.compact?.d?.tp?.state));
  if(g.id!==r.id||(r.status==="finished"&&!axeView(g).finished))throw Error("INVALID_AXE_RECORD");return g;
}
