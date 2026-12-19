import * as React from "react";
import Checkout170Play, {checkout170Config} from "./Checkout170Play";
import ScoreRacePlay from "./ScoreRacePlay";

export default function Game170Play(props: any) {
  const c=checkout170Config(props.params);
  const snap=props.params?.snapshot||props.params?.rec?.resume?.state||props.params?.record?.resume?.state;
  if(c.variant170==="checkout"||snap?.variant170==="checkout")return <Checkout170Play {...props}/>;
  return <ScoreRacePlay {...props} mode="game_170" />;
}
