import { readX01AimedDouble } from './x01AimedDouble';
import type { X01DartInputV3 } from '../types/x01v3';

/** A visit carries optional double intent with the existing replay, never a separate network write.
 * Unknown is represented by absence, not by false. */
export function canQualifyOnlineX01Draft(online: boolean, canScore: boolean, activeId: string, playerId: string): boolean {
  return !online || (canScore && !!activeId && activeId === playerId);
}

/** Validate an entire incoming replay before replacing the local one. No clamping,
 * no dropped darts, no coercion of string booleans. Keep all scoring provenance. */
export function normalizeOnlineX01Replay(raw: unknown, count: unknown, playerIds: readonly string[]): X01DartInputV3[] | null {
  if (!Array.isArray(raw) || (count != null && (!Number.isInteger(count) || count !== raw.length))) return null;
  const ids = new Set(playerIds);
  const normalized: X01DartInputV3[] = [];
  const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value) ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  for (const dart of raw) {
    if (!dart || typeof dart !== 'object' || Array.isArray(dart)) return null;
    const segment = integer(dart.segment ?? dart.v ?? dart.value);
    const multiplier = integer(dart.multiplier ?? dart.mult ?? dart.m);
    const valid = segment === 0 ? multiplier === 0 || multiplier === 1 : segment === 25 ? multiplier === 1 || multiplier === 2 : segment >= 1 && segment <= 20 && multiplier >= 1 && multiplier <= 3;
    const pid = String(dart.playerId ?? dart.pid ?? dart.profileId ?? dart.p ?? '');
    if (!valid || !ids.has(pid) || [dart.playerId,dart.pid,dart.profileId,dart.p].some(id => id != null && String(id) !== pid)) return null;
    const synthetic = dart.autoFilled || dart.missingAsMiss || dart.source === 'missing_dart_miss' || dart.source === 'visit_score' || dart.scoreInputMode === 'visit_score' || dart.visitScoreInput != null;
    normalized.push({...dart, segment, multiplier, v:segment, mult:multiplier, m:multiplier, playerId:pid, pid, profileId:pid, p:pid, x01AimedDouble:synthetic?undefined:readX01AimedDouble(dart.x01AimedDouble), x01FinishIntent:!synthetic && typeof dart.x01FinishIntent === 'boolean' ? dart.x01FinishIntent : undefined, x01DoubleIntent:!synthetic && typeof dart.x01DoubleIntent === 'boolean' ? dart.x01DoubleIntent : undefined} as X01DartInputV3);
  }
  return normalized;
}

/** Explicit scope from history/config, not a display name or a reused lobby identifier. */
export function isX01OnlineRecord(r: any): boolean {
  const roots = [r,r?.summary,r?.payload,r?.payload?.config,r?.config].filter(Boolean);
  if (roots.some(o => o.online === true || o.isOnline === true || o.source === 'online' || o.mode === 'x01_online' || !!o.lobbyCode || !!o.onlineLobbyCode)) return true;
  if (roots.some(o => o.online === false || o.isOnline === false)) return false;
  return roots.some(o => !!o.onlineMode);
}
