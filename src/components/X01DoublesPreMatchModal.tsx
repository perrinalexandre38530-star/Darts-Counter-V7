import * as React from "react";
import ChoiceStartOrderModal from "./ChoiceStartOrderModal";
import { readStartParticipants } from "../lib/choiceStartOrder";
import { formDoublesTeams, normalizeDoublesSetup, advanceDoublesSetup, resolveDoublesLeaders, resolveDoublesStart } from "../lib/x01v3/x01DoublesOrder";

type Stage = "formation"|"partner"|"leaders"|"start"|"review";
type Step = {stage:Stage; config:any; rank?:string[]};
const initial=(config:any):Step => {
  const c={...config,...normalizeDoublesSetup(config)};
  return c.doublesFormation==="configured" ? advanceDoublesSetup(c) : {stage:"formation",config:c};
};
export default function X01DoublesPreMatchModal({config,onConfirm,onCancel}:{config:any;onConfirm:(c:any)=>void;onCancel:()=>void}) {
  const [step,setStep]=React.useState(()=>initial(config));
  const [error,setError]=React.useState("");
  const {stage,config:c}=step;
  const people=readStartParticipants(c,[]);
  const captain=step.rank?.[0];
  const order=stage==="partner" ? step.rank!.slice(1) : stage==="start" ? c.teams.map((t:any)=>t.players[0]) : stage==="review" ? c.chosenStartOrder : people.map(p=>p.id);
  const participants=order.map((id:string)=>people.find(p=>p.id===id)).filter(Boolean);
  const name=(id:string)=>people.find(p=>p.id===id)?.name||id;
  const teamsDescription=c.teams.map((t:any)=>t.players.map(name).join(" + ")).join(" / ");
  const copy:Record<Stage,[string,string]> = {
    formation:["BULLE · ÉQUIPES","Classe les quatre joueurs du plus proche au plus éloigné du centre. En cas d’égalité, refaites un lancer."],
    partner:["CHOIX DU PARTENAIRE",`${name(captain||"")} choisit son partenaire : place le joueur choisi en première position.`],
    leaders:[c.doublesLeaderMode==="manual"?"CHOIX DES OUVREURS":"BULLE · OUVREURS",`${teamsDescription}. ${c.doublesLeaderMode==="manual"?"Place l’ouvreur de chaque équipe devant son partenaire.":"Refaites un lancer à quatre. Classe les joueurs du plus proche au plus éloigné. Le mieux classé de chaque équipe sera son ouvreur fixe."}`],
    start:[c.doublesStartMode==="manual"?"ÉQUIPE DE DÉPART":"BULLE · DÉPART",c.doublesStartMode==="manual"?"Place en premier l’ouvreur de l’équipe qui commence.":"Les deux ouvreurs lancent à la bulle. Place le gagnant en premier. Les ouvreurs restent fixes."],
    review:["ORDRE DU PREMIER LEG",`${teamsDescription}. Ouvreurs : ${c.teams.map((t:any)=>name(t.players[0])).join(" / ")}. Les équipes alternent ensuite à chaque leg.`],
  };
  return <ChoiceStartOrderModal key={stage} tickerHints={["x01"]} title={copy[stage][0]}
    helper={copy[stage][1]+(error?" — "+error:"")} participants={participants} teams={stage==="formation"||stage==="partner"?[]:c.teams}
    readOnly={stage==="review"} confirmLabel={stage==="review"?"LANCER LA PARTIE":"VALIDER"} onCancel={onCancel}
    onConfirm={ids=>{try{
      setError("");
      if(stage==="formation") {
        if(c.doublesFormation==="bull_captain") setStep({stage:"partner",config:c,rank:ids});
        else setStep(advanceDoublesSetup(formDoublesTeams(c,ids)));
      } else if(stage==="partner") setStep(advanceDoublesSetup(formDoublesTeams(c,step.rank!,ids[0])));
      else if(stage==="leaders") setStep(advanceDoublesSetup(resolveDoublesLeaders(c,ids)));
      else if(stage==="start") setStep({stage:"review",config:resolveDoublesStart(c,c.teams.find((t:any)=>t.players[0]===ids[0])?.id,ids)});
      else onConfirm(c);
    }catch(e){setError(e instanceof Error?e.message:String(e));}}}/>;
}
