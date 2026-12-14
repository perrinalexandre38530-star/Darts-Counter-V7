import React from 'react';
import MusicProviderIcon from './MusicProviderIcon';
import { BANDCAMP_FAN_SETTINGS } from '../../lib/bandcampPilot';
import {getBandcampSession,subscribeBandcampSession,editBandcampDraft,disconnectBandcamp,cancelBandcampRequest,connectBandcampSession,openBandcampPlaylist,backBandcamp,searchBandcamp,pageBandcamp} from '../../lib/bandcampSession';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import MusicDockIcon from './MusicDockIcon';

// Isolated beta: only discovery, no active audio source and no persistent credentials.
export default function BandcampPilot(){
  const auth=useAuthOnline();const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const {username,password,accountName,playlists,tracks,selected,busy,error,query,page}=React.useSyncExternalStore(subscribeBandcampSession,getBandcampSession,getBandcampSession);
  const connect=()=>{if(auth.ready&&auth.status!=='checking')void connectBandcampSession();};
  const open=(id:string)=>{if(auth.ready&&auth.status!=='checking')void openBandcampPlaylist(id);};
  const reset=disconnectBandcamp;
  const field:React.CSSProperties={boxSizing:'border-box',width:'100%',minWidth:0,padding:10,borderRadius:10,border:'1px solid #ffffff25',background:'#111923',color:'inherit',fontSize:13};
  const action:React.CSSProperties={...field,cursor:'pointer',fontWeight:800};
  const filtered=(playlists||[]).filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const items=tracks!==null?tracks.length:filtered.length;const pages=Math.max(1,Math.ceil(items/12));const current=Math.min(page,pages-1);
  return <section className="mss-bandcamp-pilot" data-mss-bandcamp-revision="P16.3" style={{display:'grid',gap:9,padding:12,border:'1px solid #629aa855',borderRadius:14,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider="bandcamp-pilot" size={32}/><div style={{flex:1,minWidth:0}}><strong style={{color:'#9dd9e7'}}>Bandcamp</strong><small style={{display:'block',opacity:.8}}>{L('Bêta · test de connexion et playlists','Beta · connection and playlist test','Beta · prueba de conexión y listas')}</small></div></div>
    {playlists===null?<>
      <small>{L('Utilise les identifiants Subsonic dédiés générés dans les réglages Bandcamp, pas ton mot de passe principal. Le mot de passe reste en mémoire ; seul l’identifiant est restauré après un rechargement complet.','Use dedicated Subsonic credentials from Bandcamp settings, not your main password. The password stays in memory; only the username is restored after a full reload.','Usa las credenciales Subsonic específicas de Bandcamp, no tu contraseña principal. La contraseña queda en memoria; tras recargar solo se restaura el usuario.')}</small>
      <small style={{opacity:.85}}>{L('Le test passe par le relais MSS en lecture seule : ton identifiant et un jeton Subsonic dérivé avec un sel aléatoire sont transmis à Bandcamp, jamais ton mot de passe en clair.','The test uses the read-only MSS relay: your username and a salted Subsonic token are sent to Bandcamp, never your plaintext password.','La prueba usa el puente MSS de solo lectura: se envían a Bandcamp tu usuario y un token Subsonic con sal aleatoria, nunca tu contraseña en claro.')}</small>
      <a href={BANDCAMP_FAN_SETTINGS} target="_blank" rel="noopener noreferrer" style={{color:'#9dd9e7',fontSize:12}}>{L('Ouvrir les réglages Bandcamp ↗','Open Bandcamp settings ↗','Abrir ajustes de Bandcamp ↗')}</a>
      <form autoComplete="off" style={{display:'grid',gap:6}} onSubmit={e=>{e.preventDefault();void connect();}}>
        <input style={field} autoComplete="off" maxLength={256} aria-label="Subsonic username" placeholder={L('Identifiant Subsonic','Subsonic username','Usuario Subsonic')} value={username} onChange={e=>editBandcampDraft('username',e.target.value)} disabled={!!busy}/>
        <input type="password" style={field} autoComplete="off" maxLength={512} aria-label="Subsonic password" placeholder={L('Mot de passe Subsonic','Subsonic password','Contraseña Subsonic')} value={password} onChange={e=>editBandcampDraft('password',e.target.value)} disabled={!!busy}/>
        <button type="submit" style={{...action,color:'#9dd9e7'}} disabled={!auth.ready||!!busy||!username.trim()||!password}>{busy?L('Connexion et récupération…','Connecting and retrieving…','Conectando y recuperando…'):L('Tester la connexion','Test connection','Probar conexión')}</button>
        {!busy&&(username||password)&&<button type="button" style={action} onClick={reset}>{L('Effacer la saisie','Clear entries','Borrar datos')}</button>}
      </form>
    </>:<>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:6}}><small style={{color:'#71d8ad'}}>{L('Compte connecté','Account connected','Cuenta conectada')} · {accountName}</small><button type="button" style={{...action,width:'auto'}} onClick={reset}>{L('Déconnecter','Disconnect','Desconectar')}</button></div>
      {selected?<button type="button" style={action} onClick={backBandcamp}>‹ {L('Mes playlists','My playlists','Mis listas')} · {playlists.find(p=>p.id===selected)?.name}</button>:<input style={field} value={query} onChange={e=>searchBandcamp(e.target.value)} placeholder={L('Rechercher une playlist…','Find a playlist…','Buscar lista…')} aria-label={L('Rechercher une playlist','Find a playlist','Buscar lista')}/>}
      {busy==='tracks'&&<small role="status">{L('Chargement des titres…','Loading tracks…','Cargando pistas…')}</small>}
      {!selected&&filtered.slice(current*12,current*12+12).map(p=><button type="button" key={p.id} style={{...action,display:'flex',gap:8,alignItems:'center',textAlign:'left'}} onClick={()=>void open(p.id)} disabled={!!busy}><MusicDockIcon name="queue" size={19}/><span style={{flex:1,overflowWrap:'anywhere'}}>{p.name}</span><small>{p.trackCount??''}</small><span>›</span></button>)}
      {tracks?.slice(current*12,current*12+12).map((t,i)=><div key={`${t.id}:${i}`} style={{...field,display:'grid',gap:3}}><b>{t.title}</b><small style={{opacity:.75}}>{[t.artist,t.album].filter(Boolean).join(' · ')}</small></div>)}
      {!busy&&((tracks!==null&&tracks.length===0)||(!selected&&filtered.length===0))&&<small>{L('Aucun élément','No items','Sin elementos')}</small>}
      {pages>1&&(!selected||tracks!==null)&&<div style={{display:'flex',alignItems:'center',gap:8}}><button type="button" style={{...action,width:'auto'}} disabled={current===0} onClick={()=>pageBandcamp(current-1)}>‹</button><small>{current+1}/{pages}</small><button type="button" style={{...action,width:'auto'}} disabled={current+1>=pages} onClick={()=>pageBandcamp(current+1)}>›</button></div>}
    </>}
    {busy&&<button type="button" style={action} onClick={cancelBandcampRequest}>{L('Annuler','Cancel','Cancelar')}</button>}
    {error&&<small role="alert" style={{color:'#ff9d9d'}}>{error}</small>}
    <small style={{opacity:.72}}>{L('Lecture audio non activée dans cette bêta MSS. Aucun changement sur tes autres comptes.','Audio playback is not enabled in this MSS beta. Your other accounts are unchanged.','La reproducción de audio no está activada en esta beta MSS. Tus otras cuentas no cambian.')}</small>
  </section>;
}
