import React from "react";
import {isCompactHomeViewport} from "./homeCompact";

function read():boolean {
  if(typeof window==="undefined")return false;
  if(!window.matchMedia("(orientation:landscape)").matches)return false;
  const vv=window.visualViewport;
  const useVisual=vv && Math.abs(vv.scale-1)<.01;
  return isCompactHomeViewport(useVisual?vv.width:window.innerWidth,useVisual?vv.height:window.innerHeight,
    document.documentElement.dataset.mscDevice||"",window.matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints>0);
}
export function useCompactHome(enabled=true):boolean {
  const [compact,setCompact]=React.useState(read);
  React.useEffect(()=>{
    if(!enabled)return;
    const update=()=>setCompact(read());
    const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-msc-device"]});
    window.addEventListener("resize",update);
    window.visualViewport?.addEventListener("resize",update);
    update();
    return()=>{observer.disconnect();window.removeEventListener("resize",update);window.visualViewport?.removeEventListener("resize",update);};
  },[enabled]);
  return enabled&&compact;
}
