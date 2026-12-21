import React from 'react';
import ExternalArchivePanel from './ExternalArchivePanel';
import { PROVIDER_LABELS, type MatchProvider, type ExternalAccount } from '../../lib/matchConnect/normalize';
import { matchConnectRequest, type LinkStatus, type ExternalHistoryMatch } from '../../lib/matchConnect/authorizedAccounts';
export default function AuthorizedAccountsPanel({ownerId,accounts,onAssociate,profileId,manageOnly=false}:{manageOnly?:boolean;ownerId:string;profileId?:string;accounts:ExternalAccount[];onAssociate:(account:ExternalAccount)=>Promise<void>}){
 const [items,setItems]=React.useState<LinkStatus[]|null>(null);
 const [busy,setBusy]=React.useState(false);
 const [notice,setNotice]=React.useState('');
 const [link,setLink]=React.useState<{provider:MatchProvider;url:string}|null>(null);
 const [history,setHistory]=React.useState<{provider:MatchProvider;matches:ExternalHistoryMatch[];nextCursor:string|null;skipped:number;archiving:boolean}|null>(null);
 const [archiveRevision,setArchiveRevision]=React.useState(0);
 const [showAll,setShowAll]=React.useState(false);
 const lock=React.useRef(false);
 const alive=React.useRef(true);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function run(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await work();}catch(e){if(alive.current)setNotice(e instanceof Error?e.message:'Action impossible.');}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function refresh(){const r=await matchConnectRequest(ownerId,'status');if(!Array.isArray(r.items))throw Error('Réponse serveur invalide.');if(alive.current){setItems(r.items);setLink(null);setHistory(null);}}
 async function begin(provider:MatchProvider){setLink(null);const r=await matchConnectRequest(ownerId,'start',provider);if(!r.authorizationUrl)throw Error('Lien d’autorisation absent.');const url=new URL(r.authorizationUrl);if(url.protocol!=='https:'||url.username||url.password)throw Error('Lien non sécurisé.');if(alive.current){setLink({provider,url:url.toString()});setItems(prev=>prev?.map(row=>row.provider===provider?{...row,status:'pending'}:row)||null);setNotice('Ouvre la page officielle, puis reviens ici et actualise. Le lien expire après 10 minutes.');}}
 async function disconnect(provider:MatchProvider){if(!window.confirm('Retirer les jetons et annuler les autorisations en cours dans MSS ? Pour révoquer aussi l’accès chez le fournisseur, utilise ses paramètres de compte. Les identifiants déclarés et résultats déjà importés restent conservés.'))return;await matchConnectRequest(ownerId,'disconnect',provider);if(alive.current)setLink(null);await refresh();}
 async function loadHistory(provider:MatchProvider,cursor?:string,archive=false){
  const r=await matchConnectRequest(ownerId,'history',provider,{...(cursor?{cursor}:{}),...(archive?{archive:true}:{})});
  if(!Array.isArray(r.matches))throw Error('Historique serveur invalide.');
  if(archive&&typeof r.archived!=='number')throw Error('Serveur P5 non déployé : aucun archivage confirmé.');
  if(alive.current){setHistory({provider,matches:r.matches,nextCursor:r.nextCursor||null,skipped:r.skipped||0,archiving:archive});if(archive){setArchiveRevision(n=>n+1);setNotice(`${r.archived} nouveau(x) match(s) archivé(s), ${r.matches.length-r.archived!} déjà présent(s).`);}} 
 }
 function downloadMatch(match:ExternalHistoryMatch){const url=URL.createObjectURL(new Blob([JSON.stringify(match,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`mss-match-${match.provider}-${match.externalMatchId.replace(/[^a-zA-Z0-9_-]/g,'_')}.json`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const label=(row:LinkStatus)=>row.status==='connected'?(row.expiresAt&&Date.parse(row.expiresAt)<=Date.now()?'Autorisation expirée':'Compte vérifié'):row.status==='pending'||row.status==='exchanging'?'Autorisation en cours':row.status==='failed'?'Autorisation à refaire':row.available?'Autorisation disponible':'Accès partenaire non configuré';
 return <div style={{marginTop:12,paddingTop:10,borderTop:'1px solid #546173',display:'grid',gap:8}}>
  <strong style={{color:'#e7b864',fontSize:13}}>{manageOnly?'AUTORISATIONS EXISTANTES':'CONNEXIONS AUTORISÉES · P5'}</strong>
  <p style={{fontSize:12,margin:0,opacity:.8}}>L’autorisation est accordée sur le site du fournisseur. Aucun mot de passe externe dans MSS. Les historiques disponibles peuvent être consultés et exportés vers le tournoi.</p>
  <button type="button" disabled={busy} onClick={()=>void run(refresh)}>{busy?'Action en cours…':items?'Actualiser les connexions':'Vérifier les connecteurs disponibles'}</button>
  {items&&!manageOnly&&<button type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?'Masquer les sources non configurées':`Voir toutes les applications (${items.length})`}</button>}
  {items?.filter(row=>manageOnly?row.status!=='disconnected':showAll||row.available||row.status!=='disconnected'||row.provider==='dartcounter').map(row=>{const declared=accounts.find(a=>a.provider===row.provider);return <div key={row.provider} style={{padding:8,border:'1px solid #546173',borderRadius:9,display:'grid',gap:5}}>
   <strong style={{fontSize:13}}>{PROVIDER_LABELS[row.provider]||row.provider}</strong><span style={{fontSize:12}}>{label(row)}</span>
   {row.status==='connected'&&row.externalUserId&&<><span style={{fontSize:12,overflowWrap:'anywhere'}}>{row.displayName||row.externalUserId} · {row.externalUserId}</span>{declared?.externalUserId!==row.externalUserId&&<button type="button" disabled={busy} onClick={()=>void run(async()=>{if(declared&&!window.confirm('Remplacer l’identifiant déclaré de ce profil par l’identifiant vérifié ?'))return;await onAssociate({provider:row.provider,externalUserId:row.externalUserId!,...(row.displayName?{displayName:row.displayName}:{})});if(alive.current)setNotice('Identifiant vérifié copié dans ce profil.');})}>Utiliser cet identifiant dans mon profil</button>}</>}
   {!manageOnly&&row.status==='connected'&&row.historyAvailable&&<button type="button" disabled={busy} onClick={()=>void run(()=>loadHistory(row.provider))}>Récupérer les matchs terminés</button>}
   {!manageOnly&&row.status==='connected'&&row.historyAvailable&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('Conserver les matchs et leurs données normalisées dans ton archive privée MSS ? Tu peux les retirer ensuite.'))void run(()=>loadHistory(row.provider,undefined,true));}}>Synchroniser dans mon archive</button>}
   {row.status==='connected'&&!row.historyAvailable&&<span style={{fontSize:12}}>Historique partenaire non configuré.</span>}
   {!manageOnly&&row.status!=='connected'&&row.available&&<button type="button" disabled={busy} onClick={()=>void run(()=>begin(row.provider))}>{row.status==='pending'||row.status==='exchanging'?'Recommencer':'Autoriser la connexion'}</button>}
   {row.status!=='disconnected'&&<button type="button" disabled={busy} onClick={()=>void run(()=>disconnect(row.provider))}>{row.status==='connected'?'Déconnecter de MSS':'Annuler / effacer la tentative'}</button>}
   {link?.provider===row.provider&&<a href={link.url} target="_blank" rel="noopener noreferrer" style={{color:'#e7b864',fontWeight:800,overflowWrap:'anywhere'}}>Ouvrir la page officielle d’autorisation ↗</a>}
  </div>;})}
  {history&&<section style={{border:'1px solid #546173',borderRadius:9,padding:8,display:'grid',gap:6}}><strong>Historique · {PROVIDER_LABELS[history.provider]}</strong><span style={{fontSize:12}}>{history.matches.length} match(s) X01 · {history.skipped} ignoré(s) (format non pris en charge, données invalides ou doublons de page)</span>{history.matches.map(m=><div key={m.externalMatchId} style={{display:'grid',gap:4,borderBottom:'1px solid #546173',paddingBottom:5}}><span>{m.players.map(p=>p.name).join(' — ')} · {m.players.map(p=>p.score).join(' – ')}</span><button type="button" onClick={()=>downloadMatch(m)}>Exporter JSON pour le tournoi</button></div>)}{history.nextCursor&&<button type="button" disabled={busy} onClick={()=>void run(()=>loadHistory(history.provider,history.nextCursor!,history.archiving))}>Page suivante</button>}<button type="button" onClick={()=>setHistory(null)}>Fermer l’historique</button></section>}
  <ExternalArchivePanel ownerId={ownerId} revision={archiveRevision} profileId={profileId}/>
  {notice&&<div role="status" style={{fontSize:12}}>{notice}</div>}
 </div>;
}
