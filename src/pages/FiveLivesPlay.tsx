// @ts-nocheck
// ============================================
// LES 5 VIES — PLAY V2
// Interface Killer-like, objectif dynamique, saisie X01 et stats complètes.
// ============================================

import { MssHitLabel, mssHitStyle } from "../components/MssDartHit";
import React from "react";
import { parseBotLevelValue } from "../lib/bots";
import { useFullscreenPlay } from "../hooks/useFullscreenPlay";
import type { Dart } from "../lib/types";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import ScoreInputHub from "../components/ScoreInputHub";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import {
  sanitizeScoreInputMethod,
  type ScoreInputMethod,
} from "../lib/scoreInput/types";
import deadListIcon from "../assets/icons/dead-list.png";
import tickerFiveLives from "../assets/tickers/ticker_five_lives.png";
import tickerChaseFr from "../assets/tickers/ticker_chase_fr.webp";
import tickerChaseEn from "../assets/tickers/ticker_chase_en.webp";
import { readDartsMatchDraft, writeDartsMatchDraft, clearDartsMatchDraft, beginDartsDraftSession } from "../lib/dartsMatchDrafts";
import { getStorageUser as getCurrentStorageUser } from "../lib/storage";
import { createConfirmedHistorySaveGate } from "../lib/confirmedHistorySave";
import { captureFiveLivesUndo, isValidFiveLivesUndo, type FiveLivesUndoState } from "../lib/fiveLivesUndo";
import type { FiveLivesConfig, FiveLivesPlayerLite } from "./FiveLivesConfig";
import "./FiveLivesPlayResponsive.css";

const tickerFiveLives2: any = (() => {
  try {
    const mods: any = import.meta.glob(
      "../assets/tickers/ticker_five_lives*.png",
      { eager: true, import: "default" },
    );
    const entries = Object.entries(mods || {});
    const pick = (re: RegExp) =>
      entries.find(([key]) => re.test(String(key)))?.[1];
    return (
      pick(/ticker_five_lives[_-]?2\.png$/i) ||
      pick(/ticker_five_lives.*2.*\.png$/i) ||
      (tickerFiveLives as any)
    );
  } catch {
    return tickerFiveLives as any;
  }
})();

type Props = {
  store: any;
  go: (tab: any, params?: any) => void;
  config: FiveLivesConfig;
  resumeDraft?: boolean;
  onFinish?: (m: any, options?: { navigate?: boolean; confirmPersistence?: boolean; suppressFailureAlert?: boolean }) => Promise<boolean>;
};
type FiveLivesStats = {
  visits: number;
  targetsFaced: number;
  successfulVisits: number;
  failedVisits: number;
  livesLost: number;
  dartsThrown: number;
  totalScore: number;
  bestVisit: number;
  worstVisit: number;
  bestMargin: number;
  totalPositiveMargin: number;
  singles: number;
  doubles: number;
  triples: number;
  bulls: number;
  dbulls: number;
  misses: number;
  scoreOnlyVisits: number;
  hitsBySegment: Record<string, number>;
  lastScore: number | null;
  eliminatedAtTurn: number | null;
};
type PlayerState = FiveLivesPlayerLite & {
  lives: number;
  eliminated: boolean;
  stats: FiveLivesStats;
};
type VisitEvent = {
  id: string;
  turn: number;
  playerId: string;
  playerName: string;
  score: number;
  target: number | null;
  required: number | null;
  margin: number | null;
  success: boolean;
  openingVisit: boolean;
  lifeLost: boolean;
  eliminated: boolean;
  livesBefore: number;
  livesAfter: number;
  darts: Dart[];
  inputMethod: ScoreInputMethod;
  at: number;
};

function clampInt(n: any, min: number, max: number, fallback: number) {
  const x = Math.floor(Number(n));
  return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : fallback;
}
function sanitizeFiveLivesScoreInput(value: unknown): ScoreInputMethod {
  const method = sanitizeScoreInputMethod(value);
  return method === "dartboard" ? method : "keypad";
}
function pct(n: number, d: number) {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : 0;
}
function fmt1(n: any) {
  const x = Number(n);
  return Number.isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1) : "0.0";
}
function fmtDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function fmtDart(d: Dart) {
  if (!d || Number(d.v) === 0) return "MISS";
  if (Number(d.v) === 25) return Number(d.mult) === 2 ? "DBULL" : "BULL";
  return `${Number(d.mult) === 3 ? "T" : Number(d.mult) === 2 ? "D" : "S"}${Number(d.v)}`;
}
function dartScore(d: Dart) {
  if (!d || Number(d.v) === 0) return 0;
  if (Number(d.v) === 25) return Number(d.mult) === 2 ? 50 : 25;
  return (Number(d.v) || 0) * (Number(d.mult) || 1);
}
function computeVisitScore(darts: Dart[]) {
  return (Array.isArray(darts) ? darts : []).reduce(
    (sum, d) => sum + dartScore(d),
    0,
  );
}

function fiveLivesBotSkill(raw?: string | null) {
  return Math.max(1, Math.min(5, parseBotLevelValue(raw, 2)));
}
function fiveLivesBotDart(skill: number): Dart {
  const missRate = skill >= 5 ? 0.025 : skill >= 4 ? 0.05 : skill >= 3 ? 0.09 : skill >= 2 ? 0.15 : 0.23;
  if (Math.random() < missRate) return { v: 0, mult: 1 } as Dart;

  const bullRate = 0.012 + skill * 0.009;
  if (Math.random() < bullRate) {
    return { v: 25, mult: Math.random() < Math.max(0.08, (skill - 1) * 0.055) ? 2 : 1 } as Dart;
  }

  const pools: Record<number, number[]> = {
    1: [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    2: [20, 20, 19, 19, 18, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5],
    3: [20, 20, 20, 19, 19, 19, 18, 18, 17, 17, 16, 15, 14, 13, 12, 11, 10],
    4: [20, 20, 20, 20, 19, 19, 19, 18, 18, 18, 17, 17, 16, 15],
    5: [20, 20, 20, 20, 20, 19, 19, 19, 19, 18, 18, 18, 17],
  };
  const level = Math.max(1, Math.min(5, Math.round(skill)));
  const pool = pools[level];
  const v = pool[Math.floor(Math.random() * pool.length)] || 20;
  const r = Math.random();
  const tripleRate = skill >= 5 ? 0.43 : skill >= 4 ? 0.31 : skill >= 3 ? 0.20 : skill >= 2 ? 0.105 : 0.045;
  const doubleRate = skill >= 5 ? 0.18 : skill >= 4 ? 0.17 : skill >= 3 ? 0.15 : skill >= 2 ? 0.12 : 0.085;
  const mult: 1 | 2 | 3 = r < tripleRate ? 3 : r < tripleRate + doubleRate ? 2 : 1;
  return { v, mult } as Dart;
}
function makeFiveLivesBotVolley(player: PlayerState, target: number | null, allowEqualScore = false): Dart[] {
  const skill = fiveLivesBotSkill(player?.botLevel);
  const candidates = Array.from({ length: 240 }, () => [
    fiveLivesBotDart(skill),
    fiveLivesBotDart(skill),
    fiveLivesBotDart(skill),
  ] as Dart[]);
  const scored = candidates.map((darts) => ({ darts, score: computeVisitScore(darts) }));

  if (target == null) {
    const avgBySkill = [0, 27, 40, 55, 72, 91];
    const wanted = avgBySkill[Math.max(1, Math.min(5, Math.round(skill)))] + (Math.random() * 18 - 9);
    scored.sort((a, b) => Math.abs(a.score - wanted) - Math.abs(b.score - wanted));
    return scored[Math.floor(Math.random() * Math.min(6, scored.length))]?.darts || candidates[0];
  }

  const difficulty = Math.max(0, Math.min(1, Number(target) / 180));
  const successChance = Math.max(0.07, Math.min(0.94, 0.20 + skill * 0.145 - difficulty * 0.47));
  const wantsSuccess = Math.random() < successChance;
  const successful = scored.filter((x) => allowEqualScore ? x.score >= Number(target) : x.score > Number(target));
  const failed = scored.filter((x) => allowEqualScore ? x.score < Number(target) : x.score <= Number(target));

  if (wantsSuccess && successful.length) {
    successful.sort((a, b) => (a.score - Number(target)) - (b.score - Number(target)));
    return successful[Math.floor(Math.random() * Math.min(8, successful.length))].darts;
  }
  if (failed.length) {
    failed.sort((a, b) => (Number(target) - a.score) - (Number(target) - b.score));
    return failed[Math.floor(Math.random() * Math.min(10, failed.length))].darts;
  }
  scored.sort((a, b) => a.score - b.score);
  return scored[0]?.darts || candidates[0];
}
function emptyStats(): FiveLivesStats {
  return {
    visits: 0,
    targetsFaced: 0,
    successfulVisits: 0,
    failedVisits: 0,
    livesLost: 0,
    dartsThrown: 0,
    totalScore: 0,
    bestVisit: 0,
    worstVisit: 180,
    bestMargin: 0,
    totalPositiveMargin: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    bulls: 0,
    dbulls: 0,
    misses: 0,
    scoreOnlyVisits: 0,
    hitsBySegment: {},
    lastScore: null,
    eliminatedAtTurn: null,
  };
}
function normalizeVisitDarts(darts: Dart[]): Dart[] {
  const out = (Array.isArray(darts) ? darts : []).slice(0, 3).map(
    (d: any) =>
      ({
        v: Number.isFinite(Number(d?.v)) ? Number(d.v) : 0,
        mult:
          Number(d?.v) === 25
            ? Number(d?.mult) === 2
              ? 2
              : 1
            : Number(d?.mult) === 3
              ? 3
              : Number(d?.mult) === 2
                ? 2
                : 1,
      }) as Dart,
  );
  while (out.length < 3) out.push({ v: 0, mult: 1 } as Dart);
  return out;
}
function updateRingStats(stats: FiveLivesStats, darts: Dart[]) {
  const hitsBySegment = { ...(stats.hitsBySegment || {}) };
  let { singles, doubles, triples, bulls, dbulls, misses } = stats;
  darts.forEach((d) => {
    const v = Number(d?.v) || 0,
      mult = Number(d?.mult) || 1,
      label = fmtDart(d);
    hitsBySegment[label] = (hitsBySegment[label] || 0) + 1;
    if (v === 0) misses += 1;
    else if (v === 25 && mult === 2) dbulls += 1;
    else if (v === 25) bulls += 1;
    else if (mult === 3) triples += 1;
    else if (mult === 2) doubles += 1;
    else singles += 1;
  });
  return {
    ...stats,
    singles,
    doubles,
    triples,
    bulls,
    dbulls,
    misses,
    hitsBySegment,
  };
}

function HeartKpi({
  value,
  size = 58,
  active = false,
}: {
  value: any;
  size?: number;
  active?: boolean;
}) {
  const gid = `fiveLivesHeart-${size}-${active ? "a" : "n"}`;
  return (
    <div
      aria-label={`${value} vies`}
      style={{
        width: size,
        height: Math.round(size * 0.86),
        position: "relative",
        display: "grid",
        placeItems: "center",
        filter: active
          ? "drop-shadow(0 0 10px rgba(255,255,255,.32)) drop-shadow(0 0 18px rgba(255,79,184,.48))"
          : "drop-shadow(0 8px 16px rgba(255,79,184,.20))",
      }}
    >
      <svg
        width={size}
        height={Math.round(size * 0.86)}
        viewBox="0 0 48 42"
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(255,105,205,.64)" />
            <stop offset="1" stopColor="rgba(98,9,68,.72)" />
          </linearGradient>
        </defs>
        <path
          d="M24 40s-18-10.8-18-24C6 9.6 10.2 5 16 5c3.1 0 6 1.5 8 4.2C26 6.5 28.9 5 32 5c5.8 0 10 4.6 10 11 0 13.2-18 24-18 24z"
          fill={`url(#${gid})`}
          stroke={active ? "rgba(255,255,255,.92)" : "rgba(255,159,221,.82)"}
          strokeWidth="1.35"
        />
      </svg>
      <div
        style={{
          position: "relative",
          color: "#fff",
          fontWeight: 1000,
          fontSize: Math.max(13, Math.round(size * 0.34)),
          transform: "translateY(2px)",
          textShadow: "0 2px 8px #000",
        }}
      >
        {value}
      </div>
    </div>
  );
}
function Avatar({
  player,
  size = 58,
  active = false,
}: {
  player: any;
  size?: number;
  active?: boolean;
}) {
  const src =
    player?.avatarDataUrl || player?.avatarUrl || player?.avatar || null;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
        flex: "0 0 auto",
        background: "rgba(255,255,255,.08)",
        border: `2px solid ${active ? "#ff4fb8" : "rgba(255,255,255,.16)"}`,
        boxShadow: active
          ? "0 0 20px rgba(255,79,184,.42)"
          : "0 8px 18px rgba(0,0,0,.35)",
        fontWeight: 1000,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={player?.name || "Joueur"}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        String(player?.name || "J")
          .slice(0, 1)
          .toUpperCase()
      )}
    </div>
  );
}

