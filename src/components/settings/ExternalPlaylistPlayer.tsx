import React from 'react';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { MUSIC_PROVIDER_NAMES, parseMusicPlaylist, type ExternalMusicProvider } from '../../lib/externalMusic';

type EmbedProvider = Exclude<ExternalMusicProvider, 'plexamp'>;

// Official embed only: no proxy, audio extraction, or attempt to override playback rights.
export default function ExternalPlaylistPlayer({provider,url,name,accent}:{provider:EmbedProvider;url:string;name?:string;accent:string}) {
  const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [attempt,setAttempt]=React.useState(0);
  const [failed,setFailed]=React.useState(false);
  const playerArea=React.useRef<HTMLDivElement>(null);
  const [visible,setVisible]=React.useState(false);
  React.useEffect(()=>{
    const area=playerArea.current;
    if(!area)return;
    if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    // Remove the embed when its viewport is no longer mostly visible. Returning
    // creates a paused official player, never invisible background playback.
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting&&entry.intersectionRatio>=0.5),{threshold:[0,0.5]});
    observer.observe(area);return ()=>observer.disconnect();
  },[]);
  const parsed=parseMusicPlaylist(provider,url);
  if(!parsed?.embed)return null;
  const title=MUSIC_PROVIDER_NAMES[provider];
  const retry=()=>{setFailed(false);setAttempt(n=>n+1);};
  return <div style={{display:'grid',gap:6,minWidth:0,marginTop:8}}>
    <strong style={{overflowWrap:'anywhere',fontSize:13}}>{name||title}</strong>
    <div ref={playerArea} style={{width:'100%',height:provider==='youtube'?220:352,minWidth:provider==='youtube'?200:0}}>{visible?<iframe key={`${parsed.embed}:${attempt}`} title={`${title} · ${name||'Playlist'}`} src={parsed.embed} width="100%" height={provider==='youtube'?220:352} style={{border:0,borderRadius:8,display:'block',minWidth:provider==='youtube'?200:0}} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onError={()=>setFailed(true)}/>:<div style={{height:"100%",display:"grid",placeItems:"center",textAlign:"center",borderRadius:8,background:"rgba(0,0,0,.2)"}}>{L("Affiche le lecteur pour lancer la musique.","Bring the player into view to start music.","Muestra el reproductor para iniciar la música.")}</div>}</div>
    {failed&&<small role="alert">{L('Le lecteur ne répond pas.','The player did not load.','El reproductor no responde.')}</small>}
    <small style={{opacity:.8,fontSize:11}}>{L('Lance la lecture dans le lecteur. Certains titres ou playlists ne sont pas autorisés en lecture intégrée.','Start playback in the player. Some tracks or playlists cannot be played in embeds.','Inicia la reproducción en el reproductor. Algunas listas o pistas no admiten reproducción integrada.')}</small>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,justifyContent:'space-between'}}>
      <button type="button" onClick={retry} style={{background:'transparent',color:'inherit',border:'1px solid currentColor',borderRadius:8,padding:'6px 9px',cursor:'pointer'}}>{L('Recharger le lecteur','Reload player','Recargar reproductor')}</button>
      <a href={parsed.url} target="_blank" rel="noopener noreferrer" style={{color:accent,fontSize:12}}>{L('Ouvrir dans','Open in','Abrir en')} {title} ↗</a>
    </div>
  </div>;
}
