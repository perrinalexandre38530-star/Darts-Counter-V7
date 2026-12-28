import React from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ResponsiveChartBox from "../../components/ResponsiveChartBox";
import SparklinePro from "../../components/SparklinePro";
import { useLang } from "../../contexts/LangContext";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { aggregateTenpin, tenpinStats } from "../../engine/bowling/bowlingHistory";
import type { BowlingMatchView } from "../../engine/bowling/bowlingEngine";
import type { BowlingSession } from "../../engine/bowling/bowlingTeams";
import { tenpinColors, tenpinProgression, tenpinSeries } from "./bowlingPresentation";

const tooltipStyle={background:"#111827",border:"1px solid #48546a",borderRadius:10,color:"#fff"};
const marks=["#71e6a1","#64dafa","#f6b967"];
const percent=(n:number,d:number)=>d?Math.round(1000*n/d)/10:null;
const display=(n:number|null,suffix="")=>n===null?"–":n+suffix;

export default function BowlingTenpinAnalytics({session,view,gameId}:{session:BowlingSession;view:BowlingMatchView;gameId?:string}){
  const {lang}=useLang(),fr=String(lang).startsWith("fr"),tr=(a:string,b:string)=>fr?a:b;
  const [tab,setTab]=React.useState<"progress"|"distribution"|"compare"|"records">("progress");
  const [selected,setSelected]=React.useState(session.match.players[0]?.id??"");
  const [historic,setHistoric]=React.useState<ReturnType<typeof aggregateTenpin>>([]);
  const [status,setStatus]=React.useState<"loading"|"ready"|"error">("loading");
  React.useEffect(()=>{
    if(tab!=="records")return;
    let cancelled=false;const scope=getStorageUser();setStatus("loading");setHistoric([]);
    void (async()=>{try{const rows=await History.list();if(getStorageUser()!==scope)throw new Error("account changed");if(!cancelled){setHistoric(aggregateTenpin(rows.filter(r=>String(r.id)!==gameId)));setStatus("ready");}}
      catch{if(!cancelled)setStatus("error");}})();
    return()=>{cancelled=true;};
  },[tab,gameId]);
  const colors=tenpinColors(session),stats=tenpinStats(session),row=view.players.find(p=>p.player.id===selected)??view.players[0]!;
  const stat=stats.find(p=>p.id===row.player.id)!,series=tenpinSeries(row.game),record=historic.find(p=>p.id===row.player.id);
  const completed=row.game.frames.filter(f=>f.complete);
  const distribution=[{name:"Strike",value:completed.filter(f=>f.kind==="strike").length},{name:"Spare",value:completed.filter(f=>f.kind==="spare").length},{name:tr("Ouverte","Open"),value:completed.filter(f=>f.kind==="open").length}];
  const progression=tenpinProgression(view).map(p=>({frame:p.frame,...Object.fromEntries(p.scores.map((n,i)=>["p"+i,n]))}));
  const bars=stats.map(s=>({name:s.name,id:s.id,score:s.score}));
  const metrics:[string,(s:typeof stats[number])=>number|null,string][]=[
    [tr("Score confirmé","Confirmed score"),s=>s.score,""],["Strikes",s=>s.strikes,""],["Spares",s=>s.spareFrames,""],
    [tr("Frames ouvertes","Open frames"),s=>s.openFrames,""],[tr("Taux de strike","Strike rate"),s=>percent(s.strikes,s.strikeOpportunities)," %"],
    [tr("Conversion spare","Spare conversion"),s=>percent(s.spareFrames,s.spareChances+(view.players.find(p=>p.player.id===s.id)?.game.frames.some(f=>!f.complete&&f.kind==="spare")?1:0))," %"],[tr("Moyenne 1re boule","First ball average"),s=>s.firstBallCount?Math.round(10*s.firstBallPins/s.firstBallCount)/10:null,""],
    [tr("Quilles abattues","Pins knocked down"),s=>s.creditedPinfall,""],[tr("Gouttières","Gutters"),s=>s.gutters,""],[tr("Fautes","Fouls"),s=>s.fouls,""],[tr("Série maximale","Longest streak"),s=>s.longestStrikeStreak,""]
  ];
  const cards=(items:[string,React.ReactNode][])=> <div className="tenpin-analytics-kpis">{items.map(([name,value])=><div key={name}><small>{name}</small><b>{value}</b></div>)}</div>;
  const playerPicker=<div className="tenpin-analytics-players">{view.players.map(p=><button type="button" key={p.player.id} aria-pressed={p.player.id===row.player.id} style={{"--player-color":colors[p.player.id]} as React.CSSProperties} onClick={()=>setSelected(p.player.id)}>{p.player.name}</button>)}</div>;
  return <div className="tenpin-analytics">
    <nav className="tenpin-report-tabs" aria-label="Stats">{([["progress",tr("ÉVOLUTION","PROGRESS")],["distribution",tr("RÉPARTITION","BREAKDOWN")],["compare",tr("COMPARER","COMPARE")],["records","RECORDS"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {tab==="progress"&&<>
      <section className="tenpin-chart-card"><h3>{tr("Évolution du score cumulé","Cumulative score progression")}</h3>
      <ResponsiveChartBox minHeight={220}><ResponsiveContainer width="100%" height="100%"><LineChart data={progression} margin={{top:8,right:12,bottom:0,left:-14}}><CartesianGrid stroke="#ffffff13" strokeDasharray="3 4"/><XAxis dataKey="frame" tick={{fill:"#aab8cf",fontSize:11}}/><YAxis domain={[0,300]} tick={{fill:"#aab8cf",fontSize:10}}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/>{view.players.map((p,i)=><Line key={p.player.id} dataKey={"p"+i} name={p.player.name} stroke={colors[p.player.id]} strokeWidth={2.5} dot={{r:3}} connectNulls={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer></ResponsiveChartBox>
      <small>{tr("Bonus non confirmés : points absents de la courbe.","Unconfirmed bonuses: points omitted from the chart.")}</small></section>
      <section className="tenpin-chart-card"><h3>{tr("Scores confirmés","Confirmed scores")}</h3><ResponsiveChartBox minHeight={Math.max(150,bars.length*31)}><ResponsiveContainer width="100%" height="100%"><BarChart data={bars} layout="vertical" margin={{left:8,right:15}}><XAxis type="number" domain={[0,300]} tick={{fill:"#aab8cf",fontSize:10}}/><YAxis type="category" dataKey="name" width={85} tick={{fill:"#e5e8f0",fontSize:11}}/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="score" name="Score" radius={[0,6,6,0]} isAnimationActive={false}>{bars.map(b=><Cell key={b.id} fill={colors[b.id]}/>)}</Bar></BarChart></ResponsiveContainer></ResponsiveChartBox></section>
    </>}
    {tab==="distribution"&&<>{playerPicker}<section className="tenpin-chart-card"><h3>{tr("Répartition des frames terminées","Completed frame distribution")}</h3>{completed.length?<ResponsiveChartBox minHeight={180}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={distribution} dataKey="value" nameKey="name" innerRadius="47%" outerRadius="76%" paddingAngle={3} isAnimationActive={false}>{distribution.map((d,i)=><Cell key={d.name} fill={marks[i]}/>)}</Pie><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/></PieChart></ResponsiveContainer></ResponsiveChartBox>:<p>{tr("Aucune frame terminée.","No completed frames.")}</p>}
      {cards(distribution.map(d=>[d.name,d.value]))}</section>
      {cards([[tr("Lancers","Rolls"),stat.rolls],[tr("Quilles abattues","Pins knocked down"),stat.creditedPinfall],[tr("Taux de strike","Strike rate"),display(percent(stat.strikes,stat.strikeOpportunities)," %")],[tr("Conversion spare","Spare conversion"),display(percent(stat.spareFrames,stat.spareChances+(row.game.frames.some(f=>!f.complete&&f.kind==="spare")?1:0))," %")],[tr("Bonus joués","Bonus rolls"),stat.bonusRolls],[tr("Fautes","Fouls"),stat.fouls]])}
    </>}
    {tab==="compare"&&<div className="tenpin-stat-comparison">{metrics.map(([label,fn,suffix])=>{const values=stats.map(s=>fn(s));const max=Math.max(1,...values.map(v=>v??0));return <section key={label}><strong>{label}</strong>{stats.map((s,i)=><div key={s.id} style={{"--player-color":colors[s.id]} as React.CSSProperties}><span>{s.name}</span><span className="tenpin-stat-track"><i style={{width:100*(values[i]??0)/max+"%"}}/></span><b>{display(values[i]??null,suffix)}</b></div>)}</section>})}</div>}
    {tab==="records"&&<>{playerPicker}<section className="tenpin-chart-card"><h3>{tr("Séries et records de la partie","Match streaks and records")}</h3>{cards([[tr("Meilleure frame confirmée","Best confirmed frame"),series.hasConfirmed?series.bestFrame:"–"],[tr("Plus longue série","Longest strike streak"),series.longest],["Double",series.doubles],["Turkey",series.turkeys],["4+ strikes",series.fourPlus]])}<small>{tr("Séries maximales distinctes, bonus de la 10e inclus.","Distinct maximal streaks, including tenth-frame bonus balls.")}</small></section>
      <section className="tenpin-chart-card"><h3>{tr("Historique personnel · autres parties Ten-pin","Personal history · other Ten-pin matches")}</h3>
      {status==="loading"?<p role="status">{tr("Chargement…","Loading…")}</p>:status==="error"?<p role="alert">{tr("Historique indisponible.","History unavailable.")}</p>:!record?<p>{tr("Aucune autre partie terminée pour ce profil.","No other finished match for this profile.")}</p>:<>
        {cards([[tr("Record","High game"),record.high],[tr("Moyenne","Average"),record.average.toFixed(1)],[tr("Parties","Games"),record.games],[tr("Victoires","Wins"),record.wins],[tr("Parties parfaites","Perfect games"),record.perfect],[tr("Sans frame ouverte","Clean games"),record.clean]])}
        {record.points.length>1&&<><h3>{tr("20 dernières parties","Last 20 games")}</h3><SparklinePro points={record.points.slice(-20).map(p=>({x:p.date,y:p.score}))} height={95}/><div className="tenpin-history-points">{record.points.slice(-20).map((p,i)=><span key={i} title={new Date(p.date).toLocaleDateString()}>{p.score}</span>)}</div></>}
      </>}</section>
    </>}
  </div>;
}
