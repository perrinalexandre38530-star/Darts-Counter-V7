import { recoverSharedTeamVisits } from "./x01TeamReplay";
/** Read-only TV statistics. Use recorded visits, never the synthetic scorePerVisit replay. */
export type X01VerifiedCore = {
  visits:number; points:number; bestVisit:number; bestCO:number; highestNonCO?:number;
  t60:number;t100:number;t140:number;t180:number;busts:number;coHits:number;
  darts?:number;avg3?:number;avg1?:number;dartsToFinish?:number;checkoutDartsTotal?:number;
  coAtt?:number;coPct?:number;remaining:number;
  singles?:number;doubles?:number;triples?:number;bulls?:number;dbulls?:number;misses?:number;
  byNumber?:Record<string,any>;
  impactsComplete?:boolean; observedImpacts?:number;
};
export type X01TvPlayer = {
  core?: X01VerifiedCore;
  remainingAverage?: number; first9Average?: number; bestFirst9?: number; openingLegs?: number;
  estimatedOpening?: boolean; bestWinningDarts?: number; averageWinningDarts?: number;
  winningLegDetails?: {set?:number; within?:number; global?:number; darts?:number}[]; exactWinningLegs?: number; wonLegs?: number; wonSets?: number; winRate?: number;
  averageCheckout?: number; checkouts100?: number; checkoutVisits?: number; checkoutSuccesses?: number;
  holds?: number; breaks?: number; scoringAverage?: number; finishAverage?: number; total100?: number;
  bestLegAverage?: number; lostLegAverage?: number; longestWinStreak?: number;
  legs9?: number; legs12?: number; legs15?: number; legs18?: number;
  holdRate?: number; breakRate?: number; visitDeviation?: number;
  pressureAttempts?: number; pressureCheckouts?: number; pressureRate?: number;
  first9BySet?: Record<number, number>; legAverages?: (number | undefined)[];
};
export type X01LegSnapshot = {set?:number; within?:number; global?:number; winnerId:string; remaining:Record<string,number>};
export type X01TvStats = { legSnapshots: X01LegSnapshot[]; players: Record<string, X01TvPlayer>; complete: boolean; legs: number; expected?: number; teams: boolean; estimatedOpening: boolean };
const number = (v: any): number | undefined => v == null || typeof v === 'boolean' || (typeof v === 'string' && !v.trim()) ? undefined : Number.isFinite(Number(v)) ? Number(v) : undefined;
const integer = (v: any): number | undefined => { const n=number(v); return n!==undefined && Number.isInteger(n) && n>=0?n:undefined; };
const positive = (v: any) => {const n=integer(v);return n && n>0?n:undefined;};
const array = (...values: any[]): any[] => values.find(v=>Array.isArray(v)&&v.length) || [];
const mean = (v: number[]) => v.length ? v.reduce((a,b)=>a+b,0)/v.length : undefined;
const sum = (v: number[]) => v.reduce((a,b)=>a+b,0);
const idOf = (p:any) => String(typeof p==='string'?p:p?.id??p?.playerId??p?.profileId??p?.pid??'');
const scoreOnly = (v:any) => v?.scoreOnly===true||v?.source==='visit_score'||v?.scoreInputMode==='visit_score'||v?.visitScoreInput!=null;
const synthetic = (d:any) => !!(d?.autoFilled||d?.missingAsMiss||d?.source==='missing_dart_miss');

type Visit = {pressure?:boolean; pid:string; side:string; before:number; after:number; points:number; bust:boolean; finish:boolean; count?:number; exact:boolean; openingEstimated:boolean; prefix?:number[]; thrown?:number; impacts?:{seg:number;mult:number}[]};
type Leg = {set?:number; within?:number; global?:number; rows:Visit[]};

