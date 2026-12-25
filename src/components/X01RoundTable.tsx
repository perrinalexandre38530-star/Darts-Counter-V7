import * as React from 'react';
import './X01FloatingStats.css';

// Shared between X01 Play and the archived match. Only confirmed visits are
// supplied by the caller; an absent visit is not a zero-score round.
export type X01RoundSide = { id:string; name:string; members:string[]; avatar?:string|null; remaining?:number|null; average:string; color?:string };
export type X01RoundVisit = { id:number; playerName?:string; score:number|null; bust:boolean; finish:boolean; after?:number|null };
type Props = { sides:X01RoundSide[]; perSide:X01RoundVisit[][]; labels:{ title:string; remaining:string; average:string; bust:string }; offset?:number; compactLive?:boolean; detail?:number|null; onSelect?:(id:number)=>void };
export function X01RoundTable({sides,perSide,labels,offset=0,compactLive=false,detail,onSelect}:Props){
  const duel=sides.length===2;
  const length=Math.max(0,...perSide.map(v=>v.length));
  return <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={labels.title}>
    <table className={`xfs-visits ${duel?'duel':''} ${compactLive?'xfs-live-rounds':''}`}>
      <thead><tr>
        {!duel&&<th className="xfs-num">#</th>}
        {sides.map((s,i)=><React.Fragment key={s.id}>
          {duel&&i===1&&<th className="xfs-num">{compactLive?"":"#"}</th>}
          <th scope="col"><div className="xfs-side-head" style={{...(s.avatar?{'--xfs-avatar':`url("${s.avatar}")`}:{}),...(s.color?{'--xfs-side':s.color}:{})} as React.CSSProperties}>
            <div className="xfs-side-head-avatar" aria-hidden="true"/>
            <span className="xfs-name">{s.name}</span>
            <strong className="xfs-score">{s.remaining??'—'}</strong>
            <small>{!compactLive&&<span>{labels.remaining}</span>}<span>{labels.average}</span><b>{s.average}</b></small>
          </div></th>
        </React.Fragment>)}
      </tr></thead>
      <tbody>{Array.from({length},(_,i)=><tr key={offset+i}>
        {!duel&&<th scope="row" className="xfs-num">{offset+i+1}</th>}
        {sides.map((s,j)=>{
          const v=perSide[j]?.[i];
          const cls=`xfs-visit ${v?.finish?'finish':v?.bust?'bust':(v?.score??0)>=100?'power':''}`;
          const content=v?<>{s.members.length>1&&<small>{v.playerName}</small>}<strong>{v.bust?labels.bust:v.score??'—'}</strong>{v.finish&&<small>FINISH</small>}</>:null;
          return <React.Fragment key={s.id}>
            {duel&&j===1&&<th scope="row" className="xfs-num">{offset+i+1}</th>}
            <td style={s.color?{'--xfs-side':s.color} as React.CSSProperties:undefined}><div className={compactLive?"xfs-round-cell "+(duel&&j===0?"left":"right"):""}>{compactLive&&v&&v.after!=null&&<span className="xfs-round-left" title={labels.remaining}>{v.after}</span>}{!v?'—':onSelect?<button type="button" className={cls} aria-pressed={detail===v.id} onClick={()=>onSelect(v.id)}>{content}</button>:<div className={cls}>{content}</div>}</div></td>
          </React.Fragment>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
