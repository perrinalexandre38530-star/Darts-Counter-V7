import React from 'react';
import { trainingTargetDiagnostics, recommendedTargetExercise } from '../stats/trainingTargetDiagnostics';
import type { TrainingDetailedSession } from '../stats/trainingStatsHub';
import { TRAINING_FAMILY_META } from '../catalog/trainingExerciseCatalog';
import HubGlyph from './TrainingHubGlyph';
import './trainingResponsive.css';
const labels={insufficient:'À confirmer',work:'À travailler',consolidate:'À consolider',achieved:'Objectif atteint'};
const displayTarget=(target:string)=>target==='BULL'?'BULL25':target==='DBULL'?'BULL50':target;
export default function TrainingTargetDiagnostics({rows,onExercise}:{rows:TrainingDetailedSession[];onExercise?:(id:string)=>void}) {
  const data=React.useMemo(()=>trainingTargetDiagnostics(rows),[rows]);
  const [bed,setBed]=React.useState('all');
  const [page,setPage]=React.useState(0);
  const [status,setStatus]=React.useState<'all'|'work'|'consolidate'|'achieved'|'insufficient'>('all');
  const filtered=data.filter(r=>(status==='all'||r.status===status)&&(bed==='all'||(bed==='bull'?r.target.includes('BULL'):r.target.startsWith(bed)&&!r.target.includes('BULL'))));
  const pages=Math.max(1,Math.ceil(filtered.length/5));const current=Math.min(page,pages-1);
  const priority=data.find(r=>r.status==='work');
  const suggested=priority&&recommendedTargetExercise(priority,rows);
  const measured=data.filter(r=>r.status!=='insufficient').length;
  return <section className="mssTrainingHistoryCompare mssTrainingTargetDiagnostics">
    <div className="mssTrainingP16Hero"><HubGlyph name="precision" size={32}/><div><small>CIBLES MESURÉES</small><strong>{measured}</strong></div><div><small>PRIORITÉ AWENA</small><strong>{priority?displayTarget(priority.target):'—'}</strong></div></div>
    {onExercise&&suggested&&<button type="button" className="mssTrainingSkillLinkP18" onClick={()=>onExercise(suggested.id)}><HubGlyph name="precision" size={26}/><span><small>EXERCICE CONSEILLÉ</small><b>{suggested.title}</b></span><span>›</span></button>}
    <label className="mssTrainingP28Filter">Afficher<select value={status} onChange={e=>{setStatus(e.target.value as typeof status);setPage(0);}}><option value="all">Toutes les cibles</option>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <div className="mssTrainingP16BedNav" aria-label="Multiplicateur">{([['all','TOUT'],['S','S'],['D','D'],['T','T'],['bull','BULL']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={bed===id} onClick={()=>{setBed(id);setPage(0)}}>{label}</button>)}</div>
    {filtered.length?filtered.slice(current*5,current*5+5).map(r=><div key={`${r.family}:${r.target}`} className="mssTrainingP16TargetRow mssTrainingP24TargetRow" data-status={r.status} data-bed={r.target==="BULL"?"BULL":r.target==="DBULL"?"DBULL":r.target.slice(0,1)}><div><strong>{displayTarget(r.target)}</strong><small>{TRAINING_FAMILY_META[r.family].label}</small><small>{r.hits}/{r.darts} · {r.sessions} séance(s)</small></div><div><b>{r.rate.toFixed(1)} %</b><div className="mssTrainingP16TargetTrack"><i style={{width:`${Math.min(100,r.rate)}%`}}/><em style={{left:`${Math.min(100,r.reference)}%`}}/></div><small>Réf. {r.reference.toFixed(1)} %</small></div><span>{labels[r.status]}</span></div>):<p>Aucune tentative mesurée pour cette catégorie.</p>}
    {pages>1&&<div className="mssTrainingP17Pages"><button type="button" aria-label="Page précédente" disabled={current===0} onClick={()=>setPage(current-1)}>‹</button><span>{current+1} / {pages}</span><button type="button" aria-label="Page suivante" disabled={current===pages-1} onClick={()=>setPage(current+1)}>›</button></div>}
    <details className="mssTrainingSectorDetails"><summary>Comment lire ces résultats ?</summary><p>Six séances récentes maximum par cible et compétence. Deux séances et 30 fléchettes au minimum pour confirmer une référence. Le repère correspond à l’objectif moyen des exercices joués, pas à un niveau professionnel. Les cibles jamais visées et les scores agrégés ne sont pas évalués. Une même cible peut être travaillée dans plusieurs compétences.</p></details>
  </section>;
}
