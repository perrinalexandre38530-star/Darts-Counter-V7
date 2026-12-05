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
  return {
    avg3: perMatchAvg,
    darts,
    visits: visitsCount,
    bestVisit: Math.max(num(row?.bestVisit),fromMap(summary?.bestVisitByPlayer,id),Array.isArray(visits)?Math.max(0,...visits.map(num)):0),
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
  players.forEach((p:any)=>rows.set(String(p.id),{id:String(p.id),name:String(p.name||"Joueur"),avatar:p.avatarDataUrl||p.avatarUrl||p.avatar||undefined,played:0,wins:0,losses:0,scored:0,conceded:0,winrate:0,diff:0,avg3:0,darts:0,visits:0,bestVisit:0,bestCheckout:0,fastestLeg:0,avgLeg:0,scoreHistory:[]}));
  const played=matches.filter(m=>m.status==="done" && named(m.aPlayerId) && named(m.bPlayerId));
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
export default function TournamentAdvancedStats({players,matches}:{players:TournamentPlayer[];matches:TournamentMatch[]}) {
  const [view,setView]=React.useState<View>("general");
  const [scope,setScope]=React.useState("all");
  const [selectedPlayer,setSelectedPlayer]=React.useState("");
  const [metric,setMetric]=React.useState<Metric>("winrate");
  const groups=React.useMemo(()=>Array.from(new Set(matches.filter(m=>m.phase==="groups" && m.groupIndex>=0).map(m=>m.groupIndex))).sort((a,b)=>a-b),[matches]);
  const scoped=React.useMemo(()=>matches.filter(m=>scope==="all" || (scope==="ko"?m.phase==="ko":scope==="rep"?m.phase==="repechage":m.phase==="groups" && m.groupIndex===Number(scope))),[matches,scope]);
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
  ];
  const completed=scoped.filter(m=>m.status==="done").length;
  const chip=(active:boolean):React.CSSProperties=>({borderRadius:10,padding:"9px 12px",background:active?"rgba(255,207,115,.20)":"rgba(18,29,44,.95)",color:active?"#ffcf73":"#a7b9cd",border:`1px solid ${active?"rgba(255,207,115,.6)":"rgba(255,255,255,.12)"}`,fontWeight:850,fontSize:11,cursor:"pointer"});
  const selectStyle:React.CSSProperties={minWidth:140,padding:"9px 10px",borderRadius:10,background:"#101e31",color:"#fff",border:"1px solid rgba(255,255,255,.13)"};
  return <div className="mss-stats-dashboard" style={{display:"grid",gap:13}}>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}} role="tablist" aria-label="Onglets statistiques">{VIEWS.map(([key,label])=><button key={key} type="button" role="tab" aria-selected={view===key} style={chip(view===key)} onClick={()=>setView(key)}>{label}</button>)}</div>
    <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}><label style={{...textMuted,display:"grid",gap:5}}>Périmètre<select value={scope} onChange={e=>setScope(e.target.value)} style={selectStyle}><option value="all">Tournoi complet</option>{groups.map(g=><option key={g} value={g}>Poule {String.fromCharCode(65+g)}</option>)}<option value="ko">Phases finales</option><option value="rep">Consolante</option></select></label>
      <label style={{...textMuted,display:"grid",gap:5}}>Classement<select value={metric} onChange={e=>setMetric(e.target.value as Metric)} style={selectStyle}>{METRICS.map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label></div>
    {view==="general" && <><div className="mss-stats-kpis">{[["Matchs terminés",completed,"#65e6a2"],["Participants actifs",rows.length,"#4fb4ff"],["Fléchettes relevées",rows.reduce((s,r)=>s+r.darts,0),"#ffcf73"],["Leader",sorted[0]?.name||"—","#f2a4ff"]].map(([label,value,color])=><div key={String(label)} style={panel}><span style={textMuted}>{label}</span><strong style={{display:"block",fontSize:24,color:String(color),marginTop:8}}>{value}</strong></div>)}</div>
      <div style={panel}><strong style={{color:"#ffcf73"}}>Performances du tournoi</strong><div style={{marginTop:14}}><BarChart rows={sorted} metric={metric}/></div></div></>}
    {view==="players" && <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10}}>{sorted.map(r=><button key={r.id} type="button" onClick={()=>{setSelectedPlayer(r.id);setView("progress");}} style={{...panel,color:"#fff",textAlign:"left",cursor:"pointer",display:"grid",gap:10}}><div style={{display:"flex",alignItems:"center",gap:10}}>{r.avatar?<img src={r.avatar} alt="" style={{width:42,height:42,borderRadius:"50%",objectFit:"cover"}}/>:null}<b>{r.name}</b></div><div style={{display:"flex",justifyContent:"space-between",fontSize:12}}><span>{r.wins} vic. / {r.played} matchs</span><strong style={{color:"#65e6a2"}}>{readable(r.winrate,1)}%</strong></div><div style={{display:"flex",gap:12,color:"#9db0c5",fontSize:11}}><span>AVG/3 : {r.avg3?readable(r.avg3,2):"—"}</span><span>Volée : {r.bestVisit||"—"}</span></div></button>)}{!rows.length&&<div style={textMuted}>Aucune performance enregistrée.</div>}</div>}
    {view==="records"&&<div className="mss-stats-records">{recordItems.map(([label,value,key,color])=>{const valid=Number.isFinite(value)&&value>0;const winner=rows.find(r=>r[key as keyof Row]===value);return <div key={key} style={{...panel,minHeight:116,background:winner?.avatar?`linear-gradient(90deg,rgba(6,13,22,.95),rgba(6,13,22,.67)),url(${winner.avatar}) center/cover`:panel.background}}><span style={{...textMuted,fontWeight:850}}>{label}</span><strong style={{fontSize:27,color,display:"block",marginTop:10}}>{valid?readable(value,key==="avg3"||key==="avgLeg"||key==="winrate"?2:0):"—"}{valid&&key==="winrate"?"%":""}</strong><small style={textMuted}>{valid?winner?.name||"":"Aucune donnée de volées disponible"}</small></div>})}</div>}
    {view==="charts"&&<div style={{display:"grid",gap:12}}><div style={panel}><strong>Comparaison des joueurs</strong><div style={{marginTop:16}}><BarChart rows={sorted} metric={metric} color="#4fb4ff"/></div></div><div style={panel}><strong>Taux de victoire</strong><div style={{marginTop:16}}><BarChart rows={rows.slice().sort((a,b)=>b.winrate-a.winrate)} metric="winrate" color="#65e6a2"/></div></div></div>}
    {view==="progress"&&<div style={panel}><label style={{...textMuted,display:"grid",gap:5,maxWidth:260}}>Joueur<select value={focused?.id||""} onChange={e=>setSelectedPlayer(e.target.value)} style={selectStyle}>{sorted.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><div style={{marginTop:14}}><LineChart values={focused?.scoreHistory||[]}/></div><small style={textMuted}>Progression du nombre de victoires cumulées, match par match. Aucun résultat n'est extrapolé.</small></div>}
    {view==="matches"&&<div style={{display:"grid",gap:6}}>{played.slice().sort((a,b)=>num(b.updatedAt)-num(a.updatedAt)).map(m=>{const a=players.find(p=>p.id===m.aPlayerId),b=players.find(p=>p.id===m.bPlayerId),[sa,sb]=scoreMatch(m);return <div key={m.id} style={{...panel,padding:"9px 12px",display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",alignItems:"center",gap:10,fontSize:12}}><span style={{color:m.winnerId===m.aPlayerId?"#65e6a2":"#e89b83"}}>{a?.name||"—"}</span><strong style={{color:"#ffcf73"}}>{sa} – {sb}</strong><span style={{textAlign:"right",color:m.winnerId===m.bPlayerId?"#65e6a2":"#e89b83"}}>{b?.name||"—"}</span></div>})}{!played.length&&<div style={textMuted}>Aucun match terminé.</div>}</div>}
  </div>;
}
