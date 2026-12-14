import React from 'react';
import AppLogo from '../../assets/MSS_LOGO_OFFICIEL.jpg';
import type {MusicProvider} from '../../lib/externalMusic';
export default function MusicProviderIcon({provider,size=32}:{provider:MusicProvider|"bandcamp-pilot";size?:number}){
 if(provider==='bandcamp-pilot')return <BandcampAppIcon size={size}/>;
 if(provider==='mss')return <img src={AppLogo} alt="Multisports Scoring" style={{width:size,height:size,objectFit:'contain',borderRadius:5}}/>;
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32">
 {provider==='youtube'?<><rect x="1" y="6" width="30" height="20" rx="6" fill="#FF0033"/><path d="M13 11l9 5-9 5z" fill="white"/></>:provider==='plexamp'?<><circle cx="16" cy="16" r="15" fill="#202020"/><path fill="#E5A00D" d="M10 5h8l8 11-8 11h-8l8-11z"/></>:provider==='tidal'?<><rect x="1" y="1" width="30" height="30" rx="6" fill="#111"/><path fill="white" d="M6 9l5 5-5 5-5-5z M16 9l5 5-5 5-5-5z M26 9l5 5-5 5-5-5z M16 19l5 5-5 5-5-5z"/></>:<path fill="#A238FF" d="M16 28C12 24 2 19 2 11 2 3 12 3 16 11 20 3 30 3 30 11 30 19 20 24 16 28Z"/>}
 </svg>;
}

/** Official fan app icon, published on https://bandcamp.com/this_is_an_appstore_url.
 * Fallback stays readable offline or when external images are unavailable. */
function BandcampAppIcon({size}:{size:number}){
 const [failed,setFailed]=React.useState(false);
 if(failed)return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" style={{flexShrink:0}}><rect x=".5" y=".5" width="31" height="31" rx="8" fill="#fff" stroke="#ccc"/><path fill="#00a8cb" d="M12 10h14l-6.5 12H5.5z"/></svg>;
 return <img src="https://bandcamp.com/img/app-icon-fanapp-ios.png" alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)} style={{width:size,height:size,objectFit:'contain',borderRadius:7,flexShrink:0}}/>;
}
