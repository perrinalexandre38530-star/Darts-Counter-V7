import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
let ts;
try { ts=require('typescript'); } catch { ts=require(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim()+'/typescript'); }
const base=new URL('../',import.meta.url);
const source=readFileSync(new URL('functions/api/public-competitions/[id]/photos/[[path]].ts',base),'utf8');
const compiled=ts.transpileModule(source,{fileName:'evidence.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const KEY='secure-publish-key-'+('abcdef'.repeat(12));
const hash=(raw)=>createHash('sha256').update(raw).digest('hex');
const PUBLIC_ID='tour-public-12345678-1234-1234-1234-123456789abc';
const MATCH_ID='match_123';
const PHOTO_ID='aabbccdd-1234-4321-1234-123456789abc';
const SECRET_HASH=hash(KEY);
const record=JSON.stringify({secretHash:SECRET_HASH,matches:[{id:MATCH_ID}]});
const helperSource=readFileSync(new URL('src/lib/server/evidenceAccess.ts',base),'utf8');
const helperCompiled=ts.transpileModule(helperSource,{fileName:'evidenceAccess.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const helperExports={};
runInNewContext(helperCompiled,{exports:helperExports,require,Date,JSON,String,Number,Boolean,Array,Promise,Map});
const exports={};
runInNewContext(compiled,{
  exports,require:(id)=>id.includes('evidenceAccess')?helperExports:id.includes('evidenceAccount')?{verifyEvidenceAccount:async()=>null}:({readRecord:async(_env,id)=>id===PUBLIC_ID?record:null,sha:async(raw)=>hash(raw)}),
  Response,Request,URL,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,Promise,Date,JSON,String,Number,Boolean,
},{filename:'functions/api/public-competitions/[id]/photos/[[path]].ts'});
class MemoryR2 {
  rows=new Map();
  async get(key){const item=this.rows.get(key);return item?this.object(key,item):null;}
  async head(key){const item=this.rows.get(key);return item?this.object(key,item):null;}
  object(key,row){return {key,size:row.bytes.byteLength,customMetadata:row.customMetadata,httpMetadata:row.httpMetadata,body:new Blob([row.bytes]).stream(),arrayBuffer:async()=>row.bytes};}
  async put(key,value,metadata={}){
    const bytes=typeof value.arrayBuffer==='function'?await value.arrayBuffer():value;
    this.rows.set(key,{bytes,customMetadata:metadata.customMetadata||{},httpMetadata:metadata.httpMetadata||{}});
  }
  async delete(key){this.rows.delete(key);}
  async list({prefix}){return {objects:[...this.rows].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>this.object(key,row)),truncated:false};}
}
const bucket=new MemoryR2();
const env={USER_DATA_BUCKET:bucket};
const baseURL=`https://test.local/api/public-competitions/${PUBLIC_ID}/photos`;
const validJpeg=new Uint8Array([0xff,0xd8,0xff,0xe0,0x01,0x02]);
async function call(method,{owner=false,matchId=MATCH_ID,photoId='',body=null,mime='image/jpeg'}={}){
  const url=`${baseURL}/${photoId}?matchId=${encodeURIComponent(matchId)}`;
  const headers={};if(owner)headers['x-competition-publish-key']=KEY;
  if(method==='PUT')Object.assign(headers,{'content-type':mime,'x-mss-photo-name':'feuille%20match.jpg'});
  if(method==='PATCH')headers['content-type']='application/json';
  const request=new Request(url,{method,headers,body});
  const func=({GET:exports.onRequestGet,PUT:exports.onRequestPut,PATCH:exports.onRequestPatch,DELETE:exports.onRequestDelete})[method];
  const response=await func({request,env,params:{id:PUBLIC_ID,path:photoId?[photoId]:[]}});
  return response;
}
let n=0;
function ok(condition,msg){assert.ok(condition,msg);n++;}
let r=await call('PUT',{body:validJpeg,photoId:PHOTO_ID});ok(r.status===403,'spectator cannot upload');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:validJpeg,mime:'image/svg+xml'});ok(r.status===415,'SVG blocked');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:validJpeg,matchId:'other'});ok(r.status===404,'match must belong to snapshot');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:validJpeg});ok(r.status===201,'private upload works');
r=await call('GET',{photoId:PHOTO_ID});ok(r.status===403,'spectator cannot read private photo');
r=await call('GET');ok((await r.json()).photos.length===0,'spectator cannot list private photo');
r=await call('GET',{owner:true});let list=await r.json();ok(list.photos.length===1 && !list.photos[0].published,'owner can list private');
r=await call('PATCH',{photoId:PHOTO_ID,body:JSON.stringify({published:true})});ok(r.status===403,'spectator cannot publish');
r=await call('PATCH',{owner:true,photoId:PHOTO_ID,body:JSON.stringify({published:true})});ok(r.status===200,'owner explicitly publishes');
r=await call('GET',{photoId:PHOTO_ID});ok(r.status===200 && (await r.arrayBuffer()).byteLength===validJpeg.byteLength,'public photo becomes readable');
r=await call('GET');list=await r.json();ok(list.photos.length===1 && list.photos[0].published,'spectator sees metadata for published photos');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:validJpeg});ok(r.status===200,'idempotent reupload');
r=await call('GET');list=await r.json();ok(list.photos[0].published,'resync preserves publication state');
r=await call('PATCH',{owner:true,photoId:PHOTO_ID,body:JSON.stringify({published:false})});ok(r.status===200,'owner can revoke publication');
r=await call('GET',{photoId:PHOTO_ID});ok(r.status===403,'revocation takes effect immediately');
r=await call('DELETE',{photoId:PHOTO_ID});ok(r.status===403,'spectator cannot delete');
r=await call('DELETE',{owner:true,photoId:PHOTO_ID});ok(r.status===200,'owner deletes cloud photo');
r=await call('GET',{owner:true});ok((await r.json()).photos.length===0,'deleted file no longer listed');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:new Uint8Array([1,2,3,4])});ok(r.status===415,'fake JPEG rejected');
r=await call('PUT',{owner:true,photoId:PHOTO_ID,body:new Uint8Array(4*1024*1024+1)});ok(r.status===413,'oversize file rejected');
for(const file of ['src/components/tournament/MatchEvidencePanel.tsx','src/components/tournament/MatchDetailCard.tsx','src/pages/TournamentView.tsx','src/lib/tournaments/matchMedia.ts','src/lib/tournaments/publicSpectator.ts']){
  const text=readFileSync(new URL(file,base),'utf8');
  const out=ts.transpileModule(text,{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  const errors=(out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
  ok(!errors.length,`${file}: ${errors.map(e=>ts.flattenDiagnosticMessageText(e.messageText,' '))}`);
}
const panel=readFileSync(new URL('src/components/tournament/MatchEvidencePanel.tsx',base),'utf8');
ok(panel.includes('onMatchConnectImport(content)'),'match connect routing retained');
ok(panel.includes('onApply(edited)'),'OCR still requires manual result approval');
ok(panel.includes('window.confirm'),'public photo requires explicit confirmation');
console.log(`P32: ${n} successful API security, remote evidence and syntax checks.`);
