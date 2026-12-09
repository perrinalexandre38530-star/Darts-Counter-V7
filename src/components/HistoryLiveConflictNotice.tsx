import React from "react";
import { getAccountScopeId } from "../lib/accountScope";
import { chooseHistoryLiveConflict, getHistoryLiveConflict, LIVE_CONFLICT_EVENT } from "../lib/historyLiveAccountSync";

export default function HistoryLiveConflictNotice({ id }: { id:string }) {
  const [,refresh]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    const listener=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.id===id&&d?.owner===getAccountScopeId())refresh();};
    window.addEventListener(LIVE_CONFLICT_EVENT,listener);
    return ()=>window.removeEventListener(LIVE_CONFLICT_EVENT,listener);
  },[id]);
  const owner=getAccountScopeId(), conflict=getHistoryLiveConflict(owner,id);
  if(!owner||!conflict)return null;
  const desc=(v:typeof conflict.local)=>v?`${new Date(v.time).toLocaleString()}${v.darts!=null?` · ${v.darts} fléchettes`:""}`:"Version absente";
  const choose=(choice:"local"|"remote")=>{
    if(getAccountScopeId()!==owner)return;
    if(window.confirm(`Conserver ${choice==="local"?"la version de cet appareil":"la version du compte"} ? L'autre version de cette partie sera remplacée après validation de la synchronisation.`))chooseHistoryLiveConflict(owner,id,choice);
  };
  return <div onClick={e=>e.stopPropagation()} style={{border:"1px solid #d6a049",borderRadius:10,padding:8,color:"#ffd28c",fontSize:11,display:"grid",gap:5}}>
    <strong>CONFLIT DE SYNCHRONISATION</strong>
    <span>Cet appareil : {desc(conflict.local)}</span>
    <span>Mon compte : {desc(conflict.remote)}</span>
    {conflict.local&&conflict.remote?<div style={{display:"flex",flexWrap:"wrap",gap:6}}>{(["local","remote"] as const).map(choice=><button type="button" key={choice} onClick={()=>choose(choice)} style={{flex:1,border:"1px solid #d6a049",borderRadius:7,background:"transparent",color:"inherit",padding:6,fontWeight:800}}>{choice==="local"?"GARDER CET APPAREIL":"GARDER LE COMPTE"}</button>)}</div>:<span>Version distante manquante : aucune suppression ou écriture automatique.</span>}
  </div>;
}
