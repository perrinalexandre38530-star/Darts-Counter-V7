import * as React from "react";
import {musicConnectBrowser,musicConnectStoreUrl,isMusicConnectDev,beginMusicConnectInstall} from "../../lib/musicConnectInstall";
import DesktopDownload from "./DesktopDownload";
import {getRuntimePlatform} from "../../lib/nativePlatform";
import type {UniversalMusicAction} from "../../lib/universalMusic";
import {readDesktopRuntime,type DesktopRuntimeInfo} from "../../lib/desktopRuntime";
import type {useUniversalMusicConnect} from "../../hooks/useUniversalMusicConnect";
type Props={music:ReturnType<typeof useUniversalMusicConnect>;L:(fr:string,en:string,es:string)=>string;onOpenYouTube:()=>void;nativeYoutubeMode:boolean;setNativeYoutubeMode:(value:boolean)=>void};
export default function NativeMusicConnectPanel({music,L,onOpenYouTube,nativeYoutubeMode,setNativeYoutubeMode}:Props){
  const [desktop,setDesktop]=React.useState<DesktopRuntimeInfo|null>(null);
  React.useEffect(()=>{
    if(music.available&&music.platform!=="windows")return;
    let alive=true;
    void readDesktopRuntime().then(info=>{if(alive)setDesktop(info);});
    return()=>{alive=false;};
  },[music.available,music.platform]);
  const androidDevice=getRuntimePlatform()==="android"||(typeof navigator!=="undefined"&&/Android/i.test(navigator.userAgent));
  const iosDevice=getRuntimePlatform()==="ios"||(typeof navigator!=="undefined"&&/iPhone|iPad|iPod/i.test(navigator.userAgent));
  const windowsDevice=typeof navigator!=="undefined"&&/Windows/i.test(navigator.userAgent);
  const browserKind=musicConnectBrowser(typeof navigator!=="undefined"?navigator.userAgent:"");
  const storeUrl=musicConnectStoreUrl(browserKind);
  const devPreview=typeof window!=="undefined"&&isMusicConnectDev(window.location.href);
  const switchStyle:React.CSSProperties={minWidth:68,minHeight:38,borderRadius:24,border:"1px solid currentColor",fontWeight:800,letterSpacing:1,background:music.enabled?"#164a39":"#ffffff08",color:music.enabled?"#75e4ad":"inherit",cursor:music.busy?"wait":"pointer"};
  if(!music.available)return <section aria-label="MSS Music Connect" style={{display:"grid",gap:7,padding:10,border:"1px solid #ffffff25",borderRadius:12}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><div><strong>{L("Détection automatique","Automatic detection","Detección automática")}</strong><small style={{display:"block",opacity:.75}}>{L("Musique de cet appareil","Music on this device","Música de este dispositivo")}</small></div><button type="button" role="switch" aria-label={L("Détection automatique","Automatic detection","Detección automática")} aria-checked={false} disabled style={{...switchStyle,opacity:.5,cursor:"not-allowed"}}>OFF</button></div>
    <small role="status">{androidDevice?L("Ouvre l’application Android MSS pour activer la détection.","Open the MSS Android app to enable detection.","Abre la aplicación Android MSS para activar la detección."):iosDevice?L("Détection système non disponible sur iOS.","System detection is unavailable on iOS.","Detección del sistema no disponible en iOS."):storeUrl?L("Installation unique. Confirme dans ton navigateur, puis reviens ici.","One-time installation. Confirm in your browser, then return here.","Instalación única. Confirma en tu navegador y vuelve aquí."):L("Module PC non détecté. Installation grand public en attente de publication.","PC module not detected. Public installation pending publication.","Módulo PC no detectado. Instalación pública pendiente de publicación.")}</small>
    {!androidDevice&&!iosDevice&&<>
      {storeUrl&&<a href={storeUrl} target="_blank" rel="noopener noreferrer" onClick={beginMusicConnectInstall} style={{display:"block",textAlign:"center",padding:"10px 12px",borderRadius:9,border:"1px solid currentColor",color:"#75e4ad",fontWeight:800,textDecoration:"none"}}>{L("INSTALLER ET ACTIVER MUSIC CONNECT","INSTALL AND ENABLE MUSIC CONNECT","INSTALAR Y ACTIVAR MUSIC CONNECT")} ↗</a>}
      {devPreview&&<small>{L("DEV : ouvre l’aperçu dans un onglet séparé, puis relie-le une fois depuis l’icône Music Connect du navigateur.","DEV: open the preview in a separate tab and link it once from the browser Music Connect icon.","DEV: abre la vista previa en otra pestaña y enlázala una vez desde el icono Music Connect.")}</small>}
      <details style={{fontSize:12,opacity:.85}}><summary style={{cursor:"pointer"}}>{L("Autres solutions / test DEV","Other options / DEV test","Otras opciones / prueba DEV")}</summary><div style={{display:"grid",gap:7,paddingTop:6}}>
      <a href="/music-connect/mss-music-connect-pc.zip" download style={{display:"block",textAlign:"center",padding:"8px 10px",borderRadius:9,border:"1px solid currentColor",color:"inherit",fontSize:12,textDecoration:"none"}}>{L("Télécharger le module pilote (DEV)","Download pilot module (DEV)","Descargar módulo piloto (DEV)")}</a>
      <small>{L("Le module pilote nécessite une installation développeur. La détection des logiciels hors navigateur nécessite MSS Windows.","The pilot requires developer installation. Detection outside the browser requires MSS Windows.","El piloto requiere instalación de desarrollador. La detección fuera del navegador requiere MSS Windows.")}</small>
      {(windowsDevice||desktop)&&<DesktopDownload L={L}/>}
      </div></details>
    </>}
  </section>;
  const windows=music.platform==="windows";
  const android=music.platform==="android";
  const browser=music.platform==="browser";
  const btn:React.CSSProperties={padding:"8px 10px",borderRadius:9,border:"1px solid currentColor",background:"transparent",color:"inherit",cursor:"pointer",fontSize:12};
  const controls:{action:UniversalMusicAction;icon:string;label:string}[]=[
    {action:"previous",icon:"⏮",label:L("Précédent","Previous","Anterior")},
    {action:music.track?.playing?"pause":"play",icon:music.track?.playing?"⏸":"▶",label:music.track?.playing?L("Pause","Pause","Pausa"):L("Lecture","Play","Reproducir")},
    {action:"next",icon:"⏭",label:L("Suivant","Next","Siguiente")},
    {action:"stop",icon:"■",label:L("Arrêter","Stop","Detener")},
  ];
  return <section aria-label="MSS Music Connect" style={{display:"grid",gap:7,padding:10,border:"1px solid #ffffff25",borderRadius:12}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
      <div><strong>{L("Détection automatique","Automatic detection","Detección automática")}</strong><small style={{display:"block",opacity:.75}}>{L("Musique de cet appareil","Music on this device","Música de este dispositivo")}</small></div>
      <button type="button" role="switch" aria-checked={music.enabled} aria-label={L("Détection automatique","Automatic detection","Detección automática")} disabled={music.busy} style={switchStyle} onClick={()=>void music.enable(!music.enabled)}>{music.enabled?"ON":"OFF"}</button>
    </div>
    {browser&&<small style={{opacity:.75}}>{L("Extension PC · onglets musicaux autorisés","PC extension · authorized music tabs","Extensión PC · pestañas musicales autorizadas")}</small>}
    {music.enabled&&<small role="status">{music.unavailable?L("Détection temporairement indisponible","Detection temporarily unavailable","Detección temporalmente no disponible"):!music.permission?L("Autorisation nécessaire","Permission required","Permiso necesario"):music.track?.playing?L("Musique détectée","Music detected","Música detectada"):L("En attente de musique","Waiting for music","Esperando música")}</small>}
    {android&&music.enabled&&!music.permission&&<button type="button" disabled={music.busy} style={btn} onClick={()=>void music.permissionSettings()}>{L("Autoriser l’accès Android","Grant Android access","Autorizar acceso Android")}</button>}
    {music.enabled&&music.permission&&music.track?.playing&&<div style={{display:"flex",alignItems:"center",gap:8,minWidth:0}}>{music.track.albumImage&&<img src={music.track.albumImage} width={40} height={40} alt="" style={{borderRadius:7,objectFit:"cover"}}/>}<div style={{minWidth:0}}><strong style={{display:"block",overflowWrap:"anywhere"}}>{music.track.artist||music.track.source}</strong><small style={{display:"block",overflowWrap:"anywhere"}}>{music.track.title||L("Titre non fourni","Title unavailable","Título no disponible")}</small></div></div>}
    <details style={{fontSize:12,opacity:.9}}><summary style={{cursor:"pointer"}}>{L("Options avancées","Advanced options","Opciones avanzadas")}</summary><div style={{display:"grid",gap:7,paddingTop:6}}>
    {music.enabled&&<button type="button" disabled={music.busy} style={btn} onClick={()=>void music.refresh()}>{L("Actualiser","Refresh","Actualizar")}</button>}
    {!music.enabled?<small>{browser?L("Lecture locale des métadonnées des onglets compatibles, sans analyse sonore.","Local metadata from compatible tabs, no audio analysis.","Metadatos locales de pestañas compatibles, sin análisis de audio."):windows?L("Autorise la lecture locale des métadonnées des sessions Windows. Aucun enregistrement ni historique. L’accès est désactivé à chaque fermeture de MSS Desktop.","Allow local reading of Windows media-session metadata. No recording or history. Access resets when MSS Desktop closes.","Permite leer localmente los metadatos de sesiones Windows. Sin grabación ni historial. El acceso se desactiva al cerrar MSS Desktop."):L("Affiche le morceau joué par ton application musicale sans vidéo dans MSS. Android demande l’accès aux notifications ; MSS ne lit que les métadonnées des sessions multimédias compatibles. Aucun historique ni envoi au serveur.","Show music from your music app without video. Android requires notification access; MSS reads only compatible media-session metadata. No history or server upload.","Muestra la música de tu app sin vídeo. Android requiere acceso a notificaciones; MSS solo lee metadatos de sesiones multimedia compatibles. Sin historial ni envío al servidor.")}</small>:<>
      {music.unavailable?<small role="status">{L("Lecture des sessions temporairement indisponible. Nouvelle tentative automatique…","Media sessions temporarily unavailable. Retrying automatically…","Sesiones multimedia temporalmente no disponibles. Reintento automático…")}</small>:!music.permission?<small>{windows?L("Session Windows indisponible. Vérifie que ton lecteur publie les informations multimédias, puis réessaie.","Windows session unavailable. Check your player publishes media metadata, then retry.","Sesión Windows no disponible. Comprueba los metadatos del reproductor y vuelve a intentar."):L("Autorise MSS Music Connect dans les réglages Android, puis reviens ici.","Allow MSS Music Connect in Android settings, then return.","Autoriza MSS Music Connect en ajustes Android y vuelve.")}</small>:<>
        <small>{music.unavailable?L("Session multimédia indisponible","Media session unavailable","Sesión multimedia no disponible"):music.track?music.track.source+" · "+(music.track.playing?L("Lecture","Playing","Reproduciendo"):L("Pause","Paused","En pausa"))+" · "+(music.track.title||L("Titre non fourni","Title unavailable","Título no disponible")):L("Aucun lecteur détecté. Lance une musique dans ton application habituelle.","No player detected. Start music in your usual app.","No se detecta reproductor. Inicia música en tu app habitual.")}</small>
        {((music.sources?.length??0)>1||music.preferredSourceId)&&<label style={{display:"grid",gap:4,fontSize:12}}>
          {L("Lecteur préféré","Preferred player","Reproductor preferido")}
          <select aria-label={L("Lecteur préféré","Preferred player","Reproductor preferido")} value={music.preferredSourceId} disabled={music.busy} onChange={e=>music.preferSource(e.target.value)} style={{width:"100%",minWidth:0,padding:6,borderRadius:8,background:"#151b23",color:"#fff"}}>
            <option value="">{L("Automatique — lecture active","Automatic — active playback","Automático — reproducción activa")}</option>
            {music.preferredSourceId&&!music.sources?.some(s=>s.id===music.preferredSourceId)&&<option value={music.preferredSourceId}>{L("Lecteur préféré indisponible","Preferred player unavailable","Reproductor preferido no disponible")}</option>}
            {music.sources?.map(s=><option key={s.id} value={s.id}>{s.name} · {s.playing?L("Lecture","Playing","Reproduciendo"):L("Pause","Paused","En pausa")}</option>)}
          </select>
          <small>{L("Priorité au lecteur réellement actif. Ton choix départage les lecteurs de même priorité, sinon MSS conserve le lecteur actuel.","Active playback has priority. Your choice breaks ties; otherwise MSS keeps the current player.","La reproducción activa tiene prioridad. Tu elección resuelve empates; si no, MSS conserva el reproductor actual.")}</small>
        </label>}
        {music.track&&<div style={{display:"flex",alignItems:"center",gap:9,minWidth:0,padding:7,borderRadius:9,background:"#ffffff09"}}>
          {music.track.albumImage&&<img src={music.track.albumImage} width={44} height={44} alt="" style={{objectFit:"cover",borderRadius:7}}/>}
          <div style={{minWidth:0,flex:1}}><strong style={{display:"block",overflowWrap:"anywhere"}}>{music.track.title||L("Titre non fourni","Title unavailable","Título no disponible")}</strong><small style={{display:"block",overflowWrap:"anywhere"}}>{[music.track.artist,music.track.album].filter(Boolean).join(" · ")}</small>
          {music.track.duration!==undefined&&music.track.position!==undefined&&<><progress max={music.track.duration} value={music.track.position} style={{width:"100%"}}/><small>{Math.floor(music.track.position/60)}:{String(Math.floor(music.track.position%60)).padStart(2,"0")} / {Math.floor(music.track.duration/60)}:{String(Math.floor(music.track.duration%60)).padStart(2,"0")}</small></>}</div>
        </div>}
        {!browser&&music.track&&<div style={{display:"grid",gap:4}}>
          <div role="group" aria-label={L("Commandes du lecteur externe","External player controls","Controles del reproductor externo")} style={{display:"flex",justifyContent:"center",gap:8,flexWrap:"wrap"}}>
            {controls.map(c=>{const disabled=music.busy||!music.track?.sourceId||!music.track?.actions?.includes(c.action);return <button key={c.action} type="button" title={c.label} aria-label={c.label} disabled={disabled} onClick={()=>void music.command(c.action)} style={{...btn,minWidth:42,minHeight:38,fontSize:19,opacity:disabled ? .35 : 1,cursor:disabled?"not-allowed":"pointer"}}>{c.icon}</button>;})}
          </div>
          {!music.track.actions?.length&&<small>{L("Commandes indisponibles pour cette session (lecteur non compatible, sessions multiples ou version native ancienne).","Controls unavailable for this session (unsupported player, multiple sessions or older native version).","Controles no disponibles (reproductor incompatible, varias sesiones o versión nativa antigua).")}</small>}
        </div>}
        <small>{browser?L("Lance YouTube, Deezer, Spotify ou un autre site musical compatible dans le même navigateur.","Play YouTube, Deezer, Spotify or another compatible music site in this browser.","Reproduce YouTube, Deezer, Spotify u otro sitio compatible en este navegador."):L("Lance Deezer, Spotify, VLC ou tout autre lecteur compatible. La connexion directe de certaines plateformes peut rester en attente.","Start Deezer, Spotify, VLC or another compatible player. Direct integration for some services may still be pending.","Inicia Deezer, Spotify, VLC u otro reproductor compatible. La conexión directa de algunos servicios puede estar pendiente.")}</small>
        {android&&<><label style={{display:"flex",alignItems:"center",gap:8,fontSize:12}}><input type="checkbox" checked={nativeYoutubeMode} onChange={e=>setNativeYoutubeMode(e.target.checked)}/>{L("Ouvrir les playlists YouTube dans l’application officielle","Open YouTube playlists in the official app","Abrir listas de YouTube en la app oficial")}</label>
        <button type="button" disabled={music.busy} style={btn} onClick={onOpenYouTube}>{L("Ouvrir YouTube Music","Open YouTube Music","Abrir YouTube Music")} ↗</button>
        <small>{L("La lecture en arrière-plan dépend de ton application et de ton abonnement. Volume via Android.","Background playback depends on your app and subscription. Use Android volume.","La reproducción en segundo plano depende de tu app y suscripción. Volumen en Android.")}</small></>}
      </>}
      {android&&<button type="button" disabled={music.busy} style={btn} onClick={()=>void music.permissionSettings()}>{music.permission?L("Gérer l’autorisation Android","Manage Android permission","Gestionar permiso Android"):L("Autoriser l’accès Android","Grant Android access","Autorizar acceso Android")}</button>}
    </>}
    {android&&!music.enabled&&music.permission&&<button type="button" disabled={music.busy} style={btn} onClick={()=>void music.permissionSettings()}>{L("Révoquer l’accès dans Android","Revoke access in Android","Revocar acceso en Android")}</button>}
    {windows&&desktop?.version&&<DesktopDownload L={L} currentVersion={desktop.version}/>}
    {windows&&<details style={{fontSize:12,opacity:.85}}>
      <summary style={{cursor:"pointer"}}>{L("Diagnostic Windows","Windows diagnostics","Diagnóstico Windows")}</summary>
      <div style={{display:"grid",gap:4,paddingTop:6}}>
        <small>MSS Desktop {desktop?.version||"—"} · {L("Passerelle détectée","Bridge detected","Puente detectado")}</small>
        <small>{L("Détection","Detection","Detección")} : {music.enabled?L("Activée","Enabled","Activada"):L("Désactivée","Disabled","Desactivada")}</small>
        <small>{L("État du service","Service status","Estado del servicio")} : {music.unavailable?L("Indisponible","Unavailable","No disponible"):!music.enabled?L("Inactif","Inactive","Inactivo"):!music.permission?L("En attente de réponse","Awaiting response","Esperando respuesta"):L("Disponible","Available","Disponible")}</small>
        <small>{L("Sessions compatibles","Compatible sessions","Sesiones compatibles")} : {music.enabled&&music.permission&&!music.unavailable?(music.sources?.length??"—"):"—"}</small>
        <small>{L("Titre fourni par Windows","Title supplied by Windows","Título proporcionado por Windows")} : {music.track?.title?L("Oui","Yes","Sí"):L("Non","No","No")}</small>
        <small>{L("Pour tester : lance un morceau dans Chrome, puis vérifie que les commandes multimédias de Windows reconnaissent ce morceau. Reviens ensuite dans MSS Desktop avec la détection activée.","To test: play a track in Chrome and check that Windows media controls recognize it. Then return to MSS Desktop with detection enabled.","Para probar: reproduce una canción en Chrome y comprueba que los controles multimedia de Windows la reconocen. Vuelve a MSS Desktop con la detección activada.")}</small>
      </div>
    </details>}
    </div></details>
    {music.error&&<small role="alert" style={{color:"#ff9a9a"}}>{music.error==="command"?L("Commande non confirmée. Vérifie le lecteur et réessaie si nécessaire.","Command not confirmed. Check the player before retrying.","Comando no confirmado. Comprueba el reproductor antes de reintentar."):windows?L("Action Windows indisponible. Réessaie.","Windows action unavailable. Try again.","Acción Windows no disponible. Reintenta."):music.error==="youtube"?L("Vérifie que YouTube Music est installé.","Check that YouTube Music is installed.","Comprueba que YouTube Music esté instalado."):L("Action Android indisponible.","Android action unavailable.","Acción Android no disponible.")}</small>}
  </section>;
}
