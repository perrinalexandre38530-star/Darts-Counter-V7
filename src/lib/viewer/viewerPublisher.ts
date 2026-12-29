import type { CastSnapshot } from "../../cast/castTypes";
import type { ViewerLiveSnapshot } from "./types";
import { publishViewerSnapshot } from "./viewerClient";
import { getActiveViewerSession } from "./viewerSession";
import { castSnapshotToViewerSnapshot } from "./buildViewerSnapshot";
import { getViewerAutoPublish } from "./viewerSettings";
import { sendViewerHostSnapshot } from "./viewerRealtime";

// A fast click sequence can produce multiple snapshots inside 350 ms.
// Never discard the LAST result: coalesce for HTTP while sending realtime.
const HTTP_MIN_INTERVAL_MS = 200;
const VIEWER_DIAG_KEY = "dc_viewer_diag_v1";
let sessionId = "";
let revision = 0;
let lastUpdatedAt = 0;
let lastSentAt = 0;
let lastSignature = "";
let lastConfirmedSignature = "";
let pending: { snapshot: ViewerLiveSnapshot; reason: string; signature: string; attempts: number } | null = null;
let inFlight = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastErrorAt = 0;
let lastAutoPublishSkipAt = 0;

function diag(entry: string, extra?: any) {
  if (typeof window === "undefined") return;
  try {
    const prev = JSON.parse(window.localStorage.getItem(VIEWER_DIAG_KEY) || "[]");
    const next = Array.isArray(prev) ? prev : [];
    next.push({ at: Date.now(), entry, extra: extra ?? null });
    while (next.length > 80) next.shift();
    window.localStorage.setItem(VIEWER_DIAG_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("dc-viewer-diag"));
  } catch {}
}

function signatureOf(snapshot: ViewerLiveSnapshot) {
  try {
    return JSON.stringify({
      sport: snapshot.sport, game: snapshot.game, screen: snapshot.screen,
      phase: snapshot.phase, activePlayerId: snapshot.activePlayerId,
      currentPlayer: snapshot.currentPlayer,
      players: snapshot.players?.map((p) => ({
        id: p.id, score: p.score, isActive: p.isActive, lives: p.lives,
        rank: p.rank, target: p.target, eliminated: p.eliminated, stats: p.stats,
      })),
      match: snapshot.match, meta: snapshot.meta,
      recentEvents: snapshot.recentEvents, summary: snapshot.summary,
    });
  } catch { return String(Date.now()); }
}

function ensureSession(next: string) {
  if (sessionId === next) return;
  sessionId = next;
  revision = 0;
  lastUpdatedAt = 0;
  lastSentAt = 0;
  lastSignature = "";
  lastConfirmedSignature = "";
  pending = null;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  // The pending completion of another session is checked before rescheduling.
}

function scheduleFlush(delay = 0) {
  if (flushTimer !== null) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => { flushTimer = null; void flushLatest(); }, delay);
}

async function flushLatest() {
  if (inFlight || !pending) return;
  const active = getActiveViewerSession()?.sessionId || "";
  if (active !== sessionId) { ensureSession(active); return; }
  const delay = Math.max(0, HTTP_MIN_INTERVAL_MS - (Date.now() - lastSentAt));
  if (delay) { scheduleFlush(delay); return; }
  const job = pending;
  pending = null;
  inFlight = true;
  lastSentAt = Date.now();
  try {
    await publishViewerSnapshot(sessionId, job.snapshot);
    if (sessionId === job.snapshot.sessionId) {
      lastConfirmedSignature = job.signature;
      diag("viewer_publish_ok", { reason: job.reason, sessionId, game: job.snapshot.game,
        players: job.snapshot.players?.length || 0, rev: job.snapshot.rev });
    }
  } catch (e: any) {
    if (sessionId === job.snapshot.sessionId) {
      if (Date.now() - lastErrorAt > 3000) {
        lastErrorAt = Date.now();
        diag("viewer_publish_failed", { reason: job.reason, sessionId,
          error: String(e?.message || e || "Erreur") });
      }
      if (!pending && job.attempts < 2) pending = { ...job, attempts: job.attempts + 1 };
      // On reconnect, the TV can still receive the latest realtime packet.
    }
  } finally {
    inFlight = false;
    if (pending) scheduleFlush(pending.attempts ? 1100 : 0);
  }
}

export function getViewerDiagLog(): any[] {
  if (typeof window === "undefined") return [];
  try { const raw = JSON.parse(window.localStorage.getItem(VIEWER_DIAG_KEY) || "[]"); return Array.isArray(raw) ? raw : []; }
  catch { return []; }
}
export function clearViewerDiagLog() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(VIEWER_DIAG_KEY); window.dispatchEvent(new CustomEvent("dc-viewer-diag")); } catch {}
}

export function publishActiveViewerSnapshotFromCast(castSnapshot: CastSnapshot | null, reason = "cast_snapshot") {
  if (!castSnapshot) return false;
  if (!getViewerAutoPublish()) {
    if (Date.now() - lastAutoPublishSkipAt > 3000) {
      lastAutoPublishSkipAt = Date.now(); diag("viewer_publish_skipped_disabled", { reason });
    }
    return false;
  }
  const session = getActiveViewerSession();
  if (!session?.sessionId) return false;
  void publishActiveViewerSnapshot(castSnapshotToViewerSnapshot(castSnapshot, session.sessionId), reason);
  return true;
}

export async function publishActiveViewerSnapshot(snapshot: ViewerLiveSnapshot, reason = "snapshot") {
  const active = getActiveViewerSession();
  if (!active?.sessionId) return false;
  ensureSession(active.sessionId);
  const signature = signatureOf(snapshot);
  if (signature === lastSignature && (pending || signature === lastConfirmedSignature)) return true;
  lastSignature = signature;
  const now = Math.max(Date.now(), lastUpdatedAt + 1);
  lastUpdatedAt = now;
  const payload: ViewerLiveSnapshot = {
    ...snapshot, v: 1, sessionId, rev: ++revision, updatedAt: now,
  };
  // WebSocket delivers every *distinct* score/turn state immediately.
  // The HTTP fallback is serialized and always persists the newest state.
  const realtimeSent = sendViewerHostSnapshot(payload);
  pending = { snapshot: payload, reason, signature, attempts: 0 };
  if (!inFlight) scheduleFlush(0);
  diag("viewer_realtime_enqueue", { sessionId, rev: payload.rev, realtimeSent, reason });
  return true;
}
