import type { TrainingDetailedSession } from './trainingStatsHub';
import { trainingConfigSummary, trainingModeLabel } from '../lib/trainingConfigSummary';
import { TRAINING_EXERCISE_CATALOG } from '../catalog/trainingExerciseCatalog';
import { analyzeTrainingImpacts } from './trainingImpactStats';
import { analyzeClockSequence, type ClockMode } from './trainingCheckoutClock';

// Only explicit historical rule values; do not group legacy unknown exercises as equivalent.
const configFields = ['mode','sourceMode','finishDoubleOut','clockIncludeBull','variant','variantId','target','targets','goal','maxDarts','dartLimit','rounds','visits','seconds','startLevel','avg','preset','mistakesAllowed','hardcore','startScore','start','outMode','inMode','checkoutScore','rule','challengeTarget','challengeRule','challengeId','exerciseType','groupingHits','groupingMin','groupingMax','doublesTargets','sequence','bonusTarget','arcadeId','catalogChallengeId','catalogLine','catalogAssignments','catalogGhost','comparisonPlayerCount','catalogVariant','catalogRounds','catalogTarget','catalogStep','catalogMin','catalogMax','catalogLives','catalogSeed','chainVariant','chainFormat','chainDarts','chainGoal','clockScoreMode','halfItStartScore','sequenceObjectives','sequenceScoreMode','doublesBonusTarget','doublesTargetMode'] as const;
export function trainingComparisonGroups(rows: readonly TrainingDetailedSession[]) {
  const groups = new Map<string,{key:string;label:string;rows:TrainingDetailedSession[]}>();
  const seen=new Set<string>();
  for(const row of rows){
    const identity=JSON.stringify([row.participantId,row.id]);
    if(!row.id || seen.has(identity) || row.participantType==='bot')continue;seen.add(identity);
    const cfg=row.config||{};
    const exercise=String(row.metrics?.exerciseId||cfg.exerciseId||'');
    const rules=configFields.flatMap(k=>cfg[k] == null ? [] : [[k,cfg[k]]]);
    const hasIdentity=exercise || rules.length>0;
    const key=JSON.stringify([row.participantId,row.modeId,exercise,rules,hasIdentity?'':row.id]);
    const title=TRAINING_EXERCISE_CATALOG.find(x=>x.id===exercise)?.title||String(row.metrics?.exerciseTitle||'')||trainingConfigSummary(row.modeId,cfg);
    const label=`${trainingModeLabel(row.modeId)} · ${title}${!hasIdentity?' · configuration inconnue':''}`;
    const group=groups.get(key)||{key,label,rows:[]};group.rows.push(row);groups.set(key,group);
  }
  return [...groups.values()].map(g=>({...g,rows:g.rows.sort((a,b)=>b.endedAt-a.endedAt)})).sort((a,b)=>(b.rows[0]?.endedAt??0)-(a.rows[0]?.endedAt??0));
}
export function comparisonImpactRow(row:TrainingDetailedSession):TrainingDetailedSession {
  // Legacy CHALLENGE recorded one event per dart, not an array of visits.
  // Convert only explicit segment/multiplier data, without deriving a hit from score or objective.
  const raw=row.visitHistory;
  if(row.modeId!=='training_challenges'||!Array.isArray(raw)||!raw.length)return row;
  const isArcade=raw.every(v=>typeof v?.zone==='string');
  const isClassic=raw.every(v=>typeof v?.hit==='string');
  if(!isArcade&&!isClassic)return row;
  // Arcade and newly stored classic records contain one participant only.
  // Legacy classic rows may use a local alias, but never accept a different
  // player's events in a multi-player record.
  const onePlayer=raw.every(x=>x.pid===raw[0]?.pid);
  const entries=raw.filter(e=>!e.pid||String(e.pid)===String(row.participantId)||(!isArcade&&onePlayer&&!row.config?.comparisonPlayerCount));
  if(entries.length!==row.darts)return {...row,visitHistory:[],telemetryCoverage:'missing'};
  const visits=[];
  for(let i=0;i<entries.length;i+=3){visits.push({darts:entries.slice(i,i+3).map(e=>{const hit=isArcade?e.zone:e.hit;return hit==='25'||hit==='BULL'?{bed:'BULL'}:hit==='50'||hit==='DBULL'?{bed:'DBULL'}:hit==='MISS'?{bed:'MISS'}:{bed:hit==='G'||hit==='P'?'S':hit,segment:e.segment};})});}
  return {...row,visitHistory:visits,telemetryCoverage:row.telemetryCoverage==='missing'||row.telemetryCoverage==='partial'?row.telemetryCoverage:undefined};
}
export function compareSessionImpacts(row:TrainingDetailedSession){return analyzeTrainingImpacts([comparisonImpactRow(row)]);}
export function comparisonPrecision(row:TrainingDetailedSession):{label:string;value:number}|null{
  const id=String(row.metrics?.exerciseId||row.config?.exerciseId||'');
  const exercise=TRAINING_EXERCISE_CATALOG.find(e=>e.id===id);
  if(row.modeId==='training_clock'){
    const mode=row.config?.mode as ClockMode,targets=row.metrics?.targetsCompleted;
    if(!row.darts||typeof targets!=='number'||compareSessionImpacts(row).exact!==1)return null;
    const visits=row.visitHistory?.length?row.visitHistory:row.telemetry?.visits;
    if(!Array.isArray(visits))return null;
    const labels=visits.flatMap(v=>v.darts.map((d:any)=>['S','D','T'].includes(d.bed)?`${d.bed}${d.segment??d.value}`:d.bed));
    const result=analyzeClockSequence(mode,labels,{darts:row.darts,hits:row.hits,targets});
    return result?{label:`Horloge · ${mode}`,value:100*result.hits/result.darts}:null;
  }
  if(row.modeId==='training_repeat_master'||row.modeId==='training_super_bull'){
    const impacts=compareSessionImpacts(row);
    if(impacts.exact!==1||!row.darts)return null;
    const target=row.modeId==='training_super_bull'?'BULL25 + BULL50':String(row.config?.target||'').toUpperCase();
    const segment=/^([SDT])([1-9]|1[0-9]|20)$/.exec(target);
    const hits=target==='BULL25 + BULL50'?impacts.beds.BULL+impacts.beds.DBULL:target==='BULL'?impacts.beds.BULL:target==='DBULL'?impacts.beds.DBULL:segment?impacts.segments[Number(segment[2])-1][segment[1] as 'S'|'D'|'T']:null;
    if(hits===null||hits!==row.hits)return null;
    return {label:target,value:100*hits/row.darts};
  }
  if(row.modeId!=='training_lab'||exercise?.engine!=='target_hits'||!exercise.target||row.metrics?.precisionUnavailable===true||Number(row.metrics?.aggregatedDarts||0)!==0||!Number.isInteger(row.darts)||row.darts<=0||!Number.isInteger(row.hits)||row.hits<0||row.hits>row.darts)return null;
  const measured=row.metrics?.accuracyPct;
  if(typeof measured!=='number'||!Number.isFinite(measured)||Math.abs(measured-100*row.hits/row.darts)>1)return null;
  return {label:exercise.target,value:100*row.hits/row.darts};
}
export function comparableEquipment(rows:readonly TrainingDetailedSession[]){
  const sets=new Map<string,{name:string;rows:TrainingDetailedSession[]}>();
  for(const row of rows){if(!row.dartSet?.id)continue;const key=JSON.stringify([row.dartSet.id,row.dartSet.weightGrams??null]);const g=sets.get(key)||{name:row.dartSet.name+(row.dartSet.weightGrams?` · ${row.dartSet.weightGrams} g`:''),rows:[]};g.rows.push(row);sets.set(key,g);}
  return [...sets.values()].map(g=>{const measured=g.rows.filter(r=>comparisonPrecision(r)!==null);const darts=measured.reduce((n,r)=>n+r.darts,0);const perf=g.rows.map(r=>r.metrics?.performanceScore).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100);return {name:g.name,sessions:g.rows.length,measuredSessions:measured.length,performanceSamples:perf.length,darts,performance:perf.length?perf.reduce((a,b)=>a+b,0)/perf.length:null,precision:darts?100*measured.reduce((n,r)=>n+r.hits,0)/darts:null,successes:g.rows.filter(r=>r.success).length};});
}

