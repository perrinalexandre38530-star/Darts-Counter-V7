import React from 'react';
import type { TrainingCycleSnapshot } from '../profile/trainingBlockCoach';
import type { TrainingBlockReview } from '../profile/trainingBlockReview';
import HubGlyph from './TrainingHubGlyph';

export default function TrainingCycleArchive({cycles,blocks}:{cycles:TrainingCycleSnapshot[];blocks:TrainingBlockReview[]}) {
  const [tab,setTab]=React.useState<'cycles'|'blocks'>('cycles');
  const [page,setPage]=React.useState(0);
  const [selected,setSelected]=React.useState<number|null>(null);
  const count=tab==='cycles'?cycles.length:blocks.length;
  const pages=Math.max(1,Math.ceil(count/4)),current=Math.min(page,pages-1);
  return <section className="mssTrainingP28Archive">
    <div className="mssTrainingChoiceP14">{(['cycles','blocks'] as const).map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setPage(0);setSelected(null);}}><HubGlyph name={t==='cycles'?'cycle':'library'} size={24}/>{t==='cycles'?`CYCLES (${cycles.length})`:`BLOCS (${blocks.length})`}</button>)}</div>
    {!count&&<p className="mssTrainingP28Empty">{tab==='cycles'?'Un cycle = 4 programmes terminés.':'Un bloc = 12 programmes terminés.'}</p>}
    {tab==='cycles'?cycles.slice(current*4,current*4+4).map(c=><article key={c.cycleNumber}><button type="button" className="mssTrainingP28ArchiveRow" aria-expanded={selected===c.cycleNumber} onClick={()=>setSelected(v=>v===c.cycleNumber?null:c.cycleNumber)}><HubGlyph name="cycle" size={28}/><span><b>Cycle {c.cycleNumber}</b><small>{c.sessions} séances · {c.families.length}/6 compétences</small></span><strong>{Math.round(c.average)}<small>/100</small></strong><span>›</span></button>{selected===c.cycleNumber&&<div className="mssTrainingP28ArchiveDetail"><p>Score moyen descriptif · {c.dominantLabel}</p><p>Meilleur score : {Math.round(c.bestScore)}/100</p><p>Ces résultats résument les programmes joués ; ils ne constituent pas une mesure de progression entre compositions différentes.</p></div>}</article>):blocks.slice(current*4,current*4+4).map(b=><article key={b.blockNumber}><button type="button" className="mssTrainingP28ArchiveRow" aria-expanded={selected===b.blockNumber} onClick={()=>setSelected(v=>v===b.blockNumber?null:b.blockNumber)}><HubGlyph name="library" size={28}/><span><b>Bloc {b.blockNumber}</b><small>{new Date(b.endAt).toLocaleDateString('fr-FR')} · {b.familyCoverage}/6 compétences</small></span><strong>{b.deltaVsPrevious===null?'—':`${b.deltaVsPrevious>=0?'+':''}${Math.round(b.deltaVsPrevious)}`}<small>{b.deltaVsPrevious===null?'À mesurer':'pts'}</small></strong><span>›</span></button>{selected===b.blockNumber&&<div className="mssTrainingP28ArchiveDetail"><b>{b.outcomeLabel}</b><p>{b.comparablePairs} paires comparables · score moyen descriptif {Math.round(b.average)}/100</p><p>Priorité suivante : {b.nextPriorityLabel}</p></div>}</article>)}
    {pages>1&&<div className="mssTrainingPagerP13"><button type="button" aria-label="Page précédente" disabled={current===0} onClick={()=>{setPage(current-1);setSelected(null);}}>‹</button><strong>{current+1} / {pages}</strong><button type="button" aria-label="Page suivante" disabled={current===pages-1} onClick={()=>{setPage(current+1);setSelected(null);}}>›</button></div>}
  </section>;
}
