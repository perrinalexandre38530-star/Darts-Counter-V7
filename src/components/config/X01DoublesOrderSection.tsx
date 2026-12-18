import * as React from "react";
import { normalizeDoublesSetup, type X01DoublesSetup, type X01DoublesFormation, type X01DoublesLeader, type X01DoublesStart } from "../../lib/x01v3/x01DoublesOrder";

const formation: [X01DoublesFormation,string][] = [
  ["configured","Équipes définies"], ["bull_14_23","Bulle · 1+4 / 2+3"],
  ["bull_13_24","Bulle · 1+3 / 2+4"], ["bull_12_34","Bulle · 1+2 / 3+4"],
  ["bull_captain","Bulle · choix du 1er"],
];
const leaders: [X01DoublesLeader,string][] = [
  ["formation","Bulle de composition"], ["bull_all","Bulle · 4 joueurs"],
  ["manual","Choix manuel"], ["configured","Premier membre sélectionné"], ["random","Aléatoire"],
];
const start: [X01DoublesStart,string][] = [
  ["leader_ranking","Classement des ouvreurs"], ["formation","Bulle de composition"],
  ["bull_leaders","Nouvelle bulle · 2 ouvreurs"], ["manual","Choix manuel"],
  ["configured","Équipe 1"], ["random","Aléatoire"],
];
export const doublesFormationLabel = (v:X01DoublesFormation) => formation.find(([id])=>id===v)?.[1] ?? "";
export const doublesLeaderLabel = (v:X01DoublesLeader) => leaders.find(([id])=>id===v)?.[1] ?? "";
export const doublesStartLabel = (v:X01DoublesStart) => start.find(([id])=>id===v)?.[1] ?? "";

export default function X01DoublesOrderSection({accent,value,onChange,formationOnly=false}:{accent:string;value:X01DoublesSetup;onChange:(v:X01DoublesSetup)=>void;formationOnly?:boolean}) {
  const hasBull=value.doublesFormation!=="configured";
  const choices = <T extends string>(label:string, options:[T,string][], selected:T, change:(v:T)=>void) => <div style={{display:"grid",gap:6}}>
    <div style={{fontWeight:850,fontSize:12,color:"#c5cde0"}}>{label}</div>
    <div role="group" aria-label={label} style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      {options.map(([id,name])=><button type="button" key={id} aria-pressed={id===selected} onClick={()=>change(id)} style={{borderRadius:999,border:`1px solid ${id===selected?accent:"rgba(255,255,255,.18)"}`,background:id===selected?`${accent}22`:"rgba(255,255,255,.035)",color:id===selected?accent:"#e3e7f3",minHeight:36,padding:"6px 11px",fontSize:11,fontWeight:850,cursor:"pointer"}}>{name}</button>)}
    </div>
  </div>;
  return <section style={{display:"grid",gap:12,minWidth:0}}>
    {!formationOnly && <><h3 style={{fontSize:13,margin:0,color:accent,fontWeight:950,letterSpacing:.6}}>ORDRE DE JEU · DOUBLE</h3><div style={{fontSize:11,color:"#b7bfd1"}}>Ouvreurs fixes dans leur équipe. L'équipe qui engage alterne à chaque leg, y compris au changement de set.</div></>}
    {choices("Composition des équipes",formation,value.doublesFormation,id=>onChange(normalizeDoublesSetup({...value,doublesFormation:id,...(id!=="configured"&&!hasBull?{doublesLeaderMode:"formation",doublesStartMode:"formation"}:{})})))}
    {!formationOnly && <>
      {choices("Ouvreur de chaque équipe",leaders.filter(([id])=>hasBull||id!=="formation"),value.doublesLeaderMode,id=>onChange({...value,doublesLeaderMode:id}))}
      {choices("Équipe qui engage le match",start.filter(([id])=>hasBull||id!=="formation"),value.doublesStartMode,id=>onChange({...value,doublesStartMode:id}))}
    </>}
  </section>;
}
