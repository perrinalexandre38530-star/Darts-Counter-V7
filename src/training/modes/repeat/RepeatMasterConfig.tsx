import React from "react";
import type { Profile } from "../../../lib/types";
import TrainingFreeConfig from "../../ui/TrainingFreeConfig";
export default function RepeatMasterConfig(props: { profiles?: Profile[]; onStart: (cfg:any)=>void; onExit:()=>void }) {
 return <TrainingFreeConfig mode="training_repeat_master" {...props}/>;
}
