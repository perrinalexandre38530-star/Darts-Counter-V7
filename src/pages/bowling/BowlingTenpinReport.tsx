import React from "react";
import ProfileAvatar from "../../components/ProfileAvatar";
import BackDot from "../../components/BackDot";
import { rankTenpin, tenpinFrameLogs, tenpinColors } from "./bowlingPresentation";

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
const BowlingTenpinAnalytics=React.lazy(()=>import("./BowlingTenpinAnalytics"));
const TEAM_COLORS=["#f6c256","#42d6ff","#ff9960","#d6a5ff"];
const playerStyle=(color:string|undefined)=>({"--player-color":color??"#e5e8f0"} as React.CSSProperties);
type BoardProps={session:BowlingSession;view:BowlingMatchView;store?:Store};
export function TenpinAvatar({id,name,store,size=38}:{id:string;name:string;store?:Store;size?:number}){
  const profile=store?.profiles?.find(p=>String(p.id)===id)??{id,name};
  return <span className="tenpin-avatar" style={{"--tenpin-avatar-size":size+"px"} as React.CSSProperties}><ProfileAvatar profile={profile} size={size} showStars={false} showDartOverlay={false} fallbackMode="local"/></span>;
}
export function TenpinScorecard({session,view,store,compact=false,hideHeader=false}:{session:BowlingSession;view:BowlingMatchView;store?:Store;compact?:boolean;hideHeader?:boolean}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const teams=bowlingTeamScores(view,session.teams),colors=tenpinColors(session);
  return <div className={"tenpin-scorecard"+(compact?" tenpin-scorecard-compact":"")}>
    {!!teams.scores.length&&<div className="tenpin-team-scores">{teams.scores.map(({team,total,final},i)=><div key={team.id} style={{"--player-color":TEAM_COLORS[i%TEAM_COLORS.length]} as React.CSSProperties}><strong>{team.name}</strong><b>{final??total}</b>{view.finished&&teams.winnerIds.includes(team.id)&&<span>🏆</span>}</div>)}</div>}
    {view.players.map(({player,game})=><article key={player.id} data-active={view.activePlayerId===player.id} style={{"--player-color":colors[player.id]} as React.CSSProperties}>
      {!hideHeader&&<div className="tenpin-score-player"><TenpinAvatar id={player.id} name={player.name} store={store} size={compact?27:37}/><strong>{player.name}</strong><b>{game.finalScore??game.confirmedTotal}</b></div>}
      <div className="tenpin-frames" aria-label={fr?"Scores par frame":"Frame scores"}>
      {game.frames.map(f=><div key={f.number} data-current={view.activePlayerId===player.id&&view.turn?.frame===f.number} data-kind={f.kind}><small>{f.number}</small><div className="tenpin-marks">{Array.from({length:f.number===10?3:2},(_,i)=><span key={i} data-mark={f.rolls[i]?.symbol??""}>{f.rolls[i]?.symbol??"·"}</span>)}</div><b data-pending={f.complete&&f.cumulative===null} title={f.cumulative===null&&f.complete?(fr?"Bonus en attente":"Pending bonus"):undefined}>{f.cumulative??(f.complete?"…":"–")}</b></div>)}
      </div>
    </article>)}
  </div>;
}
/** Killer-style match strip: all player totals remain visible in fixed turn order. */
export function TenpinSummary({session,view,store}:BoardProps){
  const colors=tenpinColors(session),teams=bowlingTeamScores(view,session.teams);
  return <div className="tenpin-summary">
    {!!teams.scores.length&&<div className="tenpin-summary-teams">{teams.scores.map(({team,total,final},i)=><span key={team.id} style={playerStyle(TEAM_COLORS[i%TEAM_COLORS.length])}>{team.name} <b>{final??total}</b></span>)}</div>}
    <div className="tenpin-summary-roster">{view.players.map(({player,game})=><div key={player.id} data-active={view.activePlayerId===player.id} style={playerStyle(colors[player.id])}>
      <TenpinAvatar id={player.id} name={player.name} store={store} size={24}/><span title={player.name}>{player.name}</span><b>{game.confirmedTotal}</b>
    </div>)}</div>
  </div>;
}
export function TenpinActive({session,view,store}:BoardProps){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const row=view.players.find(p=>p.player.id===view.activePlayerId);
  if(!row||!view.turn)return null;
  const team=session.teams.find(t=>t.playerIds.includes(row.player.id)),stats=row.game.stats;
  const color=tenpinColors(session)[row.player.id];
  const profile=store?.profiles?.find(p=>String(p.id)===row.player.id);
  const avatar=(profile as any)?.avatarDataUrl||(profile as any)?.avatarUrl||(profile as any)?.avatar;
  return <section className="tenpin-active tenpin-shove-hero" style={playerStyle(color)} aria-label={fr?"Joueur actif":"Active player"}>
    {typeof avatar==="string"&&avatar&&<img className="tenpin-hero-ghost" src={avatar} alt="" aria-hidden="true"/>}
    <div className="tenpin-hero-identity"><TenpinAvatar id={row.player.id} name={row.player.name} store={store} size={58}/><strong title={row.player.name}>{row.player.name}</strong>{team&&<small>{team.name}</small>}</div>
    <div className="tenpin-hero-score"><small>{fr?"SCORE CONFIRMÉ":"CONFIRMED SCORE"}</small><b>{row.game.confirmedTotal}</b><span>FRAME {view.turn.frame}/10 · {fr?"LANCER":"ROLL"} {view.turn.delivery}</span></div>
    <div className="tenpin-hero-kpis"><div data-kpi="strike"><small>STRIKES</small><b>{stats.strikes}</b></div><div data-kpi="spare"><small>SPARES</small><b>{stats.spareFrames}</b></div><div data-kpi="pins" title={fr?"Quilles restantes sur le rack":"Pins remaining on rack"}><small>{fr?"QUILLES":"PINS"}</small><b>{view.turn.maxPins}</b></div></div>
  </section>;
}
export type TenpinPanel = "stats"|"ranking"|"score"|"logs";
export function TenpinRanking({session,view,store}:BoardProps){
  const {lang}=useLang(),fr=String(lang).startsWith("fr");
  const teams=bowlingTeamScores(view,session.teams),colors=tenpinColors(session);
  const individuals=rankTenpin(view.players.map(({player,game})=>({id:player.id,name:player.name,score:game.finalScore??game.confirmedTotal,frames:game.frames.filter(f=>f.complete).length,strikes:game.stats.strikes,spares:game.stats.spareFrames})));
  return <div className="tenpin-panel-content">
    <small className="tenpin-panel-note">{view.finished?(fr?"Classement final":"Final ranking"):(fr?"Provisoire · scores confirmés, bonus en attente exclus":"Provisional · confirmed scores only, pending bonuses excluded")}</small>
    {!!teams.scores.length&&<><h3>{fr?"ÉQUIPES":"TEAMS"}</h3><div className="tenpin-table-scroll"><table className="tenpin-rank-table"><thead><tr><th>#</th><th>{fr?"Équipe":"Team"}</th><th>{fr?"Joueurs":"Players"}</th><th>Score</th></tr></thead><tbody>{rankTenpin(teams.scores.map(({team,total,final})=>({team,score:final??total}))).map(({team,score,rank})=><tr key={team.id} style={playerStyle(TEAM_COLORS[session.teams.findIndex(t=>t.id===team.id)%TEAM_COLORS.length])}><td>{rank}</td><th scope="row">{team.name}{view.finished&&teams.winnerIds.includes(team.id)?" 🏆":""}</th><td><div className="tenpin-team-avatars">{team.playerIds.map(id=>{const p=session.match.players.find(p=>p.id===id);return p&&<TenpinAvatar key={id} id={id} name={p.name} store={store} size={24}/>})}</div></td><td className="tenpin-table-score">{score}</td></tr>)}</tbody></table></div></>}
    <h3>{fr?"JOUEURS":"PLAYERS"}</h3><div className="tenpin-table-scroll"><table className="tenpin-rank-table"><thead><tr><th>#</th><th>{fr?"Joueur":"Player"}</th><th>F</th><th>X</th><th>/</th><th>Score</th></tr></thead><tbody>{individuals.map(p=><tr key={p.id} data-active={p.id===view.activePlayerId} style={playerStyle(colors[p.id])}><td>{p.rank}</td><th scope="row"><div className="tenpin-table-player"><TenpinAvatar id={p.id} name={p.name} store={store} size={30}/><span>{p.name}{!teams.scores.length&&view.finished&&individuals.length>1&&view.winnerIds.includes(p.id)?" 🏆":""}<small>{session.teams.find(t=>t.playerIds.includes(p.id))?.name}</small></span></div></th><td>{p.frames}/10</td><td>{p.strikes}</td><td>{p.spares}</td><td className="tenpin-table-score">{p.score}</td></tr>)}</tbody></table></div>
    <small className="tenpin-panel-note">{fr?"F = frames terminées · X = strikes · / = spares":"F = completed frames · X = strikes · / = spares"}</small>
  </div>;
}
export function TenpinLogs({session,view,store}:BoardProps){
  const {lang}=useLang(),fr=String(lang).startsWith("fr"),colors=tenpinColors(session);
  const [player,setPlayer]=React.useState("");
  const rows=tenpinFrameLogs(session,view).filter(r=>!player||r.playerId===player);
  return <div className="tenpin-frame-logs">
    <label className="tenpin-log-filter">{fr?"Joueur":"Player"}<select value={player} onChange={e=>setPlayer(e.target.value)}><option value="">{fr?"Tous les joueurs":"All players"}</option>{session.match.players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    {!rows.length&&<p className="tenpin-panel-note">{fr?"Aucun lancer enregistré.":"No rolls recorded."}</p>}
    {rows.map(({playerId,name,frame,rolls})=><article key={JSON.stringify([playerId,frame.number])} style={playerStyle(colors[playerId])}>
      <div className="tenpin-log-header"><TenpinAvatar id={playerId} name={name} store={store} size={30}/><strong>{name}</strong><small>FRAME {frame.number}</small><b data-kind={frame.kind}>{frame.kind==="strike"?"STRIKE":frame.kind==="spare"?"SPARE":frame.kind==="open"?(fr?"OUVERTE":"OPEN"):(fr?"EN COURS":"IN PROGRESS")}</b></div>
      <div className="tenpin-log-deliveries">{rolls.map(r=><div key={r.index}><small>{r.delivery===3||(frame.number===10&&frame.kind==="strike"&&r.delivery===2)?(fr?"BONUS":"BONUS"):(fr?"LANCER":"ROLL")+" "+r.delivery}</small><b data-mark={r.symbol}>{r.symbol}</b><span>{r.count} {fr?"q.":"pins"}{r.foul?(fr?" · FAUTE":" · FOUL"):""}</span></div>)}</div>
      <div className="tenpin-log-total"><span>{fr?"Quilles":"Pins"} <b>{rolls.reduce((sum,r)=>sum+r.count,0)}</b></span><span>{fr?"Score frame":"Frame score"} <b>{frame.score??(frame.complete?(fr?"Bonus en attente":"Bonus pending"):(fr?"En cours":"In progress"))}</b></span><span>{fr?"Cumul":"Total"} <b>{frame.cumulative??"–"}</b></span>{frame.number<10&&(frame.kind==="strike"||frame.kind==="spare")&&<span>Bonus <b>{frame.score===null?(fr?"En attente":"Pending"):"+"+(frame.score-10)}</b></span>}</div>
    </article>)}
  </div>;
}
export function TenpinPanelBody({panel,session,view,store,gameId}:BoardProps&{panel:TenpinPanel;gameId?:string}){
  const {theme}=useTheme();
  return <div className="tenpin-modal-content" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    {panel==="stats"?<React.Suspense fallback={<p role="status">…</p>}><BowlingTenpinAnalytics session={session} view={view} gameId={gameId}/></React.Suspense>:panel==="ranking"?<TenpinRanking session={session} view={view} store={store}/>:panel==="score"?<TenpinScorecard session={session} view={view} store={store}/>:<TenpinLogs session={session} view={view} store={store}/>}
  </div>;
}
export default function BowlingTenpinReport({game,store,onBack,actions,saving=false,error=""}:{game:BowlingHistoryGame;store?:Store;onBack:()=>void;actions?:React.ReactNode;saving?:boolean;error?:string}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr");
  const view=getBowlingMatchView(game.session.match),teams=bowlingTeamScores(view,game.session.teams);
  const colors=tenpinColors(game.session),stats=tenpinStats(game.session).sort((a,b)=>b.score-a.score);
  const [tab,setTab]=React.useState<TenpinPanel>("score");
  return <main className="tenpin-report" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <ConfigTickerHeader src={fr?tickerFr:tickerEn} alt={fr?"BOWLING CLASSIQUE · 10 QUILLES":"BOWLING CLASSIC · TEN-PIN"} height={78} sticky={false} left={<BackDot onClick={onBack}/>}/>
    <div className="tenpin-report-title"><b>{view.finished?(fr?"RÉSULTAT FINAL":"FINAL RESULT"):(fr?"PARTIE EN COURS":"IN PROGRESS")}</b><small>{new Date(game.createdAt).toLocaleString(fr?"fr-FR":"en-GB")} · {game.arcade?"ARCADE":fr?"PARTIE RAPIDE":"QUICK GAME"}</small></div>
    {!!teams.scores.length&&<div className="tenpin-rank">{[...teams.scores].sort((a,b)=>(b.final??b.total)-(a.final??a.total)).map(({team,final,total})=><div key={team.id}><span>{teams.winnerIds.includes(team.id)?"🏆":"●"}</span><strong>{team.name}</strong><b>{final??total}</b></div>)}</div>}
    <div className="tenpin-podium">{stats.map(s=><div key={s.id} style={playerStyle(colors[s.id])}><TenpinAvatar id={s.id} name={s.name} store={store} size={55}/><strong>{!teams.scores.length&&view.winnerIds.includes(s.id)&&stats.length>1?"🏆 ":""}{s.name}</strong><b>{s.score}</b></div>)}</div>
    <div className="tenpin-report-tabs">{([["score",fr?"TABLEAUX":"SCOREBOARD"],["stats","STATS"],["ranking",fr?"CLASSEMENT":"RANKING"],["logs","LOGS"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</div>
    {tab==="score"&&<TenpinScorecard session={game.session} view={view} store={store}/>}
    {tab==="stats"&&<React.Suspense fallback={<p role="status">…</p>}><BowlingTenpinAnalytics session={game.session} view={view} gameId={game.id}/></React.Suspense>}
    {tab==="ranking"&&<TenpinRanking session={game.session} view={view} store={store}/>}
    {tab==="logs"&&<TenpinLogs session={game.session} view={view} store={store}/>}
    {saving&&<p role="status">{fr?"Enregistrement dans l’historique…":"Saving to history…"}</p>}{error&&<p role="alert">{error}</p>}
    {actions&&<div className="tenpin-report-actions">{actions}</div>}
  </main>;
}
