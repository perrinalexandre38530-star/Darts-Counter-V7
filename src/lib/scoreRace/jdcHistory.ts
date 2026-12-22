import { decodeCompactMatch } from "../matchCompactCodec";
import { normalizeDart } from "../dartsTelemetry";
import { JDC_TOTAL_VISITS, jdcVisitScore, jdcTeamsValid, jdcTeamStandings } from "./jdc";
import { validDart, dartPoints, type RaceDart, type RacePlayer, type RaceVisit } from "./jdcEngine";

export const JDC_PHASE_MAX = [1050, 1100, 1230] as const;
export type JdcFormatFilter = "all" | "duel" | "multi" | "teams";
const num = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const id = (v: unknown) => v == null ? "" : String(v);
const list = (v: any): any[] => Array.isArray(v) ? v : [];
const firstList = (...values: any[]): any[] => values.find(v => Array.isArray(v) && v.length) || [];
const obj = (v: any) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const rowList = (v: any): any[] => Array.isArray(v) ? v : Object.entries(obj(v)).map(([key, row]) => ({id:key,...obj(row)}));

export function isJdcRecord(rec: any) {
  return String(rec?.kind || rec?.mode || rec?.decoded?.mode || rec?.payload?.mode || rec?.compact?.m || rec?.payload?.compact?.m || rec?.m || "").toLowerCase() === "jdc";
}

function asDart(raw: any): RaceDart | null {
  if (raw && typeof raw === "object" && ("v" in raw || "mult" in raw)) return validDart(raw) ? {v:raw.v,mult:raw.mult} : null;
  const d = normalizeDart(raw);
  if (!d) return null;
  const dart = {v:d.value,mult:d.bed==="MISS"?1:d.multiplier} as RaceDart;
  return validDart(dart) ? dart : null;
}

function readVisits(source: any[], players: RacePlayer[]): RaceVisit[] {
  const validIds = new Set(players.map(p=>p.id));
  const seen = new Set<string>();
  return source.flatMap((v:any) => {
    const playerId=id(v?.playerId), visitIndex=v?.visitIndex;
    if(!validIds.has(playerId)||!Number.isInteger(visitIndex)||visitIndex<0||visitIndex>=JDC_TOTAL_VISITS||v.scoreOnly||v.meta?.scoreOnly) return [];
    const key=playerId+":"+visitIndex;
    const darts=list(v.darts).map(asDart);
    if(seen.has(key)||darts.length!==3||darts.some(d=>d===null)) return [];
    seen.add(key);
    const exact=darts as RaceDart[];
    return [{playerId,visitIndex,roundIndex:visitIndex,darts:exact,score:jdcVisitScore(exact,visitIndex).score,at:num(v.at)??num(v.endedAt)??num(v.startedAt)??0}];
  });
}

