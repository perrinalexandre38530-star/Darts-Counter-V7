import {perfectOnlineSubmission,isPerfectOnlineTarget,perfectOnlineMin} from '../../../../src/lib/perfectSegmentsOnline.ts';
import {spiderSubmission,isSpiderOnlineTarget} from '../../../../src/lib/spiderOnline.ts';
// @ts-nocheck
import {contextMatchesRequest,contextRoomsRequest} from '../../../../src/lib/challengeContextOnlineServer.ts';
import {legacyOnlineSubmission,legacyOnlineFamilyTarget} from '../../../../src/lib/challengeLegacyOnline.ts';
import {ONLINE_PERIODS,onlinePeriodBounds} from '../../../../src/lib/challengeOnlinePeriods.ts';
import {onlineReplayRules,onlineReplaySubmission,compareOnlineBenchmark} from '../../../../src/lib/challengeOnlineReplay.ts';
import {arcadeOnlineSubmission,arcadeOnlineMin,isReplayOnlineTarget,parseArcadeOnlineKey} from '../../../../src/lib/challengeArcadeOnline.ts';
import {impactSubmission} from '../../../../src/lib/challengeImpactSubmission.ts';
import {fishSubmission} from '../../../../src/lib/challengeFishSubmission.ts';
// Challenge Online — Cloudflare D1 (index) + R2 (détail meilleure partie).
// Supabase reste utilisé pour l'authentification et, pendant la transition,
// comme source de migration lazy des anciens classements/détails.

import { chainSubmissionBatch } from '../../../../src/lib/challengeChainSubmission.ts';

interface Env {
  CHALLENGE_DB?: D1Database;
  USER_DATA_BUCKET?: R2Bucket;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

type Identity = { userId: string; token: string };

type Objective = {
  target: string;
  rule: string;
  visits: number;
  setMode?: string | null;
  setTarget?: number | null;
  legMode?: string | null;
  legTarget?: number | null;
};

const MAX_LIMIT = 100;
const R2_PREFIX = 'challenge-online/v1';
const LEGACY_MIGRATION_SOURCE = 'supabase-all-v4';

function corsHeaders(extra: Record<string, string> = {}) {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-max-age': '86400',
    ...extra,
  };
}

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-multisports-challenge-route': 'cloudflare-d1-r2-v1',
    }),
  });
}

function clean(value: any, fallback = '') { return String(value ?? fallback).trim(); }
function lower(value: any, fallback = '') { return clean(value, fallback).toLowerCase(); }
function int(value: any, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? Math.round(n) : fallback; }
function num(value: any, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function safe(value: any) { return clean(value).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 220); }
function nowIso() { return new Date().toISOString(); }

function objectiveFrom(input: any): Objective {
  return {
    target: lower(input?.target, '20'),
    rule: lower(input?.rule, 'all'),
    visits: Math.max(1, int(input?.visits, 1)),
    setMode: lower(input?.setMode, 'none') || 'none',
    setTarget: Math.max(0, int(input?.setTarget, 0)),
    legMode: lower(input?.legMode, 'none') || 'none',
    legTarget: Math.max(0, int(input?.legTarget, 0)),
  };
}

function objectiveKey(input: Objective) {
  return `challenge:v3:${lower(input.target, '20')}:${lower(input.rule, 'all')}:${Math.max(1, int(input.visits, 1))}:${lower(input.setMode, 'none') || 'none'}:${Math.max(0, int(input.setTarget, 0))}:${lower(input.legMode, 'none') || 'none'}:${Math.max(0, int(input.legTarget, 0))}`;
}

function legacyV2ObjectiveKey(input: Objective, matchMode: string) {
  return `challenge:v2:${lower(input.target, '20')}:${lower(input.rule, 'all')}:${Math.max(1, int(input.visits, 1))}:${lower(matchMode, 'solo') || 'solo'}:${lower(input.setMode, 'none') || 'none'}:${Math.max(0, int(input.setTarget, 0))}:${lower(input.legMode, 'none') || 'none'}:${Math.max(0, int(input.legTarget, 0))}`;
}

function legacyV1ObjectiveKey(input: Objective) {
  return `challenge:v1:${lower(input.target, '20')}:${lower(input.rule, 'all')}:${Math.max(1, int(input.visits, 1))}`;
}

function routeParts(params: any): string[] {
  const raw = params?.path;
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (raw === undefined || raw === null || raw === '') return [];
  return String(raw).split('/').filter(Boolean);
}

async function resolveIdentity(request: Request, env: Env): Promise<Identity> {
  const auth = String(request.headers.get('authorization') || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) throw Object.assign(new Error('Session requise.'), { status: 401, code: 'session_required' });
  const base = clean(env.SUPABASE_URL).replace(/\/+$/, '');
  const anon = clean(env.SUPABASE_ANON_KEY);
  if (!base || !anon) throw Object.assign(new Error('Supabase Auth non configuré.'), { status: 503, code: 'supabase_auth_not_configured' });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: anon, authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (!response.ok) throw Object.assign(new Error('Session invalide.'), { status: 401, code: 'invalid_session' });
    const user: any = await response.json();
    if (!user?.id) throw Object.assign(new Error('Session invalide.'), { status: 401, code: 'invalid_session' });
    return { userId: String(user.id), token };
  } finally {
    clearTimeout(timer);
  }
}

async function supabaseRpc(env: Env, token: string, fn: string, body: any): Promise<any> {
  const base = clean(env.SUPABASE_URL).replace(/\/+$/, '');
  const anon = clean(env.SUPABASE_ANON_KEY);
  if (!base || !anon) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: anon,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(body || {}),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function officialTeams(env: Env, identity: Identity): Promise<Array<{key:string;name:string}>> {
  const data = await supabaseRpc(env, identity.token, 'ms_challenge_official_team_scopes_v3', {});
  return (Array.isArray(data) ? data : [])
    .map((row: any) => ({
      key: clean(row?.teamKey || row?.team_key),
      name: clean(row?.teamName || row?.team_name, 'Équipe'),
    }))
    .filter((row: any) => row.key);
}

async function validateScope(env: Env, identity: Identity, scopeType: string, teamKey: string) {
  if (scopeType !== 'team') return { scopeKey: 'public', teamName: '' };
  const key = clean(teamKey);
  if (!key) throw Object.assign(new Error('Équipe officielle requise.'), { status: 400, code: 'team_required' });
  const teams = await officialTeams(env, identity);
  const team = teams.find((item) => item.key === key);
  if (!team) throw Object.assign(new Error('Classement privé réservé aux membres officiels de cette équipe.'), { status: 403, code: 'PRIVATE_TEAM' });
  return { scopeKey: `official:${key}`, teamName: team.name };
}

function onlineOrdering(target:string){return isPerfectOnlineTarget(target)?(perfectOnlineMin(target)?'score DESC, darts ASC':'score DESC'):arcadeOnlineMin(target)?'score ASC, accuracy DESC, best_streak DESC, darts ASC':parseArcadeOnlineKey(target)?'score DESC, best_streak DESC, accuracy DESC, darts ASC':legacyOnlineFamilyTarget(target)?'score DESC, tie_break_points DESC, accuracy DESC, best_streak DESC, darts ASC':'score DESC, accuracy DESC, best_streak DESC, darts ASC';}
function legacyTieExpression(alias:string,matchColumn:string){return `COALESCE((SELECT t.points FROM challenge_legacy_tie_breaks t WHERE t.objective_key=${alias}.objective_key AND t.scope_key=${alias}.scope_key AND t.user_id=${alias}.user_id AND t.match_id=${alias}.${matchColumn}),0)`;}
async function readLegacyTie(db:any,key:string,scope:string,user:string,match:string){return Number((await db.prepare('SELECT points FROM challenge_legacy_tie_breaks WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 AND match_id=?4').bind(key,scope,user,match).first())?.points||0);}
async function withDuelTie(db:any,row:any){return row&&legacyOnlineFamilyTarget(row.target)?{...row,benchmark_tie_break_points:await readLegacyTie(db,row.objective_key,'public',row.sender_id,row.benchmark_match_id)}:row;}
function better(next: any, current: any | null, target = ''): boolean {
  if (!current) return true;
  if (isPerfectOnlineTarget(target)) return Number(next.score)!==Number(current.score)?Number(next.score)>Number(current.score):perfectOnlineMin(target)&&Number(next.darts)<Number(current.darts);
  if (Number(next.score) !== Number(current.score)) return arcadeOnlineMin(target) ? Number(next.score) < Number(current.score) : Number(next.score) > Number(current.score);
  if(legacyOnlineFamilyTarget(target)&&Number(next.tieBreakPoints||0)!==Number(current.tie_break_points||0))return Number(next.tieBreakPoints||0)>Number(current.tie_break_points||0);
  if (parseArcadeOnlineKey(target) && !arcadeOnlineMin(target) && Number(next.bestStreak) !== Number(current.best_streak)) return Number(next.bestStreak) > Number(current.best_streak);
  if (Number(next.accuracy) !== Number(current.accuracy)) return Number(next.accuracy) > Number(current.accuracy);
  if (Number(next.bestStreak) !== Number(current.best_streak)) return Number(next.bestStreak) > Number(current.best_streak);
  if (Number(next.darts) !== Number(current.darts)) return Number(next.darts) < Number(current.darts);
  return false;
}

function detailKey(scopeKey: string, objective: string, userId: string, matchId: string) {
  return `${R2_PREFIX}/${safe(scopeKey)}/${safe(objective)}/${safe(userId)}/${safe(matchId)}.json`;
}

async function putDetail(bucket: R2Bucket | undefined, key: string, payload: any) {
  if (!bucket) return false;
  await bucket.put(key, JSON.stringify(payload || {}), {
    httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'private, max-age=0, no-store' },
    customMetadata: { kind: 'challenge-best-detail', version: '1' },
  });
  return true;
}

