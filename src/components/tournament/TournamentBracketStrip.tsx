import React from "react";
import type { TournamentMatch, Tournament } from "../../lib/tournaments/types";

type SlotInfo = {
  label: string;
  shortLabel: string;
  avatar: string;
  isSeed: boolean;
};

function seedLabelParts(raw: string | null | undefined) {
  const label = String(raw || "").trim();
  const match = label.match(/(\d+)(?:er|e)\s+poule\s+([A-Z])/i);
  if (!match) return { short: label || "?", full: label || "À déterminer" };
  const rank = Number(match[1] || 0);
  const group = String(match[2] || "").toUpperCase();
  const full = rank === 1 ? `Vainqueur groupe ${group}` : `${rank}e poule ${group}`;
  return { short: `${group}${rank || "?"}`, full };
}

function humanSlotLabel(
  matchId: string | null | undefined,
  allMatches: TournamentMatch[],
  prefix: "Vainqueur" | "Perdant",
) {
  const id = String(matchId || "");
  if (!id) return "";
  const target = allMatches.find((entry) => String(entry.id) === id);
  if (!target) return `${prefix} tour précédent`;
  return `${prefix} Match ${Number(target.orderIndex ?? 0) + 1}`;
}

function avatarOf(player: any) {
  return player?.avatarDataUrl || player?.avatarUrl || player?.avatar || "";
}

