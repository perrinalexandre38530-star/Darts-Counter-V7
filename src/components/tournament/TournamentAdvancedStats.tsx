import React from "react";
import type { TournamentMatch, TournamentPlayer } from "../../lib/tournaments/types";

/**
 * Compétitions — tableau de bord statistique.
 * Les données de fléchettes proviennent des historiques réels ou des volées
 * persistées, jamais d'une moyenne déduite d'un simple score de match.
 */
type View = "general" | "players" | "records" | "charts" | "progress" | "matches";
type Metric = "winrate" | "wins" | "played" | "diff" | "avg3" | "bestVisit" | "bestCheckout";
type Row = {
  id: string; name: string; avatar?: string; played: number; wins: number; losses: number;
  scored: number; conceded: number; winrate: number; diff: number; avg3: number;
  darts: number; visits: number; bestVisit: number; bestCheckout: number;
  fastestLeg: number; avgLeg: number; scoreHistory: number[];
  avgHistory: number[]; visits100: number; visits140: number; visits180: number;
  visitDetailCount: number; checkoutAttempts: number; checkoutSuccesses: number;
};
const VIEWS: Array<[View,string]> = [["general","Général"],["players","Joueurs"],["records","Records"],["charts","Graphiques"],["progress","Progression"],["matches","Matchs"]];
const METRICS: Array<[Metric,string]> = [["winrate","% victoires"],["wins","Victoires"],["played","Matchs"],["diff","Différence"],["avg3","Moyenne / 3"],["bestVisit","Meilleure volée"],["bestCheckout","Checkout"]];
const num = (v: unknown) => Number.isFinite(Number(v)) ? Number(v) : 0;
const readable = (n: number, precision=0) => Number.isFinite(n) ? n.toFixed(precision).replace(/\.00$/,"") : "—";
const named = (v: unknown) => typeof v === "string" && v && !v.startsWith("__");
const panel: React.CSSProperties = {background:"linear-gradient(180deg,rgba(18,30,46,.92),rgba(7,14,24,.94))",border:"1px solid rgba(255,255,255,.09)",borderRadius:17,padding:13,minWidth:0};
const textMuted: React.CSSProperties = {color:"#97abc0",fontSize:11};

