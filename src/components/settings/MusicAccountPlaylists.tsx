import React from 'react';
import { readMusicAccountHint, forgetMusicAccount } from '../../lib/musicAccountMemory';
import MusicDockIcon from './MusicDockIcon';
import { getPlexPlaylistArtwork, type AccountPlaylist } from '../../lib/musicAccountPlaylists';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import { supabase } from '../../lib/supabaseClient';
import { useTheme } from '../../contexts/ThemeContext';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText, localeForLang } from '../../i18n/legacyLocalizedText';
import { accountClientIds, getMusicConfigState, getMusicConfigFailure, getMusicPilotDiagnostic, getMusicProviderConfigIssue, musicOAuthPreviewNeedsOfficial, loadMusicConnectConfig, hasExpiredMusicAccount, setMusicAccountOwner, switchPlexMusicProfile, loadYouTubeIdentity, connectMusicAccount, disconnectMusicAccount, getMusicAccount, subscribeMusicAccounts, type AccountProvider } from '../../lib/musicAccountPlaylists';
import { playlistView, type PlaylistSort } from '../../lib/musicPlaylistView';
import MusicProviderIcon from './MusicProviderIcon';
import { clearExternalMusicSelection } from '../../lib/audioPreferences';
import { isCapacitorNativeRuntime } from '../../lib/nativePlatform';

