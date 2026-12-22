import * as React from "react";
import type { X01SetTieBreak } from "../../types/x01v3";
import { normalizeX01TimerSeconds } from "../../lib/x01v3/x01TimedRules";
import { defaultSetTieBreak, normalizeX01TimedRules, type X01TimedRules } from "../../lib/x01v3/x01RuleConfig";
export { defaultSetTieBreak, defaultTimedRules, normalizeX01TimedRules, normalizeSetTieBreak, x01TieBreakAvailable, x01RuleSteps } from "../../lib/x01v3/x01RuleConfig";
export type { X01TimedRules } from "../../lib/x01v3/x01RuleConfig";

export function setTieBreakLabel(rule:X01SetTieBreak,available:boolean,legsNeeded:number) {
  if(!available || rule.scope==="off")return "";
  const cap=legsNeeded-1+rule.extraPairs;
  return " · Tie-Break (set décisif uniquement)"+(rule.extraPairs>0?" · Sudden Death à "+cap+"–"+cap:" · Sans limite");
}
export function timedRulesLabel(v:X01TimedRules) {
  return (v.matchTimerSeconds ? " · Timer match "+v.matchTimerSeconds/60+" min · Bull-off si égalité" : "") +
    (v.visitTimerSeconds ? " · Volée "+v.visitTimerSeconds+" s" : "");
}
type Props = {accent:string; value:X01TimedRules; onChange:(v:X01TimedRules)=>void; tieBreakAvailable?:boolean; tieBreak:X01SetTieBreak; onTieBreak:(v:X01SetTieBreak)=>void; legsNeeded:number; singleSet?:boolean; matchTimerAvailable?:boolean; section?:"timer"|"tie_break"|"sudden_death"|"all"};
export default function X01TimedRulesSection({accent,value,onChange,tieBreakAvailable,tieBreak,onTieBreak,legsNeeded,matchTimerAvailable=true,section="all"}:Props) {
  const button=(active:boolean):React.CSSProperties=>({padding:"9px 11px",borderRadius:11,border:"1px solid "+(active?accent:"#ffffff30"),color:active?accent:"#e5e9f4",background:active?accent+"20":"#ffffff08",fontWeight:850,cursor:"pointer",minHeight:40,minWidth:0});
  const toggle=(label:string,enabled:boolean,change:()=>void)=><button type="button" role="switch" aria-checked={enabled} onClick={change} style={{...button(enabled),display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,width:"100%",textAlign:"left"}}><span>{label}</span><strong>{enabled?"ON":"OFF"}</strong></button>;
  const group:React.CSSProperties={display:"grid",gap:10,padding:12,border:"1px solid "+accent+"35",borderRadius:14,background:"#0b101980",minWidth:0};
  const small:React.CSSProperties={color:"#aeb9d0",lineHeight:1.45};
  const inputStyle:React.CSSProperties={width:80,border:"1px solid #ffffff35",borderRadius:10,background:"#080d17",padding:8,color:"#fff",fontWeight:800};
  const duration=(key:"matchTimerSeconds"|"visitTimerSeconds",unit:"min"|"s",presets:number[],def:number)=>{
    const factor=unit==="min"?60:1, n=value[key]/factor;
    const change=(x:number)=>{
      const next=normalizeX01TimedRules({...value,[key]:normalizeX01TimerSeconds(x*factor)},matchTimerAvailable);
      if(key==="matchTimerSeconds" && next.matchTimerSeconds && tieBreak.scope!=="off")onTieBreak({...defaultSetTieBreak});
      onChange(next);
    };
    return <div style={{display:"grid",gap:8}}>
      {toggle(key==="matchTimerSeconds"?"Timer du match complet":"Alerte temps par volée",n>0,()=>change(n>0?0:def))}
      {n>0&&<>
        <div role="group" aria-label={key==="matchTimerSeconds"?"Durée totale du match":"Durée de la volée"} style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {presets.map(x=><button key={x} type="button" aria-pressed={n===x} style={button(n===x)} onClick={()=>change(x)}>{x} {unit}</button>)}
        </div>
        <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#cbd4e4",flexWrap:"wrap"}}>Autre durée ({unit})
          <input key={key} type="number" min={1} max={unit==="min"?720:600} step={1} value={n} onChange={e=>{const x=e.target.valueAsNumber;if(Number.isFinite(x)&&x>=1) change(Math.min(unit==="min"?720:600,x));}} style={inputStyle}/>
        </label>
        {key==="matchTimerSeconds"?<>
          <small style={small}>BO1 uniquement. Le match se termine au checkout ou à l’expiration du chrono. À zéro, le plus faible reste gagne. Égalité : Bull-off, sans nouvelle manche.</small>
        </>:<small style={small}>Alerte uniquement. Le joueur conserve ses trois fléchettes ; aucun changement automatique de tour.</small>}
      </>}
    </div>;
  };
  const enabled=!!tieBreakAvailable && !value.matchTimerSeconds;
  return <div style={{display:"grid",gap:10,marginTop:section==="all"?14:0}}>
    {(section==="timer"||section==="all")&&<section style={group} aria-label="Timer">
      <strong style={{fontSize:13,color:accent}}>{matchTimerAvailable?"TIMER":"TEMPS DE VOLÉE"}</strong>
      {matchTimerAvailable&&duration("matchTimerSeconds","min",[5,10,15,20,30,45,60],15)}
      {duration("visitTimerSeconds","s",[15,20,30,45,60,90],30)}
    </section>}
    {(section==="tie_break"||(section==="all"&&enabled))&&<section style={group} aria-label="Tie-Break">
      <strong style={{fontSize:13,color:accent}}>TIE-BREAK</strong>
      {enabled?<>{toggle("Tie-Break · set décisif uniquement",tieBreak.scope!=="off",()=>onTieBreak(tieBreak.scope==="off"?{...defaultSetTieBreak,scope:"deciding"}:{...defaultSetTieBreak}))}
        {tieBreak.scope!=="off"&&<>
          <small style={small}>Uniquement dans le set décisif, lorsque les deux adversaires sont à égalité en sets et à {legsNeeded-1}–{legsNeeded-1} en manches. Il faut alors deux manches d’écart pour gagner. Les autres sets se jouent normalement.</small>
        </>}
      </>:<small style={small}>Disponible hors timer match, pour deux adversaires et au moins deux legs à gagner.</small>}
    </section>}
    {(section==="sudden_death"||(section==="all"&&enabled&&tieBreak.scope!=="off"))&&<section style={group} aria-label="Sudden Death">
      <strong style={{fontSize:13,color:accent}}>SUDDEN DEATH · MORT SUBITE</strong>
      {enabled&&tieBreak.scope!=="off"?<>
      {toggle("Manche ultime à un seuil d’égalité",tieBreak.extraPairs>0,()=>onTieBreak({...tieBreak,extraPairs:tieBreak.extraPairs>0?0:3}))}
      {tieBreak.extraPairs>0?<>
        <div role="group" aria-label="Seuil d’égalité" style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {[1,2,3,4,5].map(x=><button key={x} type="button" aria-pressed={tieBreak.extraPairs===x} style={button(tieBreak.extraPairs===x)} onClick={()=>onTieBreak({...tieBreak,extraPairs:x})}>{legsNeeded-1+x}–{legsNeeded-1+x}</button>)}
        </div>
        <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#cbd4e4",flexWrap:"wrap"}}>Autre seuil
          <input type="number" min={legsNeeded} max={legsNeeded+98} step={1} value={legsNeeded-1+tieBreak.extraPairs} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=legsNeeded)onTieBreak({...tieBreak,extraPairs:Math.min(99,Math.floor(n)-legsNeeded+1)});}} style={inputStyle}/>
        </label>
        <small style={small}>À {legsNeeded-1+tieBreak.extraPairs}–{legsNeeded-1+tieBreak.extraPairs}, la manche suivante est décisive. Sans nouvelle bulle.</small>
      </>:<small style={small}>Aucune limite : le Tie-Break exige deux manches d’écart.</small>}
      </>:<small style={small}>Active d’abord le Tie-Break.</small>}
    </section>}
  </div>;
}