function extractSummary(match: any): any {
  return match?.resultData?.summary ?? match?.resultData?.payload?.summary ?? match?.summary ?? match?.payload?.summary ?? {};
}
function fromMap(map:any,id:string) { return num(map?.[id]); }
function getParticipant(match:any, id:string) {
  const summary=extractSummary(match);
  const row=Array.isArray(summary?.perPlayer)
    ? summary.perPlayer.find((entry:any)=>String(entry?.playerId||entry?.id||"")===id)
    : summary?.perPlayer?.[id];
  const visits=summary?.manualVisitScores?.[id] ?? match?.resultData?.payload?.manualVisitScores?.[id];
  const perMatchAvg=num(row?.avg3 ?? fromMap(summary?.avg3ByPlayer,id));
  const visitsCount=num(row?.visits ?? fromMap(summary?.visitsByPlayer,id)) || (Array.isArray(visits)?visits.length:0);
  const darts=num(row?.dartsThrown ?? row?.darts ?? fromMap(summary?.dartsByPlayer,id));
  const visitScores=(Array.isArray(visits)?visits:[]).map((visit:any)=>num(visit && typeof visit==='object' ? (visit.total ?? visit.points ?? visit.score) : visit)).filter((v:number)=>v>=0 && v<=180);
  const officialCheckoutAttempts=num(row?.checkoutAttempts ?? fromMap(summary?.checkoutAttemptsByPlayer,id));
  const officialCheckouts=num(row?.checkoutSuccesses ?? row?.checkouts ?? fromMap(summary?.checkoutsByPlayer,id));
  return {
    avg3: perMatchAvg || (darts>0&&visitScores.length ? (visitScores.reduce((a:number,b:number)=>a+b,0)/darts*3) : 0),
    darts,
    visits: visitsCount,
    visits100:visitScores.filter((v:number)=>v>=100).length,
    visits140:visitScores.filter((v:number)=>v>=140).length,
    visits180:visitScores.filter((v:number)=>v===180).length,
    visitDetailCount:visitScores.length,
    checkoutAttempts:officialCheckoutAttempts,
    checkoutSuccesses:officialCheckouts,
    bestVisit: Math.max(num(row?.bestVisit),fromMap(summary?.bestVisitByPlayer,id),visitScores.length?Math.max(...visitScores):0),
    bestCheckout: Math.max(num(row?.bestCheckout),fromMap(summary?.bestCheckoutByPlayer,id)),
    fastestLeg: num(row?.fastestLeg ?? fromMap(summary?.fastestLegByPlayer,id)),
    avgLeg: num(row?.bestLegAverage ?? fromMap(summary?.bestLegAverageByPlayer,id)),
  };
}
function scoreMatch(match:any) {
  const summary=extractSummary(match);
  return [num(match?.scoreA ?? match?.setsA ?? match?.legsA ?? summary?.scoreA),num(match?.scoreB ?? match?.setsB ?? match?.legsB ?? summary?.scoreB)];
}
function buildStats(players:TournamentPlayer[],matches:TournamentMatch[]) {
  const rows=new Map<string,Row>();
  players.forEach((p:any)=>rows.set(String(p.id),{id:String(p.id),name:String(p.name||"Joueur"),avatar:p.avatarDataUrl||p.avatarUrl||p.avatar||undefined,played:0,wins:0,losses:0,scored:0,conceded:0,winrate:0,diff:0,avg3:0,darts:0,visits:0,bestVisit:0,bestCheckout:0,fastestLeg:0,avgLeg:0,scoreHistory:[],avgHistory:[],visits100:0,visits140:0,visits180:0,visitDetailCount:0,checkoutAttempts:0,checkoutSuccesses:0}));
  const played=matches.filter(m=>m.status==="done" && named(m.aPlayerId) && named(m.bPlayerId)).slice().sort((a,b)=>num(a.updatedAt||a.createdAt)-num(b.updatedAt||b.createdAt));
  const avgTotals=new Map<string,{sum:number,count:number,legSum:number,legCount:number}>();
  for(const match of played){
    const a=rows.get(String(match.aPlayerId)),b=rows.get(String(match.bPlayerId));
    if(!a||!b)continue;
    const [scoreA,scoreB]=scoreMatch(match);
    a.played++;b.played++;
    a.scored+=scoreA; a.conceded+=scoreB;
    b.scored+=scoreB; b.conceded+=scoreA;
    if(match.winnerId===a.id){a.wins++;b.losses++;}
    if(match.winnerId===b.id){b.wins++;a.losses++;}
    for(const row of [a,b]) {
      const p=getParticipant(match,row.id);
      row.bestVisit=Math.max(row.bestVisit,p.bestVisit);
      row.bestCheckout=Math.max(row.bestCheckout,p.bestCheckout);
      if(p.fastestLeg>0) row.fastestLeg=row.fastestLeg?Math.min(row.fastestLeg,p.fastestLeg):p.fastestLeg;
      row.darts+=p.darts;row.visits+=p.visits;
      row.visits100+=p.visits100;row.visits140+=p.visits140;row.visits180+=p.visits180;
      row.visitDetailCount+=p.visitDetailCount;
      row.checkoutAttempts+=p.checkoutAttempts;
      row.checkoutSuccesses+=p.checkoutSuccesses;
      if(p.avg3>0)row.avgHistory.push(p.avg3);
      let sum=avgTotals.get(row.id);if(!sum){sum={sum:0,count:0,legSum:0,legCount:0};avgTotals.set(row.id,sum);}
      if(p.avg3>0){sum.sum+=p.avg3* (p.visits || 1);sum.count+=(p.visits || 1);}
      if(p.avgLeg>0){sum.legSum+=p.avgLeg;sum.legCount++;}
      row.scoreHistory.push(row.wins);
    }
  }
  for(const row of rows.values()){
    row.winrate=row.played?row.wins/row.played*100:0;
    row.diff=row.scored-row.conceded;
    const sum=avgTotals.get(row.id);row.avg3=sum?.count?sum.sum/sum.count:0;
    row.avgLeg=sum?.legCount?sum.legSum/sum.legCount:0;
  }
  return {rows:[...rows.values()].filter(r=>r.played>0),played};
}
function BarChart({rows,metric,color="#f3c86c"}:{rows:Row[];metric:Metric;color?:string}) {
  const max=Math.max(1,...rows.map(row=>Math.max(0,row[metric])));
  return <div style={{display:"grid",gap:9}}>{rows.slice(0,12).map((row,index)=><div key={row.id} style={{display:"grid",gridTemplateColumns:"minmax(75px,155px) minmax(0,1fr) 70px",gap:10,alignItems:"center"}}>
    <span style={{fontWeight:800,fontSize:12,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{index+1}. {row.name}</span>
    <div style={{height:13,borderRadius:99,background:"#182b40",overflow:"hidden"}}><div style={{height:"100%",width:`${Math.max(0,row[metric])/max*100}%`,background:color,borderRadius:99,transition:"width .25s"}}/></div>
    <strong style={{textAlign:"right",fontSize:12,color}}>{readable(row[metric],metric==="avg3"?2:metric==="winrate"?1:0)}{metric==="winrate"?"%":""}</strong>
  </div>)}</div>;
}
function LineChart({values,color="#56b9f4"}:{values:number[],color?:string}) {
  if(values.length<2)return <div style={{...textMuted,padding:18}}>Au moins deux matchs sont nécessaires pour tracer une évolution.</div>;
  const w=540,h=145,pad=14,max=Math.max(1,...values),min=Math.min(0,...values);
  const points=values.map((n,i)=>`${pad+i*(w-2*pad)/(values.length-1)},${h-pad-(n-min)/(max-min||1)*(h-2*pad)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} style={{width:"100%",height:"auto",maxHeight:180}} role="img" aria-label="Évolution des victoires cumulées">
    {[0,1,2,3].map(i=><line key={i} x1={pad} y1={pad+i*(h-2*pad)/3} x2={w-pad} y2={pad+i*(h-2*pad)/3} stroke="rgba(255,255,255,.09)"/>) }
    <polyline fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={points}/>
    {values.map((n,i)=><circle key={i} cx={pad+i*(w-2*pad)/(values.length-1)} cy={h-pad-(n-min)/(max-min||1)*(h-2*pad)} r="3" fill={color}/>) }
  </svg>;
}
/** SVG camembert : pas de bibliothèque, aucune donnée inventée. */
function Donut({parts,title}:{parts:{label:string;value:number;color:string}[];title:string}){
  const valid=parts.filter(p=>p.value>0);const total=valid.reduce((sum,p)=>sum+p.value,0);
  if(!total)return <div style={{...textMuted,padding:12}}>Aucune donnée exploitable pour ce graphique.</div>;
  let offset=0;
  const circumference=2*Math.PI*42;
  return <div className="mss-stats-donut-panel"><svg viewBox="0 0 124 124" role="img" aria-label={title} className="mss-stats-donut-chart">
      <circle cx="62" cy="62" r="42" stroke="#21354a" strokeWidth="16" fill="none"/>
      {valid.map(part=>{const fraction=part.value/total;const start=offset;offset+=fraction;return <circle key={part.label} cx="62" cy="62" r="42" fill="none" stroke={part.color} strokeWidth="16" strokeDasharray={`${fraction*circumference} ${circumference}`} strokeDashoffset={-start*circumference} transform="rotate(-90 62 62)"/>})}
      <text x="62" y="60" textAnchor="middle" fill="#fff" fontWeight="900" fontSize="21">{total}</text>
      <text x="62" y="74" textAnchor="middle" fill="#9ab4c9" fontSize="8">relevés</text>
    </svg><div className="mss-stats-donut-legend">{valid.map(part=><div key={part.label}><span style={{background:part.color}}/><b>{part.label}</b><strong>{part.value}</strong><small>{(part.value/total*100).toFixed(1)}%</small></div>)}</div></div>;
}
function StatKpi({title,value,color,sub}:{title:string;value:string|number;color:string;sub?:string}){
  return <div style={{...panel,display:'grid',gap:5,alignContent:'start',minHeight:97}}><span style={{...textMuted,fontWeight:850}}>{title}</span><strong style={{fontSize:24,lineHeight:1.04,color}}>{value}</strong>{sub?<small style={textMuted}>{sub}</small>:null}</div>;
}
export default function TournamentAdvancedStats({players,matches}:{players:TournamentPlayer[];matches:TournamentMatch[]}) {
  const [view,setView]=React.useState<View>("general");
  const [scope,setScope]=React.useState("all");
  const [selectedPlayer,setSelectedPlayer]=React.useState("");
  const [metric,setMetric]=React.useState<Metric>("winrate");
  const groups=React.useMemo(()=>Array.from(new Set(matches.filter(m=>m.phase==="groups" && m.groupIndex>=0).map(m=>m.groupIndex))).sort((a,b)=>a-b),[matches]);
  const scoped=React.useMemo(()=>matches.filter(m=>scope==="all" || (scope==="ko"?m.phase==="ko":scope==="rep"?m.phase==="repechage":scope==="placement"?m.phase==="placement":m.phase==="groups" && m.groupIndex===Number(scope))),[matches,scope]);
  const {rows,played}=React.useMemo(()=>buildStats(players,scoped),[players,scoped]);
  const sorted=React.useMemo(()=>rows.slice().sort((a,b)=>b[metric]-a[metric] || b.wins-a.wins || a.name.localeCompare(b.name)),[rows,metric]);
  const focused=rows.find(p=>p.id===selectedPlayer) || sorted[0];
  const recordItems: Array<[string,number,string,string]> = [
    ["Meilleure moyenne / 3",Math.max(0,...rows.map(r=>r.avg3)),"avg3","#49bdfa"],
    ["Meilleure moyenne / manche",Math.max(0,...rows.map(r=>r.avgLeg)),"avgLeg","#b4a1ff"],
    ["Meilleure volée",Math.max(0,...rows.map(r=>r.bestVisit)),"bestVisit","#ffcf74"],
    ["Meilleur checkout",Math.max(0,...rows.map(r=>r.bestCheckout)),"bestCheckout","#ff996a"],
    ["Descente la plus rapide",Math.min(...rows.map(r=>r.fastestLeg).filter(v=>v>0),Infinity),"fastestLeg","#66e2aa"],
    ["Meilleur taux de victoires",Math.max(0,...rows.map(r=>r.winrate)),"winrate","#e5a1ff"],
    ["Plus de 180",Math.max(0,...rows.map(r=>r.visits180)),"visits180","#65e6a2"],
    ["Plus de 140+",Math.max(0,...rows.map(r=>r.visits140)),"visits140","#ffcf74"],
    ["Plus de 100+",Math.max(0,...rows.map(r=>r.visits100)),"visits100","#4fb4ff"],
    ["Plus de fléchettes relevées",Math.max(0,...rows.map(r=>r.darts)),"darts","#b89cff"],
  ];
  const completed=scoped.filter(m=>m.status==="done").length;
  const recordedDarts=rows.reduce((sum,row)=>sum+row.darts,0);
  const visits100=rows.reduce((sum,row)=>sum+row.visits100,0);
  const visits140=rows.reduce((sum,row)=>sum+row.visits140,0);
  const visits180=rows.reduce((sum,row)=>sum+row.visits180,0);
  const visitsRecorded=rows.reduce((sum,row)=>sum+row.visitDetailCount,0);
  const officialAttempts=rows.reduce((sum,row)=>sum+row.checkoutAttempts,0);
  const officialCheckouts=rows.reduce((sum,row)=>sum+row.checkoutSuccesses,0);
  const stageStats=[
    {label:'Poules',value:scoped.filter(m=>m.phase==='groups'&&m.status==='done').length,color:'#4fb4ff'},
    {label:'Phase finale',value:scoped.filter(m=>m.phase==='ko'&&m.status==='done').length,color:'#ffc86a'},
    {label:'Consolante',value:scoped.filter(m=>m.phase==='repechage'&&m.status==='done').length,color:'#fa9e69'},
    {label:'Classement',value:scoped.filter(m=>m.phase==='placement'&&m.status==='done').length,color:'#b89cff'},
  ];
  const visitParts=[
    {label:'0–99 points',value:Math.max(0,visitsRecorded-visits100),color:'#4fb4ff'},
    {label:'100–139 points',value:Math.max(0,visits100-visits140),color:'#ffd076'},
    {label:'140–179 points',value:Math.max(0,visits140-visits180),color:'#b896ff'},
    {label:'180 points',value:visits180,color:'#6ce6b5'},
  ];
  const chip=(active:boolean):React.CSSProperties=>({borderRadius:10,padding:"9px 12px",background:active?"rgba(255,207,115,.20)":"rgba(18,29,44,.95)",color:active?"#ffcf73":"#a7b9cd",border:`1px solid ${active?"rgba(255,207,115,.6)":"rgba(255,255,255,.12)"}`,fontWeight:850,fontSize:11,cursor:"pointer"});
  const selectStyle:React.CSSProperties={minWidth:140,padding:"9px 10px",borderRadius:10,background:"#101e31",color:"#fff",border:"1px solid rgba(255,255,255,.13)"};
  return <div className="mss-stats-dashboard" style={{display:"grid",gap:13}}>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}} role="tablist" aria-label="Onglets statistiques">{VIEWS.map(([key,label])=><button key={key} type="button" role="tab" aria-selected={view===key} style={chip(view===key)} onClick={()=>setView(key)}>{label}</button>)}</div>
    <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}><label style={{...textMuted,display:"grid",gap:5}}>Périmètre<select value={scope} onChange={e=>setScope(e.target.value)} style={selectStyle}><option value="all">Tournoi complet</option>{groups.map(g=><option key={g} value={g}>Poule {String.fromCharCode(65+g)}</option>)}<option value="ko">Phases finales</option><option value="rep">Consolante</option><option value="placement">Classement final</option></select></label>
      <label style={{...textMuted,display:"grid",gap:5}}>Classement<select value={metric} onChange={e=>setMetric(e.target.value as Metric)} style={selectStyle}>{METRICS.map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label></div>
    {view==="general" && <>
      <div className="mss-stats-kpis">
        <StatKpi title="Matchs terminés" value={completed} color="#65e6a2" sub={`${scoped.length} rencontres programmées`}/>
        <StatKpi title="Joueurs actifs" value={rows.length} color="#4fb4ff"/>
        <StatKpi title="Fléchettes enregistrées" value={recordedDarts} color="#ffcf73" sub="Uniquement volées détaillées"/>
        <StatKpi title="Leader" value={sorted[0]?.name||"—"} color="#f2a4ff"/>
      </div>
      <div className="mss-stats-kpis mss-stats-kpis--secondary">
        <StatKpi title="Volées 100+" value={visitsRecorded?visits100:'—'} color="#ffd076"/>
        <StatKpi title="Volées 140+" value={visitsRecorded?visits140:'—'} color="#b89cff"/>
        <StatKpi title="Volées 180" value={visitsRecorded?visits180:'—'} color="#65e6a2"/>
        <StatKpi title="Réussite checkout" value={officialAttempts?`${readable(officialCheckouts/officialAttempts*100,1)}%`:'—'} color="#ff9e7d" sub={officialAttempts?`${officialCheckouts} réussites / ${officialAttempts} tentatives`:'Tentatives non enregistrées'}/>
      </div>
      <div className="mss-stats-comparison-grid">
        <div style={panel}><strong style={{color:'#ffd076'}}>Performances · {METRICS.find(([key])=>key===metric)?.[1]}</strong><div style={{marginTop:14}}><BarChart rows={sorted} metric={metric}/></div></div>
        <div style={panel}><strong style={{color:'#4fb4ff'}}>Répartition des matchs joués</strong><Donut parts={stageStats} title="Répartition des matchs terminés par phase"/></div>
      </div>
    </>}
    {view==="players" && <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10}}>{sorted.map(r=><button key={r.id} type="button" onClick={()=>{setSelectedPlayer(r.id);setView("progress");}} style={{...panel,color:"#fff",textAlign:"left",cursor:"pointer",display:"grid",gap:10}}><div style={{display:"flex",alignItems:"center",gap:10}}>{r.avatar?<img src={r.avatar} alt="" style={{width:42,height:42,borderRadius:"50%",objectFit:"cover"}}/>:null}<b>{r.name}</b></div><div style={{display:"flex",justifyContent:"space-between",fontSize:12}}><span>{r.wins} vic. / {r.played} matchs</span><strong style={{color:"#65e6a2"}}>{readable(r.winrate,1)}%</strong></div><div style={{display:"flex",gap:12,color:"#9db0c5",fontSize:11}}><span>AVG/3 : {r.avg3?readable(r.avg3,2):"—"}</span><span>Volée : {r.bestVisit||"—"}</span><span>{r.darts} fléchettes</span></div></button>)}{!rows.length&&<div style={textMuted}>Aucune performance enregistrée.</div>}</div>}
    {view==="records"&&<div className="mss-stats-records">{recordItems.map(([label,value,key,color])=>{const valid=Number.isFinite(value)&&value>0;const winner=rows.find(r=>r[key as keyof Row]===value);return <div key={key} style={{...panel,minHeight:116,background:winner?.avatar?`linear-gradient(90deg,rgba(6,13,22,.95),rgba(6,13,22,.67)),url(${winner.avatar}) center/cover`:panel.background}}><span style={{...textMuted,fontWeight:850}}>{label}</span><strong style={{fontSize:27,color,display:"block",marginTop:10}}>{valid?readable(value,key==="avg3"||key==="avgLeg"||key==="winrate"?2:0):"—"}{valid&&key==="winrate"?"%":""}</strong><small style={textMuted}>{valid?winner?.name||"":"Aucune donnée de volées disponible"}</small></div>})}</div>}
    {view==="charts"&&<div className="mss-stats-charts-grid">
      <section style={panel}><strong>Comparaison des joueurs</strong><div style={{marginTop:16}}><BarChart rows={sorted} metric={metric} color="#4fb4ff"/></div></section>
      <section style={panel}><strong>Répartition des volées</strong><Donut parts={visitParts} title="Répartition des scores de volées"/><div style={textMuted}>Calculée uniquement à partir des volées saisies ou enregistrées.</div></section>
      <section style={panel}><strong>Taux de victoire</strong><div style={{marginTop:16}}><BarChart rows={rows.slice().sort((a,b)=>b.winrate-a.winrate)} metric="winrate" color="#65e6a2"/></div></section>
      <section style={panel}><strong>Phases disputées</strong><Donut parts={stageStats} title="Matchs terminés par phase"/></section>
      <section style={panel}><strong>Meilleures volées</strong><div style={{marginTop:16}}><BarChart rows={rows.slice().sort((a,b)=>b.bestVisit-a.bestVisit)} metric="bestVisit" color="#ffcf74"/></div></section>
      <section style={panel}><strong>Moyennes sur trois fléchettes</strong><div style={{marginTop:16}}><BarChart rows={rows.filter(r=>r.avg3>0).slice().sort((a,b)=>b.avg3-a.avg3)} metric="avg3" color="#b89cff"/></div>{!rows.some(r=>r.avg3>0)?<div style={textMuted}>Aucune volée détaillée disponible.</div>:null}</section>
    </div>}
    {view==="progress"&&<div style={{display:"grid",gap:12}}><div style={panel}><label style={{...textMuted,display:"grid",gap:5,maxWidth:260}}>Joueur<select value={focused?.id||""} onChange={e=>setSelectedPlayer(e.target.value)} style={selectStyle}>{sorted.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <div className="mss-stats-kpis mss-stats-kpis--secondary" style={{marginTop:13}}><StatKpi title="Matchs" value={focused?.played||0} color="#4fb4ff"/><StatKpi title="Victoires" value={focused?.wins||0} color="#65e6a2"/><StatKpi title="Fléchettes" value={focused?.darts||0} color="#ffcf73"/><StatKpi title="AVG/3" value={focused?.avg3?readable(focused.avg3,2):'—'} color="#b89cff"/></div></div>
      <section style={panel}><strong>Évolution des victoires cumulées</strong><div style={{marginTop:14}}><LineChart values={focused?.scoreHistory||[]}/></div><small style={textMuted}>Chaque point correspond à une rencontre terminée.</small></section>
      <section style={panel}><strong>Évolution de la moyenne / 3</strong><div style={{marginTop:14}}><LineChart values={focused?.avgHistory||[]} color="#b89cff"/></div><small style={textMuted}>Uniquement les moyennes calculées à partir des fléchettes réellement relevées.</small></section>
    </div>}
    {view==="matches"&&<div style={{display:"grid",gap:6}}>{played.slice().sort((a,b)=>num(b.updatedAt)-num(a.updatedAt)).map(m=>{const a=players.find(p=>p.id===m.aPlayerId),b=players.find(p=>p.id===m.bPlayerId),[sa,sb]=scoreMatch(m);return <div key={m.id} style={{...panel,padding:"9px 12px",display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",alignItems:"center",gap:10,fontSize:12}}><span style={{color:m.winnerId===m.aPlayerId?"#65e6a2":"#e89b83"}}>{a?.name||"—"}</span><strong style={{color:"#ffcf73"}}>{sa} – {sb}</strong><span style={{textAlign:"right",color:m.winnerId===m.bPlayerId?"#65e6a2":"#e89b83"}}>{b?.name||"—"}</span></div>})}{!played.length&&<div style={textMuted}>Aucun match terminé.</div>}</div>}
  </div>;
}
