import React from "react";
import awenaConseils from "../../assets/president/awena_conseils.webp";

const tips = [
  "Dans SCRAM, un camp ferme les secteurs tandis que l’autre marque des points.",
  "Choisis JOUEURS ou ÉQUIPES avant de composer les camps.",
  "Choisis DUEL (2) ou MULTI (4, 6 ou 8), ou prépare deux équipes équilibrées.",
  "Sélectionne les profils et bots IA des deux camps, puis vérifie leur composition.",
  "Règle le BULL, le premier bloqueur et la limite de volées par phase.",
  "Choisis le KEYPAD ou la cible interactive pour saisir les fléchettes.",
  "Vérifie le récapitulatif, les participants et les règles avant de jouer.",
];
// En partie rapide, ne pas recycler les conseils des étapes Arcade (bots,
// choix équipes et saisie) : ces réglages ne figurent pas dans QuickScramConfig.
const quickTips = [
  "SCRAM : deux camps alternent. Le bloqueur ferme les secteurs et l’autre camp marque.",
  "Les joueurs sont répartis équitablement entre A et B, dans l’ordre de sélection.",
  "Tu peux inclure le BULL et choisir 10, 20 ou 30 volées de trois fléchettes par phase.",
  "Le premier bloqueur peut être tiré au sort ou choisi entre les équipes A et B.",
  "Après la première phase, les camps échangent leurs rôles : compare leurs scores !",
];
export default function MssScramAwenaTip({step,quick=false}:{step:number;quick?:boolean}) {
  const [tipIndex,setTipIndex] = React.useState(0);
  React.useEffect(()=>{if(!quick)return;const interval=window.setInterval(()=>setTipIndex(i=>(i+1)%quickTips.length),5000);return()=>window.clearInterval(interval)},[quick]);
  return <div role="note" aria-label="Astuce Awena SCRAM" style={{width:"100%",maxWidth:290,margin:"18px auto",position:"relative",containerType:"inline-size",pointerEvents:"none"}}>
    <img src={awenaConseils} alt="Awena te conseille" style={{display:"block",width:"100%",height:"auto"}} />
    <div style={{position:"absolute",left:"39%",top:"16%",width:"56%",height:"68%",display:"grid",alignContent:"center",textAlign:"center",padding:"0 1%",boxSizing:"border-box",color:"#271624",overflow:"hidden"}}>
      <strong style={{color:"#dd2034",fontWeight:1000,fontSize:"clamp(8px,4.1cqw,10px)"}}>ASTUCE</strong>
      <span style={{fontSize:"clamp(7px,3.1cqw,9px)",fontWeight:900,lineHeight:1.15,overflowWrap:"break-word"}}>{quick ? quickTips[tipIndex] : tips[Math.min(tips.length-1,Math.max(0,step))]}</span>
    </div>
  </div>;
}
