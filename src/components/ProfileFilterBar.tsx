import React from "react";
import { createPortal } from "react-dom";
import MssSelectorIconButton, { type MssSelectorIcon } from "./MssSelectorIconButton";
import { profileUsageScore, readProfileUsageCounts } from "../lib/profileUsage";
import { computeCanonicalX01ProfileStats } from "../lib/x01CanonicalProjection";
export const profileName = (p:any) => String(p?.name || p?.displayName || p?.label || "");
const normalize = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function FloatingProfileChoices({title,accent,onClose,children}: {title:string;accent:string;onClose:()=>void;children:React.ReactNode}) {
  React.useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();onClose();}};window.addEventListener('keydown',fn,true);return ()=>window.removeEventListener('keydown',fn,true);},[onClose]);
  return createPortal(<div onClick={e=>{e.stopPropagation();onClose();}} style={{position:'fixed',inset:0,zIndex:11000,background:'rgba(0,0,0,.72)',display:'grid',placeItems:'center',padding:12}}><div role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()} style={{width:'min(440px, 94vw)',maxHeight:'80dvh',overflow:'auto',background:'#101724',color:'#fff',border:`1px solid ${accent}`,borderRadius:16,padding:14,boxSizing:'border-box'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,color:accent}}><strong>{title}</strong><button type="button" className="btn sm" onClick={onClose} aria-label="Fermer">✕</button></div>{children}</div></div>,document.body);
}
export function useProfileFilters<T>(profiles:T[], enableLevel=true, alreadyUsageOrdered=false) {
 const [mode,setMode]=React.useState('usage'); const [query,setQuery]=React.useState(''); const [letter,setLetter]=React.useState(''); const [revision,setRevision]=React.useState(0);
 React.useEffect(()=>{const refresh=()=>setRevision(v=>v+1);const events=['storage','dc-history-updated','dc-stats-index-updated','dc-profile-usage-updated'];events.forEach(e=>window.addEventListener(e,refresh));return ()=>events.forEach(e=>window.removeEventListener(e,refresh));},[]);
 const rows=React.useMemo(()=>{let list=[...profiles];const cmp=(a:T,b:T)=>profileName(a).localeCompare(profileName(b),'fr',{sensitivity:'base',numeric:true});
 if(mode==='usage'){if(alreadyUsageOrdered)return list;const counts=readProfileUsageCounts('global');return list.sort((a,b)=>profileUsageScore(b,counts,'global')-profileUsageScore(a,counts,'global')||cmp(a,b));}
 if(mode==='search')list=list.filter(p=>normalize(profileName(p)).includes(normalize(query)));
 if(mode==='alphabet'&&letter)list=list.filter(p=>normalize(profileName(p)).startsWith(letter.toLowerCase()));
 if(mode==='level'&&enableLevel){const levels=new Map<T,number>();for(const p of list){try{levels.set(p,computeCanonicalX01ProfileStats(String((p as any).id),profileName(p)).current501DOAvg3D||0);}catch{}}return list.sort((a,b)=>(levels.get(b)||0)-(levels.get(a)||0)||cmp(a,b));}
 return list.sort(cmp);},[profiles,mode,query,letter,revision,enableLevel,alreadyUsageOrdered]);
 return {rows,mode,setMode,query,setQuery,letter,setLetter};
}
export function ProfileFilterBar({filter,accent='#22dfff',enableLevel=true,onList,onChange}: {filter:ReturnType<typeof useProfileFilters<any>>;accent?:string;enableLevel?:boolean;onList:()=>void;onChange?:()=>void}){
 const [panel,setPanel]=React.useState('');const close=React.useCallback(()=>setPanel(''),[]);
 const choose=(mode:string)=>{if(mode==='list'){setPanel('');onList();return;}filter.setMode(mode);onChange?.();setPanel(mode==='search'||mode==='alphabet'?mode:'');};
 const buttons:[string,MssSelectorIcon,string][]=[['usage','filter-usage','Les plus utilisés'],['az','filter-az','Ordre alphabétique'],['search','filter-search','Recherche par nom'],['list','filter-list','Liste des profils'],['alphabet','filter-alphabet','Alphabet'],['level','filter-level','Niveau X01']];
 return <><div aria-label="Tri et recherche des profils" style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:5,padding:6}}>{buttons.map(([mode,icon,label])=><MssSelectorIconButton key={mode} icon={icon} label={label} accent={accent} active={filter.mode===mode} disabled={mode==='level'&&!enableLevel} onClick={()=>choose(mode)}/>)}</div>{panel&&<FloatingProfileChoices title={panel==='search'?'RECHERCHE PAR NOM':'ALPHABET'} accent={accent} onClose={close}>{panel==='search'?<><input autoFocus aria-label="Nom du joueur" placeholder="Rechercher…" value={filter.query} onChange={e=>{filter.setQuery(e.target.value);onChange?.();}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();close();}}} style={{width:'100%',boxSizing:'border-box',padding:12,background:'#182635',color:'#fff',border:`1px solid ${accent}`,borderRadius:8}}/><button type="button" className="btn" onClick={close}>Afficher les résultats</button></>:<div style={{display:'grid',gridTemplateColumns:'repeat(6,1fr)',gap:5}}>{['',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l=><button type="button" key={l} className="btn sm" aria-pressed={filter.letter===l} style={{color:filter.letter===l?accent:undefined}} onClick={()=>{filter.setLetter(l);onChange?.();close();}}>{l||'Tous'}</button>)}</div>}</FloatingProfileChoices>}</>;
}
