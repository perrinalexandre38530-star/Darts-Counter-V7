// @ts-nocheck
// ============================================
// src/pages/TournamentMatchPlay.tsx
// TOURNOIS — MATCH PLAY (ROUTEUR ROBUSTE)
// ✅ Recharge tournoi + matchs depuis storeLocal (cache async)
// ✅ Évite écran noir (loading/fallbacks + refresh event)
// ✅ Lance une vraie partie pour un match de tournoi (X01 / CRICKET / KILLER / CHALLENGE / NEW4)
// ✅ NEW: PÉTANQUE (score manuel) — saisie score 0..13 + validation (13 obligatoire)
// ✅ Auto-submit résultat => tournament engine + persistence locale
// ✅ Bloque BYE/TBD (ne lance pas un "match fantôme")
// - Horloge / autres modes : fallback propre (pas d'écran noir)
// ============================================

import { normalizeSetTieBreak } from "../lib/x01v3/x01RuleConfig";
import { effectiveMatchRules, roundRuleFor } from "../lib/tournaments/adminStructure";
import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";

import type { Tournament, TournamentMatch } from "../lib/tournaments/types";
import { submitResult } from "../lib/tournaments/engine";
import {
  getTournamentLocal,
  listMatchesForTournamentLocal,
  upsertTournamentLocal,
  upsertMatchesForTournamentLocal,
  TOURNAMENTS_UPDATED_EVENT,
} from "../lib/tournaments/storeLocal";

import { History } from "../lib/history";

// ✅ Jeux existants
import X01PlayV3 from "./X01PlayV3";
import CricketPlay from "./CricketPlay";
import KillerPlay from "./KillerPlay";
import ChallengePlay from "./ChallengePlay";
import { challengeExerciseConfigFromRules, challengeExerciseType, challengeOnlineTargetLabel } from "../lib/challengeExercises";
import FiftyOneByFivePlay from "./FiftyOneByFivePlay";
import LooperPlay from "./LooperPlay";
import CallThreePlay from "./CallThreePlay";
import SteeplechasePlay from "./SteeplechasePlay";
import TournamentScoreRacePlay from "./TournamentScoreRacePlay";
import {isScoreRaceCompetition,scoreRaceCompetitionConfig,scoreRaceFixturePlayers,scoreRaceFixtureResult} from "../lib/tournaments/scoreRaceCompetition";

// ✅ Baby-Foot store (pour lancer un vrai match depuis un match de tournoi)
import {
  resetBabyFoot,
  setMode as setBabyFootMode,
  setTeams as setBabyFootTeams,
  setTeamsProfiles as setBabyFootTeamsProfiles,
  setTarget as setBabyFootTarget,
  setAdvancedOptions as setBabyFootAdvanced,
  startMatch as startBabyFootMatch,
} from "../lib/babyfootStore";

const LS_ONLINE_MATCHES_KEY = "dc_online_matches_v1";

function bfTourKey(tournamentId: any, matchId: any) {
  return `bf_tour_result_${String(tournamentId || "")}_${String(matchId || "")}`;
}

// ⚠️ mêmes valeurs que TournamentView.tsx (si tu les utilises côté engine)
const BYE = "__BYE__";
const TBD = "__TBD__";

function isByeId(x: any) {
  return String(x || "") === BYE;
}
function isTbdId(x: any) {
  return String(x || "") === TBD;
}

function nameOf(t: Tournament, pid: string) {
  const p = (t?.players || []).find((x: any) => String(x?.id) === String(pid));
  return p?.name || "Joueur";
}

function avatarOf(t: Tournament, pid: string) {
  const p = (t?.players || []).find((x: any) => String(x?.id) === String(pid));
  return p?.avatarDataUrl ?? p?.avatar ?? p?.avatarUrl ?? null;
}

function tournamentParticipant(t: Tournament, pid: string) {
  const row: any = (t?.players || []).find((x: any) => String(x?.id) === String(pid)) || {};
  return {
    ...row,
    id: String(pid),
    name: row?.name || nameOf(t, pid),
    avatarDataUrl: row?.avatarDataUrl ?? row?.avatar ?? row?.avatarUrl ?? null,
    isBot: Boolean(row?.isBot || row?.bot || row?.source === "bot"),
  };
}

function seriesWinsFromBestOf(bestOf: any): 1 | 2 | 3 {
  const bo = Math.max(1, Math.floor(Number(bestOf) || 1));
  if (bo >= 5) return 3;
  if (bo >= 3) return 2;
  return 1;
}

function extractWinnerId(m: any) {
  return (
    m?.winnerId ||
    m?.payload?.winnerId ||
    m?.summary?.winnerId ||
    m?.payload?.summary?.winnerId ||
    null
  );
}

