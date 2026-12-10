// Pure, read-only History inventory classification. No payloads or IDs in the report.
import { historySyncDeletion, historySyncEligible } from './historySyncPolicy';
const idOf = (v: any) => String(v?.id || v?.matchId || '').trim();
const time = (v: any): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v); if (Number.isFinite(n) && n > 0) return n;
    const d = Date.parse(v); if (Number.isFinite(d)) return d;
  }
  return 0;
};
export const historyInventoryRevision = (v: any) => Math.max(time(v?.updatedAt),time(v?.finishedAt),time(v?.createdAt)) || 1;
export function classifyHistoryParity(headers: any[], tombstones: any[], remoteRows: any[], count: number | null) {
  const local = new Map(headers.filter(historySyncEligible).filter(v=>idOf(v)).map(v=>[idOf(v),historyInventoryRevision(v)]));
  const blocked = new Set(tombstones.filter(historySyncDeletion).map(idOf));
  const remote = new Map(remoteRows.map(v=>[String(v?.document_id || '').trim(),v]));
  const complete = count !== null && count === remoteRows.length && remote.size === remoteRows.length && !remote.has('') && remoteRows.every(v=>Number.isSafeInteger(Number(v.client_updated_at)) && Number(v.client_updated_at)>0);
  const base = {local:local.size,remote:null as number|null,missingLocal:null as number|null,missingRemote:null as number|null,remoteQuarantined:null as number|null,quarantinedWithLocal:null as number|null,localBlocked:null as number|null,pullable:null as number|null,pushable:null as number|null,localNewer:null as number|null,remoteNewer:null as number|null,matchedRevision:null as number|null};
  if(!complete) return {...base, state:'incomplete' as const};
  let missingLocal=0,missingRemote=0,remoteQuarantined=0,quarantinedWithLocal=0,localBlocked=0,pullable=0,pushable=0,localNewer=0,remoteNewer=0,matchedRevision=0,active=0;
  for(const [id,r] of remote){
    const l=local.get(id);
    if(r.deleted_at!=null){remoteQuarantined++;if(l!==undefined)quarantinedWithLocal++;continue;}
    active++;
    if(l===undefined){missingLocal++;if(blocked.has(id))localBlocked++;else pullable++;continue;}
    const rev=Number(r.client_updated_at);
    if(l>rev)localNewer++;else if(l<rev)remoteNewer++;else matchedRevision++;
  }
  for(const id of local.keys()){
    const r=remote.get(id);
    if(!r||r.deleted_at!=null){missingRemote++;if(!r&&!blocked.has(id))pushable++;}
  }
  const state=missingLocal||missingRemote||localNewer||remoteNewer||remoteQuarantined?'differences' as const:'aligned' as const;
  return {local:local.size,remote:active,missingLocal,missingRemote,remoteQuarantined,quarantinedWithLocal,localBlocked,pullable,pushable,localNewer,remoteNewer,matchedRevision,state};
}
