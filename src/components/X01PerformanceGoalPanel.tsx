import React from 'react';
import { createPerformanceGoal, evaluatePerformanceGoal, readPerformanceGoal, removePerformanceGoal, savePerformanceGoal, type PerformanceGoal } from '../lib/x01PerformanceGoals';
import type { PerformancePlan } from '../lib/x01PerformanceCoach';
import type { ProFilter, ProSample } from '../lib/x01ProLongitudinal';

type Props={profileId:string;filter:ProFilter;plan:PerformancePlan|null;rows:ProSample[];scanned:number;total:number;failed:number;lang:string;onTrain?:(plan:PerformancePlan)=>void};
export default function X01PerformanceGoalPanel({profileId,filter,plan,rows,scanned,total,failed,lang,onTrain}:Props){
  const fr=lang.startsWith('fr'),tr=(a:string,b:string)=>fr?a:b;
  const [goal,setGoal]=React.useState<PerformanceGoal|null>(null);
  const [error,setError]=React.useState(false);
  const [loaded,setLoaded]=React.useState(false);
  const [confirm,setConfirm]=React.useState(false);
  const refresh=React.useCallback(()=>{try{setGoal(readPerformanceGoal(profileId,filter));setError(false);}catch{setError(true);setGoal(null);}finally{setLoaded(true);}},[profileId,filter]);
  React.useEffect(()=>{refresh();const handler=()=>refresh();window.addEventListener('storage',handler);return()=>window.removeEventListener('storage',handler);},[refresh]);
  const format=(n:number|null)=>n==null?'—':n.toLocaleString(fr?'fr-FR':'en-GB',{maximumFractionDigits:1,minimumFractionDigits:1});
  const label=(m:PerformancePlan['metric'])=>({avg3:'AVG 3D',doubleRate:tr('Doubles confirmés','Confirmed doubles'),checkout:tr('Finish / volée','Checkout / visit'),pressureRate:tr('Finish sous pression','Checkout under pressure')})[m];
  // The loader stops after 100 eligible rows. If the oldest row is newer than the goal,
  // we cannot prove we have its first observation window. Never declare success then.
  const coverage=!!goal&&!filter.includeEstimated&&failed===0&&(scanned>=total||rows.some(r=>r.date<goal.createdAt));
  const progress=goal?evaluatePerformanceGoal(goal,rows,coverage):null;
  const suffix=goal?.plan.metric==='avg3'?'':' %';
  const units=progress?.unit==='matches'?tr('matchs','matches'):progress?.unit==='attempts'?tr('tentatives qualifiées','qualified attempts'):tr('occasions','opportunities');
  return <section className="xpl-performance-plan xpl-goal">
    <h3>{tr('MON OBJECTIF X01 PRO','MY X01 PRO GOAL')}</h3>
    {!loaded?<p role="status">{tr('Chargement…','Loading…')}</p>:error?<><p role="alert">{tr('Objectif indisponible : stockage local inaccessible ou données invalides. Rien n’a été écrasé.','Goal unavailable: local storage inaccessible or invalid data. Nothing was overwritten.')}</p><button type="button" onClick={refresh}>{tr('Réessayer','Retry')}</button></>:goal&&progress?<>
      <p className="xpl-goal-date">{label(goal.plan.metric)} · {new Date(goal.createdAt).toLocaleDateString(lang)}</p>
      <div className="xpl-goal-values">{[[tr('Référence','Baseline'),format(goal.plan.baseline)+suffix],[tr('Actuel','Current'),progress.status==='partial'?'—':progress.value==null?'—':format(progress.value)+suffix],[tr('Objectif','Target'),format(goal.target)+suffix]].map(([l,v])=><div key={l}><small>{l}</small><b>{v}</b></div>)}</div>
      <div className="xpl-goal-track" role="progressbar" aria-label={tr('Collecte des données','Evidence collection')} aria-valuenow={progress.status==='partial'?0:Math.min(progress.count,progress.minimum)} aria-valuemin={0} aria-valuemax={progress.minimum}><span style={{width:`${progress.status==='partial'?0:Math.min(100,100*progress.count/progress.minimum)}%`}}/></div>
      <p role="status" className="xpl-note">{progress.status==='partial'?tr('Données partielles. Désactive les estimations et actualise ; si l’historique est tronqué, aucun résultat ne sera certifié.','Partial data. Disable estimates and refresh; truncated history cannot certify results.'):`${progress.count}/${progress.minimum} ${units} · ${progress.status==='achieved'?tr('OBJECTIF ATTEINT','GOAL ACHIEVED'):progress.status==='review'?tr('BILAN : objectif non atteint','REVIEW: goal not reached'):tr('COLLECTE EN COURS','COLLECTING')}`}</p>
      <p className="xpl-note">{tr('Première fenêtre de matchs exacts après la création. Les données manquantes ne valent pas zéro.','First window of exact matches after creation. Missing data is not zero.')}</p>
      {onTrain&&<button type="button" onClick={()=>onTrain(goal.plan)}>{tr('REPRENDRE LE PROGRAMME INITIAL','REOPEN ORIGINAL PROGRAM')}</button>}
      {progress.nextPlan&&onTrain&&<><h3>{tr('PROGRAMME ACTUALISÉ','UPDATED PROGRAM')}</h3><p>{progress.nextPlan.reason}</p><button type="button" onClick={()=>onTrain(progress.nextPlan!)}>{tr('OUVRIR LA NOUVELLE RECOMMANDATION','OPEN UPDATED RECOMMENDATION')}</button></>}
      {confirm?<><p>{tr('Retirer cet objectif de cet appareil ? Le programme et les matchs seront conservés.','Remove this goal from this device? Training and matches are kept.')}</p><button type="button" onClick={()=>{try{removePerformanceGoal(profileId,filter);setGoal(null);setConfirm(false);}catch{setError(true);}}}>{tr('CONFIRMER LE RETRAIT','CONFIRM REMOVAL')}</button><button type="button" onClick={()=>setConfirm(false)}>{tr('Annuler','Cancel')}</button></>:<button type="button" onClick={()=>setConfirm(true)}>{tr('RETIRER L’OBJECTIF','REMOVE GOAL')}</button>}
    </>:<><p>{tr('Enregistre une cible à partir de tes matchs exacts. Elle ne changera pas automatiquement avec les recommandations.','Save a target based on exact matches. It will not change automatically with advice.')}</p><button type="button" disabled={!plan||filter.includeEstimated} onClick={()=>{if(!plan)return;try{const g=createPerformanceGoal(plan);if(!g)throw new Error('Invalid goal');savePerformanceGoal(g,profileId,filter);setGoal(g);}catch{setError(true);}}}>{tr('ENREGISTRER L’OBJECTIF PROPOSÉ','SAVE SUGGESTED GOAL')}</button></>}
    <p className="xpl-note">{tr('Enregistrement local sur cet appareil · par profil et format · non synchronisé.','Saved locally on this device · per profile and format · not synced.')}</p>
  </section>;
}
