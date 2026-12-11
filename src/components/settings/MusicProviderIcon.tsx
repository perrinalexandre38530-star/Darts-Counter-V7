import React from 'react';
import AppLogo from '../../assets/MSS_LOGO_OFFICIEL.jpg';
import type {MusicProvider} from '../../lib/externalMusic';
export default function MusicProviderIcon({provider,size=32}:{provider:MusicProvider;size?:number}){
 if(provider==='mss')return <img src={AppLogo} alt="Multisports Scoring" style={{width:size,height:size,objectFit:'contain',borderRadius:5}}/>;
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32">
 {provider==='youtube'?<><rect x="1" y="6" width="30" height="20" rx="6" fill="#FF0033"/><path d="M13 11l9 5-9 5z" fill="white"/></>:provider==='spotify'?<><circle cx="16" cy="16" r="15" fill="#1ED760"/><g fill="none" stroke="#121212" strokeLinecap="round"><path d="M7 12q10-4 19 2" strokeWidth="3"/><path d="M9 17q8-3 15 2" strokeWidth="2.5"/><path d="M11 22q6-2 11 1" strokeWidth="2"/></g></>:provider==='plexamp'?<><circle cx="16" cy="16" r="15" fill="#202020"/><path fill="#E5A00D" d="M10 5h8l8 11-8 11h-8l8-11z"/></>:provider==='tidal'?<><rect x="1" y="1" width="30" height="30" rx="6" fill="#111"/><path fill="white" d="M6 9l5 5-5 5-5-5z M16 9l5 5-5 5-5-5z M26 9l5 5-5 5-5-5z M16 19l5 5-5 5-5-5z"/></>:<path fill="#A238FF" d="M16 28C12 24 2 19 2 11 2 3 12 3 16 11 20 3 30 3 30 11 30 19 20 24 16 28Z"/>}
 </svg>;
}
