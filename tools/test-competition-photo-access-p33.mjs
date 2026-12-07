import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash,webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
let ts;try{ts=require('typescript');}catch{ts=require(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim()+'/typescript');}
const root=new URL('../',import.meta.url);
const hash=async t=>createHash('sha256').update(t).digest('hex');
const PUBLIC_ID='tour-public-12345678-1234-1234-1234-123456789abc';
const OTHER_ID='tour-public-22345678-1234-1234-1234-123456789abc';
const MATCH='match-1';const OWNER_KEY='abcd1234'.repeat(9);
const PHOTO='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const record={secretHash:await hash(OWNER_KEY),matches:[{id:MATCH}]};
const readRecord=async(_env,id)=>(id===PUBLIC_ID||id===OTHER_ID)?JSON.stringify(record):null;
const contexts={crypto:webcrypto,Response,Request,URL,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,Promise,Date,JSON,String,Number,Boolean,Blob,Map,Set};
let tests=0;
const ok=(b,msg)=>{assert.ok(b,msg);tests++;};
function load(path,resolve){const source=readFileSync(new URL(path,root),'utf8');const compiled=ts.transpileModule(source,{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});ok(!(compiled.diagnostics||[]).some(e=>e.category===ts.DiagnosticCategory.Error),`transpile ${path}: ${(compiled.diagnostics||[]).map(d=>ts.flattenDiagnosticMessageText(d.messageText, ' ')).join('; ')}`);const exports={};runInNewContext(compiled.outputText,{...contexts,exports,require:resolve},{filename:path});return exports;}
const helper=load('src/lib/server/evidenceAccess.ts',()=>({}));
const baseLib={readRecord,sha:hash};
const resolver=(id)=>id.includes('evidenceAccess')?helper:id.includes('evidenceAccount')?{verifyEvidenceAccount:async()=>null}:baseLib;
const photos=load('functions/api/public-competitions/[id]/photos/[[path]].ts',resolver);
const access=load('functions/api/public-competitions/[id]/photo-access.ts',resolver);
class MemoryR2 {
 rows=new Map();
 object(key,row){return {key,size:row.bytes.byteLength,customMetadata:row.customMetadata,httpMetadata:row.httpMetadata,body:new Blob([row.bytes]).stream(),arrayBuffer:async()=>row.bytes,text:async()=>new TextDecoder().decode(row.bytes),json:async()=>JSON.parse(new TextDecoder().decode(row.bytes))};}
 async get(key){const row=this.rows.get(key);return row?this.object(key,row):null;}
 async head(key){return this.get(key);}
 async put(key,value,metadata={}){const bytes=typeof value==='string'?new TextEncoder().encode(value):typeof value.arrayBuffer==='function'?new Uint8Array(await value.arrayBuffer()):new Uint8Array(value);this.rows.set(key,{bytes,customMetadata:metadata.customMetadata||{},httpMetadata:metadata.httpMetadata||{}});}
 async delete(key){this.rows.delete(key);}
 async list({prefix}){return {objects:[...this.rows].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>this.object(key,row)),truncated:false};}
}
const env={USER_DATA_BUCKET:new MemoryR2()};
async function invoke(type,method,{id=PUBLIC_ID,photoId='',token='',owner=false,body=null,mime='image/jpeg'}={}){
 const url=`https://example.test/api/public-competitions/${id}/photos/${type==='photos'?(photoId+'?matchId='+MATCH):'../photo-access'}`;
 const headers={};if(owner)headers['x-competition-publish-key']=OWNER_KEY;
 if(token)headers['x-competition-evidence-key']=token;
 if(method==='PUT')Object.assign(headers,{'content-type':mime,'x-mss-photo-name':'score.jpg'});
 if(method==='POST'||method==='DELETE'&&type==='access'||method==='PATCH')headers['content-type']='application/json';
 const funcs=type==='access'?access:photos;
 const response=await funcs[`onRequest${method[0]+method.slice(1).toLowerCase()}`]({request:new Request(url,{method,headers,body}),params:{id,path:photoId?[photoId]:[]},env});
 return response;
}
const bytes=new Uint8Array([0xff,0xd8,0xff,0xe0,0x01,0x02]);
let r=await invoke('access','POST',{body:JSON.stringify({label:'Alice',role:'reader',days:7,accountRequired:false})});ok(r.status===403,'spectator cannot create invites');
r=await invoke('access','POST',{owner:true,body:JSON.stringify({label:'Alice',role:'reader',days:7,accountRequired:false})});ok(r.status===201,'owner creates read invite');const invite=await r.json();ok(/^mssphoto\./.test(invite.token),'strong invitation returned once');
r=await invoke('access','GET',{owner:true});let list=await r.json();ok(list.grants.length===1 && !JSON.stringify(list).includes('tokenHash'),'listing never returns token hash');
r=await invoke('access','GET',{token:invite.token});ok(r.status===200 && (await r.json()).role==='reader','viewer activates');
r=await invoke('photos','PUT',{owner:true,photoId:PHOTO,body:bytes});ok(r.status===201,'owner uploads private');
r=await invoke('photos','GET',{photoId:PHOTO});ok(r.status===403,'public cannot read private');
r=await invoke('photos','GET',{token:invite.token,photoId:PHOTO});ok(r.status===200,'reader can retrieve private photo');
r=await invoke('photos','GET',{token:invite.token});ok((await r.json()).photos.length===1,'reader can list private');
r=await invoke('photos','PUT',{token:invite.token,photoId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',body:bytes});ok(r.status===403,'reader cannot upload');
r=await invoke('photos','PATCH',{token:invite.token,photoId:PHOTO,body:JSON.stringify({published:true})});ok(r.status===403,'reader cannot publish');
r=await invoke('photos','DELETE',{token:invite.token,photoId:PHOTO});ok(r.status===403,'reader cannot delete');
r=await invoke('access','POST',{owner:true,body:JSON.stringify({label:'Bob',role:'contributor',days:1,accountRequired:false})});const contrib=await r.json();ok(r.status===201,'contributor invite');
const PHOTO_B='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
r=await invoke('photos','PUT',{token:contrib.token,photoId:PHOTO_B,body:bytes});ok(r.status===201,'contributor can upload');
r=await invoke('photos','GET');ok((await r.json()).photos.length===0,'guest uploaded photo private by default');
r=await invoke('photos','PUT',{token:contrib.token,photoId:PHOTO_B,body:bytes});ok(r.status===403,'contributor cannot replace existing');
r=await invoke('photos','PATCH',{token:contrib.token,photoId:PHOTO_B,body:JSON.stringify({published:true})});ok(r.status===403,'contributor cannot publish');
r=await invoke('photos','DELETE',{token:contrib.token,photoId:PHOTO_B});ok(r.status===403,'contributor cannot delete');
r=await invoke('photos','PUT',{id:OTHER_ID,owner:true,photoId:PHOTO_B,body:bytes});ok(r.status===201,'control photo exists in second tournament');
r=await invoke('photos','GET',{id:OTHER_ID,token:contrib.token,photoId:PHOTO_B});ok(r.status===403,'grant scoped to one tournament');
r=await invoke('access','DELETE',{owner:true,body:JSON.stringify({id:invite.grant.id})});ok(r.status===200,'owner revokes invite');
r=await invoke('photos','GET',{token:invite.token,photoId:PHOTO});ok(r.status===403,'revocation immediately blocks private read');
r=await invoke('photos','GET',{token:contrib.token,photoId:PHOTO_B});ok(r.status===200,'other collaborator retained');
r=await invoke('access','GET',{token:invite.token});ok(r.status===403,'revoked token activation rejected');
r=await invoke('access','POST',{owner:true,body:JSON.stringify({label:'X',role:'owner',days:1})});ok(r.status===400,'no elevation to owner');
r=await invoke('access','POST',{owner:true,body:JSON.stringify({label:'X',role:'reader',days:365})});ok(r.status===400,'max expiry enforced');
r=await invoke('access','DELETE',{token:contrib.token,body:JSON.stringify({id:contrib.grant.id})});ok(r.status===403,'guests cannot revoke tokens');
// Expiration rejects prior valid tokens and is independent of the browser session.
const grantObjectKey=helper.mediaGrantKey(PUBLIC_ID,contrib.grant.id);
const saved=await env.USER_DATA_BUCKET.get(grantObjectKey);
const expired={...await saved.json(),expiresAt:Date.now()-1};
await env.USER_DATA_BUCKET.put(grantObjectKey,JSON.stringify(expired));
r=await invoke('photos','GET',{token:contrib.token,photoId:PHOTO_B});ok(r.status===403,'expired grants cannot read private photos');
r=await invoke('access','GET',{token:contrib.token});ok(r.status===403,'expired grants cannot be reactivated');
for(const file of ['src/lib/tournaments/matchMedia.ts','src/components/tournament/MatchEvidencePanel.tsx','src/components/tournament/MatchPhotoAccess.tsx','src/components/tournament/MatchDetailCard.tsx','src/pages/TournamentView.tsx']){
 const compiled=ts.transpileModule(readFileSync(new URL(file,root),'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
 ok(!(compiled.diagnostics||[]).some(e=>e.category===ts.DiagnosticCategory.Error),`syntax ${file}`);
}
const app=readFileSync(new URL('src/components/tournament/MatchEvidencePanel.tsx',root),'utf8');
ok(app.includes('onMatchConnectImport(content)'),'match connect import still passes through validator');
ok(app.includes('onApply(edited)'),'OCR remains manual');
console.log(`P33: ${tests} targeted security, authorization and regression assertions passed.`);
