import React from "react";
export const StadiumGlyph=()=> <><path d="M3 9V5l4 2 5-2 5 2 4-2v4M3 10v7c0 3 18 3 18 0v-7"/><ellipse cx="12" cy="10" rx="9" ry="3.5"/><path d="M7 14v4m5-3v4m5-5v4M7 10h10"/></>;
export default function StadiumIcon({size=22,muted=false}:{size?:number;muted?:boolean}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><StadiumGlyph/>{muted&&<path d="M2 2l20 20" strokeWidth="2.5"/>}</svg>}
