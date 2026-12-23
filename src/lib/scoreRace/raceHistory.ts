import {decodeCompactMatch} from "../matchCompactCodec";
import {normalizeDart} from "../dartsTelemetry";
import {deriveRace,normalizeRaceFormat,validDart,validRaceTotal,visitPoints,validRaceTeams,type RaceMode,type RaceDart,type RacePlayer} from "./engine";
import {deriveCheckout,checkoutOptions} from "./checkout170";

export type RaceVariant="exact"|"checkout"|"happy";
export type RaceProfileFormat="duel"|"multi"|"teams";
export type RaceOutcome="win"|"draw"|"loss"|"unknown";
const obj=(x:any):Record<string,any>=>x&&typeof x==="object"&&!Array.isArray(x)?x:{};
const arr=(x:any):any[]=>Array.isArray(x)?x:[];
const firstList=(...x:any[]):any[]=>x.find(v=>Array.isArray(v)&&v.length)||[];
const id=(x:any)=>x==null?"":String(x).trim();
const num=(x:any):number|null=>typeof x==="number"&&Number.isFinite(x)&&x>=0?x:null;
const integer=(x:any):number|null=>Number.isInteger(x)&&x>=0?x:null;
const ids=(x:any)=>[id(x?.id),id(x?.playerId),id(x?.profileId)].filter(Boolean);
const rows=(x:any)=>Array.isArray(x)?x:Object.entries(obj(x)).map(([key,v])=>({id:key,...obj(v)}));
const tag=(x:any)=>id(x).toLowerCase().replace(/[^a-z0-9]/g,"");
const raceMode=(x:any):RaceMode|null=>["game170","v170","170"].includes(tag(x))?"game_170":tag(x)==="happymille"?"happy_mille":null;
const fields=["singles","doubles","triples","bulls","dbulls","misses"] as const;
type Hit=typeof fields[number];
function asDart(x:any):RaceDart|null{
 if(x&&typeof x==="object"&&("v" in x||"mult" in x))return validDart(x)?{v:x.v,mult:x.mult}:null;
 // Only explicitly identified canonical hits; don't decompose a numeric aggregate.
 if(typeof x!=="string"&&(!x||typeof x!=="object"||!(x.bed||x.label)))return null;
 const d=normalizeDart(x);
 if(!d)return null;
 const hit={v:d.value,mult:d.bed==="MISS"?1:d.multiplier} as RaceDart;
 return validDart(hit)?hit:null;
}
function exactVisits(journal:any[],aliases:Set<string>,checkout:boolean){
 const found=new Map<number,{index:number;darts:RaceDart[];score:number;scoreOnly:boolean}>();
 for(const v of journal){
  if(!aliases.has(id(v?.playerId)))continue;
  const index=integer(v.visitIndex);
  if(index===null)continue;
  const scoreOnly=v.scoreOnly===true||v.meta?.scoreOnly===true;
  const ds=arr(v.darts).map(asDart);
  if(scoreOnly?(checkout||ds.length!==0||!validRaceTotal(v.score)):(!ds.length||ds.length>3||!checkout&&ds.length!==3||ds.some(d=>d===null)))continue;
  const darts=ds as RaceDart[];
  const item={index,darts,score:scoreOnly?v.score:visitPoints(darts),scoreOnly};
  const prior=found.get(index);
  if(prior&&JSON.stringify(prior)!==JSON.stringify(item))return [];
  found.set(index,item);
 }
 return [...found.values()].sort((a,b)=>a.index-b.index);
}
// Snapshot replay is used only when the exact, complete journal agrees with the game configuration.
function replay(mode:RaceMode,variant:RaceVariant,snapshot:any,config:any,summary:any){
 const players:RacePlayer[]=arr(snapshot?.players);
 const visits=snapshot?.raceState?.visits;
 if(!Array.isArray(visits)||players.length<2||players.length>4||new Set(players.map(p=>id(p?.id))).size!==players.length||players.some(p=>!id(p?.id))||raceMode(snapshot?.mode)!==mode)return null;
 const teams=config.teamsEnabled===true||summary.teamsEnabled===true||config.checkout170?.teamsEnabled===true;
 if(!validRaceTeams(players,teams))return null;
 if(variant==="checkout"){
  if(snapshot.variant170!=="checkout"||!Number.isInteger((config.checkout170||summary.checkout170)?.target))return null;
  const rule=checkoutOptions({...summary.checkout170,...config.checkout170,teamsEnabled:teams});
  const result=deriveCheckout(players,rule,visits);
  if(!result.finished||result.consumed!==visits.length)return null;
  return {players,stats:result.stats,winners:result.winnerIds,draw:false,teams,legs:[] as any[],sets:[] as any[],teamStandings:result.teamStandings,ranking:result.ranking.map(r=>({playerId:r.id,rank:r.rank,score:r.closed,remaining:r.remaining})),format:undefined,legsWon:undefined,setsWon:undefined,checkout:true};
 }
 if(!Number.isInteger(config.rounds)||config.rounds<=0||!Number.isFinite(config.objective))return null;
 const rule={rounds:config.rounds,objective:mode==="game_170"?170:config.objective,teamsEnabled:teams,requireWinner:config.requireWinner===true,format:normalizeRaceFormat(config.format||summary.format),alternate:typeof config.alternate==="boolean"?config.alternate:config.startOrderMode==="alternate"&&!config.startOrderApplied,expiryVisit:integer(config.expiryVisit)??undefined};
 const result=deriveRace(mode,rule,players,visits);
 if(!result.finished||result.consumed!==visits.length)return null;
 return {players,stats:result.stats,winners:result.winners,draw:result.draw,teams,legs:result.legResults,sets:result.setResults,teamStandings:result.teamStandings,ranking:result.ranking.map(r=>({playerId:r.id,rank:r.rank,score:r.score,legsWon:r.legsWon,setsWon:r.setsWon})),format:result.format,legsWon:result.legsWon,setsWon:result.setsWon,checkout:false};
}
export function readRaceProfileMatch(rec:any,mode:RaceMode,profileId:string){
 if(!rec||!profileId)return null;
 const compact=rec.compact??rec.payload?.compact??(rec.__compact==="match.v1"?rec:null);
 const hinted=raceMode(rec.kind||rec.mode||rec.decoded?.mode||rec.payload?.mode||compact?.m);
 if(hinted!==mode)return null;
 const decoded={...obj(decodeCompactMatch(compact)),...obj(rec.decoded)},payload=obj(rec.payload);
 const summary={...obj(decoded.summary),...obj(payload.summary),...obj(rec.summary)};
 const config={...obj(decoded.config),...obj(payload.config),...obj(rec.game),...obj(rec.config)};
 const snapshot=payload.stateSnapshot||rec.stateSnapshot||decoded.stateSnapshot||rec.resume?.state||rec.resume?.livePayload?.stateSnapshot;
 const flags=[rec,decoded,payload,summary,config];
 if(id(rec.status||summary.status||decoded.status)!=="finished"||flags.some(x=>x.quickParty===true||x.profileStatsDeferred===true||x.temporaryParticipants===true||x.partyMode==="quick"||x.entryMode==="quick"))return null;
 const matchId=id(rec.matchId||rec.id||decoded.id);if(!matchId)return null;
 const variant:RaceVariant=mode==="happy_mille"?"happy":(summary.variant170==="checkout"||config.variant170==="checkout"||payload.variant170==="checkout"||snapshot?.variant170==="checkout")?"checkout":"exact";
 const own=firstList(rec.players,payload.players,decoded.players,snapshot?.players,config.players);
 const allRows=[...rows(summary.perPlayer),...rows(payload.summary?.perPlayer),...rows(decoded.summary?.perPlayer)];
 // StatsHub already reconciles historical IDs. Expand explicit aliases from each representation,
 // but never join across matches by display name.
 const aliases=new Set([id(profileId)]);
 const candidates=[...own,...arr(snapshot?.players),...arr(config.players),...arr(decoded.players),...allRows];
 for(let i=0;i<3;i++)for(const p of candidates)if(ids(p).some(x=>aliases.has(x)))for(const x of ids(p))aliases.add(x);
 const matching=own.filter(p=>ids(p).some(x=>aliases.has(x)));
 if(matching.length>1)return null;
 const player=matching[0]||candidates.find(p=>ids(p).some(x=>aliases.has(x)));
 if(!player||player.isBot||player.isTemporary||player.temporaryPlayerId)return null;
 const matchingRows=allRows.filter(p=>ids(p).some(x=>aliases.has(x)));
 const row=Object.assign({},...matchingRows.slice().reverse());
 const calc=replay(mode,variant,snapshot,config,summary),calcPlayer=calc?.players.find(p=>ids(p).some(x=>aliases.has(x)));
 const exact=calcPlayer?calc?.stats.find(s=>s.id===calcPlayer.id):undefined;
 if(!matchingRows.length&&!exact)return null;
 const stats={...row,...exact};
 const teamStandings=firstList(summary.teamStandings,calc?.teamStandings);
 const teams=summary.teamsEnabled===true||config.teamsEnabled===true||calc?.teams===true||teamStandings.length>0;
 const format:RaceProfileFormat=teams?"teams":own.length>2?"multi":"duel";
 const score=variant==="checkout"?num(stats.closed)??num(row.successes)??num(row.score):variant==="exact"?num(stats.successes)??num(stats.score):num(stats.score)??num(stats.points);
 const visits=integer(stats.visits), darts=integer(stats.darts)??integer(stats.dartsThrown);
 // Legacy 170 'points' may actually be the count of 170s; only trust raw points
 // from a replay, an explicit totalScore or a complete exact journal.
 const journals=[payload.visitHistory,decoded.visits,rec.visitHistory,summary.visits,rec.visits].filter(Array.isArray);
 const exactLog=journals.map(j=>exactVisits(j,aliases,variant==="checkout")).sort((a,b)=>b.length-a.length)[0]||[];
 const logComplete=visits!==null&&exactLog.length===visits&&exactLog.every((v,i)=>v.index===i)&&darts!==null&&exactLog.reduce((n,v)=>n+(v.scoreOnly?3:v.darts.length),0)===darts;
 const rawPoints=num(exact?.points)??num(row.totalScore)??(variant==="happy"?num(row.points):null)??(logComplete?exactLog.reduce((n,v)=>n+v.score,0):null);
 const bestVisit=num(stats.bestVisit)??(logComplete&&exactLog.length?Math.max(...exactLog.map(v=>v.score)):null);
 const scoreOnly=variant==="checkout"?0:integer(stats.scoreOnlyVisits)??(logComplete?exactLog.filter(v=>v.scoreOnly).length:null);
 const hitCounts={} as Record<Hit,number|null>;
 const hitTotal=fields.reduce((n,k)=>n+(integer(stats[k])??0),0);
 const explicit=fields.every(k=>integer(stats[k])!==null)&&darts!==null&&hitTotal===darts&&scoreOnly!==null&&scoreOnly===0;
 for(const k of fields)hitCounts[k]=explicit?integer(stats[k]):null;
 if(!exact&&logComplete&&scoreOnly===0){
  for(const k of fields)hitCounts[k]=0;
  for(const v of exactLog)for(const d of v.darts){const k:Hit=d.v===0?"misses":d.v===25?d.mult===2?"dbulls":"bulls":d.mult===3?"triples":d.mult===2?"doubles":"singles";hitCounts[k]=(hitCounts[k]??0)+1;}
 }
 // Never rank a series by cumulative points: the replay or recorded winner is authoritative.
 const winnerIds=calc?calc.winners.map(id):firstList(summary.winnerIds,payload.result?.winnerIds,decoded.summary?.winnerIds,[rec.winnerId||summary.winnerId||decoded.winnerId].filter(Boolean)).map(id);
 const team=teamStandings.find(t=>arr(t.playerIds).some(x=>aliases.has(id(x)))||player.teamId&&player.teamId===t.teamId);
 const teamId=id(team?.teamId||player.teamId);
 const winnerTeam=id(summary.winnerTeamId||payload.result?.winnerTeamId);
 const draw=calc?calc.draw:summary.draw===true||payload.result?.draw===true||(!teams&&winnerIds.length>1);
 const wonById=winnerIds.some(x=>aliases.has(x));
 const knownIds=winnerIds.length>0&&winnerIds.every(w=>own.some(p=>ids(p).includes(w))||aliases.has(w));
 const outcome:RaceOutcome=calc?wonById?(draw?"draw":"win"):"loss":teams&&teamId&&winnerTeam&&!draw?(teamId===winnerTeam?"win":"loss"):wonById?(draw?"draw":"win"):knownIds?"loss":"unknown";
 const segmentList=arr(stats.segments);
 const segmentsComplete=variant==="checkout"&&darts!==null&&score!==null&&segmentList.every(s=>Number.isInteger(s.attempt)&&s.attempt>0&&Array.isArray(s.darts)&&s.darts.length>0&&s.darts.every((d:any)=>asDart(d)!==null))&&segmentList.reduce((n,s)=>n+s.darts.length,0)===darts&&segmentList.filter(s=>s.closed===true).length===score;
 const fastest:number[]=[];
 if(segmentsComplete&&!teams){
  const per=new Map<number,number>();
  for(const s of segmentList){const n=(per.get(s.attempt)||0)+s.darts.length;per.set(s.attempt,n);if(s.closed===true)fastest.push(n);}
 }
 const legRows=firstList(calc?.legs,summary.legResults).flatMap(l=>arr(l.perPlayer).filter(p=>ids(p).some(x=>aliases.has(x))));
 const bestLegValues=legRows.map(p=>num(p.score)).filter((v):v is number=>v!==null);
 // Opening an old/compact match from StatsHub must show the same verified data.
 const calcIndex=calcPlayer?calc?.players.findIndex(p=>p.id===calcPlayer.id)??-1:-1;
 const hydratedSummary=calc?{...summary,mode,status:"finished",ranking:calc.ranking,format:calc.format??summary.format,variant170:variant==="checkout"?"checkout":summary.variant170,teamsEnabled:calc.teams,winnerIds:calc.winners,draw:calc.draw,teamStandings:calc.teamStandings,legResults:calc.legs,setResults:calc.sets,perPlayer:calc.stats.map((s,i)=>{
  const original=allRows.find(p=>ids(p).includes(s.id))||{};
  return {...original,...s,...(!calc.checkout?{legsWon:calc.legsWon?.[i],setsWon:calc.setsWon?.[i]}:{}),score:variant==="checkout"?("closed" in s?s.closed:original.score):("score" in s?s.score:original.score),totalScore:s.points,avg3:s.darts?3*s.points/s.darts:0,successes:variant==="checkout"&&"closed" in s?s.closed:("successes" in s?s.successes:original.successes)};
 })}:summary;
 const counts=new Map<string,number>();
 const exactSnapshotLog=calc?arr(snapshot?.raceState?.visits).map((v:any)=>{const index=counts.get(v.playerId)||0;counts.set(v.playerId,index+1);return {
  ...v,visitIndex:v.visitIndex??index,meta:{scoreOnly:v.scoreOnly===true},score:v.scoreOnly?v.score:visitPoints(v.darts),
  darts:v.darts.map((d:RaceDart)=>({label:d.v===0?"MISS":d.v===25?d.mult===2?"50":"25":(d.mult===3?"T":d.mult===2?"D":"S")+d.v}))
 }}):[];
 const hydrated={...rec,id:rec.id||matchId,kind:mode,mode,status:"finished",players:own,summary:hydratedSummary,decoded:{...decoded,...payload,summary:hydratedSummary,players:own,config,stateSnapshot:snapshot,visitHistory:firstList(payload.visitHistory,decoded.visits,summary.visits,rec.visitHistory,exactSnapshotLog)}};
 return {rec:hydrated,id:matchId,mode,variant,format,outcome,score,visits,darts,rawPoints,bestVisit,scoreOnly,hitCounts,fastestClosure:fastest.length?Math.min(...fastest):null,busts:segmentsComplete?segmentList.filter(s=>s.bust===true).length:null,credited:variant==="checkout"?num(stats.credited):null,bestLeg:bestLegValues.length?Math.max(...bestLegValues):null,legsWon:variant==="checkout"?null:integer(calc?.legsWon?.[calcIndex])??integer(row.legsWon),setsWon:variant==="checkout"?null:integer(calc?.setsWon?.[calcIndex])??integer(row.setsWon),competition:!!(rec.competition||rec.tournamentId||payload.competition||config.competition),date:num(rec.createdAt??decoded.createdAt)??0,updated:num(rec.updatedAt??decoded.updatedAt)??0,quality:Number(!!exact)*100+Number(logComplete)*20+Object.values(hitCounts).filter(v=>v!==null).length+Number(rawPoints!==null)+Number(score!==null)};
}
export type RaceProfileMatch=NonNullable<ReturnType<typeof readRaceProfileMatch>>;
export function raceProfileMatches(records:any[],mode:RaceMode,profileId:string){
 const unique=new Map<string,RaceProfileMatch>();
 for(const rec of records||[]){
  const entry=readRaceProfileMatch(rec,mode,profileId);if(!entry)continue;
  const prev=unique.get(entry.id);
  if(!prev||entry.updated>prev.updated||entry.updated===prev.updated&&entry.quality>prev.quality)unique.set(entry.id,entry);
 }
 return [...unique.values()].sort((a,b)=>b.date-a.date);
}
export function raceProfileTotals(entries:RaceProfileMatch[]){
 const known=(get:(e:RaceProfileMatch)=>number|null)=>entries.map(get).filter((v):v is number=>v!==null);
 const sum=(get:(e:RaceProfileMatch)=>number|null)=>{const a=known(get);return a.length?a.reduce((n,v)=>n+v,0):null;};
 const max=(get:(e:RaceProfileMatch)=>number|null)=>{const a=known(get);return a.length?Math.max(...a):null;};
 const min=(get:(e:RaceProfileMatch)=>number|null)=>{const a=known(get);return a.length?Math.min(...a):null;};
 const scores=known(e=>e.score);
 const scored=entries.filter(e=>e.rawPoints!==null&&e.darts!==null&&e.darts>0);
 const rate=entries.filter(e=>e.variant==="exact"&&e.score!==null&&e.visits!==null&&e.visits>0&&e.score<=e.visits);
 const knownOutcomes=entries.filter(e=>e.outcome!=="unknown").length;
 const wins=entries.filter(e=>e.outcome==="win").length;
 const avg= scored.length?3*scored.reduce((n,e)=>n+e.rawPoints!,0)/scored.reduce((n,e)=>n+e.darts!,0):null;
 return {matches:entries.length,wins,draws:entries.filter(e=>e.outcome==="draw").length,losses:entries.filter(e=>e.outcome==="loss").length,knownOutcomes,winRate:knownOutcomes?100*wins/knownOutcomes:null,score:sum(e=>e.score),record:max(e=>e.score),mean:scores.length?scores.reduce((n,v)=>n+v,0)/scores.length:null,visits:sum(e=>e.visits),darts:sum(e=>e.darts),rawPoints:sum(e=>e.rawPoints),avg3:avg,bestVisit:max(e=>e.bestVisit),bestLeg:max(e=>e.bestLeg),fastestClosure:min(e=>e.fastestClosure),busts:sum(e=>e.busts),credited:sum(e=>e.credited),legsWon:sum(e=>e.legsWon),setsWon:sum(e=>e.setsWon),scoreOnly:sum(e=>e.scoreOnly),successRate:rate.length?100*rate.reduce((n,e)=>n+e.score!,0)/rate.reduce((n,e)=>n+e.visits!,0):null,hitCounts:Object.fromEntries(fields.map(k=>[k,sum(e=>e.hitCounts[k])])) as Record<Hit,number|null>,detailedMatches:entries.filter(e=>fields.every(k=>e.hitCounts[k]!==null)).length,avgMatches:scored.length};
}

/** Open the populated 170 variant by default; don't override a user's explicit selection. */
export function preferred170StatsVariant(entries:Pick<RaceProfileMatch,"variant">[],choice:"exact"|"checkout"|null):"exact"|"checkout"{
 return choice??(entries.some(e=>e.variant==="checkout")&&!entries.some(e=>e.variant==="exact")?"checkout":"exact");
}
