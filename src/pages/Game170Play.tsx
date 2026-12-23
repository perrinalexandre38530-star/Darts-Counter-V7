import * as React from "react";
import Checkout170Play, {checkout170Config} from "./Checkout170Play";
import ScoreRacePlay from "./ScoreRacePlay";

export default function Game170Play(props: any) {
  const c=checkout170Config(props.params);
  const rec=props.params?.rec||props.params?.record;
  const snap=props.params?.snapshot||rec?.resume?.state||rec?.resume?.livePayload?.stateSnapshot||rec?.decoded?.stateSnapshot||rec?.payload?.stateSnapshot;
  if(c.variant170==="checkout"||snap?.variant170==="checkout")return <Checkout170Play {...props}/>;
  return <ScoreRacePlay {...props} mode="game_170" />;
}
