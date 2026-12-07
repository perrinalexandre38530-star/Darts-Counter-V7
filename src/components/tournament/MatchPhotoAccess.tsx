import React from 'react';
import {
  activateMatchPhotoAccess, forgetMatchPhotoAccess,
  listMatchPhotoGrants, createMatchPhotoGrant, revokeMatchPhotoGrant, currentMatchPhotoAccess,
  type PhotoAccessRole, type PhotoAccessGrant,
} from '../../lib/tournaments/matchMedia';
import '../../styles/tournament-match-media.css';

type Props={publicId:string;owner:boolean;role:PhotoAccessRole|null;onRoleChange:(role:PhotoAccessRole|null)=>void};
export default function MatchPhotoAccess({publicId,owner,role,onRoleChange}:Props){
  const [code,setCode]=React.useState('');
  const [name,setName]=React.useState('');
  const [permission,setPermission]=React.useState<PhotoAccessRole>('reader');
  const [days,setDays]=React.useState<1|7|30>(7);
  const [accountRequired,setAccountRequired]=React.useState(true);
  const [grants,setGrants]=React.useState<PhotoAccessGrant[]>([]);
  const [issued,setIssued]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [error,setError]=React.useState('');
  const [message,setMessage]=React.useState('');
  const refresh=React.useCallback(async()=>{
    if(owner)setGrants(await listMatchPhotoGrants(publicId));
  },[owner,publicId]);
  React.useEffect(()=>{
    setIssued('');setError('');setCode('');
    if(owner)void refresh().catch(e=>setError(String(e?.message||e)));
  },[owner,refresh]);
  async function run(task:()=>Promise<void>){
    setBusy(true);setError('');setMessage('');
    try{await task();}catch(e:any){setError(String(e?.message||e));}
    finally{setBusy(false);}
  }
  return <details className="mss-match-photo-access" onToggle={event=>{if(!event.currentTarget.open)setIssued('');}}>
    <summary>🔐 {owner?'Gérer les accès privés aux photos':'Accès privé aux photos (compte MSS ou code)'}</summary>
    <div className="mss-match-photo-access-body">
      {owner ? <>
        <p>Invitations personnelles liées au <b>compte MSS</b> du collaborateur après la première activation, même sur un autre appareil. <b>Ces accès ne donnent aucun droit d'édition des scores ni de publication des photos.</b></p>
        <div className="mss-match-photo-access-grid">
          <label>Collaborateur<input value={name} onChange={e=>setName(e.target.value)} maxLength={50} placeholder="Prénom ou fonction" /></label>
          <label>Autorisation<select value={permission} onChange={e=>setPermission(e.target.value as PhotoAccessRole)}><option value="reader">Voir les photos privées</option><option value="contributor">Voir et ajouter des photos privées</option></select></label>
          <label>Durée<select value={days} onChange={e=>setDays(Number(e.target.value) as 1|7|30)}><option value={1}>1 jour</option><option value={7}>7 jours</option><option value={30}>30 jours</option></select></label>
          <label>Type d’accès<select value={accountRequired?'account':'legacy'} onChange={e=>setAccountRequired(e.target.value==='account')}><option value="account">Compte MSS (conseillé)</option><option value="legacy">Code temporaire classique</option></select></label>
        </div>
        <button type="button" disabled={busy||!name.trim()} onClick={()=>void run(async()=>{
          const response=await createMatchPhotoGrant(publicId,name,permission,days,accountRequired);
          setIssued(response.token);setName('');await refresh();
          setMessage(accountRequired?'Invitation personnelle générée : le collaborateur la saisit une seule fois après connexion MSS.':'Code temporaire généré. Il reste utilisable depuis cet appareil uniquement.');
        })}>+ Créer une invitation</button>
        {issued ? <div className="mss-match-photo-access-issued"><label>Code secret à copier maintenant<textarea readOnly rows={3} value={issued} onFocus={e=>e.currentTarget.select()} /></label><button type="button" onClick={()=>void navigator.clipboard.writeText(issued).then(()=>setMessage('Code copié.')).catch(()=>setError('Sélectionne le code et copie-le manuellement.'))}>Copier le code</button></div> : null}
        <strong>Invitations actives et anciennes</strong>
        {grants.length ? <div className="mss-match-photo-access-grants">{grants.map(grant=><div key={grant.id}>
          <span><b>{grant.label}</b><small>{grant.role==='contributor'?'Photos : lecture + ajout':'Photos : lecture'} · {grant.accountRequired?(grant.boundUserId?'Compte MSS activé':'Compte MSS : en attente'):'Code classique'} · {grant.expiresAt>Date.now()?`Expire le ${new Date(grant.expiresAt).toLocaleDateString('fr-FR')}`:'Expirée'}</small></span>
          <button type="button" disabled={busy} onClick={()=>{if(window.confirm(`Révoquer immédiatement l’accès de ${grant.label} ?`))void run(async()=>{await revokeMatchPhotoGrant(publicId,grant.id);await refresh();setMessage('Accès révoqué.');});}}>Révoquer</button>
        </div>)}</div> : <small>Aucune invitation pour cette compétition.</small>}
      </> : <>
        {role ? <><p>Accès actif : <b>{role==='contributor'?'consultation et dépôt de photos privées':'consultation des photos privées'}</b>. Les comptes MSS liés conservent leur autorisation après reconnexion, tant que l’organisateur ne l’a pas révoquée.</p><button type="button" disabled={busy} onClick={()=>{forgetMatchPhotoAccess(publicId);void run(async()=>{const active=await currentMatchPhotoAccess(publicId);onRoleChange(active);setMessage(active?'Accès lié au compte MSS toujours actif.':'Code temporaire effacé de cet appareil.');});}}>Effacer le code temporaire</button></> : <>
          <p>Pour une invitation personnelle, connecte-toi d’abord à ton compte MSS et saisis le code une seule fois. L’accès sera retrouvé sur tes autres appareils connectés. Les anciens codes temporaires restent possibles.</p>
          <label>Code d’invitation<input type="password" autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} placeholder="mssphoto.…" /></label>
          <button type="button" disabled={busy||!code.trim()} onClick={()=>void run(async()=>{
            const nextRole=await activateMatchPhotoAccess(publicId,code);
            setCode('');onRoleChange(nextRole);setMessage('Accès aux photos privées activé. Les invitations personnelles restent liées au compte MSS.');
          })}>Activer le code</button>
        </>}
      </>}
      {message ? <small role="status" className="mss-match-evidence-success">{message}</small> : null}
      {error ? <small role="alert" className="mss-match-evidence-error">{error}</small> : null}
    </div>
  </details>;
}
