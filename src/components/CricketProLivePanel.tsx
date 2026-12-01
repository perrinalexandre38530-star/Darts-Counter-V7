import React from "react";
import { createPortal } from "react-dom";
import { BottomNavIcon } from "./BottomNav";
import ShoveFloatingHeader from "./ShoveFloatingHeader";
import { MSS_HIT } from "../lib/mssVisualCharter";
import type { CricketState } from "../lib/cricketEngine";
import type { CricketDartEvent } from "../lib/cricketStats";
import { buildCricketLive } from "../lib/cricketProLive";
import MssSectorHeatmap from "./MssSectorHeatmap";
import "./X01FloatingStats.css";
import "./X01ProVisual.css";
import "./CricketProLivePanel.css";

export type CricketProPanel = "stats" | "ranking" | "log";
const LABELS = {stats:"STATS",ranking:"CLASSEMENT",log:"LOG"} as const;
function ToolIcon({panel}:{panel:CricketProPanel}) {
  if(panel==="stats") return <BottomNavIcon name="stats" size={19}/>;
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {panel==="ranking" ? <path d="M7 3h10v5a5 5 0 0 1-10 0zM7 5H3v2a4 4 0 0 0 5 4M17 5h4v2a4 4 0 0 1-5 4M12 13v5m-5 3h10m-8-3h6"/> : <path d="M8 5h12M8 12h12M8 19h12M3 5h1M3 12h1M3 19h1"/>}
  </svg>;
}

export function CricketProTools({accent,open,onOpen,children}:{accent:string;open:CricketProPanel|null;onOpen:(panel:CricketProPanel)=>void;children?:React.ReactNode}) {
  return <div data-cricket-pro-tools="1" className={`mss-x01-game-tools cricket-pro-tools${children?" with-extra":""}`}>
    {(["stats","ranking","log"] as const).map(panel=><button type="button" key={panel} className="mss-x01-stats-trigger" style={{color:accent,"--x01-stats-accent":accent} as React.CSSProperties} aria-label={`${LABELS[panel]} Cricket`} aria-haspopup="dialog" aria-expanded={open===panel} onClick={()=>onOpen(panel)}>
      <ToolIcon panel={panel}/><span>{LABELS[panel]}</span>
    </button>)}
    {children}
  </div>;
}

