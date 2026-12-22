import * as React from "react";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import ScoreInputHub from "../components/ScoreInputHub";
import {mssHitStyle} from "../components/MssDartHit";
import {useTheme} from "../contexts/ThemeContext";
import {useFullscreenPlay} from "../hooks/useFullscreenPlay";
import {History} from "../lib/history";
import {canonicalVisitFromUiDarts} from "../lib/dartsTelemetry";
import {SIMPLE_ROUND_VARIANTS} from "../lib/simpleRounds/variants";
import {dartLabel,validDart,validRaceTeams,raceTurnIndices,type RaceDart,type RacePlayer} from "../lib/scoreRace/engine";
import {checkoutOptions,emptyCheckout,deriveCheckout,evaluateCheckout,pushCheckout,commitCheckout,undoCheckout,botCheckoutDart,type CheckoutState} from "../lib/scoreRace/checkout170";
import {RacePremiumTeams,RacePremiumHero,RacePremiumDock,RacePremiumRoster,RacePremiumMetrics,RacePremiumPlayers,RacePremiumDialog,type RaceDockAction} from "../components/gameplay/ScoreRacePremium";
import "./ScoreRacePlay.css";
import "./Checkout170Play.css";

const ruleText="Descendre de 170 à 0 en Double Out. Chaque joueur joue à tour de rôle dans l’ordre de la bulle. Le premier à fermer le nombre de 170 demandé gagne. Après une fermeture, selon le réglage, les fléchettes restantes servent au prochain 170 ou la volée s’arrête.";
const newId=()=>globalThis.crypto?.randomUUID?.()||"checkout170-"+Date.now()+"-"+Math.random().toString(36).slice(2);
export function checkout170Config(params:any){
 const rec=params?.rec||params?.record;
 return params?.config||rec?.resume?.config||rec?.decoded?.config||rec?.payload?.config||{};
}
function setup(params:any){
 const rec=params?.rec||params?.record,raw=checkout170Config(params);
 const snap=params?.snapshot||rec?.resume?.state||rec?.resume?.livePayload?.stateSnapshot||rec?.decoded?.stateSnapshot||rec?.payload?.stateSnapshot;
 const source=snap?.players||params?.players||raw.players;
 const quick=raw.quickParty===true||raw.partyMode==="quick";
 let players:RacePlayer[]=Array.isArray(source)?source.filter(p=>p&&p.id!=null).map(p=>({...p,id:String(p.id),name:String(p.name||"Joueur"),isBot:!!p.isBot,profileId:quick||p.isBot?null:p.profileId??String(p.id),isTemporary:quick})): [];
 const rules=checkoutOptions({...raw.checkout170,teamsEnabled:raw.teamsEnabled===true||raw.checkout170?.teamsEnabled===true});
 const state:CheckoutState=snap?.raceState||emptyCheckout();
 if(rules.teamsEnabled&&validRaceTeams(players,true))players=raceTurnIndices(players,true).map(i=>players[i]!);
 const structurallyValid=validRaceTeams(players,rules.teamsEnabled)&&players.length>=2&&players.length<=4&&new Set(players.map(p=>p.id)).size===players.length&&(raw.competition||players.some(p=>!p.isBot))&&
 Array.isArray(state.visits)&&Array.isArray(state.currentThrow)&&state.currentThrow.length<=3&&state.currentThrow.every(validDart)&&[1,2,3].includes(state.multiplier)&&
 (!snap||snap.variant170==="checkout"&&!!snap.raceState)&&(!params?.resumeId||!!snap);
 const d=structurallyValid?deriveCheckout(players,rules,state.visits):null;
 const valid=!!d&&d.consumed===state.visits.length&&(d.finished?state.currentThrow.length===0:evaluateCheckout(d.progressByPlayer[d.playerIdx]!,state.currentThrow,rules).used===state.currentThrow.length);
 return {raw,players,rules,state,valid,quick,id:String(params?.competitionRecordId||params?.resumeId||rec?.id||snap?.matchId||newId()),startedAt:Number(snap?.startedAt||rec?.createdAt||Date.now()),updatedAt:Number(rec?.updatedAt||0)};
}
export default function Checkout170Play({setTab,params}:{setTab:(route:string,params?:any)=>void;params:any}){
 const {theme}=useTheme(),accent=theme?.primary||"#f6c256",spec=SIMPLE_ROUND_VARIANTS.game_170!;
 useFullscreenPlay();
 const [start]=React.useState(()=>setup(params));
 const {raw,players,rules,valid,quick}=start,preview=params?.preview===true;
 const competition=preview?undefined:raw.competition;
 const [state,setState]=React.useState<CheckoutState>(valid?start.state:emptyCheckout());
 const [match,setMatch]=React.useState({id:start.id,startedAt:start.startedAt});
 const [method,setMethod]=React.useState<"keypad"|"dartboard">(raw.inputMethod==="dartboard"?"dartboard":"keypad");
 const [focus,setFocus]=React.useState<number|null>(null);
 const [panel,setPanel]=React.useState<"table"|"stats"|"ranking"|"log"|"rules"|"players"|null>(null);
 const [tableView,setTableView]=React.useState<"individual"|"all">("individual");
 const [attempt,setAttempt]=React.useState<number|null>(null);
 const [status,setStatus]=React.useState<"saving"|"saved"|"error">("saving");
 const [retry,setRetry]=React.useState(0);
 const saveQueue=React.useRef<Promise<unknown>>(Promise.resolve()),revision=React.useRef(0),lastClock=React.useRef(start.updatedAt);
 const result=React.useMemo(()=>deriveCheckout(players,rules,state.visits),[players,rules,state.visits]);
 const active=players[result.playerIdx],activeStat=result.stats[result.playerIdx],bot=!!active?.isBot;
 const activeProgress=result.progressByPlayer[result.playerIdx];
 const trial=activeProgress?evaluateCheckout(activeProgress,state.currentThrow,rules):null;
 const selected=focus??(result.finished?Math.max(0,players.findIndex(p=>p.id===result.winnerId)):result.playerIdx),selectedStat=result.stats[selected],selectedProgress=result.progressByPlayer[selected],selectedPlayer=players[selected];
 const selectedTrial=(selected===result.playerIdx||rules.teamsEnabled&&selectedPlayer?.teamId===active?.teamId)&&!result.finished?trial:null;
 const displayAttempt=attempt??Math.min(rules.target,(selectedTrial?.closed??selectedProgress?.closed??0)+1);
 const sheetRef=React.useRef<HTMLDivElement>(null);
 React.useEffect(()=>{const el=sheetRef.current;if(el)el.scrollTop=el.scrollHeight;},[panel,tableView,selected,displayAttempt,state.visits.length,state.currentThrow.length]);
 React.useEffect(()=>{if(focus===null)setAttempt(null);},[result.playerIdx,focus]);
 const timerSec=[30,45,60,90].includes(raw.turnTimerSec)?Number(raw.turnTimerSec):0;
 const [remaining,setRemaining]=React.useState(timerSec);
 React.useEffect(()=>{
  setRemaining(timerSec);if(!timerSec||!valid||preview||bot||result.finished)return;
  const end=Date.now()+timerSec*1000;const id=window.setInterval(()=>setRemaining(Math.max(0,Math.ceil((end-Date.now())/1000))),200);
  return ()=>window.clearInterval(id);
 },[timerSec,valid,preview,bot,result.finished,state.visits.length,match.id]);
 const add=(dart:RaceDart)=>{if(preview||bot||result.finished)return;const d:RaceDart=dart.v===50?{v:25,mult:2}:dart.v===0?{v:0,mult:1}:dart;setState(s=>pushCheckout(players,rules,s,d));};
 const validate=()=>{if(preview||bot||result.finished)return;setState(s=>commitCheckout(players,rules,s,Date.now()));};
 const undo=()=>{if(!preview&&!result.finished)setState(s=>undoCheckout(s,players));};
 const multiplier=(m:1|2|3)=>{if(!preview&&!bot&&!trial?.stopped)setState(s=>({...s,multiplier:m}));};
 React.useEffect(()=>{
  if(!valid||preview||!bot||result.finished||!activeStat)return;
  const expected=state.visits.length;
  const id=window.setTimeout(()=>setState(s=>{
   if(s.visits.length!==expected)return s;
   let next=s;
   for(let j=next.currentThrow.length;j<3;j++){const t=evaluateCheckout(activeProgress!,next.currentThrow,rules);if(t.stopped)break;next=pushCheckout(players,rules,next,botCheckoutDart(t.remaining,3-j,String(active?.botLevel||"normal")));}
   return commitCheckout(players,rules,next,Date.now());
  }),650);return ()=>window.clearTimeout(id);
 },[valid,preview,bot,result.finished,state.visits.length,players,rules,activeStat,active]);
 React.useEffect(()=>{
  if(!valid||preview)return;
  const now=Math.max(Date.now(),lastClock.current+1);lastClock.current=now;
  const version=++revision.current;setStatus("saving");
  const flags={quickParty:quick,partyMode:quick?"quick":"arcade",profileStatsDeferred:quick,temporaryParticipants:quick};
  const config={...raw,...flags,variant170:"checkout",checkout170:rules,players,inputMethod:method,startOrderApplied:true};
  const scores=result.progressByPlayer.map(p=>p.closed),winnerId=rules.teamsEnabled?undefined:result.winnerId,winnerName=rules.teamsEnabled&&result.finished?result.winnerIds.map(id=>players.find(p=>p.id===id)?.name).join(" / "):players.find(p=>p.id===winnerId)?.name;
  const gameStatus=result.finished?"finished":"in_progress";
  const perPlayer=result.stats.map(p=>({...p,score:p.closed,successes:p.closed,totalScore:p.points,dartsThrown:p.darts,avg3:p.darts?3*p.points/p.darts:0,avgVisit:p.visits?p.points/p.visits:0,name:players.find(x=>x.id===p.id)?.name,playerId:p.id}));
  const visitHistory=result.turns.map(t=>({...canonicalVisitFromUiDarts({playerId:t.visit.playerId,darts:t.visit.darts,visitIndex:t.visitIndex,startedAt:t.visit.at,endedAt:t.visit.at,source:"checkout170",meta:{checkout170:true,segments:t.segments,closures:t.segments.filter(s=>s.closed).length}}),bust:t.bust}));
  const snapshot={mode:"game_170",variant170:"checkout",matchId:match.id,players,raceState:state,scores,playerIdx:result.playerIdx,roundIdx:Math.floor(state.visits.length/players.length),startedAt:match.startedAt};
  const summary={teamsEnabled:rules.teamsEnabled,teamStandings:result.teamStandings,winnerTeamId:players.find(p=>p.id===result.winnerId)?.teamId,finisherId:result.winnerId,draw:false,mode:"game_170",variant170:"checkout",checkout170:rules,status:gameStatus,...flags,scores,remaining:result.progressByPlayer.map(p=>p.remaining),playerIdx:result.playerIdx,roundIdx:snapshot.roundIdx,winnerIds:result.winnerIds,winnerId,winnerName,durationMs:now-match.startedAt,perPlayer,ranking:result.ranking.map(r=>({playerId:r.id,rank:r.rank,score:r.closed,remaining:r.remaining})),finishReason:result.finished?"checkout_target":undefined};
  const rec:any={...(competition?{competition,tournamentId:competition.tournamentId,tournamentMatchId:competition.matchId}:{}),id:match.id,matchId:match.id,kind:"game_170",mode:"game_170",sport:"darts",status:gameStatus,...flags,createdAt:match.startedAt,updatedAt:now,players,winnerId,game:{mode:"game_170",variant170:"checkout",checkout170:rules,...flags},summary,
  payload:{...(competition?{competition,tournamentId:competition.tournamentId,tournamentMatchId:competition.matchId}:{}),mode:"game_170",variantId:"170",variant170:"checkout",sport:"darts",status:gameStatus,...flags,config,players,quickPlayers:quick?players:undefined,startedAt:match.startedAt,scores,visitHistory,summary,stateSnapshot:snapshot,result:result.finished?{winnerId,winnerName,winnerIds:result.winnerIds,draw:false}:undefined},
  ...(!result.finished?{resume:{route:"game_170_play",mode:"game_170",config,state:snapshot,livePayload:{config,stateSnapshot:snapshot}}}:{})};
  saveQueue.current=saveQueue.current.catch(()=>{}).then(()=>History.upsert(rec));
  void saveQueue.current.then(()=>{if(revision.current===version){setStatus("saved");if(competition&&result.finished)params?.onCompetitionFinish?.(rec);}},()=>{if(revision.current===version)setStatus("error");});
 },[state,result,match,players,rules,valid,preview,quick,raw,method,retry]);
 const history=()=>{if(competition){setTab("tournament_view",{id:competition.tournamentId});return;}if(quick)try{sessionStorage.setItem("mss:history:open-quick","1");}catch{}setTab("history");};
 const back=()=>competition||preview||params?.resumeId?history():setTab("game_170_config",{launchMode:quick?"quick":"arcade"});
 const replay=()=>{setMatch({id:newId(),startedAt:Date.now()});setState(emptyCheckout());setFocus(null);setAttempt(null);setPanel(null);};
 if(!valid||!active||!trial||!selectedStat||!selectedPlayer)return <div className="page"><PageHeader title="170" tickerSrc={spec.tickerSrc} left={<BackDot onClick={back}/>}/><p>Configuration ou sauvegarde incompatible. Aucune partie modifiée.</p><button onClick={back}>RETOUR</button></div>;
 const segments=[...selectedProgress!.segments,...(selectedTrial?.segments||[])].filter(s=>s.attempt===displayAttempt);
 const avatar=(p:RacePlayer,size:number)=><ProfileAvatar profile={p} size={size} showStars={false} ringColor={accent}/>;
 const liveStats=(i:number)=>(i===result.playerIdx||rules.teamsEnabled&&players[i]?.teamId===active?.teamId)&&!result.finished?trial!:result.progressByPlayer[i]!;
 
 const open=(p:NonNullable<typeof panel>)=>{if(p==="stats"||p==="table"){setFocus(null);setAttempt(null);}setPanel(p);};
 const inspect=(i:number,p:"stats"|"table")=>{setFocus(i);setAttempt(null);setTableView("individual");setPanel(p);};
 const actions:RaceDockAction[]=[
  {id:"table",label:"TRAME DE SCORE",icon:"agenda",run:()=>open("table")},
  {id:"stats",label:"STATS",icon:"stats",run:()=>open("stats")},
  {id:"ranking",label:"CLASSEMENT",icon:"tournaments",run:()=>open("ranking")},
  {id:"players",label:"JOUEURS",icon:"profiles",run:()=>open("players")},
  {id:"log",label:"LOGS",icon:"games",run:()=>open("log")},
  {id:"rules",label:"RÈGLES",icon:"settings",run:()=>open("rules")}
 ];
 const toolbar=<RacePremiumDock actions={actions} open={panel} ticker={spec.tickerSrc}/>;
 const rosterValues=players.map((_,i)=>({score:liveStats(i).remaining,detail:liveStats(i).closed+"/"+rules.target+" FERMÉS"}));
 const currentTotal=state.currentThrow.reduce((n,d)=>n+d.v*d.mult,0);
 const liveStatus=trial.bust?"BUST · RESTE RÉTABLI":trial.won?"OBJECTIF ATTEINT · VALIDEZ":trial.stopped?"VALIDER LA VOLÉE":trial.closed>activeProgress!.closed?"170 FERMÉ · ENCHAÎNEZ":rules.carry?"ENCHAÎNEMENT AUTORISÉ":"NOUVEAU 170 AU PROCHAIN TOUR";
 const undoDisabled=preview||(!state.currentThrow.length&&!state.visits.some(v=>!players.find(p=>p.id===v.playerId)?.isBot))||result.finished;
 const avg=(p:typeof selectedStat)=>p.darts?(3*p.points/p.darts).toFixed(1):"—";
 return <div className="msrace-root ms170-root race-premium-root" data-mss-score-race-play="premium-shove-v66" style={{"--race-accent":accent} as React.CSSProperties}>
  <header className="msrace-head"><PageHeader title="170 · DOUBLE OUT" tickerSrc={spec.tickerSrc} tickerFit="contain" tickerBottomGap={8} left={<BackDot onClick={back}/>} right={<InfoDot title="170 À FERMER" content={ruleText}/>}/></header>
  {result.finished?<main className="msrace-card msrace-result">
   <small>170 · DOUBLE OUT · RÉSULTAT FINAL</small><h2>{rules.teamsEnabled?"🏆 ÉQUIPE GAGNANTE":"🏆 VAINQUEUR"}</h2>
   <div className="msrace-winners">{players.filter(p=>result.winnerIds.includes(p.id)).map(p=><div key={p.id}>{avatar(p,76)}<b>{p.name}</b></div>)}</div>
   {toolbar}<div className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>inspect(r.index,"stats")}><b>#{r.rank}</b>{avatar(players[r.index]!,38)}<span>{players[r.index]!.name}{rules.teamsEnabled?" · ÉQ. "+players[r.index]!.teamId:""}<small>{r.closed}/{rules.target} FERMÉS · MOY. {avg(r)}</small></span><strong>{r.remaining}</strong></button>)}</div>
   <div className="msrace-tools"><button onClick={back}>CONFIGURATION</button><button onClick={replay} disabled={!!competition||preview||status!=="saved"}>REJOUER</button><button onClick={history} disabled={!preview&&status!=="saved"}>HISTORIQUE</button></div>
  </main>:<main className="race-premium-layout">
   <section className="race-premium-side">
    <RacePremiumHero player={active} accent={accent} score={trial.remaining} unit="RESTE À FERMER" objective={trial.closed+"/"+rules.target} detail="170 FERMÉS · DOUBLE OUT" meta={"170 N° "+Math.min(rules.target,trial.closed+1)} progress={100*trial.closed/rules.target} darts={state.currentThrow} status={liveStatus} onObjective={()=>open("rules")}/>
    {toolbar}
        {rules.teamsEnabled?<RacePremiumTeams players={players} active={result.playerIdx} values={rosterValues} onSelect={()=>open("table")}/>:<RacePremiumRoster players={players} active={result.playerIdx} accent={accent} values={rosterValues} onSelect={i=>inspect(i,"table")}/>}
    <RacePremiumMetrics onOpen={()=>open("stats")} values={[{label:"MOY. 3D",value:avg(activeStat!)},{label:"BEST",value:activeStat!.bestVisit},{label:"170 FERMÉS",value:trial.closed+"/"+rules.target}]}/>
   </section>
   <section className="msrace-card race-premium-input">
    <div className="msrace-topline"><b>VOLÉE EN COURS</b><small>{timerSec&&!bot&&!preview?<span className={remaining?"msrace-timer":"msrace-timer expired"}>{remaining?remaining+" s":"TEMPS ÉCOULÉ"} · </span>:null}{state.currentThrow.length}/3</small></div>
    <div className="race-premium-visit"><div className="race-premium-visit-total"><strong>{currentTotal}</strong><small>{trial.bust?"BUST":"POINTS"}</small></div><div className="msrace-darts">{[0,1,2].map(i=><div key={i} style={state.currentThrow[i]?mssHitStyle(state.currentThrow[i]):undefined}><small>D{i+1}</small><b>{dartLabel(state.currentThrow[i])}</b></div>)}</div></div>
    {preview?<div className="msrace-bot">LECTURE SEULE</div>:bot?<div className="msrace-bot">{avatar(active,60)}<b>{active.name} joue…</b></div>:<>
    <div className="msrace-tools msrace-method"><button aria-pressed={method==="keypad"} onClick={()=>setMethod("keypad")}>KEYPAD</button><button aria-pressed={method==="dartboard"} onClick={()=>setMethod("dartboard")}>CIBLE</button></div>
    <ScoreInputHub key={active.id} preferredMethod={method} voiceControl={{supported:false}} currentThrow={state.currentThrow} multiplier={state.multiplier} onSimple={()=>multiplier(1)} onDouble={()=>multiplier(2)} onTriple={()=>multiplier(3)} onNumber={n=>add({v:n,mult:n===0?1:state.multiplier})} onBull={()=>add({v:25,mult:state.multiplier===2?2:1})} onDirectDart={add} onCancel={()=>setState(s=>({...s,currentThrow:[],multiplier:1}))} onBackspace={undo} onValidate={validate} validateDisabled={!trial.stopped} validateLabel="VALIDER" keypadSplitBull allowVisitScore={false} enablePresets={false} hidePreview hideTotal fitToParent fitMinScale={.35} compact/>
    </>}
    {!preview&&<button className="msrace-undo" onClick={undo} disabled={undoDisabled}>↶ ANNULER DERNIÈRE SAISIE</button>}
   </section>
  </main>}
  <footer className="msrace-save" role="status">{preview?"Lecture seule":status==="saved"?"✓ Enregistré":status==="saving"?"Enregistrement…":<button onClick={()=>setRetry(x=>x+1)}>Réessayer la sauvegarde</button>}</footer>
  {panel&&<RacePremiumDialog title={panel==="table"?"TRAME DE SCORE":panel==="stats"?"STATISTIQUES":panel==="ranking"?"CLASSEMENT":panel==="players"?"LISTE DES JOUEURS":panel==="log"?"JOURNAL DES VOLÉES":"RÈGLES ET OBJECTIF"} ticker={spec.tickerSrc} accent={accent} onClose={()=>setPanel(null)} dock={toolbar}>
   {panel==="players"?<RacePremiumPlayers players={players} active={result.playerIdx} accent={accent} values={rosterValues} finished={result.finished} onSelect={i=>inspect(i,"stats")}/>:panel==="table"?<>
    <div className="msrace-tools"><button aria-pressed={tableView==="individual"} onClick={()=>setTableView("individual")}>PAR JOUEUR</button><button aria-pressed={tableView==="all"} onClick={()=>setTableView("all")}>TOUS LES JOUEURS</button></div>
    {tableView==="all"?<div className="race-premium-table-wrap"><table className="race-premium-table"><thead><tr><th>170 N°</th>{players.map(p=><th key={p.id}>{avatar(p,32)}<small>{p.name}</small></th>)}</tr></thead><tbody>
     {Array.from({length:rules.target},(_,i)=><tr key={i}><td>{i+1}</td>{players.map((p,j)=>{const r=liveStats(j);return <td key={p.id} className={i<r.closed?"success":i===r.closed?"current":""}>{i<r.closed?"✓ FERMÉ":i===r.closed?r.remaining:"—"}</td>;})}</tr>)}
    </tbody></table></div>:<>
     <div className="race-premium-tabs">{players.map((p,i)=><button key={p.id} aria-pressed={i===selected} onClick={()=>{setFocus(i);setAttempt(null);}}>{p.name}</button>)}</div>
     <div className="msrace-active">{avatar(selectedPlayer,45)}<b>{selectedPlayer.name}</b><strong>{selectedTrial?.remaining??selectedProgress!.remaining}</strong></div>
     <div className="ms170-tabs">{Array.from({length:rules.target},(_,i)=><button key={i} aria-pressed={displayAttempt===i+1} className={i<(selectedTrial?.closed??selectedProgress!.closed)?"closed":""} onClick={()=>setAttempt(i+1)}>{i+1}{i<(selectedTrial?.closed??selectedProgress!.closed)?" ✓":""}</button>)}</div>
     <div ref={sheetRef} className="ms170-sheet" key={selectedPlayer.id+":"+displayAttempt}>
      <div className="ms170-line"><small>VOLÉE / POINTS</small><small>RESTE</small></div>
      <div className="ms170-line start"><span>DÉPART</span><strong>170</strong></div>
      {segments.map((seg,i)=><div className={"ms170-line"+(seg.closed?" closed":seg.bust?" bust":"")} key={i}><span>{seg.bust?"BUST":seg.points}<small>{rules.teamsEnabled&&seg.playerId?players.find(p=>p.id===seg.playerId)?.name+" · ":""}{seg.darts.map(dartLabel).join(" · ")}</small></span><strong>{seg.after}</strong></div>)}
      {segments.some(s=>s.closed)?<div className="ms170-closed">✓ 170 FERMÉ · DO</div>:displayAttempt>(selectedTrial?.closed??selectedProgress!.closed)+1?<small>Pas encore commencé</small>:null}
     </div>
     <div className="msrace-topline"><small>MOY. 3D {avg(selectedStat)}</small><small>{selectedStat.darts} DARTS VALIDÉS</small></div>
    </>}
   </>:panel==="stats"?<>
    <div className="race-premium-tabs">{players.map((p,i)=><button key={p.id} aria-pressed={i===selected} onClick={()=>setFocus(i)}>{p.name}</button>)}</div>
    <div className="msrace-active">{avatar(selectedPlayer,52)}<b>{selectedPlayer.name}</b><strong>{selectedStat.closed}/{rules.target}</strong></div>
    <div className="msrace-kpis detailed">{[["170 FERMÉS",selectedStat.closed],["RESTE",selectedProgress!.remaining],["POINTS LANCÉS",selectedStat.points],["POINTS VALIDÉS",selectedStat.credited],["MOY. 3D",avg(selectedStat)],["BEST",selectedStat.bestVisit],["VOLÉES",selectedStat.visits],["FLÉCHETTES",selectedStat.darts],["BUST",selectedStat.segments.filter(s=>s.bust).length],["SIMPLES",selectedStat.singles],["DOUBLES",selectedStat.doubles],["TRIPLES",selectedStat.triples],["BULL 25",selectedStat.bulls],["BULL 50",selectedStat.dbulls],["MISS",selectedStat.misses]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
   </>:panel==="ranking"?<div className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>inspect(r.index,"stats")}><b>#{r.rank}</b>{avatar(players[r.index]!,40)}<span>{players[r.index]!.name}{rules.teamsEnabled?" · ÉQ. "+players[r.index]!.teamId:""}<small>{r.closed}/{rules.target} FERMÉS</small></span><strong>{r.remaining}</strong></button>)}</div>:panel==="log"?<div className="msrace-log">{result.turns.length?result.turns.slice().reverse().map((t,i)=><div key={i}><small>{players.find(p=>p.id===t.visit.playerId)?.name} · V{t.visitIndex+1}</small><b>{t.visit.darts.map(dartLabel).join(" · ")}{t.segments.some(s=>s.closed)?" ✓":""}{t.bust?" · BUST":""}</b><strong>{t.score}</strong></div>):<p>Aucune volée validée.</p>}</div>:panel==="rules"?<div className="msrace-card"><b>PREMIER À {rules.target} × 170 · DOUBLE OUT</b><p>{ruleText}</p><small>{rules.carry?"Les fléchettes restantes comptent pour le prochain 170.":"Après une fermeture, passage au joueur suivant."}</small><small>{timerSec?timerSec+" secondes par volée":"Pas de chrono de volée"}</small></div>:null}
  </RacePremiumDialog>}
 </div>;
}
