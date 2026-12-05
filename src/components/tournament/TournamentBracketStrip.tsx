import React from "react";
import type { TournamentMatch } from "../../lib/tournaments/types";

/** A round-at-a-time knockout bracket. Arrow clicks replace columns; no inert horizontal scroll. */
export default function TournamentBracketStrip({matches, playersById, getScore, onOpenMatch, accent="#4fb4ff", sport="darts", compact=true}: {
  matches:TournamentMatch[]; playersById:Record<string,any>;
  getScore:(m:any)=>{a:number,b:number}|null;
  onOpenMatch:(m:any)=>void; accent?:string; sport?:string; compact?:boolean;
}) {
  const [offset,setOffset]=React.useState(0);
  const [columns,setColumns]=React.useState(3);
  React.useEffect(()=>{
    const update=()=>setColumns(window.innerWidth<740?1:window.innerWidth<1150?2:3);
    update();window.addEventListener("resize",update);return ()=>window.removeEventListener("resize",update);
  },[]);
  const rounds=React.useMemo(()=>{
    const map=new Map<number,TournamentMatch[]>();
    for(const m of matches) {
      const round=Number(m.roundIndex??0);
      if(!map.has(round))map.set(round,[]);
      map.get(round)!.push(m);
    }
    return [...map.entries()].sort((a,b)=>a[0]-b[0]).map(([round,entries])=>({round, entries:entries.slice().sort((a,b)=>Number(a.orderIndex??0)-Number(b.orderIndex??0))}));
  },[matches]);
  React.useEffect(()=>setOffset(0),[matches.length,rounds.length]);
  const active=Math.min(Math.max(0,offset),Math.max(0,rounds.length-columns));
  const visible=rounds.slice(active,active+columns);
  const titleOf=(index:number)=>{
    const stages=rounds.length-index-1;
    if(stages===0)return "Finale";
    if(stages===1)return "Demi-finales";
    if(stages===2)return "Quarts de finale";
    if(stages===3)return "Huitièmes de finale";
    if(stages===4)return "Seizièmes de finale";
    return `Tour ${index+1}`;
  };
  const card=(m:TournamentMatch)=>{
    const a=playersById[String(m.aPlayerId||"")], b=playersById[String(m.bPlayerId||"")];
    const sc=m.status==="done"?getScore(m):null;
    const avatar=(p:any)=>p?.avatarDataUrl||p?.avatarUrl||p?.avatar||"";
    const fallback=(p:any)=>String(p?.name||"?").slice(0,1).toUpperCase();
    return <button type="button" key={m.id} onClick={()=>onOpenMatch(m)}
      className={`mss-bracket-duel ${sc?"mss-bracket-duel--score":"mss-bracket-duel--vs"} ${sport==="darts"?"":"mss-bracket-duel--neutral"}`}
      aria-label={`${a?.name||"À définir"} ${sc?`${sc.a} à ${sc.b}`:"contre"} ${b?.name||"À définir"} — ouvrir le match`}
      title={`${a?.name||"À définir"} — ${b?.name||"À définir"}`}>
      <span className="mss-bracket-avatar">{avatar(a)?<img src={avatar(a)} alt=""/>:fallback(a)}</span>
      {sc?<strong className="mss-bracket-score">{sc.a} – {sc.b}</strong>:<span className="mss-bracket-score mss-bracket-score--empty" aria-hidden="true"/>}
      <span className="mss-bracket-avatar">{avatar(b)?<img src={avatar(b)} alt=""/>:fallback(b)}</span>
    </button>;
  };
  if(!rounds.length)return <p style={{fontSize:12,color:"#9db0c5"}}>Le tableau sera disponible après la qualification des participants.</p>;
  return <section className="mss-bracket-strip" aria-label="Tableau éliminatoire">
    <div className="mss-bracket-strip-nav">
      <span style={{color:accent,fontWeight:850}}>{rounds.length} tours · {matches.length} rencontres</span>
      <div className="mss-bracket-strip-arrows">
        <button type="button" disabled={active===0} onClick={()=>setOffset(Math.max(0,active-1))} aria-label="Afficher le tour précédent" title="Tour précédent">‹</button>
        <button type="button" disabled={active+columns>=rounds.length} onClick={()=>setOffset(Math.min(rounds.length-columns,active+1))} aria-label="Afficher le tour suivant" title="Tour suivant">›</button>
      </div>
    </div>
    <div className="mss-bracket-columns" style={{gridTemplateColumns:`repeat(${Math.max(1,visible.length)},minmax(0,1fr))`}}>
      {visible.map(({round,entries},index)=><div key={round} className="mss-bracket-column">
        <div className="mss-bracket-column-heading" style={{color:accent}}>{titleOf(active+index)}</div>
        <div className={`mss-bracket-round-cards ${compact?"is-compact":""}`}>
          {entries.map(card)}
        </div>
      </div>)}
    </div>
  </section>;
}
