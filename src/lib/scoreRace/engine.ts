// Moteur partagé exclusivement par 170 et HAPPY MILLE.
// Le journal des volées est la source de vérité : annulation et reprise rejouent
// le même calcul, sans modifier les statistiques des autres modes.
export type RaceMode = "game_170" | "happy_mille";
export type RaceDart = { v: number; mult: 1 | 2 | 3 };
export type RaceSeriesMode = "BO" | "FT";
export type RaceFormat = { setsEnabled:boolean; legsMode:RaceSeriesMode; legsTarget:number; setsMode:RaceSeriesMode; setsTarget:number };
export const RACE_BO = [1,3,5,7,9,11,13,15];
export const RACE_FT = [1,2,3,4,5];
export function normalizeRaceFormat(value:unknown):RaceFormat {
  const v=(value||{}) as Partial<RaceFormat>;
  const legsMode=v.legsMode==="FT"?"FT":"BO", setsMode=v.setsMode==="FT"?"FT":"BO";
  return {setsEnabled:v.setsEnabled===true,legsMode,legsTarget:(legsMode==="BO"?RACE_BO:RACE_FT).includes(Number(v.legsTarget))?Number(v.legsTarget):1,
    setsMode,setsTarget:(setsMode==="BO"?RACE_BO:RACE_FT).includes(Number(v.setsTarget))?Number(v.setsTarget):1};
}
export function raceFormatLabel(value:unknown):string {
  const f=normalizeRaceFormat(value);
  return f.setsEnabled?f.setsMode+f.setsTarget+" SETS · "+f.legsMode+f.legsTarget+" LEGS":f.legsMode+f.legsTarget+" LEGS";
}
export type RaceRules = { rounds: number; objective: number; teamsEnabled?:boolean; requireWinner?:boolean; alternate?: boolean; expiryVisit?: number; format?: RaceFormat };
export type RaceVisit = { playerId: string; darts: RaceDart[]; score: number; scoreOnly?: boolean; legIndex?: number; setIndex?: number; roundIndex: number; visitIndex: number; at: number };
export type RaceState = { visits: RaceVisit[]; currentThrow: RaceDart[]; multiplier: 1 | 2 | 3 };
export type RacePlayer = { id: string; name: string; teamId?:string; isBot?: boolean; botLevel?: string; avatarDataUrl?: string | null; avatarUrl?: string | null; profileId?: string | null; isTemporary?: boolean; temporaryPlayerId?: string };
export function assignRaceTeams<T extends RacePlayer>(players:T[],enabled:boolean,pairing=0):(T & {teamId?:string})[]{
 const partner=[1,2,3][pairing]??1;
 return players.map((p,i)=>({...p,teamId:enabled&&players.length===4?(i===0||i===partner?"A":"B"):undefined}));
}
export function validRaceTeams(players:RacePlayer[],enabled?:boolean){
 return !enabled||players.length===4&&["A","B"].every(id=>players.filter(p=>p.teamId===id).length===2);
}
export function raceGroups(players:RacePlayer[],enabled?:boolean){
 if(!enabled)return players.map((_,i)=>[i]);
 return ["A","B"].map(id=>players.flatMap((p,i)=>p.teamId===id?[i]:[]));
}
export function raceTurnIndices(players:RacePlayer[],enabled?:boolean){
 if(!enabled||!validRaceTeams(players,true))return players.map((_,i)=>i);
 const groups=raceGroups(players,true).sort((a,b)=>a[0]!-b[0]!);
 return [groups[0]![0]!,groups[1]![0]!,groups[0]![1]!,groups[1]![1]!];
}
export const emptyRace = (): RaceState => ({ visits: [], currentThrow: [], multiplier: 1 });
export const validDart = (d: RaceDart) => !!d && Number.isInteger(d.v) && (d.v >= 0 && d.v <= 20 || d.v === 25) && [1,2,3].includes(d.mult) && (d.v !== 25 || d.mult !== 3) && (d.v !== 0 || d.mult === 1);
export const dartPoints = (d: RaceDart) => d.v * d.mult;
export const visitPoints = (darts: RaceDart[]) => darts.reduce((n,d) => n + dartPoints(d), 0);
export const dartLabel = (d?: RaceDart) => !d ? "—" : d.v === 0 ? "MISS" : d.v === 25 ? (d.mult === 2 ? "50" : "25") : ((["","S","D","T"] as const)[d.mult] + d.v);

