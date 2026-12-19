import * as React from "react";
import { createPortal } from "react-dom";
import { normalizeDoublesSetup, type X01DoublesSetup, type X01DoublesFormation, type X01DoublesLeader, type X01DoublesStart } from "../../lib/x01v3/x01DoublesOrder";

const formation: [X01DoublesFormation,string][] = [
  ["configured","Équipes définies"], ["bull_14_23","1 + 4 / 2 + 3"],
  ["bull_13_24","1 + 3 / 2 + 4"], ["bull_12_34","1 + 2 / 3 + 4"],
  ["bull_captain","Le premier choisit son partenaire"],
];
const leaders: [X01DoublesLeader,string][] = [
  ["formation","Classement de la première bulle"], ["bull_all","Nouveau lancer à la bulle · 4 joueurs"],
  ["manual","Choix manuel"], ["configured","Premier membre sélectionné"], ["random","Aléatoire"],
];
const start: [X01DoublesStart,string][] = [
  ["leader_ranking","Classement des ouvreurs"], ["formation","Classement de la première bulle"],
  ["bull_leaders","Nouvelle bulle · 2 ouvreurs"], ["manual","Choix manuel"],
  ["configured","Équipe 1"], ["random","Aléatoire"],
];
export const doublesFormationLabel = (v:X01DoublesFormation) => formation.find(([id])=>id===v)?.[1] ?? "";
export const doublesLeaderLabel = (v:X01DoublesLeader) => leaders.find(([id])=>id===v)?.[1] ?? "";
export const doublesStartLabel = (v:X01DoublesStart) => start.find(([id])=>id===v)?.[1] ?? "";

