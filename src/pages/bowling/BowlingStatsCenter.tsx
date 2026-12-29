import React from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ResponsiveChartBox from "../../components/ResponsiveChartBox";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { x01PlayerColors } from "../../lib/x01v3/x01PlayerColors";
import type { Store } from "../../lib/types";
import { BOWLING_VARIANTS, bowlingVariantName, normalizeBowlingVariant } from "../../engine/bowling/bowlingEngine";
import { readBowlingStatsMatches } from "./bowlingStatsRead";
import BowlingSportHeader from "./BowlingSportHeader";
import { TenpinAvatar } from "./BowlingTenpinReport";
import { chunks, TenpinIconNav, TenpinPages, useTenpinPageSize, TenpinIcon } from "./TenpinPremiumUI";
import { bowlingPeriodMatches, bowlingProfileStats, bowlingRank, bowlingProgress, bowlingScoreBands, type BowlingStatsMatch, type BowlingProfileStats, type BowlingPeriod, type BowlingSubject, type BowlingRankingMetric } from "./bowlingStatsCenterData";
import "./bowlingStatsCenter.css";

type Tab="summary"|"progress"|"distribution"|"compare"|"records"|"ranking"|"history";
type Metric={label:string;value:(p:BowlingProfileStats)=>number|null;decimals?:number;suffix?:string};
const chartTooltip={background:"#111827",border:"1px solid #48546a",borderRadius:10,color:"#fff"};
const marks=["#71e6a1","#64dafa","#f6b967","#ad8aff","#f981a5"];
const colorStyle=(color:string)=>({"--player-color":color} as React.CSSProperties);
const format=(v:number|null|undefined,decimals=0,suffix="")=>v==null?"—":v.toFixed(decimals)+suffix;
const fmtMetric=(m:Metric,p:BowlingProfileStats)=>format(m.value(p),m.decimals,m.suffix);

