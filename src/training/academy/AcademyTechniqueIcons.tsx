import * as React from "react";
import { BottomNavIcon } from "../../components/BottomNav";

type Icon = "book"|"target"|"stats"|"settings"|"list"|"volume"|"quiz"|"prev"|"next"|"close"|"discard";
export function TechniqueIcon({icon}:{icon:Icon}) {
  if(icon==="target"||icon==="stats"||icon==="settings")return <span aria-hidden="true"><BottomNavIcon name={icon==="target"?"games":icon==="stats"?"stats":"settings"} size={22}/></span>;
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
