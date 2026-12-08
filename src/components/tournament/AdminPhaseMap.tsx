import React from 'react';
import type {Tournament,TournamentMatch} from '../../lib/tournaments/types';
import {adminPhaseMap} from '../../lib/tournaments/adminPhaseMap';
export default function AdminPhaseMap({tournament,matches,onEdit,onCreate,onBracket}:{tournament:Tournament;matches:TournamentMatch[];onEdit:(index:number,planned:boolean)=>void;onCreate:()=>void;onBracket?:()=>void}){
 const {stages,plans}=adminPhaseMap(tournament,matches);
 const sourceName=(index:number|undefined)=>index===undefined?'':stages[index]?.name||'Source introuvable';
 const labels:Record<string,string>={replaced:'REMPLACÉE',waiting:'EN ATTENTE',done:'TERMINÉE',running:'EN COURS',pending:'À JOUER'};
 const [page,setPage]=React.useState(0);
 const nodes=[...stages.map(s=>({key:s.id,stage:s,plan:null})),...plans.map(p=>({key:`plan-${p.index}`,stage:null,plan:p}))];
 const current=Math.min(page,Math.max(0,Math.ceil(nodes.length/4)-1));
 return <section className="mss-p50-map" aria-label="Structure de la compétition"><header><div><small>STRUCTURE & TRANSITIONS</small><h3>Parcours de la compétition</h3></div><button type="button" onClick={onCreate}>＋ Planifier</button></header>
 <div className="mss-p50-map-grid">{nodes.slice(current*4,current*4+4).map(({key,stage:s,plan:p})=>s?<article key={key}>
 <small>{sourceName(s.source)?`↳ ${sourceName(s.source)}`:`PHASE ${s.index+1}`}</small><div className="mss-p50-map-title"><strong>{s.name}</strong><span data-state={s.status}>{labels[s.status]}</span></div><div className="mss-p50-map-meta">{s.type==='round_robin'?`${s.groups} groupe(s)`:'Élimination'} · {s.done}/{s.total} matchs</div><progress max={Math.max(1,s.total)} value={s.done} aria-label={`Progression ${s.name}`}/>{!s.replaced&&(s.role==='classification'?<button type="button" onClick={()=>onEdit(s.index,false)}>Éditer groupes & calendrier ›</button>:(s.type==='single_elim'||s.role==='repechage')&&onBracket?<button type="button" onClick={onBracket}>Éditer tableau ›</button>:<button type="button" onClick={()=>onEdit(-1,true)}>Configurer les transitions ›</button>)}</article>:p?<article key={key} className="planned"><small>↳ {sourceName(p.source)}</small><div className="mss-p50-map-title"><strong>{p.name}</strong><span data-state="waiting">PLANIFIÉE</span></div><div className="mss-p50-map-meta">Rangs {p.minRank}–{p.maxRank} · {p.groups} groupe(s) · BO{p.bestOf} {p.unit}</div><div className="mss-p50-map-meta">{p.automatic?'Automatique':'Manuelle'}{p.replace?` · Remplace ${p.replace==='ko'?'phase finale':'consolante'}`:''}</div><button type="button" onClick={()=>onEdit(p.index,true)}>Éditer la transition ›</button></article>:null)}</div>
 {nodes.length>4&&<footer><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>←</button><small>{current+1}/{Math.ceil(nodes.length/4)}</small><button type="button" disabled={(current+1)*4>=nodes.length} onClick={()=>setPage(current+1)}>→</button></footer>}</section>;
}
