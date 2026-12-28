import { aggregateTenpin, isTenpinRecord } from "../../engine/bowling/bowlingHistory";

/** Profile-scoped, deduplicated local history. Darts' Bowling mode is excluded. */
export function bowlingMenuData(records: readonly any[], profileId?: string|null) {
  const relevant = records.filter(isTenpinRecord);
  const profile = profileId ? aggregateTenpin(relevant).find(row => row.id === profileId) : undefined;
  const runningIds = new Set(relevant.filter(row => row.status === "in_progress" && row.id).map(row => String(row.id)));
  return { games: profile?.games ?? 0, high: profile?.high ?? null, average: profile?.average ?? null, running: runningIds.size };
}