const legalTotals = new Set<number>();
const beds = [0,25,50,...Array.from({length:20},(_,i)=>i+1).flatMap(n=>[n,n*2,n*3])];
for(const a of beds) for(const b of beds) for(const c of beds) legalTotals.add(a+b+c);
export const validRaceTotal = (n:number) => Number.isInteger(n) && legalTotals.has(n);

const newStats=(players:RacePlayer[])=>players.map(p=>({id:p.id,score:0,points:0,visits:0,darts:0,bestVisit:0,successes:0,lastVisit:0,singles:0,doubles:0,triples:0,bulls:0,dbulls:0,misses:0,positions:[0,0,0],scoreOnlyVisits:0}));
function addVisit(s:ReturnType<typeof newStats>[number],mode:RaceMode,v:RaceVisit,points:number){
  if(v.scoreOnly)s.scoreOnlyVisits++;
  s.visits++;s.darts+=3;s.points+=points;s.lastVisit=points;s.bestVisit=Math.max(s.bestVisit,points);
  if(points===170)s.successes++;
  s.score+=mode==="game_170"?Number(points===170):points;
  v.darts.forEach((d,j)=>{s.positions[j]!+=dartPoints(d);if(d.v===0)s.misses++;else if(d.v===25)d.mult===2?s.dbulls++:s.bulls++;else if(d.mult===3)s.triples++;else if(d.mult===2)s.doubles++;else s.singles++;});
}
function leaders(scores:number[],pool=scores.map((_,i)=>i)){
  if(!pool.length)return [];
  const best=Math.max(...pool.map(i=>scores[i]!));
  return pool.filter(i=>scores[i]===best);
}
// BO: stop when the lead is uncatchable, otherwise play up to N units.
// For a multiplayer tie at N, additional units decide. FT: reach the target.
function seriesWinner(wins:number[],played:number,mode:RaceSeriesMode,target:number):number|undefined {
  const top=leaders(wins);
  if(top.length!==1)return undefined;
  const i=top[0]!, maxOther=Math.max(0,...wins.filter((_,j)=>j!==i));
  return mode==="FT"?(wins[i]!>=target?i:undefined):
    (played>=target||wins[i]!>maxOther+Math.max(0,target-played)?i:undefined);
}
export function deriveRace(mode: RaceMode, rules: RaceRules, players: RacePlayer[], visits: RaceVisit[]) {
  const stats=newStats(players);
  let legStats=newStats(players);
  const format=normalizeRaceFormat(rules.format);
  const singleLeg=!format.setsEnabled&&format.legsTarget===1;
  const count=players.length, all=players.map((_,i)=>i);
  const teams=!!rules.teamsEnabled&&validRaceTeams(players,true), groups=raceGroups(players,teams), order=raceTurnIndices(players,teams);
  const side=(i:number)=>groups.find(g=>g.includes(i))||[i];
  const distinct=(indices:number[])=>groups.filter(g=>g.some(i=>indices.includes(i)));
  const sideLeaders=(scores:number[],pool=all)=>{const eligible=distinct(pool);return leaders(eligible.map(g=>scores[g[0]!]!)).flatMap(i=>eligible[i]!);};
  const sideSeriesWinner=(wins:number[],played:number,mode:RaceSeriesMode,target:number)=>{const i=seriesWinner(groups.map(g=>wins[g[0]!]!),played,mode,target);return i===undefined?undefined:groups[i]![0];};
  const legsWon=all.map(()=>0),setsWon=all.map(()=>0);
  let setLegsWon=all.map(()=>0),setLegsPlayed=0,setIndex=0,legIndex=0,legStart=0;
  let finished=false,consumed=0,forcedWinner:string|null=null,winners:string[]=[],reason:"objective"|"rounds"|"format"|"timer"|"timer_sudden_death"|undefined;
  let timed=false,clockTie=false,extraPool:number[]|null=null,extraTurn=0;
  const legResults:{setIndex:number;legIndex:number;legInSet:number;startVisit:number;endVisit:number;winnerIds:string[];scores:number[];perPlayer:ReturnType<typeof newStats>}[]=[];
  const setResults:{setIndex:number;winnerId:string;legsWon:number[]}[]=[];
  const legScores=()=>all.map(i=>side(i).reduce((n,j)=>n+legStats[j]!.score,0));
  const legTurn=()=>{if(!count)return 0;const offset=consumed-legStart;if(teams)return order[(offset%4)^(rules.alternate?legIndex%2:0)]!;return order[((rules.alternate?legIndex+Math.floor(offset/count):0)+offset%count)%count]!;};
  const turn=()=>extraPool?.length?extraPool[extraTurn%extraPool.length]!:legTurn();
  const finish=(indices:number[],why:typeof reason)=>{
    finished=true;reason=why;winners=indices.map(i=>players[i]!.id);forcedWinner=winners.length===1?winners[0]!:null;
  };
  const endLeg=(indices:number[],why:"objective"|"rounds"|"timer"|"timer_sudden_death")=>{
    legResults.push({setIndex,legIndex,legInSet:setLegsPlayed,startVisit:legStart,endVisit:consumed,winnerIds:indices.map(i=>players[i]!.id),scores:legScores(),perPlayer:legStats});
    if(distinct(indices).length===1)for(const i of indices){legsWon[i]!++;setLegsWon[i]!++;}
    if(timed){finish(indices,why);return;}
    if(singleLeg){finish(indices,why);return;}
    setLegsPlayed++;
    const legSeriesWinner=sideSeriesWinner(setLegsWon,setLegsPlayed,format.legsMode,format.legsTarget);
    if(legSeriesWinner!==undefined){
      if(!format.setsEnabled){finish(side(legSeriesWinner),"format");return;}
      for(const i of side(legSeriesWinner))setsWon[i]!++;
      setResults.push({setIndex,winnerId:players[legSeriesWinner]!.id,legsWon:[...setLegsWon]});
      const matchWinner=sideSeriesWinner(setsWon,setResults.length,format.setsMode,format.setsTarget);
      if(matchWinner!==undefined){finish(side(matchWinner),"format");return;}
      setIndex++;setLegsWon=all.map(()=>0);setLegsPlayed=0;
    }
    legIndex++;legStart=consumed;legStats=newStats(players);extraPool=null;extraTurn=0;
  };
  const expire=()=>{
    if(finished||timed||rules.expiryVisit!==consumed||!count)return;
    timed=true;
    // In a series, completed sets/legs take precedence over the current leg.
    let pool=all;
    if(format.setsEnabled)pool=sideLeaders(setsWon,pool);
    if(!singleLeg)pool=sideLeaders(setLegsWon,pool);
    pool=sideLeaders(legScores(),pool);
    if(distinct(pool).length===1){finish(pool,"timer");return;}
    clockTie=true;extraPool=order.filter(i=>pool.includes(i));extraTurn=0;
  };
  expire();
  for(const visit of visits){
    const i=turn();
    if(finished||!count||!visit||visit.playerId!==players[i]?.id||!Array.isArray(visit.darts)||
      (visit.scoreOnly?visit.darts.length!==0||!validRaceTotal(visit.score):visit.darts.length!==3||!visit.darts.every(validDart)))break;
    const points=visit.scoreOnly?visit.score:visitPoints(visit.darts);
    addVisit(stats[i]!,mode,visit,points);addVisit(legStats[i]!,mode,visit,points);
    consumed++;
    if(extraPool){
      extraTurn++;
      if(extraTurn===extraPool.length){
        const pool=sideLeaders(legScores(),extraPool);
        if(distinct(pool).length===1)endLeg(pool,timed?"timer_sudden_death":"rounds");
        else {extraPool=order.filter(i=>pool.includes(i));extraTurn=0;}
      }
    }else if(mode==="happy_mille"&&rules.objective>0&&legScores()[i]!>=rules.objective){
      endLeg(side(i),"objective");
    }else if(consumed-legStart>=rules.rounds*count){
      const pool=sideLeaders(legScores());
      if(distinct(pool).length===1||singleLeg&&!rules.requireWinner)endLeg(pool,"rounds");
      else {extraPool=order.filter(i=>pool.includes(i));extraTurn=0;}
    }
    expire();
  }
  const rankKey=(i:number)=>[Number(finished&&winners.includes(players[i]!.id)),format.setsEnabled?setsWon[i]!:0,singleLeg?0:setLegsWon[i]!,legScores()[i]!];
  const compare=(a:number,b:number)=>{const x=rankKey(a),y=rankKey(b);for(let j=0;j<x.length;j++)if(x[j]!==y[j])return y[j]!-x[j]!;return 0;};
  const ranking=stats.map((s,i)=>({...s,index:i,avg3:s.visits?s.points/s.visits:0,legsWon:legsWon[i]!,setsWon:setsWon[i]!,setLegsWon:setLegsWon[i]!}))
    .sort((a,b)=>compare(a.index,b.index)||a.index-b.index)
    .map((s,_,rows)=>({...s,rank:teams?1+groups.filter(g=>compare(g[0]!,s.index)<0).length:rows.findIndex(r=>compare(s.index,r.index)===0)+1}));
  const teamStandings=teams?groups.map(g=>({teamId:players[g[0]!]!.teamId!,playerIds:g.map(i=>players[i]!.id),score:legScores()[g[0]!]!,totalScore:g.reduce((n,i)=>n+stats[i]!.score,0),rank:ranking.find(r=>r.index===g[0])!.rank,legsWon:legsWon[g[0]!]!,setsWon:setsWon[g[0]!]!})):[];
  return {stats,legStats,teamStandings,teamScores:legScores(),draw:finished&&distinct(winners.map(id=>players.findIndex(p=>p.id===id))).length>1,ranking,finished,winners,consumed,playerIdx:turn(),prolongation:!!extraPool&&!finished,timed,clockTie,reason,
    roundIdx:count?Math.max(0,Math.min(rules.rounds-1,Math.floor((consumed-legStart)/count))):0,forcedWinner,format,legsWon,setsWon,setLegsWon,legIndex,legInSet:Math.max(0,setLegsPlayed-(finished&&legResults[legResults.length-1]?.legIndex===legIndex&&!singleLeg&&!timed?1:0)),setIndex,legResults,setResults,legStart};
}

