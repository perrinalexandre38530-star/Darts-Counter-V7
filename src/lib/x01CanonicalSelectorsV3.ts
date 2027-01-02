import {aggregateX01FinishValues,aggregateX01ScoringEvidence,aggregateX01CheckoutEvidence} from "./x01StatEvidence";
import {aggregateX01Aims} from "./x01AimAggregate";
/**
 * V123: read-only selectors over the canonical X01 projection.
 * IMPORTANT: no History, IndexedDB, React, name-based matching, or implicit zeros.
 */
import {canonicalX01ParticipantRows,type CanonicalX01IndexV2} from './x01CanonicalIndexV2.ts';
import type { NormalizedX01Match, NormalizedX01Participant } from './normalizeX01HistoryRecord.ts';

export type X01ExitGroup = 'simple' | 'double' | 'master' | 'unknown';
export type X01Metric = { value: number | null; eligible: number; excluded: number; points: number; darts: number };
export type X01ProfileView = {
  profileId: string;
  aimed: ReturnType<typeof aggregateX01Aims>;
  checkout:ReturnType<typeof aggregateX01CheckoutEvidence>;
  totalMatches: number;
  lifetimeAllX01: X01Metric;
  reference501DO: number;
  referenceCurrentMatches: number;
  referenceLifetime: X01Metric;
  referenceCurrent: X01Metric;
  exitModes: Record<X01ExitGroup, { matches: number; avg3d: X01Metric; avgFinish: number | null; finishSamples: number; finishCoveredMatches:number }>;
};

type Observation = { match: NormalizedX01Match; player: NormalizedX01Participant };

function avg3d(rows: Observation[]): X01Metric {
  const {value,eligible,excluded,points,darts}=aggregateX01ScoringEvidence(rows.map(({player:p})=>({darts:p.darts,points:p.points,avg3:p.avg3d,estimated:!!p.scoringEstimated})));
  return {value,eligible,excluded,points,darts};
}

function exitMode(rows: Observation[]) {
  const finishes=aggregateX01FinishValues(rows.map(({player})=>player));
  return {
    matches: rows.length,
    avg3d: avg3d(rows),
    avgFinish:finishes.average,
    finishSamples:finishes.count,finishCoveredMatches:finishes.covered,
  };
}

export function selectCanonicalX01ProfileV3(index: CanonicalX01IndexV2, profileId: string): X01ProfileView {
  const observations=canonicalX01ParticipantRows(index.matches,profileId);
  const reference = observations.filter(({ match }) => match.startScore === 501 && match.outMode === 'double');
  const current = reference.slice().sort((a,b) => (b.match.date - a.match.date) || b.match.matchId.localeCompare(a.match.matchId)).slice(0, 10);
  const exitModes = {} as X01ProfileView['exitModes'];
  for (const mode of ['simple', 'double', 'master', 'unknown'] as const) {
    exitModes[mode] = exitMode(observations.filter(({ match }) => match.outMode === mode));
  }
  return { profileId,checkout:aggregateX01CheckoutEvidence(observations.map(({player})=>({attempts:player.checkoutAttempts??null,successes:player.checkoutHits??null}))), aimed:aggregateX01Aims(observations.map(({player})=>({aimed:player.aimed,incomplete:player.aimedIncomplete}))), totalMatches: observations.length, lifetimeAllX01: avg3d(observations), reference501DO: reference.length,
    referenceCurrentMatches: current.length, referenceLifetime: avg3d(reference),
    referenceCurrent: avg3d(current), exitModes };
}
