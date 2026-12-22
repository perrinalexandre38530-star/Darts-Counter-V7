import * as React from "react";
import { useLang } from "../contexts/LangContext";
import BackDot from "../components/BackDot";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import { useTheme } from "../contexts/ThemeContext";
import { localizedRoundVariant } from "../lib/simpleRounds/variants";
import { readJdcMatch } from "../lib/scoreRace/jdcHistory";
import { JDC_MAX_SCORE } from "../lib/scoreRace/jdc";
import { jdcTableRows, JDC_PHASES, jdcVisitTargets } from "../lib/scoreRace/jdcPresentation";
import { dartLabel } from "../lib/scoreRace/jdcEngine";
import { JdcMetrics, JdcPhases, jdcNumber, jdcPercent } from "../components/JdcStatsPanel";
import "../components/JdcStats.css";

export default function JdcSummary({go,params}:{go:(tab:any,params?:any)=>void;params:any}){
  const {lang}=useLang(), {theme}=useTheme(), spec=localizedRoundVariant("jdc",lang);
  const rec=params?.rec||params?.record||{};
  const match=React.useMemo(()=>readJdcMatch(rec),[rec]);
  const ranked=React.useMemo(()=>[...match.items].sort((a,b)=>(b.score??-1)-(a.score??-1)),[match]);
  const [tab,setTab]=React.useState<"ranking"|"stats"|"table"|"log">("ranking");
  const [selected,setSelected]=React.useState<string>(String(params?.playerId||""));
  const person=ranked.find(p=>p.id===selected||p.profile.profileId===selected)||ranked[0];
  const winnerIds=match.winnerIds;
  const title=!match.finished?"PARTIE NON TERMINÉE":match.draw?"ÉGALITÉ":match.winnerTeamIds.length===1?"🏆 "+(match.teams.find((t:any)=>t.id===match.winnerTeamIds[0])?.name||"ÉQUIPE "+match.winnerTeamIds[0]):winnerIds.length?"🏆 VAINQUEUR":"RÉSULTAT FINAL";
  const back=()=>{if(params?.from==="statsHub"){go("statsHub",{initialStatsSubTab:"jdc",tab:"stats",initialPlayerId:params?.playerId,playerId:params?.playerId});return;}if(match.quick)try{sessionStorage.setItem("mss:history:open-quick","1");}catch{}go("history");};
  const rows=React.useMemo(()=>jdcTableRows(match.players,match.visits),[match]);
  const chronological=[...match.visits].sort((a,b)=>a.at&&b.at?a.at-b.at:a.visitIndex-b.visitIndex);
  const rate=(v:number|null,n:number)=>v===null||person?.visits!==19?null:100*v/n;
  return <div className="page" style={{paddingBottom:105,color:"#fff"}}>
    <PageHeader title={spec.title} tickerSrc={spec.tickerSrc} tickerFit="contain" left={<BackDot onClick={back}/>}/>
    <main className="jdc-stats jdc-summary" style={{"--jdc-accent":theme?.primary||"#54dfff"} as React.CSSProperties}>
      <section className="jdc-stat-card" style={{textAlign:"center"}}><small>{match.format.toUpperCase()} · {match.date?new Date(match.date).toLocaleString("fr-FR"):"JDC"}</small><h2 style={{margin:0,color:"var(--jdc-accent)"}}>{title}</h2><div className="jdc-summary-winners">{ranked.filter(p=>winnerIds.includes(p.id)).map(p=><div key={p.id}><ProfileAvatar profile={p.profile} size={65} showStars={false}/><b>{p.name}</b></div>)}</div></section>
      <nav className="jdc-stat-tabs" aria-label="Résultat JDC">{(["ranking","stats","table","log"] as const).map((id,i)=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{["CLASSEMENT","STATS","TABLEAU","VOLÉES"][i]}</button>)}</nav>
      {tab==="ranking"&&<>
        {match.teams.length>0&&<><h3>ÉQUIPES</h3>{[...match.teams].sort((a:any,b:any)=>(a.rank??3)-(b.rank??3)).map((t:any)=><section key={t.id} className="jdc-stat-match jdc-summary-team"><span>#{t.rank??"—"} · {t.name}<small>{match.players.filter(p=>t.playerIds.includes(p.id)||p.teamId===t.id).map(p=>p.name).join(" / ")}</small></span><strong>{jdcNumber(t.score)} PTS</strong></section>)}<h3>CLASSEMENT INDIVIDUEL</h3></>}
        {ranked.map(p=><button type="button" className="jdc-stat-match" key={p.id} onClick={()=>{setSelected(p.id);setTab("stats");}}><div className="jdc-summary-player"><b>#{p.score===null?"—":ranked.findIndex(r=>r.score===p.score)+1}</b><ProfileAvatar profile={p.profile} size={46} showStars={false}/><span>{p.name}<small>{p.profile.teamId?"ÉQUIPE "+p.profile.teamId+" · ":""}{p.profile.isBot?"BOT IA":jdcNumber(p.visits)+" VOLÉES"}</small></span></div><strong>{jdcNumber(p.score)} PTS</strong></button>)}
      </>}
      {tab==="stats"&&person&&<>
        <nav className="jdc-stat-tabs" aria-label="Joueur">{ranked.map(p=><button type="button" key={p.id} aria-pressed={person.id===p.id} onClick={()=>setSelected(p.id)}>{p.name}</button>)}</nav>
        <section className="jdc-stat-card jdc-stat-record"><small>{person.name} · SCORE JDC</small><strong>{jdcNumber(person.score)} <small>/ {JDC_MAX_SCORE}</small></strong><div className="jdc-stat-track"><i style={{width:Math.min(100,(person.score??0)/JDC_MAX_SCORE*100)+"%"}}/></div></section>
        <JdcMetrics values={[["VOLÉES",jdcNumber(person.visits)],["FLÉCHETTES",jdcNumber(person.darts)],["BEST JDC",jdcNumber(person.bestVisit)],["MOY. JDC",jdcNumber(person.score!==null&&person.visits?person.score/person.visits:null,1)],["POINTS BRUTS",jdcNumber(person.rawPoints)],["MOY. 3D BRUTE",jdcNumber(person.rawPoints!==null&&person.darts?3*person.rawPoints/person.darts:null,1)],["SHANGHAI",jdcNumber(person.shanghai)+" / 12"],["DOUBLES",jdcNumber(person.doubles)+" / 20"],["BULL 50",jdcNumber(person.bull)+" / 1"],["CIBLES TOUCHÉES",jdcPercent(rate(person.hits,57))],["TAUX DOUBLES",jdcPercent(rate(person.doubles,20))],["TAUX SHANGHAI",jdcPercent(rate(person.shanghai,12))]]}/>
        <JdcPhases scores={person.phaseScores} label="DÉTAIL DES TROIS PHASES"/>
      </>}
      {tab==="table"&&<>
        <small className="jdc-stat-note">19 volées · points JDC · ★ Shanghai. Une cellule vide signifie qu'aucune volée exacte n'est disponible.</small>
        <div className="jdc-stat-table-wrap"><table className="jdc-stat-table"><thead><tr><th>VOLÉE / CIBLES</th>{match.players.map(p=><th key={p.id}>{p.name}{p.teamId&&<small>ÉQ. {p.teamId}</small>}</th>)}</tr></thead><tbody>{rows.map(row=><React.Fragment key={row.index}>{[0,6,13].includes(row.index)&&<tr className="jdc-stat-divider"><th colSpan={match.players.length+1}>PHASE {row.phase} · {JDC_PHASES[row.phase-1]!.title}</th></tr>}<tr><td>{row.index+1}<small>{row.label}</small></td>{row.cells.map((c,i)=><td key={match.players[i]!.id} className={c?.shanghai?"jdc-stat-shanghai":""}>{c?c.score:"—"}{c&&<small>{c.visit.darts.map(dartLabel).join(" · ")}{c.shanghai?" ★":""}</small>}</td>)}</tr></React.Fragment>)}<tr className="jdc-stat-divider"><th>TOTAL JDC</th>{match.items.map(p=><th key={p.id}>{jdcNumber(p.score)}</th>)}</tr></tbody></table></div>
      </>}
      {tab==="log"&&(chronological.length?chronological.slice().reverse().map(v=><div key={v.playerId+":"+v.visitIndex} className="jdc-stat-match"><span>{match.players.find(p=>p.id===v.playerId)?.name}<small>V{v.visitIndex+1} · {jdcVisitTargets(v.visitIndex).label} · {v.darts.map(dartLabel).join(" · ")}</small></span><strong>{v.score} PTS</strong></div>):<p>Journal détaillé indisponible pour cette ancienne partie.</p>)}
    </main>
  </div>;
}
