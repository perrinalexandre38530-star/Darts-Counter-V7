import { extendX01ReplayReport } from "./x01ReportReplayDetails";
import { buildX01FinishPressure } from "./x01FinishPressure";
import { recoverSharedTeamVisits } from "./x01TeamReplay";
import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { buildFloatingStats, buildArchivedDoubleStats, supportsX01ProEntry, isSyntheticX01Dart, type StatsDart } from './x01FloatingStats';
import { buildX01ProMatchReport } from './x01ProMatchReport';
import { isX01OnlineRecord } from './x01OnlinePro';

type Model = ReturnType<typeof buildFloatingStats>;
type Failure = 'incompatible' | 'incomplete';
export type RecoveredX01Replay = {config:X01ConfigV3;state:X01MatchStateV3;raw:any[];model:Model;source:'replay'|'visits';date:number};
export type RecoveryResult = {data:RecoveredX01Replay;reason:'ok'} | {data:null;reason:Failure};
const fail=(reason:Failure):RecoveryResult=>({data:null,reason});
const positive=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>0;
const nonNegative=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0;
const firstArray=(...values:any[]):any[]|undefined=>values.find(v=>Array.isArray(v)&&v.length);
const scoreOnly=(d:any)=>d?.source==='visit_score'||d?.scoreInputMode==='visit_score'||d?.visitScoreInput!=null;

/** Explicit physical coordinates only; never infer a segment from a score. */
export function parseArchivedX01Dart(d:any):StatsDart|null {
  const s=d?.segment??d?.v, m=d?.multiplier??d?.mult??d?.m;
  if(s==null||m==null||(typeof s==='string'&&!s.trim())||(typeof m==='string'&&!m.trim())||typeof s==='boolean'||typeof m==='boolean')return null;
  const segment=Number(s), multiplier=Number(m);
  if(!Number.isInteger(segment)||!Number.isInteger(multiplier))return null;
  if(segment===0&&(multiplier===0||multiplier===1))return {segment:0,multiplier:0};
  if((segment>=1&&segment<=20&&multiplier>=1&&multiplier<=3)||(segment===25&&(multiplier===1||multiplier===2)))return {segment,multiplier:multiplier as StatsDart['multiplier']};
  return null;
}
const dateOf=(r:any)=>[r?.finishedAt,r?.createdAt,r?.summary?.finishedAt].map(v=>typeof v==='number'?v:typeof v==='string'?Date.parse(v):NaN).find(n=>Number.isFinite(n)&&n>0)??0;

/** Read-only recovery: use a coherent config/final-state pair, not guessed defaults.
 * A present but corrupt authoritative replay is never replaced by a weaker source. */
