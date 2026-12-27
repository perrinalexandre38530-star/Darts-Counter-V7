import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
import {inflateRawSync,crc32} from "node:zlib";
import {createHash} from "node:crypto";
// A minimal ZIP reader for the offline test only. Production continues to use fflate.
function unzipTest(bytes,options,callback){
 try{
  const b=Buffer.from(bytes);let e=b.length-22;
  while(e>=0&&b.readUInt32LE(e)!==0x06054b50)e--;
  if(e<0)throw Error("EOCD absent");
  let c=b.readUInt32LE(e+16);const out={};
  for(let i=0;i<b.readUInt16LE(e+10);i++){
   assert.equal(b.readUInt32LE(c),0x02014b50);
   const method=b.readUInt16LE(c+10),size=b.readUInt32LE(c+20),originalSize=b.readUInt32LE(c+24),nl=b.readUInt16LE(c+28),xl=b.readUInt16LE(c+30),cl=b.readUInt16LE(c+32),off=b.readUInt32LE(c+42),name=b.toString("utf8",c+46,c+46+nl);
   if(!options.filter||options.filter({name,size,originalSize,compression:method})){
    assert.equal(b.readUInt32LE(off),0x04034b50);
    const start=off+30+b.readUInt16LE(off+26)+b.readUInt16LE(off+28),part=b.subarray(start,start+size);
    const data=method===0?part:method===8?inflateRawSync(part):null;
    assert.ok(data&&data.length===originalSize);assert.equal(crc32(data),b.readUInt32LE(c+16));out[name]=data;
   }
   c+=46+nl+xl+cl;
  }
  callback(null,out);
 }catch(e){callback(e);}
}
function tinyZip(entries){
 const locals=[],central=[];let offset=0;
 for(const [name,value] of Object.entries(entries)){
  const n=Buffer.from(name),v=Buffer.from(value),l=Buffer.alloc(30),c=Buffer.alloc(46),crc=crc32(v);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt32LE(crc,14);l.writeUInt32LE(v.length,18);l.writeUInt32LE(v.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt32LE(v.length,20);c.writeUInt32LE(v.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  locals.push(l,n,v);central.push(c,n);offset+=l.length+n.length+v.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(entries).length,8);end.writeUInt16LE(Object.keys(entries).length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...locals,cd,end]);
}
let hasFflate=true;try{await import("fflate");}catch{hasFflate=false;}
globalThis.__awenaZipTest=unzipTest;
registerHooks({resolve(specifier,ctx,next){
 if(specifier==="fflate"&&!hasFflate)return {url:"data:text/javascript,export const unzip=globalThis.__awenaZipTest",shortCircuit:true};
 if(specifier==="./academyPrivateGuides"&&ctx.parentURL?.endsWith("academyPrivateGuideStore.ts"))return next(specifier+".ts",ctx);
 return next(specifier,ctx);
}});
let data=new Map(),failQuota=false;
globalThis.indexedDB={open(){
 const req={};queueMicrotask(()=>{req.result={
  close(){},
  transaction(_name,mode){
   const staged=new Map(data);let aborted=false;
   const tx={error:null,abort(){aborted=true;queueMicrotask(()=>tx.onabort?.());},objectStore(){return {
    get(k){const r={};queueMicrotask(()=>{r.result=data.get(k);r.onsuccess?.();});return r;},
    put(v){if(failQuota&&v.key.includes("programme"))throw new Error("Quota simulé");staged.set(v.key,v);},
    delete(k){staged.delete(k);}
   };}};
   if(mode==="readwrite")queueMicrotask(()=>{if(!aborted){data=staged;tx.oncomplete?.();}});
   return tx;
  }
 };req.onsuccess?.();});return req;
}};
const store=await import("../src/training/academy/academyPrivateGuideStore.ts");
const {isApprovedGuideEdition}=await import("../src/training/academy/academyPrivateGuides.ts");
const ids=["corps","defis","doubles","programme","suivi"],counts=[12,10,10,10,10];
const entries={};const manifest={format:"mss-private-guides-bundle-v1",guides:ids.map((id,i)=>({id,pages:counts[i],edition:id==="corps"?"mss-awena-corps-v5":"mss-awena-"+id+"-approved-v1"}))};
entries["manifest.json"]=JSON.stringify(manifest);
for(let i=0;i<ids.length;i++){
 entries[ids[i]+"/guide.pdf"]="%PDF-test-"+ids[i];
 for(let n=1;n<=counts[i];n++)entries[ids[i]+"/pages/"+n+".webp"]="RIFFxxxxWEBP"+n;
}
const file=(items)=>new File([tinyZip(items)],"test.zip",{type:"application/zip"});
assert.deepEqual(await store.importLocalGuideFile(file(entries)),ids);
assert.equal((await store.installedPrivateGuides()).length,5);
for(const [i,id] of ids.entries()){
 assert.ok(isApprovedGuideEdition(id,await store.localGuideEdition(id)));
 assert.equal(await (await store.getGuidePdf(id)).text(),"%PDF-test-"+id);
 assert.ok(await store.getGuidePage(id,counts[i]));
}
const snapshot=new Map(data);const missing={...entries};delete missing["programme/pages/10.webp"];
await assert.rejects(store.importLocalGuideFile(file(missing)));
assert.deepEqual(data,snapshot);
const surplus={...entries,"materiel/guide.pdf":"%PDF-unexpected"};await assert.rejects(store.importLocalGuideFile(file(surplus)));assert.deepEqual(data,snapshot);
const repeated={...entries,"manifest.json":JSON.stringify({...manifest,guides:[...manifest.guides,manifest.guides[0]]})};await assert.rejects(store.importLocalGuideFile(file(repeated)));assert.deepEqual(data,snapshot);
failQuota=true;await assert.rejects(store.importLocalGuideFile(file(entries)));assert.deepEqual(data,snapshot);failQuota=false;
const single={"manifest.json":JSON.stringify({format:"mss-private-guide-v1",id:"corps",pages:12,edition:"mss-awena-corps-v4"}),"guide.pdf":"%PDF-original-remote"};
for(let p=1;p<=12;p++)single["pages/"+p+".webp"]="RIFFxxxxWEBP"+p;
await store.importGuidePack(file(single),{id:"corps",version:"older"});
assert.equal(await (await store.getGuidePdf("corps",true)).text(),"%PDF-original-remote");
assert.equal(await store.localGuideEdition("corps"),"mss-awena-corps-v5");assert.equal(await store.remoteGuideVersion("corps"),"older");
assert.ok(isApprovedGuideEdition("corps","mss-awena-corps-v4"));assert.equal(isApprovedGuideEdition("materiel","mss-awena-materiel-approved-v1"),false);
await store.importLocalGuideFile(file(single));assert.equal(await store.localGuideEdition("corps"),"mss-awena-corps-v4");
if(process.argv[2]){
 const bytes=readFileSync(process.argv[2]);let raw;
 unzipTest(bytes,{},(e,result)=>{if(e)throw e;raw=result;});
 assert.deepEqual(await store.importLocalGuideFile(new File([bytes],"MSS_AWENA_5_GUIDES_VALIDES.zip")),ids);
 for(const id of ids){
  const pdf=Buffer.from(await (await store.getGuidePdf(id)).arrayBuffer());
  assert.equal(createHash("sha256").update(pdf).digest("hex"),createHash("sha256").update(raw[id+"/guide.pdf"]).digest("hex"));
 }
 console.log("PASS actual private bundle : five PDFs, 52 pages, stored byte-identically");
}
await store.removeGuide("corps");assert.equal(await store.localGuideEdition("corps"),undefined);assert.equal(await store.remoteGuideVersion("corps"),"older");
const panel=readFileSync(new URL("../src/training/academy/AcademyPrivateGuidesPanel.tsx",import.meta.url),"utf8");
assert.match(panel,/onlineGuide=approvedLocal\?undefined/);
assert.match(panel,/importLocalGuideFile\(file\)/);
assert.match(panel,/page===12&&localBody/);
console.log("PASS batch import, all-or-none validation/quota, remote isolation, individual legacy import, V5 preference, remove. Simulated IndexedDB; ZIP "+(hasFflate?"fflate":"offline adapter"));
