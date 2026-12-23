import * as React from "react";
import {RacePremiumTeams,RacePremiumHero,RacePremiumDock,RacePremiumRoster,RacePremiumMetrics,RacePremiumPlayers,RacePremiumDialog,type RaceDockAction} from "../components/gameplay/ScoreRacePremium";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import ScoreInputHub from "../components/ScoreInputHub";
import { mssHitStyle } from "../components/MssDartHit";
import { useTheme } from "../contexts/ThemeContext";
import { useFullscreenPlay } from "../hooks/useFullscreenPlay";
import { History } from "../lib/history";
import { canonicalVisitFromUiDarts } from "../lib/dartsTelemetry";
import { SIMPLE_ROUND_VARIANTS } from "../lib/simpleRounds/variants";
import { validRaceTeams,raceTurnIndices, normalizeRaceFormat, raceFormatLabel, botRaceDarts, commitRaceTotal, validRaceTotal, commitRaceVisit, deriveRace, emptyRace, undoRace, validDart, visitPoints, dartLabel, type RaceDart, type RaceMode, type RacePlayer, type RaceState } from "../lib/scoreRace/engine";
import "./ScoreRacePlay.css";
import {enqueueRaceSave,raceResumeDraft} from "../lib/scoreRace/presentation";

function freshId(){return globalThis.crypto?.randomUUID?.()||"race-"+Date.now()+"-"+Math.random().toString(36).slice(2);}
function getSetup(mode: RaceMode, params:any) {
  const spec = SIMPLE_ROUND_VARIANTS[mode]!;
  const rec = params?.rec || params?.record || null;
  const snapshot = params?.snapshot || rec?.resume?.state || rec?.resume?.livePayload?.stateSnapshot||rec?.decoded?.stateSnapshot||rec?.payload?.stateSnapshot;
  const raw = params?.config || rec?.resume?.config || rec?.resume?.livePayload?.config || rec?.decoded?.config || rec?.payload?.config || spec.defaults;
  const quick = raw.quickParty===true || raw.partyMode==="quick";
  const list = snapshot?.players || params?.players || (Array.isArray(raw.players)?raw.players:null);
  let players:RacePlayer[] = Array.isArray(list) ? list.filter((p:any)=>p&&typeof p==="object").map((p:any)=>({...p,id:String(p.id),name:String(p.name||"Joueur"),isBot:!!p.isBot,profileId:quick||p.isBot?null:p.profileId??String(p.id),isTemporary:quick,temporaryPlayerId:quick?String(p.id):undefined})) : [];
  const rules = {teamsEnabled:raw.teamsEnabled===true,requireWinner:raw.requireWinner===true,format:normalizeRaceFormat(raw.format),expiryVisit:Number.isInteger(raw.expiryVisit)&&raw.expiryVisit>=0?Number(raw.expiryVisit):undefined,rounds:spec.roundsOptions.includes(raw.rounds)?raw.rounds:spec.defaults.rounds,objective:mode==="game_170"?170:spec.objectiveOptions.includes(raw.objective)?raw.objective:spec.defaults.objective,alternate:typeof raw.alternate==="boolean"?raw.alternate:raw.startOrderMode==="alternate"&&!raw.startOrderApplied};
  const state:RaceState = snapshot?.raceState || emptyRace();
  if(rules.teamsEnabled&&validRaceTeams(players,true))players=raceTurnIndices(players,true).map(i=>players[i]!);
  const structurallyValid = validRaceTeams(players,rules.teamsEnabled)&&players.length>=2 && players.length<=4 && new Set(players.map(p=>p.id)).size===players.length && players.every(p=>p.id&&p.id!=="undefined"&&p.id!=="null"&&p.id.trim()!=="") &&
    (raw.competition||players.some(p=>!p.isBot)) && Array.isArray(state.visits) && Array.isArray(state.currentThrow) && state.currentThrow.length<=3 && state.currentThrow.every(validDart) &&
    [1,2,3].includes(state.multiplier) && (!snapshot || snapshot.mode===mode && !!snapshot.raceState) && (!(params?.resumeId||params?.preview||rec?.id||rec?.matchId) || !!snapshot);
  const replay=structurallyValid?deriveRace(mode,rules,players,state.visits):null;
  const valid=!!replay&&replay.consumed===state.visits.length&&(!replay.finished||!state.currentThrow.length);
  return {players,rules,state,valid,quick,raw,scoreDraft:valid?raceResumeDraft(snapshot,raw.inputMethod,state.currentThrow.length>0,!!replay?.finished):"",id:String(params?.competitionRecordId||params?.resumeId||rec?.id||snapshot?.matchId||freshId()),startedAt:Number(snapshot?.startedAt||rec?.createdAt||Date.now()),updatedAt:Number(rec?.updatedAt||0)};
}

