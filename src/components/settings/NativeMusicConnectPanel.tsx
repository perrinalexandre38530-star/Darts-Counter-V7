import React from "react";
import type {useNativeMusicConnect} from "../../hooks/useNativeMusicConnect";
type Props={music:ReturnType<typeof useNativeMusicConnect>;L:(fr:string,en:string,es:string)=>string;onOpenYouTube:()=>void;nativeYoutubeMode:boolean;setNativeYoutubeMode:(value:boolean)=>void};
export default function NativeMusicConnectPanel({music,L,onOpenYouTube,nativeYoutubeMode,setNativeYoutubeMode}:Props){
  if(!music.available)return null;
  const btn:React.CSSProperties={padding:"8px 10px",borderRadius:9,border:"1px solid currentColor",background:"transparent",color:"inherit",cursor:"pointer",fontSize:12};
  return <section aria-label="MSS Music Connect" style={{display:"grid",gap:7,padding:9,border:"1px solid #ffffff25",borderRadius:12}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:6}}>
      <strong style={{fontSize:13}}>MSS MUSIC CONNECT · ANDROID</strong>
      <button type="button" aria-pressed={music.enabled} disabled={music.busy} style={btn} onClick={()=>void music.enable(!music.enabled)}>{music.enabled?L("Désactiver","Disable","Desactivar"):L("Activer","Enable","Activar")}</button>
    </div>
    {!music.enabled?<small>{L("Affiche le morceau joué par ton application musicale sans vidéo dans MSS. Android demande l’accès aux notifications ; MSS ne lit que les métadonnées des sessions musicales reconnues. Aucun historique ni envoi au serveur.","Show music from your music app without video. Android requires notification access; MSS reads only recognized media-session metadata. No history or server upload.","Muestra la música de tu app sin vídeo. Android requiere acceso a notificaciones; MSS solo lee metadatos de sesiones musicales reconocidas. Sin historial ni envío al servidor.")}</small>:<>
      {!music.permission?<small>{L("Autorise MSS Music Connect dans les réglages Android, puis reviens ici.","Allow MSS Music Connect in Android settings, then return.","Autoriza MSS Music Connect en ajustes Android y vuelve.")}</small>:<>
        <small>{music.unavailable?L("Session multimédia indisponible","Media session unavailable","Sesión multimedia no disponible"):music.track?music.track.source+" · "+(music.track.playing?L("Lecture","Playing","Reproduciendo"):L("Pause","Paused","En pausa"))+" · "+(music.track.title||L("Titre non fourni","Title unavailable","Título no disponible")):L("Aucun lecteur détecté. Lance une musique dans ton application habituelle.","No player detected. Start music in your usual app.","No se detecta reproductor. Inicia música en tu app habitual.")}</small>
        <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12}}><input type="checkbox" checked={nativeYoutubeMode} onChange={e=>setNativeYoutubeMode(e.target.checked)}/>{L("Ouvrir les playlists YouTube dans l’application officielle","Open YouTube playlists in the official app","Abrir listas de YouTube en la app oficial")}</label>
        <button type="button" disabled={music.busy} style={btn} onClick={onOpenYouTube}>{L("Ouvrir YouTube Music","Open YouTube Music","Abrir YouTube Music")} ↗</button>
        <small>{L("La lecture en arrière-plan dépend de ton application et de ton abonnement. Volume via Android.","Background playback depends on your app and subscription. Use Android volume.","La reproducción en segundo plano depende de tu app y suscripción. Volumen en Android.")}</small>
      </>}
      <button type="button" disabled={music.busy} style={btn} onClick={()=>void music.permissionSettings()}>{music.permission?L("Gérer l’autorisation Android","Manage Android permission","Gestionar permiso Android"):L("Autoriser l’accès Android","Grant Android access","Autorizar acceso Android")}</button>
    </>}
    {!music.enabled&&music.permission&&<button type="button" disabled={music.busy} style={btn} onClick={()=>void music.permissionSettings()}>{L("Révoquer l’accès dans Android","Revoke access in Android","Revocar acceso en Android")}</button>}
    {music.error&&<small role="alert" style={{color:"#ff9a9a"}}>{music.error==="youtube"?L("Vérifie que YouTube Music est installé.","Check that YouTube Music is installed.","Comprueba que YouTube Music esté instalado."):L("Action Android indisponible.","Android action unavailable.","Acción Android no disponible.")}</small>}
  </section>;
}
