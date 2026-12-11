import React from 'react';
import { getMusicAccount, getPlexPlayback, subscribeMusicAccounts } from '../../lib/musicAccountPlaylists';
import { plexTrackBlob, type PlexSource, type PlexTrack } from '../../lib/plexMusic';

// Mounted only in the active tournament audio panel; leaving/muting tears down playback.
export default function PlexMusicPlayer({owner,url,volume}:{owner:string|null;url:string;volume:number}) {
  const [,update]=React.useReducer(n=>n+1,0);
  React.useEffect(()=>subscribeMusicAccounts(update),[]);
  const account=getMusicAccount('plexamp',owner);
  const [queue,setQueue]=React.useState<{source:PlexSource;tracks:PlexTrack[]}|null>(null);
  const [index,setIndex]=React.useState(0),[busy,setBusy]=React.useState(false),[error,setError]=React.useState('');
  const [blobUrl,setBlobUrl]=React.useState('');
  const audio=React.useRef<HTMLAudioElement>(null);
  const autoplay=React.useRef(false);
  React.useEffect(()=>{
    const controller=new AbortController();setQueue(null);setIndex(0);setBlobUrl('');setError('');autoplay.current=false;
    if(!account||!account.playlists.some(p=>p.url===url)){setBusy(false);return ()=>controller.abort();}
    setBusy(true);getPlexPlayback(owner,url,controller.signal).then(result=>{if(!controller.signal.aborted){setQueue(result);if(!result.tracks.length)setError('Aucune piste compatible dans cette playlist.');}}).catch(e=>{if(!controller.signal.aborted)setError(String(e.message));}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[account,owner,url]);
  React.useEffect(()=>{
    setBlobUrl('');if(!queue?.tracks[index])return;
    const controller=new AbortController();let objectUrl='';setBusy(true);setError('');
    plexTrackBlob(queue.source,queue.tracks[index],controller.signal).then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setBlobUrl(objectUrl);}}).catch(e=>{if(!controller.signal.aborted)setError(String(e.message));}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[queue,index]);
  React.useEffect(()=>{if(audio.current)audio.current.volume=Math.max(0,Math.min(1,volume));},[volume,blobUrl]);
  const move=(next:number)=>{if(queue&&next>=0&&next<queue.tracks.length){autoplay.current=!!audio.current&&!audio.current.paused;setIndex(next);}};
  if(!account||!account.playlists.some(p=>p.url===url))return <small>Reconnecte ton compte Plex pour lire cette playlist.</small>;
  return <div style={{display:'grid',gap:6,marginTop:8}}>
    <strong>{queue?.tracks[index]?.name||'Lecteur Plex'}</strong>
    {queue&&queue.tracks.length>0&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><button type="button" disabled={index===0||busy} onClick={()=>move(index-1)}>⏮</button><small>{index+1} / {queue.tracks.length}</small><button type="button" disabled={index===queue.tracks.length-1||busy} onClick={()=>move(index+1)}>⏭</button></div>}
    {busy&&<small>Chargement Plex…</small>}
    {blobUrl&&<audio key={blobUrl} ref={audio} src={blobUrl} controls preload="metadata" style={{width:'100%'}} onCanPlay={()=>{if(autoplay.current){autoplay.current=false;void audio.current?.play().catch(()=>{});}}} onEnded={()=>{if(queue&&index+1<queue.tracks.length){autoplay.current=true;setIndex(index+1);}}} onError={()=>setError('Format audio non pris en charge par ce navigateur.')}/>}
    {error&&<small role="alert" style={{color:'#ff8190'}}>{error}</small>}
  </div>;
}
