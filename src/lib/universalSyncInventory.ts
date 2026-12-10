import { compareHistoryIds } from "./universalSyncStatus";
import { supabase, isSupabaseRestCircuitOpen } from './supabaseClient';
import { getAccountScopeId } from './accountScope';
import { getStorageUser } from './storage';
import { History } from './history';
import { historySyncEligible } from './historySyncPolicy';
import { readAuthoritativeRestorePending } from './restoreAuthority';

// Explicit read-only audit. At most 1000 History IDs and 251 competition sizes,
// no payloads, no media downloads, no automatic polling or privileged RPC.
export type UniversalInventory = { at:number; history:{local:number;remote:number|null;missingLocal:number|null;missingRemote:number|null}; competition:{count:number;bytes:number}|null; mediaRefs:number|null; warnings:string[] };
export async function inspectUniversalInventory(owner:string):Promise<UniversalInventory>{
 const current=()=>getAccountScopeId()===owner&&getStorageUser()===owner;
 if(!current()||navigator.onLine===false||isSupabaseRestCircuitOpen()||readAuthoritativeRestorePending(owner)||sessionStorage.getItem('dc_cloud_restore_in_progress_v2')==='1')throw Error('Audit indisponible : compte, connexion ou restauration.');
 const session=await supabase.auth.getSession();
 if(session.error||session.data.session?.user.id!==owner||!current())throw Error('Session non vérifiée.');
 const warnings:string[]=[];
 const headers=await History.listFinished();
 if(!current())throw Error('Compte modifié.');
 const h=await supabase.from('account_sync_documents').select('document_id',{count:'exact'}).eq('owner_user_id',owner).eq('document_type','history_match').is('deleted_at',null).order('document_id').limit(1000);
 if(!current())throw Error('Compte modifié.');
 const history=compareHistoryIds(headers.filter(historySyncEligible).map(r=>String(r.id||r.matchId||'')),h.error?[]:(h.data||[]).map(r=>String(r.document_id)),h.error?null:h.count);
 if(history.missingLocal===null)warnings.push('Historique : lecture incomplète ou plus de 1 000 documents ; écarts non calculés.');
 const c=await supabase.from('mss_competition_sync_v1').select('payload_bytes',{count:'exact'}).eq('owner_user_id',owner).limit(251);
 if(!current())throw Error('Compte modifié.');
 const competition=!c.error&&c.count!==null&&c.count===(c.data||[]).length?{count:c.count,bytes:(c.data||[]).reduce((n,r)=>n+Number(r.payload_bytes||0),0)}:null;
 if(!competition)warnings.push('Compétitions : volume non vérifié.');
 const m=await supabase.from('mss_private_media_refs_v1').select('media_key',{count:'exact',head:true}).eq('owner_user_id',owner);
 if(!current())throw Error('Compte modifié.');
 if(m.error)warnings.push('Médias : nombre de références non vérifié.');
 return {at:Date.now(),history,competition,mediaRefs:m.error?null:m.count,warnings};
}
