import { achievementsFromLegs, countAchievementEvents, mergeAchievementCounts, X01_ACHIEVEMENTS } from "../lib/x01v3/x01Achievements";
import React from "react";
import type { X01ConfigV3, X01MatchStateV3 } from "../types/x01v3";
import { buildFloatingStats, isEstimatedX01Visit, summarizeFloatingVisits, summarizeOpeningNine, summarizeHoldBreak, type StatsDart, type StatsVisit } from "../lib/x01FloatingStats";
import { X01RoundTable } from "./X01RoundTable";
import ProfileAvatar from "./ProfileAvatar";
import { BottomNavIcon } from "./BottomNav";
import statsCompactFr from "../assets/x01-stats-header/stats_compact_v44_fr.webp";
import statsCompactEn from "../assets/x01-stats-header/stats_compact_v44_en.webp";
import statsWideFr from "../assets/x01-stats-header/stats_wide_v43_fr.webp";
import statsWideEn from "../assets/x01-stats-header/stats_wide_v43_en.webp";
import "./X01TransitionRecap.css";

type Props = { config: X01ConfigV3; state: X01MatchStateV3; raw: any[]; parse: (d:any)=>StatsDart; accent:string; fr:boolean; setEnd:boolean; avatars?:Record<string,{avatarDataUrl?:string|null}> };
type Tab = "stats"|"performance"|"finish"|"visits";
type Metric = { key: string; label:string; display:string|number; comparable:number|null; lower?:boolean };
const fmt = (n:number|null, mark=false) => n == null ? "—" : n.toFixed(2)+(mark?"*":"");

