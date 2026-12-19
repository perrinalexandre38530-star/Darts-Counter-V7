import MusicDockIcon from "./MusicDockIcon";
import * as React from 'react';
import { getMusicAccount, getPlexPlayback, subscribeMusicAccounts } from '../../lib/musicAccountPlaylists';
import { plexTrackBlob, plexArtworkBlob, plexAudioMime, type PlexSource, type PlexTrack } from '../../lib/plexMusic';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';

function usePlexArtwork(source:PlexSource|undefined,key:string|undefined){
  const [image,setImage]=React.useState('');
  React.useEffect(()=>{setImage('');if(!source||!key)return;const controller=new AbortController();let objectUrl='';
    void plexArtworkBlob(source,key,controller.signal).then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setImage(objectUrl);}}).catch(()=>{});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[source,key]);return image;
}
function QueueArtwork({source,track}:{source:PlexSource;track:PlexTrack}){const art=usePlexArtwork(source,track.albumArt);return <span style={{width:34,height:34,borderRadius:6,background:'#3c3327',flexShrink:0,display:'grid',placeItems:'center',color:'#e5a00d'}}>{art?<img alt="" src={art} style={{width:34,height:34,objectFit:'cover',borderRadius:6}}/>:'♫'}</span>;}
const time=(s:number)=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const control:React.CSSProperties={background:'transparent',color:'inherit',border:'1px solid #ffffff24',borderRadius:12,minWidth:42,minHeight:38,cursor:'pointer',fontSize:18};
// The component remains mounted when the panel is minimized. Only explicit stop,
// source/account change or leaving the allowed playback zone destroys playback.
export default function PlexMusicPlayer({owner,url,volume,minimized=false,paused=false,onTrack,onTrackDetails,onPlaybackStart}:{owner:string|null;url:string;volume:number;minimized?:boolean;paused?:boolean;onTrack?:(title:string)=>void;onTrackDetails?:(details:{artist:string;title:string;artistImage?:string;albumImage?:string})=>void;onPlaybackStart?:()=>void}) {
  const {lang}=useLang();const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [,update]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>subscribeMusicAccounts(update),[]);
  const account=getMusicAccount('plexamp',owner);
  const [queue,setQueue]=React.useState<{source:PlexSource;tracks:PlexTrack[]}|null>(null);
  const [index,setIndex]=React.useState(0),[busy,setBusy]=React.useState(false),[error,setError]=React.useState('');
  const [blobUrl,setBlobUrl]=React.useState(''),[converted,setConverted]=React.useState(false),[attempt,setAttempt]=React.useState(0);
  const [playing,setPlaying]=React.useState(false),[position,setPosition]=React.useState(0),[duration,setDuration]=React.useState(0);
  const [queueOpen,setQueueOpen]=React.useState(false),[queuePage,setQueuePage]=React.useState(0);
  const conversionUsed=React.useRef(false);
  const audio=React.useRef<HTMLAudioElement>(null),autoplay=React.useRef(false),announced=React.useRef(''),resume=React.useRef(false);
  const onTrackRef=React.useRef(onTrack);onTrackRef.current=onTrack;
  const track=queue?.tracks[index];const albumImage=usePlexArtwork(queue?.source,track?.albumArt),artistImage=usePlexArtwork(queue?.source,track?.artistArt);
  React.useEffect(()=>{if(track)onTrackDetails?.({artist:track.artist||'Plexamp',title:track.title||track.name,artistImage:artistImage||undefined,albumImage:albumImage||undefined});},[track,artistImage,albumImage,onTrackDetails]);
  React.useEffect(()=>{
    const controller=new AbortController();setQueue(null);setIndex(0);setBlobUrl('');setError('');setPlaying(false);setConverted(false);setQueuePage(0);autoplay.current=false;resume.current=false;announced.current='';
    if(!account||!account.playlists.some(p=>p.url===url)){setBusy(false);return ()=>controller.abort();}
    setBusy(true);getPlexPlayback(owner,url,controller.signal).then(result=>{if(!controller.signal.aborted){setQueue(result);if(!result.tracks.length)setError('Aucune piste compatible dans cette playlist.');}}).catch(e=>{if(!controller.signal.aborted)setError(String(e.message));}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[account,owner,url]);
  React.useEffect(()=>{
    setBlobUrl('');setPosition(0);setDuration(0);setPlaying(false);if(!queue||!track)return;
    const controller=new AbortController();let objectUrl='';setBusy(true);setError('');
    const mime=plexAudioMime(track);const probe=document.createElement('audio');
    let useConversion=converted||!!(track.metadataKey&&mime&&!probe.canPlayType(mime));
    const load=async()=>{let blob:Blob;
      try{blob=await plexTrackBlob(queue.source,track,controller.signal,useConversion);}catch(e){if(controller.signal.aborted||useConversion||!track.metadataKey)throw e;useConversion=true;blob=await plexTrackBlob(queue.source,track,controller.signal,true);}
      if(!useConversion&&track.metadataKey&&blob.type.startsWith('audio/')&&!probe.canPlayType(blob.type)){useConversion=true;blob=await plexTrackBlob(queue.source,track,controller.signal,true);}
      if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setBlobUrl(objectUrl);conversionUsed.current=useConversion;}
    };
    void load().catch(e=>{if(!controller.signal.aborted)setError(String(e.message));}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[queue,track,converted,attempt]);
  
  React.useEffect(()=>{if(audio.current)audio.current.volume=Math.max(0,Math.min(1,volume));},[volume,blobUrl]);
  const play=()=>{if(!paused)void audio.current?.play().catch(()=>setError(L('Appuie sur lecture pour autoriser le son.','Press play to allow audio.','Pulsa reproducir para permitir el sonido.')));};
  React.useEffect(()=>{if(paused){resume.current=!!audio.current&&!audio.current.paused;if(resume.current)audio.current?.pause();}else if(resume.current){resume.current=false;play();}},[paused]);
  const move=(next:number,force=false)=>{if(queue&&next>=0&&next<queue.tracks.length&&next!==index){autoplay.current=force||!!audio.current&&!audio.current.paused;setConverted(false);setIndex(next);setQueuePage(Math.floor(next/10));}};
  const fallback=()=>{if(track?.metadataKey&&!conversionUsed.current&&!converted){autoplay.current=true;setConverted(true);}else setError(L('Lecture impossible même après conversion. Vérifie le transcodage sur ton serveur Plex.','Playback failed after conversion. Check your Plex server transcoding.','Error tras convertir. Comprueba la transcodificación de Plex.'));};
  if(!account||!account.playlists.some(p=>p.url===url))return <small>{L('Reconnecte ton compte Plex.','Reconnect your Plex account.','Reconecta tu cuenta Plex.')}</small>;
  return <div className="mss-plex-player" style={{display:'grid',gap:10,padding:minimized?8:12,borderRadius:18,background:'linear-gradient(145deg,#322410,#151419 60%,#0b0c10)',color:'#fff',minWidth:0}}>
    <div className="mss-plex-track-info" style={{display:'flex',gap:12,alignItems:'center',minWidth:0}}>
      <div style={{width:minimized?64:112,aspectRatio:'1',flexShrink:0,position:'relative',display:'grid',placeItems:'center',borderRadius:12,background:'#3c3327',overflow:'visible'}}>{albumImage?<img alt="" src={albumImage} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:12}}/>:<span style={{fontSize:32,color:'#e5a00d'}}>♫</span>}{artistImage&&<img alt={track?.artist||''} src={artistImage} style={{position:'absolute',right:-4,bottom:-4,width:minimized?30:40,height:minimized?30:40,borderRadius:'50%',border:'2px solid #171419',objectFit:'cover'}}/>}</div>
      <div className="mss-plex-track-label" style={{minWidth:0,flex:1}}>{minimized?<><div title={track?.artist} style={{fontSize:12,fontWeight:850,color:'#e5a00d'}}>{track?.artist||'Plexamp'}</div><div title={track?.title||track?.name} style={{fontSize:13,fontWeight:900}}>{track?.title||track?.name||'Plex'}</div></>:<><small style={{color:'#e5a00d',fontWeight:800}}>PLEXAMP · {index+1}/{queue?.tracks.length||0}</small><div style={{fontSize:18,fontWeight:900,overflowWrap:'anywhere'}}>{track?.title||track?.name||'Plex'}</div><div style={{fontSize:12,opacity:.8,overflowWrap:'anywhere'}}>{track?.artist}</div><small style={{opacity:.65}}>{track?.album}</small></>}</div>
    </div>
    {busy&&<small role="status">{L('Chargement audio…','Loading audio…','Cargando audio…')}</small>}
    {blobUrl&&<audio key={blobUrl} ref={audio} src={blobUrl} muted={volume===0} preload="metadata" onCanPlay={()=>{if(autoplay.current&&!paused){autoplay.current=false;play();}}} onLoadedMetadata={()=>setDuration(Number.isFinite(audio.current?.duration)?audio.current!.duration:0)} onTimeUpdate={()=>setPosition(audio.current?.currentTime||0)} onPlay={()=>{onPlaybackStart?.();setPlaying(true);if(track){const id=`${index}:${track.key}`;if(announced.current!==id){announced.current=id;onTrackRef.current?.(track.name);}}}} onPause={()=>setPlaying(false)} onEnded={()=>{setPlaying(false);if(queue&&index+1<queue.tracks.length)move(index+1,true);}} onError={fallback}/>}
    <div className="mss-plex-transport mss-music-transport" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
      <button style={control} disabled={index===0||busy} onClick={()=>move(index-1)} aria-label={L('Précédent','Previous','Anterior')}><MusicDockIcon name="previous" size={17}/></button>
      <button style={{...control,background:'#e5a00d',color:'#15110b',border:0,width:54,borderRadius:999}} disabled={!blobUrl||busy||paused} onClick={()=>playing?audio.current?.pause():play()} aria-label={playing?L('Pause','Pause','Pausa'):L('Lecture','Play','Reproducir')}><MusicDockIcon name={playing?"pause":"play"} size={19}/></button>
      <button style={control} disabled={!queue||index>=queue.tracks.length-1||busy} onClick={()=>move(index+1)} aria-label={L('Suivant','Next','Siguiente')}><MusicDockIcon name="next" size={17}/></button>
      {!minimized&&<button style={control} aria-expanded={queueOpen} onClick={()=>{setQueueOpen(v=>!v);setQueuePage(Math.floor(index/10));}} aria-label={L('File de lecture','Play queue','Cola de reproducción')}><MusicDockIcon name="queue" size={18}/></button>}
    </div>
    {!minimized&&<><input aria-label={L('Position','Position','Posición')} type="range" min={0} max={duration||1} step={.25} value={Math.min(position,duration||1)} disabled={!duration} onChange={e=>{if(audio.current)audio.current.currentTime=Number(e.target.value);}} style={{width:'100%',accentColor:'#e5a00d'}}/><div style={{display:'flex',justifyContent:'space-between',fontSize:10,opacity:.7}}><span>{time(position)}</span><span>{time(duration)}</span></div></>}
    {!minimized&&queueOpen&&queue&&<div style={{display:'grid',gap:3}}>{queue.tracks.slice(queuePage*10,queuePage*10+10).map((t,i)=>{const n=queuePage*10+i;return <button key={`${t.key}:${n}`} disabled={busy} onClick={()=>n===index?play():move(n,true)} aria-pressed={n===index} style={{...control,fontSize:12,display:'flex',gap:8,textAlign:'left',alignItems:'center',padding:8,background:n===index?'#e5a00d25':'transparent'}}><span style={{color:'#e5a00d',width:18}}>{n===index?'▶':n+1}</span><QueueArtwork source={queue.source} track={t}/><span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}><b>{t.title||t.name}</b><small style={{display:'block',opacity:.65}}>{t.artist} {t.album&&`· ${t.album}`}</small></span><small>{t.duration?time(t.duration/1000):''}</small></button>})}<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><button style={control} disabled={!queuePage} onClick={()=>setQueuePage(n=>n-1)}>‹</button><small>{queuePage+1}/{Math.ceil(queue.tracks.length/10)}</small><button style={control} disabled={(queuePage+1)*10>=queue.tracks.length} onClick={()=>setQueuePage(n=>n+1)}>›</button></div></div>}
    {error&&<div role="alert" style={{fontSize:12,color:'#ffb3a5'}}>{error} <button style={{...control,fontSize:12}} onClick={()=>{autoplay.current=true;setAttempt(n=>n+1);}}>{L('Réessayer','Retry','Reintentar')}</button></div>}
  </div>;
}
