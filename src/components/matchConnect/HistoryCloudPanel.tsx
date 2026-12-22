import * as React from 'react';
import {syncBridgeCloud,type CloudSyncResult} from '../../lib/matchConnect/historyCloudSync';
import {cloudLinkProposals} from '../../lib/matchConnect/historyCloudModel';
import {listBridgePartitions,listBridgeLinks,addBridgeLinksIfAbsent,resolveBridgeAccountLink,BRIDGE_UPDATED} from '../../lib/matchConnect/historyBridgeStore';
import {auditBridgeAccount} from '../../lib/matchConnect/historyAccountAudit';
import {supabase} from '../../lib/supabaseClient';
import type {BridgeProfile,BridgeLinks} from '../../lib/matchConnect/historyProfileLinks';
export default function HistoryCloudPanel({scope,profiles,onSynced,paused=false}:{scope:string;profiles:BridgeProfile[];onSynced:()=>Promise<unknown>;paused?:boolean}){
 const [owner,profile]=JSON.parse(scope) as [string,string];
 const signed=!!owner&&owner!=='local';
 const [busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[result,setResult]=React.useState<CloudSyncResult|null>(null),[proposals,setProposals]=React.useState<BridgeLinks>({});
 const [parts,setParts]=React.useState<Awaited<ReturnType<typeof listBridgePartitions>>>([]);
 const [auditOpen,setAuditOpen]=React.useState(false),[auditPage,setAuditPage]=React.useState(0),[choices,setChoices]=React.useState<BridgeLinks>({});
 const audit=React.useMemo(()=>auditBridgeAccount(parts,result?.links,new Set(profiles.map(p=>p.id))),[parts,result,profiles]);
 const actionable=audit.identities.filter(x=>x.localConflict||x.cloudConflict||!x.linked);
 const page=Math.min(auditPage,Math.max(0,Math.ceil(actionable.length/4)-1));
 const lock=React.useRef(false),active=React.useRef(true);
 const prefKey='mss-bridge-cloud-auto-v1:'+owner;
 const [auto,setAuto]=React.useState(()=>{try{return signed&&localStorage.getItem(prefKey)==='1';}catch{return false;}});
 const lastAttempt=React.useRef(0);
 function toggleAuto(value:boolean){try{localStorage.setItem(prefKey,value?'1':'0');setAuto(value);}catch{setNotice('Préférence locale indisponible. Utilise la synchronisation manuelle.');}}

 React.useEffect(()=>{active.current=true;let serial=0;const refresh=()=>{const n=++serial;void listBridgePartitions(signed?owner:null,profile).then(p=>{if(active.current&&n===serial)setParts(p);}).catch(()=>{if(active.current&&n===serial)setNotice('Contrôle local indisponible.');});};refresh();window.addEventListener(BRIDGE_UPDATED,refresh);window.addEventListener('focus',refresh);return()=>{active.current=false;window.removeEventListener(BRIDGE_UPDATED,refresh);window.removeEventListener('focus',refresh);};},[scope]);
 async function resolve(name:string){
  const id=Object.hasOwn(choices,name)?choices[name]:'';
  if(!signed||paused||lock.current||!id||!profiles.some(p=>p.id===id))return;
  if(!window.confirm('Associer '+name+' à '+(profiles.find(p=>p.id===id)?.name||id)+' dans toutes les archives locales de ce compte ? Les anciennes observations cloud restent conservées.'))return;
  lock.current=true;setBusy(true);
  try{
   const {data,error}=await supabase.auth.getSession();if(error||data.session?.user.id!==owner)throw Error('Compte MSS changé ou déconnecté.');
   const count=await resolveBridgeAccountLink(owner,profile,name,id);
   const p=await listBridgePartitions(owner,profile);if(active.current)setParts(p);
   if(result)await refreshProposals(result);await onSynced();
   if(active.current)setNotice(count+' archive(s) locale(s) actualisée(s). Synchronise pour publier cette association comme observation.');
  }catch(e){if(active.current)setNotice(String((e as Error).message||e));}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function refreshProposals(r:CloudSyncResult){
  const parts=await listBridgePartitions(owner,profile);
  if(active.current)setParts(parts);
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
   if(active.current)setNotice(r.invalid?('Synchronisation partielle : '+r.invalid+' observation(s) cloud invalides ignorées.'): 'Synchronisation terminée.');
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
  if(!result||paused||lock.current)return;lock.current=true;setBusy(true);
  try{
   const {proposals:next}=await refreshProposals(result);
   if(!active.current)return;
   if(!Object.keys(next).length){setNotice('Aucune proposition compatible.');return;}
   if(!window.confirm('Valider '+Object.keys(next).length+' association(s) de profils ?'))return;
   const {data,error}=await supabase.auth.getSession();if(error||data.session?.user.id!==owner)throw Error('Compte MSS changé ou déconnecté.');
   await addBridgeLinksIfAbsent(scope,next);
   await refreshProposals(result);await onSynced();
   if(active.current)setNotice('Associations validées.');
  }catch(e){if(active.current)setNotice(String(e));}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 return <div className="mss-bridge-tile"><strong>Cloud privé</strong>
 {!signed?<small>Connecte ton compte MSS pour synchroniser.</small>:<>
 <button type="button" className="mss-bridge-primary" disabled={busy||paused} onClick={()=>void run()}>{busy?'Synchronisation…':'SYNCHRONISER'}</button>
 <label><input type="checkbox" checked={auto} onChange={e=>toggleAuto(e.target.checked)}/> Synchronisation automatique</label>
 {paused&&<small>Synchronisation suspendue pendant le scan ou un enregistrement.</small>}
 {result&&<><div className="mss-bridge-kpis"><div><strong>{result.total}</strong><small>Compte</small></div><div><strong>{result.added}</strong><small>Reçues</small></div><div><strong>{result.updated}</strong><small>Enrichies</small></div></div><small>{result.uploaded} observations envoyées · {result.conflicts} divergences statistiques conservées sans écrasement.</small>
 {!!result.invalid&&<small role="alert">{result.invalid} observation(s) invalides non importées. Aucun rapport local supprimé.</small>}
 {!!result.linkConflicts.length&&<small>Anciennes associations divergentes : {result.linkConflicts.join(', ')}.</small>}
 {!!Object.keys(proposals).length&&<details><summary>{Object.keys(proposals).length} association(s) proposée(s)</summary>{Object.entries(proposals).map(([name,id])=><small key={name}>{name} → {profiles.find(p=>p.id===id)?.name||id}</small>)}<button type="button" className="mss-bridge-action" disabled={busy||paused} onClick={()=>void apply()}>Valider les propositions</button></details>}</>}
 </>}
 <button type="button" className="mss-bridge-action" aria-expanded={auditOpen} onClick={()=>setAuditOpen(v=>!v)}>Contrôle des archives · {audit.unique} parties</button>
 {auditOpen&&<div className="mss-bridge-workspace">
  <div className="mss-bridge-kpis"><div><strong>{audit.unique}</strong><small>Uniques</small></div><div><strong>{audit.statsComplete}</strong><small>Stats complètes</small></div><div><strong>{audit.impactsComplete}</strong><small>Avec impacts complets</small></div></div>
  <small>{audit.partitions} archive(s) locale(s) · {audit.duplicates} copie(s) dédupliquée(s) dans les vues · {audit.linked} nom(s) associé(s) · {audit.unlinked} sans profil · {audit.localConflicts} conflit(s) local(aux).</small>
  {signed&&actionable.slice(page*4,page*4+4).map(x=><div key={x.name} className="mss-bridge-tile"><b>{x.name}</b><small>{x.localConflict?'Conflit local, exclu des stats':x.linked?'Association locale active':x.missingProfile?'Profil local à restaurer ou réassocier':'Non associé'}</small>{x.cloudConflict&&<small>Anciennes associations cloud ou locales divergentes</small>}
  <small>{x.candidates.map(id=>profiles.find(p=>p.id===id)?.name||'Profil '+id.slice(-6)).join(' / ')}</small>
  <select aria-label={'Profil de '+x.name} value={Object.hasOwn(choices,x.name)?choices[x.name]:''} disabled={busy||paused} onChange={e=>setChoices(prev=>Object.fromEntries([...Object.entries(prev).filter(([n])=>n!==x.name),[x.name,e.target.value]]))}><option value="">Choisir un profil MSS</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name} · {p.id.slice(-6)}</option>)}</select>
  <button type="button" className="mss-bridge-action" disabled={busy||paused||!Object.hasOwn(choices,x.name)||!choices[x.name]} onClick={()=>void resolve(x.name)}>Associer sur cet appareil</button></div>)}
  {actionable.length>4&&signed&&<div className="mss-bridge-pages"><button type="button" disabled={!page} onClick={()=>setAuditPage(page-1)}>‹</button>{page+1}/{Math.ceil(actionable.length/4)}<button type="button" disabled={(page+1)*4>=actionable.length} onClick={()=>setAuditPage(page+1)}>›</button></div>}
  {signed&&<small>Une décision locale s'applique à toutes les archives de ce compte sur cet appareil. Sur un autre appareil, confirme le profil si les anciennes observations cloud se contredisent.</small>}
 </div>}
 {notice&&<small role="status">{notice}</small>}
 <details><summary>ⓘ Cloud privé et limites</summary><small>Synchronisation bidirectionnelle et additive. Mode automatique facultatif : ouverture, retour au premier plan et toutes les 5 minutes pendant que Match Connect est ouvert. Aucun scan Android en arrière-plan. Les rapports restent externes à History V4. Les partitions du compte sont visibles dans Historique externe et Stats externes. Un retrait local ne supprime pas le cloud : la partie pourra réapparaître. Les anciens liens restent des propositions, jamais des remplacements automatiques. La migration SQL H5B est nécessaire.</small></details>
 </div>;
}
