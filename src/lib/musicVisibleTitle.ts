import type {RecognizedTrack} from './webMusicRecognition';

// Read ONLY the explicitly shared music tab. This is a visible title, not a
// system MediaSession and not proof that the player is actually playing.
export type TitleRegion='bottom'|'middle'|'top';
export const VISIBLE_INTERVAL=10000;
export const VISIBLE_TTL=30000;
export function parseVisibleMusicTitle(raw:unknown,confidence:number):RecognizedTrack|null{
  if(typeof raw!=='string'||!Number.isFinite(confidence)||confidence<65)return null;
  const candidates=new Map<string,RecognizedTrack>();
  for(const line of raw.slice(0,4000).split(/\r?\n/)){
    const s=line.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
    // Do not guess artist/title from recommendations, channel names or unrelated text.
    const separator=/\s+[-–—]\s+/.exec(s);
    if(!separator||separator.index===undefined)continue;
    const parts=[s.slice(0,separator.index),s.slice(separator.index+separator[0].length)];
    const clean=(v:string)=>v.trim().replace(/^["“”«»]+|["“”«»]+$/g,'').trim();
    const artist=clean(parts[0]!),title=clean(parts[1]!);
    if(artist.length<2||artist.length>90||title.length<2||title.length>150||!/[\p{L}]/u.test(artist)||!/[\p{L}]/u.test(title))continue;
    if(/https?:|www\.|@|(?:youtube|recommandations|recommended|up next|à suivre|sponsored|publicité)/i.test(artist)||/https?:|www\./i.test(title))continue;
    candidates.set(`${artist.toLowerCase()}\0${title.toLowerCase()}`,{artist,title});
  }
  return candidates.size===1?[...candidates.values()][0]??null:null;
}
export function visibleTitleCrop(width:number,height:number,region:TitleRegion){
  // YouTube desktop: title below the player on the left. Users can choose a
  // different vertical zone, without transmitting the entire shared image.
  const top=region==='top'?0.04:region==='middle'?0.34:0.79;
  const bottom=region==='top'?0.38:region==='middle'?0.72:1;
  const x=Math.floor(width*0.015),y=Math.floor(height*top);
  return {x,y,w:Math.max(1,Math.floor(width*.67)-x),h:Math.max(1,Math.floor(height*bottom)-y)};
}
export type VisibleTitleReader={read(region:TitleRegion):Promise<RecognizedTrack|null>;close():void};
// Dedicated opaque-origin sandbox. The pinned OCR engine sees only the crop,
// never MSS credentials, storage, audio or the full captured tab.
export function createVisibleTitleReader(stream:MediaStream,signal:AbortSignal):VisibleTitleReader{
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=new MediaStream(stream.getVideoTracks());
  let closed=false,frame:HTMLIFrameElement|undefined,seq=0;
  let pending:{id:number;resolve:(v:{text:string;confidence:number})=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}|undefined;
  const cancelPending=(reason:string)=>{if(!pending)return;const p=pending;pending=undefined;clearTimeout(p.timer);p.reject(new Error(reason));};
  const onMessage=(e:MessageEvent)=>{
    if(closed||!frame||e.source!==frame.contentWindow||e.origin!=='null'||!pending||e.data?.id!==pending.id||e.data?.type!=='mss-ocr-result')return;
    const p=pending;pending=undefined;clearTimeout(p.timer);
    if(e.data.error||typeof e.data.text!=='string'||!Number.isFinite(e.data.confidence))p.reject(new Error('ocr-unavailable'));
    else p.resolve({text:e.data.text.slice(0,4000),confidence:e.data.confidence});
  };
  const close=()=>{if(closed)return;closed=true;cancelPending('cancelled');window.removeEventListener('message',onMessage);signal.removeEventListener('abort',close);video.pause();video.srcObject=null;frame?.remove();frame=undefined;};
  window.addEventListener('message',onMessage);signal.addEventListener('abort',close,{once:true});
  if(signal.aborted)close();
  let play:Promise<void>|undefined;
  const wait=async<T>(p:Promise<T>,ms:number):Promise<T>=>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([p,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('ocr-unavailable')),ms);})]);}finally{clearTimeout(timer);}};
  let frameReady:Promise<void>|undefined;
  const recognize=async(blob:Blob)=>{
    if(closed)throw new Error('cancelled');
    if(!frame){
      frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('aria-hidden','true');frame.title='MSS local music OCR';frame.referrerPolicy='no-referrer';frame.style.display='none';
      const target=frame;frameReady=new Promise<void>((resolve,reject)=>{target.addEventListener('load',()=>resolve(),{once:true});target.addEventListener('error',()=>reject(new Error('ocr-unavailable')),{once:true});});
      frame.src='/music-ocr-frame.html?rev=P26-V91';document.body.appendChild(frame);
    }
    await wait(frameReady!,12000);if(closed||!frame?.contentWindow)throw new Error('cancelled');
    const target=frame.contentWindow;
    return await new Promise<{text:string;confidence:number}>((resolve,reject)=>{
      const id=++seq;const timer=setTimeout(()=>cancelPending('ocr-unavailable'),60000);pending={id,resolve,reject,timer};
      // Opaque sandbox requires '*'; target is the specific iframe, not a broadcast.
      try{target.postMessage({type:'mss-ocr-read',id,blob},'*');}catch{cancelPending('ocr-unavailable');}
    });
  };
  return {close,async read(region){
    if(closed||signal.aborted)throw new Error('cancelled');
    play??=video.play();await wait(play,8000);if(closed)throw new Error('cancelled');
    if(video.readyState<2)await wait(new Promise<void>(resolve=>video.addEventListener('loadeddata',()=>resolve(),{once:true})),4000);
    if(closed||!video.videoWidth||!video.videoHeight||video.readyState<2)throw new Error('ocr-unavailable');
    const crop=visibleTitleCrop(video.videoWidth,video.videoHeight,region),canvas=document.createElement('canvas');
    const scale=Math.min(2,1800/crop.w);canvas.width=Math.max(1,Math.round(crop.w*scale));canvas.height=Math.max(1,Math.round(crop.h*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('ocr-unavailable');ctx.drawImage(video,crop.x,crop.y,crop.w,crop.h,0,0,canvas.width,canvas.height);
    try{
      // Native browser text detection when exposed; otherwise local WASM OCR.
      const Detector=(globalThis as unknown as {TextDetector?:new()=>{detect(c:HTMLCanvasElement):Promise<{rawValue:string}[]>}}).TextDetector;
      if(Detector){try{const lines=await wait(new Detector().detect(canvas),8000);if(closed)throw new Error('cancelled');const match=parseVisibleMusicTitle(lines.map(l=>l.rawValue).join('\n'),100);if(match)return match;}catch{if(closed)throw new Error('cancelled');}}
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('ocr-unavailable')),'image/png'));
      const r=await recognize(blob);if(closed)throw new Error('cancelled');return parseVisibleMusicTitle(r.text,r.confidence);
    }finally{canvas.width=0;canvas.height=0;}
  }};
}
