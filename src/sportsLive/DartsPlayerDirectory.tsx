import SportIdentityPanel from "./SportIdentityPanel";
import {dartsIdentityCandidate} from "./sportIdentityModel";
import {useLiveUi} from "./liveUiHooksP7";
import { FOLLOW_CHANGE } from "./dartsFollowingModel";
import React from "react";
import type { DartsLiveResult } from "../dartsLive/types";
import {buildPlayerDirectory,directoryText,FAVORITES_KEY,COMPETITION_FAVORITES_KEY,playerOpponents,readPlayerFavorites,readCompetitionFavorites,summarizePlayer,type PlayerRef,type CompetitionRef} from "./dartsPlayerDirectoryModel";

const flag=(cc:string)=>/^[A-Z]{2}$/.test(cc)?String.fromCodePoint(...[...cc].map(c=>127397+c.charCodeAt(0))):"";

const css=`.msc-pd{display:grid;gap:9px;min-width:0}.msc-pd button{cursor:pointer}.msc-pd .pd-tabs{display:flex;flex-wrap:wrap;gap:6px}.msc-pd .pd-tabs button[aria-pressed=true]{border-color:#e75273;color:#ffb3c1;background:#39202c}.msc-pd .pd-row{display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid #344557;border-radius:10px;background:#0d151e}.msc-pd .pd-player{flex:1;min-width:0;text-align:left;border:0;background:transparent;color:#eef4fa;font-size:13px;font-weight:800;padding:5px;overflow-wrap:anywhere}.msc-pd .pd-player small{display:block;font-size:10px;font-weight:500;color:#a4bbcd;margin-top:3px}.msc-pd .pd-star{border:1px solid #405068;border-radius:8px;background:#111e2c;color:#f5d852;font-size:19px;min-width:40px;min-height:38px}.msc-pd .pd-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:6px}.msc-pd .pd-metrics>div{background:#101b28;border:1px solid #344557;border-radius:9px;padding:8px;display:grid;gap:3px}.msc-pd .pd-metrics b{color:#f5d852;font-size:18px}.msc-pd .pd-metrics small{font-size:10px;color:#a4bbcd}.msc-pd .pd-note{font-size:11px;color:#a4bbcd;line-height:1.5}.msc-pd input,.msc-pd select{width:100%;min-width:0;box-sizing:border-box;border:1px solid #405068;background:#0d1520;color:#f4f7fa;padding:9px;border-radius:8px}.msc-pd .pd-history{display:grid;gap:6px}.msc-pd .pd-history b{overflow-wrap:anywhere}.msc-pd .pd-history a{color:#9bc6e7}.msc-pd .pd-tag{font-weight:800;color:#f5d852;white-space:nowrap}.msc-pd .pd-row>div{min-width:0;overflow-wrap:anywhere}`;
export default function DartsPlayerDirectory({rows,loading,more,onHistory,onCompetition}:{rows:DartsLiveResult[];loading:boolean;more:boolean;onHistory:(p:PlayerRef)=>void;onCompetition:(c:CompetitionRef)=>void}){
  const {lang,l}=useLiveUi();
  const n=(v:number|null,d=0)=>v===null?"—":v.toLocaleString(lang,{maximumFractionDigits:d});
  const players=React.useMemo(()=>buildPlayerDirectory(rows),[rows]);
  const [favorites,setFavorites]=React.useState<PlayerRef[]>(()=>{try{return readPlayerFavorites(localStorage);}catch{return [];}});
  const [competitionFavorites,setCompetitionFavorites]=React.useState<CompetitionRef[]>(()=>{try{return readCompetitionFavorites(localStorage);}catch{return [];}});
  const [selected,setSelected]=React.useState<PlayerRef|null>(null);
  const [filter,setFilter]=React.useState("");const [onlyFavorites,setOnlyFavorites]=React.useState(false);
  const [limit,setLimit]=React.useState(24);const [detail,setDetail]=React.useState<"history"|"competitions"|"h2h">("history");const [opponent,setOpponent]=React.useState("");
  const [storageError,setStorageError]=React.useState(false);
  const byKey=React.useMemo(()=>new Map(players.map(p=>[p.key,p])),[players]);
  const favoriteKeys=React.useMemo(()=>new Set(favorites.map(p=>p.key)),[favorites]);
  const toggle=(p:PlayerRef)=>{const next=favoriteKeys.has(p.key)?favorites.filter(v=>v.key!==p.key):[...favorites,{key:p.key,name:p.name,source:p.source,country:p.country,verifiedId:p.verifiedId}].slice(-500);setFavorites(next);try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(next));setStorageError(false);window.dispatchEvent(new Event(FOLLOW_CHANGE));}catch{setStorageError(true);}};
  const toggleCompetition=(c:CompetitionRef)=>{const next=competitionFavorites.some(v=>v.key===c.key)?competitionFavorites.filter(v=>v.key!==c.key):[...competitionFavorites,{key:c.key,name:c.name,season:c.season,country:c.country,source:c.source}].slice(-500);setCompetitionFavorites(next);try{localStorage.setItem(COMPETITION_FAVORITES_KEY,JSON.stringify(next));setStorageError(false);window.dispatchEvent(new Event(FOLLOW_CHANGE));}catch{setStorageError(true);}};
  const competitionStar=(c:CompetitionRef)=><button type="button" className="pd-star" aria-label={`Favori : ${c.name}`} aria-pressed={competitionFavorites.some(v=>v.key===c.key)} onClick={()=>toggleCompetition(c)}>{competitionFavorites.some(v=>v.key===c.key)?"★":"☆"}</button>;
  const open=(p:PlayerRef)=>{setSelected(p);setDetail("history");setOpponent("");setLimit(24);};
  const active=selected?(byKey.get(selected.key)||selected):null;
  const matches=React.useMemo(()=>selected?(byKey.get(selected.key)?.matches||[]):[],[selected,byKey]);
  const summary=React.useMemo(()=>summarizePlayer(matches),[matches]);
  const opponents=React.useMemo(()=>playerOpponents(matches),[matches]);
  // Keep a normalized search index for the loaded directory; changing pages or
  // marking favorites no longer normalizes every player name again.
  const playerIndex=React.useMemo(()=>new Map(players.map(p=>[p.key,directoryText(`${p.name} ${p.country} ${p.source}`)])),[players]);
  const visible=React.useMemo(()=>{const q=directoryText(filter);return (onlyFavorites?favorites.map(p=>byKey.get(p.key)||p):players).filter(p=>!q||(playerIndex.get(p.key)??directoryText(`${p.name} ${p.country} ${p.source}`)).includes(q));},[onlyFavorites,favorites,byKey,players,playerIndex,filter]);
  const history=React.useMemo(()=>detail==="h2h"?matches.filter(m=>m.opponent.key===opponent):matches,[detail,matches,opponent]);
  const star=(p:PlayerRef)=><button type="button" className="pd-star" aria-label={favoriteKeys.has(p.key)?`Retirer ${p.name} des favoris`:`Ajouter ${p.name} aux favoris`} aria-pressed={favoriteKeys.has(p.key)} onClick={()=>toggle(p)}>{favoriteKeys.has(p.key)?"★":"☆"}</button>;
  return <div className="msc-pd"><style>{css}</style>
    <div className="pd-note">Répertoire des joueurs présents dans les résultats chargés. Les identités restent séparées par source ; un profil sans identifiant peut regrouper des homonymes. {more?"D’autres pages sont disponibles.":"La couverture dépend des sources connectées."}</div>
    {storageError&&<div role="alert" className="pd-note">Favoris non enregistrés sur cet appareil.</div>}
    {!active?<><div className="pd-tabs"><button className="msc-db-reset" type="button" aria-pressed={!onlyFavorites} onClick={()=>{setOnlyFavorites(false);setLimit(24);}}>{l("JOUEURS")} · {players.length}</button><button className="msc-db-reset" type="button" aria-pressed={onlyFavorites} onClick={()=>{setOnlyFavorites(true);setLimit(24);}}>★ {l("FAVORIS")} · {favorites.length}</button></div>
      <input aria-label="Filtrer les joueurs chargés" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(24);}} placeholder="Filtrer les joueurs affichés…"/>
      {visible.slice(0,limit).map(p=><div className="pd-row" key={p.key}><button type="button" className="pd-player" onClick={()=>open(p)}>{flag(p.country)} {p.name}<small>{p.source} · {p.verifiedId?"ID fournisseur":"Identité à confirmer"} · {byKey.get(p.key)?.matches.length||0} matchs chargés</small></button>{star(p)}</div>)}
      {visible.length>limit&&<button type="button" className="msc-db-more" onClick={()=>setLimit(v=>v+24)}>PLUS DE JOUEURS</button>}
      {onlyFavorites&&<><div className="pd-note">COMPÉTITIONS / LIGUES FAVORITES · {competitionFavorites.length}</div>{competitionFavorites.map(c=><div className="pd-row" key={c.key}><button type="button" className="pd-player" onClick={()=>onCompetition(c)}>{flag(c.country)} {c.name}<small>{c.source} · {c.season||"Saison inconnue"}</small></button>{competitionStar(c)}</div>)}</>}
      {!visible.length&&!loading&&<div className="msc-db-empty">{onlyFavorites?"Aucun favori correspondant.":"Aucun joueur dans les résultats chargés. Lance une recherche par nom ou charge la page suivante."}</div>}
    </>:<><div className="pd-tabs"><button type="button" className="msc-db-reset" onClick={()=>{setSelected(null);setLimit(24);}}>{l('‹ RÉPERTOIRE')}</button><button type="button" className="msc-db-search" disabled={loading} onClick={()=>onHistory(active)}>RECHERCHER TOUT L’HISTORIQUE</button></div>
      <div className="pd-row"><div style={{flex:1}}><strong>{flag(active.country)} {active.name}</strong><div className="pd-note">{active.source} · {active.verifiedId?"Identifiant fournisseur":"Identité non confirmée"}</div></div>{star(active)}</div>
      {dartsIdentityCandidate(active) && <SportIdentityPanel key={active.key} candidate={dartsIdentityCandidate(active)!}/>}
      <div className="pd-metrics">{[["Matchs chargés",n(summary.matches)],["Victoires / défaites",`${summary.wins} / ${summary.losses}`],["Victoires",summary.winRate===null?"—":`${n(summary.winRate,1)} %`],[`3DA · ${summary.avgCount} matchs`,n(summary.average,2)],[`9 premières · ${summary.first9Count} matchs`,n(summary.first9,2)],[`180 · ${summary.n180Count} matchs`,n(summary.count180)],["Meilleur finish",n(summary.highest)],[`Doubles · ${summary.checkoutCount} matchs`,summary.checkoutRate===null?"—":`${n(summary.checkoutRate,1)} %`]].map(([label,value])=><div key={label}><b>{value}</b><small>{l(label)}</small></div>)}</div>
      <div className="pd-note">Statistiques des matchs chargés uniquement. 3DA et 9 premières : moyenne arithmétique des moyennes publiées, non pondérée par les fléchettes. « — » = donnée non publiée ou non calculable. Aucun palmarès extrapolé.</div>
      <div className="pd-tabs">{([['history','MATCHS'],['competitions','COMPÉTITIONS'],['h2h','FACE-À-FACE']] as const).map(([id,label])=><button key={id} type="button" className="msc-db-reset" aria-pressed={detail===id} onClick={()=>{setDetail(id);setLimit(24);}}>{l(label)}</button>)}</div>
      {detail==="competitions"?<>{summary.competitions.slice(0,limit).map(c=><div className="pd-row" key={c.key}><div style={{flex:1}}><b>{flag(c.country)} {c.name} {c.season}</b><div className="pd-note">{c.source} · {c.matches} matchs · {c.wins} victoires</div></div>{c.finalWins>0&&<span className="pd-tag">{c.finalWins} finale(s) gagnée(s)</span>}{competitionStar(c)}</div>)}{summary.competitions.length>limit&&<button type="button" className="msc-db-more" onClick={()=>setLimit(v=>v+24)}>PLUS DE COMPÉTITIONS</button>}</>:<>
      {detail==="h2h"&&<><select aria-label="Adversaire" value={opponent} onChange={e=>{setOpponent(e.target.value);setLimit(24);}}><option value="">Choisir un adversaire</option>{opponents.map(o=><option value={o.ref.key} key={o.ref.key}>{o.ref.name} · {o.wins} V / {o.losses} D</option>)}</select>{opponent&&<div className="pd-note">Confrontations chargées : {history.length} · {history.filter(m=>m.won).length} victoire(s).</div>}</>}
      <div className="pd-history">{history.slice(0,limit).map((m,i)=><div className="pd-row" key={`${m.row.id}-${i}`}><div style={{flex:1}}><b>{m.opponent.name}</b><div className="pd-note">{m.row.playedOn?.slice(0,10)||"Date inconnue"} · {m.row.competition} · {m.row.round||"Tour non publié"}</div>{/^https:\/\//i.test(m.row.sourceUrl||"")&&<a className="msc-db-source" href={m.row.sourceUrl!} target="_blank" rel="noopener noreferrer">Source ↗</a>}</div><span className="pd-tag">{m.won?"V":"D"} · {m.player.score??"—"}–{(m.won?m.row.loser:m.row.winner).score??"—"}</span></div>)}</div>
      {history.length>limit&&<button type="button" className="msc-db-more" onClick={()=>setLimit(v=>v+24)}>PLUS DE MATCHS</button>}
      </>}{!matches.length&&!loading&&<div className="msc-db-empty">Aucun match chargé pour ce profil. Recherche son historique.</div>}
    </>}
  </div>;
}
