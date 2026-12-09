// P7: never interpret missing local keys or a truncated archive as deletion.
// A conflicted key remains unchanged on both sides; unrelated keys can converge.
export type TrainingValues = Record<string, string>;
const SESSION_KEYS = new Set(['dc_training_sessions_v3','dc_training_group_sessions_v4','dc_training_plan_tracker_v1','dc_training_x01_full_v1','dc_training_x01_stats_v1','dc_training_clock_stats_v1']);
const ACADEMY_PREFIXES = ['mss.training.awena-academy.v1:', 'mss.training.awena-academy.reviews.v1:', 'mss.training.awena-academy.quiz.v1:'];
export function isP7TrainingKey(key: string) {
  return key === 'dc_training_plan_tracker_v1' || ACADEMY_PREFIXES.some(prefix => {
    const id = key.slice(prefix.length);
    return key.startsWith(prefix) && !!id && id !== 'guest' && id.length <= 160 && /^[a-zA-Z0-9_.%~-]+$/.test(id);
  });
}
function object(v: any): v is Record<string, any> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function ordered(v: any): any {
  if (Array.isArray(v)) return v.map(ordered);
  if (!object(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordered(v[k])]));
}
export function trainingCanonical(raw: string): string { return JSON.stringify(ordered(JSON.parse(raw))); }
function same(a: any,b: any) { return JSON.stringify(ordered(a)) === JSON.stringify(ordered(b)); }
function revision(row: any) { return Math.max(0, ...['updatedAt','lastAnsweredAt','endedAt','date'].map(k => Number(row?.[k]) || Date.parse(String(row?.[k]||'')) || 0)); }
function mergeRows(a: any,b: any, map: boolean, key: string, base: Record<string,string>, hash:(s:string)=>string): any {
  if (map ? !object(a)||!object(b) : !Array.isArray(a)||!Array.isArray(b)) throw Error('Invalid collection');
  const rows = new Map<string,any>();
  const rowKey=(r:any)=>key==='dc_training_plan_tracker_v1' && typeof r?.id==='string' ? JSON.stringify([r.participantId??null,r.id]) : r?.id;
  for (const [id,row] of [...(map ? Object.entries(a) : a.map((r:any)=>[rowKey(r),r])), ...(map ? Object.entries(b) : b.map((r:any)=>[rowKey(r),r]))] as [string,any][]) {
    if (typeof id !== 'string' || !id || !object(row)) throw Error('Invalid row');
    const old = rows.get(id);
    if (!old || same(old,row)) { rows.set(id,row); continue; }
    const prior=base[entryAckKey(key,id)];
    if (map && prior) {
      if (hash(JSON.stringify(ordered(old)))===prior) { rows.set(id,row); continue; }
      if (hash(JSON.stringify(ordered(row)))===prior) continue;
    }
    // Academy counters lack event IDs: concurrent same-lesson changes cannot
    // be safely added. Keep both versions pending instead of losing attempts.
    if (map) throw Error('Concurrent lesson changes');
    const x=revision(old), y=revision(row);
    if (x===y) throw Error('Conflicting revision');
    rows.set(id,y>x?row:old);
  }
  const oldestFirst=key==='dc_training_x01_full_v1'||key==='dc_training_x01_stats_v1';
  return map ? Object.fromEntries([...rows.entries()].sort(([a],[b])=>a.localeCompare(b))) : [...rows.values()].sort((a,b)=>(oldestFirst?revision(a)-revision(b):revision(b)-revision(a))||String(a.id).localeCompare(String(b.id)));
}
const entryAckKey=(key:string,id:string)=>JSON.stringify([key,id]);
export function trainingAcknowledgements(key:string,raw:string,hash:(s:string)=>string):Record<string,string> {
  const canonical=trainingCanonical(raw);
  const out:Record<string,string> = {[key]:hash(canonical)};
  if (key.startsWith(ACADEMY_PREFIXES[0]) || key.startsWith(ACADEMY_PREFIXES[1])) {
    const data=JSON.parse(canonical);
    if (object(data)) for (const [id,row] of Object.entries(data)) out[entryAckKey(key,id)]=hash(JSON.stringify(ordered(row)));
  }
  return out;
}
export function reconcileTrainingValues(local: TrainingValues, remote: TrainingValues, base: Record<string,string>, hash:(s:string)=>string) {
  const upload: TrainingValues = Object.assign(Object.create(null), remote);
  const apply: TrainingValues = Object.create(null);
  const conflicts: string[] = [];
  const acknowledged: string[] = [];
  for (const key of new Set([...Object.keys(local),...Object.keys(remote)])) {
    const l=local[key], r=remote[key];
    try {
      const lc=l===undefined?undefined:trainingCanonical(l), rc=r===undefined?undefined:trainingCanonical(r);
      let value: string;
      if (lc===undefined) value=r;
      else if (rc===undefined || lc===rc) value=l;
      else if (SESSION_KEYS.has(key)) value=JSON.stringify(mergeRows(JSON.parse(l),JSON.parse(r),false,key,base,hash));
      else if (base[key] && hash(lc)===base[key]) value=r;
      else if (base[key] && hash(rc)===base[key]) value=l;
      else if (key.startsWith(ACADEMY_PREFIXES[0]) || key.startsWith(ACADEMY_PREFIXES[1])) value=JSON.stringify(mergeRows(JSON.parse(l),JSON.parse(r),true,key,base,hash));
      else throw Error('Concurrent or unversioned aggregate');
      upload[key]=value; apply[key]=value; acknowledged.push(key);
    } catch { conflicts.push(key); }
  }
  return {upload,apply,conflicts,acknowledged};
}
