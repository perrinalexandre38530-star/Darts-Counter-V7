import React from "react";
import GameplayLayout from "../../components/gameplay/GameplayLayout";
import RulesModal from "../../components/RulesModal";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import { getBowlingMatchView, playBowlingRoll, undoBowlingRoll } from "../../engine/bowling/bowlingEngine";
import { restoreTenpinRecord, tenpinRecord, updateTenpinGame, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import { saveTenpinCheckpoint } from "./bowlingPersistence";
import BowlingTenpinReport, { TenpinActive, TenpinScorecard } from "./BowlingTenpinReport";
import tickerFr from "../../assets/tickers/ticker_bowling_sport_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_sport_en.webp";
import "./bowlingTenpin.css";

export default function BowlingTenpinPlay({store,go,params,onFinish}:{store?:Store;go:(to:string,params?:any)=>void;params:any;onFinish:(record:ReturnType<typeof tenpinRecord>)=>Promise<boolean>}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const [game,setGame]=React.useState<BowlingHistoryGame|null>(null);
  const [error,setError]=React.useState("");
  const [reload,setReload]=React.useState(0),[blocked,setBlocked]=React.useState(false);
  const [busy,setBusy]=React.useState(false),[saved,setSaved]=React.useState(false),[rules,setRules]=React.useState(false);
  const lock=React.useRef(false),scope=React.useRef(getStorageUser());
  const alive=React.useRef(true);
  const id=String(params?.resumeId??params?.matchId??"");
  const history=()=>go("bowling_tenpin_history",{precisionSport:"bowling"});
  const exit=()=>{if(!lock.current)history();};
  React.useEffect(()=>{alive.current=true;let cancelled=false;setGame(null);setSaved(false);setBlocked(false);setError("");scope.current=getStorageUser();
    void (async()=>{try{if(!id)throw new Error("Missing match ID");const row=await History.get(id);if(cancelled)return;if(getStorageUser()!==scope.current||!row)throw new Error("Unavailable match");const restored=restoreTenpinRecord(row);setGame(restored);setSaved(row.status==="finished");}
      catch{if(!cancelled)setError(fr?"Partie introuvable ou sauvegarde invalide. Aucun nouveau match créé.":"Missing or invalid saved game. No replacement game created.");}})();
    return()=>{cancelled=true;alive.current=false;};},[id,reload]);
  const view=React.useMemo(()=>game?getBowlingMatchView(game.session.match):null,[game]);
  async function finalize(next:BowlingHistoryGame){
    if(getStorageUser()!==scope.current)throw new Error("ACCOUNT_CHANGED");
    const ok=await onFinish(tenpinRecord(next,true));
    if(!ok||getStorageUser()!==scope.current)throw new Error("FINAL_NOT_CONFIRMED");
    const persisted=await History.get(next.id);
    if(getStorageUser()!==scope.current||persisted?.status!=="finished"||JSON.stringify(restoreTenpinRecord(persisted).session)!==JSON.stringify(next.session))throw new Error("FINAL_NOT_CONFIRMED");
    if(alive.current)setSaved(true);
  }
  async function commit(count?:number,foul=false){
    if(!game||!view||view.finished||lock.current||saved||blocked)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const match=count===undefined?undoBowlingRoll(game.session.match):playBowlingRoll(game.session.match,{playerId:view.activePlayerId!,roll:{count,foul}});
      const next=updateTenpinGame(game,{...game.session,match});
      await saveTenpinCheckpoint(next,scope.current);
      if(!alive.current)return;
      setGame(next);
      if(getBowlingMatchView(next.session.match).finished)await finalize(next);
    }catch{if(alive.current){setBlocked(true);setError(fr?"Enregistrement non confirmé. Recharge la sauvegarde avant de continuer.":"Save not confirmed. Reload checkpoint before continuing.");}}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  async function retryFinal(){
    if(!game||lock.current||saved||!view?.finished)return;
    lock.current=true;setBusy(true);setError("");
    try{await finalize(game);}catch{if(alive.current)setError(fr?"Résultat non confirmé. Réessaie l’enregistrement.":"Result not confirmed. Retry saving.");}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  if(!game||!view)return <div className="tenpin-report"><p role={error?"alert":"status"}>{error||(fr?"Chargement de la partie…":"Loading match…")}</p><button onClick={history}>{fr?"Retour historique":"Back to history"}</button></div>;
  if(view.finished)return <BowlingTenpinReport game={game} store={store} onBack={exit} saving={busy} error={error} actions={<>
    {!saved&&<button disabled={busy} onClick={()=>void retryFinal()}>{fr?"Enregistrer le résultat":"Save result"}</button>}
    {saved&&<><span role="status">{fr?"✓ Partie enregistrée":"✓ Match saved"}</span><button onClick={history}>{fr?"Historique":"History"}</button><button onClick={()=>go("games",{precisionSport:"bowling",precisionSection:game.arcade?"arcade":"quick"})}>{fr?"Nouvelle partie":"New game"}</button></>}
  </>}/>;
  const turn=view.turn!,ticker=fr?tickerFr:tickerEn;
  return <main className="tenpin-play" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <GameplayLayout modeId="bowling_tenpin" title="" headerFullBleedImage={ticker} headerFullBleedAlt="BOWLING TEN-PIN" onBack={exit} showInfo onInfo={()=>setRules(true)} backDotSize={34} infoDotSize={32}
      activeProfileHeader={<TenpinActive session={game.session} view={view} store={store}/>}
      playersPanel={<TenpinScorecard session={game.session} view={view} store={store} compact/>}
      playersPanelTitle={fr?"Tableau des dix frames":"Ten-frame scoreboard"} playersRowLabel={fr?"JOUEURS":"PLAYERS"} playersBannerImage={ticker}
      volleyInputDisplay={<div className="tenpin-play-score-preview"><TenpinScorecard session={{...game.session,teams:[]}} view={{...view,players:view.players.filter(p=>p.player.id===view.activePlayerId)}} store={store} compact/></div>}
      inputModes={<section className="tenpin-keypad-wrap"><div className="tenpin-keypad-status"><span>FRAME {turn.frame} · {fr?"LANCER":"ROLL"} {turn.delivery}</span><b>{turn.maxPins} {fr?"quilles":"pins"}</b></div>
      <div className="tenpin-keypad">{[1,2,3,4,5,6,7,8,9,0].map(n=><button type="button" key={n} disabled={busy||blocked||n>turn.maxPins} onClick={()=>void commit(n)}>{n}</button>)}
      <button className="tenpin-strike" type="button" disabled={busy||blocked||turn.maxPins!==10||!turn.freshRack} onClick={()=>void commit(10)}>X</button><button className="tenpin-spare" type="button" disabled={busy||blocked||turn.freshRack} onClick={()=>void commit(turn.maxPins)}>/</button><button className="tenpin-foul" type="button" disabled={busy||blocked} onClick={()=>void commit(0,true)}>F</button></div>
      <button className="tenpin-undo" disabled={busy||blocked||!game.session.match.events.length} onClick={()=>void commit()}>{fr?"ANNULER DERNIER LANCER":"UNDO LAST ROLL"}</button>
      {blocked&&<button disabled={busy} onClick={()=>setReload(n=>n+1)}>{fr?"Recharger la sauvegarde":"Reload checkpoint"}</button>}
      {error?<small role="alert">{error}</small>:<small role="status">{busy?(fr?"Sauvegarde…":"Saving…"):(fr?"✓ Sauvegarde automatique":"✓ Autosave")}</small>}
      </section>}/>
    <RulesModal open={rules} onClose={()=>setRules(false)} title="TEN-PIN"><p>{fr?"10 frames. Strike : 10 + les 2 lancers suivants. Spare : 10 + le lancer suivant. La dixième frame attribue les boules bonus. F = faute.":"10 frames. Strike: 10 + next 2 rolls. Spare: 10 + next roll. Bonus rolls in frame ten. F = foul."}</p></RulesModal>
  </main>;
}
