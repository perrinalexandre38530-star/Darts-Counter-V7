import * as React from "react";
import { MssQuickChoices } from "./MssQuickClassicControls";
import { RACE_BO, RACE_FT, normalizeRaceFormat, type RaceFormat, type RaceSeriesMode } from "../../lib/scoreRace/engine";

export default function ScoreRaceFormatControls({value,onChange}:{value:RaceFormat;onChange:(value:RaceFormat)=>void}){
  const f=normalizeRaceFormat(value);
  const patch=(p:Partial<RaceFormat>)=>onChange(normalizeRaceFormat({...f,...p}));
  const modes=[{value:"BO" as const,label:"BEST OF"},{value:"FT" as const,label:"FIRST TO"}];
  const options=(m:RaceSeriesMode)=>(m==="BO"?RACE_BO:RACE_FT).map(value=>({value,label:m+value}));
  return <div style={{display:"grid",gap:10,borderTop:"1px solid #ffffff20",paddingTop:10}}>
    <MssQuickChoices label="Format du match" options={[{value:false,label:"LEGS"},{value:true,label:"SETS + LEGS"}]} value={f.setsEnabled} onChange={setsEnabled=>patch({setsEnabled})}/>
    <MssQuickChoices label={f.setsEnabled?"Format des legs par set":"Format des legs"} options={modes} value={f.legsMode} onChange={legsMode=>patch({legsMode,legsTarget:1})}/>
    <MssQuickChoices options={options(f.legsMode)} value={f.legsTarget} onChange={legsTarget=>patch({legsTarget})} compact/>
    {f.setsEnabled&&<>
      <MssQuickChoices label="Format des sets" options={modes} value={f.setsMode} onChange={setsMode=>patch({setsMode,setsTarget:1})}/>
      <MssQuickChoices options={options(f.setsMode)} value={f.setsTarget} onChange={setsTarget=>patch({setsTarget})} compact/>
    </>}
    <small style={{color:"#b5bfd7",lineHeight:1.45}}>BO : maximum prévu, victoire anticipée si l'avance est irrattrapable. FT : premier au nombre de victoires choisi. En série, une égalité se départage par des tours ou manches supplémentaires. Le chrono match départage d'abord les sets, puis les legs du set, puis le score de la manche.</small>
  </div>;
}
