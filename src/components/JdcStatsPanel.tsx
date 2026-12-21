import * as React from "react";
import { useLang } from "../contexts/LangContext";
import { useTheme } from "../contexts/ThemeContext";
import { localizedRoundVariant } from "../lib/simpleRounds/variants";
import { JDC_MAX_SCORE } from "../lib/scoreRace/jdc";
import { JDC_PHASES } from "../lib/scoreRace/jdcPresentation";
import { JDC_PHASE_MAX, jdcProfileMatches, jdcProfileTotals, jdcOutcome, type JdcFormatFilter } from "../lib/scoreRace/jdcHistory";
import "./JdcStats.css";

export const jdcNumber=(v:number|null,digits=0)=>v===null?"—":v.toLocaleString("fr-FR",{maximumFractionDigits:digits,minimumFractionDigits:digits});
export const jdcPercent=(v:number|null)=>v===null?"—":jdcNumber(v,1)+" %";

export function JdcMetrics({values}:{values:[string,React.ReactNode][]}) {
  return <div className="jdc-stat-grid">{values.map(([label,value])=><div key={label} className="jdc-stat-tile"><small>{label}</small><strong>{value??"—"}</strong></div>)}</div>;
}

export function JdcPhases({scores,label}:{scores:(number|null)[];label:string}) {
  return <section className="jdc-stat-card"><h3>{label}</h3>{JDC_PHASES.map((p,i)=>{
    const score=scores[i]??null,max=JDC_PHASE_MAX[i]!;
    return <div className="jdc-stat-phase" key={p.phase}><div><b>{p.phase} · {p.title} {p.range}</b><strong>{jdcNumber(score)} / {max}</strong></div><div className="jdc-stat-track" role="progressbar" aria-label={p.title+" "+p.range} aria-valuemax={max} aria-valuemin={0} aria-valuenow={score===null?undefined:Math.min(max,score)}><i style={{width:Math.max(0,Math.min(100,(score??0)/max*100))+"%"}}/></div></div>;
  })}</section>;
}

export default function JdcStatsPanel({records,playerId,go}:{records:any[];playerId:string|null;go?:(tab:string,params?:any)=>void}) {
  const {lang}=useLang(), {theme}=useTheme(), spec=localizedRoundVariant("jdc",lang);
  const [format,setFormat]=React.useState<JdcFormatFilter>("all");
  const matches=React.useMemo(()=>playerId?jdcProfileMatches(records,playerId):[],[records,playerId]);
  const entries=React.useMemo(()=>matches.filter(e=>format==="all"||e.match.format===format),[matches,format]);
  const t=React.useMemo(()=>jdcProfileTotals(entries),[entries]);
  const trend=entries.filter(e=>e.person.score!==null).slice(0,12).reverse();
  return <section className="jdc-stats" style={{"--jdc-accent":theme?.primary||"#54dfff"} as React.CSSProperties}>
    <img className="jdc-stats-ticker" src={spec.tickerSrc} alt="JDC"/>
    <nav className="jdc-stat-tabs" aria-label="Format JDC">{(["all","duel","multi","teams"] as const).map(f=><button key={f} type="button" aria-pressed={format===f} onClick={()=>setFormat(f)}>{f==="all"?"TOUS":f.toUpperCase()}</button>)}</nav>
    {!playerId?<p>Sélectionnez un profil.</p>:!entries.length?<p>Aucune partie JDC Arcade terminée pour ce profil dans ce format.</p>:<>
      <section className="jdc-stat-card jdc-stat-record"><small>RECORD PERSONNEL JDC</small><strong>{jdcNumber(t.record)} <small> / {JDC_MAX_SCORE}</small></strong><div className="jdc-stat-track"><i style={{width:Math.min(100,(t.record??0)/JDC_MAX_SCORE*100)+"%"}}/></div></section>
      <JdcMetrics values={[["PARTIES",t.matches],["VICTOIRES",t.wins],["ÉGALITÉS",t.draws],["TAUX DE VIC.",jdcPercent(t.knownOutcomes?100*t.wins/t.knownOutcomes:null)],["MOY. PAR PARTIE",jdcNumber(t.mean,1)],["BEST VOLÉE JDC",jdcNumber(t.bestVisit)],["CIBLES TOUCHÉES",jdcPercent(t.hitRate)],["DOUBLES CIBLÉS",jdcPercent(t.doubleRate)],["BULL CIBLÉ",jdcPercent(t.bullRate)],["SHANGHAI",jdcNumber(t.shanghai)],["DOUBLES RÉUSSIS",jdcNumber(t.doubles)],["BULLS RÉUSSIS",jdcNumber(t.bull)]]}/>
      <JdcPhases scores={t.phaseBest} label="RECORDS PAR PHASE"/>
      <JdcPhases scores={t.phaseMean} label="MOYENNES PAR PHASE"/>
      <section className="jdc-stat-card"><h3>ÉVOLUTION · {trend.length} DERNIÈRES PARTIES</h3>{trend.length?<div className="jdc-trend" role="list">{trend.map(e=><div key={e.match.id} role="listitem" title={new Date(e.match.date).toLocaleDateString("fr-FR")+" · "+e.person.score+" pts"}><b>{e.person.score}</b><div className="jdc-trend-column"><i style={{height:Math.min(100,(e.person.score??0)/JDC_MAX_SCORE*100)+"%"}}/></div><small>{e.match.date?new Date(e.match.date).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"}):"—"}</small></div>)}</div>:<p>Scores historiques indisponibles.</p>}</section>
      <small className="jdc-stat-note">Parties Arcade uniquement · points et bonus JDC. Les taux utilisent les parties de 19 volées avec données connues ; « — » signifie donnée indisponible.</small>
      <h3>DERNIÈRES PARTIES</h3>
      {entries.slice(0,20).map(({match,person})=><button type="button" className="jdc-stat-match" key={match.id} disabled={!go} onClick={()=>go?.("darts_mode_summary",{rec:match.rec,mode:"jdc",from:"statsHub",playerId})}><span>{match.date?new Date(match.date).toLocaleDateString("fr-FR"):"—"}<small>{match.format.toUpperCase()} · {({win:"VICTOIRE",draw:"ÉGALITÉ",loss:"DÉFAITE",unknown:"TERMINÉE"})[jdcOutcome(match,person)]}</small></span><strong>{jdcNumber(person.score)} PTS</strong></button>)}
    </>}
  </section>;
}
