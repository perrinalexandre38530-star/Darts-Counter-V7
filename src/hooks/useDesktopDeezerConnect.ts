import * as React from 'react';
export type DesktopDeezerTrack={source:'Deezer';title:string;artist:string;albumImage?:string;playing:boolean|null};
export type DesktopDeezerStatus='off'|'connecting'|'ready'|'no-tab'|'no-track'|'unavailable';
export function sanitizeDesktopDeezer(value:unknown):{status:DesktopDeezerStatus;track?:DesktopDeezerTrack}{
  if(!value||typeof value!=='object')return {status:'unavailable'};
  const v=value as {status?:string;track?:Partial<DesktopDeezerTrack>};
  if(v.status==='no-tab'||v.status==='no-track'||v.status==='unavailable')return {status:v.status};
  const t=v.track;
  if(v.status!=='ready'||!t||t.source!=='Deezer'||typeof t.title!=='string'||!t.title.trim())return {status:'unavailable'};
  let albumImage:string|undefined;
  try{if(typeof t.albumImage==='string'&&t.albumImage.length<=2000){const u=new URL(t.albumImage);if(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/(^|\.)dzcdn\.net$/.test(u.hostname)){u.search='';u.hash='';albumImage=u.href;}}}catch{}
  return {status:'ready',track:{source:'Deezer',title:t.title.trim().slice(0,300),artist:typeof t.artist==='string'?t.artist.trim().slice(0,300):'',playing:typeof t.playing==='boolean'?t.playing:null,albumImage}};
}
export function useDesktopDeezerConnect(active:boolean){
  const available=typeof window!=='undefined'&&typeof navigator!=='undefined'&&!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const [enabled,setEnabled]=React.useState(false);
  const [snapshot,setSnapshot]=React.useState<{status:DesktopDeezerStatus;track?:DesktopDeezerTrack}>({status:'off'});
  React.useEffect(()=>{
    if(!active||!available||!enabled){setSnapshot({status:'off'});return;}
    let pending='',deadline=0,stopped=false;
    let lastResponse=0;
    const poll=()=>{
      if(stopped||document.visibilityState!=='visible')return;
      const now=Date.now();
      if(pending&&now<deadline)return;
      if(pending||lastResponse&&now-lastResponse>6500)setSnapshot({status:'unavailable'});
      pending=window.crypto.randomUUID?.()||`${now}-${Math.random().toString(36).slice(2)}`;deadline=now+4500;
      window.postMessage({type:'mss-deezer-request-v1',id:pending},window.location.origin);
    };
    const receive=(e:MessageEvent)=>{
      if(stopped||(e.source!==window&&e.source!==null)||e.origin!==window.location.origin||e.data?.type!=='mss-deezer-response-v1'||!pending||e.data.id!==pending||Date.now()>deadline)return;
      pending='';lastResponse=Date.now();const next=sanitizeDesktopDeezer(e.data.result);
      setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    };
    const visible=()=>{if(document.visibilityState==='visible'){pending='';poll();}};
    setSnapshot({status:'connecting'});window.addEventListener('message',receive);window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);
    poll();const timer=window.setInterval(poll,2000);
    return()=>{stopped=true;window.clearInterval(timer);window.removeEventListener('message',receive);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
  },[active,available,enabled]);
  return {available,enabled:enabled&&active,status:enabled&&active?snapshot.status:'off' as const,track:enabled&&active?snapshot.track:undefined,setEnabled};
}
