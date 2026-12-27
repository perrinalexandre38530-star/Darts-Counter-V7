/* MSS Music Connect desktop: read-only, no credentials, no network requests. */
const api = typeof browser !== 'undefined' ? browser : chrome;
const deezerPatterns = ['https://www.deezer.com/*','https://deezer.com/*'];
function isMss(url) {
  try {const u=new URL(url);return !u.username&&!u.password&&(
    (u.protocol==='https:'&&!u.port&&(u.hostname==='multisports-scoring.pages.dev'||u.hostname==='multisports-api.fr'||/^dartscounter[a-z0-9-]*\.(?:local-corp\.)?webcontainer\.io$/.test(u.hostname)))||
    (['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1'].includes(u.hostname)&&['5173','4173'].includes(u.port)));
  } catch{return false;}
}
// Executed in the official Deezer document, in MAIN world. Only public media metadata.
function readMedia() {
  if(location.protocol!=='https:'||!['www.deezer.com','deezer.com'].includes(location.hostname))return null;
  const session=navigator.mediaSession, meta=session?.metadata;
  const media=Array.from(document.querySelectorAll('audio,video')).filter(e=>e.currentSrc&&e.readyState>0&&!e.ended);
  const playing=media.some(e=>!e.paused)?true:session?.playbackState==='playing'?true:session?.playbackState==='paused'||media.length?false:null;
  if(!meta?.title)return {playing};
  return {title:String(meta.title).slice(0,300),artist:String(meta.artist||'').slice(0,300),playing,albumImage:String(meta.artwork?.find(a=>a.src)?.src||'').slice(0,2000)};
}
function cleanTrack(value,audible) {
  if(!value||typeof value.title!=='string'||!value.title.trim())return null;
  let albumImage;
  try {const u=new URL(value.albumImage);if(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(/(^|\.)dzcdn\.net$/.test(u.hostname))){u.search='';u.hash='';albumImage=u.href;}}catch{}
  return {source:'Deezer',title:value.title.trim().slice(0,300),artist:typeof value.artist==='string'?value.artist.trim().slice(0,300):'',playing:value.playing===true?true:value.playing===false?false:audible===true?true:null,albumImage};
}
async function snapshot() {
  const tabs=await api.tabs.query({url:deezerPatterns});
  if(!tabs.length)return {status:'no-tab'};
  const ordered=[...tabs].sort((a,b)=>Number(!!b.audible)-Number(!!a.audible)||Number(!!b.active)-Number(!!a.active)).slice(0,5);
  let fallback=null, readable=false;
  for(const tab of ordered){
    if(typeof tab.id!=='number')continue;
    try{
      const result=await api.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:readMedia});
      if(!result?.[0]||result[0].error)continue;
      readable=true;
      const track=cleanTrack(result[0].result,tab.audible);
      if(track?.playing===true)return {status:'ready',track};
      if(track&&!fallback)fallback=track;
    }catch{}
  }
  return fallback?{status:'ready',track:fallback}:{status:readable?'no-track':'unavailable'};
}
// Only the explicitly injected MSS content script can send internal messages.
api.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if(message?.type!=='mss-deezer-read-v1'||sender.frameId!==0||!sender.tab||!isMss(sender.url))return false;
  snapshot().then(sendResponse,()=>sendResponse({status:'unavailable'}));return true;
});

