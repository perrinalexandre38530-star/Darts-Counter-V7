import React from "react";
import X01FitContent from "./gameplay/X01FitContent";
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const count=Math.max(1,Math.floor(size));
  return items.length?Array.from({length:Math.ceil(items.length/count)},(_,i)=>items.slice(i*count,(i+1)*count)):[[]];
}
/** Page navigation remains outside the fitted content and accessible by touch,
 * buttons and keyboard. Page position clamps when a live visit is undone. */
export default function X01PagedContent({pages,fr,labels}:{pages:React.ReactNode[];fr:boolean;labels?:string[]}) {
  const [page,setPage]=React.useState(0);
  const last=Math.max(0,pages.length-1),index=Math.min(page,last);
  const touch=React.useRef<{x:number;y:number}|null>(null);
  const go=(delta:number)=>setPage(Math.max(0,Math.min(last,index+delta)));
  return <section className="xfs-paged">
    <div className="xfs-page-viewport" onTouchStart={e=>{const t=e.touches[0];if(t)touch.current={x:t.clientX,y:t.clientY};}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const d=e.changedTouches[0];if(!d)return;const dx=d.clientX-start.x,dy=d.clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx<0?1:-1);}}>
      <X01FitContent key={index}>{pages[index]}</X01FitContent>
    </div>
    {pages.length>1&&<nav className="xfs-page-nav" aria-label={fr?"Pages":"Pages"}>
      <button type="button" disabled={index===0} onClick={()=>go(-1)} aria-label={fr?"Page précédente":"Previous page"}>‹</button>
      <span aria-live="polite">{labels?.[index]&&<strong>{labels[index]} · </strong>}{index+1} / {pages.length}</span>
      <button type="button" disabled={index===last} onClick={()=>go(1)} aria-label={fr?"Page suivante":"Next page"}>›</button>
    </nav>}
  </section>;
}
