import * as React from "react";

/** Les anciens identifiants génériques ne doivent jamais lancer le moteur de score générique. */
export function canonicalScoreRaceMode(id:unknown):"game_170"|"happy_mille"|null {
 const value=String(id??"").toLowerCase().replace(/[^a-z0-9]/g,"");
 if(["170","v170","game170","mode170"].includes(value))return "game_170";
 if(value==="happymille")return "happy_mille";
 return null;
}
export default function ScoreRaceLegacyEntry({mode,go,config,launchMode}:{mode:"game_170"|"happy_mille";go:(tab:string,params?:any)=>void;config?:any;launchMode?:string}){
 const destination=mode+"_config";
 const launch=launchMode==="quick"||config?.quickParty===true||config?.partyMode==="quick"?"quick":launchMode==="arcade"||config?"arcade":undefined;
 const next=React.useMemo(()=>{
  const c=config||{};
  return {launchMode:launch,...(config?{config:{...c,rounds:Number(c.rounds)||undefined,objective:c.objective??(c.targetScore!=null?Number(c.targetScore):undefined),selectedIds:c.selectedIds??(Array.isArray(c.players)?c.players.map((p:any)=>p?.id??p?.profileId).filter(Boolean):undefined)}}:{})};
 },[config,launch]);
 React.useEffect(()=>{go(destination,next);},[go,destination,next]);
 return <div className="page"><button type="button" onClick={()=>go(destination,next)}>OUVRIR LE CONFIGURATEUR {mode==="game_170"?"170":"HAPPY MILLE"}</button></div>;
}
