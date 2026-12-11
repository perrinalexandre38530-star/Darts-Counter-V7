import React from 'react';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import { useTheme } from '../../contexts/ThemeContext';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { accountClientIds, loadYouTubeIdentity, connectMusicAccount, disconnectMusicAccount, getMusicAccount, subscribeMusicAccounts, type AccountProvider } from '../../lib/musicAccountPlaylists';
import MusicProviderIcon from './MusicProviderIcon';

export default function MusicAccountPlaylists({provider,onSelect,onDisconnect,selectedUrl}:{provider:AccountProvider|'deezer';onSelect:(url:string)=>void;onDisconnect?:()=>void;selectedUrl?:string}) {
  const { userId } = useAuthOnline();
  const owner = userId || null;
  const {theme} = useTheme(); const {lang} = useLang();
  const L = (fr:string,en:string,es:string) => pickLegacyLocalizedText(lang,fr,en,es);
  const supported = provider !== 'deezer';
  const configured = supported && !!accountClientIds[provider];
  const [busy,setBusy] = React.useState(false), [error,setError] = React.useState(''), [ready,setReady] = React.useState(provider!=='youtube'), [expanded,setExpanded] = React.useState(false), [query,setQuery] = React.useState('');
  const [, update] = React.useReducer(n=>n+1,0);
  const account = supported ? getMusicAccount(provider,owner) : null;
  React.useEffect(()=>subscribeMusicAccounts(update),[]);
  React.useEffect(()=>{setError('');setQuery('');setExpanded(false);setBusy(false);},[owner,provider]);
  React.useEffect(()=>{if(provider==='youtube'&&configured){let active=true;loadYouTubeIdentity().then(()=>{if(active)setReady(true);}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};}},[provider,configured]);
  const connect = async (refresh=false) => { if(provider==='deezer'||busy||!configured)return;setBusy(true);setError('');try{const next = await connectMusicAccount(provider,owner,refresh);if(selectedUrl&&!next.playlists.some(p=>p.url===selectedUrl))onDisconnect?.();setExpanded(true);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);} };
  const accent = provider==='spotify'?'#1ed760':provider==='youtube'?'#ff5151':provider==='plexamp'?'#e5a00d':'#bc8bff';
  const name = provider==='youtube'?'YouTube / YouTube Music':provider==='spotify'?'Spotify':provider==='plexamp'?'Plexamp / Plex':'Deezer';
  const button:React.CSSProperties={minHeight:36,borderRadius:10,border:`1px solid ${theme.borderSoft}`,background:'rgba(255,255,255,.035)',color:theme.text,fontWeight:800,padding:'6px 10px',cursor:'pointer'};
  return <div style={{display:'grid',gap:7,padding:10,border:`1px solid ${theme.borderSoft}`,borderRadius:13,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider={provider}/><div style={{flex:1,minWidth:0}}><b style={{color:accent}}>{name}</b><div style={{fontSize:12,color:theme.textSoft,overflowWrap:'anywhere'}}>{account?account.name:!configured?L('Connexion à activer','Connection needs setup','Conexión por configurar'):L('Compte non connecté','Account not connected','Cuenta no conectada')}</div></div>{account&&<span style={{color:accent,fontSize:12}}>●</span>}</div>
    {!account&&<button type="button" disabled={!configured||!ready||busy} onClick={()=>void connect()} style={{...button,color:accent,opacity:!configured ? 0.5 : 1}}>{busy?L('Connexion…','Connecting…','Conectando…'):L('CONNECTER MON COMPTE','CONNECT MY ACCOUNT','CONECTAR MI CUENTA')}</button>}
    {!configured&&<small style={{color:theme.textSoft}}>{provider==='deezer'?L('Accès officiel Deezer requis pour connecter les comptes.','Official Deezer access is required.','Se requiere acceso oficial de Deezer.'):L('Service à activer par l’administrateur MSS. Aucun lien de playlist nécessaire.','MSS administrator must enable this service. No playlist link required.','El administrador de MSS debe activar el servicio. No se requiere enlace.')}</small>}
    {account&&<><button type="button" style={{...button,color:accent}} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{L('MES PLAYLISTS','MY PLAYLISTS','MIS LISTAS')} ({account.playlists.length}) {expanded?'▴':'▾'}</button><div style={{display:'flex',flexWrap:'wrap',gap:6}}><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(true)}>{busy?'…':L('Actualiser','Refresh','Actualizar')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>void connect(false)}>{L('Changer de compte','Switch account','Cambiar cuenta')}</button><button type="button" style={{...button,flex:1}} disabled={busy} onClick={()=>{if(supported)disconnectMusicAccount(provider,owner);setExpanded(false);setError('');onDisconnect?.();}}>{L('Déconnecter','Disconnect','Desconectar')}</button></div>
      {expanded&&<><input aria-label={L('Rechercher une playlist','Find a playlist','Buscar lista')} value={query} onChange={e=>setQuery(e.target.value)} placeholder={L('Rechercher une playlist…','Find a playlist…','Buscar lista…')} style={{...button,width:'100%',boxSizing:'border-box',fontWeight:500}}/><div style={{display:'grid',gap:4,maxHeight:240,overflowY:'auto'}}>{account.playlists.filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(p=><button type="button" key={p.id} onClick={()=>onSelect(p.url)} aria-pressed={selectedUrl===p.url} style={{...button,display:'flex',gap:8,alignItems:'center',textAlign:'left',color:selectedUrl===p.url?accent:theme.text}}>{p.image&&/^https:\/\//.test(p.image)&&<img loading="lazy" src={p.image} alt="" style={{width:32,height:32,borderRadius:5,objectFit:'cover'}}/>}<span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{p.name}</span><span>{selectedUrl===p.url?'✓':'▶'}</span></button>)}{!account.playlists.length&&<small>{L('Aucune playlist accessible','No accessible playlists','No hay listas accesibles')}</small>}</div></>}
    </>}
    {account?.warning&&<small role="status">{account.warning}</small>}
    {error&&<small role="alert" style={{color:'#ff8190'}}>{error}</small>}
  </div>;
}
