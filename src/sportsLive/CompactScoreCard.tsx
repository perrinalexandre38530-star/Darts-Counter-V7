import React from "react";
import type { DartsLivePlayer, DartsMatchStats } from "../dartsLive/types";
import { cleanLiveText, knownScore } from "./liveDataQuality";
import { liveFlag } from "./liveUiP7";
import { liveLogoProxy } from "./liveLogoBank";
import "./liveCompactScores.css";

type Props = {
  sport: string; competition?: string|null; logo?:string|null; country?:string|null;
  players: (DartsLivePlayer|null|undefined)[]; status: "live"|"result"|"fixture";
  date?: string|null; round?:string|null; sourceName?:string|null; sourceUrl?:string|null;
  showCompetition?: boolean;
  verifiedArchiveOn?: string;
};
const statLabels: [keyof DartsMatchStats,string][] = [
  ["average3","Moyenne 3 flèches"],["first9Average","Moyenne 9 premières"],
  ["count180","180"],["highestCheckout","Meilleur finish"],["checkoutHits","Doubles réussis"],
  ["checkoutAttempts","Doubles tentés"],["legsWon","Legs gagnés"],["setsWon","Sets gagnés"]
];
export function CompactCompetition({sport,name,logo,country}:{sport:string;name?:string|null;logo?:string|null;country?:string|null}) {
  const [failed,setFailed] = React.useState(false);
  React.useEffect(()=>setFailed(false),[logo]);
  const src = logo ? liveLogoProxy(sport,logo) : null;
  return <div className="msc-cs-competition">{src&&!failed?<img src={src} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<span aria-hidden="true">{liveFlag(country)||"🏆"}</span>}<span translate="no">{cleanLiveText(name)||"Compétition non indiquée"}</span></div>;
}
export default function CompactScoreCard({sport,competition,logo,country,players,status,date,round,sourceName,sourceUrl,verifiedArchiveOn,showCompetition=true}:Props) {
  const sides = [players[0],players[1]];
  const complete = sides.every(p=>knownScore(p?.score));
  const tied = complete && sides[0]?.score===sides[1]?.score;
  const safeUrl = /^https?:\/\//i.test(sourceUrl||"") ? sourceUrl : null;
  const stats = sport==="darts" ? statLabels.filter(([key])=>sides.some(p=>knownScore(p?.matchStats?.[key]))) : [];
  return <details className={`msc-cs-card is-${status}`} >
    <summary>
      {showCompetition&&<CompactCompetition sport={sport} name={competition} logo={logo} country={country}/>}
      <div className="msc-cs-main">
        <div className="msc-cs-state"><strong>{status==="live"?"● LIVE":status==="result"?(verifiedArchiveOn?"ARCHIVE":complete?(tied?"SCORE ÉGAL":"TERMINÉ"):"SCORE INCOMPLET"):"À VENIR"}</strong>{date&&<small>{date}</small>}</div>
        <div className="msc-cs-sides">
          {sides.map((p,i)=><div className="msc-cs-side" key={i}>
            {p?.logoUrl||p?.photoUrl?<img className="msc-cs-avatar" src={p.logoUrl||p.photoUrl||""} alt="" loading="lazy" onError={ev=>{ev.currentTarget.style.display="none";}}/>:<span className="msc-cs-flag" aria-hidden="true">{liveFlag(p?.countryCode)}</span>}
            <span className="msc-cs-name" translate="no">{cleanLiveText(p?.name)||"À confirmer"}</span>
            <b className="msc-cs-score">{status==="fixture"?"—":knownScore(p?.score)?p?.score:"—"}</b>
          </div>)}
        </div>
        <span className="msc-cs-chevron" aria-hidden="true">›</span>
      </div>
    </summary>
    <div className="msc-cs-details">
      <strong>DÉTAILS DE LA RENCONTRE</strong>
      <div>{cleanLiveText(competition)||"Compétition non indiquée"}{round?` · ${cleanLiveText(round).replace(/_/g," ")}`:""}</div>
      {date&&<div>{date}</div>}
      {verifiedArchiveOn&&<small>Résultat publié, vérifié le {verifiedArchiveOn.split("-").reverse().join("/")}. Archive embarquée, pas un direct.</small>}
      {status!=="fixture"&&!complete&&<div>Score non communiqué ou partiel. Aucun score n'est estimé.</div>}
      {stats.length>0?<div className="msc-cs-stats">{stats.map(([key,label])=><div key={key}><b>{sides[0]?.matchStats?.[key]??"—"}</b><span>{label}</span><b>{sides[1]?.matchStats?.[key]??"—"}</b></div>)}</div>:<small>Statistiques détaillées non fournies par la source.</small>}
      <div>Source : {cleanLiveText(sourceName)||"Non indiquée"}</div>
      {safeUrl&&<a href={safeUrl} target="_blank" rel="noopener noreferrer">Consulter la source ↗</a>}
    </div>
  </details>;
}
