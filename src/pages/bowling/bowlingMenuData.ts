import { aggregateTenpin, isTenpinRecord, tenpinVariantOfRecord } from "../../engine/bowling/bowlingHistory";

/** Profile-scoped, deduplicated local history. Darts' Bowling mode is excluded. */
export function bowlingMenuData(records: readonly any[], profileId?: string|null) {
  const relevant = records.filter(isTenpinRecord);
  const profile = profileId ? aggregateTenpin(relevant).find(row => row.id === profileId) : undefined;
  const runningIds = new Set(relevant.filter(row => row.status === "in_progress" && row.id).map(row => String(row.id)));
  return { games: profile?.games ?? 0, high: profile?.high ?? null, average: profile?.average ?? null, running: runningIds.size };
}

export function bowlingVariantFavorites(records:readonly any[],profileId?:string|null){
  const counts=new Map<ReturnType<typeof tenpinVariantOfRecord>,number>(),seen=new Set<string>();
  for(const row of records){
    if(!profileId||!isTenpinRecord(row)||row.status!=="finished"||!row.id||seen.has(String(row.id)))continue;
    const listed=row.summary?.tenpinStats?.some((p:any)=>p.id===profileId);
    const roster=Object.values(row.summary?.bakerRosters??{}).some((r:any)=>Array.isArray(r)&&r.some(p=>p.id===profileId));
    if(!listed&&!roster)continue;
    seen.add(String(row.id));const v=tenpinVariantOfRecord(row);counts.set(v,(counts.get(v)??0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1]);
}
