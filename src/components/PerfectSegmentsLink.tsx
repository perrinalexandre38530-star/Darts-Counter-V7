import * as React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";

export default function PerfectSegmentsLink({onClick, dartset=false}:{onClick:()=>void;dartset?:boolean}) {
  const {theme}=useTheme(); const {t}=useLang();
  return <button type="button" onClick={onClick} style={{width:"100%",minHeight:36,margin:"4px 0",display:"flex",alignItems:"center",gap:9,padding:"5px 9px",boxSizing:"border-box",borderRadius:11,border:`1px solid ${theme.primary}70`,background:theme.card,color:theme.primary,textAlign:"left",cursor:"pointer"}}>
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" style={{flexShrink:0}}><circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="M11 13 21 3m-5 0h5v5"/><circle cx="11" cy="13" r="1" fill="currentColor"/></svg>
    <span style={{flex:1,minWidth:0}}><strong style={{display:"block",fontSize:11,letterSpacing:.45}}>PERFECT SEGMENTS</strong><small style={{display:"block",fontSize:10,color:theme.textSoft}}>{dartset?t("stats.perfectSegments.dartset","Collection avec ce dartset"):t("stats.perfectSegments.profile","Collection de précision · 62 segments")}</small></span><span aria-hidden="true" style={{fontSize:20}}>›</span>
  </button>;
}