export default function X01DoublesOrderSection({accent,value,onChange,presentation="summary"}:{accent:string;value:X01DoublesSetup;onChange:(v:X01DoublesSetup)=>void;presentation?:"composition"|"summary"}) {
  const hasBull=value.doublesFormation!=="configured";
  const [draft,setDraft]=React.useState<X01DoublesSetup|null>(null);
  const open=(bull:boolean)=>{
    if (bull && !hasBull) setDraft({...value,doublesFormation:"bull_14_23",doublesLeaderMode:"formation",doublesStartMode:"formation"});
    else if (!bull && hasBull) setDraft(normalizeDoublesSetup({...value,doublesFormation:"configured"}));
    else setDraft({...value});
  };
  React.useEffect(()=>{
    if (!draft) return;
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setDraft(null);};
    document.addEventListener("keydown",escape);
    return ()=>document.removeEventListener("keydown",escape);
  },[!!draft]);
  const button=(active:boolean):React.CSSProperties=>({borderRadius:13,border:"1px solid "+(active?accent:"#ffffff30"),background:active?accent+"23":"#ffffff08",color:active?accent:"#f1f3fb",fontWeight:850,padding:"10px 12px",minHeight:42,cursor:"pointer"});
  const choices = <T extends string>(label:string, options:[T,string][], selected:T, change:(v:T)=>void) => <div style={{display:"grid",gap:7}}>
    <strong style={{fontSize:12,color:"#c5cde0"}}>{label}</strong>
    <div role="group" aria-label={label} style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
      {options.map(([id,name])=><button type="button" key={id} aria-pressed={id===selected} onClick={()=>change(id)} style={{...button(id===selected),fontSize:12,overflowWrap:"anywhere"}}>{name}</button>)}
    </div>
  </div>;
  const facts=<div style={{display:"grid",gap:6,fontSize:12,color:"#d4dbea"}}>
    {hasBull&&<div>Composition : <strong>{doublesFormationLabel(value.doublesFormation)}</strong></div>}
    <div>Ouvreurs : <strong>{doublesLeaderLabel(value.doublesLeaderMode)}</strong></div>
    <div>Départ : <strong>{doublesStartLabel(value.doublesStartMode)}</strong></div>
  </div>;
  const modal=draft&&typeof document!=="undefined"?createPortal(
    <div onClick={()=>setDraft(null)} style={{position:"fixed",inset:0,zIndex:30000,background:"#000b",display:"grid",placeItems:"center",padding:12}}>
      <section role="dialog" aria-modal="true" aria-label={draft.doublesFormation==="configured"?"Ordre de départ des équipes":"Configuration bulle"} onClick={e=>e.stopPropagation()} style={{width:"min(100%,520px)",maxHeight:"min(88dvh,760px)",boxSizing:"border-box",border:"1px solid "+accent+"70",borderRadius:20,background:"#0b101d",color:"#fff",display:"flex",flexDirection:"column",overflow:"hidden",boxShadow:"0 20px 60px #000b"}}>
        <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:14,borderBottom:"1px solid #ffffff20"}}>
          <strong style={{fontSize:15,color:accent}}>{draft.doublesFormation==="configured"?"ORDRE DE DÉPART · DOUBLE":"CONFIGURATION BULLE"}</strong>
          <button type="button" aria-label="Fermer" onClick={()=>setDraft(null)} style={button(false)}>✕</button>
        </header>
        <div style={{padding:14,display:"grid",gap:18,overflowY:"auto",minHeight:0}}>
          {draft.doublesFormation!=="configured"&&choices("Composition des équipes",formation.filter(([id])=>id!=="configured"),draft.doublesFormation,id=>setDraft({...draft,doublesFormation:id}))}
          {choices("Ouvreur de chaque équipe",leaders.filter(([id])=>draft.doublesFormation!=="configured"||id!=="formation"),draft.doublesLeaderMode,id=>setDraft({...draft,doublesLeaderMode:id}))}
          {choices("Équipe qui engage le match",start.filter(([id])=>draft.doublesFormation!=="configured"||id!=="formation"),draft.doublesStartMode,id=>setDraft({...draft,doublesStartMode:id}))}
          <div style={{fontSize:12,color:"#bec8db",lineHeight:1.45}}>Alternance des équipes à chaque leg, y compris au changement de set. L'ouvreur de chaque équipe reste fixe.</div>
        </div>
        <footer style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,padding:14,borderTop:"1px solid #ffffff20",paddingBottom:"max(14px, env(safe-area-inset-bottom))"}}>
          <button type="button" style={button(false)} onClick={()=>setDraft(null)}>Annuler</button>
          <button type="button" style={button(true)} onClick={()=>{onChange(normalizeDoublesSetup(draft));setDraft(null);}}>Valider</button>
        </footer>
      </section>
    </div>,document.body):null;
  return <section style={{display:"grid",gap:10,minWidth:0}}>
    {presentation==="composition"?<>
      <strong style={{fontSize:13,color:accent}}>COMPOSITION DES ÉQUIPES</strong>
      <div role="group" aria-label="Composition des équipes" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
        <button type="button" aria-pressed={!hasBull} style={button(!hasBull)} onClick={()=>{if(hasBull)onChange(normalizeDoublesSetup({...value,doublesFormation:"configured"}));}}>Équipes définies</button>
        <button type="button" aria-pressed={hasBull} style={button(hasBull)} onClick={()=>open(true)}>À la bulle</button>
      </div>
      {hasBull&&<div style={{display:"grid",gap:8,padding:10,border:"1px solid #ffffff20",borderRadius:12}}>{facts}<button type="button" style={button(false)} onClick={()=>open(true)}>Modifier la bulle</button></div>}
    </>:<>
      <strong style={{fontSize:13,color:accent}}>ORDRE DE JEU · DOUBLE</strong>
      {facts}
      <div style={{fontSize:11,color:"#b7bfd1"}}>Ouvreurs fixes. Alternance des équipes à chaque leg.</div>
      <button type="button" style={button(false)} onClick={()=>open(hasBull)}>Modifier les règles de départ</button>
    </>}
    {modal}
  </section>;
}
