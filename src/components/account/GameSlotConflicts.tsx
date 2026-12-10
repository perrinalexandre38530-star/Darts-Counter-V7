import * as React from "react";
import { getAccountScopeId } from "../../lib/accountScope";
import { listGameSlotConflicts, chooseGameSlotConflict } from "../../lib/gameSlotAccountSync";
import { GAME_SLOT_CONFLICT_EVENT } from "../../lib/gameSlotStorage";
export default function GameSlotConflicts(){
 const [,redraw]=React.useState(0);
 React.useEffect(()=>{const refresh=()=>redraw(n=>n+1);window.addEventListener(GAME_SLOT_CONFLICT_EVENT,refresh);return()=>window.removeEventListener(GAME_SLOT_CONFLICT_EVENT,refresh);},[]);
 const owner=getAccountScopeId(), rows=listGameSlotConflicts(owner);
 if(!owner||!rows.length)return null;
 const name=(key:string)=>key.startsWith("spider:")?"SPIDER":key.replace(/^dc_modecfg_|^dc_wave61_cfg_/,"").replace(/[_-]/g," ");
 const time=(v:number)=>v?new Date(v).toLocaleString():"—";
 return <section style={{border:"1px solid #e7a14a",borderRadius:12,padding:12,marginBottom:12}}><strong>Conflits de synchronisation · jeux et préférences ({rows.length})</strong><p style={{fontSize:12}}>Deux versions différentes sont conservées. Choisis uniquement après avoir vérifié quelle partie, fiche ou préférence doit être conservée.</p>{rows.map(row=><div key={row.key} style={{padding:8,borderTop:"1px solid #8885",fontSize:12}}><strong>{name(row.key)}</strong><p>Appareil : {time(row.localTime)} · Compte : {time(row.remoteTime)}</p><div style={{display:"flex",flexWrap:"wrap",gap:6}}>{(["local","remote"] as const).map(choice=><button type="button" key={choice} disabled={choice==="remote"&&!row.remoteTime} onClick={()=>{if(window.confirm("Confirmer la version à conserver ?"))chooseGameSlotConflict(owner,row.key,choice);}}>{choice==="local"?"Garder cet appareil":"Garder le compte"}</button>)}</div></div>)}</section>;
}
