import React from "react";
import {BottomNavIcon} from "../BottomNav";
import {listBridgePartitions,BRIDGE_UPDATED} from "../../lib/matchConnect/historyBridgeStore";
import {bridgeScope,isBridgeScopeFor} from "../../lib/matchConnect/historyReadModel";
import {HISTORY_INCIDENT_LOCAL_ONLY} from "../../lib/historyIncidentMode";
import "./bridgeWorkspace.css";
import LegacyBridgeTransferPanel from "./LegacyBridgeTransferPanel";
import MatchBridgePanel from "./MatchBridgePanel";
import HistoryBridgePanel from "./HistoryBridgePanel";
import AuthorizedAccountsPanel from "./AuthorizedAccountsPanel";
import {MATCH_PROVIDERS,PROVIDER_LABELS,readExternalAccounts,type ExternalAccount,type MatchProvider} from "../../lib/matchConnect/normalize";
export default function ExternalAccountsPanel({accounts,onSave,ownerId,profileId,embedded=false,profiles=[],bridgeOwnerId,onRestore}:{bridgeOwnerId?:string;onRestore?:()=>void;profiles?:{id:string;name:string}[];embedded?:boolean;accounts:unknown;profileId?:string;ownerId?:string;onSave:(accounts:ExternalAccount[])=>Promise<void>|void}){
 const saved=readExternalAccounts(accounts);
 const owner=bridgeOwnerId||ownerId;
 const baseScope=bridgeScope(owner,profileId);
 const [tab,setTab]=React.useState<'history'|'accounts'|'authorized'|'capture'|'restore'>('history');
 const [scope,setScope]=React.useState(baseScope),[partitions,setPartitions]=React.useState<{scope:string;count:number}[]>([]);
 React.useEffect(()=>{setScope(baseScope);setPartitions([]);let alive=true;const load=()=>void listBridgePartitions(owner,profileId).then(rows=>{if(alive)setPartitions(rows.map(p=>({scope:p.scope,count:p.matches.length})));}).catch(()=>{});load();window.addEventListener(BRIDGE_UPDATED,load);return()=>{alive=false;window.removeEventListener(BRIDGE_UPDATED,load);};},[baseScope]);
 const [provider,setProvider]=React.useState<MatchProvider>("dartcounter");
 const [identifier,setIdentifier]=React.useState("");
 const [busy,setBusy]=React.useState(false);
 const [notice,setNotice]=React.useState("");
 async function save(next:ExternalAccount[]){setBusy(true);setNotice("");try{await onSave(next);setNotice("Identifiants enregistrés localement.");}catch{setNotice("Enregistrement impossible.");}finally{setBusy(false);}}
 const field:React.CSSProperties={background:"#131923",color:"#fff",border:"1px solid #546173",borderRadius:9,padding:9,width:"100%",boxSizing:"border-box",minWidth:0};
 const declared=<>
 <p style={{fontSize:12,opacity:.8}}>Associe ton identifiant public ou pseudo de compte externe. Aucun mot de passe. Identifiants déclarés, distincts des autorisations vérifiées ci-dessous.</p>
 {saved.map(a=><div key={a.provider} style={{display:"flex",alignItems:"center",gap:8,margin:"7px 0",flexWrap:"wrap"}}><strong style={{fontSize:13}}>{PROVIDER_LABELS[a.provider]}</strong><span style={{fontSize:12,overflowWrap:"anywhere",flex:1}}>{a.externalUserId}</span><button type="button" disabled={busy} onClick={()=>void save(saved.filter(x=>x.provider!==a.provider))}>Retirer</button></div>)}
 <div style={{display:"grid",gap:8}}><label>Application<select style={field} value={provider} disabled={busy} onChange={e=>{const p=e.target.value as MatchProvider;setProvider(p);setIdentifier(saved.find(x=>x.provider===p)?.externalUserId||"");setNotice("");}}>{MATCH_PROVIDERS.map(p=><option key={p} value={p}>{PROVIDER_LABELS[p]}</option>)}</select></label>
 <label>Identifiant externe<input style={field} value={identifier} maxLength={200} disabled={busy} autoComplete="off" placeholder="Identifiant public (pas le mot de passe)" onChange={e=>setIdentifier(e.target.value)}/></label>
 <button type="button" disabled={busy||!identifier.trim()} onClick={()=>void save([...saved.filter(x=>x.provider!==provider),{provider,externalUserId:identifier.trim()}])}>Enregistrer l’identifiant</button>
 {notice&&<div role="status" style={{fontSize:12}}>{notice}</div>}</div>
 </>;
 const nav=[['history','games','Historique'],['accounts','profiles','Identités'],['authorized','online','Connexions'],['capture','live','Capture'],['restore','settings','Compte']] as const;
 const content=<div className="mss-bridge-workspace"><nav className="mss-bridge-nav" aria-label="Match Connect">{nav.map(([key,icon,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}><BottomNavIcon name={icon} size={23}/>{label}</button>)}</nav>
 {tab==='history'&&<><div className="mss-bridge-kpis"><div><strong>{partitions.reduce((n,p)=>n+p.count,0)}</strong><small>Archives locales (brut)</small></div><div><strong>{profiles.length}</strong><small>Profils locaux</small></div><div><strong>{owner?'✓':'—'}</strong><small>Compte MSS</small></div></div>{profiles.length<=1&&<button type="button" className="mss-bridge-action" onClick={()=>setTab('restore')}>Restaurer mes profils et parties MSS</button>}
 {partitions.some(p=>p.scope!==baseScope)&&<label>Archive de travail<select style={field} value={scope} onChange={e=>setScope(e.target.value)}><option value={baseScope}>Profil actif</option>{partitions.filter(p=>p.scope!==baseScope).map(p=>{const id=JSON.parse(p.scope)[1];return <option key={p.scope} value={p.scope}>{profiles.find(x=>x.id===id)?.name||`Ancien profil ${String(id).slice(-6)}`} · {p.count} parties</option>;})}</select></label>}
 <HistoryBridgePanel profiles={profiles} key={isBridgeScopeFor(scope,owner,profileId)?scope:baseScope} scope={isBridgeScopeFor(scope,owner,profileId)?scope:baseScope} onRestore={onRestore}/></>}
 {tab==='accounts'&&<div className="mss-bridge-body">{declared}</div>}
 {tab==='authorized'&&<div className="mss-bridge-body">{ownerId?<AuthorizedAccountsPanel key={ownerId} ownerId={ownerId} profileId={profileId} accounts={saved} onAssociate={async account=>{await onSave([...saved.filter(x=>x.provider!==account.provider),account]);}}/>:<p>Connecte le profil local au compte MSS pour gérer les autorisations partenaires.</p>}</div>}
 {tab==='capture'&&<div className="mss-bridge-body"><MatchBridgePanel/></div>}
 {tab==='restore'&&<div className="mss-bridge-body"><div className="mss-bridge-tile"><b>{owner?'Compte connecté':'Compte non connecté'}</b><small>{profiles.length} profil(s) local(aux)</small></div><p>Le pilote Android possède son propre stockage. Se connecter ne transfère pas automatiquement les données de l’application officielle.</p>{HISTORY_INCIDENT_LOCAL_ONLY&&<p>Mode protection actif : restauration automatique suspendue. Utilise la restauration manuelle existante.</p>}<button type="button" className="mss-bridge-action" disabled={!onRestore} onClick={onRestore}><BottomNavIcon name="settings"/> Ouvrir Sauvegarde / Restauration</button><small>Les archives externes sont indépendantes ; conserve une copie JSON avant toute restauration.</small>{owner&&<LegacyBridgeTransferPanel targetScope={baseScope} profiles={profiles}/>}</div>}
 </div>;
 return embedded ? <div style={{color:"inherit",padding:4}}>{content}</div> : <details style={{color:"inherit",padding:4}}><summary style={{fontWeight:900,color:"#e7b864",cursor:"pointer"}}>MSS MATCH CONNECT · {saved.length} identifiant(s)</summary>{content}</details>;
}
