import React from 'react';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import { useTheme } from '../../contexts/ThemeContext';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText, localeForLang } from '../../i18n/legacyLocalizedText';
import { accountClientIds, getMusicConfigState, loadMusicConnectConfig, hasExpiredMusicAccount, setMusicAccountOwner, switchPlexMusicProfile, loadYouTubeIdentity, connectMusicAccount, disconnectMusicAccount, getMusicAccount, subscribeMusicAccounts, type AccountProvider } from '../../lib/musicAccountPlaylists';
import { playlistView, type PlaylistSort } from '../../lib/musicPlaylistView';
import MusicProviderIcon from './MusicProviderIcon';
import { clearExternalMusicSelection } from '../../lib/audioPreferences';
import { isCapacitorNativeRuntime } from '../../lib/nativePlatform';

export default function MusicAccountPlaylists({provider,onSelect,onDisconnect,selectedUrl,compact=false}:{compact?:boolean;provider:AccountProvider|'deezer';onSelect:(url:string)=>void;onDisconnect?:()=>void;selectedUrl?:string}) {
  const auth = useAuthOnline();
  const { userId } = auth;
  const owner = userId || null;
  const {theme} = useTheme(); const {lang} = useLang();
  const L = (fr:string,en:string,es:string) => pickLegacyLocalizedText(lang,fr,en,es);
  const supported = provider !== 'deezer';
  const nativeOAuth = isCapacitorNativeRuntime() && provider!=='plexamp';
  const configured = auth.ready && supported && !nativeOAuth && !!accountClientIds[provider];
  const configState=getMusicConfigState();
  const expired=supported && hasExpiredMusicAccount(provider,owner);
  const [busy,setBusy] = React.useState(false), [error,setError] = React.useState(''), [ready,setReady] = React.useState(provider!=='youtube'), [expanded,setExpanded] = React.useState(false), [query,setQuery] = React.useState('');
  const [sort,setSort]=React.useState<PlaylistSort>('provider'), [page,setPage]=React.useState(0);
  const [profileId,setProfileId]=React.useState(''),[pin,setPin]=React.useState('');
  const contextRef=React.useRef({owner,provider});
  React.useLayoutEffect(()=>{contextRef.current={owner,provider};if(auth.ready&&setMusicAccountOwner(owner))clearExternalMusicSelection();return()=>{contextRef.current={owner,provider};};},[owner,provider,auth.ready]);
  const [, update] = React.useReducer(n=>n+1,0);
  const account = auth.ready && supported && !nativeOAuth ? getMusicAccount(provider,owner) : null;
  React.useEffect(()=>{const unsubscribe=subscribeMusicAccounts(update);update();return unsubscribe;},[]);
  React.useEffect(()=>{if(auth.ready&&supported&&provider!=='plexamp')void loadMusicConnectConfig(owner,auth.session?.access_token);},[auth.ready,owner,auth.session?.access_token,provider,supported]);
  React.useEffect(()=>{setError('');setQuery('');setSort('provider');setPage(0);setExpanded(false);setBusy(false);setProfileId('');setPin('');},[owner,provider]);
  React.useEffect(()=>{if(account)setExpanded(true);},[!!account]);
  React.useEffect(()=>{if(provider==='youtube'&&configured){let active=true;loadYouTubeIdentity().then(()=>{if(active)setReady(true);}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};}},[provider,configured]);
  const connect = async (refresh=false) => {
    if(provider==='deezer'||busy||!configured)return;
    const context=contextRef.current;setBusy(true);setError('');
    try{const next=await connectMusicAccount(provider,owner,refresh);if(contextRef.current!==context||getMusicAccount(provider,owner)!==next)return;if(selectedUrl&&!next.playlists.some(p=>p.url===selectedUrl))onDisconnect?.();setExpanded(true);}
    catch(e){if(contextRef.current===context)setError(e instanceof Error?e.message:String(e));}
    finally{if(contextRef.current===context)setBusy(false);}
  };
  const view=playlistView(account?.playlists||[],query,sort,page,localeForLang(lang));
  const selectedProfile=account?.profiles?.find(p=>p.id===profileId);
  const switchProfile=async()=>{if(!selectedProfile||busy)return;const context=contextRef.current;setBusy(true);setError('');try{const next=await switchPlexMusicProfile(owner,selectedProfile.id,pin);if(contextRef.current!==context||getMusicAccount('plexamp',owner)!==next)return;onDisconnect?.();setExpanded(true);setProfileId('');}catch(e){if(contextRef.current===context)setError(e instanceof Error?e.message:String(e));}finally{if(contextRef.current===context){setPin('');setBusy(false);}}};
  const accent = provider==='spotify'?'#1ed760':provider==='youtube'?'#ff5151':provider==='plexamp'?'#e5a00d':provider==='tidal'?'#50d5de':'#bc8bff';
  const name = provider==='youtube'?'YouTube Music / YouTube':provider==='spotify'?'Spotify':provider==='plexamp'?'Plexamp / Plex':provider==='tidal'?'TIDAL':'Deezer';
  const button:React.CSSProperties={minHeight:36,borderRadius:10,border:`1px solid ${theme.borderSoft}`,background:'rgba(255,255,255,.035)',color:theme.text,fontWeight:800,padding:'6px 10px',cursor:'pointer'};
  return <div style={{display:'grid',gap:7,padding:10,border:`1px solid ${theme.borderSoft}`,borderRadius:13,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider={provider}/><div style={{flex:1,minWidth:0}}><b style={{color:accent}}>{name}</b><div style={{fontSize:12,color:theme.textSoft,overflowWrap:'anywhere'}}>{account?account.name:!configured?L('Non disponible','Unavailable','No disponible'):L('Compte non connecté','Account not connected','Cuenta no conectada')}</div></div>{account&&<span style={{color:accent,fontSize:12}}>●</span>}</div>
    {!account&&configured&&<button type="button" disabled={busy||(provider==='youtube'&&!ready)} onClick={()=>void connect(expired)} style={{...button,color:accent}}>{busy||provider==='youtube'&&!ready?L('Connexion…','Connecting…','Conectando…'):expired?L('RECONNECTER MON COMPTE','RECONNECT MY ACCOUNT','RECONECTAR MI CUENTA'):L('CONNECTER MON COMPTE','CONNECT MY ACCOUNT','CONECTAR MI CUENTA')}</button>}
    {!account&&configured&&provider==='youtube'&&!ready&&error&&<button type="button" style={button} onClick={()=>{setError('');void loadYouTubeIdentity().then(()=>setReady(true)).catch(e=>setError(String(e.message)));}}>{L('Réessayer','Retry','Reintentar')}</button>}
    {!configured&&<small role="status" style={{color:theme.textSoft}}>{nativeOAuth?L('Ouvre MSS dans ton navigateur pour connecter ce service.','Open MSS in your browser to connect this service.','Abre MSS en tu navegador para conectar este servicio.'):!auth.ready||configState==='loading'&&supported?L('Vérification de la disponibilité…','Checking availability…','Comprobando disponibilidad…'):provider==='deezer'?L('Connexion officielle en attente.','Official connection pending.','Conexión oficial pendiente.'):configState==='error'?L('Service temporairement indisponible.','Service temporarily unavailable.','Servicio temporalmente no disponible.'):L('Connexion bientôt disponible.','Connection coming soon.','Conexión próximamente.')}</small>}
    {!configured&&!nativeOAuth&&supported&&provider!=='plexamp'&&auth.ready&&configState!=='loading'&&<button type="button" style={button} onClick={()=>void loadMusicConnectConfig(owner,auth.session?.access_token,true)}>{L('Vérifier la disponibilité','Check availability','Comprobar disponibilidad')}</button>}
    {provider==='youtube'&&<small style={{color:theme.textSoft}}>{L('API YouTube officielle : playlists de la chaîne, pas toute la bibliothèque YouTube Music.','Official YouTube API: channel playlists, not the entire YouTube Music library.','API oficial de YouTube: listas del canal, no toda la biblioteca de YouTube Music.')}</small>}
    {provider==='youtube'&&<details open={account?undefined:true}><summary style={{cursor:'pointer',fontSize:11,color:theme.textSoft}}>{L('Autorisations et confidentialité','Permissions and privacy','Permisos y privacidad')}</summary><div style={{fontSize:11,color:theme.textSoft,display:'grid',gap:5}}>
      <span>{L('En utilisant cette connexion facultative, tu acceptes les conditions YouTube. MSS consulte tes playlists en lecture seule.','By using this optional connection, you agree to the YouTube Terms. MSS reads your playlists without modifying them.','Al usar esta conexión opcional, aceptas las condiciones de YouTube. MSS consulta tus listas sin modificarlas.')}</span>
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Politique de confidentialité MSS','MSS privacy policy','Política de privacidad MSS')}</a>
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Conditions YouTube','YouTube Terms','Condiciones de YouTube')}</a>
      <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Gérer ou révoquer les autorisations Google','Manage or revoke Google access','Gestionar o revocar acceso de Google')}</a>
      <span>{L('Déconnecter ferme la session musicale MSS. Une révocation Google peut aussi retirer les accès Drive du même projet.','Disconnect ends the MSS music session. Revoking Google access may also remove Drive permissions for the same project.','Desconectar cierra la sesión musical MSS. Revocar Google puede retirar también permisos de Drive del mismo proyecto.')}</span>
    </div></details>}

    {provider==='tidal'&&<small style={{color:theme.textSoft}}>Playlists créées et favorites · lecture via le lecteur officiel TIDAL, selon disponibilité et abonnement.</small>}
    {provider==='plexamp'&&account&&<div style={{display:'grid',gap:6}}><b style={{color:accent,fontSize:12}}>PROFIL PLEX HOME · {account.name}</b>
      {!!account.profiles?.length&&<><select aria-label="Profil Plex Home" value={profileId} onChange={e=>{setProfileId(e.target.value);setPin('');setError('');}} disabled={busy} style={{...button,width:'100%',color:theme.text,background:'#18202c'}}><option value="">Choisir un profil Plex…</option>{account.profiles.map(p=><option key={p.id} value={p.id}>{p.name}{p.protected?' 🔒':''}{p.id===account.activeProfile?' ✓':''}</option>)}</select>
      {selectedProfile?.protected&&<input type="password" inputMode="numeric" autoComplete="off" maxLength={4} aria-label="PIN du profil Plex" placeholder="PIN Plex (4 chiffres)" value={pin} onChange={e=>setPin(e.target.value.replace(/[^0-9]/g,''))} style={button}/>}
      {selectedProfile&&<button type="button" style={{...button,color:accent}} disabled={busy||(selectedProfile.protected&&pin.length!==4)} onClick={()=>void switchProfile()}>UTILISER CE PROFIL</button>}</>}
      <small style={{color:theme.textSoft}}>Musique uniquement · playlists personnelles et intelligentes.</small>
      {!!account.diagnostics?.length&&<details><summary style={{cursor:'pointer',fontSize:12}}>Diagnostic des serveurs Plex</summary>{account.diagnostics.map((d,i)=><div key={i} style={{fontSize:12,overflowWrap:'anywhere'}}>{d}</div>)}</details>}
    </div>}
    {account&&<><button type="button" style={{...button,color:accent}} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{L('MES PLAYLISTS','MY PLAYLISTS','MIS LISTAS')} ({account.playlists.length}) {expanded?'▴':'▾'}</button><div style={{display:'flex',flexWrap:'wrap',gap:6}}><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(true)}>{busy?'…':L('Actualiser','Refresh','Actualizar')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(false)}>{L('Changer de compte','Switch account','Cambiar cuenta')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>{if(supported)disconnectMusicAccount(provider,owner);setExpanded(false);setError('');onDisconnect?.();}}>{L('Déconnecter','Disconnect','Desconectar')}</button></div>
      {expanded&&<>
        <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
          <input aria-label={L('Rechercher une playlist','Find a playlist','Buscar lista')} value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder={L('Rechercher une playlist…','Find a playlist…','Buscar lista…')} style={{...button,flex:'1 1 130px',minWidth:0,fontWeight:500}}/>
          <select aria-label={L('Trier les playlists','Sort playlists','Ordenar listas')} value={sort} onChange={e=>{setSort(e.target.value as PlaylistSort);setPage(0);}} style={{...button,background:'#18202c',maxWidth:'100%'}}><option value="provider">{L('Ordre initial','Default order','Orden inicial')}</option><option value="az">A–Z</option><option value="za">Z–A</option></select>
        </div>
        <div role="status" style={{fontSize:11,color:theme.textSoft}}>{view.total} / {account.playlists.length} {L('playlists','playlists','listas')}</div>
        <div style={{display:'grid',gap:4,minWidth:0}}>{view.items.map(p=><button type="button" key={p.url} disabled={busy} onClick={()=>{if(supported&&getMusicAccount(provider,owner)?.playlists.some(item=>item.url===p.url)){onSelect(p.url);if(compact)setExpanded(false);}}} aria-pressed={selectedUrl===p.url} style={{...button,display:'flex',gap:8,alignItems:'center',textAlign:'left',color:selectedUrl===p.url?accent:theme.text}}>{p.image&&/^https:\/\//.test(p.image)&&<img loading="lazy" src={p.image} alt="" referrerPolicy="no-referrer" style={{width:32,height:32,borderRadius:5,objectFit:'cover'}}/>}<span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{p.name}</span><span>{selectedUrl===p.url?'✓':'▶'}</span></button>)}</div>
        {!view.total&&<small role="status">{account.playlists.length?L('Aucun résultat pour cette recherche','No matching playlists','No hay coincidencias'):L('Aucune playlist accessible','No accessible playlists','No hay listas accesibles')}</small>}
        {view.pages>1&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><button type="button" style={button} disabled={view.page===0} onClick={()=>setPage(view.page-1)} aria-label={L('Page précédente','Previous page','Página anterior')}>‹</button><small>{view.page+1} / {view.pages}</small><button type="button" style={button} disabled={view.page+1>=view.pages} onClick={()=>setPage(view.page+1)} aria-label={L('Page suivante','Next page','Página siguiente')}>›</button></div>}
      </>}
    </>}
    {account?.warning&&<small role="status">{account.warning}</small>}
    {error&&<small role="alert" style={{color:'#ff8190'}}>{error}</small>}
  </div>;
}
