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
