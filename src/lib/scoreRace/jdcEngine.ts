import { jdcVisitScore, jdcObjectiveForDart, jdcTeamStandings, JDC_TOTAL_VISITS, type JdcFormat } from "./jdc.ts";
// Moteur de compétition JDC isolé du moteur 170 / Happy Mille (V62).
// Le journal des volées est la source de vérité : annulation et reprise rejouent
// le même calcul, sans modifier les statistiques des autres modes.
export type RaceMode = "game_170" | "happy_mille" | "jdc";
export type RaceDart = { v: number; mult: 1 | 2 | 3 };
export type RaceRules = { rounds: number; objective: number; alternate?: boolean; expiryVisit?: number; format?: JdcFormat };
export type RaceVisit = { playerId: string; darts: RaceDart[]; score: number; scoreOnly?: boolean; roundIndex: number; visitIndex: number; at: number };
export type RaceState = { visits: RaceVisit[]; currentThrow: RaceDart[]; multiplier: 1 | 2 | 3 };
export type RacePlayer = { id: string; name: string; isBot?: boolean; botLevel?: string; avatarDataUrl?: string | null; avatarUrl?: string | null; profileId?: string | null; isTemporary?: boolean; temporaryPlayerId?: string; teamId?: "A"|"B" };
export const emptyRace = (): RaceState => ({ visits: [], currentThrow: [], multiplier: 1 });
export const validDart = (d: RaceDart) => !!d && Number.isInteger(d.v) && (d.v >= 0 && d.v <= 20 || d.v === 25) && [1,2,3].includes(d.mult) && (d.v !== 25 || d.mult !== 3) && (d.v !== 0 || d.mult === 1);
export const dartPoints = (d: RaceDart) => d.v * d.mult;
export const visitPoints = (darts: RaceDart[]) => darts.reduce((n,d) => n + dartPoints(d), 0);
export const dartLabel = (d?: RaceDart) => !d ? "—" : d.v === 0 ? "MISS" : d.v === 25 ? (d.mult === 2 ? "50" : "25") : ((["","S","D","T"] as const)[d.mult] + d.v);

const legalTotals = new Set<number>();
const beds = [0,25,50,...Array.from({length:20},(_,i)=>i+1).flatMap(n=>[n,n*2,n*3])];
for(const a of beds) for(const b of beds) for(const c of beds) legalTotals.add(a+b+c);
export const validRaceTotal = (n:number) => Number.isInteger(n) && legalTotals.has(n);

export function deriveRace(mode: RaceMode, rules: RaceRules, players: RacePlayer[], visits: RaceVisit[]) {
  const stats = players.map(p => ({ id:p.id, score:0, points:0, visits:0, darts:0, bestVisit:0, successes:0, lastVisit:0, singles:0,doubles:0,triples:0,bulls:0,dbulls:0,misses:0, positions:[0,0,0], scoreOnlyVisits:0, jdcPhaseScores:[0,0,0], jdcShanghaiCount:0, jdcDoubleHits:0, jdcBullHits:0, jdcHits:0 }));
  let finished = false, consumed = 0, forcedWinner: string | null = null;
  let tied: number[] = []; let expiryApplied = false; let extra = 0;
  const expire = () => { if(mode==="jdc" || finished || expiryApplied || rules.expiryVisit !== consumed || !stats.length) return; expiryApplied=true; const best=Math.max(...stats.map(s=>s.score)); tied=stats.map((s,i)=>s.score===best?i:-1).filter(i=>i>=0); if(tied.length===1){finished=true;forcedWinner=stats[tied[0]!]!.id;} };
  const count = players.length;
  const turn = (n: number) => expiryApplied && tied.length>1 ? tied[extra%tied.length]! : count ? ((rules.alternate ? Math.floor(n/count) : 0) + n%count)%count : 0;
  expire();
  for (const visit of visits) {
    if (finished || !count || !visit || visit.playerId !== players[turn(consumed)]?.id || !Array.isArray(visit.darts) || (visit.scoreOnly ? mode==="jdc" || visit.darts.length !== 0 || !validRaceTotal(visit.score) : visit.darts.length !== 3 || !visit.darts.every(validDart))) break;
    const i = turn(consumed), s = stats[i]!, points = visit.scoreOnly ? visit.score : visitPoints(visit.darts);
    const jdc=mode==="jdc"?jdcVisitScore(visit.darts,s.visits):null;
    if(jdc){s.jdcPhaseScores[jdc.phase-1]=(s.jdcPhaseScores[jdc.phase-1]||0)+jdc.score;s.jdcShanghaiCount+=jdc.shanghai;s.jdcDoubleHits+=jdc.doubles;s.jdcBullHits+=jdc.bulls;s.jdcHits+=jdc.hits;}
    if(visit.scoreOnly) s.scoreOnlyVisits++;
    s.visits++; s.darts += 3; s.points += points; s.lastVisit = jdc?.score??points;
    s.bestVisit = Math.max(s.bestVisit, jdc?.score??points);
    if (points === 170) s.successes++;
    s.score += jdc?jdc.score:mode === "game_170" ? Number(points === 170) : points;
    visit.darts.forEach((d,j) => {
      s.positions[j] = (s.positions[j] || 0) + dartPoints(d);
      if (d.v === 0) s.misses++;
      else if (d.v === 25) d.mult === 2 ? s.dbulls++ : s.bulls++;
      else if (d.mult === 3) s.triples++;
      else if (d.mult === 2) s.doubles++;
      else s.singles++;
    });
    consumed++;
    if(expiryApplied && tied.length>1){ extra++; if(extra%tied.length===0){const best=Math.max(...tied.map(i=>stats[i]!.score)); tied=tied.filter(i=>stats[i]!.score===best); extra=0; if(tied.length===1){finished=true;forcedWinner=stats[tied[0]!]!.id;}} } else if (mode === "happy_mille" && rules.objective > 0 && s.score >= rules.objective) {
      finished = true; forcedWinner = s.id;
    } else if (consumed >= (mode==="jdc"?JDC_TOTAL_VISITS:rules.rounds) * count) finished = true;
    expire();
  }
  const ranking = stats.map((s,i) => ({...s, index:i, avg3:s.visits ? s.points/s.visits : 0}))
    .sort((a,b) => b.score-a.score || a.index-b.index)
    .map((s, _i, rows) => ({...s, rank:rows.findIndex(r=>r.score===s.score)+1}));
  const teamStandings=mode==="jdc"&&rules.format==="teams"?jdcTeamStandings(players,stats):[];
  const winnerTeams=finished?teamStandings.filter(t=>t.rank===1):[];
  const winners = !finished ? [] : winnerTeams.length?winnerTeams.flatMap(t=>t.playerIds):forcedWinner ? [forcedWinner] : ranking.filter(s=>s.rank===1).map(s=>s.id);
  const draw=finished&&(teamStandings.length?winnerTeams.length>1:winners.length>1);
  return { stats, ranking, finished, winners, teamStandings, winnerTeams, draw, consumed, playerIdx:turn(consumed), prolongation:expiryApplied && !finished, timed:expiryApplied, roundIdx:count ? Math.min(rules.rounds-1,Math.floor(consumed/count)) : 0, forcedWinner };
}

