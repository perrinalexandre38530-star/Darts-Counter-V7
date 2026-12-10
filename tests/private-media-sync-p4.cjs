const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const crypto=require('node:crypto');
function load(path, imports, globals={}) {
 const exports={};
 const result=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,path);
 vm.runInNewContext(result.outputText,{exports,require:imports,console,Date,JSON,Map,Set,Event,CustomEvent,atob,Uint8Array,crypto:crypto.webcrypto,Blob,...globals});
 return exports;
}
const policy=load('src/lib/privateMediaSyncPolicy.ts',()=>{});
assert.equal(policy.mediaSyncAction(null,null),'none');
assert.equal(policy.mediaSyncAction({sha256:'a',revision_ms:10},null),'push');
assert.equal(policy.mediaSyncAction(null,{sha256:'a',revision_ms:10}),'pull');
assert.equal(policy.mediaSyncAction({sha256:'a',revision_ms:10},{sha256:'b',revision_ms:20}),'pull');
assert.equal(policy.mediaSyncAction({sha256:'a',revision_ms:30},{sha256:'b',revision_ms:20}),'push');
assert.equal(policy.mediaSyncAction({sha256:'a',revision_ms:20},{sha256:'b',revision_ms:20}),'pull');
assert.equal(policy.mediaSyncAction({sha256:'a',revision_ms:20},{sha256:'a',revision_ms:30}),'none');
assert.equal(policy.isPrivateMediaKey('profile_avatar:p1'),true);
assert.equal(policy.isPrivateMediaKey('user_image:unscoped'),false);
assert.equal(policy.validPrivateMediaDataUrl('data:image/svg+xml;base64,YQ=='),false);
assert.equal(policy.validPrivateMediaDataUrl('data:image/png;base64,'+'A'.repeat(800001)),false);
const mk=(bytes,rev)=>{const bin=Buffer.from(bytes);return {data_url:'data:image/png;base64,'+bin.toString('base64'),sha256:crypto.createHash('sha256').update(bin).digest('hex'),revision_ms:rev};};
const local=new Map(), remote=new Map();let owner='owner-a', pushes=0,pulls=0,reads=0,bodySizes=[];
const idx=(id,key)=>`${id}:${key}`;
const setLocal=(key,row,id=owner)=>local.set(idx(id,key),{...row,ownerUserId:id,blob:new Blob([Buffer.from(row.data_url.split(",")[1],"base64")]),byteLength:Buffer.from(row.data_url.split(",")[1],"base64").length});
const setRemote=(key,row,id=owner)=>remote.set(idx(id,key),{...row,media_key:key});
const getLocal=(key,id=owner)=>local.get(idx(id,key));
const supabase={auth:{getSession:async()=>({data:{session:{user:{id:owner}}}})},from:()=>({select:()=>({eq:(_,id)=>({limit:async()=>{reads++;return {data:[...remote].filter(([key])=>key.startsWith(id+':')).map(([,row])=>row)}}})})}),rpc:async(name,args)=>{
 assert.equal(args.p_owner,owner);
 const key=idx(owner,args.p_key);
 if(name.includes('read')) {pulls++;return {data:remote.get(key)||null};}
 pushes++;bodySizes.push(args.p_data?.length||0);
 const prior=remote.get(key); assert.equal(args.p_expected_sha,prior?.sha256||'');
 const existing=[...remote].find(([k,r])=>k.startsWith(owner+':')&&r.sha256===args.p_sha)?.[1];
 const next={media_key:args.p_key,sha256:args.p_sha,revision_ms:args.p_revision,data_url:args.p_data||existing?.data_url};
 assert.ok(next.data_url);remote.set(key,next);return {data:next};
}};
const events=[];
const sync=load('src/lib/privateMediaSync.ts',name=>{
 if(name.includes('supabaseClient'))return {supabase,isSupabaseRestCircuitOpen:()=>false};
 if(name.includes('accountScope'))return {getAccountScopeId:()=>owner};
 if(name.includes('offlineFirst'))return {shouldAttemptRemoteWork:()=>true};
 if(name.includes('privateMediaSyncPolicy'))return policy;
 if(name.includes('avatarCache'))return {setAvatarCache:()=>{}};
 if(name.includes('mediaVaultV2'))return {getMediaVaultV2AssetForKey:async(k,id)=>getLocal(k,id)||null,getMediaVaultV2RefRevision:async(k,id)=>getLocal(k,id)?.revision_ms||0,resolveMediaVaultV2DataUrl:async(k,id)=>getLocal(k,id)?.data_url||'',putMediaVaultV2DataUrl:async(input)=>setLocal(input.mediaKey,{...mk(Buffer.from(input.dataUrl.split(',')[1],'base64'),input.updatedAt)},input.ownerUserId)};
 throw Error(name);
},{window:{dispatchEvent:e=>events.push(e)},sessionStorage:{getItem:()=>null}});
(async()=>{
 const a=mk('first image',100),b=mk('new image',200);
 setLocal('profile_avatar:one',a);setRemote('profile_avatar:two',b);
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:one',true),a.data_url);
 assert.equal(pushes,1);
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:one',true),a.data_url);
 assert.equal(pushes,1);
 setLocal('team_logo:duplicate',a);
 assert.equal(await sync.reconcilePrivateMediaKey('team_logo:duplicate',true),a.data_url);
 assert.equal(bodySizes[1],0); // deduplicated ref-only upload
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:two',true),b.data_url);
 assert.equal(getLocal('profile_avatar:two').sha256,b.sha256);assert.equal(pulls,1);
 setLocal('profile_avatar:two',a);
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:two',true),b.data_url);assert.equal(pushes,2);
 // A dangling metadata reference is not proof of local pixels.
 getLocal('profile_avatar:two').blob=new Blob([]);
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:two',true),b.data_url);
 assert.ok(getLocal('profile_avatar:two').blob.size>0);
 const count=pushes; owner='owner-b';
 assert.equal(await sync.reconcilePrivateMediaKey('profile_avatar:one',true),'');assert.equal(pushes,count);
 assert.equal(await sync.reconcilePrivateMediaKey('user_image:unscoped',true),'');
 assert.ok(events.some(e=>e.detail?.source==='private-media-p4'));
 assert.equal(reads,2); // manifest shared for each account
 console.log('PASS P4: local/remote convergence, older version, no duplicate upload, content dedup, missing remote/local, equal version policy, image limits, account isolation, manifest reuse');
})().catch(error=>{console.error(error);process.exitCode=1;});
