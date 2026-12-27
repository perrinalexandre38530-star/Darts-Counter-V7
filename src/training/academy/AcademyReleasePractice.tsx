import * as React from "react";
import AcademyBodyChecklist from "./AcademyBodyChecklistView";
import {beginBodyChecklist} from "./academyBodyChecklist";
import { TechniqueIconButton } from "./AcademyTechniqueIcons";
import { releaseImage, releaseMirror } from "./academyRelease";
import { RELEASE_BLOCKS, RELEASE_RATINGS, countReleaseVisit, loadReleasePractice, rateReleaseBlock, saveReleasePractice, releasePracticeAdvice, startReleasePractice, type ReleasePractice, type ReleaseRating } from "./academyReleasePracticeModel";

export default function AcademyReleasePractice({participantId,left,speak,historyOnly=false,onGuide,onHistory}: {participantId?:string|null;left:boolean;speak:(text:string)=>void;historyOnly?:boolean;onGuide:(index:number)=>void;onHistory?:()=>void}) {
  const [state,setState] = React.useState(()=>loadReleasePractice(participantId));
  const stateRef = React.useRef(state);
  const [storageError,setStorageError] = React.useState(false);
  const [rating,setRating] = React.useState<ReleaseRating|null>(null);
  const [confirmDiscard,setConfirmDiscard] = React.useState(false);
  const update = (next:ReleasePractice) => {
    if(next===stateRef.current)return;
    stateRef.current=next;setState(next);setStorageError(!saveReleasePractice(participantId,next));
  };
  const draft=state.draft;
  React.useEffect(()=>{if(draft&&!historyOnly)beginBodyChecklist(participantId,draft.id);},[participantId,draft?.id,historyOnly]);
  const block=draft?RELEASE_BLOCKS[draft.ratings.length]:null;
  const latest=state.sessions[0];
  const begin=()=>{
    const id=typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function"?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`;
    beginBodyChecklist(participantId,id);update(startReleasePractice(stateRef.current,left,id));setRating(null);setConfirmDiscard(false);
    speak(RELEASE_BLOCKS[0].instruction);
  };
  return <div className="mssStancePractice">
    {storageError&&<p role="alert">Stockage local indisponible : les changements ne sont pas sauvegardés. <button type="button" onClick={()=>setStorageError(!saveReleasePractice(participantId,stateRef.current))}>RÉESSAYER</button></p>}
    {!historyOnly && <>
      <h3>ATELIER · 27 FLÉCHETTES</h3>
      {draft&&<AcademyBodyChecklist participantId={participantId} sessionId={draft.id}/>}
      {!draft ? <><p>Trois blocs de trois volées. Travaille la détente de la prise, la libération des doigts et la régularité du lâcher. Awena établit un bilan à partir de tes auto-évaluations.</p><div className="mssStancePracticeBlocks">{RELEASE_BLOCKS.map((b,i)=><div key={b.title}><small>0{i+1}</small><strong>{b.title}</strong><span>3 volées</span></div>)}</div><button type="button" className="mssStancePrimary" onClick={begin}>COMMENCER · {left?"GAUCHER":"DROITIER"}</button></> : block && <>
        <div className="mssStancePracticeBlocks">{RELEASE_BLOCKS.map((b,i)=><div key={b.title} data-active={i===draft.ratings.length}><small>{i<draft.ratings.length?"✓":`0${i+1}`}</small><strong>{b.title}</strong><span>{i<draft.ratings.length?"Terminé":i===draft.ratings.length?`${draft.visits}/3 volées`:"À venir"}</span></div>)}</div>
        <progress max={9} value={draft.ratings.length*3+draft.visits} aria-label="Volées déclarées réalisées"/><p>{(draft.ratings.length*3+draft.visits)*3}/27 fléchettes déclarées · {draft.left?"Gaucher":"Droitier"}</p>
        <div className="mssStancePracticeInstruction"><img src={releaseImage(block.image)} className={draft.left&&releaseMirror(block.image)?"isLeft":""} alt={`Repère visuel · ${block.title}`}/><div><h3>{block.title}</h3><p>{block.instruction}</p><div className="mssTechniquePracticeActions"><TechniqueIconButton icon="volume" label="AWENA" color="pink" onClick={()=>speak(block.instruction)}/><TechniqueIconButton icon="book" label="GUIDE" onClick={()=>onGuide(block.image)}/></div></div></div>
        {draft.visits<3 ? <button type="button" className="mssStancePrimary" onClick={()=>update(countReleaseVisit(stateRef.current))}>✓ VOLÉE {draft.visits+1} TERMINÉE</button> : <>
          <fieldset><legend>Comment as-tu ressenti ce geste ?</legend><div className="mssStanceRating">{RELEASE_RATINGS.map((label,i)=><button type="button" key={label} aria-pressed={rating===i+1} onClick={()=>setRating((i+1) as ReleaseRating)}>{label}</button>)}</div></fieldset>
          <button type="button" disabled={rating===null} className="mssStancePrimary" onClick={()=>{if(rating===null)return;const next=rateReleaseBlock(stateRef.current,rating,Date.now());update(next);setRating(null);if(next.draft)speak(RELEASE_BLOCKS[next.draft.ratings.length]!.instruction);else if(next.sessions[0]){onHistory?.();speak(releasePracticeAdvice(next.sessions[0].ratings));}}}>{draft.ratings.length===2?"TERMINER & VOIR LE BILAN":"VALIDER & BLOC SUIVANT"}</button>
        </>}
        {confirmDiscard?<div className="mssStanceRating"><button type="button" onClick={()=>{update({...stateRef.current,draft:null});setConfirmDiscard(false);setRating(null);}}>ABANDONNER CET ATELIER</button><button type="button" onClick={()=>setConfirmDiscard(false)}>CONTINUER</button></div>:<TechniqueIconButton icon="discard" label="ABANDONNER" color="pink" onClick={()=>setConfirmDiscard(true)}/>}
      </>}
    </>}
    {historyOnly&&<><h3>MON BILAN LÂCHER</h3>{latest?<><p>Dernière séance · {new Date(latest.date).toLocaleDateString("fr-FR")} · {latest.left?"Gaucher":"Droitier"}</p><div className="mssStancePracticeBlocks">{RELEASE_BLOCKS.map((b,i)=><div key={b.title}><small>{b.title}</small><strong>{latest.ratings[i]}/3</strong><span>{RELEASE_RATINGS[latest.ratings[i]!-1]}</span></div>)}</div><p>{releasePracticeAdvice(latest.ratings)}</p><TechniqueIconButton icon="volume" label="ÉCOUTER" color="pink" onClick={()=>speak(releasePracticeAdvice(latest.ratings))}/><details><summary>Historique · {state.sessions.length} dernières séances conservées</summary>{state.sessions.map(s=><div key={s.id} className="mssStanceHistoryRow"><span>{new Date(s.date).toLocaleDateString("fr-FR")} · {s.left?"G":"D"}</span><span>{s.ratings.join(" · ")} /3</span></div>)}</details></>:<p>Aucun atelier terminé pour ce profil.</p>}</>}

  </div>;
}
