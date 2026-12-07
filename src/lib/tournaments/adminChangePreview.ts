import type { TournamentMatch } from './types';

// Compare stable identities and actual bracket topology, not timestamps.
export function previewAdminChanges(before: TournamentMatch[], after: TournamentMatch[]) {
  const old = new Map(before.map(m => [m.id, m]));
  const next = new Map(after.map(m => [m.id, m]));
  const fields = (m: TournamentMatch) => JSON.stringify([m.phase,m.stageIndex,m.groupIndex,m.roundIndex,m.orderIndex,m.aPlayerId,m.bPlayerId,m.aFromMatchId,m.bFromMatchId,m.aFromLoserMatchId,m.bFromLoserMatchId,m.nextMatchId,m.nextSlot,m.status,m.winnerId,m.scoreA,m.scoreB,m.legsA,m.legsB,m.setsA,m.setsB]);
  const added = after.filter(m => !old.has(m.id));
  const removed = before.filter(m => !next.has(m.id));
  const changed = after.filter(m => old.has(m.id) && fields(old.get(m.id)!) !== fields(m));
  return {added,removed,changed,unchanged: after.length-added.length-changed.length};
}