/** Compare two equal-sized samples of the same exercise/configuration only. */
export function comparableRecentDelta(rows:readonly TrainingDetailedSession[], score:(rows:TrainingDetailedSession[])=>number):number|null {
  let weighted=0, count=0;
  for(const group of trainingComparisonGroups(rows)){
    const valid=group.rows.filter(r=>Number.isFinite(r.darts)&&r.darts>0);
    const n=Math.min(5,Math.floor(valid.length/2));
    if(n<2)continue;
    const recent=score(valid.slice(0,n)), prior=score(valid.slice(n,n*2));
    if(!Number.isFinite(recent)||!Number.isFinite(prior))continue;
    weighted+=(recent-prior)*n;count+=n;
  }
  return count?weighted/count:null;
}
export function precisionPeriodSummary(rows:readonly TrainingDetailedSession[]){
  const measured=rows.filter(r=>comparisonPrecision(r)!==null).slice().sort((a,b)=>b.endedAt-a.endedAt);
  const summarize=(list:TrainingDetailedSession[])=>{const darts=list.reduce((n,r)=>n+r.darts,0),hits=list.reduce((n,r)=>n+r.hits,0);return {sessions:list.length,darts,hits,rate:darts?100*hits/darts:null};};
  const size=Math.min(5,Math.floor(measured.length/2));
  const recent=summarize(measured.slice(0,size)), previous=summarize(measured.slice(size,2*size));
  return {all:summarize(measured),recent,previous,delta:size>=2&&recent.darts>=30&&previous.darts>=30&&recent.rate!==null&&previous.rate!==null?recent.rate-previous.rate:null};
}

