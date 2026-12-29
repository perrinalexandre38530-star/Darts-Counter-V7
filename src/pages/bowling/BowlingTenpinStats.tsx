import React from "react";
import { TenpinAction,TenpinIcon } from "./TenpinPremiumUI";
import { createTenpinRematch } from "./bowlingPremiumStats";
import { saveTenpinCheckpoint } from "./bowlingPersistence";
import BowlingSportHeader from "./BowlingSportHeader";
import BowlingStatsCenter from "./BowlingStatsCenter";
import { StatsShellCard, StatsShellStyles } from "../../components/menus/StatsShellCard";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import { restoreTenpinRecord, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import BowlingTenpinReport from "./BowlingTenpinReport";
import "./bowlingTenpin.css";
export default function BowlingTenpinStats({store,go,params,detail=false}:{store?:Store;go:(to:string,params?:any)=>void;params:any;detail?:boolean}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const [game,setGame]=React.useState<BowlingHistoryGame|null>(null);
  const [finished,setFinished]=React.useState(false),[replayBusy,setReplayBusy]=React.useState(false),[replayError,setReplayError]=React.useState("");
  const replayLock=React.useRef(false),pending=React.useRef<BowlingHistoryGame|null>(null),loadedScope=React.useRef(getStorageUser());
  const alive=React.useRef(true);
  React.useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
  const [loading,setLoading]=React.useState(true),[error,setError]=React.useState(false);
  const history=()=>go("bowling_tenpin_history",{precisionSport:"bowling"});
  const id=String(params?.matchId??params?.resumeId??"");
  const backDetail=()=>params?.statsReturn?go("bowling_tenpin_stats",{...params.statsReturn,precisionSport:"bowling"}):history();
  React.useEffect(()=>{if(!detail)return;let cancelled=false;const scope=getStorageUser();setLoading(true);setError(false);setGame(null);setFinished(false);setReplayError("");pending.current=null;loadedScope.current=scope;
    void (async()=>{try{const record=await History.get(id);if(getStorageUser()!==scope||!record)throw new Error("Missing match");const next=restoreTenpinRecord(record);if(!cancelled){setGame(next);setFinished(record.status==="finished");}}
      catch{if(!cancelled)setError(true);}finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};},[detail,id]);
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
  if(detail&&game)return <BowlingTenpinReport archived game={game} store={store} onBack={()=>{if(!replayLock.current)backDetail();}} saving={replayBusy} error={replayError} actions={<>
    {finished&&<span role="status" className="tenpin-saved-status"><TenpinIcon name="saved" size={16}/>{fr?"Partie enregistrée":"Match saved"}</span>}
    <TenpinAction icon="history" onClick={history} disabled={replayBusy} label={fr?"Historique":"History"}/>
    {finished&&<><TenpinAction icon="replay" onClick={()=>void replay()} disabled={replayBusy} label={fr?"Rejouer":"Replay"}/><TenpinAction icon="new" onClick={()=>go("games",{precisionSport:"bowling",precisionSection:game.arcade?"arcade":"quick",bowlingVariant:game.session.match.rules?.variant??"classic"})} disabled={replayBusy} label={fr?"Nouvelle partie":"New game"}/></>}
  </>}/>;

  if(!detail)return <BowlingStatsCenter store={store} go={go} params={params}/>;
  return <main className="tenpin-report stats-shell-page bowling-stats-center" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}><StatsShellStyles theme={theme}/>
    <BowlingSportHeader fr={fr} onBack={backDetail}/>
    {loading?<p role="status">{fr?"Chargement…":"Loading…"}</p>:error?<p role="alert">{fr?"Historique indisponible ou sauvegarde illisible.":"History unavailable or unreadable."}</p>:null}
    <StatsShellCard theme={theme} title={fr?"HISTORIQUE":"HISTORY"} subtitle={fr?"Parties terminées et en cours":"Finished and ongoing matches"} onClick={history} onInfo={history}/>
  </main>;
}