async function readDetail(bucket: R2Bucket | undefined, key: string | null): Promise<any | null> {
  if (!bucket || !key) return null;
  const object = await bucket.get(key);
  if (!object) return null;
  try { return await object.json(); } catch {
    try { return JSON.parse(await object.text()); } catch { return null; }
  }
}

async function queryBestRows(db: D1Database, objective: string, scopeKey: string, limit: number) {
  const target=objective.split(':')[2]||'';
  const ordering=onlineOrdering(target);
  const result = await db.prepare(`
    SELECT objective_key, scope_key, user_id, display_name, avatar_url, country_code,
           target, rule, visits, score, darts, best_streak, accuracy, played_count,
           best_match_id, stats_key, detail_state, updated_at${legacyOnlineFamilyTarget(target)?`, ${legacyTieExpression('b','best_match_id')} AS tie_break_points`:''}
    FROM challenge_best_scores b
    WHERE objective_key = ?1 AND scope_key = ?2
    ORDER BY ${ordering}, updated_at ASC, user_id ASC
    LIMIT ?3
  `).bind(objective, scopeKey, Math.max(1, Math.min(MAX_LIMIT, limit))).all();
  return Array.isArray(result?.results) ? result.results : [];
}

async function mapLeaderboard(rows: any[], bucket?: R2Bucket) {
  return await Promise.all(rows.map(async (row: any, index: number) => {
    let team:any=null;
    if(bucket && row?.stats_key){try{const detail=await readDetail(bucket,String(row.stats_key));team=detail?.performance?.stats?.team||null;}catch{}}
    return ({
    rank: index + 1,
    userId: clean(row.user_id),
    displayName: clean(row.display_name, 'Joueur'),
    avatarUrl: row.avatar_url || null,
    countryCode: row.country_code || null,
    score: Number(row.score || 0),
    darts: Number(row.darts || 0),
    bestStreak: Number(row.best_streak || 0),
    accuracy: Number(row.accuracy || 0),
    playedCount: Number(row.played_count || 1),
    updatedAt: row.updated_at || null,
    matchId: row.best_match_id || null,
    detailAvailable: row.detail_state === 'available' || Boolean(row.stats_key),
    teamName: clean(team?.name) || null,
    teamLogoUrl: clean(team?.logoUrl) || null,
    ...(row.verified == null ? {} : {verified:Number(row.verified)===1}),
    ...(row.tie_break_points == null ? {} : {tieBreakPoints:Number(row.tie_break_points)}),
  });
  }));
}

async function migrationMarked(db: D1Database, objective: string, scopeKey: string) {
  const row: any = await db.prepare('SELECT migrated_at, imported_rows, source FROM challenge_migration_marks WHERE objective_key=?1 AND scope_key=?2 LIMIT 1')
    .bind(objective, scopeKey).first();
  // Les premiers essais D1 ne lisaient que la RPC V3. Des marqueurs pouvaient
  // donc être créés avec 0 ligne alors que les joueurs existaient encore en V2/V1.
  // On ne considère la migration terminée que si elle a été faite par la passe
  // complète V4 ci-dessous.
  return Boolean(row && clean(row.source) === LEGACY_MIGRATION_SOURCE);
}

async function markMigration(db: D1Database, objective: string, scopeKey: string, imported: number) {
  await db.prepare(`
    INSERT INTO challenge_migration_marks(objective_key, scope_key, migrated_at, imported_rows, source)
    VALUES(?1, ?2, ?3, ?4, ?5)
    ON CONFLICT(objective_key, scope_key) DO UPDATE SET
      migrated_at=excluded.migrated_at,
      imported_rows=excluded.imported_rows,
      source=excluded.source
  `).bind(objective, scopeKey, nowIso(), imported, LEGACY_MIGRATION_SOURCE).run();
}

function legacyRowUserId(row: any) {
  return clean(row?.userId || row?.user_id);
}

function legacyCandidate(row: any) {
  return {
    score: Math.max(0, int(row?.score ?? row?.bestScore ?? row?.best_score, 0)),
    darts: Math.max(0, int(row?.darts ?? row?.bestDarts ?? row?.best_darts, 0)),
    bestStreak: Math.max(0, int(row?.bestStreak ?? row?.best_streak, 0)),
    accuracy: Math.max(0, Math.min(100, num(row?.accuracy ?? row?.bestAccuracy ?? row?.best_accuracy, 0))),
  };
}

function legacyCandidateBetter(next: any, current: any) {
  if (!current) return true;
  if (Number(next.score) !== Number(current.score)) return arcadeOnlineMin(target) ? Number(next.score) < Number(current.score) : Number(next.score) > Number(current.score);
  if (parseArcadeOnlineKey(target) && !arcadeOnlineMin(target) && Number(next.bestStreak) !== Number(current.best_streak)) return Number(next.bestStreak) > Number(current.best_streak);
  if (Number(next.accuracy) !== Number(current.accuracy)) return Number(next.accuracy) > Number(current.accuracy);
  if (Number(next.bestStreak) !== Number(current.bestStreak)) return Number(next.bestStreak) > Number(current.bestStreak);
  if (Number(next.darts) !== Number(current.darts)) return Number(next.darts) < Number(current.darts);
  return false;
}

