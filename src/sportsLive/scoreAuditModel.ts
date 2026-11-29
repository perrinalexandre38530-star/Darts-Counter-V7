import { freshLive, hasCompleteResult, knownScore, isEditorialRecord } from "./liveDataQuality";
import type { SportLiveOverview } from "./types";
/** Observations from loaded rows, not a network-health or global coverage claim. */
export function sourceScoreAudit(feed: SportLiveOverview | null, now=Date.now()) {
  const sources=new Map<string,{name:string;complete:number;incomplete:number;live:number;liveWithoutScore:number;fixtures:number;events:number}>();
  const get=(name:unknown)=>{const label=String(name||"").trim()||"Source non renseignée"; const key=label.toLowerCase();let r=sources.get(key);if(!r){r={name:label,complete:0,incomplete:0,live:0,liveWithoutScore:0,fixtures:0,events:0};sources.set(key,r);}return r;};
  for(const row of feed?.results||[]) if(!isEditorialRecord(row)) {const r=get(row.sourceName);if(hasCompleteResult(row))r.complete++;else r.incomplete++;}
  for(const row of feed?.live||[]) if(freshLive(row,now)) {const r=get(row.sourceName);r.live++;if(row.players?.length!==2||!row.players.every(p=>knownScore(p.score)))r.liveWithoutScore++;}
  for(const row of feed?.fixtures||[]) if(!isEditorialRecord(row))get(row.sourceName).fixtures++;
  for(const row of feed?.events||[]) if(!isEditorialRecord(row))get(row.sourceName).events++;
  return [...sources.values()].sort((a,b)=>b.complete-a.complete||b.live-a.live||a.name.localeCompare(b.name));
}
