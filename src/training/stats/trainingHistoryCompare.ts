import type { TrainingDetailedSession } from './trainingStatsHub';
import { trainingConfigSummary, trainingModeLabel } from '../lib/trainingConfigSummary';
import { TRAINING_EXERCISE_CATALOG } from '../catalog/trainingExerciseCatalog';
import { analyzeTrainingImpacts } from './trainingImpactStats';

// Only explicit historical rule values; do not group legacy unknown exercises as equivalent.
const configFields = ['mode','variant','variantId','target','targets','goal','maxDarts','dartLimit','rounds','visits','seconds','avg','preset','mistakesAllowed','hardcore','startScore','start','outMode','inMode','checkoutScore','rule','challengeTarget','challengeRule','challengeId','exerciseType','groupingHits','groupingMin','groupingMax','doublesTargets','sequence','bonusTarget','arcadeId','catalogChallengeId','catalogLine','catalogAssignments','catalogGhost','comparisonPlayerCount','catalogVariant','catalogRounds','catalogTarget','catalogStep','catalogMin','catalogMax','catalogLives','catalogSeed','chainVariant','chainFormat','chainDarts','chainGoal','clockIncludeBull','clockScoreMode','halfItStartScore','sequenceObjectives','sequenceScoreMode','doublesBonusTarget','doublesTargetMode'] as const;
export function trainingComparisonGroups(rows: readonly TrainingDetailedSession[]) {
  const groups = new Map<string,{key:string;label:string;rows:TrainingDetailedSession[]}>();
  const seen=new Set<string>();
  for(const row of rows){
    if(!row.id || seen.has(row.id) || row.participantType==='bot')continue;seen.add(row.id);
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
  if(row.modeId!=='training_lab'||exercise?.engine!=='target_hits'||!exercise.target||row.metrics?.precisionUnavailable===true||Number(row.metrics?.aggregatedDarts||0)!==0||!Number.isInteger(row.darts)||row.darts<=0||!Number.isInteger(row.hits)||row.hits<0||row.hits>row.darts)return null;
  const measured=row.metrics?.accuracyPct;
  if(typeof measured!=='number'||!Number.isFinite(measured)||Math.abs(measured-100*row.hits/row.darts)>1)return null;
  return {label:exercise.target,value:100*row.hits/row.darts};
}
export function comparableEquipment(rows:readonly TrainingDetailedSession[]){
  const sets=new Map<string,{name:string;rows:TrainingDetailedSession[]}>();
  for(const row of rows){if(!row.dartSet?.id)continue;const key=JSON.stringify([row.dartSet.id,row.dartSet.weightGrams??null]);const g=sets.get(key)||{name:row.dartSet.name+(row.dartSet.weightGrams?` · ${row.dartSet.weightGrams} g`:''),rows:[]};g.rows.push(row);sets.set(key,g);}
  return [...sets.values()].map(g=>{const measured=g.rows.filter(r=>comparisonPrecision(r)!==null);const darts=measured.reduce((n,r)=>n+r.darts,0);const perf=g.rows.map(r=>r.metrics?.performanceScore).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100);return {name:g.name,sessions:g.rows.length,darts,performance:perf.length?perf.reduce((a,b)=>a+b,0)/perf.length:null,precision:darts?100*measured.reduce((n,r)=>n+r.hits,0)/darts:null,successes:g.rows.filter(r=>r.success).length};});
}