type LivePlayer = ReturnType<typeof buildCricketLive>["players"][number];
type Row = {label:string;value:(p:LivePlayer)=>number|null;digits?:number;suffix?:string;best?:"high"|"low"};
function Hit({hit}:{hit:string}) {
  const kind=hit==="MISS"?"miss":hit==="DBULL"?"dbull":hit==="SBULL"?"bull":hit==="?"?"unknown":hit[0].toLowerCase();
  return <span className={`xfs-hit ${kind}`}>{hit==="SBULL"?"BULL25":hit==="DBULL"?"BULL50":hit}</span>;
}
function avatarStyle(p:any):React.CSSProperties {
  const url=p?.avatarDataUrl || p?.avatarUrl || p?.photoDataUrl || p?.avatar;
  return typeof url==="string" && url ? {"--xfs-avatar":`url(${JSON.stringify(url)})`} as React.CSSProperties : {};
}
function format(value:number|null,row:Row) {
  return value===null || !Number.isFinite(value)?"—":value.toFixed(row.digits??0).replace(".",",")+(row.suffix??"");
}
function bestIndices(values:(number|null)[],row:Row) {
  if (!row.best || values.length<2 || values.some(v=>v===null||!Number.isFinite(v))) return [];
  const n=values as number[];
  const best=row.best==="low"?Math.min(...n):Math.max(...n);
  const indices=n.flatMap((v,i)=>v===best?[i]:[]);
  return indices.length===1?indices:[];
}
type DetailTab = "overview" | "visits" | "hits";
const DETAIL_TABS: {id:DetailTab;label:string}[] = [
  {id:"overview",label:"SYNTHÈSE"}, {id:"visits",label:"VOLÉES"}, {id:"hits",label:"IMPACTS"},
];
function numberLabel(value:number|null,digits=0) {
  return value===null||!Number.isFinite(value)?"—":value.toFixed(digits).replace(".",",");
}
function goalLabel(segment:number) {
  return segment===25?"BULL":segment===26?"DOUBLES":segment===27?"TRIPLES":segment===28?"3 DANS UN LIT":String(segment);
}
function CricketPerformanceDetail({p,tab,hiddenTargets,marksGame}:{p:LivePlayer;tab:Exclude<DetailTab,"overview">;hiddenTargets:boolean;marksGame:boolean}) {
  const {physical:h,credits:c}=p.performance;
  if(tab==="visits") {
    if(!marksGame) return <p className="xfs-note">Les marques ne sont pas un indicateur pertinent pour cette variante.</p>;
    if(!c) return <p className="xfs-note">Journal non concordant : distribution des marques indisponible.</p>;
    const peak=Math.max(1,...c.bins);
    return <section className="cricket-p3-section">
      <div className="cricket-p3-kpis">
        <div><small>MPR / 3 fl.</small><strong>{numberLabel(c.mpr3,2)}</strong></div>
        <div><small>MPR volées terminées</small><strong>{numberLabel(c.completedMpr,2)}</strong></div>
        <div><small>Meilleure volée terminée</small><strong>{numberLabel(c.bestCompleted)}</strong></div>
        <div><small>Volées de 9 marques</small><strong>{c.bins[9]}</strong></div>
      </div>
      <h3>DISTRIBUTION DES MARQUES · {c.completedCount} VOLÉES TERMINÉES</h3>
      <div className="cricket-p3-distribution" role="list" aria-label="Distribution des marques créditées">
        {c.bins.map((n,i)=><div key={i} role="listitem" className="cricket-p3-bin" aria-label={`${i===10?"Plus de 9":i} marques : ${n} volées`}><span>{i===10?">9":i}</span><div><i style={{width:`${100*n/peak}%`}}/></div><b>{n}</b></div>)}
      </div>
      <p className="xfs-note">Volée en cours exclue de la distribution. Une volée écourtée par la fin de manche est comptée sans ajouter de MISS. Les objectifs combinés peuvent dépasser 9 marques créditées.</p>
      <p className="xfs-note">MPR / 3 fl. = 3 × marques créditées / fléchettes réellement lancées, y compris la volée en cours. MPR volées terminées = marques de ces volées / nombre de volées terminées.</p>
    </section>;
  }
  const sectors=h.segments.map((v,i)=>({label:String(i+1),s:v[0],d:v[1],t:v[2],total:v.reduce((a,b)=>a+b,0)}));
  const pct=(n:number)=>h.known?numberLabel(100*n/h.known,1)+" %":"—";
  return <section className="cricket-p3-section">
    <div className="cricket-p3-kpis">
      <div><small>Simples</small><strong>{h.singles}</strong></div>
      <div><small>Doubles</small><strong>{h.doubles}</strong></div>
      <div><small>Triples</small><strong>{h.triples}</strong></div>
      <div><small>MISS</small><strong>{h.miss}</strong></div>
      <div><small>BULL25</small><strong>{h.bull}</strong></div>
      <div><small>BULL50</small><strong>{h.dbull}</strong></div>
      {marksGame&&<div><small>Impacts crédités</small><strong>{c?.efficiency!=null?numberLabel(c.efficiency*100,1)+" %":"—"}</strong></div>}
    </div>
    <h3>HEATMAP · {h.known}/{h.darts} IMPACTS RENSEIGNÉS</h3>
    <MssSectorHeatmap segments={h.segments} bull={h.bull} dbull={h.dbull}/>
    <p className="xfs-note">Fréquence des impacts physiques (échelle relative à ce joueur), pas un taux de réussite sur une cible intentionnelle.{h.unknown?` ${h.unknown} impact(s) inconnu(s) exclu(s).`:""}</p>
    <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label="Impacts physiques par secteur">
      <table className="xfs-table"><thead><tr><th>SECTEUR</th><th>S</th><th>D</th><th>T</th><th>TOTAL</th><th>PART</th></tr></thead><tbody>
        {sectors.map(v=><tr key={v.label}><th scope="row">{v.label}</th><td>{v.s}</td><td>{v.d}</td><td>{v.t}</td><td>{v.total}</td><td>{pct(v.total)}</td></tr>)}
        <tr><th scope="row">BULL</th><td>{h.bull}</td><td>{h.dbull}</td><td>—</td><td>{h.bull+h.dbull}</td><td>{pct(h.bull+h.dbull)}</td></tr>
        <tr><th scope="row">MISS</th><td colSpan={3}>—</td><td>{h.miss}</td><td>{pct(h.miss)}</td></tr>
      </tbody></table>
    </div>
    {marksGame&&!hiddenTargets&&c?.byGoal!=null&&c.byGoal.length>0&&<>
      <h3>MARQUES CRÉDITÉES PAR OBJECTIF</h3>
      <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label="Marques créditées par objectif"><table className="xfs-table"><thead><tr><th>OBJECTIF</th><th>MARQUES</th></tr></thead><tbody>{[...c.byGoal].sort((a,b)=>a.segment-b.segment).map(g=><tr key={g.segment}><th scope="row">{goalLabel(g.segment)}</th><td>{g.marks}</td></tr>)}</tbody></table></div>
      <p className="xfs-note">Les objectifs virtuels sont séparés des secteurs physiques ; un même impact peut créditer plusieurs objectifs.</p>
    </>}
  </section>;
}
type Props = {
  panel:CricketProPanel;onClose:()=>void;onPanel:(panel:CricketProPanel)=>void;
  accent:string;tickerSrc:string;gameLabel:string;state:CricketState;
  events:readonly CricketDartEvent[];legId:string;teamMode:boolean;profiles:ReadonlyMap<string,any>;
};
export default function CricketProLivePanel({panel,onClose,onPanel,accent,tickerSrc,gameLabel,state,events,legId,teamMode,profiles}:Props) {
  const box=React.useRef<HTMLDivElement>(null);
  const closeRef=React.useRef(onClose);closeRef.current=onClose;
  const [player,setPlayer]=React.useState("");
  const [detailTab,setDetailTab]=React.useState<DetailTab>("overview");
  const [detailPlayer,setDetailPlayer]=React.useState("");
  const [completedOnly,setCompletedOnly]=React.useState(false);
  const [limit,setLimit]=React.useState(40);
  React.useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    box.current?.querySelector<HTMLElement>("[data-shove-floating-header] button")?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeRef.current();return;}
      if(e.key!=="Tab") return;
      const controls=Array.from(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),[tabindex="0"]')??[]).filter(el=>el.getClientRects().length>0);
      if(!controls.length)return;
      if(e.shiftKey && document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1].focus();}
      else if(!e.shiftKey && document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus();}
    };
    document.addEventListener("keydown",key,true);
    return ()=>{document.removeEventListener("keydown",key,true);previous?.focus();};
  },[]);
  // Rebuild only while the panel is mounted. Recorder is a mutable ref, state changes on accepted hits/undo.
  const model=React.useMemo(()=>buildCricketLive(state,events,legId,teamMode),[state,events,legId,teamMode]);
  const {players,ranking,official}=model;
  const isMarks=state.variant!=="enculette";
  const showPoints=state.withPoints||!isMarks;
  const playerName=new Map(players.map(p=>[p.id,p.name]));
  const selectedDetail=players.find(p=>p.id===detailPlayer)??players[0];
  const rows:Row[]=[
    ...(showPoints?[{label:"Score",value:(p:LivePlayer)=>p.score,best:state.cutThroat?"low" as const:"high" as const}]:[]),
    ...(isMarks?[
      {label:`Cibles fermées / ${model.targetCount}`,value:(p:LivePlayer)=>p.closed,best:"high" as const},
      {label:"Marques au tableau",value:(p:LivePlayer)=>p.tableMarks,best:"high" as const},
    ]:[]),
    {label:"Fléchettes",value:p=>p.stats?p.darts:null},
    {label:"Volées commencées",value:p=>p.stats?p.visits:null},
    ...(isMarks?[
      {label:"MPR",value:(p:LivePlayer)=>p.stats&&p.stats.visits?p.stats.mpr:null,digits:2,best:"high" as const},
      {label:"MPR / 3 fl.",value:(p:LivePlayer)=>p.performance.credits?.mpr3??null,digits:2,best:"high" as const},
      {label:"Impacts crédités",value:(p:LivePlayer)=>p.performance.credits?.efficiency!=null?p.performance.credits.efficiency*100:null,digits:1,suffix:" %",best:"high" as const},
      {label:"Marques créditées",value:(p:LivePlayer)=>p.stats?.totalMarks??null,best:"high" as const},
      {label:"Meilleure volée (marques)",value:(p:LivePlayer)=>p.stats&&p.stats.visits?p.stats.bestVisitMarks:null,best:"high" as const},
    ]:[]),
    {label:"Impacts non MISS",value:p=>p.stats&&p.stats.darts?p.stats.hitRate*100:null,digits:1,suffix:" %",best:"high"},
  ];
  const filtered=model.visits.filter(v=>(!player||v.playerId===player)&&(!completedOnly||v.complete)).slice().reverse();
  const style={"--xfs-accent":accent,"--xfs-s":MSS_HIT.simple,"--xfs-d":MSS_HIT.double,"--xfs-t":MSS_HIT.triple,"--xfs-miss":MSS_HIT.miss,"--xfs-bull":MSS_HIT.bull,"--xfs-dbull":MSS_HIT.dbull} as React.CSSProperties;
  const title=panel==="stats"?"STATISTIQUES DE LA PARTIE":panel==="ranking"?"CLASSEMENT LIVE":"LOG DES VOLÉES";
  return createPortal(<div className="xfs-backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
    <div className="xfs-dialog cricket-pro-dialog" ref={box} role="dialog" aria-modal="true" aria-label={`${title} · ${gameLabel}`} style={style}>
      <div className="xfs-mss-header"><ShoveFloatingHeader title={title} accent={accent} tickerSrc={tickerSrc} tickerAlt={gameLabel} onClose={onClose}/><small>{gameLabel} · {state.cutThroat?"CUT-THROAT":showPoints?"AVEC POINTS":"SANS POINTS"} · {teamMode?"ÉQUIPES":players.length===2?"DUEL":"MULTI"}</small></div>
      <main className="xfs-body" key={panel}>
        {panel!=="ranking"&&model.incomplete&&<p className="xfs-note" role="status">Journal statistique incomplet ou non concordant : les valeurs concernées restent indisponibles.</p>}
        {panel==="stats"&&<>
          <div className="cricket-p3-tabs" role="group" aria-label="Détail des statistiques">
            {DETAIL_TABS.filter(t=>isMarks||t.id!=="visits").map(t=><button type="button" key={t.id} aria-pressed={detailTab===t.id} onClick={()=>setDetailTab(t.id)}>{t.label}</button>)}
          </div>
          {detailTab==="overview"?<>
          {players.length===2?<section className="xfs-end-style-sheet">
            <div className="xfs-end-duel-head">
              <div className="xfs-end-player-head left" style={avatarStyle(profiles.get(players[0].id))}><i className="xfs-end-player-avatar" aria-hidden="true"/><span>{players[0].name}</span></div>
              <div className="xfs-end-stat-head">STATS</div>
              <div className="xfs-end-player-head right" style={avatarStyle(profiles.get(players[1].id))}><i className="xfs-end-player-avatar" aria-hidden="true"/><span>{players[1].name}</span></div>
            </div>
            <div className="xfs-end-duel-table">{rows.map(row=>{
              const values=players.map(row.value),best=bestIndices(values,row);
              return <div className="xfs-end-duel-row" key={row.label}>
                <div className={`xfs-end-duel-value left${best.includes(0)?" best":""}`}>{format(values[0],row)}<i className={`xfs-end-line left${best.includes(0)?" best":""}`}/></div>
                <div className="xfs-end-duel-label">{row.label}</div>
                <div className={`xfs-end-duel-value right${best.includes(1)?" best":""}`}>{format(values[1],row)}<i className={`xfs-end-line right${best.includes(1)?" best":""}`}/></div>
              </div>;
            })}</div>
          </section>:<div className="xfs-table-scroll" tabIndex={0} role="region" aria-label="Comparatif des joueurs">
            <table className="xfs-table"><thead><tr><th>STAT</th>{players.map(p=><th key={p.id}>{p.name}{p.team&&<small className="cricket-pro-team">ÉQUIPE {p.team}</small>}</th>)}</tr></thead><tbody>
              {rows.map(row=>{const values=players.map(row.value),best=bestIndices(values,row);return <tr key={row.label}><th scope="row">{row.label}</th>{players.map((p,i)=><td key={p.id} className={best.includes(i)?"cricket-pro-best":""}>{format(values[i],row)}</td>)}</tr>;})}
            </tbody></table>
          </div>}
          <p className="xfs-note">{isMarks?"MPR : marques créditées / volées commencées, selon le journal de la partie. Une volée en cours peut donc faire évoluer cette moyenne. ":""}Impacts non MISS : tous les impacts physiques renseignés, même hors objectif.{teamMode?" Statistiques individuelles, pas de cumul d'équipe.":""} {isMarks?"Impacts crédités : fléchettes ayant produit au moins une marque selon les règles.":""}</p>
          </>:selectedDetail&&<>
            <div className="xfs-log-filters"><select aria-label="Joueur à analyser" value={selectedDetail.id} onChange={e=>setDetailPlayer(e.target.value)}>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <CricketPerformanceDetail p={selectedDetail} tab={detailTab} hiddenTargets={!!state.hiddenTargets} marksGame={isMarks}/>
          </>}
        </>}
        {panel==="ranking"&&<>
          {official.length>0&&<div className="xfs-winner">{teamMode?"Résultat moteur : ":"Arrivée enregistrée : "}{official.map(id=>playerName.get(id)).join(" · ")}</div>}
          <p className="xfs-note">{teamMode?"Progression individuelle en équipes (pas de classement officiel des équipes). ":official.length?"Les arrivées enregistrées sont prioritaires. ":"Classement provisoire. "}{isMarks?"Autres joueurs : cibles fermées, marques au tableau"+(showPoints?state.cutThroat?", puis score croissant.":", puis score décroissant.":"."):"Score décroissant."}</p>
          <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label="Classement Cricket">
            <table className="xfs-table xfs-rank"><thead><tr><th>JOUEUR</th><th>STATUT</th>{isMarks&&<><th>FERMÉES</th><th>MARQUES</th></>}{showPoints&&<th>PTS</th>}</tr></thead>
              <tbody>{ranking.map(p=><tr key={p.id}><th scope="row">{p.name}{p.team&&<small className="cricket-pro-team">ÉQUIPE {p.team}</small>}</th><td>{p.eliminated?"Éliminé":official.includes(p.id)?teamMode?"Résultat moteur":`${official.indexOf(p.id)+1}ᵉ`:p.active?"En jeu":"—"}</td>{isMarks&&<><td>{p.closed}/{model.targetCount}</td><td>{p.tableMarks}</td></>}{showPoints&&<td>{p.score}</td>}</tr>)}</tbody>
            </table>
          </div>
        </>}
        {panel==="log"&&<>
          <div className="xfs-log-filters">
            <select aria-label="Filtrer par joueur" value={player} onChange={e=>{setPlayer(e.target.value);setLimit(40);}}><option value="">Tous les joueurs</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <button type="button" aria-pressed={completedOnly} onClick={()=>{setCompletedOnly(v=>!v);setLimit(40);}}>{completedOnly?"Volées terminées":"Toutes les volées"}</button>
          </div>
          <p className="xfs-note">De la plus récente à la plus ancienne · impacts physiques, sans fléchettes ajoutées.</p>
          {!filtered.length&&<p className="xfs-empty">Aucune volée enregistrée.</p>}
          <div className="xfs-log">{filtered.slice(0,limit).map(v=><article key={v.key}>
            <div className="xfs-log-top"><small>R {v.round}</small><strong>{playerName.get(v.playerId)??"—"}</strong>{isMarks&&<b>{v.marks??"—"}</b>}</div>
            <div className="xfs-log-bottom"><span>{v.hits.length}/3 fl. · {v.complete?"Terminée":"En cours"}{isMarks?" · marques":""}</span><div className="xfs-hits">{v.hits.map((hit,i)=><Hit key={i} hit={hit}/>)}</div></div>
          </article>)}</div>
          {filtered.length>limit&&<button className="xfs-more" type="button" onClick={()=>setLimit(n=>n+40)}>Afficher 40 volées de plus ({filtered.length-limit})</button>}
        </>}
      </main>
      <nav className="xfs-tabs cricket-pro-tabs" aria-label="Statistiques Cricket">{(["stats","ranking","log"] as const).map(p=><button key={p} type="button" aria-pressed={p===panel} onClick={()=>onPanel(p)}><ToolIcon panel={p}/>{LABELS[p]}</button>)}</nav>
    </div>
  </div>,document.body);
}
