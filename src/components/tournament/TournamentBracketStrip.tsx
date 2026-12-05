import React from "react";
import type { TournamentMatch, Tournament } from "../../lib/tournaments/types";

/** A connected knockout tree. Navigation slides exactly one complete round at a time. */
export default function TournamentBracketStrip({matches, playersById, getScore, onOpenMatch, accent="#4fb4ff", sport="darts", compact=true, tournament}: {
  matches:TournamentMatch[]; playersById:Record<string,any>;
  getScore:(m:any)=>{a:number,b:number}|null;
  onOpenMatch:(m:any)=>void; accent?:string; sport?:string; compact?:boolean; tournament?:Tournament | null;
}) {
  const frame=React.useRef<HTMLDivElement>(null);
  const [offset,setOffset]=React.useState(0);
  const [width,setWidth]=React.useState(900);
  React.useEffect(()=>{
    const el=frame.current;
    if(!el)return;
    const measure=()=>setWidth(Math.max(300,Math.round(el.clientWidth)));
    measure();
    const obs=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
    obs?.observe(el);
    window.addEventListener("resize",measure);
    return ()=>{obs?.disconnect();window.removeEventListener("resize",measure);};
  },[]);
  const columns=width<540?1:width<830?2:3;
  const rounds=React.useMemo(()=>{
    const map=new Map<number,TournamentMatch[]>();
    for(const m of matches) {
      const round=Number(m.roundIndex??0);
      if(!map.has(round))map.set(round,[]);
      map.get(round)!.push(m);
    }
    return [...map.entries()].sort((a,b)=>a[0]-b[0]).map(([round,entries])=>({round,entries:entries.slice().sort((a,b)=>Number(a.orderIndex??0)-Number(b.orderIndex??0))}));
  },[matches]);
  React.useEffect(()=>setOffset(0),[rounds.length,matches.length]);
  const active=Math.min(Math.max(0,offset),Math.max(0,rounds.length-columns));
  const visible=rounds.slice(active,active+columns);
  const labelAt=(index:number)=>{
    // Lorsqu'une deuxième chance ajoute un barrage en tête de consolante,
    // ne pas nommer « 1/8e » une manche qui n'aligne que quatre rencontres.
    if(index===0 && matches[0]?.phase==='repechage' && tournament?.repechage?.reentryFromMain==='first_round' && (rounds[0]?.entries.length||0)<8) return 'Barrage consolante';
    const remaining=rounds.length-index-1;
    if(remaining===0)return "Finale";
    if(remaining===1)return "Demi-finales";
    if(remaining===2)return "Quarts de finale";
    if(remaining===3)return "Huitièmes de finale";
    if(remaining===4)return "Seizièmes de finale";
    return `Tour ${index+1}`;
  };
  const colWidth=width/Math.max(1,visible.length);
  const rowStep=compact?92:102;
  const rowHeight=compact?70:82;
  const firstCount=Math.max(1,rounds[0]?.entries.length||1);
  const totalHeight=Math.max(140,firstCount*rowStep);
  const centerY=(roundPosition:number,itemIndex:number)=>{
    const realIndex=roundPosition+active;
    const expected=Math.pow(2,realIndex);
    return rowStep*((itemIndex+.5)*expected);
  };
  const feederText=(m:TournamentMatch,side:"a"|"b")=>{
    const specific=String((m as any)[side+"SeedLabel"]||"");
    if(specific)return specific;
    if((m as any)[side+"FromLoserMatchId"])return "Éliminé du tableau principal";
    const feeder=side==="a"?m.aFromMatchId:m.bFromMatchId;
    if(feeder)return "Vainqueur tour précédent";
    // Legacy group draw fallback is shown only in the first round and only for 2 qualifiers per group.
    if(m.phase==="ko"&&Number(m.roundIndex||0)===0&&tournament?.viewKind==="groups_ko"){
      const groups=Math.max(1,Number(tournament.stages?.[0]?.groups||1));
      const qual=Math.max(1,Number(tournament.stages?.[0]?.qualifiersPerGroup||2));
      if(groups>1&&qual===2){
        const index=rounds[0]?.entries.findIndex(x=>x.id===m.id)??-1;
        if(index>=0)return side==="a"?`1er poule ${String.fromCharCode(65+index%groups)}`:`2e poule ${String.fromCharCode(65+(index+1)%groups)}`;
      }
    }
    return "À déterminer";
  };
  const avatar=(p:any)=>p?.avatarDataUrl||p?.avatarUrl||p?.avatar||"";
  const card=(m:TournamentMatch)=>{
    const a=playersById[String(m.aPlayerId||"")],b=playersById[String(m.bPlayerId||"")];
    const sc=m.status==="done"?getScore(m):null;
    const side=(p:any,s:"a"|"b")=>{
      const label=p?String(p.name||"?"):feederText(m,s);
      return <span className={`mss-bracket-avatar ${p?"":"mss-bracket-avatar--seed"}`} title={label}>
        {avatar(p)?<img src={avatar(p)} alt={label}/>:p?<span>{String(p.name||"?").slice(0,1).toUpperCase()}</span>:<small>{label}</small>}
      </span>;
    };
    return <button type="button" key={m.id} onClick={()=>onOpenMatch(m)}
      className={`mss-bracket-duel ${sc?"mss-bracket-duel--score":"mss-bracket-duel--vs"} ${sport==="darts"?"":"mss-bracket-duel--neutral"}`}
      aria-label={`${a?.name||feederText(m,"a")} ${sc?`${sc.a} à ${sc.b}`:"contre"} ${b?.name||feederText(m,"b")} — détail du match`}>
      {side(a,"a")}
      {sc?<strong className="mss-bracket-score">{sc.a} – {sc.b}</strong>:<span className="mss-bracket-score mss-bracket-score--empty" aria-hidden="true"/>}
      {side(b,"b")}
    </button>;
  };
  if(!rounds.length)return <p style={{fontSize:12,color:"#9db0c5"}}>Le tableau sera disponible après la qualification des participants.</p>;
  const links:{key:string,d:string}[]=[];
  visible.forEach(({entries},pos)=>{
    if(pos===visible.length-1)return;
    const next=visible[pos+1].entries;
    entries.forEach((m,index)=>{
      const target=next.findIndex(n=>n.id===m.nextMatchId);
      if(target<0)return;
      const y1=centerY(pos,index),y2=centerY(pos+1,target);
      const from=(pos+1)*colWidth-8,to=(pos+1)*colWidth+8;
      links.push({key:m.id,d:`M${from} ${y1} H${(from+to)/2} V${y2} H${to}`});
    });
  });
  return <section className="mss-bracket-strip mss-bracket-tree" ref={frame} aria-label="Arbre des rencontres éliminatoires">
    <div className="mss-bracket-strip-nav">
      <span style={{color:accent,fontWeight:850}}>{rounds.length} tours · {matches.length} rencontres</span>
      <div className="mss-bracket-strip-arrows">
        <button type="button" disabled={active===0} onClick={()=>setOffset(Math.max(0,active-1))} aria-label="Afficher le tour précédent" title="Tour précédent">‹</button>
        <span className="mss-bracket-position">{active+1}–{Math.min(rounds.length,active+columns)} / {rounds.length}</span>
        <button type="button" disabled={active+columns>=rounds.length} onClick={()=>setOffset(Math.min(Math.max(0,rounds.length-columns),active+1))} aria-label="Afficher le tour suivant" title="Tour suivant">›</button>
      </div>
    </div>
    <div className="mss-bracket-tree-head" style={{gridTemplateColumns:`repeat(${visible.length},minmax(0,1fr))`}}>
      {visible.map(({round},pos)=><strong key={round} style={{color:accent}}>{labelAt(active+pos)}</strong>)}
    </div>
    <div className="mss-bracket-tree-viewport" style={{height:Math.min(560,totalHeight+18)}}>
      <div className="mss-bracket-tree-canvas" style={{height:totalHeight,width:"100%"}}>
        <svg className="mss-bracket-tree-lines" viewBox={`0 0 ${width} ${totalHeight}`} preserveAspectRatio="none" aria-hidden="true">
          {links.map(({key,d})=><path key={key} d={d} fill="none" stroke={accent} strokeOpacity=".52" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>)}
        </svg>
        {visible.flatMap(({entries,round},pos)=>entries.map((m,i)=><div key={`${round}-${m.id}`} className="mss-bracket-tree-cell" style={{left:pos*colWidth+8,width:colWidth-16,top:centerY(pos,i)-rowHeight/2,height:rowHeight}}>{card(m)}</div>))}
      </div>
    </div>
  </section>;
}