// A single source-selection policy for both the cumulative and per-leg views.
export function readX01RecordedVisits(rec:any):any[]{
  const p=rec?.payload||{};
  const roots=[p.summary,rec?.summary,p,rec,rec?.resume?.summary,rec?.resume,p.payload?.summary,p.payload].filter(Boolean);
  const legs=array(...roots.flatMap(r=>[r.legDetails,r.legSummaries,r.legs,r.__legStats?.legs]));
  const original = array(...roots.flatMap(r=>[r.visitHistory,r.visitsHistory,r.__legStats?.visits,r.legacy?.visitHistory,r.legacy?.visitsHistory]),
    legs.filter(l=>Array.isArray(l?.visits)&&l.visits.length).flatMap(l=>l.visits.map((v:any)=>({...v,matchLegNo:v.matchLegNo??l.matchLegNo??l.legNo,setNo:v.setNo??l.setNo,legInSet:v.legInSet??l.legInSet}))));
  try { return recoverSharedTeamVisits(rec,original)?.visits ?? original; } catch { return original; }
}


/** Explicit physical impacts only. Numeric coordinates beat legacy labels.
 * A score total is never decomposed into invented darts. */
export function parseRecordedX01Impact(d:any):{seg:number;mult:number}|undefined {
  const seg=integer(d?.segment??d?.v??d?.num??d?.number??d?.target??d?.n);
  const mult=integer(d?.multiplier??d?.mult??d?.m??d?.multi??d?.coef??d?.factor);
  if(seg!==undefined&&mult!==undefined){
    if(seg===0&&mult<=1)return {seg:0,mult:0};
    if(((seg>=1&&seg<=20&&mult>=1&&mult<=3)||(seg===25&&mult>=1&&mult<=2)))return {seg,mult};
    return undefined;
  }
  const label=String(typeof d==='string'?d:d?.label??d?.segmentLabel??d?.dart??d?.hit??d?.code??d?.text??d?.name??'').toUpperCase().replace(/\s+/g,'');
  if(['MISS','M','0'].includes(label))return {seg:0,mult:0};
  if(['BULL','SBULL','OB','1/2BULL','BULL25','S25'].includes(label))return {seg:25,mult:1};
  if(['DBULL','D-BULL','DOUBLEBULL','IB','BULL50','D25'].includes(label))return {seg:25,mult:2};
  const match=label.match(/^([SDT])([1-9]|1[0-9]|20)$/);
  return match?{seg:Number(match[2]),mult:match[1]==='T'?3:match[1]==='D'?2:1}:undefined;
}
type ImpactProjection = Pick<X01VerifiedCore,'singles'|'doubles'|'triples'|'bulls'|'dbulls'|'misses'|'byNumber'|'impactsComplete'|'observedImpacts'>;
const visitDarts=(v:any)=>array(v?.darts,v?.segments,v?.hits,v?.throws,v?.throw);
const incompleteVisit=(v:any)=>!!(v?.reconstructedRound||v?.source==='estimated');
const physical=(d:any)=>!synthetic(d)&&!scoreOnly(d)&&d?.source!=='estimated'?parseRecordedX01Impact(d):undefined;
export function readX01RecordedImpacts(rec:any,raw=readX01RecordedVisits(rec)):Record<string,ImpactProjection>{
  const roots=[rec,rec?.summary,rec?.payload,rec?.payload?.summary,rec?.resume,rec?.resume?.config,rec?.payload?.config,rec?.config].filter(Boolean);
  const hasScoreOnly=(visits:any[])=>visits.some(v=>scoreOnly(v)||visitDarts(v).some(scoreOnly));
  const globalOnly=roots.some(r=>r.isVisitScoreInput===true||r.statsDetailAvailable===false||r.hideSegmentStats===true||['visit_score','score_visit','visit-score'].includes(r.scoreInputMode??r.scoreInputMethod??r.scoreInputDefaultMethod))&&!hasScoreOnly(raw)&&!hasScoreOnly(readX01RecordedVisits(rec));
  const result:Record<string,ImpactProjection>={};
  for(const v of raw){
    const pid=String(v?.playerId??v?.pid??v?.profileId??v?.p??'');
    if(!pid)continue;
    const c=result[pid]??(result[pid]={singles:0,doubles:0,triples:0,bulls:0,dbulls:0,misses:0,byNumber:{},impactsComplete:true,observedImpacts:0});
    const ds=visitDarts(v);
    const explicit=positive(v.dartsCount??v.dartsThrown??v.nbDarts??v.countDarts);
    if(incompleteVisit(v)||globalOnly||scoreOnly(v)||ds.some(scoreOnly)||!ds.length||ds.length>3){c.impactsComplete=false;continue;}
    if(explicit&&explicit!==ds.length)c.impactsComplete=false;
    for(const [i,d] of ds.entries()){
      const hit=Array.isArray(v.syntheticDartIndices)&&v.syntheticDartIndices.includes(i)?undefined:physical(d);
      if(!hit){c.impactsComplete=false;continue;}
      c.observedImpacts!++;
      const {seg,mult}=hit;
      if(seg===0){c.misses!++;c.byNumber!.miss=(c.byNumber!.miss??0)+1;}
      else if(seg===25){const key=mult===2?'dbull':'bull';if(mult===2)c.dbulls!++;else c.bulls!++;c.byNumber![key]=(c.byNumber![key]??0)+1;}
      else {const key=mult===3?'triple':mult===2?'double':'inner';if(mult===3)c.triples!++;else if(mult===2)c.doubles!++;else c.singles!++;const slot=c.byNumber![seg]??(c.byNumber![seg]={});slot[key]=(slot[key]??0)+1;}
    }
  }
  // An entirely unobserved player is not a player with zero hits.
  for(const [id,c] of Object.entries(result))if(!c.observedImpacts)result[id]={impactsComplete:false,observedImpacts:0};
  return result;
}

