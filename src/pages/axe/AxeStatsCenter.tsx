import {axeVariant,type AxeVariant} from "../../engine/axe/axeEngine";
import React from "react";
import {Bar,BarChart,Cell,CartesianGrid,Line,LineChart,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis,Legend} from "recharts";
import ResponsiveChartBox from "../../components/ResponsiveChartBox";
import ProfileAvatar from "../../components/ProfileAvatar";
import {useLang} from "../../contexts/LangContext";
import type {Store} from "../../lib/types";
import {x01PlayerColors} from "../../lib/x01v3/x01PlayerColors";
import {TenpinIconNav,TenpinPages,chunks,useTenpinPageSize} from "../bowling/TenpinPremiumUI";
type Stat={id:string;name:string;games:number;wins:number;sum:number;high:number;bulls:number;bonus:number;misses:number;throws:number;streak:number;points:{date:number;score:number}[];zones:number[]};
type Tab="summary"|"progress"|"distribution"|"compare"|"records"|"ranking";
export default function AxeStatsCenter({rows,store,profileId}:{rows:any[];store?:Store;profileId?:string}){
 const {lang}=useLang(),fr=String(lang).startsWith("fr"),t=(a:string,b:string)=>fr?a:b;
 const [variant,setVariant]=React.useState<AxeVariant>("classic");
 const [rounds,setRounds]=React.useState("10"),[bonus,setBonus]=React.useState("false"),[selected,setSelected]=React.useState(profileId??""),[tab,setTab]=React.useState<Tab>("summary");
 const cap=useTenpinPageSize(4,1,2),height=useTenpinPageSize(225,115,165);
 const stats=React.useMemo(()=>{
  const map=new Map<string,Stat>(),seen=new Set<string>();
  for(const r of rows.filter(r=>r.status==="finished"&&axeVariant(r.summary?.variant)===variant&&(variant!=="classic"||String(r.summary?.rounds)===rounds&&String(r.summary?.bonus)===bonus)).sort((a,b)=>a.createdAt-b.createdAt)){
   if(seen.has(r.id))continue;seen.add(r.id);
   for(const p of r.summary?.axeStats??[]){
    if(!p.id||!Array.isArray(p.throws)||p.throws.length!==(variant==="iatf"?15:variant==="watl"?10:Number(rounds))||p.throws.some((n:any)=>!Number.isInteger(n)||n<0||n>8||(variant==="classic"&&n===7)))continue;
    const a:Stat=map.get(p.id)??{id:p.id,name:p.name,games:0,wins:0,sum:0,high:0,bulls:0,bonus:0,misses:0,throws:0,streak:0,points:[],zones:Array(9).fill(0)};
    const score=p.throws.reduce((n:number,v:number)=>n+v,0);a.games++;a.sum+=score;a.high=Math.max(a.high,score);a.bulls+=p.bulls;a.bonus+=p.bonus;a.misses+=p.misses;a.streak=Math.max(a.streak,p.bestStreak);a.throws+=p.throws.length;a.wins+=r.summary.axeStats.length>1&&(r.summary.winnerIds??[]).includes(p.id)?1:0;a.points.push({date:r.createdAt,score});for(const n of p.throws)a.zones[n]=(a.zones[n]??0)+1;map.set(p.id,a);
   }
  }
  return [...map.values()].sort((a,b)=>b.sum/b.games-a.sum/a.games);
 },[rows,rounds,bonus,variant]);
 const palette=x01PlayerColors("axe-historic",stats.map(p=>p.id)),chosen=stats.find(p=>p.id===selected)??stats[0];
 const color=(p:Stat)=>palette[p.id]??"#ffad59";
 const avatar=(p:Stat)=><span className="axe-avatar" style={{width:36,height:36}}><ProfileAvatar profile={store?.profiles?.find(x=>x.id===p.id)??p} size={36} showStars={false} showDartOverlay={false}/></span>;
 const profileHeader=(p:Stat)=><div className="axe-rank" style={{color:color(p)}}>{avatar(p)}<strong>{p.name}</strong><b>{(p.sum/p.games).toFixed(1)}</b></div>;
 const metrics=[{label:t("Parties","Games"),v:(p:Stat)=>p.games},{label:t("Victoires","Wins"),v:(p:Stat)=>p.wins},{label:t("Score moyen","Average score"),v:(p:Stat)=>p.sum/p.games},{label:t("Record","High score"),v:(p:Stat)=>p.high},{label:t("Points/lancer","Points/throw"),v:(p:Stat)=>p.sum/p.throws},{label:(variant==="iatf"?t("Zone 5","5-point hits"):t("Zone 6","6-point hits")),v:(p:Stat)=>p.bulls},{label:(variant==="iatf"?"Clutch":variant==="watl"?"Killshot":t("Zone 8","8-point hits")),v:(p:Stat)=>p.bonus},{label:t("Ratés","Misses"),v:(p:Stat)=>p.misses},{label:(variant==="iatf"?t("Série ≥5","5+ streak"):t("Série ≥6","6+ streak")),v:(p:Stat)=>p.streak}];
 const fmt=(n:number)=>Number.isInteger(n)?String(n):n.toFixed(2);
 const tooltip={background:"#111827",border:"1px solid #48546a",borderRadius:10,color:"#fff"};
 const graph=(title:string,body:React.ReactNode)=><section className="tenpin-chart-card tenpin-chart-page"><h3>{title}</h3><ResponsiveChartBox minHeight={height}>{body}</ResponsiveChartBox></section>;
 let pages:React.ReactNode[]=[];
 if(chosen){
  if(tab==="summary")pages=chunks(metrics,cap+1).map(group=><div className="axe-box">{profileHeader(chosen)}<div className="axe-kpis">{group.map(m=><span key={m.label}>{m.label}<b>{fmt(m.v(chosen))}</b></span>)}</div></div>);
  if(tab==="progress"){
   const points=chosen.points.slice(-20).map((p,i,all)=>({match:chosen.games-Math.min(20,chosen.games)+i+1,score:p.score,average:all.slice(Math.max(0,i-4),i+1).reduce((n,x)=>n+x.score,0)/Math.min(i+1,5)}));
   pages=[graph(t("20 dernières parties","Last 20 games"),<ResponsiveContainer width="100%" height="100%"><LineChart data={points}><CartesianGrid stroke="#ffffff18"/><XAxis dataKey="match"/><YAxis domain={[0,variant==="iatf"?81:variant==="watl"?80:Number(rounds)*6+(bonus==="true"?4:0)]}/><Tooltip contentStyle={tooltip}/><Legend/><Line dataKey="score" name="Score" stroke={color(chosen)} isAnimationActive={false}/><Line dataKey="average" name={t("Moyenne mobile","Moving average")} stroke="#ffba54" isAnimationActive={false}/></LineChart></ResponsiveContainer>)];
  }
  if(tab==="distribution"){
   const zones=(variant==="iatf"?[0,1,3,5,7]:variant==="watl"?[0,1,2,3,4,5,6,7,8]:[0,1,2,3,4,5,6,8].filter(n=>n!==8||bonus==="true")).map(n=>({name:String(n),value:chosen.zones[n]??0}));
   const marks=["#ff7373","#ffba54","#b2bfff","#56d8f6","#be9bfd","#7ddc9a","#63f0a3","#f3df63"];
   pages=[graph(t("Répartition des lancers","Throw distribution"),<ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={zones.filter(z=>z.value)} dataKey="value" nameKey="name" innerRadius="40%" outerRadius="70%" isAnimationActive={false}>{zones.filter(z=>z.value).map((z,i)=><Cell key={z.name} fill={marks[i%marks.length]}/>)}</Pie><Tooltip contentStyle={tooltip}/><Legend/></PieChart></ResponsiveContainer>),graph(t("Zones touchées","Hit zones"),<ResponsiveContainer width="100%" height="100%"><BarChart data={zones}><CartesianGrid stroke="#ffffff18"/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip contentStyle={tooltip}/><Bar dataKey="value" fill={color(chosen)} isAnimationActive={false}/></BarChart></ResponsiveContainer>)];
  }
  if(tab==="compare"){
   const val=(p:Stat,m:typeof metrics[number],side="")=><div className={"tenpin-compare-value "+side} style={{"--player-color":color(p)} as React.CSSProperties}><b>{fmt(m.v(p))}</b><div className="tenpin-compare-track"><i style={{width:100*m.v(p)/Math.max(1,...stats.map(m.v))+"%"}}/></div></div>;
   pages=chunks(metrics,cap+1).map(group=>stats.length===2?<section className="tenpin-duel-comparison"><div className="tenpin-duel-row tenpin-duel-head">{profileHeader(stats[0]!)}<span>{t("COMPARAISON","COMPARISON")}</span>{profileHeader(stats[1]!)}</div>{group.map(m=><div className="tenpin-duel-row" key={m.label}>{val(stats[0]!,m,"left")}<strong>{m.label}</strong>{val(stats[1]!,m,"right")}</div>)}</section>:<div className="tenpin-compare-scroll" tabIndex={0}><table className="tenpin-compare-table"><thead><tr><th>{t("Statistiques","Statistics")}</th>{stats.map(p=><th key={p.id}>{profileHeader(p)}</th>)}</tr></thead><tbody>{group.map(m=><tr key={m.label}><th scope="row">{m.label}</th>{stats.map(p=><td key={p.id}>{val(p,m)}</td>)}</tr>)}</tbody></table></div>);
  }
  if(tab==="records")pages=chunks(metrics.filter((_,i)=>[1,2,3,4,5,6,8].includes(i)),cap).map(group=><div className="axe-box">{group.map(m=>{const best=Math.max(...stats.map(m.v)),holders=stats.filter(p=>m.v(p)===best);return <article key={m.label}><h3>{m.label}</h3><div className="axe-rank">{avatar(holders[0]!)}<strong>{holders[0]!.name}{holders.length>1?" +"+(holders.length-1):""}</strong><b>{fmt(best)}</b></div></article>})}</div>);
  if(tab==="ranking")pages=chunks(stats,cap).map(group=><div className="axe-box">{group.map(p=><article key={p.id} className="axe-rank"><strong>{stats.findIndex(x=>x.sum/x.games===p.sum/p.games)+1}.</strong>{avatar(p)}<strong>{p.name}</strong><b>{(p.sum/p.games).toFixed(2)}</b></article>)}</div>);
 }
 const tabs=[{id:"summary" as const,label:t("RÉSUMÉ","SUMMARY"),icon:"summary" as const},{id:"progress" as const,label:t("ÉVOLUTION","PROGRESS"),icon:"progress" as const},{id:"distribution" as const,label:t("ZONES","ZONES"),icon:"distribution" as const},{id:"compare" as const,label:t("COMPARER","COMPARE"),icon:"compare" as const},{id:"records" as const,label:"RECORDS",icon:"records" as const},{id:"ranking" as const,label:t("CLASSEMENT","RANKING"),icon:"ranking" as const}];
 return <><div className="axe-options"><select aria-label={t("Profil","Profile")} value={chosen?.id??""} onChange={e=>setSelected(e.target.value)}>{!chosen&&<option value="">—</option>}{stats.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><select aria-label={t("Variante","Variant")} value={variant} onChange={e=>setVariant(axeVariant(e.target.value))}><option value="classic">CLASSIC</option><option value="watl">WATL REC</option><option value="iatf">IATF STANDARD</option></select>{variant==="classic"&&<><select aria-label={t("Lancers","Throws")} value={rounds} onChange={e=>setRounds(e.target.value)}>{[5,10,15,20].map(n=><option key={n} value={n}>{n} {t("lancers","throws")}</option>)}</select><select aria-label="Bonus" value={bonus} onChange={e=>setBonus(e.target.value)}><option value="false">{t("Sans bonus","No bonus")}</option><option value="true">{t("Avec bonus","With bonus")}</option></select></>}</div><TenpinIconNav items={tabs} active={tab} onChange={setTab} label={t("Statistiques","Statistics")}/>{pages.length?<TenpinPages pages={pages}/>:<p>{t("Aucune partie terminée pour ces règles.","No completed games for these rules.")}</p>}</>;
}
