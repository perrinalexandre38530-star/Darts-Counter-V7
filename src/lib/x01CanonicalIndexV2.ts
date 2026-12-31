import { uniqueX01Rows } from "./x01StatsDedup.ts";
import type { X01IdentityResolverOptions } from "./x01IdentityResolver.ts";
import { normalizeX01HistoryRecord, type NormalizedX01Match, type NormalizedX01Participant } from "./normalizeX01HistoryRecord.ts";

export type CanonicalX01ProfileAggregate = {
  canonicalProfileId: string;
  allMatches: number;
  legacyUnknownMatches: number;
  reference501DOMatches: number;
  lifetime501DOAvg3D: number;
  current501DOAvg3D: number;
  current501DOMatches: number;
  byOut: Record<"simple" | "double" | "master", {
    matches: number;
    darts: number;
    points: number;
    avg3D: number;
    finishes: number;
    finishTotal: number;
    avgFinish: number;
  }>;
};

export type CanonicalX01IndexV2 = {
  version: 2;
  builtAt: number;
  sourceHistoryCount: number;
  x01MatchCount: number;
  matches: NormalizedX01Match[];
  profiles: Record<string, CanonicalX01ProfileAggregate>;
};

const weightedAvg = (rows: Array<{ darts: number | null; points: number | null; avg3d: number | null }>): number => {
  let darts = 0;
  let points = 0;
  for (const row of rows) {
    if (row.darts !== null && row.darts > 0 && row.points !== null && row.points >= 0) {
      darts += row.darts;
      points += row.points;
    }
  }
  return darts > 0 ? (points / darts) * 3 : 0;
};

/** Common read-only profile selector shared by index, profiles and records. */
export function canonicalX01ParticipantRows(matches: readonly NormalizedX01Match[],profileId:string):Array<{match:NormalizedX01Match;player:NormalizedX01Participant}>{
  const out:Array<{match:NormalizedX01Match;player:NormalizedX01Participant}>=[];
  const quality=(p:NormalizedX01Participant)=>Number(p.darts!==null&&p.darts>0&&p.points!==null)*10+
    Number(p.hitsS!==null)+Number(p.hitsD!==null)+Number(p.hitsT!==null)+Number(p.bestVisit!==null)+Number(p.achievements!==undefined);
  for(const match of matches){
    if(!['finished','completed','done','ended'].includes(match.status))continue;
    const player=match.participants.filter(p=>p.canonicalProfileId===profileId).sort((a,b)=>quality(b)-quality(a))[0];
    if(player)out.push({match,player});
  }
  return out;
}

function aggregateProfile(matches: NormalizedX01Match[], profileId: string): CanonicalX01ProfileAggregate {
  const rows = canonicalX01ParticipantRows(matches, profileId);
  const reference = rows.filter(({ match }) => match.startScore === 501 && match.outMode === "double");
  const current = reference.slice().sort((a, b) => a.match.date - b.match.date).slice(-10);
  const empty = () => ({ matches: 0, darts: 0, points: 0, avg3D: 0, finishes: 0, finishTotal: 0, avgFinish: 0 });
  const byOut: CanonicalX01ProfileAggregate["byOut"] = { simple: empty(), double: empty(), master: empty() };

  for (const mode of ["simple", "double", "master"] as const) {
    const scoped = rows.filter(({ match }) => match.outMode === mode);
    const values = scoped.map(({ player }) => player);
    const finishes = values.map((p) => p.bestCheckout).filter((v): v is number => v !== null && v > 0);
    const darts = values.reduce((sum, p) => sum + (p.darts ?? 0), 0);
    const points = values.reduce((sum, p) => sum + (p.points ?? 0), 0);
    const finishTotal = finishes.reduce((sum, value) => sum + value, 0);
    byOut[mode] = {
      matches: scoped.length,
      darts,
      points,
      avg3D: weightedAvg(values),
      finishes: finishes.length,
      finishTotal,
      avgFinish: finishes.length ? finishTotal / finishes.length : 0,
    };
  }

  return {
    canonicalProfileId: profileId,
    allMatches: rows.length,
    legacyUnknownMatches: rows.filter(({ match }) => match.outMode === "unknown").length,
    reference501DOMatches: reference.length,
    lifetime501DOAvg3D: weightedAvg(reference.map(({ player }) => player)),
    current501DOAvg3D: weightedAvg(current.map(({ player }) => player)),
    current501DOMatches: current.length,
    byOut,
  };
}

export function buildCanonicalX01IndexFromNormalizedMatchesV2(
  normalizedMatches: NormalizedX01Match[],
  sourceHistoryCount: number
): CanonicalX01IndexV2 {
  const matches = uniqueX01Rows(normalizedMatches,
    m=>[m.matchId ? "match:"+m.matchId:undefined,m.bridgeArchiveId?"bridge:"+m.bridgeArchiveId:undefined],
    m=>Number(["finished","completed","done","ended"].includes(m.status))*10000+
      ({exact:300,partial:200,summary_only:100,unknown:0}[m.telemetryQuality]??0)+
      m.participants.reduce((n,p)=>n+Number(p.points!=null&&p.darts!=null)*2+Number(p.achievements!=null),0)
  ).sort((a, b) => a.date - b.date);
  const profileIds = new Set<string>();
  for (const match of matches) {
    for (const player of match.participants) if (player.canonicalProfileId) profileIds.add(player.canonicalProfileId);
  }
  const profiles: Record<string, CanonicalX01ProfileAggregate> = {};
  for (const profileId of profileIds) profiles[profileId] = aggregateProfile(matches, profileId);
  return { version: 2, builtAt: Date.now(), sourceHistoryCount, x01MatchCount: matches.length, matches, profiles };
}

export function buildCanonicalX01IndexV2(
  historyRecords: any[],
  options: X01IdentityResolverOptions = {}
): CanonicalX01IndexV2 {
  const matches = historyRecords
    .map((record) => normalizeX01HistoryRecord(record, options))
    .filter((value): value is NormalizedX01Match => !!value);
  return buildCanonicalX01IndexFromNormalizedMatchesV2(matches, historyRecords.length);
}
