import React from 'react';
import {SportIdentityDisputes} from './SportIdentityDisputes';
import SportIdentityAdmin from './SportIdentityAdmin';
import OfficialIdentityResults from './OfficialIdentityResults';
import {supabase} from '../lib/supabaseClient';
import {SPORT_IDENTITY_NAMES,SPORT_IDENTITY_PROVIDERS,validIdentityCandidate,isVerifiedIdentity,type IdentityCandidate,type IdentityClaim} from './sportIdentityModel';
const blank:IdentityCandidate={sport:'darts',provider:'dartconnect',externalId:'',name:''};
const statusLabels={pending:'En attente de vérification',verified:'Identité vérifiée',rejected:'Demande refusée',revoked:'Dissociée / annulée'};
const css=`.msc-identity{display:grid;gap:10px;min-width:0;color:inherit}.msc-identity summary{cursor:pointer;font-weight:800;color:#d9b34f}.msc-identity form,.msc-identity-list{display:grid;gap:8px}.msc-identity label{display:grid;gap:4px;font-size:12px}.msc-identity input,.msc-identity select,.msc-identity button{font:inherit;min-width:0;box-sizing:border-box;background:#121923;color:#edf1f6;border:1px solid #45505e;border-radius:9px;padding:9px}.msc-identity button{cursor:pointer;font-size:12px;font-weight:700}.msc-identity button:disabled{opacity:.5;cursor:default}.msc-identity small{color:#a9b5c4;line-height:1.5}.msc-identity-row{border:1px solid #45505e;border-radius:9px;padding:9px;display:grid;gap:5px;overflow-wrap:anywhere}.msc-identity-status{font-size:12px;font-weight:700}.msc-identity .verified{color:#55d6a1}.msc-identity .pending{color:#e9c56a}`;
export default function SportIdentityPanel({candidate,embedded=false}:{candidate?:IdentityCandidate;embedded?:boolean}) {
  const [expanded,setExpanded]=React.useState(false),[account,setAccount]=React.useState<string|null>(null),[ready,setReady]=React.useState(false),[rows,setRows]=React.useState<IdentityClaim[]>([]),[draft,setDraft]=React.useState<IdentityCandidate>(candidate||blank),[busy,setBusy]=React.useState(false),[message,setMessage]=React.useState('');
  const open=embedded||expanded;
  const generation=React.useRef(0);
  React.useEffect(()=>{setDraft(candidate||blank);},[candidate?.sport,candidate?.provider,candidate?.externalId,candidate?.name]);
  React.useEffect(()=>{if(!open)return;let alive=true;let eventSeen=false;let current:string|null|undefined=undefined;
    const apply=(id:string|null)=>{if(!alive||current===id)return;current=id;generation.current++;setAccount(id);setRows([]);setMessage('');setBusy(false);setReady(true);};
    const {data:subscription}=supabase.auth.onAuthStateChange((_event,session)=>{eventSeen=true;apply(session?.user?.id||null);});
    void supabase.auth.getSession().then(({data})=>{if(!eventSeen)apply(data.session?.user?.id||null);}).catch(()=>{if(!eventSeen)apply(null);});
    return()=>{alive=false;generation.current++;subscription?.subscription?.unsubscribe();setAccount(null);setRows([]);setReady(false);};
  },[open]);
  const refresh=React.useCallback(async(g:number)=>{const {data,error}=await supabase.rpc('mss_sport_identity_list');if(g!==generation.current)return;if(error){setRows([]);setMessage('Identités indisponibles. Vérifie la connexion et la migration serveur.');return;}setRows(Array.isArray(data)?data as IdentityClaim[]:[]);},[]);
  React.useEffect(()=>{if(open&&account){const g=generation.current;void refresh(g).catch(()=>{if(g===generation.current)setMessage('Connexion indisponible.');});}},[open,account,refresh]);
  const act=async(kind:'request'|'revoke',id?:string)=>{if(!account||busy)return;const g=generation.current;setBusy(true);setMessage('');try{
    const {data:session}=await supabase.auth.getSession();if(g!==generation.current||session.session?.user?.id!==account)return;
    const {error}=kind==='request'?await supabase.rpc('mss_sport_identity_request',{p_sport:draft.sport,p_provider:draft.provider,p_external_id:draft.externalId.trim(),p_player_name:draft.name.trim(),p_expected_account:account}):await supabase.rpc('mss_sport_identity_revoke',{p_claim_id:id,p_expected_account:account});
    if(g!==generation.current)return;
    if(error){const reason=String(error.message);setMessage(/rate_limit|pending_limit|identity_limit/.test(reason)?'Limite de demandes atteinte.':error.code==='23505'?'Une demande ou association existe déjà pour ce compte.':'Action impossible. Vérifie la connexion ou réessaie.');return;}
    setMessage(kind==='request'?'Demande enregistrée. Aucun rattachement ni badge avant contrôle indépendant.':'Association ou demande annulée.');await refresh(g);
  }catch{if(g===generation.current)setMessage('Connexion indisponible.');}finally{if(g===generation.current)setBusy(false);}};
  const content=<><style>{css}</style>{open&&<>
    <small>Association au compte MSS connecté, jamais au profil local sélectionné. Aucune identité ne sera validée sur le seul nom ou numéro de licence.</small>
    {!ready?<small>Vérification de la session…</small>:!account?<small>Connecte-toi avec ton compte MSS en ligne (session Supabase requise).</small>:<>
    {!candidate&&rows.length>0&&<details><summary>Suivi des décisions · {rows.filter(c=>c.status==='pending').length} en attente</summary><small>Derniers changements connus (actualise pour consulter les nouvelles décisions). Aucun envoi push.</small>{rows.slice().sort((a,b)=>b.changed_at.localeCompare(a.changed_at)).slice(0,8).map(c=><div className="msc-identity-row" key={c.id}><strong>{c.player_name} · {c.provider}</strong><span className={`msc-identity-status ${c.status}`}>{statusLabels[c.status]}</span><small>{c.changed_at.slice(0,10)}</small></div>)}</details>}
    <form onSubmit={e=>{e.preventDefault();if(validIdentityCandidate(draft))void act('request');}}>
      {!candidate&&<><label>Discipline<select value={draft.sport} onChange={e=>{const sport=e.target.value;setDraft({...blank,sport,provider:SPORT_IDENTITY_PROVIDERS.find(p=>p[0]===sport)?.[1]||''});}}>{Object.entries(SPORT_IDENTITY_NAMES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Organisme / fournisseur<select value={draft.provider} onChange={e=>setDraft({...draft,provider:e.target.value,externalId:'',name:''})}>{SPORT_IDENTITY_PROVIDERS.filter(p=>p[0]===draft.sport).map(p=><option value={p[1]} key={p[1]}>{p[2]}</option>)}</select></label></>}
      {candidate&&<strong>{candidate.name} · {SPORT_IDENTITY_PROVIDERS.find(p=>p[1]===candidate.provider)?.[2]}</strong>}
      <label>Identifiant sportif officiel<input maxLength={120} required readOnly={!!candidate} value={draft.externalId} onChange={e=>setDraft({...draft,externalId:e.target.value})}/></label><label>Nom sportif public<input maxLength={120} required readOnly={!!candidate} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <small>Après dépôt, un opérateur habilité doit contrôler le compte MSS et l'identité officielle via un canal indépendant. Ne saisis aucun mot de passe, document d’identité ou renseignement privé.</small>
      <button disabled={busy||!validIdentityCandidate(draft)} type="submit">DEMANDER LA VÉRIFICATION</button>
    </form><button type="button" disabled={busy} onClick={()=>void refresh(generation.current).catch(()=>setMessage('Connexion indisponible.'))}>↻ Actualiser mes demandes</button>
    <div className="msc-identity-list">{rows.map(c=><div className="msc-identity-row" key={c.id}><strong>{c.player_name}</strong><small>{SPORT_IDENTITY_NAMES[c.sport]||c.sport} · {SPORT_IDENTITY_PROVIDERS.find(p=>p[1]===c.provider)?.[2]||c.provider} · {c.external_id}</small><span className={`msc-identity-status ${c.status}`}>{isVerifiedIdentity(c)?'🛡 ':''}{statusLabels[c.status]}</span><small>Dernière décision : {c.changed_at.slice(0,10)}</small>{(c.status==='pending'||c.status==='verified')&&<button disabled={busy} onClick={()=>{if(window.confirm(c.status==='verified'?'Dissocier cette identité sportive ?':'Annuler cette demande ?'))void act('revoke',c.id);}}>{c.status==='verified'?'Dissocier':'Annuler la demande'}</button>}{!candidate&&c.status==='verified'&&c.sport==='darts'&&<OfficialIdentityResults key={`${account}:${c.id}:${c.provider}:${c.external_id}`} claim={c}/>}</div>)}</div>{!candidate&&<><SportIdentityDisputes key={`disputes:${account}`} account={account} claims={rows}/><SportIdentityAdmin key={account} account={account}/></>}
    </>}{message&&<small role="status">{message}</small>}</>}</>;
  return embedded ? <div className="msc-identity">{content}</div> : <details className="msc-identity" open={open} onToggle={e=>setExpanded(e.currentTarget.open)}><summary>{candidate?'🔗 Demander le rattachement à mon compte':'🛡 Identités sportives officielles'}</summary>{content}</details>;
}