/** Only fully recorded visits, within one comparison group. Never score a missing impact as MISS. */
export function historicalRhythm(rows:readonly TrainingDetailedSession[]) {
  const groups=trainingComparisonGroups(rows);
  const slots=Array.from({length:3},(_,i)=>({position:i+1,count:0,points:0,sumSquares:0,misses:0}));
  let sessions=0;
  if(groups.length===1)for(const row of groups[0].rows){
    // Challenge logs may interleave players and reconstruct synthetic groups of three.
    // Do not infer actual throw position from such logs.
    if(row.modeId==='training_clock')continue;
    if(row.modeId==='training_challenges'&&row.visitHistory?.some(v=>typeof v?.hit==='string'||typeof v?.zone==='string'))continue;
    const a=compareSessionImpacts(row);if(a.exact!==1)continue;sessions++;
    a.positions.forEach((p,i)=>{const s=slots[i];s.count+=p.known;s.points+=p.points;s.sumSquares+=p.sumSquares;s.misses+=p.misses;});
  }
  return {sessions,slots:slots.map(s=>({...s,average:s.count?s.points/s.count:null,deviation:s.count>=2?Math.sqrt(Math.max(0,s.sumSquares/s.count-(s.points/s.count)**2)):null,missRate:s.count?100*s.misses/s.count:null}))};
}

export type EquipmentSample = {
  key:string; name:string; sessions:number;
};
const equipmentKey=(r:TrainingDetailedSession)=>r.dartSet?.id?JSON.stringify([r.dartSet.id,r.dartSet.weightGrams??null]):null;
export function equipmentOptions(rows:readonly TrainingDetailedSession[]):EquipmentSample[] {
  const groups=trainingComparisonGroups(rows);
  if(groups.length!==1)return [];
  const sets=new Map<string,EquipmentSample>();
  for(const row of groups[0].rows){
    const key=equipmentKey(row);if(!key||!row.dartSet)continue;
    const existing=sets.get(key);
    if(existing)existing.sessions++;
    else sets.set(key,{key,name:row.dartSet.name+(row.dartSet.weightGrams!=null?` · ${row.dartSet.weightGrams} g`:' · poids inconnu'),sessions:1});
  }
  return [...sets.values()];
}
/** Equal numbers of recent, measurable sessions per set and per metric.
 * Descriptive only: a difference is not evidence that the hardware caused it. */
export function pairedEquipmentComparison(rows:readonly TrainingDetailedSession[],left:string,right:string){
  const groups=trainingComparisonGroups(rows);
  if(groups.length!==1||!left||!right||left===right)return null;
  const sets=equipmentOptions(groups[0].rows);
  const a=sets.find(x=>x.key===left),b=sets.find(x=>x.key===right);
  if(!a||!b)return null;
  const lists=[left,right].map(key=>groups[0].rows.filter(r=>equipmentKey(r)===key));
  const performance=(r:TrainingDetailedSession):number|null=>{
    const v=r.metrics?.performanceScore;
    return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100?v:null;
  };
  const eligiblePrecision=lists.map(list=>list.filter(r=>comparisonPrecision(r)!==null));
  const eligiblePerformance=lists.map(list=>list.filter(r=>performance(r)!==null));
  const precisionN=Math.min(5,...eligiblePrecision.map(x=>x.length));
  const performanceN=Math.min(5,...eligiblePerformance.map(x=>x.length));
  const successN=Math.min(5,...lists.map(x=>x.length));
  const sides=[a,b].map((set,i)=>{
    const precisionRows=eligiblePrecision[i].slice(0,precisionN);
    const performanceRows=eligiblePerformance[i].slice(0,performanceN);
    const darts=precisionRows.reduce((n,r)=>n+r.darts,0),hits=precisionRows.reduce((n,r)=>n+r.hits,0);
    return {...set,darts,hits,precision:darts?100*hits/darts:null,
      performance:performanceN?performanceRows.reduce((n,r)=>n+performance(r)!,0)/performanceN:null,
      successes:lists[i].slice(0,successN).filter(r=>r.success).length,
      lastUsed:lists[i][0].endedAt};
  });
  const deltaPrecision=precisionN>=2&&sides.every(x=>x.darts>=30)&&sides[0].precision!==null&&sides[1].precision!==null?sides[1].precision-sides[0].precision:null;
  const deltaPerformance=performanceN>=2&&sides[0].performance!==null&&sides[1].performance!==null?sides[1].performance-sides[0].performance:null;
  return {sides,precisionN,performanceN,successN,deltaPrecision,deltaPerformance};
}
