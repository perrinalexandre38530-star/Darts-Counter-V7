import * as React from "react";
import JdcStatsPanel,{JdcMetrics,jdcNumber,jdcPercent} from "./JdcStatsPanel";
import {useLang} from "../contexts/LangContext";
import {useTheme} from "../contexts/ThemeContext";
import type {RaceMode} from "../lib/scoreRace/engine";
import {raceProfileMatches,raceProfileTotals,preferred170StatsVariant,type RaceProfileFormat,type RaceVariant} from "../lib/scoreRace/raceHistory";
import {localizedRoundVariant} from "../lib/simpleRounds/variants";
import "./JdcStats.css";

type Props={mode:RaceMode|"jdc";records:any[];playerId:string|null;go?:(tab:string,params?:any)=>void};
function RaceStatsPanel({mode,records,playerId,go}:Omit<Props,"mode">&{mode:RaceMode}){
 const {lang}=useLang(),{theme}=useTheme(),spec=localizedRoundVariant(mode,lang);
 const [variantChoice,setVariant]=React.useState<Exclude<RaceVariant,"happy">|null>(null);
 const [format,setFormat]=React.useState<"all"|RaceProfileFormat>("all");
 const [scope,setScope]=React.useState<"all"|"arcade"|"competition">("all");
 const all=React.useMemo(()=>playerId?raceProfileMatches(records,mode,playerId):[],[records,mode,playerId]);
 const variant=preferred170StatsVariant(all,variantChoice);
 const entries=React.useMemo(()=>all.filter(e=>(mode==="happy_mille"||e.variant===variant)&&(format==="all"||e.format===format)&&(scope==="all"||(scope==="competition")===e.competition)),[all,mode,variant,format,scope]);
 const t=React.useMemo(()=>raceProfileTotals(entries),[entries]);
 const checkout=mode==="game_170"&&variant==="checkout",exact=mode==="game_170"&&!checkout;
 const unit=checkout?"170 FERMÉS":exact?"170 EXACTS":"PTS";
 const trend=entries.filter(e=>e.score!==null).slice(0,12).reverse();
 const highest=Math.max(1,...trend.map(e=>e.score??0));
 const formatLabel={all:"TOUS",duel:"DUEL",multi:"MULTI",teams:"DOUBLES"};
 const values:[string,React.ReactNode][]=[
  ["PARTIES",t.matches],["VICTOIRES",t.wins],["ÉGALITÉS",t.draws],["DÉFAITES",t.losses],["TAUX DE VIC.",jdcPercent(t.winRate)],["VOLÉES",jdcNumber(t.visits)],
  [checkout?"170 FERMÉS":exact?"170 EXACTS":"POINTS CUMULÉS",jdcNumber(t.score)],["MOY. PAR PARTIE",jdcNumber(t.mean,1)],["FLÉCHETTES",jdcNumber(t.darts)],["MOY. 3D BRUTE",jdcNumber(t.avg3,1)],["BEST VOLÉE",jdcNumber(t.bestVisit)],["POINTS LANCÉS",jdcNumber(t.rawPoints)],
  ...(exact?[["TAUX 170 EXACT",jdcPercent(t.successRate)] as [string,React.ReactNode]]:[]),
  ...(checkout?[["POINTS VALIDÉS",jdcNumber(t.credited)],["BUSTS",jdcNumber(t.busts)],["170 · MIN. DARTS (SOLO)",jdcNumber(t.fastestClosure)]] as [string,React.ReactNode][]:[["BEST LEG",jdcNumber(t.bestLeg)],["LEGS GAGNÉS",jdcNumber(t.legsWon)],["SETS GAGNÉS",jdcNumber(t.setsWon)]] as [string,React.ReactNode][])
 ];
 return <section className="jdc-stats mss-score-race-stats" style={{"--jdc-accent":theme?.primary||"#f6c256"} as React.CSSProperties}>
  {spec.tickerSrc?<img className="jdc-stats-ticker" src={spec.tickerSrc} alt={spec.title}/>:<h2>{spec.title}</h2>}
  {mode==="game_170"&&<nav className="jdc-stat-tabs" aria-label="Variante 170">{(["exact","checkout"] as const).map(v=><button type="button" key={v} onClick={()=>setVariant(v)} aria-pressed={variant===v}>{v==="exact"?"170 EXACT":"170 À FERMER · DO"} · {all.filter(e=>e.variant===v).length}</button>)}</nav>}
  <nav className="jdc-stat-tabs" aria-label="Format">{(["all","duel","multi","teams"] as const).map(f=><button type="button" key={f} onClick={()=>setFormat(f)} aria-pressed={format===f}>{formatLabel[f]}</button>)}</nav>
  <nav className="jdc-stat-tabs" aria-label="Origine des parties">{(["all","arcade","competition"] as const).map(f=><button type="button" key={f} onClick={()=>setScope(f)} aria-pressed={scope===f}>{f==="all"?"TOUTES":f==="arcade"?"ARCADE":"COMPÉTITIONS"}</button>)}</nav>
  {!playerId?<p>Sélectionnez un profil.</p>:!entries.length?<p>Aucune partie terminée pour ce profil dans ces filtres.</p>:<>
   <section className="jdc-stat-card jdc-stat-record"><small>RECORD PERSONNEL · PAR PARTIE</small><strong>{jdcNumber(t.record)} <small>{unit}</small></strong><small>Score individuel, même en doubles</small></section>
   <JdcMetrics values={values}/>
   <section className="jdc-stat-card"><h3>IMPACTS · VOLÉES DÉTAILLÉES</h3><JdcMetrics values={[["SIMPLES",jdcNumber(t.hitCounts.singles)],["DOUBLES",jdcNumber(t.hitCounts.doubles)],["TRIPLES",jdcNumber(t.hitCounts.triples)],["BULL 25",jdcNumber(t.hitCounts.bulls)],["BULL 50",jdcNumber(t.hitCounts.dbulls)],["MISS",jdcNumber(t.hitCounts.misses)]]}/><small>{t.detailedMatches}/{t.matches} parties avec impacts complets · aucune fléchette inventée{t.scoreOnly!==null&&t.scoreOnly>0?" · "+t.scoreOnly+" volées saisies en score seul":""}</small></section>
   <section className="jdc-stat-card"><h3>ÉVOLUTION · {trend.length} DERNIÈRES PARTIES</h3>{trend.length?<div className="jdc-trend" role="list">{trend.map(e=><div key={e.id} role="listitem" title={jdcNumber(e.score)+" "+unit}><b>{jdcNumber(e.score)}</b><div className="jdc-trend-column"><i style={{height:100*(e.score??0)/highest+"%"}}/></div><small>{e.date?new Date(e.date).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"}):"—"}</small></div>)}</div>:<p>Scores historiques indisponibles.</p>}</section>
   <small className="jdc-stat-note">Parties Arcade et compétitions terminées, hors parties rapides. « — » = donnée indisponible. Moyenne 3D : {t.avgMatches}/{t.matches} parties exploitables. Victoires : {t.knownOutcomes}/{t.matches} résultats connus.</small>
   <h3>DERNIÈRES PARTIES</h3>
   {entries.slice(0,20).map(e=><button type="button" className="jdc-stat-match" key={e.id} disabled={!go} onClick={()=>go?.("darts_mode_summary",{rec:e.rec,mode,from:"statsHub",playerId})}><span>{e.date?new Date(e.date).toLocaleDateString("fr-FR"):"—"}<small>{formatLabel[e.format]} · {e.competition?"COMPÉTITION · ":""}{({win:"VICTOIRE",draw:"ÉGALITÉ",loss:"DÉFAITE",unknown:"TERMINÉE"})[e.outcome]}</small></span><strong>{jdcNumber(e.score)} {unit}</strong></button>)}
  </>}
 </section>;
}
export default function ScoreRaceStatsPanel(props:Props){
 return props.mode==="jdc"?<JdcStatsPanel records={props.records} playerId={props.playerId} go={props.go}/>:<RaceStatsPanel {...props} mode={props.mode}/>;
}
