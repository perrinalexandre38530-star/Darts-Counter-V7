import React from "react";
import type { Dart } from "../../lib/types";
import { MSS_HIT, mssHitColor } from "../../lib/mssVisualCharter";
import cricketDartSvg from "../../ui_assets/cricket-dart.svg";
import { normalizeTrainingDart } from "../lib/trainingDarts";
import { usefulTrainingDarts, type TrainingInputProfile, type TrainingVisitSlots } from "../lib/adaptiveTrainingInput";

import "./trainingResponsive.css";

const label = (d: Dart) => d.v === 25 ? (d.mult === 2 ? "BULL 50" : "BULL 25") : normalizeTrainingDart(d).label;
const foreground = (d: Dart) => d.v === 0 ? "#482a0c" : d.v === 25 && d.mult === 2 ? "#fff" : "#f8fafc";
export default function AdaptiveTrainingKeypad({ profile, pending, disabled, requireFullVisit, onDart, onUndo, onValidate, onOther, slots = 3, immediate = false, canUndo, allowUndoWhenDisabled = false, inputLocked = false, validateReady, hideVisit = false }: {
  profile: TrainingInputProfile; pending: Dart[]; disabled: boolean; requireFullVisit: boolean;
  onDart: (d: Dart) => void; onUndo: () => void; onValidate?: () => void; onOther?: () => void; slots?: TrainingVisitSlots; immediate?: boolean; canUndo?: boolean; allowUndoWhenDisabled?: boolean; inputLocked?: boolean; validateReady?: boolean; hideVisit?: boolean;
}) {
  const targets = usefulTrainingDarts(profile, pending);
  const full = !immediate && pending.length >= slots;
  const keys: Dart[] = targets.length && !full && !inputLocked ? [...targets, {v:0,mult:1}] : [];
  const undoAvailable = canUndo ?? (pending.length > 0);
  const columns = keys.length <= 2 ? 2 : keys.length === 4 ? 2 : keys.length <= 9 ? 3 : 5;
  return <div className="mssAdaptivePad">
    {!hideVisit && <div className="mssAdaptiveVisit" style={{gridTemplateColumns:`repeat(${slots},minmax(0,1fr))`}} aria-live="polite" aria-label={slots === 1 ? "Fléchette en cours" : "Volée en cours"}>
      {Array.from({length:slots},(_,i)=>i).map(i => <div key={i} style={{color:mssHitColor(pending[i])}}><img src={cricketDartSvg} alt="" style={{opacity:pending[i] ? 1 : .68}}/><strong>{pending[i] ? label(pending[i]) : "—"}</strong></div>)}
    </div>}
    {!keys.length && <div className="mssAdaptiveComplete" role="status">{full || inputLocked ? "VOLÉE PRÊTE · VALIDE" : "OBJECTIF TERMINÉ · VALIDE LA VOLÉE"}</div>}
    {!!keys.length && <div className="mssAdaptiveKeys" data-compact={keys.length <= 4 ? "true" : undefined} data-density={keys.length > 4 && keys.length <= 9 ? "medium" : undefined} style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}}>
      {keys.map(d => <button key={`${d.v}:${d.mult}`} type="button" className={d.v===0?"isMiss":d.v===25&&d.mult===2?"isDbull":""} disabled={disabled||full||!targets.length} onClick={()=>onDart(d)} style={{"--hit":mssHitColor(d),color:foreground(d)} as React.CSSProperties}>{label(d)}</button>)}
    </div>}
    {onOther && !!keys.length && <button type="button" className="mssAdaptiveOther" disabled={disabled||full||!targets.length} onClick={onOther}>Autre impact · saisie exacte</button>}
    <div className="mssAdaptiveActions" style={immediate ? {gridTemplateColumns:"1fr"} : undefined}><button type="button" aria-label="Annuler la dernière fléchette" disabled={(disabled&&!allowUndoWhenDisabled)||!undoAvailable} onClick={onUndo} style={{color:MSS_HIT.undo}}>↶</button>{!immediate && <button type="button" disabled={disabled||!pending.length||!(validateReady ?? (!requireFullVisit||full))} onClick={onValidate} style={{background:MSS_HIT.validate,color:"#231b0c"}}>VALIDER</button>}</div>
  </div>;
}
