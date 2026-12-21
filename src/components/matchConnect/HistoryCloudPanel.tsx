import * as React from 'react';
import {BottomNavIcon} from '../BottomNav';
import {syncBridgeCloud,type CloudSyncResult} from '../../lib/matchConnect/historyCloudSync';
import {cloudLinkProposals} from '../../lib/matchConnect/historyCloudModel';
import {listBridgePartitions,listBridgeLinks,addBridgeLinksIfAbsent} from '../../lib/matchConnect/historyBridgeStore';
import type {BridgeProfile,BridgeLinks} from '../../lib/matchConnect/historyProfileLinks';
export default function HistoryCloudPanel({scope,profiles,onSynced,paused=false}:{scope:string;profiles:BridgeProfile[];onSynced:()=>Promise<unknown>;paused?:boolean}){
 const [owner,profile]=JSON.parse(scope) as [string,string];
 const signed=!!owner&&owner!=='local';
 const [busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[result,setResult]=React.useState<CloudSyncResult|null>(null),[proposals,setProposals]=React.useState<BridgeLinks>({});
 const lock=React.useRef(false),active=React.useRef(true);
 const prefKey='mss-bridge-cloud-auto-v1:'+owner;
 const [auto,setAuto]=React.useState(()=>{try{return signed&&localStorage.getItem(prefKey)==='1';}catch{return false;}});
 const lastAttempt=React.useRef(0);
 function toggleAuto(value:boolean){try{localStorage.setItem(prefKey,value?'1':'0');setAuto(value);}catch{setNotice('Préférence locale indisponible. Utilise la synchronisation manuelle.');}}

 React.useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function refreshProposals(r:CloudSyncResult){
  const parts=await listBridgePartitions(owner,profile);
  const local=await listBridgeLinks(scope);
  const other=parts.flatMap(p=>Object.entries(p.links));
  const next=cloudLinkProposals([...r.links,...other],local,new Set(profiles.map(p=>p.id)));
  if(active.current){setProposals(next.proposals);setResult({...r,linkConflicts:[...new Set([...r.linkConflicts,...next.conflicts])]});}
  return next;
 }
 async function run(){
  if(!signed||paused||lock.current)return;lastAttempt.current=Date.now();lock.current=true;setBusy(true);setNotice('');
  try{
   const r=await syncBridgeCloud(owner,profile);
   if(!active.current)return;
   await refreshProposals(r);await onSynced();
   if(active.current)setNotice('Synchronisation terminée.');
  }catch(e){if(active.current)setNotice(String((e as Error).message||e));}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 const runRef=React.useRef(run);runRef.current=run;
 React.useEffect(()=>{
  if(!signed||!auto||paused)return;
  const tick=()=>{if(document.visibilityState==='visible'&&Date.now()-lastAttempt.current>=60000)void runRef.current();};
  tick();const timer=window.setInterval(tick,300000);
  window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};
 },[signed,auto,paused]);
 async function apply(){
  if(!result||lock.current)return;lock.current=true;setBusy(true);
  try{
   const {proposals:next}=await refreshProposals(result);
   if(!active.current)return;
   if(!Object.keys(next).length){setNotice('Aucune proposition compatible.');return;}
   if(!window.confirm('Valider '+Object.keys(next).length+' association(s) de profils ?'))return;
   await addBridgeLinksIfAbsent(scope,next);
   await refreshProposals(result);await onSynced();
   if(active.current)setNotice('Associations validées.');
  }catch(e){if(active.current)setNotice(String(e));}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 return <div className="mss-bridge-tile"><strong><BottomNavIcon name="online" size={20}/> Cloud Bridge · H5B</strong>
 {!signed?<small>Connecte ton compte MSS pour synchroniser.</small>:<>
 <button type="button" className="mss-bridge-primary" disabled={busy||paused} onClick={()=>void run()}>{busy?'Synchronisation…':'SYNCHRONISER MES PARTIES'}</button>
 <label><input type="checkbox" checked={auto} onChange={e=>toggleAuto(e.target.checked)}/> Auto-sync pendant l’ouverture de Match Connect</label>
 {paused&&<small>Synchronisation suspendue pendant le scan ou un enregistrement.</small>}
 {result&&<><div className="mss-bridge-kpis"><div><strong>{result.total}</strong><small>Compte</small></div><div><strong>{result.added}</strong><small>Reçues</small></div><div><strong>{result.updated}</strong><small>Enrichies</small></div></div><small>{result.uploaded} observations envoyées · {result.conflicts} divergences statistiques conservées sans écrasement.</small>
 {!!result.linkConflicts.length&&<small>Associations contradictoires : {result.linkConflicts.join(', ')}.</small>}
 {!!Object.keys(proposals).length&&<details><summary>{Object.keys(proposals).length} association(s) proposée(s)</summary>{Object.entries(proposals).map(([name,id])=><small key={name}>{name} → {profiles.find(p=>p.id===id)?.name||id}</small>)}<button type="button" className="mss-bridge-action" disabled={busy} onClick={()=>void apply()}>Valider les propositions</button></details>}</>}
 </>}
 {notice&&<small role="status">{notice}</small>}
 <details><summary>ⓘ Cloud privé et limites</summary><small>Synchronisation bidirectionnelle et additive. Mode automatique facultatif : ouverture, retour au premier plan et toutes les 5 minutes pendant que Match Connect est ouvert. Aucun scan Android en arrière-plan. Les rapports restent externes à History V4. Les partitions du compte sont visibles dans Historique externe et Stats externes. Un retrait local ne supprime pas le cloud : la partie pourra réapparaître. Les anciens liens restent des propositions, jamais des remplacements automatiques. La migration SQL H5B est nécessaire.</small></details>
 </div>;
}
