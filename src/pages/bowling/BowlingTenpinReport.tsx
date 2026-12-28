import React from "react";
import ProfileAvatar from "../../components/ProfileAvatar";
import BackDot from "../../components/BackDot";
import { rankTenpin, tenpinLog } from "./bowlingPresentation";
import ConfigTickerHeader from "../../components/ConfigTickerHeader";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import type { Store } from "../../lib/types";
import { getBowlingMatchView, type BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import { bowlingTeamScores, type BowlingSession } from "../../engine/bowling/bowlingTeams";
import { tenpinStats, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
import tickerFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import "./bowlingTenpin.css";
const COLORS=["#f6c256","#42d6ff","#ff63b8","#99ef9a","#aa92ff","#ff9960","#8ce5dc","#d4dcff","#f58a8a","#9bb2ff","#e3d282","#cae4a5"];
export function TenpinAvatar({id,name,store,size=38}:{id:string;name:string;store?:Store;size?:number}){
  const profile=store?.profiles?.find(p=>String(p.id)===id)??{id,name};
  return <span className="tenpin-avatar" style={{"--tenpin-avatar-size":size+"px"} as React.CSSProperties}><ProfileAvatar profile={profile} size={size} showStars={false} showDartOverlay={false} fallbackMode="local"/></span>;
}
export function TenpinScorecard({session,view,store,compact=false,hideHeader=false}:{session:BowlingSession;view:BowlingMatchView;store?:Store;compact?:boolean;hideHeader?:boolean}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const teams=bowlingTeamScores(view,session.teams);
  return <div className={"tenpin-scorecard"+(compact?" tenpin-scorecard-compact":"")}>
    {!!teams.scores.length&&<div className="tenpin-team-scores">{teams.scores.map(({team,total,final},i)=><div key={team.id} style={{"--player-color":COLORS[i]} as React.CSSProperties}><strong>{team.name}</strong><b>{final??total}</b>{view.finished&&teams.winnerIds.includes(team.id)&&<span>🏆</span>}</div>)}</div>}
    {view.players.map(({player,game})=><article key={player.id} data-active={view.activePlayerId===player.id} style={{"--player-color":COLORS[session.match.players.findIndex(p=>p.id===player.id)%COLORS.length]} as React.CSSProperties}>
      {!hideHeader&&<div className="tenpin-score-player"><TenpinAvatar id={player.id} name={player.name} store={store} size={compact?27:37}/><strong>{player.name}</strong><b>{game.finalScore??game.confirmedTotal}</b></div>}
      <div className="tenpin-frames" aria-label={fr?"Scores par frame":"Frame scores"}>
      {game.frames.map(f=><div key={f.number} data-current={view.activePlayerId===player.id&&view.turn?.frame===f.number} data-kind={f.kind}><small>{f.number}</small><div className="tenpin-marks">{Array.from({length:f.number===10?3:2},(_,i)=><span key={i}>{f.rolls[i]?.symbol??"·"}</span>)}</div><b>{f.cumulative??"–"}</b></div>)}
      </div>
    </article>)}
  </div>;
}
export function TenpinActive({session,view,store}:{session:BowlingSession;view:BowlingMatchView;store?:Store}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const row=view.players.find(p=>p.player.id===view.activePlayerId);
  if(!row||!view.turn)return null;
  const frame=row.game.frames[view.turn.frame-1];
  const team=session.teams.find(t=>t.playerIds.includes(row.player.id));
  const stats=row.game.stats;
  return <div className="tenpin-active" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <div className="tenpin-active-heading"><TenpinAvatar id={row.player.id} name={row.player.name} store={store} size={64}/><div className="tenpin-active-identity"><strong>{row.player.name}</strong>{team&&<small>{team.name}</small>}<span>FRAME {view.turn.frame}/10 · {fr?"Lancer":"Roll"} {view.turn.delivery}</span></div><div className="tenpin-active-score"><small>{fr?"SCORE CONFIRMÉ":"CONFIRMED SCORE"}</small><b>{row.game.confirmedTotal}</b></div></div>
    <div className="tenpin-active-kpis"><div><small>STRIKES</small><b>{stats.strikes}</b></div><div><small>SPARES</small><b>{stats.spareFrames}</b></div><div><small>{fr?"QUILLES":"PINS"}</small><b>{view.turn.maxPins}</b></div></div>
    <div className="tenpin-current-rolls">{Array.from({length:frame?.number===10?3:2},(_,i)=><span key={i} data-active={i===view.turn!.delivery-1}>{frame?.rolls[i]?.symbol??"–"}</span>)}</div>
  </div>;
}
export type TenpinPanel = "stats"|"ranking"|"score"|"logs";
export function TenpinComparison({session}:{session:BowlingSession}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const stats=React.useMemo(()=>tenpinStats(session),[session]);
  const pct=(n:number,d:number)=>d?Math.round(n*100/d)+" %":"–";
  return <div className="tenpin-stat-comparison">{[
      [fr?"Score":"Score",(s:typeof stats[number])=>s.score],
      ["Strikes",(s:typeof stats[number])=>s.strikes],
      ["Spares",(s:typeof stats[number])=>s.spareFrames],
      [fr?"Frames ouvertes":"Open frames",(s:typeof stats[number])=>s.openFrames],
      [fr?"Taux de strike":"Strike rate",(s:typeof stats[number])=>pct(s.strikes,s.strikeOpportunities)],
      [fr?"Conversion spare":"Spare conversion",(s:typeof stats[number])=>pct(s.spareFrames,s.spareChances)],
      [fr?"Moyenne 1re boule":"First ball average",(s:typeof stats[number])=>s.firstBallCount?(s.firstBallPins/s.firstBallCount).toFixed(1):"–"],
      [fr?"Gouttières":"Gutters",(s:typeof stats[number])=>s.gutters],
      [fr?"Fautes":"Fouls",(s:typeof stats[number])=>s.fouls],
      [fr?"Série de strikes":"Strike streak",(s:typeof stats[number])=>s.longestStrikeStreak],
    ].map(([label,fn])=><section key={String(label)}><strong>{String(label)}</strong>{stats.map(s=>{const value=(fn as (s:typeof stats[number])=>string|number)(s);const all=stats.map(p=>parseFloat(String((fn as (s:typeof stats[number])=>string|number)(p)))||0);const ratio=(parseFloat(String(value))||0)/Math.max(1,...all);return <div key={s.id} style={{"--player-color":COLORS[session.match.players.findIndex(p=>p.id===s.id)%COLORS.length]} as React.CSSProperties}><span>{s.name}</span><span className="tenpin-stat-track"><i style={{width:ratio*100+"%"}}/></span><b>{value}</b></div>;})}</section>)}</div>;
}

export function TenpinRanking({session,view,store}:{session:BowlingSession;view:BowlingMatchView;store?:Store}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const teams=bowlingTeamScores(view,session.teams);
  const individuals=rankTenpin(view.players.map(({player,game})=>({id:player.id,name:player.name,score:game.finalScore??game.confirmedTotal,frames:game.frames.filter(f=>f.complete).length})));
  return <div className="tenpin-panel-content">
    <small className="tenpin-panel-note">{view.finished?(fr?"Classement final":"Final ranking"):(fr?"Provisoire · scores confirmés, bonus en attente exclus":"Provisional · confirmed scores only, pending bonuses excluded")}</small>
    {!!teams.scores.length&&<><h3>{fr?"ÉQUIPES":"TEAMS"}</h3><div className="tenpin-rank">{rankTenpin(teams.scores.map(({team,total,final})=>({team,score:final??total}))).map(({team,score,rank})=><div key={team.id}><span className="tenpin-rank-place">{rank}</span><strong>{team.name}</strong><b>{score}</b>{teams.winnerIds.includes(team.id)&&<span>🏆</span>}</div>)}</div></>}
    <h3>{fr?"JOUEURS":"PLAYERS"}</h3><div className="tenpin-rank">{individuals.map(p=><div key={p.id} data-active={p.id===view.activePlayerId}><span className="tenpin-rank-place">{p.rank}</span><TenpinAvatar id={p.id} name={p.name} store={store} size={38}/><div className="tenpin-rank-name"><strong>{p.name}</strong><small>{p.frames}/10 {fr?"frames terminées":"frames complete"}</small></div><b style={{color:COLORS[session.match.players.findIndex(row=>row.id===p.id)%COLORS.length]}}>{p.score}</b>{!teams.scores.length&&view.finished&&individuals.length>1&&view.winnerIds.includes(p.id)&&<span>🏆</span>}</div>)}</div>
  </div>;
}

export function TenpinLogs({session,view}:{session:BowlingSession;view:BowlingMatchView}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const rows=React.useMemo(()=>tenpinLog(session,view),[session,view]);
  return <div className="tenpin-log">{!rows.length&&<p className="tenpin-panel-note">{fr?"Aucun lancer enregistré.":"No rolls recorded."}</p>}{rows.map(e=><div key={e.index}><small>#{e.index}</small><div className="tenpin-rank-name"><strong>{e.name}</strong><small>FRAME {e.frame??"–"} · {fr?"Lancer":"Roll"} {e.delivery??"–"}</small></div><b data-mark={e.symbol}>{e.symbol}</b>{e.foul&&<small>{fr?"FAUTE":"FOUL"}</small>}</div>)}</div>;
}

export function TenpinPanelBody({panel,session,view,store}:{panel:TenpinPanel;session:BowlingSession;view:BowlingMatchView;store?:Store}){
  const {theme}=useTheme();
  return <div className="tenpin-modal-content" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    {panel==="stats"?<TenpinComparison session={session}/>:panel==="ranking"?<TenpinRanking session={session} view={view} store={store}/>:panel==="score"?<TenpinScorecard session={session} view={view} store={store}/>:<TenpinLogs session={session} view={view}/>}
  </div>;
}
export default function BowlingTenpinReport({game,store,onBack,actions,saving=false,error=""}:{game:BowlingHistoryGame;store?:Store;onBack:()=>void;actions?:React.ReactNode;saving?:boolean;error?:string}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const view=getBowlingMatchView(game.session.match),teams=bowlingTeamScores(view,game.session.teams);
  const stats=tenpinStats(game.session).sort((a,b)=>b.score-a.score);
  const [tab,setTab]=React.useState<TenpinPanel>("score");
  return <main className="tenpin-report" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <ConfigTickerHeader src={fr?tickerFr:tickerEn} alt={fr?"BOWLING CLASSIQUE · 10 QUILLES":"BOWLING CLASSIC · TEN-PIN"} height={78} sticky={false} left={<BackDot onClick={onBack}/>}/>
    <div className="tenpin-report-title"><b>{view.finished?(fr?"RÉSULTAT FINAL":"FINAL RESULT"):(fr?"PARTIE EN COURS":"IN PROGRESS")}</b><small>{new Date(game.createdAt).toLocaleString(fr?"fr-FR":"en-GB")} · {game.arcade?"ARCADE":fr?"PARTIE RAPIDE":"QUICK GAME"}</small></div>
    {!!teams.scores.length&&<div className="tenpin-rank">{[...teams.scores].sort((a,b)=>(b.final??b.total)-(a.final??a.total)).map(({team,final,total})=><div key={team.id}><span>{teams.winnerIds.includes(team.id)?"🏆":"●"}</span><strong>{team.name}</strong><b>{final??total}</b></div>)}</div>}
    <div className="tenpin-podium">{stats.map(s=><div key={s.id}><TenpinAvatar id={s.id} name={s.name} store={store} size={55}/><strong>{!teams.scores.length&&view.winnerIds.includes(s.id)&&stats.length>1?"🏆 ":""}{s.name}</strong><b>{s.score}</b></div>)}</div>
    <div className="tenpin-report-tabs">{([["score",fr?"TABLEAUX":"SCOREBOARD"],["stats","STATS"],["ranking",fr?"CLASSEMENT":"RANKING"],["logs","LOGS"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</div>
    {tab==="score"&&<TenpinScorecard session={game.session} view={view} store={store}/>}
    {tab==="stats"&&<TenpinComparison session={game.session}/>}
    {tab==="ranking"&&<TenpinRanking session={game.session} view={view} store={store}/>}
    {tab==="logs"&&<TenpinLogs session={game.session} view={view}/>}
    {saving&&<p role="status">{fr?"Enregistrement dans l’historique…":"Saving to history…"}</p>}{error&&<p role="alert">{error}</p>}
    {actions&&<div className="tenpin-report-actions">{actions}</div>}
  </main>;
}
