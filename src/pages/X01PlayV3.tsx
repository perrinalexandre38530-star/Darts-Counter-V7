import {useX01Ambience} from "../hooks/useX01Ambience";
import {x01AmbiencePlaying} from "../lib/x01v3/x01Ambience";
import { achievementsFromLegs, detectLegAchievements, countAchievementEvents, type AchievementEvent } from "../lib/x01v3/x01Achievements";
import { X01AchievementOverlay } from "../components/X01AchievementCards";
import { publishDartsRules, entryExit, formatVictory } from "../awena/AwenaActiveDartsP14";
// =============================================================
// src/pages/X01PlayV3.tsx
// X01 V3 — moteur neuf + UI du "beau" X01Play
// + Tour automatique des BOTS (isBot / botLevel)
// + Sauvegarde Historique à la fin du match
// + Autosave localStorage (reprise après coupure)
// =============================================================

import React, { useEffect } from "react";
import { resolveAudioVolume } from "../lib/audioPreferences";
import { crowdReaction, hasSixRealDarts, nineDarterCrowdReaction, X01_TRIPLE_SPEAKER_GAIN } from "../lib/x01v3/x01CrowdReactions";
import { X01_INTRO_GAIN } from "../lib/x01v3/x01CrowdCelebration";
import { useFullscreenPlay } from "../hooks/useFullscreenPlay";

import { getTeamAvatarUrl } from "../assets/teamAvatars";
import type {
  X01ConfigV3,
  X01MatchStateV3,
  X01PlayerId,
  X01DartInputV3,
} from "../types/x01v3";
import { getX01SetTieBreak } from "../lib/x01v3/x01FlowV3";
import { normalizeX01TimerSeconds, x01MatchTimerSeconds, syncX01Clock, x01TimeLabel, type X01ClockSnapshot } from "../lib/x01v3/x01TimedRules";
import { useX01EngineV3 } from "../hooks/useX01EngineV3";
import type { Dart as UIDart } from "../lib/types";

import ScoreInputHub from "../components/ScoreInputHub";
import { MssHitLabel, mssHitStyle } from "../components/MssDartHit";
import BackDot from "../components/BackDot";
// Caméra assistée (dartsmind-like UX)
import CameraAssistedOverlay from "../components/CameraAssistedOverlay";
import { DuelHeaderCompact } from "../components/DuelHeaderCompact";
import { X01MatchScoreboard } from "../components/X01MatchScoreboard";
import { projectX01MatchBoard } from "../lib/x01v3/x01MatchScoreboard";
import { TeamsHeaderCompact } from "../components/TeamsHeaderCompact";
import ChoiceStartOrderModal from "../components/ChoiceStartOrderModal";
import { timerBullCandidates } from "../lib/x01v3/x01TimedRules";
import X01LegOverlayV3 from "../lib/x01v3/x01LegOverlayV3";
import { extAdaptCheckoutSuggestion, type X01OutModeV3 } from "../lib/x01v3/x01CheckoutV3";

import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { History } from "../lib/history";
import { upsertCanonicalX01Record } from "../lib/x01CanonicalProjection";
import { clearX01CriticalCheckpoint, saveX01CriticalCheckpoint, warmX01CriticalCheckpointStorage, writeX01PagehideFallback } from "../lib/x01CriticalCheckpoint";
import { StatsBridge } from "../lib/statsBridge";
import { useVoiceScoreInput } from "../hooks/useVoiceScoreInput";
import { sanitizeScoreInputMethod } from "../lib/scoreInput/types";
import { publishAwenaContext } from "../awena/AwenaContextBridge";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { awenaVoice } from "../awena/AwenaVoice";
import { loadAwenaSettings } from "../awena/AwenaSettings";

import EndOfLegOverlay from "../components/EndOfLegOverlay";
import X01FloatingStats, { X01GameTools, X01DraftDoubleTools, type X01InfoPanel } from "../components/X01FloatingStats";
import { hasX01EntryGate, previewX01Darts } from "../lib/x01v3/x01LogicV3";
import { buildFloatingStats, getDraftDoubleCandidates, buildArchivedDoubleStats, supportsX01ProEntry, isSyntheticX01Dart } from "../lib/x01FloatingStats";
import { canQualifyOnlineX01Draft, normalizeOnlineX01Replay, isX01OnlineRecord } from "../lib/x01OnlinePro";
import { buildArchivedX01ProMatchReport } from "../lib/x01ProMatchReport";
import type { LegStats } from "../lib/stats";
import { buildLegStatsFromV3LiveForOverlay } from "../lib/x01v3/x01V3LegStatsAdapter";

// ✅ Layout unifié (MEP)
import GameplayLayout from "../components/gameplay/GameplayLayout";
import tickerX01 from "../assets/tickers/ticker_x01.png";

import { loadBots } from "./ProfilesBots";
import { appendGoogleCastDiag, sendCastSnapshot, subscribeGoogleCastStatus } from "../cast/googleCast";
import { onlineApi } from "../lib/onlineApi";
import { postMessage as postOnlineChatMessage, fetchMessages as fetchOnlineChatMessages, subscribeMessages as subscribeOnlineChatMessages } from "../lib/chatApi";
import { getCountryFlagSrc, normalizeCountryAssetCode } from "../lib/geoAssets";
import { normalizeBotCountryCode, resolveProBotCountryCode } from "../lib/botCountries";
import { getProBotDartsBrandLogo } from "../lib/botDartsBrands";
import { getDartSetById } from "../lib/dartSetsStore";
import { makeAvatarPlaceholderDataUrl } from "../lib/avatarSafe";
import { getAvatarCacheFast } from "../lib/avatarCache";
import OnlineCameraPanel, { type OnlineCameraSignal } from "../online/client/OnlineCameraPanel";
import type { OnlineCameraPlayerState } from "../online/client/useOnlineCamera";




function useMediaQueryLocal(query: string) {
  const [matches, setMatches] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(!!mql.matches);
    onChange();
    try {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    } catch {
      // Safari legacy
      // @ts-ignore
      mql.addListener(onChange);
      // @ts-ignore
      return () => mql.removeListener(onChange);
    }
  }, [query]);
  return matches;
}

type HeaderBlockProps = {
  compactDuel?: boolean;
  showThrowCounter?: boolean;
  currentPlayer: any;
  currentAvatar: string | null;
  currentRemaining: number;
  entryPreviewRemaining?: number;
  currentThrow: UIDart[];
  doubleOut: boolean;
  liveRanking: { id: string; name: string; score: number }[];
  curDarts: number;
  curM3D: string;
  bestVisit: number;
  useSets: boolean;
  legsWon: Record<string, number>;
  setsWon: Record<string, number>;
  checkoutText: string | null;
  onChatClick?: () => void;
  unreadChatCount?: number;
  countryFlagSrc?: string | null;
  dartSetThumbSrc?: string | null;
  dartSetBgColor?: string | null;
  dartSetIsBrand?: boolean;
  onlineCameraPanel?: React.ReactNode;
  onlineCameraActive?: boolean;
  voiceScoreEnabled?: boolean;
  configuredScoreInputMethod?: string;
  voiceScore?: any;
};


import { pickX01LowScoreSound } from "../lib/x01LowScoreSounds";

import {
  x01SfxV3Preload,
  x01PlaySfxV3,
  x01SfxV3Configure,      // ✅ AJOUT
  x01EnsureAudioUnlocked, // ✅ AJOUT
  isBull,
  isDBull,
  isDouble,
  isTriple,
  announceVisit,
  announceEndGame,
} from "../lib/x01SfxV3";

// ---------------- Constantes visuelles / autosave ----------------

const NAV_HEIGHT = 64;
const CONTENT_MAX = 520;
const AUTOSAVE_KEY = "x01v3:autosave";
const logX01Bot = (...args: any[]) => {
  if (import.meta.env.DEV) console.log(...args);
};

// ✅ Garde-fou UI voix : fonction pure hors composant pour éviter tout crash
// si un ancien rendu/minification perd la constante locale pendant les pastilles.
function isVoiceHitPromptActiveForUi(
  voiceScoreEnabled: unknown,
  configuredScoreInputMethod: unknown,
  voiceScore: any
): boolean {
  const phase = String(voiceScore?.phase || "");
  return (
    !!voiceScoreEnabled &&
    configuredScoreInputMethod === "voice" &&
    !!phase &&
    (phase.startsWith("WAIT_D") || phase.startsWith("LISTEN_D"))
  );
}

function getVoiceExpectedHitIndexForUi(voiceScore: any, currentThrowLength: number): number {
  const raw = Number(voiceScore?.expectedIndex ?? currentThrowLength ?? 0);
  return Math.max(0, Math.min(2, Number.isFinite(raw) ? raw : 0));
}

function getDartSetMedallionSrcById(dartSetId: any): string | null {
  const id = String(dartSetId || "").trim();
  if (!id) return null;
  try {
    const set: any = getDartSetById(id);
    if (!set) return null;
    const candidates = [
      set.thumbImageUrl,
      set.mainImageUrl,
      set.photoThumbDataUrl,
      set.thumbDataUrl,
      set.thumbImageDataUrl,
      set.photoDataUrl,
      set.imageDataUrl,
      set.mainImageDataUrl,
      set.dartSetImageDataUrl,
      set.thumb,
      set.imageUrl,
      set.image,
      set.previewImageUrl,
      set.preview,
    ];
    for (const raw of candidates) {
      const v = typeof raw === "string" ? raw.trim() : "";
      if (v) return v;
    }
  } catch {}
  return null;
}

function getDartSetMedallionBgById(dartSetId: any): string | null {
  const id = String(dartSetId || "").trim();
  if (!id) return null;
  try {
    const set: any = getDartSetById(id);
    if (!set) return null;
    const candidates = [
      set.bgColor,
      set.backgroundColor,
      set.color,
      set.thumbBgColor,
      set.medallionBgColor,
      set.overlayBgColor,
    ];
    for (const raw of candidates) {
      const v = typeof raw === "string" ? raw.trim() : "";
      if (v) return v;
    }
  } catch {}
  return null;
}

function isProBotIdentity(player: any): boolean {
  const ids = [player?.id, player?.botId, player?.avatarKey, player?.profile?.id, player?.profile?.avatarKey]
    .map((value) => String(value || "").trim().toLowerCase())
    .filter(Boolean);
  return ids.some((value) => /^(?:bot_)?pro_/.test(value)) || player?.source === "pro" || player?.isProBot === true;
}

function resolveX01PlayerCountryCode(player: any): string | null {
  const candidates = [
    player?.countryCode,
    player?.country_code,
    player?.country,
    player?.countryName,
    player?.nation,
    player?.nationality,
    player?.privateInfo?.countryCode,
    player?.privateInfo?.country_code,
    player?.privateInfo?.country,
    player?.privateInfo?.countryName,
    player?.private_info?.countryCode,
    player?.private_info?.country_code,
    player?.private_info?.country,
    player?.private_info?.countryName,
    player?.preferences?.countryCode,
    player?.preferences?.country_code,
    player?.preferences?.country,
    player?.profile?.countryCode,
    player?.profile?.country_code,
    player?.profile?.country,
    player?.profile?.privateInfo?.countryCode,
    player?.profile?.privateInfo?.country,
    player?.profile?.private_info?.countryCode,
    player?.profile?.private_info?.country,
  ];
  for (const raw of candidates) {
    const code = normalizeBotCountryCode(raw);
    if (code) return normalizeCountryAssetCode(code);
  }
  const botCode = resolveProBotCountryCode(player);
  return botCode ? normalizeCountryAssetCode(botCode) : null;
}

function getProBotBrandLogoForPlayer(player: any): string | null {
  if (!isProBotIdentity(player)) return null;
  return getProBotDartsBrandLogo(player);
}

function dartSetMedallionBackground(bgColor?: string | null): string {
  const c = String(bgColor || "").trim();
  if (!c) return "rgba(0,0,0,.72)";
  return `linear-gradient(180deg, ${c}, ${c})`;
}

const miniCard: React.CSSProperties = {
  width: "clamp(150px, 22vw, 190px)",
  height: 86,
  padding: 6,
  borderRadius: 12,
  background:
    "linear-gradient(180deg,rgba(22,22,26,.96),rgba(14,14,16,.98))",
  border: "1px solid rgba(255,255,255,.10)",
  boxShadow: "0 10px 22px rgba(0,0,0,.35)",
};

const miniText: React.CSSProperties = {
  fontSize: 12,
  color: "#d9dbe3",
  lineHeight: 1.25,
};

const miniRankRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  padding: "3px 6px",
  borderRadius: 6,
  background: "rgba(255,255,255,.04)",
  marginBottom: 3,
  fontSize: 11,
  lineHeight: 1.15,
};

const miniRankName: React.CSSProperties = {
  fontWeight: 700,
  color: "#ffcf57",
};

const miniRankScore: React.CSSProperties = {
  fontWeight: 800,
  color: "#ffcf57",
};

const miniRankScoreFini: React.CSSProperties = {
  fontWeight: 800,
  color: "#7fe2a9",
};

// ---------------- Types & helpers locaux ----------------

type Props = {
  config: X01ConfigV3;
  online?: boolean;
  lobbyCode?: string | null;
  onlineUserId?: string | null;
  onExit?: () => void; // QUITTER en cours de partie
  onFinishExit?: (historyMatchId?:string, finalState?:X01MatchStateV3) => void; // TERMINER LA PARTIE -> Historique
  onShowSummary?: (matchId: string, finalState?:X01MatchStateV3) => void; // RÉSUMÉ -> page détail/résumé
  onReplaySameConfig?: () => void; // REJOUER -> même config + mêmes joueurs
  onReplayNewConfig?: () => void; // NOUVELLE PARTIE -> configurateur
  resume?: {
    resumeId: string;
    darts: X01DartInputV3[];
    x01Diagnostics?: any;
  };
};

type MiniRankingRow = {
  id: X01PlayerId;
  name: string;
  score: number;
  legsWon: number;
  setsWon: number;
  avg3: number;
};

type X01V3AutosaveSnapshot = {
  id: string;
  createdAt: number;
  config: X01ConfigV3;
  darts: X01DartInputV3[];
};

function chipStyle(d?: UIDart, red = false): React.CSSProperties {
  return mssHitStyle(d, red);
}

function dartValue(d: UIDart) {
  if (d.v === 25 && d.mult === 2) return 50;
  return d.v * d.mult;
}

// Somme des points d'une volée (pour preview checkout)
function hashStringForOnlineChat(input: string): number {
  let h = 0;
  const raw = String(input || "");
  for (let i = 0; i < raw.length; i += 1) h = ((h << 5) - h + raw.charCodeAt(i)) | 0;
  return h || 1;
}

function sumThrow(throwDarts: UIDart[] | undefined | null): number {
  if (!throwDarts || !Array.isArray(throwDarts)) return 0;
  return throwDarts.reduce((s, d) => s + dartValue(d), 0);
}

function isVisitScoreDart(d: any): boolean {
  return String(d?.source || "") === "visit_score" || String(d?.scoreInputMode || "") === "visit_score" || d?.visitScoreInput != null;
}

function isVisitScoreVisit(darts: UIDart[] | undefined | null): boolean {
  return Array.isArray(darts) && darts.length > 0 && darts.some((d: any) => isVisitScoreDart(d));
}

function visitScoreInputFromDarts(darts: UIDart[] | undefined | null): number | "BUST" | null {
  if (!Array.isArray(darts)) return null;
  const tagged = (darts as any[]).find((d) => isVisitScoreDart(d) && d?.visitScoreInput != null);
  const raw = tagged?.visitScoreInput;
  if (raw === "BUST") return "BUST";
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}


function createMissingMissDart(): UIDart {
  return {
    v: 0,
    mult: 1,
    source: "missing_dart_miss",
    autoFilled: true,
    missingAsMiss: true,
  } as any;
}

function normalizeManualX01Dart(d: any): UIDart {
  const rawV = Number(d?.v ?? d?.segment ?? d?.value ?? 0);
  const rawMult = Number(d?.mult ?? d?.multiplier ?? d?.m ?? 1);

  if (!Number.isFinite(rawV) || rawV <= 0 || !Number.isFinite(rawMult) || rawMult <= 0) {
    return { ...(d || {}), v: 0, mult: 1 } as any;
  }

  if (rawV === 25) {
    return { ...(d || {}), v: 25, mult: rawMult === 2 ? 2 : 1 } as any;
  }

  if (rawV < 1 || rawV > 20) {
    return { ...(d || {}), v: 0, mult: 1 } as any;
  }

  const mult = rawMult === 3 ? 3 : rawMult === 2 ? 2 : 1;
  return { ...(d || {}), v: Math.floor(rawV), mult } as any;
}

function normalizeManualX01VisitDarts(darts: UIDart[] | undefined | null): UIDart[] {
  return (Array.isArray(darts) ? darts : []).slice(0, 3).map(normalizeManualX01Dart);
}

function padManualX01VisitWithMisses(darts: UIDart[] | undefined | null): UIDart[] {
  const out = normalizeManualX01VisitDarts(darts);
  while (out.length < 3) out.push(createMissingMissDart());
  return out.slice(0, 3);
}

function getManualX01VisitPreview(dartsInput: UIDart[] | undefined | null, scoreBeforeInput: number, outModeInput: any, config?: X01ConfigV3) {
  const darts = normalizeManualX01VisitDarts(dartsInput);
  const scoreBefore = Number(scoreBeforeInput || 0);
  if (hasX01EntryGate(config)) {
    const p = previewX01Darts(config, scoreBefore, outModeInput, darts.map(d => ({segment:d.v, multiplier:d.mult})));
    return {...p, darts: darts.slice(0,p.count), terminal: p.bust || p.isFinish || darts.length >= 3};
  }
  const visitScore = darts.reduce((sum, d: any) => sum + dartValue(d as UIDart), 0);
  const remaining = scoreBefore - visitScore;
  const out = String(outModeInput || "double").toLowerCase();
  const bust = remaining < 0 || ((out === "double" || out === "master") && remaining === 1);
  const last = darts[darts.length - 1] as any;
  const lastMult = Number(last?.mult || 1);
  const lastV = Number(last?.v || 0);
  const lastIsDouble = !!last && (lastMult === 2 || (lastV === 25 && lastMult === 2));
  const lastIsTriple = !!last && lastMult === 3;
  const lastIsFinisher = out === "double" ? lastIsDouble : out === "master" ? (lastIsDouble || lastIsTriple) : true;
  const isFinish = !bust && remaining === 0 && lastIsFinisher;

  return {
    darts,
    visitScore,
    remaining,
    bust,
    isFinish,
    terminal: bust || isFinish || darts.length >= 3,
  };
}

function shouldAskForMissingDarts(dartsInput: UIDart[] | undefined | null, scoreBeforeInput: number, outModeInput: any, config?: X01ConfigV3): boolean {
  if (isVisitScoreVisit(dartsInput)) return false;
  const preview = getManualX01VisitPreview(dartsInput, scoreBeforeInput, outModeInput, config);
  return preview.darts.length > 0 && preview.darts.length < 3 && !preview.terminal;
}

function visibleDartsForUi(darts: UIDart[] | undefined | null): UIDart[] {
  return isVisitScoreVisit(darts) ? [] : (Array.isArray(darts) ? darts : []);
}


// Checkout suggestion à partir de la structure V3
function formatCheckoutFromVisit(suggestion: any): string {
  if (!suggestion?.darts || !Array.isArray(suggestion.darts)) return "";
  return suggestion.darts
    .map((d: any) => {
      if (d.segment === 25) return d.multiplier === 2 ? "BULL50" : "BULL25";
      const seg = String(d.segment);
      if (d.multiplier === 1) return seg;
      if (d.multiplier === 2) return `D${seg}`;
      if (d.multiplier === 3) return `T${seg}`;
      return seg;
    })
    .join(" • ");
}

// Pastilles pour la dernière volée d’un joueur
function renderLastVisitChips(
  pid: string,
  lastVisits: Record<string, UIDart[]>,
  isBust?: boolean,
  bustCount?: number,
  hideAll?: boolean
) {
  if (hideAll) return null;
  const darts = lastVisits[pid] ?? [];
  if (!darts.length) return null;

  const safeBustCount = Math.max(1, Number(bustCount || 0));
  if (isVisitScoreVisit(darts)) {
    const visitScoreInput = visitScoreInputFromDarts(darts);
    const label = isBust || visitScoreInput === "BUST" ? `BUST ${safeBustCount}` : visitScoreInput != null ? String(visitScoreInput) : "SCORE";
    return (
      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span
          style={{
            padding: "2px 10px",
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 950,
            letterSpacing: 0.25,
            color: isBust || visitScoreInput === "BUST" ? "#fff" : "#ffe7a8",
            background: isBust || visitScoreInput === "BUST"
              ? "linear-gradient(180deg, rgba(255,42,42,.96), rgba(130,0,0,.92))"
              : "linear-gradient(180deg, rgba(255,187,51,.22), rgba(255,187,51,.10))",
            border: isBust || visitScoreInput === "BUST" ? "1px solid rgba(255,120,120,.9)" : "1px solid rgba(255,187,51,.42)",
            boxShadow: isBust || visitScoreInput === "BUST" ? "0 0 14px rgba(255,35,35,.55)" : "0 0 12px rgba(255,187,51,.22)",
            textShadow: "0 0 8px rgba(0,0,0,.35)",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      </span>
    );
  }

  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      {darts.map((d, i) => {
        const st = chipStyle(d, !!isBust);

        const bg = st.background as string;
        const bd = st.border as string;
        const co = st.color as string;

        return (
          <span
            key={i}
            style={{
              minWidth: 36,
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: 11,
              fontWeight: 900,
              background: bg,
              border: bd,
              color: co,
              outline: st.outline,
              outlineOffset: st.outlineOffset,
              boxShadow: isBust ? "0 0 10px rgba(255,40,40,.42)" : undefined,
              textShadow: isBust ? "0 0 8px rgba(255,80,80,.55)" : undefined,
            }}
          >
            <MssHitLabel dart={d} />
          </span>
        );
      })}

      {isBust ? (
        <span
          style={{
            padding: "2px 9px",
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 950,
            letterSpacing: 0.25,
            color: "#fff",
            background: "linear-gradient(180deg, rgba(255,42,42,.96), rgba(130,0,0,.92))",
            border: "1px solid rgba(255,120,120,.9)",
            boxShadow: "0 0 14px rgba(255,35,35,.55)",
            textShadow: "0 0 8px rgba(255,255,255,.35)",
            whiteSpace: "nowrap",
          }}
        >
          BUST {safeBustCount}
        </span>
      ) : null}
    </span>
  );
}


/* ---------------------------------------------------
   Petit "cerveau" BOT local (placeholder)
   - plus tard tu pourras le déplacer dans ../lib/botBrain.ts
--------------------------------------------------- */

type BotLevel = "easy" | "medium" | "hard" | "pro" | "legend" | undefined;

// =============================================================
// ✅ External scoring (Scolia-ready) — AJOUT UNIQUEMENT
// - Source de comptage: "manual" (Keypad) | "external" (événements)
// - IMPORTANT: on ne touche pas au moteur. On injecte juste des X01DartInputV3.
// - Événement public (bridge):
//   window.dispatchEvent(new CustomEvent("dc:x01v3:dart", { detail: { segment: 20, multiplier: 3 } }))
//   window.dispatchEvent(new CustomEvent("dc:x01v3:visit", { detail: { darts: [{segment:20,multiplier:3},{segment:20,multiplier:3},{segment:20,multiplier:3}] } }))
// =============================================================
type ScoringSource = "manual" | "external";

const EXTERNAL_DART_EVENT = "dc:x01v3:dart";
const EXTERNAL_VISIT_EVENT = "dc:x01v3:visit";

function normalizeExternalDart(input: any): X01DartInputV3 | null {
  if (!input || typeof input !== "object") return null;
  const seg = Number((input as any).segment);
  const mult = Number((input as any).multiplier);
  if (!Number.isFinite(seg) || !Number.isFinite(mult)) return null;

  // segment: 0 (MISS), 25 (bull), ou 1..20
  const sOK = seg === 0 || seg === 25 || (seg >= 1 && seg <= 20);
  if (!sOK) return null;

  // multiplier: 0..3 (0 accepté uniquement pour MISS)
  const mOK = mult === 0 || mult === 1 || mult === 2 || mult === 3;
  if (!mOK) return null;

  if (seg === 0) return { segment: 0 as any, multiplier: 0 as any };
  if (mult === 0) return null;
  return { segment: seg, multiplier: mult as 1 | 2 | 3 };
}

function normalizeExternalVisit(input: any): X01DartInputV3[] {
  const darts = (input as any)?.darts;
  if (!Array.isArray(darts)) return [];
  const out: X01DartInputV3[] = [];
  for (const d of darts) {
    const nd = normalizeExternalDart(d);
    if (nd) out.push(nd);
    if (out.length >= 3) break;
  }
  return out;
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const VISIT_SCORE_MISS_DART: UIDart = { v: 0, mult: 1 } as UIDart;
const VISIT_SCORE_DART_OPTIONS: UIDart[] = (() => {
  const out: UIDart[] = [];
  // Scores forts d'abord : le détail est masqué en mode score de volée, mais cela
  // permet de trouver rapidement les combinaisons 100/140/180.
  for (let n = 20; n >= 1; n -= 1) out.push({ v: n, mult: 3 } as UIDart);
  out.push({ v: 25, mult: 2 } as UIDart);
  for (let n = 20; n >= 1; n -= 1) out.push({ v: n, mult: 2 } as UIDart);
  out.push({ v: 25, mult: 1 } as UIDart);
  for (let n = 20; n >= 1; n -= 1) out.push({ v: n, mult: 1 } as UIDart);
  out.push(VISIT_SCORE_MISS_DART);
  return out;
})();

function visitScoreDartValue(d: UIDart): number {
  const v = Number((d as any)?.v || 0);
  const m = Number((d as any)?.mult || 1);
  if (!v || !m) return 0;
  if (v === 25) return m === 2 ? 50 : 25;
  return v * m;
}

function visitScoreFinishAllowed(d: UIDart, outMode: any): boolean {
  const mode = String(outMode || "double").toLowerCase();
  const v = Number((d as any)?.v || 0);
  const m = Number((d as any)?.mult || 1);
  if (mode === "simple" || mode === "single" || mode === "straight") return true;
  if (mode === "master") return m === 2 || m === 3;
  return m === 2 || (v === 25 && m === 2);
}

function visitScoreSequenceIsValid(seq: UIDart[], scoreBeforeInput: number, outMode: any): boolean {
  let remaining = Number(scoreBeforeInput || 0);
  for (let i = 0; i < seq.length; i += 1) {
    const d = seq[i];
    const tentative = remaining - visitScoreDartValue(d);
    const isLast = i === seq.length - 1;
    if (tentative < 0) return false;
    if (tentative === 0) return isLast && visitScoreFinishAllowed(d, outMode);
    if (tentative === 1 && String(outMode || "double").toLowerCase() !== "simple" && String(outMode || "double").toLowerCase() !== "single" && String(outMode || "double").toLowerCase() !== "straight") return false;
    remaining = tentative;
  }
  return true;
}

function findVisitScoreDarts(totalInput: number, scoreBeforeInput: number, outMode: any, checkoutDarts?: number): UIDart[] | null {
  const target = Math.floor(Number(totalInput));
  const scoreBefore = Number(scoreBeforeInput || 0);
  if (!Number.isFinite(target) || target < 0 || target > 180) return null;
  if (target === 0) return [{ ...VISIT_SCORE_MISS_DART }, { ...VISIT_SCORE_MISS_DART }, { ...VISIT_SCORE_MISS_DART }] as UIDart[];

  const opts = VISIT_SCORE_DART_OPTIONS;
  const candidates: UIDart[][] = [];

  for (const a of opts) {
    if (visitScoreDartValue(a) === target) candidates.push([a]);
  }
  for (const a of opts) for (const b of opts) {
    if (visitScoreDartValue(a) + visitScoreDartValue(b) === target) candidates.push([a, b]);
  }
  for (const a of opts) for (const b of opts) for (const c of opts) {
    if (visitScoreDartValue(a) + visitScoreDartValue(b) + visitScoreDartValue(c) === target) candidates.push([a, b, c]);
  }

  const valid = candidates.find((seq) =>
    (target !== scoreBefore || checkoutDarts == null || seq.length === checkoutDarts) &&
    visitScoreSequenceIsValid(seq, scoreBefore, outMode)
  );
  if (!valid) return null;

  // Hors checkout, on padde à 3 fléchettes pour garder un compteur de darts cohérent.
  const endsLeg = target === scoreBefore;
  const padded = valid.map((d) => ({ ...d } as UIDart));
  if (!endsLeg) {
    while (padded.length < 3) padded.push({ ...VISIT_SCORE_MISS_DART } as UIDart);
  }
  return padded.slice(0, 3);
}

function findVisitScoreBustDarts(scoreBeforeInput: number, outMode: any, bustDarts?: number): UIDart[] | null {
  const scoreBefore = Number(scoreBeforeInput || 0);
  if (!Number.isFinite(scoreBefore) || scoreBefore <= 0) return null;
  const opts = VISIT_SCORE_DART_OPTIONS.filter((d) => visitScoreDartValue(d) > 0);
  for (const a of opts) for (const b of [VISIT_SCORE_MISS_DART, ...opts]) for (const c of [VISIT_SCORE_MISS_DART, ...opts]) {
    const seq = [a, b, c] as UIDart[];
    let remaining = scoreBefore;
    for (let i = 0; i < seq.length; i += 1) {
      const d = seq[i];
      const tentative = remaining - visitScoreDartValue(d);
      if (tentative < 0) { const used = seq.slice(0, i + 1); if (bustDarts == null || used.length === bustDarts) return used.map((x) => ({ ...x } as UIDart)); break; }
      if (tentative === 0) {
        if (!visitScoreFinishAllowed(d, outMode)) { const used = seq.slice(0, i + 1); if (bustDarts == null || used.length === bustDarts) return used.map((x) => ({ ...x } as UIDart)); }
        break;
      }
      if (tentative === 1 && String(outMode || "double").toLowerCase() !== "simple" && String(outMode || "double").toLowerCase() !== "single" && String(outMode || "double").toLowerCase() !== "straight") {
        { const used = seq.slice(0, i + 1); if (bustDarts == null || used.length === bustDarts) return used.map((x) => ({ ...x } as UIDart)); break; }
      }
      remaining = tentative;
    }
  }
  return null;
}

function markVisitScoreDarts(darts: UIDart[], visitScoreInput: number | "BUST", source: string): UIDart[] {
  return (Array.isArray(darts) ? darts : []).map((d) => ({
    ...(d as any),
    source: "visit_score",
    scoreInputMode: "visit_score",
    visitScoreInput,
    visitScoreSource: source,
  } as UIDart));
}

type BotStyle = "balanced" | "aggressive" | "safe" | "clutch";

function computeBotVisit(
  level: BotLevel,
  currentScore: number,
  outMode: "double" | "simple" | "master",
  config?: X01ConfigV3
): UIDart[] {
  const doubleOut = outMode === "double";
  const singleOut = outMode === "simple";
  const masterOut = outMode === "master";

  const darts: UIDart[] = [];

  type EffLevel = "easy" | "medium" | "hard" | "pro" | "legend";

  type BotSkillProfile = {
    // scoring (T20, T19, etc.)
    scoringExact: number;
    scoringRing: number;
    scoringNeighbor: number;
    scoringBigMiss: number;

    // doubles / checkouts
    doubleExact: number;
    doubleRing: number;
    doubleNeighbor: number;
    doubleBigMiss: number;
  };

  const SKILL: Record<EffLevel, BotSkillProfile> = {
    easy: {
      scoringExact: 0.35,
      scoringRing: 0.20,
      scoringNeighbor: 0.20,
      scoringBigMiss: 0.25,
      doubleExact: 0.25,
      doubleRing: 0.25,
      doubleNeighbor: 0.20,
      doubleBigMiss: 0.30,
    },
    medium: {
      scoringExact: 0.45,
      scoringRing: 0.25,
      scoringNeighbor: 0.18,
      scoringBigMiss: 0.12,
      doubleExact: 0.40,
      doubleRing: 0.25,
      doubleNeighbor: 0.20,
      doubleBigMiss: 0.15,
    },
    hard: {
      scoringExact: 0.55,
      scoringRing: 0.25,
      scoringNeighbor: 0.15,
      scoringBigMiss: 0.05,
      doubleExact: 0.60,
      doubleRing: 0.20,
      doubleNeighbor: 0.15,
      doubleBigMiss: 0.05,
    },
    pro: {
      // 🔥 PRO : très peu de gros MISS, bons sur les doubles
      scoringExact: 0.70,
      scoringRing: 0.20,
      scoringNeighbor: 0.08,
      scoringBigMiss: 0.02,
      doubleExact: 0.80, // ~ 4 doubles sur 5
      doubleRing: 0.12,
      doubleNeighbor: 0.06,
      doubleBigMiss: 0.02,
    },
    legend: {
      // 🔥 LÉGENDE : quasi jamais loin de la cible
      scoringExact: 0.80,
      scoringRing: 0.15,
      scoringNeighbor: 0.04,
      scoringBigMiss: 0.01,
      doubleExact: 0.90, // ~ 9 doubles sur 10
      doubleRing: 0.06,
      doubleNeighbor: 0.03,
      doubleBigMiss: 0.01,
    },
  };

  let effLevel: EffLevel = "easy";
  if (level === "medium") effLevel = "medium";
  else if (level === "hard") effLevel = "hard";
  else if (level === "pro") effLevel = "pro";
  else if (level === "legend") effLevel = "legend";

  const skill = SKILL[effLevel];

  // -----------------------------
  // 2) NEIGHBORS RÉELS DE LA CIBLE (ordre de la board)
  // -----------------------------
  const BOARD_ORDER = [
    20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
    3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
  ];

  const NEIGHBORS: Record<number, [number, number]> = {
    20: [5, 1],
    1: [20, 18],
    18: [1, 4],
    4: [18, 13],
    13: [4, 6],
    6: [13, 10],
    10: [6, 15],
    15: [10, 2],
    2: [15, 17],
    17: [2, 3],
    3: [17, 19],
    19: [3, 7],
    7: [19, 16],
    16: [7, 8],
    8: [16, 11],
    11: [8, 14],
    14: [11, 9],
    9: [14, 12],
    12: [9, 5],
    5: [12, 20],
  };

  const allSingles = BOARD_ORDER.slice();

  function dartScore(d: UIDart): number {
    if (d.v === 25 && d.mult === 2) return 50;
    return d.v * d.mult;
  }

  // -----------------------------
  // 3) CHOIX D’UN "PLAN" / CIBLE LOGIQUE
  // -----------------------------
  function chooseIdealTarget(remaining: number, dartsLeft: number): UIDart {
    // SINGLE-OUT / MASTER-OUT : on peut finir sans forcément un double
    if (!doubleOut) {
      // SINGLE-OUT : n'importe quel segment peut finir
      if (singleOut) {
        if (remaining === 50) return { v: 25, mult: 2 }; // DBULL
        if (remaining <= 60 && remaining % 3 === 0 && remaining / 3 <= 20) return { v: remaining / 3, mult: 3 };
        if (remaining <= 40 && remaining % 2 === 0) return { v: remaining / 2, mult: 2 };
        if (remaining <= 20) return { v: remaining, mult: 1 };
        // sinon scoring
        return { v: 20, mult: 3 };
      }

      // MASTER-OUT : finir sur double OU triple (ou DBULL)
      if (masterOut) {
        if (remaining === 50) return { v: 25, mult: 2 }; // DBULL
        if (remaining <= 60 && remaining % 3 === 0 && remaining / 3 <= 20) return { v: remaining / 3, mult: 3 };
        if (remaining <= 40 && remaining % 2 === 0) return { v: remaining / 2, mult: 2 };
        // préparation : viser gros scoring
        if (remaining > 100) return { v: 20, mult: 3 };
        if (remaining > 60) return { v: 20, mult: 3 };
        if (remaining > 40) return { v: 20, mult: 2 };
        if (remaining > 20) return { v: 20, mult: 1 };
        return { v: remaining, mult: 1 };
      }

      // fallback (ne devrait pas arriver)
      return { v: 20, mult: 3 };
    }

    // DOUBLE-OUT : vraie stratégie
    // 1) Finish direct si <= 50
    if (remaining === 50) {
      // DBULL
      return { v: 25, mult: 2 };
    }
    if (remaining <= 40 && remaining >= 2 && remaining % 2 === 0) {
      // D20, D16, D8, etc.
      return { v: remaining / 2, mult: 2 };
    }

    // 2) Zone 51–110 : on essaie de préparer un finish propre (40, 32, etc.)
    if (remaining > 50 && remaining <= 110 && dartsLeft >= 2) {
      const candidateScores = [60, 57, 54, 51, 50, 48, 45, 40, 36, 32];
      const SCORE_TO_TARGET: Record<number, UIDart> = {
        60: { v: 20, mult: 3 }, // T20
        57: { v: 19, mult: 3 }, // T19
        54: { v: 18, mult: 3 }, // T18
        51: { v: 17, mult: 3 }, // T17
        50: { v: 25, mult: 2 }, // DBULL
        48: { v: 16, mult: 3 }, // T16
        45: { v: 15, mult: 3 }, // T15
        40: { v: 20, mult: 2 }, // D20
        36: { v: 18, mult: 2 }, // D18
        32: { v: 16, mult: 2 }, // D16
      };

      for (const score of candidateScores) {
        if (score >= remaining) continue;
        const newRemaining = remaining - score;

        if (
          (newRemaining === 50) ||
          (newRemaining <= 40 &&
            newRemaining >= 2 &&
            newRemaining % 2 === 0)
        ) {
          return SCORE_TO_TARGET[score];
        }
      }
    }

    // 3) Loin du finish : scoring lourd T20/T19
    if (remaining > 170) {
      return { v: 20, mult: 3 };
    }

    // 4) Zone 111–170 : on continue à bourriner T20
    return { v: 20, mult: 3 };
  }

  // -----------------------------
  // 4) "SCATTER" : COMMENT IL RÂTE AUTOUR DE LA CIBLE
  // -----------------------------
  function applyScatter(
    target: UIDart,
    mode: "scoring" | "double"
  ): UIDart {
    const s = skill;

    let pExact: number;
    let pRing: number;
    let pNeighbor: number;
    let pBig: number;

    if (mode === "double") {
      pExact = s.doubleExact;
      pRing = s.doubleRing;
      pNeighbor = s.doubleNeighbor;
      pBig = s.doubleBigMiss;
    } else {
      pExact = s.scoringExact;
      pRing = s.scoringRing;
      pNeighbor = s.scoringNeighbor;
      pBig = s.scoringBigMiss;
    }

    const r = Math.random();

    // EXACT
    if (r < pExact) {
      return target;
    }

    // MÊME NOMBRE, AUTRE ANNEAU (simple au lieu de double, etc.)
    if (r < pExact + pRing) {
      // Bull à part
      if (target.v === 25) {
        if (target.mult === 2) {
          // DBULL -> BULL
          return { v: 25, mult: 1 };
        }
        // BULL raté -> complètement à côté
        return { v: 0, mult: 1 };
      }

      let ringOptions: number[];
      if (target.mult === 3) {
        ringOptions = [1, 2]; // peut finir en simple ou double
      } else if (target.mult === 2) {
        ringOptions = [1]; // D -> S
      } else {
        // visait simple
        ringOptions = mode === "double" ? [2] : [1, 2, 3];
      }

      const mult =
        ringOptions[randomInt(0, ringOptions.length - 1)] as 1 | 2 | 3;

      return { v: target.v, mult };
    }

    // NEIGHBORS (cases à côté, ex: vise 17 mais touche 2 ou 3)
    if (r < pExact + pRing + pNeighbor) {
      if (target.v === 25) {
        // raté bull -> random simple sur la board
        const v =
          allSingles[randomInt(0, allSingles.length - 1)];
        return { v, mult: 1 };
      }

      const neigh = NEIGHBORS[target.v] ?? [target.v, target.v];
      const v = neigh[randomInt(0, neigh.length - 1)];

      // Pour les doubles, le miss crédible c'est le simple voisin
      const mult =
        mode === "double"
          ? 1
          : target.mult === 1
          ? 1
          : target.mult;

      return { v, mult };
    }

    // GROS MISS : complètement à côté
    if (Math.random() < 0.5) {
      return { v: 0, mult: 1 };
    }
    const v = allSingles[randomInt(0, allSingles.length - 1)];
    return { v, mult: 1 };
  }

  // -----------------------------
  // 5) BOUCLE SUR LES 3 FLÉCHETTES
  // -----------------------------
  let remaining = currentScore;

  for (let i = 0; i < 3; i++) {
    if (remaining <= 0) break;

    const dartsLeft = 3 - i;

    const ideal = hasX01EntryGate(config) && remaining === config!.startScore ? {v:20,mult:config!.inMode === "master" ? 3 : 2} as UIDart : chooseIdealTarget(remaining, dartsLeft);

    // Si on vise un double -> on applique la précision "double"
    const mode: "scoring" | "double" =
      ideal.mult === 2 ? "double" : "scoring";

    const hit = applyScatter(ideal, mode);

    darts.push(hit);

    if (hasX01EntryGate(config)) {
      const p = previewX01Darts(config, remaining, outMode, [{segment:hit.v,multiplier:hit.mult}]);
      remaining = p.remaining;
      if (p.bust || p.isFinish) break;
      continue;
    }
    const scored = dartScore(hit);

    // On ne simule pas les busts ultra précisément ici,
    // on s'aligne juste sur un plan cohérent
    remaining = Math.max(remaining - scored, 0);
  }

  return darts;
}

// ============================================================
// CHECKOUT helper (UI) — recalcul après CHAQUE fléchette / annuler
// - propose un finish selon le nombre de fléchettes restantes (1..3)
// - chart standard jusqu'à 170 (double-out)
// ============================================================

function computeCheckoutText(
  remaining: number,
  dartsLeft: number,
  outMode: "double" | "simple" | "master"
): string | null {
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  if (dartsLeft <= 0) return null;

  // En une visite (max 3 darts) on ne peut pas dépasser 180
  // => si >180, pas de checkout en 3 fléchettes
  if (remaining > 180) return null;

  type Dart = { code: string; score: number; kind: "S" | "D" | "T" | "B"; isFinisher: boolean };

  const all: Dart[] = [];
  const doubles: Dart[] = [];
  const masters: Dart[] = []; // doubles + triples (+ DBULL)

  // Singles / Doubles / Triples 1..20
  for (let n = 1; n <= 20; n++) {
    all.push({ code: `S${n}`, score: n, kind: "S", isFinisher: outMode !== "double" && outMode !== "master" }); // finisher en single-out seulement
    const d: Dart = { code: `D${n}`, score: 2 * n, kind: "D", isFinisher: true };
    all.push(d);
    doubles.push(d);
    masters.push(d);

    const t: Dart = { code: `T${n}`, score: 3 * n, kind: "T", isFinisher: outMode !== "double" }; // finisher en single/master
    all.push(t);
    masters.push(t);
  }

  // Bulls
  all.push({ code: "SBULL", score: 25, kind: "B", isFinisher: outMode === "simple" });
  const db: Dart = { code: "DBULL", score: 50, kind: "D", isFinisher: true };
  all.push(db);
  doubles.push(db);
  masters.push(db);

  const lastPool =
    outMode === "double" ? doubles :
    outMode === "master" ? masters :
    all;

  // Préférences "pro" (une seule variation)
  const preferredTriples = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10];
  const preferredDoubles = [20, 16, 18, 10, 12, 8, 6, 4, 2, 1, 5, 9, 14, 7, 3, 11, 13, 15, 17, 19, 25]; // 25 => DBULL

  function dartPenalty(d: Dart, isLast: boolean): number {
    // base : préférer moins de risque / plus standard
    if (d.code === "SBULL") return 40; // éviter bull (sauf nécessité)
    if (d.code === "DBULL") {
      // DBULL OK surtout en dernier dart
      return isLast ? 4 : 22;
    }

    const kind = d.code[0] as "S" | "D" | "T";
    const num = parseInt(d.code.slice(1), 10);

    if (kind === "T") {
      const idx = preferredTriples.indexOf(num);
      return idx >= 0 ? idx : 30 + (20 - num) * 0.25; // triples non standards pénalisés
    }

    if (kind === "D") {
      const mapped = num === 25 ? 25 : num;
      const idx = preferredDoubles.indexOf(mapped);
      return (isLast ? 0 : 6) + (idx >= 0 ? idx * 0.9 : 40);
    }

    // Singles : plutôt à éviter dans une ligne "pro"
    return 18 + (20 - num) * 0.15;
  }

  function scoreLine(line: Dart[]): number {
    // Priorité : finir en moins de darts (si possible),
    // puis choisir la ligne la plus "pro" (penalty le plus bas).
    let p = 0;
    for (let i = 0; i < line.length; i++) {
      p += dartPenalty(line[i], i === line.length - 1);
    }
    return line.length * 1000 + p;
  }

  function formatLine(line: Dart[]): string {
    return line.map((d) => d.code).join(" ");
  }

  let best: { line: Dart[]; score: number } | null = null;

  const maxDarts = Math.min(3, Math.max(1, dartsLeft));

  // On autorise de finir "avant" la fin de la volée (1 ou 2 darts),
  // mais on propose UNE seule ligne : la meilleure possible.
  for (let used = 1; used <= maxDarts; used++) {
    if (used === 1) {
      for (const a of lastPool) {
        if (a.score !== remaining) continue;

        // validation finisher selon outMode
        if (outMode === "double" && a.kind !== "D") continue;
        if (outMode === "master" && !(a.kind === "D" || a.kind === "T")) continue;

        const line = [a];
        const sc = scoreLine(line);
        if (!best || sc < best.score) best = { line, score: sc };
      }
    } else if (used === 2) {
      for (const a of all) {
        const rem1 = remaining - a.score;
        if (rem1 <= 0) continue;

        for (const b of lastPool) {
          if (a.score + b.score !== remaining) continue;

          if (outMode === "double" && b.kind !== "D") continue;
          if (outMode === "master" && !(b.kind === "D" || b.kind === "T")) continue;

          const line = [a, b];
          const sc = scoreLine(line);
          if (!best || sc < best.score) best = { line, score: sc };
        }
      }
    } else {
      for (const a of all) {
        const rem1 = remaining - a.score;
        if (rem1 <= 0) continue;

        for (const b of all) {
          const rem2 = rem1 - b.score;
          if (rem2 <= 0) continue;

          for (const c of lastPool) {
            if (a.score + b.score + c.score !== remaining) continue;

            if (outMode === "double" && c.kind !== "D") continue;
            if (outMode === "master" && !(c.kind === "D" || c.kind === "T")) continue;

            const line = [a, b, c];
            const sc = scoreLine(line);
            if (!best || sc < best.score) best = { line, score: sc };
          }
        }
      }
    }

    if (best && best.line.length === 1) break;
  }

  return best ? formatLine(best.line) : null;
}


// =============================================================
// Composant principal X01PlayV3
// =============================================================


// --- TEAM AVATAR (assets preferred) ---
type _TeamSkin = "pink" | "gold" | "blue" | "green";
const teamAvatarSrc = (skin: _TeamSkin) => getTeamAvatarUrl(skin);

// --- TEAM SKIN / PALETTE HELPERS ---
type TeamSkin = "pink" | "gold" | "blue" | "green";
const TEAM_SKIN_ORDER: TeamSkin[] = ["blue", "gold", "pink", "green"];
const TEAM_SKIN_COLORS: Record<TeamSkin, { primary: string; secondary: string }> = {
  blue: { primary: "#59e7ff", secondary: "#143747" },
  gold: { primary: "#ffd25f", secondary: "#4b3410" },
  pink: { primary: "#ff89dd", secondary: "#4d1f43" },
  green: { primary: "#7ff7b8", secondary: "#173f33" },
};
const fallbackTeamSkin = (index: number): TeamSkin => TEAM_SKIN_ORDER[Math.abs(index) % TEAM_SKIN_ORDER.length];
const resolveTeamSkin = (team: any, fallback: TeamSkin = "gold"): TeamSkin => {
  const n = String(team?.name ?? "").toLowerCase();
  const c = String(team?.color ?? "").toLowerCase();

  // name hints
  if (n.includes("pink") || n.includes("rose")) return "pink";
  if (n.includes("gold") || n.includes("jaune") || n.includes("yellow") || n.includes("or")) return "gold";
  if (n.includes("blue") || n.includes("bleu")) return "blue";
  if (n.includes("green") || n.includes("vert")) return "green";

  // color hints (hex-ish)
  if (c.includes("ff4f") || c.includes("ff00") || c.includes("pink") || c.includes("magenta")) return "pink";
  if (c.includes("ffcf") || c.includes("ffb8") || c.includes("gold") || c.includes("yellow")) return "gold";
  if (c.includes("18a0") || c.includes("00b0") || c.includes("blue") || c.includes("cyan")) return "blue";
  if (c.includes("00e6") || c.includes("00f5") || c.includes("green")) return "green";

  return fallback;
};
const teamPaletteFor = (team: any, index = 0) => {
  const fallback = fallbackTeamSkin(index);
  const skin = resolveTeamSkin(team, fallback);
  const palette = TEAM_SKIN_COLORS[skin];
  return {
    skin,
    primary: team?.color || palette.primary,
    secondary: palette.secondary,
    logoUrl: team?.logoDataUrl || team?.avatarUrl || getTeamAvatarUrl(skin),
  };
};
const teamAvatarUrl = (team: any, index = 0) => teamPaletteFor(team, index).logoUrl;

function QuickPartyScoreboard({
  players,
  teams,
  scores,
  activePlayerId,
  state,
  startScore,
  liveStatsByPlayer,
  avg3ByPlayer,
  lastVisitsByPlayer,
  themePrimary,
  themeSecondary,
  lang,
  showSeriesScore = false,
  seriesUnit = "sets",
  compactLandscape = false,
}: any) {
  const hasTeams = Array.isArray(teams) && teams.length > 0;
  const fr = String(lang || "fr").toLowerCase() === "fr";
  const primary = String(themePrimary || "#55e6ff");
  const secondary = String(themeSecondary || primary);

  const visitScoreFor = (pid: string): number | string | null => {
    const darts = (lastVisitsByPlayer?.[pid] || []) as UIDart[];
    if (!Array.isArray(darts) || darts.length === 0) return null;
    const entered = visitScoreInputFromDarts(darts);
    if (entered === "BUST") return "BUST";
    if (typeof entered === "number") return entered;
    return sumThrow(darts);
  };

  const playerStats = (pid: string) => {
    const live: any = liveStatsByPlayer?.[pid] || {};
    return {
      avg3: Number(avg3ByPlayer?.[pid] || 0),
      darts: Number(live?.dartsThrown ?? live?.darts ?? 0),
      lastScore: visitScoreFor(pid),
    };
  };

  const teamStats = (team: any) => {
    const ids = Array.isArray(team?.playerIds)
      ? team.playerIds.map(String)
      : Array.isArray(team?.players)
      ? team.players.map((p: any) => String(p?.id || "")).filter(Boolean)
      : [];
    let darts = 0;
    let weighted = 0;
    let lastScore: number | string | null = null;
    for (const pid of ids) {
      const st = playerStats(pid);
      darts += st.darts;
      weighted += st.avg3 * st.darts;
      if (pid === String(activePlayerId || "")) lastScore = st.lastScore;
      else if (lastScore == null && st.lastScore != null) lastScore = st.lastScore;
    }
    return {
      darts,
      avg3: darts > 0 ? weighted / darts : 0,
      lastScore,
    };
  };

  const cards = hasTeams
    ? teams.map((team: any) => {
        const st = teamStats(team);
        return {
          id: team.id,
          slotLabel: `${fr ? "E" : "T"}${Math.max(1, teams.findIndex((t: any) => t?.id === team.id) + 1)}`,
          name: team.name || (fr ? "ÉQUIPE" : "TEAM"),
          detail: (team.players || []).map((p: any) => p.name).join(" · "),
          score: Number(team.score ?? startScore),
          active: (team.playerIds || []).map(String).includes(String(activePlayerId || "")),
          legs: Number(state?.teamLegsWon?.[team.id] || 0),
          sets: Number(state?.teamSetsWon?.[team.id] || 0),
          teamColor: team.color || null,
          teamDark: (team as any).colorDark || null,
          logoUrl: (team as any).avatarUrl || (team as any).logoDataUrl || null,
          ...st,
        };
      })
    : (players || []).map((p: any, playerIndex: number) => {
        const st = playerStats(String(p.id));
        return {
          id: p.id,
          slotLabel: `J${playerIndex + 1}`,
          name: p.name || `J${playerIndex + 1}`,
          detail: "",
          score: Number(scores?.[p.id] ?? startScore),
          active: String(p.id) === String(activePlayerId || ""),
          legs: Number(state?.legsWon?.[p.id] || 0),
          sets: Number(state?.setsWon?.[p.id] || 0),
          ...st,
        };
      });

  const colorFor = (index: number) => {
    if (index === 0) return primary;
    if (index === 1) {
      if (secondary && secondary !== primary) return secondary;
      return `color-mix(in srgb, ${primary} 72%, white 28%)`;
    }
    const mixes = ["#ffffff", "#86ffd8", "#ffd86b", "#c79bff"];
    return `color-mix(in srgb, ${primary} 70%, ${mixes[index % mixes.length]} 30%)`;
  };

  const activeCard = cards.find((c: any) => c.active);
  const activeCardIndex = Math.max(0, cards.findIndex((c: any) => c.id === activeCard?.id));
  const activeAccent = String(activeCard?.teamColor || colorFor(activeCardIndex));
  const isDuelLike = cards.length === 2;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div
        style={{
          minHeight: compactLandscape ? 18 : 24,
          display: "grid",
          placeItems: "center",
          textAlign: "center",
          fontSize: compactLandscape ? 10.5 : 14,
          fontWeight: 1000,
          letterSpacing: 0.35,
          color: activeCard ? activeAccent : "#fff",
          textShadow: "0 2px 12px rgba(0,0,0,.55)",
        }}
      >
        {activeCard ? `${String(activeCard.name || "").toUpperCase()} · ${fr ? "À TOI DE JOUER !" : "YOUR TURN!"}` : ""}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: cards.length <= 1
            ? "minmax(0, 1fr)"
            : isDuelLike
            ? "repeat(2, minmax(0, 1fr))"
            : "repeat(auto-fit, minmax(150px, 1fr))",
          gap: isDuelLike ? 0 : 7,
          borderRadius: isDuelLike ? 22 : 0,
          overflow: isDuelLike ? "hidden" : "visible",
          boxShadow: isDuelLike ? "0 14px 34px rgba(0,0,0,.42)" : "none",
        }}
      >
        {cards.map((card: any, index: number) => {
          const accent = String(card.teamColor || colorFor(index));
          const accentDark = String(card.teamDark || `color-mix(in srgb, ${accent} 32%, #061019 68%)`);
          const cardIsActive = !!card.active;
          const cardBg = cardIsActive
            ? `linear-gradient(145deg, color-mix(in srgb, ${accent} 26%, white 74%) 0%, color-mix(in srgb, ${accent} 42%, white 58%) 100%)`
            : `linear-gradient(145deg, color-mix(in srgb, ${accentDark} 76%, #081018 24%) 0%, color-mix(in srgb, ${accentDark} 92%, #03070b 8%) 100%)`;

          // 1v1 : croisement volontaire des palettes.
          // Le texte d'un panneau reprend la tonalité du FOND de l'autre panneau.
          // Ainsi, quand le tour change, clair/foncé et couleurs de texte s'inversent ensemble.
          const oppositeIndex = isDuelLike ? (index === 0 ? 1 : 0) : index;
          const oppositeBaseAccent = String(cards[oppositeIndex]?.teamColor || colorFor(oppositeIndex));
          const oppositeBaseDark = String(cards[oppositeIndex]?.teamDark || `color-mix(in srgb, ${oppositeBaseAccent} 32%, #061019 68%)`);
          const oppositeIsActive = !!cards[oppositeIndex]?.active;
          const oppositePanelTone = oppositeIsActive
            ? `color-mix(in srgb, ${oppositeBaseAccent} 34%, white 66%)`
            : `color-mix(in srgb, ${oppositeBaseDark} 78%, white 22%)`;
          const bodyTextColor = isDuelLike
            ? oppositePanelTone
            : cardIsActive
            ? accentDark
            : "rgba(255,255,255,.96)";
          const metaTextColor = bodyTextColor;
          return (
            <div
              key={card.id}
              style={{
                position: "relative",
                minWidth: 0,
                minHeight: compactLandscape ? 0 : (isDuelLike ? 184 : 154),
                borderRadius: isDuelLike ? 0 : 18,
                border: cardIsActive
                  ? `2px solid color-mix(in srgb, ${accent} 78%, white 22%)`
                  : `1px solid color-mix(in srgb, ${accent} 42%, rgba(255,255,255,.10) 58%)`,
                background: cardBg,
                boxShadow: cardIsActive
                  ? `inset 0 0 0 1px rgba(255,255,255,.18), 0 0 26px color-mix(in srgb, ${accent} 38%, transparent 62%)`
                  : "inset 0 0 0 1px rgba(255,255,255,.055)",
                padding: compactLandscape ? "7px 7px 6px" : (isDuelLike ? "13px 13px 12px" : "10px 9px"),
                color: bodyTextColor,
                overflow: "hidden",
                transition: "background .2s ease, border-color .2s ease, box-shadow .2s ease",
              }}
            >
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  background: `radial-gradient(circle at ${index % 2 ? "90%" : "10%"} 0%, rgba(255,255,255,.18), transparent 34%), linear-gradient(180deg, rgba(255,255,255,.05), transparent 46%)`,
                }}
              />

              <div style={{ position: "relative", zIndex: 1, height: "100%", display: "grid", gridTemplateRows: "auto 1fr auto", gap: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                  <span
                    aria-hidden
                    style={{
                      width: 9,
                      height: 9,
                      flex: "0 0 auto",
                      borderRadius: 999,
                      background: cardIsActive ? "#fff" : "rgba(255,255,255,.28)",
                      boxShadow: cardIsActive ? `0 0 12px #fff, 0 0 18px ${accent}` : "none",
                    }}
                  />
                  <div
                    style={{
                      width: compactLandscape ? 27 : 34,
                      height: compactLandscape ? 27 : 34,
                      flex: compactLandscape ? "0 0 27px" : "0 0 34px",
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      background: cardIsActive ? "rgba(10,18,25,.30)" : "rgba(5,8,12,.40)",
                      border: cardIsActive ? "2px solid rgba(255,255,255,.40)" : "2px solid rgba(255,255,255,.22)",
                      boxShadow: "0 4px 12px rgba(0,0,0,.24)",
                      fontSize: 12,
                      fontWeight: 1000,
                      overflow: "hidden",
                    }}
                  >
                    {card.logoUrl ? (
                      <img src={card.logoUrl} alt="" aria-hidden style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      String(card.slotLabel || "J").toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    {String(card.name || "").trim().toUpperCase() !== String(card.slotLabel || "").trim().toUpperCase() ? (
                      <div style={{ fontSize: compactLandscape ? 10.5 : (isDuelLike ? 14 : 11), fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {card.name}
                      </div>
                    ) : null}
                    {card.detail ? (
                      <div style={{ marginTop: 1, fontSize: compactLandscape ? 7 : 8, opacity: 0.68, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{card.detail}</div>
                    ) : null}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 0 }}>
                  <div
                    style={{
                      fontSize: compactLandscape ? "clamp(36px, 6.4vw, 58px)" : (isDuelLike ? "clamp(58px, 15vw, 94px)" : "clamp(36px, 8vw, 62px)"),
                      lineHeight: 0.9,
                      fontWeight: 1000,
                      letterSpacing: -3,
                      fontVariantNumeric: "tabular-nums",
                      textShadow: cardIsActive ? "0 4px 18px rgba(0,0,0,.26)" : "0 4px 18px rgba(0,0,0,.40)",
                    }}
                  >
                    {card.score}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10, alignItems: "end" }}>
                  <div style={{ display: "grid", gap: compactLandscape ? 1.5 : 2.5, minWidth: 0, fontSize: compactLandscape ? 7.8 : (isDuelLike ? 10.5 : 8.5), fontWeight: 850 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 7 }}>
                      <span style={{ color: metaTextColor, opacity: 0.78, fontWeight: 1000 }}>{fr ? "AVG 3" : "3-DART AVG"}</span>
                      <b>{Number(card.avg3 || 0).toFixed(2)}</b>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 7 }}>
                      <span style={{ color: metaTextColor, opacity: 0.78, fontWeight: 1000 }}>{fr ? "DERNIÈRE" : "LAST SCORE"}</span>
                      <b>{card.lastScore == null ? "–" : card.lastScore}</b>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 7 }}>
                      <span style={{ color: metaTextColor, opacity: 0.78, fontWeight: 1000 }}>{fr ? "FLÉCHETTES" : "DARTS"}</span>
                      <b>{card.darts || 0}</b>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
}

export default function X01PlayV3({
  config,
  online = false,
  lobbyCode = null,
  onlineUserId = null,
  onExit,
  onFinishExit,
  onShowSummary,
  onReplaySameConfig,
  onReplayNewConfig,
  resume,
}: Props) {
  const [castStatusTick, setCastStatusTick] = React.useState(0);
  const [onlineExitingToLobby, setOnlineExitingToLobby] = React.useState(false);
  React.useEffect(() => subscribeGoogleCastStatus(() => setCastStatusTick((n) => n + 1)), []);
  // Fullscreen gameplay (mobile) — hide tabbar + lock global scroll
  useFullscreenPlay();
  const { theme } = useTheme();
  const awena = useAwenaOptional();
  
  const isTabletUi = useMediaQueryLocal("(min-width: 900px) and (orientation: landscape)");
  // Même seuil que GameplayLayout : inclut les téléphones Android en paysage.
  const isGameplayLandscape = useMediaQueryLocal("(min-width: 640px) and (orientation: landscape)");
const themePrimary = (theme as any)?.colors?.primary ?? (theme as any)?.primary ?? "#ffcc55";
  const themeSecondary = (theme as any)?.colors?.secondary ?? (theme as any)?.secondary ?? themePrimary;
  const isQuickParty = (config as any)?.quickParty === true || String((config as any)?.partyMode || "") === "quick";

  // ✅ IMPORTANT : on récupère aussi la langue courante de l’app
  const { t, lang } = useLang() as any;

  // ✅ Panel flottant JOUEURS (ouvre la liste existante dans un modal scrollable)
  const [playersPanelOpen, setPlayersPanelOpen] = React.useState(false);

  // =====================================================
  // 🔓 UNLOCK AUDIO (réutilisable)
  // -> on le fait au mount, ET tu pourras l’appeler au 1er tir/1er clic
  // =====================================================
  const ensureAudioUnlockedNow = React.useCallback(() => {
    try {
      x01EnsureAudioUnlocked();
    } catch {}
  }, []);

  // ✅ Preload + unlock audio + warm-up voices
  React.useEffect(() => {
    // ✅ installe l’unlock + preload sfx + warm-up voices
    x01SfxV3Preload();

    // ✅ tente un unlock immédiat (desktop / certains navigateurs)
    ensureAudioUnlockedNow();

    // ✅ warm-up voices (Chrome peut être vide au 1er getVoices)
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.getVoices?.();
        // certains navigateurs remplissent plus tard
        const handler = () => {
          try {
            window.speechSynthesis.getVoices?.();
          } catch {}
        };
        window.speechSynthesis.onvoiceschanged = handler;
      }
    } catch {}
  }, [ensureAudioUnlockedNow]);

  // ✅ Injecte la langue au module TTS pour éviter voix EN par défaut
  React.useEffect(() => {
    // lang attendu: "fr" | "it" | "en" | "es" ... (ou "fr-FR", etc.)
    // fallback sûr: français
    try {
      (x01SfxV3Configure as any)?.({ ttsLang: (lang as any) || "fr" });
    } catch {
      // ignore
    }

    // ✅ re-warm voices au changement de langue (utile sur Chrome)
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.getVoices?.();
      }
    } catch {}
  }, [lang]);

  // Pour éviter de sauvegarder le match plusieurs fois (History)
  const hasSavedMatchRef = React.useRef(false);
  // ID unique de la partie dans l'historique (même id pour "en cours" et "terminé")
  const historyIdRef = React.useRef<string | null>(null);

  // Autosave : log de toutes les fléchettes (dans l'ordre global)
  const replayDartsRef = React.useRef<X01DartInputV3[]>([]);
  const isReplayingRef = React.useRef(false);
  const hasReplayedRef = React.useRef(false);
  const x01DiagnosticEventsRef = React.useRef<any[]>([]);
  const resumeFailedRef = React.useRef(false);
  const [resumeFailure, setResumeFailure] = React.useState<string | null>(null);
  const autosaveCreatedAtRef = React.useRef(Date.now());
  const historyCheckpointLastAtRef = React.useRef(0);

  React.useEffect(() => {
    warmX01CriticalCheckpointStorage();
  }, []);

  // ✅ IMPORTANT : déclarer players avant tout hook/useMemo qui l'utilise
  const players = Array.isArray((config as any)?.players) ? ((config as any).players as any[]) : [];

  // ONLINE STRICT : ordre de départ déterministe sur tous les appareils.
  // En online on ne laisse jamais le moteur tirer un ordre aléatoire localement,
  // sinon chaque téléphone peut démarrer avec un joueur actif différent.
  const effectiveOnlinePre = !!online || !!lobbyCode || !!(config as any)?.online || !!(config as any)?.lobbyCode || !!(config as any)?.onlineLobbyCode;
  const effectiveRuntimeConfig = React.useMemo(() => {
    if (!effectiveOnlinePre) return config;
    return {
      ...(config as any),
      online: true,
      onlineMode: (config as any)?.onlineMode || "x01",
      lobbyCode: lobbyCode || (config as any)?.lobbyCode || (config as any)?.onlineLobbyCode || null,
      serveMode: "alternate",
      randomOrder: false,
      randomStart: false,
      shufflePlayers: false,
    } as any;
  }, [config, effectiveOnlinePre, lobbyCode]);

 // =====================================================
// ✅ Bot avatars fallback (si un BOT n'a pas avatarDataUrl dans config)
// -> on charge la liste des bots et on résout l'avatar proprement
// =====================================================

const botsMap = React.useMemo(() => {
  try {
    const bots = (loadBots as any)?.() || [];
    const m: Record<string, any> = {};
    for (const b of bots) {
      if (b?.id) m[String(b.id)] = b;
    }
    return m;
  } catch {
    return {};
  }
}, []);

// ✅ AVATAR RESOLVER UNIQUE (humains + bots)
const resolveAvatar = React.useCallback(
  (p: any): string | null => {
    if (!p) return null;

    // 1) champs directs sur le player (humain ou bot)
    const direct =
      p.avatarDataUrl ??
      p.avatarUrl ??
      p.photoUrl ??
      p.avatar ??
      null;

    if (direct) return direct;

    // 2) cache avatar local/R2 : indispensable pour Cast/TV quand la config
    // de partie ne transporte qu'un id de profil.
    try {
      const cached = getAvatarCacheFast(String(p.id || ""));
      const cachedSrc =
        cached?.avatarUrl ??
        cached?.avatarPath ??
        cached?.avatarThumbDataUrl ??
        cached?.avatarDataUrl ??
        null;
      if (cachedSrc) return cachedSrc;
    } catch {}

    // 3) fallback BOT : on tente via botsMap (id du player)
    if (p.isBot) {
      const b = botsMap[String(p.id)];
      return (
        b?.avatarDataUrl ??
        b?.avatarUrl ??
        b?.photoUrl ??
        b?.avatar ??
        null
      );
    }

    return null;
  },
  [botsMap]
);

const castAvatarPayloadFromAny = React.useCallback(
  (entity: any, preferredSrc?: string | null) => {
    const candidates = [
      preferredSrc,
      entity?.avatarUrl,
      entity?.photoUrl,
      entity?.imageUrl,
      entity?.profile?.avatarUrl,
      entity?.profile?.photoUrl,
      entity?.meta?.avatarUrl,
      entity?.meta?.photoUrl,
      entity?.avatarDataUrl,
      entity?.photoDataUrl,
      entity?.profile?.avatarDataUrl,
      entity?.profile?.photoDataUrl,
      entity?.meta?.avatarDataUrl,
      entity?.avatar,
    ];

    for (const raw of candidates) {
      const src = typeof raw === "string" ? raw.trim() : "";
      if (!src) continue;

      if (/^(https?:|\/)/i.test(src)) {
        return { avatarUrl: src };
      }

      if (/^data:image\//i.test(src)) {
        if (src.length <= 120_000) return { avatarDataUrl: src };
      }
    }

    return {};
  },
  []
);

const profileById = React.useMemo(() => {
  const m: Record<string, { avatarDataUrl: string | null; name: string; countryCode?: string | null }> = {};
  for (const p of players as any[]) {
    m[p.id] = {
      avatarDataUrl: resolveAvatar(p),
      name: p.name,
      countryCode: resolveX01PlayerCountryCode(p),
    };
  }
  return m;
}, [players, resolveAvatar]);

// Overlay "Résumé de la manche" (EndOfLegOverlay)
const [summaryOpen, setSummaryOpen] = React.useState(false);
const [floatingPanel, setFloatingPanel] = React.useState<X01InfoPanel | null>(null);
const [, refreshFloatingStats] = React.useReducer((n:number)=>n+1,0);
const [summaryLegStats, setSummaryLegStats] = React.useState<LegStats | null>(
  null
);

const summaryPlayersById = React.useMemo(() => {
  return Object.fromEntries(
    (Array.isArray((config as any)?.players) ? (config as any).players : []).map((p: any) => [
      p.id,
      {
        id: p.id,
        name: p.name || "Joueur",
        avatarDataUrl: resolveAvatar(p),
      },
    ])
  );
}, [(config as any)?.players, resolveAvatar]);

const {
  state,
  liveStatsByPlayer,
  activePlayerId,
  scores,
  status,
  throwDart,
  throwVisit,
  rebuildFromDarts, // 🔁 UNDO fiable depuis l'historique UI complet
  getCurrentEngineState, // ✅ état moteur frais pour éviter les hits fantômes après changement de joueur
  startNextLeg,
  expireMatchTimer,
  confirmTimerBull,
} = useX01EngineV3({ config: effectiveRuntimeConfig as any });

// Absolute deadlines survive reload and browser background throttling.
// Local timed rules only: online clocks require server authority.
const localTimed = !effectiveOnlinePre && !!(x01MatchTimerSeconds(config)||normalizeX01TimerSeconds(config.visitTimerSeconds));
const clockRef = React.useRef<X01ClockSnapshot|null>(null);
const clockRestoredRef = React.useRef(false);
if (!clockRestoredRef.current) {
  const saved=resume?.x01Diagnostics?.clock;
  clockRef.current=saved && (saved.matchDeadline===null||Number.isFinite(saved.matchDeadline)) &&
    (saved.visitDeadline===null||Number.isFinite(saved.visitDeadline)) &&
    (saved.visitKey===null||typeof saved.visitKey==="string") ? saved : null;
  clockRestoredRef.current=true;
}
const syncClock = React.useCallback(() => {
  if(!localTimed || resumeFailedRef.current || (resume && !hasReplayedRef.current))return null;
  clockRef.current=syncX01Clock(config,getCurrentEngineState(),replayDartsRef.current.length,clockRef.current,Date.now());
  return clockRef.current;
},[localTimed,config,getCurrentEngineState,resume]);
const [clockNow,setClockNow]=React.useState(Date.now);
const clockGateRef=React.useRef<()=>boolean>(()=>true);
const clockTickRef=React.useRef<()=>void>(()=>{});
const clockGate=React.useCallback(()=>clockGateRef.current(),[]);
const safePlayersForOnline = React.useMemo(() => (Array.isArray(players) ? players : []), [players]);
const activePlayer = safePlayersForOnline.find((p: any) => String(p?.id) === String(activePlayerId)) || null;

// Ordre d'affichage du panneau JOUEURS = ordre réel de jeu.
// On ne trie pas par score ici : le joueur qui commence doit rester en haut,
// puis les suivants dans la rotation exacte de la partie.
const playersInTurnOrder = React.useMemo(() => {
  const list = Array.isArray(players) ? players : [];
  const byId = new Map(list.map((p: any) => [String(p?.id || ""), p]));
  const order = Array.isArray((state as any)?.throwOrder) ? (state as any).throwOrder.map(String) : [];
  const out: any[] = [];
  const seen = new Set<string>();
  for (const id of order) {
    const p = byId.get(String(id));
    if (p && !seen.has(String(id))) {
      out.push(p);
      seen.add(String(id));
    }
  }
  for (const p of list) {
    const id = String(p?.id || "");
    if (id && !seen.has(id)) out.push(p);
  }
  return out.length ? out : list;
}, [players, (state as any)?.throwOrder]);

const activePlayerDartSetThumb = React.useMemo(() => {
  const actualDartSet = getDartSetMedallionSrcById((activePlayer as any)?.dartSetId);
  return actualDartSet || getProBotBrandLogoForPlayer(activePlayer);
}, [activePlayer]);

const activePlayerDartSetIsBrand = React.useMemo(() => {
  if (getDartSetMedallionSrcById((activePlayer as any)?.dartSetId)) return false;
  return !!getProBotBrandLogoForPlayer(activePlayer);
}, [activePlayer]);

const activePlayerDartSetBg = React.useMemo(
  () => activePlayerDartSetIsBrand ? "#07101a" : getDartSetMedallionBgById((activePlayer as any)?.dartSetId),
  [activePlayer, activePlayerDartSetIsBrand]
);

// ONLINE strict : X01PlayV3 est parfois lancé avec online/lobbyCode dans config sans props explicites.
// On centralise donc l'état online ici pour éviter que les deux appareils puissent saisir en même temps.
const effectiveOnline = effectiveOnlinePre;
const effectiveLobbyCode = String(lobbyCode || (config as any)?.lobbyCode || (config as any)?.onlineLobbyCode || "").trim().toUpperCase();
const readOnlineSessionUserId = React.useCallback(() => {
  try {
    const fromApi = (onlineApi as any)?.loadAuthFromLS?.();
    const readRaw = (key: string) => {
      try { return window.localStorage.getItem(key); } catch { return null; }
    };
    const parse = (raw: string | null) => {
      if (!raw) return null;
      try { return JSON.parse(raw); } catch { return null; }
    };
    const candidates = [
      fromApi,
      parse(readRaw("dc_online_auth_supabase_v1")),
      parse(readRaw("dc_online_auth_v1")),
      parse(readRaw("dc_auth_v7")),
      parse(readRaw("auth")),
    ].filter(Boolean);

    for (const session of candidates as any[]) {
      const uid = String(
        session?.user?.id ||
        session?.userId ||
        session?.id ||
        session?.profile?.userId ||
        session?.profile?.user_id ||
        session?.profile?.id ||
        ""
      ).trim();
      if (uid) return uid;
    }
  } catch {}
  return "";
}, []);
const [onlineLocalUserId, setOnlineLocalUserId] = React.useState<string>(() => readOnlineSessionUserId());
React.useEffect(() => {
  if (!effectiveOnline) return;
  let alive = true;
  const sync = () => {
    const uid = readOnlineSessionUserId();
    if (alive && uid) setOnlineLocalUserId(uid);
  };
  sync();
  (onlineApi as any)?.restoreSession?.().then(sync).catch(sync);
  const id = window.setInterval(sync, 1500);
  return () => {
    alive = false;
    window.clearInterval(id);
  };
}, [effectiveOnline, readOnlineSessionUserId]);

// Présence du joueur pendant toute la partie online. Le heartbeat est indépendant
// du replay X01 : une perte de visibilité ne débloque jamais le tour de l'autre appareil.
React.useEffect(() => {
  if (!effectiveOnline || !effectiveLobbyCode) return;
  const touch = () => {
    const presence = typeof document !== "undefined" && document.hidden ? "away" : "online";
    Promise.resolve((onlineApi as any).touchLobby?.(effectiveLobbyCode, presence)).catch(() => {});
  };
  touch();
  const id = window.setInterval(touch, 30000);
  document.addEventListener("visibilitychange", touch);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", touch);
  };
}, [effectiveOnline, effectiveLobbyCode]);

// ONLINE STRICT: priorité absolue à la session locale réelle. Les ids transportés dans
// config/route peuvent être l'id de l'hôte ou du joueur actif, donc ils ne doivent jamais
// déverrouiller le keypad d'un autre appareil.
// ONLINE STRICT V19 : priorité au userId fourni par App.tsx (session online du compte réellement connecté).
// Le fallback localStorage peut être stale après changement de compte/appareil et verrouiller le
// mauvais joueur après la première rotation. Il ne sert donc qu’en secours si App ne fournit rien.
const onlineCurrentUserId = String(onlineUserId || onlineLocalUserId || "").trim();
const onlineActivePlayerId = String(activePlayerId || "").trim();

// ONLINE STRICT TURN LOCK
// Un appareil ne peut scorer QUE pour le compte connecté à cet appareil.
// On compare plusieurs formes d'identifiant car les joueurs online peuvent arriver
// avec id/userId/profileId selon la route de création du salon.
const onlineActiveIdentitySet = React.useMemo(() => {
  const ids = [
    onlineActivePlayerId,
    (activePlayer as any)?.id,
    (activePlayer as any)?.userId,
    (activePlayer as any)?.user_id,
    (activePlayer as any)?.profileId,
    (activePlayer as any)?.profile_id,
    (activePlayer as any)?.ownerUserId,
    (activePlayer as any)?.owner_user_id,
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  return new Set(ids);
}, [onlineActivePlayerId, activePlayer]);

// ONLINE STRICT : le moteur X01 V3 peut exposer la partie active en "running" OU "playing"
// selon le chemin de lancement/reprise. Avant ce correctif, "playing" affichait le keypad
// mais tous les handlers étaient no-op, ce qui donnait un keypad visible et inaccessible
// sur les deux appareils.
const onlineMatchIsLive = status === "running" || status === "playing";
const onlineIsMyTurn = !effectiveOnline || (
  onlineMatchIsLive &&
  !!onlineCurrentUserId &&
  onlineActiveIdentitySet.has(String(onlineCurrentUserId))
);
// En ONLINE, l'absence de session locale = verrouillé. On préfère bloquer que laisser
// un appareil scorer pour le mauvais compte.
const onlineTurnLocked = !!effectiveOnline && onlineMatchIsLive && !onlineIsMyTurn;
const onlineCanScore = !effectiveOnline || onlineIsMyTurn;
const onlineStrictDebugLabel = effectiveOnline
  ? `status=${status} live=${onlineMatchIsLive ? "yes" : "no"} local=${onlineCurrentUserId || "NO_SESSION"} active=${onlineActivePlayerId || "NO_ACTIVE"} canScore=${onlineCanScore ? "yes" : "no"}`
  : "local";

const activePlayerCountryFlagSrc = React.useMemo(() => {
  const direct = resolveX01PlayerCountryCode(activePlayer) ||
    (activePlayer ? profileById[String((activePlayer as any).id)]?.countryCode || null : null);
  return getCountryFlagSrc(direct || undefined);
}, [activePlayer, profileById]);

const [onlineChatOpen, setOnlineChatOpen] = React.useState(false);
const [onlineChatDraft, setOnlineChatDraft] = React.useState("");
const [onlineChatMessages, setOnlineChatMessages] = React.useState<any[]>([]);
const [onlineChatUnread, setOnlineChatUnread] = React.useState(0);
const [onlineChatToast, setOnlineChatToast] = React.useState<any | null>(null);
const [pendingOnlineVisitConfirm, setPendingOnlineVisitConfirm] = React.useState<any | null>(null);

const normalizeOnlineChatMessage = React.useCallback((row: any) => {
  const payload = row?.message && typeof row.message === "object" ? row.message : row || {};
  const text = String(row?.text ?? payload?.text ?? payload?.message ?? "").trim();
  if (!text) return null;
  const clientId = String(row?.clientId || row?.client_id || payload?.clientId || payload?.client_id || "");
  const createdAt = row?.createdAt || row?.created_at || payload?.createdAt || payload?.created_at || new Date().toISOString();
  const type = String(row?.type || payload?.type || "game-chat");
  const system = Boolean(row?.system || payload?.system || type === "system" || type.startsWith("system:"));
  const kind = String(row?.kind || payload?.kind || "");
  return {
    id: String(clientId || row?.id || payload?.id || `${createdAt}:${row?.userId || row?.user_id || payload?.userId || payload?.user_id || ""}:${text}`),
    clientId,
    userId: String(row?.userId || row?.user_id || payload?.userId || payload?.user_id || ""),
    name: system ? String(row?.name || row?.nickname || payload?.name || payload?.nickname || "Système") : String(row?.name || row?.nickname || payload?.name || payload?.nickname || "Joueur"),
    text,
    type,
    system,
    kind,
    createdAt,
  };
}, []);

const pushOnlineChatMessage = React.useCallback((row: any, options?: { silent?: boolean }) => {
  const msg = normalizeOnlineChatMessage(row);
  if (!msg) return;
  setOnlineChatMessages((prev) => {
    const arr = Array.isArray(prev) ? prev : [];
    const msgClientId = String((msg as any)?.clientId || "");
    const msgKey = String(msg?.id || "");
    const msgUser = String(msg?.userId || "");
    const msgText = String(msg?.text || "");
    const msgTime = Date.parse(String(msg?.createdAt || "")) || Date.now();
    if (arr.some((m) => {
      const mClientId = String((m as any)?.clientId || "");
      if (msgClientId && mClientId && msgClientId === mClientId) return true;
      if (msgKey && String(m?.id || "") === msgKey) return true;
      const mTime = Date.parse(String(m?.createdAt || "")) || 0;
      return String(m?.userId || "") === msgUser && String(m?.text || "") === msgText && Math.abs(mTime - msgTime) < 5000;
    })) return arr;
    return [...arr.slice(-39), msg];
  });
  if (!options?.silent && !onlineChatOpen) {
    setOnlineChatUnread((n) => Math.min(99, Number(n || 0) + 1));
    setOnlineChatToast(msg);
    if (typeof window !== "undefined") {
      window.setTimeout(() => setOnlineChatToast((cur) => (cur?.id === msg.id ? null : cur)), 3600);
    }
  }
}, [normalizeOnlineChatMessage, onlineChatOpen]);

const onlineSystemChatSentRef = React.useRef<Set<string>>(new Set());

const postOnlineSystemChat = React.useCallback(async (text: string, kind: string, key: string, options?: { localOnly?: boolean }) => {
  const cleanText = String(text || "").trim();
  const cleanKey = String(key || `${kind}:${cleanText}`).trim();
  if (!effectiveOnline || !effectiveLobbyCode || !cleanText || !cleanKey) return;
  if (onlineSystemChatSentRef.current.has(cleanKey)) return;
  onlineSystemChatSentRef.current.add(cleanKey);

  const clientId = `sys_${effectiveLobbyCode}_${kind}_${Math.abs(hashStringForOnlineChat(cleanKey))}_${Date.now()}`;
  const optimistic = {
    id: clientId,
    clientId,
    userId: "system",
    name: "Système",
    text: cleanText,
    type: "system",
    system: true,
    kind,
    createdAt: new Date().toISOString(),
  };

  pushOnlineChatMessage(optimistic, { silent: false });
  if (options?.localOnly) return;

  try {
    const saved = await postOnlineChatMessage(effectiveLobbyCode, {
      clientId,
      text: cleanText,
      name: "Système",
      userId: "system",
      type: "system",
      system: true,
      kind,
      key: cleanKey,
    });
    pushOnlineChatMessage(saved, { silent: true });
  } catch (e) {
    console.warn("[X01PlayV3] online system chat failed", e);
  }
}, [effectiveOnline, effectiveLobbyCode, pushOnlineChatMessage]);

React.useEffect(() => {
  if (!effectiveOnline || !effectiveLobbyCode) return;
  let alive = true;
  fetchOnlineChatMessages(effectiveLobbyCode, 40)
    .then((rows) => {
      if (!alive) return;
      const list = (Array.isArray(rows) ? rows : [])
        .map(normalizeOnlineChatMessage)
        .filter(Boolean);
      setOnlineChatMessages(list as any[]);
    })
    .catch(() => {});
  return () => { alive = false; };
}, [effectiveOnline, effectiveLobbyCode, normalizeOnlineChatMessage]);

React.useEffect(() => {
  if (!effectiveOnline || !effectiveLobbyCode) return;
  const cleanups: Array<() => void> = [];
  const cleanupStream = onlineApi.subscribeOnlineStream(effectiveLobbyCode, {
    onMessage: (message: any) => pushOnlineChatMessage(message),
  });
  if (typeof cleanupStream === "function") cleanups.push(cleanupStream);

  // Fallback indispensable après veille téléphone / EventSource coupé : le chat continue par polling léger.
  const cleanupPollMaybe = subscribeOnlineChatMessages(effectiveLobbyCode, (message: any) => pushOnlineChatMessage(message));
  if (typeof cleanupPollMaybe === "function") {
    cleanups.push(() => { try { (cleanupPollMaybe as any)(); } catch {} });
  }

  return () => cleanups.forEach((fn) => { try { fn(); } catch {} });
}, [effectiveOnline, effectiveLobbyCode, pushOnlineChatMessage]);

React.useEffect(() => {
  if (onlineChatOpen) setOnlineChatUnread(0);
}, [onlineChatOpen]);

const sendOnlineChat = React.useCallback(async () => {
  const text = onlineChatDraft.trim();
  if (!effectiveOnline || !effectiveLobbyCode || !text) return;
  const me = safePlayersForOnline.find((p: any) => String(p?.id || p?.userId || "") === String(onlineCurrentUserId || onlineUserId || onlineLocalUserId || activePlayerId || "")) || activePlayer || safePlayersForOnline[0];
  const clientId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const optimistic = {
    id: clientId,
    clientId,
    userId: onlineCurrentUserId || me?.id || "",
    name: me?.name || profileById[String(me?.id || "")]?.name || "Moi",
    text,
    createdAt: new Date().toISOString(),
  };
  setOnlineChatDraft("");
  pushOnlineChatMessage(optimistic, { silent: true });
  try {
    const saved = await postOnlineChatMessage(effectiveLobbyCode, {
      clientId,
      text,
      name: optimistic.name,
      userId: optimistic.userId,
      type: "game-chat",
    });
    pushOnlineChatMessage(saved, { silent: true });
  } catch (e) {
    console.warn("[X01PlayV3] online chat send failed", e);
  }
}, [effectiveOnline, effectiveLobbyCode, onlineChatDraft, safePlayersForOnline, onlineCurrentUserId, activePlayerId, activePlayer, profileById, pushOnlineChatMessage]);

// ONLINE : annonce automatiquement le joueur au trait dans le chat système.
const onlineLastTurnSystemKeyRef = React.useRef("");
React.useEffect(() => {
  if (!effectiveOnline || !effectiveLobbyCode || !(status === "running" || status === "playing") || !activePlayer) return;
  const code = effectiveLobbyCode;
  const hostUserId = String((config as any)?.hostUserId || (config as any)?.onlineHostUserId || safePlayersForOnline.find((p: any) => p?.isHost)?.userId || safePlayersForOnline.find((p: any) => p?.isHost)?.id || "").trim();
  const shouldAnnounce = hostUserId ? String(onlineCurrentUserId || "") === hostUserId : String(onlineCurrentUserId || "") === String(onlineActivePlayerId || "");
  if (!shouldAnnounce) return;
  const playerName = String((activePlayer as any)?.name || (activePlayer as any)?.displayName || (activePlayer as any)?.nickname || "Joueur");
  const replayCount = Array.isArray(replayDartsRef.current) ? replayDartsRef.current.length : 0;
  const key = `turn:${code}:${String(onlineActivePlayerId || "")}:${replayCount}`;
  if (onlineLastTurnSystemKeyRef.current === key) return;
  onlineLastTurnSystemKeyRef.current = key;
  window.setTimeout(() => {
    postOnlineSystemChat(`🎯 À ${playerName} de jouer`, "turn", key).catch(() => {});
  }, 120);
}, [effectiveOnline, effectiveLobbyCode, status, activePlayerId, activePlayer, onlineActivePlayerId, onlineCurrentUserId, config, safePlayersForOnline, postOnlineSystemChat]);

// ONLINE : mémorise la partie active pour pouvoir reprendre après refresh / appel / veille.
// Important : on nettoie cette entrée dès que le match est réellement terminé, sinon le hub
// peut proposer de reprendre une ancienne partie et rouvrir un état incomplet.
React.useEffect(() => {
  if (!effectiveOnline || !effectiveLobbyCode || typeof window === "undefined") return;
  const code = effectiveLobbyCode;
  const terminalStatus = String(status || "").toLowerCase();
  if (terminalStatus === "match_end" || terminalStatus === "ended" || terminalStatus === "finished" || terminalStatus === "closed") {
    try {
      window.localStorage.removeItem("dc_online_active_match_v1");
      window.localStorage.removeItem(`dc_online_active_match_${code}`);
    } catch {}
    return;
  }
  const payload = {
    kind: "x01",
    route: "x01_play_v3",
    lobbyCode: code,
    lobbyId: (config as any)?.lobbyId || null,
    onlineMode: "x01",
    status: terminalStatus || "playing",
    at: Date.now(),
    params: {
      resumeId: null,
      fresh: Date.now(),
      online: true,
      onlineMode: "x01",
      lobbyCode: code,
      lobbyId: (config as any)?.lobbyId || null,
      players: safePlayersForOnline,
      config: { ...(config as any), online: true, onlineMode: "x01", lobbyCode: code },
    },
  };
  try {
    window.localStorage.setItem("dc_online_active_match_v1", JSON.stringify(payload));
    window.localStorage.setItem(`dc_online_active_match_${code}`, JSON.stringify(payload));
  } catch {}
}, [effectiveOnline, effectiveLobbyCode, status, config, safePlayersForOnline]);

// ONLINE : empêche la mise en veille pendant une partie et tente une resynchro après retour écran/app.
React.useEffect(() => {
  const terminalStatus = String(status || "").toLowerCase();
  if (!effectiveOnline || !effectiveLobbyCode || terminalStatus === "match_end" || terminalStatus === "ended" || terminalStatus === "finished" || terminalStatus === "closed") return;
  if (typeof window === "undefined") return;

  let wakeLock: any = null;
  let stopped = false;

  const requestWakeLock = async () => {
    try {
      const nav: any = navigator as any;
      if (!nav?.wakeLock?.request || document.visibilityState !== "visible") return;
      wakeLock = await nav.wakeLock.request("screen");
      wakeLock?.addEventListener?.("release", () => {});
    } catch {
      // Android/Chrome ancien ou permission refusée : on garde les resync visibilité ci-dessous.
    }
  };

  const resyncAfterResume = async () => {
    if (stopped) return;
    try { await requestWakeLock(); } catch {}
    try {
      const row = await (onlineApi as any).fetchMatchByCode?.(effectiveLobbyCode);
      const statePayload = row?.state_json || row?.state || null;
      if (statePayload && typeof statePayload === "object") {
        try { window.localStorage.setItem(`dc_online_resume_${effectiveLobbyCode}`, JSON.stringify({ row, at: Date.now() })); } catch {}
      }
    } catch {}
    try {
      const rows = await fetchOnlineChatMessages(effectiveLobbyCode, 40);
      (Array.isArray(rows) ? rows : []).forEach((m) => pushOnlineChatMessage(m, { silent: true }));
    } catch {}
  };

  requestWakeLock().catch(() => {});
  const onVisible = () => { if (document.visibilityState === "visible") resyncAfterResume().catch(() => {}); };
  window.addEventListener("focus", onVisible);
  window.addEventListener("online", onVisible);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    stopped = true;
    window.removeEventListener("focus", onVisible);
    window.removeEventListener("online", onVisible);
    document.removeEventListener("visibilitychange", onVisible);
    try { wakeLock?.release?.(); } catch {}
  };
}, [effectiveOnline, effectiveLobbyCode, status, pushOnlineChatMessage]);


// ============================================================
// ONLINE X01 V3 — synchronisation Supabase Realtime par replayDarts
// - Le joueur qui valide une volée publie le replay complet dans online_matches.
// - Les autres clients pollent le match et appliquent uniquement les nouvelles fléchettes.
// - On garde cette couche additive: elle ne remplace pas le moteur X01 V3 local.
// ============================================================
const onlineLobbyCode = effectiveLobbyCode;
const isOnlineMatch = effectiveOnline;
const onlineAppliedDartsCountRef = React.useRef(0);
const onlinePublishingRef = React.useRef(false);
const onlineLastRemoteSigRef = React.useRef("");

const publishOnlineReplayState = React.useCallback(async (reason: string = "visit") => {
  if (!isOnlineMatch || !onlineLobbyCode) return;
  if (onlinePublishingRef.current) return;
  const darts = Array.isArray(replayDartsRef.current) ? replayDartsRef.current : [];
  onlineAppliedDartsCountRef.current = darts.length;
  onlinePublishingRef.current = true;
  try {
    await (onlineApi as any).updateMatchState?.({
      lobbyCode: onlineLobbyCode,
      status: getCurrentEngineState()?.status === "match_end" ? "ended" : "started",
      state: {
        mode: "x01",
        onlineMode: "x01",
        lobbyCode: onlineLobbyCode,
        lobbyId: (config as any)?.lobbyId || null,
        hostUserId: (config as any)?.hostUserId || (config as any)?.onlineHostUserId || null,
        x01ConfigV3: effectiveRuntimeConfig,
        config: effectiveRuntimeConfig,
        players,
        __x01OnlineSyncVersion: 2,
        __x01OnlineReason: reason,
        __x01OnlineDarts: darts,
        __x01OnlineDartsCount: darts.length,
        __x01OnlineUpdatedAt: Date.now(),
        __x01OnlineUpdatedBy: onlineCurrentUserId || null,
      },
    });
  } catch (error) {
    console.warn("[X01PlayV3][ONLINE] publish replay state failed", error);
  } finally {
    onlinePublishingRef.current = false;
  }
}, [isOnlineMatch, onlineLobbyCode, getCurrentEngineState, effectiveRuntimeConfig, players, onlineCurrentUserId]);

const rebuildOnlineLastVisitsFromDarts = React.useCallback((darts: X01DartInputV3[]) => {
  const visitsByPlayer: Record<string, UIDart[]> = {};
  let currentPid = "";
  let currentVisit: UIDart[] = [];

  const flush = () => {
    if (currentPid && currentVisit.length) {
      visitsByPlayer[currentPid] = currentVisit.slice(-3);
    }
  };

  for (const dart of Array.isArray(darts) ? darts : []) {
    const pid = String((dart as any)?.playerId || (dart as any)?.pid || (dart as any)?.profileId || "").trim();
    const uiDart: UIDart = {
      v: Number((dart as any)?.segment || 0) === 25 ? 25 : Number((dart as any)?.segment || 0),
      mult: Number((dart as any)?.multiplier || 1) as any,
      source: (dart as any)?.source,
      scoreInputMode: (dart as any)?.scoreInputMode,
      visitScoreInput: (dart as any)?.visitScoreInput,
      visitScoreSource: (dart as any)?.visitScoreSource,
    } as any;

    if (!pid) continue;
    if (pid !== currentPid || currentVisit.length >= 3) {
      flush();
      currentPid = pid;
      currentVisit = [];
    }
    currentVisit.push(uiDart);
  }

  flush();
  return visitsByPlayer;
}, []);

// ============================================================
// 🔁 Force resync UI depuis le moteur (UNDO cross-joueur)
// - Sync currentThrow + lastVisitsByPlayer (utilisé par PlayersListOnly)
// ============================================================
const syncUiFromEngineState = React.useCallback((engineState: any) => {
  currentThrowFromEngineRef.current = true;

  const pid = String(engineState?.activePlayer || "");
  const v: any = engineState?.visit;

  const raw: UIDart[] =
    v?.darts && Array.isArray(v.darts) && v.darts.length
      ? v.darts.map((d: any) => ({
          v: d.segment,
          mult: d.multiplier as 1 | 2 | 3,
          source: d?.source,
          scoreInputMode: d?.scoreInputMode,
          visitScoreInput: d?.visitScoreInput,
          visitScoreSource: d?.visitScoreSource,
        } as any))
      : v?.dartsThrown && Array.isArray(v.dartsThrown) && v.dartsThrown.length
      ? v.dartsThrown.map((d: any) => ({
          v: d.value,
          mult: d.mult as 1 | 2 | 3,
          source: d?.source,
          scoreInputMode: d?.scoreInputMode,
          visitScoreInput: d?.visitScoreInput,
          visitScoreSource: d?.visitScoreSource,
        } as any))
      : [];

  setCurrentThrow(raw);

  // ✅ CRITIQUE: la liste joueurs lit lastVisitsByPlayer, pas currentThrow.
  // On ne nettoie jamais une dernière volée avec [] : un changement de joueur
  // crée souvent une visite vide côté moteur.
  if (pid && raw.length > 0) {
    setLastVisitsByPlayer((m) => ({ ...m, [pid]: raw }));
    setLastVisitIsBustByPlayer((m) => ({ ...m, [pid]: false }));
  }
}, []);

React.useEffect(() => {
  if (!isOnlineMatch || !onlineLobbyCode) return;
  let cancelled = false;
  let streamOpened = false;

  const applyRemoteRow = (row: any) => {
    try {
      if (cancelled || !row) return;
      const statePayload =
        (row?.state_json && typeof row.state_json === "object" ? row.state_json : null) ||
        (row?.state && typeof row.state === "object" ? row.state : null) ||
        {};
      const remoteCameraStates =
        statePayload.__x01OnlineCameraStates && typeof statePayload.__x01OnlineCameraStates === "object"
          ? statePayload.__x01OnlineCameraStates
          : null;
      if (remoteCameraStates) {
        setX01OnlineCameraStates((prev) => {
          const next = { ...prev, ...remoteCameraStates };
          x01OnlineCameraStatesRef.current = next;
          return next;
        });
      }
      const remoteCameraSignals = Array.isArray(statePayload.__x01OnlineCameraSignals)
        ? statePayload.__x01OnlineCameraSignals
        : [];
      if (remoteCameraSignals.length) {
        setX01OnlineCameraSignals((prev) => {
          const byId = new Map<string, OnlineCameraSignal>();
          const cutoff = Date.now() - 60000;
          [...prev, ...remoteCameraSignals].forEach((sig: any) => {
            if (!sig?.id) return;
            if (Number(sig.createdAt || 0) < cutoff) return;
            byId.set(String(sig.id), sig as OnlineCameraSignal);
          });
          const next = Array.from(byId.values()).sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0)).slice(-240);
          x01OnlineCameraSignalsRef.current = next;
          return next;
        });
      }
      const remoteDarts = statePayload.__x01OnlineDarts;
      if (!Array.isArray(remoteDarts)) return;
      const remoteCount = statePayload.__x01OnlineDartsCount ?? remoteDarts.length;
      const sig = `${String(row?.id || onlineLobbyCode)}:${String(row?.updated_at || row?.updatedAt || statePayload.__x01OnlineUpdatedAt || "")}:${remoteCount}`;
      if (sig === onlineLastRemoteSigRef.current) return;
      const applied = Math.max(0, onlineAppliedDartsCountRef.current || 0);
      if (remoteDarts.length <= applied || onlinePublishingRef.current) return;
      // Reject malformed snapshots as a whole; dropping a dart would shift every
      // subsequent visit and could falsely certify a double or a checkout.
      const normalizedRemoteDarts = normalizeOnlineX01Replay(remoteDarts, remoteCount, effectiveRuntimeConfig.players.map((p: any) => String(p.id)));
      if (!normalizedRemoteDarts) return;

      try {
        isReplayingRef.current = true;
        currentThrowFromEngineRef.current = true;
        const rebuilt = rebuildFromDarts(normalizedRemoteDarts);
        replayDartsRef.current = normalizedRemoteDarts as any;
        onlineAppliedDartsCountRef.current = remoteDarts.length;
        onlineLastRemoteSigRef.current = sig;
        setLastVisitsByPlayer((prev: Record<string, UIDart[]>) => ({
          ...prev,
          ...rebuildOnlineLastVisitsFromDarts(normalizedRemoteDarts),
        }));
        if (rebuilt?.state) {
          syncUiFromEngineState(rebuilt.state as any);
        }
      } catch (error) {
        console.warn("[X01PlayV3][ONLINE] rebuild remote replay failed", error);
      } finally {
        window.setTimeout(() => {
          isReplayingRef.current = false;
          currentThrowFromEngineRef.current = false;
        }, 0);
      }
    } catch {
      // silence: la partie locale reste jouable même si un paquet distant est invalide
    }
  };

  const applyRemoteFetch = async () => {
    try {
      const row = await (onlineApi as any).fetchMatchByCode?.(onlineLobbyCode);
      applyRemoteRow(row);
    } catch {
      // silence: fallback uniquement, jamais de spam console en partie
    }
  };

  const unsubscribe = (onlineApi as any).subscribeOnlineStream?.(onlineLobbyCode, {
    onOpen: () => { streamOpened = true; },
    onMatch: (match: any) => applyRemoteRow(match),
    onError: () => { streamOpened = false; },
  });

  applyRemoteFetch().catch(() => {});
  const fallbackTimer = window.setInterval(() => {
    if (!streamOpened) applyRemoteFetch().catch(() => {});
  }, 5000);
  const onResume = () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    applyRemoteFetch().catch(() => {});
  };
  window.addEventListener("focus", onResume);
  window.addEventListener("online", onResume);
  document.addEventListener("visibilitychange", onResume);

  return () => {
    cancelled = true;
    window.clearInterval(fallbackTimer);
    window.removeEventListener("focus", onResume);
    window.removeEventListener("online", onResume);
    document.removeEventListener("visibilitychange", onResume);
    if (typeof unsubscribe === "function") unsubscribe();
  };
}, [isOnlineMatch, onlineLobbyCode, effectiveRuntimeConfig, rebuildFromDarts, rebuildOnlineLastVisitsFromDarts, syncUiFromEngineState]);

// Métadonnées de replay : indispensable pour distinguer les legs/sets dans
// le résumé final et dans l'historique détaillé. Sans ça, un match en plusieurs
// legs était relu comme une seule manche continue.
const currentReplayLegMeta = React.useCallback(() => {
  const st: any = getCurrentEngineState() || state || {};
  const currentSet = Number(st.currentSet ?? 1) || 1;
  const currentLeg = Number(st.currentLeg ?? 1) || 1;
  const legsPerSet = Math.max(1, Number((config as any)?.legsPerSet ?? 1) || 1);
  const matchLegNo = Number.isInteger(st._globalLegIndex) ? st._globalLegIndex + 1 : (currentSet - 1) * legsPerSet + currentLeg;
  return {
    setNo: currentSet,
    setIndex: currentSet,
    currentSet,
    legNo: matchLegNo,
    legIndex: matchLegNo,
    matchLegNo,
    currentLeg,
    legInSet: currentLeg,
    legsPerSet,
  };
}, [state, config, getCurrentEngineState]);


const forceSyncFromEngine = React.useCallback((freshState?: any) => {
  // Ne jamais resynchroniser depuis le `state` React possiblement stale juste
  // après throwDart/rebuild : c'est ce qui réaffichait des hits fantômes au
  // joueur suivant. On privilégie la ref moteur fraîche exposée par le hook.
  const engineState = freshState || (typeof getCurrentEngineState === "function" ? getCurrentEngineState() : null) || state;
  syncUiFromEngineState(engineState as any);
}, [state, syncUiFromEngineState, getCurrentEngineState]);

// =====================================================
// ✅ BOT TURN — DOIT ÊTRE DÉCLARÉ AVANT TOUT useEffect QUI L’UTILISE
// =====================================================
const isBotTurn = React.useMemo(() => {
  return !!activePlayer && Boolean((activePlayer as any).isBot);
}, [activePlayer]);

  // =====================================================
  // ✅ Source de comptage (manual / external)
  // =====================================================
  const scoringSource: ScoringSource =
    ((config as any)?.scoringSource as ScoringSource) ||
    (((config as any)?.externalScoring ? "external" : "manual") as ScoringSource);

  const externalProviderRaw =
    String((config as any)?.externalDeviceMode || (config as any)?.externalProvider || ((config as any)?.externalScoring ? "websocket_bridge" : "local_events"));
  const externalProvider =
    externalProviderRaw === "camera" || externalProviderRaw === "camera_assisted"
      ? "camera_assisted"
      : externalProviderRaw === "phone" || externalProviderRaw === "phone_companion"
      ? "phone_companion"
      : externalProviderRaw === "bridge"
      ? "websocket_bridge"
      : externalProviderRaw === "scolia" || externalProviderRaw === "grandarts" || externalProviderRaw === "bluetooth" || externalProviderRaw === "local_events"
      ? externalProviderRaw
      : "websocket_bridge";

  const externalBridgeUrl = String((config as any)?.externalBridgeUrl || "ws://localhost:8765").trim();
  const externalPollingUrl = String((config as any)?.externalPollingUrl || "").trim();
  const externalBluetoothServiceUuid = String((config as any)?.externalBluetoothServiceUuid || "").trim();
  const externalBluetoothCharacteristicUuid = String((config as any)?.externalBluetoothCharacteristicUuid || "").trim();

  const canUseCameraAssisted = scoringSource === "external" && externalProvider === "camera_assisted";
  const canUseBluetoothExternal = scoringSource === "external" && externalProvider === "bluetooth";
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [externalDeviceState, setExternalDeviceState] = React.useState<{ status: string; label: string }>({
    status: "idle",
    label: "En attente",
  });
  const externalBluetoothDisconnectRef = React.useRef<null | (() => void)>(null);


  // =====================================================
  // 🎤 Voice scoring (MVP) — dictée 3 fléchettes + confirmation
  // - Ignore automatiquement si scoringSource=external ou BOT
  // =====================================================
  const entryGate = hasX01EntryGate(config);
  const configuredScoreInputBase = sanitizeScoreInputMethod((config as any)?.scoreInputDefaultMethod, { allowVisitScore: !entryGate });
  const [configuredScoreInputMethod, setConfiguredScoreInputMethod] = React.useState<any>(configuredScoreInputBase);
  React.useEffect(() => {
    setConfiguredScoreInputMethod(configuredScoreInputBase);
  }, [configuredScoreInputBase, (config as any)?.id]);
  const voiceScoreEnabled = configuredScoreInputMethod === "voice" || (!!(config as any)?.voiceScoreInputEnabled && !isQuickParty);
  const voiceMatchIsLive = status === "running" || status === "playing";

  const speakVoiceScore = React.useCallback(
    (text: string) => {
      try {
        // PARTIE RAPIDE reste silencieuse : le micro fonctionne, sans voix de synthèse.
        if (isQuickParty) return;
        // La dictée X01 reste sur le canal historique WebSpeech.
        // On coupe Awena native avant de parler pour éviter deux voix simultanées.
        void awenaVoice.stop();
        if (typeof window === "undefined") return;
        const synth = (window as any).speechSynthesis;
        if (!synth) return;

        try {
          synth.cancel?.();
        } catch {}

        const u = new SpeechSynthesisUtterance(text);
        u.lang = (lang || "fr").startsWith("fr") ? "fr-FR" : lang || "en-US";
        synth.speak(u);
      } catch {
        // ignore
      }
    },
    [lang, isQuickParty]
  );

  const voiceDirectDartRef = React.useRef<((dart: UIDart) => void) | null>(null);
  const voiceSetVisitDartsRef = React.useRef<((darts: UIDart[]) => void) | null>(null);
  const voiceValidateVisitRef = React.useRef<(() => void) | null>(null);

  function voiceDartToUIDart(d: any): UIDart {
    if (d?.kind === "BULL") return ({ v: 25, mult: 1 } as any);
    if (d?.kind === "DBULL") return ({ v: 25, mult: 2 } as any);
    if (d?.kind === "MISS") return ({ v: 0, mult: 1 } as any);
    const kind = d?.kind as "S" | "D" | "T";
    const base = Number(d?.base || 0);
    const mult = kind === "T" ? 3 : kind === "D" ? 2 : 1;
    return ({ v: base, mult } as any);
  }

  const voiceScore = useVoiceScoreInput({
    enabled:
      voiceScoreEnabled &&
      scoringSource !== "external" &&
      !isBotTurn &&
      onlineCanScore &&
      voiceMatchIsLive,
    lang: (lang || "fr").startsWith("fr") ? "fr-FR" : "en-US",
    speak: speakVoiceScore,
    announcePlayer: false, // X01PlayV3 annonce déjà le tour
    playerName: activePlayer?.name || "",
    onVisitDarts: (vdarts) => {
      try {
        if (!voiceMatchIsLive) return;
        if (scoringSource === "external") return;
        if (isBotTurn) return;
        const uiDarts = (Array.isArray(vdarts) ? vdarts : []).slice(0, 3).map(voiceDartToUIDart);
        if (!uiDarts.length) return;
        voiceSetVisitDartsRef.current?.(uiDarts);
      } catch (e) {
        console.warn("[X01PlayV3] voice visit injection failed", e);
      }
    },
    onDart: (dart) => {
      try {
        if (!voiceMatchIsLive) return;
        if (scoringSource === "external") return;
        if (isBotTurn) return;
        voiceDirectDartRef.current?.(voiceDartToUIDart(dart));
      } catch (e) {
        console.warn("[X01PlayV3] voice hit injection failed", e);
      }
    },
    onConfirmVisit: () => {
      try {
        voiceValidateVisitRef.current?.();
      } catch (e) {
        console.warn("[X01PlayV3] voice validation failed", e);
      }
    },
    onCommit: (vdarts) => {
      try {
        if (!vdarts?.length) return;
        if (!voiceMatchIsLive) return;
        if (scoringSource === "external") return;
        if (isBotTurn) return;

        // UI: dernière volée
        const pid = activePlayerId as string;
        const uiDarts: UIDart[] = vdarts.map((d) => {
          if ((d as any).kind === "BULL") return ({ v: 25, mult: 1 } as any);
          if ((d as any).kind === "DBULL") return ({ v: 25, mult: 2 } as any);
          if ((d as any).kind === "MISS") return ({ v: 20, mult: 0 } as any);
          const kind = (d as any).kind as "S" | "D" | "T";
          const base = (d as any).base as number;
          const mult = kind === "T" ? 3 : kind === "D" ? 2 : 1;
          return ({ v: base, mult } as any);
        });

        setLastVisitsByPlayer((m) => ({ ...m, [pid]: uiDarts.slice(-3) }));

        // Audio unlock best-effort
        try {
          ensureAudioUnlockedNow();
        } catch {}

        // On pousse au moteur APRÈS confirmation
        const inputs: X01DartInputV3[] = vdarts.map((d: any) => {
          if (d.kind === "BULL") return { segment: 25, multiplier: 1 } as any;
          if (d.kind === "DBULL") return { segment: 25, multiplier: 2 } as any;
          if (d.kind === "MISS") return { segment: 20, multiplier: 0 } as any;
          const mult = d.kind === "T" ? 3 : d.kind === "D" ? 2 : 1;
          return { segment: d.base, multiplier: mult } as any;
        });

        const meta = currentReplayLegMeta();
        const ts = Date.now();
        if (!clockGate()) return;
        const applied = throwVisit(inputs.map(input => ({ ...input, playerId: pid } as any)));
        const tracked = inputs.slice(0, applied.acceptedDarts).map(input =>
          enrichReplayDart(input, pid, { ...meta, source: "voice", ts }));
        if (tracked.length) {
          replayDartsRef.current = replayDartsRef.current.concat(tracked as any);
          showCommittedAchievement(applied.state,tracked,String(pid));
          debugReplayDarts("voice-visit", tracked as any);
          persistAutosave();
        }
      } catch (e) {
        console.warn("[X01PlayV3] voice scoring commit failed", e);
      }
    },
    onNeedManual: () => {
      try {
        speakVoiceScore(
          (lang || "fr").startsWith("fr")
            ? "Ok. Corrige manuellement au clavier."
            : "Ok. Please correct manually."
        );
      } catch {}
    },
  });

  React.useEffect(() => {
    // Le micro doit être déclenché par un vrai clic utilisateur.
    // Un démarrage automatique au changement de joueur est bloqué par Chrome/Android
    // et empêche l'affichage correct de la demande d'autorisation micro.
    if (!voiceScoreEnabled) return;
    voiceScore.resetTurn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlayerId]);

  // Y a-t-il AU MOINS un BOT dans la partie ?
  const hasBots = React.useMemo(
    () => players.some((p: any) => !!(p as any).isBot),
    [players]
  );

  // Targets SETS/LEGS (robuste: compat anciens configs / modes TEAMS)
  const matchFormatUnitForUi = String((config as any)?.matchFormat?.unit ?? "sets").toLowerCase().includes("leg") ? "legs" : "sets";
  const rawSetsTarget = Math.max(
    1,
    Number(
      (config as any).setsToWin ??
        (config as any).setsTarget ??
        (config as any).sets ??
        (config as any).setsToWinCount ??
        1
    )
  );
  const rawLegsTarget = Math.max(
    1,
    Number(
      (config as any).legsPerSet ??
        (config as any).legsTarget ??
        (config as any).legs ??
        (config as any).legsToWin ??
        1
    )
  );
  const configuredMatchTarget = Math.max(1, Number((config as any)?.matchFormat?.target ?? (config as any)?.matchVictoryTarget ?? 1));
  const matchVictoryModeForUi = String((config as any)?.matchFormat?.type ?? (config as any)?.matchVictoryMode ?? (config as any)?.victoryMode ?? "best_of").toLowerCase();
  const setsTarget = matchFormatUnitForUi === "sets" ? Math.max(rawSetsTarget, configuredMatchTarget) : rawSetsTarget;
  const legsTarget = matchFormatUnitForUi === "legs" ? Math.max(rawLegsTarget, configuredMatchTarget) : rawLegsTarget;
  const isFirstToUi = matchVictoryModeForUi.includes("first");
  const visibleSetsTargetForUi = isFirstToUi ? Math.max(1, setsTarget * 2 - 1) : setsTarget;
  const visibleLegsTargetForUi = isFirstToUi ? Math.max(1, legsTarget * 2 - 1) : legsTarget;
  const isDuel = players.length === 2;
  const useSetsUi = setsTarget > 1 || legsTarget > 1 || configuredMatchTarget > 1;

  // ---------------- Avatars (depuis config.players) ----------------

  // Backward-compat: anciens builds stockaient `matchMode`.
  const configTeams = Array.isArray((config as any).teams) ? ((config as any).teams as any[]) : [];
  const isTeamsMode =
    configTeams.length >= 2 &&
    (
      (config as any).gameMode === "teams" ||
      (config as any).matchMode === "teams" ||
      configTeams.some((t: any) => Array.isArray(t?.players) && t.players.length > 0)
    );

  // Ticker X01 plein cadre uniquement pour le multi individuel et le BO1 simple (1 set / 1 leg).
  const showFullX01TickerHeader = isQuickParty
    ? !useSetsUi
    : ((!isTeamsMode && players.length >= 3) || !useSetsUi); // PARTIE RAPIDE : tout BO/FT multi-leg/set remplace le ticker par le scoreboard de match.

const teamsView = React.useMemo(() => {
  if (!isTeamsMode) return null;

  const teams = configTeams;
  const playersById: Record<string, any> = Object.fromEntries(
    (players as any[]).map((p: any) => [p.id, p])
  );

  return teams
    .map((t: any, teamIndex: number) => {
      const palette = teamPaletteFor(t, teamIndex);
      const ids: string[] = Array.isArray(t.players) ? t.players : [];
      const members = ids
        .map((id) => playersById[id])
        .filter(Boolean)
        .map((p: any, memberIndex: number) => {
          const actualDartSetThumb = getDartSetMedallionSrcById((p as any)?.dartSetId);
          const brandLogo = actualDartSetThumb ? null : getProBotBrandLogoForPlayer(p);
          const countryCode = resolveX01PlayerCountryCode(p) || profileById[p.id]?.countryCode || null;
          const globalPlayerIndex = (players as any[]).findIndex((candidate: any) => String(candidate?.id || "") === String(p?.id || ""));
          const slotLabel = `J${Math.max(1, globalPlayerIndex + 1)}`;
          return {
            id: p.id,
            name: p.name,
            avatar: profileById[p.id]?.avatarDataUrl ?? null,
            dartSetThumb: actualDartSetThumb || brandLogo,
            dartSetBgColor: brandLogo ? "#07101a" : getDartSetMedallionBgById((p as any)?.dartSetId),
            dartSetIsBrand: !!brandLogo,
            countryCode,
            countryFlagSrc: getCountryFlagSrc(countryCode || undefined),
            isActive: p.id === activePlayerId,
            teamTone: memberIndex % 2 === 0 ? "light" : "dark",
            slotLabel,
          };
        });

      const score =
        ids.length > 0 ? (scores as any)[ids[0]] ?? (scores as any)[activePlayerId] : (scores as any)[activePlayerId];

      return {
        id: t.id,
        name: t.name || `ÉQUIPE ${teamIndex + 1}`,
        color: palette.primary,
        colorDark: palette.secondary,
        skin: palette.skin,
        avatarUrl: palette.logoUrl,
        logoDataUrl: t?.logoDataUrl || null,
        playerIds: ids,
        players: members,
        score,
        matchScore: Number((state as any)?.teamLegsWon?.[String(t.id)] ?? 0) || 0,
        setsWon: Number((state as any)?.teamSetsWon?.[String(t.id)] ?? 0) || 0,
        legsWon: Number((state as any)?.teamLegsWon?.[String(t.id)] ?? 0) || 0,
      };
    })
    .filter((t: any) => t.players.length > 0);
}, [isTeamsMode, configTeams, players, profileById, scores, activePlayerId, (state as any)?.teamLegsWon, (state as any)?.teamSetsWon]);

const activeTeam = React.useMemo(() => {
  if (!teamsView || !activePlayerId) return null;
  return (teamsView as any[]).find((t: any) => (t.playerIds || []).includes(activePlayerId)) || null;
}, [teamsView, activePlayerId]);


  const currentScore =
    activePlayer ? (scores[activePlayer.id] ?? config.startScore) : config.startScore;

  const currentVisit = state.visit;
  const setTieBreakState=getX01SetTieBreak(config,state);
  const tieLabel=setTieBreakState?.phase==="sudden_death"?"MORT SUBITE":setTieBreakState?.phase==="extension"?"2 LEGS D’ÉCART":undefined;
  const castSetNo = Number((state as any)?.currentSet ?? 1);
  const castLegNo = Number((state as any)?.currentLeg ?? 1);

  // out mode ? (double / single / master) — selon config
  const outMode: "double" | "simple" | "master" = React.useMemo(() => {
    const raw =
      (config as any).outMode ??
      (config as any).finishMode ??
      ((config as any).doubleOut === true ? "double" : null);

    // ✅ Compat: certains anciens écrans utilisent "single" au lieu de "simple"
    if (raw === "master") return "master";
    if (raw === "simple" || raw === "single") return "simple";
    if (raw === "double") return "double";
    // défaut historique = double-out
    return "double";
  }, [config]);


  const awenaStart = Number((config as any)?.startScore ?? (config as any)?.start ?? 501);
  const awenaIn = String((config as any)?.inMode ?? (config as any)?.entryMode ?? 'non précisé');
  React.useEffect(() => publishDartsRules({route:'x01_play_v3',mode:'x01',title:'X01 — Partie en cours',summary:`Atteins exactement zéro à partir de ${awenaStart}. Sortie : ${entryExit(outMode)}.`,lines:[`Score de départ : ${awenaStart}`,`Entrée : ${entryExit(awenaIn)}`,`Sortie : ${entryExit(outMode)}`,`Format : ${matchFormatUnitForUi}`,`Objectif : ${formatVictory(matchVictoryModeForUi,configuredMatchTarget)}`]}),[awenaStart,awenaIn,outMode,matchFormatUnitForUi,matchVictoryModeForUi,configuredMatchTarget]);
  // AWENA CONTEXT V2 — expose uniquement le contexte utile du X01 en cours.
  // Le moteur de jeu ne dépend pas de l'UI d'Awena : il publie un événement local.
  React.useEffect(() => {
    const dartsUsed = Array.isArray(currentVisit) ? currentVisit.length : 0;
    publishAwenaContext({
      mode: "x01",
      phase: "play",
      screenLabel: "X01 · Partie en cours",
      playerName: String((activePlayer as any)?.name || "Joueur"),
      score: Number(currentScore),
      remaining: Number(currentScore),
      dartsLeft: Math.max(0, 3 - dartsUsed),
      outMode,
      startScore: Number((config as any)?.startScore ?? (config as any)?.start ?? 501),
      extra: {
        status,
        dartsUsed,
        playersCount: Array.isArray(players) ? players.length : 0,
        activePlayerId: String(activePlayerId || ""),
      },
    });
  }, [activePlayer, activePlayerId, currentScore, currentVisit, outMode, config, status, players]);

  // Affichage "Volée x/3" (désactivé par défaut) — active seulement si config.showThrowCounter === true
  const showThrowCounter = (config as any)?.showThrowCounter === true;


  function isValidFinisher(d: any): boolean {
    if (!d) return false;
    const isD = d.mult === 2 || (d.v === 25 && d.mult === 2);
    const isT = d.mult === 3;
    if (outMode === "double") return isD;
    if (outMode === "master") return isD || isT;
    return true; // single out
  }


  // Compat : certaines parties du code utilisent encore un booléen doubleOut
  const doubleOut = outMode === "double";

  // =====================================================
  // Checkout (UI) — recalcul live après chaque fléchette / annuler
  // =====================================================
// =====================================================
  // Autosave : persistance / reprise (A1 basé sur la liste des darts)
  // =====================================================

  const getX01DiagnosticState = React.useCallback(() => {
    const st: any = getCurrentEngineState();
    return {
      matchId: st.matchId, status: st.status, currentSet: st.currentSet, currentLeg: st.currentLeg,
      ...(st.timerEvent ? {timerEvent:st.timerEvent,timerResult:st.timerResult}:{}),
      globalLegIndex: st._globalLegIndex, activePlayer: st.activePlayer, throwOrder: st.throwOrder, baseThrowOrder: st._baseThrowOrder,
      scores: { ...st.scores }, legsWon: { ...st.legsWon }, setsWon: { ...st.setsWon },
      teamLegsWon: { ...st.teamLegsWon }, teamSetsWon: { ...st.teamSetsWon },
      visit: st.visit ? { playerId: st.visit.playerId, startingScore: st.visit.startingScore,
        currentScore: st.visit.currentScore, dartsLeft: st.visit.dartsLeft,
        darts: (st.visit.darts || []).map((d: any) => ({ segment: d.segment, multiplier: d.multiplier })) } : null,
    };
  }, [getCurrentEngineState]);

  const recordX01Diagnostic = React.useCallback((action: string, details: any = {}, error?: unknown) => {
    const e: any = error;
    x01DiagnosticEventsRef.current = [...x01DiagnosticEventsRef.current.slice(-63), {
      at: new Date().toISOString(), action, dartCount: replayDartsRef.current.length,
      ...details, after: getX01DiagnosticState(),
      ...(error ? { error: { name: String(e?.name || "Error"), message: String(e?.message || e).slice(0, 1000), stack: String(e?.stack || "").slice(0, 4000) } } : {}),
    }];
  }, [getX01DiagnosticState]);
  const x01Diagnostics = React.useCallback(() => ({
    schemaVersion: 1, enginePatch: "x01-v52-doubles-clock-sudden-death",
    ...((config as any).doublesOrderVersion === 1 ? { doublesOrder: {
      formation: (config as any).doublesFormation, formationRanking: (config as any).doublesFormationRanking,
      formationPartnerId: (config as any).doublesFormationPartnerId,
      openerMode: (config as any).doublesLeaderMode, openerRanking: (config as any).doublesLeaderRanking,
      startingTeamMode: (config as any).doublesStartMode, startingTeamId: (config as any).doublesStartingTeamId,
      startingTeamOpenerOrder: (config as any).doublesStartRanking, initialThrowOrder: (config as any).chosenStartOrder,
      teams: ((config as any).teams || []).map((t:any)=>({id:t.id,name:t.name,opener:t.players?.[0],partner:t.players?.[1]}))
    }} : {}),
    capturedAt: new Date().toISOString(), dartCount: replayDartsRef.current.length,
    cursor: getX01DiagnosticState(), events: x01DiagnosticEventsRef.current.slice(),
    ...(localTimed ? {clock:syncClock(),timedRules:{matchTimerSeconds:config.matchTimerSeconds,visitTimerSeconds:config.visitTimerSeconds}}:{}),
  }), [config, getX01DiagnosticState,localTimed,syncClock]);

  const persistAutosave = React.useCallback((forceHeader = false) => {
    if (typeof window === "undefined" || resumeFailedRef.current) return;

    try {
      const engineMatchId: string | undefined = getCurrentEngineState()?.matchId;
      const matchId =
        historyIdRef.current ||
        engineMatchId ||
        `x01v3-${config.startScore}-${Date.now().toString(16)}`;

      historyIdRef.current = matchId;

      const darts = Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [];
      const lightPlayers = (config.players || []).map((p: any) => {
        const clean: any = { ...(p || {}) };
        for (const key of ["avatarDataUrl", "photoDataUrl", "dartSetImageDataUrl", "dartsetImageDataUrl"]) {
          if (typeof clean[key] === "string" && clean[key].startsWith("data:")) delete clean[key];
        }
        for (const key of ["avatarUrl", "photoUrl", "imageUrl"]) {
          if (typeof clean[key] === "string" && clean[key].startsWith("data:")) delete clean[key];
        }
        return clean;
      });
      const lightConfig = { ...config, players: lightPlayers } as any;
      const now = Date.now();
      const diagnostics = x01Diagnostics();

      // 1) CRASH-SAFE RAW CHECKPOINT — immediate IndexedDB write, no telemetry,
      // compression, StatsHub refresh, cloud auth or global event.
      void saveX01CriticalCheckpoint({
        matchId,
        config: lightConfig,
        darts,
        createdAt: autosaveCreatedAtRef.current,
        x01Diagnostics: diagnostics,
      }).catch((err) => {
        console.warn("[X01PlayV3] critical checkpoint failed", err);
        recordX01Diagnostic("CHECKPOINT_WRITE_FAILED", {}, err);
        writeX01PagehideFallback({ matchId, config: lightConfig, darts, createdAt: autosaveCreatedAtRef.current, x01Diagnostics: x01Diagnostics() });
      });

      // 2) Lightweight History header only for discoverability. The complete
      // raw log above is the per-visit durability layer, so the main history DB
      // does not need a transaction on every single visit.
      const shouldRefreshHistoryHeader =
        forceHeader || historyCheckpointLastAtRef.current === 0 ||
        now - historyCheckpointLastAtRef.current >= 5000;
      if (shouldRefreshHistoryHeader && getCurrentEngineState().status !== "match_end") {
        historyCheckpointLastAtRef.current = now;
        const record: any = {
          id: matchId,
          matchId,
          kind: "x01",
          status: "in_progress",
          quickParty: isQuickParty,
          partyMode: isQuickParty ? "quick" : "arcade",
          profileStatsDeferred: isQuickParty,
          temporaryParticipants: isQuickParty,
          createdAt: autosaveCreatedAtRef.current,
          updatedAt: now,
          players: lightPlayers,
          winnerId: null,
          game: {
            mode: "x01",
            startScore: config.startScore,
            inMode: (config as any)?.inMode,
            outMode: (config as any)?.outMode,
          },
          summary: {
            matchId,
            status: "in_progress",
            darts: darts.length,
          },
          payload: {
            quickParty: isQuickParty,
            partyMode: isQuickParty ? "quick" : "arcade",
            profileStatsDeferred: isQuickParty,
            config: lightConfig,
            darts,
            x01Diagnostics: diagnostics,
          },
        };
        void History.upsert(record).catch((err) => {
          console.warn("[X01PlayV3] live history checkpoint failed", err);
        });
      }

    } catch (e) {
      console.warn("[X01PlayV3] persistAutosave failed", e);
    }
  }, [config, getCurrentEngineState, x01Diagnostics, recordX01Diagnostic, isQuickParty]);

  // Emergency synchronous copy only when Android/browser backgrounds the page.
  // Normal keypad presses never touch localStorage.
  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const flushPagehideFallback = () => {
      try {
        const matchId = String(historyIdRef.current || (state as any)?.matchId || "").trim();
        if (!matchId || getCurrentEngineState()?.status === "match_end" || resumeFailedRef.current) return;
        const darts = Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [];
        writeX01PagehideFallback({
          matchId,
          config,
          darts,
          createdAt: autosaveCreatedAtRef.current,
          x01Diagnostics: x01Diagnostics(),
        });
        // Keep the legacy debug/manual recovery snapshot compatible, but only
        // on pagehide/hidden so it cannot freeze gameplay.
        try {
          const snap: X01V3AutosaveSnapshot = {
            id: matchId,
            createdAt: autosaveCreatedAtRef.current,
            config,
            darts,
          };
          window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(snap));
        } catch {}
        void saveX01CriticalCheckpoint({
          matchId,
          config,
          darts,
          createdAt: autosaveCreatedAtRef.current,
          x01Diagnostics: x01Diagnostics(),
        }).catch(() => {});
      } catch {}
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushPagehideFallback();
    };

    const onUnexpectedError = (event: ErrorEvent | PromiseRejectionEvent) => {
      if (resumeFailedRef.current || !historyIdRef.current || getCurrentEngineState().status === "match_end") return;
      recordX01Diagnostic("UNEXPECTED_ERROR", {}, "reason" in event ? event.reason : event.error || event.message);
      flushPagehideFallback();
      persistAutosave(true);
    };
    window.addEventListener("error", onUnexpectedError);
    window.addEventListener("unhandledrejection", onUnexpectedError);
    window.addEventListener("pagehide", flushPagehideFallback);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("error", onUnexpectedError);
      window.removeEventListener("unhandledrejection", onUnexpectedError);
      window.removeEventListener("pagehide", flushPagehideFallback);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [config, state, status, getCurrentEngineState, x01Diagnostics, recordX01Diagnostic, persistAutosave]);

  // =====================================================
  // Reprise depuis HISTORIQUE (props.resume)
  // - rejoue les darts pour reconstruire l'état moteur (scores, tour, legs)
  // - fixe l'id pour continuer autosave/history.upsert sur le même record
  // =====================================================
  React.useEffect(() => {
    if (hasReplayedRef.current) return;
    if (!resume || !Array.isArray(resume.darts)) return;

    try {
      hasReplayedRef.current = true;
      isReplayingRef.current = true;

      // On reprend sur le même record d'historique
      historyIdRef.current = String(resume.resumeId);

      const darts = resume.darts.slice();
      const saved = resume.x01Diagnostics;
      if (Array.isArray(saved?.events)) x01DiagnosticEventsRef.current = saved.events.slice(-63);
      const target = saved?.dartCount === darts.length ? saved?.cursor : undefined;
      const rebuilt = rebuildFromDarts(darts, { matchId: String(resume.resumeId), target });
      replayDartsRef.current = darts;
      syncUiFromEngineState(rebuilt.state);
      setLastVisitsByPlayer(rebuildOnlineLastVisitsFromDarts(darts));
      recordX01Diagnostic("RESUME_OK", { source: "history" });
      if(localTimed&&!clockRef.current) recordX01Diagnostic("TIMER_RESUME_MISSING_CLOCK", {note:"Scores restored; no saved deadline was present, so the configured countdown starts from resume."});
      persistAutosave(true);
      isReplayingRef.current = false;
    } catch (e) {
      // Preserve the original checkpoint; never replace it with an empty game.
      resumeFailedRef.current = true;
      recordX01Diagnostic("RESUME_REJECTED", { originalDartCount: resume.darts.length }, e);
      // Persist the failure WITH the original raw darts and original cursor,
      // never the fresh, invalid engine state.
      const saved = resume.x01Diagnostics;
      const failureCheckpoint = { matchId: String(resume.resumeId), config, darts: resume.darts.slice(),
        createdAt: autosaveCreatedAtRef.current, x01Diagnostics: {
          schemaVersion: 1, enginePatch: "x01-v52-doubles-clock-sudden-death",
    ...((config as any).doublesOrderVersion === 1 ? { doublesOrder: {
      formation: (config as any).doublesFormation, formationRanking: (config as any).doublesFormationRanking,
      formationPartnerId: (config as any).doublesFormationPartnerId,
      openerMode: (config as any).doublesLeaderMode, openerRanking: (config as any).doublesLeaderRanking,
      startingTeamMode: (config as any).doublesStartMode, startingTeamId: (config as any).doublesStartingTeamId,
      startingTeamOpenerOrder: (config as any).doublesStartRanking, initialThrowOrder: (config as any).chosenStartOrder,
      teams: ((config as any).teams || []).map((t:any)=>({id:t.id,name:t.name,opener:t.players?.[0],partner:t.players?.[1]}))
    }} : {}),
          capturedAt: new Date().toISOString(), dartCount: resume.darts.length,
          cursor: saved?.cursor, clock:saved?.clock, timedRules:saved?.timedRules, events: x01DiagnosticEventsRef.current.slice(),
        } };
      void saveX01CriticalCheckpoint(failureCheckpoint).catch(() => writeX01PagehideFallback(failureCheckpoint));
      setResumeFailure(String((e as Error)?.message || e));
      console.warn("[X01PlayV3] resume(history) failed", e);
      isReplayingRef.current = true;
    }
  }, [resume, rebuildFromDarts, syncUiFromEngineState, rebuildOnlineLastVisitsFromDarts, recordX01Diagnostic, persistAutosave]);

  // Reprise auto : DÉSACTIVÉE par défaut (évite les "volées fantômes").
// Pour forcer une reprise (debug), mettre localStorage[AUTOSAVE_KEY + ":resume"] = "1"
// puis recharger la page.
  React.useEffect(() => {
    if (hasReplayedRef.current) return;
    hasReplayedRef.current = true;
    if (localTimed) return;

    if (typeof window === "undefined") return;
    try {
      const resumeFlag = window.localStorage.getItem(AUTOSAVE_KEY + ":resume");
      if (resumeFlag !== "1") return;

      const raw = window.localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const snap = JSON.parse(raw) as X01V3AutosaveSnapshot;
      if (!snap || !Array.isArray(snap.darts)) return;

      const snapPlayers = (snap.config?.players ?? []) as any[];

      if (
        snap.config?.startScore !== config.startScore ||
        !Array.isArray(snapPlayers) ||
        snapPlayers.length !== config.players.length
      ) {
        return;
      }

      const sameNames = snapPlayers.every((p, idx) => {
        const target = config.players[idx] as any;
        return p.name === target.name;
      });
      if (!sameNames) return;

      isReplayingRef.current = true;
      const rebuilt = rebuildFromDarts(snap.darts, { matchId: snap.id });
      replayDartsRef.current = snap.darts.slice();
      syncUiFromEngineState(rebuilt.state);

      isReplayingRef.current = false;
    } catch (e) {
      console.warn("[X01PlayV3] autosave resume failed", e);
    }
  }, [config, rebuildFromDarts, syncUiFromEngineState]);

  // Quand le match est terminé : on vide seulement l’autosave navigateur.
  // IMPORTANT : on ne vide PAS replayDartsRef ici, car l'effet de sauvegarde
  // Historique s'exécute aussi sur status === "match_end" et doit encore lire
  // toutes les fléchettes du match complet (multi-legs / multi-sets inclus).
  React.useEffect(() => {
    if (status === "match_end") {
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(AUTOSAVE_KEY);
          window.localStorage.removeItem(AUTOSAVE_KEY + ":resume");
        } catch (e) {
          console.warn("[X01PlayV3] clear autosave failed", e);
        }
      }
    }
  }, [status]);

  // ✅ NOTE :
  // Tu peux maintenant appeler ensureAudioUnlockedNow() au 1er clic user (ex: pushDart/validateThrow)
  // pour garantir que les SFX arcade partent.


  // =====================================================
  // AUDIO FLAGS (depuis config) + helpers SFX/VOICE
  // =====================================================

  // ⚙️ defaults = ON
  const audioCfg = (config as any)?.audio ?? {};
  const stadiumIntroAudio=React.useRef<HTMLAudioElement|null|undefined>(undefined);
  const stadiumIntroReady=React.useCallback(()=>{
    const a=stadiumIntroAudio.current;
    return a===null||!!a&&(a.ended||a.error!==null||(Number.isFinite(a.duration)&&a.currentTime>=Math.max(0,a.duration-2)));
  },[]);
  const stopAmbientCrowd=useX01Ambience(audioCfg.crowdAmbienceEnabled===true,
    x01AmbiencePlaying(status,summaryOpen,!!resumeFailure||onlineExitingToLobby),String(state.matchId??""),stadiumIntroReady);


  // "Sons Arcade" : DBULL/BULL/180/DOUBLE/TRIPLE/BUST/VICTORY
  const arcadeEnabled: boolean = audioCfg.arcadeEnabled !== false;

  // "Bruitages" : dart-hit (et éventuellement d'autres "hits" secs)
  const hitEnabled: boolean = audioCfg.hitEnabled !== false;

  // "Voix IA" : announceVisit / announceEndGame
  const voiceEnabled: boolean = audioCfg.voiceEnabled !== false;

  // Voice sélectionnée (depuis écran Profil / paramètres joueur)
  const voiceId: string | undefined = audioCfg.voiceId ?? undefined;

  // Volume SFX global (si tu veux le brancher plus tard sur un slider)
  const sfxVolume: number =
    typeof audioCfg.sfxVolume === "number" ? audioCfg.sfxVolume : 0.75;

  const playHitSfx = React.useCallback(
    (kind: any, opts?: any) => {
      if (!hitEnabled) return;
      x01PlaySfxV3(kind, { volume: sfxVolume, ...(opts || {}) });
    },
    [hitEnabled, sfxVolume]
  );

  const playArcadeSfx = React.useCallback(
    (kind: any, opts?: any) => {
      if (!arcadeEnabled) return;
      x01PlaySfxV3(kind, { volume: sfxVolume, ...(opts || {}) });
    },
    [arcadeEnabled, sfxVolume]
  );

  // =====================================================
// 🧩 ARCADE KEY MAPPER (si les IDs audio ne matchent pas)
// -> essaye plusieurs keys connues avant d'abandonner
// =====================================================

const tryPlayAny = React.useCallback(
  (kinds: string[], opts?: any) => {
    for (const k of kinds) {
      try {
        x01PlaySfxV3(k as any, opts);
        return; // si ça ne throw pas, on considère OK
      } catch {}
    }
    // debug (visible en console)
    console.warn("[X01PlayV3] Arcade SFX: aucun key n'a matché", kinds);
  },
  [/* rien */]
);

const playArcadeMapped = React.useCallback(
  (event: "dbull" | "bull" | "double" | "triple" | "bust" | "score_180" | "victory", opts?: any) => {
    if (!arcadeEnabled) return;

    // ⚠️ Variantes courantes selon l’implémentation du fichier x01SfxV3.ts
    const MAP: Record<string, string[]> = {
      dbull: ["dbull", "dBull", "double_bull", "dbull_hit", "arcade_dbull", "sfx_dbull"],
      bull: ["bull", "oBull", "outer_bull", "bull_hit", "arcade_bull", "sfx_bull"],
      double: ["double", "dbl", "hit_double", "arcade_double", "sfx_double"],
      triple: ["triple", "tpl", "hit_triple", "arcade_triple", "sfx_triple"],
      bust: ["bust", "busted", "arcade_bust", "sfx_bust"],
      score_180: ["score_180", "180", "one_eighty", "arcade_180", "sfx_180"],
      victory: ["victory", "win", "winner", "arcade_victory", "sfx_victory"],
    };

    tryPlayAny(MAP[event] || [event], { volume: sfxVolume, ...(opts || {}) });
  },
  [arcadeEnabled, sfxVolume, tryPlayAny]
);

  // =====================================================
// 🗣️ VOIX IA — annonce de volée (langue + voix sélectionnée)
// =====================================================

const speakVisit = React.useCallback(
  (playerName: string, visitScore: number) => {
    if (!voiceEnabled) return;

    const name = (playerName || "").trim();
    if (!name) return;

    // AWENA = canal vocal local dédié. Les voix X01 historiques restent inchangées.
    if (voiceId === "awena") {
      const awenaSettings = loadAwenaSettings();
      void awenaVoice.speakNarration(`${name}, ${visitScore}`, awenaSettings, String(lang || "fr"));
      return;
    }

    // Avant une voix WebSpeech historique, on coupe l'éventuelle parole native d'Awena.
    void awenaVoice.stop();
    try {
      (announceVisit as any)(
        name,
        visitScore,
        {
          voiceId: voiceId || undefined,
          lang: lang || "fr",
        }
      );
    } catch {
      try {
        announceVisit(name, visitScore);
      } catch {
        // ignore total
      }
    }
  },
  [voiceEnabled, voiceId, lang]
);

  
// =====================================================
// 🎵 SCORE SFX (80..179 + NULL) + DELAY VOICE (>=2s)
// - Tous les fichiers sont chargés depuis /public/sounds
//   ex: /public/sounds/score_80.mp3
// =====================================================

const voiceTimerRef = React.useRef<number | null>(null);
const turnAnnouncedRef = React.useRef<string | null>(null);

const playPublicSound = React.useCallback(
  (fileName: string, opts?: { volume?: number }) => {
    try {
      if (typeof Audio === "undefined") return null as any;
      const a = new Audio(`/sounds/${fileName}`);
      a.volume = resolveAudioVolume(Math.max(0, Math.min(1, opts?.volume ?? sfxVolume ?? 0.75)), "arcade");
      // évite empilement
      a.currentTime = 0;
      a.play().catch(() => {});
      return a;
    } catch {
      return null as any;
    }
  },
  [sfxVolume]
);

const scheduleVoice = React.useCallback(
  (fn: () => void, delayMs: number) => {
    if (!voiceEnabled) return;
    if (voiceTimerRef.current) {
      window.clearTimeout(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    voiceTimerRef.current = window.setTimeout(() => {
      voiceTimerRef.current = null;
      fn();
    }, Math.max(0, delayMs));
  },
  [voiceEnabled]
);

const playScoreSfxAndMaybeDelayVoice = React.useCallback(
  (args: {
    playerName: string;
    pid: string;
    scoreBefore: number;
    darts: UIDart[];
    visitScore: number;
    isBustNow: boolean;
    isCheckoutNow: boolean;
  }) => {
    const { playerName, pid, scoreBefore, darts, visitScore, isBustNow, isCheckoutNow } = args;

    // ---- BUST : son dédié, pas de score SFX/voix ----
    if (isBustNow) {
      if (arcadeEnabled) {
        playArcadeMapped("bust", { rateLimitMs: 180, volume: sfxVolume });
      }
      return;
    }

    // ---- Petits scores (0..24) : vannes audio aléatoires hors checkout et hors bust ----
    if (!isBustNow && !isCheckoutNow && visitScore >= 0 && visitScore < 25) {
      if (arcadeEnabled) {
        const audio = playPublicSound(pickX01LowScoreSound(), { volume: sfxVolume });
        if (audio && typeof (audio as any).addEventListener === "function") {
          (audio as any).addEventListener(
            "ended",
            () => {
              // ✅ Voix IA après la vanne audio.
              scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
            },
            { once: true } as any
          );
        } else {
          // fallback si l'event "ended" n'est pas dispo
          scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
        }
      } else {
        // si pas de sfx arcade, on annonce quand même (avec un léger délai)
        scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
      }
      return;
    }

    // ---- Scores 80..179 : SFX dédié + voix ~1s après le son ----
    if (!isBustNow && visitScore >= 80 && visitScore <= 179) {
      if (arcadeEnabled) {
        const audio = playPublicSound(`score_${visitScore}.mp3`, { volume: sfxVolume });
        if (audio && typeof audio.addEventListener === "function") {
          audio.addEventListener(
            "ended",
            () => {
              scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
            },
            { once: true } as any
          );
        } else {
          scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
        }
      } else {
        // pas de SFX => voix immédiate
        speakVisit(playerName, visitScore);
      }
      return;
    }

    // ---- 180 : déjà géré arcade (comme avant) + voix ~1s ----
    if (!isBustNow && visitScore === 180 && darts.length === 3) {
      if (arcadeEnabled) {
        playArcadeMapped("score_180", { rateLimitMs: 300 });
        scheduleVoice(() => speakVisit(playerName, visitScore), 1000);
      } else {
        speakVisit(playerName, visitScore);
      }
      return;
    }

    // ---- Autres scores : voix normale (immédiate) ----
    speakVisit(playerName, visitScore);
  },
  [arcadeEnabled, playArcadeMapped, playPublicSound, scheduleVoice, speakVisit, sfxVolume]
);

// =====================================================
// 🗣️ VOIX IA — annonce du TOUR du joueur
// =====================================================

const speakText = React.useCallback(
  (text: string) => {
    if (!voiceEnabled) return;

    if (voiceId === "awena") {
      const awenaSettings = loadAwenaSettings();
      void awenaVoice.speakNarration(text, awenaSettings, String(lang || "fr"));
      return;
    }

    try {
      // Canal historique : on coupe le TTS natif Awena avant WebSpeech.
      void awenaVoice.stop();
      if (typeof window === "undefined") return;
      const synth = (window as any).speechSynthesis;
      if (!synth) return;

      // stop queue pour éviter les empilements
      try {
        synth.cancel();
      } catch {}

      const u = new SpeechSynthesisUtterance(text);
      // Langue (simple)
      u.lang = (lang || "fr").startsWith("fr") ? "fr-FR" : lang || "en-US";

      // Profil "robot" (optionnel)
      if (voiceId === "robot") {
        u.rate = 0.95;
        u.pitch = 0.8;
      } else {
        u.rate = 1.02;
        u.pitch = 1.0;
      }

      // Tente de choisir une voix cohérente (si dispo)
      const voices: SpeechSynthesisVoice[] = synth.getVoices?.() || [];
      const wantsFemale = voiceId === "female";
      const wantsMale = voiceId === "male";

      const pick = (v: SpeechSynthesisVoice) => {
        const name = (v.name || "").toLowerCase();
        const local = (v.lang || "").toLowerCase();
        const okLang =
          (lang || "fr").startsWith("fr") ? local.includes("fr") : true;

        if (!okLang) return false;

        if (wantsFemale) return name.includes("female") || name.includes("woman") || name.includes("fem");
        if (wantsMale) return name.includes("male") || name.includes("man") || name.includes("hom");
        return true;
      };

      const chosen = voices.find(pick) || voices.find((v) => (v.lang || "").toLowerCase().includes("fr")) || voices[0];
      if (chosen) u.voice = chosen;

      synth.speak(u);
    } catch {
      // ignore
    }
  },
  [voiceEnabled, voiceId, lang]
);

React.useEffect(() => {
  // on annonce uniquement pendant une partie en cours
  if (status !== "running") return;
  if (!activePlayerId) return;

  // anti-spam
  if (turnAnnouncedRef.current === activePlayerId) return;
  turnAnnouncedRef.current = activePlayerId;

  const playerName = profileById?.[activePlayerId as any]?.name || activePlayer?.name || "Joueur";
  // Ex: "Tour de Alex" / "À toi Alex"
  const phrase = (lang || "fr").startsWith("fr")
    ? `À toi ${playerName}`
    : `Your turn ${playerName}`;

  // petit délai pour laisser l'UI se mettre à jour
  scheduleVoice(() => speakText(phrase), 350);
}, [activePlayerId, status, activePlayer, profileById, scheduleVoice, speakText, lang]);

// =====================================================
// 🎬 INTRO SOUND au début de partie
// =====================================================
const introPlayedRef = React.useRef(false);
React.useEffect(() => {
  if (introPlayedRef.current) return;
  introPlayedRef.current = true;
  if (!arcadeEnabled) {stadiumIntroAudio.current=null;return;}
  // Synchronise STADIUM sur la position réelle du jingle, pas sur un délai de chargement.
  const intro=playPublicSound("game-intro.mp3", { volume: sfxVolume * X01_INTRO_GAIN });
  stadiumIntroAudio.current=intro||null;
  if(intro){
    const release=()=>{stadiumIntroAudio.current=null;};
    intro.addEventListener("error",release,{once:true});
    intro.addEventListener("ended",release,{once:true});
    // Autoplay refusé : ne pas bloquer STADIUM indéfiniment.
    const fallback=window.setTimeout(()=>{if(intro.paused&&intro.currentTime===0)release();},1500);
    return ()=>{window.clearTimeout(fallback);intro.removeEventListener("error",release);intro.removeEventListener("ended",release);};
  }
}, [arcadeEnabled, playPublicSound, sfxVolume]);

// =====================================================
// ÉTAT LOCAL KEYPAD (logique v1 + synchro UNDO moteur)
// =====================================================

const [multiplier, setMultiplier] = React.useState<1 | 2 | 3>(1);
const [bustError, setBustError] = React.useState<string | null>(null);
const [visitScoreFeedback, setVisitScoreFeedback] = React.useState<string | null>(null);
  // ✅ UI helpers for BUST (used by keypad cancel / validate flows)
  const [bustBanner, setBustBanner] = React.useState<boolean>(false);
  const [isBust, setIsBust] = React.useState<boolean>(false);

const [currentThrow, setCurrentThrow] = React.useState<UIDart[]>([]);
const [achievementFlash,setAchievementFlash] = React.useState<{events:AchievementEvent[];playerName:string;nonce:number}|null>(null);
const achievementTimer = React.useRef<ReturnType<typeof setTimeout>|null>(null);
const clearAchievementFlash = React.useCallback(() => {
  if(achievementTimer.current!==null)clearTimeout(achievementTimer.current);
  achievementTimer.current=null;setAchievementFlash(null);
},[]);
React.useEffect(()=>()=>{if(achievementTimer.current!==null)clearTimeout(achievementTimer.current);},[]);
// All sources that actually commit a visit can show a graphic; crowd audio
// retains its existing keypad/target restriction.
function showCommittedAchievement(nextState:X01MatchStateV3, committed:readonly any[],pid:string,name?:string) {
  if(nextState.status!=="playing")stopAmbientCrowd();
  if(!committed.length)return;
  try {
    const meta=committed[0];
    const set=Number(meta?.setNo??1),leg=Number(meta?.legInSet??1);
    const legRaw=replayDartsRef.current.filter((d:any)=>Number(d.setNo??d.currentSet)===set&&Number(d.legInSet??d.currentLeg)===leg);
    const model=buildFloatingStats(config,nextState,legRaw,parseReplayDartParts);
    const currentLeg=model.legs.find(l=>l.set===set&&l.leg===leg);
    const last=currentLeg?.visits[currentLeg.visits.length-1];
    if(last?.playerId!==pid||last.rawIndices?.[last.rawIndices.length-1]!==legRaw.length-1)return;
    const events=detectLegAchievements(currentLeg!.visits,config,set,leg).filter(e=>e.visitId===last.id&&e.id!=="nineMiss");
    if(!events.length)return;
    if(achievementTimer.current!==null)clearTimeout(achievementTimer.current);
    const playerName=name??players.find(p=>String(p.id)===pid)?.name??pid;
    setAchievementFlash({events,playerName,nonce:Date.now()});
    achievementTimer.current=setTimeout(()=>{achievementTimer.current=null;setAchievementFlash(null);},2700);
  } catch(error) {console.warn("[X01] achievement overlay unavailable",error);}
}

const crowdReactionAudioRef = React.useRef<HTMLAudioElement | null>(null);
const stopCrowdReaction = React.useCallback(() => {
  const audio = crowdReactionAudioRef.current;
  crowdReactionAudioRef.current = null;
  if (audio) { audio.pause(); audio.onended = null; audio.onerror = null; }
}, []);
React.useEffect(() => () => stopCrowdReaction(), [stopCrowdReaction]);
React.useEffect(() => {
  if (!arcadeEnabled || !["keypad", "dartboard"].includes(configuredScoreInputMethod)) stopCrowdReaction();
}, [arcadeEnabled, configuredScoreInputMethod, stopCrowdReaction]);

const voiceExpectedHitIndex = getVoiceExpectedHitIndexForUi(voiceScore, currentThrow.length);
const voiceHitPromptActive = isVoiceHitPromptActiveForUi(
  voiceScoreEnabled,
  configuredScoreInputMethod,
  voiceScore
);

React.useEffect(() => {
  if (!effectiveOnline || !onlineTurnLocked) return;
  // Si un paquet local reste affiché après un changement de tour / reprise / mauvais compte,
  // on le supprime immédiatement pour éviter toute validation fantôme.
  setCurrentThrow([]);
  setMultiplier(1);
  setPendingOnlineVisitConfirm(null);
}, [effectiveOnline, onlineTurnLocked, activePlayerId]);

// ✅ ÉTAT: dernière volée par joueur (sert à PlayersListOnly + bust preview)
const [lastVisitsByPlayer, setLastVisitsByPlayer] = React.useState<
  Record<string, UIDart[]>
>({});

const [lastVisitIsBustByPlayer, setLastVisitIsBustByPlayer] = React.useState<
  Record<string, boolean>
>({});

const [lastVisitBustCountByPlayer, setLastVisitBustCountByPlayer] = React.useState<
  Record<string, number>
>({});

// 🔒 garde-fou anti double-validation HUMAIN
const isValidatingRef = React.useRef(false);

// 🔒 garde-fou BOT : (gardé si tu veux le réutiliser plus tard)
const botUndoGuardRef = React.useRef(false);

// 🔊 anti double-bust (bust preview déjà joué avant validation)
const bustPreviewPlayedRef = React.useRef(false);

// 🔊 timer pour déclencher le BUST avec délai
const bustSoundTimeoutRef = React.useRef<number | null>(null);

// 🔒 indique si currentThrow vient du moteur (rebuild / UNDO)
//    ou

  const checkoutText = React.useMemo(() => {
  // Le mode SCORE VOLÉE ne doit jamais afficher de propositions S/D/T :
  // l'utilisateur saisit uniquement un total, sans détail de fléchettes.
  if (configuredScoreInputMethod === "visit_score") return null;

  // on ne propose des checkouts que pendant une partie
  if (status !== "running" && status !== "playing") return null;

  // remaining après la saisie en cours (preview)
  const remaining = entryGate ? getManualX01VisitPreview(currentThrow, currentScore, outMode, config).remaining : currentScore - sumThrow(currentThrow);
  const dartsLeft = Math.max(0, 3 - (currentThrow?.length || 0));

  // aucun checkout possible si <= 1 (impossible de finir) ou plus de darts
  if (remaining > 170) return null; // pas de finish standard
  if (remaining <= 1) return null;
  if (dartsLeft <= 0) return null;

  // finishMode / outMode (SIMPLE / DOUBLE / MASTER)
  // ✅ utilise le outMode global ("double" | "single" | "master") et mappe vers X01OutModeV3
  const checkoutOutMode: X01OutModeV3 =
    outMode === "master" ? "master" : outMode === "double" ? "double" : "simple";

  const sug = extAdaptCheckoutSuggestion({ score: remaining, dartsLeft, outMode: checkoutOutMode });
  if (!sug) return null;

  const txt = formatCheckoutFromVisit(sug);
  return txt || null;
}, [configuredScoreInputMethod, status, currentThrow, currentScore, outMode, config, entryGate]);
  // de la saisie locale sur le keypad

  const currentThrowFromEngineRef = React.useRef(false);

  // Quand ANNULER restaure la dernière volée validée en mode édition,
  // le joueur actif revient au joueur précédent. Il ne faut surtout pas que
  // l'effet `activePlayerId` vide immédiatement les 3 hits restaurés.
  const suppressNextActivePlayerClearRef = React.useRef(false);

  // Identité de la volée restaurée par ANNULER. Tant qu'elle n'est pas
  // revalidée, tous les hits édités appartiennent à CE joueur, même si un
  // rendu React intermédiaire affiche encore l'ancien activePlayer.
  const undoEditingPlayerIdRef = React.useRef<string | null>(null);


// 🔄 SYNC AVEC LE MOTEUR UNIQUEMENT POUR LES CAS "ENGINE-DRIVEN"
//    (UNDO global, rebuild, etc.)
React.useEffect(() => {
  if (!currentThrowFromEngineRef.current) return;

  const v: any = state.visit;

  if (!v) {
    setCurrentThrow([]);
    return;
  }

  const raw: UIDart[] =
    v.darts && Array.isArray(v.darts) && v.darts.length
      ? v.darts.map((d: any) => ({
          v: d.segment,
          mult: d.multiplier as 1 | 2 | 3,
        }))
      : v.dartsThrown && Array.isArray(v.dartsThrown) && v.dartsThrown.length
      ? v.dartsThrown.map((d: any) => ({
          v: d.value,
          mult: d.mult as 1 | 2 | 3,
        }))
      : [];

  if (!raw.length) {
    setCurrentThrow([]);
    return;
  }

  setCurrentThrow((prev) => {
    if (
      prev.length === raw.length &&
      prev.every((d, i) => d.v === raw[i].v && d.mult === raw[i].mult)
    ) {
      return prev;
    }
    return raw;
  });
}, [state]);

// 🔄 CHANGEMENT DE JOUEUR ACTIF → on vide la volée locale
//    (sauf en cas d'UNDO/rebuild où c'est le moteur qui pilote)
React.useEffect(() => {
  if (suppressNextActivePlayerClearRef.current) {
    suppressNextActivePlayerClearRef.current = false;
    return;
  }
  if (currentThrowFromEngineRef.current) return;
  setCurrentThrow([]);
  setMultiplier(1);
}, [activePlayerId]);

function pushDart(value: number, multOverride?: 1 | 2 | 3) {
  if (!clockGate()) return;
  if (effectiveOnline && !onlineCanScore) return;
  ensureAudioUnlockedNow();
  currentThrowFromEngineRef.current = false;

  if (!activePlayerId) return;
  if (currentThrow.length >= 3) return;

  const forcedMult = multOverride ?? multiplier;
  const safeMult: 1 | 2 | 3 =
    value === 25 ? ((forcedMult === 2 ? 2 : 1) as any) : (forcedMult as any);
  const dart: UIDart = { v: value, mult: safeMult } as UIDart;

  // 1) hit
  playHitSfx("dart_hit", { rateLimitMs: 40, volume: 0.55 });

  // 2) arcade bull/dbull + 3) double/triple (avec DBULL exclusif)
  const isDbull = dart.v === 25 && dart.mult === 2;
  const isBullNow = dart.v === 25 && dart.mult === 1;

  if (isDbull) playArcadeMapped("dbull");
  else if (isBullNow) playArcadeMapped("bull");

  if (!isDbull) {
    if (dart.mult === 3) playArcadeMapped("triple", { volume: sfxVolume * X01_TRIPLE_SPEAKER_GAIN });
    else if (dart.mult === 2) playArcadeMapped("double");
  }

  const nextThrow = [...currentThrow, dart];
  // Only actual individual manual inputs; no effects on replay, bots or aggregate visits.
  if (arcadeEnabled && scoringSource !== "external" && !isBotTurn &&
      ["keypad", "dartboard"].includes(configuredScoreInputMethod) && !voiceHitPromptActive &&
      !isVisitScoreVisit(nextThrow) && !nextThrow.some(isSyntheticX01Dart)) {
    const preview = getManualX01VisitPreview(nextThrow, currentScore, outMode, config);
    const meta = currentReplayLegMeta();
    const nineEligible = config.startScore === 501 && !isTeamsMode && outMode === "double" &&
      hasSixRealDarts(replayDartsRef.current, String(activePlayerId), meta.setNo, meta.legInSet);
    const nineReaction = nineDarterCrowdReaction(nextThrow, currentScore, config, nineEligible);
    // undefined means an ordinary visit; null means the nine-darter has already failed.
    const reaction = nineReaction === undefined
      ? crowdReaction(nextThrow, preview.isFinish, preview.bust)
      : nineReaction;
    if (reaction) {
      stopCrowdReaction();
      const volume = resolveAudioVolume(sfxVolume * (reaction === "t20" ? 0.80 : 0.95), "arcade");
      if (volume > 0) {
        const audio = playPublicSound(`x01-crowd-${reaction}.mp3`, { volume: sfxVolume * (reaction === "t20" ? 0.80 : 0.95) });
        if (audio) {
          crowdReactionAudioRef.current = audio;
          const clear = () => { if (crowdReactionAudioRef.current === audio) crowdReactionAudioRef.current = null; };
          audio.onended = clear;
          audio.onerror = clear;
        }
      }
    }
  }
  setCurrentThrow(nextThrow);
  setMultiplier(1);

  // ---- BUST PREVIEW (dès que ça devient bust) + son BUST décalé 1.5s
  if (bustSoundTimeoutRef.current) {
    window.clearTimeout(bustSoundTimeoutRef.current);
    bustSoundTimeoutRef.current = null;
  }

  try {
    const scoreBefore = currentScore;

    const visitScore = nextThrow.reduce(
      (s, d) => s + (d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult),
      0
    );

    const remainingAfter = scoreBefore - visitScore;
    const willBustNow = entryGate ? getManualX01VisitPreview(nextThrow, scoreBefore, outMode, config).bust :
      remainingAfter < 0 || ((outMode === "double" || outMode === "master") && remainingAfter === 1);

    if (willBustNow) {
      // ✅ afficher la volée bust en rouge (liste joueurs)
      setLastVisitsByPlayer((m) => ({
        ...m,
        [activePlayerId]: nextThrow,
      }));
      setLastVisitIsBustByPlayer((m) => ({
        ...m,
        [activePlayerId]: true,
      }));

      if (!bustPreviewPlayedRef.current) {
        bustPreviewPlayedRef.current = true;

        bustSoundTimeoutRef.current = window.setTimeout(() => {
          playArcadeMapped("bust", { rateLimitMs: 220 });
          bustSoundTimeoutRef.current = null;
        }, 1500);
      }
    } else {
      bustPreviewPlayedRef.current = false;
      setLastVisitIsBustByPlayer((m) => ({
        ...m,
        [activePlayerId]: false,
      }));
    }
  } catch {
    // ignore
  }
}

const currentThrowVisitScore = React.useMemo(() => {
  if (entryGate) return getManualX01VisitPreview(currentThrow, currentScore, outMode, config).visitScore;
  return (Array.isArray(currentThrow) ? currentThrow : []).reduce(
    (sum, d: any) =>
      sum +
      (Number(d?.v) === 25 && Number(d?.mult) === 2
        ? 50
        : Number(d?.v || 0) * Number(d?.mult || 1)),
    0
  );
}, [currentThrow, currentScore, outMode, config, entryGate]);

const currentThrowIsBust = React.useMemo(() => {
  if (!activePlayerId) return false;
  if (!Array.isArray(currentThrow) || currentThrow.length <= 0) return false;
  if (entryGate) return getManualX01VisitPreview(currentThrow, currentScore, outMode, config).bust;
  const remainingAfter = Number(currentScore || 0) - currentThrowVisitScore;
  return remainingAfter < 0 || ((outMode === "double" || outMode === "master") && remainingAfter === 1);
}, [activePlayerId, currentScore, currentThrow, currentThrowVisitScore, outMode, config, entryGate]);

// IMPORTANT : le BUST affiché dans la liste joueurs ne doit PAS verrouiller le tour suivant.
// lastVisitIsBustByPlayer sert uniquement à garder la dernière volée rouge dans la modale.
// Le verrou clavier ne concerne que la volée BUST actuellement saisie et pas encore validée.
const isBustLocked = currentThrowIsBust;

const handleSimple = () => {
  if (isBustLocked || !onlineCanScore) return;
  setMultiplier(1);
};
const handleDouble = () => {
  if (isBustLocked || !onlineCanScore) return;
  setMultiplier(multiplier === 2 ? 1 : 2);
};
const handleTriple = () => {
  if (isBustLocked || !onlineCanScore) return;
  setMultiplier(multiplier === 3 ? 1 : 3);
};

const handleNumber = (value: number) => {
  if (isBustLocked || !onlineCanScore) return;
  pushDart(value);
};
const handleBull = () => {
  if (isBustLocked || !onlineCanScore) return;
  pushDart(25);
};

const handleDirectDart = (d: UIDart) => {
  if (isBustLocked || !onlineCanScore) return;
  pushDart(d.v, d.mult as any);
};

const handleSetVisitDarts = (darts: UIDart[]) => {
  if (isBustLocked || !onlineCanScore) return;
  if (!activePlayerId) return;
  const nextThrow = (Array.isArray(darts) ? darts : [])
    .slice(0, 3)
    .map((d: any) => {
      const rawV = Number(d?.v ?? 0);
      const rawMult = Number(d?.mult ?? 1);
      if (!Number.isFinite(rawV) || rawV === 0 || rawMult === 0) {
        return { ...(d as any), v: 0, mult: 1 } as UIDart;
      }
      const v = rawV;
      const mult = v === 25 ? (rawMult === 2 ? 2 : 1) : rawMult === 3 ? 3 : rawMult === 2 ? 2 : 1;
      return { ...(d as any), v, mult } as UIDart;
    });
  if (!nextThrow.length) return;

  ensureAudioUnlockedNow();
  currentThrowFromEngineRef.current = false;
  setCurrentThrow(nextThrow);
  setMultiplier(1);

  try {
    const scoreBefore = currentScore;
    const visitScore = nextThrow.reduce((s, d: any) => s + (d.v === 25 && d.mult === 2 ? 50 : Number(d.v || 0) * Number(d.mult || 0)), 0);
    const remainingAfter = scoreBefore - visitScore;
    const willBustNow = entryGate ? getManualX01VisitPreview(nextThrow, scoreBefore, outMode, config).bust : remainingAfter < 0 || ((outMode === "double" || outMode === "master") && remainingAfter === 1);
    setLastVisitsByPlayer((m) => ({ ...m, [activePlayerId]: nextThrow }));
    setLastVisitIsBustByPlayer((m) => ({ ...m, [activePlayerId]: !!willBustNow }));
    if (!willBustNow) bustPreviewPlayedRef.current = false;
  } catch {
    // ignore
  }
};

const handleSubmitVisitScore = (score: number, opts?: { bust?: boolean; dartsUsed?: number; source?: "typed" | "quick" | "next" | "bust" }) => {
  if (!clockGate()) return;
  if (entryGate) { setVisitScoreFeedback("Double / Master In : saisie détaillée obligatoire."); return; }
  if (!onlineCanScore) return;
  if (!activePlayerId) return;

  const source = opts?.source || "typed";
  const scoreBefore = Number(currentScore || 0);
  const out = (outMode as any) || (config as any)?.outMode || "double";

  let darts: UIDart[] | null = null;

  if (opts?.bust) {
    darts = findVisitScoreBustDarts(scoreBefore, out, opts?.dartsUsed);
    if (!darts || !darts.length) {
      setVisitScoreFeedback("BUST impossible avec ce nombre de fléchettes et ce score restant.");
      return;
    }
    darts = markVisitScoreDarts(darts, "BUST", source);
  } else {
    const total = Math.floor(Number(score));
    if (!Number.isFinite(total) || total < 0 || total > 180) {
      setVisitScoreFeedback("Score invalide : entre un total entre 0 et 180.");
      return;
    }
    darts = findVisitScoreDarts(total, scoreBefore, out, total === scoreBefore ? opts?.dartsUsed : undefined);
    if (!darts || !darts.length) {
      setVisitScoreFeedback("Score ou finish impossible avec le nombre de fléchettes sélectionné et le mode de sortie actuel.");
      return;
    }
    darts = markVisitScoreDarts(darts, total, source);
  }

  setVisitScoreFeedback(null);

  // Score saisi = validation directe du total, sans attendre le rendu React
  // de currentThrow. C'est ce qui évite le double-clic sur NEXT PLAYER
  // quand le score a été tapé au clavier 0-9.
  currentThrowFromEngineRef.current = false;
  setCurrentThrow(darts);
  setMultiplier(1);
  try {
    validateThrow(darts, activePlayerId);
  } catch (e) {
    console.warn("[X01PlayV3] visit score validate failed", e);
  }
};

const handleCorrectVisitScore = () => {
  if (!clockGate() || !onlineCanScore || isValidatingRef.current || isReplayingRef.current || getCurrentEngineState().status === "match_end") return;
  setVisitScoreFeedback(null);

  // Si une volée "score total" est en cours/restaurée, on la vide entièrement :
  // pas d'édition fléchette par fléchette en mode score de volée.
  if (isVisitScoreVisit(currentThrow)) {
    const editPid = undoEditingPlayerIdRef.current || activePlayerId;
    setCurrentThrow([]);
    setMultiplier(1);
    if (editPid) {
      setLastVisitsByPlayer((prev: Record<string, UIDart[]>) => {
        const next = { ...prev };
        delete next[editPid];
        return next;
      });
      setLastVisitIsBustByPlayer((prev) => ({ ...prev, [editPid]: false }));
      setLastVisitBustCountByPlayer((prev) => ({ ...prev, [editPid]: 0 }));
    }
    return;
  }

  botUndoGuardRef.current = true;
  try {
    const before = Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [];
    const restored = splitLastCommittedReplayVisit(before as any);

    if (!restored) {
      setVisitScoreFeedback("Aucun score à corriger.");
      return;
    }

    const currentKey = currentReplayVisitKeyFromMeta(currentReplayLegMeta());
    const restoredKey = replayDartVisitKey((restored.visitDarts?.[0] as any) || null);
    const matchUsesSeveralLegs =
      Number((config as any)?.legsPerSet ?? 1) > 1 || Number((config as any)?.setsToWin ?? 1) > 1;
    if (matchUsesSeveralLegs && (!isKnownReplayVisitKey(currentKey) || !isKnownReplayVisitKey(restoredKey) || currentKey !== restoredKey)) {
      recordX01Diagnostic("UNDO_BOUNDARY_BLOCKED", { currentKey, restoredKey });
      persistAutosave(true);
      setVisitScoreFeedback("Correction bloquée : impossible de revenir dans une leg précédente.");
      return;
    }

    if (typeof rebuildFromDarts !== "function") {
      setVisitScoreFeedback("Correction indisponible sur cette partie.");
      return;
    }

    const beforeState = getX01DiagnosticState();
    rebuildFromDarts(restored.nextReplay as any, { activePlayerId: restored.playerId, undo: true });
    replayDartsRef.current = restored.nextReplay as any;
    undoEditingPlayerIdRef.current = restored.playerId || null;
    recordX01Diagnostic("UNDO_SCORE_OK", { before: beforeState, removed: restored.visitDarts });

    suppressNextActivePlayerClearRef.current = true;
    currentThrowFromEngineRef.current = false;
    setCurrentThrow([]);
    setMultiplier(1);

    if (restored.playerId) {
      setLastVisitsByPlayer((prev: Record<string, UIDart[]>) => {
        const next = { ...prev };
        delete next[restored.playerId];
        return next;
      });
      setLastVisitIsBustByPlayer((prev) => ({ ...prev, [restored.playerId]: false }));
      setLastVisitBustCountByPlayer((prev) => ({ ...prev, [restored.playerId]: 0 }));
    }

    window.setTimeout(() => {
      try { persistAutosave(true); } catch {}
      publishOnlineReplayState("visit-score-correct").catch(() => {});
    }, 0);
  } catch (error) {
    recordX01Diagnostic("UNDO_SCORE_REJECTED", {}, error);
    setVisitScoreFeedback("Correction refusée : la partie précédente a été conservée.");
    persistAutosave(true);
  } finally {
    window.setTimeout(() => {
      botUndoGuardRef.current = false;
    }, 0);
  }
};

const handleBackspace = () => {
  if (isBustLocked || !onlineCanScore) return;
  currentThrowFromEngineRef.current = false;

  bustPreviewPlayedRef.current = false;
  if (bustSoundTimeoutRef.current) {
    window.clearTimeout(bustSoundTimeoutRef.current);
    bustSoundTimeoutRef.current = null;
  }

  stopCrowdReaction();
  clearAchievementFlash();
  setCurrentThrow((prev) => prev.slice(0, -1));
};

const handleCancel = () => {
  clearAchievementFlash();
  if (!clockGate() || !onlineCanScore || isValidatingRef.current || isReplayingRef.current || getCurrentEngineState().status === "match_end") return;

  bustPreviewPlayedRef.current = false;
  if (bustSoundTimeoutRef.current) {
    window.clearTimeout(bustSoundTimeoutRef.current);
    bustSoundTimeoutRef.current = null;
  }

  setBustError("");
  setBustBanner(false);
  setIsBust(false);

  // 1) Si une volée est en cours d'édition locale, ANNULER retire seulement
  // le dernier hit local. On ne touche pas au moteur tant que la volée n'est
  // pas revalidée.
  if (currentThrow.length > 0 && !currentThrowFromEngineRef.current) {
    stopCrowdReaction();
    const nextThrow = currentThrow.slice(0, -1);
    const editPid = undoEditingPlayerIdRef.current || activePlayerId;
    setCurrentThrow(nextThrow);
    setMultiplier(1);
    if (editPid) {
      setLastVisitsByPlayer((prev: Record<string, UIDart[]>) => ({
        ...prev,
        [editPid]: nextThrow,
      }));
      setLastVisitIsBustByPlayer((prev) => ({
        ...prev,
        [editPid]: false,
      }));
    }
    return;
  }

  // 2) Si on est déjà passé au joueur suivant, ANNULER ne doit pas supprimer
  // directement une fléchette en aveugle. On restaure d'abord toute la dernière
  // volée validée du joueur précédent en édition locale : les 3 hits réapparaissent,
  // le score moteur est reconstruit AVANT cette volée, puis les prochains clics
  // ANNULER retirent les hits un par un localement.
  botUndoGuardRef.current = true;
  try {
    const before = Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [];
    const restored = splitLastCommittedReplayVisit(before as any);

    if (restored) {
      const undoMeta = currentReplayLegMeta();
      const currentKey = currentReplayVisitKeyFromMeta(undoMeta);
      const restoredKey = replayDartVisitKey((restored.visitDarts?.[0] as any) || null);
      const matchUsesSeveralLegs =
        Number((config as any)?.legsPerSet ?? 1) > 1 || Number((config as any)?.setsToWin ?? 1) > 1;
      if (matchUsesSeveralLegs && (!isKnownReplayVisitKey(currentKey) || !isKnownReplayVisitKey(restoredKey) || currentKey !== restoredKey)) {
        // Limite volontaire : on autorise la correction de la leg courante,
        // mais jamais le retour dans une leg précédente, sinon les scores de
        // sets/legs peuvent être reconstruits dans un état incohérent.
        recordX01Diagnostic("UNDO_BOUNDARY_BLOCKED", { currentKey, restoredKey });
        persistAutosave(true);
        setBustError("Annulation bloquée : impossible de revenir dans une leg précédente.");
        return;
      }
    }

    if (restored && typeof rebuildFromDarts === "function") {
      const beforeState = getX01DiagnosticState();
      const rebuilt: any = rebuildFromDarts(restored.nextReplay as any, { activePlayerId: restored.playerId, undo: true });
      replayDartsRef.current = restored.nextReplay as any;
      undoEditingPlayerIdRef.current = restored.playerId || null;
      recordX01Diagnostic("UNDO_VISIT_OK", { before: beforeState, removed: restored.visitDarts });
      const rebuiltState = rebuilt?.state || (typeof getCurrentEngineState === "function" ? getCurrentEngineState() : null);

      // Le changement de joueur actif provoqué par rebuild ne doit pas vider
      // la volée restaurée.
      suppressNextActivePlayerClearRef.current = true;
      currentThrowFromEngineRef.current = false;

      setCurrentThrow(restored.uiDarts as UIDart[]);
      setMultiplier(1);
      if (restored.playerId) {
        setLastVisitsByPlayer((prev: Record<string, UIDart[]>) => ({
          ...prev,
          [restored.playerId]: restored.uiDarts as UIDart[],
        }));
        setLastVisitIsBustByPlayer((prev) => ({
          ...prev,
          [restored.playerId]: false,
        }));
      }

      if (rebuiltState) {
        // Ne pas recopier la visite moteur vide/parfois stale dans currentThrow :
        // la source d'affichage voulue est la volée restaurée ci-dessus.
        window.setTimeout(() => {
          try { persistAutosave(true); } catch {}
        }, 0);
      }
    } else {
      const matchUsesSeveralLegs =
        Number((config as any)?.legsPerSet ?? 1) > 1 || Number((config as any)?.setsToWin ?? 1) > 1;
      const lastReplayDart: any = before.length ? before[before.length - 1] : null;
      if (matchUsesSeveralLegs && lastReplayDart) {
        const currentKey = currentReplayVisitKeyFromMeta(currentReplayLegMeta());
        const lastKey = replayDartVisitKey(lastReplayDart);
        if (isKnownReplayVisitKey(currentKey) && isKnownReplayVisitKey(lastKey) && currentKey !== lastKey) {
          setBustError("Annulation bloquée : impossible de revenir dans une leg précédente.");
          return;
        }
      }
      setBustError("Aucune volée de cette manche à annuler.");
    }
  } catch (error) {
    recordX01Diagnostic("UNDO_VISIT_REJECTED", {}, error);
    setBustError("Annulation refusée : la partie a été conservée.");
    persistAutosave(true);
  } finally {
    window.setTimeout(() => {
      botUndoGuardRef.current = false;
      publishOnlineReplayState("undo").catch(() => {});
    }, 0);
  }
};
const validateThrow = async (forcedDarts?: UIDart[] | null, forcedPlayerId?: string | null) => {
  if (!clockGate()) return;
  if (isValidatingRef.current || isReplayingRef.current || getCurrentEngineState().status !== "playing") return;
  if (effectiveOnline && !onlineCanScore) return;
  if (effectiveOnline && onlineCurrentUserId && !onlineActiveIdentitySet.has(String(onlineCurrentUserId))) return;
  let toSend = normalizeManualX01VisitDarts(
    Array.isArray(forcedDarts) ? forcedDarts : (Array.isArray(currentThrow) ? currentThrow : [])
  );
  const pid = undoEditingPlayerIdRef.current || forcedPlayerId || activePlayerId;
  if (!pid || toSend.length <= 0 || String(getCurrentEngineState().activePlayer) !== String(pid)) return;

  isValidatingRef.current = true;

  // ✅ on coupe tout timer bust “prévu”
  bustPreviewPlayedRef.current = false;
  if (bustSoundTimeoutRef.current) {
    window.clearTimeout(bustSoundTimeoutRef.current);
    bustSoundTimeoutRef.current = null;
  }

  const visitPlayer = safePlayersForOnline.find((p: any) => String(p?.id) === String(pid)) || activePlayer;
  const freshEngineForVisit: any = typeof getCurrentEngineState === "function" ? getCurrentEngineState() : null;
  let visitPlayerName = visitPlayer?.name || activePlayer?.name || "Joueur";
  let visitScoreBefore = Number(freshEngineForVisit?.scores?.[pid] ?? scores[pid] ?? config.startScore);

  // Sécurité anti-blocage : une volée manuelle non terminale doit toujours
  // envoyer 3 fléchettes au moteur. Sinon le moteur garde une visite partielle
  // invisible et le X01 multi reste bloqué sur le même joueur.
  if (shouldAskForMissingDarts(toSend, visitScoreBefore, outMode, config)) {
    toSend = padManualX01VisitWithMisses(toSend);
  }

  let visitScore = toSend.reduce(
    (s, d) => s + (d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult),
    0
  );
  let visitWasBust =
    visitScoreBefore - visitScore < 0 || ((outMode === "double" || outMode === "master") && visitScoreBefore - visitScore === 1);
  let visitRemainingAfter = visitScoreBefore - visitScore;
  let visitWasCheckout = false;
  if (entryGate) {
    const preview = getManualX01VisitPreview(toSend, visitScoreBefore, outMode, config);
    toSend = preview.darts;
    visitScore = preview.visitScore;
    visitWasBust = preview.bust;
    visitRemainingAfter = preview.remaining;
  }

  try {
    const playerName = visitPlayerName;
    const scoreBefore = visitScoreBefore;

    const isBustNow = visitWasBust;

    const remainingAfter = visitRemainingAfter;
    const last = toSend[toSend.length - 1];
    const lastIsDouble = !!last && (last.mult === 2 || (last.v === 25 && last.mult === 2));
      const lastIsTriple = !!last && last.mult === 3;
      const lastIsFinisher = (outMode === "double") ? lastIsDouble : (outMode === "master") ? (lastIsDouble || lastIsTriple) : true;
    const isCheckoutNow = !isBustNow && remainingAfter === 0 && lastIsFinisher;
    visitWasCheckout = isCheckoutNow;
// ✅ sons scores (80..179 + null + 180) + délai voix (>=2s)
    playScoreSfxAndMaybeDelayVoice({
      playerName,
      pid,
      scoreBefore,
      darts: toSend,
      visitScore,
      isBustNow,
      isCheckoutNow,
    });

    // ✅ volée validée : si BUST, on conserve le flag rouge dans la liste joueurs.
    // Avant, ce reset à false écrasait l'état BUST juste avant l'affichage de la modale.
    setLastVisitIsBustByPlayer((m: Record<string, boolean>) => ({
      ...m,
      [pid]: !!isBustNow,
    }));
    if (isBustNow) {
      setLastVisitBustCountByPlayer((m: Record<string, number>) => ({
        ...m,
        [pid]: Number(m?.[pid] ?? 0) + 1,
      }));
    }
  } catch (e) {
    console.warn("[X01PlayV3] end-of-visit sfx/voice failed", e);
  }

  setLastVisitsByPlayer((m: Record<string, UIDart[]>) => ({
    ...m,
    [pid]: toSend,
  }));

  const verifiedDoubleIntents = canQualifyOnlineX01Draft(effectiveOnline, onlineCanScore, onlineActivePlayerId, String(pid)) && supportsX01ProEntry(config.inMode, config.entryRulesVersion) ? getDraftDoubleCandidates(toSend, visitScoreBefore, outMode, config) : [];
  const inputs: X01DartInputV3[] = toSend.map((d: any, index) => ({
    segment: d.v === 25 ? 25 : d.v,
    multiplier: d.mult as 1 | 2 | 3,
    playerId: pid,
    pid,
    profileId: pid,
    source: d?.source,
    scoreInputMode: d?.scoreInputMode,
    visitScoreInput: d?.visitScoreInput,
    visitScoreSource: d?.visitScoreSource,
    autoFilled: d?.autoFilled,
    missingAsMiss: d?.missingAsMiss,
    x01DoubleIntent: verifiedDoubleIntents.find(candidate => candidate.index === index)?.intent,
  } as any));

  setCurrentThrow([]);
  setMultiplier(1);

  currentThrowFromEngineRef.current = false;

  const batchReplayTimestamp = Date.now();
  const trackedInputs = inputs.map((input: any) => enrichReplayDart(input, pid, {
    ...currentReplayLegMeta(),
    source: input?.source || "manual",
    scoreInputMode: input?.scoreInputMode,
    visitScoreInput: input?.visitScoreInput,
    visitScoreSource: input?.visitScoreSource,
    ts: batchReplayTimestamp,
  }));


  if (inputs.length) {
    // Let the keypad/throw chips paint first, then apply the exact same darts
    // through the engine in one React commit instead of three 10ms-separated
    // renders. Rules/scoring are unchanged; only publication is batched.
    window.setTimeout(() => {
      let committedOK = false;
      try {
        const beforeState = getX01DiagnosticState();
        const applied = throwVisit(trackedInputs);
        if (!applied.acceptedDarts) throw new Error("X01_VISIT_NOT_APPLIED");
        const committed = trackedInputs.slice(0, applied.acceptedDarts);
        replayDartsRef.current = replayDartsRef.current.concat(committed as any);
        debugReplayDarts("manual-visit", committed as any);
        undoEditingPlayerIdRef.current = null;
        committedOK = true;
        showCommittedAchievement(applied.state,committed, String(pid),visitPlayerName);
        recordX01Diagnostic("VISIT_OK", { before: beforeState, input: committed, method: (committed[0] as (X01DartInputV3 & {source?:string}) | undefined)?.source });
        persistAutosave();
      } catch (error) {
        recordX01Diagnostic("VISIT_REJECTED", { input: trackedInputs }, error);
        setCurrentThrow(toSend);
        setBustError("Volée non validée. Réessaie sans perdre les scores précédents.");
        persistAutosave(true);
      } finally {
        isValidatingRef.current = false;

        // ✅ CRITIQUE (BUST / TEAMS): resync UI depuis le moteur après la fin de visite
        if (committedOK) window.setTimeout(() => {
          forceSyncFromEngine();
          publishOnlineReplayState("manual-visit").catch(() => {});
          if (effectiveOnline && effectiveLobbyCode) {
            const resultText = visitWasBust
              ? `💥 ${visitPlayerName} BUST — reste ${visitScoreBefore}`
              : visitWasCheckout
              ? `🏁 ${visitPlayerName} termine avec ${visitScore} — reste 0`
              : `✅ ${visitPlayerName} : ${visitScore} point${visitScore > 1 ? "s" : ""} — reste ${Math.max(0, visitRemainingAfter)}`;
            const resultKey = `visit:${effectiveLobbyCode}:${pid}:${Date.now()}:${visitScore}:${Math.max(0, visitRemainingAfter)}:${visitWasBust ? "bust" : visitWasCheckout ? "finish" : "score"}`;
            postOnlineSystemChat(resultText, visitWasBust ? "bust" : visitWasCheckout ? "finish" : "visit_result", resultKey).catch(() => {});
          }
        }, 0);
      }
    }, 0);
  } else {
    isValidatingRef.current = false;
  }
};

const buildVisitLabelForConfirm = (darts: UIDart[]) => {
  if (isVisitScoreVisit(darts)) {
    const visitScoreInput = visitScoreInputFromDarts(darts);
    if (visitScoreInput === "BUST") return "BUST";
    if (visitScoreInput != null) return `Score saisi : ${visitScoreInput}`;
    return "Score saisi";
  }
  return (Array.isArray(darts) ? darts : []).map((d) => {
    const v = Number((d as any)?.v || 0);
    const m = Number((d as any)?.mult || 1);
    if (v === 25 && m === 2) return "BULL50";
    if (v === 25) return "BULL25";
    if (m === 3) return `T${v}`;
    if (m === 2) return `D${v}`;
    if (v === 0) return "MISS";
    return `S${v}`;
  }).join(" · ");
};

const requestValidateThrow = () => {
  if (effectiveOnline && !onlineCanScore) return;
  const darts = Array.isArray(currentThrow) ? [...currentThrow] : [];
  const pid = undoEditingPlayerIdRef.current || activePlayerId;
  if (!darts.length || !pid) return;

  const playerForVisit = safePlayersForOnline.find((p: any) => String(p?.id) === String(pid)) || activePlayer;
  const freshEngineForRequest: any = typeof getCurrentEngineState === "function" ? getCurrentEngineState() : null;
  const scoreBefore = Number(freshEngineForRequest?.scores?.[pid] ?? scores?.[pid] ?? config.startScore ?? 501);
  const preview = getManualX01VisitPreview(darts, scoreBefore, outMode, config);
  const visitScore = preview.visitScore;
  const remaining = preview.remaining;
  const bust = preview.bust;
  const isFinish = preview.isFinish;

  if (shouldAskForMissingDarts(darts, scoreBefore, outMode, config)) {
    const missing = Math.max(1, 3 - normalizeManualX01VisitDarts(darts).length);
    const completedDarts = padManualX01VisitWithMisses(darts);
    const completedPreview = getManualX01VisitPreview(completedDarts, scoreBefore, outMode, config);
    setPendingOnlineVisitConfirm({
      playerId: pid,
      playerName: playerForVisit?.name || activePlayer?.name || "Joueur",
      darts: completedDarts,
      dartsLabel: buildVisitLabelForConfirm(completedDarts),
      scoreBefore,
      visitScore: completedPreview.visitScore,
      remaining: completedPreview.remaining,
      bust: completedPreview.bust,
      isFinish: completedPreview.isFinish,
      missingDarts: missing,
      isVisitScoreMode: false,
      title: "Volée incomplète",
      helper: missing === 1
        ? "Il manque 1 fléchette. Complète la volée ou compte la fléchette manquante comme MISS."
        : `Il manque ${missing} fléchettes. Complète la volée ou compte les fléchettes manquantes comme MISS.`,
    });
    return;
  }

  // En local, on ne confirme que les fins de leg/partie : ça laisse une chance
  // de corriger une fausse victoire avec ANNULER avant que le moteur clôture la manche.
  // En online, on garde la confirmation de toute volée pour éviter l'envoi accidentel.
  if (!effectiveOnline && !isFinish) {
    validateThrow();
    return;
  }

  const isVisitScoreConfirm = isVisitScoreVisit(darts);

  setPendingOnlineVisitConfirm({
    playerId: pid,
    playerName: playerForVisit?.name || activePlayer?.name || "Joueur",
    darts,
    dartsLabel: buildVisitLabelForConfirm(darts),
    scoreBefore,
    visitScore,
    remaining,
    bust,
    isFinish,
    localFinishConfirm: !effectiveOnline && isFinish,
    isVisitScoreMode: isVisitScoreConfirm,
    title: isFinish ? "Confirmer la fin" : isVisitScoreConfirm ? "Confirmer le score" : "Confirmer la volée",
    helper: isFinish
      ? (isVisitScoreConfirm ? "Vérifie le score de victoire avant de clôturer la leg ou la partie." : "Vérifie la volée de victoire avant de clôturer la leg ou la partie.")
      : (isVisitScoreConfirm ? "Vérifie le score saisi avant d'envoyer aux autres joueurs." : "Vérifie avant d'envoyer aux autres joueurs."),
  });
};

voiceDirectDartRef.current = handleDirectDart;
voiceSetVisitDartsRef.current = handleSetVisitDarts;
voiceValidateVisitRef.current = requestValidateThrow;

const confirmOnlineVisit = () => {
  if (effectiveOnline && !onlineCanScore) {
    setPendingOnlineVisitConfirm(null);
    return;
  }
  const pending = pendingOnlineVisitConfirm;
  setPendingOnlineVisitConfirm(null);
  validateThrow(
    Array.isArray(pending?.darts) ? pending.darts : null,
    pending?.playerId || null
  );
};

const dispatchExternalDartEvent = React.useCallback((dart: any, source = "device") => {
  try {
    if (typeof window === "undefined") return;
    const normalized = normalizeExternalDart(dart);
    if (!normalized) return;
    window.dispatchEvent(new CustomEvent(EXTERNAL_DART_EVENT, { detail: { ...normalized, source } }));
  } catch (e) {
    console.warn("[X01PlayV3] dispatch external dart failed", e);
  }
}, []);

const dispatchExternalVisitEvent = React.useCallback((darts: any[], source = "device") => {
  try {
    if (typeof window === "undefined") return;
    const normalized = (Array.isArray(darts) ? darts : []).map((d) => normalizeExternalDart(d)).filter(Boolean).slice(0, 3);
    if (!normalized.length) return;
    window.dispatchEvent(new CustomEvent(EXTERNAL_VISIT_EVENT, { detail: { darts: normalized, source } }));
  } catch (e) {
    console.warn("[X01PlayV3] dispatch external visit failed", e);
  }
}, []);

const parseExternalPayloadObject = React.useCallback((raw: any): any[] => {
  if (raw == null) return [];
  if (typeof raw === "string") {
    const txt = raw.trim();
    if (!txt) return [];
    const lines = txt.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (lines.length > 1) return lines.flatMap((line) => parseExternalPayloadObject(line));
    try {
      return [JSON.parse(txt)];
    } catch {
      // Compat bridges très simples: "T20", "D16", "S5", "MISS", "180"
      const m = txt.toUpperCase().match(/^(S|D|T)?\s*(25|BULL|DBULL|MISS|[0-9]{1,3})$/);
      if (!m) return [{ raw: txt }];
      const prefix = m[1] || "S";
      const value = m[2];
      if (value === "MISS") return [{ segment: 0, multiplier: 0 }];
      if (value === "BULL") return [{ segment: 25, multiplier: 1 }];
      if (value === "DBULL") return [{ segment: 25, multiplier: 2 }];
      const n = Number(value);
      if (prefix === "S" && n > 25) return [{ score: n }];
      return [{ segment: n, multiplier: prefix === "T" ? 3 : prefix === "D" ? 2 : 1 }];
    }
  }
  if (Array.isArray(raw)) return [{ darts: raw }];
  return [raw];
}, []);

const emitExternalPayload = React.useCallback((raw: any, source = "device") => {
  const payloads = parseExternalPayloadObject(raw);
  for (const payload of payloads) {
    try {
      if (!payload) continue;
      const type = String(payload.type || payload.kind || "").toLowerCase();

      const visitCandidates = [payload.darts, payload.visit?.darts, payload.visit, payload.payload?.darts, payload.data?.darts];
      for (const candidate of visitCandidates) {
        if (!Array.isArray(candidate)) continue;
        const visit = normalizeExternalVisit({ darts: candidate });
        if (visit.length) {
          dispatchExternalVisitEvent(visit, source);
          continue;
        }
      }

      const dartCandidate = payload.dart || payload.hit || payload.lastDart || payload.payload?.dart || payload.data?.dart || payload;
      const dart = normalizeExternalDart(dartCandidate);
      if (dart && type !== "visit" && type !== "score" && type !== "visit_score") {
        dispatchExternalDartEvent(dart, source);
        continue;
      }

      const scoreRaw =
        payload.score ??
        payload.visitScore ??
        payload.visit_score ??
        payload.points ??
        payload.total ??
        payload.payload?.score ??
        payload.data?.score;

      if (String(scoreRaw).toUpperCase() === "BUST" || payload.bust === true) {
        const pid = String(activePlayerId || "");
        const before = Number(scores?.[pid] ?? config.startScore);
        const bustDarts = findVisitScoreBustDarts(before, outMode);
        if (bustDarts?.length) {
          dispatchExternalVisitEvent(
            bustDarts.map((d: any) => ({ segment: Number(d.v || 0), multiplier: Number(d.mult ?? 1) })),
            source
          );
        }
        continue;
      }

      const score = Number(scoreRaw);
      if (Number.isFinite(score) && score >= 0 && score <= 180) {
        const pid = String(activePlayerId || "");
        const before = Number(scores?.[pid] ?? config.startScore);
        const seq = findVisitScoreDarts(score, before, outMode);
        if (seq?.length) {
          dispatchExternalVisitEvent(
            seq.map((d: any) => ({ segment: Number(d.v || 0), multiplier: Number(d.mult ?? 1) })),
            source
          );
          continue;
        }
      }
    } catch (e) {
      console.warn("[X01PlayV3] external payload ignored", e);
    }
  }
}, [
  activePlayerId,
  scores,
  config.startScore,
  outMode,
  parseExternalPayloadObject,
  dispatchExternalDartEvent,
  dispatchExternalVisitEvent,
]);

// Score saisi depuis MULTISPORTS SCORING TV. On réutilise exactement le
// convertisseur de score de volée déjà utilisé par les bridges externes.
React.useEffect(() => {
  if (typeof window === "undefined") return;
  const onTvScore = (event: any) => {
    const detail = event?.detail || {};
    const raw = String(detail?.score ?? "").toUpperCase();
    if (raw === "BUST") {
      emitExternalPayload({ bust: true }, "samsung-tv");
      return;
    }
    const score = Number(detail?.score);
    if (!Number.isFinite(score) || score < 0 || score > 180) return;
    emitExternalPayload({ score }, "samsung-tv");
  };
  window.addEventListener("dc:x01v3:tv-score", onTvScore as any);
  return () => window.removeEventListener("dc:x01v3:tv-score", onTvScore as any);
}, [emitExternalPayload]);

React.useEffect(() => {
  if (scoringSource !== "external") {
    setExternalDeviceState({ status: "idle", label: "Keypad manuel" });
    return;
  }
  if (externalProvider === "camera_assisted") {
    setExternalDeviceState({ status: "ready", label: "Caméra locale prête : ouvre la caméra pendant le tour" });
    return;
  }
  if (externalProvider === "phone_companion") {
    setExternalDeviceState({ status: externalPollingUrl ? "polling" : "idle", label: externalPollingUrl ? "Téléphone relié : écoute des impacts active" : "Téléphone : liaison/polling manquant" });
    return;
  }
  if (externalProvider === "bluetooth") {
    setExternalDeviceState({ status: "idle", label: "Bluetooth : appuie sur Connecter" });
    return;
  }
  if (externalProvider === "local_events") {
    setExternalDeviceState({ status: "ready", label: "Events navigateur actifs" });
  }
}, [scoringSource, externalProvider, externalPollingUrl]);

React.useEffect(() => {
  if (typeof window === "undefined") return;
  if (scoringSource !== "external") return;
  if (!["websocket_bridge", "scolia", "grandarts"].includes(String(externalProvider))) return;
  if (!externalBridgeUrl) {
    setExternalDeviceState({ status: "error", label: "URL bridge manquante" });
    return;
  }

  let closed = false;
  let ws: WebSocket | null = null;
  try {
    setExternalDeviceState({ status: "connecting", label: `Connexion ${externalBridgeUrl}…` });
    ws = new WebSocket(externalBridgeUrl);
    ws.onopen = () => {
      if (!closed) setExternalDeviceState({ status: "connected", label: `Connecté : ${externalBridgeUrl}` });
    };
    ws.onmessage = (ev) => {
      emitExternalPayload(ev.data, externalProvider);
    };
    ws.onerror = () => {
      if (!closed) setExternalDeviceState({ status: "error", label: "Erreur bridge / appareil" });
    };
    ws.onclose = () => {
      if (!closed) setExternalDeviceState({ status: "closed", label: "Bridge déconnecté" });
    };
  } catch (e: any) {
    setExternalDeviceState({ status: "error", label: e?.message || "Connexion bridge impossible" });
  }

  return () => {
    closed = true;
    try { ws?.close(); } catch {}
  };
}, [scoringSource, externalProvider, externalBridgeUrl, emitExternalPayload]);

React.useEffect(() => {
  if (typeof window === "undefined") return;
  if (scoringSource !== "external") return;
  if (!externalPollingUrl) return;

  let stopped = false;
  let lastId = "";
  let lastSeq = 0;
  const tick = async () => {
    try {
      const pollUrl = (() => {
        try {
          const u = new URL(externalPollingUrl, window.location.href);
          if (lastSeq > 0 && /x01-device\/session\/[^/]+\/events/i.test(u.pathname)) u.searchParams.set("after", String(lastSeq));
          return u.toString();
        } catch {
          return externalPollingUrl;
        }
      })();
      const res = await fetch(pollUrl, { cache: "no-store" });
      if (!res.ok) return;
      const text = await res.text();
      if (stopped || !text.trim()) return;
      try {
        const obj = JSON.parse(text);
        const events = Array.isArray(obj?.events) ? obj.events : Array.isArray(obj?.items) ? obj.items : null;
        if (events) {
          for (const item of events) {
            const eventNum = Number(item?.id ?? item?.seq ?? 0) || 0;
            const eventId = String(item?.id ?? item?.seq ?? item?.eventId ?? item?.ts ?? JSON.stringify(item));
            if (eventNum > 0) {
              if (eventNum <= lastSeq) continue;
              lastSeq = eventNum;
            } else if (!eventId || eventId === lastId) {
              continue;
            }
            lastId = eventId;
            emitExternalPayload(item?.payload ?? item?.data ?? item, "http_poll");
          }
          return;
        }
        const id = String(obj?.id ?? obj?.eventId ?? obj?.seq ?? obj?.ts ?? text);
        if (id && id === lastId) return;
        lastId = id;
        emitExternalPayload(obj?.payload ?? obj?.data ?? obj, "http_poll");
      } catch {
        if (text === lastId) return;
        lastId = text;
        emitExternalPayload(text, "http_poll");
      }
    } catch {}
  };
  setExternalDeviceState({ status: "polling", label: `Polling actif : ${externalPollingUrl}` });
  const id = window.setInterval(tick, 900);
  tick();
  return () => {
    stopped = true;
    window.clearInterval(id);
  };
}, [scoringSource, externalPollingUrl, emitExternalPayload]);

const connectExternalBluetooth = React.useCallback(async () => {
  try {
    const nav: any = navigator as any;
    if (!nav?.bluetooth?.requestDevice) {
      setExternalDeviceState({ status: "error", label: "Web Bluetooth non disponible sur ce navigateur" });
      return;
    }
    if (!externalBluetoothServiceUuid || !externalBluetoothCharacteristicUuid) {
      setExternalDeviceState({ status: "error", label: "Renseigne l'UUID service + caractéristique Bluetooth" });
      return;
    }

    setExternalDeviceState({ status: "connecting", label: "Sélection Bluetooth…" });
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [externalBluetoothServiceUuid],
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(externalBluetoothServiceUuid);
    const characteristic = await service.getCharacteristic(externalBluetoothCharacteristicUuid);
    const decoder = new TextDecoder();
    const onValue = (ev: any) => {
      const value = ev?.target?.value;
      if (!value) return;
      emitExternalPayload(decoder.decode(value), "bluetooth");
    };
    characteristic.addEventListener("characteristicvaluechanged", onValue);
    await characteristic.startNotifications();
    externalBluetoothDisconnectRef.current = () => {
      try { characteristic.removeEventListener("characteristicvaluechanged", onValue); } catch {}
      try { characteristic.stopNotifications?.(); } catch {}
      try { device.gatt?.disconnect?.(); } catch {}
    };
    setExternalDeviceState({ status: "connected", label: `Bluetooth connecté : ${device?.name || "appareil"}` });
  } catch (e: any) {
    setExternalDeviceState({ status: "error", label: e?.message || "Connexion Bluetooth impossible" });
  }
}, [externalBluetoothServiceUuid, externalBluetoothCharacteristicUuid, emitExternalPayload]);

React.useEffect(() => {
  return () => {
    try { externalBluetoothDisconnectRef.current?.(); } catch {}
    externalBluetoothDisconnectRef.current = null;
  };
}, []);

// =====================================================
// 🎥 EXTERNAL SCORER (Scolia-ready) — AJOUT UNIQUEMENT
// - En mode "external", on écoute des événements window et on pousse des darts dans le moteur.
// - IMPORTANT: on ne modifie rien au moteur, on appelle throwDart(input).
// - Events supportés:
//   - dc:x01v3:dart  -> { segment, multiplier }
//   - dc:x01v3:visit -> { darts: [{segment,multiplier}, ...] } (max 3)
// =====================================================
React.useEffect(() => {
  if (typeof window === "undefined") return;

  // Les appareils externes classiques restent réservés au mode external,
  // mais la Samsung TV est autorisée aussi en mode keypad manuel : la TV
  // devient alors un deuxième clavier de score sans casser la saisie téléphone.
  if (isBotTurn) return;

  const canUseRemoteInput = (detail: any) => {
    const source = String(detail?.source || "");
    return scoringSource === "external" || source === "samsung-tv" || (isQuickParty && source === "camera-assisted");
  };

  const onDart = (ev: any) => {
    try {
      const detail = ev?.detail;
      if (!canUseRemoteInput(detail)) return;
      const dart = normalizeExternalDart(detail);
      if (!dart) return;

      // ✅ alimente l’UI "dernière volée" (1→3 fléchettes) pour la PlayersListOnly
      const pid = activePlayerId as string;
      const uiDart: UIDart = {
        v: dart.segment === 25 ? 25 : dart.segment,
        mult: dart.multiplier as 1 | 2 | 3,
      } as any;

      setLastVisitsByPlayer((m) => {
        const prev = m[pid] ?? [];
        const next = [...prev, uiDart].slice(-3);
        return { ...m, [pid]: next };
      });

      // 🔓 audio (si le bridge arrive via click/stream, on tente quand même)
      ensureAudioUnlockedNow();

      // On force un refresh UI via le moteur (moteur-driven)
      currentThrowFromEngineRef.current = true;

      // SFX minimal (optionnel)
      try {
        playHitSfx("dart_hit", { rateLimitMs: 40, volume: 0.55 });
      } catch {}

      // Pousse dans le moteur
      const metaBefore = currentReplayLegMeta();
      if (!clockGate()) return;
      const applied = throwDart(dart);
      if (!applied.acceptedDarts) return;

      // Autosave + replay log
      const tracked = enrichReplayDart(dart, activePlayerId, { ...metaBefore, source: "external", ts: Date.now() });
      replayDartsRef.current = replayDartsRef.current.concat([tracked] as any);
      showCommittedAchievement(applied.state,[tracked],String(activePlayerId));
      debugReplayDarts("external-dart", [tracked] as any);
      persistAutosave();
      publishOnlineReplayState("external-dart").catch(() => {});
    } catch (e) {
      console.warn("[X01PlayV3] external dart failed", e);
    }
  };

  const onVisit = (ev: any) => {
    try {
      const detail = ev?.detail;
      if (!canUseRemoteInput(detail)) return;
      let darts = normalizeExternalVisit(detail);
      if (!darts.length) return;
      if (entryGate) {
        const fresh = getCurrentEngineState();
        const p = previewX01Darts(config, fresh?.scores?.[activePlayerId] ?? scores[activePlayerId] ?? config.startScore, outMode, darts);
        darts = darts.slice(0,p.count);
      }

      // ✅ alimente l’UI "dernière volée" (3 fléchettes) pour la PlayersListOnly
      const pid = activePlayerId as string;
      const ui = darts.map(
        (d) =>
          ({
            v: d.segment === 25 ? 25 : d.segment,
            mult: d.multiplier as 1 | 2 | 3,
          }) as any
      ) as UIDart[];

      setLastVisitsByPlayer((m) => ({ ...m, [pid]: ui.slice(-3) }));

      ensureAudioUnlockedNow();

      // ✅ sons scores + voix (comme au keypad)
      try {
        const playerName = activePlayer?.name || profileById?.[pid as any]?.name || "Joueur";
        const scoreBefore = getCurrentEngineState()?.scores?.[pid] ?? scores[pid] ?? config.startScore;

        const entryPreview = entryGate ? previewX01Darts(config, scoreBefore, outMode, darts) : null;
        const visitScore = entryPreview?.visitScore ?? darts.reduce((s: number, d: any) => {
          if (d.segment === 25 && d.multiplier === 2) return s + 50;
          return s + (d.segment || 0) * (d.multiplier || 1);
        }, 0);

        const isBustNow = entryPreview?.bust ?? (
          scoreBefore - visitScore < 0 || ((outMode === "double" || outMode === "master") && scoreBefore - visitScore === 1));

        const remainingAfter = scoreBefore - visitScore;
        const lastD = ui[ui.length - 1];
        const lastIsDouble = !!lastD && (lastD.mult === 2 || (lastD.v === 25 && lastD.mult === 2));
        const lastIsTriple = !!lastD && lastD.mult === 3;

        const lastIsFinisher =
        (outMode === "double") ? lastIsDouble :
        (outMode === "master") ? (lastIsDouble || lastIsTriple) :
         true;

        const isCheckoutNow = !isBustNow && remainingAfter === 0 && lastIsFinisher;

        playScoreSfxAndMaybeDelayVoice({
          playerName,
          pid,
          scoreBefore,
          darts: ui,
          visitScore,
          isBustNow,
          isCheckoutNow,
        });

        // Si une visite distante/BOT est un BUST, elle doit rester visible en rouge dans la liste joueurs.
        setLastVisitIsBustByPlayer((m: Record<string, boolean>) => ({ ...m, [pid]: !!isBustNow }));
        if (isBustNow) {
          setLastVisitBustCountByPlayer((m: Record<string, number>) => ({
            ...m,
            [pid]: Number(m?.[pid] ?? 0) + 1,
          }));
        }
      } catch {}

      currentThrowFromEngineRef.current = true;

      // Petits SFX (1 par dart, sans spam)
      const metaBefore = currentReplayLegMeta();
      for (const d of darts) {
        try {
          playHitSfx("dart_hit", { rateLimitMs: 40, volume: 0.55 });
        } catch {}
      }
      if (!clockGate()) return;
      const applied = throwVisit(darts);
      if (!applied.acceptedDarts) return;

      const batchReplayTimestamp = Date.now();
      const trackedDarts = darts.slice(0, applied.acceptedDarts).map((d: any) => enrichReplayDart(d, pid, { ...metaBefore, source: "external_visit", ts: batchReplayTimestamp }));
      replayDartsRef.current = replayDartsRef.current.concat(trackedDarts as any);
      showCommittedAchievement(applied.state,trackedDarts,String(pid));
      debugReplayDarts("external-visit", trackedDarts as any);
      persistAutosave();
      publishOnlineReplayState("external-visit").catch(() => {});
    } catch (e) {
      console.warn("[X01PlayV3] external visit failed", e);
    }
  };

  window.addEventListener(EXTERNAL_DART_EVENT, onDart as any);
  window.addEventListener(EXTERNAL_VISIT_EVENT, onVisit as any);

  return () => {
    window.removeEventListener(EXTERNAL_DART_EVENT, onDart as any);
    window.removeEventListener(EXTERNAL_VISIT_EVENT, onVisit as any);
  };
}, [
  scoringSource,
  isBotTurn,
  activePlayerId, // ✅ important sinon pid stale
  ensureAudioUnlockedNow,
  throwDart,
  throwVisit,
  persistAutosave,
  playHitSfx,
  currentReplayLegMeta,
  config, entryGate, outMode, getCurrentEngineState, scores,
]);

  // =====================================================
  // STATS LIVE & MINI-RANKING
  // =====================================================


  // --- Baselines "per LEG" pour afficher M3D sur la leg en cours uniquement
  // liveStatsByPlayer cumule sur tout le match (dartsThrown/totalScore), donc on stocke un offset
  const legKey = `${(state as any).currentSet ?? 1}-${(state as any).currentLeg ?? 1}`;
  const legBaselineRef = React.useRef<{
  key: string;
  byPlayer: Record<string, { darts0: number; totalScore0: number }>;
}>({
  key: "",
  byPlayer: {},
});

React.useEffect(() => {
  if (legBaselineRef.current.key === legKey) return;

  const byPlayer: Record<string, { darts0: number; totalScore0: number }> = {};
  for (const p of players as any[]) {
    const pid = String((p as any)?.id || "");
    if (!pid) continue;
    const live: any = (liveStatsByPlayer as any)?.[pid] || {};
    byPlayer[pid] = {
      darts0: Number(live?.dartsThrown ?? 0),
      totalScore0: Number(live?.totalScore ?? 0),
    };
  }

  legBaselineRef.current = { key: legKey, byPlayer };
}, [legKey, players, liveStatsByPlayer]);

const avg3ByPlayer: Record<string, number> = React.useMemo(() => {
  const map: Record<string, number> = {};
  const base = legBaselineRef.current?.byPlayer || {};

  for (const p of players as any[]) {
    const pid = (p as any)?.id as any;
    const live: any = (liveStatsByPlayer as any)?.[pid] || {};

    const dartsTotal = Number(live?.dartsThrown ?? 0);
    const darts0 = Number(base?.[pid]?.darts0 ?? 0);
    const dartsLeg = Math.max(0, dartsTotal - darts0);

    if (!dartsLeg) {
      map[pid] = 0;
      continue;
    }

    // ✅ IMPORTANT:
    // - Solo/Multi: score du leg = startScore - score restant (scores reset à chaque leg)
    // - Teams: score restant est partagé => score du leg = delta de contribution individuelle (live.totalScore)
    const scoredLeg = isTeamsMode
      ? Math.max(0, Number(live?.totalScore ?? 0) - Number(base?.[pid]?.totalScore0 ?? 0))
      : Math.max(0, (config.startScore - (scores[pid] ?? config.startScore)));

    if (scoredLeg <= 0) {
      map[pid] = 0;
      continue;
    }

    map[pid] = (scoredLeg / dartsLeg) * 3;
  }

  return map;
}, [players, liveStatsByPlayer, scores, config.startScore, isTeamsMode]);

React.useEffect(() => {
  let cancelled = false;

  const timer = window.setTimeout(() => {
    if (cancelled) return;

    try {
      const castPlayers = isTeamsMode && Array.isArray(teamsView) && teamsView.length
        ? (teamsView as any[]).map((team: any) => ({
            id: String(team.id || team.name || Math.random()),
            name: String(team.name || "Équipe"),
            score: Number(team.score ?? 0),
            active: !!activeTeam && String(activeTeam.id) === String(team.id),
            ...castAvatarPayloadFromAny(team, teamAvatarUrl(team)),
          }))
        : (players as any[]).map((p: any) => {
            const pid = String(p.id || "");
            const live = (liveStatsByPlayer as any)?.[pid] || {};
            const detail = extractDetailedStatsFromLive(live);
            const avg3d = Number(avg3ByPlayer[pid] ?? 0);
            const totalHits =
              Number(detail.hitsS ?? 0) +
              Number(detail.hitsD ?? 0) +
              Number(detail.hitsT ?? 0) +
              Number(detail.bull ?? 0) +
              Number(detail.dBull ?? 0);

            return {
              id: pid,
              name: String(p.name || "Joueur"),
              score: Number((scores as any)?.[p.id] ?? config.startScore ?? 0),
              active: String(activePlayerId || "") === String(p.id),
              ...castAvatarPayloadFromAny(p, resolveAvatar(p)),
              stats: {
                avg3d: avg3d.toFixed(2),
                bestVisit: Number(live?.bestVisit ?? 0),
                hits: totalHits,
                miss: Number(detail.miss ?? 0),
                simple: Number(detail.hitsS ?? 0),
                double: Number(detail.hitsD ?? 0),
                triple: Number(detail.hitsT ?? 0),
                bull: Number(detail.bull ?? 0),
                dbull: Number(detail.dBull ?? 0),
                bust: Number(detail.bust ?? 0),
                totalThrows: Number(detail.darts ?? live?.dartsThrown ?? 0),
              },
            };
          });

      const snapshot = {
        screen: "game",
        game: "x01" as const,
        title: isTeamsMode ? "X01 Teams" : "X01",
        status: status === "finished" ? ("finished" as const) : ("live" as const),
        players: castPlayers,
        currentPlayer: String(activePlayerId || ""),
        scores: castPlayers.map((p: any) => Number(p?.score ?? 0)),
        meta: {
          set: castSetNo,
          leg: castLegNo,
          outMode,
          inMode: (config as any)?.inMode || "single",
          startScore: Number(config.startScore || 501),
          legsPerSet: Number((config as any)?.legsPerSet || 1),
          setsToWin: Number((config as any)?.setsToWin || 1),
          tvRoute: "x01_play_v3",
          tvConfig: {
            ...(config as any),
            players: (Array.isArray(players) ? players : []).map((player: any) => ({
              id: String(player?.id || ""),
              name: String(player?.name || "Joueur"),
              avatar: resolveAvatar(player) || player?.avatar || undefined,
              dartSetId: player?.dartSetId ?? null,
            })),
          },
        },
        updatedAt: Date.now(),
      };

      appendGoogleCastDiag("x01_snapshot_send_now", {
        mode: snapshot.game,
        screen: snapshot.screen,
        players: Array.isArray(snapshot.players) ? snapshot.players.length : 0,
        status: snapshot.status,
        currentPlayer: snapshot.currentPlayer,
      });

      Promise.resolve(sendCastSnapshot(snapshot))
        .then((ok) => {
          if (cancelled) return;
          appendGoogleCastDiag(ok ? "x01_snapshot_sent" : "x01_snapshot_not_sent", {
            players: Array.isArray(snapshot.players) ? snapshot.players.length : 0,
            game: snapshot.game,
            screen: snapshot.screen,
          });
        })
        .catch((err) => {
          if (cancelled) return;
          appendGoogleCastDiag("x01_snapshot_throw", String(err));
        });
    } catch (err) {
      appendGoogleCastDiag("x01_snapshot_build_throw", String(err));
    }
  }, castStatusTick ? 30 : 55);

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}, [
  isTeamsMode,
  teamsView,
  activeTeam,
  players,
  scores,
  config.startScore,
  activePlayerId,
  outMode,
  status,
  castSetNo,
  castLegNo,
  liveStatsByPlayer,
  avg3ByPlayer,
  castAvatarPayloadFromAny,
  resolveAvatar,
  castStatusTick,
]);

  const miniRanking: MiniRankingRow[] = React.useMemo(() => {
    return players
      .map((p: any) => {
        const pid = p.id as X01PlayerId;
        const avg3 = avg3ByPlayer[pid] ?? 0;
        return {
          id: pid,
          name: p.name,
          score: scores[pid] ?? config.startScore,
          legsWon: (state as any).legsWon?.[pid] ?? 0,
          setsWon: (state as any).setsWon?.[pid] ?? 0,
          avg3,
        };
      })
      .sort((a, b) => {
        // ✅ Classement de la LEG en cours : on trie uniquement sur le reste à faire
        if (a.score !== b.score) return a.score - b.score;
        // tie-break (soft) : meilleure moyenne sur la leg
        return (b.avg3 || 0) - (a.avg3 || 0);
      });
  }, [players, scores, state, config.startScore, avg3ByPlayer]);

  const liveRanking = React.useMemo(
    () => {
      // En TEAMS : mini-classement par équipes (pas par joueurs)
      if (isTeamsMode && Array.isArray(teamsView)) {
        return (teamsView as any[])
          .map((t: any) => ({
            id: String(t.id),
            name: String(t.name || "TEAM"),
            score: Number(t.score ?? config.startScore),
            color: String(t.color || "#ffcf57"),
          }))
          .sort((a: any, b: any) => a.score - b.score);
      }

      // Solo/Multi : mini-classement par joueurs
      return miniRanking.map((r) => ({
        id: r.id,
        name: r.name,
        score: r.score,
      }));
    },
    [miniRanking, isTeamsMode, teamsView, config.startScore]
  );

  // Stats joueur actif
  const activeStats = activePlayer
    ? liveStatsByPlayer[activePlayer.id]
    : undefined;

  const curDarts = activeStats?.dartsThrown ?? 0;
  const curM3D = activePlayer
    ? (avg3ByPlayer[activePlayer.id] ?? 0).toFixed(2)
    : "0.00";
  const bestVisit = activeStats?.bestVisit ?? 0;

  // --- nouveaux compteurs live (garde pour Stats globales, pas affichés) ---
  const missCount =
    activeStats?.miss ??
    activeStats?.missCount ??
    activeStats?.misses ??
    0;

  const bustCount =
    activeStats?.bust ??
    activeStats?.bustCount ??
    activeStats?.busts ??
    0;

  const dBullCount =
    activeStats?.dBull ??
    activeStats?.doubleBull ??
    activeStats?.dBullCount ??
    0;

  const missPct =
    curDarts > 0 ? ((missCount / curDarts) * 100).toFixed(0) : "0";
  const bustPct =
    curDarts > 0 ? ((bustCount / curDarts) * 100).toFixed(0) : "0";
  const dBullPct =
    curDarts > 0 ? ((dBullCount / curDarts) * 100).toFixed(0) : "0";

  // =====================================================
  // Mesure header & keypad (pour scroll zone joueurs)
  // =====================================================

  const headerWrapRef = React.useRef<HTMLDivElement | null>(null);
  const [headerH, setHeaderH] = React.useState(0);

  React.useEffect(() => {
    const el = headerWrapRef.current;
    if (!el) return;
    const measure = () =>
      setHeaderH(Math.ceil(el.getBoundingClientRect().height));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const keypadWrapRef = React.useRef<HTMLDivElement | null>(null);
  const [keypadH, setKeypadH] = React.useState(0);

  React.useEffect(() => {
    const el = keypadWrapRef.current;
    if (!el) return;
    const measure = () =>
      setKeypadH(Math.ceil(el.getBoundingClientRect().height));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);


  const [x01OnlineCameraStates, setX01OnlineCameraStates] = React.useState<Record<string, OnlineCameraPlayerState>>({});
  const x01OnlineCameraStatesRef = React.useRef<Record<string, OnlineCameraPlayerState>>({});
  React.useEffect(() => {
    x01OnlineCameraStatesRef.current = x01OnlineCameraStates;
  }, [x01OnlineCameraStates]);

  const [x01OnlineCameraSignals, setX01OnlineCameraSignals] = React.useState<OnlineCameraSignal[]>([]);
  const x01OnlineCameraSignalsRef = React.useRef<OnlineCameraSignal[]>([]);
  React.useEffect(() => {
    x01OnlineCameraSignalsRef.current = x01OnlineCameraSignals;
  }, [x01OnlineCameraSignals]);

  // Caméra ONLINE découplée du gameplay : ne jamais écrire les états caméra dans
  // online_matches.state_json. Les anciennes écritures caméra pouvaient écraser un
  // replay de score plus récent et laisser tous les keypads verrouillés sur le mauvais tour.
  const publishX01OnlineCameraStates = React.useCallback((nextStates: Record<string, OnlineCameraPlayerState>) => {
    x01OnlineCameraStatesRef.current = nextStates || {};
  }, []);

  const x01OnlineCameraPlayers = React.useMemo(() => {
    return (Array.isArray(players) ? players : []).map((p: any) => ({
      id: String(p?.id || p?.userId || p?.profileId || "player"),
      name: String(p?.name || p?.displayName || p?.nickname || "Joueur"),
      userId: String(p?.userId || p?.user_id || p?.ownerUserId || p?.owner_user_id || ""),
      profileId: String(p?.profileId || p?.profile_id || p?.id || ""),
    }));
  }, [players]);

  const x01OnlineCameraLocalPlayerId = React.useMemo(() => {
    const current = String(onlineCurrentUserId || onlineUserId || onlineLocalUserId || "").trim();
    if (!current) return String(activePlayerId || "local");
    const candidates = Array.isArray(players) ? players : [];
    const found = candidates.find((p: any) => {
      const ids = [
        p?.id,
        p?.userId,
        p?.user_id,
        p?.profileId,
        p?.profile_id,
        p?.ownerUserId,
        p?.owner_user_id,
      ]
        .map((v) => String(v || "").trim())
        .filter(Boolean);
      return ids.includes(current);
    });
    return String(found?.id || found?.profileId || found?.userId || current || activePlayerId || "local");
  }, [players, onlineCurrentUserId, onlineUserId, onlineLocalUserId, activePlayerId]);

  const handleX01OnlineCameraStateChange = React.useCallback((state: OnlineCameraPlayerState) => {
    const id = String(state?.playerId || onlineCurrentUserId || activePlayerId || "local");
    setX01OnlineCameraStates((prev) => {
      const next = { ...prev, [id]: { ...state, playerId: id } };
      x01OnlineCameraStatesRef.current = next;
      publishX01OnlineCameraStates(next);
      return next;
    });
  }, [onlineCurrentUserId, activePlayerId, publishX01OnlineCameraStates]);

  const handleX01OnlineCameraSignalSend = React.useCallback((signal: OnlineCameraSignal) => {
    if (!effectiveOnline || !signal?.id) return;
    // Local mirror only. Le transport réel passe par le WebSocket caméra dans OnlineCameraPanel.
    // Surtout : aucun updateMatchState ici, sinon les paquets ICE/SDP peuvent écraser le replay gameplay.
    setX01OnlineCameraSignals((prev) => {
      const cutoff = Date.now() - 60000;
      const byId = new Map<string, OnlineCameraSignal>();
      [...prev, signal].forEach((sig: any) => {
        if (!sig?.id) return;
        if (Number(sig.createdAt || 0) < cutoff) return;
        byId.set(String(sig.id), sig as OnlineCameraSignal);
      });
      const next = Array.from(byId.values())
        .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0))
        .slice(-240);
      x01OnlineCameraSignalsRef.current = next;
      return next;
    });
  }, [effectiveOnline]);

  // Caméra anti-triche : le navigateur qui peut saisir la volée du joueur actif
  // doit être identifié comme CE joueur actif pour répondre aux offres WebRTC.
  // Sinon on diffuse sous l'id utilisateur et les autres clients attendent l'id joueur actif.
  const x01OnlineCameraActivePlayerId = String(activePlayerId || onlineCurrentUserId || onlineLocalUserId || "local");
  // IMPORTANT : WebRTC doit parler avec les ids JOUEURS de la partie, pas avec les ids
  // de compte quand l'appareil n'est pas actif. Sinon les offres envoyées au joueur
  // "Barton" sont ignorées par le téléphone connecté avec son userId, et l'écran reste
  // bloqué sur CAMERA OFF. Chaque appareil garde donc son playerId local stable pendant
  // toute la partie ; le tour actif ne change que le flux affiché.
  const x01OnlineCameraSelfId = String(x01OnlineCameraLocalPlayerId || onlineCurrentUserId || onlineLocalUserId || activePlayerId || "local");
  const x01OnlineCameraActive = Boolean(
    effectiveOnline &&
      (x01OnlineCameraStates[x01OnlineCameraActivePlayerId]?.cameraEnabled ||
        (String(x01OnlineCameraSelfId) === String(x01OnlineCameraActivePlayerId) &&
          x01OnlineCameraStates[x01OnlineCameraSelfId]?.cameraEnabled))
  );
  const x01OnlineCameraPanel = effectiveOnline ? (
    <OnlineCameraPanel
      compact
      embedded
      selfId={x01OnlineCameraSelfId}
      activePlayerId={x01OnlineCameraActivePlayerId}
      players={x01OnlineCameraPlayers}
      cameraStates={x01OnlineCameraStates}
      cameraSignals={x01OnlineCameraSignals}
      roomId={effectiveLobbyCode || onlineLobbyCode || null}
      onCameraStateChange={handleX01OnlineCameraStateChange}
      onCameraSignalSend={handleX01OnlineCameraSignalSend}
    />
  ) : null;

  const onlineStandbyChat = effectiveOnline && effectiveLobbyCode ? (
    <div
      style={{
        height: "100%",
        minHeight: 220,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        borderRadius: 18,
        border: "1px solid rgba(255,207,87,.24)",
        background: "linear-gradient(180deg, rgba(20,22,28,.92), rgba(6,7,10,.92))",
        boxShadow: "0 18px 40px rgba(0,0,0,.55), inset 0 0 0 1px rgba(255,255,255,.04)",
        padding: 12,
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div>
          <div style={{ color: "#ffcf57", fontWeight: 950, fontSize: 15 }}>💬 Chat du salon</div>
          <div style={{ color: "rgba(255,255,255,.68)", fontWeight: 800, fontSize: 12 }}>
            Tour de {activePlayer?.name || "l’autre joueur"} — saisie verrouillée.
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOnlineChatOpen(true)}
          style={{ border: 0, borderRadius: 999, background: "rgba(255,207,87,.16)", color: "#ffcf57", padding: "8px 10px", fontWeight: 950 }}
        >
          Ouvrir
        </button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
        {onlineChatMessages.length ? onlineChatMessages.slice(-5).map((m) => (
          <div key={m.id} style={{ padding: "8px 10px", borderRadius: 14, background: m.system ? "rgba(255,207,87,.10)" : "rgba(255,255,255,.06)", border: m.system ? "1px solid rgba(255,207,87,.22)" : "1px solid rgba(255,255,255,.07)" }}>
            <div style={{ fontSize: 11, color: m.system ? "#8fe6aa" : "#ffcf57", fontWeight: 950 }}>{m.system ? "ONLINE" : m.name}</div>
            <div style={{ color: "#fff", fontWeight: 800, fontSize: 13 }}>{m.text}</div>
          </div>
        )) : (
          <div style={{ color: "rgba(255,255,255,.62)", fontWeight: 800, textAlign: "center", padding: 18 }}>Aucun message pour l’instant.</div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={onlineChatDraft}
          onChange={(e) => setOnlineChatDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") sendOnlineChat(); }}
          placeholder="Écrire pendant le tour adverse…"
          style={{ flex: 1, minWidth: 0, height: 42, borderRadius: 14, border: "1px solid rgba(255,255,255,.12)", background: "rgba(0,0,0,.35)", color: "#fff", padding: "0 12px", fontWeight: 800 }}
        />
        <button type="button" onClick={sendOnlineChat} style={{ height: 42, borderRadius: 14, border: 0, background: "linear-gradient(180deg,#ffd65c,#ffb51e)", color: "#111", padding: "0 14px", fontWeight: 950 }}>Envoyer</button>
      </div>
    </div>
  ) : null;

 
  const forceSaveFinishedMatchToHistory = React.useCallback(() => {
    const fallbackId =
      historyIdRef.current ||
      String((state as any)?.matchId || `x01v3-${Date.now()}-${Math.random().toString(16).slice(2)}`);

    // IMPORTANT : tous les boutons de fin de partie passent ici avant de naviguer.
    // Cela force l'upsert "finished" même si l'effet React de fin de match n'a pas
    // encore eu le temps de flusher l'historique. L'id est stable pour écraser
    // l'ancienne entrée in_progress au lieu de créer un doublon.
    historyIdRef.current = fallbackId;

    try {
      saveX01V3MatchToHistory({
        config: effectiveRuntimeConfig,
        state,
        scores,
        liveStatsByPlayer,
        historyId: fallbackId,
        x01Diagnostics: x01Diagnostics(),
        darts: Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [],
      });
      hasSavedMatchRef.current = true;
    } catch (err) {
      console.warn("[X01PlayV3] forceSaveFinishedMatchToHistory failed", err);
    }

    try {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(AUTOSAVE_KEY);
        window.localStorage.removeItem(AUTOSAVE_KEY + ":resume");
      }
    } catch {}

    return fallbackId;
  }, [effectiveRuntimeConfig, state, scores, liveStatsByPlayer, x01Diagnostics]);

  // =====================================================
  // Quitter / Rejouer / Résumé / Continuer
  // =====================================================

  function handleQuit() {
    stopAmbientCrowd();
    if (status === "match_end") {
      const savedId=forceSaveFinishedMatchToHistory();
      if (!effectiveOnline && onFinishExit) {
        onFinishExit(savedId || undefined,state);
        return;
      }
    }

    // ONLINE : retour salon sans détruire l'autosave/reprise. Un téléphone peut se mettre en veille ou quitter par erreur.
    if (effectiveOnline && effectiveLobbyCode) {
      setOnlineExitingToLobby(true);
      try {
        if (typeof window !== "undefined") {
          window.localStorage.setItem("dc_online_last_lobby_v1", effectiveLobbyCode);
          const terminalStatus = String(status || "").toLowerCase();
          if (terminalStatus === "match_end" || terminalStatus === "ended" || terminalStatus === "finished" || terminalStatus === "closed") {
            window.localStorage.removeItem("dc_online_active_match_v1");
            window.localStorage.removeItem(`dc_online_active_match_${effectiveLobbyCode}`);
          }
        }
      } catch {}
      const exitNow = () => {
        if (onExit) {
          onExit();
          return;
        }
        if (typeof window !== "undefined") {
          window.location.hash = `#/online?lobbyCode=${encodeURIComponent(effectiveLobbyCode)}`;
        }
      };
      // Laisse React masquer l'overlay avant le changement de route : évite le crash .filter
      // constaté à la sortie de match quand la config online est nettoyée pendant le teardown.
      if (typeof window !== "undefined") window.setTimeout(exitNow, 0);
      else exitNow();
      return;
    }

    // ✅ Hors online seulement : purge l'autosave pour éviter toute reprise fantôme.
    try {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(AUTOSAVE_KEY);
        window.localStorage.removeItem(AUTOSAVE_KEY + ":resume");
      }
    } catch {}
    try {
      const matchId = String(historyIdRef.current || (state as any)?.matchId || "").trim();
      if (localTimed && getCurrentEngineState().status !== "match_end") persistAutosave(true);
      else if (matchId) void clearX01CriticalCheckpoint(matchId);
    } catch {}

    if (onExit) {
      onExit();
      return;
    }
    if (typeof window !== "undefined") {
      window.history.back();
    }
  }

  // REJOUER même config : même config + mêmes joueurs, sans repasser par le configurateur.
  function handleReplaySameConfig() {
    if (status === "match_end") forceSaveFinishedMatchToHistory();

    if (onReplaySameConfig) {
      onReplaySameConfig();
      return;
    }

    // Fallback de sécurité : on garde la config dans sessionStorage puis on force un fresh token.
    // L'ancien reload simple perdait parfois x01ConfigV3 et renvoyait au mauvais écran.
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("dc_x01v3_replay_same_config", JSON.stringify(config));
      } catch {}
      window.location.hash = `#/x01_play_v3?fresh=${Date.now()}`;
    }
  }

  // NOUVELLE PARTIE (retour écran de config)
  function handleReplayNewConfigInternal() {
    if (status === "match_end") forceSaveFinishedMatchToHistory();

    if (onReplayNewConfig) {
      onReplayNewConfig();
      return;
    }
    // fallback : on quitte
    handleQuit();
  }

  // RÉSUMÉ : on construit un LegStats à partir du moteur V3 + liveStats
  function handleShowSummary(_matchId: string) {
    const savedMatchId = status === "match_end" ? forceSaveFinishedMatchToHistory() : (_matchId || (state as any).matchId || "");

    if (status === "match_end" && onShowSummary) {
      onShowSummary(savedMatchId,state);
      return;
    }

    try {
      const replayVisitsForSummary = buildReplayVisitsForX01History(
        replayDartsRef.current,
        players.map((p: any) => String(p.id)),
        config.startScore ?? 501,
        (config as any).outMode ?? (config as any).checkoutMode ?? "double", config, state
      );
      const summaryRaw: any = {
        ...((state as any)?.summary || {}),
        visitHistory: replayVisitsForSummary,
        visitsHistory: replayVisitsForSummary,
        __legStats: { visits: replayVisitsForSummary },
      };
      const legStats = buildLegStatsFromV3LiveForOverlay(
        config,
        state as any,
        liveStatsByPlayer as any,
        scores as any,
        summaryRaw
      );

      setSummaryLegStats(legStats);
      setSummaryOpen(true);
    } catch (err) {
      console.warn("[X01PlayV3] failed to build LegStats for summary", err);
      // fallback : si jamais ça casse, on garde l'ancien comportement
      if (onShowSummary) {
        onShowSummary(savedMatchId,state);
      }
    }
  }

  // CONTINUER (3+ joueurs) : on laisse le moteur passer à la suite
  function handleContinueMulti() {
    if (!clockGate()) return;
    if (isValidatingRef.current || isReplayingRef.current) return;
    try {
      const before = getX01DiagnosticState();
      const next = startNextLeg();
      if (!next) return;
      recordX01Diagnostic("NEXT_LEG", { before });
      persistAutosave(true);
    } catch (error) {
      recordX01Diagnostic("NEXT_LEG_REJECTED", {}, error);
      persistAutosave(true);
      setBustError("Impossible de passer à la manche suivante. Partie conservée.");
    }
  }

// =====================================================
// Sauvegarde du match dans l'Historique / Stats
// + 🔊 FIN DE MATCH : victoire + voix classement (respecte arcadeEnabled/voiceEnabled)
// =====================================================

React.useEffect(() => {
  if (status !== "match_end") return;
  if (hasSavedMatchRef.current) return;
  hasSavedMatchRef.current = true;

  // =====================================================
// 🔊 FIN DE MATCH : victoire + voix classement (langue + voiceId)
// =====================================================
try {
  // ✅ FIN DE MATCH : on préfère le classement final du moteur (summary.rankings)
  const summaryRankings = Array.isArray((state as any)?.summary?.rankings)
    ? ((state as any).summary.rankings as any[])
    : [];

  // 🔎 Classement "live" (leg en cours) : tri sur le reste à faire (score)
  // ✅ Utilisé pour le mini-classement header ET comme fallback voix IA
  const liveRankingNames: string[] = (liveRanking || miniRanking || [])
    .map((r: any) => r?.name)
    .filter(Boolean);

  const rankingNames: string[] = summaryRankings.length
    ? summaryRankings
        .map((r: any) => r?.name || r?.playerName || r?.displayName)
        .filter(Boolean)
    : liveRankingNames;

  const winnerId: string | null =
    (state as any)?.summary?.winnerId ||
    (state as any)?.lastWinnerId ||
    (state as any)?.lastWinningPlayerId ||
    null;

  const winnerFromPlayers: string | null = winnerId
    ? ((players as any[]) || []).find((p: any) => p?.id === winnerId)?.name || null
    : null;

  const winnerName: string =
    (state as any)?.summary?.winnerName ||
    winnerFromPlayers ||
    rankingNames[0] ||
    liveRankingNames[0] ||
    "Joueur";

  // ✅ Son "victory" UNIQUEMENT si "Sons Arcade" activés
  if (arcadeEnabled && state?.timerResult?.reason!=="timer_draw") {
    playArcadeMapped("victory", { rateLimitMs: 800, volume: 0.25 });
  }

  // ✅ Voix IA UNIQUEMENT si "Voix IA" activée
  if (voiceEnabled && state?.timerResult?.reason!=="timer_draw") {
    if (voiceId === "awena") {
      const awenaSettings = loadAwenaSettings();
      const isFr = String(lang || "fr").toLowerCase().startsWith("fr");
      const ranking = rankingNames.filter(Boolean).join(", ");
      const phrase = isFr
        ? `Bravo ${winnerName}, tu remportes la partie.${ranking ? ` Classement : ${ranking}.` : ""}`
        : `Congratulations ${winnerName}, you win the match.${ranking ? ` Ranking: ${ranking}.` : ""}`;
      void awenaVoice.speakNarration(phrase, awenaSettings, String(lang || "fr"));
    } else {
      void awenaVoice.stop();
      const opts = {
        voiceId: voiceId || undefined,
        lang: lang || "fr",
      };

      try {
        (announceEndGame as any)({ winnerName, rankingNames }, opts);
      } catch {
        try {
          announceEndGame({ winnerName, rankingNames } as any, { lang: opts.lang } as any);
        } catch {
          try {
            announceEndGame({ winnerName, rankingNames } as any);
          } catch {
            // ignore
          }
        }
      }
    }
  }
} catch (e) {
  console.warn("[X01PlayV3] end-game sfx/voice failed", e);
}

  // =====================================================
  // Sauvegarde Historique / Stats
  // =====================================================
  try {
    saveX01V3MatchToHistory({
      config: effectiveRuntimeConfig,
      state,
      scores,
      liveStatsByPlayer,
      historyId: historyIdRef.current,
      x01Diagnostics: x01Diagnostics(),
      darts: Array.isArray(replayDartsRef.current) ? replayDartsRef.current.slice() : [],
    });
  } catch (err) {
    console.warn("[X01PlayV3] saveX01V3MatchToHistory failed", err);
  }
}, [
  status,
  effectiveRuntimeConfig,
  state,
  scores,
  liveStatsByPlayer,
  miniRanking,
  arcadeEnabled,
  voiceEnabled,
  voiceId,
  lang, // ✅ AJOUT
]);

  // =====================================================
  // BOT : tour auto si joueur courant est un BOT
  // =====================================================

  React.useEffect(() => {
    logX01Bot("[X01PlayV3][BOT] effect run", {
      activePlayerId,
      activePlayerName: activePlayer?.name,
      isBotTurn,
      status,
      isReplaying: isReplayingRef.current,
    });

    // 0) Pendant la reprise depuis autosave, on NE JOUE PAS les bots
    if (isReplayingRef.current) {
      logX01Bot("[X01PlayV3][BOT] stop: replaying autosave");
      return;
    }

    // 🛡️ Pendant un UNDO global déclenché par ANNULER,
    // on ne lance PAS une nouvelle volée de BOT.
    if (botUndoGuardRef.current) {
      logX01Bot("[X01PlayV3][BOT] stop: undo in progress");
      return;
    }

    // 1) Si ce n'est pas un tour de BOT → on ne fait rien
    if (!isBotTurn || !activePlayer) {
      logX01Bot("[X01PlayV3][BOT] stop: not bot turn", {
        isBotTurn,
        hasActivePlayer: !!activePlayer,
      });
      return;
    }

    // 2) Si on est en fin de manche / set / match → on ne joue pas
    if (
      status === "leg_end" ||
      status === "set_end" ||
      status === "timer_bull" ||
      status === "match_end"
    ) {
      logX01Bot("[X01PlayV3][BOT] stop: end status", { status });
      return;
    }

    const pid = activePlayer.id;
    const scoreNow = scores[pid] ?? config.startScore;
    const level = ((activePlayer as any).botLevel as BotLevel) ?? "easy";

    logX01Bot("[X01PlayV3][BOT] scheduling bot visit", {
      pid,
      name: activePlayer.name,
      scoreNow,
      level,
    });

    const timeout = window.setTimeout(() => {
      logX01Bot("[X01PlayV3][BOT] timeout fired", {
        activePlayerId,
        status,
      });

      // on relit le joueur courant AU MOMENT DU TIR
      const currentActive = players.find(
        (p: any) => p.id === activePlayerId
      );
      const stillBot =
        !!currentActive && Boolean((currentActive as any).isBot);

      if (!stillBot) {
        logX01Bot(
          "[X01PlayV3][BOT] abort: no longer bot active",
          { currentActiveName: currentActive?.name }
        );
        return;
      }

      if (
        status === "leg_end" ||
        status === "set_end" ||
        status === "match_end"
      ) {
        logX01Bot(
          "[X01PlayV3][BOT] abort: status changed to end",
          { status }
        );
        return;
      }

      const visit = computeBotVisit(level, scoreNow, outMode, config);
      logX01Bot("[X01PlayV3][BOT] visit computed", visit);

      // UI : mémorise la volée du BOT
      setLastVisitsByPlayer((m) => ({
        ...m,
        [pid]: visit,
      }));

      // Transforme la volée en inputs V3
      const inputs: X01DartInputV3[] = visit.map((d) => {
        if (d.v <= 0) {
          // MISS
          return { segment: 0, multiplier: 1 };
        }
        return {
          segment: d.v === 25 ? 25 : d.v,
          multiplier: d.mult as 1 | 2 | 3,
        };
      });

      // Joue TOUTE la volée (3 darts) avec un seul commit React.
      const botLegMeta = currentReplayLegMeta();
      if (!clockGate()) return;
      const applied = throwVisit(inputs);

      // Autosave : on enregistre aussi les volées des bots
      const batchReplayTimestamp = Date.now();
      const trackedInputs = inputs.slice(0, applied.acceptedDarts).map((input) => enrichReplayDart(input, pid, { ...botLegMeta, source: "bot", ts: batchReplayTimestamp }));
      replayDartsRef.current = replayDartsRef.current.concat(trackedInputs as any);
      showCommittedAchievement(applied.state,trackedInputs,String(pid));
      debugReplayDarts("bot-visit", trackedInputs as any);
      persistAutosave();
    }, 650);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [
    isBotTurn,
    activePlayer,
    activePlayerId,
    status,
    scores,
    config.startScore,
    doubleOut,
    players,
    throwVisit,
    persistAutosave,
    currentReplayLegMeta,
  ]);

  // =====================================================
  // CHRONOS X01 — no synthetic darts, no automatic visit change.
  // =====================================================
  const warnedVisitRef=React.useRef<string|null>(null);
  const timerErrorRef=React.useRef(false);
  clockTickRef.current=()=>{
    if(!localTimed || resumeFailedRef.current || isReplayingRef.current || (resume && !hasReplayedRef.current))return;
    const fresh=getCurrentEngineState();
    if(fresh.status==="match_end"||fresh.status==="timer_bull")return;
    const clock=syncClock(), now=Date.now();
    if(!clock)return;
    const matchExpired=clock.matchDeadline!=null && now>=clock.matchDeadline && !fresh.timerEvent;
    if(matchExpired){
      // A manually accepted pre-deadline batch commits before judging the score.
      if(isValidatingRef.current||timerErrorRef.current)return;
      try{
        const before=getX01DiagnosticState();
        const next=expireMatchTimer(clock.matchDeadline!,replayDartsRef.current.length);
        recordX01Diagnostic(next.timerResult?.reason==="timer_draw"?"MATCH_TIMER_DRAW":next.timerResult?"MATCH_TIMER_WIN":"MATCH_TIMER_TIE",{before,timerEvent:next.timerEvent,timerResult:next.timerResult,observedAt:now,unvalidatedDraft:currentThrowFromEngineRef.current?undefined:currentThrow});
        persistAutosave(true);
        if((next.status==="match_end"||next.status==="timer_bull")){
          setCurrentThrow([]);
          setMultiplier(1);
          currentThrowFromEngineRef.current=false;
        }
      }catch(error){
        timerErrorRef.current=true;
        recordX01Diagnostic("MATCH_TIMER_REJECTED",{},error);
        persistAutosave(true);
        setBustError("Chrono : décision impossible. Match conservé, consulte le diagnostic.");
      }
    }
    const current=getCurrentEngineState();
    if(current.status==="playing" && clock.visitDeadline!=null && now>=clock.visitDeadline && warnedVisitRef.current!==clock.visitKey){
      warnedVisitRef.current=clock.visitKey;
      recordX01Diagnostic("VISIT_TIMER_WARNING",{player:current.activePlayer,visitKey:clock.visitKey,deadline:clock.visitDeadline});
      persistAutosave();
    }
  };
  clockGateRef.current=()=>{
    if(!localTimed)return true;
    if(resumeFailedRef.current||isReplayingRef.current)return false;
    const fresh=getCurrentEngineState();
    if(fresh.status==="match_end"||fresh.status==="timer_bull")return false;
    const clock=syncClock();
    if(clock?.matchDeadline!=null&&Date.now()>=clock.matchDeadline&&!fresh.timerEvent){
      clockTickRef.current();
      return !!getCurrentEngineState().timerEvent?.tied&&!getCurrentEngineState().timerEvent?.policy&&getCurrentEngineState().status!=="match_end";
    }
    return true;
  };
  React.useEffect(()=>{
    if(!localTimed || status==="match_end" || status==="timer_bull")return;
    syncClock();
    persistAutosave();
    const tick=()=>{clockTickRef.current();setClockNow((previous:number)=>Math.floor(previous/1000)===Math.floor(Date.now()/1000)?previous:Date.now());};
    tick();
    const interval=window.setInterval(tick,250);
    document.addEventListener("visibilitychange",tick);
    return()=>{window.clearInterval(interval);document.removeEventListener("visibilitychange",tick);};
  },[localTimed,status,syncClock,persistAutosave]);
  const clockBadge=localTimed&&status!=="match_end"?<X01ClockBadge clock={clockRef.current} now={clockNow}
    prolongation={!!state.timerEvent?.tied&&!state.timerEvent.policy&&status!=="match_end"} playing={status==="playing"}/>:null;

  // =====================================================
  // Rendu principal : UI du "beau" X01Play
  // =====================================================

// =====================================================
// Layout spécial : PAYSAGE TABLETTE
// - HEADER pleine largeur en haut
// - 2 blocs côte à côte en dessous (sans scroll global)
//   * Gauche : Player + Score + Liste joueurs (liste scrollable interne)
//   * Droite : Mode de saisie (Keypad / Cible / Voice) + boutons inchangés
// - OVERLAYS inclus DANS le return (sinon JSX cassé)
// =====================================================

// PARTIE RAPIDE paysage : aucune branche dédiée.
// On utilise volontairement le même GameplayLayout que X01 Arcade afin de
// conserver la règle horizontale commune : gauche fixe (score/joueurs), droite saisie.


  const quickLandscapeAccent = isTeamsMode && activeTeam ? activeTeam.color : themePrimary;
  const quickLandscapeAccentDark = isTeamsMode && activeTeam ? ((activeTeam as any).colorDark || themeSecondary) : themeSecondary;

  const quickLandscapePlayers = isTeamsMode && teamsView ? (
    <TeamsPlayersList
      cameraOpen={cameraOpen}
      setCameraOpen={setCameraOpen}
      teams={teamsView}
      activePlayerId={activePlayerId}
      profileById={profileById}
      liveStatsByPlayer={liveStatsByPlayer}
      start={config.startScore}
      scoresByPlayer={scores}
      useSets={useSetsUi}
      lastVisitsByPlayer={lastVisitsByPlayer}
      lastVisitIsBustByPlayer={lastVisitIsBustByPlayer}
      lastVisitBustCountByPlayer={lastVisitBustCountByPlayer}
      avg3ByPlayer={avg3ByPlayer}
      hideLastVisitDetails={configuredScoreInputMethod === "visit_score"}
    />
  ) : (
    <PlayersListOnly
      cameraOpen={cameraOpen}
      setCameraOpen={setCameraOpen}
      players={playersInTurnOrder}
      profileById={profileById}
      liveStatsByPlayer={liveStatsByPlayer}
      start={config.startScore}
      scoresByPlayer={scores}
      legsWon={(state as any).legsWon ?? {}}
      setsWon={(state as any).setsWon ?? {}}
      useSets={useSetsUi}
      lastVisitsByPlayer={lastVisitsByPlayer}
      lastVisitIsBustByPlayer={lastVisitIsBustByPlayer}
      lastVisitBustCountByPlayer={lastVisitBustCountByPlayer}
      avg3ByPlayer={avg3ByPlayer}
      hideLastVisitDetails={configuredScoreInputMethod === "visit_score"}
    />
  );

  // PRO: a non-blocking optional control inside the existing game tools.
  // Draft-only annotations are attached to the dart object; undo/validation
  // follows the same lifecycle as the corresponding scoring dart.
  const draftDoubleCandidates = supportsX01ProEntry(config.inMode, config.entryRulesVersion) && onlineCanScore && !isBotTurn && state.status === "playing" && !currentThrowFromEngineRef.current && !isValidatingRef.current
    ? getDraftDoubleCandidates(currentThrow, currentScore, outMode, config).filter(d => !d.success)
    : [];
  const gameTools = <>
    <X01GameTools accent={quickLandscapeAccent} open={floatingPanel} onOpen={setFloatingPanel} lang={lang} />
    {draftDoubleCandidates.length > 0 && <X01DraftDoubleTools key={`${state.matchId}:${state.currentSet}:${state.currentLeg}:${activePlayerId}`} accent={quickLandscapeAccent} lang={lang} candidates={draftDoubleCandidates} onIntent={(index, intent) => {
      if (isValidatingRef.current || currentThrowFromEngineRef.current || !onlineCanScore) return;
      if (effectiveOnline && String(getCurrentEngineState()?.activePlayer || "") !== String(activePlayerId)) return;
      setCurrentThrow(prev => {
        const candidate = getDraftDoubleCandidates(prev, currentScore, outMode, config).find(d => d.index === index && !d.success);
        if (!candidate) return prev;
        return prev.map((dart, i) => i === index ? {...dart, x01DoubleIntent: intent} : dart);
      });
    }} />}
  </>;

  const quickLandscapeInput = (
    <ScoreInputHub
      currentThrow={currentThrow}
              keypadSplitBull
              keypadLatchMultiplier
      multiplier={multiplier}
      onSimple={onlineCanScore ? handleSimple : (() => {})}
      onDouble={onlineCanScore ? handleDouble : (() => {})}
      onTriple={onlineCanScore ? handleTriple : (() => {})}
      onBackspace={onlineCanScore ? handleBackspace : (() => {})}
      onCancel={onlineCanScore ? handleCancel : (() => {})}
      onNumber={onlineCanScore ? handleNumber : (() => {})}
      onBull={onlineCanScore ? handleBull : (() => {})}
      onValidate={onlineCanScore ? requestValidateThrow : (() => {})}
      onDirectDart={onlineCanScore ? handleDirectDart : (() => {})}
      onSetVisitDarts={onlineCanScore ? handleSetVisitDarts : (() => {})}
      visitScoreRemaining={currentScore}
      onSubmitVisitScore={onlineCanScore ? handleSubmitVisitScore : (() => {})}
      onCorrectVisitScore={onlineCanScore ? handleCorrectVisitScore : (() => {})}
      visitScoreFeedback={visitScoreFeedback}
      preferredMethod={configuredScoreInputMethod}
      allowVisitScore={!entryGate}
      quickVisitSwitcher
      onMethodChange={setConfiguredScoreInputMethod}
      voiceControl={{
        enabled: !!(voiceScoreEnabled && scoringSource !== "external" && !isBotTurn && onlineCanScore && !isBustLocked && voiceMatchIsLive),
        supported: voiceScore.supported,
        phase: voiceScore.phase,
        activity: voiceScore.activity,
        expectedIndex: voiceScore.expectedIndex,
        awaitingConfirm: voiceScore.awaitingConfirm,
        lastHeard: voiceScore.lastHeard,
        dartsLabel: voiceScore.dartsLabel,
        dartsTotal: voiceScore.dartsTotal,
        permissionHint: voiceScore.permissionHint,
        onStart: () => voiceScore.beginTurn(),
        onStop: () => voiceScore.stop(),
        onReset: () => voiceScore.resetTurn(),
      }}
      hidePreview
      showPlaceholders={false}
      disabled={!onlineCanScore}
      hideSwitcher={false}
      hideTabs={false}
      switcherMode="inline"
      hideQuickVisitHint
      quickCameraAction={() => setCameraOpen(true)}
      quickCameraActive={cameraOpen}
      themePrimary={quickLandscapeAccent}
      themeSecondary={quickLandscapeAccentDark}
      fitToParent
      fitMinScale={0.54}
    />
  );

  // The same live scoreboard is used by Arcade and Quick Party, for
  // two individual players OR two teams (including four-player doubles).
  const matchBoard = projectX01MatchBoard({
    isTeamsMode,
    players: players.map(p => ({ id: p.id, name: p.name || "—", avatarUrl: profileById[p.id]?.avatarDataUrl })),
    teams: teamsView,
    scores,
    setsWon: state.setsWon,
    legsWon: state.legsWon,
    teamSetsWon: state.teamSetsWon,
    teamLegsWon: state.teamLegsWon,
    startScore: config.startScore,
    activePlayerId,
    playing: state.status === "playing",
  });
  const showDuelMatchBoard = matchBoard.rows.length === 2;
  const duelShowSets = matchFormatUnitForUi === "sets" && (setsTarget > 1 || legsTarget > 1);
  const duelFormatTarget = duelShowSets ? setsTarget : legsTarget;
  const duelFormatLabel = `${isFirstToUi ? "FT" : "BO"}${duelFormatTarget} ${duelShowSets ? "SETS" : "LEGS"}`;
  // Keep the original ticker in the main header. Group match metadata and
  // scoreboard in the same fixed slot so they stay together in every layout.
  const matchBoardElement = showDuelMatchBoard ? (
    <div className="x01-match-board-panel">
      <div className="x01-match-info-strip" aria-label="Match">
        <strong>{isTeamsMode ? "TEAMS" : "DUO"}</strong>
        <span className="x01-match-info-sep" aria-hidden="true">·</span>
        <span>{config.startScore} · {outMode === "double" ? "DO" : outMode === "master" ? "MO" : "SO"} · {duelFormatLabel}</span>
        <span className="x01-match-info-sep" aria-hidden="true">·</span>
        <span className={tieLabel ? "x01-match-info-tie" : "x01-match-info-progress"}>
          {tieLabel ? `${tieLabel} · ` : duelShowSets ? `SET ${state.currentSet ?? 1} · ` : ""}LEG {state.currentLeg ?? 1}
        </span>
      </div>
      <X01MatchScoreboard rows={matchBoard.rows} teams={isTeamsMode} activeRowId={matchBoard.activeRowId}
        activePlayerId={activePlayerId} showSets={duelShowSets} lang={lang} />
    </div>
  ) : undefined;

  // Partie rapide DUO / MULTI / ÉQUIPES : même carte joueur/équipe active que X01 Arcade.
  // La liste des participants ci-dessous porte les scores individuels ; aucune
  // mosaïque de scores imbriquée dans la carte de score principale.
  const quickUsesArcadeHeader = isQuickParty && (showDuelMatchBoard || isTeamsMode || players.length > 2);
  const quickArcadeActiveHeader = quickUsesArcadeHeader ? (
    isTeamsMode && activeTeam ? (
      <TeamHeaderBlock
        compactMatch={showDuelMatchBoard}
        teamColor={activeTeam.color}
        teamId={activeTeam.id}
        teamName={activeTeam.name}
        teamPlayers={activeTeam.players}
        teamLogoUrl={(activeTeam as any).avatarUrl || (activeTeam as any).logoDataUrl || null}
        activePlayerId={activePlayerId}
        teamScore={activeTeam.score}
        currentThrow={currentThrow}
        entryPreviewRemaining={entryGate ? getManualX01VisitPreview(currentThrow, currentScore, outMode, config).remaining : undefined}
        liveRanking={liveRanking}
        curDarts={curDarts}
        curM3D={curM3D}
        bestVisit={bestVisit}
        useSets={useSetsUi}
        teamLegsWon={(state as any).teamLegsWon ?? {}}
        teamSetsWon={(state as any).teamSetsWon ?? {}}
        checkoutText={checkoutText}
        showThrowCounter={showThrowCounter}
        configuredScoreInputMethod={configuredScoreInputMethod}
      />
    ) : (
      <HeaderBlock
        compactDuel={showDuelMatchBoard}
        currentPlayer={activePlayer}
        currentAvatar={activePlayer ? profileById[activePlayer.id]?.avatarDataUrl ?? null : null}
        currentRemaining={currentScore}
        currentThrow={currentThrow}
        entryPreviewRemaining={entryGate ? getManualX01VisitPreview(currentThrow, currentScore, outMode, config).remaining : undefined}
        doubleOut={doubleOut}
        liveRanking={liveRanking}
        curDarts={curDarts}
        curM3D={curM3D}
        bestVisit={bestVisit}
        legsWon={(state as any).legsWon ?? {}}
        setsWon={(state as any).setsWon ?? {}}
        useSets={useSetsUi}
        checkoutText={checkoutText}
        showThrowCounter={showThrowCounter}
        configuredScoreInputMethod={configuredScoreInputMethod}
      />
    )
  ) : null;

  if (resumeFailure) return (
    <div role="alert" style={{ padding: 20 }}>
      <strong>Reprise protégée : partie originale conservée.</strong>
      <p>Le journal ne permet pas de reconstruire cette partie sans risque.</p>
      <p>{resumeFailure}</p>
      <button onClick={() => onExit?.()}>Retour</button>
    </div>
  );

  return (
    <div
      className={`x01play-container theme-${theme.id}`}
      data-mss-native-play-layout={isQuickParty && isGameplayLandscape ? "1" : undefined}
      // 100dvh = évite l'effet "aplati" quand la barre navigateur mobile change la hauteur utile.
      style={{ overflow: "hidden", height: "100dvh", minHeight: 0 }}
    >
      {achievementFlash&&<X01AchievementOverlay key={achievementFlash.nonce} events={achievementFlash.events} playerName={achievementFlash.playerName}/>}
      {isQuickParty && isGameplayLandscape ? (
        <div className="x01ql-play" data-mss-native-play-layout="1" style={{ ["--x01ql-accent" as any]: quickLandscapeAccent }}>
          <style>{`
            .x01ql-play{position:relative!important;width:100%!important;height:100%!important;max-height:100%!important;min-height:0!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;gap:5px!important;padding:5px!important;background:linear-gradient(180deg,rgba(3,8,13,.92),rgba(2,5,9,.98));color:#fff;box-sizing:border-box;overscroll-behavior:none}
            .x01ql-play *{box-sizing:border-box}
            .x01ql-head{position:relative!important;flex:0 0 clamp(46px,10.5vh,66px)!important;width:100%!important;min-height:0;overflow:hidden;border-radius:14px;border:1px solid color-mix(in srgb,var(--x01ql-accent) 28%,rgba(255,255,255,.08));background:#070b11;display:flex;align-items:center;justify-content:center}
            .x01ql-head__bg{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center;display:block;opacity:.88;filter:saturate(.94) brightness(.78)}
            .x01ql-head:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(1,5,9,.78),rgba(1,5,9,.18) 28%,rgba(1,5,9,.12) 72%,rgba(1,5,9,.72));pointer-events:none}
            .x01ql-head__left,.x01ql-head__right,.x01ql-head__center{position:relative;z-index:2;display:flex;align-items:center}
            .x01ql-head__left{position:absolute;left:10px;top:50%;transform:translateY(-50%)}
            .x01ql-head__right{position:absolute;right:10px;top:50%;transform:translateY(-50%);gap:7px}
            .x01ql-head__center{justify-content:center;min-width:0;max-width:42%;height:100%}
            .x01ql-stage{position:relative!important;flex:1 1 auto!important;width:100%!important;height:auto!important;min-height:0!important;display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important;gap:6px!important;overflow:hidden!important;grid-column:auto!important;grid-row:auto!important}
            .x01ql-left{width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;display:grid!important;grid-template-rows:minmax(0,64%) minmax(0,36%)!important;gap:6px!important;overflow:hidden!important;grid-column:auto!important;grid-row:1!important}
            .x01ql-score{min-width:0;min-height:0;overflow:hidden;border-radius:16px;border:1px solid color-mix(in srgb,var(--x01ql-accent) 30%,rgba(255,255,255,.08));background:rgba(5,9,14,.88);padding:5px}
            .x01ql-score>div{height:100%;min-height:0;min-width:0}
            .x01ql-players{min-width:0;min-height:0;overflow:auto;border-radius:15px;border:1px solid rgba(255,255,255,.08);background:linear-gradient(180deg,rgba(13,17,24,.94),rgba(4,7,11,.98));padding:5px;scrollbar-width:thin}
            .x01ql-input{width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:100%!important;max-height:100%!important;overflow:hidden!important;grid-column:auto!important;grid-row:1!important;border-radius:16px;border:1px solid color-mix(in srgb,var(--x01ql-accent) 30%,rgba(255,255,255,.08));background:linear-gradient(180deg,rgba(13,17,24,.96),rgba(4,7,11,.99));padding:5px;display:flex}
            .x01ql-input>[data-mss-score-input-hub="1"]{height:100%;min-height:0;width:100%;overflow:hidden}
            @media (orientation:landscape) and (max-width:980px){
              .x01ql-play{gap:5px}
              .x01ql-head{flex-basis:clamp(56px,16vh,72px);border-radius:12px}
              .x01ql-stage{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:4px!important}
              .x01ql-left{grid-template-rows:minmax(0,65%) minmax(0,35%)!important;gap:4px!important}
              .x01ql-score,.x01ql-players,.x01ql-input{border-radius:13px;padding:4px}
              .x01ql-head__left{left:6px}.x01ql-head__right{right:6px;gap:4px}.x01ql-head__center{max-width:38%}
            }
          `}</style>

          <header className={showDuelMatchBoard ? "x01ql-head x01ql-ticker-match" : "x01ql-head"}>
            <img className="x01ql-head__bg" src={tickerX01} alt="" aria-hidden draggable={false} />
            <div className="x01ql-head__left">
              <BackDot onClick={handleQuit} size={34} color={quickLandscapeAccent} glow={`${quickLandscapeAccent}88`} />
            </div>
            <div className="x01ql-head__center">
              {!showDuelMatchBoard && useSetsUi ? (
                isTeamsMode && teamsView && (teamsView as any[]).length >= 2 ? (
                  (teamsView as any[]).length === 2 ? (
                    <DuelHeaderCompact
                      leftAvatarUrl={((teamsView as any[])[0]?.avatarUrl as string) ?? ""}
                      rightAvatarUrl={((teamsView as any[])[1]?.avatarUrl as string) ?? ""}
                      leftSets={(state as any).teamSetsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                      rightSets={(state as any).teamSetsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                      leftLegs={(state as any).teamLegsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                      rightLegs={(state as any).teamLegsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                    />
                  ) : (
                    <TeamsHeaderCompact teams={teamsView as any[]} teamLegsWon={(state as any).teamLegsWon ?? {}} teamSetsWon={(state as any).teamSetsWon ?? {}} />
                  )
                ) : isDuel ? (
                  <DuelHeaderCompact
                    leftAvatarUrl={profileById[players[0].id]?.avatarDataUrl ?? ""}
                    rightAvatarUrl={profileById[players[1].id]?.avatarDataUrl ?? ""}
                    leftSets={(state as any).setsWon?.[players[0].id] ?? 0}
                    rightSets={(state as any).setsWon?.[players[1].id] ?? 0}
                    leftLegs={(state as any).legsWon?.[players[0].id] ?? 0}
                    rightLegs={(state as any).legsWon?.[players[1].id] ?? 0}
                  />
                ) : null
              ) : null}
            </div>
            <div className="x01ql-head__right">
              {clockBadge}
              {!showDuelMatchBoard && useSetsUi ? (
                <SetLegChip tieLabel={tieLabel}
                  currentSet={(state as any).currentSet ?? 1}
                  currentLegInSet={(state as any).currentLeg ?? 1}
                  setsTarget={setsTarget}
                  legsTarget={legsTarget}
                  useSets={useSetsUi}
                  unit={matchFormatUnitForUi as any}
                  victoryMode={matchVictoryModeForUi as any}
                />
              ) : null}
              <button type="button" aria-label="Awena" title="Awena" onClick={() => awena?.openPanel?.()} style={{width:36,height:36,borderRadius:999,padding:2,border:"none",background:"conic-gradient(#3dff96,#33d8ff,#ff4cc8,#3dff96)",boxShadow:"0 0 14px rgba(51,216,255,.32)",cursor:"pointer"}}>
                <span style={{width:"100%",height:"100%",borderRadius:999,overflow:"hidden",display:"block",background:"#060815"}}><img src="/awena/awena-avatar.webp" alt="Awena" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} /></span>
              </button>
            </div>
          </header>

          <main className="x01ql-stage">
            <section className="x01ql-left">
              <div className={showDuelMatchBoard ? "x01ql-score x01ql-match-score" : "x01ql-score"}>
                {showDuelMatchBoard ? <>{matchBoardElement}<div className="x01ql-active-scroll">{quickArcadeActiveHeader}</div></> : quickUsesArcadeHeader ? quickArcadeActiveHeader : <QuickPartyScoreboard
                  players={players}
                  teams={teamsView}
                  scores={scores}
                  activePlayerId={activePlayerId}
                  state={state}
                  startScore={config.startScore}
                  liveStatsByPlayer={liveStatsByPlayer}
                  avg3ByPlayer={avg3ByPlayer}
                  lastVisitsByPlayer={lastVisitsByPlayer}
                  themePrimary={quickLandscapeAccent}
                  themeSecondary={quickLandscapeAccentDark}
                  lang={lang}
                  showSeriesScore={false}
                  seriesUnit={matchFormatUnitForUi}
                  compactLandscape
                />}
              </div>
              <div className="x01ql-players" style={{ display: "flex", flexDirection: "column", gap: 4, overflow: "hidden" }}>
                {gameTools}
                <div data-mss-players-tools="1" style={{ display: "grid", gap: 5, flex: "0 0 auto" }}>
                  <div style={{ display: "grid", placeItems: "center", minWidth: 0, borderRadius: 13, border: `1px solid ${quickLandscapeAccent}38`, color: quickLandscapeAccent, fontWeight: 950, letterSpacing: .6, fontSize: 12, background: `linear-gradient(90deg,#050810c9,#05081080,#050810c9),url(${tickerX01}) center/cover no-repeat` }}>{t("x01v3.players", "JOUEURS").toUpperCase()}</div>
                </div>
                <div style={{ flex: "1 1 auto", minHeight: 0, overflow: "auto" }}>{quickLandscapePlayers}</div>
              </div>
            </section>
            <section className="x01ql-input">{quickLandscapeInput}</section>
          </main>
        </div>
      ) : (
        <GameplayLayout
        modeId="x01"
        forceLayout={isGameplayLandscape ? "tablet" : "auto"}
        title=""
        onBack={handleQuit}
        showInfo={false}
        headerFullBleedImage={showDuelMatchBoard || showFullX01TickerHeader ? tickerX01 : undefined}
        headerFullBleedAlt={showDuelMatchBoard || showFullX01TickerHeader ? "X01" : ""}
        topRightExtra={(
          <div className="x01-play-header-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {!showDuelMatchBoard && isGameplayLandscape && useSetsUi && !showFullX01TickerHeader ? (
              <SetLegChip tieLabel={tieLabel}
                currentSet={(state as any).currentSet ?? 1}
                currentLegInSet={(state as any).currentLeg ?? 1}
                setsTarget={setsTarget}
                legsTarget={legsTarget}
                useSets={useSetsUi}
                unit={matchFormatUnitForUi as any}
                victoryMode={matchVictoryModeForUi as any}
              />
            ) : null}
            <button
              type="button"
              className="x01-play-awena-medallion"
              aria-label="Ouvrir Awena"
              title="Awena"
              onClick={() => awena?.openPanel?.()}
              style={{
                position: "relative",
                width: 48,
                height: 48,
                flex: "0 0 48px",
                borderRadius: "50%",
                padding: 3,
                border: "none",
                background: "conic-gradient(#3dff96, #33d8ff, #ff4cc8, #3dff96)",
                boxShadow: "0 0 16px rgba(51,216,255,.34), 0 8px 22px rgba(0,0,0,.42)",
                cursor: "pointer",
              }}
            >
              <span style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", display: "block", background: "#060815" }}>
                <img src="/awena/awena-avatar.webp" alt="Awena" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </span>
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  right: -2,
                  bottom: -2,
                  width: 19,
                  height: 19,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  background: "#11172a",
                  border: "1px solid rgba(255,255,255,.18)",
                  color: "#fff",
                  fontSize: 10,
                  boxShadow: "0 4px 10px rgba(0,0,0,.45)",
                }}
              >
                🎙
              </span>
            </button>
          </div>
        )}
        headerCenter={showDuelMatchBoard ? null : isGameplayLandscape && !showFullX01TickerHeader && useSetsUi ? (
          <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", minWidth: 0 }}>
            {isTeamsMode && teamsView && (teamsView as any[]).length >= 2 ? (
              (teamsView as any[]).length === 2 ? (
                <DuelHeaderCompact
                  leftAvatarUrl={((teamsView as any[])[0]?.avatarUrl as string) ?? ""}
                  rightAvatarUrl={((teamsView as any[])[1]?.avatarUrl as string) ?? ""}
                  leftSets={(state as any).teamSetsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                  rightSets={(state as any).teamSetsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                  leftLegs={(state as any).teamLegsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                  rightLegs={(state as any).teamLegsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                />
              ) : (
                <TeamsHeaderCompact
                  teams={teamsView as any[]}
                  teamLegsWon={(state as any).teamLegsWon ?? {}}
                  teamSetsWon={(state as any).teamSetsWon ?? {}}
                />
              )
            ) : isDuel ? (
              <DuelHeaderCompact
                leftAvatarUrl={profileById[players[0].id]?.avatarDataUrl ?? ""}
                rightAvatarUrl={profileById[players[1].id]?.avatarDataUrl ?? ""}
                leftSets={(state as any).setsWon?.[players[0].id] ?? 0}
                rightSets={(state as any).setsWon?.[players[1].id] ?? 0}
                leftLegs={(state as any).legsWon?.[players[0].id] ?? 0}
                rightLegs={(state as any).legsWon?.[players[1].id] ?? 0}
              />
            ) : null}
          </div>
        ) : !isGameplayLandscape && !showFullX01TickerHeader ? (
          <div ref={headerWrapRef} style={{ width: "100%" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                width: "100%",
                gap: 10,
              }}
            >
              <div style={{ flex: 1, display: "flex", justifyContent: "center", minWidth: 0 }}>
                {useSetsUi && isTeamsMode && teamsView && (teamsView as any[]).length >= 2 ? (
                  (teamsView as any[]).length === 2 ? (
                    <DuelHeaderCompact
                      leftAvatarUrl={((teamsView as any[])[0]?.avatarUrl as string) ?? ""}
                      rightAvatarUrl={((teamsView as any[])[1]?.avatarUrl as string) ?? ""}
                      leftSets={(state as any).teamSetsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                      rightSets={(state as any).teamSetsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                      leftLegs={(state as any).teamLegsWon?.[((teamsView as any[])[0]?.id as any)] ?? 0}
                      rightLegs={(state as any).teamLegsWon?.[((teamsView as any[])[1]?.id as any)] ?? 0}
                    />
                  ) : (
                    <TeamsHeaderCompact
                      teams={teamsView as any[]}
                      teamLegsWon={(state as any).teamLegsWon ?? {}}
                      teamSetsWon={(state as any).teamSetsWon ?? {}}
                    />
                  )
                ) : (
                  isDuel &&
                  useSetsUi && (
                    <DuelHeaderCompact
                      leftAvatarUrl={profileById[players[0].id]?.avatarDataUrl ?? ""}
                      rightAvatarUrl={profileById[players[1].id]?.avatarDataUrl ?? ""}
                      leftSets={(state as any).setsWon?.[players[0].id] ?? 0}
                      rightSets={(state as any).setsWon?.[players[1].id] ?? 0}
                      leftLegs={(state as any).legsWon?.[players[0].id] ?? 0}
                      rightLegs={(state as any).legsWon?.[players[1].id] ?? 0}
                    />
                  )
                )}
              </div>

              {useSetsUi ? (
                <SetLegChip tieLabel={tieLabel}
                  currentSet={(state as any).currentSet ?? 1}
                  currentLegInSet={(state as any).currentLeg ?? 1}
                  setsTarget={setsTarget}
                  legsTarget={legsTarget}
                  useSets={useSetsUi}
                  unit={matchFormatUnitForUi as any}
                  victoryMode={matchVictoryModeForUi as any}
                />
              ) : null}
            </div>
          </div>
        ) : null}
        matchScoreboard={matchBoardElement}
        activeProfileHeader={
          <div style={{ maxWidth: CONTENT_MAX, margin: "0 auto" }}>
            {clockBadge&&<div style={{display:"flex",justifyContent:"center",marginBottom:3}}>{clockBadge}</div>}
            {quickUsesArcadeHeader ? (
              quickArcadeActiveHeader
            ) : isQuickParty && !isGameplayLandscape ? (
              <QuickPartyScoreboard
                players={players}
                teams={teamsView}
                scores={scores}
                activePlayerId={activePlayerId}
                state={state}
                startScore={config.startScore}
                liveStatsByPlayer={liveStatsByPlayer}
                avg3ByPlayer={avg3ByPlayer}
                lastVisitsByPlayer={lastVisitsByPlayer}
                themePrimary={isTeamsMode && activeTeam ? activeTeam.color : themePrimary}
                themeSecondary={isTeamsMode && activeTeam ? ((activeTeam as any).colorDark || themeSecondary) : themeSecondary}
                lang={lang}
                showSeriesScore={false}
                seriesUnit={matchFormatUnitForUi}
              />
            ) : isTeamsMode && activeTeam ? (
              <TeamHeaderBlock
                compactMatch={showDuelMatchBoard}
                teamColor={activeTeam.color}
                teamId={activeTeam.id}
                teamName={activeTeam.name}
                teamPlayers={activeTeam.players}
                teamLogoUrl={(activeTeam as any).avatarUrl || (activeTeam as any).logoDataUrl || null}
                activePlayerId={activePlayerId}
                teamScore={activeTeam.score}
                currentThrow={currentThrow}
                entryPreviewRemaining={entryGate ? getManualX01VisitPreview(currentThrow, currentScore, outMode, config).remaining : undefined}
                liveRanking={liveRanking}
                curDarts={curDarts}
                curM3D={curM3D}
                bestVisit={bestVisit}
                useSets={useSetsUi}
                teamLegsWon={(state as any).teamLegsWon ?? {}}
                teamSetsWon={(state as any).teamSetsWon ?? {}}
                checkoutText={checkoutText}
                countryFlagSrc={activePlayerCountryFlagSrc}
                onChatClick={effectiveOnline ? () => setOnlineChatOpen(true) : undefined}
                unreadChatCount={onlineChatUnread}
              showThrowCounter={showThrowCounter}
              configuredScoreInputMethod={configuredScoreInputMethod}
            />
            ) : (
              <HeaderBlock
                compactDuel={showDuelMatchBoard && !x01OnlineCameraActive}
                currentPlayer={activePlayer}
                currentAvatar={
                  activePlayer
                    ? profileById[activePlayer.id]?.avatarDataUrl ?? null
                    : null
                }
                currentRemaining={currentScore}
                currentThrow={currentThrow}
                entryPreviewRemaining={entryGate ? getManualX01VisitPreview(currentThrow, currentScore, outMode, config).remaining : undefined}
                doubleOut={doubleOut}
                liveRanking={liveRanking}
                curDarts={curDarts}
                curM3D={curM3D}
                bestVisit={bestVisit}
                legsWon={(state as any).legsWon ?? {}}
                setsWon={(state as any).setsWon ?? {}}
                useSets={useSetsUi}
                checkoutText={checkoutText}
                onChatClick={effectiveOnline ? () => setOnlineChatOpen(true) : undefined}
                unreadChatCount={onlineChatUnread}
                countryFlagSrc={activePlayerCountryFlagSrc}
                dartSetThumbSrc={activePlayerDartSetThumb}
                dartSetBgColor={activePlayerDartSetBg}
                dartSetIsBrand={activePlayerDartSetIsBrand}
                onlineCameraPanel={x01OnlineCameraPanel}
                onlineCameraActive={x01OnlineCameraActive}
                voiceScoreEnabled={voiceScoreEnabled}
                configuredScoreInputMethod={configuredScoreInputMethod}
                voiceScore={voiceScore}
                showThrowCounter={showThrowCounter}
            />
            )}
          </div>
        }
        playersRowLeading={gameTools}
        playersRowLabel="JOUEURS"
        playersPanelMode={isGameplayLandscape ? "sidebar-auto" : "modal"}
        // ⚠️ Identité visuelle : le ticker X01 doit rester en fond du bandeau JOUEURS.
        playersBannerImage={tickerX01}
        playersPanelTitle={<span style={{ color: themePrimary, textShadow: `0 0 10px ${themePrimary}AA, 0 0 22px ${themePrimary}77`, letterSpacing: 0.4, fontWeight: 950 }}>Joueurs</span>}
        playersRowRight={
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 999,
              border: `2px solid ${themePrimary}`,
              color: themePrimary,
              background: "rgba(0,0,0,0.25)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 900,
              boxShadow: `0 0 14px ${themePrimary}55`,
            }}
          >
            {Array.isArray(players) ? players.length : 0}
          </span>
        }
        playersPanel={
          <div style={{ padding: "6px 4px" }}>
            {isTeamsMode && teamsView ? (
              <TeamsPlayersList
                cameraOpen={cameraOpen}
                setCameraOpen={setCameraOpen}
                teams={teamsView}
                activePlayerId={activePlayerId}
                profileById={profileById}
                liveStatsByPlayer={liveStatsByPlayer}
                start={config.startScore}
                scoresByPlayer={scores}
                useSets={useSetsUi}
                lastVisitsByPlayer={lastVisitsByPlayer}
                lastVisitIsBustByPlayer={lastVisitIsBustByPlayer}
                lastVisitBustCountByPlayer={lastVisitBustCountByPlayer}
                avg3ByPlayer={avg3ByPlayer}
                hideLastVisitDetails={configuredScoreInputMethod === "visit_score"}
              />
            ) : (
              <PlayersListOnly
                cameraOpen={cameraOpen}
                setCameraOpen={setCameraOpen}
                players={playersInTurnOrder}
                profileById={profileById}
                liveStatsByPlayer={liveStatsByPlayer}
                start={config.startScore}
                scoresByPlayer={scores}
                legsWon={(state as any).legsWon ?? {}}
                setsWon={(state as any).setsWon ?? {}}
                useSets={useSetsUi}
                lastVisitsByPlayer={lastVisitsByPlayer}
                lastVisitIsBustByPlayer={lastVisitIsBustByPlayer}
                lastVisitBustCountByPlayer={lastVisitBustCountByPlayer}
                avg3ByPlayer={avg3ByPlayer}
                hideLastVisitDetails={configuredScoreInputMethod === "visit_score"}
              />
            )}
          </div>
        }
        volleyInputDisplay={null}
        inputModes={
          <div
            ref={keypadWrapRef}
            style={{ width: "100%", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", paddingBottom: "calc(14px + env(safe-area-inset-bottom))" }}
          >
            {onlineTurnLocked ? (onlineStandbyChat || null) : isBotTurn ? (
          <div
            style={{
              padding: 14,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background:
                "linear-gradient(180deg, rgba(10,10,12,.9), rgba(6,6,8,.95))",
              textAlign: "center",
              fontSize: 13,
              color: "#e3e6ff",
              boxShadow: "0 10px 24px rgba(0,0,0,.5)",
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            🤖 {activePlayer?.name ?? t("x01v3.bot.name", "BOT")}{" "}
            {t("x01v3.bot.playing", "joue son tour...")}
          </div>
         ) : scoringSource === "external" ? (
          <div
            style={{
              padding: 14,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background:
                "linear-gradient(180deg, rgba(10,10,12,.9), rgba(6,6,8,.95))",
              textAlign: "center",
              fontSize: 13,
              color: "#e3e6ff",
              boxShadow: "0 10px 24px rgba(0,0,0,.5)",
            }}
          >
            🎥 {t("x01v3.external.title", "Comptage externe en cours…")}
            <div style={{ fontSize: 11.5, opacity: 0.75, marginTop: 6 }}>
              {t(
                "x01v3.external.hint",
                "Les fléchettes sont injectées automatiquement depuis l'appareil configuré."
              )}
            </div>
            <div style={{ marginTop: 8, padding: "7px 9px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.045)", fontSize: 11.5, fontWeight: 850, color: externalDeviceState.status === "error" ? "#ffb4b4" : externalDeviceState.status === "connected" ? "#a7ffd1" : "#dfe2ff" }}>
              {externalDeviceState.label}
            </div>
            {canUseBluetoothExternal && (
              <div style={{ marginTop: 10, display: "flex", justifyContent: "center" }}>
                <button type="button" onClick={connectExternalBluetooth} style={{ height: 40, borderRadius: 14, padding: "0 14px", border: `1px solid rgba(255,255,255,0.14)`, background: `linear-gradient(180deg, rgba(255,255,255,0.10), rgba(0,0,0,0.35))`, color: "#fff", fontWeight: 900, cursor: "pointer", boxShadow: `0 10px 24px rgba(0,0,0,.5)` }}>
                  Connecter Bluetooth
                </button>
              </div>
            )}
            {canUseCameraAssisted && (
              <div style={{ marginTop: 10, display: "flex", justifyContent: "center" }}>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  style={{
                    height: 40,
                    borderRadius: 14,
                    padding: "0 14px",
                    border: `1px solid rgba(255,255,255,0.14)`,
                    background: `linear-gradient(180deg, rgba(255,255,255,0.10), rgba(0,0,0,0.35))`,
                    color: "#fff",
                    fontWeight: 900,
                    cursor: "pointer",
                    boxShadow: `0 10px 24px rgba(0,0,0,.5)`,
                  }}
                >
                  {t("x01v3.camera.open", "Ouvrir Caméra") }
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              border: isBustLocked ? "1px solid rgba(255,80,80,.65)" : "1px solid transparent",
              background: isBustLocked ? "rgba(120,0,0,.10)" : "transparent",
              borderRadius: 14,
              padding: 6,
              boxShadow: isBustLocked ? "0 0 0 1px rgba(255,80,80,.25), 0 10px 24px rgba(0,0,0,.45)" : undefined,
              filter: isBustLocked ? "grayscale(.25) saturate(.9)" : undefined,
              opacity: isBustLocked ? 0.92 : 1,
            }}
          >
            {isBustLocked ? (
              <div
                style={{
                  marginBottom: 6,
                  textAlign: "center",
                  fontWeight: 900,
                  letterSpacing: 0.6,
                  color: "#ff6b6b",
                  textShadow: "0 0 14px rgba(255,90,90,.35)",
                }}
              >
                BUST — {configuredScoreInputMethod === "visit_score" ? "Valide ou corrige le score" : t("x01v3.bust.lock", "Valide ou annule la volée")}
              </div>
            ) : null}

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            {onlineTurnLocked ? (onlineStandbyChat || null) : (
            <ScoreInputHub
              currentThrow={currentThrow}
              keypadSplitBull
              keypadLatchMultiplier
              multiplier={multiplier}
              onSimple={onlineCanScore ? handleSimple : (() => {})}
              onDouble={onlineCanScore ? handleDouble : (() => {})}
              onTriple={onlineCanScore ? handleTriple : (() => {})}
              onBackspace={onlineCanScore ? handleBackspace : (() => {})}
              onCancel={onlineCanScore ? handleCancel : (() => {})}
              onNumber={onlineCanScore ? handleNumber : (() => {})}
              onBull={onlineCanScore ? handleBull : (() => {})}
              onValidate={onlineCanScore ? requestValidateThrow : (() => {})}
              onDirectDart={onlineCanScore ? handleDirectDart : (() => {})}
              onSetVisitDarts={onlineCanScore ? handleSetVisitDarts : (() => {})}
              visitScoreRemaining={currentScore}
              onSubmitVisitScore={onlineCanScore ? handleSubmitVisitScore : (() => {})}
              onCorrectVisitScore={onlineCanScore ? handleCorrectVisitScore : (() => {})}
              visitScoreFeedback={visitScoreFeedback}
              preferredMethod={configuredScoreInputMethod}
              allowVisitScore={!entryGate && (isQuickParty || configuredScoreInputMethod === "visit_score")}
              quickVisitSwitcher={isQuickParty}
              onMethodChange={isQuickParty ? setConfiguredScoreInputMethod : undefined}
              voiceControl={{
                enabled: !!(voiceScoreEnabled && scoringSource !== "external" && !isBotTurn && onlineCanScore && !isBustLocked && voiceMatchIsLive),
                supported: voiceScore.supported,
                phase: voiceScore.phase,
                activity: voiceScore.activity,
                expectedIndex: voiceScore.expectedIndex,
                awaitingConfirm: voiceScore.awaitingConfirm,
                lastHeard: voiceScore.lastHeard,
                dartsLabel: voiceScore.dartsLabel,
                dartsTotal: voiceScore.dartsTotal,
                permissionHint: voiceScore.permissionHint,
                onStart: () => voiceScore.beginTurn(),
                onStop: () => voiceScore.stop(),
                onReset: () => voiceScore.resetTurn(),
              }}
              hidePreview
              showPlaceholders={false}
              disabled={!onlineCanScore}
              // PARTIE RAPIDE : deux choix seulement, VOLÉE / FLÉCHETTES.
              hideSwitcher={!isQuickParty}
              hideTabs={!isQuickParty}
              switcherMode={isQuickParty ? "inline" : "hidden"}
              hideQuickVisitHint={isQuickParty}
              quickCameraAction={isQuickParty ? (() => setCameraOpen(true)) : null}
              quickCameraActive={isQuickParty && cameraOpen}
              themePrimary={isQuickParty && isTeamsMode && activeTeam ? activeTeam.color : themePrimary}
              themeSecondary={isQuickParty && isTeamsMode && activeTeam ? ((activeTeam as any).colorDark || themeSecondary) : themeSecondary}
              fitToParent
            />
            )}
          </div>
          </div>
        )}
          </div>
        }
      />
      )}

      {isQuickParty ? (
        <CameraAssistedOverlay
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onDart={(d) => {
            try {
              if (typeof window === "undefined") return;
              window.dispatchEvent(
                new CustomEvent("dc:x01v3:dart", {
                  detail: {
                    segment: d.segment,
                    multiplier: d.multiplier === 0 ? 1 : d.multiplier,
                    source: "camera-assisted",
                  },
                })
              );
            } catch (e) {
              console.warn("[X01PlayV3] quick camera dispatch failed", e);
            }
          }}
        />
      ) : null}

      {pendingOnlineVisitConfirm ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1600,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            background: "rgba(0,0,0,.62)",
            backdropFilter: "blur(8px)",
          }}
        >
          <div
            style={{
              width: "min(440px, 100%)",
              borderRadius: 22,
              border: "1px solid rgba(255,207,87,.34)",
              background: "linear-gradient(180deg, rgba(25,27,34,.98), rgba(7,8,12,.98))",
              boxShadow: "0 24px 70px rgba(0,0,0,.72), 0 0 28px rgba(255,207,87,.14)",
              padding: 16,
              color: "#fff",
            }}
          >
            <div style={{ color: "#ffcf57", fontWeight: 950, fontSize: 18, marginBottom: 6 }}>
              {pendingOnlineVisitConfirm.title || (pendingOnlineVisitConfirm.isVisitScoreMode ? "Confirmer le score" : "Confirmer la volée")}
            </div>
            <div style={{ opacity: .78, fontWeight: 800, fontSize: 13, marginBottom: 14 }}>
              {pendingOnlineVisitConfirm.playerName} — {pendingOnlineVisitConfirm.helper || "vérifie avant de valider."}
            </div>
            <div style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.06)", padding: 12, marginBottom: 12 }}>
              <div style={{ fontWeight: 950, fontSize: 22 }}>{pendingOnlineVisitConfirm.dartsLabel || (pendingOnlineVisitConfirm.isVisitScoreMode ? "Score" : "Volée")}</div>
              <div style={{ marginTop: 6, fontWeight: 900, color: pendingOnlineVisitConfirm.bust ? "#ff7474" : "#8ff0a4" }}>
                {pendingOnlineVisitConfirm.bust
                  ? `BUST — reste ${pendingOnlineVisitConfirm.scoreBefore}`
                  : `${pendingOnlineVisitConfirm.visitScore} points — reste ${Math.max(0, pendingOnlineVisitConfirm.remaining)}`}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button
                type="button"
                onClick={() => setPendingOnlineVisitConfirm(null)}
                style={{ height: 48, borderRadius: 16, border: "1px solid rgba(255,255,255,.16)", background: "rgba(255,255,255,.08)", color: "#fff", fontWeight: 950 }}
              >
                {pendingOnlineVisitConfirm.missingDarts ? "Compléter" : "Modifier"}
              </button>
              <button
                type="button"
                onClick={confirmOnlineVisit}
                style={{ height: 48, borderRadius: 16, border: 0, background: "linear-gradient(180deg,#ffd65c,#ffb51e)", color: "#111", fontWeight: 950, boxShadow: "0 0 22px rgba(255,190,40,.28)" }}
              >
                {pendingOnlineVisitConfirm.missingDarts ? "Compter MISS" : pendingOnlineVisitConfirm.isFinish ? "Valider la fin" : "Valider"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {effectiveOnline && effectiveLobbyCode ? (
        <>
          {onlineChatToast && !onlineChatOpen ? (
            <div
              style={{
                position: "fixed",
                left: 18,
                right: 18,
                bottom: "calc(118px + env(safe-area-inset-bottom))",
                zIndex: 1200,
                maxWidth: 520,
                margin: "0 auto",
                borderRadius: 16,
                border: "1px solid rgba(255,207,87,.35)",
                background: "rgba(10,12,16,.92)",
                color: "#fff",
                padding: "10px 12px",
                boxShadow: "0 16px 34px rgba(0,0,0,.55), 0 0 18px rgba(255,207,87,.16)",
                pointerEvents: "none",
              }}
            >
              <div style={{ color: onlineChatToast.system ? "#8fe6aa" : "#ffcf57", fontWeight: 950, fontSize: 12 }}>{onlineChatToast.system ? "ONLINE" : onlineChatToast.name}</div>
              <div style={{ fontWeight: 800, fontSize: 13 }}>{onlineChatToast.text}</div>
            </div>
          ) : null}

          {onlineChatOpen ? (
            <div
              style={{
                position: "fixed",
                inset: "auto 12px calc(84px + env(safe-area-inset-bottom)) 12px",
                zIndex: 1300,
                maxWidth: 540,
                margin: "0 auto",
                borderRadius: 20,
                border: "1px solid rgba(255,207,87,.35)",
                background: "linear-gradient(180deg, rgba(20,22,28,.96), rgba(6,7,10,.96))",
                boxShadow: "0 22px 50px rgba(0,0,0,.70), 0 0 26px rgba(255,207,87,.18)",
                overflow: "hidden",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
                <div style={{ color: "#ffcf57", fontWeight: 950 }}>💬 Chat du salon {effectiveLobbyCode}</div>
                <button type="button" onClick={() => setOnlineChatOpen(false)} style={{ border: 0, borderRadius: 999, background: "rgba(255,255,255,.10)", color: "#fff", width: 32, height: 32, fontWeight: 950 }}>×</button>
              </div>
              <div style={{ maxHeight: 210, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                {onlineChatMessages.length ? onlineChatMessages.map((m) => (
                  <div key={m.id} style={{ padding: "8px 10px", borderRadius: 14, background: m.system ? "rgba(255,207,87,.10)" : "rgba(255,255,255,.06)", border: m.system ? "1px solid rgba(255,207,87,.22)" : "1px solid rgba(255,255,255,.07)" }}>
                    <div style={{ fontSize: 11, color: m.system ? "#8fe6aa" : "#ffcf57", fontWeight: 950 }}>{m.system ? "ONLINE" : m.name}</div>
                    <div style={{ color: "#fff", fontWeight: 800, fontSize: 13 }}>{m.text}</div>
                  </div>
                )) : (
                  <div style={{ color: "rgba(255,255,255,.66)", fontWeight: 800, textAlign: "center", padding: 16 }}>Aucun message pour l’instant.</div>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, padding: 12, borderTop: "1px solid rgba(255,255,255,.08)" }}>
                <input
                  value={onlineChatDraft}
                  onChange={(e) => setOnlineChatDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") sendOnlineChat(); }}
                  placeholder="Écrire un message…"
                  style={{ flex: 1, minWidth: 0, height: 42, borderRadius: 14, border: "1px solid rgba(255,255,255,.12)", background: "rgba(0,0,0,.35)", color: "#fff", padding: "0 12px", fontWeight: 800 }}
                />
                <button type="button" onClick={sendOnlineChat} style={{ height: 42, borderRadius: 14, border: 0, background: "linear-gradient(180deg,#ffd65c,#ffb51e)", color: "#111", padding: "0 14px", fontWeight: 950 }}>Envoyer</button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {status==="timer_bull" && <ChoiceStartOrderModal
        key={state.matchId+":timer-bull"} title="BULL-OFF · CHRONO TERMINÉ"
        tickerHints={["x01"]} winnerOnly cancelLabel="REPRENDRE PLUS TARD"
        confirmLabel="VALIDER LE VAINQUEUR"
        helper="Un lancer par joueur (ou représentant d’équipe) encore à égalité selon la règle du chrono. Le plus proche du centre gagne. Si la distance est identique, relancez entre les ex æquo avant de choisir le vainqueur. Les scores et statistiques X01 restent figés."
        participants={timerBullCandidates(effectiveRuntimeConfig,state).map(side=>({
          id:side.id,name:side.name,teamId:config.gameMode==="teams"?side.id:undefined,
          avatar:config.gameMode==="teams"?undefined:resolveAvatar(config.players.find(p=>p.id===side.id))||undefined
        }))}
        teams={config.teams||[]}
        onCancel={handleQuit}
        onConfirm={ids=>{try{
          const next=confirmTimerBull(ids[0]);
          recordX01Diagnostic("MATCH_TIMER_BULL_WIN",{timerEvent:next.timerEvent,timerResult:next.timerResult});
          persistAutosave(true);
        }catch(error){recordX01Diagnostic("MATCH_TIMER_BULL_REJECTED",{},error);}}}
      />}
      {/* OVERLAY FIN DE MANCHE / SET / MATCH (V3) */}
      <X01LegOverlayV3
        open={
          status === "leg_end" ||
          status === "set_end" ||
          status === "match_end"
        }
        status={status==="timer_bull"?"playing":status}
        config={config}
        state={state}
        liveStatsByPlayer={liveStatsByPlayer}
        replayDarts={replayDartsRef.current}
        replayConfig={effectiveRuntimeConfig}
        replayAvatars={profileById}
        parseReplayDart={parseReplayDartParts}
        onNextLeg={handleContinueMulti}
        onExitMatch={handleQuit}
        onReplaySameConfig={handleReplaySameConfig}
        onReplayNewConfig={handleReplayNewConfigInternal}
        onShowSummary={handleShowSummary}
        onShowStats={() => setFloatingPanel("stats")}
        onContinueMulti={players.length >= 3 ? handleContinueMulti : undefined}
      />

      {floatingPanel && <X01FloatingStats key={`${state.matchId}:${floatingPanel}`} panel={floatingPanel} liveRanking={liveRanking} config={effectiveRuntimeConfig} state={state} raw={replayDartsRef.current} parse={parseReplayDartParts} accent={quickLandscapeAccent} lang={lang} onDoubleIntent={supportsX01ProEntry(config.inMode, config.entryRulesVersion) && !effectiveOnline && state.status !== "match_end" ? (rawIndex, intent) => {
        const replay = replayDartsRef.current;
        const dart = replay[rawIndex];
        if (!dart || !Number.isInteger(rawIndex) || rawIndex < 0 || isSyntheticX01Dart(dart) || (dart as any).source === "visit_score" || (dart as any).scoreInputMode === "visit_score") return;
        const next = {...dart, x01DoubleIntent: intent};
        replayDartsRef.current = replay.map((d,i)=>i===rawIndex?next:d);
        persistAutosave();
        refreshFloatingStats();
      } : undefined} onClose={() => setFloatingPanel(null)} />}

      {/* OVERLAY RÉSUMÉ — gros tableau + graphs */}
      <EndOfLegOverlay
        open={summaryOpen && !!summaryLegStats}
        result={summaryLegStats}
        playersById={summaryPlayersById}
        teams={isTeamsMode ? (teamsView as any) : null}
        visitHistory={buildReplayVisitsForX01History(replayDartsRef.current, (Array.isArray(players) ? players : []).map((p: any) => String(p.id)), config.startScore ?? 501, (config as any).outMode ?? (config as any).checkoutMode ?? "double", config, state)}
        onClose={() => setSummaryOpen(false)}
        onReplay={handleReplaySameConfig}
      />
    </div>
  );
}

// =============================================================
// Sous-composants UI (repris du beau X01Play, adaptés V3)
// =============================================================

function HeaderBlock(props: HeaderBlockProps) {
  const {
    compactDuel = false,
    currentPlayer,
    currentAvatar,
    currentRemaining,
    currentThrow,
    doubleOut, // pas encore utilisé
    liveRanking,
    curDarts,
    curM3D,
    bestVisit,
    useSets,
    legsWon,
    setsWon,
    checkoutText,
    onChatClick,
    unreadChatCount = 0,
    countryFlagSrc,
    dartSetThumbSrc,
    dartSetBgColor,
    dartSetIsBrand = false,
    showThrowCounter = false,
    onlineCameraPanel = null,
    onlineCameraActive = false,
    voiceScoreEnabled = false,
    configuredScoreInputMethod = "buttons",
    voiceScore = null,
  } = props;

  const isVisitScoreMode = configuredScoreInputMethod === "visit_score";
  const avatarFallback = makeAvatarPlaceholderDataUrl(currentPlayer?.name, currentPlayer?.id);
  const displayAvatar = currentAvatar || avatarFallback;

  const legsWonThisSet =
    (currentPlayer && legsWon[currentPlayer.id]) ?? 0;
  const setsWonTotal =
    (currentPlayer && setsWon[currentPlayer.id]) ?? 0;

  const currentThrowUi = visibleDartsForUi(currentThrow);
  const remainingAfterAll = props.entryPreviewRemaining ?? Math.max(
    currentRemaining -
      currentThrow.reduce(
        (s: number, d: UIDart) => s + dartValue(d),
        0
      ),
    0
  );

  // =====================================================
  // SOLO avatar en fond — sur toute la carte (fade à gauche)
  // même concept que le logo TEAM en mode TEAMS
  // =====================================================
  const bgAvatarUrl = displayAvatar;

  return (
    <div
      style={{
        background:
          "radial-gradient(120% 140% at 0% 0%, rgba(255,195,26,.10), transparent 55%), linear-gradient(180deg, rgba(15,15,18,.9), rgba(10,10,12,.8))",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 18,
        padding: 7,
        boxShadow: "0 8px 26px rgba(0,0,0,.35)",
        position: "relative",
        overflow: "hidden",
      }}
    >
            {/* Dégradé gauche -> droite pour fondre le logo dans le fond (≈ 3/4 de la carte) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg, rgba(10,10,12,.98) 0%, rgba(10,10,12,.92) 28%, rgba(10,10,12,.62) 52%, rgba(10,10,12,.22) 68%, rgba(10,10,12,0) 80%)",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />
      {bgAvatarUrl && (
        <img
        src={bgAvatarUrl}
              onError={(event) => { const img = event.currentTarget; if (img.src !== avatarFallback) img.src = avatarFallback; }}
              aria-hidden
              style={{
                position: "absolute",
                top: "45%",
                left: "75%",
                transform: "translate(-50%, -50%)",
                height: "220%",
                width: "auto",
                WebkitMaskImage:
                  "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.2) 25%, rgba(0,0,0,0.85) 52%, rgba(0,0,0,1) 69%, rgba(0,0,0,1) 100%)",
                maskImage:
                  "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.2) 25%, rgba(0,0,0,0.85) 52%, rgba(0,0,0,1) 69%, rgba(0,0,0,1) 100%)",
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskSize: "100% 100%",
                maskSize: "100% 100%",
                opacity: 0.22,
                filter: "saturate(1.35) contrast(1.18) brightness(1.08) drop-shadow(-10px 0 26px rgba(0,0,0,.55))",
                pointerEvents: "none",
                userSelect: "none",
                zIndex: 0,
          }}
        />
      )}


      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          top: 10,
          bottom: 10,
          width: 1,
          transform: "translateX(-0.5px)",
          background: "linear-gradient(180deg, transparent, rgba(255,255,255,.18) 24%, rgba(255,195,26,.26) 50%, rgba(255,255,255,.18) 76%, transparent)",
          pointerEvents: "none",
          zIndex: 2,
        }}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
          gap: 8,
          alignItems: "center",
          position: "relative",
          zIndex: 3,
          maxWidth: "100%",
          minWidth: 0,
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {/* AVATAR + STATS */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 5,
            width: "100%",
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: compactDuel ? "min(clamp(38px, 8dvh, 76px), 64%)" : "min(96px, 72%)",
              aspectRatio: "1 / 1",
              borderRadius: "50%",
              overflow: "visible",
              background:
                "linear-gradient(180deg,#1b1b1f,#111114)",
              boxShadow: "0 6px 22px rgba(0,0,0,.35)",
              position: "relative",
            }}
          >
            <img
              src={displayAvatar}
              alt={currentPlayer?.name || "Joueur"}
              onError={(event) => { const img = event.currentTarget; if (img.src !== avatarFallback) img.src = avatarFallback; }}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: "50%",
              }}
            />
            {dartSetThumbSrc ? (
              <span
                aria-label={dartSetIsBrand ? "Marque de fléchettes du bot professionnel" : "Set de fléchettes du joueur"}
                style={{
                  position: "absolute",
                  left: -8,
                  bottom: -3,
                  width: dartSetIsBrand ? 44 : 34,
                  height: dartSetIsBrand ? 30 : 34,
                  borderRadius: dartSetIsBrand ? 9 : 999,
                  border: "2px solid rgba(255,207,87,.88)",
                  background: dartSetIsBrand ? "linear-gradient(180deg, rgba(9,16,28,.98), rgba(2,7,15,.98))" : dartSetMedallionBackground(dartSetBgColor),
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: dartSetIsBrand ? "4px 5px" : 0,
                  boxSizing: "border-box",
                  boxShadow: "0 0 16px rgba(255,207,87,.38), 0 10px 20px rgba(0,0,0,.45)",
                  overflow: "hidden",
                  zIndex: 6,
                }}
              >
                <img src={dartSetThumbSrc} alt="" style={{ width: "100%", height: "100%", objectFit: dartSetIsBrand ? "contain" : "cover" }} />
              </span>
            ) : null}
            {onChatClick ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onChatClick(); }}
                aria-label="Chat online"
                style={{
                  position: "absolute",
                  left: -8,
                  bottom: dartSetThumbSrc ? 34 : -3,
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  border: "2px solid rgba(255,207,87,.95)",
                  background: "linear-gradient(180deg,#15171d,#050608)",
                  color: "#ffcf57",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  fontWeight: 900,
                  boxShadow: "0 0 18px rgba(255,207,87,.45), 0 10px 20px rgba(0,0,0,.45)",
                  cursor: "pointer",
                  zIndex: 5,
                }}
              >
                💬
                {unreadChatCount > 0 ? (
                  <span
                    style={{
                      position: "absolute",
                      right: -7,
                      top: -7,
                      minWidth: 18,
                      height: 18,
                      padding: "0 4px",
                      borderRadius: 999,
                      background: "#ff4055",
                      color: "#fff",
                      fontSize: 10,
                      lineHeight: "18px",
                      boxShadow: "0 0 12px rgba(255,64,85,.7)",
                    }}
                  >
                    {unreadChatCount > 9 ? "9+" : unreadChatCount}
                  </span>
                ) : null}
              </button>
            ) : null}
            {countryFlagSrc ? (
              <span
                aria-label="Pays du joueur"
                style={{
                  position: "absolute",
                  right: -8,
                  bottom: -3,
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  border: "2px solid rgba(255,255,255,.82)",
                  background: "rgba(0,0,0,.65)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 0 16px rgba(255,255,255,.18), 0 10px 20px rgba(0,0,0,.45)",
                  overflow: "hidden",
                  zIndex: 5,
                }}
              >
                <img src={countryFlagSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </span>
            ) : null}
          </div>
          <div
            style={{
              fontWeight: 900,
              fontSize: "clamp(12px, 4.2vw, 17px)",
              color: "#ffcf57",
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {currentPlayer?.name ?? "—"}
          </div>
          {!onlineCameraActive ? (
          <div
            style={{
              fontSize: "clamp(9px, 3vw, 11.5px)",
              color: "#d9dbe3",
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {liveRanking?.length ? (
              <>
                Leader : <b>{liveRanking[0]?.name}</b>
              </>
            ) : null}
          </div>
          ) : null}

          {/* Mini card : stats classiques OFF / score + volée ON */}
          <div
            style={{
              ...miniCard,
              width: "100%",
              maxWidth: 176,
              boxSizing: "border-box",
              minHeight: onlineCameraActive ? 92 : undefined,
              height: "auto",
              padding: onlineCameraActive ? 8 : 7,
            }}
          >
            {onlineCameraActive ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "center" }}>
                <div
                  style={{
                    color: "#ffcf57",
                    fontWeight: 950,
                    fontSize: 30,
                    lineHeight: 1,
                    textShadow: "0 4px 16px rgba(255,195,26,.24)",
                  }}
                >
                  {remainingAfterAll}
                </div>
                {!isVisitScoreMode ? (
                <div style={{ display: "flex", gap: 4, justifyContent: "center", width: "100%" }}>
                  {[0, 1, 2].map((i) => {
                    const d = currentThrowUi[i];
                    const wouldBust =
                      currentRemaining -
                        currentThrowUi.slice(0, i + 1).reduce((s: number, x: UIDart) => s + dartValue(x), 0) <
                      0;
                    const st = chipStyle(d, wouldBust);
                    const voiceBlink =
                      isVoiceHitPromptActiveForUi(voiceScoreEnabled, configuredScoreInputMethod, voiceScore) &&
                      i === getVoiceExpectedHitIndexForUi(voiceScore, currentThrowUi.length) &&
                      !d;
                    return (
                      <span
                        key={i}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minWidth: 34,
                          height: 25,
                          padding: "0 7px",
                          borderRadius: 9,
                          border: voiceBlink ? "1px solid rgba(255,255,255,.96)" : (st.border as string),
                          background: voiceBlink ? "rgba(255,255,255,.20)" : (st.background as string),
                          color: voiceBlink ? "#fff" : (st.color as string),
                          fontWeight: 900,
                          fontSize: 12,
                          boxShadow: voiceBlink ? "0 0 22px rgba(255,255,255,.58)" : undefined,
                          animation: voiceBlink ? "dcVoiceBlink .85s ease-in-out infinite" : undefined,
                        }}
                      >
                        <MssHitLabel dart={d} />
                      </span>
                    );
                  })}
                </div>
                ) : null}

              </div>
            ) : (
              <div style={miniText}>
                <div>
                  {isVisitScoreMode ? "Meilleur score" : "Meilleure volée"} : <b>{bestVisit}</b>
                </div>
                <div>
                  AVG3D : <b>{curM3D}</b>
                </div>
                <div>
                  Darts jouées : <b>{curDarts}</b>
                </div>
                {!isVisitScoreMode && showThrowCounter && currentThrowUi.length > 0 ? (
                  <div>
                    Volée : <b>{currentThrowUi.length}/3</b>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* SCORE + PASTILLES + RANKING */}
        <div
          style={{
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: 5,
            position: "relative",
            maxWidth: "100%",
            minWidth: 0,
            overflow: "hidden",
            boxSizing: "border-box",
            height: onlineCameraActive ? 218 : undefined,
            justifyContent: onlineCameraActive ? "stretch" : undefined,
          }}
        >
          {/* BG ancré AU SCORE (centre = centre du 501) */}
          

          {onlineCameraPanel ? (
            <div
              style={{
                width: "min(250px, 100%)",
                alignSelf: "center",
                position: "relative",
                zIndex: 4,
                marginBottom: onlineCameraActive ? 2 : -2,
                flex: onlineCameraActive ? "1 1 auto" : undefined,
                minHeight: onlineCameraActive ? 0 : undefined,
              }}
            >
              {onlineCameraPanel}
            </div>
          ) : null}

          {/* SCORE CENTRAL */}
          {!onlineCameraActive ? (
          <div
            style={{
              fontSize: compactDuel ? "clamp(32px, 7dvh, 56px)" : "clamp(40px, 15.5vw, 64px)",
              fontWeight: 900,
              position: "relative",
              zIndex: 2,
              color: "#ffcf57",
              textShadow: "0 4px 18px rgba(255,195,26,.25)",
              lineHeight: 1.02,
            }}
          >
            {remainingAfterAll}
          </div>
          ) : null}

          {/* Pastilles live */}
          {!onlineCameraActive && !isVisitScoreMode ? (
          <div
            style={{
              display: "flex",
              gap: 5,
              justifyContent: "center",
              position: "relative",
              zIndex: 2,
            }}
          >
            {[0, 1, 2].map((i) => {
              const d = currentThrowUi[i];

              const wouldBust =
                currentRemaining -
                  currentThrowUi
                    .slice(0, i + 1)
                    .reduce(
                      (s: number, x: UIDart) => s + dartValue(x),
                      0
                    ) <
                0;

              const st = chipStyle(d, wouldBust);
              const voiceBlink =
                isVoiceHitPromptActiveForUi(voiceScoreEnabled, configuredScoreInputMethod, voiceScore) &&
                i === getVoiceExpectedHitIndexForUi(voiceScore, currentThrowUi.length) &&
                !d;

              return (
                <span
                  key={i}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "1 1 0",
                    minWidth: 0,
                    maxWidth: d?.v === 25 && d?.mult !== 2 ? 74 : 54,
                    height: 28,
                    padding: "0 4px",
                    borderRadius: 10,
                    border: voiceBlink ? "1px solid rgba(255,255,255,.96)" : (st.border as string),
                    background: voiceBlink ? "rgba(255,255,255,.20)" : (st.background as string),
                    color: voiceBlink ? "#fff" : (st.color as string),
                    fontWeight: 800,
                    fontSize: d?.v === 25 && d?.mult !== 2 ? 10 : "clamp(10px, 3.2vw, 13px)",
                    overflow: "hidden",
                    boxShadow: voiceBlink ? "0 0 22px rgba(255,255,255,.58)" : undefined,
                    animation: voiceBlink ? "dcVoiceBlink .85s ease-in-out infinite" : undefined,
                  }}
                >
                  <MssHitLabel dart={d} />
                </span>
              );
            })}
          </div>
          ) : null}

          {/* Checkout suggestion (moteur V3) */}
          {!onlineCameraActive && checkoutText ? (
            <div
              style={{
                marginTop: 3,
                display: "flex",
                justifyContent: "center",
                maxWidth: "100%",
                minWidth: 0,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  padding: 5,
                  borderRadius: 12,
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  overflow: "hidden",
                  boxSizing: "border-box",
                  border: "1px solid rgba(255,255,255,.08)",
                  background:
                    "radial-gradient(120% 120% at 50% 0%, rgba(255,195,26,.10), rgba(30,30,34,.95))",
                  gap: 6,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span
                  style={{
                    padding: "3px 8px",
                    borderRadius: 8,
                    border: "1px solid rgba(255,187,51,.4)",
                    background: "rgba(255,187,51,.12)",
                    color: "#ffc63a",
                    fontWeight: 900,
                    whiteSpace: "normal",
                    overflowWrap: "anywhere",
                    lineHeight: 1.15,
                    fontSize: "clamp(10px, 3.1vw, 13px)",
                  }}
                >
                  {checkoutText}
                </span>
              </div>
            </div>
          ) : null}

          {/* The fixed DUO scoreboard already shows both committed scores.
              Full ranking remains available from the existing game tools. */}
          {!compactDuel ? <div
            style={{
              ...miniCard,
              alignSelf: "center",
              width: "100%",
              maxWidth: 310,
              boxSizing: "border-box",
              height: onlineCameraActive ? 72 : "auto",
              padding: 6,
              flex: onlineCameraActive ? "0 0 72px" : undefined,
              position: "relative",
              zIndex: 2,
            }}
          >
            <div
              style={{
                maxHeight: 3 * 26,
                overflow: liveRanking.length > 3 ? "auto" : "visible",
              }}
            >
              {liveRanking.map((r, i) => (
                <div key={r.id} style={miniRankRow}>
                  <div style={{ ...miniRankName, color: (r as any).color || miniRankName.color }}>
                    {i + 1}. {r.name}
                  </div>
                  <div
                    style={
                      r.score === 0
                        ? miniRankScoreFini
                        : miniRankScore
                    }
                  >
                    {r.score === 0 ? "FINI" : r.score}
                  </div>
                </div>
              ))}
            </div>
          </div> : null}
        </div>
      </div>
    </div>
  );
}


function TeamHeaderBlock(props: {
  compactMatch?: boolean;
  teamColor?: string;
  teamId: string;
  teamName: string;
  teamPlayers: Array<{ id: string; name: string; avatar: string | null; dartSetThumb?: string | null; dartSetBgColor?: string | null; dartSetIsBrand?: boolean; countryFlagSrc?: string | null; isActive: boolean }>;
  teamLogoUrl?: string | null;
  activePlayerId: string;
  teamScore: number;
  entryPreviewRemaining?: number;
  currentThrow: UIDart[];
  liveRanking: { id: string; name: string; score: number }[];
  curDarts: number;
  curM3D: string;
  bestVisit: number;
  useSets: boolean;
  teamLegsWon: Record<string, number>;
  teamSetsWon: Record<string, number>;
  checkoutText: string | null;
  onChatClick?: () => void;
  unreadChatCount?: number;
  countryFlagSrc?: string | null;
  showThrowCounter?: boolean;
  configuredScoreInputMethod?: string;
}) {
  const compactMatch = props.compactMatch === true;
  const isVisitScoreMode = props.configuredScoreInputMethod === "visit_score";

  // =====================================================
  // Team logo (fond) — derrière le score (TEAMS only)
  // =====================================================
  const guessTeamSkin = (
    name: string,
    id: string,
    colorHex?: string
  ): "pink" | "gold" | "blue" | "green" => {
    const n = String(name || "").toLowerCase();
    const i = String(id || "").toLowerCase();
    const c = String(colorHex || "").toLowerCase();

    const has = (k: string) => n.includes(k) || i.includes(k);

    if (has("pink") || has("rose") || c.includes("ff4f") || c.includes("ff2") || c.includes("d8")) return "pink";
    if (has("gold") || has("or") || has("yellow") || c.includes("ffb") || c.includes("ffc") || c.includes("d3")) return "gold";
    if (has("blue") || has("bleu") || c.includes("18a0") || c.includes("00f") || c.includes("2d") || c.includes("4f")) return "blue";
    if (has("green") || has("vert") || c.includes("00e") || c.includes("0e") || c.includes("76") || c.includes("2ecc")) return "green";
    return "gold";
  };
  const {
    teamColor,
    teamId,
    teamName,
    teamPlayers,
    teamLogoUrl: explicitTeamLogoUrl,
    activePlayerId,
    teamScore,
    currentThrow,
    liveRanking,
    curDarts,
    curM3D,
    bestVisit,
    useSets,
    teamLegsWon,
    teamSetsWon,
    checkoutText,
    onChatClick,
    unreadChatCount = 0,
    countryFlagSrc,
    showThrowCounter = false,
  } = props;

  const color = teamColor || "#ffcf57";

  const teamLogoUrl = React.useMemo(() => {
    if (explicitTeamLogoUrl) return explicitTeamLogoUrl;
    const skin = guessTeamSkin(teamName, teamId, teamColor);
    return getTeamAvatarUrl(skin as any);
  }, [explicitTeamLogoUrl, teamName, teamId, teamColor]);

  const active = teamPlayers.find((p) => p.id === activePlayerId) || teamPlayers[0];

  const legsWonThisSet = teamLegsWon?.[teamId] ?? 0;
  const setsWonTotal = teamSetsWon?.[teamId] ?? 0;

  const currentThrowUi = visibleDartsForUi(currentThrow);
  const remainingAfterAll = props.entryPreviewRemaining ?? Math.max(
    (teamScore ?? 0) -
      currentThrow.reduce((s: number, d: UIDart) => s + dartValue(d), 0),
    0
  );

  return (
    <div
      style={{
        background:
          "radial-gradient(120% 140% at 0% 0%, rgba(255,195,26,.10), transparent 55%), linear-gradient(180deg, rgba(15,15,18,.9), rgba(10,10,12,.8))",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 18,
        padding: 7,
        boxShadow: "0 8px 26px rgba(0,0,0,.35)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* BG TEAM sur toute la carte (meme rendu que SOLO) */}
      {!!teamLogoUrl && (
        <img
          src={teamLogoUrl}
          aria-hidden
          style={{
            position: "absolute",
            top: "44%",
            left: "72%",
            transform: "translate(-50%, -50%)",
            height: "150%",
            width: "auto",
            opacity: 0.14,
            filter: "saturate(1.20) contrast(1.10) brightness(1.06) drop-shadow(-8px 0 22px rgba(0,0,0,.55))",
            WebkitMaskImage:
              "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.2) 18%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,1) 62%, rgba(0,0,0,1) 100%)",
            maskImage:
              "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.2) 18%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,1) 62%, rgba(0,0,0,1) 100%)",
            WebkitMaskRepeat: "no-repeat",
            maskRepeat: "no-repeat",
            WebkitMaskSize: "100% 100%",
            maskSize: "100% 100%",
            pointerEvents: "none",
            userSelect: "none",
            zIndex: 0,
          }}
        />
            

      )}

            {/* Dégradé côté gauche (fondre le logo sur ~3/4) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg, rgba(10,10,12,.98) 0%, rgba(10,10,12,.92) 28%, rgba(10,10,12,.55) 54%, rgba(10,10,12,0) 78%)",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />

      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          top: 10,
          bottom: 10,
          width: 1,
          transform: "translateX(-0.5px)",
          background: "linear-gradient(180deg, transparent, rgba(255,255,255,.18) 24%, rgba(255,195,26,.26) 50%, rgba(255,255,255,.18) 76%, transparent)",
          pointerEvents: "none",
          zIndex: 2,
        }}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
          gap: 8,
          alignItems: "center",
          position: "relative",
          zIndex: 3,
          maxWidth: "100%",
          minWidth: 0,
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {/* TEAM MEDALLIONS + STATS */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 5,
            width: "100%",
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          {/* Medaillons superposés */}
          <div style={{ position: "relative", width: "min(112px, 100%)", height: compactMatch ? 65 : 96, maxWidth: "100%" }}>
            {teamPlayers.slice(0, 4).map((p, i) => {
              const isActive = p.id === activePlayerId;
              const dense = teamPlayers.length >= 3;
              const size = compactMatch ? (isActive ? 56 : 49) : dense ? (isActive ? 74 : 66) : (isActive ? 86 : 76);
              const left = dense ? 2 + i * 10 : 8 + i * 14;
              const top = isActive ? 4 : 10;
              const z = isActive ? 50 : 10 + i;

              return (
                <div
                  key={p.id}
                  style={{
                    position: "absolute",
                    left,
                    top,
                    width: size,
                    height: size,
                    borderRadius: "50%",
                    overflow: "visible",
                    background: "linear-gradient(180deg,#1b1b1f,#111114)",
                    boxShadow: isActive
                      ? "0 0 0 2px rgba(255,195,26,.45), 0 10px 26px rgba(255,195,26,.18)"
                      : "0 6px 18px rgba(0,0,0,.35)",
                    transform: isActive ? "scale(1.00)" : "scale(.98)",
                    zIndex: z,
                    border: "1px solid rgba(255,255,255,.10)",
                  }}
                >
                  <img
                    src={p.avatar || makeAvatarPlaceholderDataUrl(p.name, p.id)}
                    alt={p.name || "Joueur"}
                    onError={(event) => { event.currentTarget.src = makeAvatarPlaceholderDataUrl(p.name, p.id); }}
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%", overflow: "hidden" }}
                  />
                  {isActive && p.dartSetThumb ? (
                    <span
                      aria-label={(p as any).dartSetIsBrand ? "Marque de fléchettes du bot professionnel" : "Set de fléchettes du joueur"}
                      style={{
                        position: "absolute",
                        left: -7,
                        bottom: -4,
                        width: (p as any).dartSetIsBrand ? 40 : 28,
                        height: (p as any).dartSetIsBrand ? 27 : 28,
                        borderRadius: (p as any).dartSetIsBrand ? 8 : 999,
                        border: "2px solid rgba(255,207,87,.88)",
                        background: (p as any).dartSetIsBrand ? "linear-gradient(180deg, rgba(9,16,28,.98), rgba(2,7,15,.98))" : dartSetMedallionBackground((p as any).dartSetBgColor),
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: (p as any).dartSetIsBrand ? "4px" : 0,
                        boxSizing: "border-box",
                        overflow: "hidden",
                        boxShadow: "0 0 14px rgba(255,207,87,.45), 0 8px 16px rgba(0,0,0,.45)",
                        zIndex: 80,
                      }}
                    >
                      <img src={p.dartSetThumb} alt="" style={{ width: "100%", height: "100%", objectFit: (p as any).dartSetIsBrand ? "contain" : "cover" }} />
                    </span>
                  ) : null}
                  {isActive && ((p as any).countryFlagSrc || countryFlagSrc) ? (
                    <span
                      aria-label="Pays du joueur"
                      style={{
                        position: "absolute",
                        right: -7,
                        bottom: -4,
                        width: 28,
                        height: 28,
                        borderRadius: 999,
                        border: "2px solid rgba(255,255,255,.84)",
                        background: "rgba(0,0,0,.72)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                        boxShadow: "0 0 14px rgba(255,255,255,.22), 0 8px 16px rgba(0,0,0,.45)",
                        zIndex: 81,
                      }}
                    >
                      <img src={(p as any).countryFlagSrc || countryFlagSrc || ""} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div
            style={{
              fontWeight: 900,
              fontSize: "clamp(12px, 4.2vw, 17px)",
              color,
              textAlign: "center",
            }}
          >
            {active?.name ?? "—"}
          </div>

          {null}

          <div style={{ ...miniCard, width: "100%", maxWidth: 176, boxSizing: "border-box", height: "auto", padding: 7 }}>
            <div style={miniText}>
              <div>
                {isVisitScoreMode ? "Meilleur score" : "Meilleure volée"} : <b>{bestVisit}</b>
              </div>
              <div>
                AVG3D : <b>{curM3D}</b>
              </div>
              <div>
                Darts jouées : <b>{curDarts}</b>
              </div>
              {!isVisitScoreMode && showThrowCounter && currentThrow.length > 0 ? (
                <div>
                  Volée : <b>{currentThrow.length}/3</b>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* SCORE + PASTILLES + RANKING */}
        <div
          style={{
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: 5,
            position: "relative",
            overflow: "hidden",
            width: "100%",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              fontSize: compactMatch ? "clamp(32px, 7dvh, 56px)" : "clamp(40px, 15.5vw, 64px)",
              fontWeight: 900,
              color,
              textShadow: "0 4px 18px rgba(0,0,0,.35)",
              lineHeight: 1.02,
              position: "relative",
              zIndex: 2,
            }}
          >
            {remainingAfterAll}
          </div>

          {/* Nom d'équipe AU-DESSUS du score (gain de place + cohérence) */}
          <div
            style={{
              marginTop: -6,
              fontSize: 14,
              fontWeight: 900,
              letterSpacing: 0.3,
              color,
              textTransform: "uppercase",
              opacity: 0.95,
              position: "relative",
              zIndex: 2,
            }}
          >
            {teamName}
          </div>

          {!isVisitScoreMode ? (
          <div
            style={{
              display: "flex",
              gap: 5,
              justifyContent: "center",
              position: "relative",
              zIndex: 2,
            }}
          >
            {[0, 1, 2].map((i) => {
              const d = currentThrowUi[i];
              const wouldBust =
                (teamScore ?? 0) -
                  currentThrowUi
                    .slice(0, i + 1)
                    .reduce((s: number, x: UIDart) => s + dartValue(x), 0) <
                0;

              const st = chipStyle(d, wouldBust);

              return (
                <span
                  key={i}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "1 1 0",
                    minWidth: 0,
                    maxWidth: d?.v === 25 && d?.mult !== 2 ? 74 : 54,
                    height: 28,
                    padding: "0 4px",
                    borderRadius: 10,
                    border: st.border as string,
                    background: st.background as string,
                    color: st.color as string,
                    fontWeight: 800,
                    fontSize: 13,
                  }}
                >
                  <MssHitLabel dart={d} />
                </span>
              );
            })}
          </div>
          ) : null}

          {checkoutText ? (
            <div style={{ marginTop: 3, display: "flex", justifyContent: "center" }}>
              <div
                style={{
                  display: "inline-flex",
                  padding: 5,
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.08)",
                  background:
                    "radial-gradient(120% 120% at 50% 0%, rgba(255,195,26,.10), rgba(30,30,34,.95))",
                  width: "100%", minWidth: 0, boxSizing: "border-box",
                  gap: 6,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span
                  style={{
                    padding: "3px 8px",
                    borderRadius: 8,
                    border: "1px solid rgba(255,187,51,.4)",
                    background: "rgba(255,187,51,.12)",
                    color: "#ffc63a",
                    fontWeight: 900,
                    whiteSpace: "nowrap",
                    fontSize: 13,
                  }}
                >
                  {checkoutText}
                </span>
              </div>
            </div>
          ) : null}

          {/* Full ranking remains available from game tools. */}
          {!compactMatch ? <div
            style={{
              ...miniCard,
              alignSelf: "center",
              width: "100%", maxWidth: 310, boxSizing: "border-box",
              height: "auto",
              padding: 6,
            }}
          >
            <div
              style={{
                maxHeight: 3 * 26,
                overflow: liveRanking.length > 3 ? "auto" : "visible",
              }}
            >
              {liveRanking.map((r, i) => (
                <div key={r.id} style={miniRankRow}>
                  <div style={{ ...miniRankName, color: (r as any).color || miniRankName.color }}>
                    {i + 1}. {r.name}
                  </div>
                  <div style={r.score === 0 ? miniRankScoreFini : miniRankScore}>
                    {r.score === 0 ? "FINI" : r.score}
                  </div>
                </div>
              ))}
            </div>
          </div> : null}
        </div>
      </div>
    </div>
  );
}

function X01InlineCountryFlag({ player, profile, size = 18 }: { player: any; profile?: any; size?: number }) {
  const code = profile?.countryCode || resolveX01PlayerCountryCode(player);
  const src = getCountryFlagSrc(code || undefined);
  if (!src) return null;
  return (
    <span
      aria-label="Pays du joueur"
      title={String(code || "")}
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: 999,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,.70)",
        background: "rgba(0,0,0,.72)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 0 8px rgba(255,255,255,.14)",
        verticalAlign: "middle",
      }}
    >
      <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </span>
  );
}

function TeamsPlayersListInner(props: {
  cameraOpen: boolean;
  setCameraOpen: (v: boolean) => void;
  teams: any[];
  activePlayerId: string;
  profileById: Record<string, { avatarDataUrl: string | null; name: string }>;
  liveStatsByPlayer: Record<string, any>;
  start: number;
  scoresByPlayer: Record<string, number>;
  useSets: boolean;
  lastVisitsByPlayer: Record<string, UIDart[]>;
  lastVisitIsBustByPlayer: Record<string, boolean>;
  lastVisitBustCountByPlayer: Record<string, number>;
  avg3ByPlayer: Record<string, number>;
  hideLastVisitDetails?: boolean;
}) {
  const {
    cameraOpen,
    setCameraOpen,
    teams: rawTeams,
    activePlayerId,
    profileById: rawProfileById,
    liveStatsByPlayer: rawLiveStatsByPlayer,
    start,
    scoresByPlayer: rawScoresByPlayer,
    lastVisitsByPlayer: rawLastVisitsByPlayer,
    lastVisitIsBustByPlayer: rawLastVisitIsBustByPlayer,
    lastVisitBustCountByPlayer: rawLastVisitBustCountByPlayer,
    avg3ByPlayer: rawAvg3ByPlayer,
    hideLastVisitDetails = false,
  } = props;

  const teams = Array.isArray(rawTeams) ? rawTeams : [];
  const profileById = rawProfileById || {};
  const liveStatsByPlayer = rawLiveStatsByPlayer || {};
  const scoresByPlayer = rawScoresByPlayer || {};
  const lastVisitsByPlayer = rawLastVisitsByPlayer || {};
  const lastVisitIsBustByPlayer = rawLastVisitIsBustByPlayer || {};
  const lastVisitBustCountByPlayer = rawLastVisitBustCountByPlayer || {};
  const avg3ByPlayer = rawAvg3ByPlayer || {};

  return (
    <div
      style={{
        background:
          "linear-gradient(180deg, rgba(15,15,18,.9), rgba(10,10,12,.85))",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 18,
        padding: 9,
        marginBottom: 8,
        boxShadow: "0 8px 24px rgba(0,0,0,.35)",
      }}
    >
      {teams.map((team: any) => {
        const teamColor = team?.color || "#ffcf57";
        const anchorId: string | undefined =
          Array.isArray(team?.playerIds) && team.playerIds.length
            ? String(team.playerIds[0])
            : Array.isArray(team?.players) && team.players.length
            ? String((team.players[0] as any)?.id || "")
            : undefined;

        const teamScore = anchorId ? scoresByPlayer[anchorId] ?? start : start;

        return (
          <div
            key={team.id}
            style={{
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,.08)",
              background:
                "linear-gradient(180deg, rgba(28,28,32,.55), rgba(18,18,20,.55))",
              padding: 8,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
                gap: 10,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <div style={{ width: 34, height: 34, borderRadius: 999, overflow: "hidden", border: `2px solid color-mix(in srgb, ${teamColor} 56%, white 44%)`, boxShadow: `0 0 16px color-mix(in srgb, ${teamColor} 18%, transparent 82%)`, flex: "0 0 34px", background: "rgba(255,255,255,.06)" }}>
                  <img src={(team as any).avatarUrl || teamAvatarUrl(team)} alt="" aria-hidden style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 900, color: teamColor, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {team.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: "rgba(255,255,255,.54)", fontWeight: 800 }}>
                    {(team.players || []).map((pl: any) => pl.name).join(" · ")}
                  </div>
                </div>
              </div>
              <div style={{ fontWeight: 900, color: teamScore === 0 ? "#7fe2a9" : teamColor }}>
                {teamScore === 0 ? "FINI" : teamScore}
              </div>
            </div>

            {(team.players || []).map((p: any, playerIndex: number) => {
              const prof = profileById[p.id];
              const live = liveStatsByPlayer[p.id];
              const teamDark = team?.colorDark || `color-mix(in srgb, ${teamColor} 58%, #0b1017 42%)`;
              const useLightTone = String((p as any)?.teamTone || "light") === "light";
              const playerTint = useLightTone
                ? `color-mix(in srgb, ${teamColor} 58%, white 42%)`
                : `color-mix(in srgb, ${teamDark} 78%, white 22%)`;
              const playerBadgeBg = useLightTone
                ? `linear-gradient(180deg, color-mix(in srgb, ${teamColor} 30%, white 70%), color-mix(in srgb, ${teamColor} 54%, white 46%))`
                : `linear-gradient(180deg, color-mix(in srgb, ${teamDark} 70%, #0a1118 30%), color-mix(in srgb, ${teamDark} 88%, #05080d 12%))`;
              const playerBadgeText = useLightTone
                ? `color-mix(in srgb, ${teamDark} 78%, #071019 22%)`
                : `color-mix(in srgb, ${teamColor} 18%, white 82%)`;
              const isActive = p.id === activePlayerId;
              const liveRowBg = isActive
                ? `linear-gradient(180deg, color-mix(in srgb, ${teamColor} 16%, rgba(255,255,255,.08) 84%), rgba(18,18,20,.72))`
                : "linear-gradient(180deg, rgba(28,28,32,.65), rgba(18,18,20,.65))";
              const liveRowBorder = isActive
                ? `1px solid color-mix(in srgb, ${teamColor} 48%, rgba(255,255,255,.20) 52%)`
                : "1px solid rgba(255,255,255,.07)";

              const dCount: number = live?.dartsThrown ?? 0;
              const a3d =
                dCount > 0 ? (avg3ByPlayer[p.id] ?? 0).toFixed(2) : "0.00";

              const slotLabel = String((p as any)?.slotLabel || `J${playerIndex + 1}`);

              return (
                <div
                  key={p.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    padding: "7px 9px",
                    borderRadius: 12,
                    background: liveRowBg,
                    border: liveRowBorder,
                    marginBottom: 5,
                  }}
                >
                  <div
                    aria-hidden
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      background: playerBadgeBg,
                      border: `2px solid color-mix(in srgb, ${playerTint} 72%, white 28%)`,
                      boxShadow: isActive ? `0 0 0 2px color-mix(in srgb, ${teamColor} 40%, transparent 60%), 0 0 14px color-mix(in srgb, ${teamColor} 26%, transparent 74%)` : 'none',
                      color: playerBadgeText,
                      fontWeight: 1000,
                      letterSpacing: 0.2,
                      textShadow: useLightTone ? "none" : "0 1px 0 rgba(0,0,0,.24)",
                    }}
                  >
                    {slotLabel}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <X01InlineCountryFlag player={p} profile={prof} size={18} />
                      <div
                        style={{
                          fontWeight: 800,
                          color: playerTint,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.name}
                      </div>

                      {renderLastVisitChips(
                        p.id,
                        lastVisitsByPlayer,
                        (lastVisitIsBustByPlayer as any)?.[p.id],
                        (lastVisitBustCountByPlayer as any)?.[p.id],
                        hideLastVisitDetails
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#cfd1d7", marginTop: 2 }}>
                      Darts: {dCount} • AVG3D: {a3d}
                    </div>
                  </div>

                  {/* Contribution joueur -> équipe (volées + points marqués) */}
                  <div
                    style={{
                      textAlign: "right",
                      minWidth: 90,
                      fontSize: 11.5,
                      lineHeight: 1.15,
                      color: "#d9dbe3",
                    }}
                  >
                    <div style={{ fontWeight: 900, color: teamColor }}>
                      {hideLastVisitDetails ? "Saisies" : "Volées"}: {Number(live?.visits ?? 0)}
                    </div>
                    <div style={{ fontWeight: 800, opacity: 0.95 }}>
                      Points: {Number(live?.totalScore ?? 0)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      {/* Caméra assistée overlay (dartsmind-like UX) */}
      <CameraAssistedOverlay
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDart={(d) => {
          try {
            if (typeof window === "undefined") return;
            window.dispatchEvent(
              new CustomEvent("dc:x01v3:dart", {
                detail: { segment: d.segment, multiplier: d.multiplier === 0 ? 1 : d.multiplier },
              })
            );
          } catch (e) {
            console.warn("[X01PlayV3] camera dispatch failed", e);
          }
        }}
      />
    </div>
  );
}


// PERF : la saisie de la volée vit dans le parent X01. Les listes joueurs ne
// changent pas pendant les 1/2/3 pressions d'une volée et n'ont donc aucune
// raison d'être reconstruites à chaque dart.
const TeamsPlayersList = React.memo(TeamsPlayersListInner);

function PlayersListOnlyInner(props: {
  cameraOpen: boolean;
  setCameraOpen: (v: boolean) => void;
  players: any[];
  profileById: Record<string, { avatarDataUrl: string | null; name: string }>;
  liveStatsByPlayer: Record<string, any>;
  start: number;
  scoresByPlayer: Record<string, number>;
  legsWon: Record<string, number>;
  setsWon: Record<string, number>;
  useSets: boolean;
  lastVisitsByPlayer: Record<string, UIDart[]>;
  lastVisitIsBustByPlayer: Record<string, boolean>;
  lastVisitBustCountByPlayer: Record<string, number>;
  avg3ByPlayer: Record<string, number>;
  hideLastVisitDetails?: boolean;
}) {
  const {
    cameraOpen,
    setCameraOpen,
    players: rawPlayers,
    profileById: rawProfileById,
    liveStatsByPlayer: rawLiveStatsByPlayer,
    start,
    scoresByPlayer: rawScoresByPlayer,
    legsWon: rawLegsWon,
    setsWon: rawSetsWon,
    useSets,
    lastVisitsByPlayer: rawLastVisitsByPlayer,
    lastVisitIsBustByPlayer: rawLastVisitIsBustByPlayer,
    lastVisitBustCountByPlayer: rawLastVisitBustCountByPlayer,
    avg3ByPlayer: rawAvg3ByPlayer,
    hideLastVisitDetails = false,
  } = props;

  const players = Array.isArray(rawPlayers) ? rawPlayers : [];
  const profileById = rawProfileById || {};
  const liveStatsByPlayer = rawLiveStatsByPlayer || {};
  const scoresByPlayer = rawScoresByPlayer || {};
  const legsWon = rawLegsWon || {};
  const setsWon = rawSetsWon || {};
  const lastVisitsByPlayer = rawLastVisitsByPlayer || {};
  const lastVisitIsBustByPlayer = rawLastVisitIsBustByPlayer || {};
  const lastVisitBustCountByPlayer = rawLastVisitBustCountByPlayer || {};
  const avg3ByPlayer = rawAvg3ByPlayer || {};


  return (
    <div
      style={{
        background:
          "linear-gradient(180deg, rgba(15,15,18,.9), rgba(10,10,12,.85))",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 18,
        padding: 9,
        marginBottom: 8,
        boxShadow: "0 8px 24px rgba(0,0,0,.35)",
      }}
    >
      {players.map((p: any) => {
        const prof = profileById[p.id];
        const avatarSrc = prof?.avatarDataUrl ?? p?.avatarDataUrl ?? p?.avatarUrl ?? p?.photoUrl ?? p?.avatar ?? null;
        const avatarFallback = makeAvatarPlaceholderDataUrl(prof?.name || p?.name, p?.id);
        const live = liveStatsByPlayer[p.id];

        const dCount: number = live?.dartsThrown ?? 0;
        const a3d =
          dCount > 0 ? (avg3ByPlayer[p.id] ?? 0).toFixed(2) : "0.00";

        const score = scoresByPlayer[p.id] ?? start;
        const legsWonThisSet = legsWon?.[p.id] ?? 0;
        const setsWonTotal = setsWon?.[p.id] ?? 0;

        const isBot = !!(p as any).isBot;
        const level = (p as any).botLevel as BotLevel;

        return (
          <div
            key={p.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              padding: "7px 9px",
              borderRadius: 12,
              background:
                "linear-gradient(180deg, rgba(28,28,32,.65), rgba(18,18,20,.65))",
              border: "1px solid rgba(255,255,255,.07)",
              marginBottom: 5,
            }}
          >
            {/* Avatar */}
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                overflow: "hidden",
                background: "rgba(255,255,255,.06)",
              }}
            >
              <img
                src={avatarSrc || avatarFallback}
                alt={prof?.name || p?.name || "Joueur"}
                onError={(event) => { event.currentTarget.src = avatarFallback; }}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            </div>

            {/* Bloc central */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <X01InlineCountryFlag player={p} profile={prof} size={18} />
                <div
                  style={{
                    fontWeight: 800,
                    color: "#ffcf57",
                    whiteSpace: "nowrap",
                  }}
                >
                  {p.name}
                  {isBot && (
                    <span
                      style={{
                        fontSize: 10,
                        marginLeft: 4,
                        color: "#9fa4ff",
                        fontWeight: 700,
                      }}
                    >
                      · BOT {(level || "easy").toUpperCase()}
                    </span>
                  )}
                </div>

                {/* Pastilles dernière volée */}
                {renderLastVisitChips(
                        p.id,
                        lastVisitsByPlayer,
                        (lastVisitIsBustByPlayer as any)?.[p.id],
                        (lastVisitBustCountByPlayer as any)?.[p.id],
                        hideLastVisitDetails
                      )}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: "#cfd1d7",
                  marginTop: 2,
                }}
              >
                Darts: {dCount} • AVG3D: {a3d}
              </div>
              {null}

            </div>

            {/* Score */}
            <div
              style={{
                fontWeight: 900,
                color: score === 0 ? "#7fe2a9" : "#ffcf57",
              }}
            >
              {score}
            </div>
          </div>
        );
      })}
    
      {/* Caméra assistée overlay (dartsmind-like UX) */}
      <CameraAssistedOverlay
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDart={(d) => {
          try {
            if (typeof window === "undefined") return;
            window.dispatchEvent(new CustomEvent("dc:x01v3:dart", { detail: { segment: d.segment, multiplier: d.multiplier === 0 ? 1 : d.multiplier } }));
          } catch (e) {
            console.warn("[X01PlayV3] camera dispatch failed", e);
          }
        }}
      />
</div>
  );
}


const PlayersListOnly = React.memo(PlayersListOnlyInner);


// =====================================================
// ✅ Header compact SET/LEG — MODE TEAMS (2 à 4 équipes)
// - Si 2 équipes : on utilise DuelHeaderCompact au-dessus.
// - Si 3/4 équipes : on affiche une rangée d’avatars + micro KPIs Sets/Legs.
// =====================================================

function X01HeaderTicker({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-label="X01"
      style={{
        width: compact ? "min(156px, 58vw)" : "min(190px, 62vw)",
        height: compact ? 38 : 42,
        maxWidth: "100%",
        borderRadius: 12,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(180deg, rgba(255,195,26,.10), rgba(5,6,8,.88))",
        border: "1px solid rgba(255,207,87,.28)",
        boxShadow: "0 7px 20px rgba(0,0,0,.34)",
      }}
    >
      <img
        src={tickerX01}
        alt="X01"
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />
    </div>
  );
}

function X01ClockBadge({clock,now,prolongation,playing}:{clock:X01ClockSnapshot|null;now:number;prolongation:boolean;playing:boolean}) {
  if(!clock)return null;
  const visitMs=clock.visitDeadline==null?null:clock.visitDeadline-now;
  const matchMs=clock.matchDeadline==null?null:clock.matchDeadline-now;
  return <div style={{display:"inline-flex",flexWrap:"wrap",justifyContent:"center",alignItems:"center",gap:3,fontSize:"clamp(9px,2.4vw,12px)",fontWeight:900,fontVariantNumeric:"tabular-nums",lineHeight:1.15}}>
    {matchMs!=null&&<span style={{padding:"3px 6px",border:"1px solid #ffc95e66",borderRadius:8,background:"#221a0e",color:"#ffd56f",whiteSpace:"nowrap"}}>{prolongation?"MORT SUBITE":`MATCH ${x01TimeLabel(matchMs)}`}</span>}
    {playing&&visitMs!=null&&<span role={visitMs<=0?"alert":undefined} style={{padding:"3px 6px",border:"1px solid "+(visitMs<=0?"#fa596f":"#47dbff66"),borderRadius:8,background:visitMs<=0?"#41101d":"#0b202e",color:visitMs<=0?"#ffb1ba":"#72e8ff",whiteSpace:"nowrap"}}>{visitMs<=0?"TEMPS VOLÉE ÉCOULÉ":`VOLÉE ${x01TimeLabel(visitMs)}`}</span>}
  </div>;
}

function SetLegChip(props: {
  tieLabel?:string;
  currentSet: number;
  currentLegInSet: number;
  setsTarget: number;
  legsTarget: number;
  useSets: boolean;
  unit?: "sets" | "legs";
  victoryMode?: "best_of" | "first_to" | string;
}) {
  const {
    currentSet,
    currentLegInSet,
    setsTarget,
    legsTarget,
    useSets,
    unit = "sets",
    victoryMode = "best_of",
  } = props;

  const st: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "5px 9px",
    border: "1px solid rgba(255,200,80,.35)",
    background:
      "linear-gradient(180deg, rgba(255,195,26,.12), rgba(30,30,34,.95))",
    color: "#ffcf57",
    fontWeight: 800,
    fontSize: 11.5,
    boxShadow: "0 6px 18px rgba(255,195,26,.15)",
    whiteSpace: "nowrap",
    borderRadius: 999,
  };

  const isFirstTo = String(victoryMode || "best_of").toLowerCase().includes("first");
  if(props.tieLabel)return <span role="status" style={{...st,fontSize:"clamp(9px,2.4vw,11px)"}}>{props.tieLabel} · L{currentLegInSet}</span>;
  const visibleSetsTarget = setsTarget;
  const visibleLegsTarget = legsTarget;
  const currentGlobalLeg = useSets ? ((Math.max(1, currentSet) - 1) * Math.max(1, legsTarget)) + Math.max(1, currentLegInSet) : Math.max(1, currentLegInSet);

  if (isFirstTo) {
    const target = unit === "sets" ? Math.max(1, setsTarget) : Math.max(1, legsTarget);
    return (
      <span style={st}>
        <span>FIRST TO {target}</span>
      </span>
    );
  }

  if (!useSets || unit === "legs") {
    return (
      <span style={st}>
        <span>
          Leg {Math.max(1, currentGlobalLeg)}/{Math.max(1, visibleLegsTarget)}
        </span>
      </span>
    );
  }

  return (
    <span style={st}>
      <span>
        Set {Math.max(1, currentSet)}/{Math.max(1, visibleSetsTarget)}
      </span>
      <span style={{ opacity: 0.6 }}>•</span>
      <span>
        Leg {Math.max(1, currentLegInSet)}/{Math.max(1, visibleLegsTarget)}
      </span>
    </span>
  );
}

// =============================================================
// Bridge X01 V3 -> Historique / Stats
// =============================================================

type X01V3HistoryPayload = {
  config: X01ConfigV3;
  state: any;
  scores: Record<string, number>;
  liveStatsByPlayer: Record<string, any>;
  /** V3 FIX: id stable utilisé par l'autosave, pour écraser l'entrée en cours au lieu de créer une autre ligne. */
  historyId?: string | null;
  /** V3 FIX: replay complet X01, indispensable à la reprise et aux stats détaillées. */
  darts?: any[];
  x01Diagnostics?: any;
};

/* -------------------------------------------------------------
   Helpers : extraction des stats détaillées depuis liveStatsByPlayer
   Objectif : hitsS / hitsD / hitsT / miss / bull / dBull / bust
   + bySegmentS / bySegmentD / bySegmentT
------------------------------------------------------------- */

function numOr0(...values: any[]): number {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function cloneNumberMap(obj: any | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!obj || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    const n = Number(v);
    if (Number.isFinite(n) && n !== 0) {
      out[String(k)] = n;
    }
  }
  return out;
}

function extractSegmentMapsFromLive(live: any) {
  // 1) Si on a déjà bySegmentS/D/T, on les clone tels quels
  let bySegmentS = cloneNumberMap(
    live?.bySegmentS ?? live?.segmentsS ?? live?.hitsBySegmentS
  );
  let bySegmentD = cloneNumberMap(
    live?.bySegmentD ?? live?.segmentsD ?? live?.hitsBySegmentD
  );
  let bySegmentT = cloneNumberMap(
    live?.bySegmentT ?? live?.segmentsT ?? live?.hitsBySegmentT
  );

  // 2) Fallback : structures combinées du moteur X01 V3.
  // Le moteur actuel stocke surtout live.bySegment["20"] = { S, D, T }
  // et live.hitsBySegment[20] = { S, D, T }.
  const combinedSources = [
    live?.bySegment,
    live?.hitsBySegment,
    live?.segmentHits,
    live?.segmentsAll,
    live?.segments,
  ];

  for (const combined of combinedSources) {
    if (!combined || typeof combined !== "object") continue;
    for (const [segStr, entry] of Object.entries(combined)) {
      const segKey = String(segStr);
      if (!entry || typeof entry !== "object") continue;
      const e: any = entry;
      const s = numOr0(e.S, e.s, e.single, e.singles, e.hitsS);
      const d = numOr0(e.D, e.d, e.double, e.doubles, e.hitsD);
      const t = numOr0(e.T, e.t, e.triple, e.triples, e.hitsT);
      if (s) bySegmentS[segKey] = Math.max(bySegmentS[segKey] || 0, s);
      if (d) bySegmentD[segKey] = Math.max(bySegmentD[segKey] || 0, d);
      if (t) bySegmentT[segKey] = Math.max(bySegmentT[segKey] || 0, t);
    }
  }

  return { bySegmentS, bySegmentD, bySegmentT };
}

function buildReplayDartLabel(segment: number, multiplier: number) {
  if (!segment || segment <= 0) return "MISS";
  if (segment === 25) return multiplier >= 2 ? "DBULL" : "BULL";
  return `${multiplier >= 3 ? "T" : multiplier === 2 ? "D" : "S"}${segment}`;
}

function parseReplayDartParts(input: any): { segment: number; multiplier: 0 | 1 | 2 | 3 } {
  const raw: any = input || {};
  const labelRaw = String(raw.label ?? raw.segmentLabel ?? raw.dart ?? raw.hit ?? raw.code ?? raw.text ?? raw.name ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

  let segment = Number.NaN;
  let multiplier = Number(raw.multiplier ?? raw.mult ?? raw.m ?? raw.coef ?? raw.factor);

  // Source la plus fiable : le label métier. IMPORTANT : ne jamais interpréter
  // value/score=50 comme un segment 50, sinon DBULL devient MISS.
  if (labelRaw) {
    if (labelRaw === "MISS" || labelRaw === "M" || labelRaw === "0") { segment = 0; multiplier = 0; }
    else if (labelRaw === "BULL" || labelRaw === "SBULL" || labelRaw === "OB") { segment = 25; multiplier = 1; }
    else if (labelRaw === "DBULL" || labelRaw === "D-BULL" || labelRaw === "DOUBLEBULL" || labelRaw === "IB") { segment = 25; multiplier = 2; }
    else {
      const m = labelRaw.match(/^([SDT])?(\d{1,2})$/);
      if (m) { segment = Number(m[2]); multiplier = m[1] === "T" ? 3 : m[1] === "D" ? 2 : 1; }
    }
  }

  if (!Number.isFinite(segment)) {
    const directSegment = raw.segment ?? raw.v ?? raw.target ?? raw.number ?? raw.n;
    segment = Number(directSegment);
  }

  // Fallback critique : certains objets de replay ne gardent que le score brut
  // (25/50) au lieu du segment. Dans ce cas 50 = DBULL et 25 = BULL.
  if (!Number.isFinite(segment) || segment < 0 || segment > 25) {
    const rawScore = Number(raw.score ?? raw.points ?? raw.total ?? raw.value);
    if (rawScore === 50) { segment = 25; multiplier = 2; }
    else if (rawScore === 25) { segment = 25; multiplier = 1; }
    else segment = 0;
  }

  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    if (labelRaw.startsWith("T")) multiplier = 3;
    else if (labelRaw.startsWith("D") && labelRaw !== "DBULL") multiplier = 2;
    else if (segment > 0) multiplier = 1;
    else multiplier = 0;
  }
  if (segment === 25 && multiplier > 2) multiplier = 2;
  if (![0, 1, 2, 3].includes(multiplier)) multiplier = segment > 0 ? 1 : 0;
  return { segment, multiplier: multiplier as 0 | 1 | 2 | 3 };
}


function replayDartPlayerId(d: any): string {
  return String(d?.playerId ?? d?.pid ?? d?.profileId ?? d?.p ?? "");
}

function replayDartVisitKey(d: any): string {
  const setNo = String(d?.setNo ?? d?.setIndex ?? d?.currentSet ?? "");
  const legNo = String(d?.legInSet ?? d?.currentLeg ?? d?.matchLegNo ?? d?.legNo ?? d?.legIndex ?? "");
  return `${setNo}|${legNo}`;
}

function currentReplayVisitKeyFromMeta(meta: any): string {
  const setNo = String(meta?.setNo ?? meta?.setIndex ?? meta?.currentSet ?? "");
  const legNo = String(meta?.legInSet ?? meta?.currentLeg ?? meta?.matchLegNo ?? meta?.legNo ?? meta?.legIndex ?? "");
  return `${setNo}|${legNo}`;
}

function isKnownReplayVisitKey(key: string): boolean {
  return /^\d+\|\d+$/.test(String(key || ""));
}

function replayDartToUiDart(d: any): UIDart {
  const parsed = parseReplayDartParts(d);
  const segment = Number(parsed.segment || 0);
  const multiplier = segment <= 0 ? 1 : Number(parsed.multiplier || 1);
  return {
    v: segment,
    mult: multiplier as any,
    source: d?.source,
    scoreInputMode: d?.scoreInputMode,
    visitScoreInput: d?.visitScoreInput,
    visitScoreSource: d?.visitScoreSource,
    autoFilled: d?.autoFilled,
    missingAsMiss: d?.missingAsMiss,
    x01DoubleIntent: typeof d?.x01DoubleIntent === "boolean" ? d.x01DoubleIntent : undefined,
  } as any as UIDart;
}

function splitLastCommittedReplayVisit(allDarts: X01DartInputV3[]): null | {
  nextReplay: X01DartInputV3[];
  visitDarts: X01DartInputV3[];
  uiDarts: UIDart[];
  playerId: string;
} {
  const replay = Array.isArray(allDarts) ? allDarts.slice() : [];
  if (!replay.length) return null;

  const last = replay[replay.length - 1] as any;
  const playerId = replayDartPlayerId(last);
  if (!playerId) return null;
  const visitKey = replayDartVisitKey(last);

  let start = replay.length - 1;
  while (start > 0) {
    const prev = replay[start - 1] as any;
    if (replayDartPlayerId(prev) !== playerId) break;
    if (replayDartVisitKey(prev) !== visitKey) break;
    const batched = ["manual", "visit_score", "bot", "external_visit", "voice"].includes(String(last?.source));
    if (batched && last?.ts != null && prev?.ts != null && last.ts !== prev.ts) break;
    // Une volée X01 ne peut pas dépasser 3 fléchettes. Limite volontaire pour
    // éviter d'absorber plusieurs volées anormales consécutives du même joueur.
    if (replay.length - start >= 3) break;
    start -= 1;
  }

  const visitDarts = replay.slice(start);
  if (!visitDarts.length) return null;
  return {
    nextReplay: replay.slice(0, start),
    visitDarts,
    uiDarts: visitDarts.map((d: any) => replayDartToUiDart(d)),
    playerId,
  };
}

function enrichReplayDart(input: X01DartInputV3, playerId: string | null | undefined, extra: any = {}) {
  const raw: any = input as any;
  const parsed = parseReplayDartParts(raw);
  const segment = parsed.segment;
  const multiplier = parsed.multiplier;
  const score = segment > 0 ? (segment === 25 && multiplier >= 2 ? 50 : segment * multiplier) : 0;
  const out: any = { ...raw, segment, multiplier, v: segment, mult: multiplier, m: multiplier, score, label: buildReplayDartLabel(segment, multiplier) };
  if (playerId) {
    const pid = String(playerId);
    out.playerId = pid;
    out.pid = pid;
    out.profileId = pid;
    out.p = pid;
  }
  const legNo = Number(extra?.matchLegNo ?? extra?.legNo ?? extra?.legIndex);
  if (Number.isFinite(legNo) && legNo > 0) {
    out.legNo = legNo;
    out.legIndex = legNo;
    out.matchLegNo = legNo;
  }
  const setNo = Number(extra?.setNo ?? extra?.setIndex ?? extra?.currentSet);
  if (Number.isFinite(setNo) && setNo > 0) {
    out.setNo = setNo;
    out.setIndex = setNo;
    out.currentSet = setNo;
  }
  const legInSet = Number(extra?.legInSet ?? extra?.currentLeg);
  if (Number.isFinite(legInSet) && legInSet > 0) {
    out.legInSet = legInSet;
    out.currentLeg = legInSet;
  }
  if (extra?.legsPerSet != null) out.legsPerSet = Number(extra.legsPerSet) || extra.legsPerSet;
  if (extra?.source) out.source = extra.source;
  if (extra?.scoreInputMode) out.scoreInputMode = extra.scoreInputMode;
  if (extra?.visitScoreInput != null) out.visitScoreInput = extra.visitScoreInput;
  if (extra?.visitScoreSource) out.visitScoreSource = extra.visitScoreSource;
  if (extra?.ts != null) out.ts = extra.ts;
  return out as X01DartInputV3;
}

function debugReplayDarts(label: string, darts: any[]) {
  try {
    console.log(`[X01PlayV3][THROW-TRACK] ${label}`, (Array.isArray(darts) ? darts : []).map((d: any) => ({
      playerId: d?.playerId ?? d?.pid ?? d?.p ?? null,
      profileId: d?.profileId ?? null,
      segment: d?.segment ?? d?.v ?? null,
      multiplier: d?.multiplier ?? d?.mult ?? d?.m ?? null,
      label: d?.label ?? buildReplayDartLabel(Number(d?.segment ?? d?.v ?? 0), Number(d?.multiplier ?? d?.mult ?? d?.m ?? 1)),
      score: d?.score ?? 0,
      source: d?.source ?? null,
    })));
  } catch {}
}

function extractDetailedStatsFromReplayDarts(allDarts: any, playerId: string, playersCount = 0, playerOrder: string[] = []) {
  const bySegmentS: Record<string, number> = {};
  const bySegmentD: Record<string, number> = {};
  const bySegmentT: Record<string, number> = {};
  let darts = 0;
  let hitsS = 0;
  let hitsD = 0;
  let hitsT = 0;
  let miss = 0;
  let bull = 0;
  let dBull = 0;
  const arr = Array.isArray(allDarts) ? allDarts : [];
  const order = (Array.isArray(playerOrder) && playerOrder.length ? playerOrder : []).map(String).filter(Boolean);
  let visitIndex = 0;
  let dartInVisit = 0;

  for (const raw of arr) {
    if (!raw || typeof raw !== "object") continue;
    const rawPid0 = (raw as any).playerId ?? (raw as any).pid ?? (raw as any).p ?? (raw as any).profileId;
    let rawPid = rawPid0 != null ? String(rawPid0) : null;

    // Fallback vital: certains replayDarts anciens ne sont pas tagués par joueur.
    // On reconstitue alors le lanceur par ordre de jeu, par volées de 3 fléchettes.
    if (!rawPid && playersCount > 1 && order.length > 1) {
      rawPid = order[visitIndex % order.length] || null;
    }

    if (rawPid != null && String(rawPid) !== String(playerId)) {
      dartInVisit += 1;
      if (dartInVisit >= 3) {
        dartInVisit = 0;
        visitIndex += 1;
      }
      continue;
    }
    if (rawPid == null && playersCount > 1) continue;
    const parsed = parseReplayDartParts(raw);
    const segment = parsed.segment;
    const multiplier = parsed.multiplier;
    darts += 1;
    if (!segment || multiplier <= 0) { miss += 1; }
    else if (segment === 25) { if (multiplier >= 2) dBull += 1; else bull += 1; }
    else {
      const key = String(segment);
      if (multiplier >= 3) { hitsT += 1; bySegmentT[key] = (bySegmentT[key] || 0) + 1; }
      else if (multiplier === 2) { hitsD += 1; bySegmentD[key] = (bySegmentD[key] || 0) + 1; }
      else { hitsS += 1; bySegmentS[key] = (bySegmentS[key] || 0) + 1; }
    }

    dartInVisit += 1;
    if (dartInVisit >= 3) {
      dartInVisit = 0;
      visitIndex += 1;
    }
  }
  return { darts, hitsS, hitsD, hitsT, miss, bull, dBull, bust: 0, bySegmentS, bySegmentD, bySegmentT };
}

function mergeDetailedStats(primary: any, fallback: any) {
  const liveDarts = Number(primary?.darts || 0);
  const fallbackDarts = Number(fallback?.darts || 0);
  if (!liveDarts && fallbackDarts) return fallback;
  const sumLiveHits = Number(primary?.hitsS || 0) + Number(primary?.hitsD || 0) + Number(primary?.hitsT || 0) + Number(primary?.bull || 0) + Number(primary?.dBull || 0) + Number(primary?.miss || 0);
  const sumFallbackHits = Number(fallback?.hitsS || 0) + Number(fallback?.hitsD || 0) + Number(fallback?.hitsT || 0) + Number(fallback?.bull || 0) + Number(fallback?.dBull || 0) + Number(fallback?.miss || 0);
  if (sumLiveHits === 0 && sumFallbackHits > 0) {
    return { ...primary, hitsS: fallback.hitsS, hitsD: fallback.hitsD, hitsT: fallback.hitsT, miss: fallback.miss, bull: fallback.bull, dBull: fallback.dBull, bySegmentS: fallback.bySegmentS, bySegmentD: fallback.bySegmentD, bySegmentT: fallback.bySegmentT, darts: primary?.darts || fallback.darts };
  }
  return primary;
}

function computeReplayVisitScoresForPlayer(
  allDarts: any,
  playerId: string,
  startScoreInput: number = 501,
  playerOrder: string[] = []
) {
  const arr = Array.isArray(allDarts) ? allDarts : [];
  const pidWanted = String(playerId || "");
  const order = (Array.isArray(playerOrder) ? playerOrder : []).map(String).filter(Boolean);
  const startScore = Number(startScoreInput || 501) || 501;
  const scores: Record<string, number> = {};
  for (const id of order) scores[id] = startScore;
  if (pidWanted && scores[pidWanted] == null) scores[pidWanted] = startScore;

  const visits: number[] = [];
  let currentPid: string | null = null;
  let currentDarts: any[] = [];
  let fallbackVisitIndex = 0;
  let fallbackDartInVisit = 0;

  const dartPid = (raw: any): string => String((raw as any)?.playerId ?? (raw as any)?.pid ?? (raw as any)?.p ?? (raw as any)?.profileId ?? "").trim();
  const hasTaggedPlayers = arr.some((d) => !!dartPid(d));

  const scoreOf = (raw: any) => {
    const parsed = parseReplayDartParts(raw);
    return parsed.segment > 0
      ? (parsed.segment === 25 && parsed.multiplier >= 2 ? 50 : parsed.segment * parsed.multiplier)
      : 0;
  };

  const flush = () => {
    if (!currentPid || !currentDarts.length) {
      currentPid = null;
      currentDarts = [];
      return;
    }

    const before = Number(scores[currentPid] ?? startScore) || startScore;
    let after = before;
    let rawVisitTotal = 0;
    let bust = false;

    for (const raw of currentDarts) {
      const score = scoreOf(raw);
      rawVisitTotal += score;
      const tentative = after - score;
      // X01 : un bust ne doit PAS alimenter les buckets power-scoring.
      // C'était la source des 140+/180 incohérents quand un bot lançait trop haut.
      if (tentative < 0 || tentative === 1) {
        bust = true;
        after = before;
        break;
      }
      after = tentative;
      if (after === 0) break;
    }

    const countedVisitScore = bust ? 0 : Math.max(0, before - after || rawVisitTotal);
    scores[currentPid] = after;
    if (currentPid === pidWanted) visits.push(countedVisitScore);

    currentPid = null;
    currentDarts = [];
  };

  for (const raw of arr) {
    let pid = dartPid(raw);
    if (!pid && !hasTaggedPlayers && order.length) {
      pid = order[fallbackVisitIndex % order.length] || "";
      fallbackDartInVisit += 1;
      if (fallbackDartInVisit >= 3) {
        fallbackDartInVisit = 0;
        fallbackVisitIndex += 1;
      }
    }
    if (!pid) continue;

    if (currentPid !== pid || currentDarts.length >= 3) {
      flush();
      currentPid = pid;
    }
    currentDarts.push(raw);
  }
  flush();
  return visits;
}

function extractDetailedStatsFromLive(live: any) {
  const { bySegmentS, bySegmentD, bySegmentT } =
    extractSegmentMapsFromLive(live);

  const sumMap = (m: any) =>
    m && typeof m === "object"
      ? Object.values(m).reduce((a: number, v: any) => a + (Number(v) || 0), 0)
      : 0;

  const hitsS =
    numOr0(
      live?.hitsS,
      live?.S,
      live?.singles,
      live?.hitsSingle,
      live?.hits?.S,
      live?.hits?.single,
      live?.hits?.singles
    ) || sumMap(bySegmentS);
  const hitsD =
    numOr0(
      live?.hitsD,
      live?.D,
      live?.doubles,
      live?.hitsDouble,
      live?.hits?.D,
      live?.hits?.double,
      live?.hits?.doubles
    ) || sumMap(bySegmentD);
  const hitsT =
    numOr0(
      live?.hitsT,
      live?.T,
      live?.triples,
      live?.hitsTriple,
      live?.hits?.T,
      live?.hits?.triple,
      live?.hits?.triples
    ) || sumMap(bySegmentT);

  const miss = numOr0(
    live?.miss,
    live?.misses,
    live?.missCount,
    live?.nbMiss,
    live?.hits?.M,
    live?.hits?.MISS
  );
  const bull = numOr0(
    live?.bull,
    live?.bulls,
    live?.bullHits,
    live?.hitsBull,
    live?.hits?.Bull,
    live?.hits?.BULL,
    bySegmentS["25"]
  );
  const dBull = numOr0(
    live?.dBull,
    live?.doubleBull,
    live?.dbulls,
    live?.bullDoubleHits,
    live?.hits?.DBull,
    live?.hits?.DBULL,
    bySegmentD["25"]
  );
  const bust = numOr0(
    live?.bust,
    live?.busts,
    live?.bustCount,
    live?.nbBust
  );

  let darts = numOr0(
    live?.dartsThrown,
    live?.darts,
    live?.totalDarts
  );
  if (!darts) {
    darts = hitsS + hitsD + hitsT + miss + bull + dBull;
  }

  return {
    darts,
    hitsS,
    hitsD,
    hitsT,
    miss,
    bull,
    dBull,
    bust,
    bySegmentS,
    bySegmentD,
    bySegmentT,
  };
}

/* -------------------------------------------------------------
   Sauvegarde X01 V3 dans l'Historique
   - summary : toutes les stats utiles pour StatsHub / X01Multi
   - payload : VERSION LÉGÈRE (sans engineState ni liveStatsByPlayer)
     => évite les erreurs de quota
------------------------------------------------------------- */


function buildReplayVisitsForX01History(
  allDarts: any,
  playerOrder: string[] = [],
  startScoreInput: number = 501,
  outModeInput: any = "double",
  entryConfig?: X01ConfigV3,
  entryState?: X01MatchStateV3
) {
  if (entryConfig && entryState && hasX01EntryGate(entryConfig)) {
    const model = buildFloatingStats(entryConfig, entryState, Array.isArray(allDarts) ? allDarts : [], parseReplayDartParts);
    return model.legs.flatMap((leg, legIndex) => leg.visits.map(v => ({
      idx:v.id, legNo:legIndex+1, legIndex:legIndex+1, matchLegNo:legIndex+1, setNo:leg.set, setIndex:leg.set, legInSet:leg.leg,
      playerId:v.playerId, pid:v.playerId, scoreBefore:v.before, before:v.before, scoreAfter:v.after, after:v.after,
      bust:v.bust, isBust:v.bust, finish:v.finish, isFinish:v.finish, score:v.score,
      scoreInputMode:v.scoreOnly ? "visit_score" : undefined, visitScoreInput:v.enteredScore,
      darts:v.darts.map((d,i) => ({...allDarts[v.rawIndices?.[i] ?? -1], v:d.segment, segment:d.segment, value:d.segment, mult:d.multiplier, multiplier:d.multiplier, label:buildReplayDartLabel(d.segment,d.multiplier), creditedPoints:v.creditedPoints?.[i]}))
    })));
  }
  const arr = Array.isArray(allDarts) ? allDarts : [];
  const order = (Array.isArray(playerOrder) ? playerOrder : []).map(String).filter(Boolean);
  const startScore = Number(startScoreInput || 501) || 501;
  const outMode = String(outModeInput || "double").toLowerCase();
  const scores: Record<string, number> = {};
  const resetScores = () => {
    for (const id of order) scores[id] = startScore;
  };
  resetScores();

  const dartPid = (raw: any): string => String(raw?.playerId ?? raw?.pid ?? raw?.p ?? raw?.profileId ?? "").trim();
  const hasTaggedPlayers = arr.some((d: any) => !!dartPid(d));
  const dartValue = (d: any) => {
    const parsed = parseReplayDartParts(d);
    return parsed.segment > 0 ? (parsed.segment === 25 && parsed.multiplier >= 2 ? 50 : parsed.segment * parsed.multiplier) : 0;
  };
  const canFinishWith = (d: any) => {
    const parsed = parseReplayDartParts(d);
    if (outMode === "simple" || outMode === "straight" || outMode === "single") return true;
    if (outMode === "master") return parsed.multiplier === 2 || parsed.multiplier === 3 || (parsed.segment === 25 && parsed.multiplier === 2);
    return parsed.multiplier === 2 || (parsed.segment === 25 && parsed.multiplier === 2);
  };
  const explicitLegNo = (raw: any): number | null => {
    const n = Number(raw?.matchLegNo ?? raw?.legNo ?? raw?.legIndex);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const explicitSetNo = (raw: any): number | null => {
    const n = Number(raw?.setNo ?? raw?.setIndex ?? raw?.currentSet);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const explicitLegInSet = (raw: any): number | null => {
    const n = Number(raw?.legInSet ?? raw?.currentLeg);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const visits: any[] = [];
  let currentPid: string | null = null;
  let currentDarts: any[] = [];
  let currentMeta: any = null;
  let fallbackVisitIndex = 0;
  let fallbackDartInVisit = 0;
  let currentLegNo = explicitLegNo(arr[0]) || 1;
  let currentSetNo = explicitSetNo(arr[0]) || 1;
  let currentLegInSet = explicitLegInSet(arr[0]) || currentLegNo;
  let pendingNewLeg = false;

  const startNextReplayLegIfNeeded = (raw?: any) => {
    const rawLeg = raw ? explicitLegNo(raw) : null;
    const rawSet = raw ? explicitSetNo(raw) : null;
    const rawLegInSet = raw ? explicitLegInSet(raw) : null;

    if (rawLeg && rawLeg !== currentLegNo) {
      currentLegNo = rawLeg;
      currentSetNo = rawSet || currentSetNo;
      currentLegInSet = rawLegInSet || currentLegNo;
      resetScores();
      pendingNewLeg = false;
      return;
    }

    if (pendingNewLeg) {
      currentLegNo += 1;
      if (rawSet) currentSetNo = rawSet;
      if (rawLegInSet) currentLegInSet = rawLegInSet;
      else currentLegInSet += 1;
      resetScores();
      pendingNewLeg = false;
    }
  };

  const flush = () => {
    if (!currentPid || !currentDarts.length) {
      currentPid = null;
      currentDarts = [];
      currentMeta = null;
      return;
    }
    if (scores[currentPid] == null) scores[currentPid] = startScore;
    const before = Number(currentMeta?.scoreBefore ?? scores[currentPid] ?? startScore) || startScore;
    let after = before;
    let bust = false;
    let finish = false;
    let countedDarts = currentDarts.slice();

    for (let i = 0; i < currentDarts.length; i += 1) {
      const raw = currentDarts[i];
      const value = dartValue(raw);
      const tentative = after - value;
      const lastForFinish = tentative === 0 ? raw : null;
      if (tentative < 0 || tentative === 1 || (tentative === 0 && !canFinishWith(lastForFinish))) {
        bust = true;
        after = before;
        countedDarts = currentDarts.slice(0, i + 1);
        break;
      }
      after = tentative;
      if (after === 0) {
        finish = true;
        countedDarts = currentDarts.slice(0, i + 1);
        break;
      }
    }

    const visitScoreMode = currentDarts.some((raw: any) =>
      raw?.source === "visit_score" || raw?.scoreInputMode === "visit_score"
    );
    const rawVisitScoreInput = currentDarts.find((raw: any) => raw?.visitScoreInput != null)?.visitScoreInput;
    const visitScoreInput = rawVisitScoreInput != null ? rawVisitScoreInput : currentMeta?.visitScoreInput;

    const darts = countedDarts.map((raw) => {
      const parsed = parseReplayDartParts(raw);
      return {
        v: parsed.segment,
        segment: parsed.segment,
        value: parsed.segment,
        mult: parsed.multiplier,
        multiplier: parsed.multiplier,
        label: buildReplayDartLabel(parsed.segment, parsed.multiplier),
        source: raw?.source,
        scoreInputMode: raw?.scoreInputMode,
        visitScoreInput: raw?.visitScoreInput,
        visitScoreSource: raw?.visitScoreSource,
        autoFilled: raw?.autoFilled,
        missingAsMiss: raw?.missingAsMiss,
        x01DoubleIntent: typeof raw?.x01DoubleIntent === "boolean" ? raw.x01DoubleIntent : undefined,
      };
    });

    visits.push({
      idx: visits.length + 1,
      legNo: Number(currentMeta?.legNo ?? currentLegNo) || 1,
      legIndex: Number(currentMeta?.legNo ?? currentLegNo) || 1,
      matchLegNo: Number(currentMeta?.legNo ?? currentLegNo) || 1,
      setNo: Number(currentMeta?.setNo ?? currentSetNo) || 1,
      setIndex: Number(currentMeta?.setNo ?? currentSetNo) || 1,
      legInSet: Number(currentMeta?.legInSet ?? currentLegInSet) || Number(currentMeta?.legNo ?? currentLegNo) || 1,
      playerId: currentPid,
      pid: currentPid,
      darts,
      scoreBefore: before,
      before,
      scoreAfter: after,
      after,
      bust,
      isBust: bust,
      finish,
      isFinish: finish,
      score: bust ? 0 : Math.max(0, before - after),
      scoreInputMode: visitScoreMode ? "visit_score" : currentMeta?.scoreInputMode,
      visitScoreInput,
    });

    scores[currentPid] = after;
    if (finish) pendingNewLeg = true;
    currentPid = null;
    currentDarts = [];
    currentMeta = null;
  };

  for (const raw of arr) {
    let pid = dartPid(raw);
    if (!pid && !hasTaggedPlayers && order.length) {
      pid = order[fallbackVisitIndex % order.length] || "";
      fallbackDartInVisit += 1;
      if (fallbackDartInVisit >= 3) {
        fallbackDartInVisit = 0;
        fallbackVisitIndex += 1;
      }
    }
    if (!pid) continue;

    const rawLeg = explicitLegNo(raw);
    if (rawLeg && rawLeg !== currentLegNo) {
      flush();
      startNextReplayLegIfNeeded(raw);
    } else if (pendingNewLeg) {
      flush();
      startNextReplayLegIfNeeded(raw);
    }

    if (scores[pid] == null) scores[pid] = startScore;
    if (currentPid !== pid || currentDarts.length >= 3) {
      flush();
      if (pendingNewLeg) startNextReplayLegIfNeeded(raw);
      currentPid = pid;
      currentMeta = {
        legNo: explicitLegNo(raw) || currentLegNo,
        setNo: explicitSetNo(raw) || currentSetNo,
        legInSet: explicitLegInSet(raw) || currentLegInSet,
        scoreBefore: raw?.scoreBefore ?? raw?.before ?? raw?.startScore ?? scores[pid] ?? startScore,
        scoreInputMode: raw?.source === "visit_score" || raw?.scoreInputMode === "visit_score" ? "visit_score" : raw?.scoreInputMode,
        visitScoreInput: raw?.visitScoreInput,
      };
    }
    if (raw?.source === "visit_score" || raw?.scoreInputMode === "visit_score") {
      currentMeta = {
        ...(currentMeta || {}),
        scoreInputMode: "visit_score",
        visitScoreInput: raw?.visitScoreInput ?? currentMeta?.visitScoreInput,
      };
    }
    currentDarts.push(raw);
  }
  flush();
  return visits;
}


function buildX01LegsFromReplayVisits(visitsInput: any[], playersInput: any[], opts: any = {}) {
  const visits = Array.isArray(visitsInput) ? visitsInput : [];
  const players = Array.isArray(playersInput) ? playersInput : [];
  if (!visits.length || !players.length) return [];

  const startScore = Math.max(1, Number(opts?.startScore ?? 501) || 501);
  const legsPerSet = Math.max(1, Number(opts?.legsPerSet ?? 1) || 1);
  const playerIds = players.map((p: any) => String(p?.id || p?.playerId || p?.pid || '')).filter(Boolean);

  const groups = new Map<string, any[]>();
  for (const raw of visits) {
    const legNo = Math.max(1, Number(raw?.matchLegNo ?? raw?.legNo ?? raw?.legIndex ?? 1) || 1);
    const setNo = Math.max(1, Number(raw?.setNo ?? raw?.setIndex ?? Math.floor((legNo - 1) / legsPerSet) + 1) || 1);
    const legInSet = Math.max(1, Number(raw?.legInSet ?? raw?.currentLeg ?? ((legNo - 1) % legsPerSet) + 1) || 1);
    const key = `${setNo}:${legInSet}:${legNo}`;
    const arr = groups.get(key) || [];
    arr.push({ ...raw, legNo, matchLegNo: legNo, setNo, legInSet });
    groups.set(key, arr);
  }

  const dartValue = (d: any) => {
    const seg = Number(d?.segment ?? d?.v ?? d?.value ?? 0) || 0;
    const mult = Number(d?.multiplier ?? d?.mult ?? d?.m ?? 0) || 0;
    if (seg === 25 && mult >= 2) return 50;
    return seg > 0 ? seg * Math.max(1, mult || 1) : 0;
  };

  return Array.from(groups.entries())
    .map(([key, rows]) => {
      const first = rows[0] || {};
      const legNo = Math.max(1, Number(first?.legNo ?? 1) || 1);
      const setNo = Math.max(1, Number(first?.setNo ?? Math.floor((legNo - 1) / legsPerSet) + 1) || 1);
      const legInSet = Math.max(1, Number(first?.legInSet ?? ((legNo - 1) % legsPerSet) + 1) || 1);
      const winnerVisit = rows.find((v: any) => !!(v?.finish ?? v?.isFinish) && !(v?.bust ?? v?.isBust)) || null;
      const winnerId = winnerVisit ? String(winnerVisit?.playerId ?? winnerVisit?.pid ?? '') : null;

      const perPlayer: Record<string, any> = {};
      for (const pid of playerIds) {
        const pv = rows.filter((v: any) => String(v?.playerId ?? v?.pid ?? '') === pid);
        let darts = 0;
        let points = 0;
        let bestVisit = 0;
        let bestCheckout = 0;
        let miss = 0;
        let bust = 0;
        let bull = 0;
        let dBull = 0;
        let singles = 0;
        let doubles = 0;
        let triples = 0;
        const scorePerVisit: number[] = [];

        for (const v of pv) {
          const ds = Array.isArray(v?.darts) ? v.darts : [];
          darts += ds.length;
          const visitScore = Number(v?.score ?? ds.reduce((s: number, d: any) => s + dartValue(d), 0)) || 0;
          points += !!(v?.bust ?? v?.isBust) ? 0 : visitScore;
          bestVisit = Math.max(bestVisit, visitScore);
          if (!!(v?.finish ?? v?.isFinish) && !(v?.bust ?? v?.isBust)) {
            bestCheckout = Math.max(bestCheckout, Number(v?.scoreBefore ?? v?.before ?? visitScore) || visitScore);
          }
          if (!!(v?.bust ?? v?.isBust)) bust += 1;
          scorePerVisit.push(visitScore);
          for (const d of ds) {
            const seg = Number(d?.segment ?? d?.v ?? 0) || 0;
            const mult = Number(d?.multiplier ?? d?.mult ?? d?.m ?? 0) || 0;
            if (!seg || mult <= 0) miss += 1;
            else if (seg === 25 && mult >= 2) dBull += 1;
            else if (seg === 25) bull += 1;
            else if (mult >= 3) triples += 1;
            else if (mult === 2) doubles += 1;
            else singles += 1;
          }
        }

        perPlayer[pid] = {
          playerId: pid,
          darts,
          visits: pv.length,
          points,
          avg3: darts ? (points / darts) * 3 : 0,
          bestVisit,
          bestCheckout,
          miss,
          bust,
          bull,
          dBull,
          singles,
          doubles,
          triples,
          scorePerVisit,
        };
      }

      return {
        key,
        legNo,
        legIndex: legNo,
        matchLegNo: legNo,
        setNo,
        setIndex: setNo,
        legInSet,
        winnerId,
        visits: rows,
        perPlayer,
      };
    })
    .sort((a, b) => Number(a.legNo || 0) - Number(b.legNo || 0));
}

function normalizeOutModeForCheckoutReplay(input: any): X01OutModeV3 {
  const s = String(input ?? "")
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (s === "single" || s === "straight" || s === "simple" || s.includes("simple")) return "simple";
  if (s === "master" || s.includes("master")) return "master";
  return "double";
}

function isCheckoutFinishableReplay(score: number, outMode: any): boolean {
  const target = Number(score);
  if (!Number.isFinite(target) || target <= 0 || target > 180) return false;

  const normalizedOutMode = normalizeOutModeForCheckoutReplay(outMode);

  const scoredDarts: Array<{ score: number; multiplier: number; segment: number }> = [];
  for (let segment = 1; segment <= 20; segment += 1) {
    scoredDarts.push({ score: segment, multiplier: 1, segment });
    scoredDarts.push({ score: segment * 2, multiplier: 2, segment });
    scoredDarts.push({ score: segment * 3, multiplier: 3, segment });
  }
  scoredDarts.push({ score: 25, multiplier: 1, segment: 25 });
  scoredDarts.push({ score: 50, multiplier: 2, segment: 25 });

  const canBeLastDart = (dart: { score: number; multiplier: number; segment: number }) => {
    if (normalizedOutMode === "simple") return true;
    if (normalizedOutMode === "master") {
      return dart.multiplier === 2 || dart.multiplier === 3;
    }
    return dart.multiplier === 2;
  };

  // Une tentative de CO existe dès que le score peut être fini en 1, 2 ou 3 fléchettes
  // avec le mode de sortie configuré. Contrairement à l'ancien seuil fixe 170,
  // cela couvre aussi les finishes possibles à 171-180 en sortie simple/master.
  for (const last of scoredDarts) {
    if (!canBeLastDart(last)) continue;
    if (last.score === target) return true;

    for (const first of scoredDarts) {
      if (first.score + last.score === target) return true;
      for (const second of scoredDarts) {
        if (first.score + second.score + last.score === target) return true;
      }
    }
  }

  // Fallback legacy : conserve la compatibilité avec l'adapter existant si celui-ci
  // connaît des contraintes supplémentaires non modélisées ci-dessus.
  return !!extAdaptCheckoutSuggestion({
    score: target,
    dartsLeft: 3,
    outMode: normalizedOutMode,
  });
}

function deriveX01MetricsFromReplayVisits(visits: any[], playerOrder: string[] = [], outModeInput: any = "double") {
  const ids = Array.from(new Set([...(playerOrder || []).map(String), ...(visits || []).map((v: any) => String(v?.playerId || v?.pid || "")).filter(Boolean)]));
  const out: Record<string, any> = {};
  const ensure = (pid: string) => out[pid] || (out[pid] = {
    darts: 0,
    visits: 0,
    points: 0,
    bestVisit: 0,
    bestCheckout: 0,
    hitsS: 0,
    hitsD: 0,
    hitsT: 0,
    miss: 0,
    bull: 0,
    dBull: 0,
    bust: 0,
    h60: 0,
    h100: 0,
    h140: 0,
    h180: 0,
    checkoutHits: 0,
    checkoutAttempts: 0,
    checkoutDarts: 0,
    bySegmentS: {},
    bySegmentD: {},
    bySegmentT: {},
  });
  ids.forEach(ensure);

  for (const v of visits || []) {
    const pid = String(v?.playerId || v?.pid || "");
    if (!pid) continue;
    const m = ensure(pid);
    const darts = Array.isArray(v?.darts) ? v.darts : [];
    m.visits += 1;
    m.darts += darts.length;
    const isBustVisit = !!(v?.bust || v?.isBust);
    for (let dartIdx = 0; dartIdx < darts.length; dartIdx += 1) {
      const d = darts[dartIdx];
      const parsed = parseReplayDartParts(d);
      const seg = parsed.segment;
      const mult = parsed.multiplier;
      // Une fléchette de bust reste un impact réel :
      // ex. DBULL qui bust = DBULL + 1 et bust + 1.
      // On ne la retire donc plus des compteurs de hits.
      if (!seg || mult <= 0) m.miss += 1;
      else if (seg === 25 && mult >= 2) m.dBull += 1;
      else if (seg === 25) m.bull += 1;
      else if (mult >= 3) { m.hitsT += 1; m.bySegmentT[String(seg)] = (m.bySegmentT[String(seg)] || 0) + 1; }
      else if (mult === 2) { m.hitsD += 1; m.bySegmentD[String(seg)] = (m.bySegmentD[String(seg)] || 0) + 1; }
      else { m.hitsS += 1; m.bySegmentS[String(seg)] = (m.bySegmentS[String(seg)] || 0) + 1; }
    }
    const before = Number(v?.scoreBefore ?? v?.before ?? 0) || 0;
    const after = Number(v?.scoreAfter ?? v?.after ?? 0) || 0;
    const bust = !!(v?.bust || v?.isBust);
    const finish = !!(v?.finish || v?.isFinish) || (!bust && after === 0 && before > 0);
    const visitScore = bust ? 0 : Math.max(0, before - after);
    if (bust) m.bust += 1;
    m.points += visitScore;
    m.bestVisit = Math.max(m.bestVisit, visitScore);
    // Buckets X01 attendus à l'écran : classes exclusives.
    // 117 = 100+ uniquement, pas 60+ + 100+.
    if (visitScore >= 180) m.h180 += 1;
    else if (visitScore >= 140) m.h140 += 1;
    else if (visitScore >= 100) m.h100 += 1;
    else if (visitScore >= 60) m.h60 += 1;
    const isCheckoutAttemptVisit = isCheckoutFinishableReplay(before, outModeInput);
    if (isCheckoutAttemptVisit) {
      m.checkoutAttempts += 1;
      m.checkoutDarts += darts.length;
    }
    if (finish) {
      m.checkoutHits += 1;
      m.bestCheckout = Math.max(m.bestCheckout, visitScore);
      // Sécurité legacy : un finish doit toujours compter comme tentative CO,
      // même si un ancien replay ne fournit pas assez de contexte.
      if (!isCheckoutAttemptVisit && m.checkoutAttempts <= 0) {
        m.checkoutAttempts = 1;
        m.checkoutDarts = Math.max(m.checkoutDarts, darts.length);
      }
    }
  }

  for (const pid of Object.keys(out)) {
    const m = out[pid];
    m.avg3 = m.darts > 0 ? (m.points / m.darts) * 3 : 0;
  }
  return out;
}


function isX01MultiContinueConfigForSave(config: any, players: any[]): boolean {
  return (
    String(config?.gameMode || config?.matchMode || "") === "multi" &&
    String(config?.multiFinishMode || "") === "continue_ranking" &&
    Array.isArray(players) &&
    players.length > 2 &&
    !Array.isArray(config?.teams)
  );
}

function buildX01MultiContinueRankingsForSave(
  config: any,
  players: any[],
  state: any,
  finalScores: Record<string, number>,
  existingRankings: any[] = []
) {
  const byId = new Map<string, any>();
  for (const p of players || []) {
    const pid = String(p?.id || "");
    if (pid) byId.set(pid, p);
  }

  const finishOrderRaw: string[] = Array.isArray(state?.finishOrder)
    ? state.finishOrder.map(String)
    : Array.isArray(state?.summary?.finishOrder)
    ? state.summary.finishOrder.map(String)
    : [];

  const orderedIds: string[] = [];
  for (const raw of finishOrderRaw) {
    const pid = String(raw || "");
    if (!pid || !byId.has(pid) || orderedIds.includes(pid)) continue;
    orderedIds.push(pid);
  }

  // Fallback défensif : si l'ancien moteur a déjà créé un ranking explicite,
  // on le respecte uniquement s'il porte un vrai ordre de classement.
  if (!orderedIds.length && Array.isArray(existingRankings)) {
    const orderedRows = existingRankings
      .map((r: any, i: number) => ({
        id: String(r?.id ?? r?.playerId ?? r?.profileId ?? r?.pid ?? ""),
        rank: Number(r?.finalRank ?? r?.rank ?? r?.position ?? r?.place ?? i + 1),
      }))
      .filter((r: any) => r.id && byId.has(r.id));
    if (orderedRows.length) {
      orderedRows
        .sort((a: any, b: any) => a.rank - b.rank)
        .forEach((r: any) => {
          if (!orderedIds.includes(r.id)) orderedIds.push(r.id);
        });
    }
  }

  const missing = (players || [])
    .map((p: any) => String(p?.id || ""))
    .filter((pid: string) => pid && !orderedIds.includes(pid))
    .sort((a: string, b: string) => {
      const sa = Number(finalScores?.[a]);
      const sb = Number(finalScores?.[b]);
      if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) return sa - sb;
      return 0;
    });

  orderedIds.push(...missing);

  return orderedIds.map((pid, idx) => {
    const p = byId.get(pid);
    const remainingRaw = Number(finalScores?.[pid]);
    const remaining = Number.isFinite(remainingRaw)
      ? Math.max(0, remainingRaw)
      : Math.max(0, Number(config?.startScore ?? 501) || 501);
    return {
      id: pid,
      playerId: pid,
      name: String(p?.name || pid),
      rank: idx + 1,
      position: idx + 1,
      finalRank: idx + 1,
      legsWon: idx === 0 ? 1 : 0,
      setsWon: idx === 0 ? 1 : 0,
      score: remaining,
      remaining,
      finalScore: remaining,
      scoreRemaining: remaining,
    };
  });
}

function buildFinalStateForX01HistorySave(args: {
  config: any;
  state: any;
  summary: any;
  finalScores: Record<string, number>;
  rankings: any[];
  winnerId: string | null;
  winnerName: string | null;
  finishOrder: string[];
  matchId: string;
}) {
  const { config, state, summary, finalScores, rankings, winnerId, winnerName, finishOrder, matchId } = args;
  return {
    matchId,
    currentSet: Number(state?.currentSet ?? 1) || 1,
    currentLeg: Number(state?.currentLeg ?? 1) || 1,
    throwOrder: Array.isArray(state?.throwOrder) ? state.throwOrder : (config?.players || []).map((p: any) => p?.id).filter(Boolean),
    activePlayer: winnerId ?? state?.activePlayer ?? null,
    scores: finalScores,
    finalScores,
    remainingScores: finalScores,
    legsWon: state?.timerResult ? {...state.legsWon} : Object.fromEntries((config?.players || []).map((p: any) => [String(p?.id || ""), String(p?.id || "") === String(winnerId || "") ? 1 : 0]).filter(([id]: any) => !!id)),
    setsWon: state?.timerResult ? {...state.setsWon} : Object.fromEntries((config?.players || []).map((p: any) => [String(p?.id || ""), String(p?.id || "") === String(winnerId || "") ? 1 : 0]).filter(([id]: any) => !!id)),
    ...(state?.timerResult?{timerResult:state.timerResult,timerEvent:state.timerEvent,teamLegsWon:state.teamLegsWon,teamSetsWon:state.teamSetsWon}:{}),
    status: "match_end",
    finishOrder,
    lastLegWinnerId: winnerId,
    lastWinnerId: winnerId,
    lastWinningPlayerId: winnerId,
    winnerId,
    summary: {
      ...(summary || {}),
      rankings,
      winnerId,
      winnerName,
      finalScores,
      remainingScores: finalScores,
      scores: finalScores,
      finishOrder,
      finished: true,
    },
  };
}

function saveX01V3MatchToHistory({
  config,
  state,
  scores,
  liveStatsByPlayer,
  historyId,
  darts: replayDarts,
  x01Diagnostics,
}: X01V3HistoryPayload) {
  const players = Array.isArray((config as any)?.players) ? (config as any).players : [];
  const isOnlineMatch = isX01OnlineRecord(config);
  const onlineLobbyCode = String((config as any)?.lobbyCode || (config as any)?.lobby_code || "").trim().toUpperCase() || null;
  const playerOrderForReplay = (players as any[]).map((p: any) => String(p?.id || "")).filter(Boolean);
  const replayVisits = buildReplayVisitsForX01History(
    replayDarts,
    playerOrderForReplay,
    config.startScore ?? 501,
    (config as any).outMode ?? (config as any).checkoutMode ?? (config as any).doubleOutMode ?? "double", config, state
  );
  const replayMetricsByPlayer = deriveX01MetricsFromReplayVisits(replayVisits, playerOrderForReplay, (config as any).outMode ?? (config as any).checkoutMode ?? (config as any).doubleOutMode ?? "double");
  const replayLegs = buildX01LegsFromReplayVisits(replayVisits, players as any[], {
    startScore: config.startScore ?? 501,
    legsPerSet: (config as any)?.legsPerSet ?? 1,
  });

  const scoreInputDefaultMethodForHistory = sanitizeScoreInputMethod((config as any)?.scoreInputDefaultMethod, { allowVisitScore: true });
  const isVisitScoreInputForHistory =
    scoreInputDefaultMethodForHistory === "visit_score" ||
    (Array.isArray(replayDarts) && replayDarts.some((d: any) => d?.source === "visit_score" || d?.scoreInputMode === "visit_score")) ||
    (Array.isArray(replayVisits) && replayVisits.some((v: any) => v?.scoreInputMode === "visit_score"));
  const statsDetailAvailableForHistory = !isVisitScoreInputForHistory;

  // ✅ ONLINE/X01 safety: when the saved replay contains a single completed leg,
  // store it as a simple match even if the live online config had legsPerSet/setsToWin > 1.
  // This prevents broken online saves from becoming "leg 2 playing" with setsWon = 0.
  const replayLegCountForSave = Array.isArray(replayLegs) ? replayLegs.length : 0;
  const effectiveSavedLegsPerSet = replayLegCountForSave <= 1 && !state?.timerResult ? 1 : Math.max(1, Number((config as any)?.legsPerSet ?? 1) || 1);
  const effectiveSavedSetsToWin = replayLegCountForSave <= 1 && !state?.timerResult ? 1 : Math.max(1, Number((config as any)?.setsToWin ?? 1) || 1);

  const x01StartScoreForHistory = Number((config as any)?.x01StartScore ?? config.startScore ?? 501) || 501;
  const x01HasTeamsForHistory = Array.isArray((config as any)?.teams) && (config as any).teams.length > 0;
  const x01VariantForHistory =
    (isOnlineMatch && !x01HasTeamsForHistory && players.length === 2 ? "duo" : null) ||
    (config as any)?.x01Variant ||
    (x01HasTeamsForHistory || (config as any)?.gameMode === "teams" || (config as any)?.matchMode === "teams"
      ? "team"
      : (config as any)?.gameMode === "multi" || (config as any)?.matchMode === "multi" || players.length > 2
      ? "multi"
      : players.length === 2
      ? "duo"
      : "solo");
  const rawVictoryModeForHistory = String((config as any)?.matchFormat?.type ?? (config as any)?.matchVictoryMode ?? (config as any)?.victoryMode ?? "best_of").toLowerCase();
  const matchVictoryModeForHistory = rawVictoryModeForHistory.includes("first") ? "first_to" : "best_of";
  const rawMatchFormatUnitForHistory = String((config as any)?.matchFormat?.unit ?? "sets").toLowerCase();
  const matchFormatUnitForHistory = rawMatchFormatUnitForHistory.includes("leg") ? "legs" : "sets";
  const matchFormatForHistory = {
    type: matchVictoryModeForHistory,
    target: effectiveSavedSetsToWin,
    unit: matchFormatUnitForHistory as "sets" | "legs",
  };

  // Source de vérité des scores finaux : le replay/visitHistory, pas state.scores.
  // Après un checkout, le moteur peut déjà avoir préparé la manche suivante et remettre
  // state.scores à startScore. En sauvegarde/historique, cela réattribue ensuite les
  // scores restants aux mauvais joueurs ou affiche tous les joueurs à 301.
  const finalRemainingFromReplay: Record<string, number> = {};
  for (const p of players as any[]) {
    const pid = String(p?.id || "");
    if (!pid) continue;
    finalRemainingFromReplay[pid] = Number(config.startScore ?? 501) || 501;
  }
  for (const v of Array.isArray(replayVisits) ? replayVisits : []) {
    const pid = String(v?.playerId ?? v?.pid ?? "");
    if (!pid) continue;
    const after = Number(v?.scoreAfter ?? v?.after);
    if (Number.isFinite(after)) finalRemainingFromReplay[pid] = Math.max(0, after);
  }

  if(state?.timerResult) Object.assign(finalRemainingFromReplay,state.scores);

  const matchId =
    historyId ||
    state?.matchId ||
    `x01v3-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const createdAt = state?.createdAt || Date.now();

  // -------------------------
  // Maps compatibles Summary
  // -------------------------
  const avg3ByPlayer: Record<string, number> = {};
  const bestVisitByPlayer: Record<string, number> = {};
  const bestCheckoutByPlayer: Record<string, number> = {};
  const perPlayer: any[] = [];
  const detailedByPlayer: Record<string, any> = {};

  // -------------------------
  // Maps pour reconstruire un LegacyLegResult (summary.legacy)
  // -------------------------
  const legacyRemaining: Record<string, number> = {};
  const legacyDarts: Record<string, number> = {};
  const legacyVisits: Record<string, number> = {};
  const legacyAvg3: Record<string, number> = {};
  const legacyBestVisit: Record<string, number> = {};
  const legacyBestCheckout: Record<string, number> = {};
  const legacyDoubles: Record<string, number> = {};
  const legacyTriples: Record<string, number> = {};
  const legacySingles: Record<string, number> = {};
  const legacyBulls: Record<string, number> = {};
  const legacyDbulls: Record<string, number> = {};
  const legacyMiss: Record<string, number> = {};
  const legacyBust: Record<string, number> = {};
  const legacyPoints: Record<string, number> = {};
  const legacyH60: Record<string, number> = {};
  const legacyH100: Record<string, number> = {};
  const legacyH140: Record<string, number> = {};
  const legacyH180: Record<string, number> = {};
  const legacyCheckoutHits: Record<string, number> = {};
  const legacyCheckoutAttempts: Record<string, number> = {};
  const legacyHitsBySector: Record<string, Record<string, number>> = {};

  let winnerId: string | null = null;

  // -------------------------
  // Stats détaillées par joueur
  // -------------------------
  for (const p of players as any[]) {
    const pid = p.id as string;
    const live = (liveStatsByPlayer && liveStatsByPlayer[pid]) || {};
    const startScore = config.startScore ?? 501;
    const scoreNowRaw = Number(finalRemainingFromReplay[pid]);
    const scoreNow = Number.isFinite(scoreNowRaw) ? scoreNowRaw : (scores[pid] ?? startScore);
    const scored = startScore - scoreNow;

    const replayMetricAtTop = replayMetricsByPlayer[pid] || null;
    const dartsThrown = replayMetricAtTop?.darts ?? live.dartsThrown ?? live.darts ?? 0;

    let avg3 = 0;
    if (replayMetricAtTop) {
      avg3 = replayMetricAtTop.avg3 || 0;
    } else if (dartsThrown > 0 && scored > 0) {
      avg3 = (scored / dartsThrown) * 3;
    }

    const bestVisit = replayMetricAtTop?.bestVisit ?? live.bestVisit ?? 0;
    const bestCheckout = replayMetricAtTop?.bestCheckout ?? live.bestCheckout ?? 0;

    avg3ByPlayer[pid] = avg3;
    bestVisitByPlayer[pid] = bestVisit;
    bestCheckoutByPlayer[pid] = bestCheckout;

    // 🔍 Stats détaillées (hits S/D/T, miss, bull, etc.)
    // V6 : le moteur ne remonte pas toujours S/D/T par joueur.
    // On complète donc depuis replayDarts, maintenant tagués avec playerId.
    const liveDetail = extractDetailedStatsFromLive(live);
    const replayDetail = extractDetailedStatsFromReplayDarts(replayDarts, pid, players.length, players.map((x: any) => String(x.id)));
    const replayMetric = replayMetricsByPlayer[pid] || null;
    const detail = replayMetric
      ? {
          ...mergeDetailedStats(liveDetail, replayDetail),
          darts: replayMetric.darts,
          hitsS: replayMetric.hitsS,
          hitsD: replayMetric.hitsD,
          hitsT: replayMetric.hitsT,
          miss: replayMetric.miss,
          bull: replayMetric.bull,
          dBull: replayMetric.dBull,
          bust: replayMetric.bust,
          avgCheckoutDarts: replayMetric.checkoutDarts,
          dartsCheckout: replayMetric.checkoutDarts,
          bySegmentS: replayMetric.bySegmentS,
          bySegmentD: replayMetric.bySegmentD,
          bySegmentT: replayMetric.bySegmentT,
        }
      : mergeDetailedStats(liveDetail, replayDetail);
    detailedByPlayer[pid] = {
      ...detail,
      remaining: scoreNow,
      finalScore: scoreNow,
      scoreRemaining: scoreNow,
    };

    // Reformatage compatible V2/V1 pour StatsHub et tous les dashboards
    const segments = {
      S: detail.bySegmentS,
      D: detail.bySegmentD,
      T: detail.bySegmentT,
    };

    const hits = {
      S: detail.hitsS,
      D: detail.hitsD,
      T: detail.hitsT,
      M: detail.miss,
    };

    perPlayer.push({
      playerId: pid,
      dartSetId: (p as any).dartSetId ?? null,
      dartPresetId: (p as any).dartPresetId ?? null,
    
      avg3,
      bestVisit,
      bestCheckout,
      darts: detail.darts,
      hits,
      singles: detail.hitsS,
      misses: detail.miss,
      miss: detail.miss,
      bull: detail.bull,
      bulls: detail.bull,
      dBull: detail.dBull,
      dbulls: detail.dBull,
      bullsEye: detail.dBull,
      bust: detail.bust,
      busts: detail.bust,
      h60: legacyH60[pid] || replayMetric?.h60 || 0,
      h100: legacyH100[pid] || replayMetric?.h100 || 0,
      h140: legacyH140[pid] || replayMetric?.h140 || 0,
      h180: legacyH180[pid] || replayMetric?.h180 || 0,
      avgCheckoutDarts: replayMetric?.checkoutDarts ?? 0,
      dartsCheckout: replayMetric?.checkoutDarts ?? 0,
      checkoutHits: replayMetric?.checkoutHits ?? 0,
      checkoutAttempts: replayMetric?.checkoutAttempts ?? 0,
      segments,
    });

    // -------------------------
    // Remplissage des maps "legacy" pour l'écran Historique détaillé
    // -------------------------
    legacyRemaining[pid] = scoreNow;
    legacyDarts[pid] = detail.darts;
    legacyVisits[pid] = replayMetric?.visits ?? (detail.darts ? Math.ceil(detail.darts / 3) : 0);
    legacyAvg3[pid] = avg3;
    legacyBestVisit[pid] = bestVisit;
    legacyBestCheckout[pid] = bestCheckout;

    legacySingles[pid] = detail.hitsS;
    legacyDoubles[pid] = detail.hitsD;
    legacyTriples[pid] = detail.hitsT;
    legacyBulls[pid] = detail.bull ?? 0;
    legacyDbulls[pid] = detail.dBull ?? 0;
    legacyMiss[pid] = detail.miss ?? 0;
    legacyBust[pid] = detail.bust ?? 0;
    legacyPoints[pid] = replayMetric?.points ?? (scored > 0 ? scored : 0);

    const scorePerVisitLive = Array.isArray(live?.scorePerVisit) ? live.scorePerVisit : [];
    const scorePerVisitReplay = (replayVisits || [])
      .filter((v: any) => String(v?.playerId || v?.pid || "") === String(pid))
      .map((v: any) => Number(v?.score || 0) || 0);
    const scorePerVisit = scorePerVisitReplay.length ? scorePerVisitReplay : scorePerVisitLive;
    // Buckets affichés = classes exclusives : 60-99 / 100-139 / 140-179 / 180.
    // IMPORTANT : les champs replayMetric.h60/h100 venant d'anciens calculs peuvent exister à 0
    // et masquer les vraies volées. On recalcule donc toujours depuis scorePerVisit dès qu'il existe.
    const scoreBandSource = scorePerVisit.length
      ? scorePerVisit
      : [
          replayMetric?.h60 ? 60 : null,
          replayMetric?.h100 ? 100 : null,
          replayMetric?.h140 ? 140 : null,
          replayMetric?.h180 ? 180 : null,
        ].filter((x: any) => x != null);
    legacyH60[pid] = scoreBandSource.filter((v: any) => { const n = Number(v) || 0; return n >= 60 && n < 100; }).length;
    legacyH100[pid] = scoreBandSource.filter((v: any) => { const n = Number(v) || 0; return n >= 100 && n < 140; }).length;
    legacyH140[pid] = scoreBandSource.filter((v: any) => { const n = Number(v) || 0; return n >= 140 && n < 180; }).length;
    legacyH180[pid] = scoreBandSource.filter((v: any) => Number(v) === 180).length;
    legacyCheckoutHits[pid] = replayMetric?.checkoutHits ?? (bestCheckout > 0 ? 1 : numOr0(live?.checkoutHits, live?.coHits));
    legacyCheckoutAttempts[pid] = replayMetric?.checkoutAttempts ?? Math.max(
      legacyCheckoutHits[pid],
      numOr0(live?.checkoutAttempts, live?.coAttempts, live?.coAtt)
    );

    // hits par secteur combinés (S + D + T + BULL / DBULL + MISS)
    const sectorMap: Record<string, number> = {};

    for (const [seg, v] of Object.entries(detail.bySegmentS || {})) {
      const k = String(seg);
      sectorMap[k] = (sectorMap[k] || 0) + Number(v || 0);
    }
    for (const [seg, v] of Object.entries(detail.bySegmentD || {})) {
      const k = String(seg);
      sectorMap[k] = (sectorMap[k] || 0) + Number(v || 0);
    }
    for (const [seg, v] of Object.entries(detail.bySegmentT || {})) {
      const k = String(seg);
      sectorMap[k] = (sectorMap[k] || 0) + Number(v || 0);
    }

    if (detail.bull) {
      sectorMap["OB"] = (sectorMap["OB"] || 0) + detail.bull;
    }
    if (detail.dBull) {
      sectorMap["IB"] = (sectorMap["IB"] || 0) + detail.dBull;
    }
    if (detail.miss) {
      sectorMap["MISS"] = (sectorMap["MISS"] || 0) + detail.miss;
    }

    legacyHitsBySector[pid] = sectorMap;

    // Gagnant simple : score à 0
    if (scoreNow === 0 && !winnerId) {
      winnerId = pid;
    }
  }


  // ✅ Les buckets et checkout doivent être finalisés après le recalcul depuis les volées.
  // Le push perPlayer arrive plus haut pour garder la structure existante, puis on remet ici
  // les valeurs définitives, sinon les pages Stats/History peuvent afficher 0 partout.
  for (const row of perPlayer as any[]) {
    const pid = String(row?.playerId || "");
    if (!pid) continue;
    row.h60 = legacyH60[pid] || 0;
    row.h100 = legacyH100[pid] || 0;
    row.h140 = legacyH140[pid] || 0;
    row.h180 = legacyH180[pid] || 0;
    row.checkoutHits = legacyCheckoutHits[pid] || 0;
    row.checkoutAttempts = legacyCheckoutAttempts[pid] || 0;
    row.dartsCheckout = replayMetricsByPlayer[pid]?.checkoutDarts ?? row.dartsCheckout ?? 0;
    row.avgCheckoutDarts = replayMetricsByPlayer[pid]?.checkoutDarts ?? row.avgCheckoutDarts ?? 0;
  }

  // -------------------------
  // On récupère ce que le moteur a déjà mis dans state.summary :
  // - rankings (avec legsWon / setsWon)
  // - game (legsPerSet / setsToWin / startScore...)
  // - winnerName éventuel
  // -------------------------
  const engineSummary: any = (state as any).summary || {};
  let rankings: any[] = Array.isArray(engineSummary.rankings)
    ? engineSummary.rankings
    : [];

  const timedResult = state?.timerResult;
  const isMultiContinueSave = !timedResult && isX01MultiContinueConfigForSave(config as any, players as any[]);
  const finishOrderFromState: string[] = Array.isArray((state as any)?.finishOrder)
    ? ((state as any).finishOrder as any[]).map(String).filter(Boolean)
    : Array.isArray(engineSummary.finishOrder)
    ? (engineSummary.finishOrder as any[]).map(String).filter(Boolean)
    : [];

  if (isMultiContinueSave && finishOrderFromState.length) {
    rankings = buildX01MultiContinueRankingsForSave(
      config as any,
      players as any[],
      state as any,
      finalRemainingFromReplay,
      rankings
    );
    winnerId = rankings[0]?.id ?? winnerId;
  }

  if(timedResult) winnerId=timedResult.winnerPlayerId;
  const engineGame = engineSummary.game || {};

  const winnerName =
    (rankings[0]?.id && rankings[0]?.id === winnerId ? rankings[0]?.name : null) ||
    engineSummary.winnerName ||
    (players.find((p: any) => p.id === winnerId)?.name ?? null);

  // -------------------------
  // EXTRACTION LEGS / SETS / SCORE FINAL
  // -------------------------

  // maps issus de l'état moteur (souvent "dernier set")
  const legsMapState = (state as any).legsWon ?? {};
  const setsMapState = (state as any).setsWon ?? {};

  const legsByPlayer: Record<string, number> = {};
  const setsByPlayer: Record<string, number> = {};
  const legsPlayedByPlayer: Record<string, number> = {};
  const setsPlayedByPlayer: Record<string, number> = {};

  // Base : ce que dit l'état moteur
  players.forEach((p: any) => {
    const pid = p.id as string;
    legsByPlayer[pid] = Number(legsMapState[pid] ?? 0);
    setsByPlayer[pid] = Number(setsMapState[pid] ?? 0);
  });

  // Enrichissement avec engineSummary.rankings (totaux legs/sets gagnés + joués)
  for (const r of rankings as any[]) {
    const pid =
      r.playerId ?? r.id ?? r.pid ?? r.player_id ?? undefined;
    if (!pid) continue;

    // legs gagnés / perdus / joués
    const legsWon = numOr0(
      r.legsWon,
      r.legs_won,
      r.legs,
      r.wonLegs,
      r.legs_for
    );
    const legsLost = numOr0(
      r.legsLost,
      r.legs_lost,
      r.legsAgainst,
      r.lostLegs,
      r.legs_against
    );
    const legsPlayed = numOr0(
      r.legsPlayed,
      r.legs_played,
      legsWon + legsLost
    );

    // sets gagnés / perdus / joués
    const setsWon = numOr0(
      r.setsWon,
      r.sets_won,
      r.sets,
      r.wonSets,
      r.sets_for
    );
    const setsLost = numOr0(
      r.setsLost,
      r.sets_lost,
      r.setsAgainst,
      r.lostSets,
      r.sets_against
    );
    const setsPlayed = numOr0(
      r.setsPlayed,
      r.sets_played,
      setsWon + setsLost
    );

    // On prend le max entre ce que dit l'état et ce que dit le ranking
    if (legsWon > (legsByPlayer[pid] ?? 0)) {
      legsByPlayer[pid] = legsWon;
    }
    if (setsWon > (setsByPlayer[pid] ?? 0)) {
      setsByPlayer[pid] = setsWon;
    }

    if (legsPlayed > 0) {
      legsPlayedByPlayer[pid] = legsPlayed;
    }
    if (setsPlayed > 0) {
      setsPlayedByPlayer[pid] = setsPlayed;
    }

    // On pousse aussi ces infos dans detailedByPlayer pour usage futur
    detailedByPlayer[pid] = {
      ...(detailedByPlayer[pid] || {}),
      legsWonTotal: legsWon,
      legsPlayedTotal: legsPlayed,
      setsWonTotal: setsWon,
      setsPlayedTotal: setsPlayed,
    };
  }

  // Source de vérité complémentaire : replayLegs / legDetails.
  // Les anciens états pouvaient ne stocker que match gagné/perdu (1-0), alors que
  // le vrai score de match doit être le nombre de SETS remportés (2-0 / 2-1).
  const replayLegRowsForScore = Array.isArray(replayLegs) ? replayLegs : [];
  if (replayLegRowsForScore.length > 0) {
    const replayLegsByPlayer: Record<string, number> = {};
    const replaySetsByPlayer: Record<string, number> = {};
    const setGroups: Record<string, Record<string, number>> = {};
    for (const p of players as any[]) {
      const pid = String(p?.id || "");
      if (!pid) continue;
      replayLegsByPlayer[pid] = 0;
      replaySetsByPlayer[pid] = 0;
    }
    const legsPerSetForReplay = Math.max(1, Number((config as any)?.legsPerSet ?? 1) || 1);
    for (let i = 0; i < replayLegRowsForScore.length; i += 1) {
      const leg: any = replayLegRowsForScore[i];
      const winnerId = String(leg?.winnerId ?? leg?.winner ?? "");
      if (!winnerId) continue;
      const pid = (players as any[]).find((p: any) => String(p?.id) === winnerId)?.id || winnerId;
      replayLegsByPlayer[pid] = (replayLegsByPlayer[pid] || 0) + 1;
      const legNo = Math.max(1, Number(leg?.matchLegNo ?? leg?.legNo ?? leg?.legIndex ?? i + 1) || i + 1);
      const setNo = Math.max(1, Number(leg?.setNo ?? leg?.setIndex ?? Math.floor((legNo - 1) / legsPerSetForReplay) + 1) || 1);
      const key = String(setNo);
      if (!setGroups[key]) setGroups[key] = {};
      setGroups[key][pid] = (setGroups[key][pid] || 0) + 1;
    }
    for (const group of Object.values(setGroups)) {
      const entries = Object.entries(group).sort((a, b) => b[1] - a[1]);
      if (!entries.length) continue;
      const [setWinnerId] = entries[0];
      replaySetsByPlayer[setWinnerId] = (replaySetsByPlayer[setWinnerId] || 0) + 1;
    }
    const replayLegTotal = Object.values(replayLegsByPlayer).reduce((sum, v) => sum + (Number(v) || 0), 0);
    const replaySetTotal = Object.values(replaySetsByPlayer).reduce((sum, v) => sum + (Number(v) || 0), 0);
    if (replayLegTotal > 0) {
      for (const [pid, val] of Object.entries(replayLegsByPlayer)) {
        legsByPlayer[pid] = Number(val) || 0;
        legsPlayedByPlayer[pid] = replayLegTotal;
      }
    }
    if (replaySetTotal > 0 && !timedResult) {
      for (const [pid, val] of Object.entries(replaySetsByPlayer)) {
        setsByPlayer[pid] = Number(val) || 0;
        setsPlayedByPlayer[pid] = replaySetTotal;
      }
    }
  }

  if(timedResult){
    for(const p of players as any[]){
      setsByPlayer[p.id]=Number(state.setsWon?.[p.id]??0);
      setsPlayedByPlayer[p.id]=Object.values(state.setsWon??{}).reduce((a:number,b:any)=>a+Number(b||0),0);
    }
  }

  // Score final DUEL (ex : 2–1)
  let matchScore: { [pid: string]: number } = {};
  if (players.length === 2) {
    matchScore = {
      [players[0].id]: setsByPlayer[players[0].id] || 0,
      [players[1].id]: setsByPlayer[players[1].id] || 0,
    };
  } else {
    // multi-joueurs : classement par sets puis legs
    const sorted = [...players].sort((a, b) => {
      const sa = setsByPlayer[a.id] ?? 0;
      const sb = setsByPlayer[b.id] ?? 0;
      if (sb !== sa) return sb - sa;
      const la = legsByPlayer[a.id] ?? 0;
      const lb = legsByPlayer[b.id] ?? 0;
      return lb - la;
    });

    matchScore = {};
    sorted.forEach((p, idx) => {
      matchScore[p.id] = idx + 1; // 1er / 2e / 3e...
    });
  }

  const teamsForHistory = Array.isArray((config as any)?.teams) ? ((config as any).teams as any[]) : [];
  const isTeamsHistoryMode = teamsForHistory.length >= 2;
  const teamSummaries = isTeamsHistoryMode
    ? teamsForHistory.map((team: any) => {
        const ids: string[] = Array.isArray(team?.players) ? team.players.map(String) : [];
        const legScore = Number((state as any)?.teamLegsWon?.[String(team?.id || team?.name || "")] ?? 0) || 0;
        const setScore = Number((state as any)?.teamSetsWon?.[String(team?.id || team?.name || "")] ?? 0) || 0;
        const score = setScore > 0 ? setScore : legScore;
        const points = ids.reduce((sum: number, pid: string) => sum + Number(legacyPoints?.[pid] || 0), 0);
        const darts = ids.reduce((sum: number, pid: string) => sum + Number(legacyDarts?.[pid] || 0), 0);
        return {
          id: String(team?.id || team?.name || ""),
          name: String(team?.name || "Équipe"),
          color: team?.color || null,
          logoDataUrl: team?.logoDataUrl || team?.avatarUrl || null,
          avatarUrl: team?.avatarUrl || team?.logoDataUrl || null,
          playerIds: ids,
          score: Math.max(0, Math.round(Number(score) || 0)),
          matchScore: Math.max(0, Math.round(Number(score) || 0)),
          legsWon: legScore,
          setsWon: setScore,
          points,
          darts,
          avg3: darts > 0 ? (points / darts) * 3 : 0,
          isWinner: timedResult ? String(team?.id)===timedResult.winnerSideId : winnerId ? ids.includes(String(winnerId)) : false,
        };
      })
    : [];
  const maxTeamScore = teamSummaries.length ? Math.max(0, ...teamSummaries.map((t: any) => Number(t.score) || 0)) : 0;
  for (const t of teamSummaries as any[]) {
    if (!timedResult && !t.isWinner && maxTeamScore > 0 && Number(t.score || 0) === maxTeamScore) t.isWinner = true;
  }
  const winningTeamSummary = teamSummaries.find((t: any) => !!t.isWinner) || null;
  const teamWinnerName = winningTeamSummary?.name || null;
  const teamScores = Object.fromEntries(teamSummaries.map((t: any) => [t.id, t.score]));
  const teamLegsWon = Object.fromEntries(teamSummaries.map((t: any) => [t.id, Number(t.legsWon || 0)]));
  const teamSetsWon = Object.fromEntries(teamSummaries.map((t: any) => [t.id, Number(t.setsWon || 0)]));
  const teamWinnerId = winningTeamSummary?.id || null;

  // -------------------------
  // Objet legacy compatible avec l'ancien écran détaillé X01
  // -------------------------
  const legacy: any = {
    legNo: 1,
    winnerId,
    finishedAt: createdAt,
    remaining: legacyRemaining,
    darts: legacyDarts,
    visits: legacyVisits,
    avg3: legacyAvg3,
    bestVisit: legacyBestVisit,
    bestCheckout: legacyBestCheckout,
    singles: legacySingles,
    doubles: legacyDoubles,
    triples: legacyTriples,
    bulls: legacyBulls,
    dbulls: legacyDbulls,
    misses: legacyMiss,
    busts: legacyBust,
    points: legacyPoints,
    h60: legacyH60,
    h100: legacyH100,
    h140: legacyH140,
    h180: legacyH180,
    checkoutHits: legacyCheckoutHits,
    checkoutAttempts: legacyCheckoutAttempts,
    hitsBySector: legacyHitsBySector,
    visitHistory: replayVisits,
    visitsHistory: replayVisits,
    scoreInputMethod: scoreInputDefaultMethodForHistory,
    scoreInputMode: scoreInputDefaultMethodForHistory,
    isVisitScoreInput: isVisitScoreInputForHistory,
    statsDetailAvailable: statsDetailAvailableForHistory,
    hideSegmentStats: isVisitScoreInputForHistory,
    // Les buckets 60+/100+/140+/180 ne sont pas reconstruits ici,
    // ils resteront à 0 faute de détail par volée (option future).
  };

  // -------------------------
  // Summary.players : shape attendu par X01End / buildPerPlayerMetrics
  // -------------------------
  const summaryPlayers: Record<string, any> = {};
  for (const p of players as any[]) {
    const pid = p.id as string;
    const darts = legacyDarts[pid] || 0;
    const visits = legacyVisits[pid] || (darts ? Math.ceil(darts / 3) : 0);
    const points = legacyPoints[pid] || 0;

    summaryPlayers[pid] = {
      id: pid,
      name: p.name,
      avg3: avg3ByPlayer[pid] ?? 0,
      bestVisit: bestVisitByPlayer[pid] ?? 0,
      bestCheckout: bestCheckoutByPlayer[pid] ?? 0,
      darts,
      visits,
      _sumPoints: points,
      _sumDarts: darts,
      _sumVisits: visits || undefined,
      matches: 1,
      legs: legsPlayedByPlayer[pid] || 1,
      remaining: legacyRemaining[pid] ?? 0,
      finalScore: legacyRemaining[pid] ?? 0,
      scoreRemaining: legacyRemaining[pid] ?? 0,
      avgCheckoutDarts: replayMetricsByPlayer[pid]?.checkoutDarts ?? 0,
      dartsCheckout: replayMetricsByPlayer[pid]?.checkoutDarts ?? 0,
      checkoutHits: legacyCheckoutHits[pid] || 0,
      checkoutAttempts: legacyCheckoutAttempts[pid] || 0,
      buckets: {
        "60+": legacyH60[pid] || 0,
        "100+": legacyH100[pid] || 0,
        "140+": legacyH140[pid] || 0,
        "180": legacyH180[pid] || 0,
      },
      updatedAt: createdAt,
    };
  }

  const finalScoresForHistory: Record<string, number> = timedResult ? {...state.scores} : { ...legacyRemaining };
  const finishOrderForHistory = isMultiContinueSave
    ? rankings
        .filter((r: any) => Number(r?.remaining ?? r?.finalScore ?? r?.score) === 0)
        .map((r: any) => String(r?.id ?? r?.playerId ?? r?.profileId ?? ""))
        .filter(Boolean)
    : finishOrderFromState;

  // Optional analytics must never prevent the authoritative match save.
  let proDoubleStatsV1: ReturnType<typeof buildArchivedDoubleStats>;
  try { proDoubleStatsV1 = buildArchivedDoubleStats(config, state, replayDarts || [], parseReplayDartParts); }
  catch (err) { console.warn('[X01] PRO double projection unavailable', err); }
  let proMatchReportV1: ReturnType<typeof buildArchivedX01ProMatchReport>;
  try { proMatchReportV1 = buildArchivedX01ProMatchReport(config, state, replayDarts || [], parseReplayDartParts, new Date(createdAt).toISOString()); }
  catch (err) { console.warn('[X01] PRO match report unavailable', err); }
  let x01AchievementsV1: {version:1;byPlayer:ReturnType<typeof countAchievementEvents>;scoreRange:1}|undefined;
  try {
    const model=buildFloatingStats(config,state,replayDarts||[],parseReplayDartParts);
    const byPlayer=countAchievementEvents(achievementsFromLegs(model.legs,config));
    for(const l of model.legs)for(const v of l.visits)if(!byPlayer[v.playerId])byPlayer[v.playerId]={};
    if(Object.keys(byPlayer).length)x01AchievementsV1={version:1,byPlayer,scoreRange:1};
  } catch(error) {console.warn("[X01] achievement stats unavailable",error);}
  const summary = {
    ...engineSummary,
    x01AchievementsV1,
    ...(timedResult?{timerResult:timedResult,terminationReason:timedResult.reason}:{}),
    proDoubleStatsV1,
    proMatchReportV1,

    kind: "x01" as const,
    scoreInputMethod: scoreInputDefaultMethodForHistory,
    scoreInputMode: scoreInputDefaultMethodForHistory,
    isVisitScoreInput: isVisitScoreInputForHistory,
    statsDetailAvailable: statsDetailAvailableForHistory,
    hideSegmentStats: isVisitScoreInputForHistory,
    matchId,
    x01StartScore: x01StartScoreForHistory,
    startScore: x01StartScoreForHistory,
    x01Variant: x01VariantForHistory,
    matchVictoryMode: matchVictoryModeForHistory,
    victoryMode: matchVictoryModeForHistory,
    matchFormat: matchFormatForHistory,
    inMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    outMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    x01InMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    x01OutMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    online: isOnlineMatch,
    onlineMode: isOnlineMatch ? "x01" : undefined,
    lobbyCode: onlineLobbyCode,

    game: {
      ...engineGame,
      mode: "x01",
      startScore: x01StartScoreForHistory,
      x01StartScore: x01StartScoreForHistory,
      x01Variant: x01VariantForHistory,
      matchVictoryMode: matchVictoryModeForHistory,
      victoryMode: matchVictoryModeForHistory,
      matchFormat: matchFormatForHistory,
      inMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
      outMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
      legsPerSet: effectiveSavedLegsPerSet,
      setsToWin: effectiveSavedSetsToWin,
    },

    rankings,
    winnerId,
    winnerName,
    teamWinnerId,
    winnerTeamId: teamWinnerId,
    teamWinnerName,
    winnerLabel: teamWinnerName || winnerName,
    teams: teamSummaries,
    teamScores,
    teamLegsWon,
    teamSetsWon,
    finalScores: finalScoresForHistory,
    remainingScores: finalScoresForHistory,
    scores: finalScoresForHistory,
    finishOrder: finishOrderForHistory,
    multiFinishMode: (config as any)?.multiFinishMode ?? undefined,
    finished: true,

    updatedAt: createdAt,

    // nouvelle map players (utilisée en priorité par X01End)
    players: summaryPlayers,

    // Alias compat pour les anciens agrégateurs
    legsWon: legsByPlayer,
    setsWon: setsByPlayer,
    legsScore: legsByPlayer,
    setsScore: setsByPlayer,

    // 🔥 AJOUTS CRITIQUES POUR X01 MULTI
    legsByPlayer,
    setsByPlayer,
    legsPlayedByPlayer,
    setsPlayedByPlayer,
    matchScore,

    // Stats détaillées multi-joueurs
    avg3ByPlayer,
    bestVisitByPlayer,
    bestCheckoutByPlayer,
    perPlayer,
    detailedByPlayer,

    // Compatibilité rétro : l'ancien shape utilisé par History / LEO
    legacy,

    // Historique complet des volées, utilisé par X01End, History et overlay résumé.
    visitHistory: replayVisits,
    visitsHistory: replayVisits,
    legs: replayLegs,
    legDetails: replayLegs,
    legSummaries: replayLegs,
    __legStats: { visits: replayVisits, legs: replayLegs },
  };

  // -------------------------
  // QUICK STATS PROFILS (dc-quick-stats pour ProfileStarRing)
  // -------------------------
  try {
    // PARTIE RAPIDE : les stats existent dans la partie mais ne sont rattachées
    // à aucun profil avant l'association + transfert explicites dans Historique.
    if (!((config as any)?.quickParty === true || String((config as any)?.partyMode || "") === "quick")) StatsBridge
      .commitLegAndAccumulate({ perPlayer }, legacy)
      .catch((err) => {
        console.warn(
          "[X01PlayV3] commitLegAndAccumulate failed",
          err
        );
      });
  } catch (err) {
    console.warn(
      "[X01PlayV3] quick-stats error (sync wrapper)",
      err
    );
  }

  // -------------------------
  // Payload "léger" pour l'historique
  // -------------------------

  const lightPlayers = players.map((p: any) => ({
    id: p.id,
    name: p.name,
    profileId: p.profileId ?? null,
    isBot: !!p.isBot,
    botLevel: p.botLevel ?? null,
    avatarDataUrl: p.avatarDataUrl ?? null,
  
    // ✅ IMPORTANT : set de fléchettes associé
    dartSetId: p.dartSetId ?? null, // ex: "myset-123"
    dartPresetId: p.dartPresetId ?? null, // optionnel si tu utilises aussi les presets
  }));

  const lightConfig: X01ConfigV3 = {
    ...config,
    startScore: x01StartScoreForHistory as any,
    x01StartScore: x01StartScoreForHistory as any,
    x01Variant: x01VariantForHistory as any,
    matchVictoryMode: matchVictoryModeForHistory as any,
    victoryMode: matchVictoryModeForHistory as any,
    matchFormat: matchFormatForHistory as any,
    players: lightPlayers as any,
  };

  // ✅ DartSets: méta unifiée pour StatsHub / agrégateurs
  // - dartSetIdsByPlayer: map { playerId -> dartSetId }
  // - dartSetId: set global si tous identiques (sinon null)
  const dartSetIdsByPlayer: Record<string, string | null> = {};
  for (const p of lightPlayers as any[]) {
    dartSetIdsByPlayer[String(p?.id)] = (p as any)?.dartSetId ?? null;
  }
  const uniqueDartSetIds = Array.from(
    new Set(Object.values(dartSetIdsByPlayer).filter((v) => !!v))
  ) as string[];
  const dartSetIdGlobal = uniqueDartSetIds.length === 1 ? uniqueDartSetIds[0] : null;

  // Détermine un mode compatible avec les anciens agrégateurs
  const isSolo = players.length === 1;
  const hasTeams =
    Array.isArray((config as any).teams) &&
    (config as any).teams.length > 0;

  let gameMode: "x01_solo" | "x01_multi" | "x01_teams" = "x01_multi";
  if (isSolo) gameMode = "x01_solo";
  else if (hasTeams) gameMode = "x01_teams";

  const finalStateForPayload = buildFinalStateForX01HistorySave({
    config: lightConfig as any,
    state: state as any,
    summary,
    finalScores: finalScoresForHistory,
    rankings,
    winnerId,
    winnerName,
    finishOrder: finishOrderForHistory,
    matchId,
  });

  const payload = {
    quickParty: (config as any)?.quickParty === true,
    partyMode: (config as any)?.quickParty === true ? "quick" : ((config as any)?.partyMode || "arcade"),
    profileStatsDeferred: (config as any)?.quickParty === true || !!(config as any)?.profileStatsDeferred,
    temporaryParticipants: (config as any)?.quickParty === true || !!(config as any)?.temporaryParticipants,
    mode: gameMode, // "x01_solo" | "x01_multi" | "x01_teams"
    variant: "x01_v3",
    game: "x01",
    x01StartScore: x01StartScoreForHistory,
    startScore: x01StartScoreForHistory,
    x01Variant: x01VariantForHistory,
    matchVictoryMode: matchVictoryModeForHistory,
    victoryMode: matchVictoryModeForHistory,
    matchFormat: matchFormatForHistory,
    inMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    outMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    x01InMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    x01OutMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    scoreInputMethod: scoreInputDefaultMethodForHistory,
    scoreInputMode: scoreInputDefaultMethodForHistory,
    isVisitScoreInput: isVisitScoreInputForHistory,
    statsDetailAvailable: statsDetailAvailableForHistory,
    hideSegmentStats: isVisitScoreInputForHistory,
    online: isOnlineMatch,
    onlineMode: isOnlineMatch ? "x01" : undefined,
    lobbyCode: onlineLobbyCode,
    source: isOnlineMatch ? "online" : undefined,
    matchId, // 🧷 idem summary
    resumeId: matchId,
    config: lightConfig,
    players: lightPlayers,
    summary,
    state: finalStateForPayload,
    x01Diagnostics,
    teamWinnerId,
    winnerTeamId: teamWinnerId,
    teamWinnerName,
    teams: teamSummaries,
    teamScores,
    teamLegsWon,
    teamSetsWon,
    finalScores: finalScoresForHistory,
    remaining: finalScoresForHistory,
    remainingScores: finalScoresForHistory,
    scores: finalScoresForHistory,
    finishOrder: finishOrderForHistory,

    // ✅ V3 FIX : replay complet compact sans avatars.
    // Sans ce champ, l'historique ne peut pas reprendre la partie et les stats détaillées tombent à 0.
    darts: Array.isArray(replayDarts) ? replayDarts : [],
    replayDarts: Array.isArray(replayDarts) ? replayDarts : [],
    visitHistory: replayVisits,
    visitsHistory: replayVisits,
    legs: replayLegs,
    legDetails: replayLegs,
    legSummaries: replayLegs,
    __legStats: { visits: replayVisits, legs: replayLegs },

    // ✅ compat dartsets (lecture simple côté agrégateurs)
    dartSetId: dartSetIdGlobal,
    meta: {
      dartSetId: dartSetIdGlobal,
      dartSetIdsByPlayer,
    },

    // 🔥 ICI on enregistre les maps "totales" (et plus juste le dernier set)
    legsWon: legsByPlayer,
    setsWon: setsByPlayer,
  };

  // -------------------------
  // Record History (léger)
  // -------------------------
  const record: any = {
    id: matchId,
    resumeId: matchId, // pour matchLink() dans HistoryPage
    kind: "x01",
    status: "finished",
    quickParty: (config as any)?.quickParty === true,
    partyMode: (config as any)?.quickParty === true ? "quick" : ((config as any)?.partyMode || "arcade"),
    profileStatsDeferred: (config as any)?.quickParty === true || !!(config as any)?.profileStatsDeferred,
    temporaryParticipants: (config as any)?.quickParty === true || !!(config as any)?.temporaryParticipants,
    x01StartScore: x01StartScoreForHistory,
    startScore: x01StartScoreForHistory,
    x01Variant: x01VariantForHistory,
    matchVictoryMode: matchVictoryModeForHistory,
    victoryMode: matchVictoryModeForHistory,
    matchFormat: matchFormatForHistory,
    inMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    outMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    x01InMode: (config as any)?.inMode ?? (config as any)?.entryMode ?? null,
    x01OutMode: (config as any)?.outMode ?? (config as any)?.finishMode ?? null,
    scoreInputMethod: scoreInputDefaultMethodForHistory,
    scoreInputMode: scoreInputDefaultMethodForHistory,
    isVisitScoreInput: isVisitScoreInputForHistory,
    statsDetailAvailable: statsDetailAvailableForHistory,
    hideSegmentStats: isVisitScoreInputForHistory,
    online: isOnlineMatch,
    onlineMode: isOnlineMatch ? "x01" : undefined,
    lobbyCode: onlineLobbyCode,
    source: isOnlineMatch ? "online" : undefined,
    createdAt,
    updatedAt: createdAt,
    // ✅ compat dartsets (lecture simple)
    dartSetId: dartSetIdGlobal,
    players: lightPlayers.map((p) => ({
      id: p.id,
      name: p.name,
      profileId: (p as any).profileId ?? null,
      temporaryPlayerId: (p as any).temporaryPlayerId ?? ((config as any)?.quickParty ? p.id : null),
      isTemporary: !!(p as any).isTemporary || !!(config as any)?.quickParty,
      avatarDataUrl: p.avatarDataUrl,
      dartSetId: p.dartSetId ?? null,
      dartPresetId: p.dartPresetId ?? null,
    })),
    winnerId,
    teamWinnerId,
    winnerTeamId: teamWinnerId,
    teamWinnerName,
    teams: teamSummaries,
    teamScores,
    teamLegsWon,
    teamSetsWon,
    finalScores: finalScoresForHistory,
    remaining: finalScoresForHistory,
    remainingScores: finalScoresForHistory,
    scores: finalScoresForHistory,
    finishOrder: finishOrderForHistory,
    summary,
    payload,
    resume: {
      config: lightConfig,
      scoreInputMethod: scoreInputDefaultMethodForHistory,
      scoreInputMode: scoreInputDefaultMethodForHistory,
      isVisitScoreInput: isVisitScoreInputForHistory,
      statsDetailAvailable: statsDetailAvailableForHistory,
      hideSegmentStats: isVisitScoreInputForHistory,
      state: finalStateForPayload,
      darts: Array.isArray(replayDarts) ? replayDarts : [],
      visitHistory: replayVisits,
      visitsHistory: replayVisits,
      __legStats: { visits: replayVisits, legs: replayLegs },
      legs: replayLegs,
      legDetails: replayLegs,
      legSummaries: replayLegs,
    },
    // CRITIQUE HISTORIQUE : garder les volées au niveau header aussi.
    // Comme ça "Voir stats" peut recalculer 60+/100+/140+/180 même si le payload
    // détaillé n'est pas encore rechargé ou si IndexedDB renvoie une carte légère.
    visitHistory: replayVisits,
    visitsHistory: replayVisits,
    legs: replayLegs,
    legDetails: replayLegs,
    legSummaries: replayLegs,
    __legStats: { visits: replayVisits, legs: replayLegs },
  };

  try {
    // 1) 🟡 Met à jour le sac "dc-quick-stats" utilisé par Profils / centre de stats
    //    On construit un petit legacy minimal compatible avec StatsBridge.commitLegAndAccumulate
    const quickLegacy: any = {
      order: (players as any[]).map((p) => p.id as string),
      winnerId,

      remaining: legacyRemaining,
      darts: legacyDarts,
      visits: legacyVisits,
      points: legacyPoints,

      avg3: legacyAvg3,
      bestVisit: legacyBestVisit,
      bestCheckout: legacyBestCheckout,

      // ces champs ne sont pas utilisés par commitLegAndAccumulate,
      // mais on les passe pour rester compatibles avec le type LegacyMaps
      h60: legacyH60,
      h100: legacyH100,
      h140: legacyH140,
      h180: legacyH180,

      miss: legacyMiss,
      missPct: {},
      bust: legacyBust,
      bustPct: {},
      dbull: legacyDbulls,
      dbullPct: {},

      doubles: legacyDoubles,
      triples: legacyTriples,
      bulls: legacyBulls,
    };

    // 🔥 met à jour dc-quick-stats (games, darts, avg3, bestVisit, bestCheckout, wins)
    if (!((config as any)?.quickParty === true || String((config as any)?.partyMode || "") === "quick")) {
      StatsBridge.commitLegAndAccumulate?.(null, quickLegacy);
    }

    // 2) Projection canonique X01 légère : source unique des écrans Stats/Home/Profils.
    if (!((config as any)?.quickParty === true || String((config as any)?.partyMode || "") === "quick")) {
      upsertCanonicalX01Record(record);
    }

    // 3) 🟢 Sauvegarde "lourde" dans l'historique (IndexedDB + fallback LS)
    // V3 FIX : non bloquant pour l'UI, mais log explicite si l'écriture échoue.
    void History.upsert(record)
      .then(() => clearX01CriticalCheckpoint(String(record.id || record.matchId || "")))
      .catch((err) => {
        // Keep the critical raw-dart checkpoint if final persistence fails: it is
        // the recovery source for a retry after an abrupt close/crash.
        console.warn("[X01PlayV3] History.upsert(finished) failed", err);
      });
  } catch (err) {
    console.warn(
      "[X01PlayV3] History save failed",
      err
    );
  }
}