function PlaylistArtwork({playlist,provider,owner}:{playlist:AccountPlaylist;provider:AccountProvider|'deezer';owner:string|null}) {
  const [blob,setBlob]=React.useState('');
  React.useEffect(()=>{setBlob('');if(provider!=='plexamp'||!playlist.artworkKey)return;const controller=new AbortController();let objectUrl='';
    void getPlexPlaylistArtwork(owner,playlist.url,controller.signal).then(result=>{if(result&&!controller.signal.aborted){objectUrl=URL.createObjectURL(result);setBlob(objectUrl);}}).catch(()=>{});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[provider,owner,playlist.url,playlist.artworkKey]);
  const image=blob||(playlist.image&&/^https:\/\//.test(playlist.image)?playlist.image:'');
  return <span className="mss-library-art">{image?<img loading="lazy" src={image} alt="" referrerPolicy="no-referrer"/>:<MusicDockIcon name="queue" size={28}/>}</span>;
}
export default function MusicAccountPlaylists({provider,onSelect,onDisconnect,selectedUrl,compact=false,keyMode="player"}:{compact?:boolean;keyMode?:"player"|"settings";provider:AccountProvider|'deezer';onSelect:(url:string)=>void;onDisconnect?:()=>void;selectedUrl?:string}) {
  const auth = useAuthOnline();
  const { userId } = auth;
  const owner = userId || null;
  // NAS failover can expose a pseudo-session with an empty access_token. Only
  // reuse a live Supabase session that belongs to the current MSS UI account.
  const [fallbackSession,setFallbackSession] = React.useState<{owner:string; token:string}|null>(null);
  React.useEffect(()=>{
    let active=true;
    setFallbackSession(null);
    if(auth.ready&&owner&&!auth.session?.access_token){
      void supabase.auth.getSession().then(({data})=>{
        const session=data.session;
        if(active&&session?.user.id===owner&&session.access_token)setFallbackSession({owner,token:session.access_token});
      }).catch(()=>{});
    }
    return()=>{active=false;};
  },[auth.ready,owner,auth.session?.access_token]);
  const musicToken=owner?(auth.session?.access_token || (fallbackSession?.owner===owner?fallbackSession.token:undefined) || undefined):undefined;
  const {theme} = useTheme(); const {lang} = useLang();
  const L = (fr:string,en:string,es:string) => pickLegacyLocalizedText(lang,fr,en,es);
  const supported = provider !== 'deezer' && provider !== 'tidal';
  const nativeOAuth = isCapacitorNativeRuntime() && provider!=='plexamp';
  const oauthProvider = provider==='youtube';
  const previewOAuth = oauthProvider && typeof window!=='undefined' && musicOAuthPreviewNeedsOfficial(window.location.origin);
  const configured = auth.ready && supported && !nativeOAuth && !previewOAuth && !!accountClientIds[provider];
  const issue = oauthProvider ? getMusicProviderConfigIssue(provider) : undefined;
  const configState=getMusicConfigState();
  const configFailure=getMusicConfigFailure();
  const expired=supported && hasExpiredMusicAccount(provider,owner);
  const [busy,setBusy] = React.useState(false), [error,setError] = React.useState(''), [ready,setReady] = React.useState(provider!=='youtube'), [expanded,setExpanded] = React.useState(false), [manage,setManage]=React.useState(false), [query,setQuery] = React.useState('');
  const [sort,setSort]=React.useState<PlaylistSort>('provider'), [page,setPage]=React.useState(0);
  const [profileId,setProfileId]=React.useState(''),[pin,setPin]=React.useState(''),[serverId,setServerId]=React.useState('');
  const contextRef=React.useRef({owner,provider});
  React.useLayoutEffect(()=>{contextRef.current={owner,provider};if(auth.ready&&setMusicAccountOwner(owner))clearExternalMusicSelection();return()=>{contextRef.current={owner,provider};};},[owner,provider,auth.ready]);
  const [, update] = React.useReducer((n:number)=>n+1,0);
  const account = auth.ready && supported && !nativeOAuth ? getMusicAccount(provider,owner) : null;
  React.useEffect(()=>{const unsubscribe=subscribeMusicAccounts(update);update();return unsubscribe;},[]);
  React.useEffect(()=>{if(auth.ready&&supported&&provider!=='plexamp')void loadMusicConnectConfig(owner,musicToken);},[auth.ready,owner,musicToken,provider,supported]);
  React.useEffect(()=>{setError('');setQuery('');setSort('provider');setPage(0);setExpanded(false);setBusy(false);setProfileId('');setPin('');setServerId('');},[owner,provider]);
  React.useEffect(()=>{if(account)setExpanded(true);},[!!account,compact,owner,provider]);
  React.useEffect(()=>{if(provider==='youtube'&&configured){let active=true;loadYouTubeIdentity().then(()=>{if(active)setReady(true);}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};}},[provider,configured]);
  const connect = async (refresh=false) => {
    if(provider==='deezer'||provider==='tidal'||busy||!configured)return;
    const context=contextRef.current;setBusy(true);setError('');
    try{const next=await connectMusicAccount(provider,owner,refresh);if(contextRef.current!==context||getMusicAccount(provider,owner)!==next)return;if(selectedUrl&&!next.playlists.some(p=>p.url===selectedUrl))onDisconnect?.();setExpanded(true);}
    catch(e){if(contextRef.current===context)setError(e instanceof Error?e.message:String(e));}
    finally{if(contextRef.current===context)setBusy(false);}
  };
  const activeServer=account?.servers?.some(s=>s.id===serverId&&s.status!=='unavailable')?serverId:'';
  const visiblePlaylists=(account?.playlists||[]).filter(p=>provider!=='plexamp'||!activeServer||p.serverId===activeServer);
  const view=playlistView(visiblePlaylists,query,sort,page,localeForLang(lang));
  const selectedProfile=account?.profiles?.find(p=>p.id===profileId);
  const switchProfile=async()=>{if(!selectedProfile||busy)return;const context=contextRef.current;setBusy(true);setError('');try{const next=await switchPlexMusicProfile(owner,selectedProfile.id,pin);if(contextRef.current!==context||getMusicAccount('plexamp',owner)!==next)return;onDisconnect?.();setExpanded(true);setProfileId('');setServerId('');setQuery('');setPage(0);}catch(e){if(contextRef.current===context)setError(e instanceof Error?e.message:String(e));}finally{if(contextRef.current===context){setPin('');setBusy(false);}}};
  const remembered=auth.ready?readMusicAccountHint(owner):null;
  const hint=remembered?.provider===provider?remembered:null;
  const disconnect=()=>{if(supported)disconnectMusicAccount(provider,owner);setExpanded(false);setManage(false);setError('');onDisconnect?.();};
  const accent = provider==='youtube'?'#ff5151':provider==='plexamp'?'#e5a00d':provider==='tidal'?'#50d5de':'#bc8bff';
  const name = provider==='youtube'?'YouTube Music / YouTube':provider==='plexamp'?'Plexamp / Plex':provider==='tidal'?'TIDAL':'Deezer';
  const button:React.CSSProperties={minHeight:36,borderRadius:10,border:`1px solid ${theme.borderSoft}`,background:'rgba(255,255,255,.035)',color:theme.text,fontWeight:800,padding:'6px 10px',cursor:'pointer'};
  return <div className={`mss-music-library is-${provider}`} style={{"--library-accent":accent,display:'grid',gap:7,padding:10,border:`1px solid ${theme.borderSoft}`,borderRadius:13,minWidth:0} as React.CSSProperties}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider={provider}/><div style={{flex:1,minWidth:0}}><b style={{color:accent}}>{name}</b><div style={{fontSize:12,color:theme.textSoft,overflowWrap:'anywhere'}}>{account?account.name:!configured?(provider==='deezer'?L('Accès officiel en attente','Official access pending','Acceso oficial pendiente'):previewOAuth?L('Connexion sur le site officiel','Connect on the official site','Conectar en el sitio oficial'):!auth.ready||configState==='loading'?L('Vérification…','Checking…','Comprobando…'):configState==='error'?L('Configuration inaccessible','Configuration unavailable','Configuración inaccesible'):L('Activation en attente','Activation pending','Activación pendiente')):L('Compte non connecté','Account not connected','Cuenta no conectada')}</div></div>{account&&<button type="button" className="mss-library-logout" disabled={busy} onClick={disconnect} title={L('Déconnecter','Disconnect','Desconectar')}>{L('Déconnecter','Disconnect','Desconectar')}</button>}</div>
    {!account&&hint&&<div className="mss-library-hint"><small>{L('Dernier compte','Last account','Última cuenta')} : {hint.name}</small><button type="button" style={button} onClick={()=>{if(supported)forgetMusicAccount(owner,provider);update();}}>{L('Oublier','Forget','Olvidar')}</button></div>}
    {!account&&configured&&<button type="button" disabled={busy||(provider==='youtube'&&!ready)} onClick={()=>void connect(expired)} style={{...button,color:accent}}>{busy||provider==='youtube'&&!ready?L('Connexion…','Connecting…','Conectando…'):(expired||hint)?L('RECONNECTER MON COMPTE','RECONNECT MY ACCOUNT','RECONECTAR MI CUENTA'):L('CONNECTER MON COMPTE','CONNECT MY ACCOUNT','CONECTAR MI CUENTA')}</button>}
    {!account&&provider==='plexamp'&&busy&&<small role="status" style={{color:theme.textSoft}}>{L('Autorise Plex dans sa fenêtre, puis laisse MSS récupérer tes serveurs et playlists.','Authorize Plex in its window, then MSS will retrieve your servers and playlists.','Autoriza Plex en su ventana; MSS recuperará tus servidores y listas.')}</small>}
    {!account&&configured&&provider==='youtube'&&!ready&&error&&<button type="button" style={button} onClick={()=>{setError('');void loadYouTubeIdentity().then(()=>setReady(true)).catch(e=>setError(String(e.message)));}}>{L('Réessayer','Retry','Reintentar')}</button>}
    {!configured&&<small role="status" style={{color:theme.textSoft}}>{previewOAuth?L('Cette adresse de prévisualisation n’est pas autorisée par défaut pour OAuth. Ouvre MSS sur son domaine officiel pour connecter ton compte.','This preview address is not authorized by default for OAuth. Open MSS on its official domain to connect your account.','Esta dirección de vista previa no está autorizada por defecto para OAuth. Abre MSS en su dominio oficial para conectar tu cuenta.'):nativeOAuth?L('Ouvre MSS dans ton navigateur pour connecter ce service.','Open MSS in your browser to connect this service.','Abre MSS en tu navegador para conectar este servicio.'):!auth.ready||configState==='loading'&&supported?L('Vérification de la disponibilité…','Checking availability…','Comprobando disponibilidad…'):provider==='deezer'?L('Connexion officielle en attente.','Official connection pending.','Conexión oficial pendiente.'):configState==='error'?(configFailure==='response'?L('La configuration musicale MSS ne répond pas correctement. Réessaie depuis le site officiel.','MSS music configuration returned an invalid response. Retry on the official site.','La configuración musical MSS no responde correctamente. Reintenta en el sitio oficial.'):L('Impossible de contacter la configuration musicale MSS. Vérifie ta connexion puis réessaie.','Cannot reach MSS music configuration. Check your connection and retry.','No se puede contactar con la configuración musical MSS. Comprueba tu conexión e inténtalo de nuevo.')):issue==='pilot_sign_in'?L('Connecte-toi d’abord à ton compte MSS autorisé pour le test pilote.','Sign in to your authorized MSS account first for the pilot test.','Inicia sesión primero con tu cuenta MSS autorizada para la prueba.'):issue==='pilot_only'?L('Accès pilote uniquement. La connexion publique est en attente de validation.','Pilot access only. Public connection is awaiting approval.','Solo acceso piloto. La conexión pública está pendiente de aprobación.'):issue==='pilot_session_invalid'?L('Session MSS refusée ou expirée. Reconnecte ton compte MSS, puis vérifie la disponibilité.','MSS session rejected or expired. Sign in to MSS again, then check availability.','Sesión MSS rechazada o caducada. Vuelve a iniciar sesión en MSS.'):issue==='pilot_auth_unavailable'?L('La vérification sécurisée du compte pilote est indisponible (configuration Cloudflare ou serveur d’authentification). Réessaie sans modifier ton compte Google.','Secure pilot verification is unavailable (Cloudflare configuration or authentication server). Retry without changing your Google account.','MSS no puede verificar la sesión piloto en el servidor.'):issue==='configuration_missing'?L('La configuration de ce service doit être finalisée par MSS. Aucun identifiant technique à saisir ici.','MSS must finish configuring this service. No technical ID is required here.','MSS debe completar la configuración de este servicio. No necesitas introducir identificadores técnicos.'):L('Activation par MSS en attente. Aucun identifiant technique à saisir.','Awaiting activation by MSS. No technical ID required.','Activación por MSS pendiente. No necesitas introducir identificadores técnicos.')}</small>}
    {previewOAuth&&!account&&<a href="https://multisports-scoring.pages.dev/" target="_blank" rel="noopener noreferrer" style={{...button,color:accent,textAlign:'center',textDecoration:'none',display:'grid',placeItems:'center'}}>{L('OUVRIR MSS POUR CONNECTER MON COMPTE','OPEN MSS TO CONNECT MY ACCOUNT','ABRIR MSS PARA CONECTAR MI CUENTA')}</a>}
    {!configured&&!previewOAuth&&!nativeOAuth&&supported&&provider!=='plexamp'&&auth.ready&&configState!=='loading'&&<button type="button" style={button} onClick={()=>void loadMusicConnectConfig(owner,musicToken,true)}>{L('Vérifier la disponibilité','Check availability','Comprobar disponibilidad')}</button>}
    {provider==='youtube'&&!configured&&<small style={{color:theme.textSoft,fontSize:10}}>MSS Music · P7-HF4{issue==='pilot_auth_unavailable'&&getMusicPilotDiagnostic()?' · '+getMusicPilotDiagnostic():''}</small>}
    {provider==='youtube'&&!account&&<small style={{color:theme.textSoft}}>{L('API YouTube officielle : playlists de la chaîne, pas toute la bibliothèque YouTube Music.','Official YouTube API: channel playlists, not the entire YouTube Music library.','API oficial de YouTube: listas del canal, no toda la biblioteca de YouTube Music.')}</small>}
    {provider==='youtube'&&(!account||manage)&&<details><summary style={{cursor:'pointer',fontSize:11,color:theme.textSoft}}>{L('Autorisations et confidentialité','Permissions and privacy','Permisos y privacidad')}</summary><div style={{fontSize:11,color:theme.textSoft,display:'grid',gap:5}}>
      <span>{L('API YouTube officielle : playlists de la chaîne, pas toute la bibliothèque YouTube Music.','Official YouTube API: channel playlists, not the entire YouTube Music library.','API oficial: listas del canal, no toda la biblioteca YouTube Music.')}</span>
      <span>{L('En utilisant cette connexion facultative, tu acceptes les conditions YouTube. MSS consulte tes playlists en lecture seule.','By using this optional connection, you agree to the YouTube Terms. MSS reads your playlists without modifying them.','Al usar esta conexión opcional, aceptas las condiciones de YouTube. MSS consulta tus listas sin modificarlas.')}</span>
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Politique de confidentialité MSS','MSS privacy policy','Política de privacidad MSS')}</a>
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Conditions YouTube','YouTube Terms','Condiciones de YouTube')}</a>
      <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" style={{color:accent}}>{L('Gérer ou révoquer les autorisations Google','Manage or revoke Google access','Gestionar o revocar acceso de Google')}</a>
      <span>{L('Déconnecter ferme la session musicale MSS. Une révocation Google peut aussi retirer les accès Drive du même projet.','Disconnect ends the MSS music session. Revoking Google access may also remove Drive permissions for the same project.','Desconectar cierra la sesión musical MSS. Revocar Google puede retirar también permisos de Drive del mismo proyecto.')}</span>
    </div></details>}

    {provider==='tidal'&&<small style={{color:theme.textSoft}}>{L('Playlists créées et favorites · lecteur officiel, selon disponibilité et abonnement.','Created and favorite playlists · official player, subject to availability and subscription.','Listas creadas y favoritas · reproductor oficial, sujeto a disponibilidad y suscripción.')}</small>}
    {account&&<button type="button" style={{...button,fontSize:12}} aria-expanded={manage} onClick={()=>setManage((v:boolean)=>!v)}>{L('⚙ Compte et options','⚙ Account and options','⚙ Cuenta y opciones')} {manage?'▴':'▾'}</button>}
    {provider==='plexamp'&&account&&manage&&<div style={{display:'grid',gap:6}}><b style={{color:accent,fontSize:12}}>{L('PROFIL PLEX HOME','PLEX HOME PROFILE','PERFIL PLEX HOME')} · {account.name}</b>
      {!!account.profiles?.length&&<><select aria-label={L('Profil Plex Home','Plex Home profile','Perfil Plex Home')} value={profileId} onChange={e=>{setProfileId(e.target.value);setPin('');setError('');}} disabled={busy} style={{...button,width:'100%',color:theme.text,background:'#18202c'}}><option value="">{L('Choisir un profil Plex…','Choose a Plex profile…','Elegir perfil Plex…')}</option>{account.profiles.map(p=><option key={p.id} value={p.id}>{p.name}{p.protected?' 🔒':''}{p.id===account.activeProfile?' ✓':''}</option>)}</select>
      {selectedProfile?.protected&&<input type="password" inputMode="numeric" autoComplete="off" maxLength={4} aria-label="PIN du profil Plex" placeholder="PIN Plex (4 chiffres)" value={pin} onChange={e=>setPin(e.target.value.replace(/[^0-9]/g,''))} style={button}/>}
      {selectedProfile&&<button type="button" style={{...button,color:accent}} disabled={busy||(selectedProfile.protected&&pin.length!==4)} onClick={()=>void switchProfile()}>{L('UTILISER CE PROFIL','USE THIS PROFILE','USAR ESTE PERFIL')}</button>}</>}
      {!!account.servers?.length&&<div style={{display:'grid',gap:4}}>
        <label style={{fontSize:12,color:accent,fontWeight:800}}>{L('SERVEUR MUSICAL','MUSIC SERVER','SERVIDOR MUSICAL')}</label>
        <select aria-label={L('Serveur musical Plex','Plex music server','Servidor musical Plex')} value={activeServer} disabled={busy} onChange={e=>{setServerId(e.target.value);setPage(0);setQuery('');}} style={{...button,width:'100%',background:'#18202c'}}>
          <option value="">{L('Tous les serveurs','All servers','Todos los servidores')} ({account.playlists.length})</option>
          {account.servers.map(server=><option key={server.id} value={server.id} disabled={server.status==='unavailable'}>{server.name} · {server.status==='unavailable'?L('indisponible','unavailable','no disponible'):server.count}</option>)}
        </select>
      </div>}
      <small style={{color:theme.textSoft}}>{L('Musique uniquement · playlists personnelles et intelligentes.','Music only · personal and smart playlists.','Solo música · listas personales e inteligentes.')}</small>
      {!!account.diagnostics?.length&&<details><summary style={{cursor:'pointer',fontSize:12}}>{L('Diagnostic des serveurs Plex','Plex server diagnostics','Diagnóstico de servidores Plex')}</summary>{account.diagnostics.map((d,i)=><div key={i} style={{fontSize:12,overflowWrap:'anywhere'}}>{d}</div>)}</details>}
    </div>}
    {account&&<><button type="button" className="mss-library-heading" style={{...button,color:accent}} aria-expanded={expanded} onClick={()=>setExpanded((v:boolean)=>!v)}>{L('MES PLAYLISTS','MY PLAYLISTS','MIS LISTAS')} ({account.playlists.length}) {expanded?'▴':'▾'}</button>{manage&&<div style={{display:'flex',flexWrap:'wrap',gap:6}}><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(true)}>{busy?'…':L('Actualiser','Refresh','Actualizar')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(false)}>{L('Changer de compte','Switch account','Cambiar cuenta')}</button></div>}
      {expanded&&<>
        <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
          <input aria-label={L('Rechercher une playlist','Find a playlist','Buscar lista')} value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder={L('Rechercher une playlist…','Find a playlist…','Buscar lista…')} style={{...button,flex:'1 1 130px',minWidth:0,fontWeight:500}}/>
          <select aria-label={L('Trier les playlists','Sort playlists','Ordenar listas')} value={sort} onChange={e=>{setSort(e.target.value as PlaylistSort);setPage(0);}} style={{...button,background:'#18202c',maxWidth:'100%'}}><option value="provider">{L('Ordre initial','Default order','Orden inicial')}</option><option value="az">A–Z</option><option value="za">Z–A</option></select>
        </div>
        <div role="status" style={{fontSize:11,color:theme.textSoft}}>{view.total} / {visiblePlaylists.length} {L('playlists','playlists','listas')}</div>
        <div className={`mss-library-playlists ${provider==='plexamp'?'is-grid':'is-list'}`}>{view.items.map(p=><button type="button" key={p.url} disabled={busy} onClick={()=>{if(supported&&getMusicAccount(provider,owner)?.playlists.some(item=>item.url===p.url)){onSelect(p.url);}}} aria-pressed={selectedUrl===p.url} className="mss-library-playlist" style={{color:selectedUrl===p.url?accent:theme.text}}><PlaylistArtwork playlist={p} provider={provider} owner={owner}/><span className="mss-library-playlist-name">{p.name}{(p.smart||p.trackCount!==undefined)&&<small style={{display:'block',fontSize:10,color:theme.textSoft}}>{[p.smart?L('Intelligente','Smart','Inteligente'):'',p.trackCount!==undefined?`${p.trackCount} ${L('titres','tracks','pistas')}`:''].filter(Boolean).join(' · ')}</small>}</span><span className="mss-library-play">{selectedUrl===p.url?'✓':<MusicDockIcon name="play" size={16}/>}</span></button>)}</div>
        {!view.total&&<small role="status">{account.playlists.length?L('Aucun résultat pour cette recherche','No matching playlists','No hay coincidencias'):L('Aucune playlist accessible','No accessible playlists','No hay listas accesibles')}</small>}
        {view.pages>1&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><button type="button" style={button} disabled={view.page===0} onClick={()=>setPage(view.page-1)} aria-label={L('Page précédente','Previous page','Página anterior')}>‹</button><small>{view.page+1} / {view.pages}</small><button type="button" style={button} disabled={view.page+1>=view.pages} onClick={()=>setPage(view.page+1)} aria-label={L('Page suivante','Next page','Página siguiente')}>›</button></div>}
      </>}
    </>}
    {account?.warning&&<small role="status">{account.warning}</small>}
    {error&&<small role="alert" style={{color:'#ff8190'}}>{error}</small>}
  </div>;
}
