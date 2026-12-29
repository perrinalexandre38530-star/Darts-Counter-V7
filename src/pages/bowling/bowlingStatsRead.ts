import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { isTenpinRecord } from "../../engine/bowling/bowlingHistory";
import { bowlingStatsMatches, bowlingStatsNeedsHydration, type BowlingStatsMatch } from "./bowlingStatsCenterData";

/** History.list is the canonical V4 lightweight index. Fetch only Bowling payloads
 * lacking a usable summary (legacy records / compact restores). No writes. */
export async function readBowlingStatsMatches(records:readonly any[],scope:ReturnType<typeof getStorageUser>,active:()=>boolean=()=>true):Promise<BowlingStatsMatch[]>{
  const candidates=records.filter(r=>isTenpinRecord(r)&&r.status==="finished");
  const source:any[]=[];
  for(const row of candidates){
    if(!active()||getStorageUser()!==scope)return [];
    if(bowlingStatsNeedsHydration(row)){
      try{source.push(await History.get(String(row.id))??row);}catch{source.push(row);}
    }else source.push(row);
  }
  if(!active()||getStorageUser()!==scope)return [];
  return bowlingStatsMatches(source);
}
