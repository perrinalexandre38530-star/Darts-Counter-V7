import React from "react";
import X01FitContent from "./gameplay/X01FitContent";
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const count=Math.max(1,Math.floor(size));
  return items.length?Array.from({length:Math.ceil(items.length/count)},(_,i)=>items.slice(i*count,(i+1)*count)):[[]];
}
/** Page navigation remains outside the fitted content and accessible by touch,
 * buttons and keyboard. Page position clamps when a live visit is undone. */
export default function X01PagedContent({pages,fr,labels,adaptive=false,onCapacity}:{pages:React.ReactNode[];fr:boolean;labels?:string[];adaptive?:boolean;onCapacity?:(height:number,rowHeight:number,headerHeight:number)=>void}) {
  const [page,setPage]=React.useState(0);
  const viewport=React.useRef<HTMLDivElement>(null);
  const measure=React.useRef<HTMLDivElement>(null);
  const [groups,setGroups]=React.useState<number[][]>([]);
  React.useLayoutEffect(()=>{
    if(!adaptive)return;
    const v=viewport.current,m=measure.current;if(!v||!m)return;
    const update=()=>{
      const host=v.parentElement;if(!host)return;
      const available=host.clientHeight;if(!available)return;
      const heights=Array.from(m.children,el=>Math.ceil(el.getBoundingClientRect().height));
      const row=m.querySelector('.xfs-end-duel-row, .xfs-table tbody tr');
      const head=m.querySelector('.xfs-end-duel-head, .xfs-table thead');
      if(row&&head)onCapacity?.(Math.max(1,available-44),row.getBoundingClientRect().height,head.getBoundingClientRect().height);
      const pack=(limit:number)=>{const result:number[][]=[];let used=0;heights.forEach((h,i)=>{if(!result.length||used+h+6>limit){result.push([]);used=0;}result[result.length-1]?.push(i);used+=h+6;});return result;};
      // Reserve navigation only when the full content cannot fit.
      const full=pack(available);
      const next=full.length<=1?full:pack(Math.max(1,available-44));
      setGroups(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    };
    let raf=0;const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(update);};
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
    ro?.observe(v);if(v.parentElement)ro?.observe(v.parentElement);ro?.observe(m);Array.from(m.children).forEach(el=>ro?.observe(el));
    update();window.addEventListener('resize',schedule);
    return()=>{cancelAnimationFrame(raf);ro?.disconnect();window.removeEventListener('resize',schedule);};
  },[adaptive,pages.length,onCapacity]);
  const valid=adaptive&&groups.flat().length===pages.length;
  const visible=valid?groups.map(group=><div className="xfs-adaptive-group">{group.map(i=><div className="xfs-adaptive-block" key={i}>{pages[i]}</div>)}</div>):pages;
  const last=Math.max(0,visible.length-1),index=Math.min(page,last);
  const labelIndex=valid?groups[index]?.[0]:index;
  const pageLabel=labelIndex===undefined?undefined:labels?.[labelIndex];
  const touch=React.useRef<{x:number;y:number}|null>(null);
  const go=(delta:number)=>setPage(Math.max(0,Math.min(last,index+delta)));
  return <section className="xfs-paged">
    <div className="xfs-page-viewport" ref={viewport} onTouchStart={e=>{const t=e.touches[0];if(t)touch.current={x:t.clientX,y:t.clientY};}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const d=e.changedTouches[0];if(!d)return;const dx=d.clientX-start.x,dy=d.clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx<0?1:-1);}}>
      <X01FitContent key={index}>{visible[index]}</X01FitContent>
      {adaptive&&<div ref={measure} className="xfs-adaptive-measure" aria-hidden="true">{pages.map((node,i)=><div className="xfs-adaptive-block" key={i}>{node}</div>)}</div>}
    </div>
    {visible.length>1&&<nav className="xfs-page-nav" aria-label={fr?"Pages":"Pages"}>
      <button type="button" disabled={index===0} onClick={()=>go(-1)} aria-label={fr?"Page précédente":"Previous page"}>‹</button>
      <span aria-live="polite">{pageLabel&&<strong>{pageLabel} · </strong>}{index+1} / {visible.length}</span>
      <button type="button" disabled={index===last} onClick={()=>go(1)} aria-label={fr?"Page suivante":"Next page"}>›</button>
    </nav>}
  </section>;
}
