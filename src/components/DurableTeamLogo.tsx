import React from "react";
import { resolveTeamLogo, type TeamEntity } from "../lib/petanqueTeamsStore";
export default function DurableTeamLogo({team}:{team:TeamEntity}) {
  const direct = team.logoDataUrl || team.logoUrl || team.avatarUrl || team.imageUrl || "";
  const [src,setSrc] = React.useState(direct);
  const [broken,setBroken] = React.useState(false);
  React.useEffect(()=>{
    let live=true;
    setSrc(direct);setBroken(false);
    const refresh=()=>{void resolveTeamLogo(team,true).then(value=>{if(live && value){setSrc(value);setBroken(false);}}).catch(()=>{});};
    const updated=(event:Event)=>{const key=(event as CustomEvent).detail?.key;if(!key || key===team.logoMediaKey || key===`team_logo:${team.id}`)refresh();};
    refresh();window.addEventListener("dc-user-media-restored",refresh);window.addEventListener("dc-user-media-updated",updated);
    return ()=>{live=false;window.removeEventListener("dc-user-media-restored",refresh);window.removeEventListener("dc-user-media-updated",updated);};
  },[team.id,team.logoMediaKey,team.logoLibraryId,team.logoUpdatedAt,direct]);
  return src&&!broken?<img src={src} alt={team.name} onError={()=>setBroken(true)} style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<>{String(team.name||"T").slice(0,2).toUpperCase()}</>;
}
