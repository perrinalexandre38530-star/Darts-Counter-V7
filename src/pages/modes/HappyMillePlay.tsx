import React from "react";
import ScoreRaceLegacyEntry from "./ScoreRaceLegacyEntry";

export default function HappyMillePlay(props:any){
 return <ScoreRaceLegacyEntry mode="happy_mille" go={props.go??props.setTab} config={props.config??props.params?.config} launchMode={props.params?.launchMode}/>;
}