function ensureTournamentLikeMatchId(m: any) {
  const now = Date.now();
  return m?.id || m?.matchId || `tmatch-${now}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Sauvegarde "best effort" dans History IDB + miroir LS (StatsOnline) sans toucher au state App.
 * (On évite pushHistory() car ça navigue vers StatsHub et casse le flow tournoi)
 */
function saveMatchToHistoryIDB(args: {
  tournament: Tournament;
  matchPayload: any;
  profiles: any[];
}) {
  const { tournament, matchPayload, profiles } = args;

  const now = Date.now();
  const id = ensureTournamentLikeMatchId(matchPayload);

  const rawPlayers = matchPayload?.players ?? matchPayload?.payload?.players ?? [];

  const players = (rawPlayers || []).map((p: any) => {
    const prof = (profiles || []).find((pr: any) => pr.id === p?.id);
    return {
      id: p?.id,
      name: p?.name ?? prof?.name ?? "",
      avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
    };
  });

  const summary = matchPayload?.summary ?? matchPayload?.payload?.summary ?? null;

  const saved: any = {
    id,
    kind: matchPayload?.kind || tournament?.game?.mode || "match",
    status: "finished",
    players,
    winnerId: extractWinnerId(matchPayload),
    createdAt: matchPayload?.createdAt || now,
    updatedAt: now,
    summary,
    payload: { ...(matchPayload || {}), players },
  };

  try {
    (History as any)?.upsert?.(saved);
  } catch {}

  // miroir LS (StatsOnline) — best effort
  try {
    const raw = localStorage.getItem(LS_ONLINE_MATCHES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.unshift({
      id: saved.id,
      mode: saved.kind,
      createdAt: saved.createdAt,
      finishedAt: saved.updatedAt,
      players: saved.players,
      winnerId: saved.winnerId,
      summary: saved.summary ?? null,
      stats: saved.payload?.stats ?? null,
    });
    localStorage.setItem(LS_ONLINE_MATCHES_KEY, JSON.stringify(list.slice(0, 200)));
  } catch {}

  return saved;
}

function detectMode(tour: any) {
  const raw =
    tour?.game?.mode ||
    tour?.mode ||
    tour?.gameKey ||
    tour?.type ||
    tour?.format?.game ||
    tour?.config?.mode ||
    "";
  const normalized = String(raw || "").toLowerCase().trim();
  if (["51 by 5", "51_by_5", "51by5", "fifty-one-by-five"].includes(normalized)) return "fifty_one_by_five";
  if (["call three", "callthree", "call-three"].includes(normalized)) return "call_three";
  if (["steeple chase", "steeple-chase"].includes(normalized)) return "steeplechase";
  return normalized;
}

function clampInt(n: any, min: number, max: number) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function safeNum(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function firstFiniteNumber(...vals: any[]) {
  for (const v of vals) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function readScoreMap(map: any, aId: string, bId: string) {
  if (!map || typeof map !== "object") return null;
  const a = firstFiniteNumber(map?.[aId], map?.[String(aId)]);
  const b = firstFiniteNumber(map?.[bId], map?.[String(bId)]);
  if (a == null || b == null) return null;
  return { a: Math.max(0, Math.floor(a)), b: Math.max(0, Math.floor(b)) };
}

function readPlayersScore(players: any[], aId: string, bId: string, key: string) {
  if (!Array.isArray(players) || !players.length) return null;
  const pa = players.find((p: any) => String(p?.id || "") === String(aId));
  const pb = players.find((p: any) => String(p?.id || "") === String(bId));
  const a = firstFiniteNumber(pa?.[key]);
  const b = firstFiniteNumber(pb?.[key]);
  if (a == null || b == null) return null;
  return { a: Math.max(0, Math.floor(a)), b: Math.max(0, Math.floor(b)) };
}

function extractTournamentScore(source: any, aId: string, bId: string) {
  if (!source) return null;

  const directA = firstFiniteNumber(source?.scoreA, source?.aScore, source?.result?.a, source?.score?.a);
  const directB = firstFiniteNumber(source?.scoreB, source?.bScore, source?.result?.b, source?.score?.b);
  if (directA != null && directB != null) {
    return { a: Math.max(0, Math.floor(directA)), b: Math.max(0, Math.floor(directB)), kind: "score" };
  }

  const sets =
    readScoreMap(source?.setsWon, aId, bId) ||
    readScoreMap(source?.summary?.setsWon, aId, bId) ||
    readScoreMap(source?.payload?.setsWon, aId, bId) ||
    readScoreMap(source?.payload?.summary?.setsWon, aId, bId) ||
    readScoreMap(source?.payload?.state?.setsWon, aId, bId) ||
    readPlayersScore(source?.players, aId, bId, "setsWon") ||
    readPlayersScore(source?.payload?.players, aId, bId, "setsWon");
  if (sets) return { ...sets, kind: "sets" };

  const legs =
    readScoreMap(source?.legWins, aId, bId) ||
    readScoreMap(source?.legsWon, aId, bId) ||
    readScoreMap(source?.summary?.legWins, aId, bId) ||
    readScoreMap(source?.summary?.legsWon, aId, bId) ||
    readScoreMap(source?.payload?.legWins, aId, bId) ||
    readScoreMap(source?.payload?.legsWon, aId, bId) ||
    readScoreMap(source?.payload?.summary?.legWins, aId, bId) ||
    readScoreMap(source?.payload?.summary?.legsWon, aId, bId) ||
    readScoreMap(source?.payload?.state?.legWins, aId, bId) ||
    readScoreMap(source?.payload?.state?.legsWon, aId, bId) ||
    readPlayersScore(source?.players, aId, bId, "legsWon") ||
    readPlayersScore(source?.payload?.players, aId, bId, "legsWon");
  if (legs) return { ...legs, kind: "legs" };

  if (source?.summary) {
    const nested = extractTournamentScore(source.summary, aId, bId);
    if (nested) return nested;
  }
  if (source?.payload) {
    const nested = extractTournamentScore(source.payload, aId, bId);
    if (nested) return nested;
  }
  return null;
}

function challengeObjectivesFromRules(rules:any): string[] {
  const mode=String(rules?.objectiveMode||"fixed");
  if(mode==="range"){
    const from=Math.max(1,Math.min(20,Number(rules?.objectiveRange?.from)||1));
    const to=Math.max(1,Math.min(20,Number(rules?.objectiveRange?.to)||20));
    const a=Math.min(from,to),b=Math.max(from,to);
    return Array.from({length:b-a+1},(_,i)=>String(a+i));
  }
  const normalize=(value:any)=>{const v=String(value||'');return v==='bull25'||v==='bull50'?'bull':v;};
  const arr=Array.isArray(rules?.objectiveTargets)?rules.objectiveTargets.map(normalize).filter(Boolean):[];
  const unique=Array.from(new Set(arr));
  return unique.length?unique:[normalize(rules?.target||"20")];
}
function resolveChallengeObjective(rules:any, tm:any): string {
  const pool=challengeObjectivesFromRules(rules);
  if(!pool.length) return String(rules?.target||"20");
  const assignment=String(rules?.objectiveAssignment||"same_for_all");
  const cadence=String(rules?.objectiveCadence||"match");
  const cadenceIndex=cadence==="competition"?0:cadence==="round"?Math.max(0,Number(tm?.roundIndex||0)):Math.max(0,Number(tm?.roundIndex||0)+Number(tm?.orderIndex||0));
  if(assignment==="rotate") return pool[cadenceIndex%pool.length];
  if(assignment==="random"){
    const seedBase=cadence==="competition"?String(tm?.tournamentId||"competition"):cadence==="round"?String(tm?.roundIndex||0):String(tm?.id||"");
    const seed=seedBase.split("").reduce((a:number,c:string)=>a+c.charCodeAt(0),0);
    return pool[Math.abs(seed)%pool.length];
  }
  return pool[0];
}

/** Mode de tournoi au temps : une volée de trois fléchettes est saisie par le marqueur.
 * Les scores et l'horloge sont propres à ce match et n'affectent pas les règles X01 classiques.
 * Une égalité nécessite un départage manuel au Bull, jamais une victoire arbitraire.
 */
function TimedTournamentX01({title,playerA,playerB,durationSeconds,bestOf,unit,onExit,onComplete}:{
  title:string;playerA:string;playerB:string;durationSeconds:number;bestOf:number;unit:"leg"|"set";
  onExit:()=>void;onComplete:(winner:"a"|"b",scoreA:number,scoreB:number,durationSeconds:number,details:any)=>void;
}) {
  const targetWins=Math.floor(Math.max(1,bestOf)/2)+1;
  const [remaining,setRemaining]=React.useState(durationSeconds);
  const [running,setRunning]=React.useState(false);
  const [expired,setExpired]=React.useState(false);
  const [turn,setTurn]=React.useState<"a"|"b">("a");
  const [input,setInput]=React.useState("0");
  const [visits,setVisits]=React.useState<Array<{side:"a"|"b";points:number}>>([]);
  const [rounds,setRounds]=React.useState<Array<{winner:"a"|"b";scoreA:number;scoreB:number;tieBreak:boolean}>>([]);
  const [submitted,setSubmitted]=React.useState(false);
  const [error,setError]=React.useState("");
  const deadline=React.useRef<number|null>(null);
  React.useEffect(()=>{
    if(!running||expired) return;
    deadline.current=Date.now()+remaining*1000;
    const tick=()=>{
      const left=Math.max(0,Math.ceil(((deadline.current??Date.now())-Date.now())/1000));
      setRemaining(left);
      if(left===0){setRunning(false);setExpired(true);}
    };
    const id=window.setInterval(tick,200);
    return ()=>{window.clearInterval(id);if(deadline.current){setRemaining(v=>Math.max(0,Math.ceil((deadline.current!-Date.now())/1000)));deadline.current=null;}};
  },[running,expired]);
  const scoreA=visits.filter(v=>v.side==="a").reduce((n,v)=>n+v.points,0);
  const scoreB=visits.filter(v=>v.side==="b").reduce((n,v)=>n+v.points,0);
  const winsA=rounds.filter(r=>r.winner==="a").length;
  const winsB=rounds.filter(r=>r.winner==="b").length;
  const totalA=rounds.reduce((n,r)=>n+r.scoreA,0)+scoreA;
  const totalB=rounds.reduce((n,r)=>n+r.scoreB,0)+scoreB;
  const matchWinner=winsA>=targetWins?"a":winsB>=targetWins?"b":null;
  const roundWinner=scoreA>scoreB?"a":scoreB>scoreA?"b":null;
  const completeRound=(side:"a"|"b")=>{
    if(submitted||!expired||matchWinner)return;
    const next=[...rounds,{winner:side,scoreA,scoreB,tieBreak:scoreA===scoreB}];
    setRounds(next);setRunning(false);
    const newWins=next.filter(r=>r.winner===side).length;
    if(newWins>=targetWins){
      setSubmitted(true);
      onComplete(side,next.reduce((n,r)=>n+r.scoreA,0),next.reduce((n,r)=>n+r.scoreB,0),durationSeconds,{
        bestOf,unit,rounds:next,roundWinsA:next.filter(r=>r.winner==="a").length,roundWinsB:next.filter(r=>r.winner==="b").length,
      });
    } else {
      setRunning(false);setExpired(false);setRemaining(durationSeconds);setVisits([]);
      setTurn(next.length%2===0?"a":"b");setInput("0");setError("");
    }
  };
  const record=()=>{
    if(!running||expired||submitted)return;
    const n=Number(input);
    if(!Number.isInteger(n)||n<0||n>180){setError("Entre 0 et 180 points pour une volée de 3 fléchettes.");return;}
    setError("");setVisits(a=>[...a,{side:turn,points:n}]);setTurn(turn==="a"?"b":"a");setInput("0");
  };
  const buttonStyle:React.CSSProperties={minHeight:42,padding:"10px 16px",borderRadius:12,border:"1px solid rgba(243,201,108,.4)",color:"#fff",background:"#233146",fontWeight:800,cursor:"pointer"};
  return <main className="mss-timed-tournament" style={{minHeight:"100dvh",background:"radial-gradient(circle at 50% 0%,#253446,#080e18 70%)",color:"#f2f5fc",padding:"clamp(14px,3vw,34px)"}}>
    <div style={{maxWidth:820,margin:"auto",display:"grid",gap:18}}>
      <button style={{...buttonStyle,justifySelf:"start"}} onClick={onExit}>← Tournoi</button>
      <header style={{textAlign:"center"}}>
        <small style={{color:"#f3c96c",fontWeight:850,letterSpacing:2}}>CHRONO PAR {unit==="set"?"SET":"LEG"} · BO{bestOf}</small>
        <h2 style={{fontSize:"clamp(23px,3vw,38px)",margin:"8px 0"}}>{title}</h2>
        <p style={{color:"#bdc9db"}}>Manche {rounds.length+1} · Premier à {targetWins} {unit==="set"?"sets":"legs"} · points cumulés par volée</p>
        <div style={{display:"flex",justifyContent:"center",gap:14,fontSize:21,fontWeight:850}}><span>{playerA} : {winsA}</span><span>—</span><span>{winsB} : {playerB}</span></div>
      </header>
      <section style={{textAlign:"center",borderRadius:24,border:"1px solid #4b5c77",background:"#121d2e",padding:22}}>
        <div role="timer" aria-live={expired?"polite":"off"} style={{fontSize:"clamp(48px,8vw,80px)",fontVariantNumeric:"tabular-nums",fontWeight:950,color:remaining<=30?"#ff8b91":"#f8d57d"}}>{String(Math.floor(remaining/60)).padStart(2,"0")}:{String(remaining%60).padStart(2,"0")}</div>
        <div style={{display:"flex",justifyContent:"center",gap:10,flexWrap:"wrap"}}>
          {!expired?<button style={buttonStyle} onClick={()=>setRunning(v=>!v)}>{running?"⏸ Pause":remaining===durationSeconds?"▶ Démarrer":"▶ Reprendre"}</button>:<strong style={{color:"#ffc18d"}}>TEMPS ÉCOULÉ</strong>}
          {running?<span style={{alignSelf:"center",color:"#b7c8db"}}>Chrono en cours</span>:null}
        </div>
      </section>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12}}>
        {([{id:"a",name:playerA,score:scoreA},{id:"b",name:playerB,score:scoreB}] as const).map(p=><div key={p.id} style={{borderRadius:18,padding:18,border:`2px solid ${turn===p.id&&!expired?"#f0ca6c":"#314052"}`,background:"#162337",textAlign:"center"}}><strong style={{display:"block",overflowWrap:"anywhere"}}>{p.name}</strong><div style={{fontSize:"clamp(34px,6vw,58px)",fontWeight:950,color:"#f4d184"}}>{p.score}</div><small>POINTS DE CETTE MANCHE</small></div>)}
      </div>
      {!expired?<section style={{padding:18,border:"1px solid #33425a",background:"#111b2b",borderRadius:19,display:"grid",gap:12}}>
        <strong>Volée de {turn==="a"?playerA:playerB}</strong>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <input type="number" min="0" max="180" step="1" inputMode="numeric" value={input} onChange={e=>setInput(e.target.value)} disabled={!running} aria-label="Points de la volée" style={{flex:"1 1 140px",minWidth:0,minHeight:44,borderRadius:12,background:"#080f1c",color:"white",border:"1px solid #53627a",padding:12,fontSize:21}}/>
          <button style={{...buttonStyle,background:"#dba949",color:"#131a24"}} disabled={!running} onClick={record}>Valider la volée</button>
          <button style={buttonStyle} disabled={!visits.length||!running} onClick={()=>{const last=visits[visits.length-1];setVisits(v=>v.slice(0,-1));setTurn(last.side)}}>Annuler</button>
        </div>
        {error?<p role="alert" style={{color:"#ff9da7",margin:0}}>{error}</p>:null}
        <small style={{color:"#b7c6d6"}}>Saisie manuelle de 0 à 180 points par volée. Chaque manche possède son propre compteur.</small>
      </section>:<section style={{padding:20,border:"1px solid #6f5c35",borderRadius:18,background:"#272219",display:"grid",gap:12,textAlign:"center"}}>
        {roundWinner?<><h3 style={{margin:0}}>Manche gagnée par {roundWinner==="a"?playerA:playerB}</h3><button style={{...buttonStyle,background:"#e8c66d",color:"#171b20"}} disabled={submitted} onClick={()=>completeRound(roundWinner)}>Valider cette manche</button></>:<><h3 style={{margin:0}}>Égalité : départage au Bull</h3><p style={{margin:0,color:"#f2dcc2"}}>Un tir chacun vers le Bull. Le plus proche gagne cette manche.</p><div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"center"}}><button style={buttonStyle} disabled={submitted} onClick={()=>completeRound("a")}>{playerA}</button><button style={buttonStyle} disabled={submitted} onClick={()=>completeRound("b")}>{playerB}</button></div></>}
      </section>}
      {rounds.length>0?<small style={{textAlign:"center",color:"#b9d1c7"}}>Manches terminées : {rounds.length} · Total des points : {totalA} – {totalB}</small>:null}
      <small style={{textAlign:"center",color:"#a2b3c9"}}>Mode chrono à points : la victoire de la rencontre est enregistrée après le BO complet. Pas de match nul.</small>
    </div>
  </main>;
}

export default function TournamentMatchPlay({ store, go, params }: any) {
  const { theme } = useTheme();
  const { t } = useLang();

  const tournamentId = String(params?.tournamentId || params?.id || "");
  const matchId = String(params?.matchId || "");

  const [loading, setLoading] = React.useState(true);
  const [tour, setTour] = React.useState<Tournament | null>(null);
  const [matches, setMatches] = React.useState<TournamentMatch[]>([]);
  const [tm, setTm] = React.useState<TournamentMatch | null>(null);
  const [chosenChallengeTarget,setChosenChallengeTarget]=React.useState<string>("");

  const safeMatches = React.useMemo(() => (Array.isArray(matches) ? matches : []), [matches]);
  const matchGameRules = React.useMemo(() => {
    const common = (tour as any)?.game?.rules || {};
    const override = roundRuleFor(tour,tm);
    const settings = effectiveMatchRules(tour,tm);
    const applyByRound = (baseline:any) => {
      if (!Object.keys(override).length) return baseline;
      const fm = settings.finishMode;
      const currentX01 = baseline.x01v3 || {};
      return {
        ...baseline,
        bestOf:settings.bestOf,
        roundUnit:settings.unit,
        timeVictory:settings.timerMode === 'off' ? { enabled:false } : settings.timerMode === 'custom'
          ? { enabled:true,durationSeconds:settings.timerSeconds,unit:settings.timerUnit,scoring:settings.timerUnit==='match'?'x01_remaining':'points_total',tieBreak:'bull_shootout' }
          : baseline.timeVictory,
        ...(fm === 'simple' || fm === 'double' ? { doubleOut:fm === 'double',x01v3:{...currentX01,doubleOut:fm==='double',outMode:fm} } : {}),
      };
    };
    if (String((tm as any)?.phase || "") !== "repechage" || (tour as any)?.viewKind === "double_ko") return applyByRound(common);
    const consolation = (tour as any)?.repechage || {};
    const chronoConfig = consolation.timeVictory || {};
    const inheritedChrono = common.timeVictory || {enabled:false};
    const timeVictory = chronoConfig.mode === "custom"
      ? {enabled:true,durationSeconds:Number(chronoConfig.durationSeconds)||600,unit:chronoConfig.unit === "match" ? "match" : chronoConfig.unit === "set" ? "set" : "leg",scoring:chronoConfig.unit==="match"?"x01_remaining":"points_total",tieBreak:"bull_shootout"}
      : chronoConfig.mode === "off" ? {enabled:false} : inheritedChrono;
    const mode = String(consolation.finishMode || "inherit");
    const mainX01 = common?.x01v3 || {};
    const bestOf = Number(consolation.bestOf);
    return applyByRound({
      ...common,
      timeVictory,
      ...(Number.isFinite(bestOf) && bestOf > 0 ? {bestOf:Math.floor(bestOf)} : {}),
      ...(mode === "simple" || mode === "double" ? {
        doubleOut:mode === "double",
        x01v3:{...mainX01,doubleOut:mode === "double",outMode:mode},
      } : {}),
    });
  }, [tour, tm]);


  const refreshFromStore = React.useCallback(() => {
    if (!tournamentId) return;
    const T = (getTournamentLocal(tournamentId) as any) ?? null;
    const M = (listMatchesForTournamentLocal(tournamentId) as any) ?? [];
    const arr = Array.isArray(M) ? M : [];
    setTour(T);
    setMatches(arr);
    setTm(arr.find((x: any) => String(x?.id) === String(matchId)) ?? null);
  }, [tournamentId, matchId]);

  // 1) Load initial (sync cache)
  React.useEffect(() => {
    setLoading(true);
    refreshFromStore();
    // si cache pas encore prêt, on laisse une petite fenêtre puis on relit
    const t1 = window.setTimeout(() => {
      refreshFromStore();
      setLoading(false);
    }, 120);
    return () => window.clearTimeout(t1);
  }, [refreshFromStore]);

  // 2) Très important: storeLocal charge en async -> on écoute l'event pour recharger
  React.useEffect(() => {
    function onUpdate() {
      refreshFromStore();
      setLoading(false);
    }
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, onUpdate as any);
    return () => window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, onUpdate as any);
  }, [refreshFromStore]);

  function persist(nextTour: Tournament, nextMatches: TournamentMatch[]) {
    try {
      upsertTournamentLocal(nextTour as any);
      upsertMatchesForTournamentLocal((nextTour as any).id, nextMatches as any);
    } catch {}
    setTour(nextTour);
    setMatches(Array.isArray(nextMatches) ? nextMatches : []);
    setTm(
      (Array.isArray(nextMatches) ? nextMatches : []).find(
        (x: any) => String(x?.id) === String(matchId)
      ) ?? null
    );
  }

  async function finishAndSubmit(matchPayload: any, historyMatchIdMaybe?: string | null) {
    if (!tour || !tm) return;

    // 1) sauvegarde History (IDB) sans naviguer
    const saved = saveMatchToHistoryIDB({
      tournament: tour as any,
      matchPayload,
      profiles: store?.profiles ?? [],
    });

    const winnerId = extractWinnerId(matchPayload) || saved?.winnerId;
    const historyMatchId = historyMatchIdMaybe || saved?.id || null;

    const scoreInfo = extractTournamentScore(matchPayload, aId, bId) || extractTournamentScore(saved, aId, bId);

    // 2) submit tournoi
    if (winnerId) {
      try {
        const r = submitResult({
          tournament: tour as any,
          matches: safeMatches as any,
          matchId: (tm as any).id,
          winnerId,
          historyMatchId,
          scoreA: scoreInfo?.a ?? null,
          scoreB: scoreInfo?.b ?? null,
          legsA: scoreInfo?.kind === "legs" ? scoreInfo?.a ?? null : null,
          legsB: scoreInfo?.kind === "legs" ? scoreInfo?.b ?? null : null,
          setsA: scoreInfo?.kind === "sets" ? scoreInfo?.a ?? null : null,
          setsB: scoreInfo?.kind === "sets" ? scoreInfo?.b ?? null : null,
        });
        persist(r.tournament as any, r.matches as any);
      } catch (e) {
        console.error("[tournament_match_play] submitResult error:", e);
      }
    } else {
      console.warn("[tournament_match_play] winnerId introuvable, retour tournoi.");
    }

    // 3) retour tournoi
    go("tournament_view", { id: (tour as any).id });
  }

  const [petSa, setPetSa] = React.useState<number>(0);
  const [petSb, setPetSb] = React.useState<number>(0);
  const [petErr, setPetErr] = React.useState<string>("");

  // ✅ Baby-foot (tournoi) — saisie score simple
  const [bfSa, setBfSa] = React.useState<number>(0);
  const [bfSb, setBfSb] = React.useState<number>(0);
  const [bfErr, setBfErr] = React.useState<string>("");

  React.useEffect(() => {
    // reset quand on change de match / tournoi / mode
    setPetSa(0);
    setPetSb(0);
    setPetErr("");
  }, [tournamentId, matchId, tour?.game?.mode]);

  const petClamp = React.useCallback((v: any) => clampInt(v, 0, 13), []);

  // ---------- UI fallback / anti écran noir ----------
  if (!tournamentId || !matchId) {
    return (
      <div style={{ minHeight: "100vh", padding: 16, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournaments")}>← Tournois</button>
        <div style={{ marginTop: 10, fontWeight: 950 }}>Paramètres manquants</div>
        <div style={{ marginTop: 6, opacity: 0.8 }}>tournamentId/matchId manquants pour lancer un match.</div>
      </div>
    );
  }

  if (loading && (!tour || !tm)) {
    return (
      <div style={{ minHeight: "100vh", padding: 16, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>
        <div style={{ marginTop: 12, fontWeight: 950, color: theme.primary }}>Chargement…</div>
        <div style={{ marginTop: 6, opacity: 0.8 }}>Récupération du match du tournoi.</div>
      </div>
    );
  }

  if (!tour) {
    return (
      <div style={{ minHeight: "100vh", padding: 16, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>
        <div style={{ marginTop: 12, fontWeight: 950 }}>Tournoi introuvable</div>
        <div style={{ marginTop: 6, opacity: 0.8 }}>Le tournoi n’est pas chargé (ou a été supprimé).</div>
      </div>
    );
  }

  if (!tm) {
    return (
      <div style={{ minHeight: "100vh", padding: 16, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>
        <div style={{ marginTop: 12, fontWeight: 950 }}>Match introuvable</div>
        <div style={{ marginTop: 6, opacity: 0.8 }}>matchId={String(matchId)}</div>
      </div>
    );
  }

  const mode = detectMode(tour);

  const isBabyFootMode = mode === "babyfoot" || String((tour as any)?.game?.rules?.sport || "").toLowerCase() === "babyfoot";

  const aId = String((tm as any).aPlayerId || "");
  const bId = String((tm as any).bPlayerId || "");

  // ✅ Bloque BYE/TBD => pas de "match" à jouer
  const hasBye = isByeId(aId) || isByeId(bId);
  const hasTbd = isTbdId(aId) || isTbdId(bId);

  // ------------------------------------------------------------
  // ✅ PÉTANQUE — states TOP-LEVEL (pas de hooks dans un if)
  // ------------------------------------------------------------
  const isPetanque = mode === "petanque" || String(mode).includes("petanque");

  const petA = petClamp(petSa);
  const petB = petClamp(petSb);
  const petCanSubmit = petA !== petB && (petA === 13 || petB === 13);

  async function submitPetanque() {
    setPetErr("");

    const a = petClamp(petSa);
    const b = petClamp(petSb);

    if (a === b) return setPetErr("Égalité impossible : il faut un vainqueur.");
    if (a !== 13 && b !== 13) return setPetErr("Score invalide : la victoire se fait à 13.");
    if (a > 13 || b > 13) return setPetErr("Score invalide.");

    const winnerId = a > b ? aId : bId;

    try {
      const now = Date.now();
      const payload = {
        kind: "petanque",
        createdAt: now,
        players: [
          { id: aId, name: nameOf(tour, aId), avatarDataUrl: avatarOf(tour, aId) },
          { id: bId, name: nameOf(tour, bId), avatarDataUrl: avatarOf(tour, bId) },
        ],
        winnerId,
        summary: { kind: "petanque", scoreA: a, scoreB: b, winnerId },
        payload: { kind: "petanque", scoreA: a, scoreB: b, winnerId },
      };

      await finishAndSubmit(payload, null);
    } catch (e: any) {
      console.error("[petanque_tournament] submit error", e);
      setPetErr(e?.message || "Erreur lors de la validation.");
    }
  }

  if (hasBye || hasTbd || !aId || !bId) {
    return (
      <div style={{ minHeight: "100vh", padding: 16, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>

        <div
          style={{
            marginTop: 12,
            borderRadius: 18,
            border: `1px solid ${theme.borderSoft}`,
            background: theme.card,
            padding: 14,
          }}
        >
          <div style={{ fontWeight: 950, color: theme.primary, textShadow: `0 0 10px ${theme.primary}55` }}>
            Ce match n’est pas jouable
          </div>
          <div style={{ marginTop: 8, opacity: 0.85, lineHeight: 1.35 }}>
            {hasBye ? (
              <>Exempt (BYE) — pas de partie à lancer.</>
            ) : hasTbd ? (
              <>En attente (TBD) — l’adversaire n’est pas encore connu.</>
            ) : (
              <>Joueurs incomplets.</>
            )}
            <br />
            <b>{nameOf(tour, aId)}</b> vs <b>{nameOf(tour, bId)}</b>
          </div>

          <button
            onClick={() => go("tournament_view", { id: tournamentId })}
            style={{
              marginTop: 12,
              borderRadius: 999,
              padding: "10px 12px",
              border: "none",
              fontWeight: 950,
              background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
              color: "#1b1508",
              cursor: "pointer",
            }}
          >
            Retour au tournoi
          </button>
        </div>
      </div>
    );
  }

  
  // ------------------------------------------------------------
  // ✅ BABY-FOOT — saisie score simple (tournoi)
  // ------------------------------------------------------------
  if (isBabyFootMode) {
    const winnerId = bfSa === bfSb ? null : (bfSa > bfSb ? aId : bId);


    const tid = (params as any)?.tournamentId ?? (params as any)?.tournament_id;
    const mid = (params as any)?.matchId ?? (params as any)?.tournamentMatchId;

    // ✅ V5.4: Résultat direct stocké par BabyFootPlay (bridge tournoi)
    const storedResult = (() => {
      try {
        if (!tid || !mid || typeof localStorage === "undefined") return null;
        const raw = localStorage.getItem(bfTourKey(tid, mid));
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj) return null;
        const a = safeNum(obj?.scoreA, -1);
        const b = safeNum(obj?.scoreB, -1);
        if (a < 0 || b < 0) return null;
        return { scoreA: a, scoreB: b, winnerId: obj?.winnerId ?? null, finishedAt: obj?.finishedAt ?? null };
      } catch {
        return null;
      }
    })();


    // ✅ V5.3: Import rapide depuis l'historique Baby-Foot (si tu as joué le match dans l'app)
    const lastPlayed = (() => {
      try {
        const hist = (store?.history ?? []).filter((h: any) => h?.sport === "babyfoot" || h?.kind === "babyfoot");
        const candidates = hist
          .filter((h: any) => {
            const players = Array.isArray(h?.players) ? h.players : [];
            const ids = players.map((p: any) => p?.id).filter(Boolean);
            return ids.includes(aId) && ids.includes(bId);
          })
          .sort((a: any, b: any) => (b?.createdAt || 0) - (a?.createdAt || 0));
        return candidates[0] || null;
      } catch {
        return null;
      }
    })();

    const canImport = !!lastPlayed && safeNum(lastPlayed?.summary?.scoreA, -1) >= 0 && safeNum(lastPlayed?.summary?.scoreB, -1) >= 0;

    return (
      <div style={{ minHeight: "100vh", padding: 16, paddingBottom: 90, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId, forceMode: "babyfoot" })}>← Retour tournoi</button>

        <div
          style={{
            marginTop: 12,
            borderRadius: 18,
            border: `1px solid ${theme.borderSoft}`,
            background: theme.card,
            padding: 14,
          }}
        >
          <div style={{ fontWeight: 1000, letterSpacing: 0.8 }}>BABY-FOOT — Score du match</div>
          <div style={{ marginTop: 6, opacity: 0.8, fontWeight: 800 }}>
            {nameOf(tour, aId)} vs {nameOf(tour, bId)}
          </div>

          <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 900, opacity: 0.8, marginBottom: 6 }}>{nameOf(tour, aId)}</div>

          <button
            onClick={() => {
              try {
                setBfErr("");
                // Prépare un vrai match Baby-Foot (SAFE) et lance le gameplay
                resetBabyFoot();
                setBabyFootMode("1v1");
                setBabyFootTeams(nameOf(tour, aId), nameOf(tour, bId));
                setBabyFootTeamsProfiles([String(aId)], [String(bId)]);
                setBabyFootTarget(10);
                setBabyFootAdvanced({
                  // defaults raisonnables tournoi (tu pourras ouvrir ça plus tard)
                  chronoEnabled: false,
                  matchDurationSec: null,
                  overtimeEnabled: false,
                  overtimeSec: null,
                  penaltiesEnabled: false,
                  goldenGoalEnabled: false,
                  setsEnabled: false,
                  setsBestOf: 3,
                  setTarget: 10,
                  handicapA: 0,
                  handicapB: 0,
                });
                startBabyFootMatch();
                go("babyfoot_play", {
                  tournamentId: (params as any)?.tournamentId ?? (params as any)?.tournament_id,
                  tournamentMatchId: (params as any)?.matchId ?? (params as any)?.tournamentMatchId,
                });
              } catch (e: any) {
                setBfErr(String(e?.message || e || "Erreur lancement match"));
              }
            }}
            style={{
              marginTop: 10,
              width: "100%",
              height: 48,
              borderRadius: 14,
              border: `1px solid ${theme.borderSoft}`,
              background: "rgba(124,255,196,0.14)",
              color: theme.text,
              fontWeight: 1000,
              letterSpacing: 0.6,
              cursor: "pointer",
            }}
          >
            LANCER LE MATCH BABY-FOOT
          </button>

          {storedResult ? (
            <button
              onClick={() => {
                try {
                  setBfErr("");
                  setBfSa(Math.max(0, Math.min(99, safeNum(storedResult.scoreA, 0))));
                  setBfSb(Math.max(0, Math.min(99, safeNum(storedResult.scoreB, 0))));
                } catch {}
              }}
              style={{
                marginTop: 10,
                width: "100%",
                height: 44,
                borderRadius: 14,
                border: `1px solid ${theme.borderSoft}`,
                background: "rgba(255,255,255,0.08)",
                color: theme.text,
                fontWeight: 950,
                letterSpacing: 0.5,
                cursor: "pointer",
              }}
            >
              IMPORTER RÉSULTAT DU MATCH JOUÉ
            </button>
          ) : null}


          {canImport ? (
            <button
              onClick={() => {
                try {
                  setBfErr("");
                  const a = safeNum(lastPlayed?.summary?.scoreA, 0);
                  const b = safeNum(lastPlayed?.summary?.scoreB, 0);
                  setBfSa(Math.max(0, Math.min(99, a)));
                  setBfSb(Math.max(0, Math.min(99, b)));
                } catch {}
              }}
              style={{
                marginTop: 10,
                width: "100%",
                height: 44,
                borderRadius: 14,
                border: `1px solid ${theme.borderSoft}`,
                background: "rgba(255,255,255,0.08)",
                color: theme.text,
                fontWeight: 950,
                letterSpacing: 0.5,
                cursor: "pointer",
              }}
            >
              IMPORTER DERNIÈRE PARTIE JOUÉE
            </button>
          ) : null}

              <input
                inputMode="numeric"
                value={String(bfSa)}
                onChange={(e) => setBfSa(Math.max(0, Math.min(99, Number(e.target.value || 0))))}
                style={{
                  width: "100%",
                  height: 46,
                  borderRadius: 14,
                  border: `1px solid ${theme.borderSoft}`,
                  background: "rgba(0,0,0,0.18)",
                  color: theme.text,
                  padding: "0 12px",
                  fontWeight: 950,
                  fontSize: 18,
                  outline: "none",
                }}
              />
            </div>

            <div>
              <div style={{ fontWeight: 900, opacity: 0.8, marginBottom: 6 }}>{nameOf(tour, bId)}</div>
              <input
                inputMode="numeric"
                value={String(bfSb)}
                onChange={(e) => setBfSb(Math.max(0, Math.min(99, Number(e.target.value || 0))))}
                style={{
                  width: "100%",
                  height: 46,
                  borderRadius: 14,
                  border: `1px solid ${theme.borderSoft}`,
                  background: "rgba(0,0,0,0.18)",
                  color: theme.text,
                  padding: "0 12px",
                  fontWeight: 950,
                  fontSize: 18,
                  outline: "none",
                }}
              />
            </div>
          </div>

          {bfErr ? (
            <div style={{ marginTop: 10, color: "#ff6b6b", fontWeight: 900 }}>{bfErr}</div>
          ) : null}

          <button
            onClick={async () => {
              try {
                setBfErr("");
                if (bfSa === bfSb) {
                  setBfErr("Score nul : il faut un vainqueur pour valider un match de tournoi.");
                  return;
                }

                const winnerId2 = bfSa > bfSb ? aId : bId;

                const now = Date.now();
                const payload = {
                  kind: "babyfoot",
                  sport: "babyfoot",
                  createdAt: now,
                  players: [
                    { id: aId, name: nameOf(tour, aId), avatarDataUrl: avatarOf(tour, aId) },
                    { id: bId, name: nameOf(tour, bId), avatarDataUrl: avatarOf(tour, bId) },
                  ],
                  winnerId: winnerId2,
                  summary: { kind: "babyfoot", scoreA: bfSa, scoreB: bfSb, winnerId: winnerId2 },
                  payload: { kind: "babyfoot", scoreA: bfSa, scoreB: bfSb, winnerId: winnerId2 },
                };

                await finishAndSubmit(payload, null);
              } catch (e: any) {
                console.error("[babyfoot_tournament] submit error", e);
                setBfErr(e?.message || "Erreur lors de la validation.");
              }
            }}
            style={{
              marginTop: 12,
              width: "100%",
              height: 50,
              borderRadius: 16,
              border: "none",
              fontWeight: 1000,
              letterSpacing: 0.8,
              background: "linear-gradient(180deg,#7cffc4,#21e7a7)",
              color: "#052016",
              cursor: "pointer",
            }}
          >
            VALIDER LE MATCH
          </button>
        </div>
      </div>
    );
  }

// ------------------------------------------------------------
  // ✅ PÉTANQUE — saisie score simple (tournoi)
  // ------------------------------------------------------------
  if (isPetanque) {
    const winnerId = petA > petB ? aId : bId;

    return (
      <div style={{ minHeight: "100vh", padding: 16, paddingBottom: 90, background: theme.bg, color: theme.text }}>
        <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>

        <div
          style={{
            marginTop: 12,
            borderRadius: 18,
            border: `1px solid ${theme.borderSoft}`,
            background: theme.card,
            padding: 14,
          }}
        >
          <div style={{ fontWeight: 950, color: theme.primary, textShadow: `0 0 10px ${theme.primary}55` }}>
            {tour?.name || "Tournoi"} — Pétanque
          </div>
          <div style={{ marginTop: 6, opacity: 0.85 }}>
            <b>{nameOf(tour, aId)}</b> vs <b>{nameOf(tour, bId)}</b>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
            <div style={{ border: `1px solid ${theme.borderSoft}`, borderRadius: 14, padding: 12 }}>
              <div style={{ fontWeight: 900, marginBottom: 8 }}>{nameOf(tour, aId)}</div>
              <input
                type="number"
                min={0}
                max={13}
                value={petSa}
                onChange={(e) => setPetSa(petClamp(e.target.value))}
                style={{
                  width: "100%",
                  padding: 10,
                  borderRadius: 12,
                  border: `1px solid ${theme.borderSoft}`,
                  background: "rgba(0,0,0,.25)",
                  color: theme.text,
                  fontSize: 16,
                  fontWeight: 900,
                }}
              />
              <div style={{ marginTop: 6, fontSize: 12, opacity: 0.75 }}>0 → 13</div>
            </div>

            <div style={{ border: `1px solid ${theme.borderSoft}`, borderRadius: 14, padding: 12 }}>
              <div style={{ fontWeight: 900, marginBottom: 8 }}>{nameOf(tour, bId)}</div>
              <input
                type="number"
                min={0}
                max={13}
                value={petSb}
                onChange={(e) => setPetSb(petClamp(e.target.value))}
                style={{
                  width: "100%",
                  padding: 10,
                  borderRadius: 12,
                  border: `1px solid ${theme.borderSoft}`,
                  background: "rgba(0,0,0,.25)",
                  color: theme.text,
                  fontSize: 16,
                  fontWeight: 900,
                }}
              />
              <div style={{ marginTop: 6, fontSize: 12, opacity: 0.75 }}>0 → 13</div>
            </div>
          </div>

          <div style={{ marginTop: 10, fontSize: 12.5, opacity: 0.75, lineHeight: 1.35 }}>
            Règle appliquée ici : victoire à 13 (un seul vainqueur).
          </div>

          {petErr ? <div style={{ marginTop: 10, color: "#ff6b6b", fontWeight: 800 }}>{petErr}</div> : null}

          <button
            onClick={submitPetanque}
            disabled={!petCanSubmit}
            style={{
              marginTop: 12,
              width: "100%",
              borderRadius: 999,
              padding: "12px 12px",
              border: "none",
              fontWeight: 950,
              background: petCanSubmit ? "linear-gradient(180deg,#ffc63a,#ffaf00)" : "rgba(255,255,255,.12)",
              color: petCanSubmit ? "#1b1508" : "rgba(255,255,255,.55)",
              cursor: petCanSubmit ? "pointer" : "not-allowed",
            }}
          >
            Valider le score (vainqueur : {winnerId === aId ? nameOf(tour, aId) : nameOf(tour, bId)})
          </button>
        </div>
      </div>
    );
  }


  // ------------------------------------------------------------
  // ✅ CHALLENGE — compétition
  // ------------------------------------------------------------
  if (mode === "challenge" || mode.includes("challenge")) {
    const rules:any=(tour as any)?.game?.rules||{};
    const pool=challengeObjectivesFromRules(rules);
    const objectiveMode=String(rules?.objectiveMode||"fixed");
    const playerChoice=objectiveMode==="player_choice"||String(rules?.objectiveAssignment||"")==="player_choice";
    if(playerChoice&&!chosenChallengeTarget){
      return <div style={{minHeight:"100vh",padding:18,background:theme.bg,color:theme.text}}><button onClick={()=>go("tournament_view",{id:tournamentId})}>← Retour</button><div style={{maxWidth:760,margin:"28px auto",padding:18,borderRadius:20,border:`1px solid ${theme.borderSoft}`,background:theme.card}}><h2 style={{marginTop:0}}>CHOIX DE L’OBJECTIF CHALLENGE</h2><p style={{opacity:.72}}>Cette compétition autorise les joueurs à choisir l’objectif du match parmi la sélection de l’organisateur.</p><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:9}}>{pool.map(target=><button key={target} onClick={()=>setChosenChallengeTarget(target)} style={{minHeight:64,borderRadius:14,border:"1px solid #ff5058",background:"linear-gradient(180deg,#401116,#16080b)",color:"#fff",fontWeight:1000,fontSize:15}}>{challengeOnlineTargetLabel(target)}</button>)}</div></div></div>;
    }
    const resolvedTarget=chosenChallengeTarget||resolveChallengeObjective(rules,tm);
    const exerciseConfig:any=challengeExerciseConfigFromRules(rules,resolvedTarget);
    const exerciseType=challengeExerciseType(exerciseConfig);
    const challengeConfig:any={
      ...exerciseConfig,
      playerIds:[aId,bId],
      teamIds:[],participantMode:"players",participantSource:"direct",configMode:"guided",matchMode:"duo",
      soundsEnabled:true,
      competition:{tournamentId,matchId:(tm as any)?.id||matchId,name:(tour as any)?.name||"Compétition",scope:(tour as any)?.competitionScope||"local",tieBreak:exerciseType==="classic"?(rules?.tieBreak||"segment_sum"):"exercise"}
    };
    const competitionParticipants=[{id:aId,name:nameOf(tour,aId),avatarDataUrl:avatarOf(tour,aId)},{id:bId,name:nameOf(tour,bId),avatarDataUrl:avatarOf(tour,bId)}];
    return <ChallengePlay go={go} params={{config:challengeConfig,competitionParticipants}} onCompetitionFinish={async(result:any)=>{
      try{
        const aRow=result?.standings?.find((x:any)=>String(x.id)===String(aId));
        const bRow=result?.standings?.find((x:any)=>String(x.id)===String(bId));
        if(result?.winnerId){
          const r=submitResult({tournament:tour as any,matches:safeMatches as any,matchId:(tm as any).id,winnerId:String(result.winnerId),historyMatchId:result?.record?.id||null,scoreA:Number(aRow?.score||0),scoreB:Number(bRow?.score||0)});
          persist(r.tournament as any,r.matches as any);
        }
      }catch(e){console.error("[tournament_match_play] Challenge submitResult error:",e)}finally{go("tournament_view",{id:tournamentId})}
    }}/>;
  }

  if(isScoreRaceCompetition(mode)){
    const context={tournamentId,matchId:String(tm.id),name:tour.name||"Tournoi",aId,bId};
    try{
      if(String(tm.status)==="done")return <div className="page"><p>Cette rencontre est déjà terminée.</p><button onClick={()=>go("tournament_view",{id:tournamentId})}>Retour compétition</button></div>;
      const participants=scoreRaceFixturePlayers(tournamentParticipant(tour,aId),tournamentParticipant(tour,bId),store?.profiles||[]);
      const config=scoreRaceCompetitionConfig(mode,matchGameRules,participants,context);
      return <TournamentScoreRacePlay key={tournamentId+":"+matchId} mode={mode} config={config} go={go} onComplete={record=>{
        const scores=scoreRaceFixtureResult(record,context);
        const next=submitResult({tournament:tour,matches:safeMatches.map(m=>({...m})),matchId:String(tm.id),historyMatchId:record.id,...scores});
        upsertTournamentLocal(next.tournament);
        upsertMatchesForTournamentLocal(tournamentId,next.matches);
        go("tournament_view",{id:tournamentId});
      }}/>;
    }catch(e){return <div className="page"><p role="alert">{e instanceof Error?e.message:"Configuration incompatible."}</p><button onClick={()=>go("tournament_view",{id:tournamentId})}>Retour compétition</button></div>;}
  }

  // ------------------------------------------------------------
  // ✅ 51 BY 5 / LOOPER / CALL THREE / STEEPLECHASE
  //    Mêmes moteurs que le jeu normal, câblés au résultat tournoi.
  // ------------------------------------------------------------
  if (["fifty_one_by_five", "looper", "call_three", "steeplechase"].includes(mode)) {
    const tournamentRules: any = matchGameRules;
    const participants = [tournamentParticipant(tour as any, aId), tournamentParticipant(tour as any, bId)];
    const selectedIds = participants.map((p: any) => String(p.id));
    const botIds = participants.filter((p: any) => p.isBot).map((p: any) => String(p.id));
    const commonConfig: any = {
      selectedIds,
      players: 2,
      playersList: participants,
      botIds,
      botsEnabled: botIds.length > 0,
      botLevel: "normal",
      randomOrder: false,
      scoreInputMethod: "keypad",
      seriesWins: seriesWinsFromBestOf(tournamentRules?.bestOf),
    };
    const tournamentContext = {
      tournamentId,
      matchId: String((tm as any)?.id || matchId || ""),
      name: (tour as any)?.name || "Tournoi",
      aId,
      bId,
    };
    const tournamentGo = (tab: any, nextParams?: any) => {
      // Dans un match de compétition, RETOUR / CONFIG / JEUX reviennent au tournoi
      // au lieu de sortir silencieusement du contexte de compétition.
      const blocked = new Set([
        "fifty_one_by_five_config", "looper_config", "call_three_config", "steeplechase_config", "games",
      ]);
      if (blocked.has(String(tab))) {
        go("tournament_view", { id: tournamentId });
        return;
      }
      go(tab, nextParams);
    };
    const finishMode = async (payload: any, expectedKind: string) => {
      const enriched = {
        ...(payload || {}),
        kind: payload?.kind || expectedKind,
        mode: payload?.mode || expectedKind,
        tournamentId,
        tournamentMatchId: String((tm as any)?.id || matchId || ""),
        competition: tournamentContext,
        payload: {
          ...(payload?.payload || {}),
          tournamentId,
          tournamentMatchId: String((tm as any)?.id || matchId || ""),
          competition: tournamentContext,
        },
      };
      await finishAndSubmit(enriched, payload?.id || payload?.matchId || null);
    };

    if (mode === "fifty_one_by_five") {
      const r = tournamentRules?.fiftyOneByFiveConfig || {};
      const config = {
        ...commonConfig,
        mode: "fifty_one_by_five",
        rules: {
          target: [31, 51, 71, 101].includes(Number(r?.target)) ? Number(r.target) : 51,
          divisor: 5,
          requireThreeScoringDarts: r?.requireThreeScoringDarts !== false,
          bustRule: r?.bustRule === "zero" ? "zero" : "hold",
          exactFinish: r?.exactFinish !== false,
        },
      };
      return <FiftyOneByFivePlay store={store} go={tournamentGo} setTab={tournamentGo} params={{ config, tournamentContext }} onFinish={(m: any) => finishMode(m, "fifty_one_by_five")} />;
    }

    if (mode === "looper") {
      const r = tournamentRules?.looperConfig || {};
      const config = {
        ...commonConfig,
        mode: "looper",
        rules: {
          lives: [3, 4, 5].includes(Number(r?.lives)) ? Number(r.lives) : 5,
          startTarget: r?.startTarget === "random" ? "random" : "offhand",
          exactSegment: r?.exactSegment !== false,
          numberLoopsEnabled: r?.numberLoopsEnabled !== false,
          setterShield: r?.setterShield !== false,
        },
      };
      return <LooperPlay store={store} go={tournamentGo} setTab={tournamentGo} params={{ config, tournamentContext }} onFinish={(m: any) => finishMode(m, "looper")} />;
    }

    if (mode === "call_three") {
      const r = tournamentRules?.callThreeConfig || {};
      const config = {
        ...commonConfig,
        mode: "call_three",
        rules: {
          rounds: [5, 10, 15].includes(Number(r?.rounds)) ? Number(r.rounds) : 10,
          callerMode: r?.callerMode === "random" ? "random" : "next",
          orderedTargets: r?.orderedTargets !== false,
          bullAllowed: r?.bullAllowed !== false,
          multiplierScoring: r?.multiplierScoring !== false,
        },
      };
      return <CallThreePlay store={store} go={tournamentGo} setTab={tournamentGo} params={{ config, tournamentContext }} onFinish={(m: any) => finishMode(m, "call_three")} />;
    }

    const r = tournamentRules?.steeplechaseConfig || {};
    const config = {
      ...commonConfig,
      mode: "steeplechase",
      rules: {
        direction: r?.direction === "counter" ? "counter" : "clockwise",
        innerSingleOnly: r?.innerSingleOnly !== false,
        fencesEnabled: r?.fencesEnabled !== false,
        fences: Array.isArray(r?.fences) && r.fences.length ? r.fences.map(Number) : [13, 17, 8, 5],
        finishBull: r?.finishBull === "double" ? "double" : "any",
      },
    };
    return <SteeplechasePlay store={store} go={tournamentGo} setTab={tournamentGo} params={{ config, tournamentContext }} onFinish={(m: any) => finishMode(m, "steeplechase")} />;
  }

  // ------------------------------------------------------------
  // ✅ X01 V3  (FIX NaN + header dans X01)
  // ------------------------------------------------------------
  if ((mode === "x01" || mode.includes("x01") || mode.includes("501") || mode.includes("301") || mode === "") && matchGameRules?.timeVictory?.enabled && matchGameRules.timeVictory.unit!=="match") {
    return <TimedTournamentX01
      key={`${tournamentId}:${matchId}`}
      title={String(tour?.name || "Tournoi")}
      playerA={nameOf(tour,aId)} playerB={nameOf(tour,bId)}
      durationSeconds={Math.max(60,Math.min(7200,Number(matchGameRules.timeVictory.durationSeconds)||600))}
      bestOf={Math.max(1,Math.floor(Number(matchGameRules.bestOf ?? (tour as any)?.settings?.bestOf ?? 1)||1))}
      unit={matchGameRules.timeVictory.unit === "set" ? "set" : "leg"}
      onExit={()=>go("tournament_view",{id:tournamentId})}
      onComplete={(winnerSide:"a"|"b",scoreA:number,scoreB:number,duration:number,details:any)=>void finishAndSubmit({
        kind:"x01_timed",mode:"x01",winnerId:winnerSide==="a"?aId:bId,scoreA,scoreB,
        players:[{id:aId,name:nameOf(tour,aId),avatarDataUrl:avatarOf(tour,aId),score:scoreA},{id:bId,name:nameOf(tour,bId),avatarDataUrl:avatarOf(tour,bId),score:scoreB}],
        summary:{kind:"x01_timed",winnerId:winnerSide==="a"?aId:bId,scoreA,scoreB,durationSeconds:duration,...details},
        payload:{kind:"x01_timed",winnerId:winnerSide==="a"?aId:bId,scoreA,scoreB,durationSeconds:duration,...details},
      })}
    />;
  }

  if (mode === "x01" || mode.includes("x01") || mode.includes("501") || mode.includes("301") || mode === "") {
    const cfgFromTour = (matchGameRules?.x01v3 ?? null) as any;

    const safeInt = (v: any, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
    };

    // ✅ IMPORTANT: X01PlayV3 selon versions peut lire start/startScore/startingScore/x01
    const startScore = safeInt(
      cfgFromTour?.start ??
        cfgFromTour?.startScore ??
        cfgFromTour?.startingScore ??
        matchGameRules?.start ??
        matchGameRules?.x01 ??
        501,
      501
    );

    const doubleOut = Boolean(matchGameRules?.doubleOut ?? cfgFromTour?.doubleOut ?? true);

    const inMode = String(cfgFromTour?.inMode ?? matchGameRules?.inMode ?? "simple") || "simple";

    // ✅ on force players 1v1 du match
    const players = [
      { id: aId, name: nameOf(tour, aId), avatarDataUrl: avatarOf(tour, aId) },
      { id: bId, name: nameOf(tour, bId), avatarDataUrl: avatarOf(tour, bId) },
    ];

    // ✅ Build config robuste (évite NaN) + met le tournoi dans le header X01
    const config: any = {
      ...(cfgFromTour || {}),
      mode: "x01",

      // champs “header” (suivant ta version de X01PlayV3)
      title: tour?.name || "Tournoi",
      subtitle: `${nameOf(tour, aId)} vs ${nameOf(tour, bId)}`,

      players,

      // ✅ ALIAS start score (compat max)
      start: startScore,
      startScore,
      startingScore: startScore,
      x01: startScore,

      doubleOut,
      inMode,

      // defaults safe si X01PlayV3 attend legs/sets
      legs: safeInt(cfgFromTour?.legs ?? 1, 1),
      sets: safeInt(cfgFromTour?.sets ?? 1, 1),
    };

    // BO / legs / sets / sortie : la règle effective est celle du tour, et non
    // celle enregistrée globalement au moment de la création du tournoi.
    const advancedRule = effectiveMatchRules(tour,tm);
    if (Object.keys(roundRuleFor(tour,tm)).length ||
        (String((tm as any)?.phase || "") === "repechage" && (tour as any)?.viewKind !== "double_ko" && Number((tour as any)?.repechage?.bestOf)>0)) {
      const required=Math.ceil(advancedRule.bestOf/2);
      const byLegs=advancedRule.unit==='legs';
      config.setsToWin=byLegs?1:required;
      config.sets=byLegs?1:required;
      config.legsPerSet=byLegs?required:1;
      config.legsToWin=byLegs?required:1;
      config.doubleOut=doubleOut;
      config.matchFormat={ ...((config.matchFormat && typeof config.matchFormat==='object')?config.matchFormat:{}),unit:byLegs?'legs':'sets',type:'best_of',target:required};
    }

    const globalTimer=matchGameRules.timeVictory?.enabled && matchGameRules.timeVictory.unit==="match" && advancedRule.bestOf===1 && (advancedRule.unit==="legs" || Number(cfgFromTour?.legsPerSet??1)===1);
    const nativeFormat=globalTimer || matchGameRules.x01FormatVersion===1;
    if(nativeFormat) {
      const bo=Math.max(1,Math.floor(Number(matchGameRules.bestOf ?? advancedRule.bestOf)||1));
      const byLegs=advancedRule.unit==="legs";
      const setTotal=byLegs?1:bo;
      const legTotal=byLegs?bo:Math.max(1,Number(cfgFromTour?.legsPerSet)||1);
      Object.assign(config,{gameMode:"solo",matchMode:"solo",outMode:doubleOut?"double":"simple",serveMode:config.serveMode??"alternate",
        setsToWin:setTotal,legsPerSet:legTotal,sets:setTotal,legs:legTotal,
        matchVictoryMode:"best_of",victoryMode:"best_of",setVictoryMode:"best_of",legVictoryMode:"best_of",
        setVictoryTarget:setTotal,legVictoryTarget:legTotal,setFormat:{type:"best_of",target:setTotal,unit:"sets"},
        legFormat:{type:"best_of",target:legTotal,unit:"legs"},matchFormat:{type:"best_of",target:byLegs?legTotal:setTotal,unit:byLegs?"legs":"sets"},
        matchTimerScope:"bo1",
        matchTimerSeconds:globalTimer?Math.max(60,Math.min(7200,Number(matchGameRules.timeVictory.durationSeconds)||600)):0,
        setTieBreak:normalizeSetTieBreak(matchGameRules.setTieBreak,!globalTimer&&legTotal>1),decidingSetTieBreak:false});
    }
    const submitX01Result=async (historyMatchId: string, finalState?:any) => {
            try {
              // winner depuis History si dispo
              let rec: any = null;
              try {
                rec = await (History as any)?.get?.(historyMatchId);
              } catch {}

              const winnerId = (nativeFormat&&finalState?.status==="match_end"?(finalState.timerResult?.winnerPlayerId??finalState.lastWinnerId??finalState.summary?.winnerId):null) || rec?.winnerId || rec?.payload?.winnerId || rec?.summary?.winnerId || null;
              const configuredMap=advancedRule.unit==="legs"?(finalState?.legsWon??rec?.summary?.legsWon??rec?.payload?.state?.legsWon):(finalState?.setsWon??rec?.summary?.setsWon??rec?.payload?.state?.setsWon);
              const actual = nativeFormat ? readScoreMap(configuredMap,aId,bId) : null;
              const scoreInfo = actual ? {...actual,kind:advancedRule.unit} : extractTournamentScore(rec, aId, bId);

              if (winnerId) {
                const r = submitResult({
                  tournament: tour as any,
                  matches: safeMatches as any,
                  matchId: (tm as any).id,
                  winnerId,
                  historyMatchId,
                  scoreA: scoreInfo?.a ?? null,
                  scoreB: scoreInfo?.b ?? null,
                  legsA: scoreInfo?.kind === "legs" ? scoreInfo?.a ?? null : null,
                  legsB: scoreInfo?.kind === "legs" ? scoreInfo?.b ?? null : null,
                  setsA: scoreInfo?.kind === "sets" ? scoreInfo?.a ?? null : null,
                  setsB: scoreInfo?.kind === "sets" ? scoreInfo?.b ?? null : null,
                });
                persist(r.tournament as any, r.matches as any);
              } else {
                console.warn("[tournament_match_play] X01V3: winnerId introuvable dans History");
              }
            } catch (e) {
              console.error("[tournament_match_play] X01V3 submitResult error:", e);
            } finally {
              go("tournament_view", { id: tournamentId });
            }
          };
    return (
      <div style={{ minHeight: "100vh", background: theme.bg, color: theme.text }}>
        {/* ✅ pas de mini-header ici : on laisse X01PlayV3 gérer SON header
            => évite le chevauchement (Mon tournoi derrière / doublons) */}
        <X01PlayV3
          config={config}
          onExit={() => go("tournament_view", { id: tournamentId })}
          onReplayNewConfig={() => go("tournament_view", { id: tournamentId })}
          onShowSummary={submitX01Result}
          onFinishExit={nativeFormat?(id,finalState)=>{if(id)void submitX01Result(id,finalState);else go("tournament_view",{id:tournamentId});}:undefined}
        />
      </div>
    );
  }

  // ------------------------------------------------------------
  // ✅ CRICKET
  // ------------------------------------------------------------
  if (mode === "cricket" || mode.includes("cricket")) {
    return (
      <div style={{ minHeight: "100vh", background: theme.bg, color: theme.text }}>
        <div style={{ padding: 12, paddingBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={() => go("tournament_view", { id: tournamentId })}
              style={{
                borderRadius: 12,
                padding: "8px 10px",
                border: `1px solid ${theme.borderSoft}`,
                background: theme.card,
                color: theme.text,
                cursor: "pointer",
              }}
            >
              ← Tournoi
            </button>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontWeight: 950, color: theme.primary, textShadow: `0 0 10px ${theme.primary}55` }}>
                {tour?.name || "Tournoi"}
              </div>
              <div style={{ fontSize: 12.5, opacity: 0.8 }}>
                Cricket • {nameOf(tour, aId)} vs {nameOf(tour, bId)}
              </div>
            </div>
            <div style={{ width: 90 }} />
          </div>
        </div>

        <CricketPlay
          profiles={store?.profiles ?? []}
          onFinish={async (m: any) => {
            const payload = { ...(m || {}), kind: m?.kind || "cricket" };
            await finishAndSubmit(payload, null);
          }}
        />
      </div>
    );
  }

  // ------------------------------------------------------------
  // ✅ KILLER (best effort config 1v1)
  // ------------------------------------------------------------
  if (mode === "killer" || mode.includes("killer")) {
    const cfg: any = tour?.game?.rules?.killerConfig || {
      players: [
        { id: aId, name: nameOf(tour, aId), avatarDataUrl: avatarOf(tour, aId), number: 20 },
        { id: bId, name: nameOf(tour, bId), avatarDataUrl: avatarOf(tour, bId), number: 19 },
      ],
      damageRule: "classic",
      becomeRule: "oneHit",
      lives: 3,
    };

    return (
      <div style={{ minHeight: "100vh", background: theme.bg, color: theme.text }}>
        <div style={{ padding: 12, paddingBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={() => go("tournament_view", { id: tournamentId })}
              style={{
                borderRadius: 12,
                padding: "8px 10px",
                border: `1px solid ${theme.borderSoft}`,
                background: theme.card,
                color: theme.text,
                cursor: "pointer",
              }}
            >
              ← Tournoi
            </button>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontWeight: 950, color: theme.primary, textShadow: `0 0 10px ${theme.primary}55` }}>
                {tour?.name || "Tournoi"}
              </div>
              <div style={{ fontSize: 12.5, opacity: 0.8 }}>
                Killer • {nameOf(tour, aId)} vs {nameOf(tour, bId)}
              </div>
            </div>
            <div style={{ width: 90 }} />
          </div>
        </div>

        <KillerPlay
          store={store}
          go={go}
          config={cfg}
          onFinish={async (m: any) => {
            const payload = { ...(m || {}), kind: m?.kind || "killer" };
            await finishAndSubmit(payload, null);
          }}
        />
      </div>
    );
  }

  // ------------------------------------------------------------
  // ⏱️ HORLOGE / autres modes : fallback propre
  // ------------------------------------------------------------
  return (
    <div style={{ minHeight: "100vh", padding: 16, paddingBottom: 90, background: theme.bg, color: theme.text }}>
      <button onClick={() => go("tournament_view", { id: tournamentId })}>← Retour tournoi</button>

      <div
        style={{
          marginTop: 12,
          borderRadius: 18,
          border: `1px solid ${theme.borderSoft}`,
          background: theme.card,
          padding: 14,
        }}
      >
        <div style={{ fontWeight: 950, color: theme.primary, textShadow: `0 0 10px ${theme.primary}55` }}>
          Mode pas encore branché automatiquement
        </div>
        <div style={{ marginTop: 8, opacity: 0.85, lineHeight: 1.35 }}>
          Mode du tournoi : <b>{String(mode).toUpperCase() || "?"}</b>
          <br />
          Match : <b>{nameOf(tour, aId)}</b> vs <b>{nameOf(tour, bId)}</b>
        </div>

        <div style={{ marginTop: 10, fontSize: 12.5, opacity: 0.8 }}>
          (Pas d’écran noir) — quand tu me dis quel composant “Play” utiliser pour ce mode, je branche exactement comme
          X01/Cricket/Killer : onFinish → History → submitResult → retour tournoi.
        </div>

        <button
          onClick={() => go("tournament_view", { id: tournamentId })}
          style={{
            marginTop: 12,
            borderRadius: 999,
            padding: "10px 12px",
            border: "none",
            fontWeight: 950,
            background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
            color: "#1b1508",
            cursor: "pointer",
          }}
        >
          Retour au tournoi
        </button>
      </div>
    </div>
  );
}
