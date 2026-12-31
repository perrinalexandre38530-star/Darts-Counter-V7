import {readArchivedDoubleStats} from "../lib/x01FloatingStats";
import { x01RecordPlayerColors } from "../lib/x01v3/x01PlayerColors";
import { readX01RecordFinishPressure } from "../lib/x01FinishPressure";
import { recoverSharedTeamVisits } from "../lib/x01TeamReplay";
import {isAxeRecord} from "../engine/axe/axeEngine";
import { bowlingVariantName } from "../engine/bowling/bowlingEngine";
import { isTenpinRecord, BOWLING_TENPIN, tenpinVariantOfRecord } from "../engine/bowling/bowlingHistory";
import { readX01Achievements, mergeAchievementCounts, X01_ACHIEVEMENTS } from "../lib/x01v3/x01Achievements";
import { X01MatchAchievementPanel } from "../components/X01AchievementCards";
import {BridgeHistoryViews} from "../components/matchConnect/BridgeHistoryViews";
import { getX01CriticalCheckpoint } from "../lib/x01CriticalCheckpoint";
import { buildCompetitionHistoryGroups, isNonPlayedCompetitionHistory } from "../lib/tournaments/competitionHistoryPolicy";
import { listTournamentsLocalAsync, listMatchesForTournamentLocalAsync } from "../lib/tournaments/storeLocal";
import { validP12Resume, validP12Arcade } from "../lib/consolidatedResumePolicy";
import HistoryLiveConflictNotice from "../components/HistoryLiveConflictNotice";
import { mssHitStyle } from "../components/MssDartHit";
import { uniqueHistoryParticipants } from "../lib/historyIdentityDedupe";
// @ts-nocheck
import { dartsFamilyHistoryKey } from "../lib/historyDartsVariants";
// ============================================
// src/pages/HistoryPage.tsx — Historique V2 Neon Deluxe
// - KPIs (sauvegardées / terminées / en cours)
// - Filtres J / S / M / A / ARV
// - Cartes stylées : mode, statut, format, scores
// - Décodage payload (base64 + gzip) pour récupérer config/summary
// ✅ FIX: “Voir stats” n’ouvre PLUS les pages X01 pour KILLER
//    -> KILLER : go("killer_summary", { rec })
// ✅ NEW: “Voir stats” ouvre une page dédiée pour SHANGHAI
//    -> SHANGHAI : go("shanghai_end", { rec })
// ✅ NEW: Reprendre/Voir en cours route aussi SHANGHAI vers "shanghai_play" / "shanghai"
// ✅ FIX CRICKET: “Voir stats” ouvre la fiche détaillée du match Cricket sélectionné
// ✅ DEBUG: logs RAW + logs AFTER FILTER (pour comprendre "Aucune partie ici")
// ✅ FIX BUILD: aucune dépendance npm "lz-string" (fallback via window.LZString si présent)
// ============================================

import { DuelHeaderCompact } from "../components/DuelHeaderCompact";
import { TeamsHeaderCompact } from "../components/TeamsHeaderCompact";
import { historyX01Format, historyWinCount, historyFinalPlacements, historyX01OutLabel, historySetLegRows } from "../lib/historyFinalPresentation";
import { historyMedallionProfile } from "../lib/historyAvatarPresentation";
import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./historyCompactList.css";
import type { Store } from "../lib/types";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import PageHeader from "../components/PageHeader";
import { useSport, type SportId } from "../contexts/SportContext";
import { History, type SavedMatch } from "../lib/history";
import { captureIncrementalJournalScope, isIncrementalJournalScopeCurrent, type IncrementalJournalScope } from "../lib/incrementalBackupJournal";
import { saveStore } from "../lib/storage";
import { getCanonicalAccountScopeId } from "../lib/canonicalAccountScope";
import { listIdentityIdsForCanonicalProfile } from "../data/identityAliases";
import { loadLinkedProfileProjection } from "../lib/linkedProfileSync";
import { isOnlineRecord } from "../lib/x01StatsSource";

import { buildMatchSharePacket, isMatchSharePacketV1, shareOneMatch, type MatchSharePacketV1 } from "../lib/matchShare";
import { visualReportFromHistory, exportChallengeResults, downloadChallengeFile, prepareChallengeShare, sharePreparedChallenge, type ChallengeExportReport, type ChallengeExportResult, type ChallengePreparedShare } from "../lib/challengeResultsExport";
import { ChallengeReportActions, ChallengeReportPreview, ChallengeReportShareDialog, type ChallengeReportFormat } from "../components/ChallengeReportUI";
import { importRecoveredHistoryJson } from "../lib/importRecoveredHistory";
import { exportHistoryDump, importHistoryDump } from "../lib/historyCloud";
import { buildFullHistoryBackup, extractHistoryDumpFromJson, saveFullHistoryBackupFile } from "../lib/historyFileTransfer";
import { rebuildStatsFromHistory, scheduleStatsIndexRefresh } from "../lib/stats/rebuildStatsFromHistory";
import { isQuickPartyRecord, quickPartyParticipants, quickPartyProfileLinks } from "../lib/quickParty";
import { inboxAddLocal, inboxListLocal, inboxRemoveLocal, type InboxItemLocal } from "../lib/matchInboxLocal";
import { applyBabyFootImportRules, isBabyFootShareLike } from "../lib/babyfootImportRules";
import { listInboxCloud, sendMatchToFriendUserId, setInboxStatusCloud, type InboxRowCloud } from "../lib/matchInboxCloud";
import { listFriends, type OnlineFriendUser } from "../lib/friendsApi";
import { makeAvatarPlaceholderDataUrl } from "../lib/avatarSafe";
import { saveJsonValueToDevice } from "../lib/nativeJsonFileTransfer";
import logoDarts from "../assets/games/logo-darts.webp";
import logoBowling from "../assets/games/logo-bowling.webp";
import BackDot from "../components/BackDot";
import logoPingPong from "../assets/games/logo-pingpong.webp";
import logoPetanque from "../assets/games/logo-petanque.webp";
import logoBabyfoot from "../assets/games/logo-babyfoot.webp";
import { getTeamAvatarUrl } from "../assets/teamAvatars";
import ProfileAvatar from "../components/ProfileAvatar";
import CargoHistoryScoreBlock from "../components/history/CargoHistoryScoreBlock";
import OceanControlHistoryScoreBlock from "../components/history/OceanControlHistoryScoreBlock";
import FootballHistoryScoreBlock from "../components/history/FootballHistoryScoreBlock";
import CapitalHistoryMatchDetail from "../components/history/CapitalHistoryMatchDetail";
import tickerHistoriqueFr from "../assets/tickers/ticker_historique.png";
import tickerHistoryEn from "../assets/tickers/ticker_history.png";
import { createHistoryModeTickerResolver } from "./historyModeTicker";


/* ---------- Icônes ---------- */

const Icon = {
  Trophy: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path
        fill="currentColor"
        d="M6 2h12v2h3a1 1 0 0 1 1 1v1a5 5 0 0 1-5 5h-1.1A6 6 0 0 1 13 13.9V16h3v2H8v-2h3v-2.1A6 6 0 0 1 8.1 11H7A5 5 0 0 1 2 6V5a1 1 0 0 1 1-1h3V2Z"
      />
    </svg>
  ),
  Eye: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path
        fill="currentColor"
        d="M12 5c5.5 0 9.5 4.5 10 7-0.5 2.5-4.5 7-10 7S2.5 14.5 2 12c.5-2.5 4.5-7 10-7Zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"
      />
    </svg>
  ),
  Play: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M8 5v14l11-7z" />
    </svg>
  ),
  Trash: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path
        fill="currentColor"
        d="M9 3h6l1 2h5v2H3V5h5l1-2Zm-3 6h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9Z"
      />
    </svg>
  ),

  Share: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path
        fill="currentColor"
        d="M18 16a3 3 0 0 0-2.4 1.2L8.9 13.7a3.2 3.2 0 0 0 0-3.4l6.6-3.5A3 3 0 1 0 15 5a3 3 0 0 0 .1.7L8.5 9.2A3 3 0 1 0 9 15l6.1 3.2A3 3 0 1 0 18 16Z"
      />
    </svg>
  ),
  Send: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M2 21 23 12 2 3v7l15 2-15 2v7Z" />
    </svg>
  ),
  // Import = flèche qui ENTRE dans le bac (vers le bas).
  Import: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M11 3h2v10.17l3.59-3.58L18 11l-6 6-6-6 1.41-1.41L11 13.17V3Zm-6 16h14v2H5v-2Z" />
    </svg>
  ),
  // Export = flèche qui SORT du bac (vers le haut).
  Export: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M11 17h2V6.83l3.59 3.58L18 9l-6-6-6 6 1.41 1.41L11 6.83V17Zm-6 2h14v2H5v-2Z" />
    </svg>
  ),
  Refresh: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.76-4.24L13 11h8V3l-3.3 3.3Z" />
    </svg>
  ),
  Filter: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />
    </svg>
  ),
  Broom: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M15.4 2.6a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8l-6.5 6.5-3-3 6.5-6.5ZM7.9 10.1l4 4-1.3 1.3c-.5.5-1.2.8-1.9.8H7.6L6.4 20H4.1l1.6-5.2c.2-.8.7-1.5 1.3-2.1l.9-.9ZM12.8 15.2l1.8-1.8 1.4 1.4-1.8 1.8 2.7 2.7-1.4 1.4-2.7-2.7-2.6 2.6-1.4-1.4 2.6-2.6-1.4-1.4 1.4-1.4 1.4 1.4Z" />
    </svg>
  ),
  Gamepad: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M7 8h10a5 5 0 0 1 4.8 3.6l.8 2.8a3.3 3.3 0 0 1-5.4 3.3L15 15H9l-2.2 2.7a3.3 3.3 0 0 1-5.4-3.3l.8-2.8A5 5 0 0 1 7 8Zm-1 3v2H4v2h2v2h2v-2h2v-2H8v-2H6Zm10.5 1.4a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Zm3 3a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z" />
    </svg>
  ),
  User: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5Z" />
    </svg>
  ),
  Archive: (p: any) => (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
    </svg>
  ),
  Inbox: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M19 3H5a2 2 0 0 0-2 2v14l4-4h12a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-2 8h-3l-2 2h-2l-2-2H5V5h14v6Z" />
    </svg>
  ),
  Check: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M9 16.2 4.8 12 3.4 13.4 9 19 21 7 19.6 5.6 9 16.2Z" />
    </svg>
  ),
  X: (p: any) => (
    <svg viewBox="0 0 24 24" width={18} height={18} {...p}>
      <path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3 1.4 1.4Z" />
    </svg>
  ),
};

/* ---------- Types ---------- */

export type SavedEntry = SavedMatch & {
  resumeId?: string;
  game?: { mode?: string; startScore?: number };
  summary?: any;
  winnerName?: string | null;
  decoded?: any; // payload décodé
};

function safeArray<T = any>(v: any): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function isUsableSavedEntry(v: any): boolean {
  try {
    const id = String(v?.id ?? v?.matchId ?? v?.resumeId ?? "").trim();
    if (!id || isNonPlayedCompetitionHistory(v)) return false;
    // Training Lab sessions belong to the Centre d’entraînement, not match History.
    // Preserve legacy records in storage: this is a presentation filter, not deletion.
    const trainingModes = [v?.kind, v?.mode, v?.game?.mode, v?.summary?.mode, v?.payload?.mode, v?.payload?.kind];
    if (trainingModes.some((mode: any) => String(mode || "").toLowerCase() === "training_lab") ||
        ((v?.game?.isTraining || v?.summary?.isTraining || v?.payload?.isTraining) &&
         trainingModes.some((mode: any) => String(mode || "").toLowerCase() === "training_lab"))) return false;
    // Une configuration CHALLENGE ouverte puis quittée sans aucune fléchette
    // n'est pas une partie et ne doit apparaître dans aucun onglet historique.
    const modeBlob = [v?.kind, v?.mode, v?.game?.mode, v?.summary?.mode, v?.payload?.mode, v?.payload?.kind]
      .map((x: any) => String(x || "").toLowerCase()).join("|");
    if (modeBlob.includes("challenge")) {
      const played = [v?.payload?.entries, v?.payload?.events, v?.resume?.state?.log, v?.resume?.state?.entries, v?.payload?.state?.log, v?.payload?.state?.entries]
        .some((rows: any) => Array.isArray(rows) && rows.length > 0);
      const recordedDarts = [v?.summary?.darts, v?.summary?.dartsThrown, ...safeArray(v?.summary?.perPlayer).map((p:any) => p?.darts ?? p?.dartsThrown), ...safeArray(v?.summary?.rankings).map((p:any) => p?.darts ?? p?.dartsThrown)].some(n => Number(n) > 0);
      if (!played && !recordedDarts && !challengeHistoryHasStarted(v)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeSavedEntry(v: any): SavedEntry {
  const out: any = { ...(v || {}) };
  const id = String(out?.id ?? out?.matchId ?? out?.resumeId ?? "").trim();
  if (id) {
    out.id = id;
    if (!out.matchId) out.matchId = id;
  }
  out.players = safeArray(out.players);
  out.summary = out.summary && typeof out.summary === "object" ? out.summary : {};
  out.game = out.game && typeof out.game === "object" ? out.game : {};
  return out as SavedEntry;
}

/* ---------- Helpers players / avatars ---------- */

function getId(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return String(v.id || v.playerId || v.profileId || v._id || v.pid || "");
}
function getName(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return String(v.name || v.displayName || v.username || v.nickname || v.surname || v.firstName || "");
}
function normHistoryName(v: any): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
function historyIdMatches(a: any, b: any): boolean {
  const aa = String(a ?? "").trim();
  const bb = String(b ?? "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  return aa.length >= 16 && bb.length >= 16 && (aa.startsWith(bb) || bb.startsWith(aa));
}
function getAvatarUrl(store: Store, v: any): string | null {
  if (v && typeof v === "object" && (v.avatarDataUrl || v.avatarUrl || v.avatar_url || v.avatar)) {
    return String(v.avatarDataUrl || v.avatarUrl || v.avatar_url || v.avatar);
  }
  const id = getId(v);
  const name = normHistoryName(getName(v));
  const anyStore: any = store as any;
  const list: any[] = [
    ...(Array.isArray(anyStore?.profiles) ? anyStore.profiles : []),
    ...(Array.isArray(anyStore?.profiles?.list) ? anyStore.profiles.list : []),
    ...(Array.isArray(anyStore?.localProfiles) ? anyStore.localProfiles : []),
    ...(Array.isArray(anyStore?.bots) ? anyStore.bots : []),
    ...(Array.isArray(anyStore?.cpuBots) ? anyStore.cpuBots : []),
    ...(Array.isArray(anyStore?.teams) ? anyStore.teams : []),
    ...(Array.isArray(anyStore?.avatarGallery) ? anyStore.avatarGallery : []),
  ];
  const hit = list.find((p) => {
    const ids = [p?.id, p?.playerId, p?.profileId, p?.userId, p?.uid, p?.ownerId].filter(Boolean);
    const pn = normHistoryName(getName(p) || p?.surname || p?.nickname || p?.displayName || p?.label);
    return ids.some((x) => historyIdMatches(x, id)) || (!!name && !!pn && pn === name);
  });
  return hit?.avatarDataUrl ?? hit?.avatarUrl ?? hit?.avatar_url ?? hit?.avatar ?? hit?.imageUrl ?? hit?.url ?? null;
}

/* ---------- Mode / status ---------- */

function historyModeTokens(e: SavedEntry): string[] {
  const anyE: any = e as any;
  return [
    anyE?.kind,
    anyE?.mode,
    anyE?.variant,
    anyE?.gameId,
    anyE?.variantId,
    anyE?.game?.mode,
    anyE?.game?.gameId,
    anyE?.summary?.mode,
    anyE?.summary?.gameId,
    anyE?.summary?.variantId,
    anyE?.summary?.game?.mode,
    anyE?.payload?.mode,
    anyE?.payload?.gameId,
    anyE?.payload?.variantId,
    anyE?.payload?.config?.gameId,
    anyE?.payload?.config?.variantId,
    anyE?.payload?.resumeConfig?.gameId,
    anyE?.payload?.resumeConfig?.variantId,
    anyE?.payload?.state?.resumeConfig?.gameId,
    anyE?.payload?.state?.resumeConfig?.variantId,
  ]
    .filter((value) => value !== undefined && value !== null && String(value).trim() !== "")
    .map((value) => String(value).trim().toLowerCase());
}

function baseMode(e: SavedEntry) {
  const tokens = historyModeTokens(e);
  if (tokens.some((token) => token.includes("killer_progressive") || token.includes("killer-progressive") || token === "progressive")) {
    return "killer_progressive";
  }

  const k = String((e as any)?.kind || "").trim().toLowerCase();
  const m = String((e as any)?.game?.mode || (e as any)?.gameId || "").trim().toLowerCase();
  if (k === "leg") return m || "x01";
  return k || m || tokens[0] || "x01";
}

function isKillerEntry(e: SavedEntry) {
  return historyModeTokens(e).some((token) => token.includes("killer")) || baseMode(e).includes("killer");
}

function isShanghaiEntry(e: SavedEntry) {
  const m = baseMode(e);
  const s1 = String((e as any)?.summary?.mode || "");
  const s2 = String((e as any)?.payload?.mode || "");
  const s3 = String((e as any)?.decoded?.config?.mode || "");
  return (
    m.includes("shanghai") ||
    s1.toLowerCase().includes("shanghai") ||
    s2.toLowerCase().includes("shanghai") ||
    s3.toLowerCase().includes("shanghai")
  );
}

function isBatardEntry(e: SavedEntry) {
  const m = baseMode(e);
  const s1 = String((e as any)?.summary?.mode || "");
  const s2 = String((e as any)?.payload?.mode || "");
  const s3 = String((e as any)?.decoded?.config?.mode || "");
  const k = String((e as any)?.kind || (e as any)?.payload?.kind || "");
  return (
    m.includes("batard") ||
    m.includes("bastard") ||
    k.toLowerCase().includes("batard") ||
    s1.toLowerCase().includes("batard") ||
    s2.toLowerCase().includes("batard") ||
    s3.toLowerCase().includes("batard")
  );
}

function isBabyFootEntry(e: SavedEntry) {
  const m = baseMode(e);
  const sport = String((e as any)?.sport || (e as any)?.payload?.sport || (e as any)?.summary?.sport || "").toLowerCase();
  const kind = String((e as any)?.kind || (e as any)?.payload?.kind || "").toLowerCase();
  const pm = String((e as any)?.payload?.mode || (e as any)?.payload?.summary?.mode || (e as any)?.summary?.mode || "").toLowerCase();
  return sport.includes("babyfoot") || sport.includes("baby-foot") || kind.includes("babyfoot") || kind.includes("baby-foot") || m.includes("babyfoot") || m.includes("baby-foot") || pm.includes("babyfoot") || pm.includes("baby-foot");
}

function babyFootNumber(value: any, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function babyFootHistoryData(e: SavedEntry) {
  const anyE: any = e as any;
  const payload = anyE?.payload && typeof anyE.payload === "object" && !Array.isArray(anyE.payload) ? anyE.payload : {};
  const summary = {
    ...(payload?.summary && typeof payload.summary === "object" ? payload.summary : {}),
    ...(anyE?.summary && typeof anyE.summary === "object" ? anyE.summary : {}),
  };
  const stats = summary?.stats || payload?.stats || {};
  const special = summary?.specialStats || payload?.specialStats || {};
  const sideA = stats?.teamA || {};
  const sideB = stats?.teamB || {};
  const teamA = String(summary?.teamA || payload?.teamA || sideA?.name || anyE?.teamA || "TEAM A");
  const teamB = String(summary?.teamB || payload?.teamB || sideB?.name || anyE?.teamB || "TEAM B");
  const scoreA = babyFootNumber(summary?.scoreA ?? payload?.scoreA ?? sideA?.score ?? anyE?.scoreA);
  const scoreB = babyFootNumber(summary?.scoreB ?? payload?.scoreB ?? sideB?.score ?? anyE?.scoreB);
  const setsA = babyFootNumber(summary?.setsA ?? payload?.setsA ?? sideA?.sets);
  const setsB = babyFootNumber(summary?.setsB ?? payload?.setsB ?? sideB?.sets);
  const totalDemi = babyFootNumber(stats?.totalDemi, babyFootNumber(sideA?.demi, babyFootNumber(special?.demiA)) + babyFootNumber(sideB?.demi, babyFootNumber(special?.demiB)));
  const totalGamelle = babyFootNumber(stats?.totalGamelle, babyFootNumber(sideA?.gamelle, babyFootNumber(special?.gamelleA)) + babyFootNumber(sideB?.gamelle, babyFootNumber(special?.gamelleB)));
  const totalPeche = babyFootNumber(stats?.totalPeche, babyFootNumber(sideA?.peche, babyFootNumber(special?.pecheOffA) + babyFootNumber(special?.pecheDefA)) + babyFootNumber(sideB?.peche, babyFootNumber(special?.pecheOffB) + babyFootNumber(special?.pecheDefB)));
  const totalPissette = babyFootNumber(stats?.totalPissette, babyFootNumber(sideA?.pissette, babyFootNumber(special?.pissetteA)) + babyFootNumber(sideB?.pissette, babyFootNumber(special?.pissetteB)));
  const winnerTeam = String(summary?.winnerTeam || payload?.winnerTeam || anyE?.winnerTeam || "").toUpperCase();
  return { payload, summary, stats, teamA, teamB, scoreA, scoreB, setsA, setsB, totalDemi, totalGamelle, totalPeche, totalPissette, winnerTeam };
}



type GameFilterKey = "all" | string;
type PlayerFilterKey = "all" | string;

const SPORT_GAME_FILTERS: Record<string, { key: string; label: string; aliases: string[] }[]> = {
  bowling: [{key:BOWLING_TENPIN,label:"Ten-pin",aliases:[BOWLING_TENPIN]},...["no-tap-9","no-tap-8","baker","handicap"].map(v=>({key:"bowling_"+v,label:bowlingVariantName(v as Parameters<typeof bowlingVariantName>[0]),aliases:[]}))],
  darts: [
    { key: "x01", label: "X01", aliases: ["x01", "leg", "301", "501", "701", "901"] },
    { key: "cricket", label: "Cricket", aliases: ["cricket", "cricket_cut_throat", "cut_throat", "cut-throat", "enculette", "vache"] },
    { key: "killer", label: "Killer", aliases: ["killer"] },
    { key: "challenge_solo", label: "CHALLENGE SOLO", aliases: ["challenge_solo"] },
    { key: "challenge_multi", label: "CHALLENGE DUEL / MULTI", aliases: ["challenge_multi"] },
    { key: "shanghai", label: "Shanghai", aliases: ["shanghai"] },
    { key: "golf", label: "Golf", aliases: ["golf"] },
    { key: "territories", label: "Territories", aliases: ["territories", "territoires", "departement", "département"] },
    { key: "darts_firefighter", label: "DARTS FIREFIGHTER", aliases: ["darts_firefighter", "darts firefighter", "firefighter"] },
    { key: "darts_poker", label: "DARTS POKER", aliases: ["darts_poker", "darts poker", "dartspoker"] },
    { key: "cargo", label: "CARGO", aliases: ["cargo"] },
    { key: "castle", label: "CASTLE", aliases: ["castle", "chateau", "château"] },
    { key: "gotcha", label: "GOTCHA", aliases: ["gotcha"] },
    { key: "hare_hounds", label: "HARE & HOUNDS", aliases: ["hare_hounds", "hare & hounds", "harehounds", "hare and hounds"] },
    { key: "pendu", label: "PENDU", aliases: ["pendu", "hangman"] },
    { key: "menteur", label: "MENTEUR", aliases: ["menteur", "liar", "bluff"] },
    { key: "crados", label: "CRADOS", aliases: ["crados", "crado", "dirty", "slime"] },
    { key: "bss_king", label: "BSS KING", aliases: ["bss_king", "bss king", "bss", "boit-sans-soif"] },
    { key: "fifty_one_by_five", label: "51 BY 5", aliases: ["fifty_one_by_five", "51 by 5", "51_by_5", "51by5"] },
    { key: "looper", label: "LOOPER", aliases: ["looper", "loops", "loopy"] },
    { key: "call_three", label: "CALL THREE", aliases: ["call_three", "call three", "callthree"] },
    { key: "steeplechase", label: "STEEPLECHASE", aliases: ["steeplechase", "steeple chase"] },
    { key: "ptit_hun", label: "P’TIT 1", aliases: ["ptit_hun", "ptit hun", "p'tit hun", "petit hun", "ptit 1", "p'tit 1", "petit 1", "petit un"] },
    { key: "ocean_control", label: "OCEAN CONTROL", aliases: ["ocean_control", "ocean control", "oceancontrol"] },
    { key: "football", label: "DARTS FOOTBALL", aliases: ["football", "darts football", "football_darts"] },
    { key: "battle_royale", label: "Battle Royale", aliases: ["battle_royale", "battle", "royale"] },
    { key: "warfare", label: "Warfare", aliases: ["warfare"] },
    { key: "chase", label: "CHASE", aliases: ["chase"] },
    { key: "five_lives", label: "Les 5 vies", aliases: ["five_lives", "five lives", "5 vies", "cinq vies"] },
    { key: "gros_6", label: "GROS 6", aliases: ["gros_6", "gros 6", "gros6", "big_6", "big 6", "big6"] },
    { key: "scram", label: "SCRAM", aliases: ["scram"] },
    { key: "baseball", label: "Baseball", aliases: ["baseball", "baseball darts"] },
    { key: "attrape_moi", label: "Attrape-moi", aliases: ["attrape_moi", "attrape moi", "attrape-moi", "catch me", "catchme"] },
    { key: "president", label: "Président", aliases: ["president", "président"] },
    { key: "bobs_27", label: "Bob’s 27", aliases: ["bobs_27", "bobs27", "bob's 27", "bob’s 27"] },
    { key: "split_score", label: "SPLIT SCORE", aliases: ["split_score", "split score", "splitscore"] },
    { key: "halve_it", label: "HALVE-IT", aliases: ["halve_it", "halve-it", "halve it", "half-it"] },
    { key: "shooter", label: "SHOOTER", aliases: ["shooter"] },
    { key: "darts_racer", label: "DARTS RACER", aliases: ["darts_racer", "darts racer", "dartsracer", "mario_kart", "mario kart"] },
    { key: "prisoner", label: "Prisoner", aliases: ["prisoner"] },
    { key: "capital", label: "Capital", aliases: ["capital"] },
    { key: "loterie", label: "LOTERIE", aliases: ["loterie", "lottery"] },
    { key: "batard", label: "Bâtard", aliases: ["batard", "bastard", "bâtard"] },
    { key: "clock", label: "Horloge", aliases: ["clock", "tourdelhorloge", "tour_de_lhorloge", "tdh"] },
    { key: "training", label: "Training", aliases: ["training", "entrainement", "practice"] },
    { key: "countup", label: "Count Up", aliases: ["countup", "count_up"] },
    { key: "v170", label: "170", aliases: ["game_170", "game170", "v170", "170"] },
    { key: "jdc", label:"JDC",aliases:["jdc"] },
    { key: "happy_mille", label: "HAPPY MILLE", aliases: ["happy_mille", "happymille"] },
    { key: "closest_center", label: "Darts Pétanque · Plus près du centre", aliases: ["closest_center", "closestcenter", "darts petanque", "dartspetanque", "plus pres du centre", "plus près du centre"] },
  ],
  petanque: [
    { key: "petanque", label: "Pétanque", aliases: ["petanque", "petanque_classic", "classic"] },
    { key: "simple", label: "Simple", aliases: ["simple", "solo"] },
    { key: "doublette", label: "Doublette", aliases: ["doublette", "2v2"] },
    { key: "triplette", label: "Triplette", aliases: ["triplette", "3v3"] },
  ],
  pingpong: [
    { key: "pingpong", label: "Ping-pong", aliases: ["pingpong", "ping_pong", "tabletennis", "table_tennis"] },
    { key: "match", label: "Match", aliases: ["match", "classic"] },
    { key: "sets", label: "Sets", aliases: ["sets", "set"] },
  ],
  babyfoot: [
    { key: "babyfoot", label: "Babyfoot", aliases: ["babyfoot", "foosball"] },
    { key: "match", label: "Match", aliases: ["match", "classic"] },
    { key: "sets", label: "Sets", aliases: ["sets", "set"] },
  ],
  molkky: [
    { key: "molkky", label: "Mölkky", aliases: ["molkky", "molky", "mölkky"] },
  ],
  dicegame: [
    { key: "dicegame", label: "Dice Game", aliases: ["dicegame", "dice", "dice_game"] },
  ],
};

function normalizeToken(v: any): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function collectEntryModeTokens(e: SavedEntry): string[] {
  const anyE: any = e as any;
  const values = [
    anyE.kind,
    anyE.mode,
    anyE.variant,
    anyE.sport,
    anyE.game?.mode,
    anyE.game?.kind,
    anyE.game?.variant,
    anyE.summary?.mode,
    anyE.summary?.kind,
    anyE.summary?.game?.mode,
    anyE.summary?.game?.kind,
    anyE.summary?.config?.mode,
    anyE.payload?.mode,
    anyE.payload?.kind,
    anyE.payload?.sport,
    anyE.payload?.config?.mode,
    anyE.payload?.config?.kind,
    anyE.payload?.game?.mode,
    anyE.decoded?.mode,
    anyE.decoded?.kind,
    anyE.decoded?.sport,
    anyE.decoded?.config?.mode,
    anyE.decoded?.config?.kind,
    anyE.decoded?.game?.mode,
    anyE.decoded?.game?.kind,
    baseMode(e),
  ];
  const out = values.map(normalizeToken).filter(Boolean);
  return [...new Set(out)];
}

function challengeHistoryMatchMode(e: SavedEntry): "solo" | "multi" | null {
  const anyE: any = e as any;
  const raw = String(
    anyE?.game?.matchMode ??
    anyE?.matchMode ??
    anyE?.summary?.matchMode ??
    anyE?.summary?.config?.matchMode ??
    anyE?.payload?.config?.matchMode ??
    anyE?.payload?.matchMode ??
    anyE?.payload?.summary?.matchMode ??
    anyE?.decoded?.config?.matchMode ??
    anyE?.decoded?.matchMode ??
    anyE?.decoded?.summary?.matchMode ??
    ""
  ).toLowerCase().trim();
  if (raw === "solo") return "solo";
  if (["duel", "multi", "teams", "team", "equipes", "equipe", "équipe", "équipes"].includes(raw)) return "multi";

  // Compatibilité historique : les anciennes sauvegardes Challenge ne mettaient
  // pas toujours matchMode au même niveau. On déduit alors le format à partir
  // de toutes les listes de participants connues, pas seulement e.players.
  const candidates = [
    anyE?.players,
    anyE?.summary?.players,
    anyE?.summary?.rankings,
    anyE?.summary?.perPlayer,
    anyE?.payload?.players,
    anyE?.payload?.finalPlayers,
    anyE?.payload?.summary?.players,
    anyE?.payload?.summary?.rankings,
    anyE?.payload?.summary?.perPlayer,
    anyE?.decoded?.players,
    anyE?.decoded?.finalPlayers,
    anyE?.decoded?.summary?.players,
    anyE?.decoded?.summary?.rankings,
    anyE?.decoded?.summary?.perPlayer,
  ].map(safeArray).filter((rows) => rows.length > 0);
  const players = candidates.sort((a, b) => b.length - a.length)[0] || [];
  if (players.length === 1) return "solo";
  if (players.length > 1) return "multi";
  return null;
}

function isChallengeHistoryEntry(e: SavedEntry): boolean {
  const anyE: any = e as any;
  const explicit = [
    anyE?.kind, anyE?.mode, anyE?.game?.mode, anyE?.game?.kind,
    anyE?.summary?.kind, anyE?.summary?.mode, anyE?.summary?.title,
    anyE?.payload?.kind, anyE?.payload?.mode, anyE?.payload?.summary?.kind,
    anyE?.payload?.summary?.mode, anyE?.payload?.summary?.title,
    anyE?.decoded?.kind, anyE?.decoded?.mode, anyE?.decoded?.summary?.kind,
    anyE?.decoded?.summary?.mode, anyE?.decoded?.summary?.title,
  ].map(normalizeToken);
  return explicit.some((token) => token === "challenge" || token.includes("challenge")) ||
    collectEntryModeTokens(e).some((token) => token === "challenge" || token.includes("challenge"));
}

function challengeHistoryEventCount(e: SavedEntry): number {
  const anyE: any = e as any;
  const arrays = [
    anyE?.resume?.state?.log,
    anyE?.resume?.state?.entries,
    anyE?.resume?.livePayload?.entries,
    anyE?.resume?.livePayload?.events,
    anyE?.payload?.entries,
    anyE?.payload?.events,
    anyE?.payload?.state?.log,
    anyE?.decoded?.entries,
    anyE?.decoded?.events,
    anyE?.decoded?.state?.log,
  ];
  return arrays.reduce((max, value) => Math.max(max, safeArray(value).length), 0);
}

function challengeHistoryHasStarted(e: SavedEntry): boolean {
  if (!isChallengeHistoryEntry(e)) return true;
  const anyE: any = e as any;
  if (challengeHistoryEventCount(e) > 0) return true;
  const darts = [
    anyE?.summary?.darts,
    anyE?.summary?.dartsThrown,
    anyE?.payload?.summary?.darts,
    anyE?.payload?.summary?.dartsThrown,
    ...safeArray(anyE?.summary?.perPlayer).flatMap((p: any) => [p?.darts, p?.dartsThrown]),
    ...safeArray(anyE?.summary?.rankings).flatMap((p: any) => [p?.darts, p?.dartsThrown]),
    ...safeArray(anyE?.payload?.players).flatMap((p: any) => [p?.darts, p?.dartsThrown]),
    ...safeArray(anyE?.payload?.finalPlayers).flatMap((p: any) => [p?.darts, p?.dartsThrown]),
  ].some((v: any) => Number(v) > 0);
  if (darts) return true;
  // Une sauvegarde explicitement terminée est forcément une partie réellement jouée,
  // même pour les anciens enregistrements qui ne conservaient pas le journal complet.
  return String(anyE?.status || anyE?.summary?.status || anyE?.payload?.status || anyE?.payload?.summary?.status || "").toLowerCase() === "finished" ||
    anyE?.summary?.finished === true || anyE?.payload?.summary?.finished === true || !!anyE?.finishedAt;
}

function inferGameFilterKey(e: SavedEntry, sport: SportId): string {
  if(isTenpinRecord(e)){const variant=tenpinVariantOfRecord(e);return variant==="classic"?BOWLING_TENPIN:"bowling_"+variant;}
  if (sport === "darts") {
    const familyKey = dartsFamilyHistoryKey(e);
    if (familyKey) return familyKey;
    if (isChallengeHistoryEntry(e)) return challengeHistoryMatchMode(e) === "solo" ? "challenge_solo" : "challenge_multi";
    if (isKillerEntry(e)) return "killer";
    if (isShanghaiEntry(e)) return "shanghai";
    if (isBatardEntry(e)) return "batard";
  }
  const filters = SPORT_GAME_FILTERS[sport] || [];
  const tokens = collectEntryModeTokens(e);
  for (const f of filters) {
    const aliases = [f.key, f.label, ...(f.aliases || [])].map(normalizeToken).filter(Boolean);
    if (aliases.some((a) => tokens.some((t) => t === a || t.includes(a) || a.includes(t)))) return f.key;
  }
  return tokens[0] || "unknown";
}

function inferSportKey(e: SavedEntry): string {
  if(isAxeRecord(e))return "axethrowing";
  if(isTenpinRecord(e))return "bowling";
  const tokens = collectEntryModeTokens(e);
  const joined = tokens.join("|");
  if (/closest_center|closestcenter|dartspetanque|darts petanque/.test(joined)) return "darts";
  if (/petanque|boule/.test(joined)) return "petanque";
  if (/pingpong|ping_pong|tabletennis|table_tennis/.test(joined)) return "pingpong";
  if (/babyfoot|foosball/.test(joined)) return "babyfoot";
  if (/molkky|molky/.test(joined)) return "molkky";
  if (/dicegame|dice_game|dice/.test(joined)) return "dicegame";
  if (/x01|leg|cricket|killer|shanghai|golf|baseball|attrape|catchme|president|bobs_27|bobs27|halve_it|halve-it|shooter|darts_racer|dartsracer|mario_kart|darts_firefighter|firefighter|darts_poker|dartspoker|poker|cargo|castle|gotcha|hare_hounds|harehounds|pendu|menteur|crados|bss_king|challenge|fifty_one_by_five|51_by_5|51by5|looper|call_three|callthree|steeplechase|ptit_hun|ptithun|ocean_control|oceancontrol|football|football_darts|prisoner|loterie|lottery|gros_6|gros6|big_6|big6|batard|bastard|clock|countup|training|darts/.test(joined)) return "darts";
  return "darts";
}


function isGenericDartsSummaryMode(mode: string): boolean {
  const m = normalizeToken(mode);
  return [
    "battleroyale",
    "battle_royale",
    "warfare",
    "chase",
    "fivelives",
    "five_lives",
    "gros6",
    "gros_6",
    "big6",
    "big_6",
    "les5vies",
    "scram",
    "baseball",
    "attrapemoi",
    "president",
    "bobs_27",
    "bobs27",
    "splitscore",
    "halve_it",
    "halveit",
    "shooter",
    "dartsracer",
    "darts_racer",
    "mariokart",
    "mario_kart",
    "prisoner",
    "capital",
    "batard",
    "bastard",
    "territories",
    "territoires",
    "departements",
    "dartsfirefighter",
    "darts_firefighter",
    "dartspoker",
    "darts_poker",
    "super_bull",
    "superbull",
    "game_170",
    "game170",
    "v170",
    "170",
    "jdc",
    "happy_mille",
    "happymille",
    "cargo",
    "castle",
    "gotcha",
    "harehounds",
    "hare_hounds",
    "pendu",
    "menteur",
    "crados",
    "fiftyonebyfive",
    "fifty_one_by_five",
    "51by5",
    "51_by_5",
    "looper",
    "callthree",
    "call_three",
    "steeplechase",
    "ptithun",
    "ptit_hun",
    "ocean_control",
    "oceancontrol",
    "football",
    "footballdarts",
    "football_darts",
    "cricketcutthroat",
    "cricket_cut_throat",
    "cutthroat",
    "enculette",
    "vache",
    "enculettevache",
  ].includes(m);
}

function isCricketVariantMode(mode: string): boolean {
  const m = normalizeToken(mode);
  return ["cricketcutthroat", "cricket_cut_throat", "cutthroat", "enculette", "vache", "enculettevache"].includes(m);
}

// Historical match identities are immutable: a profile linked later must not
// become an extra participant in an already completed match.
// V100: read-only normalization of historical participant identity.
// Preserve History V4 verbatim: two identity aliases must not become two players.
const HISTORICAL_NINJA_IDENTITIES = new Set([
  "b3517e84-41a1-4eb1-8f20-3e40e3875d38",
  "1ca2469d-2e3b-41b2-807d-dd96eb1d1d4f",
  "bbedd4b7-e181-4b8e-a794-c948a18e8404",
]);

function historyIdentityKey(e: SavedEntry, player: any): string {
  const row: any = e as any;
  const id = String(getId(player) || "").trim();
  if (!id) return "";
  const name = String(getName(player) || "").trim().toLowerCase();
  const links = [
    row?.summary?.quickProfileLinks,
    row?.quickProfileLinks,
    row?.payload?.summary?.quickProfileLinks,
  ];
  // Only explicitly linked quick-party participants are resolved as aliases.
  for (const link of links) {
    if (link && typeof link === "object" && typeof link[id] === "string" && link[id]) {
      const resolved = String(link[id]);
      return HISTORICAL_NINJA_IDENTITIES.has(resolved) ? "profile:ninja" : `profile:${resolved}`;
    }
  }
  if (HISTORICAL_NINJA_IDENTITIES.has(id) && name === "ninja") return "profile:ninja";
  return `profile:${id}`;
}

function historyIdentityPriority(e: SavedEntry, player: any): number {
  const id = String(getId(player) || "");
  const key = historyIdentityKey(e, player);
  if (key === "profile:ninja" && id === "b3517e84-41a1-4eb1-8f20-3e40e3875d38") return 100;
  if (key === "profile:ninja" && id === "bbedd4b7-e181-4b8e-a794-c948a18e8404") return 95;
  if (key === "profile:ninja" && id === "1ca2469d-2e3b-41b2-807d-dd96eb1d1d4f") return 90;
  if (id.startsWith("quick-") || id.startsWith("tmp_") || id.startsWith("usr_")) return 10;
  return 60;
}

function historyUniqueIdentityRows(e: SavedEntry, list: any[]): any[] {
  const order: string[] = [];
  const winner = new Map<string, any>();
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const key = historyIdentityKey(e, entry);
    // Do not merge unknown/unlinked players based on their display name.
    if (!key) { order.push(`unlinked:${order.length}`); winner.set(order[order.length - 1], entry); continue; }
    if (!winner.has(key)) { order.push(key); winner.set(key, entry); continue; }
    const prev = winner.get(key);
    if (historyIdentityPriority(e, entry) > historyIdentityPriority(e, prev)) winner.set(key, entry);
  }
  return order.map((key) => winner.get(key)).filter(Boolean);
}

function historicalRoster(e: SavedEntry): any[] {
  const x: any = e as any;
  const summary: any = x.summary || x.payload?.summary || {};
  const official = [summary.ranking, summary.rankings].find((v: any) => Array.isArray(v) && v.length);
  const saved: any[] = Array.isArray(x.players) ? x.players : [];
  const pools = [saved, summary.players, official, x.payload?.players,
    x.payload?.config?.players, x.payload?.state?.players, x.decoded?.players];
  const chosen: any[] = pools.find((v: any) => Array.isArray(v) && v.length) || [];
  return historyUniqueIdentityRows(e, chosen);
}

function getAllEntryPlayers(e: SavedEntry): any[] {
  return historicalRoster(e);
}

function entryHasPlayer(e: SavedEntry, playerId: string): boolean {
  if (!playerId || playerId === "all") return true;
  const wanted = String(playerId);
  const owner = getCanonicalAccountScopeId();
  const aliases = new Set(owner ? listIdentityIdsForCanonicalProfile(wanted, owner) : [wanted]);
  aliases.add(wanted);
  // Historical Ninja aliases were already explicitly recognized by this page.
  if (HISTORICAL_NINJA_IDENTITIES.has(wanted)) for (const id of HISTORICAL_NINJA_IDENTITIES) aliases.add(id);
  if(isTenpinRecord(e)&&tenpinVariantOfRecord(e)==="baker"&&Object.values((e as any).summary?.bakerRosters??{}).some((r:any)=>Array.isArray(r)&&r.some(p=>aliases.has(String(p.id)))))return true;
  return getAllEntryPlayers(e).some((p) => aliases.has(String(getId(p) || getName(p))) || aliases.has(historyIdentityKey(e, p).replace(/^profile:/, "")));
}

function getKnownPlayers(store: Store, entries: SavedEntry[]): { id: string; label: string }[] {
  const seen = new Map<string, string>();
  const anyStore: any = store as any;
  const storeLists = [
    Array.isArray(anyStore?.profiles) ? anyStore.profiles : null,
    Array.isArray(anyStore?.profiles?.list) ? anyStore.profiles.list : null,
    Array.isArray(anyStore?.players) ? anyStore.players : null,
    Array.isArray(anyStore?.localProfiles) ? anyStore.localProfiles : null,
    Array.isArray(anyStore?.bots) ? anyStore.bots : null,
  ].filter(Array.isArray) as any[][];

  for (const list of storeLists) {
    for (const p of list) {
      const id = String(getId(p) || getName(p) || "").trim();
      if (!id) continue;
      const label = getName(p) || String((p as any)?.surname || (p as any)?.nickname || (p as any)?.displayName || id);
      if (!seen.has(id)) seen.set(id, label);
    }
  }

  for (const e of entries) {
    for (const p of [...getAllEntryPlayers(e),...(isTenpinRecord(e)&&tenpinVariantOfRecord(e)==="baker"?Object.values((e as any).summary?.bakerRosters??{}).flatMap((v:any)=>Array.isArray(v)?v:[]):[])]) {
      const id = String(getId(p) || getName(p) || "").trim();
      if (!id) continue;
      const label = getName(p) || String((p as any)?.surname || (p as any)?.nickname || (p as any)?.displayName || id);
      if (!seen.has(id)) seen.set(id, label);
    }
  }

  return [...seen.entries()]
    .map(([id, label]) => ({ id, label: label || id }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr", { sensitivity: "base" }));
}

function statusOf(e: SavedEntry): "finished" | "in_progress" {
  const anyE: any = e as any;
  const finishedTokens = new Set(["finished", "finish", "done", "match_end", "match-end", "ended", "complete", "completed"]);
  const liveTokens = new Set(["in_progress", "inprogress", "playing", "live", "running", "started", "active"]);
  const norm = (value: any) => String(value ?? "").trim().toLowerCase();
  const summary: any = anyE?.summary || {};
  const payload: any = anyE?.payload || {};
  const decoded: any = anyE?.decoded || {};
  const resumeState: any = anyE?.resume?.state || {};
  const payloadState: any = payload?.stateSnapshot || payload?.state || {};

  const hasIrreversibleFinish =
    summary?.finished === true || summary?.result?.finished === true ||
    payload?.summary?.finished === true || payload?.result?.finished === true ||
    decoded?.summary?.finished === true || decoded?.result?.finished === true ||
    resumeState?.finished === true || payloadState?.finished === true ||
    !!anyE?.finishedAt || !!summary?.finishedAt || !!payload?.finishedAt;
  if (hasIrreversibleFinish) return "finished";

  // Le statut racine est l'autorité UI. La présence d'un snapshot ne peut plus
  // transformer une partie terminée en partie à reprendre.
  const rootStatus = norm(anyE?.status);
  if (finishedTokens.has(rootStatus)) return "finished";
  if (liveTokens.has(rootStatus)) return "in_progress";

  const matchTokens = [
    summary?.status,
    payload?.status,
    payload?.summary?.status,
    decoded?.status,
    decoded?.summary?.status,
  ].map(norm).filter(Boolean);
  if (matchTokens.some((token) => finishedTokens.has(token))) return "finished";
  if (matchTokens.some((token) => liveTokens.has(token))) return "in_progress";

  const snapshotTokens = [
    anyE?.resume?.status,
    resumeState?.status,
    resumeState?.phase,
    payload?.state?.status,
    payload?.state?.phase,
    payload?.stateSnapshot?.status,
    payload?.stateSnapshot?.phase,
    decoded?.state?.status,
    decoded?.state?.phase,
  ].map(norm).filter(Boolean);
  if (snapshotTokens.some((token) => finishedTokens.has(token))) return "finished";
  if (snapshotTokens.some((token) => liveTokens.has(token))) return "in_progress";

  const winnerId =
    anyE?.winnerId || summary?.winnerId || summary?.result?.winnerId ||
    payload?.winnerId || payload?.summary?.winnerId || payload?.result?.winnerId ||
    decoded?.winnerId || decoded?.summary?.winnerId || decoded?.result?.winnerId || null;
  if (winnerId) return "finished";

  // Ancien record ambigu : pas de REPRENDRE destructeur.
  return "finished";
}

function modeLabel(e: SavedEntry) {
  if(isAxeRecord(e))return "AXE THROWING · CLASSIC";
  if(isTenpinRecord(e))return "BOWLING · "+bowlingVariantName(tenpinVariantOfRecord(e)).toUpperCase();
  const familyKey = dartsFamilyHistoryKey(e);
  if (familyKey === "chase") return "CHASE";
  if (familyKey === "split_score") return "SPLIT SCORE";
  if (familyKey === "five_lives") return "LES 5 VIES";
  if (familyKey === "halve_it") return "HALVE-IT";
  const m = baseMode(e);
  if (m === "killer_progressive" || m === "killer-progressive" || m === "killerprogressive") {
    return "KILLER PROGRESSIF";
  }
  if (m === "darts_racer" || m === "dartsracer" || m === "mario_kart" || m === "mariokart") return "DARTS RACER";
  if (m === "darts_firefighter" || m === "dartsfirefighter" || m === "firefighter") return "DARTS FIREFIGHTER";
  if (m === "darts_poker" || m === "dartspoker") return "DARTS POKER";
  if (m === "gros_6" || m === "gros6" || m === "big_6" || m === "big6") return "GROS 6";
  if (m === "cargo") return "CARGO";
  if (m === "castle") return "CASTLE";
  if (m === "gotcha") return "GOTCHA";
  if (m === "hare_hounds" || m === "harehounds") return "HARE & HOUNDS";
  if (m === "pendu") return "PENDU";
  if (m === "menteur") return "MENTEUR";
  if (m === "crados") return "CRADOS";
  if (m === "bss_king" || m === "bssking") return "BSS KING";
  if (m === "challenge") return "CHALLENGE";
  if (m === "fifty_one_by_five" || m === "51_by_5" || m === "51by5") return "51 BY 5";
  if (m === "looper") return "LOOPER";
  if (m === "call_three" || m === "callthree") return "CALL THREE";
  if (m === "steeplechase") return "STEEPLECHASE";
  if (m === "ptit_hun" || m === "ptithun") return "P’TIT 1";
  if (m === "ocean_control" || m === "oceancontrol") return "OCEAN CONTROL";
  if (m === "closest_center" || m === "closestcenter") return "DARTS PÉTANQUE · PLUS PRÈS DU CENTRE";
  if (m === "football" || m === "football_darts" || m === "footballdarts") return "DARTS FOOTBALL";
  if (m === "x01") {
    const sc = getStartScore(e);
    const raw = [
      e?.kind, e?.mode, e?.variant, e?.game?.mode,
      e?.payload?.mode, e?.payload?.variant, e?.payload?.gameMode, e?.payload?.config?.mode,
      e?.summary?.mode, e?.summary?.game?.mode, e?.resume?.config?.mode,
    ].filter(Boolean).map((x: any) => String(x).toLowerCase()).join("|");
    const isTraining = raw.includes("training_x01") || raw.includes("training-x01") || raw.includes("training");
    const isOnline = isOnlineRecord(e);
    const playerCount = Math.max(
      getAllEntryPlayers(e).length || 0,
      Number((e as any)?.playersCount || 0),
      Number((e as any)?.summary?.playersCount || 0),
      Array.isArray((e as any)?.payload?.config?.players) ? (e as any).payload.config.players.length : 0,
      Array.isArray((e as any)?.payload?.summary?.players) ? (e as any).payload.summary.players.length : 0,
      Array.isArray((e as any)?.payload?.summary?.ranking) ? (e as any).payload.summary.ranking.length : 0,
      Array.isArray((e as any)?.ranking) ? (e as any).ranking.length : 0,
      Array.isArray((e as any)?.finalRanking) ? (e as any).finalRanking.length : 0
    );
    const format = historyX01Format(e, playerCount, historyX01Teams(e).length);
    const prefix = isTraining ? "TRAINING X01" : format === "teams" ? "X01 TEAMS" : format === "multi" ? "X01 MULTI" : format === "duo" ? "X01 DUO" : isOnline ? "X01 ONLINE" : "X01";
    return `${prefix} · ${sc}`;
  }
  return m.toUpperCase();
}

/* ---------- Match link ---------- */

function matchLink(e: SavedEntry): string | undefined {
  return (
    e.resumeId ||
    (e.summary as any)?.resumeId ||
    (e.summary as any)?.matchId ||
    (e.payload as any)?.resumeId ||
    (e.payload as any)?.matchId
  );
}

/* ---------- Décodage payload (base64 + gzip) + fallback LZString (sans import npm) ---------- */

const HISTORY_PAYLOAD_DECODE_LIMIT = 180_000;

function looksLikeInlineJsonPayload(raw: string): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  return s[0] === "{" || s[0] === "[";
}

async function decodePayload(raw: any): Promise<any | null> {
  if (!raw || typeof raw !== "string") return null;

  // ⚠️ Correctif Firefox / mémoire : ne JAMAIS décompresser tous les payloads
  // de l'historique au chargement de la page. Les payloads compressés peuvent être
  // très lourds et, sur Firefox, la décompression massive déclenchait une explosion
  // RAM + CPU. La page Historique n'a besoin que des métadonnées légères
  // déjà présentes dans le header. On décode uniquement un petit JSON inline.
  const trimmed = raw.trim();
  if (!looksLikeInlineJsonPayload(trimmed)) return null;
  if (trimmed.length > HISTORY_PAYLOAD_DECODE_LIMIT) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

/* ---------- Dédup + range ---------- */

function asHistoryTs(v: any): number {
  if (v == null || v === "") return 0;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed) return 0;
    const n = Number(trimmed);
    if (Number.isFinite(n) && n > 0) return n;
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function historyPlayedAt(e: any): number {
  // Source de vérité pour une carte historique = date de fin/joué du match,
  // pas la date à laquelle le JSON a été importé localement.
  return (
    asHistoryTs(e?.finishedAt) ||
    asHistoryTs(e?.summary?.finishedAt) ||
    asHistoryTs(e?.payload?.finishedAt) ||
    asHistoryTs(e?.payload?.summary?.finishedAt) ||
    asHistoryTs(e?.payload?.updatedAt) ||
    asHistoryTs(e?.updatedAt) ||
    asHistoryTs(e?.payload?.createdAt) ||
    asHistoryTs(e?.createdAt)
  );
}

function better(a: SavedEntry, b: SavedEntry): SavedEntry {
  const ta = historyPlayedAt(a);
  const tb = historyPlayedAt(b);
  if (ta !== tb) return ta > tb ? a : b;
  const sa = statusOf(a),
    sb = statusOf(b);
  if (sa !== sb) return sa === "finished" ? a : b;
  return a;
}

function sameBucket(a: SavedEntry, b: SavedEntry): boolean {
  if (baseMode(a) !== baseMode(b)) return false;
  const ta = historyPlayedAt(a);
  const tb = historyPlayedAt(b);
  if (Math.abs(ta - tb) > 20 * 60 * 1000) return false;
  const A = new Set((a.players || []).map(getId).filter(Boolean));
  const B = new Set((b.players || []).map(getId).filter(Boolean));
  if (!A.size || !B.size) return true;
  for (const id of A) if (B.has(id)) return true;
  return false;
}

function dedupe(list: SavedEntry[]): SavedEntry[] {
  // IMPORTANT HISTORIQUE X01 SETS/LEGS
  // Ancienne logique: après un dédoublonnage exact par resumeId/matchId, on regroupait
  // encore les entrées proches dans le temps avec les mêmes joueurs (sameBucket, 20 min).
  // Résultat concret: deux vrais matchs X01 joués à quelques minutes d’écart étaient
  // fusionnés en une seule carte dans l’historique global, alors que X01Multi les voyait
  // correctement en détail.
  // Nouvelle règle: 1 match joué = 1 carte. On ne fusionne QUE les doublons qui portent
  // le même identifiant canonique.
  const byKey = new Map<string, SavedEntry>();

  for (const e of safeArray<SavedEntry>(list)) {
    if (!isUsableSavedEntry(e)) continue;
    // Canonical match identity wins; a shared resume/session link is not a match ID.
    const key = String((e as any).matchId || e.id || matchLink(e) || "").trim();
    if (!key) continue;
    byKey.set(key, byKey.has(key) ? better(byKey.get(key)!, e) : e);
  }

  return Array.from(byKey.values())
    .filter(isUsableSavedEntry)
    .sort((a, b) => historyPlayedAt(b) - historyPlayedAt(a));
}

/* ---------- Range filters ---------- */

type RangeKey = "all" | "today" | "week" | "month" | "year" | "archives";

function startOf(period: RangeKey, now = new Date()) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "today") return day.getTime();
  // S = 7 jours calendaires, aujourd'hui inclus, même après un dimanche.
  if (period === "week") { day.setDate(day.getDate() - 6); return day.getTime(); }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  if (period === "year") return new Date(now.getFullYear(), 0, 1).getTime();
  return 0;
}

// Archive by local calendar anniversary, not by calendar year or 365 fixed days.
// A 29 February match reaches its anniversary on 28 February in non-leap years.
function historyArchiveCutoff(now = new Date()): number {
  const year = now.getFullYear() - 1;
  const month = now.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  let day = Math.min(now.getDate(), lastDay);
  if (month === 1 && now.getDate() === new Date(now.getFullYear(), 2, 0).getDate()) day = lastDay;
  return new Date(year, month, day + 1).getTime();
}

function inRange(ts: number, key: RangeKey, now = new Date()): boolean {
  // Keep undated legacy records reachable in ALL; never guess their age.
  if (!Number.isFinite(ts) || ts <= 0 || !Number.isFinite(new Date(ts).getTime())) return key === "all";
  const archived = ts < historyArchiveCutoff(now);
  if (key === "archives") return archived;
  if (archived) return false;
  if (key === "all") return true;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return ts >= startOf(key, now) && ts < end;
}

function historyPageSize(availableHeight: number): number {
  // 36px pager + 8px spacing + 8px safety; fixed 52px row + 6px gap.
  return Math.max(1, Math.min(16, Math.floor((availableHeight - 52 + 6) / 58)));
}

function historyPageWindow(total: number, requestedPage: number, size: number) {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
  return { page, pageCount, start: page * size, end: Math.min(total, (page + 1) * size) };
}

/* ---------- Mode colors ---------- */

const modeColor: Record<string, string> = {
  x01: "#e4c06b",
  cricket: "#4da84d",
  clock: "#ff40b4",
  training: "#71c9ff",
  killer: "#ff6a3c",
  challenge: "#ff4148",
  shanghai: "#ffb000",
  golf: "#f6c256",
  territories: "#4ac29a",
  darts_firefighter: "#ff6b27",
  dartsfirefighter: "#ff6b27",
  firefighter: "#ff6b27",
  darts_poker: "#f6c256",
  cargo: "#ff9b42",
  castle: "#ffb33f",
  gotcha: "#ff9b31",
  hare_hounds: "#f6b63b",
  harehounds: "#f6b63b",
  ocean_control: "#31c7e8",
  oceancontrol: "#31c7e8",
  football: "#65e5aa",
  football_darts: "#65e5aa",
  footballdarts: "#65e5aa",
  dartspoker: "#f6c256",
  battle_royale: "#ff455c",
  warfare: "#ff7a2f",
  chase: "#ff964f",
  five_lives: "#ff4fb8",
  gros_6: "#ff9d25",
  gros6: "#ff9d25",
  big_6: "#ff9d25",
  big6: "#ff9d25",
  scram: "#42d6ff",
  baseball: "#67d4ff",
  attrape_moi: "#ff5d9e",
  attrapemoi: "#ff5d9e",
  president: "#e9c56c",
  bobs_27: "#e4c06b",
  bobs27: "#e4c06b",
  split_score: "#5ce2ff",
  halve_it: "#ffd76a",
  halveit: "#ffd76a",
  shooter: "#42d6ff",
  darts_racer: "#42d6ff",
  dartsracer: "#42d6ff",
  mario_kart: "#42d6ff",
  mariokart: "#42d6ff",
  prisoner: "#e4c06b",
  loterie: "#f6c256",
  capital: "#6ee36e",
  batard: "#9b5cff",
  default: "#888",
};

function getModeColor(e: SavedEntry) {
  const familyKey = dartsFamilyHistoryKey(e);
  if (familyKey) return modeColor[familyKey] || modeColor.default;
  const m = baseMode(e);
  // Toutes les déclinaisons Killer doivent garder exactement l'identité visuelle orange du Killer classique.
  if (isKillerEntry(e) || isProgressiveKillerEntry(e) || m.includes("killer")) return modeColor.killer;
  return modeColor[m] || modeColor.default;
}

/* ---------- Format (Solo / 2v2 ...) ---------- */

function detectFormat(e: SavedEntry): string {
  const cfg: any =
    e.game || (e.summary && e.summary.game) || (e.decoded && (e.decoded.config || e.decoded.game));
  if (!cfg) return "Solo";

  const teams = cfg.teams;
  if (!teams || teams.length <= 1) return "Solo";

  const sizes = teams.map((t: any) => t.players?.length || 1);
  if (sizes.every((s) => s === sizes[0])) return sizes[0] + "v" + sizes[0];
  return sizes.join("v");
}

/* ---------- Score / classement ---------- */

function cleanName(raw: any): string | undefined {
  if (typeof raw !== "string") return undefined;
  const name = raw.trim();
  if (!name) return undefined;
  // Ne jamais afficher les ids techniques comme pseudo dans les cartes historiques.
  if (/^usr_[a-f0-9_\-]{12,}$/i.test(name)) return undefined;
  if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(name)) return undefined;
  if (name.length > 24 && name.includes("-")) return undefined;
  return name;
}

function looseHistoryIdMatch(a: any, b: any): boolean {
  const aa = String(a ?? "").trim();
  const bb = String(b ?? "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  return aa.length >= 12 && bb.length >= 12 && (aa.startsWith(bb) || bb.startsWith(aa));
}

function historyPlayerNameById(e: SavedEntry, id: any): string | undefined {
  const anyE: any = e;
  const pools = [
    anyE.players,
    anyE.summary?.players,
    anyE.payload?.players,
    anyE.payload?.summary?.players,
    anyE.resume?.config?.players,
    anyE.payload?.resume?.config?.players,
    anyE.decoded?.players,
    anyE.decoded?.config?.players,
  ];
  for (const arr of pools) {
    if (!Array.isArray(arr)) continue;
    const hit = arr.find((p: any) =>
      looseHistoryIdMatch(p?.id, id) ||
      looseHistoryIdMatch(p?.playerId, id) ||
      looseHistoryIdMatch(p?.profileId, id) ||
      looseHistoryIdMatch(p?.userId, id)
    );
    const name = cleanName(hit?.name || hit?.displayName || hit?.nickname || hit?.label);
    if (name) return name;
  }
  return undefined;
}
function cleanScore(raw: any): string | undefined {
  if (typeof raw === "number") return String(raw);
  if (typeof raw !== "string") return undefined;
  const s = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return undefined;
  return s;
}


function isX01Entry(e: SavedEntry): boolean {
  const m = String(baseMode(e) || "").toLowerCase();
  return m === "x01" || m === "training_x01" || m.includes("x01");
}

function getX01LegsPerSetForHistory(e: SavedEntry): number {
  const anyE: any = e;
  const raw =
    anyE.summary?.game?.legsPerSet ??
    anyE.payload?.summary?.game?.legsPerSet ??
    anyE.payload?.config?.legsPerSet ??
    anyE.resume?.config?.legsPerSet ??
    anyE.game?.legsPerSet ??
    1;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function summarizeX01SetsLegsScore(e: SavedEntry): string {
  const anyE: any = e;
  const data: any = anyE.summary || anyE.payload?.summary || anyE.resume?.summary || {};
  const result = data.result || {};
  const rankings = data.rankings || data.ranking || result.rankings || result.ranking || anyE.payload?.summary?.rankings || anyE.payload?.summary?.ranking || anyE.resume?.summary?.rankings || anyE.resume?.summary?.ranking || [];
  if (!Array.isArray(rankings) || !rankings.length) return "";

  const looseMap = (map: any, r: any) => {
    if (!map || typeof map !== "object") return undefined;
    const ids = [r.id, r.playerId, r.profileId, r.selectedPlayerId, r.pid].filter(Boolean).map(String);
    for (const id of ids) if (Object.prototype.hasOwnProperty.call(map, id)) return map[id];
  // Legacy maps occasionally hold an abbreviated UUID alongside a full UUID.
  // Do not infer equality from a prefix: an abbreviated key is never proof
  // of participant identity or of a valid score.
    return undefined;
  };
  const maps = {
    sets: data.setsWonByPlayer || data.setsByPlayer || data.setsWon || data.setsScore || anyE.payload?.summary?.setsWonByPlayer || anyE.payload?.summary?.setsWon,
    legs: data.legsWonByPlayer || data.legsByPlayer || data.legsWon || data.legsScore || anyE.payload?.summary?.legsWonByPlayer || anyE.payload?.summary?.legsWon,
  };

  // A match's rank list can contain both the old profile ID and its newer
  // linked identity. Resolve display identities before formatting the scores;
  // never add (or average) scores from the discarded alias.
  const values = historyUniqueIdentityRows(e, rankings).map((r: any) => ({
    r,
    sets: cleanScore(r.setsWon ?? r.sw ?? r.sets ?? r.setsScore ?? looseMap(maps.sets, r)),
    legs: cleanScore(r.legsWon ?? r.lw ?? r.legs ?? r.legsScore ?? looseMap(maps.legs, r)),
  }));
  const hasSets = values.some((x) => x.sets != null && Number(x.sets) > 0);

  const parts = values
    .map(({ r, sets, legs }) => {
      const name = cleanName(r.name || r.playerName || r.label) || historyPlayerNameById(e, r.id || r.playerId || r.profileId || r.pid) || undefined;
      const generic = cleanScore(r.score ?? r.points ?? r.total);
      if (!name) return null;
      // Matchs multi en sets : le score principal doit être les SETS gagnés (2-0 / 2-1), pas le dernier leg.
      if (hasSets && sets != null) return `${name}: ${sets}${legs != null ? ` (${legs}L)` : ""}`;
      if (legs != null) return `${name}: ${legs}`;
      if (sets != null) return `${name}: ${sets}`;
      if (generic != null) return `${name}: ${generic}`;
      return name;
    })
    .filter(Boolean) as string[];
  return parts.join(" • ");
}



type HistoryScorePlayer = {
  name: string;
  main: string;
  sub?: string;
  rank?: number;
  avg?: number;
  best?: number;
  successRate?: number;
  failed?: number;
};


function historyIsX01Like(e: SavedEntry): boolean {
  return isX01Entry(e) || String((e as any)?.kind || (e as any)?.summary?.kind || (e as any)?.payload?.summary?.kind || (e as any)?.payload?.summary?.mode || "").toLowerCase().includes("x01");
}

function historyRowKey(x: any): string {
  return String(getId(x) || x?.playerId || x?.profileId || x?.selectedPlayerId || x?.pid || getName(x) || x?.name || "").trim();
}

function historyRowName(x: any): string {
  // Toujours retourner une chaîne : plusieurs traitements appellent .toLowerCase() derrière.
  // cleanName() peut volontairement renvoyer undefined pour filtrer les ids techniques.
  return cleanName(getName(x) || x?.name || x?.playerName || x?.displayName || x?.nickname || x?.label) || "";
}

function historyLooseMapValue(map: any, r: any): any {
  if (!map || typeof map !== "object") return undefined;
  const ids = [r?.id, r?.playerId, r?.profileId, r?.selectedPlayerId, r?.pid].filter(Boolean).map(String);
  for (const id of ids) if (Object.prototype.hasOwnProperty.call(map, id)) return map[id];
  const nm = historyRowName(r).toLowerCase();
  if (nm) {
    for (const [k, v] of Object.entries(map)) if (String(k).toLowerCase() === nm) return v;
  }
  return undefined;
}

function getHistoryDataBundle(e: SavedEntry): { data: any; result: any; anyE: any } {
  const anyE: any = e as any;
  const data: any = anyE.summary || anyE.payload?.summary || anyE.resume?.summary || {};
  const result = data.result || {};
  return { data, result, anyE };
}

function historyAllPlayerRows(e: SavedEntry): any[] {
  const { data, result, anyE } = getHistoryDataBundle(e);
  // IMPORTANT: a match's saved roster is authoritative. Do not expand it
  // using summary.perPlayer, ranking or a runtime usr_ key: those structures
  // can refer to the same person using different identifiers.
  const roster = historicalRoster(e).filter((p: any) => p && (historyRowKey(p) || historyRowName(p)));
  if (roster.length) return roster;

  // Legacy records without an explicit roster: use ONE source at a time,
  // rather than concatenating incompatible identity namespaces.
  const pools = [
    anyE.summary?.players, anyE.summary?.result?.players,
    anyE.payload?.summary?.players, anyE.payload?.config?.players,
    anyE.payload?.players, anyE.payload?.state?.players,
    anyE.decoded?.players, anyE.decoded?.config?.players,
    data.players, result.players, data.rankings, data.ranking,
    result.rankings, result.ranking, data.perPlayer,
    anyE.payload?.summary?.perPlayer,
  ];
  for (const pool of pools) {
    if (!Array.isArray(pool) || !pool.length) continue;
    const out: any[] = [];
    const seen = new Set<string>();
    for (const p of pool) {
      const key = historyRowKey(p);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
    if (out.length) return out;
  }
  return [];
}

function x01RemainingForRow(e: SavedEntry, r: any): any {
  const { data, result, anyE } = getHistoryDataBundle(e);
  const remainingMap =
    data.finalScores || data.remainingScores || data.remainingByPlayer || data.scoresByPlayer || data.scoreByPlayer ||
    result.finalScores || result.remainingScores || result.remainingByPlayer || result.scoresByPlayer ||
    anyE.payload?.summary?.finalScores || anyE.payload?.summary?.remainingScores || anyE.payload?.summary?.remainingByPlayer || anyE.payload?.summary?.scoreByPlayer;
  const direct = r?.remaining ?? r?.remainingScore ?? r?.finalScore ?? r?.scoreRemaining ?? r?.currentScore ?? r?.scoreLeft ?? r?.left ?? historyLooseMapValue(remainingMap, r);
  if (direct != null && cleanScore(direct) != null) return direct;
  const detailed = data.detailedByPlayer || anyE.payload?.summary?.detailedByPlayer || result.detailedByPlayer;
  const startScore = Number(data.game?.startScore ?? anyE.game?.startScore ?? anyE.payload?.summary?.game?.startScore ?? anyE.payload?.config?.startScore ?? 0);
  if (startScore > 0 && detailed && typeof detailed === "object") {
    const ids = [r?.id, r?.playerId, r?.profileId, r?.selectedPlayerId, r?.pid].filter(Boolean).map(String);
    const name = historyRowName(r).toLowerCase();
    let hitKey = ids.find((id) => detailed[id]);
    if (!hitKey && name) {
      hitKey = Object.keys(detailed).find((k) => historyRowName(detailed[k]).toLowerCase() === name || String(detailed[k]?.playerName || "").toLowerCase() === name);
    }
    const d = hitKey ? detailed[hitKey] : null;
    const fromDetail = d?.remaining ?? d?.remainingScore ?? d?.finalScore ?? d?.scoreAfter;
    if (fromDetail != null && cleanScore(fromDetail) != null) return fromDetail;
    const total = Number(d?.totalScore ?? d?.pointsScored ?? d?.points ?? d?.totalscore);
    if (Number.isFinite(total)) return Math.max(0, startScore - total);
  }
  return undefined;
}

function x01FinalSortedRows(e: SavedEntry): any[] {
  const { data, result, anyE } = getHistoryDataBundle(e);
  const explicit = historyRankingRows(e);
  const roster = historicalRoster(e);
  const validRows = roster.length ? explicit.filter((r: any) => roster.some((p: any) =>
    historyIdentityKey(e, p) === historyIdentityKey(e, r)
  )) : explicit;
  let rows = validRows.length ? validRows : [];
  // Keep every originally registered participant, even when a legacy
  // ranking only serialized the podium. Do not manufacture a rank or score.
  if (roster.length && rows.length) {
    const ranked = rows;
    rows = [...ranked, ...roster.filter((p: any) => !ranked.some((r: any) =>
      historyIdentityKey(e, p) === historyIdentityKey(e, r)
    ))];
  }
  if (!rows.length && !roster.length) {
    const detailed = data.detailedByPlayer || anyE.payload?.summary?.detailedByPlayer || result.detailedByPlayer;
    if (detailed && typeof detailed === "object") {
      rows = Object.entries(detailed).map(([id, v]: [string, any]) => ({ ...(typeof v === "object" ? v : {}), id, playerId: (v as any)?.playerId || id }));
    }
  }
  if (!rows.length) rows = roster.length ? roster : historyAllPlayerRows(e);

  const full = historyAllPlayerRows(e);
  const byId = new Map<string, any>();
  const byName = new Map<string, any>();
  for (const p of full) {
    const id = historyRowKey(p);
    const nm = historyRowName(p).toLowerCase();
    if (id && !byId.has(id)) byId.set(id, p);
    if (nm && !byName.has(nm)) byName.set(nm, p);
  }
  const merged = historyUniqueIdentityRows(e, rows).map((r: any) => {
    const id = historyRowKey(r);
    const nm = historyRowName(r).toLowerCase();
    const f = (id && byId.get(id)) || (nm && byName.get(nm)) || {};
    return { ...f, ...r, avatarDataUrl: r?.avatarDataUrl || r?.avatarUrl || r?.avatar || f?.avatarDataUrl || f?.avatarUrl || f?.avatar };
  }).filter((r: any) => historyRowKey(r) || historyRowName(r));

  const winnerId = String(anyE.winnerId || data.winnerId || result.winnerId || anyE.payload?.summary?.winnerId || "").trim();
  const winnerName = (cleanName(anyE.winnerName || data.winnerName || result.winnerName || anyE.payload?.summary?.winnerName) || "").toLowerCase();
  const orderArr = Array.isArray(data.order) ? data.order : Array.isArray(anyE.payload?.summary?.order) ? anyE.payload.summary.order : [];
  const orderIdx = (r: any) => {
    const id = historyRowKey(r);
    const i = orderArr.findIndex((x: any) => String(x) === id);
    return i >= 0 ? i : 9999;
  };
  const hasExplicitRank = merged.some((r: any) => (r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position) != null && Number.isFinite(Number(r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position)));
  return merged
    .map((r: any, idx: number) => {
      const remRaw = x01RemainingForRow(e, r);
      const remNum = Number(cleanScore(remRaw));
      const id = historyRowKey(r);
      const nm = historyRowName(r).toLowerCase();
      const rankRaw = r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position;
      const explicitRank = rankRaw == null ? NaN : Number(rankRaw);
      const isWinner = Boolean((winnerId && id === winnerId) || (winnerName && nm === winnerName) || r?.win === true || r?.winner === true || (cleanScore(remRaw) != null && remNum === 0));
      return { r, idx, remNum: Number.isFinite(remNum) ? remNum : 999999, explicitRank: Number.isFinite(explicitRank) ? explicitRank : null, isWinner };
    })
    .sort((a: any, b: any) => {
      if (hasExplicitRank && a.explicitRank != null && b.explicitRank != null) return a.explicitRank - b.explicitRank || a.idx - b.idx;
      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
      return a.remNum - b.remNum || orderIdx(a.r) - orderIdx(b.r) || a.idx - b.idx;
    })
    .map((x: any, i: number) => ({ ...x.r, rank: i + 1, finalRank: x.r?.finalRank ?? i + 1, remaining: x.r?.remaining ?? x.r?.remainingScore ?? x.r?.finalScore ?? (x.remNum === 999999 ? undefined : x.remNum) }));
}

function historyRankingRows(e: SavedEntry): any[] {
  const anyE: any = e;
  const data: any = anyE.summary || anyE.payload?.summary || anyE.resume?.summary || {};
  const result = data.result || {};
  const rankings = data.rankings || data.ranking || result.rankings || result.ranking || result.players || data.players || result.standings || anyE.payload?.rankings || [];
  return Array.isArray(rankings) ? historyUniqueIdentityRows(e, rankings) : [];
}

function isProgressiveKillerEntry(e: SavedEntry): boolean {
  return historyModeTokens(e).some(
    (token) => token.includes("killer_progressive") || token.includes("killer-progressive") || token === "progressive"
  );
}

function isFiveLivesEntry(e: SavedEntry): boolean {
  if (["five_lives", "chase"].includes(dartsFamilyHistoryKey(e) || "")) return true;
  return historyModeTokens(e).some((token) => {
    const n = token.replace(/[\s-]+/g, "_");
    return n.includes("five_lives") || n.includes("5_vies") || n.includes("cinq_vies") || n.includes("les_5_vies");
  });
}

function killerLivePlayerRows(e: SavedEntry): any[] {
  const anyE: any = e as any;
  const pools = [
    anyE?.players,
    anyE?.summary?.players,
    anyE?.summary?.result?.players,
    anyE?.payload?.summary?.players,
    anyE?.payload?.config?.players,
    anyE?.payload?.players,
    anyE?.resume?.players,
    anyE?.resume?.state?.players,
    anyE?.payload?.resume?.state?.players,
    anyE?.decoded?.players,
    anyE?.decoded?.state?.players,
    anyE?.decoded?.payload?.state?.players,
    anyE?.payload?.state?.players,
  ];
  const order: string[] = [];
  const byKey = new Map<string, any>();
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    for (const row of pool) {
      const key = historyRowKey(row) || historyRowName(row).toLowerCase();
      if (!key) continue;
      if (!byKey.has(key)) order.push(key);
      const prev = byKey.get(key) || {};
      const avatar =
        row?.avatarDataUrl || row?.avatarUrl || row?.avatar_url || row?.avatar ||
        prev?.avatarDataUrl || prev?.avatarUrl || prev?.avatar_url || prev?.avatar || null;
      byKey.set(key, {
        ...prev,
        ...(row || {}),
        id: historyRowKey(row) || historyRowKey(prev),
        name: historyRowName(row) || historyRowName(prev),
        ...(avatar ? { avatarDataUrl: avatar } : {}),
      });
    }
  }
  return uniqueHistoryParticipants(e, order.map((key) => byKey.get(key)).filter(Boolean));
}


function getHistoryAvatarPlayersInFinalOrder(e: SavedEntry): any[] {
  if (isKillerEntry(e) && statusOf(e) === "in_progress") {
    const liveRows = killerLivePlayerRows(e);
    if (liveRows.length) return liveRows;
  }
  if (historyIsX01Like(e)) {
    const rows = x01FinalSortedRows(e);
    return rows.length ? rows : getAllEntryPlayers(e);
  }

  const rankingRows = historyRankingRows(e);
  if (rankingRows.length) {
    const all = historyAllPlayerRows(e);
    const byId = new Map<string, any>();
    const byName = new Map<string, any>();
    for (const p of all) {
      const id = historyRowKey(p);
      const nm = historyRowName(p).toLowerCase();
      if (id && !byId.has(id)) byId.set(id, p);
      if (nm && !byName.has(nm)) byName.set(nm, p);
    }
    return uniqueHistoryParticipants(e, rankingRows
      .map((r: any, idx: number) => ({ r, idx, rank: Number(r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position ?? idx + 1) || idx + 1 }))
      .sort((a: any, b: any) => a.rank - b.rank || a.idx - b.idx)
      .map(({ r }: any) => {
        const id = historyRowKey(r);
        const nm = historyRowName(r).toLowerCase();
        const f = (id && byId.get(id)) || (nm && byName.get(nm)) || {};
        return { ...f, ...r, avatarDataUrl: r?.avatarDataUrl || r?.avatarUrl || r?.avatar || f?.avatarDataUrl || f?.avatarUrl || f?.avatar };
      }));
  }
  return getAllEntryPlayers(e);
}

function historyScoreName(e: SavedEntry, r: any): string {
  return cleanName(r?.name || r?.playerName || r?.displayName || r?.nickname || r?.label) || historyPlayerNameById(e, r?.id || r?.playerId || r?.profileId || r?.pid) || "Joueur";
}

function historyScoreNumber(raw: any, fallback = "—"): string {
  const s = cleanScore(raw);
  return s == null ? fallback : s;
}

function x01HistoryScorePlayers(e: SavedEntry): HistoryScorePlayer[] {
  const { data, result } = getHistoryDataBundle(e);
  const rows = x01FinalSortedRows(e);
  const setsMap = data.setsWonByPlayer || data.setsByPlayer || data.setsWon || data.setsScore || result.setsWonByPlayer || result.setsWon;
  const legsMap = data.legsWonByPlayer || data.legsByPlayer || data.legsWon || data.legsScore || result.legsWonByPlayer || result.legsWon;

  return rows.map((r: any, idx: number) => {
    const remainingRaw = x01RemainingForRow(e, r);
    const remaining = historyScoreNumber(remainingRaw, "—");
    const isWinner = Number(cleanScore(remainingRaw)) === 0 || r?.win === true || r?.winner === true || Number(r?.rank ?? r?.finalRank ?? idx + 1) === 1;
    const setsRaw = r?.setsWon ?? r?.sw ?? r?.sets ?? r?.setsScore ?? historyLooseMapValue(setsMap, r);
    const legsRaw = r?.legsWon ?? r?.lw ?? r?.legs ?? r?.legsScore ?? historyLooseMapValue(legsMap, r);
    const sets = historyScoreNumber(setsRaw, "—");
    const legs = historyScoreNumber(legsRaw, "—");
    return {
      name: historyScoreName(e, r),
      main: sets,
      sub: legs,
      rank: idx + 1,
      remaining,
    } as any;
  }).filter((x: any) => x.name);
}


function historyTeamLogo(t: any): string | null {
  const explicit = t?.logoDataUrl || t?.avatarUrl || t?.avatar || t?.logo || t?.imageUrl || null;
  if (explicit) return explicit;
  const key = String(t?.id || t?.name || "").toLowerCase();
  if (key.includes("pink") || key.includes("rose")) return getTeamAvatarUrl("pink");
  if (key.includes("gold") || key.includes("or")) return getTeamAvatarUrl("gold");
  if (key.includes("blue") || key.includes("bleu")) return getTeamAvatarUrl("blue");
  if (key.includes("green") || key.includes("vert")) return getTeamAvatarUrl("green");
  return null;
}

function historyTeamPlayerIds(t: any): string[] {
  const raw = Array.isArray(t?.playerIds) ? t.playerIds : Array.isArray(t?.players) ? t.players : [];
  return raw.map((p: any) => String(typeof p === "string" ? p : (p?.id || p?.playerId || p?.profileId || p?.pid || ""))).filter(Boolean);
}

function historyX01Teams(e: SavedEntry): any[] {
  const anyE: any = e as any;
  const { data, result } = getHistoryDataBundle(e);
  const pools = [
    anyE.teams,
    anyE.game?.teams,
    anyE.summary?.teams,
    anyE.summary?.game?.teams,
    anyE.summary?.config?.teams,
    anyE.payload?.teams,
    anyE.payload?.summary?.teams,
    anyE.payload?.summary?.game?.teams,
    anyE.payload?.config?.teams,
    anyE.payload?.state?.teams,
    anyE.resume?.config?.teams,
    anyE.resume?.summary?.teams,
    anyE.decoded?.config?.teams,
    data.teams,
    data.game?.teams,
    result.teams,
  ];
  const found = pools.find((x) => Array.isArray(x) && x.length >= 2);
  if (!Array.isArray(found)) return [];
  return found
    .map((t: any, idx: number) => ({ ...t, _idx: idx, playerIds: historyTeamPlayerIds(t) }))
    .filter((t: any) => t.playerIds.length > 0);
}


function historyVisitRows(e: SavedEntry): any[] {
  const anyE: any = e as any;
  const pools = [
    anyE?.summary?.legacy?.visitHistory,
    anyE?.summary?.legacy?.visitsHistory,
    anyE?.payload?.summary?.legacy?.visitHistory,
    anyE?.payload?.summary?.legacy?.visitsHistory,
    anyE?.visitHistory,
    anyE?.visitsHistory,
    anyE?.payload?.visitHistory,
    anyE?.payload?.visitsHistory,
  ];
  const found = pools.find((x) => Array.isArray(x) && x.length);
  return Array.isArray(found) ? found : [];
}

function historyTeamExplicitMap(e: SavedEntry, key: "teamLegsWon" | "teamSetsWon"): Record<string, number> {
  const anyE: any = e as any;
  const pools = [
    anyE?.[key],
    anyE?.state?.[key],
    anyE?.summary?.[key],
    anyE?.payload?.[key],
    anyE?.payload?.state?.[key],
    anyE?.payload?.summary?.[key],
    anyE?.payload?.summary?.state?.[key],
    anyE?.resume?.state?.[key],
  ];
  const found = pools.find((x) => x && typeof x === "object" && !Array.isArray(x));
  if (!found) return {};
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [String(k), Number(v) || 0]));
}

function historyX01TeamLegWins(e: SavedEntry, teams: any[]): Record<string, number> {
  const anyE: any = e as any;
  const explicit = historyTeamExplicitMap(e, "teamLegsWon");
  const wins: Record<string, number> = {};
  teams.forEach((t: any) => { wins[String(t.id || t.name)] = Number(explicit[String(t.id || t.name)] || 0) || 0; });
  if (Object.values(wins).some((v) => Number(v) > 0)) return wins;

  const visits = historyVisitRows(e);
  const darts = anyE?.darts || anyE?.payload?.darts || anyE?.decoded?.darts || anyE?.resume?.darts || [];
  const start = Number(anyE?.startScore || anyE?.summary?.game?.startScore || anyE?.payload?.config?.startScore || anyE?.payload?.summary?.game?.startScore || 301) || 301;
  const source = Array.isArray(visits) && visits.length ? visits : (Array.isArray(darts) ? darts : []);
  const grouped = new Map<number, any[]>();
  source.forEach((row: any) => {
    const leg = Number(row?.matchLegNo ?? row?.legNo ?? row?.currentLeg ?? row?.legIndex ?? 1) || 1;
    if (!grouped.has(leg)) grouped.set(leg, []);
    grouped.get(leg)!.push(row);
  });
  [...grouped.entries()].sort((a,b) => a[0]-b[0]).forEach(([, rows]) => {
    const remainingByPlayer: Record<string, number> = {};
    rows.forEach((r: any) => {
      const pid = String(r?.playerId || r?.pid || r?.p || r?.profileId || "");
      if (!pid) return;
      const after = Number(r?.scoreAfter ?? r?.after ?? r?.remaining ?? r?.scoreRemaining);
      if (Number.isFinite(after)) remainingByPlayer[pid] = after;
      else {
        const before = Number(r?.scoreBefore ?? r?.before ?? start) || start;
        const score = Number(r?.score ?? r?.visitScoreInput ?? r?.v ?? 0) || 0;
        remainingByPlayer[pid] = Math.max(0, before - score);
      }
    });
    const teamTotals = teams.map((t: any) => {
      const key = String(t.id || t.name);
      const sum = (t.playerIds || []).reduce((acc: number, pid: string) => acc + (Number.isFinite(remainingByPlayer[String(pid)]) ? remainingByPlayer[String(pid)] : start), 0);
      return { key, sum };
    }).sort((a: any, b: any) => a.sum - b.sum);
    if (teamTotals.length && Number.isFinite(teamTotals[0].sum)) wins[teamTotals[0].key] = (wins[teamTotals[0].key] || 0) + 1;
  });
  return wins;
}

function historyX01TeamSetsWon(e: SavedEntry, teams: any[]): Record<string, number> {
  const explicit = historyTeamExplicitMap(e, "teamSetsWon");
  const out: Record<string, number> = {};
  teams.forEach((t: any) => { out[String(t.id || t.name)] = Number(explicit[String(t.id || t.name)] || 0) || 0; });
  return out;
}

function historyTeamRowsForX01(e: SavedEntry): any[] {
  const teams = historyX01Teams(e);
  if (teams.length < 2) return [];
  const players = x01HistoryScorePlayers(e);
  const byId = new Map<string, any>();
  const allRows = x01FinalSortedRows(e);
  allRows.forEach((r: any, idx: number) => {
    const id = historyRowKey(r);
    if (id) byId.set(id, { ...r, _rank: idx + 1 });
  });
  const playerByName = new Map(players.map((p: any) => [normHistoryName(p.name), p]));
  const legWins = historyX01TeamLegWins(e, teams);
  const setWins = historyX01TeamSetsWon(e, teams);
  const maxWins = Math.max(0, ...Object.values(legWins).map((v: any) => Number(v) || 0));
  return teams
    .map((t: any) => {
      const teamKey = String(t.id || t.name);
      const members = t.playerIds.map((pid: string) => {
        const raw = byId.get(pid) || {};
        const name = historyScoreName(e, raw) || historyPlayerNameById(e, pid) || pid;
        const stat = players.find((p: any) => normHistoryName(p.name) === normHistoryName(name)) || playerByName.get(normHistoryName(name));
        const points = Number(stat?.points ?? raw?.points ?? raw?.score ?? 0) || 0;
        return { id: pid, name, remaining: stat?.remaining ?? historyScoreNumber(x01RemainingForRow(e, raw), "0"), points };
      }).filter((m: any) => cleanName(m.name))
        .sort((a: any, b: any) => Number(b.points || 0) - Number(a.points || 0));
      const score = Number(legWins[teamKey] || 0);
      const setsWon = Number(setWins[teamKey] || 0);
      const totalPoints = members.reduce((acc: number, m: any) => acc + (Number(m.points) || 0), 0);
      const winner = maxWins > 0 && score === maxWins;
      return { ...t, members, score, matchScore: score, legsWon: score, setsWon, totalPoints, winner };
    })
    .sort((a: any, b: any) => (b.winner ? 1 : 0) - (a.winner ? 1 : 0) || b.score - a.score || a._idx - b._idx);
}

function isDartsFirefighterHistoryEntry(e: SavedEntry): boolean {
  const tokens = historyModeTokens(e).join("|");
  const raw = `${baseMode(e)}|${tokens}`.toLowerCase();
  return raw.includes("darts_firefighter") || raw.includes("dartsfirefighter") || raw.includes("darts firefighter") || raw.includes("firefighter");
}

function isDartsPokerHistoryEntry(e: SavedEntry): boolean {
  const tokens = historyModeTokens(e).join("|");
  const raw = `${baseMode(e)}|${tokens}`.toLowerCase();
  return raw.includes("darts_poker") || raw.includes("dartspoker") || raw.includes("darts poker");
}

function dartsFirefighterHistoryData(e: SavedEntry): any {
  const anyE: any = e as any;
  const payload = anyE?.payload && typeof anyE.payload === "object" && !Array.isArray(anyE.payload) ? anyE.payload : {};
  const summary = {
    ...(payload?.summary && typeof payload.summary === "object" ? payload.summary : {}),
    ...(anyE?.summary && typeof anyE.summary === "object" ? anyE.summary : {}),
  };
  const match = summary?.matchStats || payload?.stats?.match || payload?.stats?.global || {};
  const players = [payload?.stats?.players, payload?.players, summary?.players, summary?.perPlayer, anyE?.players]
    .find((rows: any) => Array.isArray(rows) && rows.length) || [];
  return {
    payload,
    summary,
    match,
    players,
    won: Boolean(summary?.won ?? payload?.won),
    score: Number(summary?.score ?? match?.score ?? payload?.state?.score ?? 0) || 0,
    extinguished: Number(summary?.totalExtinguished ?? match?.totalExtinguished ?? 0) || 0,
    destroyed: Number(summary?.totalDestroyed ?? match?.totalDestroyed ?? 0) || 0,
    blocked: Number(summary?.propagationBlocked ?? match?.propagationBlocked ?? 0) || 0,
    spread: Number(summary?.totalSpread ?? match?.totalSpread ?? 0) || 0,
    darts: Number(match?.totalDarts ?? 0) || 0,
    accuracy: Number(match?.accuracy ?? 0) || 0,
    rounds: Number(summary?.roundsPlayed ?? match?.roundsPlayed ?? 0) || 0,
    durationMs: Number(summary?.durationMs ?? match?.durationMs ?? 0) || 0,
    mapId: String(summary?.mapId || payload?.config?.mapId || "Carte"),
    difficulty: String(summary?.difficulty || payload?.config?.difficulty || "firefighter"),
  };
}

function DartsFirefighterHistoryScoreBlock({ e, theme }: { e: SavedEntry; theme: any }) {
  const d = dartsFirefighterHistoryData(e);
  const accent = "#ff6b27";
  const water = "#25c9ff";
  const duration = d.durationMs > 0 ? (() => { const sec = Math.round(d.durationMs / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; })() : "—";
  const difficulty = ({ recruit: "Recrue", firefighter: "Pompier", commander: "Commandant", inferno: "Enfer" } as any)[d.difficulty] || d.difficulty;
  return (
    <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
        <span style={{ color: d.won ? "#5ce6a8" : "#ff5964", fontWeight: 1000 }}>{d.won ? "✅ MISSION RÉUSSIE" : "🚨 MISSION ÉCHOUÉE"}</span>
        <span style={{ color: "rgba(255,255,255,.38)" }}>•</span>
        <span style={{ color: "#ffd76a", fontWeight: 1000 }}>{d.score} pts</span>
        <span style={{ color: "rgba(255,255,255,.38)" }}>•</span>
        <span style={{ color: water, fontWeight: 950 }}>{d.extinguished} feux éteints</span>
        <span style={{ color: d.destroyed ? "#ff5964" : "rgba(255,255,255,.72)", fontWeight: 950 }}>{d.destroyed} zones perdues</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
        {[`🗺 ${d.mapId}`, `🔥 ${d.spread} propagations`, `💧 ${d.blocked} bloquées`, `🎯 ${d.accuracy.toFixed(1)}%`, `↻ ${d.rounds} rounds`, `⏱ ${duration}`].map((label) => (
          <span key={label} style={{ padding: "3px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", border: `1px solid ${accent}35`, color: "rgba(255,255,255,.76)", fontSize: 9.5, fontWeight: 850 }}>{label}</span>
        ))}
        <span style={{ padding: "3px 7px", borderRadius: 999, background: `${water}12`, border: `1px solid ${water}45`, color: water, fontSize: 9.5, fontWeight: 950 }}>{difficulty}</span>
      </div>
      {d.players.length ? <div style={{ color: "rgba(255,255,255,.58)", fontSize: 9.5, lineHeight: 1.3 }}>
        {d.players.slice(0, 4).map((p: any) => `${p?.name || p?.playerName || "Pompier"}: ${Number(p?.fireReduced || 0)} niveaux • ${Number(p?.firesExtinguished || 0)} ext. • ${Number(p?.score || 0)} pts`).join("  |  ")}
      </div> : null}
    </div>
  );
}

function isTerritoriesHistoryEntry(e: SavedEntry): boolean {
  const anyE: any = e as any;
  const token = String(
    baseMode(e)
      || anyE?.kind
      || anyE?.summary?.mode
      || anyE?.payload?.kind
      || anyE?.payload?.summary?.mode
      || "",
  ).toLowerCase();
  return token.includes("territ") || token.includes("departement");
}

type TerritoriesHistoryOwnerRow = {
  id: string;
  name: string;
  color: string;
  rank: number;
  winner: boolean;
  owned: number;
  value: number;
  captures: number;
  darts: number;
  steals: number;
  lost: number;
  fortresses: number;
  breaches: number;
};

function territoriesHistoryMatch(e: SavedEntry): any {
  const anyE: any = e as any;
  return anyE?.payload?.match
    || anyE?.match
    || anyE?.payload?.stats?.global
    || anyE?.summary
    || {};
}

function territoriesHistoryOwnerRows(e: SavedEntry): TerritoriesHistoryOwnerRow[] {
  const anyE: any = e as any;
  const match = territoriesHistoryMatch(e);
  const summary = anyE?.summary || anyE?.payload?.summary || {};
  const explicitRows = Array.isArray(summary?.rankings)
    ? summary.rankings
    : Array.isArray(summary?.perPlayer)
      ? summary.perPlayer
      : [];
  const players = Array.isArray(match?.players)
    ? match.players
    : Array.isArray(anyE?.players)
      ? anyE.players
      : [];
  const owners = Array.isArray(match?.owners) ? match.owners : [];
  const arrays = [
    match?.domination,
    match?.dominationValue,
    match?.captured,
    match?.darts,
    match?.steals,
    match?.lost,
    match?.fortresses,
    match?.breaches,
  ];
  const ownerCount = Math.max(
    1,
    Number(match?.teams || summary?.teams || 0),
    owners.length,
    explicitRows.length,
    ...arrays.map((array) => Array.isArray(array) ? array.length : 0),
  );
  const palette = ["#ffd05a", "#ff4fb8", "#4ce7f3", "#78ef8f", "#aa7bff", "#ff8a4c", "#51a8ff", "#f4f4f4"];
  const winnerTeam = Number(match?.winnerTeam ?? summary?.winnerTeam ?? 0) || 0;
  const victory = String(match?.victory || summary?.victory || "");

  const rows = Array.from({ length: ownerCount }, (_, index) => {
    const explicit = explicitRows.find((row: any) => Number(row?.teamIndex ?? row?.ownerIndex ?? index) === index) || explicitRows[index] || {};
    const owner = owners.find((row: any) => Number(row?.teamIndex ?? index) === index) || owners[index] || {};
    const members = players.filter((player: any, playerIndex: number) => Number(player?.teamIndex ?? playerIndex) === index);
    const mode = String(match?.mode || summary?.format || "solo");
    const fallbackName = mode === "teams"
      ? members.map((member: any) => cleanName(member?.name) || historyPlayerNameById(e, member?.id)).filter(Boolean).join(" + ") || `Équipe ${index + 1}`
      : cleanName(members[0]?.name) || historyPlayerNameById(e, members[0]?.id) || `Joueur ${index + 1}`;
    return {
      id: String(owner?.id || explicit?.id || `owner-${index}`),
      name: cleanName(owner?.name || explicit?.name) || fallbackName,
      color: String(owner?.color || explicit?.color || palette[index % palette.length]),
      rank: Number(explicit?.rank || index + 1) || index + 1,
      winner: explicit?.winner === true || index === winnerTeam,
      owned: Number(explicit?.owned ?? explicit?.territories ?? match?.domination?.[index] ?? 0) || 0,
      value: Number(explicit?.value ?? explicit?.points ?? match?.dominationValue?.[index] ?? 0) || 0,
      captures: Number(explicit?.captures ?? match?.captured?.[index] ?? 0) || 0,
      darts: Number(explicit?.darts ?? match?.darts?.[index] ?? 0) || 0,
      steals: Number(explicit?.steals ?? match?.steals?.[index] ?? 0) || 0,
      lost: Number(explicit?.lost ?? match?.lost?.[index] ?? 0) || 0,
      fortresses: Number(explicit?.fortresses ?? match?.fortresses?.[index] ?? 0) || 0,
      breaches: Number(explicit?.breaches ?? match?.breaches?.[index] ?? 0) || 0,
    };
  });

  return rows
    .sort((a, b) => {
      if (a.winner !== b.winner) return a.winner ? -1 : 1;
      return victory === "value"
        ? b.value - a.value || b.owned - a.owned || b.captures - a.captures
        : b.owned - a.owned || b.value - a.value || b.captures - a.captures;
    })
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function formatTerritoriesHistoryDuration(ms: any): string {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return "—";
  const totalSeconds = Math.max(0, Math.round(value / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function TerritoriesHistoryScoreBlock({ e, theme }: { e: SavedEntry; theme: any }) {
  const match = territoriesHistoryMatch(e);
  const rows = territoriesHistoryOwnerRows(e);
  const mapName = String(match?.mapName || match?.mapId || (e as any)?.summary?.mapName || (e as any)?.summary?.mapId || "Carte");
  const rounds = Number(match?.rounds || (e as any)?.summary?.rounds || 0) || 0;
  const duration = formatTerritoriesHistoryDuration(match?.durationMs || (e as any)?.summary?.durationMs);
  const gameMode = String(match?.gameMode || (e as any)?.summary?.gameMode || "classic") === "fortress" ? "Forteresses" : "Conquête";
  const victory = String(match?.victory || (e as any)?.summary?.victory || "territories");
  const victoryLabel = victory === "value" ? "Victoire par valeur" : victory === "conquest" ? "Conquête totale" : victory === "majority" ? "Majorité territoires" : victory;

  if (!rows.length) return null;
  return (
    <div style={{ display: "grid", gap: 7, minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, minWidth: 0 }}>
        {rows.map((row) => (
          <div
            key={row.id}
            style={{
              flex: "1 1 190px",
              minWidth: 0,
              padding: "6px 8px",
              borderRadius: 11,
              background: `linear-gradient(90deg, ${row.color}18, rgba(0,0,0,0.28))`,
              border: `1px solid ${row.color}66`,
              boxShadow: row.winner ? `0 0 12px ${row.color}35` : undefined,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
              <span style={{ color: historyRankColor(row.rank), fontWeight: 1000 }}>{row.rank}.</span>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: row.color, fontWeight: 1000 }}>
                {row.name}{row.winner ? " 🏆" : ""}
              </span>
              <span style={{ marginLeft: "auto", color: "#fff", fontWeight: 1000, whiteSpace: "nowrap" }}>{row.owned} terr.</span>
              <span style={{ color: row.color, fontWeight: 1000, whiteSpace: "nowrap" }}>{row.value}</span>
            </div>
            <div style={{ marginTop: 3, color: "rgba(255,255,255,.62)", fontSize: 9.5, fontWeight: 850, lineHeight: 1.2 }}>
              Fl. {row.darts} • Cap. {row.captures} • Vols {row.steals} • Perdus {row.lost} • Fort. {row.fortresses} • Brèches {row.breaches}
            </div>
          </div>
        ))}
      </div>
      <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850, lineHeight: 1.25 }}>
        <span style={{ color: theme.primary, fontWeight: 1000 }}>{mapName}</span> • {gameMode} • {victoryLabel} • {rounds} tours • {duration}
      </div>
    </div>
  );
}

function genericHistoryRankScorePlayers(e: SavedEntry): HistoryScorePlayer[] {
  const anyE: any = e;
  const data: any = anyE.summary || anyE.payload?.summary || anyE.resume?.summary || {};
  const result = data.result || {};
  const rows = historyRankingRows(e);
  const sourceRows = rows.length ? rows : (Array.isArray(data.perPlayer) ? data.perPlayer : (Array.isArray(result.players) ? result.players : []));
  return sourceRows.map((r: any, idx: number) => {
    const rawScore = r?.livesTaken ?? r?.kills ?? r?.score ?? r?.points ?? r?.total ?? r?.number ?? r?.finalScore;
    return {
      name: historyScoreName(e, r),
      main: historyScoreNumber(rawScore, "—"),
      rank: Number(r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position ?? idx + 1) || idx + 1,
    };
  }).filter((x: any) => x.name);
}

function fiveLivesHistoryScorePlayers(e: SavedEntry): HistoryScorePlayer[] {
  const anyE: any = e as any;
  const pools = [
    anyE?.summary?.rankings,
    anyE?.payload?.summary?.rankings,
    anyE?.payload?.stats?.players,
    anyE?.stats?.players,
    anyE?.summary?.perPlayer,
    anyE?.payload?.summary?.perPlayer,
    anyE?.players,
  ];
  const source = pools.find((p) => Array.isArray(p) && p.length) || [];
  return uniqueHistoryParticipants(e, source).map((r: any, idx: number) => ({
    name: historyScoreName(e, r),
    main: historyScoreNumber(r?.livesLeft ?? r?.remainingLives ?? r?.lives, "0"),
    rank: Number(r?.rank ?? r?.position ?? idx + 1) || idx + 1,
    avg: Number(r?.avgVisit ?? r?.avg3 ?? 0) || 0,
    best: Number(r?.bestVisit ?? 0) || 0,
    successRate: Number(r?.successRate ?? 0) || 0,
    failed: Number(r?.failedVisits ?? r?.fails ?? r?.livesLost ?? 0) || 0,
  })).filter((x: any) => x.name).sort((a: any, b: any) => Number(a.rank || 0) - Number(b.rank || 0));
}

function capitalHistoryRows(e: SavedEntry): any[] {
  const anyE: any = e as any;
  const pools = [
    anyE?.summary?.players,
    anyE?.summary?.perPlayer,
    anyE?.payload?.stats?.players,
    anyE?.payload?.summary?.players,
    anyE?.payload?.summary?.perPlayer,
    anyE?.payload?.players,
    anyE?.players,
  ];
  const source = pools.find((pool) => Array.isArray(pool) && pool.length) || [];
  return source.map((row: any, index: number) => ({
    ...row,
    name: historyScoreName(e, row) || getName(row) || `Joueur ${index + 1}`,
    rank: Number(row?.rank ?? row?.position ?? index + 1) || index + 1,
    finalCapital: Number(row?.finalCapital ?? row?.capital ?? row?.score ?? 0) || 0,
    startingCapital: Number(row?.startingCapital ?? 0) || 0,
    pointsWon: Number(row?.pointsWon ?? row?.points ?? 0) || 0,
    capitalLost: Number(row?.capitalLost ?? row?.penaltyLost ?? 0) || 0,
    successRate: Number(row?.successRate ?? 0) || 0,
    averageVisit: Number(row?.averageVisit ?? row?.avgVisit ?? 0) || 0,
    bestVisit: Number(row?.bestVisit ?? 0) || 0,
    hitRate: Number(row?.hitRate ?? 0) || 0,
    dartsThrown: Number(row?.dartsThrown ?? row?.darts ?? 0) || 0,
    penaltyEvents: Number(row?.penaltyEvents ?? row?.failedContracts ?? 0) || 0,
  })).sort((a: any, b: any) => Number(a.rank || 0) - Number(b.rank || 0));
}

function CapitalHistoryScoreBlock({ e, theme }: { e: SavedEntry; theme: any }) {
  const anyE: any = e as any;
  const summary: any = anyE?.summary || anyE?.payload?.summary || {};
  const rows = capitalHistoryRows(e);
  const teams = Array.isArray(summary?.teams) ? summary.teams : Array.isArray(anyE?.payload?.stats?.teams) ? anyE.payload.stats.teams : [];
  const matchStats = summary?.matchStats || summary?.stats || anyE?.payload?.stats?.match || {};
  const winnerTeamId = String(summary?.winnerTeamId || anyE?.payload?.winnerTeamId || "");
  const variantName = String(summary?.capitalVariant?.label || anyE?.payload?.summary?.capitalVariant?.label || "").trim();
  const matchHighlights = summary?.capitalHighlights || anyE?.payload?.summary?.capitalHighlights || null;
  const fmtDuration = (msRaw: any) => {
    const ms = Number(msRaw || 0);
    if (!Number.isFinite(ms) || ms <= 0) return "";
    const total = Math.round(ms / 1000);
    return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, "0")}`;
  };

  return (
    <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
      {variantName ? <div style={{ color: "#ffd166", fontWeight: 1000, fontSize: 10, letterSpacing: .4 }}>VARIANTE · {variantName}</div> : null}
      {teams.length ? (
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {[...teams].sort((a: any, b: any) => Number(b?.score || b?.capital || 0) - Number(a?.score || a?.capital || 0)).slice(0, 4).map((team: any, index: number) => {
            const score = Number(team?.score ?? team?.capital ?? 0) || 0;
            const winner = String(team?.id || "") === winnerTeamId;
            return <React.Fragment key={String(team?.id || team?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
              <span style={{ color: winner ? theme.primary : "rgba(255,255,255,.94)", fontWeight: 1000 }}>{team?.name || `Équipe ${index + 1}`}{winner ? " 🏆" : ""}</span>
              <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{score}</span>
            </React.Fragment>;
          })}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {rows.slice(0, 4).map((row: any, index: number) => <React.Fragment key={`${row.name}-${index}`}>
            {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
            <span style={{ color: historyRankColor(row.rank || index + 1), fontWeight: 1000 }}>{row.rank || index + 1}.</span>
            <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{row.name}</span>
            <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{row.finalCapital}</span>
          </React.Fragment>)}
        </div>
      )}
      {matchHighlights && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 3 }}>
        {[
          ["Meilleur gain", matchHighlights.bestGain ? `+${matchHighlights.bestGain.amount} · ${matchHighlights.bestGain.playerName}` : null],
          ["Plus forte perte", matchHighlights.biggestLoss ? `${matchHighlights.biggestLoss.amount} · ${matchHighlights.biggestLoss.playerName}` : null],
          ["Pic de capital", matchHighlights.maxCapital ? `${matchHighlights.maxCapital.value} · ${matchHighlights.maxCapital.playerName}` : null],
          ["Série réussie", matchHighlights.longestStreak?.count ? `${matchHighlights.longestStreak.count} · ${matchHighlights.longestStreak.playerName}` : null],
        ].filter((row) => row[1]).map(([label, value]) => <span key={String(label)} style={{ borderRadius: 8, padding: "4px 7px", background: "rgba(255,190,73,.08)", border: "1px solid rgba(255,190,73,.18)", color: "#f5d391", fontSize: 9.5 }}><b>{label}</b> {value}</span>)}
      </div>}
      {rows.length ? <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.3 }}>
        {rows.slice(0, 3).map((row: any) => `${row.name}: ${row.startingCapital}→${row.finalCapital} • +${row.pointsWon}/-${row.capitalLost} • contrats ${row.successRate.toFixed(1)}% • moy. ${row.averageVisit.toFixed(1)} • best ${row.bestVisit}`).join("  |  ")}
      </div> : null}
      <div style={{ color: "rgba(255,255,255,.55)", fontSize: 9.5, fontWeight: 850, lineHeight: 1.25 }}>
        Contrats {Number(matchStats?.successfulContracts || 0)}/{Number(matchStats?.contractsPlayed || 0)} ({Number(matchStats?.successRate || 0).toFixed(1)}%)
        {Number(matchStats?.totalDarts || 0) ? ` • ${Number(matchStats.totalDarts)} flèches • hit ${Number(matchStats?.hitRate || 0).toFixed(1)}%` : ""}
        {Number(matchStats?.totalPointsWon || 0) || Number(matchStats?.totalCapitalLost || 0) ? ` • +${Number(matchStats?.totalPointsWon || 0)} pts / -${Number(matchStats?.totalCapitalLost || 0)} cap.` : ""}
        {Number(matchStats?.visits100Plus || 0) || Number(matchStats?.visits140Plus || 0) || Number(matchStats?.visits180 || 0) ? ` • 100+ ${Number(matchStats?.visits100Plus || 0)} • 140+ ${Number(matchStats?.visits140Plus || 0)} • 180 ${Number(matchStats?.visits180 || 0)}` : ""}
        {fmtDuration(matchStats?.durationMs || summary?.durationMs) ? ` • ${fmtDuration(matchStats?.durationMs || summary?.durationMs)}` : ""}
      </div>
    </div>
  );
}


function ChallengeHistoryScoreBlock({e,theme}:{e:SavedEntry;theme:any}){
 const anyE:any=e as any;
 const pool=[anyE?.summary?.perPlayer,anyE?.payload?.summary?.perPlayer,anyE?.payload?.stats?.players,anyE?.payload?.players,anyE?.players].find((v:any)=>Array.isArray(v)&&v.length)||[];
 const rows=(pool as any[]).map((row:any,index:number)=>{
  const darts=Number(row?.darts??row?.dartsThrown??row?.stats?.darts??0)||0;
  const hitSummary=row?.hitSummary??row?.stats?.hitSummary??{};
  const successful=Number(row?.hitCount??row?.stats?.hitCount??hitSummary?.hits??0)||0;
  const accuracy=Number(row?.successRate??row?.stats?.successRate??(darts?successful/darts*100:0))||0;
  const positions=Array.isArray(row?.positionStats)?row.positionStats:Array.isArray(row?.stats?.positionStats)?row.stats.positionStats:[];
  const bestPos=positions.slice().sort((a:any,b:any)=>Number(b?.accuracy||0)-Number(a?.accuracy||0))[0];
  return {id:String(row?.id||row?.playerId||index),name:historyScoreName(e,row)||getName(row)||`Joueur ${index+1}`,score:Number(row?.score??row?.points??0)||0,darts,accuracy,bestStreak:Number(row?.bestStreak??row?.stats?.bestStreak??row?.special?.bestStreak??0)||0,bestVisit:Number(row?.bestVisit??row?.stats?.bestVisit??row?.special?.bestVisit??0)||0,bestPos:Number(bestPos?.position||0),bestPosAccuracy:Number(bestPos?.accuracy||0),positions:positions.map((pos:any)=>({position:Number(pos?.position||0),accuracy:Number(pos?.accuracy||0)})),S:Number(hitSummary?.S||0),D:Number(hitSummary?.D||0),T:Number(hitSummary?.T||0)};
 }).sort((a:any,b:any)=>b.score-a.score);
 if(!rows.length){const score=summarizeScore(e);return score?<>{score}</>:null}
 const solo=challengeHistoryMatchMode(e)==='solo'; return <div style={{display:'grid',gap:5,minWidth:0}}><div style={{display:'flex',gap:7,alignItems:'center',flexWrap:'wrap'}}>{rows.slice(0,5).map((row:any,index:number)=><React.Fragment key={row.id}>{index?<span style={{color:'rgba(255,255,255,.34)'}}>•</span>:null}{!solo?<span style={{color:historyRankColor(index+1),fontWeight:1000}}>{index+1}.</span>:null}<span style={{color:'rgba(255,255,255,.93)',fontWeight:900}}>{row.name}</span><span style={{color:theme.primary,fontWeight:1000}}>{row.score} pts</span></React.Fragment>)}</div><div style={{color:'rgba(255,255,255,.62)',fontSize:9.5,fontWeight:850,lineHeight:1.35}}>{rows.slice(0,4).map((row:any)=>`${row.name}: ${row.accuracy.toFixed(1)}% • suite ${row.bestStreak} • best volée ${row.bestVisit} • meilleure #${row.bestPos||'—'} ${row.bestPos?row.bestPosAccuracy.toFixed(1):'0.0'}% • F1/F2/F3 ${row.positions.map((p:any)=>p.accuracy.toFixed(1)+'%').join('/')} • S/D/T ${row.S}/${row.D}/${row.T}`).join('  |  ')}</div></div>;
}

function historyRankColor(rank: number): string {
  return rank === 1 ? "#ffd76a" : rank === 2 ? "#dce6f2" : rank === 3 ? "#c98945" : "rgba(255,255,255,.88)";
}

function renderRankScoreLine(players: HistoryScorePlayer[], theme: any, getScore: (p: any) => any) {
  const scoreStyle = { color: theme.primary, fontWeight: 950, textShadow: `0 0 9px ${theme.primary}55` };
  return (
    <span>
      {players.map((p: any, idx) => (
        <React.Fragment key={`${p.name}-${idx}`}>
          {idx > 0 ? <span style={{ color: "rgba(255,255,255,.58)" }}> * </span> : null}
          <span style={{ color: historyRankColor(p.rank || idx + 1), fontWeight: 950 }}>{p.rank || idx + 1}.</span>{" "}
          <span style={{ color: "rgba(255,255,255,.92)", fontWeight: 850 }}>{p.name}</span>{" "}
          <span style={scoreStyle}>{getScore(p) ?? "0"}</span>
        </React.Fragment>
      ))}
    </span>
  );
}


function isSuperBullHistoryEntry(e: SavedEntry): boolean {
  return historyModeTokens(e).some((token: string) => token.includes("super_bull") || token.includes("superbull"));
}

function SuperBullHistoryScoreBlock({ e, theme }: { e: SavedEntry; theme: any }) {
  const anyE: any = e as any;
  const summary = anyE?.summary || anyE?.payload?.summary || {};
  const players = Array.isArray(anyE?.players) ? anyE.players : [];
  const byId = new Map(players.map((p: any, i: number) => [String(p?.id ?? p?.playerId ?? `p${i+1}`), p]));
  let rows = Array.isArray(summary?.superBullRanking) ? summary.superBullRanking.slice() : [];
  if (!rows.length && Array.isArray(summary?.perPlayer)) {
    rows = summary.perPlayer.map((r: any, i: number) => ({ rank:i+1, playerId:r.id, score:r.score, dbulls:r.dbulls, centres:r.centreHits, bestStreak:r.bestBullStreak, perfectVisits:r.perfectBullVisits, centreAccuracy:r.centreAccuracy }));
    rows.sort((a:any,b:any)=>Number(b.score||0)-Number(a.score||0)||Number(b.dbulls||0)-Number(a.dbulls||0)||Number(b.centres||0)-Number(a.centres||0));
  }
  if (!rows.length && Array.isArray(summary?.scores) && summary.scores.length) {
    rows = summary.scores.map((score: any, i: number) => ({
      rank: i + 1,
      playerId: String(players[i]?.id ?? `p${i + 1}`),
      score: Number(score || 0),
      dbulls: 0,
      centres: 0,
      bestStreak: 0,
      perfectVisits: 0,
      live: true,
    })).sort((a: any, b: any) => Number(b.score || 0) - Number(a.score || 0));
  }
  if (!rows.length) return <>{summarizeScore(e)}</>;
  return <div style={{display:"grid",gap:5,minWidth:0}}>
    <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
      {rows.slice(0,4).map((r:any,index:number)=>{
        const p:any=byId.get(String(r.playerId));
        const name=historyScoreName(e,p)||getName(p)||`Joueur ${index+1}`;
        return <React.Fragment key={`${r.playerId}-${index}`}>{index?<span style={{color:"rgba(255,255,255,.32)"}}>•</span>:null}<span style={{color:historyRankColor(index+1),fontWeight:1000}}>{index+1}.</span><span style={{fontWeight:900}}>{name}</span><span style={{color:theme.primary,fontWeight:1000}}>{Number(r.score||0)} pts</span></React.Fragment>;
      })}
    </div>
    <div style={{color:"rgba(255,255,255,.62)",fontSize:9.5,fontWeight:850,lineHeight:1.35}}>
      {rows.slice(0,4).map((r:any,index:number)=>{
        const p:any=byId.get(String(r.playerId)); const pid=String(r.playerId||p?.id||"");
        const name=historyScoreName(e,p)||getName(p)||`Joueur ${index+1}`;
        const playerRow:any=summary?.perPlayer?.find?.((x:any)=>String(x?.id)===pid);
        const darts=Number(summary?.darts?.[pid]||playerRow?.darts||0);
        const centres=Number(r.centres ?? summary?.centreHitsByPlayer?.[pid] ?? playerRow?.centreHits ?? 0);
        const precision=Number(r.centreAccuracy ?? summary?.centreAccuracyByPlayer?.[pid] ?? playerRow?.centreAccuracy ?? (darts?centres/darts*100:0));
        const positions=Array.isArray(playerRow?.positionStats) ? playerRow.positionStats : [];
        const posLabel=positions.length ? ` • D1/D2/D3 ${[1,2,3].map((slot)=>{const ps=positions.find((x:any)=>Number(x?.position)===slot);return ps?`${Number(ps?.accuracy||0).toFixed(0)}%`:'—';}).join('/')}` : '';
        return `${name}: BULL50 ${Number(r.dbulls||0)} • centre ${precision.toFixed(1)}% • série ${Number(r.bestStreak||0)} • volées parfaites ${Number(r.perfectVisits||0)}${posLabel}`;
      }).join("  |  ")}
    </div>
  </div>;
}

// Use the very same compact scoreboard as the X01 play header.
function HistoryResultSummary({ e, store, lang }: { e: SavedEntry; store: Store; lang: string }) {
  const fr = lang === "fr";
  const roster = isQuickPartyRecord(e) ? quickPartyParticipants(e) : getAllEntryPlayers(e);
  const x01 = historyIsX01Like(e);
  const teams = x01 ? historyX01Teams(e) : [];
  const format = x01 ? historyX01Format(e, Math.max(roster.length, Number(e.playersCount || e.summary?.playersCount || 0)), teams.length) : null;
  if (format === "duo" || format === "teams") {
    const isTeam = format === "teams";
    const sides = isTeam ? teams : roster;
    if (sides.length < 2) return <span>{fr ? "Scoreboard non disponible" : "Scoreboard unavailable"}</span>;
    const labels = sides.map((p:any) => getName(p) || historyScoreName(e,p));
    const palette=x01RecordPlayerColors(e,roster.map(p=>getId(p)));
    const sideColor=(p:any)=>isTeam?p.color:palette[getId(p)];
    const avatar = (p:any, i:number) => (isTeam ? historyTeamLogo(p) || getAvatarUrl(store, p) : null) || makeAvatarPlaceholderDataUrl(labels[i], getId(p));
    const medallion = (p:any) => <ProfileAvatar profile={historyMedallionProfile(e, p, store, quickPartyProfileLinks(e))} size={24} noFrame showStars={false} loading="eager" />;
    const sets = sides.map(p=>historyWinCount(e,p,"sets",isTeam));
    const legs = sides.map(p=>historyWinCount(e,p,"legs",isTeam));
    const savedSetRows = historySetLegRows(e,sides,isTeam);
    const totalSets = sets.reduce<number>((total,n)=>total+(typeof n === "number" ? n : 0),0);
    const multipleSets = totalSets > 1 || savedSetRows.length > 1;
    // Never pass the aggregate legs as the score of a single set in a multi-set match.
    const setLegRows = multipleSets ? (() => {
      const rows = new Map(savedSetRows.map(row=>[row.setNo,row]));
      const last = Math.min(100, Math.max(totalSets, savedSetRows[0]?.setNo || 0));
      return Array.from({length:last},(_,i)=>last-i).map(setNo=>rows.get(setNo) ?? {setNo,legs:sides.map(()=>"—" as const)});
    })() : undefined;
    return <div style={{display:"grid",gap:6,justifyItems:"center",padding:"8px 0"}}>
      {sides.length===2 ? <><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:12,width:"100%",fontWeight:900}}><span style={{color:sideColor(sides[0])}}>{labels[0]}</span><DuelHeaderCompact leftAvatarUrl={avatar(sides[0],0)} rightAvatarUrl={avatar(sides[1],1)} leftAvatar={!isTeam ? medallion(sides[0]) : undefined} rightAvatar={!isTeam ? medallion(sides[1]) : undefined} leftSets={sets[0]} rightSets={sets[1]} leftLegs={legs[0]} rightLegs={legs[1]} setLegRows={setLegRows} /><span style={{color:sideColor(sides[1])}}>{labels[1]}</span></div></> :
        <><TeamsHeaderCompact teams={sides.map((p:any,i:number)=>({...p,id:String(p.id),players:[{avatar:avatar(p,i),name:labels[i]}]}))} teamSetsWon={Object.fromEntries(sides.map((p:any,i:number)=>[String(p.id),sets[i]??"—" as const]))} teamLegsWon={Object.fromEntries(sides.map((p:any,i:number)=>[String(p.id),legs[i]??"—" as const]))} setLegRows={setLegRows}/><span>{labels.join(" · ")}</span></>}
      {([...sets,...legs].includes("—") || setLegRows?.some(row=>row.legs.includes("—"))) && <span style={{fontSize:10,opacity:.8}}>{fr ? "— : résultat non enregistré" : "— : result not recorded"}</span>}
    </div>;
  }
  if (statusOf(e) === "in_progress") return <span>{fr ? "Partie en cours — classement final non disponible" : "Match in progress — final standings unavailable"}</span>;
  const roots = [e.summary,e.payload?.summary,e.payload,e];
  const rankedTeams = roots.map((r:any)=>r?.teams).find((r:any)=>Array.isArray(r)&&r.length>=2) || [];
  let placements = historyFinalPlacements(e, roster, rankedTeams);
  if (isBabyFootEntry(e)) {
    const d = babyFootHistoryData(e);
    const winner = d.winnerTeam;
    placements = [{id:"A",name:d.teamA,rank:winner==="A"?1:winner==="B"?2:null},{id:"B",name:d.teamB,rank:winner==="B"?1:winner==="A"?2:null}].sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
  }
  return <div style={{display:"grid",gap:5,padding:"5px 0"}}>
    <strong>{fr ? "Classement final" : "Final standings"}</strong>
    {placements.length ? placements.map(p=><div key={p.id} style={{display:"flex",alignItems:"center",gap:9}}><span style={{minWidth:24,color:p.rank===null?"inherit":historyRankColor(p.rank),fontWeight:950}}>{p.rank===null?"—":`${p.rank}.`}</span><span>{p.name}</span></div>) : <span>{fr ? "Classement non enregistré" : "Standings not recorded"}</span>}
    {placements.some(p=>p.rank===null) && <span style={{fontSize:10,opacity:.8}}>{fr ? "— : place non enregistrée" : "— : position not recorded"}</span>}
  </div>;
}

function HistoryScoreLine({ e, theme }: { e: SavedEntry; theme: any }) {
  if (isSuperBullHistoryEntry(e)) {
    return <SuperBullHistoryScoreBlock e={e} theme={theme} />;
  }
  if (isFootballEntry(e)) {
    return <FootballHistoryScoreBlock record={e} />;
  }
  if (isOceanControlEntry(e)) {
    return <OceanControlHistoryScoreBlock record={e} />;
  }
  if (isCargoEntry(e)) {
    return <CargoHistoryScoreBlock record={e} />;
  }
  if (isDartsFirefighterHistoryEntry(e)) {
    return <DartsFirefighterHistoryScoreBlock e={e} theme={theme} />;
  }
  if (isTerritoriesHistoryEntry(e)) {
    return <TerritoriesHistoryScoreBlock e={e} theme={theme} />;
  }
  if (isChallengeHistoryEntry(e)) {
    return <ChallengeHistoryScoreBlock e={e} theme={theme} />;
  }
  if (isBabyFootEntry(e)) {
    const d = babyFootHistoryData(e);
    const hasSets = d.setsA > 0 || d.setsB > 0;
    const hasDetails = d.totalDemi > 0 || d.totalGamelle > 0 || d.totalPeche > 0 || d.totalPissette > 0;
    return (
      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 5, flexWrap: "wrap", minWidth: 0 }}>
          <span style={{ color: "rgba(255,255,255,.92)", fontWeight: 900 }}>{d.teamA}</span>
          <span style={{ color: theme.primary, fontWeight: 1100, textShadow: `0 0 9px ${theme.primary}55` }}>{d.scoreA} - {d.scoreB}</span>
          <span style={{ color: "rgba(255,255,255,.92)", fontWeight: 900 }}>{d.teamB}</span>
          {hasSets ? <span style={{ color: "rgba(255,255,255,.62)", fontWeight: 850 }}>• Sets {d.setsA}-{d.setsB}</span> : null}
        </div>
        {hasDetails ? (
          <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850, lineHeight: 1.2 }}>
            Demis {d.totalDemi} • Gamelles {d.totalGamelle} • Pêches {d.totalPeche} • Pissettes {d.totalPissette}
          </div>
        ) : null}
      </div>
    );
  }
  if ((isProgressiveKillerEntry(e) || isKillerEntry(e)) && statusOf(e) === "in_progress") {
    const rows = killerLivePlayerRows(e);
    const progressive = isProgressiveKillerEntry(e);
    if (rows.length) {
      return (
        <span style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          {rows.map((row: any, idx: number) => {
            const name = historyScoreName(e, row) || getName(row) || `Joueur ${idx + 1}`;
            const rawLives = row?.lives ?? row?.hearts ?? row?.progress ?? row?.marks ?? row?.score ?? 0;
            const livesNumber = Number(rawLives);
            const lives = Number.isFinite(livesNumber) ? livesNumber : 0;
            const isDead = row?.eliminated === true || row?.isEliminated === true || lives < 0;
            const isKillerNow = !isDead && (
              row?.isKiller === true ||
              String(row?.killerPhase || row?.phase || "").toUpperCase() === "ACTIVE" ||
              (progressive && lives === 5)
            );
            const value = isDead ? "ÉLIM." : progressive ? `${lives}/5` : String(Math.max(0, lives));
            return (
              <React.Fragment key={`${historyRowKey(row) || name}-${idx}`}>
                {idx > 0 ? <span style={{ color: "rgba(255,255,255,.45)" }}>•</span> : null}
                <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{name}</span>
                <span style={{ color: isDead ? theme.danger : theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${isDead ? theme.danger : theme.primary}55` }}>
                  {value}{!isDead ? " ♥" : ""}
                </span>
                {isKillerNow ? (
                  <span
                    title="Killer actif"
                    style={{
                      display: "inline-grid",
                      placeItems: "center",
                      minWidth: 18,
                      height: 18,
                      padding: "0 4px",
                      borderRadius: 999,
                      border: "1px solid #ffd76a",
                      background: "rgba(255,180,0,.18)",
                      color: "#ffd76a",
                      fontSize: 10,
                      fontWeight: 1000,
                      boxShadow: "0 0 8px rgba(255,190,40,.35)",
                    }}
                  >
                    K
                  </span>
                ) : null}
              </React.Fragment>
            );
          })}
        </span>
      );
    }
  }

  if (isFiveLivesEntry(e)) {
    const players = fiveLivesHistoryScorePlayers(e);
    if (players.length) return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {players.slice(0, 4).map((p: any, idx: number) => <React.Fragment key={`${p.name}-${idx}`}>
            {idx ? <span style={{ color: "rgba(255,255,255,.42)" }}>•</span> : null}
            <span style={{ color: historyRankColor(p.rank || idx + 1), fontWeight: 1000 }}>{p.rank || idx + 1}.</span>
            <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{p.name}</span>
            <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{p.main} ♥</span>
          </React.Fragment>)}
        </div>
        <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.25 }}>
          {players.slice(0, 3).map((p: any) => `${p.name} : moy. ${Number(p.avg || 0).toFixed(1)} • best ${p.best || 0} • obj. ${p.successRate || 0}% • échecs ${p.failed || 0}`).join("  |  ")}
        </div>
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "dartsracer" || normalizeToken(baseMode(e)) === "mariokart" || inferGameFilterKey(e, "darts") === "darts_racer") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const standings = Array.isArray(summary?.standings) ? summary.standings : Array.isArray(summary?.rankings) ? summary.rankings : Array.isArray(anyE?.payload?.state?.standings) ? anyE.payload.state.standings : [];
    const players = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length ? anyE.payload.stats.players : Array.isArray(summary?.players) ? summary.players : Array.isArray(anyE?.payload?.players) ? anyE.payload.players : [];
    const matchStats = summary?.matchStats || anyE?.payload?.stats?.match || anyE?.payload?.stats?.global || {};
    const totalDistance = Number(summary?.totalDistance || matchStats?.totalDistance || anyE?.payload?.state?.totalDistance || 0) || 0;
    const style = String(summary?.raceStyle || anyE?.payload?.config?.raceStyle || "arcade").toUpperCase();
    const laps = Number(summary?.laps || matchStats?.laps || anyE?.payload?.config?.laps || 1) || 1;
    const entityRows = standings.length ? standings : players.slice().sort((a: any, b: any) => Number(a?.rank || 99) - Number(b?.rank || 99));
    const sortedPlayers = players.slice().sort((a:any,b:any)=>Number(a?.rank||99)-Number(b?.rank||99));
    const totalDarts = Number(matchStats?.totalDarts || sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.darts??p?.dartsThrown??0),0)) || 0;
    const totalHits = Number(matchStats?.totalHits || sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.hits||0),0)) || 0;
    const accuracy = Number(matchStats?.accuracy ?? (totalDarts ? (totalHits/totalDarts)*100 : 0)) || 0;
    const bestVisit = Math.max(0, Number(matchStats?.bestVisitDistance||0), ...sortedPlayers.map((p:any)=>Number(p?.bestVisitDistance||0)));
    const boosts = Number(matchStats?.specialBoosts ?? sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.specialBoosts||0),0)) || 0;
    const attacks = Number(matchStats?.attacks ?? sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.attacksLanded||0),0)) || 0;
    const hazards = Number(matchStats?.hazards ?? sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.hazards||0),0)) || 0;
    const collisions = Number(matchStats?.collisions ?? sortedPlayers.reduce((a:any,p:any)=>a+Number(p?.collisions||0),0)) || 0;
    const winnerName = String(summary?.winnerName || entityRows?.[0]?.name || "—");
    return (
      <div style={{ display: "grid", gap: 7, minWidth: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", padding: "7px 8px", borderRadius: 12, background: `linear-gradient(90deg,${theme.primary}12,rgba(255,255,255,.025))`, border: `1px solid ${theme.primary}32` }}>
          <div style={{ minWidth: 0 }}><div style={{ color: "#ffd76a", fontSize: 8.5, fontWeight: 1000, letterSpacing: .7 }}>🏁 {style} · {laps} TOUR{laps > 1 ? "S" : ""}</div><div style={{ marginTop: 1, color: "rgba(255,255,255,.96)", fontSize: 12, fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{summary?.tied ? "ÉGALITÉ" : winnerName}</div></div>
          <div style={{ textAlign: "right" }}><div style={{ color: theme.primary, fontSize: 18, lineHeight: 1, fontWeight: 1100 }}>{totalDistance || "—"}</div><div style={{ color: "rgba(255,255,255,.48)", fontSize: 7.5, fontWeight: 900 }}>CASES</div></div>
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          {entityRows.slice(0, 4).map((row: any, index: number) => {
            const rank = Number(row?.rank || index + 1);
            const pos = Number(row?.position ?? row?.distance ?? 0) || 0;
            const progress = totalDistance ? Math.max(0, Math.min(100, (pos/totalDistance)*100)) : Number(row?.progressPct||0);
            const tone = historyRankColor(rank);
            return <div key={String(row?.id || row?.name || index)} style={{ display: "grid", gridTemplateColumns: "22px minmax(0,1fr) 48px", gap: 6, alignItems: "center" }}><div style={{ color: tone, fontSize: 9, fontWeight: 1100, textAlign: "center" }}>#{rank}</div><div style={{ minWidth: 0 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}><span style={{ color: "rgba(255,255,255,.9)", fontSize: 9, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{String(row?.name || `Kart ${index + 1}`)}</span><span style={{ color: "rgba(255,255,255,.45)", fontSize: 7.5 }}>T{Number(row?.lap||1)}/{laps}</span></div><div style={{ marginTop: 2, height: 5, borderRadius: 99, overflow: "hidden", background: "rgba(255,255,255,.07)" }}><div style={{ width: `${progress}%`, height: "100%", background: `linear-gradient(90deg,${tone}99,${tone})` }} /></div></div><div style={{ color: tone, textAlign: "right", fontSize: 9, fontWeight: 1000 }}>{pos}/{totalDistance || "?"}</div></div>;
          })}
        </div>
        {sortedPlayers.length ? <div style={{ display: "grid", gridTemplateColumns: sortedPlayers.length > 1 ? "repeat(2,minmax(0,1fr))" : "1fr", gap: 5 }}>
          {sortedPlayers.slice(0,4).map((p:any,index:number)=>{const name=historyScoreName(e,p)||getName(p)||"Joueur";const darts=Number(p?.darts??p?.dartsThrown??0)||0;const hits=Number(p?.hits??0)||0;const acc=Number(p?.accuracy??(darts?(hits/darts)*100:0))||0;return <div key={String(p?.id||p?.playerId||index)} style={{ minWidth:0,padding:"6px 7px",borderRadius:10,background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.055)" }}><div style={{display:"flex",justifyContent:"space-between",gap:5}}><span style={{fontSize:8.5,fontWeight:1000,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{name}</span><span style={{color:theme.primary,fontSize:8.5,fontWeight:1000}}>{acc.toFixed(0)}%</span></div><div style={{marginTop:2,color:"rgba(255,255,255,.48)",fontSize:7.5}}>dist {Number(p?.netDistance||0)} · best +{Number(p?.bestVisitDistance||0)} · ⚡{Number(p?.specialBoosts||0)} 💥{Number(p?.attacksLanded||0)}</div></div>})}
        </div> : null}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 4 }}>
          {[["PRÉC.",`${accuracy.toFixed(0)}%`,"#65efb4"],["BEST",`+${bestVisit}`,"#ffd76a"],["ARCADE",`${boosts+attacks+hazards+collisions}`,"#ff63b8"],["LEAD",`${Number(matchStats?.leadChanges||0)}`,theme.primary]].map(([label,value,color]:any)=><div key={label} style={{padding:"5px 3px",borderRadius:9,textAlign:"center",background:`${color}0b`,border:`1px solid ${color}25`}}><div style={{color:"rgba(255,255,255,.42)",fontSize:6.8,fontWeight:1000}}>{label}</div><div style={{color,fontSize:10,fontWeight:1100}}>{value}</div></div>)}
        </div>
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "shooter" || inferGameFilterKey(e, "darts") === "shooter") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const participantMode = String(summary?.participantMode || anyE?.payload?.config?.participantMode || "players");
    const sequence = Array.isArray(summary?.targetSequence)
      ? summary.targetSequence
      : Array.isArray(anyE?.payload?.state?.sequence)
      ? anyE.payload.state.sequence
      : [];
    const standings = Array.isArray(summary?.standings)
      ? summary.standings
      : Array.isArray(summary?.rankings)
      ? summary.rankings
      : Array.isArray(anyE?.payload?.state?.standings)
      ? anyE.payload.state.standings
      : [];
    const players = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length
      ? anyE.payload.stats.players
      : Array.isArray(anyE?.payload?.players) && anyE.payload.players.length
      ? anyE.payload.players
      : Array.isArray(summary?.players)
      ? summary.players
      : [];
    const matchStats = summary?.matchStats || anyE?.payload?.stats?.match || anyE?.payload?.stats?.global || {};
    const entityRows = standings.length ? standings : players
      .map((p: any, index: number) => ({
        id: p?.id || p?.playerId || index,
        name: historyScoreName(e, p) || getName(p) || `Joueur ${index + 1}`,
        score: Number(p?.score ?? p?.points ?? 0),
        targetsCleared: Number(p?.targetsCleared ?? p?.progressTargetIndex ?? 0),
        rank: Number(p?.rank || index + 1),
      }))
      .sort((a: any, b: any) => Number(b.targetsCleared) - Number(a.targetsCleared) || Number(b.score) - Number(a.score));
    const playerDetail = players.slice().sort((a: any, b: any) => Number(a?.rank || 99) - Number(b?.rank || 99)).slice(0, 4);
    const seqLen = Number(summary?.sequenceLength || sequence.length || 0);
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {entityRows.slice(0, 4).map((row: any, index: number) => (
            <React.Fragment key={String(row?.id || row?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
              <span style={{ color: historyRankColor(Number(row?.rank || index + 1)), fontWeight: 1000 }}>{Number(row?.rank || index + 1)}.</span>
              <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{String(row?.name || `${participantMode === "teams" ? "Équipe" : "Joueur"} ${index + 1}`)}</span>
              <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{Number(row?.targetsCleared ?? row?.targetIndex ?? 0)}/{seqLen || "?"} cibles · {Number(row?.score ?? row?.points ?? 0)} pts</span>
            </React.Fragment>
          ))}
        </div>
        {playerDetail.length ? <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.3 }}>
          {playerDetail.map((p: any) => {
            const name = historyScoreName(e, p) || getName(p) || "Joueur";
            const hits = Number(p?.validDarts ?? p?.validHits ?? p?.targetHits ?? 0) || 0;
            const darts = Number(p?.darts ?? p?.dartsThrown ?? 0) || 0;
            const accuracy = Number(p?.accuracy ?? (darts ? (hits / darts) * 100 : 0)) || 0;
            const failed = Number(p?.failedVisits ?? p?.zeroHitVisits ?? 0) || 0;
            const perfect = Number(p?.perfectVisits ?? p?.threeHitVisits ?? 0) || 0;
            return `${name}: précision ${accuracy.toFixed(1)}% • marks ${Number(p?.marks || 0)} • 0/3 ${failed} • 3/3 ${perfect}`;
          }).join("  |  ")}
        </div> : null}
        <div style={{ color: "rgba(255,255,255,.55)", fontSize: 9.5, fontWeight: 850, lineHeight: 1.25 }}>
          {seqLen ? `${seqLen} cibles` : "Parcours SHOOTER"}
          {Number(matchStats?.totalDarts || 0) ? ` • ${Number(matchStats.totalDarts)} flèches` : ""}
          {Number(matchStats?.totalDarts || 0) ? ` • précision ${Number(matchStats?.accuracy || matchStats?.precision || 0).toFixed(1)}%` : ""}
          {Number(matchStats?.perfectVisits || 0) ? ` • 3/3 ${Number(matchStats.perfectVisits)}` : ""}
        </div>
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "prisoner" || inferGameFilterKey(e, "darts") === "prisoner") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const standings = Array.isArray(summary?.standings) ? summary.standings : Array.isArray(anyE?.payload?.state?.standings) ? anyE.payload.state.standings : [];
    const players = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length
      ? anyE.payload.stats.players
      : Array.isArray(summary?.players) ? summary.players : Array.isArray(anyE?.payload?.players) ? anyE.payload.players : [];
    const rows = standings.length ? standings : players.slice().sort((a: any, b: any) => Number(a?.rank || 99) - Number(b?.rank || 99));
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {rows.slice(0, 4).map((row: any, index: number) => (
            <React.Fragment key={String(row?.id || row?.playerId || row?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
              <span style={{ color: historyRankColor(Number(row?.rank || index + 1)), fontWeight: 1000 }}>{Number(row?.rank || index + 1)}.</span>
              <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{String(row?.name || historyScoreName(e, row) || getName(row) || `Joueur ${index + 1}`)}</span>
              <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{Number(row?.progress ?? row?.targetsCompleted ?? 0)}/20</span>
              {row?.completed ? <span style={{ color: "#65efb4", fontSize: 9.5, fontWeight: 950 }}>FINI</span> : row?.eliminated ? <span style={{ color: theme.danger, fontSize: 9.5, fontWeight: 950 }}>OUT</span> : null}
            </React.Fragment>
          ))}
        </div>
        {players.length ? <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.3 }}>
          {players.slice(0, 3).map((p: any) => `${historyScoreName(e, p) || getName(p) || "Joueur"} : ${Number(p?.captures || 0)} captures • ${Number(p?.prisonersCreated || 0)} prisonniers • ${Number(p?.finalDartsOwned ?? p?.dartsOwned ?? 0)} 🎯 • ${Number(p?.offboardMisses ?? p?.misses ?? 0)} MISS`).join("  |  ")}
        </div> : null}
      </div>
    );
  }

  if (["halve_it", "split_score"].includes(inferGameFilterKey(e, "darts")) || ["halveit", "splitscore"].includes(normalizeToken(baseMode(e)))) {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const standings = Array.isArray(summary?.standings) ? summary.standings : Array.isArray(summary?.rankings) ? summary.rankings : Array.isArray(anyE?.payload?.state?.standings) ? anyE.payload.state.standings : [];
    const players = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length ? anyE.payload.stats.players : Array.isArray(summary?.players) ? summary.players : Array.isArray(anyE?.payload?.players) ? anyE.payload.players : [];
    const rows = standings.length ? standings : players.slice().sort((a: any, b: any) => Number(b?.finalScore ?? b?.score ?? 0) - Number(a?.finalScore ?? a?.score ?? 0));
    const matchStats = summary?.matchStats || anyE?.payload?.stats?.match || anyE?.payload?.stats?.global || {};
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {rows.slice(0, 4).map((row: any, index: number) => (
            <React.Fragment key={String(row?.id || row?.playerId || row?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
              <span style={{ color: historyRankColor(Number(row?.rank || index + 1)), fontWeight: 1000 }}>{Number(row?.rank || index + 1)}.</span>
              <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{String(row?.name || historyScoreName(e, row) || getName(row) || `Joueur ${index + 1}`)}</span>
              <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{Number(row?.score ?? row?.finalScore ?? row?.points ?? 0)} pts</span>
            </React.Fragment>
          ))}
        </div>
        {players.length ? <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.3 }}>
          {players.slice(0, 3).map((pl: any) => { const name = historyScoreName(e, pl) || getName(pl) || "Joueur"; const hits = Number(pl?.validHits ?? pl?.targetHits ?? 0) || 0; const darts = Number(pl?.dartsThrown ?? pl?.darts ?? 0) || 0; const halves = Number(pl?.halvingEvents ?? pl?.penaltyEvents ?? 0) || 0; const loss = Number(pl?.pointsLostByHalving ?? pl?.pointsLost ?? 0) || 0; return `${name}: ${hits}/${darts} hits • ${halves} halve • −${loss} pts`; }).join("  |  ")}
        </div> : null}
        <div style={{ color: "rgba(255,255,255,.55)", fontSize: 9.5, fontWeight: 850 }}>
          {Number(summary?.targetsPlayed || matchStats?.targets || 0) ? `${Number(summary?.targetsPlayed || matchStats?.targets)} cibles` : modeLabel(e)}
          {Number(matchStats?.totalDarts || 0) ? ` • ${Number(matchStats.totalDarts)} flèches` : ""}
          {Number(matchStats?.totalHalves || 0) ? ` • ${Number(matchStats.totalHalves)} divisions` : ""}
        </div>
      </div>
    );
  }

  if (["bobs_27", "bobs27"].includes(normalizeToken(baseMode(e))) || inferGameFilterKey(e, "darts") === "bobs_27") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const participantMode = String(summary?.participantMode || anyE?.payload?.config?.participantMode || "players");
    const standings = Array.isArray(summary?.standings)
      ? summary.standings
      : Array.isArray(summary?.rankings)
      ? summary.rankings
      : Array.isArray(anyE?.payload?.state?.standings)
      ? anyE.payload.state.standings
      : [];
    const players = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length
      ? anyE.payload.stats.players
      : Array.isArray(anyE?.payload?.players) && anyE.payload.players.length
      ? anyE.payload.players
      : Array.isArray(summary?.players)
      ? summary.players
      : [];
    const matchStats = summary?.matchStats || anyE?.payload?.stats?.match || anyE?.payload?.stats?.global || {};
    const entityRows = standings.length ? standings : players
      .map((p: any, index: number) => ({ id: p?.id || p?.playerId || index, name: historyScoreName(e, p) || getName(p) || `Joueur ${index + 1}`, score: Number(p?.finalScore ?? p?.score ?? p?.points ?? 0), rank: Number(p?.rank || index + 1), eliminated: p?.eliminated === true }))
      .sort((a: any, b: any) => Number(b.score) - Number(a.score));
    const playerDetail = players.slice().sort((a: any, b: any) => Number(a?.rank || 99) - Number(b?.rank || 99)).slice(0, 4);
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {entityRows.slice(0, 4).map((row: any, index: number) => (
            <React.Fragment key={String(row?.id || row?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
              <span style={{ color: historyRankColor(Number(row?.rank || index + 1)), fontWeight: 1000 }}>{Number(row?.rank || index + 1)}.</span>
              <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{String(row?.name || `${participantMode === "teams" ? "Équipe" : "Joueur"} ${index + 1}`)}</span>
              <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>{Number(row?.score ?? row?.finalScore ?? 0)} pts</span>
              {row?.eliminated === true ? <span style={{ color: theme.danger, fontSize: 9.5, fontWeight: 950 }}>ÉLIM.</span> : null}
            </React.Fragment>
          ))}
        </div>
        {playerDetail.length ? <div style={{ color: "rgba(255,255,255,.64)", fontSize: 10, fontWeight: 850, lineHeight: 1.3 }}>
          {playerDetail.map((p: any) => {
            const name = historyScoreName(e, p) || getName(p) || "Joueur";
            const hits = Number(p?.targetHits ?? p?.validDoubles ?? p?.validHits ?? 0) || 0;
            const darts = Number(p?.dartsThrown ?? p?.darts ?? 0) || 0;
            const accuracy = Number(p?.doubleAccuracy ?? (darts ? (hits / darts) * 100 : 0)) || 0;
            const failures = Number(p?.failedVisits ?? p?.penaltyEvents ?? 0) || 0;
            const streak = Number(p?.bestSuccessStreak ?? 0) || 0;
            return `${name}: ${hits}/${darts} doubles ${accuracy.toFixed(1)}% • 0/3 ${failures} • série ${streak}`;
          }).join("  |  ")}
        </div> : null}
        <div style={{ color: "rgba(255,255,255,.55)", fontSize: 9.5, fontWeight: 850, lineHeight: 1.25 }}>
          D1→D20{Array.isArray(summary?.targetSequence) && summary.targetSequence.includes(25) ? " + DBULL" : ""}
          {Number(matchStats?.totalDarts || 0) ? ` • ${Number(matchStats.totalDarts)} flèches` : ""}
          {Number(matchStats?.totalHits || 0) || Number(matchStats?.totalDarts || 0) ? ` • précision ${Number(matchStats?.doubleAccuracy || 0).toFixed(1)}%` : ""}
          {Number(matchStats?.perfectVisits || 0) ? ` • 3/3 ${Number(matchStats.perfectVisits)}` : ""}
        </div>
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "attrapemoi" || inferGameFilterKey(e, "darts") === "attrape_moi") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const entities = Array.isArray(summary?.entities) && summary.entities.length
      ? summary.entities
      : Array.isArray(summary?.standings) && summary.standings.length
      ? summary.standings
      : Array.isArray(anyE?.payload?.stats?.entities)
      ? anyE.payload.stats.entities
      : [];
    const legs = Array.isArray(summary?.legResults)
      ? summary.legResults
      : Array.isArray(anyE?.payload?.legResults)
      ? anyE.payload.legResults
      : [];
    const captures = legs.filter((r: any) => String(r?.reason || "") === "capture").length;
    const escapes = legs.filter((r: any) => String(r?.reason || "") === "escape").length;
    const matchStats = summary?.matchStats || anyE?.payload?.stats?.match || anyE?.payload?.stats?.global || {};
    const players = Array.isArray(summary?.players) ? summary.players : Array.isArray(anyE?.payload?.stats?.players) ? anyE.payload.stats.players : [];
    const totalPoints = Number(matchStats?.totalPoints || players.reduce((a: number,p: any)=>a+Number(p?.points||p?.score||0),0)) || 0;
    const totalDarts = Number(matchStats?.totalDarts || players.reduce((a: number,p: any)=>a+Number(p?.darts||p?.dartsThrown||0),0)) || 0;
    const avg3 = Number(matchStats?.avg3 || (totalDarts ? (totalPoints / totalDarts) * 3 : 0)) || 0;
    const fastest = Number(matchStats?.fastestCaptureRound || 0) || 0;
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {entities.slice(0, 2).map((row: any, index: number) => {
            const score = Number(row?.totalPoints ?? row?.points ?? row?.score ?? (Number(row?.runnerPoints||0)+Number(row?.chaserPoints||0))) || 0;
            return <React.Fragment key={String(row?.id || row?.name || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>VS</span> : null}
              <span style={{ color: row?.winner ? "#ffd76a" : index === 0 ? "#ff5d9e" : "#42d6ff", fontWeight: 1000 }}>{String(row?.name || `Camp ${index + 1}`)}{row?.winner ? " 🏆" : ""}</span>
              <span style={{ color: "#ffd76a", fontWeight: 1000 }}>{score} pts</span>
              <span style={{ color: theme.primary, fontWeight: 1000 }}>{Number(row?.setWins ?? row?.setsWon ?? 0)} set{Number(row?.setWins ?? row?.setsWon ?? 0) > 1 ? "s" : ""}</span>
              <span style={{ color: "rgba(255,255,255,.68)", fontWeight: 900 }}>{Number(row?.legsWon ?? 0)} M</span>
            </React.Fragment>;
          })}
        </div>
        <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850 }}>
          {(() => {
            const cfg = anyE?.payload?.config || {};
            const legMode = String(summary?.legVictoryMode || cfg?.legVictoryMode || "best_of");
            const setMode = String(summary?.setVictoryMode || cfg?.setVictoryMode || "best_of");
            const legTarget = Number(summary?.legVictoryTarget || cfg?.legVictoryTarget || summary?.legsBestOf || cfg?.legsBestOf || 3);
            const setTarget = Number(summary?.setVictoryTarget || cfg?.setVictoryTarget || summary?.setsBestOf || cfg?.setsBestOf || 1);
            return `${legMode === "first_to" ? "FT" : "BO"}${legTarget} manches • ${setMode === "first_to" ? "FT" : "BO"}${setTarget} sets • avance ${Number(summary?.headStart ?? cfg?.headStart ?? 100)} pts`;
          })()}
          {legs.length ? ` • ${legs.length} manches` : ""} • 💥 {captures} capture{captures > 1 ? "s" : ""} • 🏁 {escapes} évasion{escapes > 1 ? "s" : ""}
        </div>
        <div style={{ color: "rgba(255,255,255,.58)", fontSize: 9.5, fontWeight: 850 }}>
          {totalPoints} pts • AVG/3 {avg3.toFixed(1)} • {totalDarts} flèches{fastest ? ` • capture la + rapide R${fastest}` : ""}
        </div>
        {summary?.winnerName ? <div style={{ color: "#ffd76a", fontSize: 10, fontWeight: 1000 }}>Vainqueur : {String(summary.winnerName)}</div> : null}
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "president" || inferGameFilterKey(e, "darts") === "president") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const standings = Array.isArray(summary?.standings) ? summary.standings : [];
    const rounds = Array.isArray(summary?.roundResults) ? summary.roundResults : Array.isArray(anyE?.payload?.roundResults) ? anyE.payload.roundResults : [];
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
          {standings.slice(0, 5).map((row: any, index: number) => (
            <React.Fragment key={String(row?.id || index)}>
              {index ? <span style={{ color: "rgba(255,255,255,.32)" }}>•</span> : null}
              <span style={{ color: index === 0 ? "#ffd76a" : "rgba(255,255,255,.86)", fontWeight: 1000 }}>{index + 1}. {String(row?.name || "Joueur")}{index === 0 ? " 👑" : ""}</span>
              <span style={{ color: theme.primary, fontWeight: 1000 }}>{Number(row?.powerPoints ?? row?.score ?? 0)} pts</span>
            </React.Fragment>
          ))}
        </div>
        <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850 }}>
          {Number(summary?.rounds || anyE?.payload?.config?.rounds || rounds.length || 1)} manche{Number(summary?.rounds || anyE?.payload?.config?.rounds || rounds.length || 1) > 1 ? "s" : ""} • main {Number(summary?.handSize || anyE?.payload?.config?.handSize || 0)} cartes • {String(summary?.variant || anyE?.payload?.config?.variant || "classic").toUpperCase()}
        </div>
        {summary?.winnerName ? <div style={{ color: "#ffd76a", fontSize: 10, fontWeight: 1000 }}>Président suprême : {String(summary.winnerName)}</div> : null}
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "loterie" || inferGameFilterKey(e, "darts") === "loterie") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const cfg: any = summary?.config || anyE?.payload?.config || {};
    const participantMode = String(summary?.participantMode || anyE?.participantMode || anyE?.payload?.participantMode || cfg?.participantMode || "players") === "teams" ? "teams" : "players";
    const pools = participantMode === "teams"
      ? [summary?.rankings, summary?.standings, summary?.teams, anyE?.payload?.stats?.teams, anyE?.teams, summary?.entities]
      : [summary?.rankings, summary?.players, summary?.perPlayer, anyE?.payload?.stats?.players, anyE?.payload?.summary?.players, anyE?.players];
    const sourceRows: any[] = pools.find((pool) => Array.isArray(pool) && pool.length) || [];
    const rows: any[] = (participantMode === "teams" ? sourceRows : uniqueHistoryParticipants(e, sourceRows))
      .slice().sort((a: any, b: any) => Number(a?.rank || 99) - Number(b?.rank || 99));
    const playerRows: any[] = historyUniqueIdentityRows(e, ([summary?.players, summary?.perPlayer, anyE?.payload?.stats?.players, anyE?.players].find((pool) => Array.isArray(pool) && pool.length) || []));
    const global: any = summary?.matchStats || anyE?.payload?.stats?.global || {};
    const variant = String(summary?.variant || cfg?.variant || "classic").toLowerCase();
    const expressAttempts = String(summary?.expressAttempts || cfg?.expressAttempts || "one") === "up_to_3" ? "up_to_3" : "one";
    const missEndsTurn = Boolean(summary?.missEndsTurn ?? cfg?.missEndsTurn);
    const variantLabel = variant === "express"
      ? `EXPRESS ${String(summary?.expressTarget || cfg?.expressTarget || "simple").toUpperCase()} · ${expressAttempts === "up_to_3" ? "3 essais" : "1 essai"}${missEndsTurn ? " · MISS=TOUR" : ""}`
      : `${String(cfg?.volleyMode || "free") === "strict3" ? "3 fléchettes" : "1–3 fléchettes"} · total de volée`;
    const durationMs = Number(summary?.durationMs || global?.durationMs || 0);
    const durationText = durationMs > 0 ? `${Math.max(1, Math.round(durationMs / 60000))} min` : null;
    const totalVisitsForCard = Number(global?.visits || rows.reduce((n: number,r: any)=>n+Number(r?.visits||0),0));
    const totalSuccessForCard = Number(global?.successfulVisits || rows.reduce((n: number,r: any)=>n+Number(r?.successfulVisits||0),0));
    const hitRate = Number(global?.hitRate || (totalVisitsForCard ? totalSuccessForCard / totalVisitsForCard : 0));
    return (
      <div style={{ display: "grid", gap: 7, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
          {[participantMode === "teams" ? "ÉQUIPES" : "JOUEURS", variantLabel, `${Number(cfg?.cardsPerPlayer || 1)} CARTON${Number(cfg?.cardsPerPlayer || 1) > 1 ? "S" : ""}`, `${Number(cfg?.cellsPerCard || 10)} CASES`].map((label) => <span key={label} style={{ borderRadius: 999, padding: "3px 7px", border: `1px solid ${theme.primary}44`, background: `${theme.primary}12`, color: theme.primary, fontSize: 8.2, fontWeight: 1000, whiteSpace: "nowrap" }}>{label}</span>)}
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          {rows.slice(0, 4).map((row: any, index: number) => {
            const rank = Number(row?.rank || index + 1);
            const name = historyScoreName(e, row) || getName(row) || `${participantMode === "teams" ? "Équipe" : "Joueur"} ${index + 1}`;
            const prog = Number(row?.bestCardProgress ?? row?.teamBestCardProgress ?? row?.score ?? 0);
            const total = Number(row?.cellsPerCard ?? cfg?.cellsPerCard ?? 10);
            const visits = Number(row?.visits || 0);
            const successful = Number(row?.successfulVisits || 0);
            const pct = visits ? Math.round((successful / visits) * 100) : Math.round(Number(row?.hitRate || 0) * 100);
            const members = participantMode === "teams" ? playerRows.filter((p: any) => String(p?.teamId || "") === String(row?.id || row?.entityId || "")) : [];
            return <div key={`${name}-${index}`} style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1fr) auto", gap: 6, alignItems: "center", borderRadius: 10, padding: "5px 7px", background: rank === 1 ? `${theme.primary}10` : "rgba(255,255,255,.025)", border: `1px solid ${rank === 1 ? theme.primary + "44" : "rgba(255,255,255,.055)"}` }}>
              <div style={{ color: historyRankColor(rank), fontWeight: 1000, textAlign: "center" }}>#{rank}</div>
              <div style={{ minWidth: 0 }}><div style={{ color: "rgba(255,255,255,.94)", fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}{rank === 1 ? " 🏆" : ""}</div><div style={{ marginTop: 1, color: "rgba(255,255,255,.55)", fontSize: 8.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{Number(row?.cellsRevealed || 0)} cases · {successful}/{visits} tours ({pct}%) · {Number(row?.multiHits || 0)} multi · série {Number(row?.bestStreak || 0)}{members.length ? ` · ${members.map((p: any) => `${getName(p) || "J"} ${Number(p?.cellsRevealed || 0)}`).join(" / ")}` : ""}</div></div>
              <div style={{ textAlign: "right" }}><div style={{ color: theme.primary, fontWeight: 1000, fontSize: 15, textShadow: `0 0 9px ${theme.primary}55` }}>{prog}/{total}</div><div style={{ color: "rgba(255,255,255,.42)", fontSize: 7 }}>carton</div></div>
            </div>;
          })}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 4 }}>
          {[["TOURS", totalVisitsForCard, "#42d6ff"], ["DARTS", Number(global?.dartsThrown || rows.reduce((n: number,r: any)=>n+Number(r?.dartsThrown||0),0)), "#42d6ff"], ["HIT", `${Math.round(hitRate * 100 || 0)}%`, "#70efbd"], ["MULTI", Number(global?.multiHits || rows.reduce((n: number,r: any)=>n+Number(r?.multiHits||0),0)), "#ff63b8"]].map(([label,value,color]: any)=><div key={label} style={{ textAlign: "center", borderRadius: 8, padding: "4px 3px", background: `${color}0b`, border: `1px solid ${color}22` }}><div style={{ color: "rgba(255,255,255,.42)", fontSize: 6.8, fontWeight: 900 }}>{label}</div><div style={{ color, fontSize: 10, fontWeight: 1000, marginTop: 1 }}>{value}</div></div>)}
        </div>
        {variant === "express" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4 }}>
          {[["CIBLE", `${Math.round(Number(global?.expressTargetHitRate || 0) * 100)}%`, "#70efbd"], ["ESSAIS/T", Number(global?.expressAverageAttempts || 0).toFixed(2), "#42d6ff"], ["MAUV. ZONE", Number(global?.expressWrongRingDarts || 0), "#ff718a"], ["MISS→TOUR", Number(global?.expressMissPassTurns || 0), "#ff718a"], ["3 ESSAIS KO", Number(global?.expressAttemptsExhausted || 0), "#ff9b52"]].map(([label,value,color]: any)=><div key={label} style={{ textAlign: "center", borderRadius: 8, padding: "4px 3px", background: `${color}0b`, border: `1px solid ${color}22` }}><div style={{ color: "rgba(255,255,255,.42)", fontSize: 5.9, fontWeight: 900, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{label}</div><div style={{ color, fontSize: 9.2, fontWeight: 1000, marginTop: 1 }}>{value}</div></div>)}
        </div> : null}
        {(() => {
          const hit0 = Number(global?.hit0 ?? global?.emptyVisits ?? 0);
          const hit1 = Number(global?.hit1 ?? Math.max(0, Number(global?.successfulVisits || 0) - Number(global?.multiHits || 0)));
          const hit2 = Number(global?.hit2 || 0);
          const hit3 = Number(global?.hit3plus || 0);
          const hTotal = Math.max(1, hit0 + hit1 + hit2 + hit3);
          const dartsTotal = Math.max(1, Number(global?.dartsThrown || 0));
          const avgCells = Number(global?.avgCellsPerVisit || (totalVisitsForCard ? Number(global?.cellsRevealed || 0) / totalVisitsForCard : 0));
          const avgVolley = Number(global?.averageVolley || 0);
          const bestSeries = Number(global?.bestStreak || Math.max(0,...rows.map((r:any)=>Number(r?.bestStreak||0))));
          const maxHit = Number(global?.maxCellsInVisit || Math.max(0,...rows.map((r:any)=>Number(r?.maxCellsInVisit||0))));
          const misses = Number(global?.dartMisses || 0);
          return <>
            <div style={{ borderRadius: 999, height: 7, overflow: "hidden", display: "flex", background: "rgba(255,255,255,.05)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.3)" }} title="Répartition des découvertes par tour">
              <span style={{ width: `${(hit1/hTotal)*100}%`, background: "#70efbd" }} /><span style={{ width: `${(hit2/hTotal)*100}%`, background: "#ff63b8" }} /><span style={{ width: `${(hit3/hTotal)*100}%`, background: "#f6c256" }} /><span style={{ width: `${(hit0/hTotal)*100}%`, background: "#ff718a" }} />
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(6,minmax(0,1fr))", gap:3 }}>
              {[["CASE/T",avgCells.toFixed(2),"#70efbd"],["AVG",avgVolley.toFixed(1),"#42d6ff"],["BEST HIT",maxHit,"#ff63b8"],["SÉRIE",bestSeries,"#70efbd"],["MISS",`${Math.round((misses/dartsTotal)*100)}%`,"#ff718a"],["CARTONS",Number(global?.cardsCompleted||0),"#f6c256"]].map(([l,v,c]:any)=><div key={l} style={{textAlign:"center",padding:"4px 2px",borderRadius:7,background:`${c}09`,border:`1px solid ${c}1d`}}><div style={{color:"rgba(255,255,255,.38)",fontSize:5.8,fontWeight:900,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l}</div><div style={{color:c,fontSize:8.5,fontWeight:1000,marginTop:1}}>{v}</div></div>)}
            </div>
          </>;
        })()}
        <div style={{ color: "rgba(255,255,255,.50)", fontSize: 8.5, fontWeight: 850 }}>{summary?.winnerName ? `Vainqueur : ${String(summary.winnerName)}` : "Partie terminée"}{durationText ? ` · ${durationText}` : ""} · meilleure volée {Number(global?.maxVolley || Math.max(0,...rows.map((r:any)=>Number(r?.maxVolley||0))))} · record hit {Number(global?.maxCellsInVisit || Math.max(0,...rows.map((r:any)=>Number(r?.maxCellsInVisit||0))))} case(s)</div>
      </div>
    );
  }

  if (normalizeToken(baseMode(e)) === "capital" || inferGameFilterKey(e, "darts") === "capital") {
    return <CapitalHistoryScoreBlock e={e} theme={theme} />;
  }

  if (normalizeToken(baseMode(e)) === "baseball" || inferGameFilterKey(e, "darts") === "baseball") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const standings = historyUniqueIdentityRows(e, Array.isArray(summary?.standings)
      ? summary.standings
      : Array.isArray(summary?.rankings)
      ? summary.rankings
      : []);
    if (standings.length) {
      return (
        <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            {standings.slice(0, 4).map((row: any, index: number) => (
              <React.Fragment key={String(row?.id || row?.name || index)}>
                {index ? <span style={{ color: "rgba(255,255,255,.36)" }}>•</span> : null}
                <span style={{ color: historyRankColor(Number(row?.rank || index + 1)), fontWeight: 1000 }}>
                  {Number(row?.rank || index + 1)}.
                </span>
                <span style={{ color: "rgba(255,255,255,.94)", fontWeight: 900 }}>{String(row?.name || `Joueur ${index + 1}`)}</span>
                <span style={{ color: theme.primary, fontWeight: 1000, textShadow: `0 0 9px ${theme.primary}55` }}>
                  {Number(row?.total ?? row?.runs ?? row?.score ?? 0)} R
                </span>
              </React.Fragment>
            ))}
          </div>
          <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850 }}>
            {Number(summary?.innings || anyE?.payload?.state?.inning || 9)} manches
            {Number(summary?.extraInningsPlayed || 0) > 0 ? ` • ${Number(summary.extraInningsPlayed)} extra` : ""}
            {summary?.tied ? " • Égalité" : summary?.winnerName ? ` • ${summary.winnerName} 🏆` : ""}
          </div>
        </div>
      );
    }
  }

  if (normalizeToken(baseMode(e)) === "scram" || inferGameFilterKey(e, "darts") === "scram") {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const scoreA = Number(summary?.scoreA ?? anyE?.payload?.state?.scores?.A ?? 0) || 0;
    const scoreB = Number(summary?.scoreB ?? anyE?.payload?.state?.scores?.B ?? 0) || 0;
    const winnerTeam = String(summary?.winnerTeam || anyE?.winnerTeam || anyE?.payload?.winnerTeam || "").toUpperCase();
    const richPool = Array.isArray(anyE?.payload?.stats?.players) && anyE.payload.stats.players.length
      ? anyE.payload.stats.players
      : Array.isArray(anyE?.payload?.players) && anyE.payload.players.length
      ? anyE.payload.players
      : Array.isArray(summary?.players) && summary.players.length
      ? summary.players
      : getAllEntryPlayers(e);
    const allPlayers = historyUniqueIdentityRows(e, richPool);
    const participantMode = String(summary?.participantMode || anyE?.payload?.stats?.global?.participantMode || anyE?.payload?.config?.participantMode || "players");
    const isSolo = participantMode !== "teams" && allPlayers.length === 2;
    const teams = Array.isArray(summary?.teams) ? summary.teams : Array.isArray(anyE?.payload?.teams) ? anyE.payload.teams : [];
    const teamName = (team: "A" | "B") => {
      const meta = teams.find((row: any) => String(row?.id || row?.side || "").toUpperCase() === team);
      if (meta?.name) return String(meta.name);
      const member = allPlayers.find((p: any, index: number) => String(p?.team || (Number(p?.teamIndex) === 0 ? "A" : Number(p?.teamIndex) === 1 ? "B" : index % 2 === 0 ? "A" : "B")).toUpperCase() === team);
      return isSolo ? (historyScoreName(e, member) || getName(member) || `Joueur ${team}`) : `Équipe ${team}`;
    };
    const members = (team: "A" | "B") => allPlayers
      .filter((p: any, index: number) => String(p?.team || (Number(p?.teamIndex) === 0 ? "A" : Number(p?.teamIndex) === 1 ? "B" : index % 2 === 0 ? "A" : "B")).toUpperCase() === team)
      .map((p: any) => historyScoreName(e, p) || getName(p))
      .filter(Boolean);
    const total = (key: string, ...fallbacks: string[]) => allPlayers.reduce((sum: number, p: any) => {
      const keys = [key, ...fallbacks];
      for (const k of keys) {
        const value = Number(p?.[k]);
        if (Number.isFinite(value)) return sum + value;
      }
      return sum;
    }, 0);
    const best = (key: string, ...fallbacks: string[]) => allPlayers.reduce((value: number, p: any) => {
      for (const k of [key, ...fallbacks]) {
        const n = Number(p?.[k]);
        if (Number.isFinite(n)) return Math.max(value, n);
      }
      return value;
    }, 0);
    const colorA = "#ff4ad1";
    const colorB = "#ffd76a";
    const darts = Number(summary?.darts || 0) || total("dartsThrown", "darts");
    const marks = Number(summary?.marks || 0) || total("marks", "totalMarks", "marksTotal");
    const closes = Number(summary?.closes || 0) || total("closed", "closes", "closedNumbers");
    const bestScore = Number(summary?.bestScoringVisit || 0) || best("bestScoringVisit", "bestVisit");
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
          <span style={{ color: colorA, fontWeight: 1000 }}>{teamName("A")}{winnerTeam === "A" ? " 🏆" : ""}</span>
          <span style={{ color: theme.primary, fontWeight: 1100, textShadow: `0 0 9px ${theme.primary}55` }}>{scoreA} — {scoreB}</span>
          <span style={{ color: colorB, fontWeight: 1000 }}>{teamName("B")}{winnerTeam === "B" ? " 🏆" : ""}</span>
        </div>
        {!isSolo ? <div style={{ color: "rgba(255,255,255,.62)", fontSize: 10, fontWeight: 850, lineHeight: 1.25 }}>
          {members("A").join(" + ") || teamName("A")} • {members("B").join(" + ") || teamName("B")}
        </div> : null}
        <div style={{ color: "rgba(255,255,255,.68)", fontSize: 10, fontWeight: 850, lineHeight: 1.25 }}>
          {darts} darts • {marks} marks • {closes} fermetures • best score {bestScore}
        </div>
        <div style={{ color: "rgba(255,255,255,.58)", fontSize: 9.5, fontWeight: 800, lineHeight: 1.25 }}>
          {allPlayers.slice(0, 4).map((p: any) => `${historyScoreName(e, p) || getName(p)} : ${Number(p?.points || p?.score || 0)} pts • MPR ${Number(p?.mpr || 0).toFixed(2)} • ${Number(p?.hitRate || 0).toFixed(0)}% hit`).join("  |  ")}
        </div>
      </div>
    );
  }

  const premiumMode = normalizeToken(baseMode(e));
  if (["castle", "gotcha", "hare_hounds", "harehounds"].includes(premiumMode)) {
    const anyE: any = e as any;
    const summary: any = anyE?.summary || anyE?.payload?.summary || {};
    const perPlayerSource: any = summary?.perPlayer || anyE?.payload?.stats?.players || anyE?.payload?.stateSnapshot?.statsByPlayer || anyE?.resume?.state?.statsByPlayer || {};
    const rows: any[] = Array.isArray(perPlayerSource)
      ? perPlayerSource
      : Object.entries(perPlayerSource || {}).map(([id, value]: any) => ({ id, ...(value || {}) }));
    const players = getAllEntryPlayers(e);
    const playerName = (row: any, index: number) => {
      const id = String(row?.id || row?.playerId || row?.profileId || "");
      const hit = players.find((p: any) => String(p?.id || p?.playerId || p?.profileId || "") === id);
      return historyScoreName(e, hit || row) || getName(hit || row) || `Joueur ${index + 1}`;
    };
    const winnerId = String(anyE?.winnerId || summary?.winnerId || anyE?.payload?.winnerId || anyE?.resume?.state?.winnerId || "");
    const n = (value: any) => Number(value || 0) || 0;
    const pct = (row: any) => {
      const explicit = Number(row?.accuracy);
      if (Number.isFinite(explicit)) return Math.max(0, Math.min(100, explicit));
      const darts = n(row?.darts);
      if (!darts) return 0;
      const hits = premiumMode === "castle" ? n(row?.usefulHits) : premiumMode === "gotcha" ? Math.max(0, darts - n(row?.misses)) : n(row?.validHits);
      return (hits / darts) * 100;
    };
    const displayRows = rows.length ? rows : players.map((p: any) => ({ id: p?.id || p?.playerId || p?.profileId }));
    const modeAccent = premiumMode === "castle" ? "#f6b84d" : premiumMode === "gotcha" ? "#ff5b57" : "#61d9ff";
    const metricLine = (row: any) => {
      if (premiumMode === "castle") return `${n(row?.builds)} build • ${n(row?.damage)} dégâts • ${n(row?.usefulHits)} touches • ${pct(row).toFixed(0)}%`;
      if (premiumMode === "gotcha") return `${n(row?.gotchas)} GOTCHA • ${n(row?.victims)} victimes • ${n(row?.busts)} bust • best ${n(row?.bestVisit)}`;
      return `${n(row?.steps)} étapes • ${n(row?.catches)} captures • ${n(row?.escapes)} fuites • ${pct(row).toFixed(0)}%`;
    };
    return (
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          {displayRows.slice(0, 4).map((row: any, index: number) => {
            const id = String(row?.id || row?.playerId || row?.profileId || "");
            const wins = n(row?.wins ?? row?.legsWon ?? summary?.legWins?.[id]);
            const isWinner = !!winnerId && id === winnerId;
            return <React.Fragment key={id || index}>{index ? <span style={{ color: "rgba(255,255,255,.34)" }}>•</span> : null}<span style={{ color: isWinner ? modeAccent : "rgba(255,255,255,.93)", fontWeight: 950 }}>{playerName(row, index)}{isWinner ? " 🏆" : ""}</span><span style={{ color: modeAccent, fontWeight: 1000 }}>{wins} M</span></React.Fragment>;
          })}
        </div>
        <div style={{ color: "rgba(255,255,255,.64)", fontSize: 9.5, fontWeight: 850, lineHeight: 1.35 }}>
          {displayRows.slice(0, 4).map((row: any, index: number) => `${playerName(row, index)} : ${metricLine(row)}`).join("  |  ")}
        </div>
        {statusOf(e) === "in_progress" ? <div style={{ color: modeAccent, fontSize: 8.5, fontWeight: 1000, letterSpacing: .45 }}>▶ PARTIE À REPRENDRE</div> : null}
      </div>
    );
  }

  const teamRows = isX01Entry(e) ? historyTeamRowsForX01(e) : [];
  if (teamRows.length >= 2) {
    const scoreStyle = { color: theme.primary, fontWeight: 950, textShadow: `0 0 9px ${theme.primary}55` };
    return (
      <div style={{ display: "grid", gap: 6 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {teamRows.map((t: any, idx: number) => {
            const logo = historyTeamLogo(t);
            const color = t.color || (t.winner ? "#7fe2a9" : theme.primary);
            return (
              <span key={t.id || t.name || idx} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 950, color }}>
                <span style={{ width: 20, height: 20, borderRadius: "50%", overflow: "hidden", border: `1px solid ${color}`, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,.08)" }}>
                  {logo ? <img src={logo} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 8 }}>{String(t.name || "T").slice(0,2).toUpperCase()}</span>}
                </span>
                <span>{t.name || `Équipe ${idx + 1}`}</span>
                <span style={scoreStyle}>{t.score}</span>
                {idx < teamRows.length - 1 ? <span style={{ color: "rgba(255,255,255,.45)" }}>—</span> : null}
              </span>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 11, opacity: .95 }}>
          {teamRows.flatMap((t: any, ti: number) => t.members.map((m: any, mi: number) => (
            <span key={`${t.id || ti}-${m.id || mi}`} style={{ color: t.color || "rgba(255,255,255,.92)", fontWeight: 850 }}>
              {m.name} <span style={scoreStyle}>+{Math.round(Number(m.points) || 0)}</span>
            </span>
          )))}
        </div>
      </div>
    );
  }
  if (!isX01Entry(e)) {
    // Cricket light headers may contain player identity rows with no per-row score.
    // genericHistoryRankScorePlayers() turns those missing values into 0, which
    // masked the valid "Chevroute 96 • Ninja 199" scoreLine stored in the header.
    if (baseMode(e).includes("cricket")) {
      const cricketScore = summarizeScore(e);
      if (cricketScore) return <>{cricketScore}</>;
    }
    const ranked = genericHistoryRankScorePlayers(e);
    if (ranked.length > 1) return renderRankScoreLine(ranked, theme, (p: any) => p.main || "0");
    const s = summarizeScore(e);
    return s ? <>{s}</> : null;
  }
  const players: any[] = x01HistoryScorePlayers(e);
  if (!players.length) {
    const s = summarizeScore(e);
    return s ? <>{s}</> : null;
  }
  const isMulti = players.length > 2 || String(modeLabel(e) || "").toLowerCase().includes("multi");
  const scoreStyle = { color: theme.primary, fontWeight: 950, textShadow: `0 0 9px ${theme.primary}55` };
  if (!isMulti && players.length >= 2) {
    const a = players[0];
    const b = players[1];
    return (
      <span>
        <span style={{ color: "rgba(255,255,255,.92)", fontWeight: 850 }}>{a.name}</span>{" "}
        <span style={scoreStyle}>({a.sub || "0"}) {a.main || "0"} - {b.main || "0"} ({b.sub || "0"})</span>{" "}
        <span style={{ color: "rgba(255,255,255,.92)", fontWeight: 850 }}>{b.name}</span>
      </span>
    );
  }
  return renderRankScoreLine(players, theme, (p: any) => p.remaining ?? p.main ?? "0");
}

function deriveHistoryWinnerName(e: SavedEntry): string {
  // Une performance SOLO n'est ni une victoire ni une défaite : pas de trophée/vainqueur.
  if (isChallengeHistoryEntry(e) && challengeHistoryMatchMode(e) === "solo") return "";
  if (isDartsFirefighterHistoryEntry(e)) {
    const d = dartsFirefighterHistoryData(e);
    return d.won ? "BRIGADE D’INTERVENTION" : "INCENDIE";
  }
  if (isTerritoriesHistoryEntry(e)) {
    const winner = territoriesHistoryOwnerRows(e).find((row) => row.winner) || territoriesHistoryOwnerRows(e)[0];
    return winner?.name || "";
  }
  if (isBabyFootEntry(e)) {
    const d = babyFootHistoryData(e);
    if (d.winnerTeam === "A") return d.teamA;
    if (d.winnerTeam === "B") return d.teamB;
    if (d.scoreA > d.scoreB) return d.teamA;
    if (d.scoreB > d.scoreA) return d.teamB;
    return "Match nul";
  }
  const anyE: any = e;
  const data: any = anyE.summary || anyE.payload?.summary || anyE.resume?.summary || {};
  const result = data.result || {};
  const teamWinner = historyTeamRowsForX01(e).find((t: any) => t.winner);
  if (teamWinner?.name) return cleanName(teamWinner.name) || String(teamWinner.name);
  const direct = cleanName(anyE.teamWinnerName || data.teamWinnerName || result.teamWinnerName || anyE.payload?.summary?.teamWinnerName || anyE.winnerName || data.winnerName || result.winnerName || anyE.payload?.summary?.winnerName);
  if (direct) return direct;

  const winnerId =
    anyE.winnerId ||
    data.winnerId ||
    result.winnerId ||
    data.winner?.id ||
    result.winner?.id ||
    anyE.payload?.summary?.winnerId ||
    anyE.payload?.winnerId ||
    anyE.payload?.resume?.state?.lastWinnerId ||
    anyE.payload?.resume?.state?.lastLegWinnerId ||
    null;
  if (winnerId) {
    const nm = historyPlayerNameById(e, winnerId);
    if (nm) return nm;
  }

  const rows = historyRankingRows(e);
  const hit = rows.find((r: any) => r?.win === true || r?.winner === true || Number(r?.rank ?? r?.finalRank ?? r?.placement ?? r?.place ?? r?.position) === 1);
  if (hit) return historyScoreName(e, hit);
  return "";
}


function isOceanControlEntry(e: any): boolean {
  const blob = [e?.kind, e?.mode, e?.game?.mode, e?.summary?.kind, e?.summary?.mode, e?.payload?.kind, e?.payload?.mode]
    .map((v) => String(v || "").toLowerCase()).join("|");
  return blob.includes("ocean_control") || blob.includes("oceancontrol") || blob.includes("ocean control");
}

function isFootballEntry(e: any): boolean {
  const blob = [e?.kind, e?.mode, e?.game?.mode, e?.summary?.kind, e?.summary?.mode, e?.payload?.kind, e?.payload?.mode, e?.payload?.originalMode]
    .map((v) => String(v || "").toLowerCase()).join("|");
  return (blob.includes("football") || blob.includes("football_darts")) && !blob.includes("babyfoot") && !blob.includes("baby-foot");
}

function isCargoEntry(e: any): boolean {
  const blob = [e?.kind, e?.mode, e?.game?.mode, e?.summary?.kind, e?.summary?.mode, e?.payload?.kind, e?.payload?.mode]
    .map((v) => String(v || "").toLowerCase()).join("|");
  return blob.includes("cargo");
}
type CargoParticipantFilter = "all" | "solo" | "multi" | "teams";
function cargoParticipantKind(e: any): Exclude<CargoParticipantFilter, "all"> {
  const config = e?.summary?.config || e?.payload?.config || e?.resume?.config || {};
  const participantMode = String(e?.summary?.participantMode || config?.participantMode || "").toLowerCase();
  if (participantMode === "teams") return "teams";
  const rows = e?.summary?.perPlayer || e?.summary?.players || e?.payload?.stats?.players || e?.players || [];
  const count = Array.isArray(rows) ? rows.length : Number(e?.summary?.playerCount || e?.payload?.stats?.match?.playersCount || 0);
  return count > 1 ? "multi" : "solo";
}
function summarizeScore(e: SavedEntry): string {
  const explicitScoreLine = cleanName((e as any)?.summary?.scoreLine || (e as any)?.scoreLine || "");
  if (explicitScoreLine) return explicitScoreLine;

  if (isX01Entry(e)) {
    const x01Score = summarizeX01SetsLegsScore(e);
    if (x01Score) return x01Score;
  }

  const data: any = e.summary || {};
  const result = data.result || {};

  const rankings = data.rankings || result.rankings || result.players || data.players || result.standings;

  if (Array.isArray(rankings)) {
    const parts = historyUniqueIdentityRows(e, rankings)
      .map((r: any) => {
        const name = cleanName(r.name || r.playerName || r.label) || historyPlayerNameById(e, r.id || r.playerId || r.profileId || r.pid) || undefined;
        const score =
          cleanScore(r.score ?? r.legsWon ?? r.legs ?? r.setsWon ?? r.sets ?? r.points ?? r.total) ||
          (typeof r.avg3 === "number" ? r.avg3.toFixed(1) : undefined);

        if (!name && !score) return null;
        if (name && score) return `${name}: ${score}`;
        return name || score || null;
      })
      .filter(Boolean) as string[];

    if (parts.length) return parts.join(" • ");
  }

  const detailed = data.detailedByPlayer || data.byPlayer;
  if (detailed && typeof detailed === "object") {
    const parts = Object.entries(detailed)
      .map(([rawName, val]: [string, any]) => {
        const name = cleanName(rawName) || historyPlayerNameById(e, rawName);
        const legs = cleanScore(val.legsWon ?? val.legs);
        const avg = typeof val.avg3 === "number" ? val.avg3.toFixed(1) : undefined;

        if (!name && !legs && !avg) return null;

        const sub = [];
        if (legs) sub.push(`${legs}L`);
        if (avg) sub.push(avg);

        if (name && sub.length) return `${name}: ${sub.join(" • ")}`;
        if (name) return name;
        if (sub.length) return sub.join(" • ");
        return null;
      })
      .filter(Boolean) as string[];

    if (parts.length) return parts.join(" • ");
  }

  return "";
}

/* ---------- StartScore basé sur game / summary / decoded ---------- */

function getStartScore(e: SavedEntry): number {
  const anyE: any = e;

  const direct =
    e.game?.startScore ??
    anyE.summary?.game?.startScore ??
    anyE.decoded?.config?.startScore ??
    anyE.decoded?.game?.startScore ??
    anyE.decoded?.x01?.config?.startScore ??
    anyE.decoded?.x01?.startScore ??
    anyE.decoded?.x01?.start ??
    anyE.decoded?.x01?.start;

  if (typeof direct === "number" && [301, 501, 701, 901, 1001].includes(direct)) return direct;
  return 501;
}

/* ---------- History API avec décodage payload ---------- */

async function pushHistoryDeletionToNas(scope: IncrementalJournalScope, ids?: string[]) {
  try {
    const { pushNasHistoryDeletion } = await import("../lib/manualNasSync");
    if (!isIncrementalJournalScopeCurrent(scope)) return false;
    return (await pushNasHistoryDeletion(ids, scope)).ok === true;
  } catch (error) {
    console.warn("[HistoryPage] nettoyage historique NAS impossible", error);
    return false;
  }
}

const HISTORY_LINKED_PROJECTION_CACHE_KEY = "dc_linked_profile_projection_v1";
const HISTORY_LINKED_PROJECTION_TTL_MS = 2 * 60 * 1000;
let __historyLinkedProjectionInFlight: Promise<any> | null = null;
let __historyLinkedProjectionLastKick = 0;

function mergeHistoryRowsFast(rowsLocal: SavedEntry[], linkedRows: SavedEntry[] = []): SavedEntry[] {
  if (!linkedRows.length) return rowsLocal;
  const byId = new Map<string, SavedEntry>();
  for (const row of [...rowsLocal, ...linkedRows]) {
    const key = String((row as any)?.id || (row as any)?.matchId || (row as any)?.resumeId || "");
    if (!key) continue;
    const prev = byId.get(key);
    if (!prev) byId.set(key, row);
    else {
      const score = (x: any) => (x?.payload ? 4 : 0) + (x?.summary ? 2 : 0) + (Array.isArray(x?.players) ? x.players.length : 0);
      const rowAt = Number((row as any)?.updatedAt || (row as any)?.finishedAt || (row as any)?.createdAt || 0);
      const prevAt = Number((prev as any)?.updatedAt || (prev as any)?.finishedAt || (prev as any)?.createdAt || 0);
      if (rowAt > prevAt || (rowAt === prevAt && score(row) >= score(prev))) byId.set(key, row);
    }
  }
  return Array.from(byId.values());
}

function isConstrainedHistoryDevice(): boolean {
  try {
    const nav: any = navigator;
    return Boolean(
      /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") ||
      (Number(nav?.deviceMemory || 8) > 0 && Number(nav?.deviceMemory || 8) <= 4) ||
      (Number(nav?.hardwareConcurrency || 8) > 0 && Number(nav?.hardwareConcurrency || 8) <= 4)
    );
  } catch {
    return false;
  }
}

async function yieldHistoryCardWork(): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      if (isConstrainedHistoryDevice() && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
        return;
      }
    } catch {}
    window.setTimeout(resolve, 0);
  });
}

async function hydrateHistoryRowsInBatches(
  rows: SavedEntry[],
  shouldHydrate: (row: SavedEntry, index: number) => boolean,
  hydrateOne: (row: SavedEntry) => Promise<SavedEntry>,
  isCurrent: () => boolean = () => true,
): Promise<SavedEntry[]> {
  const out = [...rows];
  const constrained = isConstrainedHistoryDevice();

  // P0 FLUIDITÉ : l'écran affiche 18 cartes au départ. Hydrater 81 payloads
  // complets en arrière-plan n'apporte rien au premier rendu et surcharge le
  // WebView avec un gros historique. On ne travaille que sur la zone proche de
  // l'écran ; l'ouverture/reprise d'une partie hydrate toujours son détail à la demande.
  const maxHydratedRows = constrained ? 24 : 48;
  const batchSize = constrained ? 2 : 8;
  const targets = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row, index }) => index < maxHydratedRows && shouldHydrate(row, index));

  for (let offset = 0; offset < targets.length; offset += batchSize) {
    if (!isCurrent()) return out;
    const batch = targets.slice(offset, offset + batchSize);
    const hydrated = await Promise.all(batch.map(({ row }) => hydrateOne(row)));
    hydrated.forEach((row, index) => {
      out[batch[index].index] = row;
    });
    if (offset + batchSize < targets.length) {
      await yieldHistoryCardWork();
    }
  }

  return out;
}

async function hydrateBabyFootHistoryRows(rows: SavedEntry[], isCurrent: () => boolean = () => true): Promise<SavedEntry[]> {
  return hydrateHistoryRowsInBatches(
    rows,
    (row) => isBabyFootEntry(row),
    async (row) => {
      const id = String((row as any)?.id || (row as any)?.matchId || "").trim();
      if (!id) return row;
      try {
        const full: any = await History.get(id);
        if (!full) return row;
        const rowPayload = (row as any)?.payload && typeof (row as any).payload === "object" ? (row as any).payload : {};
        const fullPayload = full?.payload && typeof full.payload === "object" ? full.payload : {};
        const payload = { ...rowPayload, ...fullPayload };
        const summary = {
          ...((row as any)?.summary || {}),
          ...(full?.summary || {}),
          ...(payload?.summary || {}),
        };
        payload.summary = summary;
        const players = Array.isArray(payload?.players) && payload.players.length
          ? payload.players
          : Array.isArray(full?.players) && full.players.length
            ? full.players
            : (row as any)?.players;
        return normalizeSavedEntry({ ...(row as any), ...full, payload, summary, players } as SavedEntry);
      } catch {
        return row;
      }
    },
    isCurrent,
  );
}

async function hydrateInProgressKillerRows(rows: SavedEntry[], isCurrent: () => boolean = () => true): Promise<SavedEntry[]> {
  return hydrateHistoryRowsInBatches(
    rows,
    (row) => isKillerEntry(row) && statusOf(row) === "in_progress",
    async (row) => {
      const id = String((row as any)?.id || (row as any)?.matchId || "").trim();
      if (!id) return row;
      try {
        const full: any = await History.get(id);
        if (!full) return row;
        const rowPayload = (row as any)?.payload && typeof (row as any).payload === "object" ? (row as any).payload : {};
        const fullPayload = full?.payload && typeof full.payload === "object" ? full.payload : {};
        const payload = { ...rowPayload, ...fullPayload };
        const summary = {
          ...((row as any)?.summary || {}),
          ...(full?.summary || {}),
          ...(payload?.summary || {}),
        };
        const mergedRecord: any = { ...(row as any), ...full, payload, summary };
        const livePlayers = killerLivePlayerRows(mergedRecord);
        const players = livePlayers.length
          ? livePlayers
          : Array.isArray(payload?.state?.players) && payload.state.players.length
            ? payload.state.players
            : Array.isArray(full?.players) && full.players.length
              ? full.players
              : (row as any)?.players;
        return normalizeSavedEntry({ ...mergedRecord, players } as SavedEntry);
      } catch {
        return row;
      }
    },
    isCurrent,
  );
}

function readCachedLinkedHistoryRows(): SavedEntry[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(HISTORY_LINKED_PROJECTION_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const at = Number(parsed?.at || 0) || 0;
    if (!at || Date.now() - at > HISTORY_LINKED_PROJECTION_TTL_MS) return [];
    return safeArray<SavedEntry>(parsed?.projection?.history)
      .filter(isUsableSavedEntry)
      .map((r) => normalizeSavedEntry(r));
  } catch {
    return [];
  }
}

function kickLinkedProjectionRefresh(localProfiles: any[]) {
  try {
    if (!Array.isArray(localProfiles) || !localProfiles.length) return;
    const now = Date.now();
    if (__historyLinkedProjectionInFlight) return;
    if (now - __historyLinkedProjectionLastKick < 30_000) return;
    __historyLinkedProjectionLastKick = now;
    __historyLinkedProjectionInFlight = loadLinkedProfileProjection(localProfiles)
      .then((projection: any) => {
        const linkedRows = safeArray<SavedEntry>(projection?.history);
        if (linkedRows.length && typeof window !== "undefined") {
          window.dispatchEvent(new Event("dc-history-updated"));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        __historyLinkedProjectionInFlight = null;
      });
  } catch {}
}

function enhanceHistoryRowsLight(rows: SavedEntry[]): SavedEntry[] {
  const enhanced: SavedEntry[] = [];
  for (const row of safeArray<SavedEntry>(rows)) {
    try {
      const r: any = normalizeSavedEntry(row);
      if (!r.summary) r.summary = {};
      if (!r.game) r.game = {};

      if (!r.winnerName) {
        const wid = r.summary?.winnerId || r.summary?.result?.winnerId || r.summary?.winner?.id;
        if (wid) {
          const hit = (r.players || []).find((p: any) => getId(p) === String(wid));
          const nm = hit ? getName(hit) : null;
          if (nm) r.winnerName = nm;
        }
      }

      enhanced.push(normalizeSavedEntry(r as SavedEntry));
    } catch {
      enhanced.push(normalizeSavedEntry(row as SavedEntry));
    }
  }
  return enhanced.filter(isUsableSavedEntry);
}

async function enrichHistoryRowsForCards(rowsInput: SavedEntry[], isCurrent: () => boolean = () => true): Promise<SavedEntry[]> {
  const babyFootRows = await hydrateBabyFootHistoryRows(rowsInput, isCurrent);
  if (!isCurrent()) return rowsInput;
  const rows = await hydrateInProgressKillerRows(babyFootRows, isCurrent);
  if (!isCurrent()) return rowsInput;
  const enhanced: SavedEntry[] = [];
  // Legacy string payloads are synchronous to decode. Keep that compatibility
  // path bounded on phones instead of decoding dozens of old matches at once.
  let payloadDecodeBudget = isConstrainedHistoryDevice() ? 6 : 16;

  for (const row of rows) {
    if (!isCurrent()) return rowsInput;
    try {
      const r: any = normalizeSavedEntry(row);
      if (!r.summary) r.summary = {};
      if (!r.game) r.game = {};

      // Enrichissement secondaire uniquement : la carte légère est déjà affichée.
      const needsPayloadForCard = !r.game?.mode || !r.game?.startScore || Object.keys(r.summary || {}).length === 0;
      if (payloadDecodeBudget > 0 && needsPayloadForCard && typeof r.payload === "string") {
        payloadDecodeBudget -= 1;
        const decoded = await decodePayload(r.payload);
        if (decoded && typeof decoded === "object") {
          r.decoded = decoded;
          const cfg = decoded.config || decoded.game || decoded.x01?.config || decoded.x01;
          if (cfg) {
            const sc = cfg.startScore ?? cfg.start ?? cfg.x01Start ?? cfg.x01StartScore;
            if (typeof sc === "number") r.game.startScore = sc;
            const mode = cfg.mode || cfg.gameMode || "x01";
            if (!r.game.mode) r.game.mode = mode;
          }
          const sum = decoded.summary || decoded.result || decoded.stats || {};
          r.summary = { ...sum, ...r.summary };
        }
      }

      if (!r.winnerName) {
        const wid = r.summary?.winnerId || r.summary?.result?.winnerId || r.summary?.winner?.id;
        if (wid) {
          const hit = (r.players || []).find((p: any) => getId(p) === String(wid));
          const nm = hit ? getName(hit) : null;
          if (nm) r.winnerName = nm;
        }
      }

      enhanced.push(normalizeSavedEntry(r as SavedEntry));
    } catch {
      enhanced.push(normalizeSavedEntry(row as SavedEntry));
    }
  }

  return enhanced.filter(isUsableSavedEntry);
}

const HistoryAPI = {
  async listFast(store: Store): Promise<SavedEntry[]> {
    try {
      const rowsLocal = safeArray<SavedEntry>(await History.list())
        .filter(isUsableSavedEntry)
        .map((r) => normalizeSavedEntry(r));

      const anyStore: any = store as any;
      const localProfiles = [
        ...(Array.isArray(anyStore?.profiles) ? anyStore.profiles : []),
        ...(Array.isArray(anyStore?.localProfiles) ? anyStore.localProfiles : []),
      ];

      // Affichage immédiat : uniquement les en-têtes IndexedDB + projections déjà en cache.
      const cachedLinkedRows = readCachedLinkedHistoryRows();
      const mergedRows = mergeHistoryRowsFast(rowsLocal, cachedLinkedRows);
      kickLinkedProjectionRefresh(localProfiles);
      return enhanceHistoryRowsLight(mergedRows);
    } catch (error) {
      // V123 SINGLE SOURCE: never replace a failed canonical read with store.history.
      // That fallback was a second truth and caused visible 89 -> 60 -> 0 flicker.
      throw error;
    }
  },
  async enrich(rows: SavedEntry[], isCurrent: () => boolean = () => true): Promise<SavedEntry[]> {
    try {
      return await enrichHistoryRowsForCards(rows, isCurrent);
    } catch {
      return enhanceHistoryRowsLight(rows);
    }
  },
  async list(store: Store): Promise<SavedEntry[]> {
    const rows = await this.listFast(store);
    return await this.enrich(rows);
  },
  async remove(id: string) {
    try {
      await History.remove(id);
    } catch {}
  },
  async clear() {
    try {
      await History.clear();
    } catch {}
  },
};

function readInitialHistoryRows(store: Store): SavedEntry[] {
  try {
    const cachedLocal = safeArray<SavedEntry>((History as any)?.readAll?.())
      .filter(isUsableSavedEntry)
      .map((row) => normalizeSavedEntry(row));
    const anyStore: any = store as any;
    const storeRows = safeArray<SavedEntry>(anyStore?.history)
      .filter(isUsableSavedEntry)
      .map((row) => normalizeSavedEntry(row));
    const cachedLinkedRows = readCachedLinkedHistoryRows();
    return enhanceHistoryRowsLight(
      mergeHistoryRowsFast(mergeHistoryRowsFast(cachedLocal, storeRows), cachedLinkedRows),
    );
  } catch {
    return [];
  }
}

/* ---------- Styles ---------- */

function makeStyles(theme: any) {
  const edge = theme.borderSoft ?? "rgba(255,255,255,0.12)";
  const text70 = theme.textSoft ?? "rgba(255,255,255,0.7)";

  return {
    page: {
      minHeight: 0,
      background: theme.bg,
      color: theme.text,
      paddingBottom: 8,
    },

    title: {
      marginTop: 20,
      textAlign: "center",
      fontSize: 28,
      fontWeight: 900,
      textTransform: "uppercase",
      letterSpacing: 3,
      color: theme.primary,
      textShadow: `
        0 0 8px ${theme.primary},
        0 0 18px ${theme.primary},
        0 0 28px ${theme.primary}AA
      `,
    },

    kpiRow: {
      marginTop: 20,
      display: "flex",
      flexWrap: "nowrap",
      gap: "calc(10px * var(--u, 1))",
      padding: "0 calc(10px * var(--u, 1))",
      width: "100%",
      maxWidth: "100%",
      boxSizing: "border-box",
    },

    kpiCard: (active: boolean, borderColor: string) => ({
      flex: 1,
      padding: "calc(10px * var(--u, 1)) calc(6px * var(--u, 1))",
      borderRadius: "calc(14px * var(--u, 1))",
      cursor: "pointer",
      textAlign: "center",
      background: "linear-gradient(180deg,#15171B,#0F0F11)",
      border: `1px solid ${active ? borderColor : "rgba(255,255,255,0.15)"}`,
      boxShadow: active ? `0 0 14px ${borderColor}` : "none",
    }),

    kpiLabel: {
      fontSize: "calc(11px * var(--u, 1))",
      opacity: 0.72,
      letterSpacing: 0.2,
      whiteSpace: "nowrap",
    },
    kpiValue: {
      marginTop: "calc(4px * var(--u, 1))",
      fontSize: "calc(20px * var(--u, 1))",
      fontWeight: 900,
      lineHeight: 1,
    },

    toolbar: {
      marginTop: 12,
      display: "flex",
      gap: 10,
      justifyContent: "center",
      alignItems: "center",
      padding: "0 12px",
      flexWrap: "nowrap",
    },
    toolIconBtn: (danger = false, active = false) => ({
      width: 42,
      height: 42,
      borderRadius: 14,
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      border: `1px solid ${danger ? theme.danger : theme.primary}`,
      background: active ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.45)",
      color: danger ? theme.danger : theme.primary,
      boxShadow: `0 0 12px ${danger ? theme.danger : theme.primary}88`,
      opacity: active ? 0.58 : 1,
      userSelect: "none",
    }),

    filtersRow: {
      marginTop: 16,
      display: "flex",
      gap: 8,
      justifyContent: "center",
      padding: "0 12px",
      flexWrap: "wrap",
    },
    filterBtn: (active: boolean) => ({
      padding: "6px 10px",
      fontSize: 12,
      fontWeight: 800,
      borderRadius: 10,
      border: `1px solid ${active ? theme.primary : edge}`,
      background: active ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)",
      color: active ? theme.primary : theme.text,
      boxShadow: active ? `0 0 10px ${theme.primary}88` : "none",
      cursor: "pointer",
    }),
    filterPopoverWrap: {
      position: "relative",
      display: "inline-flex",
    },
    filterPanel: {
      // IMPORTANT mobile/StackBlitz/Firefox : le popover est en fixed + centré.
      // Il ne dépend plus du bouton parent, donc il ne peut plus partir hors écran à gauche/droite.
      position: "fixed",
      top: "clamp(238px, 29vh, 360px)",
      left: "50%",
      right: "auto",
      transform: "translateX(-50%)",
      zIndex: 9999,
      width: "min(292px, calc(100vw - 24px))",
      maxWidth: "calc(100vw - 24px)",
      boxSizing: "border-box",
      padding: 10,
      borderRadius: 18,
      border: `1px solid ${edge}`,
      background: "linear-gradient(180deg, rgba(16,18,26,0.985), rgba(3,5,12,0.985))",
      boxShadow: `0 18px 40px rgba(0,0,0,.78), 0 0 18px ${theme.primary}44`,
      display: "grid",
      gap: 10,
      backdropFilter: "blur(10px)",
      overflow: "hidden",
    },
    filterTabs: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: 8,
      width: "100%",
    },
    filterTabBtn: (active: boolean) => ({
      minHeight: 44,
      borderRadius: 14,
      border: `1px solid ${active ? theme.primary : edge}`,
      background: active ? `${theme.primary}22` : "rgba(255,255,255,0.055)",
      color: active ? theme.primary : theme.text,
      boxShadow: active ? `0 0 12px ${theme.primary}66` : "none",
      display: "inline-grid",
      placeItems: "center",
      fontSize: 0,
      cursor: "pointer",
    }),
    filterDropdown: {
      width: "100%",
      maxHeight: "min(230px, calc(100vh - 330px))",
      overflowY: "auto",
      display: "grid",
      gap: 7,
      padding: "2px 2px 4px",
      WebkitOverflowScrolling: "touch",
      boxSizing: "border-box",
    },
    filterChip: (active: boolean, tone?: string) => {
      const c = tone || theme.primary;
      return {
        flex: "0 0 auto",
        minHeight: 34,
        padding: "7px 11px",
        borderRadius: 999,
        border: `1px solid ${active ? c : edge}`,
        background: active ? `${c}22` : "rgba(255,255,255,0.055)",
        color: active ? c : theme.text,
        boxShadow: active ? `0 0 10px ${c}66` : "none",
        fontSize: 12,
        fontWeight: 900,
        cursor: "pointer",
        whiteSpace: "nowrap",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        userSelect: "none",
      };
    },
    chipCount: {
      opacity: 0.72,
      fontSize: 10,
      fontWeight: 950,
    },

    list: {
      marginTop: 20,
      padding: "0 12px",
      display: "grid",
      gap: 14,
    },

    card: {
      background: theme.card,
      borderRadius: 18,
      padding: 14,
      position: "relative",
      overflow: "hidden",
      width: "100%",
      maxWidth: "100%",
      boxSizing: "border-box",
      border: `1px solid ${edge}`,
      boxShadow: "0 12px 28px rgba(0,0,0,.4)",
    },
    watermarkLogo: {
      position: "absolute",
      left: -74,
      top: 6,
      width: 220,
      height: 220,
      objectFit: "contain",
      opacity: 0.13,
      filter: "grayscale(1) contrast(1.08) brightness(1.15)",
      transform: "rotate(-8deg)",
      pointerEvents: "none",
    },


    rowBetween: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
    },

    avatars: { display: "flex" },
    avWrap: {
      width: 42,
      height: 42,
      borderRadius: "50%",
      overflow: "hidden",
      background: "rgba(255,255,255,.08)",
      border: "2px solid rgba(0,0,0,.4)",
      marginLeft: -8,
    },
    avImg: { width: "100%", height: "100%", objectFit: "cover" },
    avFallback: {
      width: "100%",
      height: "100%",
      display: "grid",
      placeItems: "center",
      fontWeight: 900,
      color: text70,
    },

    pillRow: {
      marginTop: 12,
      display: "flex",
      gap: 8,
    },
    pill: {
      flex: 1,
      padding: "8px 8px",
      textAlign: "center",
      borderRadius: 999,
      fontWeight: 900,
      cursor: "pointer",
      fontSize: 12,
      border: `1px solid ${edge}`,
      background: "rgba(255,255,255,.06)",
    },
    pillGold: {
      color: theme.primary,
      border: `1px solid ${theme.primary}`,
      background: "rgba(0,0,0,.4)",
    },
    pillDanger: {
      color: "#ffbcbc",
      border: `1px solid ${theme.danger}`,
      background: "rgba(255,0,0,.15)",
    },

    // Actions V3 (plus épuré que 4 gros boutons)
    actionRow: {
      marginTop: 12,
      position: "relative",
      zIndex: 20,
      pointerEvents: "auto",
      display: "flex",
      gap: 8,
      alignItems: "center",
      width: "100%",
      maxWidth: "100%",
      flexWrap: "nowrap",
    },
    primaryAction: {
      flex: "0 0 auto",
      position: "relative",
      zIndex: 21,
      pointerEvents: "auto",
      padding: "8px 8px",
      minWidth: 44,
      maxWidth: 92,
      borderRadius: 12,
      fontWeight: 950,
      fontSize: 11,
      cursor: "pointer",
      border: `1px solid ${theme.primary}`,
      background: "rgba(0,0,0,.45)",
      color: theme.primary,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      boxShadow: `0 0 14px ${theme.primary}55`,
      userSelect: "none",
    },
    iconRow: {
      display: "flex",
      gap: 8,
      alignItems: "center",
      marginLeft: "auto",
      flexWrap: "nowrap",
      justifyContent: "flex-end",
      maxWidth: "100%",
    },
    iconBtn: {
      width: 38,
      position: "relative",
      zIndex: 21,
      pointerEvents: "auto",
      height: 38,
      borderRadius: 12,
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      border: `1px solid ${edge}`,
      background: "rgba(255,255,255,.06)",
      userSelect: "none",
    },
    iconDanger: {
      border: `1px solid ${theme.danger}`,
      background: "rgba(255,0,0,.12)",
      color: theme.danger,
      boxShadow: `0 0 10px ${theme.danger}44`,
    },
  };
}



function ScaledCard({
  children,
  baseStyle,
}: {
  children: any;
  baseStyle: React.CSSProperties;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [u, setU] = React.useState(1);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width ?? 360;
      // u proportionnel à la carte (base = 360px)
      const next = clamp(w / 360, 0.75, 1.05);
      setU((prev) => (Math.abs(prev - next) > 0.01 ? next : prev));
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        ...baseStyle,
        ["--u" as any]: u,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  );
}

function historyCompactKey(entry: SavedEntry): string {
  return String(entry.matchId || entry.id || matchLink(entry) || "");
}

const resolveCompactModeTicker = createHistoryModeTickerResolver(import.meta.glob(
  "../assets/tickers/**/*.{png,webp,jpg,jpeg,svg}", { eager: true, import: "default" }
) as Record<string, string>);

function compactTickerBackground(entry: SavedEntry, lang: string) {
  return resolveCompactModeTicker(entry, inferSportKey(entry), lang, dartsFamilyHistoryKey(entry));
}

function historyCompactSummary(entry: SavedEntry, store: Store, lang: string) {
  const roster = isQuickPartyRecord(entry) ? quickPartyParticipants(entry) : getAllEntryPlayers(entry);
  const count = roster.length || [entry.playersCount, entry.summary?.playersCount, entry.payload?.config?.players?.length, entry.players?.length]
    .map(Number).find(n => Number.isInteger(n) && n > 0) || 0;
  const playedAt = historyPlayedAt(entry);
  const avatars = roster.slice(0, 3).map((player: any, index: number) => {
    const profile = historyMedallionProfile(entry, player, store, quickPartyProfileLinks(entry));
    return { id: profile.id || `${historyCompactKey(entry)}-${index}`, name: profile.name, profile };
  });
  return {
    key: historyCompactKey(entry),
    mode: modeLabel(entry) || "—",
    color: getModeColor(entry),
    players: count,
    date: playedAt > 0 && Number.isFinite(new Date(playedAt).getTime()) ? new Date(playedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "—",
    avatars,
    backgroundUrl: compactTickerBackground(entry, lang),
    achievements: historyIsX01Like(entry) ? mergeAchievementCounts(Object.values(readX01Achievements(entry)?.byPlayer??{})) : {},
  };
}

type HistoryCompactSummary = ReturnType<typeof historyCompactSummary>;

const HistoryCompactRow = React.memo(function HistoryCompactRow({ summary, expanded, onToggle, lang }: {
  summary: HistoryCompactSummary; expanded: boolean; onToggle: (key: string) => void; lang: string;
}) {
  const fr = lang === "fr";
  const playersLabel = summary.players ? `${summary.players} ${fr ? (summary.players === 1 ? "joueur" : "joueurs") : (summary.players === 1 ? "player" : "players")}` : (fr ? "Joueurs : —" : "Players: —");
  const rowStyle: React.CSSProperties = {
    ["--mss-history-mode-color" as any]: summary.color,
  } as React.CSSProperties;
  return (
    <button type="button" className={"mss-history-compact-row"+(Object.keys(summary.achievements).length?" has-x01-achievements":"")} aria-expanded={expanded} title={summary.mode}
      onClick={() => onToggle(summary.key)} style={rowStyle}>
      {summary.backgroundUrl ? <img className="mss-history-compact-ticker" src={summary.backgroundUrl} alt="" aria-hidden="true" decoding="async" /> : null}
      <span className="mss-history-compact-main">
        <span className="mss-history-compact-mode">{summary.mode}</span>
        <span className="mss-history-compact-meta"><span>{playersLabel}</span><span>{summary.date}</span></span>
        {Object.keys(summary.achievements).length>0&&<span style={{color:"#f4c66b",fontSize:9,fontWeight:850,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{X01_ACHIEVEMENTS.filter(d=>summary.achievements[d.id]).map(d=>`${d.id==="nineMiss"?(fr?"9D manqué":"9D missed"):d.title} ×${summary.achievements[d.id]}`).join(" · ")}</span>}
      </span>
      <span className="mss-history-compact-avatars" aria-label={fr ? "Joueurs concernés" : "Players involved"}>
        {summary.avatars.map((avatar, index) => (
          <span key={`${avatar.id}-${index}`} className="mss-history-compact-avatar-wrap" title={avatar.name}>
            <ProfileAvatar profile={avatar.profile} size={18} noFrame showStars={false} fallbackMode="local" loading="lazy" />
          </span>
        ))}
      </span>
      <span className="mss-history-compact-chevron" aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
    </button>
  );
});

/* ---------- Component ---------- */

export default function HistoryPage({
  store,
  go,
  showTopTicker = true,
  sportOverride,
  initialFilter,
  returnSection,
}: {
  store: Store;
  go: (to: string, params?: any) => void;
  showTopTicker?: boolean;
  sportOverride?: SportId;
  initialFilter?: unknown;
  returnSection?: unknown;
}) {
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const { sport: contextSport } = useSport();
  const sport = sportOverride ?? contextSport;
  const bowlingOnly = sport === "bowling";
  const S = useMemo(() => makeStyles(theme), [theme]);

  const [tab, setTab] = useState<"all" | "done" | "running" | "inbox" | "quick" | "competitions">(() => {
    if (bowlingOnly) return initialFilter === "running" || initialFilter === "done" ? initialFilter : "all";
    try { return sessionStorage.getItem("mss:history:open-quick") === "1" ? "quick" : "all"; } catch { return "all"; }
  });
  useEffect(() => {
    try { sessionStorage.removeItem("mss:history:open-quick"); } catch {}
  }, []);
  useEffect(() => { if (bowlingOnly) setTab(initialFilter === "running" || initialFilter === "done" ? initialFilter : "all"); }, [bowlingOnly, initialFilter]);
  const [isNarrow, setIsNarrow] = useState(() => (typeof window !== "undefined" ? window.innerWidth < 360 : false));
  useEffect(() => {
    const onR = () => setIsNarrow(window.innerWidth < 360);
    window.addEventListener("resize", onR);
    return () => window.removeEventListener("resize", onR);
  }, []);

  const [sub, setSub] = useState<RangeKey>("all");
  const [allSports] = useState(false);
  const [gameFilter, setGameFilter] = useState<GameFilterKey>("all");
  const [playerFilter, setPlayerFilter] = useState<PlayerFilterKey>("all");
  const [cargoParticipantFilter, setCargoParticipantFilter] = useState<CargoParticipantFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<"games" | "players">("games");
  const initialHistoryRowsRef = useRef<SavedEntry[] | null>(null);
  if (initialHistoryRowsRef.current === null) initialHistoryRowsRef.current = readInitialHistoryRows(store);
  const [items, setItems] = useState<SavedEntry[]>(() => initialHistoryRowsRef.current || []);
  const [loading, setLoading] = useState(() => (initialHistoryRowsRef.current?.length || 0) === 0);
  const [historyPage, setHistoryPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(4);
  const [filterDay, setFilterDay] = useState(() => startOf("today"));
  const historyListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => setFilterDay(startOf("today"));
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  const [expandedHistoryKey, setExpandedHistoryKey] = useState<string | null>(null);
  const [expandedHistoryEntry, setExpandedHistoryEntry] = useState<SavedEntry | null>(null);
  const [expandedHistoryLoading, setExpandedHistoryLoading] = useState(false);
  const [expandedHistoryVisits, setExpandedHistoryVisits] = useState(false);
  const [expandedHistoryTools, setExpandedHistoryTools] = useState(false);
  const toggleHistoryCard = useCallback((key: string) => {
    setExpandedHistoryEntry(null);
    setExpandedHistoryVisits(false);
    setExpandedHistoryTools(false);
    setExpandedHistoryKey(current => current === key ? null : key);
  }, []);
  const [historyTransferBusy, setHistoryTransferBusy] = useState<null | "export" | "import">(null);

  // FIX HISTORIQUE/FIREFOX:
  // - le store passé par StatsHub peut changer de référence très souvent ; on ne le met pas
  //   dans les dépendances de chargement sinon l'historique recharge en boucle.
  // - un seul chargement actif à la fois, avec token anti-race.
  const storeRef = useRef<Store>(store);
  const loadingRef = useRef(false);
  const loadSeqRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const fileRef = useRef<HTMLInputElement>(null);
  const [inboxLocal, setInboxLocal] = useState<InboxItemLocal[]>([]);
  const [inboxCloud, setInboxCloud] = useState<InboxRowCloud[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const historyReportRequestRef = useRef(0);
  const [historyReportEntry, setHistoryReportEntry] = useState<SavedEntry | null>(null);
  const [historyReport, setHistoryReport] = useState<ChallengeExportReport | null>(null);
  const [historyReportBusy, setHistoryReportBusy] = useState(false);
  const [historyReportError, setHistoryReportError] = useState("");
  const [historyReportInfo, setHistoryReportInfo] = useState("");
  const [historyShareOpen, setHistoryShareOpen] = useState(false);
  const [historyShareError, setHistoryShareError] = useState("");
  const [historyExportPreview, setHistoryExportPreview] = useState<ChallengeExportResult | null>(null);
  const historyFormatRef = useRef<'pdf' | 'png'>('pdf');
  const historyPreparedShareRef = useRef<ChallengePreparedShare | null>(null);
  const historyPreparedReportRef = useRef<ChallengeExportReport | null>(null);
  const [friendShareEntry, setFriendShareEntry] = useState<SavedEntry | null>(null);
  const [friendShareFriends, setFriendShareFriends] = useState<OnlineFriendUser[]>([]);
  const [friendShareParticipantIds, setFriendShareParticipantIds] = useState<string[]>([]);
  const [friendShareLoading, setFriendShareLoading] = useState(false);
  const [friendShareSending, setFriendShareSending] = useState<string | null>(null);
  const [friendShareMessage, setFriendShareMessage] = useState("");
  const [quickLinkEntry, setQuickLinkEntry] = useState<SavedEntry | null>(null);
  const [quickLinks, setQuickLinks] = useState<Record<string, string>>({});
  const [quickLinkBusy, setQuickLinkBusy] = useState(false);
  const [capitalHistoryDetail, setCapitalHistoryDetail] = useState<SavedEntry | null>(null);

  // ============================================================
  // 🔎 DEBUG HISTORYPAGE — voir RAW vs filtré (pour "Aucune partie ici")
  // ============================================================
  useEffect(() => {
    const debugHistory = false;
    if (!debugHistory) return;
    let mounted = true;

    (async () => {
      try {
        const raw = await History.list();
        if (!mounted) return;

        const arr = Array.isArray(raw) ? raw : [];
        console.log("[HP][RAW] count =", arr.length);
        console.log("[HP][RAW] sample =", arr[0]);

        const mini = arr.slice(0, 20).map((r: any) => ({
          id: r?.id,
          kind: r?.kind,
          status: r?.status,
          game: r?.game,
          mode: r?.mode,
          variant: r?.variant,
          createdAt: r?.createdAt,
          updatedAt: r?.updatedAt,
          players: (Array.isArray(r?.players) ? r.players : []).map((p: any) => p?.id),
          winnerId: r?.winnerId,
        }));

        console.table(mini);
      } catch (e) {
        console.warn("[HP][RAW] History.list failed", e);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    if (loadingRef.current) return;
    const seq = ++loadSeqRef.current;
    loadingRef.current = true;
    setLoading(true);
    try {
      // Étape 1 : les en-têtes légers deviennent visibles dès la fin de la lecture IDB.
      const rows = await HistoryAPI.listFast(storeRef.current);
      if (seq !== loadSeqRef.current) return;
      const lightRows = safeArray<SavedEntry>(rows)
        .filter(isUsableSavedEntry)
        .map((r) => normalizeSavedEntry(r));
      setItems(lightRows);

      // Étape 2 : Baby-foot/Killer/anciens payloads sont enrichis sans bloquer l’écran.
      void yieldHistoryCardWork().then(() => {
        if (seq !== loadSeqRef.current) return null;
        return HistoryAPI.enrich(lightRows, () => seq === loadSeqRef.current);
      }).then((enriched) => {
        if (!enriched || seq !== loadSeqRef.current) return;
        const normalized = safeArray<SavedEntry>(enriched).filter(isUsableSavedEntry).map((r) => normalizeSavedEntry(r));
        React.startTransition(() => setItems(current => current === lightRows && seq === loadSeqRef.current ? normalized : current));
      }).catch(() => {});
    } finally {
      if (seq === loadSeqRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  const scheduleHistoryReload = useCallback(() => {
    if (typeof window === "undefined") return;
    if (refreshTimerRef.current != null) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      loadHistory().catch(() => {});
    }, 120);
  }, [loadHistory]);

  useEffect(() => {
    setGameFilter("all");
    setPlayerFilter("all");
    setFilterOpen(false);
  }, [sport, allSports]);

  useEffect(() => {
    loadHistory().catch(() => {});
    return () => {
      // Stop scheduling additional detail reads after leaving this screen.
      ++loadSeqRef.current;
      loadingRef.current = false;
      if (refreshTimerRef.current != null) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    };
  }, [loadHistory]);

  useEffect(() => {
    const onUpd = () => {
      scheduleHistoryReload();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "dc-history-refresh") scheduleHistoryReload();
    };
    window.addEventListener("dc-history-updated" as any, onUpd);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("dc-history-updated" as any, onUpd);
      window.removeEventListener("storage", onStorage);
    };
  }, [scheduleHistoryReload]);


  // ============================================================
  // 📥 Inbox (reçues) = Local (import fichier) + Cloud (Supabase)
  // ============================================================
  async function loadInbox() {
    setInboxLoading(true);
    try {
      // La liste locale doit toujours s'afficher, même si le serveur/cloud est indisponible.
      setInboxLocal(inboxListLocal().filter(item=>!bowlingOnly || isTenpinRecord(item.packet)));
      if (bowlingOnly) { setInboxCloud([]); return; }
      try {
        const cloud = await listInboxCloud("pending");
        setInboxCloud(cloud.ok ? cloud.rows : []);
      } catch {
        setInboxCloud([]);
      }
    } finally {
      setInboxLoading(false);
    }
  }


  function packetPlayers(packet: any): Array<{ id?: string; name: string; avatarDataUrl?: string | null }> {
    const candidates = [
      // IMPORTANT: le header summary.players peut être un résumé léger sans avatars.
      // Pour l'import/historique, on privilégie toujours les joueurs complets du payload.
      packet?.payload?.players,
      packet?.payload?.resume?.config?.players,
      packet?.payload?.config?.players,
      packet?.summary?.players,
    ];
    for (const arr of candidates) {
      if (Array.isArray(arr) && arr.length) {
        return arr
          .map((p: any) => ({
            id: String(p?.id || p?.playerId || p?.profileId || p?._id || ""),
            name: String(p?.name || p?.displayName || p?.username || p?.nickname || p || "").trim(),
            avatarDataUrl: p?.avatarDataUrl || p?.avatar || null,
          }))
          .filter((p: any) => p.name);
      }
    }
    return [];
  }

  function packetStartScore(packet: any): number | null {
    const raw =
      packet?.payload?.game?.startScore ??
      packet?.payload?.summary?.game?.startScore ??
      packet?.payload?.config?.startScore ??
      packet?.payload?.config?.x01StartScore ??
      packet?.payload?.state?.summary?.startScore ??
      packet?.payload?.state?.summary?.x01StartScore ??
      packet?.payload?.resume?.config?.startScore ??
      packet?.payload?.compact?.o?.startscore ??
      packet?.payload?.compact?.o?.startScore;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function packetScoreMap(packet: any): Record<string, number> {
    const out: Record<string, number> = {};
    const push = (k: any, v: any) => {
      const id = String(k || "").trim();
      const n = Number(v);
      if (id && Number.isFinite(n)) out[id] = n;
    };

    const scoreSources = [
      // Scores finaux explicites : source de vérité pour les imports X01 corrigés.
      packet?.summary?.finalScores,
      packet?.payload?.summary?.finalScores,
      packet?.payload?.summary?.remainingScores,
      packet?.payload?.summary?.scoreByPlayer,
      packet?.payload?.resume?.state?.finalScores,
      packet?.payload?.finalScores,
      // Puis seulement les états live sauvegardés.
      packet?.payload?.resume?.state?.scores,
      packet?.payload?.state?.scores,
      packet?.payload?.scores,
      // Le compact peut contenir un état obsolète/raccourci : on le garde en dernier.
      packet?.payload?.compact?.d?.s?.scores,
    ];
    for (const src of scoreSources) {
      if (src && typeof src === "object" && !Array.isArray(src)) {
        for (const [k, v] of Object.entries(src)) push(k, v);
      }
    }

    // Fallback: si l'état final a été perdu, on déduit le score restant depuis startScore - totalScore.
    // On ne l'utilise que pour combler les trous, car le state.scores final reste la source la plus fiable.
    const start = packetStartScore(packet);
    const detailed =
      packet?.payload?.summary?.detailedByPlayer ||
      packet?.payload?.resume?.state?.summary?.detailedByPlayer ||
      packet?.payload?.resume?.state?.liveStatsByPlayer ||
      packet?.payload?.summary?.detailedbyplayer ||
      null;
    if (start && detailed && typeof detailed === "object") {
      for (const [k, v] of Object.entries(detailed as any)) {
        const total = Number((v as any)?.totalScore ?? (v as any)?.totalscore);
        if (Number.isFinite(total) && out[String(k)] == null) out[String(k)] = Math.max(0, start - total);
      }
    }

    return out;
  }

  function scoreForPacketPlayer(scoreMap: Record<string, number>, playerId: string): number | null {
    if (!playerId) return null;
    if (scoreMap[playerId] != null) return scoreMap[playerId];
    const hit = Object.keys(scoreMap).find((k) => playerId.startsWith(k) || k.startsWith(playerId));
    return hit ? scoreMap[hit] : null;
  }

  function packetPreviewLine(packet: any): string {
    const explicit = String(packet?.summary?.scoreLine || "").trim();
    if (explicit) return explicit;

    const players = packetPlayers(packet);
    const scoreMap = packetScoreMap(packet);
    const parts = players.map((p) => {
      const score = scoreForPacketPlayer(scoreMap, String(p.id || ""));
      return score == null ? p.name : `${p.name}: ${score}`;
    }).filter(Boolean);
    return parts.join(" • ") || "Partie importée";
  }

  function buildHistoryRecordFromPacket(packet: MatchSharePacketV1): SavedMatch {
    const payload: any = packet?.payload || {};
    const players = packetPlayers(packet);
    const scoreLine = packetPreviewLine(packet);
    const winnerId =
      payload?.winnerId ||
      payload?.summary?.winnerId ||
      payload?.state?.winnerId ||
      payload?.state?.lastWinnerId ||
      payload?.state?.lastLegWinnerId ||
      payload?.state?.lastWinningPlayerId ||
      payload?.resume?.state?.winnerId ||
      payload?.resume?.state?.lastWinnerId ||
      payload?.resume?.state?.lastLegWinnerId ||
      payload?.resume?.state?.lastWinningPlayerId ||
      payload?.compact?.d?.s?.lastwinnerid ||
      null;

    const cfg = payload?.config || payload?.resume?.config || {};
    const summaryGame = payload?.summary?.game || payload?.resume?.state?.summary?.game || {};
    const payloadGame = payload?.game || {};
    const game = {
      mode: payloadGame?.mode || summaryGame?.mode || cfg?.gameMode || cfg?.matchMode || packet.kind,
      startScore: payloadGame?.startScore ?? summaryGame?.startScore ?? packetStartScore(packet) ?? undefined,
      x01StartScore: payloadGame?.x01StartScore ?? summaryGame?.x01StartScore ?? cfg?.x01StartScore ?? cfg?.startScore,
      x01Variant: payloadGame?.x01Variant ?? summaryGame?.x01Variant ?? cfg?.x01Variant,
      ...summaryGame,
      ...payloadGame,
    };

    const packetFinishedAt = asHistoryTs(
      packet?.summary?.finishedAt ||
      payload?.finishedAt ||
      payload?.summary?.finishedAt ||
      payload?.summary?.updatedAt ||
      payload?.state?.summary?.updatedAt
    );
    const created = asHistoryTs(
      payload?.createdAt ||
      payload?.created_at ||
      payload?.config?.createdAt ||
      payload?.resume?.config?.createdAt ||
      packetFinishedAt ||
      packet.exportedAt
    );
    const updated = asHistoryTs(
      payload?.updatedAt ||
      payload?.updated_at ||
      payload?.summary?.updatedAt ||
      payload?.state?.summary?.updatedAt ||
      packetFinishedAt ||
      created ||
      packet.exportedAt
    );

    return {
      id: packet.matchId,
      matchId: packet.matchId,
      kind: packet.kind,
      status: packet.summary?.status === "in_progress" ? "in_progress" : "finished",
      players: players as any,
      winnerId,
      createdAt: created || Date.now(),
      updatedAt: updated || created || Date.now(),
      finishedAt: packetFinishedAt || updated || created || null,
      game,
      summary: {
        ...(payload?.summary && typeof payload.summary === "object" ? payload.summary : {}),
        title: packet.summary?.title || payload?.summary?.title || String(packet.kind || "match").toUpperCase(),
        status: packet.summary?.status || payload?.summary?.status || "finished",
        finished: packet.summary?.status !== "in_progress",
        finishedAt: packetFinishedAt || updated || created || null,
        winnerId: winnerId || payload?.summary?.winnerId || null,
        winnerName: payload?.winnerName || payload?.summary?.winnerName || payload?.summary?.winnerLabel || null,
        game,
        players,
        scoreLine,
        finalScores: {
          ...(packet?.summary?.finalScores || {}),
          ...(payload?.summary?.finalScores || {}),
          ...packetScoreMap(packet),
        },
      },
      payload,
      resume: payload?.resume || undefined,
    } as any;
  }

  useEffect(() => {
    // refresh inbox quand on l'ouvre
    if (tab === "inbox") loadInbox();
  }, [tab,bowlingOnly]);

  useEffect(() => {
    if (tab === "inbox") setFilterOpen(false);
  }, [tab]);

  async function handleImportClick() {
    if (historyTransferBusy) return;
    fileRef.current?.click();
  }

  async function handleExportAllHistory() {
    if (historyTransferBusy) return;
    setHistoryTransferBusy("export");
    try {
      // Force la migration éventuelle de l'ancien dc-history-v1 avant le dump.
      await History.list().catch(() => [] as any[]);
      const dump = await exportHistoryDump();
      const backup = buildFullHistoryBackup(dump);
      if (backup.matchCount <= 0) {
        window.alert("Aucune partie à exporter dans l'historique.");
        return;
      }

      const saved = await saveFullHistoryBackupFile(backup);
      if (!saved.ok) throw saved.error || new Error("création du fichier impossible");
      if (!saved.cancelled) {
        const locationLine = saved.method === "android-downloads"
          ? "\nFichier : Téléchargements/MULTISPORTS SCORING"
          : "";
        window.alert(`Export terminé ✅
${backup.matchCount} partie(s) réunie(s) dans un seul fichier JSON.${locationLine}`);
      }
    } catch (e: any) {
      console.error("[HistoryPage] export historique complet impossible", e);
      window.alert(`Export impossible : ${String(e?.message || "erreur inconnue")}.`);
    } finally {
      setHistoryTransferBusy(null);
    }
  }

  async function restoreFullHistoryDump(dump: any, options?: { replace?: boolean; repairProfiles?: any[] }) {
    const rows = dump?.rows && typeof dump.rows === "object" ? Object.values(dump.rows) : [];
    if (!rows.length) {
      window.alert("Ce fichier d'historique ne contient aucune partie.");
      return;
    }

    const replaceRequested = options?.replace === true;
    if (replaceRequested) {
      const confirmed = window.confirm(
        `Ce fichier est marqué comme restauration NETTOYÉE.\n\n` +
        `OK = remplacer l'historique actuel par ses ${rows.length} parties (les parties absentes, notamment les tests EN COURS, seront supprimées).\n\n` +
        `ANNULER = ne rien importer.`
      );
      if (!confirmed) return;
    }

    const before = await History.list().catch(() => [] as any[]);

    // Import volontaire : contrairement aux restaurations automatiques NAS/R2,
    // une partie précédemment supprimée sur cet appareil doit pouvoir être remise.
    for (const row of rows) {
      try { History.reviveForExplicitImport(row as any); } catch {}
    }

    // Un export utilisateur normal reste un MERGE sans duplication. Un fichier
    // explicitement marqué restoreMode=replace (comme notre historique réparé)
    // devient autoritaire : cela permet réellement de supprimer les tests EN COURS
    // qui n'existent plus dans le fichier nettoyé.
    await importHistoryDump(dump, { replace: replaceRequested, preserveExisting: !replaceRequested });

    // Les exports d'historique ordinaires ne touchent jamais aux profils. Le
    // fichier de réparation peut toutefois embarquer les profils locaux exacts
    // qui avaient été associés aux PARTIES RAPIDES avant de disparaître du store.
    // On ne crée que les IDs absents et on conserve tous les profils déjà présents.
    const repairProfiles = Array.isArray(options?.repairProfiles) ? options!.repairProfiles : [];
    if (repairProfiles.length) {
      const runtimeStore: any = (window as any)?.__appStore?.store || storeRef.current || {};
      const currentProfiles = Array.isArray(runtimeStore?.profiles) ? runtimeStore.profiles : [];
      const existingIds = new Set(currentProfiles.map((profile: any) => String(profile?.id || "").trim()).filter(Boolean));
      const recoveredProfiles = repairProfiles
        .map((profile: any) => ({ ...(profile || {}), id: String(profile?.id || profile?.profileId || "").trim(), name: String(profile?.name || "").trim() }))
        .filter((profile: any) => profile.id && profile.name && !existingIds.has(profile.id));
      if (recoveredProfiles.length) {
        const nextStore: any = { ...runtimeStore, profiles: [...currentProfiles, ...recoveredProfiles] };
        try {
          const updateStore = (window as any)?.__appStore?.update;
          if (typeof updateStore === "function") updateStore(() => nextStore);
        } catch {}
        storeRef.current = nextStore;
        await saveStore(nextStore, { skipMediaCapture: true });
        try { window.dispatchEvent(new CustomEvent("dc-profiles-recovered", { detail: { count: recoveredProfiles.length } })); } catch {}
      }
    }

    try {
      if (typeof window !== "undefined") window.dispatchEvent(new Event("dc-history-updated"));
      localStorage.setItem("dc-history-refresh", String(Date.now()));
    } catch {}

    try {
      void scheduleStatsIndexRefresh({
        reason: "history-manual-full-import",
        debounceMs: 80,
        includeNonFinished: true,
        persist: true,
      });
    } catch {}

    await loadHistory();
    const after = await History.list().catch(() => [] as any[]);
    const added = Math.max(0, (Array.isArray(after) ? after.length : 0) - (Array.isArray(before) ? before.length : 0));
    const merged = Math.max(0, rows.length - added);

    setGameFilter("all");
    setPlayerFilter("all");
    setFilterOpen(false);
    setTab("all");
    const now = new Date();
    // Mixed imports land on the current history; all-archived imports open Archives.
    setSub(rows.length > 0 && rows.every((row: any) => inRange(historyPlayedAt(row), "archives", now)) ? "archives" : "all");

    window.alert(
      replaceRequested
        ? `Historique nettoyé restauré ✅\n${rows.length} partie(s) conservée(s).\nLes parties absentes du fichier ont été supprimées de l'historique local.`
        : `Historique restauré ✅\n${rows.length} partie(s) traitée(s) en une seule fois.\n${added} ajoutée(s) • ${merged} déjà présente(s) / mise(s) à jour.`
    );
  }

  async function handleImportFile(file: File) {
    if (historyTransferBusy) return;
    setHistoryTransferBusy("import");
    try {
      const text = await file.text();
      const json = JSON.parse(text);

      const fullHistoryDump = extractHistoryDumpFromJson(json);
      if (fullHistoryDump) {
        await restoreFullHistoryDump(fullHistoryDump, {
          replace: String((json as any)?.restoreMode || "").toLowerCase() === "replace",
          repairProfiles: Array.isArray((json as any)?.repairProfiles) ? (json as any).repairProfiles : [],
        });
        return;
      }

      if (!isMatchSharePacketV1(json)) {
        // ✅ PATCH RÉCUPÉRATION HISTORIQUE
        // Accepte les fichiers reconstruits depuis localStorage/backup :
        // - match-partageable-*.json
        // - share-match-*.json
        // - RESTORE_COMPLET_7_PARTIES_v2.json
        // - dc_recovered_history_bundle_v2
        // et les injecte directement dans History.upsert.
        const recovered = await importRecoveredHistoryJson(json);
        if (recovered?.ok) {
          await loadHistory();
          window.alert(recovered.message || `${recovered.imported || 0} partie(s) récupérée(s) importée(s) dans l'historique.`);
          return;
        }

        window.alert("Format invalide : ce fichier n'est pas une partie partageable.");
        return;
      }

      if (bowlingOnly && !isTenpinRecord(json)) { window.alert(lang==="fr"?"Ce fichier ne contient pas une partie Bowling Ten-pin.":"This file is not a Bowling Ten-pin match."); return; }
      inboxAddLocal(json as MatchSharePacketV1);

      const importedMatchId = String((json as any)?.matchId || "").trim();
      const localAfterImport = inboxListLocal();
      const importVisible = localAfterImport.some(
        (row: any) => String(row?.packet?.matchId || "").trim() === importedMatchId
      );

      if (!importVisible) {
        throw new Error("le fichier a été lu mais la carte Reçues n'a pas pu être conservée sur cet appareil");
      }

      setInboxLocal(localAfterImport.filter(item=>!bowlingOnly || isTenpinRecord(item.packet)));
      setFilterOpen(false);
      setTab("inbox");
      await loadInbox();

      // Deuxième relecture après refresh : aucune fausse confirmation sur Android/PWA.
      const verifiedInbox = inboxListLocal().some(
        (row: any) => String(row?.packet?.matchId || "").trim() === importedMatchId
      );
      if (!verifiedInbox) {
        throw new Error("la partie a disparu du stockage Reçues après relecture");
      }

      window.alert("Partie importée ✅ [correctif mobile V6 actif] — valide-la dans Reçues.");
    } catch (e: any) {
      console.error("[HistoryPage] import fichier impossible", e);
      window.alert(`Import impossible : ${String(e?.message || "fichier illisible ou stockage indisponible")}.`);
    } finally {
      setHistoryTransferBusy(null);
    }
  }

  async function acceptPacket(packet: MatchSharePacketV1) {
    const normalizedPacket = isBabyFootShareLike(packet) ? applyBabyFootImportRules(packet) : packet;
    const rec = buildHistoryRecordFromPacket(normalizedPacket as MatchSharePacketV1);
    const finalRec = isBabyFootShareLike(normalizedPacket) ? applyBabyFootImportRules(rec) : rec;

    // ✅ MOBILE V6 — import explicite :
    // si cette partie avait déjà été supprimée sur CE téléphone, son matchId
    // reste dans dc-history-deleted-ids-v1 et History.list() la masque.
    // L'action volontaire "Accepter" lève uniquement les tombstones de CETTE partie.
    try { History.reviveForExplicitImport(finalRec as any); } catch {}

    await History.upsert(finalRec as any);
    await loadHistory();
  }

  async function acceptLocal(item: InboxItemLocal) {
    try {
      const packetTs = asHistoryTs(
        item?.packet?.summary?.finishedAt ||
        item?.packet?.payload?.finishedAt ||
        item?.packet?.payload?.summary?.updatedAt ||
        item?.packet?.exportedAt
      );
      await acceptPacket(item.packet);

      // ✅ MOBILE V6 : seule History.list() fait foi.
      // Une partie n'est retirée de "Reçues" que si elle est réellement visible
      // dans la liste finale, après levée du tombstone + écriture IDB/fallback.
      const wantedMatchId = String(item?.packet?.matchId || "").trim();
      const listedRows = await History.list().catch(() => [] as any[]);
      const listed = Array.isArray(listedRows) && listedRows.find((row: any) => {
        const id = String(row?.matchId || row?.id || row?.resumeId || "").trim();
        return !!wantedMatchId && id === wantedMatchId;
      });

      if (!listed) {
        throw new Error("la partie n'est toujours pas visible dans History.list() ; elle reste dans Reçues");
      }

      inboxRemoveLocal(item.id);
      setInboxLocal(inboxListLocal().filter(item=>!bowlingOnly || isTenpinRecord(item.packet)));
      setGameFilter("all");
      setPlayerFilter("all");
      setSub(inRange(historyPlayedAt(listed) || packetTs, "archives") ? "archives" : "all");
      setTab("done");
      await loadHistory();
    } catch (e: any) {
      console.error("[HistoryPage] validation import impossible", e);
      window.alert(`Validation impossible : ${String(e?.message || "la partie n'a pas pu être enregistrée")}.`);
    }
  }

  async function refuseLocal(item: InboxItemLocal) {
    inboxRemoveLocal(item.id);
    setInboxLocal(inboxListLocal().filter(item=>!bowlingOnly || isTenpinRecord(item.packet)));
  }

  async function acceptCloud(row: InboxRowCloud) {
    await acceptPacket(row.packet);
    await setInboxStatusCloud(row.id, "accepted");
    await loadInbox();
  }

  async function refuseCloud(row: InboxRowCloud) {
    await setInboxStatusCloud(row.id, "refused");
    await loadInbox();
  }

  async function hydrateSavedEntry(entry: SavedEntry): Promise<SavedEntry> {
    try {
      const wantedId = String((entry as any)?.id || (entry as any)?.matchId || (entry as any)?.resumeId || "").trim();
      const wantedResume = String((entry as any)?.resumeId || matchLink(entry) || wantedId || "").trim();
      const getWithTimeout = async (id: string) => {
        if (!id || typeof (History as any)?.get !== "function") return null;
        return await Promise.race([
          Promise.resolve((History as any).get(id)).catch(() => null),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 3500)),
        ]);
      };
      const loaded = (wantedId && (await getWithTimeout(wantedId))) || (wantedResume && wantedResume !== wantedId && (await getWithTimeout(wantedResume))) || null;
      const entryKind = String((loaded as any)?.kind || (entry as any)?.kind || "");
      const isX01InProgress = entryKind === "x01" && String((loaded as any)?.status || (entry as any)?.status || "") === "in_progress";
      const critical = isX01InProgress ? await getX01CriticalCheckpoint(wantedResume || wantedId).catch(() => null) : null;
      if ((!loaded || typeof loaded !== "object") && !critical) return entry;

      const entryPayload = (entry as any)?.payload && typeof (entry as any).payload === "object" && !Array.isArray((entry as any).payload) ? (entry as any).payload : {};
      const loadedPayload = (loaded as any)?.payload && typeof (loaded as any).payload === "object" && !Array.isArray((loaded as any).payload) ? (loaded as any).payload : {};
      const payload: any = { ...entryPayload, ...loadedPayload };
      const historyUpdatedAt = Number((loaded as any)?.updatedAt || (entry as any)?.updatedAt || 0);
      if (critical && critical.updatedAt >= historyUpdatedAt &&
          critical.updatedAt > Number((loaded as any)?.__mssLiveImportedAt || 0)) {
        payload.config = critical.config;
        payload.darts = critical.darts;
        payload.x01Diagnostics = critical.x01Diagnostics;
        // Don't export a truncated resume array alongside the authoritative log.
        payload.resume = { ...(payload.resume || {}), config: critical.config,
          darts: critical.darts, totalDarts: critical.darts.length,
          livePayload: { ...(payload.resume?.livePayload || {}), config: critical.config,
            darts: critical.darts, x01Diagnostics: critical.x01Diagnostics } };
      }
      const summary = {
        ...(((entry as any).summary && typeof (entry as any).summary === "object") ? (entry as any).summary : {}),
        ...(((loaded as any).summary && typeof (loaded as any).summary === "object") ? (loaded as any).summary : {}),
        ...((payload as any)?.summary && typeof (payload as any).summary === "object" ? (payload as any).summary : {}),
        ...(critical && payload.darts === critical.darts ? { darts: critical.darts.length } : {}),
      };
      const players = Array.isArray((payload as any).players) && (payload as any).players.length
        ? (payload as any).players
        : Array.isArray((loaded as any).players) && (loaded as any).players.length
        ? (loaded as any).players
        : (entry as any).players;

      return {
        ...(entry as any),
        ...(loaded as any),
        payload: { ...payload, summary },
        ...(critical && payload.darts === critical.darts ? { resume: payload.resume } : {}),
        summary,
        players,
      } as SavedEntry;
    } catch {
      return entry;
    }
  }

  async function handleShare(entry: SavedEntry) {
    entry = await hydrateSavedEntry(entry);
    // 1) tente Web Share (Android / PWA)
    const res = await shareOneMatch(entry);

    // 2) fallback robuste : téléchargement du JSON (fonctionne dans StackBlitz / navigateur desktop)
    if (!res || res.ok === false) {
      try {
        const packet = buildMatchSharePacket(entry);
        const json = JSON.stringify(packet, null, 2);
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `match-${packet.kind || "game"}-${packet.matchId || entry.id}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        window.alert("Partage via fichier JSON ✅ (téléchargé).");
      } catch {
        window.alert("Partage impossible.");
      }
    }
  }


  // Keep the report window outside StatsHub's transformed/scrolling layout:
  // a fixed child inside that layout can be clipped, leaving only a dark screen.
  function closeHistoryVisualReport() {
    historyReportRequestRef.current++;
    historyPreparedShareRef.current = null;
    historyPreparedReportRef.current = null;
    setHistoryReportEntry(null);
    setHistoryReport(null);
    setHistoryReportBusy(false);
    setHistoryReportError("");
    setHistoryReportInfo("");
    setHistoryShareOpen(false);
  }

  // Read already available card data immediately, then enrich with History V4.
  // No silent failure for older sports/matches lacking detailed darts.
  function buildHistoryVisualReport(entry: SavedEntry): ChallengeExportReport {
    const report = visualReportFromHistory(entry);
    if (report.players.length) return report;
    // Historical games sometimes expose their final ranking through the
    // existing History V4 compatibility parser rather than summary.rankings.
    // Reuse those same rows for metric extraction before the name-only fallback.
    const legacyRanking = historyRankingRows(entry);
    if (legacyRanking.length) {
      const enriched = visualReportFromHistory({
        ...entry,
        summary: { ...(entry.summary || {}), rankings: legacyRanking },
      });
      if (enriched.players.length) return enriched;
    }
    const ranked = genericHistoryRankScorePlayers(entry);
    const avatars = getHistoryAvatarPlayersInFinalOrder(entry);
    const players = ranked.length ? ranked.map((row) => ({
      name: row.name,
      score: row.main,
    })) : avatars.map((row) => ({
      name: historyScoreName(entry, row),
      score: row?.score ?? row?.points ?? row?.total ?? row?.finalScore ?? "—",
    }));
    const names = new Set<string>();
    report.players = players.filter((p) => {
      const key = String(p.name || "").trim().toLowerCase();
      if (!key || names.has(key)) return false;
      names.add(key);
      return true;
    }).map((p) => {
      const raw = String(p.score ?? "").trim().replace(',', '.');
      const numeric = raw !== '' && /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : Number.NaN;
      return {
        name: p.name, score: numeric,
        accuracy: null, darts: null, bestStreak: null, avgVisit: null,
        metrics: [], visits: [],
      };
    });
    return report;
  }

  async function prepareHistoryVisualReport(entry: SavedEntry): Promise<ChallengeExportReport | null> {
    let immediate: ChallengeExportReport | null = null;
    try {
      immediate = buildHistoryVisualReport(entry);
    } catch (projectionError) {
      console.warn("[history-report] lecture de la projection impossible, tentative History V4", projectionError);
    }
    try {
      const full = await hydrateSavedEntry(entry);
      const hydrated = buildHistoryVisualReport(full);
      if (hydrated.matchType==="x01") {
        try {
          const {recoverX01ProReports}=await import("../lib/x01ProArchiveRecovery");
          const pro=recoverX01ProReports(full,true).report?.report;
          if(pro?.charts?.length) {
            const players=pro.players.map(p=>{
              const old=hydrated.players.find(a=>a.participantId===p.participantId);
              return {...p,color:old?.color||p.color,avatarUrl:old?.avatarUrl||p.avatarUrl};
            });
            return {...pro,players,tickerSrc:hydrated.tickerSrc,appLogoSrc:hydrated.appLogoSrc,participantColors:hydrated.participantColors};
          }
        } catch(error) {console.warn("[history-report] PRO replay unavailable",error);}
      }
      if (hydrated.players.length) return hydrated;
    } catch (error) {
      console.warn("[history-report] hydration History V4 impossible", error);
    }
    return immediate?.players.length ? immediate : null;
  }

  async function openHistoryVisualReport(entry: SavedEntry) {
    const requestId = ++historyReportRequestRef.current;
    historyPreparedShareRef.current = null;
    historyPreparedReportRef.current = null;
    setHistoryReportEntry(entry);
    setHistoryReport(null);
    setHistoryReportError("");
    setHistoryReportInfo("");
    setHistoryReportBusy(true);
    try {
      const report = await prepareHistoryVisualReport(entry);
      if (requestId !== historyReportRequestRef.current) return;
      if (report?.players.length) setHistoryReport(report);
      else setHistoryReportError("Cette archive ne contient pas de classement exploitable. Aucun score ne sera inventé. Tu peux néanmoins utiliser le partage du fichier de partie JSON.");
    } catch (error) {
      if (requestId === historyReportRequestRef.current)
        setHistoryReportError(String((error as Error)?.message || error || "Lecture impossible."));
    } finally {
      if (requestId === historyReportRequestRef.current) setHistoryReportBusy(false);
    }
  }

  async function handleHistoryCardReport(entry: SavedEntry, format: ChallengeReportFormat) {
    const requestId = ++historyReportRequestRef.current;
    historyPreparedShareRef.current = null;
    historyPreparedReportRef.current = null;
    setHistoryReportEntry(entry);
    setHistoryReport(null);
    setHistoryReportError("");
    setHistoryReportInfo("");
    setHistoryShareError("");
    // Open the format choice immediately. Rendering assets takes time but the
    // actual Android share must start directly from the later format tap.
    if (format === 'share') setHistoryShareOpen(true);
    setHistoryReportBusy(true);
    try {
      const report = await prepareHistoryVisualReport(entry);
      if (requestId !== historyReportRequestRef.current) return;
      if (!report?.players.length) throw new Error("Cette archive ne contient pas de classement exploitable. Aucun score ne sera inventé.");
      setHistoryReport(report);
      if (format === 'share') {
        const prepared = await prepareChallengeShare(report);
        if (requestId !== historyReportRequestRef.current) return;
        historyPreparedShareRef.current = prepared;
        historyPreparedReportRef.current = report;
        return;
      }
      historyFormatRef.current = format === 'pdf' ? 'pdf' : 'png';
      const result = await exportChallengeResults(report, format);
      if (requestId !== historyReportRequestRef.current) return;
      if (result.status === 'preview') setHistoryExportPreview(result);
      if (result.status === 'download-started') setHistoryReportInfo(format === 'png'
        ? 'ZIP d’images PNG A4 demandé : une image par page, dans Téléchargements.'
        : 'PDF multipage demandé. Vérifie Téléchargements : le fichier peut s’ouvrir dans le lecteur PDF de Chrome.');
    } catch (error) {
      if (requestId === historyReportRequestRef.current) {
        const message = String((error as Error)?.message || error || "Export impossible.");
        setHistoryReportError(message);
        if (format === 'share') setHistoryShareError(message);
      }
    } finally {
      if (requestId === historyReportRequestRef.current) setHistoryReportBusy(false);
    }
  }

  async function handleChallengeHistoryReport(format:ChallengeReportFormat,shareNow=false) {
    if (format === 'share' && !shareNow) {
      setHistoryShareError('');
      setHistoryShareOpen(true);
      if (historyReport && historyPreparedReportRef.current !== historyReport) {
        setHistoryReportBusy(true);
        try {
          historyPreparedShareRef.current = await prepareChallengeShare(historyReport);
          historyPreparedReportRef.current = historyReport;
        } catch (error) {
          setHistoryShareError(String((error as Error)?.message || error || 'Préparation impossible.'));
        } finally {
          setHistoryReportBusy(false);
        }
      }
      return;
    }
    if (!historyReport || historyReportBusy) return;
    setHistoryReportError('');
    setHistoryReportInfo('');
    historyFormatRef.current = format === 'pdf' ? 'pdf' : 'png';
    if (shareNow) {
      const prepared = historyPreparedShareRef.current;
      if (!prepared || historyPreparedReportRef.current !== historyReport) {
        setHistoryShareError('Fichiers non prêts : referme puis rouvre Partager pour préparer le rapport.');
        return;
      }
      // IMPORTANT: navigator.share is invoked synchronously from the click,
      // before any await or long-running image/PDF rendering.
      const sharing = sharePreparedChallenge(prepared, format as 'pdf'|'png');
      setHistoryReportBusy(true);
      try {
        const result = await sharing;
        if (result.status === 'share-unavailable') setHistoryShareError('Ce navigateur n’autorise pas le partage de ces fichiers. Télécharge le PDF ou le ZIP d’images et partage depuis Galerie/Fichiers.');
        if (result.status === 'shared') setHistoryShareOpen(false);
      } catch (error) {
        setHistoryShareError(String((error as Error)?.message || error || 'Partage impossible.'));
      } finally {
        setHistoryReportBusy(false);
      }
      return;
    }
    setHistoryReportBusy(true);
    try {
      const result = await exportChallengeResults(historyReport, format);
      if (result.status === 'preview') setHistoryExportPreview(result);
      if (result.status === 'download-started') setHistoryReportInfo(format === 'png'
        ? 'ZIP d’images PNG A4 demandé : une image par page, dans Téléchargements.'
        : 'PDF multipage demandé. Vérifie Téléchargements.');
    } catch (error) {
      setHistoryReportError(String((error as Error)?.message || error || 'Export impossible.'));
    } finally {
      setHistoryReportBusy(false);
    }
  }

  async function handleExportMatchFile(entry: SavedEntry) {
    try {
      const hydrated = await hydrateSavedEntry(entry);
      const packet = buildMatchSharePacket(hydrated);
      const safeKind = String(packet.kind || "match").replace(/[^a-z0-9_-]+/gi, "_");
      const safeId = String(packet.matchId || (hydrated as any)?.id || Date.now()).replace(/[^a-z0-9_-]+/gi, "_");
      const saved = await saveJsonValueToDevice(packet, `MULTISPORTS_SCORING_${safeKind}_${safeId}.json`);
      if (!saved.cancelled) {
        const where = saved.method === "android-downloads" ? "\nTéléchargements/MULTISPORTS SCORING" : "";
        window.alert(`Fichier de partie créé ✅${where}`);
      }
    } catch (error: any) {
      console.error("[HistoryPage] export unitaire impossible", error);
      window.alert(`Export de la partie impossible : ${String(error?.message || error || "erreur inconnue")}`);
    }
  }

  function enrichPacketWithProfileFriendLinks(entry: SavedEntry, packet: MatchSharePacketV1) {
    const profiles = Array.isArray((storeRef.current as any)?.profiles) ? (storeRef.current as any).profiles : [];
    const byProfileId = new Map<string, any>();
    for (const p of profiles) {
      const id = String((p as any)?.id || "").trim();
      if (!id) continue;
      const pi = (p as any)?.privateInfo || (p as any)?.private_info || {};
      const linkStatus = String(pi.profileFriendLinkStatus || (p as any)?.profileFriendLinkStatus || "").toLowerCase();
      const statsShared = Boolean(pi.profileFriendStatsShared || linkStatus === "accepted");
      const linkedUserId = String(
        statsShared ? (
          (p as any)?.linkedFriendUserId ||
          (p as any)?.linkedUserId ||
          pi.linkedFriendUserId ||
          pi.linkedUserId ||
          pi.onlineUserId ||
          ""
        ) : ""
      ).trim();
      if (linkedUserId) {
        byProfileId.set(id, {
          profileId: id,
          profileName: (p as any)?.name || "",
          linkedUserId,
          linkedFriendName: pi.linkedFriendName || pi.onlineEmail || "",
          linkedFriendAvatarUrl: pi.linkedFriendAvatarUrl || (p as any)?.linkedFriendAvatarUrl || "",
          profileFriendLinkId: pi.profileFriendLinkId || "",
        });
      }
    }

    const payload: any = packet.payload && typeof packet.payload === "object" ? packet.payload : {};
    const players = Array.isArray((packet as any)?.summary?.players) ? (packet as any).summary.players : [];
    const linkedPlayers = players.map((pl: any) => {
      const localProfileId = String(pl?.id || pl?.profileId || "").trim();
      const link = localProfileId ? byProfileId.get(localProfileId) : null;
      return link ? { ...pl, localProfileId, linkedUserId: link.linkedUserId, linkedFriendName: link.linkedFriendName, linkedFriendAvatarUrl: link.linkedFriendAvatarUrl, profileFriendLinkId: link.profileFriendLinkId } : pl;
    });

    return {
      ...packet,
      summary: { ...(packet as any).summary, players: linkedPlayers },
      payload: {
        ...payload,
        __shareMeta: {
          ...(payload as any).__shareMeta,
          profileFriendLinks: Array.from(byProfileId.values()),
          sourceMatchId: (entry as any)?.id || (entry as any)?.matchId || packet.matchId,
        },
      },
    } as MatchSharePacketV1;
  }

  function friendMatchKey(value: any): string {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  async function openFriendShare(entry: SavedEntry) {
    setFriendShareEntry(entry);
    setFriendShareMessage("");
    setFriendShareParticipantIds([]);
    setFriendShareLoading(true);
    try {
      const packet = enrichPacketWithProfileFriendLinks(entry, buildMatchSharePacket(entry));
      const linkedIds = new Set<string>();
      const playerNames = new Set<string>();
      for (const player of Array.isArray((packet as any)?.summary?.players) ? (packet as any).summary.players : []) {
        const linkedId = String((player as any)?.linkedUserId || "").trim();
        if (linkedId) linkedIds.add(linkedId);
        const key = friendMatchKey((player as any)?.name);
        if (key) playerNames.add(key);
      }
      const metaLinks = (packet as any)?.payload?.__shareMeta?.profileFriendLinks;
      for (const link of Array.isArray(metaLinks) ? metaLinks : []) {
        const linkedId = String((link as any)?.linkedUserId || "").trim();
        if (linkedId) linkedIds.add(linkedId);
      }

      const friendsRaw = await listFriends();
      const friends = Array.isArray(friendsRaw) ? friendsRaw : [];
      const participantIds = new Set<string>();
      for (const friend of friends as any[]) {
        const id = String(friend?.userId || friend?.id || "").trim();
        if (!id) continue;
        const nameKey = friendMatchKey(friend?.displayName || friend?.nickname || friend?.name);
        if (linkedIds.has(id) || (nameKey && playerNames.has(nameKey))) participantIds.add(id);
      }

      const sorted = [...friends].sort((a: any, b: any) => {
        const aId = String(a?.userId || a?.id || "");
        const bId = String(b?.userId || b?.id || "");
        const aPlayed = participantIds.has(aId) ? 1 : 0;
        const bPlayed = participantIds.has(bId) ? 1 : 0;
        if (aPlayed !== bPlayed) return bPlayed - aPlayed;
        const aOnline = a?.status === "online" ? 1 : 0;
        const bOnline = b?.status === "online" ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        return String(a?.displayName || a?.nickname || "").localeCompare(String(b?.displayName || b?.nickname || ""));
      });
      setFriendShareParticipantIds([...participantIds]);
      setFriendShareFriends(sorted);
    } catch (error: any) {
      setFriendShareFriends([]);
      setFriendShareParticipantIds([]);
      window.alert("Impossible de charger la liste d'amis : " + (error?.message || error));
    } finally {
      setFriendShareLoading(false);
    }
  }

  async function sendFriendShare(target: OnlineFriendUser) {
    if (!friendShareEntry) return;
    const targetUserId = String((target as any)?.userId || (target as any)?.id || "").trim();
    if (!targetUserId) return window.alert("Ami invalide : identifiant manquant.");
    setFriendShareSending(targetUserId);
    try {
      const packet = enrichPacketWithProfileFriendLinks(friendShareEntry, buildMatchSharePacket(friendShareEntry));
      const res = await sendMatchToFriendUserId(targetUserId, packet, friendShareMessage);
      if ((res as any)?.ok) {
        setFriendShareEntry(null);
        setFriendShareMessage("");
        window.alert("Partie envoyée ✅ (en attente d'acceptation côté ami)");
      } else {
        window.alert("Erreur envoi : " + ((res as any)?.message || (res as any)?.error || "service de partage"));
      }
    } catch (error: any) {
      window.alert("Erreur envoi : " + (error?.message || String(error)));
    } finally {
      setFriendShareSending(null);
    }
  }

  async function handleSendToFriend(entry: SavedEntry) {
    await openFriendShare(await hydrateSavedEntry(entry));
  }

  function sanitizeQuickProfileLinks(entry: any, links: Record<string, string>): Record<string, string> {
    const participantIds = new Set(
      quickPartyParticipants(entry)
        .map((player: any) => String(player?.temporaryPlayerId || player?.id || "").trim())
        .filter(Boolean),
    );
    const profileIds = new Set(
      (Array.isArray(storeRef.current?.profiles) ? storeRef.current.profiles : [])
        .map((profile: any) => String(profile?.id || "").trim())
        .filter(Boolean),
    );
    return Object.fromEntries(
      Object.entries(links || {})
        .map(([tempId, profileId]) => [String(tempId || "").trim(), String(profileId || "").trim()])
        .filter(([tempId, profileId]) => !!tempId && !!profileId && participantIds.has(tempId) && profileIds.has(profileId)),
    );
  }

  async function openQuickProfileLinks(entry: SavedEntry) {
    const full = await hydrateSavedEntry(entry);
    setQuickLinkEntry(full);
    setQuickLinks(sanitizeQuickProfileLinks(full, quickPartyProfileLinks(full)));
  }

  async function persistQuickProfileLinks() {
    if (!quickLinkEntry) return;
    setQuickLinkBusy(true);
    try {
      const full: any = await hydrateSavedEntry(quickLinkEntry);
      const links = sanitizeQuickProfileLinks(full, { ...quickLinks });
      const next: any = {
        ...full,
        quickProfileLinks: links,
        updatedAt: Date.now(),
        summary: { ...(full?.summary || {}), quickProfileLinks: links },
        payload: { ...(full?.payload || {}), quickProfileLinks: links },
      };
      await History.upsert(next);
      setQuickLinks(links);
      setQuickLinkEntry(next);
      await loadHistory();
    } finally {
      setQuickLinkBusy(false);
    }
  }

  function remapQuickString(value: string, idMap: Record<string, string>): string {
    if (idMap[value]) return idMap[value];
    let next = value;
    for (const [temporaryId, profileId] of Object.entries(idMap)) {
      if (temporaryId && next.includes(temporaryId)) next = next.split(temporaryId).join(profileId);
    }
    return next;
  }

  function mergeRemappedQuickValue(previous: any, incoming: any): any {
    if (previous == null) return incoming;
    if (incoming == null) return previous;
    if (Array.isArray(previous) && Array.isArray(incoming)) return dedupeRemappedQuickArray([...previous, ...incoming]);
    if (typeof previous === "object" && typeof incoming === "object" && !Array.isArray(previous) && !Array.isArray(incoming)) {
      const merged: any = { ...previous };
      for (const [key, value] of Object.entries(incoming)) {
        merged[key] = key in merged ? mergeRemappedQuickValue(merged[key], value) : value;
      }
      return merged;
    }
    return incoming;
  }

  function dedupeRemappedQuickArray(rows: any[]): any[] {
    const out: any[] = [];
    const byIdentity = new Map<string, number>();
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        out.push(row);
        continue;
      }
      const identity = String(row?.profileId || row?.playerId || row?.id || "").trim();
      if (!identity) {
        out.push(row);
        continue;
      }
      const existingIndex = byIdentity.get(identity);
      if (existingIndex == null) {
        byIdentity.set(identity, out.length);
        out.push(row);
      } else {
        out[existingIndex] = mergeRemappedQuickValue(out[existingIndex], row);
      }
    }
    return out;
  }

  function deepRemapQuickIds(value: any, idMap: Record<string, string>): any {
    if (typeof value === "string") return remapQuickString(value, idMap);
    if (Array.isArray(value)) return dedupeRemappedQuickArray(value.map((row) => deepRemapQuickIds(row, idMap)));
    if (!value || typeof value !== "object") return value;
    const out: any = {};
    for (const [key, row] of Object.entries(value)) {
      const mappedKey = remapQuickString(key, idMap);
      const mappedValue = deepRemapQuickIds(row, idMap);
      out[mappedKey] = mappedKey in out ? mergeRemappedQuickValue(out[mappedKey], mappedValue) : mappedValue;
    }
    return out;
  }

  function normalizeTransferredQuickRecord(value: any, profilesById: Record<string, any>): any {
    if (Array.isArray(value)) return value.map((row) => normalizeTransferredQuickRecord(row, profilesById));
    if (!value || typeof value !== "object") return value;
    const out: any = { ...value };
    if ("quickParty" in out) out.quickParty = false;
    if ("partyMode" in out) out.partyMode = "arcade";
    if ("profileStatsDeferred" in out) out.profileStatsDeferred = false;
    if ("temporaryParticipants" in out) out.temporaryParticipants = false;
    if ("quickProfileLinks" in out) delete out.quickProfileLinks;
    const linkedProfileId = [out.profileId, out.id]
      .map((id) => String(id || "").trim())
      .find((id) => !!id && !!profilesById[id]);
    if (linkedProfileId) {
      const profile = profilesById[linkedProfileId];
      out.profileId = String(profile.id);
      if (out.id && profilesById[String(out.id)]) out.id = String(profile.id);
      out.name = profile.name || out.name;
      out.avatarDataUrl = profile.avatarDataUrl ?? out.avatarDataUrl ?? null;
      out.avatarUrl = profile.avatarUrl ?? out.avatarUrl ?? null;
      out.isTemporary = false;
      delete out.temporaryPlayerId;
    }
    for (const [key, row] of Object.entries(out)) {
      if (row && typeof row === "object") out[key] = normalizeTransferredQuickRecord(row, profilesById);
    }
    return out;
  }

  async function transferQuickPartyToProfiles() {
    if (!quickLinkEntry) return;
    const participants = quickPartyParticipants(quickLinkEntry);
    const missing = participants.filter((p: any) => !quickLinks[String(p.temporaryPlayerId || p.id)]);
    if (missing.length) {
      window.alert(`Associe d'abord tous les joueurs (${participants.length - missing.length}/${participants.length}).`);
      return;
    }
    const profiles = Array.isArray(storeRef.current?.profiles) ? storeRef.current.profiles : [];
    const profilesById = Object.fromEntries(profiles.map((p: any) => [String(p.id), p]));
    const selectedProfileIds = participants.map((p: any) => String(quickLinks[String(p.temporaryPlayerId || p.id)] || "")).filter(Boolean);
    if (new Set(selectedProfileIds).size !== selectedProfileIds.length) {
      window.alert("Chaque joueur rapide doit être associé à un profil différent.");
      return;
    }
    const idMap: Record<string, string> = {};
    for (const p of participants) {
      const tempId = String(p.temporaryPlayerId || p.id);
      const profileId = String(quickLinks[tempId] || "");
      if (!profileId || !profilesById[profileId]) {
        window.alert(`Profil introuvable pour ${p.name || tempId}.`);
        return;
      }
      idMap[tempId] = profileId;
    }

    setQuickLinkBusy(true);
    try {
      const full: any = await hydrateSavedEntry(quickLinkEntry);
      const fullLooksFinished =
        String(full?.status || "").toLowerCase() === "finished" ||
        full?.summary?.finished === true ||
        full?.payload?.summary?.finished === true ||
        !!(full?.winnerId || full?.summary?.winnerId || full?.payload?.winnerId || full?.payload?.summary?.winnerId);
      if (!fullLooksFinished) {
        window.alert("Cette partie rapide n'est pas terminée. Termine-la avant de la transférer dans PARTIES TERMINÉES.");
        return;
      }

      const transferredAt = Date.now();
      let converted: any = deepRemapQuickIds(full, idMap);
      converted = normalizeTransferredQuickRecord(converted, profilesById);
      converted.quickParty = false;
      converted.partyMode = "arcade";
      converted.profileStatsDeferred = false;
      converted.temporaryParticipants = false;
      converted.convertedFromQuickParty = true;
      converted.quickPartyConvertedAt = transferredAt;
      converted.updatedAt = transferredAt;
      converted.status = "finished";
      converted.finishedAt = Number(converted?.finishedAt || converted?.summary?.finishedAt || transferredAt) || transferredAt;
      delete converted.quickProfileLinks;
      if (converted.summary && typeof converted.summary === "object") {
        converted.summary.quickParty = false;
        converted.summary.partyMode = "arcade";
        converted.summary.profileStatsDeferred = false;
        converted.summary.temporaryParticipants = false;
        converted.summary.finished = true;
        converted.summary.status = "finished";
        converted.summary.finishedAt = Number(converted.summary.finishedAt || converted.finishedAt) || converted.finishedAt;
        delete converted.summary.quickProfileLinks;
      }
      if (converted.config && typeof converted.config === "object") {
        converted.config.quickParty = false;
        converted.config.partyMode = "arcade";
        converted.config.profileStatsDeferred = false;
        converted.config.temporaryParticipants = false;
      }
      if (converted.payload) {
        converted.payload.quickParty = false;
        converted.payload.partyMode = "arcade";
        converted.payload.profileStatsDeferred = false;
        converted.payload.temporaryParticipants = false;
        converted.payload.status = "finished";
        converted.payload.finishedAt = Number(converted.payload.finishedAt || converted.finishedAt) || converted.finishedAt;
        if (converted.payload.summary && typeof converted.payload.summary === "object") {
          converted.payload.summary.quickParty = false;
          converted.payload.summary.partyMode = "arcade";
          converted.payload.summary.profileStatsDeferred = false;
          converted.payload.summary.temporaryParticipants = false;
          converted.payload.summary.finished = true;
          converted.payload.summary.status = "finished";
          converted.payload.summary.finishedAt = Number(converted.payload.summary.finishedAt || converted.finishedAt) || converted.finishedAt;
          delete converted.payload.summary.quickProfileLinks;
        }
        if (converted.payload.config && typeof converted.payload.config === "object") {
          converted.payload.config.quickParty = false;
          converted.payload.config.partyMode = "arcade";
          converted.payload.config.profileStatsDeferred = false;
          converted.payload.config.temporaryParticipants = false;
        }
        delete converted.payload.quickProfileLinks;
      }
      if (converted.resume && typeof converted.resume === "object") {
        converted.resume.status = "finished";
        converted.resume.finished = true;
        if (converted.resume.state && typeof converted.resume.state === "object") {
          converted.resume.state.status = "finished";
          if (String(converted.resume.state.phase || "").toLowerCase() === "playing") {
            converted.resume.state.phase = "finished";
          }
        }
      }

      // La conversion est désormais toujours un enregistrement TERMINÉ : on évite
      // le checkpoint live/in_progress qui laissait auparavant des marqueurs quick
      // résiduels et faisait tomber la partie dans « EN COURS ».
      await History.upsert(converted);

      // Le transfert doit être visible immédiatement. Ne pas bloquer la fermeture
      // de la modale pendant le rebuild complet des stats (potentiellement long
      // sur mobile avec un historique important).
      setQuickLinkEntry(null);
      setQuickLinks({});
      setTab("done");
      await loadHistory();
      window.alert("Partie transférée dans l'historique avec profils ✅");

      // Rebuild lancé immédiatement mais de façon non bloquante : les IDs profils
      // viennent d'être injectés dans l'historique normal et seront donc repris
      // par le moteur de stats dès ce passage.
      void rebuildStatsFromHistory({ includeNonFinished: true, persist: true }).catch((error) => {
        console.warn("[quick-party-transfer] rebuild stats immédiat échoué", error);
        try {
          void scheduleStatsIndexRefresh({
            reason: "quick-party-profile-transfer-fallback",
            debounceMs: 80,
            includeNonFinished: true,
            persist: true,
          });
        } catch {}
      });
    } catch (error: any) {
      console.error("[quick-party-transfer] transfert échoué", error);
      window.alert(`Impossible de transférer cette partie : ${error?.message || String(error)}`);
    } finally {
      setQuickLinkBusy(false);
    }
  }


  const [competitionSelection,setCompetitionSelection]=useState("");
  const [competitionSources,setCompetitionSources]=useState<{tournaments:any[],fixtures:Record<string,any[]>}>({tournaments:[],fixtures:{}});
  useEffect(()=>{let active=true;void (async()=>{const tournaments=await listTournamentsLocalAsync();const fixtures=Object.fromEntries(await Promise.all(tournaments.map(async t=>[String(t.id),await listMatchesForTournamentLocalAsync(String(t.id))])));if(active)setCompetitionSources({tournaments,fixtures});})().catch(console.warn);return()=>{active=false;};},[items]);
  const rawAllItems = useMemo(() => dedupe(items).filter((e) => (!bowlingOnly || isTenpinRecord(e)) && !isNonPlayedCompetitionHistory(e) && (!isChallengeHistoryEntry(e) || challengeHistoryHasStarted(e))), [items,bowlingOnly]);
  const competitionGroups=useMemo(()=>buildCompetitionHistoryGroups(competitionSources.tournaments,competitionSources.fixtures,rawAllItems),[competitionSources,rawAllItems]);
  const competitionIds=useMemo(()=>new Set(competitionGroups.flatMap(g=>[...g.historyIds])),[competitionGroups]);
  const competitionItems=useMemo(()=>rawAllItems.filter(e=>competitionSelection ? competitionGroups.find(g=>g.id===competitionSelection)?.historyIds.has(String(e.id)) : competitionIds.has(String(e.id))),[rawAllItems,competitionGroups,competitionSelection,competitionIds]);
  const quickItems = useMemo(() => rawAllItems.filter((e) => (isQuickPartyRecord(e) || (isTenpinRecord(e) && !e.summary?.arcade)) && !competitionIds.has(String(e.id))), [rawAllItems,competitionIds]);

  const { done, running } = useMemo(() => {
    const fins = rawAllItems.filter((e) => statusOf(e) === "finished");
    const inprog = rawAllItems.filter((e) => statusOf(e) !== "finished");
    return { done: dedupe(fins), running: dedupe(inprog) };
  }, [rawAllItems]);

  const inboxCount = (inboxLocal?.length || 0) + (inboxCloud?.length || 0);

  const source = useMemo(
    () => (tab === "competitions" ? competitionItems : tab === "all" ? rawAllItems : tab === "inbox" ? [] : tab === "quick" ? quickItems : tab === "done" ? done : running),
    [tab, rawAllItems, quickItems, done, running,competitionItems]
  );

  const sportSource = useMemo(() => {
    return allSports ? source : source.filter((e) => inferSportKey(e) === sport);
  }, [source, sport, allSports]);
  const sportFilterOptionsSource = useMemo(() => {
    const now = new Date(filterDay);
    return rawAllItems.filter(e => (allSports || inferSportKey(e) === sport) && inRange(historyPlayedAt(e), sub === "archives" ? "archives" : "all", now));
  }, [rawAllItems, sport, allSports, sub, filterDay]);

  const gameOptions = useMemo(() => {
    const configured = allSports ? [...new Map(Object.values(SPORT_GAME_FILTERS).flat().map(g => [g.key, g])).values()] : (SPORT_GAME_FILTERS[sport] || []);
    const present = new Set(sportFilterOptionsSource.map((e) => inferGameFilterKey(e, sport as SportId)).filter(Boolean));
    const base = configured.filter((g) => present.has(g.key));
    const configuredKeys = new Set(configured.map((g) => g.key));
    const unknowns = [...present].filter((key) => key && key !== "unknown" && !configuredKeys.has(key));
    return [
      ...base,
      ...unknowns.map((key) => ({ key, label: key.toUpperCase(), aliases: [key] })),
    ];
  }, [sportFilterOptionsSource, sport, allSports]);

  const playerOptions = useMemo(() => getKnownPlayers(storeRef.current, sportFilterOptionsSource), [sportFilterOptionsSource]);

  useEffect(() => {
    if (gameFilter !== "all" && !gameOptions.some((g) => g.key === gameFilter)) setGameFilter("all");
  }, [gameFilter, gameOptions]);

  useEffect(() => {
    if (gameFilter !== "cargo" && cargoParticipantFilter !== "all") setCargoParticipantFilter("all");
  }, [gameFilter, cargoParticipantFilter]);

  useEffect(() => {
    if (playerFilter !== "all" && !playerOptions.some((p) => p.id === playerFilter)) setPlayerFilter("all");
  }, [playerFilter, playerOptions]);

  // One common scope for the visible rows and the five played-history counters.
  const scopedHistory = useMemo(() => {
    const now = new Date(filterDay);
    return rawAllItems
      .filter(e => allSports || inferSportKey(e) === sport)
      .filter(e => inRange(historyPlayedAt(e), sub, now))
      .filter(e => gameFilter === "all" || inferGameFilterKey(e, sport as SportId) === gameFilter)
      .filter(e => cargoParticipantFilter === "all" || !isCargoEntry(e) || cargoParticipantKind(e) === cargoParticipantFilter)
      .filter(e => entryHasPlayer(e, playerFilter));
  }, [rawAllItems, filterDay, sub, gameFilter, cargoParticipantFilter, playerFilter, sport, allSports]);
  const scopedEntries = useMemo(() => new Set(scopedHistory.map(historyCompactKey)), [scopedHistory]);
  const scopedIds = useMemo(() => new Set(scopedHistory.map(e => String(e.id))), [scopedHistory]);
  const filtered = useMemo(() => sportSource.filter(e => scopedEntries.has(historyCompactKey(e))), [sportSource, scopedEntries]);
  const kpiCounts = useMemo(() => {
    const finished = done.filter(e => scopedEntries.has(historyCompactKey(e))).length;
    return { all: scopedHistory.length, done: finished, running: scopedHistory.length - finished,
      quick: quickItems.filter(e => scopedEntries.has(historyCompactKey(e))).length,
      competitions: scopedHistory.filter(e => competitionIds.has(String(e.id))).length };
  }, [scopedHistory, scopedEntries, quickItems, competitionIds, done]);
  const filteredCompetitionGroups = useMemo(() => competitionGroups.map(g => ({ ...g,
    count: [...g.historyIds].filter(id => scopedIds.has(String(id))).length,
  })).filter(g => g.count > 0), [competitionGroups, scopedIds]);
  const groupOverview = tab === "competitions" && !competitionSelection;
  const totalPaged = tab === "inbox" ? inboxCount : groupOverview ? filteredCompetitionGroups.length : filtered.length;
  const effectivePageSize = tab === "inbox" ? 1 : rowsPerPage;
  const pageWindow = historyPageWindow(totalPaged, historyPage, effectivePageSize);
  const visibleFiltered = useMemo(() => filtered.slice(pageWindow.start, pageWindow.end), [filtered, pageWindow.start, pageWindow.end]);
  const compactSummaries = useMemo(() => visibleFiltered.map(entry => historyCompactSummary(entry, store, lang)), [visibleFiltered, store, lang]);
  const selectedHistoryEntry = useMemo(() => expandedHistoryKey === null ? null : visibleFiltered.find(entry => historyCompactKey(entry) === expandedHistoryKey) || null, [visibleFiltered, expandedHistoryKey]);

  useEffect(() => {
    setHistoryPage(0);
    setExpandedHistoryKey(null);
  }, [tab, sub, filterDay, gameFilter, cargoParticipantFilter, playerFilter, sport, allSports, competitionSelection, rowsPerPage]);
  useEffect(() => {
    if (historyPage !== pageWindow.page) setHistoryPage(pageWindow.page);
  }, [historyPage, pageWindow.page]);
  const changeHistoryPage = (page: number) => {
    setExpandedHistoryKey(null);
    setHistoryPage(historyPageWindow(totalPaged, page, effectivePageSize).page);
  };
  // Recalculate on screen rotation, navigation bar/header resizing and layout changes.
  useEffect(() => {
    const list = historyListRef.current;
    if (!list) return;
    const nav = document.querySelector<HTMLElement>(".bottom-nav");
    const workspace = list.closest<HTMLElement>(".mss-history-workspace");
    const controls = workspace?.querySelector<HTMLElement>(".mss-history-controls");
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const top = list.getBoundingClientRect().top;
        let bottom = window.visualViewport?.height || window.innerHeight;
        const navRect = nav?.getBoundingClientRect();
        if (navRect && navRect.height && navRect.top > 0) bottom = Math.min(bottom, navRect.top);
        if (document.documentElement.dataset.mscOrientation === "landscape" && workspace) {
          const rect = workspace.getBoundingClientRect();
          if (rect.height > 0) bottom = Math.min(bottom, rect.bottom);
        }
        setRowsPerPage(historyPageSize(bottom - top - 18));
      });
    };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (controls) observer?.observe(controls);
    if (nav) observer?.observe(nav);
    const header = list.closest(".mss-history-page")?.firstElementChild;
    if (header && header !== workspace) observer?.observe(header);
    const parent = list.closest(".mss-history-page")?.parentElement;
    if (parent) observer?.observe(parent);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    measure();
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, [tab, competitionSelection, showTopTicker]);
  useEffect(() => {
    if (!selectedHistoryEntry) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setExpandedHistoryKey(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selectedHistoryEntry]);

  useEffect(() => {
    setExpandedHistoryEntry(null);
    setExpandedHistoryVisits(false);
    setExpandedHistoryTools(false);
    if (!selectedHistoryEntry) {
      setExpandedHistoryLoading(false);
      return;
    }
    let active = true;
    const scope = captureIncrementalJournalScope();
    setExpandedHistoryLoading(true);
    void (async () => {
      // Let the selected header paint before accessing the full payload.
      await yieldHistoryCardWork();
      if (!active || !isIncrementalJournalScopeCurrent(scope)) return;
      const hydrated = await hydrateSavedEntry(selectedHistoryEntry);
      if (active && isIncrementalJournalScopeCurrent(scope)) setExpandedHistoryEntry(hydrated);
    })().catch(() => {}).finally(() => { if (active) setExpandedHistoryLoading(false); });
    return () => { active = false; };
  }, [selectedHistoryEntry]);

  // Debug volontairement désactivé en prod : les console.table répétées faisaient ramer Firefox.

  async function handleDelete(e: SavedEntry) {
    if (!window.confirm("Supprimer cette partie ?")) return;
    const journalScope = captureIncrementalJournalScope();
    const ids = [e.id, e.matchId, e.resumeId, matchLink(e)].filter(Boolean).map(String);
    const idSet = new Set(ids);

    // Mise à jour optimiste : la carte disparaît immédiatement sans recharger tout l'historique.
    setItems((prev) =>
      safeArray<SavedEntry>(prev).filter((row: any) => {
        const rowIds = [row?.id, row?.matchId, row?.resumeId, matchLink(row)].filter(Boolean).map(String);
        return !rowIds.some((rid) => idSet.has(rid));
      })
    );

    try {
      await Promise.all(ids.map((id) => HistoryAPI.remove(id)));
      // CRITIQUE NAS: la suppression locale seule est réinjectée au prochain /sync/pull.
      // On nettoie donc aussi le snapshot NAS uniquement pour les IDs supprimés.
      await pushHistoryDeletionToNas(journalScope, Array.from(idSet));
    } catch (err) {
      console.warn("[HistoryPage] suppression impossible", err);
      await loadHistory().catch(() => {});
      window.alert("Suppression impossible. Historique rechargé.");
    }
  }

  async function handleClearHistory() {
    const count = items.length;
    if (!count) {
      window.alert("L'historique est déjà vide.");
      return;
    }
    const ok = window.confirm(
      `Vider tout l'historique ?

${count} partie(s) seront supprimée(s). Cette action nettoie les parties jouées et ne peut pas être annulée.`
    );
    if (!ok) return;

    const journalScope = captureIncrementalJournalScope();
    const previous = items;
    setItems([]);
    setGameFilter("all");
    setPlayerFilter("all");
    setCargoParticipantFilter("all");

    try {
      await HistoryAPI.clear();
      // CRITIQUE NAS: vider localement ne suffit pas si le compte restaure le snapshot NAS.
      // Appel sans IDs = suppression de TOUT l'historique dans le payload NAS.
      await pushHistoryDeletionToNas(journalScope);
    } catch (err) {
      console.warn("[HistoryPage] vidage historique impossible", err);
      setItems(previous);
      await loadHistory().catch(() => {});
      window.alert("Vidage impossible. Historique rechargé.");
    }
  }

  function safeGo(candidates: string[], params: any) {
    for (const id of candidates) {
      try {
        go(id, params);
        return true;
      } catch {}
    }
    return false;
  }

  function isGros6Entry(e: SavedEntry) {
    const tokens = collectEntryModeTokens(e);
    return tokens.some((token) => ["gros6", "big6"].includes(normalizeToken(token)));
  }

  async function goResume(e: SavedEntry, preview?: boolean) {
    const resumeId = e.resumeId || matchLink(e) || e.id;

    // SÉCURITÉ HISTORIQUE : ne jamais lancer un moteur depuis une carte UI légère.
    // On recharge d'abord la ligne IndexedDB complète et on revalide son statut.
    // Cela empêche une ancienne partie terminée possédant encore resume.state de
    // repartir à zéro puis d'écraser son historique.
    let fullHydrated = false;
    if (!preview) {
      try {
        const full = await History.get(String(resumeId || ""));
        if (full) {
          fullHydrated = true;
          e = {
            ...(e as any),
            ...(full as any),
            resume: (full as any)?.resume || (e as any)?.resume,
          } as SavedEntry;
        }
      } catch (error) {
        console.warn("[HistoryPage] resume hydration failed", error);
      }
      if (statusOf(e) !== "in_progress") {
        await loadHistory().catch(() => {});
        window.alert("Cette partie est terminée et ne peut pas être reprise.");
        return;
      }
    }

    if(isAxeRecord(e)){go("axe_local_play",{precisionSport:"axethrowing",resumeId:String(resumeId)});return;}
    if(isTenpinRecord(e)){
      if(preview){go("bowling_tenpin_detail",{precisionSport:"bowling",matchId:String(resumeId)});return;}
      if(!fullHydrated){window.alert("Sauvegarde Ten-pin indisponible.");return;}
      go("bowling_tenpin_play",{precisionSport:"bowling",resumeId:String(resumeId)});return;
    }

    // P12: never open a new game when a legacy snapshot is incomplete.
    if (["shanghai","capital","molkky","cricket"].includes(String((e as any).kind)) && statusOf(e)==="in_progress") {
      const full:any=e;
      if (full.kind === "molkky" && full.resume?.state?.config && !full.resume?.route) full.resume={...full.resume,route:"molkky_play",config:full.resume.state.config};
      if (preview) { window.alert("Utilise Reprendre pour ouvrir cette partie en cours."); return; }
      if (!fullHydrated || !validP12Resume(full)) { window.alert("Cette ancienne sauvegarde ne contient pas un état complet de reprise. Elle est conservée dans l’historique."); return; }
    }
    if ((e as any).kind === "challenge" && (e as any).resume?.version === 12 && (preview || !fullHydrated || !validP12Arcade(e))) { window.alert("Cette partie doit être rechargée depuis un checkpoint complet pour être reprise."); return; }
    // Reprise universelle opt-in : tout moteur peut enregistrer resume.route
    // dans son record Historique. HistoryPage n'a alors plus besoin d'un patch
    // spécifique pour ce mode.
    {
      const anyE: any = e as any;
      const payload: any = anyE?.decoded || (anyE?.payload && typeof anyE.payload === "object" ? anyE.payload : {}) || {};
      const explicitResumeRoute = String(anyE?.resume?.route || payload?.resumeRoute || anyE?.game?.resumeRoute || "").trim();
      if (explicitResumeRoute && statusOf(e) === "in_progress") {
        const config = anyE?.resume?.config || payload?.config || anyE?.summary?.config || null;
        const snapshot = anyE?.resume?.state || payload?.stateSnapshot || payload?.state || payload?.snapshot || null;
        const resumeModeId = String(anyE?.resume?.modeId || snapshot?.modeId || anyE?.modeId || anyE?.game?.modeId || baseMode(e) || "");
        if(!preview&&["game_170_play","happy_mille_play"].includes(explicitResumeRoute)&&config?.competition?.tournamentId&&config?.competition?.matchId){
          go("tournament_match_play",{tournamentId:config.competition.tournamentId,matchId:config.competition.matchId});return;
        }
        const params = { rec: e, resumeId, config, snapshot, mode: resumeModeId || baseMode(e), gameId: resumeModeId || undefined, from: preview ? "history_preview" : "history", preview: !!preview };
        const ok = safeGo([explicitResumeRoute], params);
        if (!ok) go(explicitResumeRoute as any, params);
        return;
      }
    }

    // TOP 10 / MORPION : les archives V132-V136 n'avaient pas encore resume.route.
    // Elles ont néanmoins un checkpoint sous resume.livePayload. Reprendre le
    // moteur concerné avec l'identité originale, jamais par le fallback X01.
    const historyMode = normalizeToken(baseMode(e));
    if (historyMode === "top10" || historyMode === "tictactoe") {
      const route = historyMode === "top10" ? "top_10_play" : "tic_tac_toe_play";
      go(route as any, {
        rec: e, resumeId, config: (e as any)?.resume?.config || (e as any)?.payload?.config || null,
        mode: historyMode === "top10" ? "top_10" : "tic_tac_toe",
        from: preview ? "history_preview" : "history", preview: !!preview,
      });
      return;
    }

    // GOLF
    if (baseMode(e) === "golf") {
      const ok = safeGo(["golf_play", "golf"], {
        rec: e,
        resumeId,
        from: preview ? "history_preview" : "history",
        preview: !!preview,
        mode: "golf",
        config: (e as any)?.payload?.config ?? (e as any)?.decoded?.config ?? null,
      });
      if (!ok) {
        go("golf_play", {
          rec: e,
          resumeId,
          from: preview ? "history_preview" : "history",
          preview: !!preview,
          mode: "golf",
          config: (e as any)?.payload?.config ?? (e as any)?.decoded?.config ?? null,
        });
      }
      return;
    }

    if (isKillerEntry(e)) {
      safeGo(["killer_play", "killer"], {
        resumeId,
        from: preview ? "history_preview" : "history",
        preview: !!preview,
        mode: "killer",
      });
      return;
    }

    if (isShanghaiEntry(e)) {
      const ok = safeGo(["shanghai_play", "shanghai"], {
        resumeId,
        from: preview ? "history_preview" : "history",
        preview: !!preview,
        mode: "shanghai",
      });
      if (!ok) {
        go("x01_play_v3", {
          resumeId,
          from: preview ? "history_preview" : "history",
          mode: baseMode(e),
          preview: !!preview,
        });
      }
      return;
    }

    if (isBatardEntry(e)) {
      safeGo(["batard_play", "batard"], {
        resumeId,
        from: preview ? "history_preview" : "history",
        preview: !!preview,
        mode: "batard",
      });
      return;
    }

    // DARTS PÉTANQUE · PLUS PRÈS DU CENTRE : reprise exacte avec sa config dédiée.
    if (["closest_center", "closestcenter"].includes(normalizeToken(baseMode(e)))) {
      let full:any=e;
      try { const loaded=await History.get(String(resumeId||e.id||"")); if(loaded) full={...(e as any),...(loaded as any)}; } catch {}
      const st=(full as any)?.resume?.state || (full as any)?.payload?.stateSnapshot || {};
      const config=st?.cfg || (full as any)?.config || (full as any)?.payload?.config || {
        players:(full as any)?.players || [],
        rounds:(full as any)?.game?.rounds || (full as any)?.summary?.rounds || 3,
        teamMode:!!(full as any)?.game?.teamMode,
        pointsMode:(full as any)?.game?.pointsMode || "top5",
        inputMode:(full as any)?.game?.inputMode || (full as any)?.summary?.inputMode || "camera",
      };
      go("closest_center_play", { rec:full, resumeId, config, from:preview?"history_preview":"history", preview:!!preview });
      return;
    }

    const inferredMode = inferGameFilterKey(e, "darts");

    // WAVE61 : reprise générique de TOUS les modes du catalogue mutualisé.
    // Le record contient config + stateSnapshot + volée brouillon ; aucun mapping
    // individuel n'est nécessaire pour les 65+ modes Wave61.
    {
      let recForResume: any = e;
      const lightPayload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null) || {};
      const lightState: any = (e as any)?.resume?.state || lightPayload?.stateSnapshot || lightPayload?.state || null;
      const looksWave61 = (e as any)?.resume?.mode === "wave61" || lightState?.mode === "wave61";
      if (looksWave61 && statusOf(e) === "in_progress") {
        try {
          const full = await History.get(String(resumeId || (e as any)?.id || (e as any)?.matchId || ""));
          if (full) recForResume = { ...(e as any), ...(full as any), resume: (full as any)?.resume || (e as any)?.resume };
        } catch (error) {
          console.warn("[HistoryPage] Wave61 resume hydration failed", error);
        }
        const payload: any = (recForResume as any)?.decoded || ((recForResume as any)?.payload && typeof (recForResume as any).payload === "object" ? (recForResume as any).payload : null) || {};
        const snapshot: any = (recForResume as any)?.resume?.state || payload?.stateSnapshot || payload?.state || null;
        const modeId = String((recForResume as any)?.resume?.modeId || snapshot?.modeId || (recForResume as any)?.modeId || (recForResume as any)?.game?.modeId || inferredMode || "");
        const config = (recForResume as any)?.resume?.config || payload?.config || snapshot?.config || (recForResume as any)?.summary?.config || null;
        if (modeId && snapshot?.mode === "wave61") {
          const params = { rec: recForResume, resumeId, gameId: modeId, config, snapshot, mode: modeId, from: preview ? "history_preview" : "history", preview: !!preview };
          const ok = safeGo(["wave61_play"], params);
          if (!ok) go("wave61_play", params);
          return;
        }
      }
    }

    // CHALLENGE : reprise exacte à n'importe quel moment (config + journal de touches + joueur/tour actif).
    if (isChallengeHistoryEntry(e) && statusOf(e) === "in_progress") {
      let recForResume:any=e;
      try { const full=await History.get(String(resumeId||e.id||'')); if(full) recForResume={...(e as any),...(full as any),resume:(full as any)?.resume||(e as any)?.resume}; } catch(error){ console.warn('[HistoryPage] Challenge resume hydration failed',error); }
      const payload:any=(recForResume as any)?.decoded||((recForResume as any)?.payload&&typeof (recForResume as any).payload==='object'?(recForResume as any).payload:null)||{};
      const config=(recForResume as any)?.resume?.config||payload?.config||(recForResume as any)?.summary?.config||null;
      const snapshot=(recForResume as any)?.resume?.state||(recForResume as any)?.resume?.livePayload?.state||payload?.state||payload?.snapshot||{log:payload?.entries||[]};
      const params={rec:recForResume,resumeId,config,snapshot,mode:'challenge',from:preview?'history_preview':'history',preview:!!preview};
      const ok=safeGo(['challenge_play'],params); if(!ok) go('challenge_play',params); return;
    }

    // GROS 6 : reprise exacte du snapshot de partie (vies, tour, cible, volée et historique).
    if ((isGros6Entry(e) || ["gros6", "big6"].includes(normalizeToken(inferredMode))) && statusOf(e) === "in_progress") {
      const payload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null) || {};
      const config = (e as any)?.resume?.config || payload?.config || (e as any)?.summary?.config || null;
      const snapshot = (e as any)?.resume?.state || payload?.state || payload?.snapshot || null;
      const ok = safeGo(["gros_6_play"], { rec: e, resumeId, config, snapshot, mode: "gros_6", from: preview ? "history_preview" : "history", preview: !!preview });
      if (!ok) go("gros_6_play", { rec: e, resumeId, config, snapshot, mode: "gros_6", from: preview ? "history_preview" : "history", preview: !!preview });
      return;
    }

    // DARTS POKER : reprise exacte du marché, des mains, pouvoirs, volées et manche active.
    if ((isDartsPokerHistoryEntry(e) || normalizeToken(baseMode(e)) === "dartspoker" || normalizeToken(inferredMode) === "dartspoker") && statusOf(e) === "in_progress") {
      const payload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null);
      const config = payload?.config || (e as any)?.resume?.config || (e as any)?.summary?.config || null;
      const ok = safeGo(["darts_poker_play"], {
        rec: e, resumeId, config, mode: "darts_poker",
        from: preview ? "history_preview" : "history", preview: !!preview,
      });
      if (!ok) go("darts_poker_play", { rec: e, resumeId, config, mode: "darts_poker", from: preview ? "history_preview" : "history", preview: !!preview });
      return;
    }

    // DARTS FOOTBALL : reprise exacte du terrain, de la possession, du score et de la volée active.
    if ((isFootballEntry(e) || normalizeToken(baseMode(e)) === "football" || normalizeToken(inferredMode) === "football") && statusOf(e) === "in_progress") {
      const payload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null);
      const config = payload?.config || (e as any)?.resume?.config || (e as any)?.summary?.config || null;
      const ok = safeGo(["football_play"], {
        rec: e, resumeId, config, mode: "football",
        from: preview ? "history_preview" : "history", preview: !!preview,
      });
      if (!ok) go("football_play", { rec: e, resumeId, config, mode: "football", from: preview ? "history_preview" : "history", preview: !!preview });
      return;
    }

    // OCEAN CONTROL : reprise exacte de la flotte, des tirs, du sonar et de la manche active.
    if (isOceanControlEntry(e) && statusOf(e) === "in_progress") {
      const payload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null);
      const config = payload?.config || (e as any)?.resume?.config || (e as any)?.summary?.config || null;
      const ok = safeGo(["ocean_control_play"], {
        rec: e, resumeId, config, mode: "ocean_control",
        from: preview ? "history_preview" : "history", preview: !!preview,
      });
      if (!ok) go("ocean_control_play", { rec: e, resumeId, config, mode: "ocean_control", from: preview ? "history_preview" : "history", preview: !!preview });
      return;
    }

    // CARGO : reprise exacte du camion, des contrats, séries, équipes et volées.
    if (isCargoEntry(e)) {
      let recForResume: any = e;
      try {
        const hydrated = await hydrateSavedEntry(e);
        if (hydrated) recForResume = hydrated;
      } catch (error) {
        console.warn("[HistoryPage] Cargo resume hydration failed", error);
      }
      const payload: any = (recForResume as any)?.decoded || ((recForResume as any)?.payload && typeof (recForResume as any).payload === "object" ? (recForResume as any).payload : null) || {};
      const config = (recForResume as any)?.resume?.config || payload?.config || (recForResume as any)?.summary?.config || null;
      const snapshot = (recForResume as any)?.resume?.state || payload?.stateSnapshot || payload?.state || payload?.snapshot || null;
      const params = {
        rec: recForResume, resumeId, config, snapshot, mode: "cargo",
        from: preview ? "history_preview" : "history", preview: !!preview,
      };
      const ok = safeGo(["cargo_play"], params);
      if (!ok) go("cargo_play", params);
      return;
    }

    // MODES DARTS RÉCENTS : reprise exacte du snapshot de partie.
    // Le mapping explicite évite tout fallback X01 et garantit que PENDU /
    // MENTEUR / CRADOS reviennent sur leur moteur dédié après fermeture/crash.
    {
      const rawMode = normalizeToken(inferredMode || baseMode(e));
      const routeByMode: Record<string, string> = {
        // Modes récents
        castle: "castle_play",
        gotcha: "gotcha_play",
        harehounds: "hare_hounds_play",
        hare_hounds: "hare_hounds_play",
        pendu: "pendu_play",
        menteur: "menteur_play",
        crados: "crados_play",
        fiftyonebyfive: "fifty_one_by_five_play",
        fifty_one_by_five: "fifty_one_by_five_play",
        "51by5": "fifty_one_by_five_play",
        "51_by_5": "fifty_one_by_five_play",
        looper: "looper_play",
        callthree: "call_three_play",
        call_three: "call_three_play",
        steeplechase: "steeplechase_play",
        ptithun: "ptit_hun_play",
        ptit_hun: "ptit_hun_play",
        // Modes historiques : une carte EN COURS doit toujours revenir au moteur
        // qui l'a créée, jamais tomber sur le fallback X01.
        battleroyale: "battle_royale_play",
        battle_royale: "battle_royale_play",
        warfare: "warfare_play",
        fivelives: "five_lives_play",
        five_lives: "five_lives_play",
        chase: "five_lives_play",
        les5vies: "five_lives_play",
        scram: "scram_play",
        baseball: "baseball_play",
        attrapemoi: "attrape_moi_play",
        attrape_moi: "attrape_moi_play",
        president: "president_play",
        bobs27: "bobs_27_play",
        bobs_27: "bobs_27_play",
        halveit: "halve_it_play",
        halve_it: "halve_it_play",
        splitscore: "halve_it_play",
        shooter: "shooter_play",
        dartsracer: "darts_racer_play",
        darts_racer: "darts_racer_play",
        mariokart: "darts_racer_play",
        mario_kart: "darts_racer_play",
        prisoner: "prisoner_play",
        capital: "capital_play",
        territories: "departements_play",
        territoires: "departements_play",
        departements: "departements_play",
        bowling: "bowling_play",
        superbull: "super_bull_play",
        super_bull: "super_bull_play",
        game_170: "game_170_play",
        game170: "game_170_play",
        v170: "game_170_play",
        "170": "game_170_play",
        jdc: "jdc_play",
        happy_mille: "happy_mille_play",
        happymille: "happy_mille_play",
      };
      const canonicalByMode: Record<string, string> = {
        harehounds: "hare_hounds",
        fiftyonebyfive: "fifty_one_by_five",
        "51by5": "fifty_one_by_five",
        "51_by_5": "fifty_one_by_five",
        callthree: "call_three",
        ptithun: "ptit_hun",
        battleroyale: "battle_royale",
        fivelives: "five_lives",
        les5vies: "five_lives",
        attrapemoi: "attrape_moi",
        bobs27: "bobs_27",
        halveit: "halve_it",
        dartsracer: "darts_racer",
        mariokart: "darts_racer",
        mario_kart: "darts_racer",
        territories: "departements",
        territoires: "departements",
        superbull: "super_bull",
        game170: "game_170",
        v170: "game_170",
        "170": "game_170",
        happymille: "happy_mille",
      };
      const newModeRoute = routeByMode[rawMode] || null;
      if (newModeRoute && statusOf(e) === "in_progress") {
        // Pour CRADOS et les nouveaux moteurs, recharge la ligne IndexedDB complète
        // au clic avant la navigation. Cela évite de reprendre une carte UI légère
        // dont le snapshot aurait été retardé ou absent du cache Historique.
        let recForResume: any = e;
        try {
          const full = await History.get(String(resumeId || (e as any)?.id || (e as any)?.matchId || ""));
          if (full) recForResume = { ...(e as any), ...(full as any), resume: (full as any)?.resume || (e as any)?.resume };
        } catch (error) {
          console.warn("[HistoryPage] full resume hydration failed", error);
        }
        const payload: any = (recForResume as any)?.decoded || ((recForResume as any)?.payload && typeof (recForResume as any).payload === "object" ? (recForResume as any).payload : null) || {};
        const livePayload: any = (recForResume as any)?.resume?.livePayload || {};
        const config = (recForResume as any)?.resume?.config || payload?.config || livePayload?.config || (recForResume as any)?.summary?.config || null;
        const snapshot = (recForResume as any)?.resume?.state || livePayload?.stateSnapshot || livePayload?.state || payload?.stateSnapshot || payload?.state || null;
        const mode = canonicalByMode[rawMode] || rawMode;
        const params = { rec: recForResume, resumeId, config, snapshot, mode, from: preview ? "history_preview" : "history", preview: !!preview };
        const ok = safeGo([newModeRoute], params);
        if (!ok) go(newModeRoute, params);
        return;
      }
    }

    // LOTERIE : une partie `in_progress` possède désormais un snapshot complet
    // (cartons révélés, tour actif, darts en cours, événements et config). Elle doit
    // revenir dans LoteriePlay, jamais dans le résumé générique / X01.
    if (normalizeToken(baseMode(e)) === "loterie" || normalizeToken(inferredMode) === "loterie") {
      const payload: any = (e as any)?.decoded || ((e as any)?.payload && typeof (e as any).payload === "object" ? (e as any).payload : null);
      const config = payload?.config || (e as any)?.resume?.config || (e as any)?.summary?.config || null;
      const ok = safeGo(["loterie_play"], {
        rec: e, resumeId, config, mode: "loterie",
        from: preview ? "history_preview" : "history", preview: !!preview,
      });
      if (!ok) go("loterie_play", { rec: e, resumeId, config, mode: "loterie", from: preview ? "history_preview" : "history", preview: !!preview });
      return;
    }

    if (isDartsFirefighterHistoryEntry(e) && statusOf(e) === "in_progress") {
      const config = (e as any)?.resume?.config || (e as any)?.payload?.config || (e as any)?.summary?.config || null;
      go("darts_firefighter_play", {
        rec: e,
        resumeId,
        config,
        mode: "darts_firefighter",
        from: preview ? "history_preview" : "history",
        preview: !!preview,
      });
      return;
    }

    if ((!preview || ["game170","v170","170","happymille","jdc"].includes(normalizeToken(baseMode(e)))) && (isGenericDartsSummaryMode(baseMode(e)) || isGenericDartsSummaryMode(inferredMode))) {
      const isJdc = [baseMode(e), inferredMode].some(v=>normalizeToken(v)==="jdc");
      go("darts_mode_summary", { rec: isJdc ? await hydrateSavedEntry(e) : e, resumeId, from: "history", mode: isJdc ? "jdc" : inferredMode || baseMode(e) });
      return;
    }

    go("x01_play_v3", {
      resumeId,
      rec: e,
      payload: (e as any)?.payload ?? (e as any)?.decoded ?? null,
      from: preview ? "history_preview" : "history",
      mode: baseMode(e),
      preview: !!preview,
    });
  }

  async function goStats(e: SavedEntry, section?: "decisive") {
    if(isAxeRecord(e)){go("axe_local_play",{precisionSport:"axethrowing",matchId:String(e.resumeId||matchLink(e)||e.id)});return;}
    if(isTenpinRecord(e)){go("bowling_tenpin_detail",{precisionSport:"bowling",matchId:String(e.resumeId||matchLink(e)||e.id)});return;}
    // PATCH hydrate history full record
    try {
      const wantedId = String((e as any)?.id || (e as any)?.matchId || (e as any)?.resumeId || "");
      const wantedResume = String((e as any)?.resumeId || matchLink(e) || wantedId || "");
      const loaded = (wantedId && (await (History as any)?.get?.(wantedId))) || (wantedResume && wantedResume !== wantedId && (await (History as any)?.get?.(wantedResume))) || null;
      if (loaded && typeof loaded === "object" && !(statusOf(e) === "finished" && statusOf(loaded) !== "finished")) {
        const ePayloadRaw = (e as any).payload;
        const loadedPayloadRaw = (loaded as any).payload;
        const ePayload = ePayloadRaw && typeof ePayloadRaw === "object" && !Array.isArray(ePayloadRaw) ? ePayloadRaw : {};
        const loadedPayload = loadedPayloadRaw && typeof loadedPayloadRaw === "object" && !Array.isArray(loadedPayloadRaw) ? loadedPayloadRaw : {};
        const payload = { ...ePayload, ...loadedPayload };
        const payloadSummary = (payload as any)?.summary && typeof (payload as any).summary === "object" ? (payload as any).summary : {};
        const headerSummary = (((e as any).summary && typeof (e as any).summary === "object") ? (e as any).summary : {});
        const loadedSummary = (((loaded as any).summary && typeof (loaded as any).summary === "object") ? (loaded as any).summary : {});

        // CRITIQUE HISTORIQUE X01 : le header/list peut être léger et contenir
        // des compteurs à 0. Le payload détaillé doit gagner sur le header.
        const pressure = readX01RecordFinishPressure({payload:loadedPayload,summary:loadedSummary,decoded:(loaded as any).decoded,compact:(loaded as any).compact,proFinishPressureV1:readX01RecordFinishPressure(e)});
        const aimed=readArchivedDoubleStats(payloadSummary?.proDoubleStatsV1??loadedSummary?.proDoubleStatsV1??(loaded as any).decoded?.summary?.proDoubleStatsV1??(loaded as any).compact?.d?.xd??headerSummary?.proDoubleStatsV1);
        const summary = { ...headerSummary, ...loadedSummary, ...payloadSummary, ...(pressure?{proFinishPressureV1:pressure}:{}), ...(aimed?{proDoubleStatsV1:aimed}:{}) };
        const players = Array.isArray((payload as any).players) && (payload as any).players.length ? (payload as any).players : Array.isArray((loaded as any).players) && (loaded as any).players.length ? (loaded as any).players : (e as any).players;

        // FIX HISTORIQUE X01 : on remonte explicitement les volées complètes au
        // niveau racine du record envoyé à X01End. La carte historique transporte
        // parfois un summary léger, et certains merge payload/header gardent les
        // compteurs à 0. En mettant visitHistory ici, X01End recalcule les stats
        // depuis la même source que le résumé live.
        const firstNonEmptyArray = (...arrs: any[]) => arrs.find((a) => Array.isArray(a) && a.length > 0) || [];
        const richVisitHistory = firstNonEmptyArray(
          (payload as any).visitHistory,
          (payload as any).visitsHistory,
          (payload as any).__legStats?.visits,
          (payload as any).summary?.visitHistory,
          (payload as any).summary?.visitsHistory,
          (payload as any).summary?.__legStats?.visits,
          (loaded as any).visitHistory,
          (loaded as any).visitsHistory,
          (loaded as any).__legStats?.visits,
          (loaded as any).summary?.visitHistory,
          (loaded as any).summary?.visitsHistory,
          (e as any).visitHistory,
          (e as any).visitsHistory,
          (e as any).summary?.visitHistory,
          (e as any).summary?.visitsHistory
        );

        e = {
          ...(e as any),
          ...(loaded as any),
          payload: { ...payload, summary, visitHistory: richVisitHistory, visitsHistory: richVisitHistory, __legStats: { ...((payload as any).__legStats || {}), visits: richVisitHistory } },
          summary: { ...summary, visitHistory: richVisitHistory, visitsHistory: richVisitHistory, __legStats: { ...((summary as any).__legStats || {}), visits: richVisitHistory } },
          players,
          visitHistory: richVisitHistory,
          visitsHistory: richVisitHistory,
          __legStats: { ...((loaded as any).__legStats || {}), visits: richVisitHistory },
        } as any;
      }
    } catch (err) { console.warn("[HistoryPage] goStats hydrate failed", err); }
    const resumeId = e.resumeId || matchLink(e) || e.id;

    const m = baseMode(e);
    const inferredMode = inferGameFilterKey(e, "darts");
    // CAPITAL V161 : « VOIR STATS » ouvre la fiche DU MATCH sauvegardé,
    // et non les statistiques globales d'un profil ni le PLAY.
    if (statusOf(e) !== "in_progress" && (normalizeToken(m) === "capital" || normalizeToken(inferredMode) === "capital")) {
      setCapitalHistoryDetail(e);
      return;
    }
    const sportKey = inferSportKey(e);

    // Sports hors Darts : le bouton Voir stats doit ouvrir leur historique/statistiques
    // dédié, jamais le fallback X01.
    if (sportKey === "petanque") {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("petanque_stats_history", { focusMatchId: matchId, matchId, rec: full, from: "history" });
      return;
    }
    if (sportKey === "pingpong") {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("pingpong_stats_history", { focusMatchId: matchId, matchId, rec: full, from: "history" });
      return;
    }
    if (sportKey === "molkky") {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("molkky_stats_history", { focusMatchId: matchId, matchId, rec: full, from: "history" });
      return;
    }

    // ✅ DARTS PÉTANQUE · PLUS PRÈS DU CENTRE : fiche dédiée, jamais le fallback X01.
    if (["closest_center", "closestcenter"].includes(normalizeToken(m)) || ["closest_center", "closestcenter"].includes(normalizeToken(inferredMode))) {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("closest_center_history_detail", { matchId, focusMatchId:matchId, rec:full, from:"history" });
      return;
    }

    // ✅ BABY-FOOT : ouvrir la vraie fiche Baby-Foot, jamais X01.
    if (isBabyFootEntry(e)) {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || resumeId || "");
      go("babyfoot_end" as any, {
        matchId,
        focusMatchId: matchId,
        matchPayload: full,
        rec: full,
        from: "history",
      });
      return;
    }

    // ✅ GROS 6 : tableau de bord dédié.
    if (isGros6Entry(e) || ["gros6", "big6"].includes(normalizeToken(m)) || ["gros6", "big6"].includes(normalizeToken(inferredMode))) {
      const wid = (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const winnerType = String((e.summary as any)?.winnerType || (e as any)?.winnerType || (e as any)?.payload?.summary?.winnerType || "");
      const allPlayers = (Array.isArray((e as any)?.players) && (e as any).players.length ? (e as any).players : ((e as any)?.payload?.players || []));
      const winnerPlayerId = winnerType === "team" && wid
        ? allPlayers.find((p: any) => String(p?.teamId || "") === String(wid))?.id || null
        : wid;
      const firstPlayerId = winnerPlayerId || (allPlayers.length ? getId(allPlayers[0]) : null) || null;
      go("statsHub", { tab: "stats", initialStatsSubTab: "gros_6", initialPlayerId: firstPlayerId, playerId: firstPlayerId, matchId: e.id, resumeId, from: "history" });
      return;
    }

    // ✅ CHALLENGE : réutilise EXACTEMENT la carte STATS DÉTAILLÉES de ChallengePlay.
    // Le record a été hydraté juste au-dessus : on lui redonne donc le journal de
    // touches et la config complète au lieu d'ouvrir le résumé agrégé StatsHub.
    if (m === "challenge" || inferredMode === "challenge") {
      const payload: any = (e as any)?.decoded || (((e as any)?.payload && typeof (e as any).payload === "object") ? (e as any).payload : {}) || {};
      const livePayload: any = (e as any)?.resume?.livePayload || {};
      const config = (e as any)?.resume?.config || payload?.config || livePayload?.config || (e as any)?.summary?.config || null;
      const snapshot = (e as any)?.resume?.state || livePayload?.state || payload?.state || payload?.snapshot || {
        log: payload?.entries || payload?.events || [],
        entries: payload?.entries || payload?.events || [],
      };
      go("challenge_play", {
        rec: e,
        resumeId,
        config,
        snapshot,
        mode: "challenge",
        from: "history",
        historyStatsOnly: true,
      });
      return;
    }

    // ✅ DARTS POKER : tableau dédié avec mains, combinaisons, cartes et pouvoirs.
    if (isDartsPokerHistoryEntry(e) || m === "darts_poker" || inferredMode === "darts_poker") {
      const firstPlayerId = (e.players && e.players.length ? getId(e.players[0]) : null) || (e as any)?.payload?.players?.[0]?.id || null;
      go("statsHub", {
        tab: "stats",
        initialStatsSubTab: "darts_poker",
        initialPlayerId: firstPlayerId,
        playerId: firstPlayerId,
        matchId: e.id,
        resumeId,
        from: "history",
      });
      return;
    }

    // ✅ DARTS FOOTBALL : tableau dédié des buts, tirs, arrêts et interceptions.
    if (isFootballEntry(e) || m === "football" || m === "football_darts" || inferredMode === "football") {
      const wid = (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const firstPlayerId = wid || (e.players && e.players.length ? getId(e.players[0]) : null) || (e as any)?.payload?.players?.[0]?.id || null;
      go("statsHub", {
        tab: "stats", initialStatsSubTab: "football", initialPlayerId: firstPlayerId, playerId: firstPlayerId,
        matchId: e.id, resumeId, from: "history",
      });
      return;
    }

    // ✅ OCEAN CONTROL : tableau dédié de flotte, précision et efficacité tactique.
    if (isOceanControlEntry(e) || m === "ocean_control" || m === "oceancontrol" || inferredMode === "ocean_control") {
      const wid = (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const firstPlayerId = wid || (e.players && e.players.length ? getId(e.players[0]) : null) || (e as any)?.payload?.players?.[0]?.id || null;
      go("statsHub", {
        tab: "stats", initialStatsSubTab: "ocean_control", initialPlayerId: firstPlayerId, playerId: firstPlayerId,
        matchId: e.id, resumeId, from: "history",
      });
      return;
    }

    // ✅ CARGO : panneau dédié dans le centre de statistiques.
    if (isCargoEntry(e) || m === "cargo" || inferredMode === "cargo") {
      const wid = (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const firstPlayerId = wid || (e.players && e.players.length ? getId(e.players[0]) : null) || (e as any)?.payload?.players?.[0]?.id || null;
      go("statsHub", {
        tab: "stats", initialStatsSubTab: "cargo", initialPlayerId: firstPlayerId, playerId: firstPlayerId,
        matchId: e.id, resumeId, from: "history",
      });
      return;
    }

    // ✅ LOTERIE : panneau dédié dans le centre de statistiques
    if (m === "loterie" || inferredMode === "loterie") {
      const wid = (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const winnerPlayerIds = (e.summary as any)?.winnerPlayerIds || (e as any)?.winnerPlayerIds || (e as any)?.payload?.winnerPlayerIds || [];
      const realWinnerPlayerId = Array.isArray(winnerPlayerIds) && winnerPlayerIds.length ? String(winnerPlayerIds[0]) : null;
      const loterieTeamPools = [(e.summary as any)?.teams, (e.summary as any)?.rankings, (e as any)?.teams, (e as any)?.payload?.stats?.teams].filter(Array.isArray) as any[];
      const winnerTeamRow = loterieTeamPools.flat().find((row: any) => [row?.id, row?.entityId, row?.teamId].map((v: any) => String(v ?? "")).includes(String(wid ?? "")));
      const legacyWinnerMemberId = winnerTeamRow && Array.isArray(winnerTeamRow?.memberIds || winnerTeamRow?.playerIds || winnerTeamRow?.players)
        ? String((winnerTeamRow.memberIds || winnerTeamRow.playerIds || winnerTeamRow.players)[0] || "") || null
        : null;
      const rawFirstPlayerId = e.players && e.players.length ? getId(e.players[0]) : null;
      const firstRealPlayerId = rawFirstPlayerId && !String(rawFirstPlayerId).startsWith("team:") ? rawFirstPlayerId : null;
      const firstPlayerId = realWinnerPlayerId || legacyWinnerMemberId || firstRealPlayerId || (String(wid || "").startsWith("team:") ? null : wid) || null;
      go("statsHub", {
        tab: "stats",
        initialStatsSubTab: "loterie",
        initialPlayerId: firstPlayerId,
        playerId: firstPlayerId,
        matchId: e.id,
        resumeId,
        from: "history",
      });
      return;
    }

    // ✅ DARTS FIREFIGHTER : ouvrir le tableau de bord dédié.
    if (isDartsFirefighterHistoryEntry(e) || m === "darts_firefighter" || inferredMode === "darts_firefighter") {
      const firstPlayerId = (e.players && e.players.length ? getId(e.players[0]) : null) || (e as any)?.payload?.players?.[0]?.id || null;
      go("statsHub", {
        tab: "stats",
        initialStatsSubTab: "darts_firefighter",
        initialPlayerId: firstPlayerId,
        playerId: firstPlayerId,
        matchId: e.id,
        resumeId,
        from: "history",
      });
      return;
    }

    // ✅ VARIANTES CRICKET : Historique -> vraie fiche du match joué.
    if (isCricketVariantMode(m) || isCricketVariantMode(inferredMode)) {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("cricket_match_detail", {
        matchId,
        rec: full,
        resumeId,
        from: "history",
        cricketVariant: inferredMode || m,
      });
      return;
    }

    // ✅ MODES DARTS DÉDIÉS : résumé propre, jamais X01
    if (isGenericDartsSummaryMode(m) || isGenericDartsSummaryMode(inferredMode)) {
      const isJdc = [baseMode(e), inferredMode].some(v=>normalizeToken(v)==="jdc");
      go("darts_mode_summary", { rec: isJdc ? await hydrateSavedEntry(e) : e, resumeId, from: "history", mode: isJdc ? "jdc" : inferredMode || m });
      return;
    }

    // ✅ BATARD
    if (isBatardEntry(e)) {
      const wid =
        (e.summary && ((e.summary as any).winnerId || (e.summary as any)?.result?.winnerId)) || (e as any)?.winnerId || null;
      const firstPlayerId = wid || (e.players && e.players.length ? getId(e.players[0]) : null) || null;
      try {
        go("statsHub", {
          tab: "batard",
          initialStatsSubTab: "batard",
          initialPlayerId: firstPlayerId,
          playerId: firstPlayerId,
          matchId: e.id,
          resumeId,
          from: "history",
        });
        return;
      } catch {}
      try {
        go("stats", { tab: "batard", profileId: firstPlayerId });
      } catch {}
      return;
    }

    // ✅ CRICKET : ouvrir le détail de CETTE partie, pas le dashboard global.
    if (m === "cricket") {
      const full = await hydrateSavedEntry(e);
      const matchId = String((full as any)?.id || (full as any)?.matchId || e.id || resumeId || "");
      go("cricket_match_detail", {
        matchId,
        rec: full,
        resumeId,
        from: "history",
      });
      return;
    }

    // ✅ KILLER
    if (isKillerEntry(e)) {
      go("killer_summary", { rec: e, resumeId, from: "history" });
      return;
    }

    // ✅ SHANGHAI
    if (isShanghaiEntry(e)) {
      const ok = safeGo(["shanghai_end", "shanghai_summary", "stats_shanghai_match"], {
        rec: e,
        resumeId,
        from: "history",
      });
      if (!ok) {
        go("x01_end", { rec: e, resumeId, showEnd: true, from: "history", __forcedMode: "shanghai" });
      }
      return;
    }

    // ✅ GOLF
    if (m === "golf") {
      try {
        go("statsDetail", {
          store,
          rec: e,
          matchId: e.id,
          from: "history",
        });
        return;
      } catch {}

      try {
        go("golfMatchStats", {
          record: e,
          matchId: e.id,
          from: "history",
        });
        return;
      } catch {}

      try {
        go("stats", { tab: "golf" });
      } catch {}
      return;
    }

    // ✅ FALLBACK X01
    go("x01_end", { rec: e, resumeId, from: "history", section });
  }


  // Fond "tôle inox brossée" + teinte sport
  function metalBackground(color: string) {
    const c = color || theme.primary;
    // Petit bruit (SVG turbulence) pour casser le côté "trop propre"
    const noiseSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180">` +
      `<filter id="n">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>` +
      `<feColorMatrix type="saturate" values="0"/>` +
      `</filter>` +
      `<rect width="180" height="180" filter="url(#n)" opacity="0.18"/>` +
      `</svg>`;
    const noiseUri = `url("data:image/svg+xml,${encodeURIComponent(noiseSvg)}")`;

    // Base acier "brossé" sans rayures apparentes + reflets + teinte sport
    return (
      `radial-gradient(120% 90% at 10% 10%, rgba(255,255,255,0.22), rgba(255,255,255,0) 60%),` +
      `radial-gradient(90% 70% at 85% 0%, rgba(255,255,255,0.18), rgba(255,255,255,0) 55%),` +
      `linear-gradient(180deg, rgba(255,255,255,0.12), rgba(0,0,0,0) 38%, rgba(0,0,0,0.28)),` +
      // teinte sport (subtile)
      `linear-gradient(160deg, ${c}14, rgba(0,0,0,0.80) 62%, ${c}10),` +
      noiseUri
    );
  }

  function sportLogoForKind(kind: string) {
    const k = String(kind || "").toLowerCase();
    if (k === BOWLING_TENPIN) return logoBowling;
    if (k.includes("ping")) return logoPingPong;
    if (k.includes("closest_center") || k.includes("closestcenter") || k.includes("dartspetanque")) return logoDarts;
    if (k.includes("petanque")) return logoPetanque;
    if (k.includes("babyfoot")) return logoBabyfoot;
    // darts family
    if (k.includes("x01") || k.includes("cricket") || k.includes("killer") || k.includes("shanghai") || k.includes("golf") || k.includes("darts")) return logoDarts;
    return logoDarts;
  }

  function sportCardStyle(color: string) {
    const c = color || theme.primary;
    return {
      ...S.card,
      background: metalBackground(c),
      border: `1px solid ${c}55`,
      boxShadow: `0 14px 30px rgba(0,0,0,.45), 0 0 18px ${c}22`,
    } as any;
  }

  const historyTickerSrc = lang === "fr" ? tickerHistoriqueFr : tickerHistoryEn;

  return (
    <div className="mss-history-page" style={S.page}>
      {showTopTicker ? (
        <PageHeader
          left={bowlingOnly?<BackDot onClick={()=>returnSection==="home"?go("home",{precisionSport:"bowling"}):returnSection==="games"||returnSection==="favorites"?go("games",{precisionSport:"bowling",precisionSection:returnSection}):go("stats",{precisionSport:"bowling"})}/>:undefined}
          tickerSrc={historyTickerSrc}
          tickerAlt={lang === "fr" ? "Historique" : "History"}
          tickerHeight={92}
          tickerFit="contain"
          tickerEdgeFade="strong"
          tickerBottomGap={14}
        />
      ) : null}

      <div className="mss-history-workspace">
      <section className="mss-history-controls">
      {sport === "darts" && <BridgeHistoryViews profileId={store.activeProfileId} offlineProfileId={store.activeProfileId}/>} 
      <div className="mss-history-kpis">
        {([
          ["all", "Toutes", "Toutes", kpiCounts.all, theme.primary],
          ["done", "Terminées", "Terminées", kpiCounts.done, theme.primary],
          ["running", "En cours", "En cours", kpiCounts.running, theme.danger],
          ["quick", "Rapides", "Parties rapides", kpiCounts.quick, "#52f5b2"],
          ["competitions", "Compét.", "Compétitions", kpiCounts.competitions, "#e887b7"],
          ["inbox", bowlingOnly?"Importées":"Reçues", bowlingOnly?"Parties Bowling importées localement":"Parties reçues (hors filtres)", inboxCount, theme.primary],
        ] as const).filter(([key])=>!bowlingOnly || key!=="competitions").map(([key, label, title, count, color]) => (
          <button key={key} type="button" className="mss-history-kpi" aria-pressed={tab === key} title={title}
            aria-label={`${title} : ${count}`} style={{ "--mss-kpi-color": color } as React.CSSProperties}
            onClick={() => { if (key === "competitions") setCompetitionSelection(""); setTab(key); }}>
            <span className="mss-history-kpi-label">{label}</span><strong>{count}</strong>
          </button>
        ))}
      </div>

      {tab==="competitions" && competitionSelection ? <button type="button" onClick={()=>setCompetitionSelection("")}>← Toutes les compétitions · {competitionGroups.find(g=>g.id===competitionSelection)?.name}</button>:null}
      <div className="mss-history-toolbar" style={S.toolbar}>
        <button
          type="button"
          aria-label={loading ? "Chargement de l'historique" : "Recharger l'historique"}
          title={loading ? "Chargement..." : "Recharger"}
          style={S.toolIconBtn(false, loading)}
          onClick={() => loadHistory()}
          disabled={loading}
        >
          <Icon.Refresh />
        </button>

        <button
          type="button"
          aria-label="Importer une partie ou restaurer tout l'historique"
          title="Importer / restaurer (.json)"
          style={S.toolIconBtn(false, historyTransferBusy === "import")}
          onClick={handleImportClick}
          disabled={!!historyTransferBusy}
        >
          <Icon.Import />
        </button>

        <button
          type="button"
          aria-label="Exporter tout l'historique"
          title="Exporter tout l'historique dans un fichier"
          style={S.toolIconBtn(false, historyTransferBusy === "export")}
          onClick={handleExportAllHistory}
          disabled={!!historyTransferBusy}
        >
          <Icon.Export />
        </button>

        {tab !== "inbox" && (
          <div className="mss-history-filter-wrap" style={S.filterPopoverWrap}>
            <button
              type="button"
              aria-label="Filtrer l'historique"
              title="Filtrer"
              style={S.toolIconBtn(false, filterOpen || gameFilter !== "all" || cargoParticipantFilter !== "all" || playerFilter !== "all")}
              onClick={() => setFilterOpen((v) => !v)}
            >
              <Icon.Filter />
            </button>

            {filterOpen && (
              <div className="mss-history-filter-panel" style={S.filterPanel}>
                <div style={S.filterTabs}>
                  <button
                    type="button"
                    aria-label="Filtrer par jeu"
                    title="Jeux"
                    style={S.filterTabBtn(filterMode === "games")}
                    onClick={() => setFilterMode("games")}
                  >
                    <Icon.Gamepad />
                  </button>
                  <button
                    type="button"
                    aria-label="Filtrer par joueur"
                    title="Joueurs"
                    style={S.filterTabBtn(filterMode === "players")}
                    onClick={() => setFilterMode("players")}
                  >
                    <Icon.User />
                  </button>
                </div>

                <div style={S.filterDropdown}>
                  {filterMode === "games" ? (
                    <>
                      <button
                        type="button"
                        style={S.filterChip(gameFilter === "all", theme.primary)}
                        onClick={() => setGameFilter("all")}
                        title="Afficher tous les jeux"
                      >
                        Tous les jeux <span style={S.chipCount}>{sportFilterOptionsSource.length}</span>
                      </button>
                      {gameOptions.map((g) => {
                        const n = sportFilterOptionsSource.filter((e) => inferGameFilterKey(e, sport as SportId) === g.key).length;
                        return (
                          <button
                            type="button"
                            key={g.key}
                            style={S.filterChip(gameFilter === g.key, theme.primary)}
                            onClick={() => setGameFilter(g.key)}
                            title={`Afficher seulement ${g.label}`}
                          >
                            {g.label} <span style={S.chipCount}>{n}</span>
                          </button>
                        );
                      })}
                      {gameFilter === "cargo" ? (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.08)", display: "grid", gap: 6 }}>
                          <div style={{ color: "rgba(255,255,255,.48)", fontSize: 8, fontWeight: 900, letterSpacing: .55 }}>FORMAT CARGO</div>
                          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                            {([
                              ["all", "Tous"],
                              ["solo", "Solo"],
                              ["multi", "Multi"],
                              ["teams", "Équipes"],
                            ] as [CargoParticipantFilter, string][]).map(([key, label]) => {
                              const count = sportFilterOptionsSource.filter((entry) => isCargoEntry(entry) && (key === "all" || cargoParticipantKind(entry) === key)).length;
                              return <button key={key} type="button" style={S.filterChip(cargoParticipantFilter === key, "#ff9b42")} onClick={() => setCargoParticipantFilter(key)} title={`Filtrer CARGO : ${label}`}>{label} <span style={S.chipCount}>{count}</span></button>;
                            })}
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        style={S.filterChip(playerFilter === "all", theme.primary)}
                        onClick={() => setPlayerFilter("all")}
                        title="Afficher tous les joueurs"
                      >
                        Tous les joueurs
                      </button>
                      {playerOptions.map((p) => (
                        <button
                          type="button"
                          key={p.id}
                          style={S.filterChip(playerFilter === p.id, theme.primary)}
                          onClick={() => setPlayerFilter(p.id)}
                          title={`Afficher seulement ${p.label}`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab !== "inbox" && tab !== "quick" && (
          <button
            type="button"
            aria-label="Vider tout l'historique"
            title="Vider tout l'historique"
            style={S.toolIconBtn(true, false)}
            onClick={handleClearHistory}
          >
            <Icon.Trash />
          </button>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: "none" }}
          onChange={async (e: any) => {
            const f = e?.target?.files?.[0];
            e.target.value = "";
            if (!f) return;
            await handleImportFile(f);
          }}
        />
      </div>

      {tab !== "inbox" && (
        <>
          <div className="mss-history-periods" style={S.filtersRow}>
            {([
              ["all", "ALL", "Historique courant (moins d’un an)"], ["today", "J", "Aujourd’hui"],
              ["week", "S", "7 derniers jours, aujourd’hui inclus"], ["month", "M", "Mois en cours"],
              ["year", "A", "Année en cours"], ["archives", "", "Archives — parties d’un an ou plus"],
            ] as const).map(([key, label, title]) => (
              <button type="button" key={key} className={key === "archives" ? "mss-history-archive-filter" : undefined} aria-pressed={sub === key} aria-label={title} title={title}
                style={S.filterBtn(sub === key)} onClick={() => setSub(key)}>{key === "archives" ? <Icon.Archive aria-hidden="true" /> : label}</button>
            ))}
          </div>
        </>
      )}

      </section>
      <div ref={historyListRef} className="mss-history-list mss-history-paged-list" style={S.list}>
        <nav className="mss-history-pager" aria-label="Pagination historique">
          <button type="button" aria-label="Première page" disabled={pageWindow.page === 0} onClick={() => changeHistoryPage(0)}>«</button>
          <button type="button" aria-label="Page précédente" disabled={pageWindow.page === 0} onClick={() => changeHistoryPage(pageWindow.page - 1)}>‹</button>
          <label className="mss-history-page-select">Page <select aria-label="Aller à la page" value={pageWindow.page} onChange={e => changeHistoryPage(Number(e.target.value))}>
            {Array.from({ length: pageWindow.pageCount }, (_, index) => <option key={index} value={index}>{index + 1}</option>)}
          </select> / {pageWindow.pageCount}</label>
          <button type="button" aria-label="Page suivante" disabled={pageWindow.page >= pageWindow.pageCount - 1} onClick={() => changeHistoryPage(pageWindow.page + 1)}>›</button>
          <button type="button" aria-label="Dernière page" disabled={pageWindow.page >= pageWindow.pageCount - 1} onClick={() => changeHistoryPage(pageWindow.pageCount - 1)}>»</button>
        </nav>
        {groupOverview ? <div className="mss-history-page-rows">{filteredCompetitionGroups.length ? filteredCompetitionGroups.slice(pageWindow.start, pageWindow.end).map(g => <button type="button" key={g.id} onClick={() => setCompetitionSelection(g.id)} className="mss-history-competition-row" style={S.filterBtn(false)}>🏆 {g.name} · {g.count} partie(s) →</button>) : <div>Aucune partie de compétition pour ces filtres.</div>}</div> : tab === "inbox" ? (
          <div>
            {inboxLoading ? (
              <div style={{ opacity: 0.7, textAlign: "center", marginTop: 20 }}>Chargement...</div>
            ) : inboxCount === 0 ? (
              <div style={{ opacity: 0.7, textAlign: "center", marginTop: 20 }}>
                Aucune partie reçue.
              </div>
            ) : (
              <>
                {pageWindow.start < inboxCloud.length && (
                  <div style={{ marginBottom: 10, opacity: 0.85, display: "flex", alignItems: "center", gap: 8 }}>
                    <Icon.Inbox /> Reçues (ONLINE)
                  </div>
                )}
                {inboxCloud.slice(pageWindow.start, pageWindow.end).map((row) => {
                  const c = getModeColor({ kind: row.packet?.kind || row.kind, game: { mode: row.packet?.kind || row.kind } } as any);
                  return (
                    <div key={row.id} style={sportCardStyle(c)}>
                      <img src={sportLogoForKind(row.packet?.kind || row.kind)} style={S.watermarkLogo} />
                      <div style={S.rowBetween}>
                        <div style={{ display: "flex", gap: 8 }}>
                          <span style={{ padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: c + "22", border: `1px solid ${c}99`, color: c }}>
                            {(row.packet?.summary?.title || row.kind || "MATCH").toUpperCase()}
                          </span>
                          <span style={{ padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.18)", color: theme.primary }}>
                            Reçue
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: theme.primary }}>{fmtDate(row.created_at)}</span>
                      </div>

                      <div style={{ marginTop: 8, fontSize: 12, color: "rgba(255,255,255,0.9)" }}>
                        {packetPreviewLine(row.packet)}
                      </div>

                      <div style={S.pillRow}>
                        <div style={{ ...S.pill, ...S.pillGold }} onClick={() => acceptCloud(row)}>
                          <Icon.Check /> Accepter
                        </div>
                        <div style={{ ...S.pill, ...S.pillDanger }} onClick={() => refuseCloud(row)}>
                          <Icon.X /> Refuser
                        </div>
                      </div>
                    </div>
                  );
                })}

                {pageWindow.start >= inboxCloud.length && inboxLocal.length > 0 && (
                  <div style={{ margin: "14px 0 10px", opacity: 0.85, display: "flex", alignItems: "center", gap: 8 }}>
                    <Icon.Inbox /> Reçues (LOCAL)
                  </div>
                )}
                {inboxLocal.slice(Math.max(0, pageWindow.start - inboxCloud.length), Math.max(0, pageWindow.end - inboxCloud.length)).map((it) => {
                  const kind = it.packet?.kind || "match";
                  const c = getModeColor({ kind, game: { mode: kind } } as any);
                  return (
                    <div key={it.id} style={sportCardStyle(c)}>
                      <img src={sportLogoForKind(it.packet?.kind || it.packet?.summary?.title || "match")} style={S.watermarkLogo} />
                      <div style={S.rowBetween}>
                        <div style={{ display: "flex", gap: 8 }}>
                          <span style={{ padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: c + "22", border: `1px solid ${c}99`, color: c }}>
                            {(it.packet?.summary?.title || kind).toUpperCase()}
                          </span>
                          <span style={{ padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.18)", color: theme.primary }}>
                            Importée
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: theme.primary }}>{fmtDate(it.receivedAt)}</span>
                      </div>

                      <div style={{ marginTop: 8, fontSize: 12, color: "rgba(255,255,255,0.9)" }}>
                        {packetPreviewLine(it.packet)}
                      </div>

                      <div style={S.pillRow}>
                        <div style={{ ...S.pill, ...S.pillGold }} onClick={() => acceptLocal(it)}>
                          <Icon.Check /> Accepter
                        </div>
                        <div style={{ ...S.pill, ...S.pillDanger }} onClick={() => refuseLocal(it)}>
                          <Icon.X /> Refuser
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
	        ) : (
	          filtered.length === 0 ? (
              loading && items.length === 0 ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {[0, 1, 2].map((index) => (
                    <div
                      key={`history-skeleton-${index}`}
                      style={{
                        ...(S.card as React.CSSProperties),
                        boxShadow: "none",
                        minHeight: 56,
                        opacity: 0.58 - index * 0.08,
                        display: "grid",
                        alignContent: "center",
                        gap: 12,
                      }}
                    >
                      <div style={{ width: "42%", height: 14, borderRadius: 999, background: "rgba(255,255,255,.14)" }} />
                      <div style={{ width: "78%", height: 18, borderRadius: 999, background: "rgba(255,255,255,.1)" }} />
                      <div style={{ width: "58%", height: 14, borderRadius: 999, background: "rgba(255,255,255,.08)" }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mss-history-empty">{sub === "today" ? "Aucune partie aujourd’hui." : sub === "week" ? "Aucune partie sur les 7 derniers jours." : sub === "archives" ? "Aucune partie archivée pour ces filtres." : "Aucune partie pour ces filtres."}{sub !== "all" && <button type="button" onClick={() => setSub("all")}>Voir l’historique courant</button>}</div>
              )
	          ) : (
              <div className="mss-history-page-rows">
	            {visibleFiltered.map((row, index) => {
              const summary = compactSummaries[index];
              if (!summary) return null;
              const expanded = expandedHistoryKey === summary.key;
              return (
                <div key={summary.key} className="mss-history-compact-item">
                  <HistoryCompactRow summary={summary} expanded={expanded} onToggle={toggleHistoryCard} lang={lang} />
                  {expanded ? createPortal(
                    <div className="mss-history-page mss-history-detail-overlay" onClick={() => setExpandedHistoryKey(null)}>
                    <div className="mss-history-expanded-card mss-history-detail-panel" role="dialog" aria-modal="true" aria-label={summary.mode} style={{ background: theme.bg, color: theme.text }} onClick={event => event.stopPropagation()}>
                      {(() => {
                        const entry = expandedHistoryEntry && historyCompactKey(expandedHistoryEntry) === summary.key ? expandedHistoryEntry : row;
                        const exit = historyIsX01Like(entry) ? historyX01OutLabel(entry) : "";
                        const ticker = compactTickerBackground(entry, lang);
                        return <div className="mss-history-detail-heading">
                          <strong className="mss-history-detail-parameters" style={{color:theme.primary}}>{modeLabel(entry)}{exit ? ` · ${exit}` : ""}</strong>
                          {ticker && <img className="mss-history-detail-ticker" src={ticker} alt="" decoding="async" />}
                          <button type="button" autoFocus aria-label="Fermer la partie" onClick={() => setExpandedHistoryKey(null)}>×</button>
                        </div>;
                      })()}
                      {expandedHistoryLoading && <div role="status" className="mss-history-detail-loading">{lang === "fr" ? "Chargement de la partie…" : "Loading match…"}</div>}
                      {(() => {
            const e = expandedHistoryEntry && historyCompactKey(expandedHistoryEntry) === summary.key ? expandedHistoryEntry : row;
            const inProg = statusOf(e) === "in_progress";
            // TOP 10 / MORPION: completed games may be inspected on their original
            // scoreboard, but their state is always read-only.
            const canPreview = inProg || ["top10", "tictactoe"].includes(normalizeToken(baseMode(e)));
            const quickParty = isQuickPartyRecord(e);
            const quickParticipants = quickParty ? quickPartyParticipants(e) : [];
            const key = e.matchId || e.id || matchLink(e);
            const canShowVisits = !inProg && isX01HistoryRecord(e);
            const historyVisits = expandedHistoryVisits && canShowVisits ? buildX01HistoryVisits(e) : [];
            const historyPlayersById = expandedHistoryVisits && canShowVisits ? buildHistoryPlayersById(e, store) : {};
            const historyHideDartDetails = isVisitScoreHistoryRecord(e) || historyVisits.some(isVisitScoreHistoryVisit);

            return (
              <ScaledCard key={key} baseStyle={sportCardStyle(getModeColor(e))}>
                <img src={sportLogoForKind(baseMode(e) || e.kind)} style={S.watermarkLogo} />
                <div style={{ ...S.rowBetween, alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", minWidth: 0, flex: "1 1 220px" }}>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 800,
                        background: `linear-gradient(180deg, ${getModeColor(e)}55, rgba(10,10,10,0.92))`,
                        border: `1px solid ${getModeColor(e)}`,
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,.18), 0 0 12px ${getModeColor(e)}33`,
                        color: getModeColor(e),
                        textShadow: "0 0 4px rgba(0,0,0,0.6)",
                      }}
                    >
                      {modeLabel(e)}
                    </span>

                    {(e as any).historyArchiveDetail ? (
                      <span title="Données originales conservées dans le format compact ou le checkpoint. Le détail complet peut manquer." style={{ padding: "4px 10px", borderRadius: 999, fontSize: 10, border: "1px solid #d6a64a", color: "#f6d28a" }}>
                        {(e as any).historyArchiveDetail === "checkpoint" ? "REPRISE ARCHIVÉE" : "ARCHIVE COMPACTE"}
                      </span>
                    ) : null}
                    {quickParty ? (
                      <span style={{ padding: "4px 10px", borderRadius: 999, fontSize: 10, fontWeight: 950, background: "rgba(82,245,178,.10)", border: "1px solid rgba(82,245,178,.7)", color: "#baffdf" }}>
                        ⚡ PARTIE RAPIDE
                      </span>
                    ) : null}

                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 800,
                        background: inProg ? "linear-gradient(180deg, rgba(255,60,80,.36), rgba(10,10,10,.92))" : `linear-gradient(180deg, ${getModeColor(e)}4d, rgba(10,10,10,0.92))`,
                        border: "1px solid " + (inProg ? theme.danger : getModeColor(e)),
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,.16), 0 0 12px ${(inProg ? theme.danger : getModeColor(e))}33`,
                        color: inProg ? theme.danger : getModeColor(e),
                        textShadow: "0 0 4px rgba(0,0,0,0.6)",
                      }}
                    >
                      {inProg ? "En cours" : "Terminé"}
                    </span>
                  </div>
                  <span style={{ fontSize: 10.5, color: theme.primary, flex: "0 0 auto", marginLeft: "auto", whiteSpace: "nowrap" }}>{fmtDate(historyPlayedAt(e))}</span>
                </div>

                <div style={{ marginTop: 8, fontSize: 11.5, lineHeight: 1.4, color: "rgba(255,255,255,0.9)", fontWeight: 800, whiteSpace: "normal", overflowWrap: "anywhere" }}>
                  <HistoryResultSummary e={e} store={store} lang={lang} />
                  {!inProg&&canShowVisits&&<X01MatchAchievementPanel compact map={readX01Achievements(e)?.byPlayer} players={getAllEntryPlayers(e).map((p:any,_,roster)=>{const id=getId(p);return {id,name:getName(p),matchColor:x01RecordPlayerColors(e,roster.map(getId))[id],medallionProfile:historyMedallionProfile(e,p,store,quickPartyProfileLinks(e))};})}/>}
                </div>

                <div style={{ ...S.rowBetween, marginTop: 10, gap: 8, alignItems: "center" }}>
                  {quickParty ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, minWidth: 0, flex: "1 1 auto" }}>
                      {quickParticipants.slice(0, 10).map((participant: any, index: number) => {
                        const pid = String(participant?.temporaryPlayerId || participant?.id || `p${index + 1}`);
                        const name = String(participant?.name || `J${index + 1}`);
                        const linkedId = quickPartyProfileLinks(e)[pid];
                        return (
                          <span key={pid} style={{ minHeight: 28, padding: "5px 8px", borderRadius: 999, display: "inline-flex", alignItems: "center", gap: 5, background: linkedId ? "rgba(82,245,178,.12)" : "rgba(255,255,255,.06)", border: `1px solid ${linkedId ? "rgba(82,245,178,.48)" : "rgba(255,255,255,.12)"}`, color: linkedId ? "#baffdf" : "rgba(255,255,255,.84)", fontSize: 10, fontWeight: 900 }}>
                            <b>{`J${index + 1}`}</b>{name !== `J${index + 1}` ? <span style={{ opacity: .86 }}>{name}</span> : null}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ ...S.avatars, minWidth: 0, flex: "1 1 auto" }}>
                      {getHistoryAvatarPlayersInFinalOrder(e).slice(0, 6).map((p, i) => {
                        const profile = historyMedallionProfile(e, p, store, quickPartyProfileLinks(e));
                        return (
                          <div key={i} style={{ ...S.avWrap, marginLeft: i === 0 ? 0 : -8 }}>
                            <ProfileAvatar
                              profile={profile}
                              size={42}
                              showStars={false}
                              noFrame
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}


                </div>

                <div style={{ marginTop: 12, position: "relative", zIndex: 20, display: "grid", gap: 8, width: "100%", maxWidth: "100%" }}>
                  {inProg ? <HistoryLiveConflictNotice id={String(e.id || "")} /> : null}
                  {inProg || quickParty ? <div style={{ display: "grid", gridTemplateColumns: inProg && quickParty ? "repeat(2, minmax(0,1fr))" : "minmax(0,1fr)", gap: 7, minWidth: 0 }}>
                    {inProg ? (
                      <button type="button" style={{ ...(S.primaryAction as React.CSSProperties), maxWidth: "none", width: "100%", minHeight: 40 }} onClick={(event) => { event.stopPropagation(); setExpandedHistoryKey(null); void goResume(e, false); }}>
                        <Icon.Play /> REPRENDRE
                      </button>
                    ) : null}

                    {quickParty ? (
                      <button
                        type="button"
                        onClick={(event) => { event.stopPropagation(); setExpandedHistoryKey(null); openQuickProfileLinks(e); }}
                        style={{ ...(S.primaryAction as React.CSSProperties), maxWidth: "none", width: "100%", minHeight: 40, border: "1px solid rgba(82,245,178,.65)", color: "#baffdf", background: "rgba(82,245,178,.08)", fontSize: 9.5, lineHeight: 1.15, whiteSpace: "normal" }}
                      >
                        ASSOCIER PROFILS {Object.keys(quickPartyProfileLinks(e)).length}/{quickParticipants.length}
                      </button>
                    ) : null}
                  </div> : null}

                  <div className="mss-history-main-actions">
                    <button type="button" onClick={() => { setExpandedHistoryKey(null); void goStats(e); }}><Icon.Eye /><span>{lang === "fr" ? "Détails" : "Details"}</span></button>
                    <button type="button" onClick={() => void handleShare(e)}><Icon.Share /><span>{lang === "fr" ? "Partager" : "Share"}</span></button>
                    <button type="button" className="mss-history-delete-action" onClick={() => void handleDelete(row)}><Icon.Trash /><span>{lang === "fr" ? "Supprimer" : "Delete"}</span></button>
                  </div>

                  <button type="button" className="mss-history-more-action" aria-expanded={expandedHistoryTools} onClick={() => setExpandedHistoryTools(v => !v)}>{lang === "fr" ? "Autres actions" : "More actions"} {expandedHistoryTools ? "⌃" : "⌄"}</button>
                  {expandedHistoryTools ? <>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${(canPreview ? 3 : 2) - (bowlingOnly ? 1 : 0)}, minmax(0,1fr))`, gap: 7, width: "100%", minWidth: 0 }}>
                    {canPreview ? (
                      <button type="button" style={{ ...(S.iconBtn as React.CSSProperties), width: "100%" }} onClick={(event) => { event.stopPropagation(); setExpandedHistoryKey(null); void goResume(e, true); }} title="Aperçu sans reprendre">
                        <Icon.Eye />
                      </button>
                    ) : null}
                    <button type="button" style={{ ...(S.iconBtn as React.CSSProperties), width: "100%" }} onClick={(event) => { event.stopPropagation(); void handleExportMatchFile(e); }} title="Enregistrer le fichier dans Téléchargements">
                      <Icon.Export />
                    </button>
                    {!bowlingOnly&&<button type="button" style={{ ...(S.iconBtn as React.CSSProperties), width: "100%" }} onClick={(event) => { event.stopPropagation(); setExpandedHistoryKey(null); void handleSendToFriend(e); }} title="Envoyer directement à un ami">
                      <Icon.Send />
                    </button>}
                  </div>
                  {!inProg && (
                    <div style={{ width: '100%', marginTop: 6, padding: '8px 8px 6px', borderRadius: 12,
                      border: '1px solid #40556c', background: 'linear-gradient(180deg,#101b28,#09111c)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                        <span style={{ color: '#ff8f9d', fontSize: 10, fontWeight: 1000, letterSpacing: '.5px' }}>RAPPORT DE PARTIE</span>
                        {historyReportBusy && historyReportEntry?.id === e.id ? (
                          <span style={{ color: '#93b9d8', fontSize: 10, fontWeight: 800 }}>Préparation…</span>
                        ) : null}
                      </div>
                      <ChallengeReportActions
                        compact
                        busy={historyReportBusy && historyReportEntry?.id === e.id}
                        onExport={(format) => { setExpandedHistoryKey(null); void handleHistoryCardReport(e, format); }}
                      />
                    </div>
                  )}
                  </> : null}
                </div>

                {canShowVisits ? <button type="button" className="mss-history-more-action" aria-expanded={expandedHistoryVisits} onClick={() => setExpandedHistoryVisits(v => !v)}>{lang === "fr" ? "Historique des volées / scores" : "Visit / score history"} {expandedHistoryVisits ? "⌃" : "⌄"}</button> : null}
                {expandedHistoryVisits && canShowVisits ? (historyVisits.length > 0 ? (
                  <HistoryX01VisitsBlock visits={historyVisits} playersById={historyPlayersById} hideDartDetails={historyHideDartDetails} />
                ) : <div className="mss-history-detail-loading">{lang === "fr" ? "Aucune volée détaillée disponible." : "No detailed visits available."}</div>) : null}
              </ScaledCard>
            );
                      })()}
                    </div></div>, document.body
                  ) : null}
                </div>
              );
	            })}
              </div>
	          )
        )}
      </div>

      </div>

      {quickLinkEntry ? (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: "fixed", inset: 0, zIndex: 10020, background: "rgba(0,0,0,.78)", display: "grid", placeItems: "center", padding: 14 }}
          onClick={() => !quickLinkBusy && setQuickLinkEntry(null)}
        >
          <div
            style={{ width: "min(620px,100%)", maxHeight: "86vh", overflow: "auto", borderRadius: 22, border: "1px solid rgba(82,245,178,.62)", background: "linear-gradient(180deg,#11181a,#070a0c)", color: "#fff", padding: 15, boxShadow: "0 20px 60px rgba(0,0,0,.55)" }}
            onClick={(ev) => ev.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ fontWeight: 1000, color: "#baffdf", fontSize: 18 }}>⚡ ASSOCIER LES JOUEURS</div>
                <div style={{ fontSize: 11, opacity: .62, marginTop: 3 }}>La partie reste dans PARTIES RAPIDES tant que tu ne valides pas le transfert.</div>
              </div>
              <button type="button" disabled={quickLinkBusy} onClick={() => setQuickLinkEntry(null)} style={{ ...S.toolIconBtn(false, false), width: 38, height: 38 }}>×</button>
            </div>

            <div style={{ display: "grid", gap: 9, marginTop: 14 }}>
              {quickPartyParticipants(quickLinkEntry).map((participant: any, index: number) => {
                const tempId = String(participant.temporaryPlayerId || participant.id);
                const linked = String(quickLinks[tempId] || "");
                const profiles = (Array.isArray(storeRef.current?.profiles) ? storeRef.current.profiles : []).filter((p: any) => !p?.isBot);
                return (
                  <div key={tempId} style={{ border: "1px solid rgba(255,255,255,.09)", background: "rgba(255,255,255,.035)", borderRadius: 14, padding: 10, display: "grid", gridTemplateColumns: "minmax(90px,.8fr) minmax(160px,1.4fr)", gap: 9, alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 9, opacity: .46, fontWeight: 900 }}>JOUEUR RAPIDE {index + 1}</div>
                      <div style={{ fontWeight: 950 }}>{participant.name || `J${index + 1}`}</div>
                    </div>
                    <select
                      value={linked}
                      onChange={(ev) => setQuickLinks((prev) => ({ ...prev, [tempId]: ev.target.value }))}
                      style={{ width: "100%", minHeight: 42, borderRadius: 11, border: `1px solid ${linked ? "rgba(82,245,178,.6)" : "rgba(255,255,255,.14)"}`, background: "#111619", color: "#fff", padding: "7px 10px", fontWeight: 850 }}
                    >
                      <option value="">— Choisir un profil —</option>
                      {profiles.map((profile: any) => {
                        const usedElsewhere = Object.entries(quickLinks).some(([otherTempId, profileId]) => otherTempId !== tempId && String(profileId) === String(profile.id));
                        return <option key={profile.id} value={profile.id} disabled={usedElsewhere}>{profile.name || "Profil"}{usedElsewhere ? " · déjà associé" : ""}</option>;
                      })}
                    </select>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
              <button
                type="button"
                disabled={quickLinkBusy}
                onClick={async () => {
                  await persistQuickProfileLinks();
                  go("profiles", { autoCreate: true, returnTo: { tab: "statsHub", params: { tab: "history" } } });
                }}
                style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(255,255,255,.16)", background: "rgba(255,255,255,.05)", color: "#fff", fontWeight: 900 }}
              >
                + CRÉER UN PROFIL
              </button>
              <button type="button" disabled={quickLinkBusy} onClick={() => void persistQuickProfileLinks()} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(82,245,178,.45)", background: "rgba(82,245,178,.07)", color: "#baffdf", fontWeight: 950 }}>
                ENREGISTRER LES ASSOCIATIONS
              </button>
              <button
                type="button"
                disabled={quickLinkBusy || quickPartyParticipants(quickLinkEntry).some((p: any) => !quickLinks[String(p.temporaryPlayerId || p.id)])}
                onClick={() => void transferQuickPartyToProfiles()}
                style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(255,202,87,.65)", background: "rgba(255,202,87,.10)", color: "#ffe5a0", fontWeight: 1000, opacity: quickPartyParticipants(quickLinkEntry).some((p: any) => !quickLinks[String(p.temporaryPlayerId || p.id)]) ? .45 : 1 }}
              >
                {quickLinkBusy ? "TRANSFERT…" : "TRANSFÉRER VERS L’HISTORIQUE"}
              </button>
            </div>
            <div style={{ marginTop: 9, textAlign: "center", fontSize: 10, opacity: .5 }}>
              {Object.keys(quickLinks).filter((id) => quickLinks[id]).length}/{quickPartyParticipants(quickLinkEntry).length} joueur(s) associé(s)
            </div>
          </div>
        </div>
      ) : null}

      {(historyReportError || historyReportInfo) && <div role={historyReportError ? "alert" : "status"}
        style={{position:"fixed",zIndex:240000,bottom:"max(18px, env(safe-area-inset-bottom))",left:"50%",transform:"translateX(-50%)",width:"min(92vw,540px)",padding:"12px 42px 12px 14px",background:historyReportError?"#3b2119":"#183428",border:`1px solid ${historyReportError?"#ff9b6b":"#7be8ae"}`,color:"#fff5e5",borderRadius:14,boxShadow:"0 12px 35px rgba(0,0,0,.6)",fontSize:12,lineHeight:1.5}}>
        {historyReportError || historyReportInfo}
        <button type="button" aria-label="Fermer la notification du rapport" onClick={() => {setHistoryReportError("");setHistoryReportInfo("");}}
          style={{position:"absolute",top:5,right:8,color:"#fff",background:"transparent",border:0,fontSize:24,cursor:"pointer"}}>×</button>
      </div>}
      <ChallengeReportShareDialog open={historyShareOpen} busy={historyReportBusy} error={historyShareError}
        onClose={()=>setHistoryShareOpen(false)} onShare={format=>void handleChallengeHistoryReport(format,true)}/>
      <ChallengeReportPreview result={historyExportPreview} onClose={()=>setHistoryExportPreview(null)}
        onDownload={()=>{try{if(historyReport)downloadChallengeFile(historyReport,historyFormatRef.current);}catch(error){setHistoryReportError(String((error as Error)?.message||error));}setHistoryExportPreview(null);}}/>
      <CapitalHistoryMatchDetail record={capitalHistoryDetail}
        onClose={() => setCapitalHistoryDetail(null)}
        reportBusy={historyReportBusy}
        onExport={(format) => {
          const entry = capitalHistoryDetail;
          setCapitalHistoryDetail(null);
          if (entry) void handleHistoryCardReport(entry, format);
        }} />
      {!bowlingOnly&&friendShareEntry ? (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.72)",
            display: "grid",
            placeItems: "center",
            padding: 14,
          }}
          onClick={() => !friendShareSending && setFriendShareEntry(null)}
        >
          <div
            style={{
              width: "min(520px, 100%)",
              maxHeight: "82vh",
              overflow: "auto",
              borderRadius: 20,
              border: `1px solid ${theme.primary}88`,
              background: "linear-gradient(180deg, rgba(16,20,24,0.98), rgba(5,8,10,0.98))",
              boxShadow: `0 0 28px ${theme.primary}44`,
              padding: 14,
              color: theme.text,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
              <div>
                <div style={{ color: theme.primary, fontWeight: 950, letterSpacing: 0.4 }}>Envoyer à un ami</div>
                <div style={{ fontSize: 12, opacity: 0.72 }}>Partage direct avec acceptation côté ami.</div>
              </div>
              <button
                type="button"
                disabled={!!friendShareSending}
                onClick={() => setFriendShareEntry(null)}
                style={{ ...S.toolIconBtn(false, false), width: 38, height: 38 }}
                aria-label="Fermer"
              >
                <Icon.X />
              </button>
            </div>

            <textarea
              value={friendShareMessage}
              onChange={(e) => setFriendShareMessage((e.target as HTMLTextAreaElement).value)}
              placeholder="Message optionnel…"
              maxLength={500}
              style={{
                width: "100%",
                minHeight: 70,
                resize: "vertical",
                borderRadius: 14,
                border: `1px solid ${theme.borderSoft || "rgba(255,255,255,.16)"}`,
                background: "rgba(255,255,255,0.06)",
                color: theme.text,
                padding: 10,
                outline: "none",
                marginBottom: 10,
                boxSizing: "border-box",
              }}
            />

            {friendShareLoading ? (
              <div style={{ opacity: 0.75, padding: 12, textAlign: "center" }}>Chargement des amis…</div>
            ) : friendShareFriends.length === 0 ? (
              <div style={{ opacity: 0.75, padding: 12, textAlign: "center" }}>
                Aucun ami disponible. Ajoute d'abord un ami dans ONLINE / AMIS.
              </div>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {friendShareFriends.map((f: any) => {
                  const id = String(f?.userId || f?.id || "");
                  const name = f?.displayName || f?.nickname || f?.name || "Ami";
                  const avatar = f?.avatarUrl || null;
                  const sending = friendShareSending === id;
                  const playedThisMatch = friendShareParticipantIds.includes(id);
                  const avatarFallback = makeAvatarPlaceholderDataUrl(name, id);
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!!friendShareSending}
                      onClick={() => sendFriendShare(f)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        border: `1px solid ${theme.primary}55`,
                        borderRadius: 16,
                        padding: "10px 12px",
                        background: sending ? `${theme.primary}22` : "rgba(255,255,255,0.055)",
                        color: theme.text,
                        cursor: friendShareSending ? "wait" : "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ width: 38, height: 38, borderRadius: "50%", overflow: "hidden", border: `1px solid ${theme.primary}66`, display: "grid", placeItems: "center", flex: "0 0 auto" }}>
                        <img
                          src={avatar || avatarFallback}
                          alt={name}
                          onError={(event) => { event.currentTarget.src = avatarFallback; }}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 900, color: theme.primary }}>{name}</div>
                        <div style={{ fontSize: 11, opacity: playedThisMatch ? 0.95 : 0.7, color: playedThisMatch ? theme.primary : undefined, fontWeight: playedThisMatch ? 850 : 500 }}>
                          {playedThisMatch ? "A joué cette partie · raccourci" : (f?.status === "online" ? "En ligne" : "Ami")}
                        </div>
                      </div>
                      <span style={{ fontWeight: 900 }}>{sending ? "Envoi…" : (playedThisMatch ? "Partager" : "Envoyer")}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}


/* ---------- X01 visit history block (carte historique) ---------- */
type HistoryVisitRow = {
  idx: number;
  legNo: number;
  playerId: string;
  darts: Array<{ v: number; mult: number }>;
  scoreBefore: number;
  scoreAfter: number;
  bust: boolean;
  finish: boolean;
  scoreInputMode?: string;
  visitScoreInput?: number | string;
};

type HistoryPlayerLite = { id: string; name: string; matchColor?:string; avatarDataUrl?: string | null };

function isVisitScoreHistoryRecord(e: any): boolean {
  const roots = [
    e,
    e?.summary,
    e?.payload,
    e?.payload?.summary,
    e?.resume,
    e?.resume?.config,
    e?.payload?.config,
    e?.config,
    e?.payload?.payload,
    e?.payload?.payload?.summary,
  ].filter(Boolean);

  return roots.some((root: any) => {
    const mode = String(root?.scoreInputMethod ?? root?.scoreInputMode ?? root?.scoreInputDefaultMethod ?? root?.inputMode ?? "").toLowerCase();
    return mode === "visit_score" || mode === "score_visit" || mode === "visit-score" || root?.isVisitScoreInput === true || root?.hideSegmentStats === true || root?.statsDetailAvailable === false;
  });
}

function isVisitScoreHistoryVisit(v: any): boolean {
  return String(v?.scoreInputMode || "").toLowerCase() === "visit_score" || v?.visitScoreInput != null || (Array.isArray(v?.darts) && v.darts.some((d: any) => d?.source === "visit_score" || d?.scoreInputMode === "visit_score" || d?.visitScoreInput != null));
}

function isX01HistoryRecord(e: any) {
  const raw = [e?.kind, e?.mode, e?.game?.mode, e?.payload?.kind, e?.payload?.mode, e?.summary?.kind, e?.summary?.mode]
    .map((x) => String(x || "").toLowerCase())
    .join(" ");
  return /x01|301|501|701|901|1001|leg/.test(raw) || String(modeLabel(e) || "").toLowerCase().includes("x01");
}

function buildHistoryPlayersById(e: any, store: any): Record<string, HistoryPlayerLite> {
  const arr: any[] = Array.isArray(e?.players) && e.players.length
    ? e.players
    : Array.isArray(e?.payload?.players) && e.payload.players.length
    ? e.payload.players
    : Array.isArray(e?.summary?.players) ? e.summary.players : [];
  const out: Record<string, HistoryPlayerLite> = {};
  const colors=x01RecordPlayerColors(e,arr.map(getId).filter(Boolean));
  arr.forEach((p: any) => {
    const id = getId(p).trim();
    if (!id) return;
    out[id] = { id, matchColor:colors[id], name: getName(p) || p?.name || "—", avatarDataUrl: getAvatarUrl(store, p) || p?.avatarDataUrl || p?.avatarUrl || null };
  });
  return out;
}

function buildX01HistoryVisits(e: any): HistoryVisitRow[] {
  const players: any[] = Array.isArray(e?.players) && e.players.length
    ? e.players
    : Array.isArray(e?.payload?.players) && e.payload.players.length
    ? e.payload.players
    : Array.isArray(e?.summary?.players) ? e.summary.players : [];
  const order: string[] =
    (Array.isArray(e?.summary?.throwOrder) && e.summary.throwOrder.length ? e.summary.throwOrder :
    Array.isArray(e?.payload?.summary?.throwOrder) && e.payload.summary.throwOrder.length ? e.payload.summary.throwOrder :
    Array.isArray(e?.payload?.config?.players) && e.payload.config.players.length ? e.payload.config.players.map((p: any) => String(p?.id || "")).filter(Boolean) :
    players.map((p: any) => String(p?.id || p?.playerId || p?.pid || "")).filter(Boolean));
  if (!order.length) return [];

  const legacyExplicitVisits: any[] =
    Array.isArray(e?.payload?.__legStats?.visits) ? e.payload.__legStats.visits :
    Array.isArray(e?.__legStats?.visits) ? e.__legStats.visits :
    Array.isArray(e?.payload?.summary?.visitsHistory) ? e.payload.summary.visitsHistory :
    Array.isArray(e?.summary?.visitsHistory) ? e.summary.visitsHistory :
    Array.isArray(e?.resume?.visitHistory) ? e.resume.visitHistory :
    Array.isArray(e?.resume?.visitsHistory) ? e.resume.visitsHistory :
    Array.isArray(e?.resume?.__legStats?.visits) ? e.resume.__legStats.visits : [];

  const explicitVisits = recoverSharedTeamVisits(e,legacyExplicitVisits)?.visits ?? legacyExplicitVisits;
  if (explicitVisits.length) {
    return explicitVisits.map((v: any, idx: number) => ({
      idx: idx + 1,
      legNo: Number(v?.legNo ?? v?.legIndex ?? 1) || 1,
      playerId: String(v?.playerId ?? v?.pid ?? ""),
      darts: (Array.isArray(v?.darts) ? v.darts : Array.isArray(v?.hits) ? v.hits : []).map(parseHistoryDart),
      scoreBefore: Number(v?.scoreBefore ?? v?.before ?? v?.startScore ?? 0) || 0,
      scoreAfter: Number(v?.scoreAfter ?? v?.after ?? v?.endScore ?? 0) || 0,
      bust: !!(v?.bust ?? v?.isBust),
      finish: !!(v?.finish ?? v?.isFinish) || (!!(v?.scoreAfter === 0 || v?.after === 0) && !(v?.bust ?? v?.isBust)),
      scoreInputMode: isVisitScoreHistoryVisit(v) ? "visit_score" : String(v?.scoreInputMode || ""),
      visitScoreInput: v?.visitScoreInput ?? v?.score ?? v?.points ?? v?.visitScore,
    }));
  }

  const rawDarts: any[] =
    Array.isArray(e?.payload?.replayDarts) ? e.payload.replayDarts :
    Array.isArray(e?.payload?.darts) ? e.payload.darts :
    Array.isArray(e?.payload?.allDarts) ? e.payload.allDarts :
    Array.isArray(e?.resume?.darts) ? e.resume.darts :
    Array.isArray(e?.resume?.throws) ? e.resume.throws :
    Array.isArray(e?.summary?.dartsReplay) ? e.summary.dartsReplay :
    Array.isArray(e?.darts) ? e.darts : [];
  if (!rawDarts.length) return [];

  const startScore = Number(e?.payload?.config?.startScore ?? e?.summary?.startScore ?? e?.payload?.startScore ?? 501) || 501;
  const scores: Record<string, number> = {};
  order.forEach((pid) => { scores[pid] = startScore; });
  const dartPid = (r: any) => String(r?.playerId ?? r?.pid ?? r?.p ?? r?.profileId ?? "").trim();
  const hasTagged = rawDarts.some((d) => dartPid(d));
  const out: HistoryVisitRow[] = [];

  const pushVisit = (pid: string, rawGroup: any[]) => {
    if (!pid || !rawGroup.length) return;
    const darts = rawGroup.map(parseHistoryDart);
    const before = Number(rawGroup[0]?.scoreBefore ?? rawGroup[0]?.before ?? rawGroup[0]?.startScore ?? scores[pid] ?? startScore) || 0;
    let after = before;
    let bust = rawGroup.some((d) => !!(d?.bust || d?.isBust));
    let finish = rawGroup.some((d) => !!(d?.finish || d?.isFinish));
    for (const d of darts) {
      const tentative = after - historyDartValue(d);
      if (tentative < 0 || tentative === 1) { bust = true; after = before; break; }
      after = tentative;
      if (after === 0) { finish = true; break; }
    }
    const last = rawGroup[rawGroup.length - 1];
    const explicitAfter = last?.scoreAfter ?? last?.after ?? last?.endScore;
    if (explicitAfter != null && Number.isFinite(Number(explicitAfter))) after = Number(explicitAfter);
    if (after === 0) finish = true;
    const visitScoreMode = rawGroup.some((d: any) => d?.source === "visit_score" || d?.scoreInputMode === "visit_score" || d?.visitScoreInput != null);
    const visitScoreInput = rawGroup.find((d: any) => d?.visitScoreInput != null)?.visitScoreInput;
    out.push({ idx: out.length + 1, legNo: Number(rawGroup[0]?.legNo ?? rawGroup[0]?.legIndex ?? 1) || 1, playerId: pid, darts, scoreBefore: before, scoreAfter: after, bust, finish, scoreInputMode: visitScoreMode ? "visit_score" : undefined, visitScoreInput });
    scores[pid] = after;
  };

  if (hasTagged) {
    let currentPid = "";
    let group: any[] = [];
    rawDarts.forEach((raw) => {
      const pid = dartPid(raw) || currentPid || order[0];
      if (!currentPid) currentPid = pid;
      if (pid !== currentPid || group.length >= 3) {
        pushVisit(currentPid, group);
        currentPid = pid;
        group = [];
      }
      group.push(raw);
    });
    pushVisit(currentPid, group);
    return out;
  }

  let i = 0;
  let thrower = 0;
  while (i < rawDarts.length) {
    const pid = order[thrower % order.length];
    const group = rawDarts.slice(i, i + 3);
    pushVisit(pid, group);
    i += group.length;
    thrower += 1;
    if (out[out.length - 1]?.finish) break;
  }
  return out;
}

function parseHistoryDart(raw: any): { v: number; mult: number } {
  const label = String(raw?.label ?? raw?.segmentLabel ?? raw?.dart ?? raw?.hit ?? "").trim().toUpperCase();
  let v = Number(raw?.segment ?? raw?.v ?? raw?.value ?? raw?.num ?? raw?.number ?? 0) || 0;
  let mult = Number(raw?.multiplier ?? raw?.mult ?? raw?.m ?? raw?.multi ?? 0) || 0;
  if (!v && label) {
    if (label === "MISS" || label === "M") { v = 0; mult = 0; }
    else if (label === "BULL" || label === "OB") { v = 25; mult = 1; }
    else if (label === "DBULL" || label === "IB" || label === "D-BULL") { v = 25; mult = 2; }
    else {
      const m = label.match(/^([SDT])?(\d{1,2})$/);
      if (m) { v = Number(m[2]) || 0; mult = m[1] === "T" ? 3 : m[1] === "D" ? 2 : 1; }
    }
  }
  if (!mult) mult = v > 0 ? 1 : 0;
  if (v === 25 && mult > 2) mult = 2;
  return { v, mult };
}

function historyDartValue(d: { v: number; mult: number }) {
  return d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult;
}

function historyDartLabel(d: { v: number; mult: number }) {
  if (!d.v) return "MISS";
  if (d.v === 25) return d.mult === 2 ? "BULL50" : "BULL25";
  return `${d.mult === 3 ? "T" : d.mult === 2 ? "D" : "S"}${d.v}`;
}

function HistoryX01VisitsBlock({ visits, playersById, hideDartDetails = false }: { visits: HistoryVisitRow[]; playersById: Record<string, HistoryPlayerLite>; hideDartDetails?: boolean }) {
  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.10)" }}>
      <div style={{ fontSize: 11, fontWeight: 900, color: "var(--dc-accent, #ffcf57)", marginBottom: 6, letterSpacing: 0.2 }}>
        {hideDartDetails ? "Historique des scores saisis" : "Historique des volées"}
      </div>
      <div style={{ maxHeight: 340, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
        {visits.map((v) => {
          const p = playersById[v.playerId];
          const isBust = Boolean((v as any).bust || (v as any).isBust);
          const isFinish = Boolean((v as any).finish || (v as any).isFinish || (v as any).checkout || (v as any).isCheckout || (!isBust && Number(v.scoreBefore) > 0 && Number(v.scoreAfter) === 0));
          const total = isBust ? 0 : Math.max(0, v.scoreBefore - v.scoreAfter);
          const visitScoreMode = hideDartDetails || isVisitScoreHistoryVisit(v);
          return (
            <div key={`${v.idx}-${v.playerId}`} style={{ display: "grid", gridTemplateColumns: "48px 1fr auto", gap: 8, alignItems: "center", padding: "7px 8px", borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "rgba(0,0,0,.18)" }}>
              <div style={{ color: "var(--dc-accent, #ffcf57)", fontSize: 11, fontWeight: 900 }}>#{v.idx}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 5 }}>
                  <span style={{ fontWeight: 900, color: p?.matchColor||"rgba(255,255,255,.92)", fontSize: 11 }}>{p?.name || "—"}</span>
                  {isFinish && !isBust ? <span style={historyVisitTag("finish")}>FINISH</span> : null}
                  {isBust ? <span style={historyVisitTag("bust")}>BUST</span> : null}
                </div>
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                  {visitScoreMode ? (
                    <span style={{ ...historyDartBadge("TOTAL"), color: "var(--dc-accent, #ffcf57)", borderColor: "rgba(255,207,87,.22)" }}>SCORE SAISI</span>
                  ) : (
                    v.darts.map((d, i) => {
                      const label = historyDartLabel(d);
                      return <span key={i} style={historyDartBadge(label)}>{label}</span>;
                    })
                  )}
                  <span style={{ ...historyDartBadge("TOTAL"), color: "var(--dc-accent, #ffcf57)", borderColor: "rgba(255,207,87,.22)" }}>{isBust ? "BUST" : `+${total}`}</span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5, justifyContent: "flex-end", minWidth: 86 }}>
                <span style={historyScoreBadge}>{v.scoreBefore}</span>
                <span style={{ color: "rgba(255,255,255,.48)", fontWeight: 900 }}>→</span>
                <span style={{ ...historyScoreBadge, color: p?.matchColor||"#7fe2a9", borderColor: p?.matchColor||"rgba(127,226,169,.28)" }}>{v.scoreAfter}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function historyVisitTag(kind: "finish" | "bust"): React.CSSProperties {
  return { padding: "2px 7px", borderRadius: 999, fontSize: 9, fontWeight: 900, color: kind === "finish" ? "#0f1411" : "#190f10", background: kind === "finish" ? "linear-gradient(180deg,#86efac,#22c55e)" : "linear-gradient(180deg,#fca5a5,#ef4444)" };
}

function historyDartBadge(label: string): React.CSSProperties {
  const d = label === "MISS" ? {v:0,mult:1} : label === "BULL50" ? {v:25,mult:2} : label === "BULL25" ? {v:25,mult:1} : {v:Number(label.slice(1)),mult:label.startsWith("T")?3:label.startsWith("D")?2:1};
  return {padding:"5px 8px",minWidth:42,textAlign:"center",borderRadius:10,fontSize:10,fontWeight:900,...mssHitStyle(d)};
}

const historyScoreBadge: React.CSSProperties = { padding: "5px 7px", borderRadius: 9, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.045)", color: "rgba(255,255,255,.88)", fontSize: 10, fontWeight: 900 };

/* ---------- Date format ---------- */
function fmtDate(ts: number) {
  const n = Number(ts || 0);
  return new Date(Number.isFinite(n) && n > 0 ? n : Date.now()).toLocaleString();
}
