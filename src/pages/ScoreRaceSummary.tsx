import * as React from "react";
import BackDot from "../components/BackDot";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import { useTheme } from "../contexts/ThemeContext";
import { SIMPLE_ROUND_VARIANTS } from "../lib/simpleRounds/variants";
import { raceFormatLabel, type RaceMode } from "../lib/scoreRace/engine";

export default function ScoreRaceSummary({mode,go,params}:{mode:RaceMode;go:(tab:any,params?:any)=>void;params:any}){
  const spec=SIMPLE_ROUND_VARIANTS[mode]!, rec=params?.rec||params?.record||{}, payload=rec.decoded||rec.payload||{};
  const summary=rec.summary||payload.summary||{};
  const checkout=mode==="game_170"&&(summary.variant170==="checkout"||payload.config?.variant170==="checkout");
  const players=Array.isArray(rec.players)?rec.players:Array.isArray(payload.players)?payload.players:[];
  const rows=Array.isArray(summary.perPlayer)?summary.perPlayer:summary.perPlayer&&typeof summary.perPlayer==="object"?Object.entries(summary.perPlayer).map(([id,row])=>({id,...(row as object)})):[];
  const log=Array.isArray(payload.visitHistory)?payload.visitHistory:Array.isArray(payload.visits)?payload.visits:Array.isArray(summary.visits)?summary.visits:Array.isArray(rec.visitHistory)?rec.visitHistory:[];
  const {theme}=useTheme();const accent=theme?.primary||"#f6c256";
  const [tab,setTab]=React.useState<"ranking"|"stats"|"log"|"legs"|"checkout">("ranking");
  const [selected,setSelected]=React.useState(0);
  const legResults=Array.isArray(summary.legResults)?summary.legResults:[];
  const setResults=Array.isArray(summary.setResults)?summary.setResults:[];
  const ranked=Array.isArray(summary.ranking)?summary.ranking:[];
  const [attempt,setAttempt]=React.useState(1);
  const [legSelected,setLegSelected]=React.useState(0);
  const items=players.map((p:any,i:number)=>{
    const row=rows.find((r:any)=>String(r.id||r.playerId)===String(p.id))||{};
    const teamForPlayer=summary.teamStandings?.find((t:any)=>t.playerIds?.includes(String(p.id)));
    const score=(summary.teamsEnabled?(checkout?teamForPlayer?.closed:teamForPlayer?.totalScore):undefined)??row.score??summary.scores?.[i]??payload.scores?.[i]??(mode==="game_170"?row.successes:row.points);
    return {...row,id:String(p.id),name:p.name,profile:p,teamId:teamForPlayer?.teamId,rank:ranked.find((r:any)=>String(r.playerId||r.id)===String(p.id))?.rank,score:typeof score==="number"?score:null};
  }).sort((a:any,b:any)=>(a.rank??999)-(b.rank??999)||(b.score??-1)-(a.score??-1));
  const person=items[selected];
  const team=summary.teamStandings?.find((t:any)=>t.playerIds?.includes(person?.id));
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
        {checkout&&<div style={{fontWeight:800,color:accent}}>170 À FERMER · DO · {summary.checkout170?.target??payload.config?.checkout170?.target??"—"} FERMETURES</div>}{summary.format&&<div style={{fontWeight:800,color:accent}}>{raceFormatLabel(summary.format)}</div>}<h2 style={{color:accent,margin:"7px 0"}}>{(summary.draw||!summary.teamsEnabled&&winnerIds.length>1)?"ÉGALITÉ":winnerIds.length>0?(summary.teamsEnabled?"🏆 ÉQUIPE GAGNANTE":"🏆 VAINQUEUR"):"RÉSULTAT FINAL"}</h2>
        <div style={{display:"flex",justifyContent:"center",gap:12,flexWrap:"wrap"}}>{items.filter((p:any)=>winnerIds.includes(p.id)).map((p:any)=><div key={p.id} style={{display:"grid",justifyItems:"center",gap:5}}><ProfileAvatar profile={p.profile} size={65} showStars={false}/><b>{p.name}</b></div>)}</div>
      </section>
      <div style={{display:"flex",gap:6}}>{(["ranking","stats","log",...(checkout?["checkout" as const]:legResults.length?["legs" as const]:[])] as const).map((id,i)=><button key={id} style={btn(tab===id)} onClick={()=>setTab(id)}>{["CLASSEMENT","STATS","VOLÉES",checkout?"170":"LEGS"][i]}</button>)}</div>
      {tab==="ranking"&&summary.teamsEnabled&&Array.isArray(summary.teamStandings)&&summary.teamStandings.map((t:any)=><section key={t.teamId} style={{borderRadius:12,padding:12,border:"1px solid "+(t.teamId==="A"?"#f6c256":"#53d9f9"),background:"#101724"}}><b>ÉQUIPE {t.teamId==="A"?1:2} · #{t.rank}</b><div>{t.playerIds.map((id:string)=>players.find((p:any)=>p.id===id)?.name).join(" / ")}</div><strong>{checkout?t.closed+" FERMÉS · RESTE "+t.remaining:t.score+" · "+t.legsWon+" LEGS"}</strong></section>)}
      {tab==="ranking"&&items.map((p:any,i:number)=><button key={p.id} style={{...btn(false),display:"flex",gap:10,alignItems:"center",textAlign:"left"}} onClick={()=>{setSelected(i);setTab("stats");}}><b>#{p.rank??(p.score===null?"—":items.findIndex((r:any)=>r.score===p.score)+1)}</b><ProfileAvatar profile={p.profile} size={46} showStars={false}/><span style={{flex:1}}>{p.name}{p.teamId?" · ÉQ. "+p.teamId:""}{summary.format&&<small style={{display:"block",color:"#53d9f9"}}>{p.legsWon??0} LEGS{summary.format.setsEnabled?" · "+(p.setsWon??0)+" SETS":""}</small>}</span><strong style={{color:accent,fontSize:23}}>{p.score??"—"} <small>{checkout?"FERMÉS":mode==="game_170"?"RÉUSSITES":"PTS"}</small></strong></button>)}
      {tab==="stats"&&person&&<><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{items.map((p:any,i:number)=><button key={p.id} style={btn(i===selected)} onClick={()=>setSelected(i)}>{p.name}</button>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6}}>{[["SCORE INDIVIDUEL",checkout?person.closed:mode==="game_170"?person.successes??person.score:person.points??person.score],["POINTS LANCÉS",person.totalScore??(mode==="happy_mille"?person.points:null)],["FLÉCHETTES",person.darts??person.dartsThrown],["VOLÉES",person.visits],["MOY. 3D",person.avg3!=null?Number(person.avg3).toFixed(1):null],["BEST",person.bestVisit],[checkout?"170 FERMÉS":"170 EXACT",person.successes??(mode==="game_170"?person.score:null)],["SIMPLES",person.scoreOnlyVisits?null:person.singles],["DOUBLES",person.scoreOnlyVisits?null:person.doubles],["TRIPLES",person.scoreOnlyVisits?null:person.triples],["BULL25",person.scoreOnlyVisits?null:person.bulls],["BULL50",person.scoreOnlyVisits?null:person.dbulls],["MISS",person.scoreOnlyVisits?null:person.misses]].map(([l,v])=>tile(String(l),v))}</div></>}
      {tab==="checkout"&&person&&<>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{items.map((p:any,i:number)=><button key={p.id} style={btn(i===selected)} onClick={()=>{setSelected(i);setAttempt(1);}}>{p.name}</button>)}</div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{Array.from({length:Number(summary.checkout170?.target||payload.config?.checkout170?.target||1)},(_,i)=><button key={i} style={btn(attempt===i+1)} onClick={()=>setAttempt(i+1)}>{i+1}{i<(team?.closed??person.closed??person.score??0)?" ✓":""}</button>)}</div>
        <div style={{padding:10,borderBottom:"1px solid "+accent}}>DÉPART <b style={{float:"right"}}>170</b></div>
        {(Array.isArray(team?.segments)?team.segments:Array.isArray(person.segments)?person.segments:[]).filter((seg:any)=>seg.attempt===attempt).map((seg:any,i:number)=><div key={i} style={{padding:10,background:"#111b2b",borderBottom:seg.closed?"2px solid #69e5a5":"1px solid #ffffff20",color:seg.bust?"#ff8585":seg.closed?"#69e5a5":"#fff",display:"flex",justifyContent:"space-between"}}><span>{seg.bust?"BUST":seg.closed?"FERMÉ · "+seg.points:seg.points}</span><b>{seg.after}</b></div>)}
      </>}
      {tab==="legs"&&<>
        {setResults.map((s:any)=><div key={s.setIndex} style={{padding:10,border:"1px solid #f6c25655",borderRadius:12,color:"#f6c256"}}>SET {s.setIndex+1} · {players.find((p:any)=>p.id===s.winnerId)?.name||"—"} · {s.legsWon?.join(" – ")}</div>)}
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{legResults.map((l:any,i:number)=><button key={i} style={btn(legSelected===i)} onClick={()=>setLegSelected(i)}>S{l.setIndex+1} L{(l.legInSet??l.legIndex)+1}</button>)}</div>
        {legResults[legSelected]&&<><b>Vainqueur : {legResults[legSelected].winnerIds?.map((id:string)=>players.find((p:any)=>p.id===id)?.name||id).join(" / ")}</b>
          {(legResults[legSelected].perPlayer||[]).map((r:any)=><section key={r.id} style={{display:"grid",gap:6}}><b>{players.find((p:any)=>p.id===r.id)?.name||r.id}</b><div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}>{[["SCORE",r.score],["VOLÉES",r.visits],["MOY. 3D",r.visits?(r.points/r.visits).toFixed(1):"—"],["BEST",r.bestVisit],["POINTS LANCÉS",r.points],["FLÉCHETTES",r.darts]].map(([l,v])=>tile(String(l),v))}</div></section>)}</>}
      </>}
      {tab==="log"&&(log.length?log.slice().reverse().map((v:any,i:number)=><div key={i} style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:7,padding:10,borderRadius:12,background:"#111b2b",fontSize:12}}><span>{players.find((p:any)=>String(p.id)===String(v.playerId))?.name||"Joueur"}{v.legIndex!=null&&<small style={{display:"block"}}>S{(v.setIndex??0)+1} · L{v.legIndex+1}</small>}</span><b>{v.meta?.scoreOnly?"SCORE SAISI":(Array.isArray(v.darts)?v.darts:[]).map((d:any)=>typeof d==="string"?d:d.label||"—").join(" · ")}</b><strong>{v.score??"—"}</strong></div>):<p>Journal détaillé indisponible pour cette ancienne partie.</p>)}
    </main>
  </div>;
}
