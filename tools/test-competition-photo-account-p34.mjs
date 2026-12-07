import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash,webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
let ts; try{ts=require('typescript');}catch{ts=require(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim()+'/typescript');}
const root=new URL('../',import.meta.url),h=async x=>createHash('sha256').update(x).digest('hex');
const ID='tour-public-12345678-1234-1234-1234-123456789abc';
const OTHER='tour-public-22345678-1234-1234-1234-123456789abc';
const USER_A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER='abcd1234'.repeat(9);
const MATCH='match-1';
const PHOTO='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const snapshot={secretHash:await h(OWNER),matches:[{id:MATCH}],tournament:{name:'MSS Tournoi'}};
const readRecord=async(_,id)=>(id===ID||id===OTHER)?JSON.stringify(snapshot):null;
const expected={crypto:webcrypto,Response,Request,URL,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,Promise,Date,JSON,String,Number,Boolean,Blob,Map,Set,AbortSignal,fetch};
let count=0;
function ok(condition,msg){assert.ok(condition,msg);count++;}
function load(path,resolve,extra={}){
 const source=readFileSync(new URL(path,root),'utf8');
 const compiled=ts.transpileModule(source,{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
 ok(!(compiled.diagnostics||[]).some(e=>e.category===ts.DiagnosticCategory.Error),`compile ${path}: ${(compiled.diagnostics||[]).map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; ')}`);
 const exports={};runInNewContext(compiled.outputText,{...expected,...extra,exports,require:resolve},{filename:path});return exports;
}
const helper=load('src/lib/server/evidenceAccess.ts',()=>({}));
const accounts={verifyEvidenceAccount:async(_env,req)=>{
 const auth=req.headers.get('authorization');return auth==='Bearer valid-A-token'?{id:USER_A,email:'a@example.org'}:auth==='Bearer valid-B-token'?{id:USER_B,email:'b@example.org'}:null;
}};
const resolver=id=>id.includes('evidenceAccess')?helper:id.includes('evidenceAccount')?accounts:{readRecord,sha:h};
const access=load('functions/api/public-competitions/[id]/photo-access.ts',resolver);
const photos=load('functions/api/public-competitions/[id]/photos/[[path]].ts',resolver);
class MemoryR2 {
 rows=new Map();counter=0;
 object(key,row){return {key,etag:row.etag,size:row.bytes.byteLength,customMetadata:row.customMetadata,httpMetadata:row.httpMetadata,body:new Blob([row.bytes]).stream(),arrayBuffer:async()=>row.bytes,text:async()=>new TextDecoder().decode(row.bytes),json:async()=>JSON.parse(new TextDecoder().decode(row.bytes))};}
 async get(key){const row=this.rows.get(key);return row?this.object(key,row):null;}
 async head(key){return this.get(key);}
 async put(key,value,metadata={}){
  const exists=this.rows.get(key);
  if(metadata.onlyIf && ('etagMatches' in metadata.onlyIf) && (!exists || exists.etag!==metadata.onlyIf.etagMatches))return null;
  if(metadata.onlyIf && metadata.onlyIf.etagDoesNotMatch==='*' && exists)return null;
  const bytes=typeof value==='string'?new TextEncoder().encode(value):typeof value.arrayBuffer==='function'?new Uint8Array(await value.arrayBuffer()):new Uint8Array(value);
  const etag=String(++this.counter);
  this.rows.set(key,{bytes,etag,customMetadata:metadata.customMetadata||{},httpMetadata:metadata.httpMetadata||{}});
  return {etag};
 }
 async delete(key){this.rows.delete(key);}
 async list({prefix}){return {objects:[...this.rows].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>this.object(key,row)),truncated:false};}
}
const env={USER_DATA_BUCKET:new MemoryR2()};
async function call(type,method,{id=ID,account='',owner=false,token='',photoId='',body=null}={}){
 const headers={};if(owner)headers['x-competition-publish-key']=OWNER;
 if(token)headers['x-competition-evidence-key']=token;
 if(account)headers['authorization']=account==='a'?'Bearer valid-A-token':'Bearer valid-B-token';
 if(body && method==='PUT')Object.assign(headers,{'content-type':'image/jpeg','x-mss-photo-name':'score.jpg'});
 else if(body)headers['content-type']='application/json';
 const url=`https://example.test/api/public-competitions/${id}/${type==='photos'?'photos/'+photoId+'?matchId='+MATCH:'photo-access'}`;
 return (type==='photos'?photos:access)[`onRequest${method[0]+method.slice(1).toLowerCase()}`]({env,params:{id,path:photoId?[photoId]:[]},request:new Request(url,{method,headers,body})});
}
const bytes=new Uint8Array([0xff,0xd8,0xff,0xe0,0x01,0x02]);
let res=await call('access','POST',{owner:true,body:JSON.stringify({label:'Alice',role:'reader',days:7})});
ok(res.status===201,'creates default personal invite');let invite=await res.json();
ok(invite.grant.accountRequired===true,'invitation bound to account by default');
res=await call('access','GET',{token:invite.token});let result=await res.json();
ok(result.requiresAccount===true,'token preflight requires account');
res=await call('access','POST',{body:JSON.stringify({action:'claim',token:invite.token})});
ok(res.status===401,'anonymous cannot claim');
res=await call('access','POST',{account:'a',body:JSON.stringify({action:'claim',token:invite.token})});
ok(res.status===200 && (await res.json()).role==='reader','account A claims once');
res=await call('access','GET',{account:'a'});
ok(res.status===200 && (await res.json()).account===true,'same account on different device needs no token');
res=await call('access','POST',{account:'b',body:JSON.stringify({action:'claim',token:invite.token})});
ok(res.status===403,'second account cannot steal used invite');
res=await call('access','GET',{token:invite.token});
ok(res.status===403,'raw token cannot act as bearer after account binding');
res=await call('access','GET',{account:'b'});
ok(res.status===403,'uninvited account cannot read');
res=await call('photos','PUT',{owner:true,photoId:PHOTO,body:bytes});
ok(res.status===201,'owner uploads private photo');
res=await call('photos','GET',{account:'a',photoId:PHOTO});
ok(res.status===200,'bound account reads private photo');
res=await call('photos','GET',{account:'b',photoId:PHOTO});
ok(res.status===403,'other account denied private photo');
res=await call('photos','GET',{photoId:PHOTO,token:invite.token});
ok(res.status===403,'leaked token cannot fetch private photo');
res=await call('photos','PUT',{account:'a',photoId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',body:bytes});
ok(res.status===403,'reader cannot upload');
// Regression: an already linked reader must still be able to claim a *new* contributor grant.
res=await call('access','POST',{owner:true,body:JSON.stringify({label:'Alice promotion',role:'contributor',days:7})});
const upgrade=await res.json();
res=await call('access','GET',{account:'a',token:upgrade.token});
ok(res.status===200 && (await res.json()).requiresAccount===true,'new account invite is not swallowed by existing reader access');
res=await call('access','POST',{account:'a',body:JSON.stringify({action:'claim',token:upgrade.token})});
ok(res.status===200 && (await res.json()).role==='contributor','account A upgrades to contributor');
res=await call('access','DELETE',{owner:true,body:JSON.stringify({id:upgrade.grant.id})});
ok(res.status===200,'owner revokes just the elevated role');
res=await call('access','GET',{account:'a'});
ok(res.status===200 && (await res.json()).role==='reader','revoking upgrade restores previous reader access');
res=await call('access','POST',{owner:true,body:JSON.stringify({label:'Bob',role:'contributor',days:7})});const contrib=await res.json();
res=await call('access','POST',{account:'b',body:JSON.stringify({action:'claim',token:contrib.token})});
ok(res.status===200,'contributor claim');
const PHOTO_B='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
res=await call('photos','PUT',{account:'b',photoId:PHOTO_B,body:bytes});
ok(res.status===201,'bound contributor adds photo');
res=await call('photos','GET',{photoId:PHOTO_B});
ok(res.status===403,'contributed photo private by default');
res=await call('photos','PUT',{account:'b',photoId:PHOTO_B,body:bytes});
ok(res.status===403,'contributor cannot replace existing');
res=await call('photos','PATCH',{account:'b',photoId:PHOTO_B,body:JSON.stringify({published:true})});
ok(res.status===403,'contributor cannot publish');
res=await call('photos','DELETE',{account:'b',photoId:PHOTO_B});
ok(res.status===403,'contributor cannot delete');
res=await call('photos','GET',{account:'b',id:OTHER,photoId:PHOTO_B});
ok(res.status===404||res.status===403,'bound grant scoped to one competition');
res=await call('access','GET',{owner:true});let list=await res.json();
ok(list.grants.length===2 && !JSON.stringify(list).includes('tokenHash'),'owner list has no hashes');
ok(list.grants.some(g=>g.id===invite.grant.id && g.boundUserId===USER_A),'bound user ID visible to owner');
res=await call('access','DELETE',{owner:true,body:JSON.stringify({id:invite.grant.id})});
ok(res.status===200,'owner revokes account grant');
res=await call('photos','GET',{account:'a',photoId:PHOTO});
ok(res.status===403,'revocation immediately effective on account');
const grantKey=helper.mediaGrantKey(ID,contrib.grant.id);
const stored=await env.USER_DATA_BUCKET.get(grantKey);
await env.USER_DATA_BUCKET.put(grantKey,JSON.stringify({...await stored.json(),expiresAt:Date.now()-1}));
res=await call('photos','GET',{account:'b',photoId:PHOTO_B});
ok(res.status===403,'expired account grant denied');
// Verify actual GoTrue-based identity validation, independently of these server route fixtures.
const verifiedToken='A'.repeat(48);
const authTool=load('src/lib/server/evidenceAccount.ts',()=>({}),{fetch:async(url,request)=>{
 ok(String(url).includes('/auth/v1/user'),'Supabase /auth/v1/user endpoint verified');
 ok(request.headers.authorization===`Bearer ${verifiedToken}`,'Supabase receives the provided bearer');
 return new Response(JSON.stringify({id:USER_A,email:'alice@example.org'}),{status:200,headers:{'content-type':'application/json'}});
}});
const verified=await authTool.verifyEvidenceAccount({SUPABASE_URL:'https://demo.supabase.co',SUPABASE_ANON_KEY:'test-anon'},new Request('https://example.test',{headers:{authorization:`Bearer ${verifiedToken}`}}));
ok(verified?.id===USER_A,'validated Supabase user result');
const invalid=await authTool.verifyEvidenceAccount({SUPABASE_URL:'https://evil.example.com',SUPABASE_ANON_KEY:'test-anon'},new Request('https://example.test',{headers:{authorization:`Bearer ${verifiedToken}`}}));
ok(invalid===null,'JWT never sent to untrusted host');
for(const file of ['src/lib/server/evidenceAccount.ts','src/lib/server/evidenceAccess.ts','src/lib/tournaments/matchMedia.ts','src/components/tournament/MatchPhotoAccess.tsx','src/components/tournament/MatchEvidencePanel.tsx','src/pages/TournamentView.tsx']){
 const source=readFileSync(new URL(file,root),'utf8');
 const compiled=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
 ok(!(compiled.diagnostics||[]).some(e=>e.category===ts.DiagnosticCategory.Error),`client/server syntax: ${file}`);
}
console.log(`P34: ${count} account binding, revocation, privacy, compatibility and source syntax assertions passed.`);