export default function ScoreRacePlay({mode, setTab, params}:{mode:RaceMode;setTab:(tab:string,params?:any)=>void;params?:any}) {
  const spec = SIMPLE_ROUND_VARIANTS[mode]!;
  const {theme} = useTheme();
  const accent = theme?.primary || "#f6c256";
  useFullscreenPlay();
  const [setup] = React.useState(()=>getSetup(mode,params));
  const {players,quick,valid,raw} = setup;
  const competition=params?.preview?undefined:raw.competition;
  const [expiryVisit,setExpiryVisit]=React.useState<number|undefined>(setup.rules.expiryVisit);
  const rules=React.useMemo(()=>({...setup.rules,expiryVisit}),[setup.rules,expiryVisit]);
  const preview = params?.preview===true;
  const [state,setState] = React.useState<RaceState>(setup.valid?setup.state:emptyRace());
  const [match,setMatch] = React.useState({id:setup.id,startedAt:setup.startedAt});
  const [method,setMethod] = React.useState<"keypad"|"dartboard"|"score">(["keypad","dartboard","score"].includes(raw.inputMethod)&&!(raw.inputMethod==="score"&&setup.state?.currentThrow?.length)?raw.inputMethod:"keypad");
  const [totalText,setTotalText]=React.useState(setup.scoreDraft);
  const [totalError,setTotalError]=React.useState("");
  const [panel,setPanel] = React.useState<null|"stats"|"log"|"ranking"|"legs"|"table"|"rules"|"players">(null);
  const [tableLeg,setTableLeg]=React.useState<number|null>(null);
  const [selected,setSelected] = React.useState(0);
  const [saveStatus,setSaveStatus] = React.useState<"saving"|"saved"|"error">("saving");
  const [retry,setRetry] = React.useState(0);
  const lastClock = React.useRef(setup.updatedAt);
  const saveVersion = React.useRef(0);
  const saveQueue=React.useRef<Promise<unknown>>(Promise.resolve());
  const result = React.useMemo(()=>deriveRace(mode,rules,players,state.visits),[mode,rules,players,state.visits]);
  const matchTimerSec=[300,600,900,1200,1800,2700,3600].includes(raw.matchTimerSec)?Number(raw.matchTimerSec):0;
  const [matchRemaining,setMatchRemaining]=React.useState(matchTimerSec);
  React.useEffect(()=>{if(!matchTimerSec||!valid||preview||result.finished||expiryVisit!==undefined)return;const tick=()=>{const left=Math.max(0,Math.ceil((match.startedAt+matchTimerSec*1000-Date.now())/1000));setMatchRemaining(left);if(left===0){setExpiryVisit(state.visits.length);setState(s=>({...s,currentThrow:[],multiplier:1}));setTotalText("");setTotalError("");}};tick();const id=window.setInterval(tick,200);return ()=>window.clearInterval(id);},[matchTimerSec,valid,preview,result.finished,expiryVisit,match.startedAt,state.visits.length]);
  const active = players[result.playerIdx]!;
  const botTurn = !!active?.isBot;
  const timerSec = [30,45,60,90].includes(raw.turnTimerSec)?Number(raw.turnTimerSec):0;
  const [remaining,setRemaining] = React.useState(timerSec);
  React.useEffect(()=>{
    setRemaining(timerSec);
    if(!timerSec||!valid||preview||botTurn||result.finished)return;
    const deadline=Date.now()+timerSec*1000;
    const tick=()=>setRemaining(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
    const timer=window.setInterval(tick,250);
    return ()=>window.clearInterval(timer);
  },[timerSec,valid,preview,botTurn,result.finished,state.visits.length,match.id]);
  const unit = mode==="game_170"?"RÉUSSITES":"PTS";
  const series=result.format.setsEnabled||result.format.legsTarget>1;
  const currentTotal = method==="score"?Number(totalText||0):visitPoints(state.currentThrow);
  const beforeDeadline=()=>{
    if(!matchTimerSec||expiryVisit!==undefined||Date.now()<match.startedAt+matchTimerSec*1000)return true;
    setExpiryVisit(state.visits.length);setState(s=>({...s,currentThrow:[],multiplier:1}));setTotalText("");setTotalError("");return false;
  };
  const submitTotal=()=>{const n=Number(totalText);if(preview||botTurn||result.finished||!beforeDeadline())return;if(!totalText||!validRaceTotal(n)){setTotalError("Score impossible pour trois fléchettes.");return;}setState(s=>commitRaceTotal(mode,rules,players,s,n,Date.now()));setTotalText("");setTotalError("");};
  const changeDart = (rawDart:RaceDart)=>{const d:RaceDart=rawDart.v===50?{v:25,mult:2}:rawDart.v===0?{v:0,mult:1}:rawDart;if(!validDart(d)||preview||botTurn||result.finished||!beforeDeadline())return;setState(s=>s.currentThrow.length<3?{...s,currentThrow:[...s.currentThrow,d],multiplier:1}:s);};
  const setMultiplier = (m:1|2|3)=>setState(s=>({...s,multiplier:m}));
  const validate = ()=>{if(preview||botTurn||result.finished||!beforeDeadline())return;setState(s=>commitRaceVisit(mode,rules,players,s,s.currentThrow,Date.now()));};
  const undo = ()=>{if(preview||result.finished||!beforeDeadline())return;if(totalText){setTotalText("");setTotalError("");return;}if(expiryVisit!==undefined&&!state.currentThrow.length)return;
    const corrected=undoRace(state,players);setMethod(corrected.currentThrow.length?"keypad":state.visits.length>corrected.visits.length&&state.visits[corrected.visits.length]?.scoreOnly?"score":method);setState(corrected);};

  React.useEffect(()=>{
    if(!valid||preview||result.finished||!botTurn) return;
    const expected = state.visits.length;
    const timer = window.setTimeout(()=>{
      if(!beforeDeadline())return;
      const darts = botRaceDarts(mode,String(active.botLevel||"normal"));
      setState(s=>s.visits.length===expected?commitRaceVisit(mode,rules,players,s,darts,Date.now()):s);
    },650);
    return ()=>window.clearTimeout(timer);
  },[mode,rules,players,valid,preview,result.finished,botTurn,state.visits.length,active,match.startedAt,matchTimerSec,expiryVisit]);

  React.useEffect(()=>{
    if(!valid||preview)return;
    const now = Math.max(Date.now(),lastClock.current+1); lastClock.current=now;
    const version=++saveVersion.current;
    setSaveStatus("saving");
    const flags={quickParty:quick,partyMode:quick?"quick":"arcade",profileStatsDeferred:quick,temporaryParticipants:quick};
    const config={...raw,...rules,inputMethod:method,players,playersCount:players.length,...flags};
    // Keep the exact original player ordering on resume, including manual/bull.
    const visitHistory=state.visits.map(v=>({...canonicalVisitFromUiDarts({playerId:v.playerId,darts:v.darts,visitIndex:v.visitIndex,roundIndex:v.roundIndex,startedAt:v.at,endedAt:v.at,source:"score_race:"+mode,result:mode==="game_170"?(v.score===170?"success":"miss"):null,meta:v.scoreOnly?{scoreOnly:true,dartsUsed:3}:undefined}),...(v.scoreOnly?{score:v.score}: {}),legIndex:v.legIndex??0,setIndex:v.setIndex??0}));
    const perPlayer=result.stats.map((s,i)=>({...s,name:players[i]!.name,playerId:s.id,dartsThrown:s.darts,avg3:s.visits?s.points/s.visits:0,avgVisit:s.visits?s.points/s.visits:0,totalScore:s.points,legsWon:result.legsWon[i],setsWon:result.setsWon[i],setLegsWon:result.setLegsWon[i]}));
    const map=(k:keyof typeof perPlayer[number])=>Object.fromEntries(perPlayer.map(p=>[p.id,p[k]]));
    const winnerId=result.winners.length===1?result.winners[0]:undefined;
    const winnerName=winnerId?players.find(p=>p.id===winnerId)?.name:rules.teamsEnabled&&!result.draw&&result.finished?result.winners.map(id=>players.find(p=>p.id===id)?.name).join(" / "):undefined;
    const status=result.finished?"finished":"in_progress";
    const snapshot={mode,matchId:match.id,players,raceState:state,scoreDraft:method==="score"&&!result.finished?totalText:"",scores:result.teamScores,playerIdx:result.playerIdx,roundIdx:result.roundIdx,startedAt:match.startedAt};
    const summary={mode,status,teamsEnabled:rules.teamsEnabled,teamStandings:result.teamStandings,winnerTeamId:!result.draw?players.find(p=>p.id===result.winners[0])?.teamId:undefined,...flags,legs:result.legResults.length,sets:result.setResults.length,format:result.format,legResults:result.legResults,setResults:result.setResults,legsWon:result.legsWon,setsWon:result.setsWon,currentLeg:result.legIndex,currentSet:result.setIndex,currentLegScores:snapshot.scores,roundIdx:result.roundIdx,playerIdx:result.playerIdx,scores:result.stats.map(s=>s.score),durationMs:now-match.startedAt, winnerName, winnerIds:result.winners,draw:result.draw,finishReason:result.reason,perPlayer,ranking:result.ranking.map(r=>({playerId:r.id,rank:r.rank,score:r.score,legsWon:r.legsWon,setsWon:r.setsWon})),avg3ByPlayer:map("avg3"),darts:map("darts"),bestVisitByPlayer:map("bestVisit")};
    const rec:any={...(competition?{competition,tournamentId:competition.tournamentId,tournamentMatchId:competition.matchId}:{}),id:match.id,matchId:match.id,kind:mode,mode,sport:"darts",status,...flags,createdAt:match.startedAt,updatedAt:now,players,winnerId,game:{mode,...rules,...flags},summary,
      payload:{...(competition?{competition,tournamentId:competition.tournamentId,tournamentMatchId:competition.matchId}:{}),mode,variantId:mode,sport:"darts",status,...flags,config,players,quickPlayers:quick?players:undefined,startedAt:match.startedAt,scores:summary.scores,visitHistory,summary,stateSnapshot:snapshot, result:result.finished?{winnerId,winnerName,winnerIds:result.winners,draw:result.draw}:undefined},
      ...(!result.finished?{resume:{route:mode+"_play",mode,config,state:snapshot,livePayload:{config,stateSnapshot:snapshot}}}:{})};
    // History owns local checkpoints and finished-match synchronization.
    saveQueue.current=enqueueRaceSave(saveQueue.current,()=>History.upsert(rec));
    void saveQueue.current.then(()=>{if(saveVersion.current===version){setSaveStatus("saved");if(competition&&result.finished)params?.onCompetitionFinish?.(rec);}}).catch(e=>{console.warn("[score race] history",e);if(saveVersion.current===version)setSaveStatus("error");});
  },[state,result,match,mode,rules,players,quick,raw,valid,preview,retry,method,totalText]);

  const back=()=>competition||preview||params?.resumeId?history():setTab(mode+"_config",{launchMode:quick?"quick":"arcade",config:{...raw,format:result.format,inputMethod:method,expiryVisit:undefined}});
  const history=()=>{if(competition){setTab("tournament_view",{id:competition.tournamentId});return;}if(quick){try{sessionStorage.setItem("mss:history:open-quick","1");}catch{}}setTab("history");};
  const replay=()=>{setExpiryVisit(undefined);setMatchRemaining(matchTimerSec);setMatch({id:freshId(),startedAt:Date.now()});setState(emptyRace());setTotalText("");setTotalError("");setPanel(null);};
  const avatar=(p:RacePlayer,size=42)=><ProfileAvatar profile={p} size={size} showStars={false} ringColor={accent}/>;
  if(!valid) return <div className="page"><PageHeader title={spec.title} tickerSrc={spec.tickerSrc} left={<BackDot onClick={back}/>}/><p>Configuration ou sauvegarde incompatible. Retournez au configurateur : aucune partie existante n’a été modifiée.</p><button className="btn-primary" onClick={back}>CONFIGURATION</button></div>;
  const activeStats=result.legStats[result.playerIdx]!;
  const stats=result.stats[selected]||result.stats[result.playerIdx]!, person=players[selected]||active;
  const last=state.visits[state.visits.length-1];
  const maxProgress=mode==="game_170"?Math.max(rules.rounds,result.teamScores[result.playerIdx]!):rules.objective||Math.max(1,...result.teamScores);
  const seriesScore=(i:number)=>result.format.setsEnabled?<><span className="msrace-sets">{result.setsWon[i]} SETS</span><span className="msrace-legs">{result.setLegsWon[i]} LEGS</span></>:<span className="msrace-legs">{result.legsWon[i]} LEGS</span>;
  const open=(p:NonNullable<typeof panel>)=>{if(p==="stats")setSelected(result.finished?(result.ranking[0]?.index??0):result.playerIdx);if(p==="table")setTableLeg(null);setPanel(p);};
  const actions:RaceDockAction[]=[
    {id:"table",label:"TABLEAU DES SCORES",icon:"agenda",run:()=>open("table")},
    {id:"stats",label:"STATS",icon:"stats",run:()=>open("stats")},
    {id:"ranking",label:"CLASSEMENT",icon:"tournaments",run:()=>open("ranking")},
    {id:"players",label:"JOUEURS",icon:"profiles",run:()=>open("players")},
    {id:"log",label:"LOGS",icon:"games",run:()=>open("log")},
    {id:"rules",label:"RÈGLES",icon:"settings",run:()=>open("rules")},
    ...(series?[{id:"legs",label:"SETS / LEGS",icon:"organization_competitions" as const,run:()=>open("legs")}]:[])
  ];
  const toolbar=<RacePremiumDock actions={actions} open={panel} ticker={spec.tickerSrc}/>;
  const rosterValues=players.map((p,i)=>({score:result.teamScores[i]!,detail:series?(result.format.setsEnabled?result.setsWon[i]+" S · ":"")+result.setLegsWon[i]+" L":rules.teamsEnabled?"ÉQ. "+p.teamId:p.isBot?"BOT IA":unit}));
  const legId=tableLeg??result.legIndex;
  const visitColumns=players.map(p=>state.visits.filter(v=>v.playerId===p.id&&(v.legIndex??0)===legId));
  const tableRows=Math.max(rules.rounds,...visitColumns.map(col=>col.length));
  const elapsedLabel=result.prolongation?"MORT SUBITE":matchTimerSec?`MATCH ${Math.floor(matchRemaining/60)}:${String(matchRemaining%60).padStart(2,"0")}`:quick?"PARTIE RAPIDE":"ARCADE";
  const progress=100*result.teamScores[result.playerIdx]!/maxProgress;
  return <div className="msrace-root race-premium-root" data-mss-score-race-play="premium-shove-v66" style={{"--race-accent":accent} as React.CSSProperties}>
    <header className="msrace-head"><PageHeader title={spec.title} tickerSrc={spec.tickerSrc} tickerFit="contain" tickerBottomGap={8} left={<BackDot onClick={back}/>} right={<InfoDot title={spec.infoTitle} content={spec.infoText}/>}/></header>
    {result.finished?<main className="msrace-result msrace-card">
      <small>{spec.title} · RÉSULTAT FINAL · {raceFormatLabel(result.format)}{result.timed?" · CHRONO":""}</small>
      <h2>{result.draw?"ÉGALITÉ":rules.teamsEnabled?"🏆 ÉQUIPE GAGNANTE":"🏆 VAINQUEUR"}</h2><div className="msrace-winners">{result.winners.map(id=>{const p=players.find(x=>x.id===id)!;return <div key={id}>{avatar(p,65)}<b>{p.name}</b></div>;})}</div>
      {toolbar}<section className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}{rules.teamsEnabled?" · ÉQ. "+players[r.index]!.teamId:""}<small>MOY. {r.avg3.toFixed(1)} · {r.darts} DARTS</small>{series&&<span className="msrace-series-score">{seriesScore(r.index)}</span>}</span><strong>{rules.teamsEnabled?result.teamStandings.find(t=>t.playerIds.includes(r.id))?.totalScore:r.score} <small>{unit}</small></strong></button>)}</section>
      <div className="msrace-tools"><button onClick={back}>CONFIGURATION</button><button onClick={replay} disabled={!!competition||preview||saveStatus!=="saved"}>REJOUER</button><button onClick={history} disabled={!preview&&saveStatus!=="saved"}>HISTORIQUE</button></div>
    </main>:<main className="race-premium-layout">
      <section className="race-premium-side">
        <RacePremiumHero player={active} accent={accent} score={result.teamScores[result.playerIdx]} unit={mode==="game_170"?"170 RÉUSSIS":"POINTS CUMULÉS"} objective={mode==="game_170"?"170":rules.objective||"LIBRE"} detail={mode==="game_170"?"EXACT EN 3 DARTS":rules.objective?"PREMIER À L’OBJECTIF":"MAXIMUM DE POINTS"} meta={"ROUND "+(result.roundIdx+1)+"/"+rules.rounds} status={series?raceFormatLabel(result.format)+" · LEG "+(result.legInSet+1)+" · "+elapsedLabel:elapsedLabel} darts={state.currentThrow} progress={mode==="happy_mille"&&rules.objective?progress:undefined} onObjective={()=>open("rules")}/>
        {series&&<div className="race-series-board" aria-label="Score sets et legs">{(rules.teamsEnabled?players.filter((p,i)=>players.findIndex(x=>x.teamId===p.teamId)===i):players).map(p=>{const i=players.indexOf(p);return <div key={p.id} className={rules.teamsEnabled?p.teamId===active.teamId?"is-active":"":i===result.playerIdx?"is-active":""}><small>{rules.teamsEnabled?"ÉQUIPE "+p.teamId:p.name}</small>{seriesScore(i)}</div>;})}</div>}
        {toolbar}
        {rules.teamsEnabled?<RacePremiumTeams players={players} active={result.playerIdx} values={rosterValues} onSelect={i=>{setSelected(i);setPanel("stats");}}/>:<RacePremiumRoster players={players} active={result.playerIdx} accent={accent} values={rosterValues} onSelect={i=>{setSelected(i);setPanel("stats");}}/>}
        <RacePremiumMetrics onOpen={()=>open("stats")} values={[{label:"MOY. 3D",value:activeStats.visits?(activeStats.points/activeStats.visits).toFixed(1):"—"},{label:"BEST",value:activeStats.bestVisit},{label:mode==="game_170"?"TAUX 170":"POINTS",value:mode==="game_170"?(activeStats.visits?Math.round(activeStats.successes/activeStats.visits*100)+"%":"—"):activeStats.points}]}/>
      </section>
      <section className="msrace-card race-premium-input">
        <div className="msrace-topline"><b>VOLÉE EN COURS</b><small>{timerSec>0&&!botTurn&&!preview&&<span role="status" className={remaining===0?"msrace-timer expired":"msrace-timer"}>{remaining===0?"TEMPS ÉCOULÉ":remaining+" s"} · </span>}{state.currentThrow.length}/3</small></div>
        <div className="race-premium-visit"><div className="race-premium-visit-total"><strong>{currentTotal}</strong><small>{mode==="game_170"?(currentTotal===170?"170 RÉUSSI":currentTotal>170?"DÉPASSÉ":"POINTS"):"POINTS"}</small></div><div className="msrace-darts">{[0,1,2].map(i=><div key={i} style={state.currentThrow[i]?mssHitStyle(state.currentThrow[i]):undefined}><small>D{i+1}</small><b>{dartLabel(state.currentThrow[i])}</b></div>)}</div></div>
        {last&&<div className="msrace-topline"><small>DERNIÈRE · {players.find(p=>p.id===last.playerId)?.name}</small><small>{last.score}</small></div>}
        {!botTurn&&!preview&&<div className="msrace-tools msrace-method"><button aria-pressed={method==="keypad"} disabled={!!totalText} onClick={()=>setMethod("keypad")}>KEYPAD</button><button aria-pressed={method==="dartboard"} disabled={!!totalText} onClick={()=>setMethod("dartboard")}>CIBLE</button><button disabled={state.currentThrow.length>0} aria-pressed={method==="score"} onClick={()=>setMethod("score")}>SCORE</button></div>}
        {preview?<div className="msrace-bot"><b>APERÇU · LECTURE SEULE</b><button onClick={history}>RETOUR HISTORIQUE</button></div>:botTurn?<div className="msrace-bot">{avatar(active,76)}<b>{active.name} joue…</b></div>:method==="score"?<div className="msrace-total"><div className="msrace-total-value">{totalText||"0"}</div><div className="msrace-total-grid">{[1,2,3,4,5,6,7,8,9,"C",0,"⌫"].map(k=><button key={k} onClick={()=>{setTotalError("");setTotalText(t=>k==="C"?"":k==="⌫"?t.slice(0,-1):(t+String(k)).replace(/^0+(?=\d)/,"").slice(0,3));}}>{k}</button>)}</div><button onClick={submitTotal} disabled={!totalText}>VALIDER</button>{totalError&&<small role="alert">{totalError}</small>}</div>:<ScoreInputHub key={active.id} preferredMethod={method} voiceControl={{supported:false}} currentThrow={state.currentThrow} multiplier={state.multiplier} onSimple={()=>setMultiplier(1)} onDouble={()=>setMultiplier(2)} onTriple={()=>setMultiplier(3)} onNumber={n=>changeDart({v:n,mult:n===0?1:state.multiplier})} onBull={()=>changeDart({v:25,mult:state.multiplier===2?2:1})} onDirectDart={changeDart} onSetVisitDarts={d=>{if(!preview&&!botTurn&&!result.finished&&beforeDeadline()&&d.length<=3&&d.every(validDart))setState(s=>({...s,currentThrow:d,multiplier:1}));}} onCancel={()=>setState(s=>({...s,currentThrow:[],multiplier:1}))} onBackspace={undo} onValidate={validate} validateDisabled={state.currentThrow.length!==3} validateLabel="VALIDER" keypadSplitBull allowVisitScore={false} hidePreview hideTotal fitToParent fitMinScale={.35} compact/>}
        {!preview&&<button className="msrace-undo" disabled={!totalText&&!state.currentThrow.length&&(expiryVisit!==undefined||!state.visits.some(v=>!players.find(p=>p.id===v.playerId)?.isBot))} onClick={undo}>↶ ANNULER DERNIÈRE SAISIE</button>}
      </section>
    </main>}
    <footer className="msrace-save" role="status">{preview?"Aucune modification":saveStatus==="saved"?"✓ Enregistré":saveStatus==="saving"?"Enregistrement…":<><span>Enregistrement impossible.</span> <button onClick={()=>setRetry(x=>x+1)}>Réessayer</button></>}</footer>
    {panel&&<RacePremiumDialog title={panel==="stats"?"STATISTIQUES":panel==="ranking"?"CLASSEMENT":panel==="players"?"LISTE DES JOUEURS":panel==="legs"?"DÉTAIL SETS / LEGS":panel==="table"?"TABLEAU DES VOLÉES":panel==="rules"?"RÈGLES ET OBJECTIF":"JOURNAL DES VOLÉES"} ticker={spec.tickerSrc} accent={accent} onClose={()=>setPanel(null)} dock={toolbar}>
      {panel==="players"?<RacePremiumPlayers players={players} active={result.playerIdx} accent={accent} values={rosterValues} finished={result.finished} onSelect={i=>{setSelected(i);setPanel("stats");}}/>:panel==="rules"?<div className="msrace-card"><b>{mode==="game_170"?"170 EXACT EN TROIS FLÉCHETTES":"HAPPY MILLE"}</b><p>{mode==="game_170"?"Une réussite pour chaque volée de 170. Le plus grand nombre de réussites gagne la manche.":spec.infoText}</p><small>{raceFormatLabel(result.format)} · {rules.rounds} rounds par leg · {matchTimerSec?matchTimerSec/60+" min":"Sans chrono match"}</small></div>:panel==="table"?<>
        {series&&<div className="race-premium-tabs">{Array.from({length:result.legIndex+1},(_,i)=><button key={i} aria-pressed={i===legId} onClick={()=>setTableLeg(i)}>LEG {i+1}</button>)}</div>}
        <div className="race-premium-table-wrap"><table className="race-premium-table"><thead><tr><th>VOLÉE</th>{players.map(p=><th key={p.id}>{avatar(p,30)}<small>{p.name}</small></th>)}</tr></thead><tbody>{Array.from({length:tableRows},(_,r)=><tr key={r}><td>{r+1}</td>{visitColumns.map((col,i)=>{const v=col[r];return <td key={players[i]!.id} className={v&&mode==="game_170"&&v.score===170?"success":""}>{v?v.score:"—"}{v&&<small>{v.scoreOnly?"SCORE":v.darts.map(dartLabel).join(" · ")}</small>}</td>;})}</tr>)}</tbody></table></div>
      </>:panel==="legs"?<div className="msrace-log">{result.legResults.length?result.legResults.map(l=><div key={l.legIndex}><small>SET {l.setIndex+1} · LEG {l.legInSet+1}</small><span>{l.winnerIds.map(id=>players.find(p=>p.id===id)?.name).join(" / ")}</span><strong>{l.scores.join(" – ")}</strong></div>):<p>Aucune manche terminée.</p>}</div>:panel==="ranking"?<div className="msrace-rank">{rules.teamsEnabled&&<RacePremiumTeams players={players} active={result.playerIdx} values={rosterValues} finished={result.finished} onSelect={i=>{setSelected(i);setPanel("stats");}}/>}{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}{series&&<span className="msrace-series-score">{seriesScore(r.index)}</span>}</span><strong>{rules.teamsEnabled?result.teamStandings.find(t=>t.playerIds.includes(r.id))?.totalScore:r.score}</strong></button>)}</div>:panel==="log"?<div className="msrace-log">{state.visits.length?state.visits.slice().reverse().map((v,i)=><div key={i}><small>{series?"S"+((v.setIndex??0)+1)+" L"+((v.legIndex??0)+1)+" · ":""}R{v.roundIndex+1} · {players.find(p=>p.id===v.playerId)?.name}</small><b>{v.scoreOnly?"SCORE SAISI":v.darts.map(dartLabel).join(" · ")}</b><strong>{v.score}{mode==="game_170"&&v.score===170?" ✓":""}</strong></div>):<p>Aucune volée validée.</p>}</div>:<>
        <div className="msrace-tools">{players.map((p,i)=><button key={p.id} aria-pressed={i===selected} onClick={()=>setSelected(i)}>{p.name}</button>)}</div>
        <div className="msrace-active">{avatar(person,52)}<b>{person.name}</b><strong>{stats.score}</strong></div>
        <div className="msrace-kpis detailed">{[["LEGS GAGNÉES",result.legsWon[selected]??0],["SETS GAGNÉS",result.setsWon[selected]??0],["POINTS LANCÉS",stats.points],["VOLÉES",stats.visits],["FLÉCHETTES",stats.darts],["MOY. 3D",stats.visits?(stats.points/stats.visits).toFixed(1):"—"],["BEST",stats.bestVisit],["170 EXACT",stats.successes],["VOLÉES SCORE SEUL",stats.scoreOnlyVisits],["SIMPLES",stats.scoreOnlyVisits?"—":stats.singles],["DOUBLES",stats.scoreOnlyVisits?"—":stats.doubles],["TRIPLES",stats.scoreOnlyVisits?"—":stats.triples],["BULL25",stats.scoreOnlyVisits?"—":stats.bulls],["BULL50",stats.scoreOnlyVisits?"—":stats.dbulls],["MISS",stats.scoreOnlyVisits?"—":stats.misses],...stats.positions.map((p,i)=>["MOY. D"+(i+1),stats.visits&&!stats.scoreOnlyVisits?(p/stats.visits).toFixed(1):"—"])].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
      </>}
    </RacePremiumDialog>}
  </div>;
}
