import * as React from "react";
import { useLang } from "../contexts/LangContext";
import BackDot from "../components/BackDot";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import { useTheme } from "../contexts/ThemeContext";
import { localizedRoundVariant } from "../lib/simpleRounds/variants";
import type { RaceMode } from "../lib/scoreRace/jdcEngine";

function JdcSummaryBody({mode,go,params}:{mode:RaceMode;go:(tab:any,params?:any)=>void;params:any}){
  const {lang}=useLang();
  const spec=localizedRoundVariant(mode,lang), rec=params?.rec||params?.record||{}, payload=rec.decoded||rec.payload||{};
  const summary=rec.summary||payload.summary||{};
  const players=Array.isArray(rec.players)?rec.players:Array.isArray(payload.players)?payload.players:[];
  const rows=Array.isArray(summary.perPlayer)?summary.perPlayer:summary.perPlayer&&typeof summary.perPlayer==="object"?Object.entries(summary.perPlayer).map(([id,row])=>({id,...(row as object)})):[];
  const log=Array.isArray(payload.visitHistory)?payload.visitHistory:Array.isArray(payload.visits)?payload.visits:Array.isArray(summary.visits)?summary.visits:Array.isArray(rec.visitHistory)?rec.visitHistory:[];
  const {theme}=useTheme();const accent=theme?.primary||"#f6c256";
  const [tab,setTab]=React.useState<"ranking"|"stats"|"log">("ranking");
  const [selected,setSelected]=React.useState(0);
  const items=players.map((p:any,i:number)=>{
    const row=rows.find((r:any)=>String(r.id||r.playerId)===String(p.id))||{};
    const score=row.score??summary.scores?.[i]??payload.scores?.[i]??(mode==="game_170"?row.successes:row.points);
    return {...row,id:String(p.id),name:p.name,profile:p,score:typeof score==="number"?score:null};
  }).sort((a:any,b:any)=>(b.score??-1)-(a.score??-1));
  const person=items[selected];
  const tile=(label:string,value:any)=><div key={label} style={{padding:12,borderRadius:12,background:"#0b1220",border:"1px solid #293549"}}><small style={{color:"#aab6cb",fontWeight:800}}>{label}</small><div style={{fontWeight:950,fontSize:21,color:accent}}>{value??"—"}</div></div>;
  const btn=(active:boolean):React.CSSProperties=>({flex:1,borderRadius:12,border:"1px solid "+(active?accent:"#344155"),background:"#111b2b",color:active?accent:"#fff",fontWeight:900,padding:10});
  const quick=rec.quickParty===true||summary.quickParty===true||payload.quickParty===true;
  const back=()=>{if(params?.from==="statsHub"){go("statsHub",{initialStatsSubTab:mode,tab:mode});return;}if(quick)try{sessionStorage.setItem("mss:history:open-quick","1");}catch{}go("history");};
  const winnerIds=Array.isArray(summary.winnerIds)?summary.winnerIds:rec.winnerId?[String(rec.winnerId)]:[];
  return <div className="page" style={{paddingBottom:105,color:"#fff"}}>
    <PageHeader title={spec.title} tickerSrc={spec.tickerSrc} tickerFit="contain" left={<BackDot onClick={back}/>}/>
    <main style={{maxWidth:820,margin:"auto",padding:12,display:"grid",gap:12}}>
      <section style={{borderRadius:18,border:"1px solid "+accent+"55",background:"#101724",padding:12,textAlign:"center"}}>
        <small style={{color:"#adb8ca"}}>{rec.createdAt?new Date(rec.createdAt).toLocaleString("fr-FR"):"PARTIE TERMINÉE"}</small>
        <h2 style={{color:accent,margin:"7px 0"}}>{summary.draw||(!summary.winnerTeamIds?.length&&winnerIds.length>1)?"ÉGALITÉ":summary.winnerTeamIds?.length===1?"🏆 ÉQUIPE "+summary.winnerTeamIds[0]:winnerIds.length===1?"🏆 VAINQUEUR":"RÉSULTAT FINAL"}</h2>
        <div style={{display:"flex",justifyContent:"center",gap:12,flexWrap:"wrap"}}>{items.filter((p:any)=>winnerIds.includes(p.id)).map((p:any)=><div key={p.id} style={{display:"grid",justifyItems:"center",gap:5}}><ProfileAvatar profile={p.profile} size={65} showStars={false}/><b>{p.name}</b></div>)}</div>
      </section>
      <div style={{display:"flex",gap:6}}>{(["ranking","stats","log"] as const).map((id,i)=><button key={id} style={btn(tab===id)} onClick={()=>setTab(id)}>{["CLASSEMENT","STATS","VOLÉES"][i]}</button>)}</div>
      {tab==="ranking"&&Array.isArray(summary.teamStandings)&&summary.teamStandings.map((t:any)=><div key={t.id} style={{...btn(false),display:"flex",justifyContent:"space-between"}}><b>#{t.rank} · {t.name}</b><strong>{t.score} PTS</strong></div>)}
      {tab==="ranking"&&items.map((p:any,i:number)=><button key={p.id} style={{...btn(false),display:"flex",gap:10,alignItems:"center",textAlign:"left"}} onClick={()=>{setSelected(i);setTab("stats");}}><b>#{p.score===null?"—":items.findIndex((r:any)=>r.score===p.score)+1}</b><ProfileAvatar profile={p.profile} size={46} showStars={false}/><span style={{flex:1}}>{p.name}</span><strong style={{color:accent,fontSize:23}}>{p.score??"—"} <small>{mode==="game_170"?"RÉUSSITES":"PTS"}</small></strong></button>)}
      {tab==="stats"&&person&&<><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{items.map((p:any,i:number)=><button key={p.id} style={btn(i===selected)} onClick={()=>setSelected(i)}>{p.name}</button>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6}}>{[["SCORE",person.score],["POINTS LANCÉS",person.totalScore??(mode==="happy_mille"?person.points:null)],["FLÉCHETTES",person.darts??person.dartsThrown],["VOLÉES",person.visits],["MOY. 3D",person.avg3!=null?Number(person.avg3).toFixed(1):null],["BEST",person.bestVisit],...(mode==="jdc"?[["PHASE 1",person.jdcPhaseScores?.[0]],["PHASE 2",person.jdcPhaseScores?.[1]],["PHASE 3",person.jdcPhaseScores?.[2]],["SHANGHAI",person.jdcShanghaiCount],["DOUBLES CIBLÉS",person.jdcDoubleHits],["BULL CIBLÉ",person.jdcBullHits]]:[["170 EXACT",person.successes??(mode==="game_170"?person.score:null)]]),["SIMPLES",person.singles],["DOUBLES",person.doubles],["TRIPLES",person.triples],["BULL25",person.bulls],["BULL50",person.dbulls],["MISS",person.misses]].map(([l,v])=>tile(String(l),v))}</div></>}
      {tab==="log"&&(log.length?log.slice().reverse().map((v:any,i:number)=><div key={i} style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:7,padding:10,borderRadius:12,background:"#111b2b",fontSize:12}}><span>{players.find((p:any)=>String(p.id)===String(v.playerId))?.name||"Joueur"}</span><b>{(Array.isArray(v.darts)?v.darts:[]).map((d:any)=>typeof d==="string"?d:d.label||"—").join(" · ")}</b><strong>{(mode==="jdc"?v.jdcScore??v.score:v.score)??"—"}</strong></div>):<p>Journal détaillé indisponible pour cette ancienne partie.</p>)}
    </main>
  </div>;
}

export default function JdcSummary(props:any){return <JdcSummaryBody {...props} mode="jdc"/>;}
