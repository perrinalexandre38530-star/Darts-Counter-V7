import * as React from "react";
import JdcStatsPanel from "./JdcStatsPanel";
import { useLang } from "../contexts/LangContext";
import { useTheme } from "../contexts/ThemeContext";
import type { RaceMode } from "../lib/scoreRace/engine";
import { localizedRoundVariant } from "../lib/simpleRounds/variants";

function LegacyScoreRaceStatsPanel({mode,records,playerId,go}:{mode:RaceMode|"jdc";records:any[];playerId:string|null;go?:(tab:string,params?:any)=>void}){
  const {lang}=useLang();
  const {theme}=useTheme(), accent=theme?.primary||"#f6c256", spec=localizedRoundVariant(mode,lang);
  const [variant,setVariant]=React.useState<"exact"|"checkout">("exact");
  const entries=React.useMemo(()=>{
    if(!playerId)return [];
    const seen=new Set<string>();
    const aliases=mode==="game_170"?["game170","v170","170"]:mode==="jdc"?["jdc"]:["happymille"];
    return records.flatMap(rec=>{
      const payload=rec.decoded||rec.payload||{}, summary=rec.summary||payload.summary||{};
      const isCheckout=summary.variant170==="checkout"||payload.config?.variant170==="checkout"||payload.variant170==="checkout"||rec.game?.variant170==="checkout";
      if(mode==="game_170"&&isCheckout!==(variant==="checkout"))return [];
      const kind=String(rec.kind||rec.mode||payload.mode||"").toLowerCase().replace(/[^a-z0-9]/g,"");
      const quick=rec.quickParty===true||summary.quickParty===true||payload.quickParty===true||payload.config?.quickParty===true||[rec.partyMode,summary.partyMode,payload.partyMode,payload.config?.partyMode].includes("quick");
      const id=String(rec.matchId||rec.id||"");
      if(!id||seen.has(id)||quick||!aliases.includes(kind)||String(rec.status||summary.status)!=="finished")return [];
      const rows=summary.perPlayer||payload.summary?.perPlayer||[];
      const row=Array.isArray(rows)?rows.find((s:any)=>String(s.id||s.playerId||s.profileId)===playerId):rows[playerId];
      if(!row)return [];
      seen.add(id);
      const n=(v:any)=>typeof v==="number"&&Number.isFinite(v)?v:null;
      const score=n(row.score)??(mode==="game_170"?n(row.successes):n(row.points));
      const visits=n(row.visits), darts=n(row.darts)??n(row.dartsThrown);
      // Old 170 summaries counted successes as points: never treat them as raw dart scores.
      const rawPoints=n(row.totalScore)??(mode==="happy_mille"?n(row.points):null);
      const winnerIds=Array.isArray(summary.winnerIds)?summary.winnerIds:[rec.winnerId||summary.winnerId].filter(Boolean);
      return [{rec,id,score,visits,darts,rawPoints,best:n(row.bestVisit),successes:n(row.successes)??(mode==="game_170"?score:null),won:(mode==="jdc"||summary.teamsEnabled===true)?winnerIds.includes(playerId)&&!summary.draw:winnerIds.length===1&&String(winnerIds[0])===playerId,tied:(mode==="jdc"||summary.teamsEnabled===true)?!!summary.draw&&winnerIds.includes(playerId):winnerIds.length>1&&winnerIds.includes(playerId)}];
    }).sort((a,b)=>Number(b.rec.createdAt||0)-Number(a.rec.createdAt||0));
  },[mode,records,playerId,variant]);
  const sum=(key:"score"|"visits"|"darts"|"rawPoints"|"successes")=>entries.reduce((a,b)=>a+(b[key]??0),0);
  const known=entries.filter(e=>e.rawPoints!=null&&e.darts!=null);
  const totalDarts=known.reduce((a,e)=>a+(e.darts||0),0);
  const avg=totalDarts?3*known.reduce((a,e)=>a+(e.rawPoints||0),0)/totalDarts:null;
  const wins=entries.filter(x=>x.won).length;
  const observedBest=entries.map(e=>e.best).filter((v):v is number=>v!==null);
  const values:[string,string|number][]=[
    ["PARTIES",entries.length],["VICTOIRES",wins],["TAUX DE VICTOIRE",entries.length?Math.round(wins/entries.length*100)+"%":"—"],
    [mode==="game_170"?(variant==="checkout"?"170 FERMÉS":"170 EXACTS"):"POINTS CUMULÉS",sum("score")],
    ["VOLÉES",sum("visits")],["FLÉCHETTES",sum("darts")],["MOY. 3D",avg===null?"—":avg.toFixed(1)],["BEST VOLÉE",observedBest.length?Math.max(...observedBest):"—"],
    ...(mode==="game_170"&&variant==="exact"?[["TAUX DE RÉUSSITE",sum("visits")?Math.round(sum("successes")/sum("visits")*100)+"%":"—"] as [string,string]]:[])
  ];
  return <section style={{padding:12,display:"grid",gap:12,color:"#fff"}}>
    {spec.tickerSrc?<img src={spec.tickerSrc} alt={spec.title} style={{width:"100%",height:"auto",borderRadius:13}}/>:<h2>{spec.title}</h2>}
    {mode==="game_170"&&<div style={{display:"flex",gap:8}}>{(["exact","checkout"] as const).map(v=><button type="button" key={v} onClick={()=>setVariant(v)} aria-pressed={variant===v} style={{flex:1,padding:10,borderRadius:10,color:variant===v?accent:"#fff",background:"#101724",border:"1px solid "+(variant===v?accent:"#354258")}}>{v==="exact"?"170 EXACT":"170 À FERMER"}</button>)}</div>}
    {!playerId?<p>Sélectionnez un profil pour afficher ses statistiques.</p>:!entries.length?<p>Aucune partie Arcade terminée pour ce profil.</p>:<>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7}}>{values.map(([label,value])=><div key={label} style={{borderRadius:12,border:"1px solid "+accent+"44",background:"#0b1220",minWidth:0,padding:"9px 5px",textAlign:"center"}}><div style={{color:"#aab6cb",fontSize:10,fontWeight:850}}>{label}</div><b style={{color:accent,fontSize:21}}>{value}</b></div>)}</div>
      <b style={{color:accent}}>DERNIÈRES PARTIES</b>
      {entries.slice(0,12).map(e=><button type="button" key={e.id} disabled={!go} onClick={()=>go?.("darts_mode_summary",{rec:e.rec,mode,from:"statsHub"})} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,border:"1px solid #354258",borderRadius:12,color:"#fff",background:"#111b2b",padding:10,fontWeight:850}}><span>{new Date(e.rec.createdAt||0).toLocaleDateString("fr-FR")}</span><small>{e.won?"VICTOIRE":e.tied?"ÉGALITÉ":"TERMINÉE"}</small><strong style={{color:accent}}>{e.score??"—"}</strong></button>)}
    </>}
  </section>;
}

export default function ScoreRaceStatsPanel(props:React.ComponentProps<typeof LegacyScoreRaceStatsPanel>){
  return props.mode==="jdc"?<JdcStatsPanel records={props.records} playerId={props.playerId} go={props.go}/>:<LegacyScoreRaceStatsPanel {...props}/>;
}
