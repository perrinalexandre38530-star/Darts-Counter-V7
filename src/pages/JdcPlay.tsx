import * as React from "react";
import { useLang } from "../contexts/LangContext";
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
import { localizedRoundVariant } from "../lib/simpleRounds/variants";
import { botRaceDarts, commitRaceTotal, validRaceTotal, commitRaceVisit, deriveRace, emptyRace, undoRace, validDart, visitPoints, dartLabel, type RaceDart, type RaceMode, type RacePlayer, type RaceState } from "../lib/scoreRace/jdcEngine";
import { jdcVisitScore, jdcFormatValid, jdcTeamsValid, JDC_MAX_SCORE } from "../lib/scoreRace/jdc";
import { RacePremiumHero, RacePremiumDock, RacePremiumRoster, RacePremiumMetrics, RacePremiumDialog, type RaceDockAction } from "../components/gameplay/ScoreRacePremium";
import { JDC_PHASES, jdcVisitTargets, jdcTableRows } from "../lib/scoreRace/jdcPresentation";
import { JDC_RULES_TEXT, JDC_TOTAL_VISITS } from "../lib/scoreRace/jdc";
import "./ScoreRacePlay.css";
import "./JdcPlay.css";

function freshId(){return globalThis.crypto?.randomUUID?.()||"race-"+Date.now()+"-"+Math.random().toString(36).slice(2);}
function getSetup(mode: RaceMode, params:any) {
  const spec=localizedRoundVariant(mode,"fr");
  const rec = params?.rec || params?.record || null;
  const snapshot = params?.snapshot || rec?.resume?.state || rec?.resume?.livePayload?.stateSnapshot || rec?.decoded?.stateSnapshot || rec?.stateSnapshot || rec?.payload?.stateSnapshot;
  const raw = params?.config || rec?.resume?.config || rec?.decoded?.config || rec?.config || rec?.payload?.config || spec.defaults;
  const quick = raw.quickParty===true || raw.partyMode==="quick";
  const list = snapshot?.players || params?.players || (Array.isArray(raw.players)?raw.players:null);
  const players:RacePlayer[] = Array.isArray(list) ? list.filter((p:any)=>p&&typeof p==="object").map((p:any)=>({...p,id:String(p.id),name:String(p.name||"Joueur"),isBot:!!p.isBot,profileId:quick||p.isBot?null:p.profileId??String(p.id),isTemporary:quick,temporaryPlayerId:quick?String(p.id):undefined})) : [];
  const rules = {format:mode==="jdc"?raw.format:undefined,expiryVisit:Number.isInteger(raw.expiryVisit)&&raw.expiryVisit>=0?Number(raw.expiryVisit):undefined,rounds:spec.roundsOptions.includes(raw.rounds)?raw.rounds:spec.defaults.rounds,objective:mode==="game_170"?170:spec.objectiveOptions.includes(raw.objective)?raw.objective:spec.defaults.objective,alternate:raw.startOrderMode==="alternate"&&!raw.startOrderApplied};
  const state:RaceState = snapshot?.raceState || emptyRace();
  const valid = (mode!=="jdc"||(jdcFormatValid(raw.format,players.length)&&(raw.format!=="teams"||jdcTeamsValid(players)))) && players.length>=2 && players.length<=4 && new Set(players.map(p=>p.id)).size===players.length && players.every(p=>p.id&&p.id!=="undefined") &&
    players.some(p=>!p.isBot) && Array.isArray(state.visits) && Array.isArray(state.currentThrow) && state.currentThrow.length<=3 && state.currentThrow.every(validDart) &&
    [1,2,3].includes(state.multiplier) && (!snapshot || snapshot.mode===mode && !!snapshot.raceState) && (!params?.resumeId || !!snapshot) &&
    deriveRace(mode,rules,players,state.visits).consumed===state.visits.length;
  return {players,rules,state,valid,quick,raw,id:String(params?.resumeId||rec?.id||snapshot?.matchId||freshId()),startedAt:Number(snapshot?.startedAt||rec?.createdAt||Date.now()),updatedAt:Number(rec?.updatedAt||0)};
}

