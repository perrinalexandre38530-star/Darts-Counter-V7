import React from "react";
import { TenpinAction,TenpinIcon } from "./TenpinPremiumUI";
import { createTenpinRematch } from "./bowlingPremiumStats";
import { saveTenpinCheckpoint } from "./bowlingPersistence";
import BowlingSportHeader from "./BowlingSportHeader";
import { StatsShellCard, StatsShellStyles } from "../../components/menus/StatsShellCard";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import { aggregateTenpin, restoreTenpinRecord, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import BowlingTenpinReport, { TenpinAvatar } from "./BowlingTenpinReport";
import { BOWLING_VARIANTS,bowlingVariantName,normalizeBowlingVariant } from "../../engine/bowling/bowlingEngine";
import "./bowlingTenpin.css";
export default function BowlingTenpinStats({store,go,params,detail=false}:{store?:Store;go:(to:string,params?:any)=>void;params:any;detail?:boolean}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const [variant,setVariant]=React.useState(()=>normalizeBowlingVariant(params?.bowlingVariant));
  const [rows,setRows]=React.useState<ReturnType<typeof aggregateTenpin>>([]);
  const [game,setGame]=React.useState<BowlingHistoryGame|null>(null);
  const [finished,setFinished]=React.useState(false),[replayBusy,setReplayBusy]=React.useState(false),[replayError,setReplayError]=React.useState("");
  const replayLock=React.useRef(false),pending=React.useRef<BowlingHistoryGame|null>(null),loadedScope=React.useRef(getStorageUser());
  const alive=React.useRef(true);
  React.useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
  const [loading,setLoading]=React.useState(true),[error,setError]=React.useState(false);
  const [selected,setSelected]=React.useState(String(params?.playerId??store?.activeProfileId??""));
  const [tab,setTab]=React.useState<"profile"|"ranking"> (params?.view==="ranking"?"ranking":"profile");
  const history=()=>go("bowling_tenpin_history",{precisionSport:"bowling"});
  const back=()=>go("stats",{precisionSport:"bowling"});
  const id=String(params?.matchId??params?.resumeId??"");
  React.useEffect(()=>{let cancelled=false;const scope=getStorageUser();setLoading(true);setError(false);setGame(null);setFinished(false);setReplayError("");pending.current=null;loadedScope.current=scope;
    void (async()=>{try{if(detail){const record=await History.get(id);if(getStorageUser()!==scope||!record)throw new Error("Missing match");const next=restoreTenpinRecord(record);if(!cancelled){setGame(next);setFinished(record.status==="finished");}}
      else{const records=await History.list();if(getStorageUser()!==scope)throw new Error("Account changed");const next=aggregateTenpin(records,variant);if(!cancelled)setRows(next);}}
      catch{if(!cancelled)setError(true);}finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};},[detail,id,variant]);
  async function replay(){
    if(!game||!finished||replayLock.current)return;
    const scope=loadedScope.current;
    replayLock.current=true;setReplayBusy(true);setReplayError("");
    try{
      if(getStorageUser()!==scope)throw new Error("ACCOUNT_CHANGED");
      const next=pending.current??createTenpinRematch(game);pending.current=next;
      await saveTenpinCheckpoint(next,scope);
      if(!alive.current||getStorageUser()!==scope)return;
      pending.current=null;go("bowling_tenpin_play",{precisionSport:"bowling",resumeId:next.id});
    }catch{if(alive.current)setReplayError(fr?"Revanche non confirmée. Réessaie.":"Rematch not confirmed. Try again.");}
    finally{replayLock.current=false;if(alive.current)setReplayBusy(false);}
  }
  if(detail&&game)return <BowlingTenpinReport archived game={game} store={store} onBack={()=>{if(!replayLock.current)history();}} saving={replayBusy} error={replayError} actions={<>
    {finished&&<span role="status" className="tenpin-saved-status"><TenpinIcon name="saved" size={16}/>{fr?"Partie enregistrée":"Match saved"}</span>}
    <TenpinAction icon="history" onClick={history} disabled={replayBusy} label={fr?"Historique":"History"}/>
    {finished&&<><TenpinAction icon="replay" onClick={()=>void replay()} disabled={replayBusy} label={fr?"Rejouer":"Replay"}/><TenpinAction icon="new" onClick={()=>go("games",{precisionSport:"bowling",precisionSection:game.arcade?"arcade":"quick",bowlingVariant:game.session.match.rules?.variant??"classic"})} disabled={replayBusy} label={fr?"Nouvelle partie":"New game"}/></>}
  </>}/>;

  const p=rows.find(p=>p.id===selected)??rows[0];
  const pct=(n:number,d:number)=>d?(n*100/d).toFixed(1)+" %":"–";
  return <main className="tenpin-report stats-shell-page bowling-stats-center" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}><StatsShellStyles theme={theme}/>
    <BowlingSportHeader fr={fr} onBack={detail?history:back}/>
    <div className="tenpin-report-title"><b>{detail?(fr?"DÉTAIL DE PARTIE":"MATCH DETAIL"):(fr?"STATISTIQUES BOWLING":"BOWLING STATISTICS")}</b></div>
    {!detail&&<select aria-label={fr?"Variante":"Variant"} value={variant} onChange={e=>setVariant(normalizeBowlingVariant(e.target.value))} style={{background:theme.card,color:theme.text,padding:8,borderRadius:10}}>{BOWLING_VARIANTS.map(v=><option key={v} value={v}>{bowlingVariantName(v)}</option>)}</select>}
    {loading?<p role="status">{fr?"Chargement…":"Loading…"}</p>:error?<p role="alert">{fr?"Historique indisponible ou sauvegarde illisible.":"History unavailable or unreadable."}</p>:!detail&&<>
      <div className="tenpin-report-tabs"><button aria-pressed={tab==="profile"} onClick={()=>setTab("profile")}>{fr?"PROFILS":"PROFILES"}</button><button aria-pressed={tab==="ranking"} onClick={()=>setTab("ranking")}>{fr?"CLASSEMENT":"RANKING"}</button></div>
      {!rows.length?<p>{fr?"Aucune partie terminée pour cette variante.":"No finished games for this variant."}</p>:tab==="ranking"?<div className="tenpin-rank">{rows.map((r,i)=><div key={r.id}><b>{i+1}</b><TenpinAvatar id={r.id} name={r.name} store={store}/><strong>{r.name}<small> · {r.games} {fr?"parties":"games"}</small></strong><b>{(variant==="handicap"?r.adjustedAverage:r.average).toFixed(1)}</b></div>)}</div>:p&&<>
        <select aria-label={variant==="baker"?(fr?"Équipe":"Team"):(fr?"Joueur":"Player")} value={p.id} onChange={e=>setSelected(e.target.value)} style={{background:theme.card,color:theme.text,border:"1px solid "+theme.borderSoft,borderRadius:12,padding:10}}>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <div className="tenpin-podium"><div><TenpinAvatar id={p.id} name={p.name} store={store} size={60}/><strong>{p.name}</strong><b>{(variant==="handicap"?p.adjustedAverage:p.average).toFixed(1)}</b><small>{variant==="handicap"?(fr?"Moyenne compensée":"Adjusted average"):(fr?"Moyenne":"Average")}</small></div></div>
        <div className="tenpin-stat-comparison">{[
          [fr?"Parties":"Games",p.games],...(variant==="no-tap-9"||variant==="no-tap-8"?[[fr?"Strikes réels":"Actual strikes",p.actualStrikes],[fr?"Strikes accordés":"Awarded strikes",p.awardedStrikes]]:variant==="handicap"?[[fr?"Moyenne compensée":"Adjusted average",p.adjustedAverage.toFixed(1)],[fr?"Record compensé":"Adjusted high",p.adjustedHigh]]:[]),[fr?"Meilleur score":"High game",p.high],[fr?"Victoires (ex æquo inclus)":"Wins (ties included)",p.wins],["Strikes",p.strikes],[fr?"Taux de strike":"Strike rate",pct(p.strikes,p.strikeOpportunities)],["Spares",p.spares],[fr?"Conversion spare":"Spare conversion",pct(p.spares,p.spareChances)],[fr?"Moyenne première boule":"First ball average",p.firstBallCount?(p.firstBallPins/p.firstBallCount).toFixed(1):"–"],[fr?"Parties parfaites":"Perfect games",p.perfect],[fr?"Parties sans frame ouverte":"Clean games",p.clean]
        ].map(([label,value])=><section key={String(label)}><strong>{label}</strong><b style={{fontSize:24,color:theme.primary}}>{value}</b></section>)}</div>
        <section className="tenpin-stat-comparison"><section><strong>{fr?"ÉVOLUTION · 20 dernières parties":"PROGRESS · Last 20 games"}</strong>{p.points.slice(-20).map((point,i)=><div key={i}><span>{new Date(point.date).toLocaleDateString(fr?"fr-FR":"en-GB")}</span><span className="tenpin-stat-track"><i style={{width:point.score/300*100+"%"}}/></span><b>{point.score}</b></div>)}</section></section>
      </>}
    </>}
    <StatsShellCard theme={theme} title={fr?"HISTORIQUE":"HISTORY"} subtitle={fr?"Parties terminées et en cours":"Finished and ongoing matches"} onClick={history} onInfo={history}/>
  </main>;
}
