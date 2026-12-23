import * as React from 'react';
import {supabase} from '../../lib/supabaseClient';
import {resolveBridgeAccountLink} from '../../lib/matchConnect/historyBridgeStore';
import {bridgeNames,bridgeProfileStats,suggestBridgeProfile,type BridgeLinks,type BridgeProfile} from '../../lib/matchConnect/historyProfileLinks';
import type {HistoryMatch} from '../../lib/matchConnect/historyBridge';
import HistorySectorChart from './HistorySectorChart';

/** Signed-in account associations. One explicit choice updates existing local
 * partitions using the same account resolver as the Cloud audit. */
export default function HistoryAccountProfilePanel({scope,matches,links,conflicts,profiles,onRestore,disabled,onRefresh}:{scope:string;matches:HistoryMatch[];links:BridgeLinks;conflicts:string[];profiles:BridgeProfile[];onRestore?:()=>void;disabled:boolean;onRefresh:()=>Promise<unknown>}){
 const [owner,profile]=JSON.parse(scope) as [string,string];
 const [draft,setDraft]=React.useState<BridgeLinks>({}),[search,setSearch]=React.useState(''),[page,setPage]=React.useState(0),[busy,setBusy]=React.useState(false),[message,setMessage]=React.useState(''),[chosenProfile,setChosenProfile]=React.useState('');
 const lock=React.useRef(false),active=React.useRef(true);
 React.useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const names=bridgeNames(matches),valid=new Set(profiles.map(p=>p.id)),conflictSet=new Set(conflicts);
 const filtered=names.filter(name=>name.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr')));
 const index=Math.min(page,Math.max(0,Math.ceil(filtered.length/3)-1));
 const selected=valid.has(chosenProfile)?chosenProfile:profiles[0]?.id||'';
 const stats=selected?bridgeProfileStats(matches,links,selected):null;
 async function apply(name:string,id:string){
  if(disabled||lock.current||!valid.has(id)||!names.includes(name))return;
  const label=profiles.find(p=>p.id===id)?.name;
  if(!window.confirm('Associer '+name+' à '+label+' dans toutes les archives locales de ce compte ?'))return;
  lock.current=true;setBusy(true);setMessage('');
  try{
   const {data,error}=await supabase.auth.getSession();
   if(error||data.session?.user.id!==owner||!active.current)throw Error('Compte MSS changé ou déconnecté.');
   await resolveBridgeAccountLink(owner,profile,name,id);
   await onRefresh();
   if(active.current){setDraft(old=>Object.fromEntries(Object.entries(old).filter(([n])=>n!==name)));setMessage('Association enregistrée. Stats externes actualisées.');}
  }catch(e){if(active.current)setMessage(String((e as Error).message||e));}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 return <div className="mss-bridge-workspace">
  <small>{names.filter(n=>!conflictSet.has(n)&&Object.hasOwn(links,n)&&valid.has(links[n]!)).length}/{names.length} joueurs associés · compte MSS</small>
  {profiles.length<=1&&<button type="button" className="mss-bridge-action" disabled={!onRestore||busy} onClick={onRestore}>Restaurer mes profils MSS</button>}
  {!names.length&&<small>Récupère d’abord une partie.</small>}
  <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur source"/>
  {filtered.slice(index*3,index*3+3).map(name=>{
   const linked=Object.hasOwn(links,name)?links[name]:'';
   const candidate=Object.hasOwn(draft,name)?draft[name]:conflictSet.has(name)?'':linked||suggestBridgeProfile(name,profiles)||'';
   return <div key={name} className="mss-bridge-tile"><b>{name}</b><small>{conflictSet.has(name)?'Association contradictoire à corriger':linked&&valid.has(linked)?'Associé':linked?'Profil à restaurer ou réassocier':'Non associé'}</small>
    <select aria-label={'Profil de '+name} value={candidate} disabled={disabled||busy} onChange={e=>setDraft(old=>Object.fromEntries([...Object.entries(old).filter(([n])=>n!==name),[name,e.target.value]]))}><option value="">Choisir un profil MSS</option>{candidate&&!valid.has(candidate)&&<option value={candidate}>Profil à restaurer</option>}{profiles.map(p=><option key={p.id} value={p.id}>{p.name} · {p.id.slice(-6)}</option>)}</select>
    <button type="button" className="mss-bridge-primary" disabled={disabled||busy||!candidate||!valid.has(candidate)||(!conflictSet.has(name)&&candidate===linked)} onClick={()=>void apply(name,candidate)}>ASSOCIER</button>
   </div>;
  })}
  {filtered.length>3&&<div className="mss-bridge-pages"><button type="button" disabled={!index} onClick={()=>setPage(index-1)}>‹</button>{index+1}/{Math.ceil(filtered.length/3)}<button type="button" disabled={(index+1)*3>=filtered.length} onClick={()=>setPage(index+1)}>›</button></div>}
  {message&&<small role="status">{message}</small>}
  <details><summary>ⓘ Statistiques du profil associé</summary><select aria-label="Profil statistique" value={selected} onChange={e=>setChosenProfile(e.target.value)}><option value="">Choisir un profil MSS</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>{stats&&<div className="mss-bridge-tile"><b>{stats.played} parties · {stats.wins} victoires</b><small>Moyenne 3D : {stats.avg3===null?'—':stats.avg3.toFixed(2)} ({stats.avgMatches}/{stats.played} rapports)</small><small>Fléchettes : {stats.reportedDarts} · Max volée : {stats.bestVisit??'—'}</small><small>Legs : {stats.knownLegMatches?stats.legsWon+'/'+stats.legsPlayed:'—'} · Checkout : {stats.bestCheckout??'—'}</small><HistorySectorChart hits={stats.sectorHits} coverage={stats.sectorMatches} total={stats.sectorReports}/>{stats.identityConflicts>0&&<small>{stats.identityConflicts} conflits d’identité exclus.</small>}</div>}</details>
 </div>;
}
