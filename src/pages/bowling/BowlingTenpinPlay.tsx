import React from "react";
import GameplayLayout from "../../components/gameplay/GameplayLayout";
import { BottomNavIcon } from "../../components/BottomNav";
import { TenpinFullModal,TenpinAction,TenpinIcon } from "./TenpinPremiumUI";
import { createTenpinRematch } from "./bowlingPremiumStats";
import RulesModal from "../../components/RulesModal";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import { getBowlingMatchView, playBowlingRoll, undoBowlingRoll } from "../../engine/bowling/bowlingEngine";
import { restoreTenpinRecord, tenpinRecord, updateTenpinGame, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import { planTenpinCheckpoint } from "./bowlingCheckpoint";
import type { BowlingMatch } from "../../engine/bowling/bowlingEngine";
import { saveTenpinCheckpoint } from "./bowlingPersistence";
import BowlingTenpinReport, { TenpinActive, TenpinSummary, TenpinScorecard, TenpinPanelBody, type TenpinPanel } from "./BowlingTenpinReport";
import tickerFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import { bowlingRulesText,bowlingVariantName } from "../../engine/bowling/bowlingEngine";
import { variantTicker } from "./bowlingVariantAssets";
import "./bowlingTenpin.css";

export default function BowlingTenpinPlay({store,go,params,onFinish}:{store?:Store;go:(to:string,params?:any)=>void;params:any;onFinish:(record:ReturnType<typeof tenpinRecord>)=>Promise<boolean>}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const [game,setGame]=React.useState<BowlingHistoryGame|null>(null);
  const [error,setError]=React.useState("");
  const [reload,setReload]=React.useState(0),[blocked,setBlocked]=React.useState(false);
  const [busy,setBusy]=React.useState(false),[saved,setSaved]=React.useState(false),[rules,setRules]=React.useState(false);
  const [panel,setPanel]=React.useState<TenpinPanel|null>(null);
  const panelTrigger=React.useRef<HTMLButtonElement|null>(null);
  const closePanel=React.useCallback(()=>{setPanel(null);requestAnimationFrame(()=>panelTrigger.current?.focus());},[]);
  const lock=React.useRef(false),scope=React.useRef(getStorageUser());
  const alive=React.useRef(true);
  const persisted=React.useRef<BowlingMatch|null>(null);
  const pendingRematch=React.useRef<BowlingHistoryGame|null>(null);
  const id=String(params?.resumeId??params?.matchId??"");
  const history=()=>params?.precisionCompetitionId?go("tournaments",{precisionSport:"bowling",precisionCompetitionId:params.precisionCompetitionId}):go("bowling_tenpin_history",{precisionSport:"bowling"});
  const draft=!!game&&!!persisted.current&&JSON.stringify(game.session.match.events)!==JSON.stringify(persisted.current.events);
  const exit=()=>{if(lock.current)return;if(draft&&!window.confirm(fr?"Frame non terminée : les lancers de cette frame seront perdus. Quitter ?":"Incomplete frame: its rolls will be lost. Leave?"))return;history();};
  React.useEffect(()=>{if(!draft)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[draft]);
  React.useEffect(()=>{alive.current=true;let cancelled=false;setGame(null);setPanel(null);setSaved(false);setBlocked(false);setError("");scope.current=getStorageUser();persisted.current=null;pendingRematch.current=null;
    void (async()=>{try{if(!id)throw new Error("Missing match ID");const row=await History.get(id);if(cancelled)return;if(getStorageUser()!==scope.current||!row)throw new Error("Unavailable match");const restored=restoreTenpinRecord(row);persisted.current=restored.session.match;setGame(restored);setSaved(row.status==="finished");}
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
    if(!game||!view||view.finished||lock.current||saved||blocked||panel||rules)return;
    lock.current=true;setBusy(true);setError("");
    try{
      if(getStorageUser()!==scope.current||!persisted.current)throw new Error("ACCOUNT_CHANGED");
      const match=count===undefined?undoBowlingRoll(game.session.match):playBowlingRoll(game.session.match,{playerId:view.activePlayerId!,roll:{count,foul}});
      const next=updateTenpinGame(game,{...game.session,match});
      const planned=planTenpinCheckpoint(match,persisted.current);
      if(planned){
        const checkpoint={...next,session:{...next.session,match:planned}};
        await saveTenpinCheckpoint(checkpoint,scope.current);
        persisted.current=planned;
      }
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
  async function replay(){
    if(!game||!saved||!view?.finished||lock.current)return;
    lock.current=true;setBusy(true);setError("");
    try{
      if(getStorageUser()!==scope.current)throw new Error("ACCOUNT_CHANGED");
      const next=pendingRematch.current??createTenpinRematch(game);
      pendingRematch.current=next;
      await saveTenpinCheckpoint(next,scope.current);
      if(!alive.current||getStorageUser()!==scope.current)return;
      pendingRematch.current=null;
      go("bowling_tenpin_play",{precisionSport:"bowling",resumeId:next.id});
    }catch{if(alive.current)setError(fr?"Revanche non confirmée. Réessaie.":"Rematch not confirmed. Try again.");}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  if(!game||!view)return <div className="tenpin-report"><p role={error?"alert":"status"}>{error||(fr?"Chargement de la partie…":"Loading match…")}</p><button onClick={history}>{fr?"Retour historique":"Back to history"}</button></div>;
  if(view.finished)return <BowlingTenpinReport game={game} store={store} onBack={exit} saving={busy} error={error} actions={<>
    {!saved&&<TenpinAction icon="saved" disabled={busy} onClick={()=>void retryFinal()} label={fr?"Enregistrer":"Save result"}/>}
    {saved&&<><span className="tenpin-saved-status" role="status"><TenpinIcon name="saved" size={16}/>{fr?"Partie enregistrée":"Match saved"}</span><TenpinAction icon="history" label={fr?"Historique":"History"} onClick={history} disabled={busy}/><TenpinAction icon="replay" label={fr?"Rejouer":"Replay"} onClick={()=>void replay()} disabled={busy||!!params?.precisionCompetitionId}/><TenpinAction icon="new" label={fr?"Nouvelle partie":"New game"} onClick={()=>go("games",{precisionSport:"bowling",precisionSection:game.arcade?"arcade":"quick",bowlingVariant:game.session.match.rules?.variant??"classic"})} disabled={busy}/></>}
  </>}/>;
  const variant=game.session.match.rules?.variant??"classic";
  const turn=view.turn!,ticker=variant==="classic"?(fr?tickerFr:tickerEn):variantTicker(variant,fr);
  const panels:readonly {id:TenpinPanel;label:string}[]=[
    {id:"stats",label:"STATS"},{id:"ranking",label:fr?"CLASSEMENT":"RANKING"},
    {id:"score",label:fr?"TABLEAUX":"SCOREBOARD"},{id:"logs",label:"LOGS"}
  ];
  const panelTools=<div className="tenpin-game-tools" role="group" aria-label={fr?"Informations de partie":"Match information"}>{panels.map(({id,label})=><button key={id} type="button" aria-haspopup="dialog" aria-expanded={panel===id} onClick={e=>{panelTrigger.current=e.currentTarget;setPanel(id);}}>
    {id==="stats"?<BottomNavIcon name="stats" size={18}/>:id==="ranking"?<BottomNavIcon name="tournaments" size={18}/>:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{id==="score"?<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/></>:<path d="M8 5h13M8 12h13M8 19h13M3 4v2M3 11v2M3 18v2"/>}</svg>}
    <span>{label}</span></button>)}</div>;
  return <main className="tenpin-play" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <GameplayLayout modeId="bowling_tenpin" title="" headerFullBleedImage={ticker} headerFullBleedAlt={"BOWLING · "+bowlingVariantName(variant)} onBack={exit} showInfo onInfo={()=>setRules(true)} backDotSize={34} infoDotSize={32}
      matchScoreboard={<TenpinSummary session={game.session} view={view} store={store}/>}
      activeProfileHeader={<TenpinActive session={game.session} view={view} store={store}/>}
      playersPanel={<TenpinScorecard session={game.session} view={view} store={store} compact/>}
      playersRowLeading={panelTools} playersPanelTitle={fr?"Tableau des dix frames":"Ten-frame scoreboard"} playersRowLabel={fr?"JOUEURS":"PLAYERS"} playersBannerImage={ticker}
      volleyInputDisplay={<div className="tenpin-play-score-preview"><TenpinScorecard session={game.session} view={view} store={store} compact/></div>}
      inputModes={<section className="tenpin-keypad-wrap">
      <div className="tenpin-keypad">{[1,2,3,4,5,6,7,8,9,0].map(n=><button type="button" key={n} className={n===0?"tenpin-zero":undefined} aria-label={n===0?(fr?"Zéro quille":"Zero pins"):String(n)} disabled={busy||blocked||!!panel||rules||n>turn.maxPins} onClick={()=>void commit(n)}>{n}</button>)}</div>
      <div className="tenpin-keypad-special">
        <button className="tenpin-strike" type="button" disabled={busy||blocked||!!panel||rules||turn.maxPins!==10||!turn.freshRack} onClick={()=>void commit(10)}><b>X</b><span>STRIKE</span></button>
        <button className="tenpin-spare" type="button" disabled={busy||blocked||!!panel||rules||turn.freshRack} onClick={()=>void commit(turn.maxPins)}><b>/</b><span>SPARE</span></button>
        <button className="tenpin-foul" type="button" disabled={busy||blocked||!!panel||rules} onClick={()=>void commit(0,true)} aria-label={fr?"Faute, zéro quille créditée":"Foul, zero credited pins"}><b>F</b><span>{fr?"FAUTE":"FOUL"}</span></button>
      </div>
      <button className="tenpin-undo" disabled={busy||blocked||!!panel||rules||!game.session.match.events.length} onClick={()=>void commit()}>{fr?"↶ ANNULER DERNIER LANCER":"↶ UNDO LAST ROLL"}</button>
      {blocked&&<button disabled={busy} onClick={()=>setReload(n=>n+1)}>{fr?"Recharger la sauvegarde":"Reload checkpoint"}</button>}
      {error?<small role="alert">{error}</small>:<small role="status">{busy?(fr?"Sauvegarde…":"Saving…"):draft?(fr?"Frame en cours · sauvegarde à la fin de la frame":"Frame in progress · saves when complete"):(fr?"✓ Frame sauvegardée":"✓ Frame saved")}</small>}
      </section>}/>
    {panel&&<TenpinFullModal title={panels.find(p=>p.id===panel)?.label??""} onClose={closePanel}>
      <TenpinPanelBody panel={panel} gameId={game.id} session={game.session} view={view} store={store}/>
    </TenpinFullModal>}
    <RulesModal open={rules} onClose={()=>setRules(false)} title={bowlingVariantName(variant)}><p>{bowlingRulesText(variant,fr)}</p></RulesModal>
  </main>;
}
