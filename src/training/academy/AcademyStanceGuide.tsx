import * as React from "react";
import { TechniqueIconButton } from "./AcademyTechniqueIcons";
import { STANCE_STEPS, STANCE_SOURCE, stanceImage } from "./academyStance";
import "./academyStance.css";
import AcademyStancePractice from "./AcademyStancePractice";

type Progress = { done: number[]; left: boolean };
const initial = (): Progress => ({done:[],left:false});
function load(key: string): Progress {
  try { const raw = JSON.parse(localStorage.getItem(key) || "null"); return raw && Array.isArray(raw.done) ? {done:[...new Set<number>(raw.done.filter((i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i>=0 && i<STANCE_STEPS.length))],left:raw.left===true} : initial(); } catch { return initial(); }
}
export default function AcademyStanceGuide({participantId, speak, initialView="guide"}: {participantId?: string|null; speak:(text:string)=>void;initialView?: "guide"|"practice"|"history"}) {
  const key = `mss_academy_stance_v1:${participantId || "guest"}`;
  const [view,setView] = React.useState(initialView);
  const [progress,setProgress] = React.useState(()=>load(key));
  const [index,setIndex] = React.useState(()=>{const i=STANCE_STEPS.findIndex((_,n)=>!progress.done.includes(n));return i<0?0:i;});
  const [detail,setDetail] = React.useState<"lesson"|"steps"|"exercise"|"quiz"|"settings">("lesson");
  const [choice,setChoice] = React.useState<number|null>(null);
  const [applied,setApplied] = React.useState(false);
  const [storageError,setStorageError] = React.useState(false);
  const step = STANCE_STEPS[index]!;
  const done=progress.done.includes(index);
  const correct=choice===step.correct;
  const update=(next:Progress)=>{setProgress(next);try{localStorage.setItem(key,JSON.stringify(next));setStorageError(false);}catch{setStorageError(true);}};
  const go=(n:number)=>{if(n<0||n>=STANCE_STEPS.length)return;setIndex(n);setChoice(null);setApplied(false);setDetail("lesson");};
  const validate=()=>{
    if(!done&&(!correct||!applied))return;
    if(!done)update({...progress,done:[...progress.done,index]});
    if(index<STANCE_STEPS.length-1)go(index+1);else setDetail("lesson");
  };
  const changeView=(next:"guide"|"practice"|"history")=>{setView(next);setDetail("lesson");};
  return <section className="mssStanceGuide mssTechniqueGuide" data-technique="stance" aria-label="Guide de posture">
    <header className="mssTechniqueTop">
      <div className="mssTechniqueProgress"><strong>{progress.done.length}<small> / {STANCE_STEPS.length}</small></strong><span>ÉTAPES VALIDÉES</span><progress max={STANCE_STEPS.length} value={progress.done.length} aria-label="Étapes validées"/></div>
      <TechniqueIconButton icon="settings" label={progress.left?"GAUCHER":"DROITIER"} color="gold" active={view==="guide"&&detail==="settings"} onClick={()=>{setView("guide");setDetail(detail==="settings"&&view==="guide"?"lesson":"settings");}}/>
    </header>
    <div className="mssStanceGuideContent mssTechniquePages" hidden={view!=="guide"}>
      <div className="mssTechniquePageHeading"><span>ÉTAPE {String(index+1).padStart(2,"0")}/{STANCE_STEPS.length}</span>{done&&<span className="mssTechniqueDone">✓ VALIDÉE</span>}</div>
      {detail==="lesson"?<>
        <div className="mssStanceLayout mssTechniqueLesson">
          <figure><img src={stanceImage(index)} alt={step.alt+(progress.left?", illustration en miroir":"")} className={progress.left?"isLeft":""}/></figure>
          <div className="mssStanceText"><h3>{step.title}</h3><p>{step.lesson}</p></div>
        </div>
        <nav className="mssTechniqueActions" aria-label="Actions de la leçon">
          <TechniqueIconButton icon="list" label="ÉTAPES" color="cyan" onClick={()=>setDetail("steps")}/>
          <TechniqueIconButton icon="volume" label="AWENA" color="pink" onClick={()=>speak(`${step.title}. ${step.lesson}`)}/>
          <TechniqueIconButton icon="target" label="EXERCICE" color="gold" completed={applied||done} onClick={()=>setDetail("exercise")}/>
          <TechniqueIconButton icon="quiz" label="QUIZ" color="green" completed={correct||done} onClick={()=>setDetail("quiz")}/>
        </nav>
        <footer className="mssTechniquePager"><TechniqueIconButton icon="prev" label="PRÉC." color="cyan" disabled={index===0} onClick={()=>go(index-1)}/><button type="button" className="mssTechniqueValidate" disabled={done&&index===STANCE_STEPS.length-1||!done&&(!correct||!applied)} onClick={validate}>{done?(index===STANCE_STEPS.length-1?"✓ VALIDÉE":"SUIVANTE"):(correct&&applied?"VALIDER":"À VALIDER")}</button><TechniqueIconButton icon="next" label="SUIV." color="cyan" disabled={index===STANCE_STEPS.length-1} onClick={()=>go(index+1)}/></footer>
        {progress.done.length===STANCE_STEPS.length&&<p role="status" className="mssTechniqueDone">✓ Parcours terminé</p>}
      </>:<section className="mssTechniqueDetail" aria-label={detail==="exercise"?"Exercice":detail==="quiz"?"Quiz":detail==="steps"?"Étapes":"Réglages"}>
        <header><h3>{detail==="exercise"?"À toi de jouer":detail==="quiz"?"Teste tes connaissances":detail==="steps"?"Choisir une étape":"Réglages du guide"}</h3><TechniqueIconButton icon="close" label="RETOUR" color="cyan" onClick={()=>setDetail("lesson")}/></header>
        {detail==="steps"&&<nav className="mssTechniqueStepList" aria-label="Étapes du guide">{STANCE_STEPS.map((s,i)=><button type="button" key={s.title} aria-current={index===i?"step":undefined} onClick={()=>go(i)}><b>{String(i+1).padStart(2,"0")}</b><span>{s.title}</span><strong>{progress.done.includes(i)?"✓":"›"}</strong></button>)}</nav>}
        {detail==="exercise"&&<><h4>{step.title}</h4><p>{step.drill}</p><div className="mssTechniqueDetailActions"><TechniqueIconButton icon="volume" label="ÉCOUTER" color="pink" onClick={()=>speak(step.drill)}/><button type="button" className="mssTechniqueValidate" onClick={()=>{setApplied(true);setDetail(done?"lesson":"quiz");}}>{done||applied?"✓ EXERCICE RÉALISÉ":"✓ EXERCICE TERMINÉ"}</button></div>{applied&&!done&&<button type="button" onClick={()=>setApplied(false)}>Annuler la confirmation</button>}</>}
        {detail==="quiz"&&<><fieldset><legend>{step.question}</legend>{step.options.map((option,i)=><button key={option} type="button" aria-pressed={choice===i} className={choice===i?(correct?"isCorrect":"isWrong"):""} onClick={()=>setChoice(i)}>{option}</button>)}</fieldset>{choice!==null&&<p role="status" className={correct?"mssTechniqueDone":"mssTechniqueRetry"}>{correct?step.explanation:"Réessaie : relis le conseil d’Awena."}</p>}<button type="button" className="mssTechniqueValidate" disabled={!done&&!correct} onClick={()=>{if(done)setDetail("lesson");else if(!applied)setDetail("exercise");else validate();}}>{done?"RETOUR AU GUIDE":!applied?"PASSER À L’EXERCICE":"VALIDER L’ÉTAPE"}</button></>}
        {detail==="settings"&&<><h4>Main de lancer</h4><div className="mssTechniqueHand" role="group" aria-label="Main de lancer"><button type="button" aria-pressed={!progress.left} onClick={()=>update({...progress,left:false})}>DROITIER</button><button type="button" aria-pressed={progress.left} onClick={()=>update({...progress,left:true})}>GAUCHER</button></div><p>Le mode gaucher affiche les illustrations en miroir.</p><small>Adaptation MSS d’après <a href={STANCE_SOURCE} target="_blank" rel="noopener noreferrer">Dartshopper · 31/03/2026</a>. Auto-évaluation sans analyse automatique.</small></>}
      </section>}
    </div>
    <div className="mssTechniquePracticePage" hidden={view==="guide"}><AcademyStancePractice participantId={participantId} left={progress.left} speak={speak} historyOnly={view==="history"} onGuide={n=>{go(n);setView("guide");}} onHistory={()=>changeView("history")}/></div>
    {storageError&&<p role="alert" className="mssTechniqueRetry">Stockage local indisponible : progression non enregistrée.</p>}
    <nav className="mssStanceModeRail mssTechniqueNav" aria-label="Parcours posture"><TechniqueIconButton icon="book" label="GUIDE" color="cyan" active={view==="guide"} onClick={()=>changeView("guide")}/><TechniqueIconButton icon="target" label="ATELIER" color="gold" active={view==="practice"} onClick={()=>changeView("practice")}/><TechniqueIconButton icon="stats" label="MON BILAN" color="pink" active={view==="history"} onClick={()=>changeView("history")}/></nav>
  </section>;
}
