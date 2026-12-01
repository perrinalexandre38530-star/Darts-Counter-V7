import type {TrainingDetailedSession} from './trainingStatsHub';
import {measuredScore} from './trainingPlayInsights';
import {comparisonPrecision,trainingComparisonGroups} from './trainingHistoryCompare';
export function summarizeExercise(rows:readonly TrainingDetailedSession[],profileId:string,exerciseId:string){
 const matching=rows.filter(r=>profileId&&r.participantId===profileId&&r.participantType==='player'&&r.modeId==='training_lab'&&String(r.metrics?.exerciseId||r.config?.exerciseId||'')===exerciseId&&!(r.metrics?.exerciseId&&r.config?.exerciseId&&r.metrics.exerciseId!==r.config.exerciseId)&&Number.isFinite(r.endedAt)&&Number.isFinite(r.darts)&&r.darts>0);
 const valid=trainingComparisonGroups(matching).flatMap(g=>g.rows).sort((a,b)=>b.endedAt-a.endedAt);
 const last=valid[0];
 // Only compare with the configuration of the latest attempt.
 const comparable=last?trainingComparisonGroups(valid).find(g=>g.rows.some(r=>r.id===last.id))?.rows||[]:[];
 const measured=comparable.flatMap(r=>{const score=measuredScore(r.metrics?.performanceScore);return score===null?[]:[score];});
 const precision=last?comparisonPrecision(last):null;
 const recent=measured.slice(0,5);
 const thresholds=[55,65,75,85,95];
 const required=Math.max(2,Math.floor(recent.length/2)+1);
 const confirmed=thresholds.filter(t=>recent.filter(v=>v>=t).length>=required).at(-1)??0;
 const target=thresholds.find(t=>t>confirmed)??95;
 const objective={target,confirmed,attempts:recent.length,passes:recent.filter(v=>v>=target).length,required};
 const ordered=recent.slice().sort((a,b)=>a-b);
 const center=Math.floor(ordered.length/2);
 const regularity={samples:recent.length,median:ordered.length?(ordered.length%2?ordered[center]:(ordered[center-1]+ordered[center])/2):null,range:ordered.length>=3?ordered[ordered.length-1]-ordered[0]:null};
 return {objective,regularity,attempts:valid.length,comparableAttempts:comparable.length,measuredAttempts:measured.length,bestPerformance:measured.length?Math.max(...measured):null,lastPerformance:last?measuredScore(last.metrics?.performanceScore):null,lastAccuracy:precision?Math.round(precision.value):null,lastSuccess:last?.success===true,lastMetricLabel:String(last?.metrics?.objectiveMetric||''),lastMetricValue:last?.metrics?.objectiveValue==null?'':String(last.metrics.objectiveValue),lastEndedAt:last?.endedAt||0};
}
