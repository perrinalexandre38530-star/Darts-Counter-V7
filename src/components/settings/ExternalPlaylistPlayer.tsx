import * as React from 'react';
import { useLang } from '../../contexts/LangContext';
import { pickLegacyLocalizedText } from '../../i18n/legacyLocalizedText';
import { MUSIC_PROVIDER_NAMES, parseMusicPlaylist, youtubeWatchHandoff, type ExternalMusicProvider } from '../../lib/externalMusic';
import { getYouTubePlaylistTracks, type YouTubeMusicTrack } from '../../lib/musicAccountPlaylists';

type EmbedProvider=Exclude<ExternalMusicProvider,'plexamp'>;
type YouTubePlayer={setVolume:(volume:number)=>void;mute:()=>void;unMute:()=>void;getVideoUrl:()=>string;getPlayerState:()=>number;getPlaylist:()=>string[];getPlaylistIndex:()=>number;getCurrentTime:()=>number;cuePlaylist:(options:{listType:'playlist';list:string;index:number;startSeconds:number})=>void;playVideoAt:(n:number)=>void;destroy:()=>void};
type YouTubeApi={Player:new (element:HTMLIFrameElement,options:{events:{onReady:(event:{target:YouTubePlayer})=>void;onStateChange:(event:{target:YouTubePlayer;data:number})=>void;onError:()=>void}})=>YouTubePlayer};
let apiPromise:Promise<YouTubeApi>|undefined;
function loadYouTubePlayerAPI(){
  const w=window as Window&{YT?:YouTubeApi};if(w.YT?.Player)return Promise.resolve(w.YT);
  if(apiPromise)return apiPromise;
  apiPromise=new Promise<YouTubeApi>((resolve,reject)=>{
    let script=document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    if(!script){script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;document.head.appendChild(script);}
    const start=Date.now();const poll=window.setInterval(()=>{if(w.YT?.Player){clearInterval(poll);resolve(w.YT);}else if(Date.now()-start>12000){clearInterval(poll);reject(new Error('YouTube API unavailable'));}},100);
  }).catch(e=>{apiPromise=undefined;throw e;});return apiPromise;
}
function currentVideoId(player:YouTubePlayer){try{const u=new URL(player.getVideoUrl());return u.searchParams.get('v')||'';}catch{return '';}}
// Official, visible embed only. Reduction hides library controls, never video.
export default function ExternalPlaylistPlayer({provider,url,name,accent,minimized=false,owner=null,volume=1,muted=false,onTrack,onTrackDetails,videoAllowed=true,onPlaybackStart,onOpenExternally}:{provider:EmbedProvider;url:string;name?:string;accent:string;minimized?:boolean;owner?:string|null;volume?:number;muted?:boolean;onTrack?:(title:string)=>void;onTrackDetails?:(details:{artist:string;title:string;albumImage?:string;artistImage?:string})=>void;videoAllowed?:boolean;onPlaybackStart?:()=>void;onOpenExternally?:()=>void}) {
  const {lang}=useLang();const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [attempt,setAttempt]=React.useState(0),[failed,setFailed]=React.useState(false),[visible,setVisible]=React.useState(false);
  const [tracks,setTracks]=React.useState<YouTubeMusicTrack[]>([]),[videoId,setVideoId]=React.useState(''),[queueOpen,setQueueOpen]=React.useState(false),[page,setPage]=React.useState(0),[metadataError,setMetadataError]=React.useState(false),[playerReady,setPlayerReady]=React.useState(false);
  const playerArea=React.useRef<HTMLDivElement>(null),host=React.useRef<HTMLDivElement>(null),player=React.useRef<YouTubePlayer|null>(null),last=React.useRef('');
  const resumePoint=React.useRef<{url:string;index:number;seconds:number}|null>(null);
  const callback=React.useRef(onTrack);callback.current=onTrack;
  const playbackStart=React.useRef(onPlaybackStart);playbackStart.current=onPlaybackStart;
  const audioSettings=React.useRef({volume,muted});audioSettings.current={volume,muted};
  const applyAudioSettings=React.useCallback((p:YouTubePlayer)=>{try{p.setVolume(Math.round(Math.max(0,Math.min(1,audioSettings.current.volume))*100));if(audioSettings.current.muted)p.mute();else p.unMute();}catch{}},[]);
  React.useEffect(()=>{if(player.current&&playerReady)applyAudioSettings(player.current);},[volume,muted,playerReady,applyAudioSettings]);
  const parsed=parseMusicPlaylist(provider,url),embed=parsed?.embed;
  React.useEffect(()=>{
    const area=playerArea.current;if(!area)return;
    if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    const observer=new IntersectionObserver(([entry])=>setVisible(!!entry&&entry.isIntersecting&&entry.intersectionRatio>=0.95),{threshold:[0,0.95]});
    observer.observe(area);return()=>observer.disconnect();
  },[]);
  React.useEffect(()=>{
    setTracks([]);setVideoId('');setMetadataError(false);setPage(0);last.current='';resumePoint.current=null;
    if(provider!=='youtube')return;const controller=new AbortController();
    void getYouTubePlaylistTracks(owner,url,controller.signal).then(result=>{if(!controller.signal.aborted)setTracks(result);}).catch(()=>{if(!controller.signal.aborted)setMetadataError(true);});return()=>controller.abort();
  },[provider,url,owner]);
  React.useEffect(()=>{
    const target=host.current;if(!target||!embed||!visible||!videoAllowed)return;let disposed=false;let wasPlaying=false;let attached:YouTubePlayer|undefined;setPlayerReady(false);
    const iframe=document.createElement('iframe');const src=new URL(embed);
    if(provider==='youtube'){src.searchParams.set('enablejsapi','1');src.searchParams.set('origin',window.location.origin);}
    iframe.src=src.href;iframe.title=MUSIC_PROVIDER_NAMES[provider];iframe.width='100%';iframe.height='100%';iframe.style.cssText='border:0;display:block;width:100%;height:100%;border-radius:8px';iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.onerror=()=>setFailed(true);target.appendChild(iframe);
    const read=(p:YouTubePlayer)=>{if(disposed)return;try{const playing=p.getPlayerState()===1;if(playing){if(!wasPlaying)playbackStart.current?.();const id=currentVideoId(p);if(id)setVideoId(id);}wasPlaying=playing;}catch{}};
    if(provider==='youtube')void loadYouTubePlayerAPI().then(api=>{if(disposed)return;attached=new api.Player(iframe,{events:{onReady:e=>{if(!disposed){player.current=e.target;setPlayerReady(true);applyAudioSettings(e.target);const point=resumePoint.current;const list=new URL(url).searchParams.get('list');if(point?.url===url&&list){try{e.target.cuePlaylist({listType:'playlist',list,index:point.index,startSeconds:point.seconds});}catch{}}read(e.target);}},onStateChange:e=>{read(e.target);},onError:()=>{if(!disposed)setFailed(true);}}});}).catch(()=>{/* Native iframe remains usable if JS controls are unavailable. */});
    const interval=provider==='youtube'?window.setInterval(()=>{if(player.current)read(player.current);},1000):undefined;
    return()=>{disposed=true;if(interval!==undefined)clearInterval(interval);if(attached){try{const index=attached.getPlaylistIndex(),seconds=attached.getCurrentTime();if(Number.isInteger(index)&&index>=0&&Number.isFinite(seconds)&&seconds>=0)resumePoint.current={url,index,seconds};}catch{}}player.current=null;try{attached?.destroy();}catch{}target.replaceChildren();};
  },[provider,url,embed,visible,videoAllowed,attempt,applyAudioSettings]);
  const current=tracks.find(t=>t.id===videoId);
  React.useEffect(()=>{if(current&&last.current!==current.id){last.current=current.id;callback.current?.(current.title+(current.artist?' · '+current.artist:''));}},[current]);
  React.useEffect(()=>{if(current)onTrackDetails?.({artist:current.artist,title:current.title,albumImage:current.image,artistImage:current.artistImage});},[current,onTrackDetails]);
  if(!parsed?.embed)return null;
  const title=MUSIC_PROVIDER_NAMES[provider];const select=(id:string)=>{try{const p=player.current;const index=p?.getPlaylist()?.indexOf(id)??-1;if(index>=0)p?.playVideoAt(index);}catch{}};
  const openOfficial=(e:React.MouseEvent<HTMLAnchorElement>)=>{
    if(provider!=='youtube')return;
    let id=videoId,seconds=resumePoint.current?.url===url?resumePoint.current.seconds:0;
    try{const p=player.current;if(p){id=currentVideoId(p)||id;seconds=p.getCurrentTime();}}catch{}
    const destination=youtubeWatchHandoff(url,id,seconds);
    if(destination)e.currentTarget.href=destination;
    // Keep normal browser anchor activation (new tab); only reduce MSS UI.
    // The existing visibility gate stops the embedded player, not YouTube's tab.
    onOpenExternally?.();
  };
  return <div className="mss-external-embed-player" style={{display:'grid',gap:6,minWidth:0,padding:4,borderRadius:12,background:'#090b10'}}>
    {!minimized&&provider!=='youtube'&&<strong style={{overflowWrap:'anywhere',fontSize:12,color:accent}}>{title} · {name||'Playlist'}</strong>}
    <div className="mss-external-video-area" ref={playerArea} style={{width:'100%',height:provider==='youtube'?(minimized?200:'clamp(200px, 45dvh, 220px)'):352,minWidth:provider==='youtube'?200:0,position:'relative'}}><div ref={host} style={{width:'100%',height:'100%'}}/>{!visible&&<div style={{position:'absolute',inset:0,display:'grid',placeItems:'center',textAlign:'center',background:'#14161c'}}>{L('Affiche le lecteur pour lancer la musique.','Bring the player into view to start music.','Muestra el reproductor para iniciar la música.')}</div>}</div>
    {!minimized&&provider==='youtube'&&<small style={{color:'#ff5151'}}>{title} · {name||'Playlist'}</small>}
    {!minimized&&provider==='youtube'&&<div style={{display:'grid',gap:4,padding:'6px 0'}}><a href={parsed.url} target="_blank" rel="noopener noreferrer" onClick={openOfficial} style={{color:accent,fontSize:11,fontWeight:700}}>{L('Écouter dans YouTube (autre onglet)','Listen in YouTube (new tab)','Escuchar en YouTube (otra pestaña)')} ↗</a><small style={{opacity:.75}}>{L('Lance la lecture dans YouTube si nécessaire, puis reviens dans MSS. Le titre MSS ne suit pas les changements de morceau de cet onglet.','Start playback in YouTube if needed, then return to MSS. MSS does not track song changes in that tab.','Inicia la reproducción en YouTube si es necesario y vuelve a MSS. MSS no sigue los cambios de canción de esa pestaña.')}</small></div>}
    {current&&<div className="mss-external-track-label" style={{fontSize:12,overflowWrap:'anywhere'}}>{minimized?<><div title={current.artist} style={{color:accent,fontWeight:800}}>{current.artist}</div><b title={current.title}>{current.title}</b></>:<><b>{current.title}</b><div style={{opacity:.7,fontSize:10}}>{current.artist}</div></>}</div>}
    {!minimized&&provider==='youtube'&&tracks.length>0&&<><button type="button" onClick={()=>setQueueOpen(v=>!v)} aria-expanded={queueOpen} style={{padding:7,borderRadius:8,border:'1px solid #ffffff25',background:'transparent',color:'inherit'}}>☷ {L('Liste de lecture','Play queue','Cola')} ({tracks.length})</button>{queueOpen&&<div style={{display:'grid',gap:4}}>{tracks.slice(page*6,page*6+6).map((t,i)=><button type="button" key={`${t.id}:${i}`} disabled={!playerReady||!visible} onClick={()=>select(t.id)} aria-pressed={t.id===videoId} style={{display:'flex',gap:8,alignItems:'center',textAlign:'left',padding:6,color:'inherit',background:t.id===videoId?'#ff515120':'transparent',border:'1px solid #ffffff20',borderRadius:8}}>{t.image&&<img src={t.image} alt="" loading="lazy" referrerPolicy="no-referrer" style={{width:48,height:36,borderRadius:5,objectFit:'cover'}}/>}<span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}><b style={{fontSize:12}}>{t.title}</b><small style={{display:'block',opacity:.7}}>{t.artist}</small></span><span>{t.id===videoId?'♫':'▶'}</span></button>)}<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><button disabled={page===0} onClick={()=>setPage(v=>v-1)}>‹</button><small>{page+1}/{Math.ceil(tracks.length/6)}</small><button disabled={(page+1)*6>=tracks.length} onClick={()=>setPage(v=>v+1)}>›</button></div></div>}</>}
    {!minimized&&metadataError&&<small>{L('Titres indisponibles : le lecteur officiel reste utilisable.','Track list unavailable; the official player remains usable.','Lista no disponible; el reproductor oficial sigue disponible.')}</small>}
    {failed&&<small role="alert">{L('Certains titres ne sont pas disponibles dans le lecteur intégré.','Some tracks are unavailable in the embedded player.','Algunas pistas no están disponibles en el reproductor.')}</small>}
    {!minimized&&<div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,justifyContent:'space-between'}}><button type="button" onClick={()=>{setFailed(false);setAttempt(n=>n+1);}} style={{background:'transparent',color:'inherit',border:'1px solid #ffffff30',borderRadius:8,padding:'6px 9px',cursor:'pointer',fontSize:11}}>{L('Recharger','Reload','Recargar')}</button>{provider!=='youtube'&&<a href={parsed.url} target="_blank" rel="noopener noreferrer" style={{color:accent,fontSize:11}}>{L('Ouvrir dans','Open in','Abrir en')} {title} ↗</a>}</div>}
  </div>;
}