export function recoverX01Archive(r:any):RecoveryResult {
  if(r?.kind!=='x01'||r?.status!=='finished'||r.deleted||r.tombstone)return fail('incompatible');
  const repaired = recoverSharedTeamVisits(r);
  if(repaired && dateOf(r)) return {reason:'ok',data:{config:repaired.config,state:repaired.state,raw:repaired.raw,model:repaired.model,source:'replay',date:dateOf(r)}};
  const p=r.payload;
  const root=p?.config||p?.state?p:r?.config||r?.state?r:r?.resume;
  const c=(root?.config??r?.resume?.config) as X01ConfigV3|undefined;
  const archivedState=root?.state??r?.resume?.state;
  const diagnostic=p?.x01Diagnostics??r?.x01Diagnostics;
  const cursor=diagnostic?.cursor;
  const idsForCursor=[archivedState?.matchId,r?.id,r?.matchId,r?.resumeId,p?.matchId].filter(Boolean);
  const verifiedCursor=cursor?.status==='match_end'&&cursor?.matchId&&idsForCursor.includes(cursor.matchId)&&nonNegative(diagnostic?.dartCount)?cursor:undefined;
  const state=(verifiedCursor?{...archivedState,...verifiedCursor}:archivedState) as X01MatchStateV3|undefined;
  if(!c||!state||state.status!=='match_end'||!supportsX01ProEntry(c.inMode,c.entryRulesVersion)||!['single','simple','double','master'].includes(c.outMode)||![301,501,701,901,1001].includes(c.startScore)||!['solo','multi','teams'].includes(c.gameMode))return fail('incompatible');
  if(!positive(c.legsPerSet)||!positive(c.setsToWin)||!Array.isArray(c.players)||!c.players.length||c.players.some(x=>typeof x?.id!=='string'||!x.id||typeof x.name!=='string'))return fail('incomplete');
  const ids=c.players.map(x=>x.id), idSet=new Set(ids);
  if(idSet.size!==ids.length||!positive(state.currentSet)||!positive(state.currentLeg)||!state.scores||ids.some(id=>{const score=state.scores[id];return !nonNegative(score)||score>c.startScore;}))return fail('incomplete');
  if(c.gameMode==='teams'){
    if(!Array.isArray(c.teams)||c.teams.length<2||c.teams.some(t=>!t?.id||!Array.isArray(t.players)||!t.players.length))return fail('incomplete');
    const members=c.teams.flatMap(t=>t.players);
    if(new Set(c.teams.map(t=>t.id)).size!==c.teams.length||members.length!==ids.length||new Set(members).size!==ids.length||members.some(id=>!idSet.has(id)))return fail('incomplete');
  }
  // Canonical replay first; legacy mirrors only when it is absent, not malformed.
  if(p?.replayDarts!=null&&!Array.isArray(p.replayDarts))return fail('incomplete');
  const rawCandidates=[p?.replayDarts,p?.darts,root?.replayDarts,root?.darts,p?.allDarts,r?.replayDarts,r?.darts,r?.resume?.darts,r?.summary?.dartsReplay];
  let raw=firstArray(...rawCandidates);
  // A diagnostic count is independent evidence of a truncated compact replay.
  // Never replace a same-length corrupt canonical replay with guessed darts.
  const expected=verifiedCursor?diagnostic.dartCount:undefined;
  if(expected!=null&&raw?.length!==expected)raw=rawCandidates.find(v=>Array.isArray(v)&&v.length===expected);
  let source:RecoveredX01Replay['source']='replay';
  let historicalVisits:any[]|undefined;
  const hasMultiple=state.currentSet>1||state.currentLeg>1;
  if(!raw){
    const candidates=[p?.visitHistory,p?.visitsHistory,p?.summary?.legacy?.visitHistory,r?.visitHistory,r?.visitsHistory,r?.resume?.visitHistory,r?.summary?.legacy?.visitHistory];
    historicalVisits=expected!=null?candidates.find(v=>Array.isArray(v)&&v.reduce((n,x)=>n+(Array.isArray(x?.darts)?x.darts.length:0),0)===expected):firstArray(...candidates);
    if(!historicalVisits)return fail('incomplete');
    source='visits';raw=[];
    for(const [i,v] of historicalVisits.entries()){
      const pid=v?.playerId??v?.pid, set=v?.setNo??v?.setIndex, leg=v?.legInSet??v?.currentLeg;
      const before=v?.scoreBefore??v?.before, after=v?.scoreAfter??v?.after;
      if(!idSet.has(pid)||!positive(set)||!positive(leg)||!nonNegative(before)||!nonNegative(after)||typeof v?.bust!=='boolean'||typeof v?.finish!=='boolean'||!Array.isArray(v.darts)||v.darts.length<1||v.darts.length>3||v.darts.some((d:any)=>!parseArchivedX01Dart(d)))return fail('incomplete');
      // Never infer ordering or dart identity. Preserve provenance and annotations.
      // Old visit-only archives without explicit provenance cannot certify real impacts.
      if(v.darts.some((d:any)=>!d.source&&!scoreOnly(v)))return fail('incomplete');
      for(const dart of v.darts)raw.push({...dart,playerId:pid,setNo:set,legInSet:leg,ts:i+1,source:scoreOnly(v)?'visit_score':dart.source,scoreInputMode:scoreOnly(v)?'visit_score':dart.scoreInputMode,visitScoreInput:v.visitScoreInput??dart.visitScoreInput});
    }
  }
  if(!raw.length||raw.some(d=>!parseArchivedX01Dart(d)))return fail('incomplete');
  // A global score-only flag without per-visit provenance cannot certify the impacts.
  if([r,p,r.summary,p?.summary].some(x=>x?.isVisitScoreInput===true||x?.hideSegmentStats===true||x?.statsDetailAvailable===false)&&!raw.some(scoreOnly))return fail('incomplete');
  let lastSet=1,lastLeg=1;
  for(const d of raw){
    const pid=d?.playerId??d?.pid??d?.profileId??d?.p;
    const set=d?.setNo??d?.setIndex??d?.currentSet??(hasMultiple?null:1), leg=d?.legInSet??d?.currentLeg??(state.currentSet===1?(d?.matchLegNo??d?.legNo??(hasMultiple?null:1)):null);
    if(!idSet.has(pid)||!positive(set)||!positive(leg)||set>state.currentSet||(set===state.currentSet&&leg>state.currentLeg)||set<lastSet||(set===lastSet&&leg<lastLeg))return fail('incomplete');
    lastSet=set;lastLeg=leg;
  }
  const date=dateOf(r);if(!date)return fail('incomplete');
  const model=buildFloatingStats(c,state,raw,d=>parseArchivedX01Dart(d)!);
  if(model.incomplete||!model.legs.length||model.legs.some(l=>!l.visits.length||(!l.visits.some(v=>v.finish)&&!l.timedWinnerSideId)))return fail('incomplete');
  const visits=model.legs.flatMap(l=>l.visits);
  const consumed=new Set(visits.flatMap(v=>v.rawIndices||[]));
  if(raw.some((d,i)=>!consumed.has(i)&&!isSyntheticX01Dart(d)))return fail('incomplete');
  if(historicalVisits){
    if(visits.length!==historicalVisits.length)return fail('incomplete');
    if(visits.some((v,i)=>{const old=historicalVisits![i];return v.playerId!==(old.playerId??old.pid)||v.before!==(old.scoreBefore??old.before)||v.after!==(old.scoreAfter??old.after)||v.bust!==old.bust||v.finish!==old.finish||v.darts.length!==old.darts.length||v.darts.some((d,j)=>{const hit=parseArchivedX01Dart(old.darts[j]);return d.segment!==hit?.segment||d.multiplier!==hit?.multiplier;});}))return fail('incomplete');
  }
  // The old writer sometimes set state.setsWon to 1 for the winner and 0 for
  // everyone else. Use only an explicit archived total corroborated by the replay.
  const teams=c.gameMode==='teams';
  const setWins:Record<string,number>=Object.fromEntries(model.sides.map(s=>[s.id.slice(s.id.indexOf(':')+1),0]));
  let setsKnown=true;
  for(const set of [...new Set(model.legs.map(l=>l.set))]){
    const counts=new Map<string,number>();
    for(const leg of model.legs.filter(l=>l.set===set)){
      const id=leg.visits.find(v=>v.finish)?.sideId??leg.timedWinnerSideId;if(id)counts.set(id,(counts.get(id)||0)+1);
    }
    const ranking=[...counts].sort((a,b)=>b[1]-a[1]);
    const leader=ranking[0];
    if(!leader||leader[1]===ranking[1]?.[1]){setsKnown=false;break;}
    const id=leader[0].slice(leader[0].indexOf(':')+1);
    setWins[id]=(setWins[id]??0)+1;
  }
  const archived=teams?(p?.teamSetsWon??r?.teamSetsWon??state.teamSetsWon):(p?.setsWon??p?.summary?.setsWon??r?.summary?.setsWon??state.setsWon);
  setsKnown=setsKnown&&!!archived&&Object.keys(setWins).every(id=>nonNegative(archived[id])&&archived[id]===setWins[id]);
  const reportState={...state,setsWon:teams?state.setsWon:setsKnown?setWins:undefined,teamSetsWon:teams&&setsKnown?setWins:undefined} as X01MatchStateV3;
  return {reason:'ok',data:{config:c,state:reportState,raw,model,source,date}};
}

export function recoverX01ProReports(r:any,extended=false){
  const result=recoverX01Archive(r);
  if(!result.data)return {reason:result.reason,report:undefined,doubles:undefined,pressure:undefined,source:undefined};
  const {config,state,raw,model,date,source}=result.data;
  const report=buildX01ProMatchReport({...config,online:isX01OnlineRecord(r)} as X01ConfigV3,state,model,new Date(date).toISOString(),raw);
  if(report){report.report.configSummary?.push({label:'ORIGINE',value:source==='visits'?'Volées historiques vérifiées':'Replay historique vérifié'});report.report.details?.[0]?.rows.push(['ORIGINE',source==='visits'?'Volées historiques vérifiées':'Replay historique vérifié']);}
  if(report&&extended&&!report.incomplete)report.report=extendX01ReplayReport(report.report,config,state,model);
  return {reason:result.reason,report,pressure:buildX01FinishPressure(config,state,model),doubles:buildArchivedDoubleStats(config,state,raw,d=>parseArchivedX01Dart(d)!),source};
}