export function commitRaceVisit(mode: RaceMode, rules: RaceRules, players: RacePlayer[], state: RaceState, darts: RaceDart[], at: number): RaceState {
  const result = deriveRace(mode,rules,players,state.visits);
  if (!players.length || result.finished || result.consumed !== state.visits.length || darts.length !== 3 || !darts.every(validDart)) return state;
  const i = result.playerIdx;
  return { visits:[...state.visits,{playerId:players[i]!.id,darts:darts.map(d=>({...d})),score:visitPoints(darts),legIndex:result.legIndex,setIndex:result.setIndex,roundIndex:result.roundIdx,visitIndex:result.stats[i]!.visits,at}],currentThrow:[],multiplier:1 };
}

export function commitRaceTotal(mode:RaceMode,rules:RaceRules,players:RacePlayer[],state:RaceState,score:number,at:number):RaceState {
  const r=deriveRace(mode,rules,players,state.visits);
  if(!players.length || r.finished || r.consumed!==state.visits.length || state.currentThrow.length || !validRaceTotal(score)) return state;
  const p=players[r.playerIdx]!;
  return {...emptyRace(),visits:[...state.visits,{playerId:p.id,darts:[],score,scoreOnly:true,legIndex:r.legIndex,setIndex:r.setIndex,roundIndex:r.roundIdx,visitIndex:r.stats[r.playerIdx]!.visits,at}]};
}

