import * as React from 'react';
import AcademyBodyChecklist from './AcademyBodyChecklistView';
import { TechniqueIcon, TechniqueIconButton } from './AcademyTechniqueIcons';
import { readTechniqueProgram, type ProgramTechnique } from './academyTechniqueProgramModel';
export default function AcademyTechniqueProgram({participantId,speak,open}:{participantId?:string|null;speak:(text:string)=>void;open:(id:ProgramTechnique,view:'guide'|'practice'|'history')=>void}){
 const [view,setView]=React.useState<'summary'|'plan'>('summary');
 const data=readTechniqueProgram(participantId);
 const first=data.priority[0]!;
 const advice=data.unavailable?'Certaines données locales sont indisponibles. Vérifie tes bilans individuels.':first.draft?`Reprends ton atelier ${first.label}.`:first.rating===null?`Commence par évaluer ${first.label} avec un atelier de 27 fléchettes.`:`Travaille ${first.label} en priorité, avec un seul repère technique à la fois.`;
 return <section className="mssTechniqueGuide mssProgram" aria-label="Programme technique">
  <header className="mssProgramHeader"><div><strong>{data.done}/{data.total}</strong><small>LEÇONS VALIDÉES</small></div><div><strong>{data.sessions}</strong><small>SÉANCES CONSERVÉES</small></div></header>
  <progress max={data.total} value={data.done} aria-label="Progression globale"/>
  <div className="mssProgramBody">
   <AcademyBodyChecklist participantId={participantId}/>
   {data.unavailable&&<p role="alert">Données locales partiellement indisponibles.</p>}
   {view==='summary'?<div className="mssProgramGrid">{data.rows.map(r=><button type="button" className="mssProgramTile" key={r.id} onClick={()=>open(r.id,'history')}><TechniqueIcon icon={r.id}/><strong>{r.label}</strong><small>{r.done}/{r.steps} leçons · {r.sessions} séances</small><span>{r.rating===null?'Non évalué':`${r.rating.toFixed(1)} / 3`}{r.trend!==null&&<small> · {r.trend>0?'↑':r.trend<0?'↓':'→'}</small>}</span><progress max={r.steps} value={r.done} aria-label={`Progression ${r.label}`}/></button>)}</div>:<div className="mssProgramPlan">{data.priority.slice(0,3).map((r,i)=><div key={r.id}><b>{i+1} · {r.label}</b><small>{r.draft?'Séance à reprendre':r.rating===null?'Première évaluation':'Consolider la régularité'} · 27 fléchettes</small><button type="button" onClick={()=>open(r.id,r.done===0&&!r.draft?'guide':'practice')}>{r.done===0&&!r.draft?'GUIDE':r.draft?'REPRENDRE':'ATELIER'}</button></div>)}</div>}
  </div>
  <div className="mssProgramAdvice"><strong>AWENA</strong><span>{advice}</span></div>
  <nav className="mssTechniqueNav"><TechniqueIconButton icon="stats" label="BILAN" active={view==='summary'} onClick={()=>setView('summary')}/><TechniqueIconButton icon="target" label="PROGRAMME" color="gold" active={view==='plan'} onClick={()=>setView('plan')}/><TechniqueIconButton icon="volume" label="AWENA" color="pink" onClick={()=>speak(advice)}/></nav>
 </section>;
}
