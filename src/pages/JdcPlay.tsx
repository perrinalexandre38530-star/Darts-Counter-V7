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
import { jdcVisitScore, jdcObjectiveForDart, jdcFormatValid, jdcTeamsValid, JDC_MAX_SCORE } from "../lib/scoreRace/jdc";
import "./ScoreRacePlay.css";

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
  const [panel,setPanel] = React.useState<null|"stats"|"log"|"ranking">(null);
  const [selected,setSelected] = React.useState(0);
  const [saveStatus,setSaveStatus] = React.useState<"saving"|"saved"|"error">("saving");
  const [retry,setRetry] = React.useState(0);
  const lastClock = React.useRef(setup.updatedAt);
  const saveVersion = React.useRef(0);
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
  const maxProgress=mode==="jdc"?JDC_MAX_SCORE:mode==="game_170"?rules.rounds:rules.objective||Math.max(1,...result.stats.map(s=>s.score));
  const targetStart=activeStats.visits*3;
  const teamBoard=result.teamStandings.length>0?<div className="msrace-tools">{result.teamStandings.map(t=><div key={t.id} style={{flex:1,textAlign:"center",fontWeight:900,color:t.id==="A"?"#f6c256":"#54dfff"}}>{t.name} · {t.score}</div>)}</div>:null;
  const toolbar=<div className="msrace-tools"><button onClick={()=>{setSelected(result.playerIdx);setPanel("stats");}}>▥ STATS</button><button onClick={()=>setPanel("ranking")}>♛ CLASSEMENT</button><button onClick={()=>setPanel("log")}>≡ VOLÉES</button></div>;
  return <div className={"msrace-root"+(mode==="jdc"?" msrace-jdc":"")} style={{"--race-accent":accent} as React.CSSProperties}>
    <header className="msrace-head"><PageHeader title={spec.title} tickerSrc={spec.tickerSrc} tickerFit="contain" tickerBottomGap={0} left={<BackDot onClick={back}/>} right={<InfoDot title={spec.infoTitle} content={spec.infoText}/>}/></header>
    {result.finished?<main className="msrace-result msrace-card">
      <small>{spec.title} · RÉSULTAT FINAL</small>
      <h2>{result.draw?"ÉGALITÉ":result.winnerTeams.length?"🏆 "+result.winnerTeams[0]?.name:"🏆 VAINQUEUR"}</h2><div className="msrace-winners">{result.winners.map(id=>{const p=players.find(x=>x.id===id)!;return <div key={id}>{avatar(p,65)}<b>{p.name}</b></div>;})}</div>
      {teamBoard}{toolbar}<section className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}<small>MOY. {r.avg3.toFixed(1)} · {r.darts} DARTS</small></span><strong>{r.score} <small>{unit}</small></strong></button>)}</section>
      <div className="msrace-tools"><button onClick={back}>CONFIGURATION</button><button onClick={replay} disabled={preview||saveStatus!=="saved"}>REJOUER</button><button onClick={history} disabled={saveStatus!=="saved"}>HISTORIQUE</button></div>
    </main>:<main className="msrace-layout">
      <section className="msrace-card msrace-scoreboard">
        <div className="msrace-topline"><b>ROUND {result.roundIdx+1}/{rules.rounds}</b><small>{result.prolongation?"MORT SUBITE":matchTimerSec?`MATCH ${Math.floor(matchRemaining/60)}:${String(matchRemaining%60).padStart(2,"0")}`:mode==="jdc"?String(raw.format).toUpperCase():quick?"PARTIE RAPIDE":"ARCADE"}</small></div>
        <div className="msrace-active">{avatar(active,56)}<span><small>{botTurn?"BOT IA":"JOUEUR ACTIF"}</small><b>{active.name}</b></span><strong>{activeStats.score}<small>{unit}</small></strong></div>
        <div className="msrace-progress" aria-label="Progression"><i style={{width:Math.min(100,activeStats.score/maxProgress*100)+"%"}}/></div>
        <div className="msrace-topline"><small>{mode==="jdc"?"PHASE "+jdcObjectiveForDart(targetStart).phase:mode==="game_170"?"170 EXACT = 1":rules.objective?"OBJECTIF "+rules.objective:"SCORE LIBRE"}</small><small>{mode==="jdc"||mode==="game_170"?activeStats.visits+"/"+rules.rounds+" VOLÉES":rules.objective?Math.max(0,rules.objective-activeStats.score)+" RESTANTS":""}</small></div>
        {teamBoard}<div className="msrace-roster">{players.map((p,i)=><button type="button" className={i===result.playerIdx?"active":""} key={p.id} onClick={()=>{setSelected(i);setPanel("stats");}}>{avatar(p,33)}<span>{p.name}{mode==="jdc"&&p.teamId&&<small>ÉQ. {p.teamId}</small>}{p.isBot&&<small>BOT</small>}</span><b>{result.stats[i]!.score}</b></button>)}</div>
        {toolbar}
      </section>
      <section className="msrace-card msrace-center">
        <div className="msrace-topline"><b>VOLÉE EN COURS</b><small>{timerSec>0&&!botTurn&&!preview&&<span role="status" className={remaining===0?"msrace-timer expired":"msrace-timer"}>{remaining===0?"TEMPS ÉCOULÉ":remaining+" s"} · </span>}{state.currentThrow.length}/3</small></div>
        <div className="msrace-current"><strong>{currentTotal}</strong><small>{mode==="game_170"?(currentTotal===170?"170 RÉUSSI":currentTotal>170?"OBJECTIF DÉPASSÉ":"170 EXACT"):"POINTS"}</small></div>
        <div className="msrace-darts">{[0,1,2].map(i=><div key={i} style={state.currentThrow[i]?mssHitStyle(state.currentThrow[i]):undefined}><small>{mode==="jdc"?"CIBLE "+jdcObjectiveForDart(targetStart+i).label:"D"+(i+1)}</small><b>{dartLabel(state.currentThrow[i])}</b></div>)}</div>
        <div className="msrace-kpis"><div><small>MEILLEURE VOLÉE</small><b>{activeStats.bestVisit}</b></div><div><small>MOY. 3D</small><b>{activeStats.visits?(activeStats.points/activeStats.visits).toFixed(1):"—"}</b></div><div><small>{mode==="jdc"?"SHANGHAI":mode==="game_170"?"TAUX 170":"POINTS CUMULÉS"}</small><b>{mode==="jdc"?activeStats.jdcShanghaiCount:mode==="game_170"?(activeStats.visits?Math.round(activeStats.successes/activeStats.visits*100)+"%":"—"):activeStats.points}</b></div></div>
        <div className="msrace-last">{last?<><small>DERNIÈRE VOLÉE · {players.find(p=>p.id===last.playerId)?.name}</small><b>{last.scoreOnly?"SCORE SAISI":last.darts.map(dartLabel).join(" · ")} = {last.score}</b></>:<small>Première volée</small>}</div>
      </section>
      <section className="msrace-card msrace-input">
        {!botTurn&&!preview&&<div className="msrace-tools msrace-method"><button aria-pressed={method==="keypad"} disabled={!!totalText} onClick={()=>setMethod("keypad")}>KEYPAD</button><button aria-pressed={method==="dartboard"} disabled={!!totalText} onClick={()=>setMethod("dartboard")}>CIBLE</button>{mode!=="jdc"&&<button disabled={state.currentThrow.length>0} aria-pressed={method==="score"} onClick={()=>setMethod("score")}>SCORE</button>}</div>}
        {preview?<div className="msrace-bot"><b>APERÇU · LECTURE SEULE</b><button onClick={history}>RETOUR HISTORIQUE</button></div>:botTurn?<div className="msrace-bot">{avatar(active,76)}<b>{active.name} joue…</b></div>:method==="score"?<div className="msrace-total"><div className="msrace-total-value">{totalText||"0"}</div><div className="msrace-total-grid">{[1,2,3,4,5,6,7,8,9,"C",0,"⌫"].map(k=><button key={k} onClick={()=>{setTotalError("");setTotalText(t=>k==="C"?"":k==="⌫"?t.slice(0,-1):(t+String(k)).replace(/^0+(?=\d)/,"").slice(0,3));}}>{k}</button>)}</div><button onClick={submitTotal} disabled={!totalText}>VALIDER</button>{totalError&&<small role="alert">{totalError}</small>}</div>:<ScoreInputHub key={active.id} preferredMethod={method} voiceControl={{supported:false}} currentThrow={state.currentThrow} multiplier={state.multiplier} onSimple={()=>setMultiplier(1)} onDouble={()=>setMultiplier(2)} onTriple={()=>setMultiplier(3)} onNumber={n=>changeDart({v:n,mult:n===0?1:state.multiplier})} onBull={()=>changeDart({v:25,mult:state.multiplier===2?2:1})} onDirectDart={changeDart} onSetVisitDarts={d=>{if(d.length<=3&&d.every(validDart))setState(s=>({...s,currentThrow:d,multiplier:1}));}} onCancel={()=>setState(s=>({...s,currentThrow:[],multiplier:1}))} onBackspace={undo} onValidate={validate} validateDisabled={state.currentThrow.length!==3} validateLabel="VALIDER" keypadSplitBull allowVisitScore={false} hidePreview hideTotal fitToParent fitMinScale={.35} compact/>}
        {!preview&&<button className="msrace-undo" disabled={!state.currentThrow.length&&!state.visits.some(v=>!players.find(p=>p.id===v.playerId)?.isBot)} onClick={undo}>↶ ANNULER DERNIÈRE SAISIE</button>}
      </section>
    </main>}
    <footer className="msrace-save" role="status">{preview?"Aucune modification":saveStatus==="saved"?"✓ Enregistré":saveStatus==="saving"?"Enregistrement…":<><span>Enregistrement impossible.</span> <button onClick={()=>setRetry(x=>x+1)}>Réessayer</button></>}</footer>
    {panel&&<div className="msrace-overlay" onClick={()=>setPanel(null)}><section className="msrace-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="msrace-topline"><b>{panel==="stats"?"STATISTIQUES":panel==="ranking"?"CLASSEMENT":"JOURNAL DES VOLÉES"}</b><button aria-label="Fermer" onClick={()=>setPanel(null)}>×</button></div>
      {panel==="ranking"?<>{teamBoard}<div className="msrace-rank">{result.ranking.map(r=><button key={r.id} onClick={()=>{setSelected(r.index);setPanel("stats");}}><b>#{r.rank}</b>{avatar(players[r.index]!)}<span>{players[r.index]!.name}</span><strong>{r.score}</strong></button>)}</div></>:panel==="log"?<div className="msrace-log">{state.visits.length?state.visits.slice().reverse().map((v,i)=><div key={i}><small>R{v.roundIndex+1} · {players.find(p=>p.id===v.playerId)?.name}</small><b>{v.scoreOnly?"SCORE SAISI":v.darts.map(dartLabel).join(" · ")}</b><strong>{v.score}{mode==="game_170"&&v.score===170?" ✓":""}</strong></div>):<p>Aucune volée validée.</p>}</div>:<>
        <div className="msrace-tools">{players.map((p,i)=><button key={p.id} aria-pressed={i===selected} onClick={()=>setSelected(i)}>{p.name}</button>)}</div>
        <div className="msrace-active">{avatar(person,52)}<b>{person.name}</b><strong>{stats.score}</strong></div>
        <div className="msrace-kpis detailed">{[["POINTS LANCÉS",stats.points],["VOLÉES",stats.visits],["FLÉCHETTES",stats.darts],["MOY. 3D",stats.visits?(stats.points/stats.visits).toFixed(1):"—"],["BEST",stats.bestVisit],...(mode==="jdc"?[["PHASE 1",stats.jdcPhaseScores[0]],["PHASE 2",stats.jdcPhaseScores[1]],["PHASE 3",stats.jdcPhaseScores[2]],["SHANGHAI",stats.jdcShanghaiCount],["DOUBLES CIBLÉS",stats.jdcDoubleHits],["BULL CIBLÉ",stats.jdcBullHits],["CIBLES TOUCHÉES",stats.jdcHits]]:[["170 EXACT",stats.successes],["VOLÉES SCORE SEUL",stats.scoreOnlyVisits]]),["SIMPLES",stats.scoreOnlyVisits?"—":stats.singles],["DOUBLES",stats.scoreOnlyVisits?"—":stats.doubles],["TRIPLES",stats.scoreOnlyVisits?"—":stats.triples],["BULL25",stats.scoreOnlyVisits?"—":stats.bulls],["BULL50",stats.scoreOnlyVisits?"—":stats.dbulls],["MISS",stats.scoreOnlyVisits?"—":stats.misses],...stats.positions.map((p,i)=>["MOY. D"+(i+1),stats.visits&&!stats.scoreOnlyVisits?(p/stats.visits).toFixed(1):"—"])].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
      </>}
    </section></div>}
  </div>;
}

export default function JdcPlay(props:any){return <JdcPlayBody {...props} mode="jdc"/>;}
