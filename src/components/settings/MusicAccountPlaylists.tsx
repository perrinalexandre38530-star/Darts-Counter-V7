import React from 'react';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import { useTheme } from '../../contexts/ThemeContext';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { accountClientIds, configureMusicClientId, resetMusicClientId, isMusicClientIdBuiltIn, switchPlexMusicProfile, loadYouTubeIdentity, connectMusicAccount, disconnectMusicAccount, getMusicAccount, subscribeMusicAccounts, type AccountProvider } from '../../lib/musicAccountPlaylists';
import MusicProviderIcon from './MusicProviderIcon';

export default function MusicAccountPlaylists({provider,onSelect,onDisconnect,selectedUrl}:{provider:AccountProvider|'deezer';onSelect:(url:string)=>void;onDisconnect?:()=>void;selectedUrl?:string}) {
  const { userId } = useAuthOnline();
  const owner = userId || null;
  const {theme} = useTheme(); const {lang} = useLang();
  const L = (fr:string,en:string,es:string) => pickLegacyLocalizedText(lang,fr,en,es);
  const supported = provider !== 'deezer';
  const configured = supported && !!accountClientIds[provider];
  const [busy,setBusy] = React.useState(false), [error,setError] = React.useState(''), [ready,setReady] = React.useState(provider!=='youtube'), [expanded,setExpanded] = React.useState(false), [query,setQuery] = React.useState('');
  const [setup,setSetup]=React.useState(false),[clientId,setClientId]=React.useState(''),[profileId,setProfileId]=React.useState(''),[pin,setPin]=React.useState('');
  const [, update] = React.useReducer(n=>n+1,0);
  const account = supported ? getMusicAccount(provider,owner) : null;
  React.useEffect(()=>subscribeMusicAccounts(update),[]);
  React.useEffect(()=>{setError('');setQuery('');setExpanded(false);setBusy(false);setSetup(false);setClientId('');setProfileId('');setPin('');},[owner,provider]);
  React.useEffect(()=>{if(provider==='youtube'&&configured){let active=true;loadYouTubeIdentity().then(()=>{if(active)setReady(true);}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};}},[provider,configured]);
  const connect = async (refresh=false) => { if(provider==='deezer'||busy||!configured)return;setBusy(true);setError('');try{const next = await connectMusicAccount(provider,owner,refresh);if(selectedUrl&&!next.playlists.some(p=>p.url===selectedUrl))onDisconnect?.();setExpanded(true);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);} };
  const oauth=provider==='youtube'||provider==='spotify'||provider==='tidal'?provider:null;
  const selectedProfile=account?.profiles?.find(p=>p.id===profileId);
  const switchProfile=async()=>{if(!selectedProfile||busy)return;setBusy(true);setError('');try{await switchPlexMusicProfile(owner,selectedProfile.id,pin);onDisconnect?.();setExpanded(true);setProfileId('');}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setPin('');setBusy(false);}};
  const accent = provider==='spotify'?'#1ed760':provider==='youtube'?'#ff5151':provider==='plexamp'?'#e5a00d':provider==='tidal'?'#50d5de':'#bc8bff';
  const name = provider==='youtube'?'YouTube Music / YouTube':provider==='spotify'?'Spotify':provider==='plexamp'?'Plexamp / Plex':provider==='tidal'?'TIDAL':'Deezer';
  const button:React.CSSProperties={minHeight:36,borderRadius:10,border:`1px solid ${theme.borderSoft}`,background:'rgba(255,255,255,.035)',color:theme.text,fontWeight:800,padding:'6px 10px',cursor:'pointer'};
  return <div style={{display:'grid',gap:7,padding:10,border:`1px solid ${theme.borderSoft}`,borderRadius:13,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider={provider}/><div style={{flex:1,minWidth:0}}><b style={{color:accent}}>{name}</b><div style={{fontSize:12,color:theme.textSoft,overflowWrap:'anywhere'}}>{account?account.name:!configured?L('Connexion à activer','Connection needs setup','Conexión por configurar'):L('Compte non connecté','Account not connected','Cuenta no conectada')}</div></div>{account&&<span style={{color:accent,fontSize:12}}>●</span>}</div>
    {!account&&<button type="button" disabled={busy} onClick={()=>{if(!configured){setSetup(v=>!v);return;}if(provider==='youtube'&&!ready){setBusy(true);setError('');void loadYouTubeIdentity().then(()=>{setReady(true);setError('Google prêt. Clique à nouveau sur CONNECTER MON COMPTE.');}).catch(e=>setError(String(e.message))).finally(()=>setBusy(false));return;}void connect();}} style={{...button,color:accent,opacity:1}}>{busy?L('Connexion…','Connecting…','Conectando…'):!configured?L('ACTIVER LA CONNEXION','ENABLE CONNECTION','ACTIVAR CONEXIÓN'):L('CONNECTER MON COMPTE','CONNECT MY ACCOUNT','CONECTAR MI CUENTA')}</button>}
    {!configured&&<small style={{color:theme.textSoft}}>{provider==='deezer'?L('Accès officiel Deezer requis pour connecter les comptes.','Official Deezer access is required.','Se requiere acceso oficial de Deezer.'):L('Identifiant public OAuth MSS manquant. Active le service une seule fois.','MSS public OAuth ID missing. Enable once.','Falta el identificador OAuth público MSS.')}</small>}
    {setup&&provider==='deezer'&&<div style={{display:'grid',gap:6,fontSize:12}}><span>Deezer n'accepte pas actuellement les nouvelles inscriptions API. Une autorisation officielle est nécessaire avant de pouvoir connecter un compte dans MSS.</span><a href="https://developers.deezer.com/myapps" target="_blank" rel="noopener noreferrer" style={{color:accent}}>Portail développeur Deezer</a></div>}
    {setup&&oauth&&<div style={{display:'grid',gap:6,fontSize:12}}>
      <a href={oauth==='youtube'?'https://console.cloud.google.com/apis/credentials':oauth==='spotify'?'https://developer.spotify.com/dashboard/':'https://developer.tidal.com/'} target="_blank" rel="noopener noreferrer" style={{color:accent}}>Ouvrir le portail développeur {name}</a>
      <span>{oauth==='youtube'?'Active YouTube Data API v3, crée un client OAuth Web, ajoute cette origine JavaScript :':oauth==='spotify'?'Crée une application Spotify, ajoute exactement cette URI de redirection :':'Crée une application TIDAL, active user.read, collection.read et playlists.read, puis ajoute exactement cette URI de redirection :'}</span>
      <code style={{overflowWrap:'anywhere',userSelect:'all'}}>{location.origin+(oauth!=='youtube'?'/music-oauth.html':'')}</code>
      <button type="button" style={button} onClick={()=>{void navigator.clipboard.writeText(location.origin+(oauth!=='youtube'?'/music-oauth.html':'')).catch(()=>setError('Copie manuellement l’adresse affichée.'));}}>COPIER L’ADRESSE À AUTORISER</button>
      {oauth==='spotify'&&<small>Pour les tests personnels : compte développeur Premium et utilisateur autorisé dans User Management.</small>}
      <small>Sur StackBlitz, ouvre la preview MSS dans un onglet séparé et autorise son origine exacte. Pour la production, ajoute aussi l’adresse du site MSS.</small>
      <span>Copie uniquement le Client ID public (pas le secret). Enregistré sur ce navigateur, jamais dans les sauvegardes MSS.</span>
      <input aria-label="Client ID public" value={clientId} onChange={e=>setClientId(e.target.value)} placeholder="Client ID public" style={{...button,minWidth:0,fontWeight:500}}/>
      <button type="button" style={{...button,color:accent}} onClick={()=>{try{configureMusicClientId(oauth,clientId);setClientId('');setSetup(false);setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}}>ENREGISTRER L’IDENTIFIANT</button>
    </div>}
    {provider==='youtube'&&<small style={{color:theme.textSoft}}>API YouTube officielle : playlists de la chaîne, pas toute la bibliothèque YouTube Music.</small>}
    {provider==='youtube'&&<div style={{fontSize:11,color:theme.textSoft,display:'grid',gap:5}}>
      <span>{L('En utilisant cette connexion facultative, tu acceptes les conditions YouTube. MSS consulte tes playlists en lecture seule.','By using this optional connection, you agree to the YouTube Terms. MSS reads your playlists without modifying them.','Al usar esta conexión opcional, aceptas las condiciones de YouTube. MSS consulta tus listas sin modificarlas.')}</span>
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Politique de confidentialité MSS','MSS privacy policy','Política de privacidad MSS')}</a>
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Conditions YouTube','YouTube Terms','Condiciones de YouTube')}</a>
      <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Gérer ou révoquer les autorisations Google','Manage or revoke Google access','Gestionar o revocar acceso de Google')}</a>
      {!account&&<button type="button" style={button} onClick={()=>{disconnectMusicAccount('youtube',owner);onDisconnect?.();setError('');}}>{L('Effacer la sélection YouTube locale','Clear local YouTube selection','Borrar selección local de YouTube')}</button>}
    </div>}

    {provider==='tidal'&&<small style={{color:theme.textSoft}}>Playlists créées et favorites · lecture via le lecteur officiel TIDAL, selon disponibilité et abonnement.</small>}
    {!account&&oauth&&configured&&!isMusicClientIdBuiltIn(oauth)&&<button type="button" style={button} disabled={busy} onClick={()=>{resetMusicClientId(oauth);setReady(oauth!=='youtube');setSetup(true);}}>Modifier l’identifiant public</button>}
    {provider==='plexamp'&&account&&<div style={{display:'grid',gap:6}}><b style={{color:accent,fontSize:12}}>PROFIL PLEX HOME · {account.name}</b>
      {!!account.profiles?.length&&<><select aria-label="Profil Plex Home" value={profileId} onChange={e=>{setProfileId(e.target.value);setPin('');setError('');}} disabled={busy} style={{...button,width:'100%',color:theme.text,background:'#18202c'}}><option value="">Choisir un profil Plex…</option>{account.profiles.map(p=><option key={p.id} value={p.id}>{p.name}{p.protected?' 🔒':''}{p.id===account.activeProfile?' ✓':''}</option>)}</select>
      {selectedProfile?.protected&&<input type="password" inputMode="numeric" autoComplete="off" maxLength={4} aria-label="PIN du profil Plex" placeholder="PIN Plex (4 chiffres)" value={pin} onChange={e=>setPin(e.target.value.replace(/[^0-9]/g,''))} style={button}/>}
      {selectedProfile&&<button type="button" style={{...button,color:accent}} disabled={busy||(selectedProfile.protected&&pin.length!==4)} onClick={()=>void switchProfile()}>UTILISER CE PROFIL</button>}</>}
      <small style={{color:theme.textSoft}}>Musique uniquement · playlists personnelles et intelligentes.</small>
      {!!account.diagnostics?.length&&<details><summary style={{cursor:'pointer',fontSize:12}}>Diagnostic des serveurs Plex</summary>{account.diagnostics.map((d,i)=><div key={i} style={{fontSize:12,overflowWrap:'anywhere'}}>{d}</div>)}</details>}
    </div>}
    {account&&<><button type="button" style={{...button,color:accent}} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{L('MES PLAYLISTS','MY PLAYLISTS','MIS LISTAS')} ({account.playlists.length}) {expanded?'▴':'▾'}</button><div style={{display:'flex',flexWrap:'wrap',gap:6}}><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(true)}>{busy?'…':L('Actualiser','Refresh','Actualizar')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(false)}>{L('Changer de compte','Switch account','Cambiar cuenta')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>{if(supported)disconnectMusicAccount(provider,owner);setExpanded(false);setError('');onDisconnect?.();}}>{L('Déconnecter','Disconnect','Desconectar')}</button></div>
      {expanded&&<><input aria-label={L('Rechercher une playlist','Find a playlist','Buscar lista')} value={query} onChange={e=>setQuery(e.target.value)} placeholder={L('Rechercher une playlist…','Find a playlist…','Buscar lista…')} style={{...button,width:'100%',boxSizing:'border-box',fontWeight:500}}/><div style={{display:'grid',gap:4,maxHeight:240,overflowY:'auto'}}>{account.playlists.filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(p=><button type="button" key={p.id} onClick={()=>onSelect(p.url)} aria-pressed={selectedUrl===p.url} style={{...button,display:'flex',gap:8,alignItems:'center',textAlign:'left',color:selectedUrl===p.url?accent:theme.text}}>{p.image&&/^https:\/\//.test(p.image)&&<img loading="lazy" src={p.image} alt="" style={{width:32,height:32,borderRadius:5,objectFit:'cover'}}/>}<span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{p.name}</span><span>{selectedUrl===p.url?'✓':'▶'}</span></button>)}{!account.playlists.length&&<small>{L('Aucune playlist accessible','No accessible playlists','No hay listas accesibles')}</small>}</div></>}
    </>}
    {account?.warning&&<small role="status">{account.warning}</small>}
    {error&&<small role="alert" style={{color:'#ff8190'}}>{error}</small>}
  </div>;
}
