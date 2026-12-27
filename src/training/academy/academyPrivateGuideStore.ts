import { unzip } from "fflate";
import { PRIVATE_GUIDES } from "./academyPrivateGuides";
const DB_NAME="mss-awena-private-guides-v1";
const STORE="assets";
type Entry={key:string; blob?:Blob; pages?:number; version?:string};
function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:"key"});
  req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result);
 });
}
async function read(key:string):Promise<Entry|undefined>{
 const db=await openDb();
 try{return await new Promise((resolve,reject)=>{
  const req=db.transaction(STORE).objectStore(STORE).get(key);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });}finally{db.close();}
}
export async function installedPrivateGuides():Promise<string[]>{
 const rows=await Promise.all(PRIVATE_GUIDES.map(g=>read(g.id+":meta")));
 return PRIVATE_GUIDES.filter((g,i)=>rows[i]?.pages===g.pages).map(g=>g.id);
}
const remotePrefix=(id:string)=>"remote:"+id;
export async function remoteGuideVersion(id:string):Promise<string|undefined>{return (await read(remotePrefix(id)+":meta"))?.version;}
export async function getGuidePage(id:string,page:number,remote=false):Promise<Blob|undefined>{return (await read((remote?remotePrefix(id):id)+":"+page))?.blob;}
export async function getGuidePdf(id:string,remote=false):Promise<Blob|undefined>{return (await read((remote?remotePrefix(id):id)+":pdf"))?.blob;}
const MAX_PACK=120*1024*1024;
function extract(bytes:Uint8Array):Promise<Record<string,Uint8Array>>{
 return new Promise((resolve,reject)=>{
  let expanded=0;let count=0;let invalid=false;
  unzip(bytes,{filter:file=>{
   count++; expanded+=file.originalSize;
   if(count>170||expanded>MAX_PACK||!(/^(manifest\.json|guide\.pdf|pages\/[1-9]\d{0,2}\.webp)$/.test(file.name))){invalid=true;return false;}
   return true;
  }},(error,data)=>error?reject(error):invalid?reject(new Error("Archive non reconnue ou trop volumineuse.")):resolve(data));
 });
}
const toBlob=(bytes:Uint8Array,type:string)=>new Blob([Uint8Array.from(bytes)],{type});
export async function importGuidePack(file:File,remote?:{id:string;version:string}):Promise<string>{
 if(file.size>MAX_PACK)throw new Error("Archive trop volumineuse. Importe chaque guide séparément.");
 const files=await extract(new Uint8Array(await file.arrayBuffer()));
 if(!files["manifest.json"]||files["manifest.json"].length>8192)throw new Error("Manifeste absent ou invalide.");
 let meta:any;
 try{meta=JSON.parse(new TextDecoder().decode(files["manifest.json"]));}catch{throw new Error("Manifeste invalide.");}
 const guide=PRIVATE_GUIDES.find(g=>g.id===meta?.id);
 if(!guide||meta.format!=="mss-private-guide-v1"||meta.pages!==guide.pages)throw new Error("Guide MSS non reconnu.");
 if(remote&&remote.id!==guide.id)throw new Error("Guide téléchargé incorrect.");
 const prefix=remote?remotePrefix(guide.id):guide.id;
 const pdf=files["guide.pdf"];
 if(!pdf||new TextDecoder().decode(pdf.subarray(0,5))!=="%PDF-")throw new Error("PDF absent ou invalide.");
 if(Object.keys(files).length!==guide.pages+2)throw new Error("Nombre de pages incorrect.");
 for(let p=1;p<=guide.pages;p++){
  const image=files["pages/"+p+".webp"];
  if(!image||new TextDecoder().decode(image.subarray(0,4))!=="RIFF"||new TextDecoder().decode(image.subarray(8,12))!=="WEBP")throw new Error("Page "+p+" absente ou invalide.");
 }
 const db=await openDb();
 try{
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction(STORE,"readwrite"),store=tx.objectStore(STORE);
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error("Stockage local indisponible."));
   tx.onerror=()=>reject(tx.error);
   store.put({key:prefix+":pdf",blob:toBlob(pdf,"application/pdf")});
   for(let p=1;p<=guide.pages;p++)store.put({key:prefix+":"+p,blob:toBlob(files["pages/"+p+".webp"]!,"image/webp")});
   store.put({key:prefix+":meta",pages:guide.pages,version:remote?.version});
  });
 }finally{db.close();}
 return guide.id;
}
export async function removeGuide(id:string,remote=false):Promise<void>{
 const g=PRIVATE_GUIDES.find(row=>row.id===id);if(!g)return;
 const prefix=remote?remotePrefix(id):id;
 const db=await openDb();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readwrite"),s=tx.objectStore(STORE);
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  s.delete(prefix+":meta");s.delete(prefix+":pdf");for(let p=1;p<=g.pages;p++)s.delete(prefix+":"+p);
 });}finally{db.close();}
}
