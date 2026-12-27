import React from "react";

/** Measure the untransformed content against a real allocated slot. No resize
 * feedback from inverse-width transforms, no minimum scale that clips content. */
export default function X01FitContent({children, className = ""}: {children: React.ReactNode; className?: string}) {
  const outer = React.useRef<HTMLDivElement>(null);
  const inner = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(1);
  const [slotHeight, setSlotHeight] = React.useState(0);
  React.useLayoutEffect(() => {
    const o=outer.current, i=inner.current;
    if (!o || !i) return;
    let raf=0;
    const measure=()=>{
      const w=o.clientWidth,h=o.clientHeight, iw=i.offsetWidth,ih=i.offsetHeight;
      if(w>0&&h>0&&iw>0&&ih>0) {
        setSlotHeight(old=>old===h?old:h);
        const next=Math.min(1,w/iw,h/ih);
        setScale(old=>Math.abs(old-next)<0.002?old:next);
      }
    };
    const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
    measure();
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule):null;
    observer?.observe(o);observer?.observe(i);
    window.addEventListener("resize",schedule);
    return()=>{cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener("resize",schedule);};
  },[]);
  return <div ref={outer} className={`x01-fit-slot ${className}`} style={{position:"relative",flex:"1 1 0",width:"100%",minWidth:0,minHeight:0,overflow:"hidden"}}>
    <div ref={inner} style={{position:"absolute",top:0,left:0,width:"100%",minHeight:slotHeight || undefined,display:"flex",flexDirection:"column",transformOrigin:"top center",transform:`scale(${scale})`}}>{children}</div>
  </div>;
}
