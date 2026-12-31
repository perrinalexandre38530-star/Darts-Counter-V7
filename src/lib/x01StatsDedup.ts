/** Only stable archive identities qualify for deduplication. Never use names,
 * timestamps or score similarity to merge independent matches. */
export function uniqueX01Rows<T>(rows: readonly T[], keys: (row:T)=>readonly (string|undefined)[], quality:(row:T)=>number):T[] {
  const groups = new Map<string, {row:T;keys:Set<string>}>();
  const result = new Set<{row:T;keys:Set<string>}>();
  for (const row of rows) {
    const ids = [...new Set(keys(row).filter((id):id is string=>typeof id==='string'&&!!id.trim()))];
    const matches = [...new Set(ids.flatMap(id=>groups.has(id)?[groups.get(id)!]:[]))];
    const selected = matches.reduce((best,g)=>quality(g.row)>=quality(best)?g.row:best,row);
    const group={row:selected,keys:new Set([...ids,...matches.flatMap(g=>[...g.keys])])};
    for(const g of matches)result.delete(g);
    for(const id of group.keys)groups.set(id,group);
    result.add(group);
  }
  return [...result].map(g=>g.row);
}

/** Stable aliases used by legacy History readers as well as the canonical index. */
export function x01ArchiveKeys(row:any):(string|undefined)[] {
 const id=(v:unknown)=>typeof v==='string'&&v.trim()? "match:"+v.trim():undefined;
 const bridge=row?.meta?.matchConnect;
 return [id(row?.matchId),id(row?.id),id(row?.payload?.matchId),bridge?.method==="bridge-archive"&&typeof bridge.bridgeReport?.archiveId==="string"&&bridge.bridgeReport.archiveId?"bridge:"+bridge.bridgeReport.archiveId:undefined];
}
export function x01ArchiveQuality(row:any):number {
 return Number(!!row?.payload?.replayDarts?.length)*4+Number(!!row?.payload?.summary||!!row?.summary)*2+Number(!!row?.players?.length);
}
