import {recoverX01Archive} from "./x01ProArchiveRecovery";
import {x01ArchiveKeys} from "./x01StatsDedup";
import {isTrainingX01EvidenceRecord,knownX01Number,knownX01Count,x01CheckoutEvidence,x01ScoringEvidence,readX01FinishTotalsV1} from "./x01StatEvidence";
import { recoverSharedTeamVisits } from "./x01TeamReplay";
import { summarizeFloatingVisits, summarizeAimedDoubles, readArchivedDoubleStats, type X01AllDoubleStats } from "./x01FloatingStats";
import { readX01Achievements, type X01AchievementCounts, type X01AchievementMap } from "./x01v3/x01Achievements";
import { getX01StatsContext, type X01InModeKey, type X01OutModeKey, type X01StartScoreKey, type X01VariantKey } from "./x01StatsContext.ts";
import { historicalParticipantId, resolveX01CanonicalIdentity, type X01IdentityResolverOptions, type X01ResolvedIdentity } from "./x01IdentityResolver.ts";

export type X01SourceSchema = "modern" | "quick" | "legacy" | "legacy_compact" | "unknown";
export type X01TelemetryQuality = "exact" | "partial" | "summary_only" | "unknown";

export type NormalizedX01Participant = X01ResolvedIdentity & {
  name: string;
  achievements?: X01AchievementCounts;
  aimed?: X01AllDoubleStats;
  aimedIncomplete?: boolean;
  scoringEstimated?: boolean;
  finishTotal?: number;
  finishCount?: number;
  teamId?: string | null;
  darts: number | null;
  points: number | null;
  avg3d: number | null;
  hitsS: number | null;
  hitsD: number | null;
  hitsT: number | null;
  bull25: number | null;
  bull50: number | null;
  misses: number | null;
  bestVisit: number | null;
  bestCheckout: number | null;
  busts?: number;
  checkoutAttempts?: number;
  checkoutHits?: number;
  // Données historiques détaillées récupérables sans toucher au match.
  bySegmentS: Record<string, number> | null;
  bySegmentD: Record<string, number> | null;
  bySegmentT: Record<string, number> | null;
  legsWon: number | null;
  setsWon: number | null;
  rank: number | null;
  win: boolean | null;
};

export type NormalizedX01Match = {
  matchId: string;
  archiveKeys?: string[];
  bridgeArchiveId?: string;
  date: number;
  status: string;
  startScore: X01StartScoreKey | null;
  inMode: X01InModeKey;
  outMode: X01OutModeKey;
  variant: X01VariantKey;
  sourceSchema: X01SourceSchema;
  telemetryQuality: X01TelemetryQuality;
  participants: NormalizedX01Participant[];
};

const text = (v: unknown): string => String(v ?? "").trim();
const finite = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function isX01HistoryRecord(record: any): boolean {
  const values = [
    record?.kind,
    record?.mode,
    record?.game?.mode,
    record?.payload?.mode,
    record?.payload?.game,
    record?.summary?.kind,
    record?.summary?.mode,
  ]
    .map((v) => text(v).toLowerCase())
    .filter(Boolean);
  // Training sessions have their own engine and must not enter competitive level.
  if(isTrainingX01EvidenceRecord(record)||values.some(v=>/training[-_ ]?x01|x01[-_ ]?training/.test(v)))return false;
  return values.some((v) => v.includes("x01"));
}

function isQuickRecord(record: any): boolean {
  const payload = record?.payload || {};
  const config = payload?.config || record?.config || record?.resume?.config || {};
  const summary = record?.summary || {};
  return (
    record?.quickParty === true ||
    payload?.quickParty === true ||
    config?.quickParty === true ||
    summary?.quickParty === true ||
    text(record?.partyMode).toLowerCase() === "quick" ||
    text(payload?.partyMode).toLowerCase() === "quick" ||
    text(config?.partyMode).toLowerCase() === "quick"
  );
}