export function commitRaceVisit(mode: RaceMode, rules: RaceRules, players: RacePlayer[], state: RaceState, darts: RaceDart[], at: number): RaceState {
  const result = deriveRace(mode,rules,players,state.visits);
  if (!players.length || result.finished || result.consumed !== state.visits.length || darts.length !== 3 || !darts.every(validDart)) return state;
  const i = result.playerIdx;
  return { visits:[...state.visits,{playerId:players[i]!.id,darts:darts.map(d=>({...d})),score:mode==="jdc"?jdcVisitScore(darts,result.stats[i]!.visits).score:visitPoints(darts),roundIndex:result.roundIdx,visitIndex:result.stats[i]!.visits,at}],currentThrow:[],multiplier:1 };
}

export function commitRaceTotal(mode:RaceMode,rules:RaceRules,players:RacePlayer[],state:RaceState,score:number,at:number):RaceState {
  const r=deriveRace(mode,rules,players,state.visits);
  if(mode==="jdc" || !players.length || r.finished || r.consumed!==state.visits.length || state.currentThrow.length || !validRaceTotal(score)) return state;
  const p=players[r.playerIdx]!;
  return {...emptyRace(),visits:[...state.visits,{playerId:p.id,darts:[],score,scoreOnly:true,roundIndex:r.roundIdx,visitIndex:r.stats[r.playerIdx]!.visits,at}]};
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

export function botRaceDarts(mode: RaceMode, level: string, random = Math.random, visitIndex=0): RaceDart[] {
  const hard = /hard|strong|expert|pro|elite|legend|challenger/i.test(level);
  const easy = /easy|rookie|facile/i.test(level);
  if(mode==="jdc")return Array.from({length:3},(_,i):RaceDart=>{
    const goal=jdcObjectiveForDart(visitIndex*3+i);
    if(random()<(hard?.78:easy?.35:.56)){
      if(goal.hit==="bull")return {v:25,mult:2};
      return {v:goal.sector,mult:goal.hit==="double"?2:random()<.25?3:random()<.35?2:1};
    }
    return {v:0,mult:1};
  });
  if (mode === "game_170" && random() < (hard ? .22 : easy ? .04 : .11)) return [{v:20,mult:3},{v:20,mult:3},{v:25,mult:2}];
  return Array.from({length:3}, (): RaceDart => {
    const r = random();
    if (r < (easy ? .10 : .04)) return {v:0,mult:1};
    if (r < (hard ? .42 : easy ? .12 : .27)) return {v:20,mult:3};
    if (r < .65) return {v:20,mult:1};
    return {v:1+Math.floor(random()*20),mult:1};
  });
}
