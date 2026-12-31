import { getAccountScopeId } from './accountScope';
import { getMediaVaultV2RefRevision, resolveMediaVaultV2DataUrl } from '../data/mediaVaultV2';
import { getAvatarCacheFast } from './avatarCache';
import { profileAvatarMediaKey, readLocalUserMediaFallback, resolveUserMediaFallback } from './userMediaFallback';
import { resolveRuntimeMediaUrl } from './serverConfig';

export type X01ReportParticipant = {id:string;name?:string;color?:string;avatarUrl?:string|null;profileId?:string|null;revision?:number|null;metrics?:{label:string;value:string}[]};
export async function resolveX01ReportAvatar(p:X01ReportParticipant):Promise<string|null>{
  const id=p.profileId;
  const owner=getAccountScopeId();
  if(id&&owner){
    const key=profileAvatarMediaKey(id);
    try {
      const revision=await getMediaVaultV2RefRevision(key,owner);
      if(revision&&revision>=(p.revision??0)){
        const url=await resolveMediaVaultV2DataUrl(key,owner);
        if(owner===getAccountScopeId()&&url)return url;
      }
    } catch {}
  }
  if(owner!==getAccountScopeId())return null;
  const cached=id?getAvatarCacheFast(id):null;
  const fresh=cached&&Number(cached.avatarUpdatedAt||0)>=(p.revision??0);
  let url=(fresh?(cached?.avatarThumbDataUrl||cached?.avatarDataUrl):null)||p.avatarUrl||(id?await readLocalUserMediaFallback(profileAvatarMediaKey(id)).catch(()=>null):null);
  if(!url&&id&&owner===getAccountScopeId())url=await resolveUserMediaFallback(profileAvatarMediaKey(id),"",{kind:"profile_avatar"}).catch(()=>null);
  if(owner!==getAccountScopeId())return null;
  return url?url.startsWith('/media/')?resolveRuntimeMediaUrl(url):url:null;
}