export function readJdcMatch(rec: any) {
  const decoded = {...obj(decodeCompactMatch(rec?.compact ?? rec?.payload?.compact ?? (rec?.__compact==="match.v1"?rec:null))),...obj(rec?.decoded)};
  const payload = obj(rec?.payload), summary = {...obj(decoded.summary),...obj(payload.summary),...obj(rec?.summary)};
  const config = {...obj(decoded.config),...obj(payload.config),...obj(rec?.config),...obj(rec?.game)};
  const isFinished=String(rec?.status||summary.status||decoded.status)==="finished";
  const liveSnapshot=rec?.resume?.state||rec?.resume?.livePayload?.stateSnapshot;
  const savedSnapshot=payload.stateSnapshot||rec?.stateSnapshot||decoded.stateSnapshot;
  const snapshot=isFinished?(savedSnapshot||liveSnapshot):(liveSnapshot||savedSnapshot);
  const sourcePlayers = firstList(rec?.players,payload.players,snapshot?.players,decoded.players,config.players);
  const players: RacePlayer[] = sourcePlayers.filter((p:any)=>id(p?.id || p?.playerId)).map((p:any)=> {
    const pid=id(p.id||p.playerId);
    const meta=list(snapshot?.players).find(s=>id(s.id)===pid)||list(config.players).find(s=>id(s.id)===pid)||{};
    return {...meta,...p,id:pid,name:String(p.name||meta.name||"Joueur")};
  });
  const rawRows = [summary.perPlayer, payload.summary?.perPlayer, decoded.summary?.perPlayer].flatMap(rowList);
  // Snapshot is authoritative. Fall back to the richest available exact journal,
  // never derive a dart bed from raw aggregate points.
  const journals=[snapshot?.raceState?.visits,payload.visitHistory,decoded.visits,rec?.visits,summary.visits,rec?.visitHistory].filter(Array.isArray);
  const visits=Array.isArray(snapshot?.raceState?.visits)&&(!isFinished||!!savedSnapshot)?readVisits(snapshot.raceState.visits,players):journals.map(j=>readVisits(j,players)).reduce((a:RaceVisit[],b:RaceVisit[])=>b.length>a.length?b:a,[]);
  const items=players.map((profile,i)=>{
    const matching=rawRows.filter(r=>[r.id,r.playerId,r.profileId].some(v=>id(v)===profile.id));
    const row=Object.assign({},...matching.reverse());
    const own=visits.filter(v=>v.playerId===profile.id).sort((a,b)=>a.visitIndex-b.visitIndex);
    const complete=own.length===JDC_TOTAL_VISITS;
    const calculated=own.map(v=>jdcVisitScore(v.darts,v.visitIndex));
    const sum=(k:"score"|"hits"|"doubles"|"bulls"|"shanghai")=>calculated.reduce((n,r)=>n+r[k],0);
    const known=(value:any,exact:number)=>complete?exact:num(value);
    const phaseScores=JDC_PHASE_MAX.map((_,p)=>known(row.jdcPhaseScores?.[p],calculated.filter(v=>v.phase===p+1).reduce((n,v)=>n+v.score,0)));
    const score=known(row.score??summary.scores?.[i]??payload.scores?.[i]??snapshot?.scores?.[i],sum("score"));
    const darts=known(row.darts??row.dartsThrown,57), count=known(row.visits,19);
    return {profile,id:profile.id,name:profile.name,score,phaseScores,darts,visits:count,
      hits:known(row.jdcHits,sum("hits")),shanghai:known(row.jdcShanghaiCount,sum("shanghai")),
      doubles:known(row.jdcDoubleHits,sum("doubles")),bull:known(row.jdcBullHits,sum("bulls")),
      bestVisit:known(row.bestVisit,Math.max(0,...calculated.map(v=>v.score))),
      rawPoints:known(row.totalScore??row.points,own.reduce((n,v)=>n+v.darts.reduce((a,d)=>a+dartPoints(d),0),0)),
      exactVisits:own, complete};
  });
  let teams=firstList(summary.teamStandings,decoded.summary?.teamStandings).map((t:any)=>({id:id(t.id),name:String(t.name||"Équipe "+t.id),score:num(t.score),rank:num(t.rank),playerIds:list(t.playerIds).map(id)}));
  const format: Exclude<JdcFormatFilter,"all"> = config.format==="teams"||teams.length>0||jdcTeamsValid(players)?"teams":config.format==="multi"||players.length>2?"multi":"duel";
  if(format==="teams"&&jdcTeamsValid(players)&&items.every(p=>p.score!==null)){
    teams=jdcTeamStandings(players,items.map(p=>({id:p.id,score:p.score!})));
  }
  let winnerIds=firstList(summary.winnerIds,payload.result?.winnerIds,decoded.summary?.winnerIds).map(id);
  if(!winnerIds.length&&id(rec?.winnerId||summary.winnerId||decoded.winnerId)) winnerIds.push(id(rec?.winnerId||summary.winnerId||decoded.winnerId));
  let winnerTeamIds=firstList(summary.winnerTeamIds,payload.result?.winnerTeamIds,decoded.summary?.winnerTeamIds).map(id);
  const finished=String(rec?.status||summary.status||decoded.status)==="finished";
  // Rebuild final winners from complete scores, including records whose player IDs were reconciled by StatsHub.
  if(finished&&format!=="teams"&&items.length>=2&&items.every(p=>p.score!==null)){
    const high=Math.max(...items.map(p=>p.score!));winnerIds=items.filter(p=>p.score===high).map(p=>p.id);
  }
  if(finished&&format==="teams"&&teams.length===2&&teams.every((t:any)=>t.score!==null)){
    const high=Math.max(...teams.map((t:any)=>t.score));winnerTeamIds=teams.filter((t:any)=>t.score===high).map((t:any)=>t.id);
    winnerIds=items.filter(p=>teams.some((t:any)=>winnerTeamIds.includes(t.id)&&(t.id===p.profile.teamId||t.playerIds.includes(p.id)))).map(p=>p.id);
  }
  const draw=finished&&(format==="teams"&&winnerTeamIds.length?winnerTeamIds.length>1:format!=="teams"&&winnerIds.length?winnerIds.length>1:summary.draw===true||payload.result?.draw===true);
  const quick=[rec,payload,summary,config,decoded].some(x=>x?.quickParty===true||x?.partyMode==="quick"||x?.profileStatsDeferred===true);
  const matchId=id(rec?.matchId||rec?.id||decoded.id);
  return {rec,id:matchId,players,items,visits,teams,format,winnerIds,winnerTeamIds,finished,draw,quick,date:num(rec?.createdAt??decoded.createdAt)??0,updated:num(rec?.updatedAt??decoded.updatedAt)??0};
}

