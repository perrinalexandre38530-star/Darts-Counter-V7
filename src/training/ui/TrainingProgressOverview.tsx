import React from 'react';
import { buildTrainingProgressOverview, trainingPeriods, type TrainingPeriod } from '../stats/trainingProgressOverview';
import { getTrainingDetailedSessions, type TrainingDetailedSession } from '../stats/trainingStatsHub';
import { TRAINING_FAMILY_META, type TrainingExerciseFamily } from '../catalog/trainingExerciseCatalog';
import HubGlyph from './TrainingHubGlyph';
import './trainingResponsive.css';

type Props={rows:TrainingDetailedSession[];profileId:string|null;initialTab?:'progress'|'records';accent?:'green'|'coral'};
const date=(ms:number)=>new Date(ms).toLocaleDateString(undefined,{day:'numeric',month:'short'});
export default function TrainingProgressOverview({rows,profileId,initialTab='progress',accent='coral'}:Props){
 const [tab,setTab]=React.useState(initialTab);
 const [days,setDays]=React.useState<TrainingPeriod>(30);
 const [family,setFamily]=React.useState<TrainingExerciseFamily|'all'>('all');
 const [difficulty,setDifficulty]=React.useState(0);
 const [page,setPage]=React.useState(0);
 const [recordType,setRecordType]=React.useState<"best"|"regularity">("best");
 const data=React.useMemo(()=>buildTrainingProgressOverview(rows,profileId,days),[rows,profileId,days]);
 const records=data.records.filter(r=>(family==='all'||r.family===family)&&(!difficulty||r.difficulty===difficulty)&&(recordType==="best"||r.regularity!==null)).sort((a,b)=>recordType==="regularity" ? b.regularity!.floor-a.regularity!.floor || a.regularity!.range-b.regularity!.range || b.regularity!.date-a.regularity!.date : b.date-a.date);
 const pageCount=Math.max(1,Math.ceil(records.length/5));const safePage=Math.min(page,pageCount-1);
 const max=Math.max(1,...data.activity.map(a=>a.count));
 return <section className="mssTrainingP17Overview" data-accent={accent}>
  <nav className="mssTrainingP17Tabs" aria-label="Progression et records">{([['progress','progress','ÉVOLUTION'],['records','records','RECORDS']] as const).map(([id,icon,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}><HubGlyph name={icon} size={24}/><b>{label}</b></button>)}</nav>
  {!profileId?<p>Choisis un profil pour consulter ses résultats.</p>:tab==='progress'?<>
   <div className="mssTrainingP17Periods" aria-label="Période">{trainingPeriods.map(n=><button type="button" key={n} aria-pressed={days===n} onClick={()=>setDays(n)}>{n} J</button>)}</div>
   <div className="mssTrainingP17Metrics"><div><HubGlyph name="history" size={23}/><strong>{data.sessions}</strong><small>Exercices terminés</small></div><div><HubGlyph name="precision" size={23}/><strong>{data.darts}</strong><small>Fléchettes</small></div><div><HubGlyph name="week" size={23}/><strong>{data.activeDays}</strong><small>Jours actifs</small></div></div>
   <div className="mssTrainingP17Card"><h3>ACTIVITÉ</h3><div className="mssTrainingP17Activity" role="img" aria-label={`Activité : ${data.activity.map(a=>`${date(a.from)} – ${date(a.to)} : ${a.count}`).join('; ')}`}>{data.activity.map((a,i)=><div key={i}><b>{a.count}</b><div><i style={{height:`${a.count/max*100}%`}}/></div><small>{date(a.to)}</small></div>)}</div><small>{data.previousSessions} exercices pendant la période précédente</small></div>
   <div className="mssTrainingP17Card"><h3>PERFORMANCE COMPARABLE</h3><strong className="mssTrainingP17Value" data-negative={data.delta!==null&&data.delta<0}>{data.delta===null?'À mesurer':`${data.delta>0?'+':''}${data.delta.toFixed(1)} pts`}</strong><small>{data.delta===null?'Pas encore assez de résultats comparables.':`${data.comparableGroups} configuration(s) · ${data.samples} résultats par période`}</small><details><summary>Comment est calculée l’évolution ?</summary><p>Deux périodes consécutives de {days} jours. Seuls les résultats mesurés du même exercice et de la même configuration sont comparés, avec 2 à 5 résultats dans chaque période. Les activités sans score mesuré comptent dans le volume, pas dans la tendance.</p></details></div>
  </>:<>
   <div className="mssTrainingP17Periods mssTrainingP26RecordTypes" aria-label="Type de record"><button type="button" aria-pressed={recordType==="best"} onClick={()=>{setRecordType("best");setPage(0);}}>MEILLEUR SCORE</button><button type="button" aria-pressed={recordType==="regularity"} onClick={()=>{setRecordType("regularity");setPage(0);}}>RÉGULARITÉ</button></div>
   <div className="mssTrainingP17Filters"><label>COMPÉTENCE<select value={family} onChange={e=>{setFamily(e.target.value as typeof family);setPage(0)}}><option value="all">Toutes</option>{Object.entries(TRAINING_FAMILY_META).map(([id,m])=><option key={id} value={id}>{m.label}</option>)}</select></label><label>DIFFICULTÉ<select value={difficulty} onChange={e=>{setDifficulty(Number(e.target.value));setPage(0)}}><option value={0}>Toutes</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}</select></label></div>
   <small>{recordType==="best"?"Records personnels":"Meilleur minimum sur 5 tentatives mesurées consécutives"} · {records.length} configurations</small>
   {records.slice(safePage*5,safePage*5+5).map(r=><details key={r.key} className="mssTrainingP17Record"><summary><HubGlyph name="records" size={24}/><span><b>{r.title}</b><small>{TRAINING_FAMILY_META[r.family].label} · difficulté {r.difficulty}/5</small></span><strong>{recordType==="regularity"?r.regularity!.floor:r.best}<small>/100</small></strong></summary><div>{recordType==="regularity"&&r.regularity?<p>Du {date(r.regularity.start)} au {date(r.regularity.date)} · médiane {r.regularity.median}/100 · amplitude {r.regularity.range} pts.</p>:<p>Record du {new Date(r.date).toLocaleDateString()} · {r.measured}/{r.sessions} résultats mesurés.</p>}<p>{r.configuration}</p></div></details>)}
   {!records.length&&<p>{recordType==="regularity"?"À mesurer : cinq tentatives successives renseignées dans la même configuration sont nécessaires.":"Aucun record mesuré correspondant à ces filtres."}</p>}
   {pageCount>1&&<div className="mssTrainingP17Pages"><button type="button" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>‹</button><span>{safePage+1} / {pageCount}</span><button type="button" disabled={safePage+1===pageCount} onClick={()=>setPage(safePage+1)}>›</button></div>}
  </>}
 </section>
}
/** Used by the actual Évolution route, with the same detailed history as the centre. */
export function TrainingProgressForProfile({profileId}:{profileId:string|null}){
 const [revision,refresh]=React.useReducer((n:number)=>n+1,0);
 React.useEffect(()=>{const update=()=>refresh();const events=['dc-training-history-updated','dc-training-stats-updated','dc-background-restore-finished','focus'];events.forEach(e=>window.addEventListener(e,update));return()=>events.forEach(e=>window.removeEventListener(e,update));},[]);
 const rows=React.useMemo(()=>profileId?getTrainingDetailedSessions({participantId:profileId}):[],[profileId,revision]);
 return <TrainingProgressOverview key={profileId||'none'} profileId={profileId} rows={rows} accent="green"/>;
}
