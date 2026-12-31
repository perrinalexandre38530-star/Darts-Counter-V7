import {canonicalX01ParticipantRows} from "../lib/x01CanonicalIndexV2";
import React from "react";
import type { Store } from "../lib/types";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import ProfileAvatar from "../components/ProfileAvatar";
import BackDot from "../components/BackDot";
import { X01ProfileAchievementPanel } from "../components/X01AchievementCards";
import { ensureCanonicalX01IndexV2, readCanonicalX01IndexV2, resolveCanonicalX01ProfileId } from "../lib/x01CanonicalIndexStoreV2";
import ticker from "../assets/tickers/ticker_statistics_center_universal.webp";

export default function X01RecordsPage({store,go,profileId}:{store:Store;go:(tab:any,params?:any)=>void;profileId?:string}){
 const {theme}=useTheme(),{lang}=useLang(),fr=lang.startsWith("fr");
 const profiles=store.profiles||[];
 const [selected,setSelected]=React.useState(profileId||store.activeProfileId||profiles[0]?.id||"");
 const profile=profiles.find(p=>p.id===selected)||profiles[0];
 const [revision,setRevision]=React.useState(0);
 React.useEffect(()=>{
   const update=()=>setRevision(v=>v+1);
   window.addEventListener("dc-x01-canonical-index-ready",update);
   window.addEventListener("dc-x01-canonical-updated",update);
   ensureCanonicalX01IndexV2("records");
   return()=>{window.removeEventListener("dc-x01-canonical-index-ready",update);window.removeEventListener("dc-x01-canonical-updated",update);};
 },[]);
 const records=React.useMemo(()=>{
   const id=resolveCanonicalX01ProfileId(profile?.id);
   const index=readCanonicalX01IndexV2()?.index;
   const rows=canonicalX01ParticipantRows(index?.matches||[],id).map(r=>r.player);
   const best=(values:(number|null|undefined)[])=>{const valid=values.filter((v):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0);return valid.length?Math.max(...valid):null;};
   return [{label:fr?"Meilleure volée":"Best visit",value:best(rows.map(p=>p.bestVisit))},{label:fr?"Meilleur checkout":"Best checkout",value:best(rows.map(p=>p.bestCheckout))},{label:"AVG3 · 501 DO",value:id&&index?.profiles[id]?.reference501DOMatches?index.profiles[id].lifetime501DOAvg3D.toFixed(2):null}];
 },[profile?.id,revision,fr]);
 return <main className="container" style={{color:theme.text,padding:12,maxWidth:960,margin:"auto"}}>
   <div style={{position:"relative"}}><img src={ticker} alt="Statistics Center" style={{width:"100%",display:"block"}}/><div style={{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)"}}><BackDot onClick={()=>go("stats")}/></div></div>
   <h2 style={{color:theme.primary}}>{fr?"Exploits & records":"Highlights & records"}</h2>
   <div style={{display:"flex",gap:12,alignItems:"center",marginBottom:16}}>
     {profile&&<ProfileAvatar profile={profile} size={48}/>}
     <select aria-label={fr?"Profil":"Profile"} value={profile?.id||""} onChange={e=>setSelected(e.target.value)} style={{flex:1,minWidth:0,padding:10,borderRadius:12,background:theme.card,color:theme.text,border:"1px solid "+theme.primary}}>
       {profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select>
   </div>
   {profile&&<><div className="x01-match-records-grid">{records.map(r=><div key={r.label} className="x01-match-record" style={{"--record-player":theme.primary} as React.CSSProperties}><div className="x01-match-record-main"><strong>{r.value??"—"}</strong></div><span className="x01-match-record-label">{r.label}</span></div>)}</div>
   <X01ProfileAchievementPanel profileId={profile.id}/></>}
   <p style={{fontSize:12,color:theme.textSoft}}>{fr?"Records observés dans les parties documentées ; les archives incomplètes peuvent masquer des exploits.":"Observed records in documented matches; incomplete archives may omit achievements."}</p>
 </main>;
}
