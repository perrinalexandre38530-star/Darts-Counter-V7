import React from "react";
import BackDot from "../../components/BackDot";
import ConfigTickerHeader from "../../components/ConfigTickerHeader";
import { StatsShellCard, StatsShellStyles } from "../../components/menus/StatsShellCard";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import { aggregateTenpin, restoreTenpinRecord, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import BowlingTenpinReport, { TenpinAvatar } from "./BowlingTenpinReport";
import tickerFr from "../../assets/tickers/ticker_bowling_sport_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_sport_en.webp";
import "./bowlingTenpin.css";
export default function BowlingTenpinStats({store,go,params,detail=false}:{store?:Store;go:(to:string,params?:any)=>void;params:any;detail?:boolean}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const [rows,setRows]=React.useState<ReturnType<typeof aggregateTenpin>>([]);
  const [game,setGame]=React.useState<BowlingHistoryGame|null>(null);
  const [loading,setLoading]=React.useState(true),[error,setError]=React.useState(false);
  const [selected,setSelected]=React.useState(String(params?.playerId??store?.activeProfileId??""));
  const [tab,setTab]=React.useState<"profile"|"ranking"> (params?.view==="ranking"?"ranking":"profile");
  const history=()=>go("bowling_tenpin_history",{precisionSport:"bowling"});
  const back=()=>go("stats",{precisionSport:"bowling"});
  const id=String(params?.matchId??params?.resumeId??"");
  React.useEffect(()=>{let cancelled=false;const scope=getStorageUser();setLoading(true);setError(false);setGame(null);
    void (async()=>{try{if(detail){const record=await History.get(id);if(getStorageUser()!==scope||!record)throw new Error("Missing match");const next=restoreTenpinRecord(record);if(!cancelled)setGame(next);}
      else{const records=await History.list();if(getStorageUser()!==scope)throw new Error("Account changed");const next=aggregateTenpin(records);if(!cancelled)setRows(next);}}
      catch{if(!cancelled)setError(true);}finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};},[detail,id]);
  if(detail&&game)return <BowlingTenpinReport game={game} store={store} onBack={history} actions={<button onClick={history}>{fr?"Retour historique":"Back to history"}</button>}/>;
  const p=rows.find(p=>p.id===selected)??rows[0];
  const pct=(n:number,d:number)=>d?(n*100/d).toFixed(1)+" %":"–";
  return <main className="tenpin-report stats-shell-page" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}><StatsShellStyles theme={theme}/>
    <ConfigTickerHeader src={fr?tickerFr:tickerEn} alt="BOWLING TEN-PIN" height={78} sticky={false} left={<BackDot onClick={detail?history:back}/>}/>
    <div className="tenpin-report-title"><b>{detail?(fr?"DÉTAIL DE PARTIE":"MATCH DETAIL"):(fr?"STATISTIQUES BOWLING":"BOWLING STATISTICS")}</b></div>
    {loading?<p role="status">{fr?"Chargement…":"Loading…"}</p>:error?<p role="alert">{fr?"Historique indisponible ou sauvegarde illisible.":"History unavailable or unreadable."}</p>:!detail&&<>
      <div className="tenpin-report-tabs"><button aria-pressed={tab==="profile"} onClick={()=>setTab("profile")}>{fr?"PROFILS":"PROFILES"}</button><button aria-pressed={tab==="ranking"} onClick={()=>setTab("ranking")}>{fr?"CLASSEMENT":"RANKING"}</button></div>
      {!rows.length?<p>{fr?"Aucune partie Ten-pin terminée et enregistrée.":"No finished Ten-pin matches saved."}</p>:tab==="ranking"?<div className="tenpin-rank">{rows.map((r,i)=><div key={r.id}><b>{i+1}</b><TenpinAvatar id={r.id} name={r.name} store={store}/><strong>{r.name}<small> · {r.games} {fr?"parties":"games"}</small></strong><b>{r.average.toFixed(1)}</b></div>)}</div>:p&&<>
        <select aria-label={fr?"Joueur":"Player"} value={p.id} onChange={e=>setSelected(e.target.value)} style={{background:theme.card,color:theme.text,border:"1px solid "+theme.borderSoft,borderRadius:12,padding:10}}>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <div className="tenpin-podium"><div><TenpinAvatar id={p.id} name={p.name} store={store} size={60}/><strong>{p.name}</strong><b>{p.average.toFixed(1)}</b><small>{fr?"Moyenne":"Average"}</small></div></div>
        <div className="tenpin-stat-comparison">{[
          [fr?"Parties":"Games",p.games],[fr?"Meilleur score":"High game",p.high],[fr?"Victoires (ex æquo inclus)":"Wins (ties included)",p.wins],["Strikes",p.strikes],[fr?"Taux de strike":"Strike rate",pct(p.strikes,p.strikeOpportunities)],["Spares",p.spares],[fr?"Conversion spare":"Spare conversion",pct(p.spares,p.spareChances)],[fr?"Moyenne première boule":"First ball average",p.firstBallCount?(p.firstBallPins/p.firstBallCount).toFixed(1):"–"],[fr?"Parties parfaites":"Perfect games",p.perfect],[fr?"Parties sans frame ouverte":"Clean games",p.clean]
        ].map(([label,value])=><section key={String(label)}><strong>{label}</strong><b style={{fontSize:24,color:theme.primary}}>{value}</b></section>)}</div>
        <section className="tenpin-stat-comparison"><section><strong>{fr?"ÉVOLUTION · 20 dernières parties":"PROGRESS · Last 20 games"}</strong>{p.points.slice(-20).map((point,i)=><div key={i}><span>{new Date(point.date).toLocaleDateString(fr?"fr-FR":"en-GB")}</span><span className="tenpin-stat-track"><i style={{width:point.score/300*100+"%"}}/></span><b>{point.score}</b></div>)}</section></section>
      </>}
    </>}
    <StatsShellCard theme={theme} title={fr?"HISTORIQUE":"HISTORY"} subtitle={fr?"Parties terminées et en cours":"Finished and ongoing matches"} onClick={history} onInfo={history}/>
  </main>;
}
