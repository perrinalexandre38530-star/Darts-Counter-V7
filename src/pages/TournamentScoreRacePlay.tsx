import * as React from "react";
import ScoreRacePlay from "./ScoreRacePlay";
import Checkout170Play from "./Checkout170Play";
import {History} from "../lib/history";
import type {RaceMode} from "../lib/scoreRace/engine";
export default function TournamentScoreRacePlay({mode,config,onComplete,go}:{mode:RaceMode;config:any;onComplete:(r:any)=>void;go:(tab:string,params?:any)=>void}){
 const context=config.competition;
 const recordId="race-tour-"+encodeURIComponent(JSON.stringify([context.tournamentId,context.matchId]));
 const [loaded,setLoaded]=React.useState<{record:any}|null>(null);
 const [error,setError]=React.useState("");
 const [pending,setPending]=React.useState<any>(null);
 const submitted=React.useRef(false);
 const back=()=>go("tournament_view",{id:context.tournamentId});
 React.useEffect(()=>{let live=true;void History.getCanonicalV4(recordId).then(record=>{if(live)setLoaded({record});},()=>{if(live)setError("Impossible de charger la sauvegarde. Aucun match n’a été modifié.");});return()=>{live=false;};},[recordId]);
 const finish=(record:any)=>{
  if(submitted.current)return;
  setPending(record);
  try{onComplete(record);submitted.current=true;setError("");}
  catch(e){setError(e instanceof Error?e.message:"Impossible d’enregistrer le résultat.");}
 };
 if(error)return <div className="page"><p role="alert">{error}</p>{pending&&<button onClick={()=>finish(pending)}>Réessayer l’enregistrement</button>}<button onClick={back}>Retour compétition</button></div>;
 if(!loaded)return <div className="page">Chargement de la rencontre…</div>;
 const rec=loaded.record, snapshot=rec?.resume?.state||rec?.decoded?.stateSnapshot||rec?.payload?.stateSnapshot;
 const oldConfig=rec?.resume?.config||rec?.decoded?.config||rec?.payload?.config;
 // Never overwrite an unreadable or unrelated journal with an empty game.
 const roster=(xs:any)=>Array.isArray(xs)?xs.map(p=>String(p.id)+":"+String(p.teamId||"")).sort().join("|"):"";
 if(rec&&(!snapshot?.raceState||oldConfig?.competition?.matchId!==context.matchId||oldConfig?.competition?.tournamentId!==context.tournamentId||oldConfig?.competition?.aId!==context.aId||oldConfig?.competition?.bId!==context.bId||roster(snapshot.players)!==roster(config.players)||oldConfig?.variant170!==config.variant170))return <div className="page"><p role="alert">Sauvegarde incompatible. Aucun résultat n’a été modifié.</p><button onClick={back}>Retour compétition</button></div>;
 const params={config:rec?oldConfig:config,players:config.players,competitionRecordId:recordId,...(rec?{rec,snapshot}:{}),onCompetitionFinish:finish};
 return params.config.variant170==="checkout"?<Checkout170Play setTab={back} params={params}/>:<ScoreRacePlay mode={mode} setTab={back} params={params}/>;
}
