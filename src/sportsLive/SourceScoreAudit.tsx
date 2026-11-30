import React from "react";
import {sourceScoreAudit} from "./scoreAuditModel";
import type {SportLiveOverview} from "./types";
import "./liveCompactScores.css";
export default function SourceScoreAudit({feed}:{feed:SportLiveOverview|null}) {
  const rows=sourceScoreAudit(feed);
  const totals=rows.reduce((a,r)=>({complete:a.complete+r.complete,incomplete:a.incomplete+r.incomplete,live:a.live+r.live}),{complete:0,incomplete:0,live:0});
  return <details className="msc-cs-card msc-cs-audit">
    <summary><strong>QUALITÉ DES SCORES</strong><div className="msc-cs-audit-totals"><span><b>{totals.complete}</b> complets</span><span><b>{totals.incomplete}</b> incomplets</span><span><b>{totals.live}</b> directs frais</span></div><small>Voir le détail par fournisseur ›</small></summary>
    <div className="msc-cs-details">
      {feed?.scoreDiagnostics?.length? <><strong>Dernier contrôle serveur des scores</strong>{feed.scoreCollectedAt&&<small>{new Date(feed.scoreCollectedAt).toLocaleString()}</small>}{feed.scoreDiagnostics.map((d,i)=><div className="msc-cs-audit-row" key={`${d.id}-${i}`}><strong>{d.id} · {d.state==="connected"?"Scores reçus":d.state==="empty"?"Aucun score reçu":d.state==="unconfigured"?"Clé/connexion manquante":d.state==="unsupported"?"Pas de flux de scores": "Échec de collecte"}</strong><span>{d.count} scores complets · {d.detail}</span></div>)}</>:null}
      <small>Comptage des données chargées (cache inclus). Ni preuve de connexion actuelle ni mesure de la couverture mondiale. Les liens et articles ne comptent pas comme scores.</small>
      {feed?.managedCoverage&&<div>Imports officiels : {feed.managedCoverage.read} fiche(s) lue(s){feed.managedCoverage.partial?" · inventaire partiel ou indisponible":" · page complète"}</div>}
      {!rows.length&&<span>Aucune donnée sportive reçue dans cet aperçu.</span>}
      {rows.map(row=><div className="msc-cs-audit-row" key={row.name}><strong>{row.name}</strong><span>{row.complete} scores complets · {row.incomplete} incomplets</span><small>{row.live} directs ({row.liveWithoutScore} sans score complet) · {row.fixtures} programmations · {row.events} événements</small></div>)}
      {feed?.warnings?.length? <details><summary>Avertissements de collecte ({feed.warnings.length})</summary>{feed.warnings.map((w,i)=><div key={i}>{w}</div>)}</details>:null}
    </div>
  </details>;
}
