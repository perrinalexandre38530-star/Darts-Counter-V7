import { supabase, isSupabaseRestCircuitOpen } from './supabaseClient';
import { getAccountScopeId } from './accountScope';
import { shouldAttemptRemoteWork } from './offlineFirstRuntime';
import { getMediaVaultV2AssetForKey, getMediaVaultV2RefRevision, listMediaVaultV2AccountRefs, putMediaVaultV2DataUrl, resolveMediaVaultV2DataUrl } from '../data/mediaVaultV2';
import { isPrivateMediaKey, mediaSyncAction, validPrivateMediaDataUrl, type MediaVersion } from './privateMediaSyncPolicy';

const TABLE = 'mss_private_media_refs_v1';
type Row = MediaVersion & { media_key: string };
type Manifest = { owner: string; rows: Map<string,Row>; at: number };
let manifest: Manifest | null = null;
let manifestPending: { owner: string; promise: Promise<Manifest> } | null = null;
let backoffOwner = '', backoffUntil = 0;
const inFlight = new Map<string,Promise<string>>();
const known = (owner: string) => owner === getAccountScopeId();
function ready(owner: string) {
  return known(owner) && shouldAttemptRemoteWork() && !isSupabaseRestCircuitOpen() &&
    (backoffOwner !== owner || Date.now() >= backoffUntil) &&
    (typeof sessionStorage === 'undefined' || sessionStorage.getItem('dc_cloud_restore_in_progress_v2') !== '1');
}
function pause(owner: string, error: any) {
  backoffOwner = owner;
  backoffUntil = Date.now() + (/QUOTA|42P01|PGRST20/i.test(String(error?.code || '')+' '+String(error?.message || error)) ? 300_000 : 60_000);
  if (known(owner)) window.dispatchEvent(new CustomEvent('msc:private-media-sync-status',{detail:{owner,state:'pending',error:String(error?.message || error)}}));
}
async function requireSession(owner: string) {
  const {data,error} = await supabase.auth.getSession();
  if (error || data.session?.user.id !== owner || !known(owner)) throw new Error('MSS_MEDIA_AUTH');
}
async function readManifest(owner: string): Promise<Manifest> {
  if (manifest?.owner === owner && Date.now()-manifest.at < 20_000) return manifest;
  if (manifestPending?.owner === owner) return manifestPending.promise;
  const promise = (async () => {
    await requireSession(owner);
    const result = await supabase.from(TABLE).select('media_key,sha256,revision_ms').eq('owner_user_id',owner).limit(401);
    if (result.error) throw result.error;
    if (!known(owner)) throw new Error('MSS_MEDIA_AUTH');
    const rows = new Map<string,Row>((result.data || []).map((r:any) => [String(r.media_key),{media_key:String(r.media_key),sha256:String(r.sha256),revision_ms:Number(r.revision_ms)}]));
    if (rows.size>400) throw new Error('MSS_MEDIA_QUOTA');
    return manifest = {owner,rows,at:Date.now()};
  })();
  manifestPending = {owner,promise};
  try { return await promise; } finally { if (manifestPending?.promise===promise) manifestPending=null; }
}
function invalidate(owner: string) { if (manifest?.owner===owner) manifest.at=0; }
async function localVersion(owner:string,key:string):Promise<MediaVersion|null> {
  const asset = await getMediaVaultV2AssetForKey(key,owner);
  const revision_ms = await getMediaVaultV2RefRevision(key,owner);
  // Bundled images are already available on every device; do not mirror them.
  const bundled = /^(?:\.\/)?\/?(?:assets|images)\//i.test(String(asset?.sourceUrl || ""));
  return asset?.ownerUserId===owner && revision_ms && !bundled && asset.blob instanceof Blob && asset.blob.size>0 && asset.blob.size===asset.byteLength ? {sha256:asset.sha256,revision_ms} : null;
}
async function imageHash(url:string) {
  const raw=atob(url.slice(url.indexOf(',')+1));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
function notify(owner:string,key:string) {
  if (known(owner)) window.dispatchEvent(new CustomEvent('dc-user-media-updated',{detail:{key,source:'private-media-p4'}}));
}
// Pull never uploads unscoped legacy pixels. Push reads only the authenticated V2 vault.
export async function reconcilePrivateMediaKey(key:string, allowPush=false):Promise<string> {
  const owner=getAccountScopeId();
  if (!owner || !isPrivateMediaKey(key) || !ready(owner)) return '';
  const id=`${owner}:${key}`;
  const pending=inFlight.get(id);
  if (pending) return pending;
  const task=(async()=>{
    const index=await readManifest(owner);
    const remote=index.rows.get(key);
    const local=await localVersion(owner,key);
    if (!known(owner)) return '';
    const action=mediaSyncAction(local,remote);
    if (action==='none') return local ? resolveMediaVaultV2DataUrl(key,owner) : '';
    if (action==='push' && allowPush && local) {
      const data=await resolveMediaVaultV2DataUrl(key,owner);
      if (!validPrivateMediaDataUrl(data) || await imageHash(data)!==local.sha256) throw new Error('MSS_MEDIA_INVALID_LOCAL');
      if (!known(owner)) return '';
      // For an already-referenced hash, only send metadata. On a concurrent GC,
      // the server rejects the request; the next manifest pass retries safely.
      const knownHash=Array.from(index.rows.values()).some(r=>r.sha256===local.sha256);
      const result=await supabase.rpc('mss_private_media_write_v1',{p_owner:owner,p_key:key,p_revision:local.revision_ms,p_sha:local.sha256,p_data:knownHash?null:data,p_expected_sha:remote?.sha256||'',p_expected_revision:remote?.revision_ms||0});
      if (result.error) { invalidate(owner); throw result.error; }
      if (!known(owner)) return '';
      const accepted={media_key:key,sha256:String(result.data?.sha256||''),revision_ms:Number(result.data?.revision_ms||0)};
      index.rows.set(key,accepted);
      if (accepted.sha256===local.sha256) return data;
      // Server kept a newer or equal version. Fetch it below.
    } else if (action==='push') return local ? resolveMediaVaultV2DataUrl(key,owner) : '';
    const result=await supabase.rpc('mss_private_media_read_v1',{p_owner:owner,p_key:key});
    if (result.error) throw result.error;
    const row=result.data;
    if (!row || !known(owner)) return '';
    const data=String(row.data_url||'');
    if (!validPrivateMediaDataUrl(data) || await imageHash(data)!==row.sha256) throw new Error('MSS_MEDIA_INTEGRITY');
    if (!known(owner)) return '';
    const latest=await localVersion(owner,key);
    if (!known(owner)) return '';
    if (latest && latest.revision_ms>Number(row.revision_ms)) return resolveMediaVaultV2DataUrl(key,owner);
    await putMediaVaultV2DataUrl({ownerUserId:owner,mediaKey:key,kind:key.split(':')[0],dataUrl:data,updatedAt:Number(row.revision_ms)});
    index.rows.set(key,{media_key:key,sha256:String(row.sha256),revision_ms:Number(row.revision_ms)});
    notify(owner,key);
    return known(owner)?resolveMediaVaultV2DataUrl(key,owner):'';
  })().catch(error=>{ if(known(owner)) pause(owner,error); return ''; }).finally(()=>inFlight.delete(id));
  inFlight.set(id,task);
  return task;
}

export function startPrivateMediaSync(owner:string, referencedKeys:()=>Iterable<string>):()=>void {
  let stopped=false, busy=false, again=false, timer:number|undefined;
  let channel:any;
  const active=()=>!stopped && known(owner);
  const schedule=(delay=1200)=>{
    if (!active()) return;
    if (busy) { again=true; return; }
    if (timer!==undefined) window.clearTimeout(timer);
    timer=window.setTimeout(()=>{timer=undefined;void run();},Math.max(delay,backoffOwner===owner?backoffUntil-Date.now():0));
  };
  const run=async()=>{
    if (!active() || busy) return;
    if (!ready(owner)) {schedule(60_000);return;}
    busy=true;again=false;
    try {
      if (!channel) channel=supabase.channel(`private-media:${owner}:${Math.random()}`).on('postgres_changes',{event:'*',schema:'public',table:TABLE,filter:`owner_user_id=eq.${owner}`},()=>{invalidate(owner);schedule(400);}).subscribe();
      const index=await readManifest(owner);
      const localRefs=await listMediaVaultV2AccountRefs(owner);
      const refs=new Set(Array.from(referencedKeys()).filter(isPrivateMediaKey));
      // Media keys with a real scoped reference (e.g. private club images) are
      // eligible too. Never upload V1 raw cache or generic user_image snapshots.
      for(const row of localRefs) if(/^club_(logo|cover):/.test(row.mediaKey)) refs.add(row.mediaKey);
      // Fetch remote refs only for entities known on this device. A deleted
      // entity is not recreated by the media sync itself.
      let unresolved=0;
      for(const key of refs) {
        if(!active() || !ready(owner)) break;
        const local=await localVersion(owner,key);
        if (mediaSyncAction(local,index.rows.get(key)) !== "none") {
          const result=await reconcilePrivateMediaKey(key,true);
          if(!result || !active() || mediaSyncAction(await localVersion(owner,key),index.rows.get(key)) !== "none")unresolved++;
        }
      }
      if(active() && ready(owner)) window.dispatchEvent(new CustomEvent('msc:private-media-sync-status',{detail:{owner,state:unresolved?'pending':'synced',count:index.rows.size}}));
    } catch(error) {if(active()) pause(owner,error);}
    finally {busy=false;if(active()) schedule(again?1000:60_000);}
  };
  const changed=(ev:Event)=>{if((ev as CustomEvent).detail?.source!=='private-media-p4') schedule();};
  const wake=()=>schedule(500);
  window.addEventListener('dc-user-media-updated',changed);
  window.addEventListener('online',wake);
  window.addEventListener('focus',wake);
  window.addEventListener('msc:account-owned-sync-cycle',wake);
  schedule(2000);
  return ()=>{stopped=true;if(timer!==undefined)window.clearTimeout(timer);window.removeEventListener('dc-user-media-updated',changed);window.removeEventListener('online',wake);window.removeEventListener('focus',wake);window.removeEventListener('msc:account-owned-sync-cycle',wake);if(channel)void supabase.removeChannel(channel);invalidate(owner);};
}