function sourceSchema(record: any): X01SourceSchema {
  if (isQuickRecord(record)) return "quick";
  const ctx = getX01StatsContext(record);
  if (ctx.startScore && ctx.outMode !== "unknown" && (record?.game || record?.payload?.config)) return "modern";
  if (record?.schemaVersion === 4 || record?.summary?.compact || record?.compact) return "legacy_compact";
  if (record?.kind || record?.mode || record?.summary) return "legacy";
  return "unknown";
}

function firstArray(...values: any[]): any[] {
  for (const value of values) if (Array.isArray(value) && value.length) return value;
  return [];
}

function participantsSource(record: any): any[] {
  // The historical participant list is authoritative for membership.
  const explicit = firstArray(
    record?.players,
    record?.payload?.players,
    record?.payload?.config?.players,
    record?.resume?.config?.players,
    record?.config?.players
  );
  if (explicit.length) return explicit;

  const summary = record?.summary?.perPlayer || record?.summary?.rankings ? record.summary : record?.payload?.summary ?? record?.summary ?? {};
  const perPlayer = Array.isArray(summary?.perPlayer)
    ? summary.perPlayer
    : summary?.perPlayer && typeof summary.perPlayer === "object"
      ? Object.entries(summary.perPlayer).map(([id, value]) => ({ ...(value as any), id: (value as any)?.id ?? id }))
      : [];
  if (perPlayer.length) return perPlayer;

  const rankings = Array.isArray(summary?.rankings) ? summary.rankings : [];
  return rankings;
}

