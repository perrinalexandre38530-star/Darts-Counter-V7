import React from 'react';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { parseMusicPlaylist } from '../../lib/externalMusic';
import type { useNativeMusicConnect } from '../../hooks/useNativeMusicConnect';
import MusicProviderIcon from './MusicProviderIcon';

type Props = {
  music?: ReturnType<typeof useNativeMusicConnect>;
  onOpenNative?: (playlistId: string) => Promise<boolean>;
  onOpenWeb?: () => void;
};
// Official handoff only. Never authenticate, fetch private playlists or proxy audio.
export default function DeezerConnectPanel({music,onOpenNative,onOpenWeb}: Props) {
  const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [input,setInput]=React.useState('');
  const [failed,setFailed]=React.useState(false);
  const parsed=parseMusicPlaylist('deezer',input);
  const invalid=!!input.trim()&&!parsed;
  const id=parsed?new URL(parsed.url).pathname.split('/').pop()||'':'';
  const nativeReady=!!(music?.available&&music.enabled&&music.permission&&onOpenNative);
  const nativeTrack=music?.track?.source==='Deezer'?music.track:null;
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
    <small style={{opacity:.75}}>{L('La lecture reste dans Deezer, selon ton abonnement. Sur PC, MSS ne peut pas suivre automatiquement le titre de l’autre onglet.','Playback stays in Deezer, subject to your subscription. On PC, MSS cannot automatically track songs in another tab.','La reproducción permanece en Deezer según tu suscripción. En PC, MSS no puede seguir automáticamente las pistas de otra pestaña.')}</small>
  </section>;
}
