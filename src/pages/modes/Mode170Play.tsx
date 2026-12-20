import React from "react";
import ScoreRaceLegacyEntry from "./ScoreRaceLegacyEntry";

export default function Mode170Play(props:any){
 return <ScoreRaceLegacyEntry mode="game_170" go={props.go??props.setTab} config={props.config??props.params?.config} launchMode={props.params?.launchMode}/>;
}
