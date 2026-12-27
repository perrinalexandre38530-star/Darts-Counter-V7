import * as React from "react";
import {BODY_CHECKLIST_ITEMS,BODY_CHECKLIST_EVENT,readBodyChecklist,setBodyChecklistItem,type BodyChecklistItem} from "./academyBodyChecklist";
import "./academyBodyChecklist.css";
type Props={participantId?:string|null;sessionId?:string};
function useChecklist({participantId,sessionId}:Props){
  const [values,setValues]=React.useState(()=>readBodyChecklist(participantId,sessionId));
  const [error,setError]=React.useState(false);
  React.useEffect(()=>{
    const refresh=()=>setValues(readBodyChecklist(participantId,sessionId));
    refresh();window.addEventListener(BODY_CHECKLIST_EVENT,refresh);window.addEventListener("storage",refresh);
    return()=>{window.removeEventListener(BODY_CHECKLIST_EVENT,refresh);window.removeEventListener("storage",refresh);};
  },[participantId,sessionId]);
  const toggle=(item:BodyChecklistItem,checked:boolean)=>{
    setError(!setBodyChecklistItem(participantId,item,checked,sessionId));
    setValues(readBodyChecklist(participantId,sessionId));
  };
  return {values,toggle,error,count:BODY_CHECKLIST_ITEMS.filter(([key])=>values[key]).length};
}
export default function AcademyBodyChecklist(props:Props){
  const {values,toggle,error,count}=useChecklist(props);
  return <details className="mssBodyChecklist"><summary>PRÉPARATION · {count}/4</summary>
    <div className="mssBodyChecklistGrid">{BODY_CHECKLIST_ITEMS.map(([id,label])=><label key={id}><input type="checkbox" checked={values[id]} onChange={event=>toggle(id,event.currentTarget.checked)}/>{label}</label>)}</div>
    {error&&<p role="alert">Stockage indisponible : les coches sont conservées seulement tant que l’application reste ouverte.</p>}
  </details>;
}
export function AcademyBodyChecklistPage({image,participantId,sessionId}:{image:string}&Props){
  const {values,toggle,error,count}=useChecklist({participantId,sessionId});
  return <section className="mssBodyChecklistSummary" aria-label="Résumé interactif de la séance">
    <strong aria-live="polite">PRÉPARATION · {count}/4</strong>
    <div className="mssBodyChecklistImage">
      <img src={image} alt="Résumé : échauffement, posture, pauses, eau"/>
      {BODY_CHECKLIST_ITEMS.map(([id,label],i)=><label className="mssBodyChecklistHit" key={id} style={{top:[27.24,41.84,56.9,71.95][i]+"%"}}>
        <input type="checkbox" aria-label={label} checked={values[id]} onChange={event=>toggle(id,event.currentTarget.checked)}/>
        <span aria-hidden="true">{values[id]?"✓":""}</span>
      </label>)}
    </div>
    {error&&<p role="alert">Stockage indisponible : les coches ne sont pas sauvegardées sur cet appareil.</p>}
  </section>;
}
