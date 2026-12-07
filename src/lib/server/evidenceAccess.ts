/** P33: short-lived, revocable photo-only access. No tournament publication key is delegated. */
export const MEDIA_ROOT = 'public-competitions/v1/';
export const MEDIA_PUBLIC_ID = /^tour-public-[\da-f-]{36}$/i;
export const MEDIA_GRANT_ID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const MEDIA_TOKEN = /^mssphoto\.([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\.([\da-f]{64})$/i;
export type MediaRole = 'reader'|'contributor';
export type MediaGrant = {id:string; label:string; role:MediaRole; createdAt:number; expiresAt:number; tokenHash:string; accountRequired?:boolean; boundUserId?:string};
export const mediaGrantKey = (publicId:string,grantId:string) => `${MEDIA_ROOT}${publicId}/evidence-grants/${grantId}`;
export const mediaGrantPrefix = (publicId:string) => `${MEDIA_ROOT}${publicId}/evidence-grants/`;

/** A guest token grants photos only, never competition scores, metadata, or spectator publication. */
export async function resolveMediaRole(
  bucket:any, publicId:string, rawToken:string,
  hash:(token:string)=>Promise<string>, at=Date.now(),
):Promise<MediaRole|null>{
  if(!MEDIA_PUBLIC_ID.test(publicId))return null;
  const match=MEDIA_TOKEN.exec(String(rawToken||''));
  if(!match)return null;
  const obj=await bucket.get(mediaGrantKey(publicId,match[1].toLowerCase()));
  if(!obj)return null;
  let grant:MediaGrant;
  try {grant=await obj.json() as MediaGrant;} catch{return null;}
  if(grant.id!==match[1].toLowerCase() || !['reader','contributor'].includes(grant.role) || grant.accountRequired || grant.boundUserId)return null;
  if(!Number.isFinite(grant.expiresAt)||grant.expiresAt<=at)return null;
  if(grant.tokenHash!==await hash(rawToken))return null;
  return grant.role;
}

export async function listMediaGrants(bucket:any,publicId:string):Promise<MediaGrant[]>{
  const prefix=mediaGrantPrefix(publicId);
  const result:MediaGrant[]=[];
  let cursor:string|undefined;
  do {
    const page=await bucket.list({prefix,limit:100,cursor});
    // Never return token hashes to clients; parse the minimal record and strip them at the API boundary.
    for(const obj of page.objects){
      try{
        const entry=await bucket.get(obj.key);
        if(entry){const grant=await entry.json() as MediaGrant;if(MEDIA_GRANT_ID.test(grant.id))result.push(grant);}
      }catch{/* malformed grant ignored */}
    }
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  return result;
}

/** Each authenticated request resolves a currently valid, non-revoked account binding. */
export async function resolveAccountMediaRole(bucket:any,publicId:string,userId:string,at=Date.now()):Promise<MediaRole|null>{
  if(!MEDIA_PUBLIC_ID.test(publicId) || !MEDIA_GRANT_ID.test(userId))return null;
  const grants=await listMediaGrants(bucket,publicId);
  const active=grants.filter(g=>g.accountRequired && g.boundUserId===userId && g.expiresAt>at);
  return active.some(g=>g.role==='contributor')?'contributor':active.some(g=>g.role==='reader')?'reader':null;
}
/** One-time claim with conditional R2 write. A stolen token cannot access an already bound account. */
export async function bindMediaGrantToAccount(bucket:any,publicId:string,rawToken:string,userId:string,hash:(input:string)=>Promise<string>,at=Date.now()):Promise<MediaRole|null>{
  const match=MEDIA_TOKEN.exec(String(rawToken||''));
  if(!MEDIA_PUBLIC_ID.test(publicId) || !MEDIA_GRANT_ID.test(userId) || !match)return null;
  const key=mediaGrantKey(publicId,match[1].toLowerCase());
  const obj=await bucket.get(key);if(!obj)return null;
  let grant:MediaGrant;try{grant=await obj.json() as MediaGrant;}catch{return null;}
  if(!grant.accountRequired || grant.id!==match[1].toLowerCase() || grant.expiresAt<=at || grant.tokenHash!==await hash(rawToken))return null;
  if(grant.boundUserId && grant.boundUserId!==userId)return null;
  if(grant.boundUserId===userId)return grant.role;
  const saved=await bucket.put(key,JSON.stringify({...grant,boundUserId:userId}),{httpMetadata:{contentType:'application/json'},onlyIf:{etagMatches:obj.etag}});
  if(!saved)return null;
  return grant.role;
}