export default function X01TransitionRecap({config,state,raw,parse,accent,fr,setEnd,avatars}:Props) {
  const model = buildFloatingStats(config,state,raw,parse);
  const legs = model.legs.filter(l=>l.set===state.currentSet&&(setEnd||l.current));
  const [selected,setSelected] = React.useState("all");
  const [view,setView] = React.useState<Tab>("stats");
  const [detail,setDetail] = React.useState<number|null>(null);
  const chosen = selected==="all" ? legs : legs.filter(l=>l.key===selected);
  const leg = chosen.length===1 ? chosen[0] : undefined;
  const fullSet = setEnd && selected==="all";
  const visits = chosen.flatMap(l=>l.visits);
  const achievements=countAchievementEvents(achievementsFromLegs(chosen,config));
  const activeFeatIds=new Set(X01_ACHIEVEMENTS.filter(d=>Object.values(achievements).some(c=>!!c[d.id])).map(d=>d.id));
  const label = (f:string,e:string)=>fr?f:e;
  const playerName = (id:string)=>config.players.find(p=>p.id===id)?.name??id;
  const avatar = (id:string|undefined) => {
    if (!id) return null;
    const source = config.players.find(p=>p.id===id);
    return avatars?.[id]?.avatarDataUrl || source?.avatarDataUrl || source?.avatar || null;
  };
  const isPartial=model.incomplete||chosen.some(l=>!l.visits.some(v=>v.finish));
  const summaries = model.sides.map(side=>{
    const own=visits.filter(v=>v.sideId===side.id);
    const stats=summarizeFloatingVisits(own,config.outMode);
    const first9=summarizeOpeningNine(chosen,v=>v.sideId===side.id);
    const wins=chosen.filter(l=>l.visits.find(v=>v.finish)?.sideId===side.id).length;
    let run=0, streak=0;
    for (const l of chosen) {
      run=l.visits.find(v=>v.finish)?.sideId===side.id?run+1:0;
      streak=Math.max(streak,run);
    }
    const holdBreak=summarizeHoldBreak(chosen,side.id,model.sides.length,isPartial);
    const remaining = (l:typeof legs[number]):number|null => (l.current ? (side.members[0] ? state.scores?.[side.members[0]] : null) : l.remaining[side.id]) ?? null;
    const left=leg?remaining(leg):null;
    const remainingValues=chosen.map(remaining).filter((n):n is number=>typeof n==="number"&&Number.isFinite(n));
    const avgRemaining=!isPartial&&chosen.length>0&&remainingValues.length===chosen.length?remainingValues.reduce((a,b)=>a+b,0)/chosen.length:null;
    const rate=stats.opportunities?100*stats.finishes/stats.opportunities:null;
    const winRate=!isPartial&&chosen.length?100*wins/chosen.length:null;
    const number=(key:string,name:string,n:number|null,opts:{estimated?:boolean;decimal?:boolean;percent?:boolean;lower?:boolean;compare?:boolean;known?:boolean}={}):Metric=>{
      const known=opts.known ?? (own.length>0);
      const actual=known&&n!==null&&Number.isFinite(n)?n:null;
      const display=actual===null?"—":opts.percent?actual.toFixed(1)+" %":opts.decimal?fmt(actual,opts.estimated):opts.estimated?actual+"*":actual;
      return {key,label:name,display,comparable:opts.compare===false||opts.estimated||actual===null?null:opts.percent?Number(actual.toFixed(1)):opts.decimal?Number(actual.toFixed(2)):actual,lower:opts.lower};
    };
    const setMetrics:Metric[] = [
      number("wins",label("Legs gagnés","Legs won"),wins,{known:!isPartial}),
      number("avgRemain",label("Reste moy.","Avg. left"),avgRemaining,{decimal:true,lower:true,known:true}),
      number("winRate","Legs %",winRate,{percent:true,known:true}),
      number("streak",label("Série max","Best streak"),streak,{known:!isPartial}),
      ...(model.sides.length===2?[
        number("hold","Hold",holdBreak?.holds??null,{known:true}),
        number("holdRate","Hold %",holdBreak?.holdRate??null,{percent:true,known:true}),
        number("break","Break",holdBreak?.breaks??null,{known:true}),
        number("breakRate","Break %",holdBreak?.breakRate??null,{percent:true,known:true}),
      ]:[]),
      number("avg","AVG3D",stats.avg,{decimal:true,estimated:stats.estimated}),
    ];
    const scoreMetrics:Metric[] = [
      ...(!fullSet?[number("remaining",label("Reste","Left"),left,{known:true,lower:true})]:[]),
      number("avg","AVG3D",stats.avg,{decimal:true,estimated:stats.estimated}),
      number("first9","First 9",first9.avg,{decimal:true,estimated:first9.estimated}),
      number("darts",label("Fléchettes","Darts"),stats.darts,{estimated:stats.estimated,compare:false}),
      number("visits",label("Volées","Visits"),stats.visits,{compare:false}),
      number("best",label("Meill. volée","Best visit"),stats.best),
      number("100","100+",(stats.buckets[2]??0)+(stats.buckets[3]??0)+(stats.buckets[4]??0)),
      number("140","140+",(stats.buckets[3]??0)+(stats.buckets[4]??0)),
      number("180","180",stats.buckets[4]??0),
    ];
    const feats=mergeAchievementCounts(side.members.map(id=>achievements[id]));
    const featMetrics=X01_ACHIEVEMENTS.filter(d=>d.id==="nine"||d.id==="nineMiss"||(d.id!=="max180"&&activeFeatIds.has(d.id))).map(d=>number("feat-"+d.id,label(d.fr,d.en),feats[d.id]??0,{compare:false}));
    const finishMetrics:Metric[] = [
      number("bestFinish",label("Meill. finish","Best checkout"),stats.bestFinish||null),
      number("finishes",label("Finishes réussis","Checkouts"),stats.finishes),
      number("opportunities",label("Volées de finition","Checkout visits"),stats.opportunities,{compare:false}),
      number("rate",label("Réussite finish","Checkout %"),rate,{percent:true}),
      number("bust","BUST",stats.busts,{lower:true}),
    ];
    return {...side,own,stats,wins,avatar:avatar(side.members[0]),remaining:left,metrics:view==="finish"?finishMetrics:fullSet&&view==="stats"?[...setMetrics,...featMetrics]:[...scoreMetrics,...featMetrics]};
  });
  const rows=summaries[0]?.metrics??[];
  const completedWinner = !isPartial && chosen.length>0
    ? summaries.find(s=>s.wins>0&&summaries.every(o=>o.id===s.id||s.wins>o.wins))?.id : undefined;
  const rank = (sideId:string) => completedWinner ? sideId===completedWinner?1:summaries.length===2?2:null : null;
  const isBest = (side:number,row:number) => {
    if(isPartial||summaries.length!==2) return false;
    const a=summaries[side]?.metrics[row], b=summaries[1-side]?.metrics[row];
    if (!a || !b) return false;
    return a.comparable!==null&&b.comparable!==null&&(a.lower?a.comparable<b.comparable:a.comparable>b.comparable);
  };
  const chosenVisit=visits.find(v=>v.id===detail);
  const selectLeg=(key:string)=>{setSelected(key);setView("stats");setDetail(null);};
  const estimated=visits.some(isEstimatedX01Visit);
  const title=fullSet?label("Bilan du set","Set recap"):label("Bilan de la manche","Leg recap");
  const showHit=(v:StatsVisit,d:StatsDart,i:number)=>v.syntheticDartIndices?.includes(i)?"—":!d.multiplier||!d.segment?"MISS":d.segment===25?(d.multiplier===2?"BULL":"25"):((["","S","D","T"][d.multiplier]??"")+d.segment);
  const renderSide=(s:typeof summaries[number],align:"left"|"right")=>{
    const r=rank(s.id);
    const medallions=<div className="xtr-medallions">{s.members.map((id,i)=><div className="xtr-medallion" key={id}><ProfileAvatar dataUrl={avatar(id)} label={playerName(id)} size={30} noFrame showStars={false} showDartOverlay={false} fallbackMode="local" loading="eager"/>{i===0&&r&&<b className={"xtr-rank"+(r===1?" first":"")}>{r}</b>}</div>)}</div>;
    return <div className={"xfs-end-player-head "+align} style={s.avatar?{"--xfs-avatar":'url("'+s.avatar+'")'} as React.CSSProperties:undefined}>
      <div className="xfs-end-player-avatar" aria-hidden="true"/>
      <div className="xtr-player-content">{medallions}<span title={s.name}>{s.name}</span></div>
    </div>;
  };
  const tabs:Tab[]=fullSet?["stats","performance","finish"]:["stats","finish","visits"];
  return <section className="xtr" style={{"--xfs-accent":accent} as React.CSSProperties}>
    {setEnd&&<><div className="xtr-scope" role="group" aria-label={label("Périmètre du bilan","Recap scope")}>
      <button type="button" aria-pressed={fullSet} onClick={()=>selectLeg("all")}>{label("Résumé du set","Set summary")}</button>
      <button type="button" disabled={!legs.length} aria-pressed={!fullSet} onClick={()=>{if(fullSet&&legs.length)selectLeg(legs[legs.length-1]!.key);}}>{label("Détails legs","Leg details")}</button>
    </div><div className="xtr-legs">
      {legs.map(l=>{
        const win=l.visits.find(v=>v.finish);
        const side=model.sides.find(s=>s.id===win?.sideId);
        const own=l.visits.filter(v=>v.sideId===side?.id);
        const darts=summarizeFloatingVisits(own,config.outMode);
        return <button type="button" className="xtr-leg" key={l.key} aria-pressed={selected===l.key} onClick={()=>selectLeg(l.key)}>
          <strong>LEG {l.leg}</strong><span>{side?.name??"—"}</span>
          {win&&<small>Finish {win.score} · {darts.darts}{darts.estimated?"*":""} darts</small>}
        </button>;
      })}
    </div></>}
    <div className="xtr-tabs" role="group" aria-label={label("Statistiques","Statistics")}>
      {tabs.map(item=><button type="button" key={item} aria-pressed={view===item} onClick={()=>{setView(item);setDetail(null);}}>
        <BottomNavIcon name={item==="stats"||item==="performance"?"stats":item==="finish"?"games":"agenda"} size={20}/>
        <span>{item==="stats"?"Score":item==="performance"?"Performance":item==="finish"?"Finish":label("Volées","Visits")}</span>
      </button>)}
    </div>
    <div className="xtr-sheet">
      <h3>{title}{fullSet?" "+state.currentSet:leg?" "+leg.leg:""}{view==="finish"?" · Finish":view==="performance"?" · Performance":view==="visits"?" · "+label("Volées","Visits"):""}</h3>
      {!visits.length?<p>{label("Données de manche indisponibles.","Leg data unavailable.")}</p>:view==="visits"&&leg?<><X01RoundTable sides={summaries.map(s=>({...s,average:fmt(s.stats.avg,s.stats.estimated)}))} perSide={summaries.map(s=>s.own.map(v=>({...v,playerName:playerName(v.playerId)})))} labels={{title:label("Volées","Visits"),remaining:label("Reste","Left"),average:"AVG3D",bust:"BUST"}} detail={detail} onSelect={id=>setDetail(detail===id?null:id)}/>
        {chosenVisit&&<div className="xtr-detail"><strong>{playerName(chosenVisit.playerId)}</strong><span>{chosenVisit.before} → {chosenVisit.after} · {chosenVisit.bust?"BUST":chosenVisit.score}</span><div className="xfs-hits">{chosenVisit.scoreOnly?label("Score saisi · impacts non connus","Entered score · unknown hits"):chosenVisit.darts.map((d,i)=><span className="xtr-hit" key={i}>{showHit(chosenVisit,d,i)}</span>)}</div></div>}
      </>:summaries.length===2?<div className="xtr-duel">
        <div className="xfs-end-duel-head">{renderSide(summaries[0]!,"left")}
          <div className="xtr-art" role="img" aria-label={label("Statistiques","Statistics")}>
            <img className="xtr-art-compact" src={fr?statsCompactFr:statsCompactEn} alt="" draggable={false}/>
            <img className="xtr-art-wide" src={fr?statsWideFr:statsWideEn} alt="" draggable={false}/>
          </div>{renderSide(summaries[1]!,"right")}</div>
        <div className="xfs-end-duel-table">{rows.map((metric,i)=><div className="xfs-end-duel-row" key={metric.key}>
          {[0,1,2].map(j=>{if(j===1)return <div key="label" className="xfs-end-duel-label">{metric.label}</div>;
            const index=j/2, side=index===0?"left":"right", best=isBest(index,i)?" best":"";
            return <div key={side} className={"xfs-end-duel-value "+side+best}>{summaries[index]?.metrics[i]?.display??"—"}<span aria-hidden="true" className={"xfs-end-line "+side+best}/></div>;
          })}
        </div>)}</div>
      </div>:<div className="xfs-table-scroll"><table className="xfs-table"><thead><tr><th>STATS</th>{summaries.map(s=><th key={s.id}>{s.name}</th>)}</tr></thead><tbody>{rows.map((metric,i)=><tr key={metric.key}><th scope="row">{metric.label}</th>{summaries.map(s=><td key={s.id}>{s.metrics[i]?.display??"—"}</td>)}</tr>)}</tbody></table></div>}
      {(isPartial||estimated)&&<p className="xtr-note">{isPartial?label("Replay partiel : seules les données disponibles sont affichées.","Partial replay: only available data shown."):""} {estimated?label("* Nombre de fléchettes / moyennes estimés.","* Estimated dart count / averages."):""}</p>}
      {view==="finish"&&visits.length>0&&<p className="xtr-note">{label("Finition : réussites / volées avec finish possible (pas les tentatives de double).","Checkout: successes / visits with possible checkout (not double attempts).")}</p>}
    </div>
  </section>;
}