function JdcPlayBody({mode, setTab, params}:{mode:RaceMode;setTab:(tab:string,params?:any)=>void;params?:any}) {
  const {lang}=useLang();
  const spec=localizedRoundVariant(mode,lang);
  const {theme} = useTheme();
  const accent = theme?.primary || "#f6c256";
  useFullscreenPlay();
  const [setup] = React.useState(()=>getSetup(mode,params));
  const {players,quick,valid,raw} = setup;
  const [expiryVisit,setExpiryVisit]=React.useState<number|undefined>(setup.rules.expiryVisit);
  const rules=React.useMemo(()=>({...setup.rules,expiryVisit}),[setup.rules,expiryVisit]);
  const preview = params?.preview===true;
  const [state,setState] = React.useState<RaceState>(setup.valid?setup.state:emptyRace());
  const [match,setMatch] = React.useState({id:setup.id,startedAt:setup.startedAt});
  const [method,setMethod] = React.useState<"keypad"|"dartboard"|"score">((mode==="jdc"?["keypad","dartboard"]:["keypad","dartboard","score"]).includes(raw.inputMethod)?raw.inputMethod:"keypad")
  const [totalText,setTotalText]=React.useState("");
  const [totalError,setTotalError]=React.useState("");;
  const [panel,setPanel] = React.useState<null|"stats"|"log"|"ranking"|"table"|"players"|"rules">(null);
  const [selected,setSelected] = React.useState(0);
  const [saveStatus,setSaveStatus] = React.useState<"saving"|"saved"|"error">("saving");
  const [retry,setRetry] = React.useState(0);
  const lastClock = React.useRef(setup.updatedAt);
  const saveVersion = React.useRef(0);
  const latestRecord = React.useRef<any>(null);
  const result = React.useMemo(()=>deriveRace(mode,rules,players,state.visits),[mode,rules,players,state.visits]);
  const matchTimerSec=mode!=="jdc"&&[300,600,900,1200,1800,2700,3600].includes(raw.matchTimerSec)?Number(raw.matchTimerSec):0;
  const [matchRemaining,setMatchRemaining]=React.useState(matchTimerSec);
  React.useEffect(()=>{if(!matchTimerSec||!valid||preview||result.finished||expiryVisit!==undefined)return;const tick=()=>{const left=Math.max(0,Math.ceil((match.startedAt+matchTimerSec*1000-Date.now())/1000));setMatchRemaining(left);if(left===0)setExpiryVisit(state.visits.length);};tick();const id=window.setInterval(tick,200);return ()=>window.clearInterval(id);},[matchTimerSec,valid,preview,result.finished,expiryVisit,match.startedAt,state.visits.length]);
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
  const currentTotal = mode==="jdc"?jdcVisitScore(state.currentThrow,result.stats[result.playerIdx]?.visits||0).score:method==="score"?Number(totalText||0):visitPoints(state.currentThrow);
  const submitTotal=()=>{const n=Number(totalText);if(preview||botTurn||result.finished)return;if(!totalText||!validRaceTotal(n)){setTotalError("Score impossible pour trois fléchettes.");return;}setState(s=>commitRaceTotal(mode,rules,players,s,n,Date.now()));setTotalText("");setTotalError("");};
  const changeDart = (rawDart:RaceDart)=>{const d:RaceDart=rawDart.v===50?{v:25,mult:2}:rawDart.v===0?{v:0,mult:1}:rawDart;if(preview||!validDart(d)||botTurn||result.finished)return;setState(s=>s.currentThrow.length<3?{...s,currentThrow:[...s.currentThrow,d],multiplier:1}:s);};
  const setMultiplier = (m:1|2|3)=>setState(s=>({...s,multiplier:m}));
  const validate = ()=>{if(preview||botTurn||result.finished)return;setState(s=>commitRaceVisit(mode,rules,players,s,s.currentThrow,Date.now()));};
  const undo = ()=>{setTotalText("");setTotalError("");if(!preview&&!result.finished&&expiryVisit===undefined){setMethod("keypad");setState(s=>undoRace(s,players));}};

  React.useEffect(()=>{
    if(!valid||preview||result.finished||!botTurn) return;
    const expected = state.visits.length;
    const timer = window.setTimeout(()=>{
      const darts = botRaceDarts(mode,String(active.botLevel||"normal"),Math.random,result.stats[result.playerIdx]?.visits||0);
      setState(s=>s.visits.length===expected?commitRaceVisit(mode,rules,players,s,darts,Date.now()):s);
    },650);
    return ()=>window.clearTimeout(timer);
  },[mode,rules,players,valid,preview,result.finished,botTurn,state.visits.length,active]);

  React.useEffect(()=>{
    if(!valid||preview)return;
    const now = Math.max(Date.now(),lastClock.current+1); lastClock.current=now;
    const version=++saveVersion.current;
    setSaveStatus("saving");
    const flags={quickParty:quick,partyMode:quick?"quick":"arcade",profileStatsDeferred:quick,temporaryParticipants:quick};
    const config={...raw,...rules,inputMethod:method,players,playersCount:players.length,...flags};
    // Keep the exact original player ordering on resume, including manual/bull.
    const visitHistory=state.visits.map(v=>({...canonicalVisitFromUiDarts({playerId:v.playerId,darts:v.darts,visitIndex:v.visitIndex,roundIndex:v.roundIndex,startedAt:v.at,endedAt:v.at,source:"score_race:"+mode,result:mode==="game_170"?(v.score===170?"success":"miss"):null,meta:v.scoreOnly?{scoreOnly:true,dartsUsed:3}:undefined}),...(v.scoreOnly?{score:v.score}:mode==="jdc"?{jdcScore:v.score}: {})}));
    const perPlayer=result.stats.map((s,i)=>({...s,name:players[i]!.name,playerId:s.id,dartsThrown:s.darts,avg3:s.visits?s.points/s.visits:0,avgVisit:s.visits?s.points/s.visits:0,totalScore:s.points}));
    const map=(k:keyof typeof perPlayer[number])=>Object.fromEntries(perPlayer.map(p=>[p.id,p[k]]));
    const winnerId=result.winners.length===1?result.winners[0]:undefined;
    const winnerName=result.winnerTeams.length===1?result.winnerTeams[0]?.name:winnerId?players.find(p=>p.id===winnerId)?.name:undefined;
    const status=result.finished?"finished":"in_progress";
    const snapshot={mode,matchId:match.id,players,raceState:state,scores:result.stats.map(s=>s.score),playerIdx:result.playerIdx,roundIdx:result.roundIdx,startedAt:match.startedAt};
    const summary={mode,status,...flags,legs:1,roundIdx:result.roundIdx,playerIdx:result.playerIdx,scores:snapshot.scores,durationMs:now-match.startedAt, winnerName, winnerIds:result.winners,draw:result.draw,...(mode==="jdc"?{teamStandings:result.teamStandings,winnerTeamIds:result.winnerTeams.map(t=>t.id)}:{}),finishReason:result.finished?(result.timed?"timer":""+(result.forcedWinner?"objective":"rounds")):undefined,perPlayer,ranking:result.ranking.map(r=>({playerId:r.id,rank:r.rank,score:r.score})),avg3ByPlayer:map("avg3"),darts:map("darts"),bestVisitByPlayer:map("bestVisit")};
    const rec:any={id:match.id,matchId:match.id,kind:mode,mode,sport:"darts",status,...flags,createdAt:match.startedAt,updatedAt:now,players,winnerId,game:{mode,...rules,...flags},summary,
      payload:{mode,variantId:mode,sport:"darts",status,...flags,config,players,quickPlayers:quick?players:undefined,startedAt:match.startedAt,scores:snapshot.scores,visitHistory,summary,stateSnapshot:snapshot, result:result.finished?{winnerId,winnerName,winnerIds:result.winners,draw:result.draw,...(mode==="jdc"?{winnerTeamIds:result.winnerTeams.map(t=>t.id)}:{})}:undefined},
      ...(!result.finished?{resume:{route:mode+"_play",mode,config,state:snapshot,livePayload:{config,stateSnapshot:snapshot}}}:{})};
    latestRecord.current=rec;
    // History owns local checkpoints and finished-match synchronization.
    void Promise.resolve(History.upsert(rec)).then(()=>{if(saveVersion.current===version)setSaveStatus("saved");}).catch(e=>{console.warn("[score race] history",e);if(saveVersion.current===version)setSaveStatus("error");});
  },[state,result,match,mode,rules,players,quick,raw,valid,preview,retry,method]);

  const back=()=>preview||params?.resumeId?history():setTab(mode+"_config",{launchMode:quick?"quick":"arcade",config:raw});
  const history=()=>{if(quick){try{sessionStorage.setItem("mss:history:open-quick","1");}catch{}}setTab("history");};
  const replay=()=>{setExpiryVisit(undefined);setMatchRemaining(matchTimerSec);setMatch({id:freshId(),startedAt:Date.now()});setState(emptyRace());setTotalText("");setTotalError("");setPanel(null);};
  const avatar=(p:RacePlayer,size=42)=><ProfileAvatar profile={p} size={size} showStars={false} ringColor={accent}/>;
  if(!valid) return <div className="page"><PageHeader title={spec.title} tickerSrc={spec.tickerSrc} left={<BackDot onClick={back}/>}/><p>Configuration ou sauvegarde incompatible. Retournez au configurateur : aucune partie existante n’a été modifiée.</p><button className="btn-primary" onClick={back}>CONFIGURATION</button></div>;
  const activeStats=result.stats[result.playerIdx]!;
  const stats=result.stats[selected]||activeStats, person=players[selected]||active;
  const last=state.visits[state.visits.length-1];
  const visitGoal=jdcVisitTargets(Math.min(JDC_TOTAL_VISITS-1,activeStats.visits));
  const phaseInfo=JDC_PHASES[visitGoal.phase-1]!;
  const nextTarget=visitGoal.targets[Math.min(2,state.currentThrow.length)]!;
  const formatLabel=raw.format==="teams"?"TEAMS":raw.format==="multi"?"MULTI":"DUEL";
  const open=(p:NonNullable<typeof panel>)=>{if(p==="stats")setSelected(result.finished?(result.ranking[0]?.index??0):result.playerIdx);setPanel(p);};
  const teamBoard=result.teamStandings.length>0?<div className="jdc-team-board" aria-label="Scores des équipes">{[...result.teamStandings].sort((a,b)=>a.id.localeCompare(b.id)).map(t=><div key={t.id} data-team={t.id} className={!result.finished&&active.teamId===t.id?"is-active":""}><small>{panel==="ranking"||result.finished?"#"+t.rank+" · ":""}{t.name}</small><strong>{t.score}</strong></div>)}</div>:null;
  const actions:RaceDockAction[]=[
    {id:"table",label:"TABLEAU",icon:"agenda",run:()=>open("table")},
    {id:"stats",label:"STATS",icon:"stats",run:()=>open("stats")},
    {id:"ranking",label:"CLASSEMENT",icon:"tournaments",run:()=>open("ranking")},
    {id:"log",label:"VOLÉES",icon:"games",run:()=>open("log")},
    {id:"players",label:"JOUEURS",icon:"profiles",run:()=>open("players")},
    {id:"rules",label:"RÈGLES",icon:"settings",run:()=>open("rules")},
  ];
  const toolbar=<RacePremiumDock actions={actions} open={panel}/>;
  const phaseBoard=<div className="jdc-phase-board">{JDC_PHASES.map((p,i)=><div key={p.phase} className={p.phase===visitGoal.phase?"is-active":""}><small>{p.phase} · {p.title}</small><b>{activeStats.jdcPhaseScores[i]}</b><small>{p.range}</small></div>)}</div>;
  return <div className="msrace-root msrace-jdc race-premium-root jdc-premium" style={{"--race-accent":accent} as React.CSSProperties}>
    <header className="msrace-head"><PageHeader title={spec.title} tickerSrc={spec.tickerSrc} tickerFit="contain" tickerBottomGap={0} left={<BackDot onClick={back}/>} right={<InfoDot title={spec.infoTitle} content={spec.infoText}/>}/></header>
    {result.finished?<main className="msrace-result msrace-card">
      <small>{spec.title} · RÉSULTAT FINAL</small>
      <h2>{result.draw?"ÉGALITÉ":result.winnerTeams.length?"🏆 "+result.winnerTeams[0]?.name:"🏆 VAINQUEUR"}</h2><div className="msrace-winners">{result.winners.map(id=>{const p=players.find(x=>x.id===id)!;return <div key={id}>{avatar(p,65)}<b>{p.name}</b></div>;})}</div>
      {teamBoard}{toolbar}{result.teamStandings.length>0&&<small>CLASSEMENT INDIVIDUEL</small>}<section className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}<small>MOY. {r.avg3.toFixed(1)} · {r.darts} DARTS</small></span><strong>{r.score} <small>{unit}</small></strong></button>)}</section>
      <div className="msrace-tools"><button onClick={back}>CONFIGURATION</button><button onClick={replay} disabled={preview||saveStatus!=="saved"}>REJOUER</button><button onClick={()=>setTab("darts_mode_summary",{rec:preview?(params?.rec||params?.record):latestRecord.current,mode:"jdc",from:"game_end"})} disabled={preview?!(params?.rec||params?.record):saveStatus!=="saved"}>RÉSULTATS</button><button onClick={history} disabled={!preview&&saveStatus!=="saved"}>HISTORIQUE</button></div>
    </main>:<main className="race-premium-layout">
      <section className="race-premium-side">
        <RacePremiumHero player={active} accent={accent} score={activeStats.score} unit="PTS JDC" objective={state.currentThrow.length===3?"✓":nextTarget.label} detail={phaseInfo.title+" · "+phaseInfo.range} meta={"VOLÉE "+(activeStats.visits+1)+"/"+JDC_TOTAL_VISITS} status={formatLabel+(active.teamId?" · ÉQUIPE "+active.teamId:"")+" · PHASE "+visitGoal.phase+"/3"} ticker={spec.tickerSrc} progress={activeStats.visits/JDC_TOTAL_VISITS*100} onObjective={()=>open("rules")}/>
        {teamBoard}
        <RacePremiumRoster players={players} active={result.playerIdx} accent={accent} values={players.map((p,i)=>({score:result.stats[i]!.score,detail:[p.teamId?"ÉQ. "+p.teamId:"",p.isBot?"BOT IA":"",result.stats[i]!.visits+"/19"].filter(Boolean).join(" · ")}))} onSelect={i=>{setSelected(i);setPanel("stats");}}/>
        {toolbar}
        {phaseBoard}
        <RacePremiumMetrics onOpen={()=>open("stats")} values={[{label:"MOY. JDC",value:activeStats.visits?(activeStats.score/activeStats.visits).toFixed(1):"—"},{label:"BEST JDC",value:activeStats.bestVisit},{label:"SHANGHAI",value:activeStats.jdcShanghaiCount}]}/>
      </section>
      <section className="msrace-card race-premium-input">
        <div className="msrace-topline"><b>VOLÉE EN COURS · PHASE {visitGoal.phase}</b><small>{timerSec>0&&!botTurn&&!preview&&<span role="status" className={remaining===0?"msrace-timer expired":"msrace-timer"}>{remaining===0?"TEMPS ÉCOULÉ":remaining+" s"} · </span>}{state.currentThrow.length}/3</small></div>
        <div className="race-premium-visit"><div className="race-premium-visit-total"><strong>{currentTotal}</strong><small>PTS JDC</small></div><div className="msrace-darts">{visitGoal.targets.map((target,i)=><div key={i} className={i===state.currentThrow.length?"jdc-next-dart":""} style={state.currentThrow[i]?mssHitStyle(state.currentThrow[i]):undefined}><small title={"Cible "+target.label}>{target.label}</small><b>{dartLabel(state.currentThrow[i])}</b></div>)}</div></div>
        {last&&<div className="msrace-topline"><small>DERNIÈRE · {players.find(p=>p.id===last.playerId)?.name}</small><small>{last.darts.map(dartLabel).join(" · ")} = {last.score}</small></div>}
        {!botTurn&&!preview&&<div className="msrace-tools msrace-method"><button aria-pressed={method==="keypad"} disabled={!!totalText} onClick={()=>setMethod("keypad")}>KEYPAD</button><button aria-pressed={method==="dartboard"} disabled={!!totalText} onClick={()=>setMethod("dartboard")}>CIBLE</button>{mode!=="jdc"&&<button disabled={state.currentThrow.length>0} aria-pressed={method==="score"} onClick={()=>setMethod("score")}>SCORE</button>}</div>}
        {preview?<div className="msrace-bot"><b>APERÇU · LECTURE SEULE</b><button onClick={history}>RETOUR HISTORIQUE</button></div>:botTurn?<div className="msrace-bot">{avatar(active,76)}<b>{active.name} joue…</b></div>:method==="score"?<div className="msrace-total"><div className="msrace-total-value">{totalText||"0"}</div><div className="msrace-total-grid">{[1,2,3,4,5,6,7,8,9,"C",0,"⌫"].map(k=><button key={k} onClick={()=>{setTotalError("");setTotalText(t=>k==="C"?"":k==="⌫"?t.slice(0,-1):(t+String(k)).replace(/^0+(?=\d)/,"").slice(0,3));}}>{k}</button>)}</div><button onClick={submitTotal} disabled={!totalText}>VALIDER</button>{totalError&&<small role="alert">{totalError}</small>}</div>:<ScoreInputHub key={active.id} preferredMethod={method} voiceControl={{supported:false}} currentThrow={state.currentThrow} multiplier={state.multiplier} onSimple={()=>setMultiplier(1)} onDouble={()=>setMultiplier(2)} onTriple={()=>setMultiplier(3)} onNumber={n=>changeDart({v:n,mult:n===0?1:state.multiplier})} onBull={()=>changeDart({v:25,mult:state.multiplier===2?2:1})} onDirectDart={changeDart} onSetVisitDarts={d=>{if(d.length<=3&&d.every(validDart))setState(s=>({...s,currentThrow:d,multiplier:1}));}} onCancel={()=>setState(s=>({...s,currentThrow:[],multiplier:1}))} onBackspace={undo} onValidate={validate} validateDisabled={state.currentThrow.length!==3} validateLabel="VALIDER" keypadSplitBull allowVisitScore={false} hidePreview hideTotal fitToParent fitMinScale={.35} compact/>}
        {!preview&&<button className="msrace-undo" disabled={!state.currentThrow.length&&!state.visits.some(v=>!players.find(p=>p.id===v.playerId)?.isBot)} onClick={undo}>↶ ANNULER DERNIÈRE SAISIE</button>}
      </section>
    </main>}
    <footer className="msrace-save" role="status">{preview?"Aucune modification":saveStatus==="saved"?"✓ Enregistré":saveStatus==="saving"?"Enregistrement…":<><span>Enregistrement impossible.</span> <button onClick={()=>setRetry(x=>x+1)}>Réessayer</button></>}</footer>
    {panel&&<RacePremiumDialog title={{stats:"STATISTIQUES",ranking:"CLASSEMENT",log:"JOURNAL DES VOLÉES",table:"TABLEAU DES 19 VOLÉES",players:"PARTICIPANTS",rules:"RÈGLES ET OBJECTIFS"}[panel]} ticker={spec.tickerSrc} accent={accent} onClose={()=>setPanel(null)} dock={toolbar}>
      {panel==="rules"?<div className="msrace-card jdc-rules"><b>JDC · {formatLabel}</b><p>{JDC_RULES_TEXT}</p>{JDC_PHASES.map(p=><div key={p.phase}><b>Phase {p.phase} · {p.title} {p.range}</b><small>{p.visits} volées</small></div>)}<small>57 fléchettes par joueur · {JDC_MAX_SCORE} points maximum individuel</small></div>:panel==="table"?<div className="race-premium-table-wrap"><table className="race-premium-table jdc-table"><thead><tr><th>VOLÉE / CIBLES</th>{players.map(p=><th key={p.id}>{avatar(p,30)}<small>{p.name}</small>{p.teamId&&<small>ÉQ. {p.teamId}</small>}</th>)}</tr></thead><tbody>{jdcTableRows(players,state.visits).map(row=><React.Fragment key={row.index}>{[0,6,13].includes(row.index)&&<tr className="jdc-phase-divider"><th colSpan={players.length+1}>PHASE {row.phase} · {JDC_PHASES[row.phase-1]!.title}</th></tr>}<tr><td>{row.index+1}<small>{row.label}</small></td>{row.cells.map((cell,i)=><td key={players[i]!.id} className={cell?.shanghai?"success":""}>{cell?cell.score:"—"}{cell&&<small>{cell.visit.darts.map(dartLabel).join(" · ")}{cell.shanghai?" ★":""}</small>}</td>)}</tr></React.Fragment>)}<tr className="jdc-phase-divider"><th>TOTAL JDC</th>{result.stats.map(s=><th key={s.id}>{s.score}</th>)}</tr></tbody></table></div>:panel==="players"?<>{teamBoard}<div className="msrace-rank">{players.map((p,i)=><button key={p.id} onClick={()=>{setSelected(i);setPanel("stats");}}>{avatar(p,44)}<span>{p.name}<small>{p.teamId?"ÉQUIPE "+p.teamId+" · ":""}{p.isBot?"BOT IA":"JOUEUR"} · {result.stats[i]!.visits}/19 VOLÉES</small></span><strong>{result.stats[i]!.score}</strong></button>)}</div></>:panel==="ranking"?<>{teamBoard}{result.teamStandings.length>0&&<small>CLASSEMENT INDIVIDUEL</small>}<div className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}</span><strong>{r.score}</strong></button>)}</div></>:panel==="log"?<div className="msrace-log">{state.visits.length?state.visits.slice().reverse().map((v,i)=><div key={i}><small>V{v.visitIndex+1} · P{jdcVisitTargets(v.visitIndex).phase} · {players.find(p=>p.id===v.playerId)?.name}</small><b>{v.scoreOnly?"SCORE SAISI":v.darts.map(dartLabel).join(" · ")}</b><strong>{v.score}{mode==="game_170"&&v.score===170?" ✓":""}</strong></div>):<p>Aucune volée validée.</p>}</div>:<>
        <div className="msrace-tools">{players.map((p,i)=><button key={p.id} aria-pressed={i===selected} onClick={()=>setSelected(i)}>{p.name}</button>)}</div>
        <div className="msrace-active">{avatar(person,52)}<b>{person.name}</b><strong>{stats.score}</strong></div>
        <div className="msrace-kpis detailed">{[["TOTAL JDC",stats.score],["MOY. JDC",stats.visits?(stats.score/stats.visits).toFixed(1):"—"],["POINTS BRUTS",stats.points],["VOLÉES",stats.visits],["FLÉCHETTES",stats.darts],["MOY. 3D",stats.visits?(stats.points/stats.visits).toFixed(1):"—"],["BEST",stats.bestVisit],...(mode==="jdc"?[["PHASE 1",stats.jdcPhaseScores[0]],["PHASE 2",stats.jdcPhaseScores[1]],["PHASE 3",stats.jdcPhaseScores[2]],["SHANGHAI",stats.jdcShanghaiCount],["DOUBLES CIBLÉS",stats.jdcDoubleHits],["BULL CIBLÉ",stats.jdcBullHits],["CIBLES TOUCHÉES",stats.jdcHits]]:[["170 EXACT",stats.successes],["VOLÉES SCORE SEUL",stats.scoreOnlyVisits]]),["SIMPLES",stats.scoreOnlyVisits?"—":stats.singles],["DOUBLES",stats.scoreOnlyVisits?"—":stats.doubles],["TRIPLES",stats.scoreOnlyVisits?"—":stats.triples],["BULL25",stats.scoreOnlyVisits?"—":stats.bulls],["BULL50",stats.scoreOnlyVisits?"—":stats.dbulls],["MISS",stats.scoreOnlyVisits?"—":stats.misses],...stats.positions.map((p,i)=>["MOY. D"+(i+1),stats.visits&&!stats.scoreOnlyVisits?(p/stats.visits).toFixed(1):"—"])].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
      </>}
    </RacePremiumDialog>}
  </div>;
}

export default function JdcPlay(props:any){return <JdcPlayBody {...props} mode="jdc"/>;}
