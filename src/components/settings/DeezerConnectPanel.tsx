import * as React from 'react';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { parseMusicPlaylist } from '../../lib/externalMusic';
import type { useDesktopDeezerConnect } from '../../hooks/useDesktopDeezerConnect';
import type { useNativeMusicConnect } from '../../hooks/useNativeMusicConnect';
import MusicProviderIcon from './MusicProviderIcon';

type Props = {
  music?: ReturnType<typeof useNativeMusicConnect>;
  desktop?: ReturnType<typeof useDesktopDeezerConnect>;
  onOpenNative?: (playlistId: string) => Promise<boolean>;
  onOpenWeb?: () => void;
};
// Official handoff only. Never authenticate, fetch private playlists or proxy audio.
export default function DeezerConnectPanel({music,desktop,onOpenNative,onOpenWeb}: Props) {
  const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [input,setInput]=React.useState('');
  const [failed,setFailed]=React.useState(false);
  const parsed=parseMusicPlaylist('deezer',input);
  const invalid=!!input.trim()&&!parsed;
  const id=parsed?new URL(parsed.url).pathname.split('/').pop()||'':'';
  const nativeReady=!!(music?.available&&music.enabled&&music.permission&&onOpenNative);
  const nativeTrack=music?.track?.source==='Deezer'?music.track:null;
  const desktopStatus=desktop?.status;
  const desktopTrack=desktop?.track;
  const button:React.CSSProperties={padding:'9px 10px',border:'1px solid #ffffff30',borderRadius:9,color:'inherit',background:'transparent',fontSize:12,textAlign:'center',textDecoration:'none',cursor:'pointer'};
  return <section aria-label="Deezer" style={{display:'grid',gap:8,padding:10,border:'1px solid #ffffff25',borderRadius:12}}>
    <div style={{display:'flex',gap:9,alignItems:'center'}}><MusicProviderIcon provider="deezer"/><div style={{flex:1,minWidth:0}}><strong style={{color:'#bb76ff'}}>Deezer</strong><small style={{display:'block',opacity:.8}}>{L('Lecture via Deezer officiel','Playback via official Deezer','Reproducción mediante Deezer oficial')}</small></div></div>
    {nativeTrack&&<div role="status" style={{display:'flex',gap:8,alignItems:'center'}}>{nativeTrack.albumImage&&<img src={nativeTrack.albumImage} alt="" width={40} height={40} style={{borderRadius:6,objectFit:'cover'}}/>}<div style={{minWidth:0,overflowWrap:'anywhere'}}><b>{nativeTrack.title||'Deezer'}</b><small style={{display:'block'}}>{nativeTrack.artist} · {nativeTrack.playing?L('Lecture','Playing','Reproduciendo'):L('Pause','Paused','En pausa')}</small></div></div>}
    <small>{L('Connecte-toi dans Deezer pour retrouver tes playlists privées. La connexion API MSS et la synchronisation de la bibliothèque ne sont pas disponibles actuellement.','Sign in to Deezer to access private playlists. MSS API login and library sync are not currently available.','Inicia sesión en Deezer para acceder a tus listas privadas. El acceso API MSS y la sincronización no están disponibles.')}</small>
    <a style={button} href="https://www.deezer.com/" target="_blank" rel="noopener noreferrer" onClick={onOpenWeb}>{L('Ouvrir Deezer / ma bibliothèque','Open Deezer / my library','Abrir Deezer / mi biblioteca')} ↗</a>
    <label style={{display:'grid',gap:4,fontSize:12}}>{L('Ouvrir une playlist par son lien (facultatif)','Open a playlist by link (optional)','Abrir una lista por enlace (opcional)')}<input type="url" maxLength={500} value={input} onChange={e=>{setInput(e.target.value);setFailed(false);}} placeholder="https://www.deezer.com/playlist/…" aria-invalid={invalid} style={{...button,textAlign:'left',minWidth:0,width:'100%',boxSizing:'border-box'}}/></label>
    {invalid&&<small role="alert">{L('Utilise le lien complet deezer.com/playlist/… (sans lien court).','Use the full deezer.com/playlist/… link (not a shortened link).','Usa el enlace completo deezer.com/playlist/… (no acortado).')}</small>}
    {parsed&&<a style={button} href={parsed.url} target="_blank" rel="noopener noreferrer" onClick={onOpenWeb}>{L('Écouter cette playlist dans Deezer','Listen to this playlist in Deezer','Escuchar esta lista en Deezer')} ↗</a>}
    {music?.available&&<>{nativeReady?<button type="button" style={button} disabled={music.busy||invalid} onClick={async()=>{setFailed(false);if(!await onOpenNative!(id))setFailed(true);}}>{id?L('Ouvrir la playlist dans l’application Android','Open playlist in Android app','Abrir lista en la app Android'):L('Ouvrir l’application Deezer Android','Open Deezer Android app','Abrir la app Deezer Android')}</button>:<small>{L('Active Music Connect et autorise l’accès Android dans le bloc ci-dessus pour afficher le morceau en cours.','Enable Music Connect and grant Android access above to display the current track.','Activa Music Connect y concede acceso Android arriba para mostrar la pista actual.')}</small>}{failed&&<small role="alert">{L('Application Deezer indisponible. Vérifie son installation ou utilise le lien officiel.','Deezer app unavailable. Check installation or use the official link.','App Deezer no disponible. Comprueba la instalación o usa el enlace oficial.')}</small>}</>}
    {desktop?.available&&<div style={{display:'grid',gap:6,borderTop:'1px solid #ffffff25',paddingTop:8}}>
      <strong style={{color:'#bb76ff'}}>MSS Music Connect · PC (bêta)</strong>
      <button type="button" style={button} aria-pressed={desktop.enabled} onClick={()=>desktop.setEnabled(!desktop.enabled)}>{desktop.enabled?L('Désactiver le suivi PC','Disable PC tracking','Desactivar seguimiento PC'):L('Activer le suivi PC','Enable PC tracking','Activar seguimiento PC')}</button>
      <small role="status">{desktopStatus==='ready'?L('Métadonnées reçues','Metadata received','Metadatos recibidos'):desktopStatus==='no-tab'?L('Ouvre Deezer dans ce navigateur.','Open Deezer in this browser.','Abre Deezer en este navegador.'):desktopStatus==='no-track'?L('Lance un titre dans Deezer. Aucune métadonnée disponible.','Play a track in Deezer. No metadata available.','Reproduce una pista en Deezer. Sin metadatos.'):desktopStatus==='connecting'?L('Recherche de l’extension…','Looking for extension…','Buscando extensión…'):desktopStatus==='unavailable'?L('Extension non reliée ou lecteur inaccessible. Relie cet onglet depuis l’extension.','Extension not linked or player unavailable. Link this tab in the extension.','Extensión no vinculada o reproductor inaccesible. Vincula esta pestaña.'):L('Installe l’extension MSS Music Connect PC puis relie cet onglet depuis son icône.','Install the MSS Music Connect PC extension and link this tab using its icon.','Instala la extensión MSS Music Connect PC y vincula esta pestaña desde su icono.')}</small>
      {desktopTrack&&<div style={{display:'flex',gap:8,alignItems:'center'}}>{desktopTrack.albumImage&&<img src={desktopTrack.albumImage} referrerPolicy="no-referrer" alt="" width={40} height={40} style={{borderRadius:6,objectFit:'cover'}}/>}<div style={{minWidth:0,overflowWrap:'anywhere'}}><b>{desktopTrack.title}</b><small style={{display:'block'}}>{desktopTrack.artist} · {desktopTrack.playing===true?L('Lecture','Playing','Reproduciendo'):desktopTrack.playing===false?L('Pause','Paused','En pausa'):L('État non fourni','State unavailable','Estado no disponible')}</small></div></div>}
      <small>{L('Lecture et commandes dans l’onglet Deezer officiel. Après un rechargement complet de MSS, relie à nouveau l’onglet.','Playback and controls stay in the official Deezer tab. Link MSS again after a full reload.','La reproducción y los controles permanecen en Deezer. Vuelve a vincular MSS tras recargar.')}</small>
    </div>}
    <small style={{opacity:.75}}>{L('La lecture reste dans Deezer, selon ton abonnement. Sur PC, le suivi du titre nécessite l’extension Music Connect.','Playback stays in Deezer, subject to your subscription. On PC, track monitoring requires the Music Connect extension.','La reproducción permanece en Deezer según tu suscripción. En PC, el seguimiento requiere la extensión Music Connect.')}</small>
  </section>;
}