/** A connected knockout tree. Navigation slides exactly one complete round at a time. */
export default function TournamentBracketStrip({matches, playersById, getScore, onOpenMatch, accent="#4fb4ff", sport="darts", compact=true, tournament, placements=[]}: {
  matches:TournamentMatch[]; playersById:Record<string,any>;
  getScore:(m:any)=>{a:number,b:number}|null;
  onOpenMatch:(m:any)=>void; accent?:string; sport?:string; compact?:boolean; tournament?:Tournament | null; placements?:TournamentMatch[];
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
  const rowStep=compact?76:102;
  const rowHeight=compact?52:82;
  const firstCount=Math.max(1,rounds[0]?.entries.length||1);
  const baseHeight=Math.max(140,firstCount*rowStep);
  const finalVisible=visible.some(r=>r.round===rounds.at(-1)?.round);
  const placementTop=rowStep*Math.pow(2,Math.max(0,rounds.length-1))/2+rowHeight/2+12;
  const totalHeight=finalVisible&&placements.length?Math.max(baseHeight,placementTop+placements.length*(rowHeight+42)):baseHeight;
  const centerY=(roundPosition:number,itemIndex:number)=>{
    const realIndex=roundPosition+active;
    const expected=Math.pow(2,realIndex);
    return rowStep*((itemIndex+.5)*expected);
  };

  const slotInfo=(m:TournamentMatch, side:"a"|"b"):SlotInfo=>{
    const playerId = String(side === "a" ? m.aPlayerId || "" : m.bPlayerId || "");
    const player = playerId ? playersById[playerId] : null;
    if (player && playerId && !playerId.startsWith("__TBD__") && !playerId.startsWith("__BYE__")) {
      return { label: String(player.name || "Joueur"), shortLabel: String(player.name || "?").slice(0, 2).toUpperCase(), avatar: avatarOf(player), isSeed: false };
    }
    const seedRaw = String((m as any)[side+"SeedLabel"] || "");
    if (seedRaw) {
      const seed = seedLabelParts(seedRaw);
      return { label: seed.full, shortLabel: seed.short, avatar: "", isSeed: true };
    }
    const loserSource = String((m as any)[side+"FromLoserMatchId"] || "");
    if (loserSource) {
      const full = humanSlotLabel(loserSource, matches, "Perdant");
      return { label: full, shortLabel: `P${(matches.find((entry)=>String(entry.id)===loserSource)?.orderIndex ?? 0) + 1}`, avatar: "", isSeed: true };
    }
    const feeder = side === "a" ? String(m.aFromMatchId || "") : String(m.bFromMatchId || "");
    if (feeder) {
      const full = humanSlotLabel(feeder, matches, "Vainqueur");
      return { label: full, shortLabel: `M${(matches.find((entry)=>String(entry.id)===feeder)?.orderIndex ?? 0) + 1}`, avatar: "", isSeed: true };
    }
    return { label: "À déterminer", shortLabel: "?", avatar: "", isSeed: true };
  };

  const compactSlot = (info: SlotInfo) => (
    <span
      className={`mss-bracket-avatar ${info.isSeed ? "mss-bracket-avatar--seed" : ""}`}
      title={info.label}
      style={compact ? {
        width: 42,
        height: 42,
        borderRadius: "50%",
        border: `1px solid ${info.isSeed ? "rgba(255,207,115,.48)" : "rgba(255,255,255,.16)"}`,
        background: info.isSeed ? "linear-gradient(180deg,rgba(58,42,10,.92),rgba(15,10,3,.98))" : "linear-gradient(180deg,rgba(19,32,47,.95),rgba(6,12,20,.98))",
        boxShadow: info.isSeed ? "0 0 18px rgba(255,207,115,.14)" : "0 0 16px rgba(79,180,255,.12)",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        color: info.isSeed ? "#ffd98c" : "#fff",
        fontWeight: 900,
        fontSize: info.isSeed ? 10 : 11,
      } : undefined}
    >
      {info.avatar ? <img src={info.avatar} alt={info.label} style={{width:"100%",height:"100%",objectFit:"cover"}}/> : <span>{info.shortLabel}</span>}
    </span>
  );

  const card=(m:TournamentMatch)=>{
    const a=slotInfo(m,"a");
    const b=slotInfo(m,"b");
    const sc=m.status==="done"?getScore(m):null;
    if (compact) {
      return <button type="button" key={m.id} onClick={()=>onOpenMatch(m)}
        aria-label={`${a.label} ${sc?`${sc.a} à ${sc.b}`:"contre"} ${b.label} — détail du match`}
        title={`${a.label} ${sc?`${sc.a} – ${sc.b}`:"VS"} ${b.label}`}
        style={{
          width: "100%",
          height: "100%",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,.08)",
          background: "rgba(4,10,19,.42)",
          display: "grid",
          gridTemplateColumns: "1fr auto 1fr",
          alignItems: "center",
          gap: 10,
          padding: "4px 8px",
          cursor: "pointer",
        }}>
          <div style={{display:"flex",justifyContent:"flex-start",alignItems:"center",gap:6,minWidth:0}}>{compactSlot(a)}<small style={{color:"#d6e2ef",fontSize:10,fontWeight:800,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{a.isSeed ? a.shortLabel : a.label}</small></div>
          <strong style={{fontSize:sc?16:12,color:sc?"#ffcf73":"#9ab0c5",whiteSpace:"nowrap"}}>{sc?`${sc.a}–${sc.b}`:"VS"}</strong>
          <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center",gap:6,minWidth:0}}><small style={{color:"#d6e2ef",fontSize:10,fontWeight:800,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{b.isSeed ? b.shortLabel : b.label}</small>{compactSlot(b)}</div>
        </button>;
    }
    const side=(info:SlotInfo,s:"a"|"b") => <span className={`mss-bracket-avatar ${info.isSeed?"mss-bracket-avatar--seed":""}`} title={info.label}>
      {info.avatar ? <img src={info.avatar} alt={info.label}/> : info.isSeed ? <small>{info.label}</small> : <span>{String(info.label||"?").slice(0,1).toUpperCase()}</span>}
    </span>;
    return <button type="button" key={m.id} onClick={()=>onOpenMatch(m)}
      className={`mss-bracket-duel ${sc?"mss-bracket-duel--score":"mss-bracket-duel--vs"} ${sport==="darts"?"":"mss-bracket-duel--neutral"}`}
      aria-label={`${a.label} ${sc?`${sc.a} à ${sc.b}`:"contre"} ${b.label} — détail du match`}>
      {side(a,"a")}
      {sc?<strong className="mss-bracket-score">{sc.a} – {sc.b}</strong>:<span className="mss-bracket-score mss-bracket-score--empty" aria-hidden="true">VS</span>}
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
          {links.map(({key,d})=><path key={key} d={d} fill="none" stroke={accent} strokeOpacity=".52" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>) }
        </svg>
        {finalVisible&&placements.map((m,i)=><div key={m.id} className="mss-bracket-tree-cell" style={{left:(visible.length-1)*colWidth+8,width:colWidth-16,top:placementTop+i*(rowHeight+42),height:rowHeight+36}}><div className="mss-bracket-tree-head" style={{margin:"0 0 4px"}}><strong style={{color:accent,padding:"5px"}}>{m.placementRank||3}ème place</strong></div><div style={{height:rowHeight}}>{card(m)}</div></div>)}
        {visible.flatMap(({entries,round},pos)=>entries.map((m,i)=><div key={`${round}-${m.id}`} className="mss-bracket-tree-cell" style={{left:pos*colWidth+8,width:colWidth-16,top:centerY(pos,i)-rowHeight/2,height:rowHeight}}>{card(m)}</div>))}
      </div>
    </div>
  </section>;
}
