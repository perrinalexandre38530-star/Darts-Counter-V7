import React from "react";
import MatchBridgePanel from "./MatchBridgePanel";
import HistoryBridgePanel from "./HistoryBridgePanel";
import AuthorizedAccountsPanel from "./AuthorizedAccountsPanel";
import {MATCH_PROVIDERS,PROVIDER_LABELS,readExternalAccounts,type ExternalAccount,type MatchProvider} from "../../lib/matchConnect/normalize";
export default function ExternalAccountsPanel({accounts,onSave,ownerId,profileId,embedded=false,profiles=[]}:{profiles?:{id:string;name:string}[];embedded?:boolean;accounts:unknown;profileId?:string;ownerId?:string;onSave:(accounts:ExternalAccount[])=>Promise<void>|void}){
 const saved=readExternalAccounts(accounts);
 const [provider,setProvider]=React.useState<MatchProvider>("dartcounter");
 const [identifier,setIdentifier]=React.useState("");
 const [busy,setBusy]=React.useState(false);
 const [notice,setNotice]=React.useState("");
 async function save(next:ExternalAccount[]){setBusy(true);setNotice("");try{await onSave(next);setNotice("Identifiants enregistrés localement.");}catch{setNotice("Enregistrement impossible.");}finally{setBusy(false);}}
 const field:React.CSSProperties={background:"#131923",color:"#fff",border:"1px solid #546173",borderRadius:9,padding:9,width:"100%",boxSizing:"border-box",minWidth:0};
 const content=<>
 <p style={{fontSize:12,opacity:.8}}>Associe ton identifiant public ou pseudo de compte externe. Aucun mot de passe. Identifiants déclarés, distincts des autorisations vérifiées ci-dessous.</p>
 {saved.map(a=><div key={a.provider} style={{display:"flex",alignItems:"center",gap:8,margin:"7px 0",flexWrap:"wrap"}}><strong style={{fontSize:13}}>{PROVIDER_LABELS[a.provider]}</strong><span style={{fontSize:12,overflowWrap:"anywhere",flex:1}}>{a.externalUserId}</span><button type="button" disabled={busy} onClick={()=>void save(saved.filter(x=>x.provider!==a.provider))}>Retirer</button></div>)}
 <div style={{display:"grid",gap:8}}><label>Application<select style={field} value={provider} disabled={busy} onChange={e=>{const p=e.target.value as MatchProvider;setProvider(p);setIdentifier(saved.find(x=>x.provider===p)?.externalUserId||"");setNotice("");}}>{MATCH_PROVIDERS.map(p=><option key={p} value={p}>{PROVIDER_LABELS[p]}</option>)}</select></label>
 <label>Identifiant externe<input style={field} value={identifier} maxLength={200} disabled={busy} autoComplete="off" placeholder="Identifiant public (pas le mot de passe)" onChange={e=>setIdentifier(e.target.value)}/></label>
 <button type="button" disabled={busy||!identifier.trim()} onClick={()=>void save([...saved.filter(x=>x.provider!==provider),{provider,externalUserId:identifier.trim()}])}>Enregistrer l’identifiant</button>
 {notice&&<div role="status" style={{fontSize:12}}>{notice}</div>}</div>
 {ownerId ? <AuthorizedAccountsPanel key={ownerId} ownerId={ownerId} profileId={profileId} accounts={saved} onAssociate={async account=>{await onSave([...saved.filter(x=>x.provider!==account.provider),account]);}}/> : <p style={{fontSize:12,opacity:.75}}>Connecte-toi au compte MSS public et sélectionne ton profil lié pour gérer les autorisations.</p>}<HistoryBridgePanel profiles={profiles} key={JSON.stringify([ownerId||"local",profileId||"unassigned"])} scope={JSON.stringify([ownerId||"local",profileId||"unassigned"])}/><MatchBridgePanel/></>;
 return embedded ? <div style={{color:"inherit",padding:4}}><small>{saved.length} identifiant(s)</small>{content}</div> : <details style={{color:"inherit",padding:4}}><summary style={{fontWeight:900,color:"#e7b864",cursor:"pointer"}}>MSS MATCH CONNECT · {saved.length} identifiant(s)</summary>{content}</details>;
}