function SurvivorKpi({ value, size = 56 }: { value: any; size?: number }) {
  const scale = size / 56;
  return (
    <div
      aria-label={`${value} survivants`}
      style={{
        width: size,
        height: Math.round(48 * scale),
        position: "relative",
        display: "grid",
        placeItems: "center",
        filter: "drop-shadow(0 0 4px rgba(255,55,170,.16))",
      }}
    >
      <svg
        width={size}
        height={Math.round(48 * scale)}
        viewBox="0 0 56 48"
        style={{ position: "absolute", inset: 0 }}
      >
        <path
          d="M28 25c6 0 11-5 11-11S34 3 28 3 17 8 17 14s5 11 11 11z"
          fill="#fff"
          stroke="rgba(255,255,255,.9)"
          strokeWidth="1.1"
        />
        <path
          d="M10 45c1-10 10-16 18-16s17 6 18 16"
          fill="#fff"
          stroke="rgba(255,255,255,.85)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
      <div
        style={{
          position: "relative",
          fontSize: Math.max(15, Math.round(18 * scale)),
          fontWeight: 1000,
          color: "#7a0f44",
          transform: "translateY(2px)",
          textShadow:
            "-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff,0 0 6px rgba(255,255,255,.22)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
function visitChipStyle(d?: Dart): React.CSSProperties {
  const base: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    height: 28,
    padding: "0 5px",
    borderRadius: 10,
    display: "grid",
    placeItems: "center",
    background: "rgba(0,0,0,.52)",
    border: "1px solid rgba(255,255,255,.09)",
    color: "rgba(255,255,255,.42)",
    fontSize: 10.5,
    fontWeight: 1000,
    lineHeight: 1,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,.025)",
  };
  if (!d) return base;
  const v = Number(d.v) || 0,
    mult = Number(d.mult) || 1;
  if (v === 0)
    return {
      ...base,
      color: "rgba(255,255,255,.68)",
      background: "rgba(255,80,80,.08)",
      border: "1px solid rgba(255,80,80,.20)",
    };
  if (v === 25)
    return mult === 2
      ? {
          ...base,
          color: "#ffd2d2",
          background: "rgba(255,80,80,.14)",
          border: "1px solid rgba(255,80,80,.32)",
        }
      : {
          ...base,
          color: "#caffdf",
          background: "rgba(70,210,125,.13)",
          border: "1px solid rgba(70,210,125,.30)",
        };
  if (mult === 3)
    return {
      ...base,
      color: "#ead8ff",
      background: "rgba(164,80,255,.14)",
      border: "1px solid rgba(164,80,255,.32)",
    };
  if (mult === 2)
    return {
      ...base,
      color: "#d6f3ff",
      background: "rgba(80,200,255,.13)",
      border: "1px solid rgba(80,200,255,.32)",
    };
  return {
    ...base,
    color: "#ffe7b0",
    background: "rgba(255,198,58,.10)",
    border: "1px solid rgba(255,198,58,.24)",
  };
}
function MiniStat({
  label,
  value,
  tone = "#fff",
  title,
}: {
  label: string;
  value: any;
  tone?: string;
  title?: string;
}) {
  return (
    <div
      title={title}
      style={{
        minWidth: 0,
        padding: "5px 3px",
        borderRadius: 9,
        border: "1px solid rgba(255,255,255,.075)",
        background: "rgba(255,255,255,.025)",
        textAlign: "center",
      }}
    >
      <div
        style={{
          color: "rgba(255,255,255,.46)",
          fontSize: 7,
          fontWeight: 1000,
          letterSpacing: 0.35,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {label}
      </div>
      <div
        style={{
          marginTop: 2,
          color: tone,
          fontSize: 11.5,
          lineHeight: 1,
          fontWeight: 1000,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {value}
      </div>
    </div>
  );
}
function TopPlayerChip({
  player,
  active,
}: {
  player: PlayerState;
  active: boolean;
}) {
  const src =
    player?.avatarDataUrl || player?.avatarUrl || player?.avatar || null;
  const initials = String(player?.name || "J")
    .trim()
    .slice(0, 1)
    .toUpperCase();
  return (
    <div
      title={player?.name || "Joueur"}
      style={{
        flex: "0 0 auto",
        height: 48,
        minWidth: 142,
        borderRadius: 999,
        overflow: "hidden",
        display: "grid",
        gridTemplateColumns: "58px minmax(42px,1fr) 48px",
        alignItems: "stretch",
        border: `1px solid ${active ? "rgba(255,79,184,.92)" : "rgba(255,255,255,.16)"}`,
        background: active
          ? "linear-gradient(180deg,rgba(255,79,184,.12),rgba(0,0,0,.26))"
          : "rgba(0,0,0,.24)",
        opacity: player.eliminated ? 0.46 : 1,
        boxShadow: active
          ? "0 0 0 1px rgba(255,79,184,.20),0 0 18px rgba(255,79,184,.24),0 0 38px rgba(255,79,184,.10)"
          : "none",
      }}
    >
      <div
        style={{
          position: "relative",
          width: 58,
          height: 48,
          overflow: "hidden",
          borderRight: "1px solid rgba(255,255,255,.08)",
        }}
      >
        {src ? (
          <img
            src={src}
            alt=""
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: "scale(1.35) translateY(2px)",
              transformOrigin: "center",
              filter: "contrast(1.05) saturate(1.05)",
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "grid",
              placeItems: "center",
              background: "rgba(255,255,255,.06)",
              fontWeight: 1000,
            }}
          >
            {initials}
          </div>
        )}
      </div>
      <div
        style={{
          display: "grid",
          placeItems: "center",
          color: active ? "#ff8bd6" : "#fff",
          fontSize: 20,
          fontWeight: 1000,
          letterSpacing: 0.4,
          textShadow: active ? "0 0 12px rgba(255,79,184,.25)" : "none",
        }}
      >
        {player.stats.lastScore ?? "—"}
      </div>
      <div
        style={{
          width: 48,
          height: 48,
          display: "grid",
          placeItems: "center",
          opacity: player.eliminated ? 0.58 : 1,
        }}
      >
        <HeartKpi
          value={player.eliminated ? 0 : player.lives}
          size={38}
          active={active}
        />
      </div>
    </div>
  );
}
function FiveLivesCarousel({
  players,
  activeId,
}: {
  players: PlayerState[];
  activeId?: string | null;
}) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  React.useEffect(() => {
    if (!activeId) return;
    const wrap = wrapRef.current,
      el = itemRefs.current[activeId];
    if (!wrap || !el) return;
    const wr = wrap.getBoundingClientRect(),
      er = el.getBoundingClientRect();
    wrap.scrollBy({
      left: er.left + er.width / 2 - (wr.left + wr.width / 2),
      behavior: "smooth",
    });
  }, [activeId, players.length]);
  return (
    <div
      ref={wrapRef}
      style={{
        display: "flex",
        gap: 9,
        overflowX: "auto",
        scrollbarWidth: "none",
        padding: "2px 2px 4px",
        WebkitOverflowScrolling: "touch",
      }}
    >
      {players.map((p) => (
        <div
          key={p.id}
          ref={(node) => {
            itemRefs.current[p.id] = node;
          }}
        >
          <TopPlayerChip player={p} active={p.id === activeId} />
        </div>
      ))}
    </div>
  );
}

function Kpi({
  label,
  value,
  tone = "#ff4fb8",
  sub,
}: {
  label: string;
  value: any;
  tone?: string;
  sub?: React.ReactNode;
}) {
  return (
    <div
      style={{
        minWidth: 0,
        padding: "10px 8px",
        borderRadius: 15,
        border: `1px solid ${tone}42`,
        background:
          "linear-gradient(180deg, rgba(255,255,255,.07), rgba(255,255,255,.025))",
        textAlign: "center",
      }}
    >
      <div
        style={{
          color: "rgba(255,255,255,.58)",
          fontSize: 9.5,
          fontWeight: 1000,
          letterSpacing: 0.7,
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
      <div
        style={{
          color: tone,
          fontSize: 22,
          lineHeight: 1.05,
          fontWeight: 1000,
          marginTop: 4,
          overflow: "hidden",
          textOverflow: "ellipsis",
          textShadow: `0 0 12px ${tone}55`,
        }}
      >
        {value}
      </div>
      {sub ? (
        <div
          style={{
            marginTop: 3,
            color: "rgba(255,255,255,.62)",
            fontSize: 9.5,
            fontWeight: 800,
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
}
function InfoOverlay({
  onClose,
  startingLives,
  allowEqualScore,
  isChase,
  modeLabel,
}: {
  onClose: () => void;
  startingLives: number;
  allowEqualScore: boolean;
  isChase: boolean;
  modeLabel: string;
}) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(0,0,0,.78)",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(520px, 100%)",
          maxHeight: "82vh",
          overflow: "auto",
          padding: 18,
          borderRadius: 22,
          border: "1px solid rgba(255,79,184,.48)",
          background: "linear-gradient(180deg, #17111d, #08070c)",
          boxShadow: "0 24px 70px rgba(0,0,0,.75)",
        }}
      >
        <div
          style={{
            color: "#ff79cf",
            fontSize: 18,
            fontWeight: 1000,
            textTransform: "uppercase",
          }}
        >
          Règles — {modeLabel}
        </div>
        <div
          style={{
            marginTop: 12,
            display: "grid",
            gap: 10,
            color: "rgba(255,255,255,.78)",
            fontSize: 13,
            lineHeight: 1.45,
          }}
        >
          <div>
            <b style={{ color: "#fff" }}>Objectif :</b> rester le dernier joueur
            encore en vie.
          </div>
          <div>
            <b style={{ color: "#fff" }}>Départ :</b> chacun commence avec{" "}
            <b>{startingLives}</b> vies. La première volée crée la référence.
          </div>
          {isChase && <div>
            <b style={{ color: "#fff" }}>Ordre CHASE :</b> après chaque cycle où tous les survivants ont joué, leur ordre est redistribué aléatoirement.
          </div>}
          <div>
            <b style={{ color: "#fff" }}>À chaque tour :</b> {allowEqualScore ? "égaler ou dépasser" : "faire strictement plus que"}
            {allowEqualScore ? " la volée précédente" : " la volée précédente"}. L’écran indique la référence, le
            minimum et ce qu’il reste à marquer.
          </div>
          <div>
            <b style={{ color: "#fff" }}>Échec :</b> {allowEqualScore ? "un score inférieur" : "un score égal ou inférieur"}
            coûte une vie. À 0, le joueur est éliminé.
          </div>
          <div>
            <b style={{ color: "#fff" }}>Saisie :</b> Keypad détaillé, total de
            volée ou cible interactive selon la configuration.
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          style={{
            width: "100%",
            marginTop: 16,
            height: 42,
            border: 0,
            borderRadius: 999,
            background: "linear-gradient(90deg,#ff4fb8,#ff9cda)",
            color: "#260018",
            fontWeight: 1000,
          }}
        >
          COMPRIS
        </button>
      </div>
    </div>
  );
}

export default function FiveLivesPlay({ go, config, resumeDraft = false, onFinish }: Props) {
  const draftOwnerAtMount=React.useRef(getCurrentStorageUser());
  const getStorageUser=()=>draftOwnerAtMount.current;
  useFullscreenPlay();
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const accent = "#ff4fb8",
    danger = theme?.danger || "#ff566d";
  const startingLives = clampInt(config?.startingLives, 1, 20, 5);
  const isChase = config?.variantId === "chase";
  const modeLabel = isChase ? "CHASE" : "Les 5 vies";
  const headerTicker = isChase ? (String(lang).toLowerCase() === "fr" ? tickerChaseFr : tickerChaseEn) : tickerFiveLives;
  const allowEqualScore = isChase || config?.allowEqualScore === true;
  const modeDraftId = isChase ? "chase" : "five_lives";
  React.useEffect(() => beginDartsDraftSession(modeDraftId, getStorageUser()), [modeDraftId]);
  const restored = React.useMemo(() => {
    if (!resumeDraft) return null;
    const record = readDartsMatchDraft(modeDraftId, getStorageUser());
    const s: any = record?.snapshot;
    if (!s || record?.config?.id !== config?.id || !Array.isArray(s.players) || !Array.isArray(s.events)
      || s.players.length !== (config?.players || []).length || s.players.some((p: any) =>
        !config.players.some((cp) => cp.id === p.id) || !Number.isFinite(p.lives) || !p.stats)
      || !Number.isInteger(s.turnIndex) || s.turnIndex < 0 || s.turnIndex >= s.players.length
      || !Array.isArray(s.chaseRoundQueue) || (isChase && !s.chaseRoundQueue.length)
      || s.chaseRoundQueue.some((id: unknown) => !s.players.some((p: any) => p.id === id))
      || (s.lastScoreToBeat !== null && !Number.isFinite(s.lastScoreToBeat))
      || (s.finishedMatch && (String(s.finishedMatch.id || "") !== String(config?.id || "") ||
        !s.players.some((p: any) => p.id === s.finishedMatch.winnerId) || s.finishedMatch.status !== "finished"))
      || !Array.isArray(s.currentThrow) || s.currentThrow.length > 3
      || s.currentThrow.some((d: any) => !Number.isInteger(d?.v) ||
        !(d.v === 0 || d.v === 25 || (d.v >= 1 && d.v <= 20)) ||
        ![1, 2, 3].includes(d.mult))) return null;
    return s;
  }, []);
  const startedAtRef = React.useRef(Number(restored?.startedAt || config?.createdAt) || Date.now());
  const saveGateRef = React.useRef(createConfirmedHistorySaveGate());
  const [saveStatus, setSaveStatus] = React.useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [players, setPlayers] = React.useState<PlayerState[]>(() => restored?.players ||
    (config?.players || []).map((p) => ({
      ...p,
      lives: startingLives,
      eliminated: false,
      stats: emptyStats(),
    })),
  );
  const [turnIndex, setTurnIndex] = React.useState(restored?.turnIndex || 0),
    [mult, setMult] = React.useState<1 | 2 | 3>(restored?.mult === 2 || restored?.mult === 3 ? restored.mult : 1);
  // CHASE : un ordre réattribué à chaque cycle complet ; aucun joueur ne rejoue
  // avant que tous les survivants aient eu leur volée de trois fléchettes.
  const [chaseRoundQueue, setChaseRoundQueue] = React.useState<string[]>(() =>
    restored?.chaseRoundQueue || (config?.players || []).map((player) => player.id),
  );
  const [currentThrow, setCurrentThrow] = React.useState<Dart[]>(restored?.currentThrow || []),
    [lastScoreToBeat, setLastScoreToBeat] = React.useState<number | null>(restored?.lastScoreToBeat ?? null);
  const [events, setEvents] = React.useState<VisitEvent[]>(restored?.events || []),
    [lastUndo, setLastUndo] = React.useState<FiveLivesUndoState<PlayerState, VisitEvent> | null>(() => {
      const previous = restored?.lastUndo;
      return isValidFiveLivesUndo(previous, restored as any) ? previous : null;
    }),
    [winnerId, setWinnerId] = React.useState<string | null>(restored?.finishedMatch?.winnerId ?? null);
  const [endOpen, setEndOpen] = React.useState(!!restored?.finishedMatch),
    [finalMatch, setFinalMatch] = React.useState<any>(restored?.finishedMatch ?? null);
  const [infoOpen, setInfoOpen] = React.useState(false);
  const [playersOpen, setPlayersOpen] = React.useState(false);
  // La hauteur du clavier est gérée en CSS (portrait/paysage).
  // Ne pas observer/redéclencher le rendu à chaque redimensionnement mobile.
  const inputMethod = sanitizeFiveLivesScoreInput(
    config?.scoreInputMethod || "keypad",
  );
  const aliveIds = React.useMemo(
    () => players.filter((p) => !p.eliminated).map((p) => p.id),
    [players],
  );
  const activeIndex = React.useMemo(() => {
    if (!players.length) return 0;
    if (isChase) {
      const currentId = chaseRoundQueue.find((id) =>
        players.some((player) => player.id === id && !player.eliminated),
      );
      if (currentId) return players.findIndex((player) => player.id === currentId);
    }
    const n = players.length,
      start = ((turnIndex % n) + n) % n;
    for (let k = 0; k < n; k++) {
      const idx = (start + k) % n;
      if (!players[idx]?.eliminated) return idx;
    }
    return 0;
  }, [turnIndex, players, isChase, chaseRoundQueue]);
  const activePlayer = players[activeIndex] || null,
    visitScore = computeVisitScore(currentThrow);
  const isBotTurn = !!activePlayer && (
    !!activePlayer.isBot ||
    String(activePlayer.id || "").startsWith("bot_") ||
    !!activePlayer.botLevel
  );
  const targetOwnerId = events.length
    ? events[events.length - 1]?.playerId
    : null;
  const targetOwner = targetOwnerId
    ? players.find((p) => p.id === targetOwnerId) || null
    : null;
  const visitTone =
    lastScoreToBeat == null
      ? accent
      : (allowEqualScore ? visitScore >= lastScoreToBeat : visitScore > lastScoreToBeat)
        ? "#72f0a8"
        : visitScore === lastScoreToBeat
          ? "#ffb13b"
          : danger;
  function shuffleChaseRound(ids: string[], lastPlayerId: string): string[] {
    const next = [...ids];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    // Prévenir un second tour consécutif de la même personne lors du brassage.
    if (next.length > 1 && next[0] === lastPlayerId) {
      [next[0], next[1]] = [next[1], next[0]];
    }
    return next;
  }

  function nextAliveIndex(from: number, list: PlayerState[]) {
    const n = list.length;
    if (!n) return 0;
    for (let s = 1; s <= n; s++) {
      const idx = (from + s) % n;
      if (!list[idx]?.eliminated) return idx;
    }
    return from;
  }

  function rankingFrom(finalPlayers: PlayerState[], winId: string) {
    return [...finalPlayers]
      .sort((a, b) =>
        a.id === winId
          ? -1
          : b.id === winId
            ? 1
            : Number(b.stats.eliminatedAtTurn || 0) -
              Number(a.stats.eliminatedAtTurn || 0),
      )
      .map((p, idx) => {
        const avgVisit = p.stats.visits
            ? p.stats.totalScore / p.stats.visits
            : 0,
          successRate = pct(p.stats.successfulVisits, p.stats.targetsFaced),
          hitCount =
            p.stats.singles +
            p.stats.doubles +
            p.stats.triples +
            p.stats.bulls +
            p.stats.dbulls;
        return {
          id: p.id,
          playerId: p.id,
          profileId: p.id,
          name: p.name,
          avatarDataUrl: p.avatarDataUrl || null,
          isBot: !!p.isBot,
          rank: idx + 1,
          position: idx + 1,
          isWinner: p.id === winId,
          win: p.id === winId,
          lives: p.lives,
          livesLeft: p.lives,
          remainingLives: p.lives,
          lostLives: p.stats.livesLost,
          livesLost: p.stats.livesLost,
          damageTaken: p.stats.livesLost,
          visits: p.stats.visits,
          turns: p.stats.visits,
          rounds: p.stats.visits,
          targetsFaced: p.stats.targetsFaced,
          successfulVisits: p.stats.successfulVisits,
          validHits: p.stats.successfulVisits,
          successes: p.stats.successfulVisits,
          failedVisits: p.stats.failedVisits,
          fails: p.stats.failedVisits,
          successRate,
          darts: p.stats.dartsThrown,
          dartsThrown: p.stats.dartsThrown,
          totalThrows: p.stats.dartsThrown,
          points: p.stats.totalScore,
          score: p.stats.totalScore,
          totalScore: p.stats.totalScore,
          avgVisit: Math.round(avgVisit * 100) / 100,
          avg3: Math.round(avgVisit * 100) / 100,
          bestVisit: p.stats.bestVisit,
          worstVisit: p.stats.visits ? p.stats.worstVisit : 0,
          bestMargin: p.stats.bestMargin,
          avgWinningMargin: p.stats.successfulVisits
            ? Math.round(
                (p.stats.totalPositiveMargin / p.stats.successfulVisits) * 100,
              ) / 100
            : 0,
          singles: p.stats.singles,
          doubles: p.stats.doubles,
          triples: p.stats.triples,
          bulls: p.stats.bulls,
          dbulls: p.stats.dbulls,
          misses: p.stats.misses,
          hitsTotal: hitCount,
          hitRate: pct(hitCount, p.stats.dartsThrown),
          scoreOnlyVisits: p.stats.scoreOnlyVisits,
          hitsBySegment: p.stats.hitsBySegment,
          lastScore: p.stats.lastScore,
          eliminatedAtTurn: p.stats.eliminatedAtTurn,
          eliminated: p.eliminated,
        };
      });
  }
  function buildFinishedMatch(
    finalPlayers: PlayerState[],
    finalEvents: VisitEvent[],
    winId: string,
  ) {
    const finishedAt = Date.now(),
      rankings = rankingFrom(finalPlayers, winId),
      winnerName = rankings.find((p) => p.id === winId)?.name || "Vainqueur",
      scoreLine = rankings
        .map((p) => `${p.rank}. ${p.name} ${p.livesLeft}♥`)
        .join(" • "),
      detailedByPlayer = Object.fromEntries(rankings.map((p) => [p.id, p]));
    const statsBlock = {
      mode: "five_lives",
      ...(isChase ? { variantId: "chase" } : {}),
      players: rankings,
      global: {
        startingLives,
        totalVisits: finalEvents.length,
        totalDarts: rankings.reduce(
          (s, p) => s + Number(p.dartsThrown || 0),
          0,
        ),
        highestVisit: Math.max(
          0,
          ...rankings.map((p) => Number(p.bestVisit || 0)),
        ),
        durationMs: finishedAt - startedAtRef.current,
      },
    };
    const summary = {
      kind: "five_lives",
      mode: "five_lives",
      ...(isChase ? { variantId: "chase" } : {}),
      finished: true,
      winnerId: winId,
      winnerName,
      startingLives,
      lastScoreToBeat: finalEvents.at(-1)?.score ?? lastScoreToBeat ?? 0,
      scoreInputMethod: inputMethod,
      createdAt: startedAtRef.current,
      finishedAt,
      durationMs: finishedAt - startedAtRef.current,
      players: rankings,
      perPlayer: rankings,
      detailedByPlayer,
      rankings,
      scoreLine,
      result: { finished: true, winnerId: winId, winnerName, rankings },
      totalVisits: finalEvents.length,
      totalDarts: statsBlock.global.totalDarts,
      highestVisit: statsBlock.global.highestVisit,
    };
    const id = config?.id || `fiveLives-${finishedAt}`;
    return {
      id,
      matchId: id,
      resumeId: id,
      kind: "five_lives",
      mode: "five_lives",
      ...(isChase ? { variantId: "chase" } : {}),
      status: "finished",
      createdAt: startedAtRef.current,
      finishedAt,
      updatedAt: finishedAt,
      winnerId: winId,
      winnerName,
      players: rankings,
      stats: statsBlock,
      summary,
      payload: {
        kind: "five_lives",
        mode: "five_lives",
        ...(isChase ? { variantId: "chase" } : {}),
        status: "finished",
        config: { ...config, scoreInputMethod: inputMethod },
        players: rankings,
        finalPlayers: rankings,
        winnerId: winId,
        winnerName,
        startingLives,
        scoreInputMethod: inputMethod,
        visitHistory: finalEvents,
        events: finalEvents,
        stats: statsBlock,
        statsIndex: statsBlock,
        summary,
        finishedAt,
      },
    };
  }
  function applyTurn(
    rawDarts: Dart[],
    forcedScore?: number,
    sourceMethod: ScoreInputMethod = inputMethod,
  ) {
    if (!activePlayer || winnerId) return;
    // Ne jamais valider 1 ou 2 fléchettes comme une volée de 3 MISS inclus.
    // Les anciennes saisies directes d'un total de volée restent compatibles.
    if (sourceMethod !== "visit_score" && !Number.isFinite(Number(forcedScore)) &&
        (!Array.isArray(rawDarts) || rawDarts.length !== 3)) return;
    const scoreOnly =
        sourceMethod === "visit_score" || Number.isFinite(Number(forcedScore)),
      darts = scoreOnly ? [] : normalizeVisitDarts(rawDarts),
      score = scoreOnly
        ? clampInt(forcedScore, 0, 180, 0)
        : computeVisitScore(darts),
      target = lastScoreToBeat,
      openingVisit = target == null,
      success = openingVisit || (allowEqualScore ? score >= Number(target) : score > Number(target)),
      turn = events.length + 1;
    const updated = players.map((p) => ({
        ...p,
        stats: {
          ...p.stats,
          hitsBySegment: { ...(p.stats.hitsBySegment || {}) },
        },
      })),
      p = updated[activeIndex];
    if (!p || p.eliminated) return;
    // Snapshot avant la volée : vies, cible, stats et ordre CHASE doivent être
    // restaurés ensemble. Jamais de suppression dans History V4.
    setLastUndo(captureFiveLivesUndo({ players, turnIndex, chaseRoundQueue, lastScoreToBeat, events }));
    const livesBefore = p.lives;
    if (!openingVisit && !success) {
      p.lives = Math.max(0, p.lives - 1);
      if (p.lives <= 0) p.eliminated = true;
    }
    let ns = {
      ...p.stats,
      visits: p.stats.visits + 1,
      targetsFaced: p.stats.targetsFaced + (openingVisit ? 0 : 1),
      successfulVisits:
        p.stats.successfulVisits + (!openingVisit && success ? 1 : 0),
      failedVisits: p.stats.failedVisits + (!openingVisit && !success ? 1 : 0),
      livesLost: p.stats.livesLost + (!openingVisit && !success ? 1 : 0),
      dartsThrown: p.stats.dartsThrown + 3,
      totalScore: p.stats.totalScore + score,
      bestVisit: Math.max(p.stats.bestVisit, score),
      worstVisit: Math.min(p.stats.worstVisit, score),
      bestMargin:
        !openingVisit && success
          ? Math.max(p.stats.bestMargin, score - Number(target))
          : p.stats.bestMargin,
      totalPositiveMargin:
        p.stats.totalPositiveMargin +
        (!openingVisit && success ? score - Number(target) : 0),
      scoreOnlyVisits: p.stats.scoreOnlyVisits + (scoreOnly ? 1 : 0),
      lastScore: score,
      eliminatedAtTurn: p.eliminated ? turn : p.stats.eliminatedAtTurn,
    };
    if (!scoreOnly) ns = updateRingStats(ns, darts);
    p.stats = ns;
    const ev: VisitEvent = {
        id: `5v-${turn}-${Date.now()}`,
        turn,
        playerId: p.id,
        playerName: p.name,
        score,
        target,
        required: target == null ? null : Number(target) + (allowEqualScore ? 0 : 1),
        margin: target == null ? null : score - Number(target),
        success,
        openingVisit,
        lifeLost: !openingVisit && !success,
        eliminated: p.eliminated,
        livesBefore,
        livesAfter: p.lives,
        darts,
        inputMethod: sourceMethod,
        at: Date.now(),
      },
      nextEvents = [...events, ev],
      alive = updated.filter((x) => !x.eliminated);
    setPlayers(updated);
    setEvents(nextEvents);
    setLastScoreToBeat(score);
    setCurrentThrow([]);
    setMult(1);
    if (alive.length === 1) {
      const winId = alive[0].id,
        match = buildFinishedMatch(updated, nextEvents, winId);
      // V139: preserve the complete finished match synchronously before
      // the asynchronous History V4 write can be interrupted.
      writeDartsMatchDraft(modeDraftId, config as any, {
        players: updated, turnIndex, chaseRoundQueue, lastScoreToBeat: score,
        currentThrow: [], mult: 1, events: nextEvents, lastUndo: null,
        startedAt: startedAtRef.current, finishedMatch: match,
      }, getStorageUser());
      setWinnerId(winId);
      setFinalMatch(match);
      setEndOpen(true);
      return;
    }
    if (isChase) {
      const survivors = new Set(alive.map((player) => player.id));
      const remainingThisRound = chaseRoundQueue.slice(1).filter((id) => survivors.has(id));
      setChaseRoundQueue(
        remainingThisRound.length
          ? remainingThisRound
          : shuffleChaseRound(alive.map((player) => player.id), p.id),
      );
    } else {
      setTurnIndex(nextAliveIndex(activeIndex, updated));
    }
  }
  function undoLastVisit() {
    if (winnerId || endOpen || currentThrow.length !== 0) return;
    const current = { players, turnIndex, chaseRoundQueue, lastScoreToBeat, events };
    if (!isValidFiveLivesUndo(lastUndo, current)) return;
    setPlayers(lastUndo.players);
    setTurnIndex(lastUndo.turnIndex);
    setChaseRoundQueue(lastUndo.chaseRoundQueue);
    setLastScoreToBeat(lastUndo.lastScoreToBeat);
    setEvents(lastUndo.events);
    setCurrentThrow([]);
    setMult(1);
    setLastUndo(null); // Une volée à la fois, y compris après reprise locale.
    botTurnKeyRef.current = "";
  }
  function addDart(d: Dart) {
    if (winnerId || isBotTurn) return;
    setCurrentThrow((prev) => (prev.length >= 3 ? prev : [...prev, d]));
    setMult(1);
  }
  const botTurnKeyRef = React.useRef("");
  React.useEffect(() => {
    if (!isBotTurn || !activePlayer || winnerId || endOpen) return;
    if (currentThrow.length > 0) return;

    const key = `${events.length}:${activePlayer.id}:${lastScoreToBeat ?? "LIBRE"}`;
    if (botTurnKeyRef.current === key) return;
    botTurnKeyRef.current = key;

    const botDarts = makeFiveLivesBotVolley(activePlayer, lastScoreToBeat, allowEqualScore);
    let validateTimer = 0;
    let revealStarted = false;
    const revealTimer = window.setTimeout(() => {
      revealStarted = true;
      setCurrentThrow(botDarts);
      validateTimer = window.setTimeout(() => {
        applyTurn(botDarts, undefined, "keypad");
      }, 720);
    }, 620);

    return () => {
      window.clearTimeout(revealTimer);
      if (validateTimer) window.clearTimeout(validateTimer);
      // React StrictMode exécute parfois un montage/cleanup de contrôle :
      // on libère la clé si le BOT n'a pas encore réellement commencé sa volée.
      if (!revealStarted && botTurnKeyRef.current === key) {
        botTurnKeyRef.current = "";
      }
    };
    // currentThrow est volontairement exclu : l'effet révèle les 3 fléchettes,
    // puis valide la volée avec le même timer sans s'auto-annuler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBotTurn, activePlayer?.id, activePlayer?.botLevel, winnerId, endOpen, events.length, lastScoreToBeat]);

  // V217 : la partie n'est enregistrée qu'après le commit History V4.
  // Les clics simultanés sur HISTORIQUE partagent une seule écriture en cours.
  async function saveFinalResult(openHistory: boolean): Promise<boolean> {
    if (!finalMatch || typeof onFinish !== "function") {
      setSaveStatus("failed");
      return false;
    }
    const id = String(finalMatch.id || finalMatch.matchId || "");
    if (!saveGateRef.current.isSaved(id)) setSaveStatus("saving");
    const confirmed = await saveGateRef.current.save(id, () => onFinish(finalMatch, {
      navigate: false, confirmPersistence: true, suppressFailureAlert: true,
    }));
    setSaveStatus(confirmed ? "saved" : "failed");
    if (confirmed) {
      clearDartsMatchDraft(modeDraftId, getStorageUser());
      if (openHistory) {
        setEndOpen(false);
        go("statsHub", { tab: "history" });
      }
    }
    return confirmed;
  }
  React.useEffect(() => {
    if (finalMatch) void saveFinalResult(false);
    // Une seule tentative automatique par partie : un échec requiert un clic explicite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalMatch]);
  // Une fermeture pendant l'animation d'un BOT CHASE/5 VIES peut laisser
  // sa volée révélée mais non validée. Reprendre la validation au remontage.
  React.useEffect(() => {
    if (!resumeDraft || !restored || !isBotTurn || winnerId || restored.currentThrow?.length !== 3) return;
    const timer = window.setTimeout(() => applyTurn(restored.currentThrow, undefined, "keypad"), 650);
    return () => window.clearTimeout(timer);
  }, []);
  function finishAndSave() {
    if (saveStatus === "saving") return;
    void saveFinalResult(true);
  }
  React.useEffect(() => {
    // Garder le dernier brouillon tant que la transaction finale n'est pas confirmée.
    if (winnerId || finalMatch) {
      if (saveStatus === "saved") clearDartsMatchDraft(modeDraftId, getStorageUser());
      return;
    }
    // Annuler la première volée rend un match entièrement vierge : supprimer
    // aussi le brouillon, sinon une ancienne volée réapparaît au prochain lancement.
    if (!events.length && !currentThrow.length) {
      clearDartsMatchDraft(modeDraftId, getStorageUser());
      return;
    }
    writeDartsMatchDraft(modeDraftId, config as any, {
      players, turnIndex, chaseRoundQueue, lastScoreToBeat, currentThrow, mult, events, lastUndo,
      startedAt: startedAtRef.current,
    }, getStorageUser());
  }, [modeDraftId, config, players, turnIndex, chaseRoundQueue, lastScoreToBeat, currentThrow, mult, events, lastUndo, winnerId, finalMatch, saveStatus]);

  const liveAvg = activePlayer?.stats?.visits
    ? activePlayer.stats.totalScore / activePlayer.stats.visits
    : 0;

  const cardStyle: React.CSSProperties = {
    borderRadius: 20,
    border: "1px solid rgba(255,255,255,.10)",
    background: "linear-gradient(180deg,rgba(23,23,27,.94),rgba(8,8,11,.98))",
    boxShadow: "0 14px 34px rgba(0,0,0,.46)",
  };
  const lastBackTapRef = React.useRef(0);
  const requestBack = () => {
    const now = Date.now();
    if (now - lastBackTapRef.current < 350) return;
    lastBackTapRef.current = now;
    // Une partie terminée non confirmée doit rester récupérable : le BackDot
    // ne peut pas contourner la protection du bouton REJOUER.
    if (finalMatch && !saveGateRef.current.isSaved(String(finalMatch.id || finalMatch.matchId || ""))) {
      setEndOpen(true);
      window.alert("Le résultat n'est pas encore confirmé dans l'historique. Réessaie la sauvegarde avant de quitter.");
      return;
    }
    go("five_lives_config", isChase ? { variantId: "chase", launchMode: "arcade" } : { launchMode: (config as any)?.quickParty ? "quick" : "arcade" });
  };

  return (
    <div
      className="msc-mode-play five-lives-play-screen"
      style={{
        position: "fixed",
        inset: 0,
        height: "100dvh",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 8,
        paddingBottom: "max(8px,env(safe-area-inset-bottom))",
        background:
          "radial-gradient(circle at 50% 0%,rgba(255,79,184,.12),transparent 34%),#04050a",
        color: theme?.text || "#fff",
        overscrollBehavior: "none",
      }}
    >
      <header
        className="msc-mode-play-header"
        style={{
          position: "relative",
          height: "clamp(78px,11vh,104px)",
          flex: "0 0 auto",
          overflow: "hidden",
          borderRadius: 4,
          borderBottom: `1px solid ${accent}38`,
          boxShadow: "0 12px 30px rgba(0,0,0,.42)",
        }}
      >
        <img
          src={headerTicker as any}
          alt={modeLabel}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 12px",
            pointerEvents: "none",
          }}
        >
          <div style={{ pointerEvents: "auto" }}>
            <BackDot
              onClick={requestBack}
              title={t?.("common.back") || "Retour"}
              size={42}
              color={accent}
              glow={`${accent}AA`}
            />
          </div>
          <div style={{ pointerEvents: "auto" }}>
            <InfoDot
              onClick={() => setInfoOpen(true)}
              title="Règles"
              size={42}
              color={accent}
              glow={`${accent}AA`}
            />
          </div>
        </div>
      </header>

      <div className="msc-five-lives-body">
      <div
        className="msc-five-lives-overview"
        style={{
          ...cardStyle,
          flex: "0 0 auto",
          padding: 6,
          overflow: "hidden",
        }}
      >
        <FiveLivesCarousel
          players={players}
          activeId={!winnerId ? activePlayer?.id || null : null}
        />
        {isChase && !winnerId ? <div aria-label="Ordre de passage CHASE" style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 7px 2px", overflowX: "auto", whiteSpace: "nowrap", scrollbarWidth: "thin" }}>
          <span style={{ flexShrink: 0, fontSize: 9, fontWeight: 1000, color: accent }}>ORDRE CHASE</span>
          {chaseRoundQueue.filter((id) => players.some((p) => p.id === id && !p.eliminated)).map((id, index) => {
            const player = players.find((p) => p.id === id);
            return <span key={id} style={{ flexShrink: 0, fontSize: 10, fontWeight: 900, color: index === 0 ? accent : "rgba(255,255,255,.72)" }}>
              {index > 0 ? "→ " : ""}{player?.name || "—"}
            </span>;
          })}
        </div> : null}
      </div>

      {activePlayer ? (
        <section
          className="msc-five-lives-active"
          style={{
            ...cardStyle,
            flex: "0 0 auto",
            padding: 10,
            border: `1px solid ${accent}4c`,
            boxShadow: `0 14px 34px rgba(0,0,0,.46),0 0 24px ${accent}17`,
          }}
        >
          <div
            className="msc-five-lives-hero-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "78px minmax(0,1fr) 108px",
              gap: 8,
              alignItems: "center",
            }}
          >
            <div
              style={{
                display: "grid",
                justifyItems: "center",
                gap: 5,
                minWidth: 0,
              }}
            >
              <Avatar player={activePlayer} size={68} active />
              <div
                title={activePlayer.name}
                style={{
                  width: 78,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  textAlign: "center",
                  fontSize: 11,
                  fontWeight: 1000,
                  color: accent,
                  textTransform: "uppercase",
                }}
              >
                {activePlayer.name}
              </div>
            </div>

            <div
              style={{
                minWidth: 0,
                display: "grid",
                gap: 7,
                alignSelf: "stretch",
                alignContent: "center",
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  color: "rgba(255,255,255,.62)",
                  fontSize: 9.5,
                  fontWeight: 1000,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                }}
              >
                Score à battre
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  minHeight: 52,
                }}
              >
                <div
                  style={{
                    color: "#fff",
                    fontSize: lastScoreToBeat == null ? 24 : 48,
                    lineHeight: 0.94,
                    fontWeight: 1000,
                    letterSpacing: -1,
                    textShadow: "0 0 18px rgba(255,255,255,.14)",
                  }}
                >
                  {lastScoreToBeat == null ? "LIBRE" : lastScoreToBeat}
                </div>
                {targetOwner ? <Avatar player={targetOwner} size={34} /> : null}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                  gap: 4,
                }}
              >
                <MiniStat
                  label="Dernier"
                  value={activePlayer.stats.lastScore ?? "—"}
                  tone="#d8b7ff"
                />
                <MiniStat label="Moy." value={fmt1(liveAvg)} tone="#fff" />
                <MiniStat
                  label="Best"
                  value={activePlayer.stats.bestVisit || "—"}
                  tone="#ffca65"
                />
                <MiniStat
                  label="Réuss."
                  value={`${pct(activePlayer.stats.successfulVisits, activePlayer.stats.targetsFaced)}%`}
                  tone="#72f0a8"
                  title="Pourcentage de volées réussies selon la variante choisie"
                />
              </div>
            </div>

            <div
              style={{
                display: "grid",
                justifyItems: "center",
                gap: 5,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  color: visitTone,
                  fontSize: 26,
                  lineHeight: 1,
                  fontWeight: 1000,
                  textShadow: `0 0 14px ${visitTone}55`,
                }}
              >
                {visitScore}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "50px 50px",
                  gap: 4,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <HeartKpi value={activePlayer.lives} size={50} active />
                <SurvivorKpi value={aliveIds.length} size={50} />
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  width: "100%",
                }}
              >
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{...visitChipStyle(currentThrow[i]),...mssHitStyle(currentThrow[i])}}>
                    <MssHitLabel dart={currentThrow[i]}/>
                  </span>
                ))}
              </div>
              {!isBotTurn && <div aria-live="polite" style={{ color: currentThrow.length === 3 ? "#72f0a8" : "rgba(255,255,255,.65)", fontSize: 9, fontWeight: 850, textAlign: "center" }}>
                {currentThrow.length}/3 {String(lang).toLowerCase() === "fr" ? "fléchettes" : "darts"}
              </div>}
            </div>
          </div>
          {isBotTurn && !winnerId ? (
            <div
              aria-live="polite"
              style={{
                marginTop: 8,
                display: "flex",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  borderRadius: 999,
                  padding: "6px 11px",
                  background: "rgba(0,0,0,.35)",
                  border: "1px solid rgba(255,198,58,.20)",
                  color: "#ffe7b0",
                  fontSize: 10.5,
                  fontWeight: 1000,
                }}
              >
                🤖 {activePlayer.name} joue…
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <button
        className="msc-five-lives-players"
        type="button"
        onClick={() => setPlayersOpen(true)}
        style={{
          ...cardStyle,
          position: "relative",
          flex: "0 0 auto",
          width: "100%",
          height: 92,
          padding: 0,
          overflow: "hidden",
          cursor: "pointer",
          textAlign: "left",
          backgroundImage: `url(${isChase ? headerTicker : tickerFiveLives2})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          color: "#fff",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg,rgba(0,0,0,.80),rgba(0,0,0,.42),rgba(0,0,0,.70))",
          }}
        />
        <div
          style={{
            position: "relative",
            height: "100%",
            display: "grid",
            gridTemplateRows: "36px 1fr",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 12px",
              borderBottom: "1px solid rgba(255,255,255,.10)",
            }}
          >
            <span
              style={{ color: accent, fontWeight: 1000, letterSpacing: 1.1 }}
            >
              JOUEURS
            </span>
            <span
              style={{
                width: 27,
                height: 27,
                borderRadius: 999,
                display: "grid",
                placeItems: "center",
                border: `2px solid ${accent}99`,
                color: accent,
                fontWeight: 1000,
              }}
            >
              {players.length}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              overflow: "hidden",
              padding: "7px 12px",
            }}
          >
            {players.map((p) => (
              <div key={p.id} style={{ opacity: p.eliminated ? 0.42 : 1 }}>
                <Avatar
                  player={p}
                  size={40}
                  active={p.id === activePlayer?.id}
                />
              </div>
            ))}
          </div>
        </div>
      </button>

      <div className="msc-five-lives-spacer" style={{ flex: "1 1 auto", minHeight: 0 }} />
      </div>

      {!winnerId && !endOpen ? (
        <div
          className="msc-mode-play-secondary msc-five-lives-input"
          style={{
            flex: "0 0 auto",
            zIndex: 60,
            paddingTop: 4,
            background:
              "linear-gradient(180deg,rgba(4,5,10,0),rgba(4,5,10,.82) 12%,#04050a 100%)",
          }}
        >
          <div style={{ maxWidth: 760, margin: "0 auto" }}>
            <div className="msc-five-lives-undo-row">
              <button
                className="msc-five-lives-undo"
                type="button"
                disabled={!isValidFiveLivesUndo(lastUndo, { players, turnIndex, chaseRoundQueue, lastScoreToBeat, events }) || currentThrow.length > 0}
                onClick={undoLastVisit}
                title={currentThrow.length > 0 ? "Videz d'abord la volée en cours" : "Annuler la dernière volée validée"}
              >
                ↶ {String(lang).toLowerCase() === "fr" ? "ANNULER LA DERNIÈRE VOLÉE" : "UNDO LAST VISIT"}
              </button>
            </div>
            <ScoreInputHub
              currentThrow={currentThrow}
              multiplier={mult}
              onSimple={() => setMult(1)}
              onDouble={() => setMult(2)}
              onTriple={() => setMult(3)}
              onBackspace={() => setCurrentThrow((p) => p.slice(0, -1))}
              onCancel={() => {
                setCurrentThrow([]);
                setMult(1);
              }}
              onNumber={(n) => addDart({ v: n, mult } as Dart)}
              onBull={() =>
                addDart({ v: 25, mult: mult === 2 ? 2 : 1 } as Dart)
              }
              onValidate={() => applyTurn(currentThrow, undefined, inputMethod)}
              validateDisabled={currentThrow.length !== 3}
              onDirectDart={(d) => addDart(d as Dart)}
              onSetVisitDarts={(d) => {
                setCurrentThrow((d || []).slice(0, 3) as Dart[]);
                setMult(1);
              }}
              onSubmitVisitScore={(score) =>
                applyTurn([], score, "visit_score")
              }
              onCorrectVisitScore={() => setCurrentThrow([])}
              preferredMethod={inputMethod}
              enablePresets={false}
              hideSwitcher
              hideTabs
              switcherMode="hidden"
              hidePreview
              hideTotal
              compact
              disabled={!!winnerId || isBotTurn}
            />
          </div>
        </div>
      ) : null}

      {playersOpen ? (
        <div
          onClick={() => setPlayersOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            display: "grid",
            placeItems: "center",
            padding: 12,
            background: "rgba(0,0,0,.72)",
            backdropFilter: "blur(6px)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(560px,100%)",
              maxHeight: "82vh",
              overflow: "hidden",
              borderRadius: 22,
              border: `1px solid ${accent}55`,
              background: "linear-gradient(180deg,#18141b,#08080c)",
              boxShadow: "0 26px 80px rgba(0,0,0,.78)",
            }}
          >
            <div
              style={{
                height: 48,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 14px",
                borderBottom: "1px solid rgba(255,255,255,.10)",
              }}
            >
              <div style={{ color: accent, fontSize: 16, fontWeight: 1000 }}>
                JOUEURS
              </div>
              <button
                onClick={() => setPlayersOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,.15)",
                  background: "rgba(255,255,255,.05)",
                  color: "#fff",
                  fontWeight: 1000,
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                maxHeight: "calc(82vh - 48px)",
                overflowY: "auto",
                padding: 12,
                display: "grid",
                gap: 8,
              }}
            >
              {players.map((p, idx) => {
                const active =
                    idx === activeIndex && !p.eliminated && !winnerId,
                  avg = p.stats.visits
                    ? p.stats.totalScore / p.stats.visits
                    : 0;
                return (
                  <div
                    key={p.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "44px minmax(0,1fr) auto",
                      gap: 9,
                      alignItems: "center",
                      padding: "9px 10px",
                      borderRadius: 15,
                      border: `1px solid ${active ? `${accent}88` : "rgba(255,255,255,.08)"}`,
                      background: p.eliminated
                        ? "linear-gradient(180deg,rgba(70,10,20,.84),rgba(15,7,10,.96))"
                        : active
                          ? `${accent}12`
                          : "rgba(255,255,255,.035)",
                      opacity: p.eliminated ? 0.66 : 1,
                    }}
                  >
                    <Avatar player={p} size={42} active={active} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          color: active ? accent : "#fff",
                          fontSize: 13,
                          fontWeight: 1000,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {p.name}
                      </div>
                      <div
                        style={{
                          marginTop: 5,
                          display: "grid",
                          gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                          gap: 4,
                        }}
                      >
                        <MiniStat
                          label="Dernier"
                          value={p.stats.lastScore ?? "—"}
                          tone="#d8b7ff"
                        />
                        <MiniStat label="Moy." value={fmt1(avg)} tone="#fff" />
                        <MiniStat
                          label="Best"
                          value={p.stats.bestVisit || "—"}
                          tone="#ffca65"
                        />
                        <MiniStat
                          label="Réuss."
                          value={`${pct(p.stats.successfulVisits, p.stats.targetsFaced)}%`}
                          tone="#72f0a8"
                          title="Pourcentage de volées réussies selon la variante choisie"
                        />
                      </div>
                    </div>
                    {p.eliminated ? (
                      <img
                        src={deadListIcon as any}
                        alt="Éliminé"
                        style={{ width: 38, height: 38, objectFit: "contain" }}
                      />
                    ) : (
                      <HeartKpi value={p.lives} size={44} active={active} />
                    )}
                  </div>
                );
              })}
              <div style={{ marginTop: 8, borderTop: "1px solid rgba(255,255,255,.10)", paddingTop: 12 }}>
                <div style={{ color: accent, fontWeight: 1000, fontSize: 11, letterSpacing: .8, marginBottom: 8 }}>DERNIÈRES VOLÉES · {modeLabel.toUpperCase()}</div>
                {events.length === 0 ? <div style={{ fontSize: 11, color: "rgba(255,255,255,.56)" }}>La première volée établira la cible à battre.</div> :
                  <div style={{ display: "grid", gap: 5 }}>
                    {events.slice(-8).reverse().map((event) => <div key={event.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 8, alignItems: "center", background: "rgba(255,255,255,.035)", borderRadius: 11, padding: "7px 9px", border: `1px solid ${event.lifeLost ? "rgba(255,99,120,.22)" : "rgba(114,240,168,.16)"}` }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: "#fff", fontWeight: 900, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{event.playerName}</div>
                        <div style={{ color: "rgba(255,255,255,.57)", fontSize: 9 }}>{event.openingVisit ? "Cible initiale" : `À battre : ${event.target} · Minimum : ${event.required}`}</div>
                      </div>
                      <div style={{ color: "#fff", fontWeight: 1000, fontSize: 15 }}>{event.score}</div>
                      <div style={{ color: event.lifeLost ? "#ff6378" : "#72f0a8", fontSize: 10, fontWeight: 1000, whiteSpace: "nowrap" }}>{event.lifeLost ? `−1 vie · ${event.livesAfter}♥` : event.openingVisit ? "DÉPART" : "VALIDÉ"}</div>
                    </div>)}
                  </div>}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {infoOpen ? (
        <InfoOverlay
          onClose={() => setInfoOpen(false)}
          startingLives={startingLives}
          allowEqualScore={allowEqualScore}
          isChase={isChase}
          modeLabel={modeLabel}
        />
      ) : null}
      {endOpen && finalMatch ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 120,
            background: "rgba(0,0,0,.84)",
            overflowY: "auto",
            padding: "16px 10px calc(18px + env(safe-area-inset-bottom))",
          }}
        >
          <div
            style={{
              width: "min(760px,100%)",
              margin: "0 auto",
              borderRadius: 24,
              border: `1px solid ${accent}66`,
              background: "linear-gradient(180deg,#1a101b,#07070b)",
              boxShadow: "0 28px 80px rgba(0,0,0,.78)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: 18,
                textAlign: "center",
                background: `radial-gradient(circle at 50% 0%,${accent}30,transparent 65%)`,
              }}
            >
              <div
                style={{
                  color: "rgba(255,255,255,.55)",
                  fontSize: 10,
                  fontWeight: 1000,
                  letterSpacing: 1.2,
                }}
              >
                PARTIE TERMINÉE
              </div>
              <div
                style={{
                  marginTop: 4,
                  color: accent,
                  fontSize: 26,
                  fontWeight: 1000,
                  textTransform: "uppercase",
                  textShadow: `0 0 18px ${accent}77`,
                }}
              >
                {modeLabel}
              </div>
              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Avatar
                  player={finalMatch.summary.rankings[0]}
                  size={72}
                  active
                />
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      color: "rgba(255,255,255,.52)",
                      fontSize: 10,
                      fontWeight: 1000,
                    }}
                  >
                    VAINQUEUR
                  </div>
                  <div
                    style={{ color: "#fff", fontSize: 21, fontWeight: 1000 }}
                  >
                    {finalMatch.winnerName}
                  </div>
                  <div
                    style={{ color: "#ff9bdc", fontSize: 11, fontWeight: 900 }}
                  >
                    {finalMatch.summary.rankings[0]?.livesLeft} vie(s)
                    restante(s)
                  </div>
                </div>
              </div>
            </div>
            <div style={{ padding: "0 14px 14px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3,minmax(0,1fr))",
                  gap: 8,
                }}
              >
                <Kpi
                  label="Durée"
                  value={fmtDuration(finalMatch.summary.durationMs)}
                  tone="#d8b7ff"
                />
                <Kpi
                  label="Volées"
                  value={finalMatch.summary.totalVisits}
                  tone="#ffca65"
                />
                <Kpi
                  label="Meilleure volée"
                  value={finalMatch.summary.highestVisit}
                  tone="#72f0a8"
                />
              </div>
              <div
                style={{
                  marginTop: 12,
                  color: accent,
                  fontSize: 11,
                  fontWeight: 1000,
                  letterSpacing: 0.8,
                }}
              >
                CLASSEMENT ET STATISTIQUES
              </div>
              <div
                style={{
                  marginTop: 7,
                  display: "grid",
                  gap: 9,
                }}
              >
                {finalMatch.summary.rankings.map((p: any) => {
                  const playerStats = [
                    { label: "Vies restantes", value: p.livesLeft, tone: "#ff9bdc" },
                    { label: "Vies perdues", value: p.livesLost, tone: "#ff7f91" },
                    { label: "Volées", value: p.visits, tone: "#ffca65" },
                    { label: "Moyenne", value: fmt1(p.avgVisit), tone: "#d8b7ff" },
                    { label: "Meilleure volée", value: p.bestVisit, tone: "#72f0a8" },
                    { label: "Réussite", value: `${p.successRate}%`, tone: "#72f0a8" },
                    { label: "Échecs", value: p.failedVisits, tone: "#ff7f91" },
                    { label: "Meilleure marge", value: `+${p.bestMargin}`, tone: "#7edcff" },
                    { label: "Simples", value: p.singles, tone: "#d8b7ff" },
                    { label: "Doubles", value: p.doubles, tone: "#7edcff" },
                    { label: "Triples", value: p.triples, tone: "#ff8bd6" },
                    { label: "Bull", value: p.bulls, tone: "#72f0a8" },
                    { label: "DBull", value: p.dbulls, tone: "#ffca65" },
                    { label: "Miss", value: p.misses, tone: "#ff7f91" },
                  ];

                  return (
                    <div
                      key={p.id}
                      style={{
                        minWidth: 0,
                        padding: 10,
                        borderRadius: 16,
                        border: p.isWinner
                          ? `1px solid ${accent}88`
                          : "1px solid rgba(255,255,255,.09)",
                        background: p.isWinner
                          ? `linear-gradient(135deg,${accent}17,rgba(255,255,255,.035))`
                          : "linear-gradient(135deg,rgba(255,255,255,.055),rgba(255,255,255,.018))",
                        boxShadow: p.isWinner
                          ? `0 0 20px ${accent}18`
                          : "none",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 9,
                          minWidth: 0,
                        }}
                      >
                        <div
                          style={{
                            width: 27,
                            height: 27,
                            borderRadius: "50%",
                            flex: "0 0 auto",
                            display: "grid",
                            placeItems: "center",
                            border: `1px solid ${p.isWinner ? accent : "rgba(255,255,255,.16)"}`,
                            background: p.isWinner
                              ? `${accent}22`
                              : "rgba(255,255,255,.055)",
                            color: p.isWinner ? "#ff9bdc" : "rgba(255,255,255,.75)",
                            fontSize: 11,
                            fontWeight: 1000,
                          }}
                        >
                          {p.rank}
                        </div>
                        <Avatar player={p} size={40} active={p.isWinner} />
                        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                          <div
                            style={{
                              color: p.isWinner ? "#ff9bdc" : "#fff",
                              fontSize: 13,
                              fontWeight: 1000,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {p.name} {p.isWinner ? "🏆" : ""}
                          </div>
                          <div
                            style={{
                              marginTop: 2,
                              color: "rgba(255,255,255,.52)",
                              fontSize: 9.5,
                              fontWeight: 850,
                            }}
                          >
                            {p.visits} volée(s) • moyenne {fmt1(p.avgVisit)}
                          </div>
                        </div>
                        <HeartKpi value={p.livesLeft} size={42} active={p.isWinner} />
                      </div>

                      <div
                        style={{
                          marginTop: 10,
                          display: "grid",
                          gridTemplateColumns: "repeat(2,minmax(0,1fr))",
                          gap: 6,
                        }}
                      >
                        {playerStats.map((stat) => (
                          <div
                            key={stat.label}
                            style={{
                              minWidth: 0,
                              minHeight: 42,
                              padding: "7px 8px",
                              borderRadius: 11,
                              border: `1px solid ${stat.tone}2d`,
                              background: "rgba(0,0,0,.26)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 7,
                            }}
                          >
                            <span
                              style={{
                                minWidth: 0,
                                color: "rgba(255,255,255,.56)",
                                fontSize: 9,
                                lineHeight: 1.1,
                                fontWeight: 950,
                                textTransform: "uppercase",
                                overflowWrap: "anywhere",
                              }}
                            >
                              {stat.label}
                            </span>
                            <strong
                              style={{
                                flex: "0 0 auto",
                                color: stat.tone,
                                fontSize: 15,
                                lineHeight: 1,
                                fontWeight: 1000,
                                textShadow: `0 0 10px ${stat.tone}44`,
                              }}
                            >
                              {stat.value}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* V182 : journal des 8 dernières volées, utile pour CHASE et 5 VIES. */}
              {Array.isArray(finalMatch?.payload?.visitHistory) && finalMatch.payload.visitHistory.length > 0 ? (
                <section aria-label="Dernières volées" style={{ marginTop: 13 }}>
                  <div style={{ color: accent, fontSize: 11, fontWeight: 1000, marginBottom: 7 }}>DERNIÈRES VOLÉES</div>
                  <div style={{ display: "grid", gap: 6 }}>
                    {finalMatch.payload.visitHistory.slice(-8).reverse().map((visit: VisitEvent) => (
                      <div key={visit.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 7, padding: "8px 10px", borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.035)" }}>
                        <div style={{ minWidth: 0, flex: "1 1 145px" }}>
                          <div style={{ color: "#fff", fontSize: 11, fontWeight: 950 }}>{visit.playerName}</div>
                          <div style={{ color: "rgba(255,255,255,.56)", fontSize: 9.5 }}>
                            {visit.openingVisit ? "Score d'ouverture" : `Objectif : ${visit.required} pts`} · {visit.darts.length ? visit.darts.map(fmtDart).join(" / ") : "Score direct"}
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 16, fontWeight: 1000, color: visit.lifeLost ? "#ff7f91" : "#72f0a8" }}>{visit.score} pts</div>
                          <div style={{ fontSize: 9, color: visit.lifeLost ? "#ff7f91" : "#72f0a8" }}>{visit.lifeLost ? `−1 vie · ${visit.livesAfter} restante(s)` : visit.openingVisit ? "Cible posée" : "Objectif atteint"}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
              <div role="status" aria-live="polite" style={{ textAlign: "center", marginTop: 10, fontSize: 11, fontWeight: 850, color: saveStatus === "failed" ? "#ff889a" : "#d5deed" }}>
                {saveStatus === "saving" ? "Sauvegarde History V4 en cours…" : saveStatus === "failed" ? "Sauvegarde locale échouée : réessaie avant de quitter." : saveStatus === "saved" ? "Résultat confirmé dans History V4." : "Préparation de la sauvegarde…"}
              </div>
              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: "1fr 1.25fr",
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (saveStatus !== "saved") return;
                    go("five_lives_config", isChase ? { variantId: "chase", launchMode: "arcade" } : { launchMode: (config as any)?.quickParty ? "quick" : "arcade" });
                  }}
                  disabled={saveStatus !== "saved"}
                  style={{
                    height: 44,
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,.16)",
                    background: "rgba(255,255,255,.045)",
                    color: "#fff",
                    fontWeight: 1000,
                  }}
                >
                  REJOUER
                </button>
                <button
                  type="button"
                  onClick={finishAndSave}
                  disabled={saveStatus === "saving"}
                  style={{
                    height: 44,
                    borderRadius: 999,
                    border: 0,
                    background: "linear-gradient(90deg,#ff4fb8,#ff9cda)",
                    color: "#260018",
                    fontWeight: 1000,
                    boxShadow: `0 12px 28px ${accent}33`,
                  }}
                >
                  {saveStatus === "saving" ? "ENREGISTREMENT..." : saveStatus === "failed" ? "RÉESSAYER LA SAUVEGARDE" : "VOIR HISTORIQUE"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
