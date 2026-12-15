import * as React from "react";
import { STANCE_STEPS, STANCE_SOURCE, stanceImage } from "./academyStance";
import "./academyStance.css";

type Progress = { done: number[]; left: boolean };
const initial = (): Progress => ({done:[],left:false});
function load(key: string): Progress {
  try { const raw = JSON.parse(localStorage.getItem(key) || "null"); return raw && Array.isArray(raw.done) ? {done:[...new Set<number>(raw.done.filter((i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i>=0 && i<STANCE_STEPS.length))],left:raw.left===true} : initial(); } catch { return initial(); }
}
export default function AcademyStanceGuide({participantId, speak}: {participantId?: string|null; speak:(text:string)=>void}) {
  const key = `mss_academy_stance_v1:${participantId || "guest"}`;
  const [progress,setProgress] = React.useState(()=>load(key));
  const [index,setIndex] = React.useState(()=>{const i=STANCE_STEPS.findIndex((_,n)=>!progress.done.includes(n));return i<0?0:i;});
  const [choice,setChoice] = React.useState<number|null>(null);
  const [applied,setApplied] = React.useState(false);
  const [storageError,setStorageError] = React.useState(false);
  const step = STANCE_STEPS[index]!;
  const done=progress.done.includes(index);
  const correct=choice===step.correct;
  const update=(next:Progress)=>{setProgress(next);try{localStorage.setItem(key,JSON.stringify(next));setStorageError(false);}catch{setStorageError(true);}};
  const go=(n:number)=>{if(n<0||n>=STANCE_STEPS.length)return;setIndex(n);setChoice(null);setApplied(false);};
  return <section className="mssStanceGuide" aria-label="Guide de posture aux fléchettes">
    <header className="mssStanceTop"><strong>STANCE · {progress.done.length}/{STANCE_STEPS.length} étapes</strong><div role="group" aria-label="Main de lancer"><button type="button" aria-pressed={!progress.left} onClick={()=>update({...progress,left:false})}>DROITIER</button><button type="button" aria-pressed={progress.left} onClick={()=>update({...progress,left:true})}>GAUCHER</button></div></header>
    <nav className="mssStanceSteps" aria-label="Étapes du guide">{STANCE_STEPS.map((s,i)=><button type="button" key={s.title} aria-current={index===i?"step":undefined} aria-label={`${i+1}. ${s.title}${progress.done.includes(i)?", validée":""}`} onClick={()=>go(i)}>{progress.done.includes(i)?"✓":String(i+1).padStart(2,"0")}</button>)}</nav>
    <div className="mssStanceLayout">
      <figure><img src={stanceImage(index)} alt={step.alt+(progress.left?", illustration en miroir":"")} className={progress.left?"isLeft":""}/><figcaption>{progress.left?"Vue miroir : repères de la cible illustratifs.":"Illustration 3D MSS · repères indicatifs"}</figcaption></figure>
      <div className="mssStanceText"><h3>{String(index+1).padStart(2,"0")} · {step.title}</h3><p>{step.lesson}</p><div className="mssStanceDrill"><strong>À TOI DE JOUER</strong><p>{step.drill}</p></div><button type="button" className="mssStanceListen" onClick={()=>speak(`${step.title}. ${step.lesson} ${step.drill}`)}>ÉCOUTER AWENA</button>
      <fieldset><legend>{step.question}</legend>{step.options.map((option,i)=><button key={option} type="button" aria-pressed={choice===i} className={choice===i?(correct?"isCorrect":"isWrong"):""} onClick={()=>setChoice(i)}>{option}</button>)}</fieldset>
      {choice!==null&&<p role="status" className="mssStanceFeedback">{correct?step.explanation:"Réessaie : recherche une posture stable, confortable et contrôlée."}</p>}
      <label className="mssStanceCheck"><input type="checkbox" checked={applied||done} disabled={done} onChange={e=>setApplied(e.target.checked)}/> J’ai réalisé l’exercice de posture.</label>
      </div>
    </div>
    <footer><button type="button" disabled={index===0} onClick={()=>go(index-1)}>‹ PRÉC.</button><button type="button" disabled={!done&&(!correct||!applied)} onClick={()=>{if(!done)update({...progress,done:[...progress.done,index]});if(index<STANCE_STEPS.length-1)go(index+1);}}>{done?(index===STANCE_STEPS.length-1?"ÉTAPE VALIDÉE":"SUIVANTE ›"):(index===STANCE_STEPS.length-1?"VALIDER":"VALIDER & SUIV. ›")}</button><button type="button" disabled={index===STANCE_STEPS.length-1} onClick={()=>go(index+1)}>SUIV. ›</button></footer>
    {progress.done.length===STANCE_STEPS.length&&<p role="status">Parcours terminé ! Tu peux revoir les huit étapes à tout moment.</p>}
    {storageError&&<p role="alert">Stockage local indisponible : la progression reste accessible durant cette session, mais n’a pas été enregistrée.</p>}
    <p className="mssStanceCredit">Auto-évaluation, sans analyse automatique de posture. Adaptation MSS d’après <a href={STANCE_SOURCE} target="_blank" rel="noopener noreferrer">Dartshopper · 31/03/2026</a>.</p>
  </section>;
}
