import {safeLiveLogoUrl} from './liveLogoBank';
const LIMIT=5_000_000;
export async function logoAssetKey(url:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));return `sports-live/logos-v2/${Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')}`;}
export function logoContentType(body:ArrayBuffer):string|undefined{
 const b=new Uint8Array(body),ascii=(a:number,z:number)=>String.fromCharCode(...b.slice(a,z));
 if(b.length>=24&&b[0]===137&&ascii(1,8)==='PNG\r\n\x1a\n'&&ascii(12,16)==='IHDR')return 'image/png';
 if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=13&&/^GIF8[79]a$/.test(ascii(0,6)))return 'image/gif';
 if(b.length>=16&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')return 'image/webp';
 if(b.length>=16&&ascii(4,8)==='ftyp'&&/^(avif|avis)$/.test(ascii(8,12)))return 'image/avif';
 // SVG is active content: never serve unsanitized SVG via the app's origin.
 return;
}
export async function fetchLogoAsset(url:string,fetcher:typeof fetch=fetch){
 const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),5500);
 try{
  let next=safeLiveLogoUrl(url);if(!next)throw Error('invalid_logo_url');
  for(let i=0;i<4;i++){
   const r=await fetcher(next,{redirect:'manual',signal:abort.signal,headers:{Accept:'image/png,image/webp,image/jpeg,image/avif,image/gif','User-Agent':'MULTISPORTS-SCORING-LIVE/1.0'}});
   if([301,302,303,307,308].includes(r.status)){const loc=r.headers.get('location');await r.body?.cancel();next=loc?safeLiveLogoUrl(new URL(loc,next).href):undefined;if(!next)throw Error('invalid_logo_redirect');continue;}
   if(!r.ok||!r.body)throw Error('logo_fetch_failed');
   if(Number(r.headers.get('content-length'))>LIMIT){await r.body.cancel();throw Error('logo_too_large');}
   const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw Error('logo_too_large');}chunks.push(value);}}finally{reader.releaseLock();}
   const bytes=new Uint8Array(size);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.length;}
   const type=logoContentType(bytes.buffer);if(!type)throw Error('not_a_supported_image');return {body:bytes.buffer,type};
  }
  throw Error('logo_redirect_limit');
 }finally{clearTimeout(timer);}
}