function uniqueHistoricalParticipants(rows: any[]): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || typeof row !== "object") continue;
    const id = historicalParticipantId(row) || `__slot_${i}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function findStatObject(record: any, participant: any): any {
  const summary = record?.summary || {};
  const ids = [
    historicalParticipantId(participant),
    text(participant?.id), text(participant?.playerId),
    text(participant?.profileId), text(participant?.pid), text(participant?.sideId),
  ].filter(Boolean);

  // Certain exports anciens contiennent un perPlayer indexé par playerId,
  // d'autres un tableau. Le bloc détaillé peut être incomplet : on fusionne
  // les SOURCES DU MÊME JOUEUR, sans croiser les identités.
  const candidates: any[] = [participant];
  const take = (collection: any) => {
    if (!collection || typeof collection !== "object") return;
    if (Array.isArray(collection)) {
      const row = collection.find((item: any) => item && ids.includes(historicalParticipantId(item)));
      if (row) candidates.push(row);
    } else {
      for (const id of ids) if (collection[id] && typeof collection[id] === "object") {
        candidates.push(collection[id]);
        break;
      }
    }
  };
  for(const src of [record?.decoded?.summary,record?.payload?.summary,summary]){
    for(const key of ["players","ranking","rankings","finalRanking","multiRanking","standings","perPlayer","detailedByPlayer"])take(src?.[key]);
  }
  // Plus documenté en dernier ; les valeurs nulles n'écrasent jamais les
  // statistiques valides de l'ancienne structure.
  const merged: Record<string, any> = {};
  for (const item of candidates) {
    for (const [key, value] of Object.entries(item || {})) {
      if (value !== null && value !== undefined && value !== "") merged[key] = value;
    }
  }
  return merged;
}

function segmentMap(value: any): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value)) {
    const n = finite(raw);
    if (n !== null && n >= 0 && Number.isInteger(n)) out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

function bestCheckoutFor(record: any, ids: string[], stats: any): number | null {
  const map = record?.summary?.bestCheckoutByPlayer ?? record?.payload?.summary?.bestCheckoutByPlayer;
  if (map && typeof map === "object") {
    for (const id of ids) {
      const value = finite(map[id]);
      if (value !== null) return Math.max(0, value);
    }
  }
  const direct = finite(stats?.bestCheckout ?? stats?.bestFinish ?? stats?.best_co ?? stats?.bc);
  return direct === null ? null : Math.max(0, direct);
}

function normalizeParticipant(record: any, participant: any, options: X01IdentityResolverOptions, achievements?:X01AchievementMap): NormalizedX01Participant {
  const identity = resolveX01CanonicalIdentity(participant, record, options);
  const stats = findStatObject(record, participant) || {};
  const ids = [identity.historicalPlayerId, text(participant?.id), text(participant?.playerId), text(participant?.profileId)].filter(Boolean);
  const sums=[record?.summary,record?.payload?.summary,record?.decoded?.summary];
  const mappedAvg=sums.flatMap(summary=>[summary?.avg3ByPlayer?.[identity.historicalPlayerId],summary?.avg3d?.[identity.historicalPlayerId]]);
  const scoring=x01ScoringEvidence(
    knownX01Count(stats?.darts,stats?.dartsThrown,stats?.totalDarts,stats?.dt),
    knownX01Number(stats?.points,stats?.pointsScored,stats?.totalScore,stats?.scored,stats?.totalPoints),
    knownX01Number(stats?.avg3D,stats?.avg3,stats?.avg3d,stats?.avgVisit,stats?.average3,...mappedAvg));
  const {darts,points,avg3:avg3d}=scoring;
  const checkout=x01CheckoutEvidence(knownX01Count(stats.checkoutAttempts,stats.coAttempts,stats.checkoutattempts),knownX01Count(stats.checkoutHits,stats.coHits,stats.coSuccess,stats.checkoutSuccess,stats.checkoutSuccesses));

  const hits = (stats?.hits && typeof stats.hits === "object") ? stats.hits : (stats?.hitSummary || {});
  const segmentStats = stats?.bySegment || stats?.segments || {};
  const detail = record?.summary?.detailedByPlayer?.[identity.historicalPlayerId] || {};
  const buckets = detail?.bySegment || detail?.segments || {};
  const winnerId = text(record?.winnerId ?? record?.summary?.winnerId ?? record?.payload?.summary?.winnerId);
  const winner = winnerId ? ids.includes(winnerId) : null;

  return {
    ...identity,
    achievements: ids.map(id=>achievements?.[id]).find(value=>value!==undefined),
    name: text(participant?.name ?? participant?.displayName ?? stats?.name ?? "Joueur"),
    teamId: text(participant?.teamId ?? stats?.teamId) || null,
    darts,
    points,
    avg3d,
    scoringEstimated:scoring.estimated,
    hitsS: finite(hits?.S ?? stats?.hitsS ?? stats?.singles ?? stats?.singleHits),
    hitsD: finite(hits?.D ?? stats?.hitsD ?? stats?.doubles ?? stats?.doubleHits),
    hitsT: finite(hits?.T ?? stats?.hitsT ?? stats?.triples ?? stats?.tripleHits),
    bull25: finite(hits?.SBull ?? hits?.B25 ?? stats?.bull ?? stats?.bull25),
    bull50: finite(hits?.DBull ?? hits?.B50 ?? stats?.dBull ?? stats?.dbull ?? stats?.bull50),
    misses: finite(hits?.MISS ?? hits?.M ?? stats?.miss ?? stats?.misses),
    bestVisit: finite(stats?.bestVisit ?? stats?.bestVisitScore),
    bestCheckout: bestCheckoutFor(record, ids, stats),
    ...(checkout.attempts!==null?{checkoutAttempts:checkout.attempts}:{}),
    ...(checkout.successes!==null?{checkoutHits:checkout.successes}:{}),
    ...(knownX01Count(stats.busts,stats.bust)!==null?{busts:knownX01Count(stats.busts,stats.bust)!}:{}),
    bySegmentS: segmentMap(stats?.bySegmentS ?? segmentStats?.S ?? buckets?.S),
    bySegmentD: segmentMap(stats?.bySegmentD ?? segmentStats?.D ?? buckets?.D),
    bySegmentT: segmentMap(stats?.bySegmentT ?? segmentStats?.T ?? buckets?.T),
    legsWon: finite(stats?.legsWon),
    setsWon: finite(stats?.setsWon),
    rank: finite(stats?.rank ?? stats?.position),
    win: typeof stats?.win === "boolean" ? stats.win : typeof stats?.winner === "boolean" ? stats.winner : winner,
  };
}

function telemetryQuality(participants: NormalizedX01Participant[]): X01TelemetryQuality {
  if (!participants.length) return "unknown";
  const exact = participants.every((p) => !p.scoringEstimated && p.darts !== null && p.points !== null && p.hitsS !== null && p.hitsD !== null && p.hitsT !== null);
  if (exact) return "exact";
  const partial = participants.some((p) => p.darts !== null || p.points !== null || p.avg3d !== null || p.hitsS !== null || p.bestVisit !== null);
  if (partial) return "partial";
  return "summary_only";
}

export function normalizeX01HistoryRecord(
  record: any,
  options: X01IdentityResolverOptions = {}
): NormalizedX01Match | null {
  if (!isX01HistoryRecord(record)) return null;
  const context = getX01StatsContext(record);
  const achievementMap=readX01Achievements(record)?.byPlayer;
  const participants = uniqueHistoricalParticipants(participantsSource(record)).map((participant) =>
    normalizeParticipant(record, participant, options,achievementMap)
  );
  const storedAims=[record?.payload?.summary?.proDoubleStatsV1,record?.summary?.proDoubleStatsV1,record?.decoded?.summary?.proDoubleStatsV1,record?.compact?.d?.xd].map(readArchivedDoubleStats).find(x=>x?.players.some(p=>p.aimed));
  for(const part of participants){
    const archived=storedAims?.players.find(p=>p.id===part.historicalPlayerId);
    if(archived?.aimed){part.aimed=archived.aimed;part.aimedIncomplete=storedAims?.incomplete;}
  }
  // The compact report journal contains actual finishes, not possible checkout routes.
  // Only accept a complete report, with unique in-match names and explicit participant IDs.
  const snapshot=[record?.summary?.proMatchReportV1,record?.payload?.summary?.proMatchReportV1,record?.decoded?.summary?.proMatchReportV1].find(x=>x?.version===1&&x.incomplete===false);
  const journal=snapshot?.report?.details?.find((x:any)=>x?.title==="HISTORIQUE DES CHECKOUTS"&&x?.columns?.join("|")==="SET / LEG|JOUEUR|SORTIE|FLÉCHETTES");
  if(context.variant!=="team"&&Array.isArray(journal?.rows)&&Array.isArray(snapshot?.report?.players)&&journal.rows.every((r:any)=>Array.isArray(r)&&r.length===4&&knownX01Count(r[2])!==null&&Number(r[2])>0&&Number(r[2])<=180)){
    const names=snapshot.report.players.map((p:any)=>p?.name);
    if(new Set(names).size===names.length&&journal.rows.every((r:any)=>names.includes(r[1])))for(const part of participants){
      const owner=snapshot.report.players.find((p:any)=>p?.participantId===part.historicalPlayerId);
      if(!owner)continue;
      const values=journal.rows.filter((r:any)=>r[1]===owner.name).map((r:any)=>Number(r[2]));
      part.finishCount=values.length;part.finishTotal=values.reduce((n:number,v:number)=>n+v,0);
    }
  }
  const repaired = recoverSharedTeamVisits(record);
  if (repaired) for (const part of participants) {
    const side = repaired.model.sides.find(s => s.members.includes(part.historicalPlayerId));
    if (!side) continue;
    const visits = repaired.model.legs.flatMap(l => l.visits).filter(v => v.playerId === part.historicalPlayerId);
    const m = summarizeFloatingVisits(visits, repaired.config.outMode);
    const segment = (i: number) => Object.fromEntries(m.segments.map((row, n) => [String(n + 1), row[i]]));
    const lastLeg = repaired.model.legs.at(-1);
    const winningSide = lastLeg?.visits.find(v => v.finish)?.sideId;
    Object.assign(part, {
      teamId: side.id.replace(/^team:/, ''), darts: m.darts, points: m.points, avg3d: m.avg, scoringEstimated:m.estimated,
      hitsS: m.knownDarts === m.darts ? m.hits[1] : null,
      hitsD: m.knownDarts === m.darts ? m.hits[2] : null,
      hitsT: m.knownDarts === m.darts ? m.hits[3] : null,
      bull25: m.knownDarts === m.darts ? m.hits[4] : null,
      bull50: m.knownDarts === m.darts ? m.hits[5] : null,
      misses: m.knownDarts === m.darts ? m.hits[0] : null,
      bySegmentS: segment(0), bySegmentD: segment(1), bySegmentT: segment(2),
      bestVisit: m.best, bestCheckout: m.bestFinish, busts: m.busts,
      checkoutAttempts: m.opportunities, checkoutHits: m.finishes, finishTotal: visits.filter(v=>v.finish).reduce((n,v)=>n+v.score,0),finishCount:m.finishes, aimed:summarizeAimedDoubles(visits,repaired.config.outMode),aimedIncomplete:false,
      legsWon: repaired.model.legs.filter(l => l.visits.some(v => v.finish && v.sideId === side.id)).length,
      setsWon: repaired.state.teamSetsWon?.[side.id.replace(/^team:/, '')] ?? null,
      rank: null, win: winningSide ? winningSide === side.id : null,
    });
  }
  // Individual archives predating the compact double projection can still
  // contain a complete tagged replay. Use the same validated recovery as PDF.
  // Never downgrade an existing complete intent projection on a weaker save.
  if(!repaired && participants.some(p=>!p.aimed||p.aimedIncomplete)){
    try {
      const recovered=recoverX01Archive(record).data;
      if(recovered && !recovered.model.incomplete){
        for(const part of participants){
          if(!recovered.config.players.some(p=>p.id===part.historicalPlayerId))continue;
          const visits=recovered.model.legs.flatMap(l=>l.visits).filter(v=>v.playerId===part.historicalPlayerId);
          const m=summarizeFloatingVisits(visits,recovered.config.outMode);
          const aims=summarizeAimedDoubles(visits,recovered.config.outMode);
          if(!part.aimed||part.aimedIncomplete){part.aimed=aims;part.aimedIncomplete=false;}
          const segment=(i:number)=>Object.fromEntries(m.segments.map((row,n)=>[String(n+1),row[i]]));
          Object.assign(part,{points:m.points,darts:m.darts,avg3d:m.darts?m.avg:null,scoringEstimated:m.estimated,
            hitsS:m.knownDarts===m.darts?m.hits[1]:null,hitsD:m.knownDarts===m.darts?m.hits[2]:null,hitsT:m.knownDarts===m.darts?m.hits[3]:null,
            bull25:m.knownDarts===m.darts?m.hits[4]:null,bull50:m.knownDarts===m.darts?m.hits[5]:null,misses:m.knownDarts===m.darts?m.hits[0]:null,
            bySegmentS:segment(0),bySegmentD:segment(1),bySegmentT:segment(2),bestVisit:m.best,bestCheckout:m.bestFinish,busts:m.busts,
            checkoutAttempts:m.opportunities,checkoutHits:m.finishes,finishCount:m.finishes,finishTotal:visits.filter(v=>v.finish).reduce((n,v)=>n+v.score,0)});
        }
      }
    }catch{/* Leave the original summary untouched when replay is invalid. */}
  }
  const exactFinishes=[record?.summary?.x01FinishTotalsV1,record?.payload?.summary?.x01FinishTotalsV1,record?.decoded?.summary?.x01FinishTotalsV1,record?.compact?.d?.xf].map(readX01FinishTotalsV1);
  for(const part of participants){
    const totals=exactFinishes.find(m=>m&&Object.hasOwn(m.byPlayer,part.historicalPlayerId))?.byPlayer[part.historicalPlayerId];
    if(totals)Object.assign(part,totals);
  }
  return {
    matchId: text(record?.matchId ?? record?.id),
    archiveKeys:x01ArchiveKeys(record).filter((key):key is string=>!!key),
    ...(record?.meta?.matchConnect?.method==='bridge-archive'&&typeof record.meta.matchConnect.bridgeReport?.archiveId==='string'?{bridgeArchiveId:record.meta.matchConnect.bridgeReport.archiveId}:{}),
    date: Number(record?.finishedAt ?? record?.updatedAt ?? record?.createdAt ?? 0) || 0,
    status: text(record?.status || "finished").toLowerCase() || "finished",
    startScore: context.startScore,
    inMode: context.inMode,
    outMode: context.outMode,
    variant: context.variant,
    sourceSchema: sourceSchema(record),
    telemetryQuality: telemetryQuality(participants),
    participants,
  };
}