export default function BowlingStatsCenter({store,go,params}:{store?:Store;go:(to:string,params?:any)=>void;params:any}){
  const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr"),tr=(a:string,b:string)=>fr?a:b;
  const scope=getStorageUser();
  const [data,setData]=React.useState<{scope:typeof scope;matches:BowlingStatsMatch[]}|null>(null);
  const all=React.useMemo(()=>data&&data.scope===scope?data.matches:[],[data,scope]);
  const [loading,setLoading]=React.useState(true),[error,setError]=React.useState(false),[reload,setReload]=React.useState(0);
  const [variant,setVariant]=React.useState(()=>normalizeBowlingVariant(params?.bowlingVariant));
  const [period,setPeriod]=React.useState<BowlingPeriod>(["30","90","365"].includes(params?.period)?params.period:"all");
  const [bakerView,setBakerView]=React.useState<"team"|"member">(params?.bakerView==="member"?"member":"team");
  const [selected,setSelected]=React.useState(String(params?.playerId??store?.activeProfileId??""));
  const [tab,setTab]=React.useState<Tab>(["summary","progress","distribution","compare","records","ranking","history"].includes(params?.view)?params.view:"summary");
  const [rankMetric,setRankMetric]=React.useState<BowlingRankingMetric>(params?.bowlingVariant==="handicap"?"adjustedAverage":"average");
  const [compareIds,setCompareIds]=React.useState<string[]>([]);
  const [recordScope,setRecordScope]=React.useState<"profile"|"all">("all");
  const [historyScope,setHistoryScope]=React.useState<"profile"|"all">(params?.historyScope==="all"?"all":"profile");
  React.useEffect(()=>{if(params?.playerId!=null)setSelected(String(params.playerId));if(params?.view==="ranking")setTab("ranking");},[params?.playerId,params?.view]);
  const subject:BowlingSubject=variant==="baker"?bakerView:"player";
  const height=useTenpinPageSize(245,120,180),rowsPerPage=useTenpinPageSize(6,2,4),metricCount=useTenpinPageSize(6,3,4),recordCount=useTenpinPageSize(3,1,2);
  React.useEffect(()=>{
    let cancelled=false;setLoading(true);setError(false);setData(null);
    void (async()=>{try{
      const records=await History.list();
      if(cancelled||getStorageUser()!==scope)return;
      const matches=await readBowlingStatsMatches(records,scope,()=>!cancelled);
      if(!cancelled&&getStorageUser()===scope)setData({scope,matches});
    }catch{if(!cancelled)setError(true);}finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};
  },[scope,reload]);
  React.useEffect(()=>{let timer:number|undefined;const refresh=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>setReload(n=>n+1),500);};window.addEventListener("dc-history-updated",refresh);return()=>{window.removeEventListener("dc-history-updated",refresh);window.clearTimeout(timer);};},[]);
  const matches=React.useMemo(()=>bowlingPeriodMatches(all,variant,period),[all,variant,period]);
  const rows=React.useMemo(()=>bowlingProfileStats(matches,subject),[matches,subject]);
  const profiles=React.useMemo(()=>{
    const map=new Map(rows.map(p=>[p.id,p.name]));
    if(subject!=="team")for(const p of store?.profiles??[])if(p.id)map.set(String(p.id),p.name??String(p.id));
    return [...map].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name));
  },[rows,subject,store?.profiles]);
  const chosen=profiles.some(p=>p.id===selected)?selected:subject==="team"?profiles[0]?.id??"":profiles.some(p=>p.id===String(store?.activeProfileId))?String(store?.activeProfileId):profiles[0]?.id??"";
  const profile=rows.find(p=>p.id===chosen);
  const isMember=subject==="member",isHandicap=variant==="handicap",noTap=variant==="no-tap-9"||variant==="no-tap-8";
  const scoreMetric:BowlingRankingMetric=isMember?"pinAverage":isHandicap?"adjustedAverage":"average";
  const rankingChoices:{id:BowlingRankingMetric;label:string}[]=[
    {id:scoreMetric,label:isMember?tr("Quilles/lancer","Pins/roll"):isHandicap?tr("Moyenne compensée","Adjusted average"):tr("Moyenne","Average")},
    ...(!isMember?[{id:(isHandicap?"adjustedHigh":"high") as BowlingRankingMetric,label:isHandicap?tr("Record compensé","Adjusted high"):tr("Record","High game")}]:[]),
    {id:"winRate",label:tr("Taux de victoire","Win rate")},{id:"games",label:tr("Parties","Games")},...(!isMember?[{id:"streak" as const,label:tr("Série maximale","Longest streak")}]:[])
  ];
  const effectiveRank=rankingChoices.some(c=>c.id===rankMetric)?rankMetric:scoreMetric;
  const validCompare=compareIds.filter(id=>rows.some(p=>p.id===id));
  const defaultCompare=[...(profile?[profile]:[]),...rows.filter(p=>p.id!==profile?.id)].slice(0,2).map(p=>p.id);
  const compared=(validCompare.length?validCompare:defaultCompare).map(id=>rows.find(p=>p.id===id)!).filter(Boolean);
  const colors=x01PlayerColors("bowling-center-"+variant,tab==="compare"?compared.map(r=>r.id):rows.map(r=>r.id));
  const color=(id:string)=>colors[id]??theme.primary;
  const dateLabel=(date:number)=>date?new Date(date).toLocaleDateString(fr?"fr-FR":"en-GB"):"—";
  const metrics:Metric[]=[
    {label:tr("Parties","Games"),value:p=>p.games},{label:tr("Victoires (ex æquo inclus)","Wins (ties included)"),value:p=>p.wins},{label:tr("Victoires % (hors solo)","Win rate (excl. solo)"),value:p=>p.winRate,decimals:1,suffix:" %"},
    ...(!isMember?[{label:tr("Moyenne brute","Raw average"),value:(p:BowlingProfileStats)=>p.average,decimals:1},{label:tr("Meilleur score brut","Raw high game"),value:(p:BowlingProfileStats)=>p.high},{label:tr("Moyenne 5 dernières","Last 5 average"),value:(p:BowlingProfileStats)=>p.recent,decimals:1},{label:tr("Écart-type scores","Score deviation"),value:(p:BowlingProfileStats)=>p.regularity,decimals:1}]:[]),
    ...(isHandicap?[{label:tr("Moyenne compensée","Adjusted average"),value:(p:BowlingProfileStats)=>p.adjustedAverage,decimals:1},{label:tr("Record compensé","Adjusted high"),value:(p:BowlingProfileStats)=>p.adjustedHigh}]:[]),
    {label:tr("Frames jouées","Frames played"),value:p=>p.frames},{label:tr("Strikes crédités","Credited strikes"),value:p=>p.strikes},
    ...(noTap?[{label:tr("Strikes réels","Actual strikes"),value:(p:BowlingProfileStats)=>p.actual},{label:tr("Strikes accordés","Awarded strikes"),value:(p:BowlingProfileStats)=>p.awarded}]:[]),
    ...(!isMember?[{label:tr("Taux de strike","Strike rate"),value:(p:BowlingProfileStats)=>p.strikeRate,decimals:1,suffix:" %"},{label:tr("Conversion spare","Spare conversion"),value:(p:BowlingProfileStats)=>p.spareRate,decimals:1,suffix:" %"},{label:tr("Frames ouvertes","Open frames"),value:(p:BowlingProfileStats)=>p.opens},{label:tr("Moyenne 1re boule","First ball average"),value:(p:BowlingProfileStats)=>p.firstAverage,decimals:1}]:[]),
    {label:"Spares",value:p=>p.spares},{label:tr("Quilles réelles","Actual pins"),value:p=>p.pins},{label:tr("Quilles/lancer","Pins/roll"),value:p=>p.pinAverage,decimals:1},{label:tr("Lancers","Rolls"),value:p=>p.rolls},{label:tr("Fautes","Fouls"),value:p=>p.fouls},
    ...(!isMember?[{label:tr("Gouttières","Gutters"),value:(p:BowlingProfileStats)=>p.gutters},{label:tr("Série de strikes","Strike streak"),value:(p:BowlingProfileStats)=>p.streak},{label:tr("Parties à 300","300 games"),value:(p:BowlingProfileStats)=>p.perfect},{label:tr("Parties sans frame ouverte","Clean games"),value:(p:BowlingProfileStats)=>p.clean}]:[])
  ];
  const nav=[{id:"summary",icon:"summary",label:tr("Résumé","Summary")},{id:"progress",icon:"progress",label:tr("Évolution","Progress")},{id:"distribution",icon:"distribution",label:tr("Répartition","Breakdown")},{id:"compare",icon:"compare",label:tr("Comparer","Compare")},{id:"records",icon:"records",label:"Records"},{id:"ranking",icon:"ranking",label:tr("Classement","Ranking")},{id:"history",icon:"history",label:tr("Historique","History")}] as const;
  const changeVariant=(v:string)=>{setVariant(normalizeBowlingVariant(v));setCompareIds([]);setRankMetric(v==="handicap"?"adjustedAverage":"average");setSelected(String(store?.activeProfileId??""));};
  const pagesKey=[variant,period,subject,chosen,tab,effectiveRank,historyScope,recordScope,compareIds.join("|")].join("/");
  const noData=<div className="bsc-empty">{tr("Aucune partie terminée pour cette sélection.","No finished games for this selection.")}</div>;
  const chart=(title:string,body:React.ReactNode,note?:string)=><section className="tenpin-chart-card tenpin-chart-page bsc-chart"><h3>{title}</h3>{body}{note&&<small>{note}</small>}</section>;
  const kpis=(group:Metric[],p:BowlingProfileStats)=><div className="tenpin-analytics-kpis">{group.map(m=><div key={m.label}><small>{m.label}</small><b>{fmtMetric(m,p)}</b></div>)}</div>;
  const page=(items:React.ReactNode[],labels?:string[])=><TenpinPages key={pagesKey} pages={items.length?items:[noData]} labels={labels}/>;
  const hero=(p:BowlingProfileStats)=><div className="bsc-hero" style={colorStyle(color(p.id))}><TenpinAvatar id={p.id} name={p.name} store={store} size={48}/><div><strong>{p.name}</strong><small>{p.games} {tr("parties","games")} · {isMember?tr("Contribution Baker","Baker contribution"):bowlingVariantName(variant)}</small></div><b>{format(p[scoreMetric],1)}</b></div>;
  const history=()=>go("bowling_tenpin_history",{precisionSport:"bowling"});
  const detail=(id:string)=>go("bowling_tenpin_detail",{precisionSport:"bowling",matchId:id,statsReturn:{bowlingVariant:variant,period,playerId:chosen,bakerView,view:tab,historyScope}});
  const comparisonValue=(p:BowlingProfileStats,m:Metric,side="")=>{const value=m.value(p);const max=Math.max(1,...compared.map(r=>m.value(r)??0));return <div className={"tenpin-compare-value "+side} style={colorStyle(color(p.id))}><b>{fmtMetric(m,p)}</b>{value!==null&&<div className="tenpin-compare-track"><i style={{width:Math.max(0,Math.min(100,100*value/max))+"%"}}/></div>}</div>;};
  const compareHeader=(p:BowlingProfileStats)=><div className="tenpin-compare-player" style={colorStyle(color(p.id))}><TenpinAvatar id={p.id} name={p.name} store={store} size={34}/><strong>{p.name}</strong><b>{format(p[scoreMetric],1)}</b></div>;
  const comparison=(group:Metric[])=>compared.length===2?<section className="tenpin-duel-comparison"><div className="tenpin-duel-row tenpin-duel-head">{compareHeader(compared[0]!)}<span>{tr("COMPARAISON","COMPARISON")}</span>{compareHeader(compared[1]!)}</div>{group.map(m=><div key={m.label} className="tenpin-duel-row">{comparisonValue(compared[0]!,m,"left")}<strong>{m.label}</strong>{comparisonValue(compared[1]!,m,"right")}</div>)}</section>:<div className="tenpin-compare-scroll" tabIndex={0} role="region" aria-label={tr("Colonnes joueurs, défilement horizontal","Player columns, horizontal scroll")} onTouchStart={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}><table className="tenpin-compare-table"><thead><tr><th>{tr("STATISTIQUES","STATISTICS")}</th>{compared.map(p=><th key={p.id}>{compareHeader(p)}</th>)}</tr></thead><tbody>{group.map(m=><tr key={m.label}><th scope="row">{m.label}</th>{compared.map(p=><td key={p.id}>{comparisonValue(p,m)}</td>)}</tr>)}</tbody></table></div>;
  let content:React.ReactNode=noData;
  if(tab==="summary"&&profile)content=page(chunks(metrics,metricCount).map(group=><div className="bsc-page-stack">{hero(profile)}{kpis(group,profile)}</div>));
  if(tab==="progress"&&profile){
    const points=bowlingProgress(profile),domainMax=isMember?10:isHandicap?Math.max(300,...points.map(p=>p.adjusted??0)):300;
    content=page([
      chart(tr("20 dernières parties · moyenne mobile 5","Last 20 games · moving average 5"),<ResponsiveChartBox minHeight={height}><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{top:8,right:12,bottom:0,left:-18}}><CartesianGrid stroke="#ffffff13" strokeDasharray="3 4"/><XAxis dataKey="game" tick={{fill:"#aab8cf",fontSize:10}}/><YAxis domain={[0,domainMax]} tick={{fill:"#aab8cf",fontSize:10}}/><Tooltip contentStyle={chartTooltip} labelFormatter={(v)=>tr("Partie ","Game ")+v}/><Legend wrapperStyle={{fontSize:10}}/><Line dataKey="value" name={isMember?tr("Quilles/lancer","Pins/roll"):tr("Score brut","Raw score")} stroke={color(profile.id)} strokeWidth={2.5} dot={{r:3}} connectNulls={false} isAnimationActive={false}/><Line dataKey="moving" name={tr("Moyenne mobile","Moving average")} stroke="#f6b967" dot={false} isAnimationActive={false}/>{isHandicap&&<Line dataKey="adjusted" name={tr("Compensé","Adjusted")} stroke="#64dafa" dot={false} isAnimationActive={false}/>}</LineChart></ResponsiveContainer></ResponsiveChartBox>),
      ...chunks([...points].reverse(),rowsPerPage).map(group=><div className="bsc-page-stack">{group.map(p=><button type="button" className="bsc-history-row" key={p.id} onClick={()=>detail(p.id)}><span><b>{dateLabel(p.date)}</b><small>{tr("Partie","Game")} {p.game}</small></span><strong>{format(p.value,isMember?1:0)}{isHandicap&&" / "+format(p.adjusted)}</strong><TenpinIcon name="history" size={18}/></button>)}</div>)
    ]);
  }
  if(tab==="distribution"&&profile){
    const distribution=profile.strikeFrames===null||profile.opens===null?[]:[{name:"Strike",value:profile.strikeFrames},{name:"Spare",value:profile.spares},{name:tr("Ouverte","Open"),value:profile.opens}];
    const breakdown=noTap&&profile.actual!==null&&profile.awarded!==null?[{name:tr("Strikes réels","Actual strikes"),value:profile.actual},{name:tr("Accordés","Awarded"),value:profile.awarded}]:[];
    const pies=(data:{name:string;value:number}[])=>data.some(d=>d.value>0)?<ResponsiveChartBox minHeight={height}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="46%" outerRadius="72%" paddingAngle={3} isAnimationActive={false}>{data.map((d,i)=><Cell key={d.name} fill={marks[i%marks.length]}/>)}</Pie><Tooltip contentStyle={chartTooltip}/><Legend wrapperStyle={{fontSize:11}}/></PieChart></ResponsiveContainer></ResponsiveChartBox>:noData;
    content=page([...(distribution.length?[chart(tr("Répartition des frames","Frame distribution"),pies(distribution),distribution.map(d=>d.name+" "+d.value).join(" · "))]:[]),
      ...(breakdown.length?[chart(tr("Strikes réels / accordés","Actual / awarded strikes"),pies(breakdown))]:[]),
      ...(isMember?[chart(tr("Quilles réelles · 10 dernières parties","Actual pins · last 10 games"),<ResponsiveChartBox minHeight={height}><ResponsiveContainer width="100%" height="100%"><BarChart data={profile.samples.slice(-10).map((sample,i)=>({game:profile.games-Math.min(10,profile.games)+i+1,pins:sample.pins}))}><CartesianGrid stroke="#ffffff13"/><XAxis dataKey="game" tick={{fill:"#aab8cf",fontSize:10}}/><YAxis allowDecimals={false} tick={{fill:"#aab8cf",fontSize:10}}/><Tooltip contentStyle={chartTooltip}/><Bar dataKey="pins" name={tr("Quilles","Pins")} fill={color(profile.id)} radius={[5,5,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></ResponsiveChartBox>)]:[]),
      ...(!isMember?[chart(tr("Distribution des scores bruts","Raw score distribution"),<ResponsiveChartBox minHeight={height}><ResponsiveContainer width="100%" height="100%"><BarChart data={bowlingScoreBands(profile)} margin={{left:-22,right:6,top:8,bottom:4}}><CartesianGrid stroke="#ffffff13"/><XAxis dataKey="name" tick={{fill:"#aab8cf",fontSize:9}}/><YAxis allowDecimals={false} tick={{fill:"#aab8cf",fontSize:10}}/><Tooltip contentStyle={chartTooltip}/><Bar dataKey="value" name={tr("Parties","Games")} fill={color(profile.id)} radius={[5,5,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></ResponsiveChartBox>)]:[]),
      chart(tr("Précision et exécution","Accuracy and execution"),kpis(metrics.filter(m=>[tr("Quilles/lancer","Pins/roll"),tr("Quilles réelles","Actual pins"),tr("Fautes","Fouls"),"Spares",tr("Taux de strike","Strike rate"),tr("Conversion spare","Spare conversion")].includes(m.label)),profile))
    ]);
  }
  if(tab==="compare")content=compared.length<2?<div className="bsc-empty">{tr("Deux profils ou équipes avec des données sont nécessaires.","Two profiles or teams with data are required.")}</div>:page(chunks(metrics,Math.max(2,metricCount-1)).map(comparison));
  if(tab==="records"){
    const recordMetrics:Metric[]=[{label:tr("Meilleur score brut","Raw high game"),value:p=>p.high},{label:tr("Meilleure moyenne brute","Highest raw average"),value:p=>p.average,decimals:1},{label:noTap?tr("Série maximale de strikes crédités","Longest credited strike streak"):tr("Série maximale de strikes","Longest strike streak"),value:p=>p.streak},{label:tr("Parties à 300","300 games"),value:p=>p.perfect},{label:tr("Parties propres","Clean games"),value:p=>p.clean},{label:tr("Meilleure précision","Highest pins/roll"),value:p=>p.pinAverage,decimals:2},{label:tr("Strikes max. dans une partie","Most strikes in a game"),value:p=>Math.max(...p.samples.map(s=>s.strikes))},...(noTap?[{label:tr("Strikes réels max. dans une partie","Most actual strikes in a game"),value:(p:BowlingProfileStats)=>p.samples.every(s=>s.actual!==null)?Math.max(...p.samples.map(s=>s.actual!)):null}]:[]),...(isHandicap?[{label:tr("Record compensé","Adjusted high"),value:(p:BowlingProfileStats)=>p.adjustedHigh}]:[]),{label:tr("Victoires (ex æquo inclus)","Wins (ties included)"),value:p=>p.wins}];
    const recordRows=recordScope==="profile"?rows.filter(p=>p.id===chosen):rows;
    const records=recordMetrics.filter(m=>recordRows.some(p=>m.value(p)!==null)).flatMap(m=>{const max=Math.max(...recordRows.flatMap(p=>m.value(p)===null?[]:[m.value(p)!]));return chunks(recordRows.filter(p=>m.value(p)===max),Math.max(1,rowsPerPage-1)).map(group=><article key={m.label+group[0]?.id} className="tenpin-record-card"><h3>{m.label}</h3><div className="tenpin-record-holders">{group.map(p=><div key={p.id} style={colorStyle(color(p.id))}><TenpinAvatar id={p.id} name={p.name} store={store} size={42}/><span>{p.name}</span><b>{fmtMetric(m,p)}</b></div>)}</div></article>);});
    content=records.length?page(chunks(records,recordCount).map(group=><div className="tenpin-record-list">{group}</div>)):noData;
  }
  if(tab==="ranking"){
    const ranked=bowlingRank(rows,effectiveRank);
    content=ranked.length?page(chunks(ranked,rowsPerPage).map(group=><div className="tenpin-table-scroll"><table className="tenpin-rank-table"><thead><tr><th>#</th><th>{subject==="team"?tr("Équipe","Team"):tr("Joueur","Player")}</th><th>{tr("Parties","Games")}</th><th>{rankingChoices.find(c=>c.id===effectiveRank)?.label}</th></tr></thead><tbody>{group.map(p=><tr key={p.id} style={colorStyle(color(p.id))}><td>{p.rank}</td><th><button className="bsc-rank-player" onClick={()=>{setSelected(p.id);setTab("summary");}}><TenpinAvatar id={p.id} name={p.name} store={store} size={30}/>{p.name}</button></th><td>{p.games}</td><td className="tenpin-table-score">{format(p[effectiveRank],["average","adjustedAverage","pinAverage","winRate"].includes(effectiveRank)?1:0,effectiveRank==="winRate"?" %":"")}</td></tr>)}</tbody></table></div>)):noData;
  }
  if(tab==="history"){
    const list=[...matches].reverse().filter(m=>historyScope==="all"||m.samples.some(s=>s.id===chosen&&s.subject===subject));
    content=page(chunks(list,rowsPerPage).map(group=><div className="bsc-page-stack">{group.length?group.map(m=><button key={m.id} type="button" className="bsc-history-row" onClick={()=>detail(m.id)}><span><b>{dateLabel(m.date)}</b><small>{m.scoreLine}</small></span><TenpinIcon name="history" size={20}/></button>):noData}</div>));
  }
  return <main className="bowling-stats-center bsc-center" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <aside className="bsc-controls"><BowlingSportHeader fr={fr} onBack={()=>go("stats",{precisionSport:"bowling"})}/>
      <div className="bsc-filters">
        <label><span>{tr("Variante","Variant")}</span><select value={variant} onChange={e=>changeVariant(e.target.value)}>{BOWLING_VARIANTS.map(v=><option key={v} value={v}>{bowlingVariantName(v)}</option>)}</select></label>
        <label><span>{tr("Période","Period")}</span><select value={period} onChange={e=>setPeriod(e.target.value as BowlingPeriod)}><option value="all">{tr("Tout","All time")}</option>{[30,90,365].map(n=><option key={n} value={n}>{n} {tr("jours","days")}</option>)}</select></label>
        {variant==="baker"&&<label><span>{tr("Données","Data")}</span><select value={bakerView} onChange={e=>{setBakerView(e.target.value as "team"|"member");setRankMetric(e.target.value==="member"?"pinAverage":"average");setCompareIds([]);setSelected(String(store?.activeProfileId??""));}}><option value="team">{tr("Équipes","Teams")}</option><option value="member">{tr("Joueurs","Players")}</option></select></label>}
        {tab!=="ranking"&&(tab!=="records"||recordScope==="profile")&&tab!=="compare"&&<label><span>{subject==="team"?tr("Équipe","Team"):tr("Profil","Profile")}</span><select value={chosen} onChange={e=>setSelected(e.target.value)}>{!profiles.length&&<option value="">—</option>}{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        {tab==="ranking"&&<label><span>{tr("Classer par","Rank by")}</span><select value={effectiveRank} onChange={e=>setRankMetric(e.target.value as BowlingRankingMetric)}>{rankingChoices.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>}
        {tab==="records"&&<label><span>{tr("Records","Records")}</span><select value={recordScope} onChange={e=>setRecordScope(e.target.value as "profile"|"all")}><option value="all">{tr("Tous les profils","All profiles")}</option><option value="profile">{tr("Profil sélectionné","Selected profile")}</option></select></label>}
        {tab==="history"&&<label><span>{tr("Parties","Games")}</span><select value={historyScope} onChange={e=>setHistoryScope(e.target.value as "profile"|"all")}><option value="profile">{tr("Profil","Profile")}</option><option value="all">{tr("Toutes","All")}</option></select></label>}
      </div>
      {tab==="compare"&&<div className="bsc-compare-controls"><select aria-label={tr("Ajouter à la comparaison","Add to comparison")} value="" disabled={compared.length>=12} onChange={e=>{if(e.target.value)setCompareIds([...compared.map(p=>p.id),e.target.value]);}}><option value="">{tr("Ajouter un profil/équipe","Add profile/team")}</option>{rows.filter(p=>!compared.some(c=>c.id===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><div className="bsc-chips">{compared.map(p=><button key={p.id} disabled={compared.length<=1} onClick={()=>setCompareIds(compared.filter(c=>c.id!==p.id).map(c=>c.id))}>{p.name} ×</button>)}</div></div>}
      {tab==="history"&&<button className="bsc-full-history" onClick={history}><TenpinIcon name="history" size={16}/>{tr("Historique complet / reprises","Full history / resume")}</button>}
      {isMember&&<small className="bsc-note">{tr("Baker : contributions individuelles, sans score d’équipe attribué au joueur.","Baker: individual contributions, no team score attributed to a player.")}</small>}
    </aside>
    <section className="bsc-body" aria-label={nav.find(n=>n.id===tab)?.label}>
      {loading||(!error&&data?.scope!==scope)?<div className="bsc-empty" role="status">{tr("Chargement de l’historique…","Loading history…")}</div>:error?<div className="bsc-empty" role="alert">{tr("Historique indisponible.","History unavailable.")}<button onClick={()=>setReload(n=>n+1)}>{tr("Réessayer","Retry")}</button></div>:content}
    </section>
    <TenpinIconNav<Tab> items={nav} active={tab} onChange={setTab} label={tr("Centre de statistiques Bowling","Bowling statistics center")}/>
  </main>;
}
