import { getAdaptiveCheckoutSuggestionV3 } from './x01CheckoutV3';
import { previewX01Darts } from './x01LogicV3';
import type { X01ConfigV3 } from '../../types/x01v3';

export type CrowdReaction = 't20' | 'yeah' | 'disappointed';
type Hit = { v: number; mult: number };
type NineConfig = Pick<X01ConfigV3, 'startScore' | 'inMode' | 'entryRulesVersion'>;
export const X01_TRIPLE_SPEAKER_GAIN = 0.72;

export function crowdReaction(hits: readonly Hit[], finish: boolean, bust: boolean): CrowdReaction | null {
  const n = hits.length;
  if (n < 1 || n > 3) return null;
  const t20 = (d: Hit) => d.v === 20 && d.mult === 3;
  const last = hits[n - 1];
  if (!last || !hits.slice(0, -1).every(t20)) return null;
  if (bust || !t20(last)) return n > 1 && !finish ? 'disappointed' : null;
  return n === 3 ? 'yeah' : 't20';
}

// Six genuine, positive, individually recorded darts belonging to this player
// and this leg. Reject inferred score-only hits and padded misses.
export function hasSixRealDarts(raw: readonly any[], pid: string, set: number, leg: number): boolean {
  const darts = raw.filter(d => String(d.playerId ?? d.pid ?? '') === pid && Number(d.setNo ?? d.currentSet) === set && Number(d.legInSet ?? d.currentLeg) === leg);
  return darts.length === 6 && darts.every(d => {
    const s = Number(d.segment), m = Number(d.multiplier);
    return !d.autoFilled && !d.missingAsMiss && d.source !== 'missing_dart_miss' &&
      d.scoreInputMode !== 'visit_score' && d.source !== 'visit_score' && d.visitScoreInput == null &&
      Number.isInteger(s) && ((s >= 1 && s <= 20) || s === 25) &&
      Number.isInteger(m) && m >= 1 && m <= (s === 25 ? 2 : 3);
  });
}

// In a 501 double-out game, after six darts the minimum remaining score is
// 141. The existing checkout solver checks *all* legal hit combinations,
// including the bull, and not only its suggested route.
export function nineDarterCrowdReaction(
  hits: readonly Hit[], scoreBefore: number, config: NineConfig, hasSix: boolean,
): CrowdReaction | null | undefined {
  // undefined = not a live nine-darter attempt; use ordinary T20 logic.
  // null = attempt already lost; suppress ordinary reactions for this visit.
  if (!hasSix || config.startScore !== 501 || scoreBefore < 141 || scoreBefore > 170) return undefined;
  const n = hits.length;
  if (n < 1 || n > 3) return undefined;
  const possible = (score: number, left: number) =>
    !!getAdaptiveCheckoutSuggestionV3({score, dartsLeft: left, outMode: 'double'});
  if (!possible(scoreBefore, 3)) return undefined; // e.g. 159, 162, 163, 165, 166, 168, 169
  const toInputs = (draft: readonly Hit[]) => draft.map(d => ({
    segment: d.v, multiplier: (d.v === 0 ? 0 : d.mult) as 0 | 1 | 2 | 3,
  }));
  const preview = (draft: readonly Hit[]) => previewX01Darts(config, scoreBefore, 'double', toInputs(draft));
  // Once a prior dart destroyed the opportunity, never trigger another
  // disappointment/ordinary cheer on the remainder of that same visit.
  for (let i = 1; i < n; i++) {
    const before = preview(hits.slice(0, i));
    if (before.bust || before.isFinish || before.count !== i || !possible(before.remaining, 3 - i)) return null;
  }
  const after = preview(hits);
  if (n === 3 && after.count === 3 && after.isFinish && !after.bust) return 'yeah';
  if (!after.bust && !after.isFinish && n < 3 && possible(after.remaining, 3 - n)) return 't20';
  return 'disappointed';
}