/* P24: generic local metadata, separate from the legacy Deezer protocol. */
const musicHosts={
  'www.youtube.com':'YouTube','youtube.com':'YouTube','music.youtube.com':'YouTube Music',
  'open.spotify.com':'Spotify','www.deezer.com':'Deezer','deezer.com':'Deezer',
  'play.qobuz.com':'Qobuz','listen.tidal.com':'TIDAL','music.apple.com':'Apple Music',
  'bandcamp.com':'Bandcamp','app.plex.tv':'Plex','listen.plex.tv':'Plexamp',
  'soundcloud.com':'SoundCloud','www.soundcloud.com':'SoundCloud'
};
const musicPatterns=[...Object.keys(musicHosts).map(h=>`https://${h}/*`),'https://*.bandcamp.com/*'];
function sourceName(url){try{const u=new URL(url);if(u.protocol!=='https:'||u.port||u.username||u.password)return '';return Object.hasOwn(musicHosts,u.hostname)?musicHosts[u.hostname]:u.hostname.endsWith('.bandcamp.com')?'Bandcamp':'';}catch{return '';}}
function readUniversalMedia(expectedHost){
  if(location.protocol!=='https:'||location.hostname!==expectedHost)return null;
  const session=navigator.mediaSession,meta=session?.metadata;
  const media=Array.from(document.querySelectorAll('audio,video')).filter(e=>e.currentSrc&&e.readyState>0&&!e.ended);
  // DOM playback is authoritative when a player exists. No audio sampling.
  const playing=media.length?media.some(e=>!e.paused&&!e.muted&&e.volume>0):session?.playbackState==='playing'?true:session?.playbackState==='paused'?false:null;
  const text=v=>typeof v==='string'?v.trim().slice(0,300):'';
  let title=text(meta?.title),artist=text(meta?.artist),album=text(meta?.album);
  const host=location.hostname;
  if(host==='music.youtube.com'){
    // Player bar only: never infer a title from search results or recommendations.
    const bar=document.querySelector('ytmusic-player-bar');
    if(bar){
      const label=bar.querySelector('.title, yt-formatted-string.title');
      const currentTitle=text(label?.getAttribute?.('title')||label?.textContent);
      const byline=bar.querySelector('.byline, .subtitle');
      const artistLink=byline?.querySelector?.('a[href*="/channel/"], a[href*="/browse/"]');
      const currentArtist=text(artistLink?.textContent)||text(byline?.textContent?.split(/[•·]/)[0]);
      // Keep Media Session authoritative when available; the player bar fills gaps.
      if(!title)title=currentTitle;
      if(!artist)artist=currentArtist;
    }
  }
  if((host==='www.youtube.com'||host==='youtube.com')&&location.pathname==='/watch'){
    const watchTitle=text(document.querySelector('ytd-watch-metadata h1 yt-formatted-string, ytd-watch-metadata h1')?.textContent)
      || (media.length?text(document.title?.replace(/\s+(?:[-–—]\s+)?YouTube$/i,'')):'');
    // Explicit artist/title separator, not a guess from recommendations.
    const match=watchTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if(match&&(!title||!artist||title===watchTitle)){artist=text(match[1]);title=text(match[2]).replace(/^["“”]+|["“”]+$/g,'');}
    else if(!title)title=watchTitle;
  }
  // Deezer player-only fallback when Media Session omits fields.
  if(host==='www.deezer.com'||host==='deezer.com'){
    const bar=document.querySelector('[data-testid="player"], .player-bottom, .player-track');
    if(bar){
      if(!title)title=text(bar.querySelector('[data-testid="track-title"], .track-title, .player-track-title')?.textContent);
      if(!artist)artist=text(bar.querySelector('[data-testid="track-artist"], .track-artist, .player-track-artist')?.textContent);
    }
  }
  // Scoped player controls only; never scrape search results or account data.
  const selectors={
    'open.spotify.com':['[data-testid="now-playing-widget"]','[data-testid="context-item-link"]','[data-testid="context-item-info-artist"]'],
    'play.qobuz.com':['.player, .player-bar, [data-testid="player"]','.track-title, .track-name, [data-testid="track-title"]','.artist-name, .track-artist, [data-testid="track-artist"]'],
    'listen.tidal.com':['[data-test="player"], [data-testid="player"]','[data-test="current-track-title"], [data-testid="track-title"]','[data-test="current-track-artist"], [data-testid="track-artist"]'],
    'music.apple.com':['amp-chrome-player, .web-chrome-playback-lcd','.lcd__song-name, [data-testid="song-title"]','.lcd__sub-copy, [data-testid="artist-name"]'],
    'soundcloud.com':['.playbackSoundBadge','.playbackSoundBadge__titleLink','.playbackSoundBadge__lightLink'],
    'www.soundcloud.com':['.playbackSoundBadge','.playbackSoundBadge__titleLink','.playbackSoundBadge__lightLink']
  };
  const config=selectors[host];
  if(config){const bar=document.querySelector(config[0]);if(bar){
    if(!title)title=text(bar.querySelector(config[1])?.textContent);
    if(!artist)artist=text(bar.querySelector(config[2])?.textContent);
  }}
  if(!title)return {playing};
  return {title,artist,album,playing,albumImage:String(meta?.artwork?.find(a=>a.src)?.src||'').slice(0,2000)};
}
function browserCover(value){try{const u=new URL(value);const allowed=['ytimg.com','ggpht.com','googleusercontent.com','scdn.co','dzcdn.net','bcbits.com','qobuz.com','tidal.com','mzstatic.com','sndcdn.com'];if(u.protocol!=='https:'||u.port||u.username||u.password||!allowed.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return undefined;u.search='';u.hash='';return u.href;}catch{return undefined;}}
function cleanBrowserTrack(value,tab){
  const source=sourceName(tab.url);if(!source||!value||typeof value.title!=='string'||!value.title.trim())return null;
  const text=v=>typeof v==='string'?v.trim().slice(0,300):'';
  // Do not surface paused media or muted tabs. Unknown state needs audible evidence.
  const playing=tab.mutedInfo?.muted!==true&&(value.playing===true||value.playing==null&&tab.audible===true);
  return {source,sourceId:'browser:'+tab.id,title:text(value.title),artist:text(value.artist),album:text(value.album),playing,albumImage:browserCover(value.albumImage)};
}
// A discarded/frozen tab or a stalled browser API must not hold the whole poll.
const browserTimeout=Symbol('mss-browser-timeout');
async function browserDeadline(promise,ms){
  let timer;
  try{return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(browserTimeout),ms);})]);}
  finally{clearTimeout(timer);}
}
// Reuse a still-pending injection on the same document, rather than queueing
// a new one every two seconds. Retry after a bounded lease; never cache tracks.
const pendingBrowserReads=new Map();
function readBrowserTab(tab){
  const existing=pendingBrowserReads.get(tab.id);
  if(existing?.url===tab.url&&Date.now()-existing.started<10000)return existing.promise;
  const entry={url:tab.url,started:Date.now(),promise:Promise.resolve().then(()=>api.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:readUniversalMedia,args:[new URL(tab.url).hostname]}))};
  pendingBrowserReads.set(tab.id,entry);
  const clear=()=>{if(pendingBrowserReads.get(tab.id)===entry)pendingBrowserReads.delete(tab.id);};
  entry.promise.then(clear,clear);
  return entry.promise;
}
async function universalSnapshot(previous,preferred){
  const queried=await browserDeadline(api.tabs.query({url:musicPatterns}),800);
  if(queried===browserTimeout)return {enabled:true,permission:true,diagnostic:'timeout',sources:[]};
  const tabs=queried.filter(t=>typeof t.id==='number'&&sourceName(t.url)&&!t.incognito);
  const openIds=new Set(tabs.map(t=>t.id));
  for(const id of pendingBrowserReads.keys())if(!openIds.has(id))pendingBrowserReads.delete(id);
  // Read only relevant tabs, prioritise currently audible tabs, bound work.
  const order=[...tabs].sort((a,b)=>Number(!!b.audible)-Number(!!a.audible)||Number('browser:'+b.id===preferred)-Number('browser:'+a.id===preferred)||Number('browser:'+b.id===previous)-Number('browser:'+a.id===previous)||Number(!!b.active)-Number(!!a.active)).slice(0,12);
  // Distinguish install/permission issues from a paused or title-less player.
  const reads=await Promise.all(order.map(async tab=>{try{
    const r=await browserDeadline(readBrowserTab(tab),1600);
    if(r===browserTimeout)return {readable:false,track:null,active:false,timedOut:true};
    const value=r?.[0]?.result;
    return {readable:!!value,track:cleanBrowserTrack(value,tab),active:tab.mutedInfo?.muted!==true&&(value?.playing===true||value?.playing==null&&tab.audible===true)};
  }catch{return {readable:false,track:null,active:false};}}));
  const tracks=reads.map(r=>r.track).filter(Boolean);
  const active=tracks.filter(t=>t.playing);
  const track=active.find(t=>t.sourceId===preferred)||active.find(t=>t.sourceId===previous)||active[0];
  const diagnostic=track?'playing':!order.length?'no-tab':reads.some(r=>r.timedOut)?'timeout':!reads.some(r=>r.readable)?'blocked':reads.some(r=>r.active)?'no-metadata':'paused';
  return {enabled:true,permission:true,track,diagnostic,sources:tracks.map(t=>({id:t.sourceId,name:t.source,playing:t.playing}))};
}
const validSourceId=v=>typeof v==='string'&&/^browser:\d{1,12}$/.test(v)?v:'';
api.runtime.onMessage.addListener((m,sender,sendResponse)=>{
  if(!['mss-browser-probe-v1','mss-browser-read-v1'].includes(m?.type)||!sender.tab||sender.tab.incognito||!isMss(sender.url))return false;
  // Embedded previews are allowed only on explicitly granted DEV hosts, never other frames.
  if(sender.frameId!==0&&!/^dartscounter[a-z0-9-]*\.(?:local-corp\.)?webcontainer\.io$/.test(new URL(sender.url).hostname))return false;
  if(m.type==='mss-browser-probe-v1'){sendResponse({protocol:1,version:'0.3.5'});return false;}
  universalSnapshot(validSourceId(m.previous),validSourceId(m.preferred)).then(sendResponse,()=>sendResponse({enabled:true,permission:true,unavailable:true}));return true;
});

// Connect already-open official MSS tabs after a user-approved install/update.
// No new permissions, no reload of a running game, no music reads during setup.
api.runtime.onInstalled?.addListener(()=>{
  const urls=['https://multisports-scoring.pages.dev/*','https://multisports-api.fr/*'];
  void api.tabs.query({url:urls}).then(tabs=>Promise.allSettled(tabs.filter(t=>typeof t.id==='number'&&!t.incognito&&isMss(t.url)&&urls.some(pattern=>t.url.startsWith(pattern.slice(0,-1)))).map(t=>api.scripting.executeScript({target:{tabId:t.id},files:['mss.js']})))).catch(()=>{});
});