export function undoRace(state: RaceState, players: RacePlayer[]): RaceState {
  if (state.currentThrow.length) return {...state,currentThrow:state.currentThrow.slice(0,-1),multiplier:1};
  // Une correction humaine retire également les tours IA suivants, pour ne pas
  // reboucler instantanément sur le même BOT et empêcher l'annulation.
  let index = state.visits.length-1;
  while (index >= 0 && players.find(p=>p.id===state.visits[index]?.playerId)?.isBot) index--;
  if (index < 0) return state;
  return {...emptyRace(),visits:state.visits.slice(0,index),currentThrow:state.visits[index]!.darts.slice(0,2)};
}

export function botRaceDarts(mode: RaceMode, level: string, random = Math.random): RaceDart[] {
  const hard = /hard|strong|expert|pro|elite|legend|challenger/i.test(level);
  const easy = /easy|rookie|facile/i.test(level);
  if (mode === "game_170" && random() < (hard ? .22 : easy ? .04 : .11)) return [{v:20,mult:3},{v:20,mult:3},{v:25,mult:2}];
  return Array.from({length:3}, (): RaceDart => {
    const r = random();
    if (r < (easy ? .10 : .04)) return {v:0,mult:1};
    if (r < (hard ? .42 : easy ? .12 : .27)) return {v:20,mult:3};
    if (r < .65) return {v:20,mult:1};
    return {v:1+Math.floor(random()*20),mult:1};
  });
}
