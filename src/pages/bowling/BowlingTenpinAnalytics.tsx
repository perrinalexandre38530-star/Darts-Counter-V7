import React from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ResponsiveChartBox from "../../components/ResponsiveChartBox";
import SparklinePro from "../../components/SparklinePro";
import { useLang } from "../../contexts/LangContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { aggregateTenpin,bakerMemberStats } from "../../engine/bowling/bowlingHistory";
import type { BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import type { BowlingSession } from "../../engine/bowling/bowlingTeams";
import type { Store } from "../../lib/types";
import { tenpinColors, tenpinProgression } from "./bowlingPresentation";
import { premiumTenpinMetrics, tenpinRecordHolders } from "./bowlingPremiumStats";
import { TenpinAvatar } from "./BowlingTenpinReport";
import { chunks, TenpinIconNav, TenpinPages, useTenpinPageSize } from "./TenpinPremiumUI";

const tooltipStyle={background:"#111827",border:"1px solid #48546a",borderRadius:10,color:"#fff"};
const marks=["#71e6a1","#64dafa","#f6b967"];
const display=(n:number|null|undefined,suffix="")=>n==null?"–":n+suffix;
type MetricKey=keyof ReturnType<typeof premiumTenpinMetrics>;
type StatTab="summary"|"progress"|"distribution"|"compare"|"records";
const colorStyle=(color:string|undefined)=>({"--player-color":color??"#fff"} as React.CSSProperties);

export default function BowlingTenpinAnalytics({session,view,gameId,store}:{session:BowlingSession;view:BowlingMatchView;gameId?:string;store?:Store}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr"),tr=(a:string,b:string)=>fr?a:b;
  const [tab,setTab]=React.useState<StatTab>("summary"),[selected,setSelected]=React.useState(session.match.players[0]?.id??"");
  const variant=session.match.rules?.variant??"classic";
  const [recordScope,setRecordScope]=React.useState<"match"|"history">("match");
  const [historic,setHistoric]=React.useState<ReturnType<typeof aggregateTenpin>>([]);
  const [status,setStatus]=React.useState<"loading"|"ready"|"error">("loading");
  React.useEffect(()=>{
    if(tab!=="records"||recordScope!=="history")return;
    let cancelled=false;const scope=getStorageUser();setStatus("loading");setHistoric([]);
    void (async()=>{try{const rows=await History.list();if(getStorageUser()!==scope)throw new Error("account changed");if(!cancelled){setHistoric(aggregateTenpin(rows.filter(r=>String(r.id)!==gameId),variant));setStatus("ready");}}
      catch{if(!cancelled)setStatus("error");}})();
    return()=>{cancelled=true;};
  },[tab,recordScope,gameId,variant]);
  const colors=tenpinColors(session),stats=view.players.map(p=>({id:p.player.id,name:p.player.name,...premiumTenpinMetrics(p.game)}));
  const row=view.players.find(p=>p.player.id===selected)??view.players[0]!,stat=stats.find(p=>p.id===row.player.id)!;
  const size=useTenpinPageSize(6,3),recordSize=useTenpinPageSize(3,1),chartHeight=useTenpinPageSize(250,148,210);
  const metrics:{key:MetricKey;label:string;suffix?:string}[]=[
    {key:"score",label:tr("Score confirmé","Confirmed score")},{key:"frames",label:tr("Frames terminées","Completed frames")},{key:"closed",label:tr("Frames fermées","Closed frames")},{key:"closedRate",label:tr("Taux de fermeture","Closed rate"),suffix:" %"},
    {key:"strikes",label:"Strikes"},{key:"strikeRate",label:tr("Taux de strike","Strike rate"),suffix:" %"},{key:"spares",label:"Spares"},{key:"spareRate",label:tr("Conversion spare","Spare conversion"),suffix:" %"},{key:"opens",label:tr("Frames ouvertes","Open frames")},
    {key:"firstAvg",label:tr("Moyenne 1re boule","First ball average")},{key:"pinAvg",label:tr("Quilles/lancer","Pins per roll")},{key:"pins",label:tr("Quilles abattues","Pins knocked down")},{key:"rolls",label:tr("Lancers","Rolls")},{key:"gutters",label:tr("Gouttières","Gutters")},{key:"fouls",label:tr("Fautes","Fouls")},{key:"bonus",label:tr("Bonus joués","Bonus rolls")},
    {key:"averageFrame",label:tr("Moyenne frame confirmée","Confirmed frame average")},{key:"regularity",label:tr("Écart-type frame (bas = régulier)","Frame SD (lower = steadier)")},{key:"bestFrame",label:tr("Meilleure frame confirmée","Best confirmed frame")},{key:"longest",label:tr("Série maximale","Longest streak")},{key:"doubles",label:"Doubles"},{key:"turkeys",label:"Turkeys"},{key:"fourPlus",label:"4+ strikes"}
  ];
  if(variant==="no-tap-9"||variant==="no-tap-8")metrics.push({key:"actualStrikes",label:tr("Strikes réels","Actual strikes")},{key:"awardedStrikes",label:tr("Strikes accordés","Awarded strikes")});
  if(variant==="handicap")metrics.push({key:"handicap",label:"Handicap"},{key:"adjustedScore",label:tr("Score compensé","Adjusted score")});
  const cards=(items:[string,React.ReactNode][])=> <div className="tenpin-analytics-kpis">{items.map(([name,value])=><div key={name}><small>{name}</small><b>{value}</b></div>)}</div>;
  const playerPicker=<div className="tenpin-analytics-players tenpin-player-picker" onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}>{view.players.map(p=><button type="button" key={p.player.id} aria-pressed={p.player.id===row.player.id} style={colorStyle(colors[p.player.id])} onClick={()=>setSelected(p.player.id)}><TenpinAvatar id={p.player.id} name={p.player.name} store={store} size={26}/><span>{p.player.name}</span></button>)}</div>;
  const header=(s:typeof stats[number])=><div className="tenpin-compare-player" style={colorStyle(colors[s.id])}><TenpinAvatar id={s.id} name={s.name} store={store} size={42}/><strong>{s.name}</strong><b>{s.score}</b></div>;
  const compare=(group:typeof metrics)=>{
    const value=(s:typeof stats[number],m:typeof metrics[number],side?:string)=>{
      const v=s[m.key],max=Math.max(1,...stats.map(p=>p[m.key]??0));
      return <div className={"tenpin-compare-value "+(side??"")} style={colorStyle(colors[s.id])}><b>{display(v,m.suffix)}</b>{v!==null&&<div className="tenpin-compare-track"><i style={{width:(100*v/max)+"%"}}/></div>}</div>;
    };
    if(stats.length===2)return <section className="tenpin-duel-comparison"><div className="tenpin-duel-row tenpin-duel-head">{header(stats[0]!)}<span>{tr("COMPARAISON","COMPARISON")}</span>{header(stats[1]!)}</div>{group.map(m=><div key={m.key} className="tenpin-duel-row">{value(stats[0]!,m,"left")}<strong>{m.label}</strong>{value(stats[1]!,m,"right")}</div>)}</section>;
    return <div className="tenpin-compare-scroll" tabIndex={0} role="region" aria-label={tr("Colonnes joueurs, défilement horizontal","Player columns, horizontal scroll")} onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}><table className="tenpin-compare-table"><thead><tr><th scope="col">{tr("STATISTIQUES","STATISTICS")}</th>{stats.map(s=><th key={s.id} scope="col">{header(s)}</th>)}</tr></thead><tbody>{group.map(m=><tr key={m.key}><th scope="row">{m.label}</th>{stats.map(s=><td key={s.id}>{value(s,m)}</td>)}</tr>)}</tbody></table></div>;
  };
  const lastFrame=Math.max(1,...view.players.map(p=>p.game.frames.filter(f=>f.rolls.length).length));
  const progression=tenpinProgression(view).slice(0,lastFrame).map(p=>({frame:p.frame,...Object.fromEntries(p.scores.map((n,i)=>["p"+i,n]))}));
  const yMax=Math.min(300,Math.max(30,Math.ceil(Math.max(0,...stats.map(s=>s.score))/30)*30));
  const bars=stats.map(s=>({name:s.name,id:s.id,score:s.score}));
  const dist=[{name:"Strike",value:row.game.frames.filter(f=>f.complete&&f.kind==="strike").length},{name:"Spare",value:row.game.frames.filter(f=>f.complete&&f.kind==="spare").length},{name:tr("Ouverte","Open"),value:stat.opens}];
  const box=(label:string,child:React.ReactNode,note?:string)=><section className="tenpin-chart-card tenpin-chart-page"><h3>{label}</h3>{child}{note&&<small>{note}</small>}</section>;
  const recordCard=(title:string,holders:{id:string;name:string;value:number|null}[],suffix="")=><article key={title} className="tenpin-record-card"><h3>{title}</h3>{holders.length?<div className="tenpin-record-holders" onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}>{holders.map(h=><div key={h.id} style={colorStyle(colors[h.id])}><TenpinAvatar id={h.id} name={h.name} store={store} size={44}/><span>{h.name}</span><b>{display(h.value===null?null:Math.round(h.value*10)/10,suffix)}</b></div>)}</div>:<small>{tr("Aucune donnée","No data")}</small>}</article>;
  const recordMetrics:MetricKey[]=["score","bestFrame","strikes","spares","longest","closed","firstAvg","doubles","turkeys","fourPlus"];
  if(variant==="no-tap-9"||variant==="no-tap-8")recordMetrics.push("actualStrikes","awardedStrikes");
  if(variant==="handicap")recordMetrics.push("adjustedScore");
  const matchRecords=recordMetrics.map(key=>{const m=metrics.find(m=>m.key===key)!;return recordCard(m.label,tenpinRecordHolders(stats.filter(s=>s.rolls&&(key!=="score"||s.averageFrame!==null)).map(s=>({id:s.id,name:s.name,value:s[key]}))),m.suffix);});
  const eligible=historic.filter(h=>stats.some(s=>s.id===h.id)),historicRecord=eligible.find(h=>h.id===row.player.id);
  const historyRecords=[{label:tr("Meilleur score historique","Historical high game"),key:"high"},{label:tr("Meilleure moyenne","Highest average"),key:"average"},{label:tr("Parties parfaites","Perfect games"),key:"perfect"},{label:tr("Parties sans frame ouverte","Clean games"),key:"clean"},{label:tr("Victoires","Wins"),key:"wins"},{label:tr("Parties jouées","Games played"),key:"games"}] as const;
  const historyCards=[...historyRecords,...(variant==="handicap"?[{label:tr("Record compensé","Adjusted high"),key:"adjustedHigh" as const},{label:tr("Moyenne compensée","Adjusted average"),key:"adjustedAverage" as const}]:variant==="no-tap-9"||variant==="no-tap-8"?[{label:tr("Strikes réels","Actual strikes"),key:"actualStrikes" as const},{label:tr("Strikes accordés","Awarded strikes"),key:"awardedStrikes" as const}]:[])].map(m=>recordCard(m.label,tenpinRecordHolders(eligible.map(h=>({id:h.id,name:h.name,value:h[m.key]})))));
  const members=bakerMemberStats(session).filter(m=>m.teamId===row.player.id);
  const nav=[{id:"summary",label:tr("Résumé","Summary"),icon:"summary"},{id:"progress",label:tr("Évolution","Progress"),icon:"progress"},{id:"distribution",label:tr("Répartition","Breakdown"),icon:"distribution"},{id:"compare",label:tr("Comparer","Compare"),icon:"compare"},{id:"records",label:"Records",icon:"records"}] as const;
  let content:React.ReactNode;
  if(tab==="summary")content=<>{playerPicker}<TenpinPages pages={[...chunks(metrics,size).map(group=>cards(group.map(m=>[m.label,display(stat[m.key],m.suffix)]))),...members.map(m=>box(m.name,<><TenpinAvatar id={m.id} name={m.name} store={store} size={44}/>{cards([["Frames",m.frames],[tr("Lancers","Rolls"),m.rolls],[tr("Quilles réelles","Actual pins"),m.pins],["Strikes",m.strikes],["Spares",m.spares],[tr("Fautes","Fouls"),m.fouls]])}</>,tr("Contribution individuelle · score partagé par équipe","Individual execution · shared team score")))]}/></>;
  else if(tab==="progress")content=<TenpinPages pages={[
    box(tr("Évolution du score cumulé","Cumulative progression"),<ResponsiveChartBox minHeight={chartHeight}><ResponsiveContainer width="100%" height="100%"><LineChart data={progression} margin={{top:8,right:12,bottom:0,left:-14}}><CartesianGrid stroke="#ffffff13" strokeDasharray="3 4"/><XAxis dataKey="frame" tick={{fill:"#aab8cf",fontSize:11}}/><YAxis domain={[0,yMax]} tick={{fill:"#aab8cf",fontSize:10}}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/>{view.players.map((p,i)=><Line key={p.player.id} dataKey={"p"+i} name={p.player.name} stroke={colors[p.player.id]} strokeWidth={2.5} dot={{r:3}} connectNulls={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer></ResponsiveChartBox>,tr("Bonus en attente : points absents de la courbe.","Pending bonuses omitted.")),
    ...chunks(bars,Math.max(3,recordSize+2)).map(group=>box(tr("Scores confirmés","Confirmed scores"),<ResponsiveChartBox minHeight={chartHeight}><ResponsiveContainer width="100%" height="100%"><BarChart data={group} layout="vertical" margin={{left:8,right:15}}><XAxis type="number" domain={[0,yMax]} tick={{fill:"#aab8cf",fontSize:10}}/><YAxis type="category" dataKey="name" width={85} tick={{fill:"#e5e8f0",fontSize:11}}/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="score" name="Score" radius={[0,6,6,0]} isAnimationActive={false}>{group.map(b=><Cell key={b.id} fill={colors[b.id]}/>)}</Bar></BarChart></ResponsiveContainer></ResponsiveChartBox>))
  ]}/>;
  else if(tab==="distribution")content=<>{playerPicker}<TenpinPages key={selected} pages={[
    box(tr("Répartition des frames terminées","Completed frame distribution"),stat.frames?<><ResponsiveChartBox minHeight={Math.min(chartHeight,190)}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={dist} dataKey="value" nameKey="name" innerRadius="47%" outerRadius="76%" paddingAngle={3} isAnimationActive={false}>{dist.map((d,i)=><Cell key={d.name} fill={marks[i]}/>)}</Pie><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/></PieChart></ResponsiveContainer></ResponsiveChartBox>{cards(dist.map(d=>[d.name,d.value]))}</>:<p>{tr("Aucune frame terminée.","No completed frames.")}</p>),
    box(tr("Précision et régularité","Accuracy and consistency"),cards(metrics.filter(m=>["closedRate","strikeRate","spareRate","firstAvg","pinAvg","regularity"].includes(m.key)).map(m=>[m.label,display(stat[m.key],m.suffix)])))
  ]}/></>;
  else if(tab==="compare")content=<TenpinPages pages={chunks(metrics,size).map(compare)}/>;
  else content=<><div className="tenpin-record-scope"><button aria-pressed={recordScope==="match"} onClick={()=>setRecordScope("match")}>{tr("PARTIE","MATCH")}</button><button aria-pressed={recordScope==="history"} onClick={()=>setRecordScope("history")}>{tr("HISTORIQUE","HISTORY")}</button></div>{recordScope==="match"?<TenpinPages key="match" pages={chunks(matchRecords,recordSize).map(group=><div className="tenpin-record-list">{group}</div>)}/>:status==="loading"?<p role="status">{tr("Chargement…","Loading…")}</p>:status==="error"?<p role="alert">{tr("Historique indisponible.","History unavailable.")}</p>:!eligible.length?<p>{tr("Aucune autre partie terminée.","No other finished match.")}</p>:<>{playerPicker}<TenpinPages key={"historic-"+selected} pages={[...chunks(historyCards,recordSize).map(group=><div className="tenpin-record-list">{group}</div>),box(tr("20 dernières parties du joueur","Player's last 20 games"),historicRecord?<>{cards([[tr("Record","High game"),historicRecord.high],[tr("Moyenne","Average"),historicRecord.average.toFixed(1)]])}{historicRecord.points.length>1&&<SparklinePro points={historicRecord.points.slice(-20).map(p=>({x:p.date,y:p.score}))} height={95}/>}<div className="tenpin-history-points">{historicRecord.points.slice(-20).map((p,i)=><span key={i} title={new Date(p.date).toLocaleDateString()}>{p.score}</span>)}</div></>:<p>{tr("Aucune donnée pour ce profil.","No data for this profile.")}</p>,tr("Autres parties terminées de cette variante uniquement.","Other finished games of this variant only."))]}/></>}</>;
  return <div className="tenpin-analytics tenpin-p8-analytics"><div className="tenpin-analytics-page" key={tab}>{content}</div><TenpinIconNav<StatTab> items={nav} active={tab} onChange={setTab} label={tr("Statistiques","Statistics")}/></div>;
}