export type JdcPlayerMatch = ReturnType<typeof readJdcMatch>["items"][number];
export type JdcMatch = ReturnType<typeof readJdcMatch>;
export function jdcOutcome(match: JdcMatch, person: JdcPlayerMatch) {
  if(!match.finished) return "unknown";
  const team=match.teams.find((t:any)=>t.playerIds.includes(person.id)||t.id===person.profile.teamId);
  const teamId=team?.id||person.profile.teamId;
  const byTeam=match.format==="teams"&&!!teamId&&match.winnerTeamIds.length>0;
  const won=byTeam ? match.winnerTeamIds.includes(teamId!) : match.winnerIds.includes(person.id);
  const known=byTeam?match.winnerTeamIds.length:match.winnerIds.length;
  return won ? (match.draw?"draw":"win") : known?"loss":"unknown";
}

export function jdcProfileMatches(records: any[], playerId: string) {
  const unique=new Map<string,{match:JdcMatch;person:JdcPlayerMatch}>();
  for(const rec of records) {
    if(!isJdcRecord(rec))continue;
    const match=readJdcMatch(rec);
    if(!match.id||!match.finished||match.quick)continue;
    const person=match.items.find(p=>p.id===playerId||p.profile.profileId===playerId);
    if(!person||person.profile.isBot||person.profile.isTemporary)continue;
    const prev=unique.get(match.id);
    if(!prev||match.updated>prev.match.updated||(match.updated===prev.match.updated&&person.exactVisits.length>prev.person.exactVisits.length))unique.set(match.id,{match,person});
  }
  return [...unique.values()].sort((a,b)=>b.match.date-a.match.date);
}

export function jdcProfileTotals(entries: ReturnType<typeof jdcProfileMatches>) {
  const people=entries.map(e=>e.person);
  const known=(get:(p:JdcPlayerMatch)=>number|null)=>people.map(get).filter((v):v is number=>v!==null);
  const total=(get:(p:JdcPlayerMatch)=>number|null)=>{const a=known(get);return a.length?a.reduce((n,v)=>n+v,0):null;};
  const best=(get:(p:JdcPlayerMatch)=>number|null)=>{const a=known(get);return a.length?Math.max(...a):null;};
  const scores=known(p=>p.score);
  const ratio=(get:(p:JdcPlayerMatch)=>number|null, opportunities:number)=>{
    const a=people.filter(p=>p.visits===19&&get(p)!==null);
    return a.length ? 100*a.reduce((n,p)=>n+(get(p)??0),0)/(a.length*opportunities):null;
  };
  return {
    matches:entries.length,wins:entries.filter(e=>jdcOutcome(e.match,e.person)==="win").length,
    draws:entries.filter(e=>jdcOutcome(e.match,e.person)==="draw").length,
    knownOutcomes:entries.filter(e=>jdcOutcome(e.match,e.person)!=="unknown").length,
    scoreCount:scores.length,mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,
    record:best(p=>p.score),bestVisit:best(p=>p.bestVisit),totalScore:total(p=>p.score),
    phaseBest:JDC_PHASE_MAX.map((_,i)=>best(p=>p.phaseScores[i]??null)),
    phaseMean:JDC_PHASE_MAX.map((_,i)=>{const a=known(p=>p.phaseScores[i]??null);return a.length?a.reduce((n,v)=>n+v,0)/a.length:null;}),
    shanghai:total(p=>p.shanghai),doubles:total(p=>p.doubles),bull:total(p=>p.bull),
    hitRate:ratio(p=>p.hits,57),doubleRate:ratio(p=>p.doubles,20),bullRate:ratio(p=>p.bull,1),shanghaiRate:ratio(p=>p.shanghai,12)
  };
}
