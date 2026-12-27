import { unzip } from "fflate";
import { PRIVATE_GUIDES, isApprovedGuideEdition } from "./academyPrivateGuides";
const DB_NAME="mss-awena-private-guides-v1";
const STORE="assets";
type Entry={key:string; blob?:Blob; pages?:number; version?:string; edition?:string};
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
export async function localGuideEdition(id:string):Promise<string|undefined>{return (await read(id+":meta"))?.edition;}
export async function remoteGuideVersion(id:string):Promise<string|undefined>{return (await read(remotePrefix(id)+":meta"))?.version;}
export async function getGuidePage(id:string,page:number,remote=false):Promise<Blob|undefined>{return (await read((remote?remotePrefix(id):id)+":"+page))?.blob;}
export async function getGuidePdf(id:string,remote=false):Promise<Blob|undefined>{return (await read((remote?remotePrefix(id):id)+":pdf"))?.blob;}
const MAX_PACK=120*1024*1024;
type Files=Record<string,Uint8Array>;
type GuideMeta={format?:unknown;id?:unknown;pages?:unknown;edition?:unknown};
type Prepared={id:string;pages:number;edition?:string;files:Files};
function extract(bytes:Uint8Array):Promise<Files>{
 return new Promise((resolve,reject)=>{
  let expanded=0;let count=0;let invalid=false;const seen=new Set<string>();
  unzip(bytes,{filter:file=>{
   count++;expanded+=file.originalSize;
   const safe=/^(manifest\.json|(?:(?:exercices|materiel|installation|steel-soft|entretien|corps|doubles|defis|suivi|programme)\/)?(?:guide\.pdf|pages\/[1-9]\d{0,2}\.webp))$/.test(file.name);
   if(count>350||expanded>MAX_PACK||!safe||seen.has(file.name)){invalid=true;return false;}
   seen.add(file.name);return true;
  }},(error,data)=>error?reject(error):invalid?reject(new Error("Archive non reconnue ou trop volumineuse.")):resolve(data));
 });
}
const toBlob=(bytes:Uint8Array,type:string)=>new Blob([Uint8Array.from(bytes)],{type});
async function openPack(file:File):Promise<{files:Files;meta:Record<string,unknown>}>{
 if(file.size>MAX_PACK)throw new Error("Archive trop volumineuse. Importe chaque guide séparément.");
 const files=await extract(new Uint8Array(await file.arrayBuffer()));
 if(!files["manifest.json"]||files["manifest.json"].length>8192)throw new Error("Manifeste absent ou invalide.");
 let meta:unknown;
 try{meta=JSON.parse(new TextDecoder().decode(files["manifest.json"]));}catch{throw new Error("Manifeste invalide.");}
 if(!meta||typeof meta!=="object"||Array.isArray(meta))throw new Error("Manifeste invalide.");
 return {files,meta:meta as Record<string,unknown>};
}
function prepare(meta:GuideMeta,files:Files):Prepared{
 const guide=PRIVATE_GUIDES.find(g=>g.id===meta.id);
 if(!guide||meta.pages!==guide.pages)throw new Error("Guide MSS non reconnu.");
 const pdf=files["guide.pdf"];
 if(!pdf||new TextDecoder().decode(pdf.subarray(0,5))!=="%PDF-")throw new Error("PDF absent ou invalide.");
 if(Object.keys(files).length!==guide.pages+1)throw new Error("Nombre de pages incorrect.");
 for(let p=1;p<=guide.pages;p++){
  const image=files["pages/"+p+".webp"];
  if(!image||image.length>8*1024*1024||new TextDecoder().decode(image.subarray(0,4))!=="RIFF"||new TextDecoder().decode(image.subarray(8,12))!=="WEBP")throw new Error("Page "+p+" absente ou invalide.");
 }
 return {id:guide.id,pages:guide.pages,edition:typeof meta.edition==="string"&&isApprovedGuideEdition(guide.id,meta.edition)?meta.edition:undefined,files};
}
function individual(files:Files,meta:GuideMeta):Prepared{
 if(meta.format!=="mss-private-guide-v1")throw new Error("Guide MSS non reconnu.");
 const assets=Object.fromEntries(Object.entries(files).filter(([name])=>name!=="manifest.json"));
 return prepare(meta,assets);
}
/** Validate every entry before opening a single write transaction. No partial batch on a bad file/quota. */
async function writeGuides(guides:Prepared[],remote?:{id:string;version:string}):Promise<void>{
 const db=await openDb();
 try{
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction(STORE,"readwrite"),store=tx.objectStore(STORE);
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error("Stockage local indisponible."));
   tx.onerror=()=>reject(tx.error);
   try{
    for(const g of guides){
     const prefix=remote?remotePrefix(g.id):g.id;
     store.put({key:prefix+":pdf",blob:toBlob(g.files["guide.pdf"]!,"application/pdf")});
     for(let p=1;p<=g.pages;p++)store.put({key:prefix+":"+p,blob:toBlob(g.files["pages/"+p+".webp"]!,"image/webp")});
     store.put({key:prefix+":meta",pages:g.pages,version:remote?.version,edition:remote?undefined:g.edition});
    }
   }catch(error){try{tx.abort();}catch{}reject(error);}
  });
 }finally{db.close();}
}
export async function importGuidePack(file:File,remote?:{id:string;version:string}):Promise<string>{
 const {files,meta}=await openPack(file),g=individual(files,meta);
 if(remote&&remote.id!==g.id)throw new Error("Guide téléchargé incorrect.");
 await writeGuides([g],remote);return g.id;
}
export async function importLocalGuideFile(file:File):Promise<string[]>{
 const {files,meta}=await openPack(file);
 if(meta.format==="mss-private-guide-v1"){
  const g=individual(files,meta);await writeGuides([g]);return [g.id];
 }
 if(meta.format!=="mss-private-guides-bundle-v1"||!Array.isArray(meta.guides)||!meta.guides.length||meta.guides.length>PRIVATE_GUIDES.length)throw new Error("Lot de guides MSS non reconnu.");
 const seen=new Set<string>(),guides:Prepared[]=[];let count=1;
 for(const row of meta.guides){
  if(!row||typeof row!=="object"||typeof row.id!=="string"||seen.has(row.id))throw new Error("Manifeste du lot invalide.");
  const prefix=row.id+"/",assets=Object.fromEntries(Object.entries(files).filter(([name])=>name.startsWith(prefix)).map(([name,value])=>[name.slice(prefix.length),value]));
  const g=prepare(row,assets);seen.add(g.id);guides.push(g);count+=Object.keys(assets).length;
 }
 if(count!==Object.keys(files).length)throw new Error("Fichiers inattendus dans le lot.");
 await writeGuides(guides);return guides.map(g=>g.id);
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
