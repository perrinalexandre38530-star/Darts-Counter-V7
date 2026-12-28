import React from "react";
import type { PrecisionSportId } from "../config/precisionSports";

/** The same two pictograms used by GameSelect and Agenda. */
export default function PrecisionSportIcon({sport,size="100%"}:{sport:PrecisionSportId;size?:number|string}){
  const p={fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round"} as const;
  return <svg viewBox="0 0 24 24" width={size} height={size} focusable="false" aria-hidden="true">
    {sport==="bowling"?<><circle {...p} cx="8" cy="16" r="5"/><path {...p} d="M17 3c-2 2 0 5-2 8-2 3-2 8 2 9s6-3 4-7c-3-4-1-8-4-10Z"/><circle cx="7" cy="14" r="1" fill="currentColor"/><circle cx="10" cy="15" r="1" fill="currentColor"/></>:<><circle {...p} cx="12" cy="12" r="10"/><circle {...p} cx="12" cy="12" r="5"/><path {...p} d="m8 19 9-13M13 5l7 5-3 3-6-4Z"/></>}
  </svg>;
}
