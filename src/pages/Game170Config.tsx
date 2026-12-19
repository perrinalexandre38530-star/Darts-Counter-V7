import React from "react";
import ScoreRaceConfig from "./ScoreRaceConfig";
import type { CommonConfig } from "../lib/simpleRounds/types";

export type Game170ConfigPayload = CommonConfig;

export default function Game170Config(props: any) {
  return <ScoreRaceConfig {...props} mode="game_170" />;
}
