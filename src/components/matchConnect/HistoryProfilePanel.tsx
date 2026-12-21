import * as React from 'react';
import HistorySectorChart from './HistorySectorChart';
import type {HistoryMatch} from '../../lib/matchConnect/historyBridge';
import {bridgeNames,bridgeProfileStats,suggestBridgeProfile,type BridgeProfile,type BridgeLinks} from '../../lib/matchConnect/historyProfileLinks';
import {listBridgeLinks,saveBridgeLinks} from '../../lib/matchConnect/historyBridgeStore';
export default function HistoryProfilePanel({scope,matches,profiles,onRestore}:{scope:string;matches:HistoryMatch[];profiles:BridgeProfile[];onRestore?:()=>void}){
 const [links,setLinks]=React.useState<BridgeLinks>({}),[draft,setDraft]=React.useState<BridgeLinks>({}),[ready,setReady]=React.useState(false),[busy,setBusy]=React.useState(false),[message,setMessage]=React.useState(''),[profile,setProfile]=React.useState(''),[page,setPage]=React.useState(0),[search,setSearch]=React.useState('');
 React.useEffect(()=>{let alive=true;setReady(false);void listBridgeLinks(scope).then(v=>{if(alive){setLinks(v);setDraft(v);setReady(true);}}).catch(e=>{if(alive)setMessage(String(e));});return()=>{alive=false;};},[scope]);
 const names=bridgeNames(matches),validIds=new Set(profiles.map(p=>p.id));
 const filtered=names.filter(n=>n.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))),index=Math.min(page,Math.max(0,Math.ceil(filtered.length/3)-1));
 const setOne=(name:string,id:string)=>setDraft(old=>Object.fromEntries([...Object.entries(old).filter(([n])=>n!==name),...(id?[[name,id]]:[])]));
 const effective=validIds.has(profile)?profile:profiles[0]?.id||'';
 const stats=effective?bridgeProfileStats(matches,links,effective):null;
 const dirty=JSON.stringify(links)!==JSON.stringify(draft);
 return <div className="mss-bridge-workspace"><small>{names.filter(n=>Object.hasOwn(links,n)&&validIds.has(links[n]!)).length}/{names.length} joueurs associés</small>
 {profiles.length<=1&&<button type="button" className="mss-bridge-action" disabled={!onRestore} onClick={onRestore}>Restaurer mes profils MSS</button>}
 <button type="button" className="mss-bridge-action" disabled={!ready||busy||!profiles.length} onClick={()=>setDraft(old=>Object.fromEntries([...Object.entries(old),...names.filter(n=>!Object.hasOwn(old,n)).flatMap(n=>{const id=suggestBridgeProfile(n,profiles);return id?[[n,id]]:[];})]))}>Associer les noms identiques</button>
 <button type="button" className="mss-bridge-primary" disabled={!ready||busy||!dirty} onClick={async()=>{setBusy(true);try{const next=Object.fromEntries(Object.entries(draft).filter(([name,id])=>validIds.has(id)||(Object.hasOwn(links,name)&&links[name]===id)));await saveBridgeLinks(scope,next);setLinks(next);setDraft(next);setMessage('Associations enregistrées. Historique et Stats externes actualisés.');}catch(e){setMessage(String(e));}finally{setBusy(false);}}}>ENREGISTRER{dirty?' •':''}</button>
 {message&&<small role="status">{message}</small>}
 <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur source"/>
 {filtered.slice(index*3,index*3+3).map(n=>{const value=Object.hasOwn(draft,n)?draft[n]||'':'';return <label key={n} className="mss-bridge-tile"><b>{n}</b><select disabled={!ready||busy} value={value} onChange={e=>setOne(n,e.target.value)}><option value="">Non associé</option>{value&&!validIds.has(value)&&<option value={value}>Profil à restaurer · {value.slice(-6)}</option>}{profiles.map(p=><option key={p.id} value={p.id}>{p.name} · {p.id.slice(-6)}</option>)}</select></label>;})}
 <div className="mss-bridge-pages"><button type="button" disabled={!index} onClick={()=>setPage(index-1)}>‹</button>{index+1}/{Math.max(1,Math.ceil(filtered.length/3))}<button type="button" disabled={(index+1)*3>=filtered.length} onClick={()=>setPage(index+1)}>›</button></div>
 <details><summary>ⓘ Statistiques du profil associé</summary><select aria-label="Profil statistique" value={effective} onChange={e=>setProfile(e.target.value)}><option value="">Choisir un profil MSS</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>{stats&&<div className="mss-bridge-tile"><b>{stats.played} parties · {stats.wins} victoires</b><small>Moyenne 3D : {stats.avg3===null?'—':stats.avg3.toFixed(2)} ({stats.avgMatches}/{stats.played} rapports)</small><small>Fléchettes : {stats.reportedDarts} · Max volée : {stats.bestVisit??'—'}</small><small>Legs : {stats.knownLegMatches?`${stats.legsWon}/${stats.legsPlayed}`:'—'} · Checkout : {stats.bestCheckout??'—'}</small><HistorySectorChart hits={stats.sectorHits} coverage={stats.sectorMatches} total={stats.sectorReports}/>{stats.identityConflicts>0&&<small>{stats.identityConflicts} conflits d’identité exclus.</small>}</div>}</details>
 </div>;
}