export function readX01HistoryTvStats(rec:any, playerIds:string[], rawTeams:any[] = [], finishable?: (score:number)=>boolean): X01TvStats {
  const ids = [...new Set(playerIds.map(String).filter(Boolean))];
  const players:Record<string,X01TvPlayer> = Object.fromEntries(ids.map(id=>[id,{}]));
  const result:X01TvStats = {players,legSnapshots:[],complete:false,legs:0,teams:rawTeams.length>=2,estimatedOpening:false};
  if(!rec||!ids.length)return result;
  const payload=rec.payload||{}, summary=payload.summary||rec.summary||{}, cfg=payload.config||rec.resume?.config||rec.config||{};
  const roots=[payload.summary,rec.summary,payload,rec,rec.resume?.summary,rec.resume].filter(Boolean);
  const start=positive(cfg.startScore??summary.game?.startScore??summary.startScore??payload.startScore??rec.game?.startScore??rec.startScore??rec.x01StartScore);
  if(!start)return result;
  const sideById=new Map(ids.map(id=>[id,id]));
  if(result.teams){
    const seen=new Set<string>();
    for(const [i,t] of rawTeams.entries()){
      const members=(t.playerIds||t.players||[]).map(idOf);
      if(!members.length||members.some((id:string)=>!ids.includes(id)||seen.has(id))||new Set(members).size!==members.length)return result;
      members.forEach((id:string)=>{seen.add(id);sideById.set(id,`team:${i}`);});
    }
    if(seen.size!==ids.length)return result;
  } else if(cfg.gameMode==='teams'||summary.x01Variant==='teams'||payload.x01Variant==='teams')return result;
  const sides=[...new Set(sideById.values())];
  const archivedLegs=array(...roots.flatMap(r=>[r.legDetails,r.legSummaries,r.legs,r.__legStats?.legs]));
  const legRows=archivedLegs.filter(l=>Array.isArray(l?.visits)&&l.visits.length);
  // Prefer authoritative visit history. A malformed present source is not repaired with guessed data.
  const raw=readX01RecordedVisits(rec);
  const recordedImpacts=readX01RecordedImpacts(rec,raw);
  const state=payload.state||rec.resume?.state||rec.state||{};
  // Count of played legs is not the number of sets, nor the final leg index within a set.
  const played=roots.map(r=>r.legsPlayedByPlayer).find(m=>m&&ids.every(id=>positive(m[id]))&&new Set(ids.map(id=>Number(m[id]))).size===1);
  const winnerMap=!result.teams?roots.map(r=>r.legsByPlayer??r.legsWon).find(m=>m&&!Array.isArray(m)&&ids.every(id=>integer(m[id])!==undefined)):undefined;
  const teamWins=result.teams?roots.map(r=>r.teamLegsWon).find(m=>m&&rawTeams.every(t=>integer(m[t.id])!==undefined)):undefined;
  const wonCount=winnerMap?sum(ids.map(id=>Number(winnerMap[id]))):teamWins?sum(rawTeams.map(t=>Number(teamWins[t.id]))):0;
  // State legsWon is reset at every set. Do not treat it as a match length
  // when a played-count or full leg archive is available.
  const archivedCount=legRows.length===archivedLegs.length?positive(legRows.length):undefined;
  const recovered = result.teams ? recoverSharedTeamVisits(rec,raw) : null;
  const strongExpected=recovered?.model.legs.length??positive(played?.[ids[0]!])??archivedCount;
  const expected=strongExpected??positive(wonCount);
  result.expected=expected;
  if(!raw.length)return result;
  const finished=['finished','match_end','completed'].includes(String(rec.status||payload.status||state.status))||summary.finished===true||rec.summary?.finished===true;
  const single=expected===1||rec.kind==='leg'||(positive(cfg.legsPerSet??summary.game?.legsPerSet)===1&&positive(cfg.setsToWin??summary.game?.setsToWin)===1);
  const unknownScoreOnly=roots.some(r=>r.isVisitScoreInput===true||r.statsDetailAvailable===false)&&!raw.some(v=>scoreOnly(v)||array(v.darts,v.segments,v.hits,v.throws).some(scoreOnly));
  const groups=new Map<string,Leg>();
  let previousKey='';
  const closedKeys=new Set<string>();
  for(const v of raw){
    const pid=String(v?.playerId??v?.pid??v?.profileId??v?.p??''),side=sideById.get(pid);
    const before=integer(v?.scoreBefore??v?.before??v?.remainingBefore),after=integer(v?.scoreAfter??v?.after??v?.remainingAfter);
    if(v?.reconstructedRound||!side||before===undefined||after===undefined||before>start||after>before||before===0)return result;
    const bust=!!(v.bust??v.isBust), finish=!!(v.finish??v.isFinish??v.isCheckout)||(!bust&&after===0);
    if((bust&&before!==after)||(finish&&(bust||after!==0)))return result;
    const points=before-after;
    if(points>180)return result;
    const set=positive(v.setNo??v.setIndex??v.currentSet),within=positive(v.legInSet??v.currentLeg),global=positive(v.matchLegNo??v.legNo??v.legIndex);
    const key=set&&within?`${set}:${within}`:global?`g:${global}`:single?'g:1':'';
    if(!key)return result;
    if(key!==previousKey){if(closedKeys.has(key))return result;if(previousKey)closedKeys.add(previousKey);previousKey=key;}
    let g=groups.get(key);if(!g){g={set,within,global:global??(single?1:undefined),rows:[]};groups.set(key,g);}
    const darts=array(v.darts,v.segments,v.hits,v.throws);
    const isScoreOnly=unknownScoreOnly||scoreOnly(v)||darts.some(scoreOnly);
    const hasSynthetic=darts.some(synthetic)||!!v.syntheticDartIndices?.length;
    const explicit=positive(v.dartsCount??v.dartsThrown??v.nbDarts??v.countDarts);
    const count=explicit??(darts.length>=1&&darts.length<=3?darts.length:undefined);
    const validCount=count!==undefined&&count<=3&&(!explicit||!darts.length||explicit===darts.length);
    // Score-only regular three-dart visits can establish opening totals; a short/bust/finish visit cannot establish exact dart records.
    const knownImpacts=darts.every(d=>!!parseRecordedX01Impact(d));
    const exact=!!(validCount&&!isScoreOnly&&!hasSynthetic&&darts.length===count&&knownImpacts&&!darts.some(d=>d?.source==='estimated'));
    const openingEstimated=!exact;
    const openingCount=validCount&&(exact||(!bust&&!finish&&count===3&&isScoreOnly&&!hasSynthetic))?count:undefined;
    // Only split a visit when each dart's credited points can be verified.
    let prefix:number[]|undefined;
    if(exact&&darts.length===count){
      const credits=darts.map(d=>integer(d?.creditedPoints));
      const impacts=darts.map(d=>{const hit=parseRecordedX01Impact(d);return hit?hit.seg*hit.mult:undefined;});
      const chosen=bust?darts.map(()=>0):credits.every(x=>x!==undefined)&&sum(credits as number[])===points?credits:impacts.every(x=>x!==undefined)&&sum(impacts as number[])===points?impacts:undefined;
      if(chosen)prefix=(chosen as number[]).map((_,i)=>sum((chosen as number[]).slice(0,i+1)));
    }
    const impacts=exact&&darts.length===count?darts.map(d=>parseRecordedX01Impact(d)!):undefined;
    // In score-only input, three darts are known for normal full visits only
    // if explicitly recorded; generated dart patterns do not prove impacts.
    const thrown=validCount&&(exact||!!explicit||(!isScoreOnly&&hasSynthetic&&!bust&&!finish&&count===3))?count:undefined;
    g.rows.push({pid,side,before,after,points,bust,finish,count:openingCount,exact,openingEstimated,prefix,thrown,impacts});
  }
  const legs=[...groups.values()];
  if(legs.some((l,i)=>{
    const p=legs[i-1];
    if(i>0&&!p)return true;
    if(l.set&&l.within){return i===0?l.set!==1||l.within!==1:!p?.set||!p.within||(l.set===p.set?l.within!==p.within+1:l.set!==p.set+1||l.within!==1);}
    return !l.global||(i===0?l.global!==1:!p?.global||l.global!==p.global+1);
  }))return result;
  const finishedLegs:{set?:number; within?:number; global?:number; rows:Visit[]; first:Visit; winner:Visit; remaining:Map<string,number>}[]=[];
  for(const [i,leg] of legs.entries()){
    const remaining=new Map(sides.map(s=>[s,start]));
    let winner:Visit|undefined, snapshot:Map<string,number>|undefined;
    for(const v of leg.rows){
      if(remaining.get(v.side)!==v.before)return result;
      // Pressure is determined before the visit, not from final scores.
      if(finishable && sides.length>1) v.pressure = sides.some(s=>s!==v.side && finishable(remaining.get(s)!));
      remaining.set(v.side,v.after);
      if(v.finish&&!winner){winner=v;snapshot=new Map(remaining);}
    }
    if(!winner){if(i!==legs.length-1||finished)return result;continue;}
    // A leg ends at its first checkout; later rows cannot count as match play.
    finishedLegs.push({set:leg.set,within:leg.within,global:leg.global,rows:leg.rows.slice(0,leg.rows.indexOf(winner)+1),first:leg.rows[0]!,winner,remaining:snapshot!});
  }
  result.legs=finishedLegs.length;
  result.legSnapshots=finishedLegs.map(l=>({set:l.set,within:l.within,global:l.global,winnerId:l.winner.pid,remaining:Object.fromEntries(ids.map(id=>[id,l.remaining.get(sideById.get(id)!)!]))}));
  const last=legs[legs.length-1];
  if(!last)return result;
  const stateConfirms=positive(state.currentSet)===last.set&&positive(state.currentLeg)===last.within&&last.set!==undefined&&last.within!==undefined;
  // No "all legs" aggregate if we cannot establish the match's coverage.
  result.complete=finishedLegs.length>0&&(strongExpected!==undefined?finishedLegs.length===strongExpected:finished&&stateConfirms?true:expected!==undefined?finishedLegs.length===expected:single?finishedLegs.length===1:false)&&(!finished||finishedLegs.length===legs.length);
  if(!result.complete)return result;
  // Same set threshold as x01FlowV3 (BO = majority, FT = explicit target).
  // Don't promote a leading player in a partial set to set winner.
  const rules={...summary.game,...cfg};
  const legFormat=rules.legFormat;
  const legMode=String(legFormat?.type??rules.legVictoryMode??(String(rules.matchFormat?.unit??'').includes('leg')?rules.matchFormat?.type??rules.matchVictoryMode??rules.victoryMode:'best_of')).toLowerCase();
  const maxLegs=positive(rules.legsPerSet);
  const threshold=legMode.includes('first')?positive(legFormat?.target??rules.legVictoryTarget)??(maxLegs?Math.floor(maxLegs/2)+1:undefined):maxLegs?Math.floor(maxLegs/2)+1:undefined;
  const setWins=new Map(sides.map(s=>[s,0]));
  let setsKnown=threshold!==undefined&&finishedLegs.every(l=>l.set!==undefined);
  if(setsKnown){
    const setIds=[...new Set(finishedLegs.map(l=>l.set))];
    for(const [i,set] of setIds.entries()){
      const ls=finishedLegs.filter(l=>l.set===set),counts=new Map<string,number>();
      let won:string|undefined;
      for(const l of ls){
        if(won){setsKnown=false;break;}
        const side=l.winner.side, value=(counts.get(side)||0)+1;
        counts.set(side,value);if(value===threshold)won=side;
      }
      if(won)setWins.set(won,setWins.get(won)!+1);
      else if(i<setIds.length-1||finished)setsKnown=false;
    }
  }
  for(const pid of ids){
    const side=sideById.get(pid)!;
    const m=players[pid];
    if(!m)continue;
    const openings:number[]=[], winningDarts:number[]=[], checkouts:number[]=[];
    let estimated=false, opportunities=0, holds=0, breaks=0, wins=0, total100=0;
    let scoringPoints=0,scoringDarts=0,finishingPoints=0,finishingDarts=0;
    let phaseExact=true;
    const legAverages:(number|undefined)[]=[], fullVisits:number[]=[];
    const openingSets=new Map<number,number[]>();
    let holdChances=0,breakChances=0,streak=0,longest=0,pressureAttempts=0,pressureCheckouts=0;
    let lostPoints=0,lostDarts=0,lostExact=true;
    for(const leg of finishedLegs){
      const own=leg.rows.filter(v=>v.pid===pid);
      const won=leg.winner.side===side;
      if(won){streak++;longest=Math.max(longest,streak);}else streak=0;
      if(sides.length===2){if(leg.first.side===side)holdChances++;else breakChances++;}
      const exactLeg=own.length>0&&own.every(v=>v.thrown!==undefined);
      const ownPoints=sum(own.map(v=>v.points)), ownDarts=sum(own.map(v=>v.thrown??0));
      legAverages.push(exactLeg&&ownDarts>0?3*ownPoints/ownDarts:undefined);
      if(!won&&own.length){if(!exactLeg)lostExact=false;else{lostPoints+=ownPoints;lostDarts+=ownDarts;}}
      for(const v of own) if(v.exact&&v.count===3)fullVisits.push(v.points);
      let count=0,points=0,openingValid=true,openingEstimate=false;
      for(const v of own){
        if(count===9)break;
        if(v.count===undefined){openingValid=false;break;}
        if(count+v.count>9){const part=v.prefix?.[9-count-1];if(part===undefined){openingValid=false;break;}points+=part;count=9;break;}
        count+=v.count;points+=v.points;openingEstimate ||= v.openingEstimated;
      }
      if(openingValid&&count===9){openings.push(points);estimated ||= openingEstimate;
        if(leg.set!==undefined&&!openingEstimate){const values=openingSets.get(leg.set)||[];values.push(points);openingSets.set(leg.set,values);}
      }
      if(leg.winner.side===side){
        wins++;
        if(!result.teams){
          (m.winningLegDetails??=[]).push({set:leg.set,within:leg.within,global:leg.global,darts:exactLeg?ownDarts:undefined});
          if(exactLeg)winningDarts.push(ownDarts);
        }
        if(sides.length===2){if(leg.first.side===side)holds++;else breaks++;}
      }
      for(const v of own){
        if(v.finish)checkouts.push(v.points);
        if(v.points>=100)total100++;
        if(finishable){const finishing=v.finish||finishable(v.before);if(finishing){opportunities++;if(v.pressure){pressureAttempts++;if(v.finish)pressureCheckouts++;}}
          if(v.thrown===undefined)phaseExact=false;
          else if(finishing){finishingPoints+=v.points;finishingDarts+=v.thrown;}
          else {scoringPoints+=v.points;scoringDarts+=v.thrown;}
        }
      }
    }
    const own=finishedLegs.flatMap(l=>l.rows.filter(v=>v.pid===pid));
    const ownDartsKnown=own.every(v=>v.thrown!==undefined);
    const dartTotal=ownDartsKnown?sum(own.map(v=>v.thrown!)):undefined;
    const nonFinish=own.filter(v=>!v.finish);
    const core:X01VerifiedCore={visits:own.length,points:sum(own.map(v=>v.points)),bestVisit:Math.max(0,...own.map(v=>v.points)),bestCO:Math.max(0,...checkouts),
      highestNonCO:nonFinish.length?Math.max(...nonFinish.map(v=>v.points)):undefined,
      t60:own.filter(v=>v.points>=60&&v.points<100).length,t100:own.filter(v=>v.points>=100&&v.points<140).length,t140:own.filter(v=>v.points>=140&&v.points<180).length,t180:own.filter(v=>v.points===180).length,
      busts:own.filter(v=>v.bust).length,coHits:checkouts.length,remaining:finishedLegs.at(-1)!.remaining.get(side)!};
    if(dartTotal!==undefined){core.darts=dartTotal;if(dartTotal){core.avg1=core.points/dartTotal;core.avg3=3*core.avg1;}}
    if(finishable){core.coAtt=opportunities;if(opportunities)core.coPct=100*checkouts.length/opportunities;
      const attempts=own.filter(v=>v.finish||finishable(v.before));
      if(attempts.every(v=>v.thrown!==undefined))core.checkoutDartsTotal=sum(attempts.map(v=>v.thrown!));}
    if(!result.teams&&finishedLegs.length===1&&finishedLegs[0]?.winner.pid===pid&&dartTotal!==undefined)core.dartsToFinish=dartTotal;
    if(recordedImpacts[pid])Object.assign(core,recordedImpacts[pid]);
    // Multi-continue archives may contain real throws after the first winner.
    // The first-checkout snapshot is useful but not the full volume in that mode.
    if(legs.length===finishedLegs.length&&legs.every((l,i)=>l.rows.length===finishedLegs[i]?.rows.length))m.core=core;
    m.remainingAverage=mean(finishedLegs.map(l=>l.remaining.get(side)!));
    m.openingLegs=openings.length; m.first9Average=openings.length?sum(openings)/(3*openings.length):undefined;
    m.bestFirst9=openings.length?Math.max(...openings):undefined;m.estimatedOpening=estimated;result.estimatedOpening ||= estimated;
    m.wonLegs=wins;if(setsKnown)m.wonSets=setWins.get(side);m.winRate=wins*100/finishedLegs.length;
    if(!result.teams){m.exactWinningLegs=winningDarts.length;m.bestWinningDarts=winningDarts.length?Math.min(...winningDarts):undefined;m.averageWinningDarts=mean(winningDarts);}
    m.total100=total100;
    m.averageCheckout=mean(checkouts);m.checkouts100=checkouts.filter(x=>x>=100).length;m.checkoutSuccesses=checkouts.length;
    if(finishable){m.checkoutVisits=opportunities;if(phaseExact){m.scoringAverage=scoringDarts?3*scoringPoints/scoringDarts:undefined;m.finishAverage=finishingDarts?3*finishingPoints/finishingDarts:undefined;}}
    m.longestWinStreak=longest;
    m.legAverages=legAverages;
    const knownLegAverages=legAverages.filter((v):v is number=>v!==undefined);
    if(knownLegAverages.length)m.bestLegAverage=Math.max(...knownLegAverages);
    if(lostExact&&lostDarts)m.lostLegAverage=3*lostPoints/lostDarts;
    if(fullVisits.length>=2){const avg=mean(fullVisits)!;m.visitDeviation=Math.sqrt(mean(fullVisits.map(v=>(v-avg)**2))!);}
    if(!result.teams&&winningDarts.length===wins){
      m.legs9=winningDarts.filter(v=>v<=9).length;m.legs12=winningDarts.filter(v=>v<=12).length;
      m.legs15=winningDarts.filter(v=>v<=15).length;m.legs18=winningDarts.filter(v=>v<=18).length;
    }
    if(openingSets.size)m.first9BySet=Object.fromEntries([...openingSets].map(([set,values])=>[set,sum(values)/(3*values.length)]));
    if(finishable&&sides.length>1){m.pressureAttempts=pressureAttempts;m.pressureCheckouts=pressureCheckouts;if(pressureAttempts)m.pressureRate=100*pressureCheckouts/pressureAttempts;}
    if(sides.length===2&&!result.teams){m.holds=holds;m.breaks=breaks;if(holdChances)m.holdRate=100*holds/holdChances;if(breakChances)m.breakRate=100*breaks/breakChances;}
  }
  return result;
}