async function importLegacyLeaderboardIfNeeded(env: Env, db: D1Database, identity: Identity, objective: Objective, scopeKey: string) {
  if (isReplayOnlineTarget(objective.target)||isSpiderOnlineTarget(objective.target)||isPerfectOnlineTarget(objective.target)) return 0;
  const key = objectiveKey(objective);
  if (await migrationMarked(db, key, scopeKey)) return 0;

  // IMPORTANT : avant D1, les scores Challenge ont vécu dans trois générations
  // de clés Supabase. Ne lire que V3 fait disparaître les joueurs encore présents
  // en V2/V1. On collecte donc toutes les générations puis on garde le meilleur
  // résultat individuel par user_id avant l'upsert D1.
  const sources: any[][] = [];
  let reachedLegacyBackend = false;

  const v3 = await supabaseRpc(env, identity.token, 'ms_challenge_leaderboard_v3', {
    p_objective_key: key,
    p_scope_key: scopeKey,
    p_limit: MAX_LIMIT,
  });
  if (Array.isArray(v3)) { sources.push(v3); reachedLegacyBackend = true; }

  if (scopeKey === 'public') {
    for (const matchMode of ['solo', 'duo', 'duel', 'multi']) {
      const v2 = await supabaseRpc(env, identity.token, 'ms_challenge_leaderboard_v2', {
        p_objective_key: legacyV2ObjectiveKey(objective, matchMode),
        p_scope_key: 'public',
        p_limit: MAX_LIMIT,
      });
      if (Array.isArray(v2)) { sources.push(v2); reachedLegacyBackend = true; }
    }

    const v1 = await supabaseRpc(env, identity.token, 'ms_challenge_leaderboard', {
      p_objective_key: legacyV1ObjectiveKey(objective),
      p_limit: MAX_LIMIT,
    });
    if (Array.isArray(v1)) { sources.push(v1); reachedLegacyBackend = true; }
  } else if (scopeKey.startsWith('official:')) {
    // Compatibilité privée V2 : les anciens scopes étaient team:<id>.
    const teamId = scopeKey.slice('official:'.length);
    if (teamId) {
      for (const matchMode of ['solo', 'duo', 'duel', 'multi']) {
        const v2 = await supabaseRpc(env, identity.token, 'ms_challenge_leaderboard_v2', {
          p_objective_key: legacyV2ObjectiveKey(objective, matchMode),
          p_scope_key: `team:${teamId}`,
          p_limit: MAX_LIMIT,
        });
        if (Array.isArray(v2)) { sources.push(v2); reachedLegacyBackend = true; }
      }
    }
  }

  // Si Supabase est momentanément indisponible, surtout ne pas poser de marqueur :
  // la prochaine ouverture doit pouvoir retenter la migration.
  if (!reachedLegacyBackend) return 0;

  const bestByUser = new Map<string, { row: any; candidate: any; playedCount: number }>();
  for (const rows of sources) {
    for (const row of rows) {
      const userId = legacyRowUserId(row);
      if (!userId) continue;
      const candidate = legacyCandidate(row);
      const playedCount = Math.max(1, int(row?.playedCount ?? row?.played_count, 1));
      const previous = bestByUser.get(userId);
      if (!previous || legacyCandidateBetter(candidate, previous.candidate)) {
        bestByUser.set(userId, { row, candidate, playedCount: Math.max(playedCount, previous?.playedCount || 1) });
      } else if (playedCount > previous.playedCount) {
        previous.playedCount = playedCount;
      }
    }
  }

  let imported = 0;
  for (const [userId, item] of bestByUser) {
    const row = item.row;
    const candidate = item.candidate;
    const current: any = await db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 LIMIT 1`)
      .bind(key, scopeKey, userId).first();
    const legacyPlayed = item.playedCount;
    const updatedAt = clean(row?.updatedAt || row?.updated_at, nowIso());
    const matchId = clean(row?.matchId || row?.match_id).slice(0, 160) || `legacy-${safe(userId)}-${safe(key)}`.slice(0, 160);

    if (!current) {
      await db.prepare(`
        INSERT INTO challenge_best_scores(
          objective_key, scope_key, user_id, display_name, avatar_url, country_code,
          target, rule, visits, score, darts, best_streak, accuracy, played_count,
          best_match_id, stats_key, detail_state, source, created_at, updated_at
        ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,NULL,'unchecked','supabase-import',?16,?16)
      `).bind(
        key, scopeKey, userId,
        clean(row?.displayName || row?.display_name, 'Joueur'),
        row?.avatarUrl || row?.avatar_url || null,
        row?.countryCode || row?.country_code || null,
        objective.target, objective.rule, objective.visits,
        candidate.score, candidate.darts, candidate.bestStreak, candidate.accuracy,
        legacyPlayed, matchId, updatedAt,
      ).run();
      imported += 1;
      continue;
    }

    const playedCount = Math.max(Number(current.played_count || 1), legacyPlayed);
    if (better(candidate, current)) {
      await db.prepare(`
        UPDATE challenge_best_scores SET
          display_name=?1, avatar_url=?2, country_code=?3,
          target=?4, rule=?5, visits=?6,
          score=?7, darts=?8, best_streak=?9, accuracy=?10, played_count=?11,
          best_match_id=?12, stats_key=NULL, detail_state='unchecked', source='supabase-import', updated_at=?13
        WHERE objective_key=?14 AND scope_key=?15 AND user_id=?16
      `).bind(
        clean(row?.displayName || row?.display_name, 'Joueur'),
        row?.avatarUrl || row?.avatar_url || null,
        row?.countryCode || row?.country_code || null,
        objective.target, objective.rule, objective.visits,
        candidate.score, candidate.darts, candidate.bestStreak, candidate.accuracy,
        playedCount, matchId, updatedAt,
        key, scopeKey, userId,
      ).run();
    } else if (playedCount !== Number(current.played_count || 1)) {
      await db.prepare(`UPDATE challenge_best_scores SET played_count=?1 WHERE objective_key=?2 AND scope_key=?3 AND user_id=?4`)
        .bind(playedCount, key, scopeKey, userId).run();
    }
    imported += 1;
  }

  await markMigration(db, key, scopeKey, imported);
  return imported;
}

async function migrateLegacyDetail(env: Env, db: D1Database, bucket: R2Bucket | undefined, identity: Identity, objective: Objective, scopeKey: string, row: any) {
  if (row?.detail_state === 'missing' || isPerfectOnlineTarget(objective.target)) return null;
  const data = await supabaseRpc(env, identity.token, 'ms_challenge_score_detail_v3', {
    p_objective_key: objectiveKey(objective),
    p_scope_key: scopeKey,
    p_user_id: clean(row?.user_id),
  });
  const detail = Array.isArray(data) ? data[0] : data;
  const stats = detail?.stats || detail?.statsPayload || detail?.stats_payload || {};
  const hasStats = stats && typeof stats === 'object' && Object.keys(stats).length > 0;
  if (!hasStats || !bucket) {
    await db.prepare(`UPDATE challenge_best_scores SET detail_state='missing' WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3`)
      .bind(objectiveKey(objective), scopeKey, clean(row?.user_id)).run();
    return null;
  }
  const matchId = clean(detail?.matchId || detail?.match_id || row?.best_match_id, row?.best_match_id || `legacy-${Date.now()}`);
  const key = detailKey(scopeKey, objectiveKey(objective), clean(row?.user_id), matchId);
  const payload = {
    version: 1,
    source: 'supabase-migration',
    objective: { ...objective, objectiveKey: objectiveKey(objective), scopeKey },
    performance: {
      userId: clean(row?.user_id),
      displayName: clean(detail?.displayName || detail?.display_name || row?.display_name, 'Joueur'),
      avatarUrl: detail?.avatarUrl || detail?.avatar_url || row?.avatar_url || null,
      countryCode: detail?.countryCode || detail?.country_code || row?.country_code || null,
      score: Number(detail?.score ?? row?.score ?? 0),
      darts: Number(detail?.darts ?? row?.darts ?? 0),
      bestStreak: Number(detail?.bestStreak || detail?.best_streak || row?.best_streak || 0),
      accuracy: Number(detail?.accuracy ?? row?.accuracy ?? 0),
      matchId,
      stats,
    },
    migratedAt: nowIso(),
  };
  await putDetail(bucket, key, payload);
  await db.prepare(`
    UPDATE challenge_best_scores
    SET stats_key=?1, detail_state='available', best_match_id=?2, updated_at=?3
    WHERE objective_key=?4 AND scope_key=?5 AND user_id=?6
  `).bind(key, matchId, nowIso(), objectiveKey(objective), scopeKey, clean(row?.user_id)).run();
  return payload;
}

async function submitScope(env: Env, db: D1Database, bucket: R2Bucket | undefined, identity: Identity, input: any, objective: Objective, scopeKey: string) {
  const key = objectiveKey(objective);
  const userId = identity.userId;
  const matchId = safe(clean(input?.matchId)).slice(0, 160);
  if (!matchId) throw Object.assign(new Error('matchId requis.'), { status: 400, code: 'match_id_required' });

  const receipt = await db.prepare(`SELECT 1 AS ok FROM challenge_submission_receipts WHERE user_id=?1 AND objective_key=?2 AND scope_key=?3 AND match_id=?4 LIMIT 1`)
    .bind(userId, key, scopeKey, matchId).first();
  const current = await db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 LIMIT 1`)
    .bind(key, scopeKey, userId).first();

  const verifiedChain = input?.stats?.perfectEvidenceVersion === 1 || input?.stats?.spiderEvidenceVersion === 1 || input?.stats?.chainEvidenceVersion === 1 || input?.stats?.fishEvidenceVersion === 1 || input?.stats?.impactEvidenceVersion === 1 || input?.stats?.arcadeEvidenceVersion === 1 || input?.stats?.legacyEvidenceVersion === 1;
  if (verifiedChain && receipt && current) return {improved:false,bestScore:Number(current.score),playedCount:Number(current.played_count)};
  const mutations = [];
  const write = async (statement) => { mutations.push(statement); };
  const candidate = {
    score: isReplayOnlineTarget(objective.target) ? int(input?.score, 0) : Math.max(0, int(input?.score, 0)),
    darts: Math.max(0, int(input?.darts, 0)),
    bestStreak: Math.max(0, int(input?.bestStreak, 0)),
    accuracy: Math.max(0, Math.min(100, num(input?.accuracy, 0))),
  };
  const family=legacyOnlineFamilyTarget(objective.target);
  if(family){candidate.tieBreakPoints=Math.max(0,int(input?.tieBreakPoints,0));if(current)current.tie_break_points=await readLegacyTie(db,key,scopeKey,userId,current.best_match_id);}
  const improved = better(candidate, current, objective.target);
  const timestamp = nowIso();
  const previousStatsKey = clean(current?.stats_key) || null;
  let statsKey = previousStatsKey;
  let detailState = clean(current?.detail_state, 'unchecked');

  if (improved) {
    if (bucket && input?.stats && typeof input.stats === 'object' && Object.keys(input.stats).length) {
      statsKey = detailKey(scopeKey, key, userId, matchId);
      await putDetail(bucket, statsKey, {
        version: 1,
        source: 'cloudflare',
        objective: { ...objective, objectiveKey: key, scopeKey },
        performance: {
          userId,
          displayName: clean(input?.displayName, 'Joueur'),
          avatarUrl: input?.avatarUrl || null,
          countryCode: input?.countryCode || null,
          score: candidate.score,
          darts: candidate.darts,
          bestStreak: candidate.bestStreak,
          accuracy: candidate.accuracy,
          matchId,
          stats: input.stats,
        },
        createdAt: timestamp,
      });
      detailState = 'available';
    } else {
      statsKey = null;
      detailState = 'missing';
    }
  }

  const playedCount = Math.max(1, Number(current?.played_count || 0) + (receipt ? 0 : 1));

  if (!current) {
    await write(db.prepare(`
      INSERT INTO challenge_best_scores(
        objective_key, scope_key, user_id, display_name, avatar_url, country_code,
        target, rule, visits, score, darts, best_streak, accuracy, played_count,
        best_match_id, stats_key, detail_state, source, created_at, updated_at
      ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,'cloudflare',?18,?18)
    `).bind(
      key, scopeKey, userId, clean(input?.displayName, 'Joueur'), input?.avatarUrl || null, input?.countryCode || null,
      objective.target, objective.rule, objective.visits,
      candidate.score, candidate.darts, candidate.bestStreak, candidate.accuracy, playedCount,
      matchId, statsKey, detailState, timestamp,
    ));
  } else if (improved) {
    await write(db.prepare(`
      UPDATE challenge_best_scores SET
        display_name=?1, avatar_url=?2, country_code=?3,
        target=?4, rule=?5, visits=?6,
        score=?7, darts=?8, best_streak=?9, accuracy=?10, played_count=?11,
        best_match_id=?12, stats_key=?13, detail_state=?14, source='cloudflare', updated_at=?15
      WHERE objective_key=?16 AND scope_key=?17 AND user_id=?18
    `).bind(
      clean(input?.displayName, 'Joueur'), input?.avatarUrl || null, input?.countryCode || null,
      objective.target, objective.rule, objective.visits,
      candidate.score, candidate.darts, candidate.bestStreak, candidate.accuracy, playedCount,
      matchId, statsKey, detailState, timestamp,
      key, scopeKey, userId,
    ));
  } else {
    // Même sans nouveau record, le profil public peut avoir changé. Ne jamais
    // laisser l'avatar attaché au jour où le best score a été réalisé.
    await write(db.prepare(`
      UPDATE challenge_best_scores SET
        display_name=CASE WHEN length(?1)>0 THEN ?1 ELSE display_name END,
        avatar_url=?2,
        country_code=?3,
        played_count=?4,
        updated_at=CASE WHEN ?5=1 THEN updated_at ELSE ?6 END
      WHERE objective_key=?7 AND scope_key=?8 AND user_id=?9
    `).bind(
      clean(input?.displayName), clean(input?.avatarUrl), clean(input?.countryCode).toUpperCase(),
      playedCount, receipt ? 1 : 0, timestamp, key, scopeKey, userId,
    ));
  }

  if (!receipt) {
    if(family)await write(db.prepare('INSERT OR IGNORE INTO challenge_legacy_tie_breaks(objective_key,scope_key,user_id,match_id,points) VALUES(?1,?2,?3,?4,?5)').bind(key,scopeKey,userId,matchId,candidate.tieBreakPoints));
    await write(db.prepare(`INSERT OR IGNORE INTO challenge_online_attempts(
      objective_key,scope_key,user_id,match_id,target,rule,visits,set_mode,set_target,leg_mode,leg_target,
      score,darts,best_streak,accuracy,verified,published_at
    ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)`).bind(
      key,scopeKey,userId,matchId,objective.target,objective.rule,objective.visits,
      objective.setMode||'none',objective.setTarget||0,objective.legMode||'none',objective.legTarget||0,
      candidate.score,candidate.darts,candidate.bestStreak,candidate.accuracy,verifiedChain?1:0,timestamp,
    ));
    await write(db.prepare(`INSERT OR IGNORE INTO challenge_submission_receipts(user_id, objective_key, scope_key, match_id, submitted_at) VALUES(?1,?2,?3,?4,?5)`)
      .bind(userId, key, scopeKey, matchId, timestamp));
  }

  if (mutations.length) await db.batch(mutations);

  if (improved && previousStatsKey && previousStatsKey !== statsKey && bucket) {
    // Scope-specific keys: safe to delete the former best detail for this scope.
    await bucket.delete(previousStatsKey).catch(() => {});
  }

  return { improved, bestScore: improved ? candidate.score : Number(current?.score || candidate.score), playedCount };
}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204, headers: corsHeaders() });

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  try {
    const method = request.method.toUpperCase();
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
    const parts = routeParts(params);

    if (method === 'GET' && parts[0] === 'status') {
      return json({
        ok: Boolean(env.CHALLENGE_DB && env.USER_DATA_BUCKET),
        backend: 'cloudflare-d1-r2-v1',
        d1Ready: Boolean(env.CHALLENGE_DB),
        r2Ready: Boolean(env.USER_DATA_BUCKET),
        authReady: Boolean(clean(env.SUPABASE_URL) && clean(env.SUPABASE_ANON_KEY)),
        d1Binding: 'CHALLENGE_DB',
        r2Binding: 'USER_DATA_BUCKET',
        chainSubmitReady: Boolean(env.CHALLENGE_DB && env.USER_DATA_BUCKET && clean(env.SUPABASE_URL) && clean(env.SUPABASE_ANON_KEY)),
        chainDetailJournalVersion: 1,
        contextProtocolVersion: 2,
      }, env.CHALLENGE_DB ? 200 : 503);
    }

    if (!env.CHALLENGE_DB) return json({ ok: false, code: 'challenge_d1_not_configured', error: 'Binding D1 CHALLENGE_DB manquant.' }, 503);
    const db = env.CHALLENGE_DB;
    const identity = await resolveIdentity(request, env);
    if(parts[0]==='context-matches')return json(await contextMatchesRequest(db,identity.userId,request,parts));
    if(parts[0]==='context-rooms')return json(await contextRoomsRequest(db,identity.userId,request,parts));

    if (parts[0] === 'duels') {
      const uid=identity.userId;
      // Notifications are derived from the duel itself, never from client-provided events.
      const eventsSql=`WITH events AS (
        SELECT id AS duel_id,target,sender_name,recipient_name,outcome,'invitation' AS event_kind,created_at AS event_at,1 AS incoming FROM challenge_online_duels WHERE recipient_id=?1
        UNION ALL
        SELECT id,target,sender_name,recipient_name,outcome,status,completed_at,CASE WHEN recipient_id=?1 THEN 1 ELSE 0 END FROM challenge_online_duels
        WHERE completed_at IS NOT NULL AND ((status='completed' AND sender_id=?1) OR (status='declined' AND sender_id=?1) OR (status='cancelled' AND recipient_id=?1))
      )`;
      if(method==='GET' && parts[1]==='notifications' && parts.length===2){
        const unreadSql=` FROM events e WHERE NOT EXISTS(SELECT 1 FROM challenge_online_notification_reads r WHERE r.user_id=?1 AND r.duel_id=e.duel_id AND r.event_kind=e.event_kind)`;
        const [count,list]=await Promise.all([
          db.prepare(eventsSql+' SELECT COUNT(*) AS n'+unreadSql).bind(uid).first(),
          db.prepare(eventsSql+' SELECT e.*'+unreadSql+' ORDER BY event_at DESC,duel_id DESC,event_kind LIMIT 20').bind(uid).all()
        ]);
        return json({ok:true,userId:uid,unread:Number(count?.n||0),events:list.results||[]});
      }
      if(method==='POST' && parts[1]==='notifications' && parts[2]==='read' && parts.length===3){
        const body:any=await request.json();
        if(body.expectedUserId!==uid||!Array.isArray(body.events)||body.events.length>20||body.events.some(e=>!e||typeof e.duel_id!=='string'||e.duel_id.length>160||!['invitation','completed','declined','cancelled'].includes(e.event_kind)))return json({ok:false,code:'notification_invalid'},400);
        const statements=body.events.map(e=>db.prepare(eventsSql+` INSERT OR IGNORE INTO challenge_online_notification_reads(user_id,duel_id,event_kind,read_at) SELECT ?1,duel_id,event_kind,?4 FROM events WHERE duel_id=?2 AND event_kind=?3`).bind(uid,e.duel_id,e.event_kind,nowIso()));
        if(statements.length)await db.batch(statements);
        return json({ok:true,userId:uid});
      }
      if(method==='GET' && parts[1]==='detail' && parts.length===2){
        const id=clean(new URL(request.url).searchParams.get('id'));
        const duel=await db.prepare(`SELECT * FROM challenge_online_duels WHERE id=?1 AND (sender_id=?2 OR recipient_id=?2)`).bind(id,uid).first();
        return duel?json({ok:true,userId:uid,duel:await withDuelTie(db,duel)}):json({ok:false,code:'duel_not_found'},404);
      }
      if(method==='GET' && parts.length===1){
        const page=Math.max(0,Math.min(10000,int(new URL(request.url).searchParams.get('page'),0)));
        const filter=new URL(request.url).searchParams.get('filter')||'all';
        const predicate=filter==='received'?'recipient_id=?1':filter==='sent'?'sender_id=?1':filter==='closed'?"(sender_id=?1 OR recipient_id=?1) AND status<>'pending'":'(sender_id=?1 OR recipient_id=?1)';
        const list=await db.prepare(`SELECT * FROM challenge_online_duels WHERE ${predicate} ORDER BY created_at DESC,id DESC LIMIT 9 OFFSET ?2`).bind(uid,page*8).all();
        const rows=list.results||[];return json({ok:true,userId:uid,duels:await Promise.all(rows.slice(0,8).map(row=>withDuelTie(db,row))),hasMore:rows.length>8});
      }
      if(method==='POST' && parts.length===1){
        const body:any=await request.json();const r=onlineReplayRules(body.target),recipient=clean(body.recipientId);
        if(!r||!recipient||recipient===uid)return json({ok:false,code:'duel_invalid',error:'Règlement ou adversaire invalide.'},400);
        const key=objectiveKey(objectiveFrom(r));
        const [mine,other,pending]=await Promise.all([
          db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key='public' AND user_id=?2`).bind(key,uid).first(),
          db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key='public' AND user_id=?2`).bind(key,recipient).first(),
          db.prepare(`SELECT COUNT(*) AS n FROM challenge_online_duels WHERE sender_id=?1 AND status='pending'`).bind(uid).first(),
        ]);
        if(!mine||!other)return json({ok:false,code:'duel_record_required',error:'Les deux joueurs doivent avoir publié un résultat pour ce règlement.'},400);
        const existing=await db.prepare(`SELECT id FROM challenge_online_duels WHERE sender_id=?1 AND recipient_id=?2 AND objective_key=?3 AND status='pending'`).bind(uid,recipient,key).first();
        if(existing)return json({ok:true,id:existing.id,existing:true});
        if(Number(pending?.n||0)>=30)return json({ok:false,code:'duel_limit',error:'Limite de 30 défis en attente atteinte.'},429);
        // A public row alone is not evidence that the benchmark was checked.
        // Legacy unverified scores remain visible, but cannot seed a verified duel.
        const detail=await readDetail(env.USER_DATA_BUCKET,clean(mine.stats_key)||null);
        const proof=detail?.performance?.stats;
        const validVersion=proof&&(proof.arcadeEvidenceVersion===1||proof.impactEvidenceVersion===1||proof.chainEvidenceVersion===1||proof.fishEvidenceVersion===1||proof.legacyEvidenceVersion===1);
        if(!validVersion||detail.source!=='cloudflare'||detail.objective?.objectiveKey!==key||detail.objective?.scopeKey!=='public'||detail.performance?.userId!==uid||detail.performance?.matchId!==mine.best_match_id||Number(detail.performance?.score)!==Number(mine.score))return json({ok:false,code:'duel_verified_record_required',error:'Votre record doit avoir un journal validé par le serveur. Publiez une nouvelle performance compatible.'},400);

        const id=crypto.randomUUID();
        await db.prepare(`INSERT OR IGNORE INTO challenge_online_duels(id,sender_id,recipient_id,sender_name,recipient_name,target,objective_key,benchmark_match_id,benchmark_score,benchmark_accuracy,benchmark_streak,benchmark_darts,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)`).bind(id,uid,recipient,mine.display_name,other.display_name,r.target,key,mine.best_match_id,mine.score,mine.accuracy,mine.best_streak,mine.darts,nowIso()).run();
        const created=await db.prepare(`SELECT id FROM challenge_online_duels WHERE sender_id=?1 AND recipient_id=?2 AND objective_key=?3 AND status='pending'`).bind(uid,recipient,key).first();
        return json({ok:true,id:created?.id||id});
      }
      if(method==='POST' && ['finish','decline','cancel'].includes(parts[1]||'')){
        const body:any=await request.json();const id=clean(body.duelId);
        const duel:any=await db.prepare(`SELECT * FROM challenge_online_duels WHERE id=?1 AND (sender_id=?2 OR recipient_id=?2)`).bind(id,uid).first();
        if(!duel)return json({ok:false,code:'duel_not_found'},404);
        const action=parts[1];
        if((action==='cancel'?duel.sender_id:duel.recipient_id)!==uid)return json({ok:false,code:'duel_forbidden'},403);
        if(action==='finish'&&duel.status==='completed'&&duel.response_match_id===safe(body.matchId).slice(0,160))return json({ok:true,duel});
        if(duel.status!=='pending')return json({ok:false,code:'duel_closed',error:'Ce défi est déjà clôturé.'},409);
        if(action!=='finish'){
          const status=action==='cancel'?'cancelled':'declined';
          const result=await db.prepare(`UPDATE challenge_online_duels SET status=?1,completed_at=?2 WHERE id=?3 AND status='pending'`).bind(status,nowIso(),id).run();
          if(!result.meta.changes)return json({ok:false,code:'duel_closed'},409);
          return json({ok:true});
        }
        if(body.expectedUserId!==uid||body.target!==duel.target)return json({ok:false,code:'duel_configuration_changed'},400);
        const matchId=safe(body.matchId).slice(0,160);if(!matchId)return json({ok:false,code:'match_id_required'},400);
        const used=await db.prepare(`SELECT id FROM challenge_online_duels WHERE recipient_id=?1 AND response_match_id=?2 AND id<>?3`).bind(uid,matchId,id).first();
        if(used)return json({ok:false,code:'duel_match_used',error:'Cette partie a déjà servi de réponse à un autre défi.'},409);
        const r=onlineReplayRules(duel.target);if(!r||objectiveKey(objectiveFrom(r))!==duel.objective_key)return json({ok:false,code:'duel_invalid'},400);
        const result=onlineReplaySubmission(r.target,body);
        const cmp=compareOnlineBenchmark(r.target,result,{score:duel.benchmark_score,accuracy:duel.benchmark_accuracy,bestStreak:duel.benchmark_streak,darts:duel.benchmark_darts,tieBreakPoints:legacyOnlineFamilyTarget(r.target)?await readLegacyTie(db,duel.objective_key,'public',duel.sender_id,duel.benchmark_match_id):undefined});
        const outcome=cmp<0?'recipient':cmp>0?'sender':'draw';
        const write=await db.prepare(`UPDATE challenge_online_duels SET status='completed',response_match_id=?1,response_score=?2,response_accuracy=?3,response_streak=?4,response_darts=?5,outcome=?6,completed_at=?7 WHERE id=?8 AND recipient_id=?9 AND status='pending' AND NOT EXISTS(SELECT 1 FROM challenge_online_duels AS used WHERE used.recipient_id=?9 AND used.response_match_id=?1 AND used.id<>?8)`).bind(matchId,result.score,result.accuracy,result.bestStreak,result.darts,outcome,nowIso(),id,uid).run();
        if(!write.meta.changes)return json({ok:false,code:'duel_closed'},409);
        return json({ok:true,duel:await db.prepare(`SELECT * FROM challenge_online_duels WHERE id=?1 AND recipient_id=?2`).bind(id,uid).first()});
      }
      return json({ok:false,code:'duel_route_invalid'},404);
    }

    if (method === 'POST' && parts[0] === 'profile') {
      const body: any = await request.json().catch(() => ({}));
      const displayName = clean(body?.displayName);
      const avatarUrl = clean(body?.avatarUrl);
      const countryCode = clean(body?.countryCode).toUpperCase();

      // L'identité du compte est indépendante du best score. Un changement
      // d'avatar/nom doit donc se propager à TOUTES ses lignes D1, sans exiger
      // une nouvelle meilleure performance et sans toucher à updated_at du score.
      const result = await db.prepare(`
        UPDATE challenge_best_scores SET
          display_name=CASE WHEN length(?1)>0 THEN ?1 ELSE display_name END,
          avatar_url=?2,
          country_code=?3
        WHERE user_id=?4
      `).bind(displayName, avatarUrl, countryCode, identity.userId).run();

      return json({
        ok: true,
        backend: 'cloudflare-d1-r2-v1',
        userId: identity.userId,
        updatedRows: Number((result as any)?.meta?.changes || 0),
      });
    }

    // Bounded batches: one authentication and one replay of the evidence per batch.
    // Legacy /submit remains compatible with already deployed clients.
    if (method === 'POST' && parts[0] === 'chain-submit') {
      if (!env.USER_DATA_BUCKET) return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body = await request.json().catch(() => ({}));
      const matchId = safe(body?.matchId).slice(0,160);
      if (!matchId) return json({ok:false,code:'match_id_required'},400);
      if (body?.expectedUserId && clean(body.expectedUserId) !== identity.userId) return json({ok:false,code:'chain_account_changed',error:'Le compte connecté a changé.'},403);
      const batch = chainSubmissionBatch(body);
      const results = [];
      for (const performance of batch) {
        const input = {...performance,matchId,displayName:clean(body.displayName,'Joueur'),avatarUrl:body.avatarUrl||null,countryCode:body.countryCode||null};
        try {
          const result = await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public');
          results.push({key:performance.stats.chainCategory,ok:true,...result});
        } catch (error) {
          // A retry can safely replay already acknowledged objectives via their match receipts.
          console.warn('[challenge] chain batch objective failed',performance.stats.chainCategory,error);
          results.push({key:performance.stats.chainCategory,ok:false});
        }
      }
      return json({ok:results.every(r=>r.ok),results,backend:'cloudflare-d1-r2-chain-v1'});
    }

    if(method==='POST' && parts[0]==='perfect-submit'){
      if(!env.USER_DATA_BUCKET)return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body:any=await request.json().catch(()=>({}));
      const matchId=clean(body?.matchId);
      if(!/^[a-zA-Z0-9._-]{1,160}$/.test(matchId))return json({ok:false,code:'match_id_required'},400);
      if(body.expectedUserId!==identity.userId)return json({ok:false,code:'perfect_account_changed'},403);
      const input={...perfectOnlineSubmission(body),matchId,displayName:clean(body.displayName,'Joueur').slice(0,80)};
      return json({ok:true,...await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public')});
    }
    if(method==='POST' && parts[0]==='spider-submit'){
      if(!env.USER_DATA_BUCKET)return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body:any=await request.json().catch(()=>({}));
      const matchId=safe(body?.matchId).slice(0,160);
      if(!matchId)return json({ok:false,code:'match_id_required'},400);
      if(body.expectedUserId!==identity.userId)return json({ok:false,code:'spider_account_changed'},403);
      const input={...spiderSubmission(body),matchId,displayName:clean(body.displayName,'Joueur')};
      const result=await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public');
      return json({ok:true,...result});
    }
    if (method === 'POST' && parts[0] === 'fish-submit') {
      if (!env.USER_DATA_BUCKET) return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body:any=await request.json().catch(()=>({}));
      const matchId=safe(body?.matchId).slice(0,160);
      if(!matchId)return json({ok:false,code:'match_id_required'},400);
      if(body.expectedUserId!==identity.userId)return json({ok:false,code:'fish_account_changed'},403);
      const input={...fishSubmission(body),matchId,displayName:clean(body.displayName,'Joueur'),avatarUrl:body.avatarUrl||null,countryCode:body.countryCode||null};
      const result=await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public');
      return json({ok:true,...result});
    }
    if(method==='POST' && parts[0]==='publish-rules'){
      const body:any=await request.json();const r=onlineReplayRules(body.target);
      if(!r)return json({ok:false,code:'rules_not_supported',error:'Ce règlement ne peut pas être publié.'},400);
      const key=objectiveKey(objectiveFrom(r));
      const existing=await db.prepare('SELECT objective_key FROM challenge_public_rules WHERE objective_key=?1').bind(key).first();
      if(existing)return json({ok:true,target:r.target,existing:true});
      const count=await db.prepare('SELECT COUNT(*) AS n FROM challenge_public_rules WHERE created_by=?1').bind(identity.userId).first();
      if(Number(count?.n||0)>=50)return json({ok:false,code:'rules_publish_limit',error:'Limite de 50 règlements publiés par compte.'},429);
      await db.prepare(`INSERT OR IGNORE INTO challenge_public_rules(objective_key,target,rule,visits,created_by,created_at) VALUES(?1,?2,?3,?4,?5,?6)`).bind(key,r.target,r.rule,r.visits,identity.userId,nowIso()).run();
      return json({ok:true,target:r.target});
    }
    if (method === 'GET' && parts[0] === 'activity') {
      const url=new URL(request.url),page=Math.max(0,Math.min(10000,int(url.searchParams.get('page'),0))),size=6;
      // Only a public score may be displayed. Group hybrid chain categories from one session.
      const result=await db.prepare(`SELECT s.objective_key,s.target,s.rule,s.visits,s.set_mode,s.set_target,s.leg_mode,s.leg_target,
        s.score,s.darts,s.best_streak,s.accuracy,s.verified,s.published_at,
        (SELECT COUNT(*) FROM challenge_online_attempts c WHERE c.scope_key='public' AND c.user_id=s.user_id AND c.match_id=s.match_id) AS objectives,
        b.display_name,b.avatar_url,b.country_code
      FROM challenge_online_attempts s JOIN challenge_best_scores b ON b.objective_key=s.objective_key AND b.scope_key=s.scope_key AND b.user_id=s.user_id
      WHERE s.scope_key='public' AND NOT EXISTS(
        SELECT 1 FROM challenge_online_attempts c WHERE c.scope_key='public' AND c.user_id=s.user_id AND c.match_id=s.match_id
          AND (c.published_at<s.published_at OR (c.published_at=s.published_at AND c.objective_key<s.objective_key))
      ) ORDER BY s.published_at DESC,s.user_id ASC,s.match_id ASC LIMIT ?1 OFFSET ?2`).bind(size+1,page*size).all();
      const rows=result.results||[];
      return json({ok:true,events:rows.slice(0,size),hasMore:rows.length>size});
    }

    if (method === 'GET' && parts[0] === 'catalog') {
      const url=new URL(request.url),mode=clean(url.searchParams.get('mode'),'all');
      const page=Math.max(0,Math.min(100000,int(url.searchParams.get('page'),0))),pageSize=8;
      let where='1=1',values:any[]=[];
      const classicPrefixes:Record<string,string>={clock:'clock-', 'half-it':'halfit-',sequence:'sequence-',grouping:'grouping-',jdc:'jdc-challenge',doubles8:'doubles8'};
      if(mode==='classic'){where+=" AND (target IN ('bull','bull25','bull50','any-double','any-triple') OR target IN ('1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20') OR target LIKE 'legacy-v1-classic--%')";}
      else if(Object.prototype.hasOwnProperty.call(classicPrefixes,mode)){where+=' AND (target LIKE ? OR target LIKE ?)';values.push(classicPrefixes[mode]+'%','legacy-v1-'+mode+'--%');}
      else if(mode.startsWith('arcade:')&&/^[a-z0-9-]+$/.test(mode.slice(7))){where+=' AND (target LIKE ? OR target LIKE ?)';values.push('arcade-'+mode.slice(7)+'-%','arcade-v1-'+mode.slice(7)+'--%');}
      else if(mode!=='all')return json({ok:false,code:'catalog_mode_invalid'},400);
      let rows;
      try{
        rows=await db.prepare(`WITH available AS (
          SELECT objective_key,target,rule,visits,COUNT(*) AS participants,SUM(played_count) AS attempts,MIN(score) AS min_score,MAX(score) AS max_score,0 AS shared FROM challenge_best_scores WHERE scope_key='public' GROUP BY objective_key,target,rule,visits
          UNION ALL SELECT objective_key,target,rule,visits,0,0,NULL,NULL,1 FROM challenge_public_rules
        ) SELECT objective_key,target,rule,visits,SUM(participants) AS participants,SUM(attempts) AS attempts,MIN(min_score) AS min_score,MAX(max_score) AS max_score,MAX(shared) AS shared FROM available WHERE ${where} GROUP BY objective_key,target,rule,visits ORDER BY participants DESC,objective_key ASC LIMIT ? OFFSET ?`).bind(...values,pageSize+1,page*pageSize).all();
      }catch(error){
        // Preserve the existing catalogue during a rolling deployment before D1 migration.
        if(!String(error?.message||error).includes('no such table: challenge_public_rules'))throw error;
        rows=await db.prepare(`SELECT objective_key,target,rule,visits,COUNT(*) AS participants,SUM(played_count) AS attempts,MIN(score) AS min_score,MAX(score) AS max_score,0 AS shared FROM challenge_best_scores WHERE scope_key='public' AND (${where}) GROUP BY objective_key,target,rule,visits ORDER BY participants DESC,objective_key ASC LIMIT ? OFFSET ?`).bind(...values,pageSize+1,page*pageSize).all();
      }
      const result=rows.results||[];return json({ok:true,configurations:result.slice(0,pageSize),hasMore:result.length>pageSize});
    }
    if (method === 'POST' && parts[0] === 'legacy-submit') {
      if(!env.USER_DATA_BUCKET)return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body:any=await request.json();if(body.expectedUserId!==identity.userId)return json({ok:false,code:'legacy_account_changed'},403);
      const input={...legacyOnlineSubmission(body),matchId:body.matchId,displayName:clean(body.displayName,'Joueur'),avatarUrl:body.avatarUrl||null,countryCode:body.countryCode||null};
      return json({ok:true,...await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public')});
    }
    if (method === 'POST' && parts[0] === 'arcade-submit') {
      if (!env.USER_DATA_BUCKET) return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body=await request.json();
      if(body.expectedUserId!==identity.userId)return json({ok:false,code:'arcade_account_changed'},403);
      const input={...arcadeOnlineSubmission(body),matchId:body.matchId,displayName:clean(body.displayName,'Joueur'),avatarUrl:body.avatarUrl||null,countryCode:body.countryCode||null};
      return json({ok:true,...await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public')});
    }
    if (method === 'POST' && parts[0] === 'impact-submit') {
      if (!env.USER_DATA_BUCKET) return json({ok:false,code:'challenge_r2_not_configured'},503);
      const body=await request.json();
      if(body.expectedUserId!==identity.userId)return json({ok:false,code:'impact_account_changed'},403);
      const input={...impactSubmission(body),matchId:body.matchId,displayName:clean(body.displayName,'Joueur'),avatarUrl:body.avatarUrl||null,countryCode:body.countryCode||null};
      return json({ok:true,...await submitScope(env,db,env.USER_DATA_BUCKET,identity,input,objectiveFrom(input),'public')});
    }
    if (method === 'POST' && parts[0] === 'submit') {
      if (!env.USER_DATA_BUCKET) return json({ ok: false, code: 'challenge_r2_not_configured', error: 'Binding R2 USER_DATA_BUCKET manquant.' }, 503);
      const body: any = await request.json().catch(() => ({}));
      if(lower(body?.target).startsWith('perfect-v1-'))return json({ok:false,code:'perfect_evidence_required'},400);
      if(body?.stats?.perfectEvidenceVersion)delete body.stats.perfectEvidenceVersion;
      if(lower(body?.target).startsWith('spider-v1-'))return json({ok:false,code:'spider_evidence_required'},400);
      if(body?.stats?.spiderEvidenceVersion)delete body.stats.spiderEvidenceVersion;
      if(lower(body?.target).startsWith('legacy-v1-'))return json({ok:false,code:'legacy_evidence_required'},400);
      if(body?.stats?.legacyEvidenceVersion)delete body.stats.legacyEvidenceVersion;
      if (lower(body?.target).startsWith('arcade-v1-')) return json({ok:false,code:'arcade_evidence_required'},400);
      if (body?.stats?.arcadeEvidenceVersion) delete body.stats.arcadeEvidenceVersion;
      if (lower(body?.target).startsWith('arcade-triple-impact-')) return json({ok:false,code:'impact_evidence_required'},400);
      if (body?.stats?.impactEvidenceVersion) delete body.stats.impactEvidenceVersion;
      if (body?.stats?.chainEvidenceVersion) delete body.stats.chainEvidenceVersion;
      if (body?.stats?.fishEvidenceVersion) delete body.stats.fishEvidenceVersion;
      if (lower(body?.target).startsWith('arcade-fish-the-fish-')) return json({ok:false,code:'fish_evidence_required'},400);
      const objective = objectiveFrom(body);
      const requestedTeams = (Array.isArray(body?.teams) ? body.teams : []).map((team: any) => clean(team?.key)).filter(Boolean);
      const scopes = [{ scopeKey: 'public', teamName: '' }];
      if (requestedTeams.length) {
        const allowed = await officialTeams(env, identity);
        for (const team of allowed) if (requestedTeams.includes(team.key)) scopes.push({ scopeKey: `official:${team.key}`, teamName: team.name });
      }
      const results = [];
      for (const scope of scopes) results.push({ scopeKey: scope.scopeKey, ...(await submitScope(env, db, env.USER_DATA_BUCKET, identity, body, objective, scope.scopeKey)) });
      const publicResult = results.find((item: any) => item.scopeKey === 'public') || results[0];
      return json({ ok: true, backend: 'cloudflare-d1-r2-v1', improved: Boolean(publicResult?.improved), bestScore: Number(publicResult?.bestScore || body?.score || 0), scopes: results });
    }

    if (method === 'GET' && parts[0] === 'detail') {
      if (!env.USER_DATA_BUCKET) return json({ ok: false, code: 'challenge_r2_not_configured', error: 'Binding R2 USER_DATA_BUCKET manquant.' }, 503);
      const url = new URL(request.url);
      const objective = objectiveFrom(Object.fromEntries(url.searchParams.entries()));
      const userId = clean(url.searchParams.get('userId'));
      if (!userId) return json({ ok: false, code: 'user_required', error: 'userId requis.' }, 400);
      const scope = await validateScope(env, identity, clean(url.searchParams.get('scope'), 'public'), clean(url.searchParams.get('teamKey')));
      const key = objectiveKey(objective);
      let row: any = await db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 LIMIT 1`).bind(key, scope.scopeKey, userId).first();
      if (!row) {
        await importLegacyLeaderboardIfNeeded(env, db, identity, objective, scope.scopeKey);
        row = await db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 LIMIT 1`).bind(key, scope.scopeKey, userId).first();
      }
      if (!row) return json({ ok: true, backend: 'cloudflare-d1-r2-v1', detail: null });

      let detailPayload = await readDetail(env.USER_DATA_BUCKET, clean(row.stats_key) || null);
      if (!detailPayload && clean(row.detail_state) !== 'missing') {
        detailPayload = await migrateLegacyDetail(env, db, env.USER_DATA_BUCKET, identity, objective, scope.scopeKey, row);
        if (detailPayload) row = await db.prepare(`SELECT * FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND user_id=?3 LIMIT 1`).bind(key, scope.scopeKey, userId).first();
      }
      const performance = detailPayload?.performance || {};
      return json({
        ok: true,
        backend: 'cloudflare-d1-r2-v1',
        detail: {
          userId: clean(row.user_id),
          // L'identité n'est pas une donnée de performance : toujours préférer
          // la valeur courante D1, rafraîchie par /profile, à l'ancien snapshot R2.
          displayName: clean(row.display_name || performance.displayName, 'Joueur'),
          avatarUrl: row.avatar_url || performance.avatarUrl || null,
          countryCode: row.country_code || performance.countryCode || null,
          score: Number(performance.score ?? row.score ?? 0),
          darts: Number(performance.darts ?? row.darts ?? 0),
          bestStreak: Number(performance.bestStreak ?? row.best_streak ?? 0),
          accuracy: Number(performance.accuracy ?? row.accuracy ?? 0),
          matchId: performance.matchId || row.best_match_id || null,
          target: clean(row.target, objective.target),
          rule: clean(row.rule, objective.rule),
          visits: Number(row.visits || objective.visits),
          updatedAt: row.updated_at || null,
          stats: performance.stats || {},
        },
      });
    }

    if (method === 'GET' && parts[0] === 'standings') {
      const url = new URL(request.url), objective = objectiveFrom(Object.fromEntries(url.searchParams.entries()));
      const scope = await validateScope(env, identity, clean(url.searchParams.get('scope'), 'public'), clean(url.searchParams.get('teamKey')));
      const key = objectiveKey(objective), country = clean(url.searchParams.get('country')).toUpperCase();
      if (country && !/^[A-Z]{2}$/.test(country)) return json({ok:false,code:'invalid_country'},400);
      const page = Math.max(0,Math.min(100000,int(url.searchParams.get('page'),0))), size=8;
      const period=clean(url.searchParams.get('period'),'all')||'all';
      if(!ONLINE_PERIODS.includes(period))return json({ok:false,code:'invalid_period'},400);
      const ordering=onlineOrdering(objective.target);
      const family=legacyOnlineFamilyTarget(objective.target);
      if(period!=='all'){
        const {start,end}=onlinePeriodBounds(period);
        const attemptOrdering=ordering.replace(/\b(score|accuracy|best_streak|darts)\b/g,'a.$1').replace('tie_break_points',family?legacyTieExpression('a','match_id'):'tie_break_points');
        const qualified=`WITH candidates AS (
          SELECT a.user_id,a.match_id AS best_match_id,a.score,a.darts,a.best_streak,a.accuracy,a.verified,a.published_at AS updated_at${family?`, ${legacyTieExpression('a','match_id')} AS tie_break_points`:''},
            b.display_name,b.avatar_url,b.country_code,
            COUNT(*) OVER(PARTITION BY a.user_id) AS played_count,
            ROW_NUMBER() OVER(PARTITION BY a.user_id ORDER BY ${attemptOrdering},a.published_at ASC,a.match_id ASC) AS attempt_rank
          FROM challenge_online_attempts a JOIN challenge_best_scores b
          ON b.objective_key=a.objective_key AND b.scope_key=a.scope_key AND b.user_id=a.user_id
          WHERE a.objective_key=?1 AND a.scope_key=?2 AND (?3='' OR UPPER(b.country_code)=?3) AND a.published_at>=?4 AND a.published_at<=?5
        ), ranked AS (
          SELECT *,${isPerfectOnlineTarget(objective.target)?`RANK() OVER(ORDER BY ${ordering})`:`ROW_NUMBER() OVER(ORDER BY ${ordering},updated_at ASC,user_id ASC)`} AS standing_rank
          FROM candidates WHERE attempt_rank=1
        )`;
        const args=[key,scope.scopeKey,country,start,end];
        const [list,mine,totals,countries]=await Promise.all([
          db.prepare(`${qualified} SELECT * FROM ranked ORDER BY standing_rank, user_id ASC LIMIT ?6 OFFSET ?7`).bind(...args,size+1,page*size).all(),
          db.prepare(`${qualified} SELECT * FROM ranked WHERE user_id=?6`).bind(...args,identity.userId).first(),
          db.prepare(`${qualified} SELECT COUNT(*) AS participants FROM ranked`).bind(...args).first(),
          db.prepare(`SELECT DISTINCT UPPER(b.country_code) AS code FROM challenge_online_attempts a JOIN challenge_best_scores b ON b.objective_key=a.objective_key AND b.scope_key=a.scope_key AND b.user_id=a.user_id WHERE a.objective_key=?1 AND a.scope_key=?2 AND a.published_at>=?3 AND a.published_at<=?4 AND LENGTH(b.country_code)=2 ORDER BY code`).bind(key,scope.scopeKey,start,end).all(),
        ]);
        const raw=list.results||[],visible=raw.slice(0,size),rows=await mapLeaderboard(visible),personal=mine?(await mapLeaderboard([mine]))[0]:null;
        return json({ok:true,period,periodStart:start,periodEnd:end,rows:rows.map((r,i)=>({...r,rank:Number(visible[i].standing_rank)})),personal:personal?{...personal,rank:Number(mine.standing_rank)}:null,participants:Number(totals?.participants||0),countries:(countries.results||[]).map(r=>r.code).filter(c=>/^[A-Z]{2}$/.test(c)),hasMore:raw.length>size});
      }
      await importLegacyLeaderboardIfNeeded(env, db, identity, objective, scope.scopeKey);
      const base = `WITH candidates AS (SELECT b.*${family?`, ${legacyTieExpression('b','best_match_id')} AS tie_break_points`:''} FROM challenge_best_scores b WHERE objective_key=?1 AND scope_key=?2 AND (?3='' OR UPPER(country_code)=?3)), ranked AS (SELECT *, ${isPerfectOnlineTarget(objective.target)?`RANK() OVER(ORDER BY ${ordering})`:`ROW_NUMBER() OVER (ORDER BY ${ordering}, updated_at ASC, user_id ASC)`} AS standing_rank FROM candidates)`;
      const args=[key,scope.scopeKey,country];
      const [list,mine,totals,countries]=await Promise.all([
        db.prepare(`${base} SELECT * FROM ranked ORDER BY standing_rank, user_id ASC LIMIT ?4 OFFSET ?5`).bind(...args,size+1,page*size).all(),
        db.prepare(`${base} SELECT * FROM ranked WHERE user_id=?4`).bind(...args,identity.userId).first(),
        db.prepare(`${base} SELECT COUNT(*) AS participants FROM ranked`).bind(...args).first(),
        db.prepare(`SELECT DISTINCT UPPER(country_code) AS code FROM challenge_best_scores WHERE objective_key=?1 AND scope_key=?2 AND LENGTH(country_code)=2 ORDER BY code`).bind(key,scope.scopeKey).all(),
      ]);
      const raw=list.results||[], visible=raw.slice(0,size);
      const rows=await mapLeaderboard(visible,env.USER_DATA_BUCKET);
      const personal=mine?(await mapLeaderboard([mine],env.USER_DATA_BUCKET))[0]:null;
      return json({ok:true,period,rows:rows.map((r,i)=>({...r,rank:Number((visible[i] as any).standing_rank)})),personal:personal?{...personal,rank:Number((mine as any).standing_rank)}:null,participants:Number((totals as any)?.participants||0),countries:(countries.results||[]).map((r:any)=>r.code).filter((c:any)=>/^[A-Z]{2}$/.test(c)),hasMore:raw.length>size});
    }

    if (method === 'GET' && parts.length === 0) {
      const url = new URL(request.url);
      const objective = objectiveFrom(Object.fromEntries(url.searchParams.entries()));
      const limit = Math.max(1, Math.min(MAX_LIMIT, int(url.searchParams.get('limit'), MAX_LIMIT)));
      const scope = await validateScope(env, identity, clean(url.searchParams.get('scope'), 'public'), clean(url.searchParams.get('teamKey')));
      const key = objectiveKey(objective);
      // Une seule tentative de migration par configuration/scope, même si une
      // nouvelle ligne Cloudflare existe déjà. Cela empêche les anciens joueurs
      // Supabase de disparaître dès le premier nouveau score D1.
      await importLegacyLeaderboardIfNeeded(env, db, identity, objective, scope.scopeKey);
      const rows = await queryBestRows(db, key, scope.scopeKey, limit);
      const mapped=await mapLeaderboard(rows,env.USER_DATA_BUCKET);
      if(isPerfectOnlineTarget(objective.target))for(let i=1;i<mapped.length;i++){
        const a=mapped[i-1]!,b=mapped[i]!;
        if(a.score===b.score&&(!perfectOnlineMin(objective.target)||a.darts===b.darts))b.rank=a.rank;
      }
      return json({ ok: true, backend: 'cloudflare-d1-r2-v1', objectiveKey: key, scopeKey: scope.scopeKey, rows: mapped });
    }

    return json({ ok: false, code: 'not_found', error: 'Route Challenge inconnue.' }, 404);
  } catch (error: any) {
    const status = Number(error?.status || 500);
    return json({ ok: false, code: String(error?.code || 'challenge_cloud_error'), error: String(error?.message || 'Erreur Challenge Cloud.') }, status);
  }
};
