import * as React from "react";
import { normalizeX01TimerSeconds } from "../../lib/x01v3/x01TimedRules";
export type X01TimedRules = {matchTimerSeconds:number;visitTimerSeconds:number};
export function timedRulesLabel(v:X01TimedRules) {
  return (v.matchTimerSeconds ? " · Match "+v.matchTimerSeconds/60+" min · Mort subite si égalité" : "") +
    (v.visitTimerSeconds ? " · Volée "+v.visitTimerSeconds+" s" : "");
}
type Props = {accent:string; value:X01TimedRules; onChange:(v:X01TimedRules)=>void; tieBreakAvailable?:boolean; tieBreak?:boolean; onTieBreak?:(v:boolean)=>void};
export default function X01TimedRulesSection({accent,value,onChange,tieBreakAvailable,tieBreak,onTieBreak}:Props) {
  const button=(active:boolean):React.CSSProperties=>({padding:"9px 11px",borderRadius:11,border:"1px solid "+(active?accent:"#ffffff30"),color:active?accent:"#e5e9f4",background:active?accent+"20":"#ffffff08",fontWeight:850,cursor:"pointer",minHeight:40});
  const toggle=(label:string,enabled:boolean,change:()=>void)=><button type="button" role="switch" aria-checked={enabled} onClick={change} style={{...button(enabled),display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,width:"100%",textAlign:"left"}}><span>{label}</span><strong>{enabled?"ON":"OFF"}</strong></button>;
  const duration=(key:keyof X01TimedRules,unit:"min"|"s",presets:number[],def:number)=>{
    const factor=unit==="min"?60:1, n=value[key]/factor;
    const change=(x:number)=>onChange({...value,[key]:normalizeX01TimerSeconds(x*factor)});
    return <div style={{display:"grid",gap:8}}>
      {toggle(key==="matchTimerSeconds"?"Chrono match + mort subite":"Temps limite par volée",n>0,()=>change(n>0?0:def))}
      {n>0&&<>
        <div role="group" aria-label={key==="matchTimerSeconds"?"Durée du match":"Durée de la volée"} style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {presets.map(x=><button key={x} type="button" aria-pressed={n===x} style={button(n===x)} onClick={()=>change(x)}>{x} {unit}</button>)}
        </div>
        <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#cbd4e4"}}>Autre durée ({unit})
          <input key={key} type="number" min={1} max={unit==="min"?720:600} step={1} value={n} onChange={e=>{const x=e.target.valueAsNumber;if(Number.isFinite(x)&&x>=1) change(Math.min(unit==="min"?720:600,x));}} style={{width:80,border:"1px solid #ffffff35",borderRadius:10,background:"#080d17",padding:8,color:"#fff",fontWeight:800}}/>
        </label>
        <small style={{color:"#aeb9d0",lineHeight:1.4}}>{key==="matchTimerSeconds"?"Au temps écoulé, le score restant le plus bas gagne. En cas d’égalité, la prochaine manche gagnée décide. Une victoire normale peut terminer le match avant le chrono.":"Une alerte s’affiche à la fin du temps imparti. Le joueur conserve ses trois fléchettes et valide normalement."}</small>
      </>}
    </div>;
  };
  return <section style={{display:"grid",gap:12,marginTop:14,paddingTop:12,borderTop:"1px solid #ffffff18"}}>
    <strong style={{fontSize:13,color:accent}}>CONDITIONS DE VICTOIRE ET TEMPS</strong>
    {tieBreakAvailable&&<div style={{display:"grid",gap:5}}>
      {toggle("Mort subite · set décisif",!!tieBreak,()=>onTieBreak?.(!tieBreak))}
      {tieBreak&&<small style={{color:"#aeb9d0"}}>Deux legs d’écart. À 5–5, la 11e leg décide du match, sans nouvelle bulle.</small>}
    </div>}
    <div style={{fontSize:12,color:accent,fontWeight:800}}>MORT SUBITE AU CHRONO : {value.matchTimerSeconds?"AUTOMATIQUE (égalité du score restant)":"inactive — activez le chrono match ci-dessous"}</div>
    {duration("matchTimerSeconds","min",[5,10,15,20,30,45,60],15)}
    {duration("visitTimerSeconds","s",[15,20,30,45,60,90],30)}
  </section>;
}
