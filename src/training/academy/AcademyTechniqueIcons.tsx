import * as React from "react";
import { BottomNavIcon } from "../../components/BottomNav";

type Icon = "stance"|"grip"|"aim"|"throw"|"release"|"follow"|"technique"|"book"|"target"|"stats"|"settings"|"list"|"volume"|"quiz"|"prev"|"next"|"close"|"discard";
export function TechniqueIcon({icon,size=22}:{icon:Icon;size?:number}) {
  if(icon==="target"||icon==="stats"||icon==="settings")return <span aria-hidden="true"><BottomNavIcon name={icon==="target"?"games":icon==="stats"?"stats":"settings"} size={size}/></span>;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {icon==="stance"&&<>
      {/* Two staggered footprints and the oche: stance, not a generic profile. */}
      <path d="M3 20h18"/><path d="M5.2 13.7c-1.6-.3-2.5-2-2-4.1l1-4.2C4.7 3.6 6 3 7.2 3.4c1.4.4 1.8 1.8 1.4 3.5l-1 4.9c-.3 1.4-1.2 2.2-2.4 1.9Z"/><path d="M4.6 10.1 7.5 10.8"/>
      <path d="M15.3 17.4c-1.4-.4-2-1.8-1.6-3.7l1.2-4.9c.4-1.7 1.7-2.5 3.1-2.1 1.4.4 2 1.7 1.6 3.5l-1.2 5c-.4 1.8-1.7 2.6-3.1 2.2Z"/><path d="m14.1 13.5 4.3 1"/>
    </>}
    {icon==="grip"&&<>
      {/* A dart (flight left, point right) pinched between fingers and thumb. */}
      <path d="M3 7h17m0 0 2-1.5M20 7l2 1.5M3 7 1.8 4h3.5L8 7l-2.7 3H1.8L3 7"/>
      <path d="M9 10V7.5a1.5 1.5 0 0 1 3 0V10m0-2a1.5 1.5 0 0 1 3 0v3m0-2a1.5 1.5 0 0 1 3 0v5.5c0 3-2 4.5-3 5.5H9l-4-5.8a1.5 1.5 0 0 1 2.3-1.9L9 14"/>
    </>}
    {icon==="aim"&&<><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3"/></>}
    {icon==="throw"&&<><path d="M3 9h12M3 9 2 6h3l3 3-3 3H2l1-3M15 9l6 0-3-2m3 2-3 2"/><path d="M4 16h7m-5 4h10"/></>}
    {icon==="technique"&&<><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3m-7-7 5-5"/></>}
    {icon==="release"&&<><path d="M3 16c3 0 4-2 6-4l4-4a1.5 1.5 0 0 1 2 2l-3 4 5-3a1.5 1.5 0 0 1 2 2l-5 5c-1 1-3 2-5 2H3"/><path d="M15 5h6m-2-2 2 2-2 2"/></>}
    {icon==="follow"&&<><path d="M3 17c5 0 7-5 10-8l5-4m-5 0h5v5M5 21c7-1 11-4 15-9"/></>}
    {icon==="book"&&<><path d="M12 5.2C9.2 3.6 6.1 3.7 3 4.7v14.2c3.1-1 6.2-1.1 9 .6 2.8-1.7 5.9-1.6 9-.6V4.7c-3.1-1-6.2-1.1-9 .5Z"/><path d="M12 5.2v14.3"/></>}
    {icon==="list"&&<><path d="M8 5h12M8 12h12M8 19h12"/><path d="M4 5h.01M4 12h.01M4 19h.01" strokeWidth="3"/></>}
    {icon==="volume"&&<><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>}
    {icon==="quiz"&&<><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-1.6 1-2 1.6-2 3m0 3h.01"/></>}
    {icon==="prev"&&<path d="m15 5-7 7 7 7"/>}{icon==="next"&&<path d="m9 5 7 7-7 7"/>}{icon==="close"&&<path d="m6 6 12 12M18 6 6 18"/>}{icon==="discard"&&<><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7"/></>}
  </svg>;
}
export function TechniqueIconButton({icon,label,color="cyan",active,completed,disabled,onClick}:{icon:Icon;label:string;color?:"cyan"|"gold"|"pink"|"green";active?:boolean;completed?:boolean;disabled?:boolean;onClick:()=>void}) {
  return <button type="button" className="mssTechniqueIcon" data-color={color} title={label} aria-label={label+(completed?" · terminé":"")} aria-pressed={active} disabled={disabled} onClick={onClick}><TechniqueIcon icon={icon}/><span className="mssTechniqueIconLabel">{label}</span>{completed&&<i aria-hidden="true">✓</i>}</button>;
}
