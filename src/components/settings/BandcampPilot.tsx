import * as React from 'react';
import MusicProviderIcon from './MusicProviderIcon';
import { BANDCAMP_FAN_SETTINGS } from '../../lib/bandcampPilot';
import {getBandcampSession,subscribeBandcampSession,editBandcampDraft,disconnectBandcamp,cancelBandcampRequest,connectBandcampSession,openBandcampPlaylist,backBandcamp,searchBandcamp,pageBandcamp,setBandcampView,refreshBandcampLibrary,openBandcampArtist} from '../../lib/bandcampSession';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import MusicDockIcon from './MusicDockIcon';

// Collection browser: playback is owned by the shared runtime; no persistent password.
export default function BandcampPilot({onPlay,onQueue}:{onPlay?:(index:number)=>void;onQueue?:(index:number|null,next?:boolean)=>void}={}){
  const auth=useAuthOnline();const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const {username,password,accountName,playlists,tracks,selected,busy,error,query,page,artists,albums,artistId,view,artistError,playlistError}=React.useSyncExternalStore(subscribeBandcampSession,getBandcampSession,getBandcampSession);
  const connect=()=>{if(auth.ready&&auth.status!=='checking')void connectBandcampSession();};
  const open=(id:string)=>{if(auth.ready&&auth.status!=='checking')void openBandcampPlaylist(id);};
  const reset=disconnectBandcamp;
  const field:React.CSSProperties={boxSizing:'border-box',width:'100%',minWidth:0,padding:10,borderRadius:10,border:'1px solid #ffffff25',background:'#111923',color:'inherit',fontSize:13};
  const action:React.CSSProperties={...field,cursor:'pointer',fontWeight:800};
  const entries=view==='playlists'?playlists:artistId?albums:artists;
  const filtered=(entries||[]).filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const visibleError=view==='artists'?artistError:playlistError;
  const listLabel=view==='playlists'?L('Mes playlists','My playlists','Mis listas'):artistId?L('Albums','Albums','Álbumes'):L('Ma collection','My collection','Mi colección');
  const items=tracks!==null?tracks.length:filtered.length;const pages=Math.max(1,Math.ceil(items/12));const current=Math.min(page,pages-1);
  return <section className="mss-bandcamp-pilot" data-mss-bandcamp-revision="P16.7" style={{display:'grid',gap:9,padding:12,border:'1px solid #629aa855',borderRadius:14,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:9}}><MusicProviderIcon provider="bandcamp-pilot" size={32}/><div style={{flex:1,minWidth:0}}><strong style={{color:'#9dd9e7'}}>Bandcamp</strong><small style={{display:'block',opacity:.8}}>{L('Bêta · collection et playlists','Beta · collection and playlists','Beta · colección y listas')}</small></div></div>
    {!accountName?<>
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
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:6}}><small style={{color:'#71d8ad'}}>{L('Compte connecté','Account connected','Cuenta conectada')}</small><button type="button" style={{...action,width:'auto'}} onClick={reset}>{L('Déconnecter','Disconnect','Desconectar')}</button></div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:6}}>
        <button type="button" style={{...action,color:view==='artists'?'#9dd9e7':'inherit'}} aria-pressed={view==='artists'} disabled={!!busy} onClick={()=>setBandcampView('artists')}>{L('Collection','Collection','Colección')}{artists!==null?` (${artists.length})`:''}</button>
        <button type="button" style={{...action,color:view==='playlists'?'#9dd9e7':'inherit'}} aria-pressed={view==='playlists'} disabled={!!busy} onClick={()=>setBandcampView('playlists')}>{L('Playlists','Playlists','Listas')}{playlists!==null?` (${playlists.length})`:''}</button>
        <button type="button" style={{...action,width:'auto'}} aria-label={L('Actualiser','Refresh','Actualizar')} title={L('Actualiser','Refresh','Actualizar')} disabled={!!busy} onClick={()=>void refreshBandcampLibrary()}>↻</button>
      </div>
      {(selected||artistId)&&<button type="button" style={action} onClick={backBandcamp}>‹ {selected?listLabel:L('Tous les artistes','All artists','Todos los artistas')} · {selected?entries?.find(p=>p.id===selected)?.name:artists?.find(p=>p.id===artistId)?.name}</button>}
      {!selected&&<input style={field} value={query} onChange={e=>searchBandcamp(e.target.value)} placeholder={L('Rechercher…','Search…','Buscar…')} aria-label={L('Rechercher','Search','Buscar')}/>}
      {!!busy&&<small role="status">{L('Chargement Bandcamp…','Loading Bandcamp…','Cargando Bandcamp…')}</small>}
      {!selected&&filtered.slice(current*12,current*12+12).map(p=><button type="button" key={p.id} style={{...action,display:'flex',gap:8,alignItems:'center',textAlign:'left'}} onClick={()=>void (view==='artists'&&!artistId?openBandcampArtist(p.id):open(p.id))} disabled={!!busy}><MusicDockIcon name="queue" size={19}/><span style={{flex:1,overflowWrap:'anywhere'}}>{p.name}{'artist' in p&&typeof p.artist==='string'&&p.artist?<small style={{display:'block',opacity:.75}}>{p.artist}</small>:null}</span><small>{'albumCount' in p&&typeof p.albumCount==='number'?p.albumCount:'trackCount' in p&&typeof p.trackCount==='number'?p.trackCount:''}</small><span>›</span></button>)}
      {tracks?.length&&onPlay?<button type="button" style={action} onClick={()=>onPlay(0)} disabled={!!busy}>▶ {L('Lire tous les titres','Play all tracks','Reproducir todas')}</button>:null}
      {tracks?.length&&onQueue?<button type="button" style={action} disabled={!!busy} onClick={()=>onQueue(null)}>＋ {L('Ajouter tous les titres à la file','Add all tracks to queue','Añadir todas a la cola')}</button>:null}
      {tracks?.slice(current*12,current*12+12).map((t,i)=><div key={`${t.id}:${i}`} style={{...field,display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}><span style={{flex:'1 1 100px',minWidth:0,overflowWrap:'anywhere'}}><b>{t.title}</b><small style={{opacity:.75,display:'block'}}>{[t.artist,t.album].filter(Boolean).join(' · ')}</small></span>{onPlay&&<button type="button" style={{...action,width:'auto'}} disabled={!!busy} aria-label={`${L('Lire','Play','Reproducir')} ${t.title}`} onClick={()=>onPlay(current*12+i)}><MusicDockIcon name="play"/></button>}{onQueue&&<button type="button" style={{...action,width:'auto'}} disabled={!!busy} title={L('Ajouter à la file','Add to queue','Añadir a la cola')} aria-label={`${L('Ajouter à la file','Add to queue','Añadir a la cola')} ${t.title}`} onClick={()=>onQueue(current*12+i)}>＋</button>}{onQueue&&<button type="button" style={{...action,width:'auto'}} disabled={!!busy} title={L('Lire ensuite','Play next','Reproducir después')} aria-label={`${L('Lire ensuite','Play next','Reproducir después')} ${t.title}`} onClick={()=>onQueue(current*12+i,true)}>↥</button>}</div>)}
      {!busy&&!selected&&!artistId&&visibleError&&<small role="alert" style={{color:'#ff9d9d'}}>{visibleError}</small>}
      {!busy&&!selected&&!artistId&&entries===null&&!visibleError&&<small>{L('Liste non chargée. Utilise Actualiser.','List not loaded. Use Refresh.','Lista sin cargar. Usa Actualizar.')}</small>}
      {!busy&&!error&&((tracks!==null&&tracks.length===0)||(!selected&&entries!==null&&filtered.length===0))&&<small>{query?L('Aucun résultat pour cette recherche.','No search results.','Sin resultados.'):view==='playlists'&&!selected?L('Aucune playlist renvoyée. Consulte aussi ta collection.','No playlists returned. Check your collection too.','No se devolvieron listas. Consulta tu colección.'):view==='artists'&&!artistId?L('Aucun artiste renvoyé. Vérifie les achats dans ta collection Bandcamp.','No artists returned. Check purchases in your Bandcamp collection.','No se devolvieron artistas. Revisa las compras de tu colección.'):L('Aucun titre ou album renvoyé.','No tracks or albums returned.','No se devolvieron pistas ni álbumes.')}</small>}
      {pages>1&&(!selected||tracks!==null)&&<div style={{display:'flex',alignItems:'center',gap:8}}><button type="button" style={{...action,width:'auto'}} disabled={current===0} onClick={()=>pageBandcamp(current-1)}>‹</button><small>{current+1}/{pages}</small><button type="button" style={{...action,width:'auto'}} disabled={current+1>=pages} onClick={()=>pageBandcamp(current+1)}>›</button></div>}
    </>}
    {busy&&<button type="button" style={action} onClick={cancelBandcampRequest}>{L('Annuler','Cancel','Cancelar')}</button>}
    {error&&<small role="alert" style={{color:'#ff9d9d'}}>{error}</small>}
    <small style={{opacity:.72}}>{onPlay?L('Lecture directe de ta collection Bandcamp (bêta).','Direct playback of your Bandcamp collection (beta).','Reproducción directa de tu colección Bandcamp (beta).'):L('Pour écouter, ouvre Bandcamp dans le centre de contrôle.','To listen, open Bandcamp in the control center.','Para escuchar, abre Bandcamp en el centro de control.')}</small>
  </section>;
}
