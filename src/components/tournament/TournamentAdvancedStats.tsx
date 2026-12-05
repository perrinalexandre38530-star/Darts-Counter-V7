import React from "react";
import type { TournamentMatch, TournamentPlayer } from "../../lib/tournaments/types";

/** Only computed from persisted results: never synthesizes scoring averages. */
type Metric = "winrate" | "wins" | "played" | "diff" | "points";
const METRICS: { id: Metric; label: string }[] = [
  { id: "winrate", label: "% victoires" }, { id: "wins", label: "Victoires" },
  { id: "played", label: "Matchs" }, { id: "diff", label: "Différence" },
  { id: "points", label: "Points marqués" },
];
export default function TournamentAdvancedStats({ players, matches }: { players: TournamentPlayer[]; matches: TournamentMatch[] }) {
  const [scope,setScope] = React.useState("all");
  const [metric,setMetric] = React.useState<Metric>("winrate");
  const groups = React.useMemo(()=>Array.from(new Set(matches.filter(m=>m.groupIndex>=0 && m.phase!=="ko").map(m=>m.groupIndex))).sort((a,b)=>a-b),[matches]);
  const applicable = React.useMemo(()=>matches.filter(m=>scope==="all" || (m.groupIndex===Number(scope) && m.phase!=="ko")),[matches,scope]);
  const rows = React.useMemo(()=>{
    const map = new Map<string,{id:string;name:string;played:number;wins:number;losses:number;scored:number;conceded:number;points:number;winrate:number;diff:number}>(players.map(p=>[p.id,{id:p.id,name:p.name,played:0,wins:0,losses:0,scored:0,conceded:0,points:0,winrate:0,diff:0}]));
    for(const m of applicable){
      if(m.status!=="done" || !m.aPlayerId || !m.bPlayerId || m.aPlayerId.startsWith("__") || m.bPlayerId.startsWith("__")) continue;
      const a=map.get(m.aPlayerId), b=map.get(m.bPlayerId);
      if(!a||!b)continue;
      a.played++;b.played++;
      const scoreA=typeof m.scoreA==="number"?m.scoreA:typeof m.legsA==="number"?m.legsA:typeof m.setsA==="number"?m.setsA:null;
      const scoreB=typeof m.scoreB==="number"?m.scoreB:typeof m.legsB==="number"?m.legsB:typeof m.setsB==="number"?m.setsB:null;
      if(scoreA!==null && scoreB!==null){a.scored+=scoreA;a.conceded+=scoreB;b.scored+=scoreB;b.conceded+=scoreA;}
      if(m.winnerId===a.id){a.wins++;b.losses++;}
      if(m.winnerId===b.id){b.wins++;a.losses++;}
    }
    return [...map.values()].filter(r=>r.played>0).map(r=>({...r,winrate:Math.round(r.wins/r.played*100),diff:r.scored-r.conceded,points:r.scored})).sort((a,b)=>b[metric]-a[metric] || b.wins-a.wins || a.name.localeCompare(b.name));
  },[players,applicable,metric]);
  const max=Math.max(1,...rows.map(r=>Math.max(0,r[metric])));
  const display=(n:number)=>metric==="winrate"?`${n}%`:String(n);
  const control:React.CSSProperties={minHeight:36,borderRadius:10,padding:"7px 10px",background:"#101d2e",border:"1px solid rgba(255,255,255,.17)",color:"#fff",fontSize:12};
  return <section style={{display:"grid",gap:14,padding:"16px",border:"1px solid rgba(255,255,255,.12)",background:"#0b1421",borderRadius:18,marginTop:16}}>
    <div><h3 style={{fontSize:17,margin:0,color:"#f3f5fa"}}>Records et classements</h3><p style={{fontSize:12,opacity:.7,margin:"5px 0 0"}}>Statistiques vérifiées à partir des résultats enregistrés, par poule ou sur l'ensemble du tournoi.</p></div>
    <div style={{display:"flex",gap:9,flexWrap:"wrap"}}>
      <label style={{display:"grid",gap:5,fontSize:11,color:"#b9c9d8"}}>Périmètre
        <select value={scope} onChange={e=>setScope(e.target.value)} style={control}><option value="all">Tournoi général</option>{groups.map(g=><option key={g} value={g}>Poule {String.fromCharCode(65+g)}</option>)}</select>
      </label>
      <label style={{display:"grid",gap:5,fontSize:11,color:"#b9c9d8"}}>Classement
        <select value={metric} onChange={e=>setMetric(e.target.value as Metric)} style={control}>{METRICS.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </label>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>
      {[
        ["MATCHS JOUÉS", applicable.filter(m=>m.status==="done" && !!m.aPlayerId && !!m.bPlayerId && !String(m.aPlayerId).startsWith("__") && !String(m.bPlayerId).startsWith("__")).length],
        ["JOUEURS ACTIFS", rows.length],["LEADER",rows.length?rows[0].name:"—"],
      ].map(([label,value])=><div key={String(label)} style={{padding:11,borderRadius:12,background:"#101d2e",minWidth:0}}>
        <div style={{fontSize:9,color:"#9db0c5"}}>{label}</div><div style={{fontWeight:800,fontSize:typeof value==="number"?19:12,marginTop:5,overflow:"hidden",textOverflow:"ellipsis"}}>{value}</div>
      </div>)}
    </div>
    <div style={{display:"grid",gap:10}}>
      {rows.map((row,index)=><div key={row.id} style={{display:"grid",gridTemplateColumns:"24px minmax(0,130px) minmax(30px,1fr) auto",alignItems:"center",gap:9}}>
        <strong style={{fontSize:12,color:index===0?"#f2ca74":"#9db0c5"}}>{index+1}</strong>
        <span style={{fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{row.name}</span>
        <div style={{borderRadius:99,height:9,background:"#18283d",overflow:"hidden"}}>
          <div style={{height:"100%",width:`${Math.max(0,row[metric])/max*100}%`,background:index===0?"#e1ba64":"#4692b7",borderRadius:99}}/>
        </div><strong style={{fontSize:12,minWidth:33,textAlign:"right"}}>{display(row[metric])}</strong>
      </div>)}
      {!rows.length && <div style={{color:"#aab6c6",fontSize:13,padding:12}}>Aucun résultat enregistré sur ce périmètre.</div>}
    </div>
    <p style={{margin:0,fontSize:11,color:"#95a5b8",lineHeight:1.55}}>Les records de 180, les moyennes 3 fléchettes, les checkouts et les graphiques par volée nécessitent un journal de volées réel. Ils ne sont pas estimés à partir des seules victoires.</p>
  </section>;
}
