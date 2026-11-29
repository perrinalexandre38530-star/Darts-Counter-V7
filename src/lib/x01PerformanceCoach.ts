import { aggregateProSamples, type ProSample, type ProFilter } from './x01ProLongitudinal';
import { TRAINING_EXERCISE_CATALOG, isTrainingProgramExercise, type TrainingExerciseFamily } from '../training/catalog/trainingExerciseCatalog';
import type { TrainingProgramDefinition } from '../training/catalog/trainingProgramCatalog';

export type PerformancePlan = {profileId:string; program:TrainingProgramDefinition; reason:string; goal:string; evidence:string; sampleCount:number; baseline:number; metric:'avg3'|'doubleRate'|'checkout'|'pressureRate'; filter:ProFilter};
const allowed=TRAINING_EXERCISE_CATALOG.filter(isTrainingProgramExercise);
const exercise=(id:string)=>allowed.find(e=>e.id===id);
const round=(n:number)=>Math.round(n*10)/10;
const format=(n:number)=>String(round(n));
export const performanceProgramPrefix=(filter:ProFilter)=>`x01_pro_${filter.startScore}_${filter.variant}_${filter.outMode}_${filter.scope}_`;
export function buildPerformancePlan(profileId:string, rows:ProSample[], filter:ProFilter):PerformancePlan|null {
  const exact=rows.filter(r=>!r.estimated).sort((a,b)=>b.date-a.date);
  if(!profileId||exact.length<5)return null;
  const a=aggregateProSamples(exact);
  const weak=a.targets.filter(t=>t.attempts>=10&&t.rate!=null&&t.rate<40).sort((x,y)=>x.rate!-y.rate!||y.attempts-x.attempts)[0];
  let family:TrainingExerciseFamily='scoring', metric:PerformancePlan['metric']='avg3', baseline=a.avg3??0;
  let reason='Entretenir le scoring sur des séries comparables.', evidence=`${exact.length} matchs exacts · AVG3 ${format(baseline)}`, goal=`Viser ${format(Math.min(180,baseline+3))} de moyenne sur les prochains matchs comparables.`;
  let ids=['s20_12_hits','score_300_18','score_450_21','repeat_t20_6'];
  // Checkout exercises in the catalogue are double-out exercises. Never prescribe them as an analysis of single/master out.
  if(filter.outMode==='double'&&a.qualifiedMatches>=3&&a.doubleAttempts>=20&&a.doubleRate!=null&&(a.doubleRate<30||weak)){
    family='doubles'; metric='doubleRate'; baseline=a.doubleRate;
    const target=weak?(weak.target===25?'DBULL':`D${weak.target}`):'D16';
    const specific=allowed.find(e=>e.engine==='target_hits'&&e.target===target&&e.family===(target==='DBULL'?'bull':'doubles'))?.id;
    ids=['s20_12_hits',specific||'double_clock','d20_8_hits','checkout_32'];
    reason=weak?`Priorité ${target} : ${weak.successes}/${weak.attempts} doubles confirmés. ${specific?'Exercice ciblé.':'Pas de drill isolé compatible : horloge des doubles.'}`:'Renforcer les doubles de finition.';
    evidence=`${a.doubleSuccesses}/${a.doubleAttempts} doubles · ${a.qualifiedMatches} matchs qualifiés · ${format(baseline)} %`;
    goal=`Viser ${format(Math.min(100,baseline+5))} % de réussite globale aux doubles, sur au moins 20 nouvelles tentatives entièrement qualifiées.`;
  }else if(filter.outMode==='double'&&a.pressureN>=10&&a.freeN>=10&&a.pressureRate!=null&&a.freeRate!=null&&a.freeRate-a.pressureRate>=10){
    family='checkout';metric='pressureRate';baseline=a.pressureRate;ids=['checkout_40','checkout_61','checkout_81','checkout_121'];reason='Écart de finition en situation de pression. Répéter des sorties en trois fléchettes ; vérifier ensuite en duel réel.';evidence=`${format(baseline)} % sous pression (${a.pressureN} occasions) contre ${format(a.freeRate)} % sans pression (${a.freeN}).`;goal=`Viser ${format(Math.min(100,baseline+5))} % sous pression sur au moins 10 nouvelles occasions.`;
  }else if(filter.outMode==='double'&&a.opportunities>=20&&a.checkout!=null&&a.checkout<25){
    family='checkout';metric='checkout';baseline=a.checkout;ids=['checkout_32','checkout_52','checkout_61','checkout_do_85'];reason='Travailler les routes de sortie et les mises en position.';evidence=`${a.finishes}/${a.opportunities} volées avec sortie possible · ${format(baseline)} %`;goal=`Viser ${format(Math.min(100,baseline+5))} % de sorties par volée sur au moins 20 nouvelles occasions.`;
  }else if(exact.length>=20){
    const recent=aggregateProSamples(exact.slice(0,10)).avg3,previous=aggregateProSamples(exact.slice(10,20)).avg3;
    if(recent!=null&&previous!=null&&recent-previous<=-5){family='regularity';metric='avg3';baseline=recent;ids=['score_300_18','repeat_t20_6','switch_20_19_18','score_450_21'];reason='Reprendre une routine de scoring et de switch.';evidence=`AVG3 des 10 derniers : ${format(recent)} · 10 précédents : ${format(previous)}.`;goal=`Viser ${format(Math.min(180,recent+3))} de moyenne sur les 10 prochains matchs comparables.`;}
  }
  ids=[...new Set(ids)].filter(id=>!!exercise(id));
  if(ids.length<2)return null;
  return {profileId,program:{id:`${performanceProgramPrefix(filter)}${family}_${ids.join('_')}`,title:`AWENA X01 PRO — ${family.toUpperCase()}`,subtitle:'Séance issue des matchs X01 compatibles · durée indicative',durationMin:15,level:'Coach',exerciseIds:ids,focusFamily:family},reason,goal,evidence,sampleCount:exact.length,baseline,metric,filter:{...filter,includeEstimated:false}};
}
/** Route payload is accepted only for the active account and existing program engines. */
export function acceptPerformancePlan(value:unknown,profileId:string):PerformancePlan|null {
  const p=value as PerformancePlan|undefined;
  if(!p||!profileId||p.profileId!==profileId||!p.program||!Array.isArray(p.program.exerciseIds)||p.program.exerciseIds.length<2||p.program.exerciseIds.length>8||!p.program.exerciseIds.every(id=>typeof id==='string'&&!!exercise(id))||typeof p.program.id!=='string'||!p.program.id.startsWith('x01_pro_')||p.program.durationMin!==15)return null;
  return p;
}
export function periodComparison(rows:ProSample[],days:number,now:number){
  const period=days*86400000, exact=rows.filter(r=>!r.estimated);
  const current=aggregateProSamples(exact.filter(r=>r.date>now-period&&r.date<=now));
  const previous=aggregateProSamples(exact.filter(r=>r.date>now-2*period&&r.date<=now-period));
  return {current,previous};
}
export function trainingMatchComparison(rows:ProSample[],endedAt:number,days=7,now=Date.now()){
  if(!Number.isFinite(endedAt)||endedAt<=0||endedAt>now)return null;
  const period=days*86400000,exact=rows.filter(r=>!r.estimated);
  return {before:aggregateProSamples(exact.filter(r=>r.date>endedAt-period&&r.date<endedAt)),after:aggregateProSamples(exact.filter(r=>r.date>endedAt&&r.date<=Math.min(now,endedAt+period))),complete:now>=endedAt+period};
}

/** Observed hit frequencies, never inferred aim or accuracy. */
export function observedScoringSectors(rows:ProSample[]){
  const counts=Array.from({length:20},(_,i)=>({sector:i+1,hits:0,triples:0}));
  for(const r of rows){if(r.estimated||!r.sectorHits)continue;counts.forEach((c,i)=>{const h=r.sectorHits?.[i]||[];c.hits+=(h[0]||0)+(h[1]||0)+(h[2]||0);c.triples+=h[2]||0;});}
  return counts.filter(c=>c.hits>0).sort((a,b)=>b.hits-a.hits||b.triples-a.triples||a.sector-b.sector);
}
