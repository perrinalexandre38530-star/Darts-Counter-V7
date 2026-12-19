import React from "react";
import ScoreRaceConfig from "./ScoreRaceConfig";
import type { CommonConfig } from "../lib/simpleRounds/types";

export type HappyMilleConfigPayload = CommonConfig;

export default function HappyMilleConfig(props: any) {
  return <ScoreRaceConfig {...props} mode="happy_mille" />;
}
