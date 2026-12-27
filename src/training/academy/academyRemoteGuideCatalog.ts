import { PRIVATE_GUIDES } from "./academyPrivateGuides";
import { CONTENT_PACK_BASE_URL } from "../../lib/contentPacks";
export const GUIDE_BASE_URL=String(import.meta.env.VITE_AWENA_GUIDE_BASE_URL||CONTENT_PACK_BASE_URL.replace(/\/mss-content-packs\/v1$/,"/mss-awena-guides/v1")).replace(/\/+$/,"");
export type RemoteGuide={id:string;version:string;pages:number;bytes:number;sha256:string};
const KEY="mss-awena-remote-catalog-v2";
export const MAX_GUIDE_ARCHIVE=120*1024*1024;
export function validateGuideCatalog(value:unknown):RemoteGuide[]{
 if(!value||typeof value!=="object")throw new Error("Catalogue AWENA invalide.");
 const raw=value as {format?:unknown;guides?:unknown};
 if(raw.format!=="mss-awena-original-guides-v1"||!Array.isArray(raw.guides)||raw.guides.length>PRIVATE_GUIDES.length)throw new Error("Catalogue AWENA invalide.");
 const seen=new Set<string>();
 return raw.guides.map((row:unknown)=>{
  if(!row||typeof row!=="object")throw new Error("Guide distant invalide.");
  const g=row as RemoteGuide, expected=PRIVATE_GUIDES.find(x=>x.id===g.id);
  if(!expected||seen.has(g.id)||g.pages!==expected.pages||typeof g.version!=="string"||!(/^[a-zA-Z0-9_-]{1,64}$/.test(g.version))||!Number.isSafeInteger(g.bytes)||g.bytes<=0||g.bytes>MAX_GUIDE_ARCHIVE||typeof g.sha256!=="string"||!(/^[a-f0-9]{64}$/.test(g.sha256)))throw new Error("Guide distant invalide.");
  seen.add(g.id);return {id:g.id,version:g.version,pages:g.pages,bytes:g.bytes,sha256:g.sha256};
 });
}
export function cachedRemoteGuides():RemoteGuide[]{
 try{return validateGuideCatalog(JSON.parse(localStorage.getItem(KEY)||"null"));}catch{return [];}
}
export async function fetchRemoteGuides(signal?:AbortSignal):Promise<RemoteGuide[]>{
 const r=await fetch(GUIDE_BASE_URL+"/catalog.json",{cache:"no-store",credentials:"omit",mode:"cors",signal});
 // A missing catalog is an unpublished service, not an expired offline copy.
 if(r.status===404){try{localStorage.removeItem(KEY);}catch{}return [];}
 if(!r.ok)throw new Error("Catalogue AWENA actuellement indisponible.");
 const raw=await r.text();if(raw.length>64000)throw new Error("Catalogue AWENA invalide.");
 const parsed=JSON.parse(raw);const guides=validateGuideCatalog(parsed);
 try{localStorage.setItem(KEY,JSON.stringify({format:"mss-awena-original-guides-v1",guides}));}catch{}
 return guides;
}
export function remoteGuideUrl(g:RemoteGuide,asset:"guide.pdf"|"pack.zip"|number):string{
 if(typeof asset==="number"&&(!Number.isInteger(asset)||asset<1||asset>g.pages))throw new Error("Page introuvable.");
 return GUIDE_BASE_URL+"/"+encodeURIComponent(g.id)+"/"+encodeURIComponent(g.version)+"/"+(typeof asset==="number"?"pages/"+asset+".webp":asset);
}
async function fetchBlob(g:RemoteGuide,asset:"guide.pdf"|"pack.zip"|number,signal?:AbortSignal):Promise<Blob>{
 const r=await fetch(remoteGuideUrl(g,asset),{credentials:"omit",mode:"cors",signal});
 if(!r.ok)throw new Error("Fichier indisponible (HTTP "+r.status+").");
 const limit=typeof asset==="number"?8*1024*1024:MAX_GUIDE_ARCHIVE;
 const size=Number(r.headers.get("content-length")||0);
 if(size>limit)throw new Error("Fichier trop volumineux.");
 const blob=await r.blob();if(!blob.size||blob.size>limit)throw new Error("Fichier invalide.");
 const sig=new Uint8Array(await blob.slice(0,12).arrayBuffer());
 const tag=(a:number,b:number)=>new TextDecoder().decode(sig.slice(a,b));
 if(typeof asset==="number"&&(tag(0,4)!=="RIFF"||tag(8,12)!=="WEBP"))throw new Error("Image invalide.");
 if(asset==="guide.pdf"&&tag(0,5)!=="%PDF-")throw new Error("PDF invalide.");
 if(asset==="pack.zip"&&(blob.size!==g.bytes||sig[0]!==80||sig[1]!==75))throw new Error("Archive incomplète.");
 return blob;
}
export const fetchRemotePage=(g:RemoteGuide,p:number,signal?:AbortSignal)=>fetchBlob(g,p,signal);
export const fetchRemotePdf=(g:RemoteGuide,signal?:AbortSignal)=>fetchBlob(g,"guide.pdf",signal);
export async function fetchRemotePack(g:RemoteGuide,signal?:AbortSignal):Promise<File>{
 const blob=await fetchBlob(g,"pack.zip",signal);
 const digest=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
 if(hash!==g.sha256)throw new Error("L’archive téléchargée ne correspond pas à la version publiée.");
 return new File([blob],"MSS_GUIDE_"+g.id+".zip",{type:"application/zip"});
}
