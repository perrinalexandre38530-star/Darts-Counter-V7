import { useSyncExternalStore } from "react";

function subscribe(callback:()=>void) {
  window.addEventListener("dc:floating-controls-refresh",callback);
  return ()=>window.removeEventListener("dc:floating-controls-refresh",callback);
}
export function useHomeTopNavSlot(route:string|undefined, id:"organizations"|"awena"|"sport", enabled=true) {
  return useSyncExternalStore(subscribe,()=> route==="home" && enabled
    ? document.getElementById(`mss-home-topnav-${id}`) : null,()=>null);
}
