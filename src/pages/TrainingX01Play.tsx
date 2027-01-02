import {TRAINING_X01_CHECKOUT_SEMANTICS, trainingX01Opportunity, replayTrainingX01, qualifyTrainingX01Visit, trainingX01AimedEvidence} from "../training/stats/trainingX01Evidence";
// ============================================
// src/pages/TrainingX01Play.tsx
// X01 solo — Training compact + Radar + Sparkline overlay
// ============================================

import React from "react";
import X01DoubleAimPicker from "../components/X01DoubleAimPicker";
import {getDraftAimedDoubles} from "../lib/x01FloatingStats";
import Keypad from "../components/Keypad";
import cricketDartSvg from "../ui_assets/cricket-dart.svg";
import { mssHitColor } from "../lib/mssVisualCharter";
import { useFullscreenPlay } from "../hooks/useFullscreenPlay";
import type { Dart as UIDart, Profile } from "../lib/types";
import { playSound } from "../lib/sound";
import { useCurrentProfile } from "../hooks/useCurrentProfile";
import { TrainingStore, type TrainingX01Session } from "../lib/TrainingStore";
import { onlineApi } from "../lib/onlineApi";
import { History } from "../lib/history";
import {
  appendTrainingVisit,
  recordSoloTrainingResult,
} from "../training/stats/trainingSessionRecorder";
import {
  getTrainingDetailedSessions,
  recordTrainingGroupSession,
  type TrainingDetailedSession,
  type TrainingGroupSession,
} from "../training/stats/trainingStatsHub";
import TrainingPlayLayout from "../training/ui/TrainingPlayLayout";
import TrainingComparisonSummary from "../training/ui/TrainingComparisonSummary";


// --------------------------------------------------
// PERSISTENCE LOCALSTORAGE — TRAINING X01
// --------------------------------------------------

const TRAINING_X01_STATS_KEY = "dc_training_x01_stats_v1";

function loadTrainingStatsFromStorage(): TrainingFinishStats[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TRAINING_X01_STATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x, idx) => ({
      ...x,
      id: typeof x?.id === "string" && x.id ? x.id : `${Number(x?.date) || Date.now()}-${idx}`,
      profileId:
        x?.profileId !== undefined && x?.profileId !== null && String(x.profileId).trim() !== ""
          ? String(x.profileId)
          : undefined,
      date: Number(x.date) || Date.now(),
      darts: Number(x.darts) || 0,
      avg3D: Number(x.avg3D) || 0,
      pctS: Number(x.pctS) || 0,
      pctD: Number(x.pctD) || 0,
      pctT: Number(x.pctT) || 0,
      bestVisit: Number(x.bestVisit) || 0,
      checkout: Number(x.checkout ?? x.bestCheckout) || 0,
      checkoutScoreSemantics: x.checkoutScoreSemantics === "visit_remaining" ? "visit_remaining" : undefined,
      lastCheckoutDart: x.lastCheckoutDart,
      startScore: x.startScore,
      outMode: x.outMode,
      best9Score: Number(x.best9Score) || 0,
      // nouveaux champs (fallback 0 si absents dans les anciennes sessions)
      hitsS: Number(x.hitsS) || 0,
      hitsD: Number(x.hitsD) || 0,
      hitsT: Number(x.hitsT) || 0,
      miss: Number(x.miss) || 0,
      bull: Number(x.bull) || 0,
      dBull: Number(x.dBull) || 0,
      bust: Number(x.bust) || 0,
      coAttempts: x.coAttempts==null?undefined:Number(x.coAttempts),
      coSuccess: x.coSuccess==null?undefined:Number(x.coSuccess),
      // 🔥 NEW : heatmap radar agrégée par segment
      bySegment: x.bySegment ? x.bySegment : {},
      bySegmentS: x.bySegmentS ? x.bySegmentS : {},
      bySegmentD: x.bySegmentD ? x.bySegmentD : {},
      bySegmentT: x.bySegmentT ? x.bySegmentT : {},
    })) as TrainingFinishStats[];
  } catch {
    return [];
  }
}

function saveTrainingStatsToStorage(list: TrainingFinishStats[]) {
  if (typeof window === "undefined") return;
  try {
    const sorted = [...list].sort((a, b) => Number(a.date || 0) - Number(b.date || 0));
    let current = sorted;

    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        window.localStorage.setItem(TRAINING_X01_STATS_KEY, JSON.stringify(current));
        return;
      } catch (err: any) {
        const name = String(err?.name || "");
        const msg = String(err?.message || "");
        const isQuota =
          name === "QuotaExceededError" ||
          name === "NS_ERROR_DOM_QUOTA_REACHED" ||
          /quota/i.test(name) ||
          /quota/i.test(msg);

        if (!isQuota) throw err;

        if (current.length > 120) {
          current = current.slice(current.length - 120);
          continue;
        }

        current = current.map((row, idx) => {
          if (idx < current.length - 30) {
            return {
              ...row,
              bySegment: {},
              bySegmentS: {},
              bySegmentD: {},
              bySegmentT: {},
            };
          }
          return row;
        });

        if (current.length > 60) {
          current = current.slice(current.length - 60);
          continue;
        }

        if (current.length > 0) {
          current = current.slice(Math.max(0, current.length - 30));
          continue;
        }
      }
    }
  } catch (err) {
    console.warn("saveTrainingStatsToStorage failed", err);
  }
}

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type MetricKey =
  | "darts"
  | "avg3D"
  | "pctS"
  | "pctD"
  | "pctT"
  | "bestVisit"
  | "checkout";

export type RangeKey = "day" | "week" | "month" | "year";

export type TrainingFinishStats = {
  id?: string;
  profileId?: string;
  date: number;
  darts: number;
  avg3D: number;
  pctS: number;
  pctD: number;
  pctT: number;
  bestVisit: number;
  checkout: number;
  checkoutScoreSemantics?: "visit_remaining";
  lastCheckoutDart?: number;
  startScore?: number;
  outMode?: "simple" | "double" | "master";
  best9Score?: number;

  // ✅ champs supplémentaires pour StatsHub / stats détaillées
  hitsS: number;
  hitsD: number;
  hitsT: number;
  miss: number;
  bull: number;
  dBull: number;
  bust: number;
  checkoutAttemptSemantics?: typeof TRAINING_X01_CHECKOUT_SEMANTICS;
  coAttempts?: number;
  coSuccess?: number;

  // 🔥 NEW : heatmap radar, somme pondérée par segment ("20", "5", "25"...)
  bySegment: Record<string, number>;
  bySegmentS: Record<string, number>;
  bySegmentD: Record<string, number>;
  bySegmentT: Record<string, number>;
};

export type HitMap = Record<string, number>;

export type SparkPoint = {
  date: number;
  value: number;
};

// --------------------------------------------------
// CONSTANTES
// --------------------------------------------------

export const START_CHOICES = [301, 501, 701, 901] as const;
export const OUT_CHOICES = ["simple", "double", "master"] as const;

export const SEGMENTS: number[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
  3, 19, 7, 16, 8, 11, 14, 9, 12, 5, 25,
];

// --------------------------------------------
// Upload online (mock ou vrai backend)
// --------------------------------------------
async function uploadTrainingX01Online(opts: {
  profile: Profile | null;
  stats: TrainingFinishStats;
  darts: UIDart[];
}) {
  const { profile, stats, darts } = opts;

  try {
    await onlineApi.uploadMatch({
      mode: "x01",
      isTraining: true,
      payload: {
        kind: "training_x01",
        profileId: profile?.id ?? null,
        profileName: profile?.name ?? null,
        stats,
        darts,
      },
      startedAt: stats.date ?? Date.now(),
      finishedAt: Date.now(),
    });
    console.log("[online] training_x01 uploaded");
  } catch (e) {
    console.warn("[online] upload training_x01 failed:", e);
  }
}

// --------------------------------------------------
// HELPERS — DARTS
// --------------------------------------------------

export function dartValue(d: UIDart) {
  if (!d) return 0;
  if (d.v === 25 && d.mult === 2) return 50;
  if (d.v === 25) return 25;
  if (d.v === 0) return 0;
  return d.v * d.mult;
}

export function throwTotal(throwDarts: UIDart[]) {
  return (throwDarts || []).reduce((acc, d) => acc + dartValue(d), 0);
}

// --------------------------------------------------
// HELPERS — OUTPUT MODE / BUST LOGIC
// --------------------------------------------------

export function isValidOut(
  d: UIDart,
  outMode: "simple" | "double" | "master"
): boolean {
  if (!d) return false;
  const val = dartValue(d);

  if (outMode === "simple") {
    return val > 0;
  }

  if (outMode === "double") {
    if (d.v === 25 && d.mult === 2) return true; // DBULL
    return d.mult === 2;
  }

  if (outMode === "master") {
    if (d.v === 25 && d.mult === 2) return true;
    if (d.mult === 2 || d.mult === 3) return true;
    return false;
  }

  return false;
}

// --------------------------------------------------
// HELPERS — CHIP DESIGN
// --------------------------------------------------

export function chipBg(d?: UIDart) {
  if (!d) {
    return "linear-gradient(180deg,#222227,#111117)";
  }

  if (d.v === 25) {
    if (d.mult === 2) {
      return "var(--mss-hit-bull50-bg)";
    }
    return "var(--mss-hit-bull25-bg)";
  }

  if (d.mult === 3) {
    return "linear-gradient(180deg,#5a2a7a,#37154c)";
  }
  if (d.mult === 2) {
    return "linear-gradient(180deg,#106a6a,#043c3f)";
  }
  return "linear-gradient(180deg,#ffcf61,#c17b0c)";
}

export function chipLabel(d?: UIDart): string {
  if (!d) return "—";
  if (d.v === 0) return "MISS";
  if (d.v === 25) return d.mult === 2 ? "BULL50" : "BULL25";
  const prefix = d.mult === 2 ? "D" : d.mult === 3 ? "T" : "S";
  return `${prefix}${d.v}`;
}

// --------------------------------------------------
// HELPERS — AVG / PERCENT
// --------------------------------------------------

export function percent(part: number, total: number): string {
  if (total <= 0) return "0.0%";
  return ((part / total) * 100).toFixed(1) + "%";
}

// --------------------------------------------------
// SPARKLINE HELPERS
// --------------------------------------------------

export function filterByRange(
  items: TrainingFinishStats[],
  range: RangeKey
): TrainingFinishStats[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  let span = 7;
  if (range === "day") span = 1;
  if (range === "month") span = 30;
  if (range === "year") span = 365;

  const minDate = now - span * day;
  return items.filter((x) => x.date >= minDate);
}

export function getMetricValue(
  item: TrainingFinishStats,
  key: MetricKey
): number {
  switch (key) {
    case "darts":
      return item.darts;
    case "avg3D":
      return item.avg3D;
    case "pctS":
      return item.pctS;
    case "pctD":
      return item.pctD;
    case "pctT":
      return item.pctT;
    case "bestVisit":
      return item.bestVisit;
    case "checkout":
      return item.checkout;
    default:
      return 0;
  }
}

// ============================================
// RadarHitChart — cible précision
// ============================================

function RadarHitChart({ hitMap }: { hitMap: HitMap }) {
  const size = 160;
  const center = size / 2;
  const maxRadius = size / 2 - 16;

  const values = SEGMENTS.map((key) => hitMap[String(key)] ?? 0);
  const maxVal = Math.max(...values, 1);

  const polygonPoints = SEGMENTS.map((key, idx) => {
    const v = hitMap[String(key)] ?? 0;
    const ratio = v / maxVal;
    const radius = maxRadius * ratio;
    const angle = (Math.PI * 2 * idx) / SEGMENTS.length - Math.PI / 2;
    const x = center + radius * Math.cos(angle);
    const y = center + radius * Math.sin(angle);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  const guideRings = [0.4, 0.7, 1];

  return (
    <svg
      width={size}
      height={size}
      style={{
        borderRadius: "50%",
        background:
          "radial-gradient(circle at 50% 50%, #1d1d21 0%, #050507 70%, #000000 100%)",
        boxShadow: "0 0 16px rgba(0,0,0,0.7)",
      }}
    >
      <defs>
        <radialGradient id="radarFill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe69b" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#ffb800" stopOpacity="0.35" />
        </radialGradient>
      </defs>

      {guideRings.map((r, i) => (
        <circle
          key={i}
          cx={center}
          cy={center}
          r={maxRadius * r}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={1}
          fill="none"
        />
      ))}

      {SEGMENTS.map((_key, idx) => {
        const angle = (Math.PI * 2 * idx) / SEGMENTS.length - Math.PI / 2;
        const x = center + maxRadius * Math.cos(angle);
        const y = center + maxRadius * Math.sin(angle);
        return (
          <line
            key={"r" + idx}
            x1={center}
            y1={center}
            x2={x}
            y2={y}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={1}
          />
        );
      })}

      <polygon
        points={polygonPoints}
        fill="url(#radarFill)"
        stroke="#ffcc55"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />

      {SEGMENTS.map((key, idx) => {
        const angle = (Math.PI * 2 * idx) / SEGMENTS.length - Math.PI / 2;
        const radius = maxRadius + 8;
        const x = center + radius * Math.cos(angle);
        const y = center + radius * Math.sin(angle) + 3;
        return (
          <text
            key={"lbl" + key}
            x={x}
            y={y}
            textAnchor="middle"
            fontSize={8}
            fontWeight={600}
            fill="rgba(245,245,255,0.9)"
          >
            {key}
          </text>
        );
      })}
    </svg>
  );
}

// ============================================
// Sparkline PRO (utilisée dans overlay Progression)
// ============================================

function SparkChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: "2px 8px",
        borderRadius: 999,
        border: active
          ? "1px solid rgba(255,200,90,0.9)"
          : "1px solid rgba(255,255,255,0.16)",
        background: active
          ? "linear-gradient(180deg,#ffcf61,#c17b0c)"
          : "rgba(10,10,12,0.95)",
        color: active ? "#221600" : "rgba(225,225,240,0.9)",
        fontSize: 11,
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}

function TimeSelector({
  range,
  onChange,
}: {
  range: RangeKey;
  onChange: (r: RangeKey) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <SparkChip
        label="J"
        active={range === "day"}
        onClick={() => onChange("day")}
      />
      <SparkChip
        label="S"
        active={range === "week"}
        onClick={() => onChange("week")}
      />
      <SparkChip
        label="M"
        active={range === "month"}
        onClick={() => onChange("month")}
      />
      <SparkChip
        label="A"
        active={range === "year"}
        onClick={() => onChange("year")}
      />
    </div>
  );
}

function MetricSelector({
  metric,
  onChange,
}: {
  metric: MetricKey;
  onChange: (m: MetricKey) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
      }}
    >
      <SparkChip
        label="Darts"
        active={metric === "darts"}
        onClick={() => onChange("darts")}
      />
      <SparkChip
        label="3D"
        active={metric === "avg3D"}
        onClick={() => onChange("avg3D")}
      />
      <SparkChip
        label="%S"
        active={metric === "pctS"}
        onClick={() => onChange("pctS")}
      />
      <SparkChip
        label="%D"
        active={metric === "pctD"}
        onClick={() => onChange("pctD")}
      />
      <SparkChip
        label="%T"
        active={metric === "pctT"}
        onClick={() => onChange("pctT")}
      />
      <SparkChip
        label="BV"
        active={metric === "bestVisit"}
        onClick={() => onChange("bestVisit")}
      />
      <SparkChip
        label="CO"
        active={metric === "checkout"}
        onClick={() => onChange("checkout")}
      />
    </div>
  );
}

function Sparkline({
  sessions,
  range,
  metric,
  onRangeChange,
  onMetricChange,
}: {
  sessions: TrainingFinishStats[];
  range: RangeKey;
  metric: MetricKey;
  onRangeChange: (r: RangeKey) => void;
  onMetricChange: (m: MetricKey) => void;
}) {
  const filtered = filterByRange(sessions, range);

  const width = 320;
  const height = 90;
  const padX = 16;
  const padY = 12;

  if (filtered.length === 0) {
    return (
      <div
        style={{
          padding: "10px 12px 12px",
          borderRadius: 14,
          border: "1px solid rgba(255,255,255,0.12)",
          background:
            "linear-gradient(180deg,rgba(12,12,18,0.98),rgba(7,7,11,0.98))",
        }}
      >
        <div
          style={{
            fontSize: 12,
            color: "rgba(225,225,240,0.9)",
            marginBottom: 6,
          }}
        >
          Progression
        </div>

        <div
          style={{
            marginTop: 4,
            fontSize: 12,
            color: "rgba(200,200,220,0.75)",
            textAlign: "center",
          }}
        >
          Aucune partie terminée sur cette période.
        </div>

        {/* Boutons sous la zone de message */}
        <div
          style={{
            marginTop: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <MetricSelector metric={metric} onChange={onMetricChange} />
          <TimeSelector range={range} onChange={onRangeChange} />
        </div>
      </div>
    );
  }

  const minTs = Math.min(...filtered.map((s) => s.date));
  const maxTs = Math.max(...filtered.map((s) => s.date));
  const minY = Math.min(...filtered.map((s) => getMetricValue(s, metric)));
  const maxY = Math.max(...filtered.map((s) => getMetricValue(s, metric)));
  const spanTs = maxTs - minTs || 1;
  const spanY = maxY - minY || 1;

  const points = filtered.map((s) => {
    const x =
      padX + ((s.date - minTs) / spanTs) * (width - padX * 2);
    const y =
      height -
      padY -
      ((getMetricValue(s, metric) - minY) / spanY) *
        (height - padY * 2);
    return { x, y, ...s };
  });

  const poly = points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const last = points[points.length - 1];

  function formatDate(ts: number) {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, {
      day: "2-digit",
      month: "2-digit",
    });
  }

  return (
    <div
      style={{
        padding: "10px 12px 12px",
        borderRadius: 14,
        border: "1px solid rgba(255,255,255,0.12)",
        background:
          "linear-gradient(180deg,rgba(12,12,18,0.98),rgba(7,7,11,0.98))",
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "rgba(225,225,240,0.9)",
          marginBottom: 6,
        }}
      >
        Progression
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginTop: 2,
        }}
      >
        <svg width={width} height={height}>
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={1}
          />

          <polyline
            points={poly}
            fill="none"
            stroke="#ffcf61"
            strokeWidth={1.8}
          />

          <circle
            cx={last.x}
            cy={last.y}
            r={4}
            fill="#ffcf61"
            stroke="#3b2600"
            strokeWidth={1}
          />
        </svg>

        <div
          style={{
            fontSize: 12,
            color: "#ffcf61",
            fontWeight: 700,
            minWidth: 110,
            textAlign: "right",
          }}
        >
          {getMetricValue(last, metric).toFixed(1)} — {formatDate(last.date)}
        </div>
      </div>

      {/* 🔽 Boutons SOUS la courbe */}
      <div
        style={{
          marginTop: 10,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <MetricSelector metric={metric} onChange={onMetricChange} />
        <TimeSelector range={range} onChange={onRangeChange} />
      </div>
    </div>
  );
}

// ============================================
// Mini tableau stats (S1 optimisé)
// ============================================

function TrainingStatsTable({
  avg3D,
  avg1D,
  bestVisit,
  darts,
  hitRate,
  pctS,
  pctD,
  pctT,
  miss,
  bull,
  dbull,
  bust,
}: {
  avg3D: string;
  avg1D: string;
  bestVisit: number;
  darts: number;
  hitRate: string;
  pctS: string;
  pctD: string;
  pctT: string;
  miss: number;
  bull: number;
  dbull: number;
  bust: number;
}) {
  const rowStyle: React.CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 11,
  };

  const labelStyle: React.CSSProperties = {
    color: "#ffcf61",
    fontWeight: 700,
  };

  const valueStyle: React.CSSProperties = {
    color: "#ffffff",
    fontWeight: 700,
  };

  const sepStyle: React.CSSProperties = {
    height: 1,
    margin: "4px 0",
    background:
      "linear-gradient(90deg,rgba(255,207,97,0.0),rgba(255,207,97,0.55),rgba(193,123,12,0.5),rgba(255,207,97,0.0))",
  };

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      {/* Moy.3D */}
      <div style={rowStyle}>
        <span style={labelStyle}>AVG3D</span>
        <span style={valueStyle}>{avg3D}</span>
      </div>
      <div style={sepStyle} />

      {/* Moy.1D */}
      <div style={rowStyle}>
        <span style={labelStyle}>Moy.1D</span>
        <span style={valueStyle}>{avg1D}</span>
      </div>
      <div style={sepStyle} />

      {/* Best Visit */}
      <div style={rowStyle}>
        <span style={labelStyle}>Best Visit</span>
        <span style={valueStyle}>{bestVisit}</span>
      </div>

      <div
        style={{
          height: 1,
          margin: "6px 0 4px",
          background:
            "linear-gradient(90deg,rgba(255,207,97,0.0),rgba(255,207,97,0.7),rgba(193,123,12,0.7),rgba(255,207,97,0.0))",
        }}
      />

      {/* Darts / %Hits */}
      <div style={rowStyle}>
        <span style={labelStyle}>Darts</span>
        <span style={valueStyle}>{darts}</span>
      </div>
      <div style={sepStyle} />
      <div style={rowStyle}>
        <span style={labelStyle}>%Hits</span>
        <span style={valueStyle}>{hitRate}</span>
      </div>

      <div
        style={{
          height: 1,
          margin: "6px 0 4px",
          background:
            "linear-gradient(90deg,rgba(255,207,97,0.0),rgba(255,207,97,0.7),rgba(193,123,12,0.7),rgba(255,207,97,0.0))",
        }}
      />

      {/* S / D / T */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3,1fr)",
          gap: 4,
          fontSize: 10.5,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>S%</div>
          <div style={valueStyle}>{pctS}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>D%</div>
          <div style={valueStyle}>{pctD}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>T%</div>
          <div style={valueStyle}>{pctT}</div>
        </div>
      </div>

      <div
        style={{
          height: 1,
          margin: "6px 0 4px",
          background:
            "linear-gradient(90deg,rgba(255,207,97,0.0),rgba(255,207,97,0.7),rgba(193,123,12,0.7),rgba(255,207,97,0.0))",
        }}
      />

      {/* Miss / Bull / DBull / Bust */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4,1fr)",
          gap: 4,
          fontSize: 10.5,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>Miss</div>
          <div style={valueStyle}>{miss}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>Bull</div>
          <div style={valueStyle}>{bull}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>DBull</div>
          <div style={valueStyle}>{dbull}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={labelStyle}>Bust</div>
          <div style={valueStyle}>{bust}</div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------
   VOLÉE EN COURS — 3 chips + total sur une seule ligne
   (le total juste après le 3ᵉ bloc, le tout centré)
   + rouge si bustLock actif
---------------------------------------------------------*/

function ThrowPreviewBar({
  darts,
  isBustLocked,
}: {
  darts: UIDart[];
  isBustLocked: boolean;
}) {
  return <div className="mssX01TrainingVisit" aria-label="Volée en cours">
    <div className="mssAdaptiveVisit">{[0,1,2].map(i=><div key={i} style={{color:mssHitColor(darts[i])}}><img src={cricketDartSvg} alt="" style={{opacity:darts[i]?1:.3}}/><strong>{chipLabel(darts[i])}</strong></div>)}</div>
    <strong style={{textAlign:"center",color:isBustLocked?"#fc5361":"#ffc341"}}>{isBustLocked?"BUST":`${throwTotal(darts)} pts`}</strong>
  </div>;
}

type X01TrainingParticipant = {
  id: string;
  name: string;
  avatarDataUrl?: string | null;
  avatarUrl?: string | null;
  teamId?: string | null;
  teamName?: string | null;
  teamLogo?: string | null;
};

function makeX01GroupSessionId() {
  return `training-group-training_x01-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeX01TrainingQueue(config: any, fallbackProfile: Profile | null): X01TrainingParticipant[] {
  const source = Array.isArray(config?.trainingParticipants) ? config.trainingParticipants : [];
  const fallback = fallbackProfile?.id
    ? [{
        id: String(fallbackProfile.id),
        name: String(fallbackProfile.name || "Joueur"),
        avatarDataUrl: (fallbackProfile as any)?.avatarDataUrl || null,
        avatarUrl: (fallbackProfile as any)?.avatarUrl || (fallbackProfile as any)?.avatar || null,
      }]
    : [];
  const raw = source.length ? source : fallback;
  const seen = new Set<string>();
  const out: X01TrainingParticipant[] = [];
  for (const item of raw) {
    const id = String(item?.id || item?.profileId || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: String(item?.name || "Joueur"),
      avatarDataUrl: item?.avatarDataUrl || null,
      avatarUrl: item?.avatarUrl || item?.avatar || null,
      teamId: item?.teamId ? String(item.teamId) : null,
      teamName: item?.teamName ? String(item.teamName) : null,
      teamLogo: item?.teamLogo || null,
    });
  }
  return out;
}

function x01TrainingPerformance(session: TrainingDetailedSession) {
  const metrics: any = session?.metrics || {};
  const avg3 = Number(metrics.avg3 ?? metrics.avg3D ?? metrics.score);
  if (Number.isFinite(avg3)) return Math.max(0, avg3);
  return Math.max(0, Number(session?.points || 0));
}

// ============================================
// Composant principal
// ============================================

export default function TrainingX01Play({
  go,
  params,
}: {
  go?: (tab: any, p?: any) => void;
  params?: any;
}) {
  useFullscreenPlay();
  const fallbackProfile = useCurrentProfile() as Profile | null;

  // --------------------------------------------------
  // CONFIG + FILE DE PARTICIPANTS TRAINING
  // --------------------------------------------------
  const incomingCfg = (params?.config || params) as any;
  const lockedCfg = !!incomingCfg?.locked;
  const incomingStart = incomingCfg?.startScore;
  const incomingOut = incomingCfg?.outMode;
  const queue = React.useMemo(
    () => normalizeX01TrainingQueue(incomingCfg, fallbackProfile),
    [incomingCfg, fallbackProfile?.id]
  );
  const [participantIndex, setParticipantIndex] = React.useState(0);
  const [groupSummary, setGroupSummary] = React.useState<TrainingGroupSession | null>(null);
  const groupSessionIdRef = React.useRef<string>(String(incomingCfg?.groupSessionId || makeX01GroupSessionId()));
  const groupStartedAtRef = React.useRef<number>(Number(incomingCfg?.groupStartedAt || Date.now()) || Date.now());
  const activeParticipant = queue[participantIndex] || null;
  const currentProfile = (activeParticipant
    ? ({
        ...(fallbackProfile && String(fallbackProfile.id) === String(activeParticipant.id) ? fallbackProfile : {}),
        id: activeParticipant.id,
        name: activeParticipant.name,
        avatarDataUrl: activeParticipant.avatarDataUrl || null,
        avatarUrl: activeParticipant.avatarUrl || null,
      } as any)
    : fallbackProfile) as Profile | null;
  const isGroupTraining = queue.length > 1 || incomingCfg?.participantMode === "teams";

  let avatarSrc: string | null = null;
  if (currentProfile) {
    const p = currentProfile as any;
    avatarSrc =
      (typeof p.avatarDataUrl === "string" && p.avatarDataUrl) ||
      (typeof p.avatarUrl === "string" && p.avatarUrl) ||
      (typeof p.avatar === "string" && p.avatar) ||
      (typeof p.avatar_data_url === "string" && p.avatar_data_url) ||
      (typeof p.avatar_url === "string" && p.avatar_url) ||
      null;
    if (!avatarSrc && p.avatar && typeof p.avatar === "object") {
      avatarSrc = p.avatar.dataUrl || p.avatar.url || null;
    }
  }

  const [startScore, setStartScore] = React.useState<301 | 501 | 701 | 901>(() => {
    const v = Number(incomingStart);
    return v === 301 || v === 501 || v === 701 || v === 901 ? (v as any) : 501;
  });
  const [outMode, setOutMode] = React.useState<
    "simple" | "double" | "master"
  >(() => {
    const v = String(incomingOut || "").toLowerCase();
    return v === "simple" || v === "double" || v === "master" ? (v as any) : "double";
  });

  const [remaining, setRemaining] = React.useState<number>(startScore);
  const [currentThrow, setCurrentThrow] = React.useState<UIDart[]>([]);
  const [multiplier, setMultiplier] = React.useState<1 | 2 | 3>(1);

  const [totalDarts, setTotalDarts] = React.useState(0);
  const [totalHits, setTotalHits] = React.useState(0);
  const [bestVisit, setBestVisit] = React.useState(0);

  const [singleHits, setSingleHits] = React.useState(0);
  const [doubleHits, setDoubleHits] = React.useState(0);
  const [tripleHits, setTripleHits] = React.useState(0);

  const [bullHits, setBullHits] = React.useState(0);
  const [dBullHits, setDBullHits] = React.useState(0);
  const [missHits, setMissHits] = React.useState(0);
  const [bustCount, setBustCount] = React.useState(0);

  const [hitMap, setHitMap] = React.useState<HitMap>({});
  const [finishedSessions, setFinishedSessions] = React.useState<
    TrainingFinishStats[]
  >(() => loadTrainingStatsFromStorage());
  const [hitMapS, setHitMapS] = React.useState<HitMap>({});
  const [hitMapD, setHitMapD] = React.useState<HitMap>({});
  const [hitMapT, setHitMapT] = React.useState<HitMap>({});
  const [metricKey, setMetricKey] = React.useState<MetricKey>("darts");
  const [rangeKey, setRangeKey] = React.useState<RangeKey>("week");

  const [showAimPicker,setShowAimPicker] = React.useState(false);
  const [showProgress, setShowProgress] = React.useState(false);
  const [checkoutAttempts, setCheckoutAttempts] = React.useState(0);

  // partie commencée ou non
  const [started, setStarted] = React.useState(false);

  // fenètre de fin de partie
  const [showEndModal, setShowEndModal] = React.useState(false);

  // bust "forcé" : on a dépassé le score restant pendant la volée
  const [bustLocked, setBustLocked] = React.useState(false);

  const sessionIdRef = React.useRef<string | null>(null);
  const sessionStartedAtRef = React.useRef<number>(Date.now());
  const visitCountRef = React.useRef<number>(0);
  const allDartsRef = React.useRef<UIDart[]>([]);
  const visitHistoryRef = React.useRef<any[]>([]);

  // Helper : démarrer / redémarrer proprement une session Training
  function startNewSession() {
    if (sessionIdRef.current) {
      try {
        TrainingStore.finishSession(sessionIdRef.current);
      } catch (err) {
        console.warn("TrainingX01Play finishSession (prev) failed", err);
      }
      sessionIdRef.current = null;
    }

    const s = TrainingStore.startSession(
      "x01_solo" as any,
      currentProfile?.id ?? null,
      String(startScore)
    );
    sessionIdRef.current = s.id;
    sessionStartedAtRef.current = Date.now();

    setRemaining(startScore);
    setCurrentThrow([]);
    setMultiplier(1);

    setTotalDarts(0);
    setTotalHits(0);
    setBestVisit(0);

    setSingleHits(0);
    setDoubleHits(0);
    setTripleHits(0);

    setBullHits(0);
    setDBullHits(0);
    setMissHits(0);
    setBustCount(0);

    setHitMap({});
    setHitMapS({}); setHitMapD({}); setHitMapT({});
    setShowAimPicker(false);
    visitCountRef.current = 0;
    setStarted(false);
    setShowEndModal(false);
    setCheckoutAttempts(0);
    setBustLocked(false);

    allDartsRef.current = []; // 🔁 on vide le buffer de fléchettes
    visitHistoryRef.current = [];
  }

  React.useEffect(() => {
    startNewSession();

    return () => {
      if (sessionIdRef.current) {
        try {
          TrainingStore.finishSession(sessionIdRef.current);
        } catch (err) {
          console.warn("TrainingX01Play finishSession (cleanup) failed", err);
        }
        sessionIdRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProfile?.id, startScore, outMode]);

  const currentThrowTotal = throwTotal(currentThrow);
  const scoredSoFar = startScore - remaining;
  const avgPerDart = totalDarts > 0 ? scoredSoFar / totalDarts : 0;

  const avg1D = avgPerDart.toFixed(1);
  const avg3D = (avgPerDart * 3).toFixed(1);

  const hitRate =
    totalDarts > 0
      ? ((totalHits / totalDarts) * 100).toFixed(1) + "%"
      : "0.0%";

  const pctS = percent(singleHits, totalHits);
  const pctD = percent(doubleHits, totalHits);
  const pctT = percent(tripleHits, totalHits);

  const effectiveRemaining = Math.max(0, remaining - currentThrowTotal);

  // HANDLERS

  function handleNumber(n: number) {
    if(showAimPicker)return;
    // partie terminée ou bust verrouillé => on ignore
    if (remaining <= 0 || bustLocked || remaining - throwTotal(currentThrow) <= 0) return;

    if (!started) setStarted(true);
    if (currentThrow.length >= 3) return;

    const d: UIDart = { v: n, mult: n===0?1:multiplier };
    const nextThrow = [...currentThrow, d];
    const after = remaining - throwTotal(nextThrow);

    const impossibleDoubleScore =
      (outMode === "double" || outMode === "master") && after === 1;

    if (after < 0 || impossibleDoubleScore || (after===0&&!isValidOut(d,outMode))) {
      // bust automatique dès qu'on dépasse OU qu'on tombe sur 1 en double/master
      setBustLocked(true);
      playSound("bust");
      navigator.vibrate?.([120, 60, 140]);
    } else {
      playSound("dart-hit");
      navigator.vibrate?.(20);
    }

    setCurrentThrow(nextThrow);
    setMultiplier(1);
  }

  function handleBull(bull: 25 | 50) {
    if(showAimPicker)return;
    // partie terminée ou bust verrouillé => on ignore
    if (remaining <= 0 || bustLocked || remaining - throwTotal(currentThrow) <= 0) return;

    if (!started) setStarted(true);
    if (currentThrow.length >= 3) return;

    const d: UIDart = { v: 25, mult: bull === 50 ? 2 : 1 };
    const nextThrow = [...currentThrow, d];
    const after = remaining - throwTotal(nextThrow);

    const impossibleDoubleScore =
      (outMode === "double" || outMode === "master") && after === 1;

    if (after < 0 || impossibleDoubleScore || (after===0&&!isValidOut(d,outMode))) {
      setBustLocked(true);
      playSound("bust");
      navigator.vibrate?.([120, 60, 140]);
    } else {
      playSound("dart-hit");
      navigator.vibrate?.(20);
    }

    setCurrentThrow(nextThrow);
    setMultiplier(1);
  }

  function handleBackspace() {
    if(showAimPicker)return;
    if (!currentThrow.length) return;

    const next = currentThrow.slice(0, -1);
    setCurrentThrow(next);
    const after = remaining - throwTotal(next);
    if (after >= 0) {
      setBustLocked(false);
    }
    playSound("dart-hit");
  }

  function handleCancel() {
    if(showAimPicker)return;
    if (currentThrow.length > 0) {
      setCurrentThrow([]);
      setMultiplier(1);
      setBustLocked(false);
      playSound("bust");
      return;
    }
  }

  function handleValidate() {
    if(showAimPicker || !currentThrow.length || remaining<=0 || !sessionIdRef.current)return;
    setShowAimPicker(true);
  }

  function commitTrainingVisit(darts:UIDart[]) {
    setShowAimPicker(false);
    if (!darts.length || remaining <= 0 || !sessionIdRef.current) return;

    // on empile toutes les fléchettes de la session
    allDartsRef.current = [...allDartsRef.current, ...darts];

    const volleyTotal = throwTotal(darts);
    const after = remaining - volleyTotal;

    let isBust = false;

    const impossibleDoubleScore =
      (outMode === "double" || outMode === "master") && after === 1;

    if (after < 0 || impossibleDoubleScore) {
      isBust = true;
    } else if (after === 0) {
      const last = darts[darts.length - 1];
      if (!isValidOut(last, outMode)) {
        isBust = true;
      }
    }

    const didCheckout = !isBust && after === 0;
    appendTrainingVisit(visitHistoryRef.current, darts, {
      roundIndex: visitCountRef.current,
      bust: isBust,
      result: didCheckout ? "checkout" : isBust ? "bust" : "scored",
      meta: { remainingBefore: remaining, remainingAfter: isBust ? remaining : after },
    });
    visitCountRef.current += 1;
    const checkoutAttemptsThisThrow = trainingX01Opportunity(remaining,outMode);

    const hitsPayload = darts.map((d) => ({
      profileId: currentProfile?.id ?? null,
      value: dartValue(d),
      mult: d.mult,
      isHit: d.v !== 0,
      remainingBefore: remaining,
      remainingAfter: isBust ? remaining : after,
      mode: "x01_solo" as any,
    }));

    try {
      TrainingStore.addHits(sessionIdRef.current, hitsPayload as any);
    } catch (err) {
      console.warn("TrainingX01Play addHits failed", err);
    }

    // --- compteurs globaux ---

    setTotalDarts((n) => n + darts.length);

    const missCount = darts.filter((d) => d.v === 0).length;
    setMissHits((n) => n + missCount);
    setCheckoutAttempts((n) => n + checkoutAttemptsThisThrow);

    if (isBust) {
      setBustCount((n) => n + 1);
      // score "remaining" ne bouge pas (on reste au début de la volée)
    }
    {
      const validHits = darts.filter((d) => d.v !== 0);
      const addHits = validHits.length;
      let addS = 0;
      let addD = 0;
      let addT = 0;
      let addB = 0;
      let addDB = 0;

      for (const d of validHits) {
        if (d.v === 25) {
          if (d.mult === 2) addDB++;
          else addB++;
        } else if (d.mult === 1) addS++;
        else if (d.mult === 2) addD++;
        else if (d.mult === 3) addT++;
      }

      setTotalHits((n) => n + addHits);
      setSingleHits((n) => n + addS);
      setDoubleHits((n) => n + addD);
      setTripleHits((n) => n + addT);
      setBullHits((n) => n + addB);
      setDBullHits((n) => n + addDB);

      // 🔥 NEW : hitMap calculé en local pour cette volée
      const nextHitMap: HitMap = { ...hitMap };
      for (const d of validHits) {
        const key = d.v === 25 ? "25" : String(d.v);
        nextHitMap[key] =
          (nextHitMap[key] ?? 0) +
          (d.mult === 3 ? 3 : d.mult === 2 ? 2 : 1);
      }
      setHitMap(nextHitMap);

      // NEW — heatmaps S / D / T séparées pour StatsHub
      const nextS: HitMap = { ...hitMapS };
      const nextD: HitMap = { ...hitMapD };
      const nextT: HitMap = { ...hitMapT };

      for (const d of validHits) {
        const key = d.v === 25 ? "25" : String(d.v);
        if (d.v !== 0 && d.v !== 25) {
          if (d.mult === 1) nextS[key] = (nextS[key] ?? 0) + 1;
          if (d.mult === 2) nextD[key] = (nextD[key] ?? 0) + 1;
          if (d.mult === 3) nextT[key] = (nextT[key] ?? 0) + 1;
        }
      }

      setHitMapS(nextS);
      setHitMapD(nextD);
      setHitMapT(nextT);

      if (!isBust) {
        setBestVisit((b) => Math.max(b, volleyTotal));
        setRemaining(after);
      }

      if (didCheckout) {
        playSound("doubleout");
      }

      if (didCheckout) {
        const finalDarts = totalDarts + darts.length;
        const avgPerDartFinal =
          finalDarts > 0 ? startScore / finalDarts : 0;

        const newTotalHits = totalHits + addHits;
        const newS = singleHits + addS;
        const newD = doubleHits + addD;
        const newT = tripleHits + addT;

        // ✅ compteurs finaux pour la session
        const finalMiss = missHits + missCount;
        const finalBull = bullHits + addB;
        const finalDBull = dBullHits + addDB;
        const finalBust = bustCount; // pas de bust sur la volée de checkout
        const verifiedSession = replayTrainingX01(startScore,outMode,finalDarts,visitHistoryRef.current,true);
        const finalCheckoutAttempts = verifiedSession?.opportunities ?? checkoutAttempts + checkoutAttemptsThisThrow;
        const best9Score = verifiedSession?.first9 ?? undefined;

        // ✅ Stats "simples" pour l’overlay TrainingX01 (sparkline locale)
        const stat: TrainingFinishStats = {
          id: sessionIdRef.current!,
          profileId: currentProfile?.id ?? "local",
          date: Date.now(),
          darts: finalDarts,
          avg3D: avgPerDartFinal * 3,
          pctS: newTotalHits > 0 ? (newS / newTotalHits) * 100 : 0,
          pctD: newTotalHits > 0 ? (newD / newTotalHits) * 100 : 0,
          pctT: newTotalHits > 0 ? (newT / newTotalHits) * 100 : 0,
          bestVisit: Math.max(bestVisit, volleyTotal),
          checkout: remaining,
          checkoutScoreSemantics: "visit_remaining",
          lastCheckoutDart: dartValue(darts[darts.length - 1]),
          startScore,
          outMode,
          best9Score,
          hitsS: newS,
          hitsD: newD,
          hitsT: newT,
          miss: finalMiss,
          bull: finalBull,
          dBull: finalDBull,
          bust: finalBust,
          checkoutAttemptSemantics: TRAINING_X01_CHECKOUT_SEMANTICS,
          coAttempts: finalCheckoutAttempts,
          coSuccess: didCheckout ? 1 : 0,
          // 🔥 NEW : on sauve toute la heatmap de la session
          bySegment: nextHitMap,
          bySegmentS: nextS,
          bySegmentD: nextD,
          bySegmentT: nextT,
        };

        let detailedSession:TrainingDetailedSession|undefined;
        // 1) Enregistrement dans le centre Statistiques Training (avec variante 301/501/701/901 + OUT).
        try {
          detailedSession=recordSoloTrainingResult({
            modeId: "training_x01",
            historyId: sessionIdRef.current!,
            skipHistory:true,
            config: {
              ...(incomingCfg || {}),
              startScore,
              outMode,
              locked: true,
              source: "training_x01",
              groupSessionId: groupSessionIdRef.current || null,
              participantMode: incomingCfg?.participantMode === "teams" ? "teams" : "players",
              activeParticipant: activeParticipant || (currentProfile ? { id: currentProfile.id, name: currentProfile.name } : null),
              trainingParticipants: queue,
            },
            participantIds: currentProfile?.id ? [String(currentProfile.id)] : [],
            startedAt: sessionStartedAtRef.current,
            endedAt: stat.date,
            darts: finalDarts,
            hits: stat.hitsS + stat.hitsD + stat.hitsT + stat.bull + stat.dBull,
            points: startScore,
            success: true,
            visitHistory: visitHistoryRef.current,
            metrics: {
              score: stat.avg3D,
              avg3: stat.avg3D,
              bestVisit: stat.bestVisit,
              bestCheckout: stat.checkout || 0,
              checkoutScoreSemantics: "visit_remaining",
              lastCheckoutDart: stat.lastCheckoutDart,
              best9Score: stat.best9Score,
              startScore,
              outMode,
              checkoutAttemptSemantics: TRAINING_X01_CHECKOUT_SEMANTICS,
              checkoutAttempts: stat.coAttempts || 0,
              checkoutSuccess: stat.coSuccess || 0,
            },
          });
        } catch (err) {
          console.warn("TrainingX01Play recordSoloTrainingResult failed", err);
        }

        // 2) Sauvegarde locale pour l’overlay "Progression" du Training X01
        setFinishedSessions((arr) => {
          const persisted = loadTrainingStatsFromStorage();
          const merged = [...persisted, ...arr, stat];
          const dedup = new Map<string, TrainingFinishStats>();
          for (const item of merged) {
            const key = String(item.id || `${item.profileId || "legacy"}-${item.date}-${item.darts}`);
            dedup.set(key, item);
          }
          const next = Array.from(dedup.values()).sort((a, b) => a.date - b.date);
          saveTrainingStatsToStorage(next);
          return next;
        });

        // 3) Sauvegarde session X01 complète pour StatsHub via TrainingStore
        try {
          const x01Session: TrainingX01Session = {
            id: sessionIdRef.current!,
            date: stat.date,
            profileId: currentProfile?.id ?? "local",
            darts: finalDarts,
            avg3D: stat.avg3D,
            avg1D: avgPerDartFinal,
            bestVisit: stat.bestVisit,
            bestCheckout: stat.checkout || null,
            checkoutScoreSemantics: "visit_remaining",
            lastCheckoutDart: stat.lastCheckoutDart,
            startScore,
            outMode,
            best9Score: stat.best9Score,
            hitsS: stat.hitsS,
            hitsD: stat.hitsD,
            hitsT: stat.hitsT,
            miss: stat.miss,
            bull: stat.bull,
            dBull: stat.dBull,
            bust: stat.bust,
            checkoutAttemptSemantics: TRAINING_X01_CHECKOUT_SEMANTICS,
            coAttempts: stat.coAttempts || 0,
            coSuccess: stat.coSuccess || 0,
            bySegment: stat.bySegment,
            bySegmentS: stat.bySegmentS,
            bySegmentD: stat.bySegmentD,
            bySegmentT: stat.bySegmentT,
            dartsDetail: allDartsRef.current,
            visitHistory: visitHistoryRef.current,
          };
          TrainingStore.saveX01Session(x01Session);
        } catch (err) {
          console.warn("TrainingX01Play saveX01Session failed", err);
        }

        // 4) Historique local dédié Training X01
        try {
          const recordedVisits=detailedSession?.visitHistory??visitHistoryRef.current;
          void History.upsert({
            id: sessionIdRef.current!,
            matchId: sessionIdRef.current!,
            kind: "training_x01",
            status: "finished",
            createdAt: sessionStartedAtRef.current,
            updatedAt: Date.now(),
            players: currentProfile
              ? [{
                  id: String((currentProfile as any).id || "local"),
                  name: currentProfile.name,
                  avatarDataUrl: (currentProfile as any).avatarDataUrl ?? null,
                  teamId: activeParticipant?.teamId ?? null,
                  teamName: activeParticipant?.teamName ?? null,
                }]
              : [],
            winnerId: currentProfile?.id ?? null,
            sport: "darts",
            telemetry:detailedSession?.telemetry,
            telemetryCoverage:detailedSession?.telemetryCoverage,
            visitHistory: recordedVisits,
            visits: recordedVisits,
            events: recordedVisits,
            dartLog: recordedVisits,
            game: {
              mode: "training_x01",
              startScore,
              outMode,
              isTraining: true,
              participantMode: incomingCfg?.participantMode === "teams" ? "teams" : "players",
              groupSessionId: groupSessionIdRef.current || null,
            },
            summary: {
              kind: "training_x01",
              mode: "training_x01",
              finished: true,
              isTraining: true,
              darts: finalDarts,
              bestVisit: stat.bestVisit,
              bestCheckout: stat.checkout || null,
              checkoutScoreSemantics: "visit_remaining",
              points: startScore,
              success:true,
              best9Score: stat.best9Score,
              checkoutAttemptSemantics: TRAINING_X01_CHECKOUT_SEMANTICS,
              coAttempts: stat.coAttempts || 0,
              coSuccess: stat.coSuccess || 0,
              avg3ByPlayer: currentProfile?.id ? { [String(currentProfile.id)]: stat.avg3D } : {},
              perPlayer: currentProfile?.id
                ? [{
                    playerId: String(currentProfile.id),
                    profileId: String(currentProfile.id),
                    name: currentProfile.name,
                    avg3: stat.avg3D,
                    darts: finalDarts,
                    bestVisit: stat.bestVisit,
                    bestCheckout: stat.checkout || null,
                    checkoutScoreSemantics: "visit_remaining",
                    points: startScore,
                    success:true,
                    best9Score: stat.best9Score,
                    totalHits: stat.hitsS + stat.hitsD + stat.hitsT + stat.bull + stat.dBull,
                    hitsTotal: stat.hitsS + stat.hitsD + stat.hitsT + stat.bull + stat.dBull,
                    miss: stat.miss,
                    singles: stat.hitsS,
                    doubles: stat.hitsD,
                    triples: stat.hitsT,
                    bull25: stat.bull,
                    bull50: stat.dBull,
                    bust: stat.bust,
                    checkoutAttemptSemantics: TRAINING_X01_CHECKOUT_SEMANTICS,
                    coAttempts: stat.coAttempts || 0,
                    coSuccess: stat.coSuccess || 0,
                  }]
                : [],
            },
            payload: {
              kind: "training_x01",
              config: {
                startScore,
                outMode,
                participantMode: incomingCfg?.participantMode === "teams" ? "teams" : "players",
                groupSessionId: groupSessionIdRef.current || null,
                activeParticipant: activeParticipant || null,
              },
              stats: stat,
              metrics:detailedSession?.metrics,
              telemetry:detailedSession?.telemetry,
              telemetryCoverage:detailedSession?.telemetryCoverage,
              darts: allDartsRef.current,
              visitHistory: recordedVisits,
              visits: recordedVisits,
              events: recordedVisits,
              dartLog: recordedVisits,
            },
          }).catch(err=>console.warn("TrainingX01Play history upsert failed",err));
        } catch (err) {
          console.warn("TrainingX01Play history upsert failed", err);
        }

        // 4) Upload online (mock ou backend réel)
        uploadTrainingX01Online({
          profile: currentProfile,
          stats: stat,
          darts: allDartsRef.current,
        });

        setShowEndModal(true);
      }
    }

    setCurrentThrow([]);
    setMultiplier(1);
    setBustLocked(false);
  }

  function handleExit() {
    if (sessionIdRef.current) {
      try {
        TrainingStore.finishSession(sessionIdRef.current);
      } catch (err) {
        console.warn("TrainingX01Play finishSession (exit) failed", err);
      }
      sessionIdRef.current = null;
    }
    go?.("training");
  }

  function handleReplay() {
    if (sessionIdRef.current) {
      try {
        TrainingStore.finishSession(sessionIdRef.current);
      } catch (err) {
        console.warn("TrainingX01Play finishSession (replay) failed", err);
      }
      sessionIdRef.current = null;
    }

    startNewSession();
  }

  function finishCurrentTrainingStoreSession() {
    if (!sessionIdRef.current) return;
    try {
      TrainingStore.finishSession(sessionIdRef.current);
    } catch (err) {
      console.warn("TrainingX01Play finishSession (participant) failed", err);
    }
    sessionIdRef.current = null;
  }

  function handleNextParticipant() {
    if (participantIndex + 1 >= queue.length) return;
    finishCurrentTrainingStoreSession();
    setShowEndModal(false);
    setParticipantIndex((index) => Math.min(queue.length - 1, index + 1));
  }

  function buildAndShowGroupSummary() {
    const groupSessionId = groupSessionIdRef.current;
    if (!groupSessionId || !queue.length) {
      handleExit();
      return;
    }

    const rows = getTrainingDetailedSessions({
      modeId: "training_x01",
      groupSessionId,
      limit: 100,
    });
    const latestByParticipant = new Map<string, TrainingDetailedSession>();
    for (const row of rows) {
      const pid = String(row?.participantId || "");
      if (pid && !latestByParticipant.has(pid)) latestByParticipant.set(pid, row);
    }

    const ranked = queue
      .map((participant) => {
        const row = latestByParticipant.get(participant.id);
        if (!row) return null;
        return {
          sessionId: row.id,
          participantId: participant.id,
          participantName: row.participantName || participant.name,
          teamId: row.teamId || participant.teamId || null,
          teamName: row.teamName || participant.teamName || null,
          teamLogo: row.teamLogo || participant.teamLogo || null,
          darts: row.darts,
          hits: row.hits,
          points: row.points,
          accuracyPct: row.accuracyPct,
          success: row.success,
          performance: x01TrainingPerformance(row),
          metrics: row.metrics || {},
        };
      })
      .filter(Boolean) as any[];

    ranked.sort((a, b) => {
      if (b.performance !== a.performance) return b.performance - a.performance;
      if (a.darts !== b.darts) return a.darts - b.darts;
      return b.accuracyPct - a.accuracyPct;
    });
    ranked.forEach((row, index) => { row.rank = index + 1; });

    const group = recordTrainingGroupSession({
      id: groupSessionId,
      modeId: "training_x01",
      participantMode: incomingCfg?.participantMode === "teams" ? "teams" : "players",
      startedAt: groupStartedAtRef.current,
      endedAt: Date.now(),
      config: {
        ...(incomingCfg || {}),
        startScore,
        outMode,
        groupSessionId,
        activeParticipant: undefined,
      },
      participants: ranked,
    });

    finishCurrentTrainingStoreSession();
    setShowEndModal(false);
    setGroupSummary(group);
  }

  function replayWholeGroup() {
    finishCurrentTrainingStoreSession();
    groupSessionIdRef.current = makeX01GroupSessionId();
    groupStartedAtRef.current = Date.now();
    if(participantIndex===0)startNewSession();
    else setParticipantIndex(0);
    setGroupSummary(null);
    setShowEndModal(false);
  }

  if (groupSummary) {
    return (
      <TrainingComparisonSummary
        group={groupSummary}
        tickerId="training_x01"
        onExit={handleExit}
        onReplay={replayWholeGroup}
      />
    );
  }

  const aims=trainingX01AimedEvidence(startScore,outMode,totalDarts,visitHistoryRef.current,remaining===0);
  const rules = <><p>Départ : {startScore}. Sortie : {outMode === "double" ? "Double Out (double ou Bull50)" : outMode === "master" ? "Master Out (double, triple ou Bull50)" : "Simple Out"}.</p><p>Chaque impact est enregistré. Un BUST annule les points de la volée.</p></>;
  const configPanel = <div className="mssTrainingActionList"><p>Départ : {startScore} · Sortie : {outMode}</p>{!started && !lockedCfg ? <><div className="mssTrainingChoiceRow">{START_CHOICES.map(sc=><button key={sc} type="button" aria-pressed={sc===startScore} onClick={()=>setStartScore(sc)}>{sc}</button>)}</div><div className="mssTrainingChoiceRow">{OUT_CHOICES.map(om=><button key={om} type="button" aria-pressed={om===outMode} onClick={()=>setOutMode(om)}>{om}</button>)}</div></> : <p>Paramètres verrouillés pour cette séance.</p>}</div>;
  return (<>
    <TrainingPlayLayout liveVisits={visitHistoryRef.current} title="TRAINING X01" tickerId="training_x01" onExit={handleExit} rules={rules}
      participant={{...currentProfile, avatarUrl:avatarSrc}} participantIndex={participantIndex+1} participantTotal={queue.length}
      playerScore={bustLocked ? remaining : effectiveRemaining} playerScoreLabel="RESTE" target={`${startScore} ${outMode === "double" ? "DO" : outMode === "master" ? "MO" : "SO"}`}
      eyebrow="TRAINING X01" dartsPlayed={totalDarts} roundLabel={visitCountRef.current+1}
      targetHint={bustLocked ? "BUST · validez la volée" : undefined}
      progress={{value:scoredSoFar,max:startScore,label:"POINTS VALIDÉS"}}
      config={configPanel} statsContent={<><TrainingStatsTable avg3D={avg3D} avg1D={avg1D} bestVisit={bestVisit} darts={totalDarts} hitRate={hitRate} pctS={pctS} pctD={pctD} pctT={pctT} miss={missHits} bull={bullHits} dbull={dBullHits} bust={bustCount}/>{aims&&<div style={{fontSize:12,color:"#ffcf61"}}>Doubles visés : {aims.successes}/{aims.attempts}{aims.unknown?"+":""} · {aims.rate===null?"—":aims.rate.toFixed(1)+" %"} · Finish : {aims.finishing.successes}/{aims.finishing.attempts}{aims.finishing.unknown?"+":""}</div>}<RadarHitChart hitMap={hitMap}/><button type="button" className="mssTrainingUtilityButton" onClick={()=>setShowProgress(true)}>PROGRESSION</button></>}
    >
      <div className="mssTrainingFullPad"><ThrowPreviewBar darts={currentThrow} isBustLocked={bustLocked}/>
      <Keypad currentThrow={currentThrow} multiplier={multiplier} onSimple={()=>setMultiplier(1)} onDouble={()=>setMultiplier(m=>m===2?1:2)} onTriple={()=>setMultiplier(m=>m===3?1:3)} onNumber={handleNumber} onBull={()=>handleBull(multiplier===2?50:25)} onBullValue={m=>handleBull(m===2?50:25)} latchMultiplier onBackspace={handleBackspace} onCancel={handleCancel} onValidate={handleValidate} hidePreview={true}/></div>
    </TrainingPlayLayout>
      {showAimPicker && <div role="dialog" aria-modal="true" aria-label="Qualification des doubles" style={{position:"fixed",inset:0,zIndex:710,background:"rgba(0,0,0,.85)",display:"grid",placeItems:"center",padding:12}}>
        <div style={{width:"min(100%,520px)",maxHeight:"90dvh",overflowY:"auto",boxSizing:"border-box",background:"linear-gradient(180deg,#14141a,#050509)",border:"1px solid #ffffff2d",borderRadius:16,padding:14}}>
          <X01DoubleAimPicker rows={getDraftAimedDoubles(currentThrow,remaining,outMode)} lang="fr" color="#ffcf61" onChange={(i,aim)=>setCurrentThrow(ds=>ds.map((d,j)=>j===i?{...d,x01AimedDouble:aim}:d))}/>
          <div className="mssTrainingChoiceRow">
            <button type="button" onClick={()=>setShowAimPicker(false)}>Retour</button>
            <button type="button" onClick={()=>commitTrainingVisit(qualifyTrainingX01Visit(currentThrow,remaining,outMode,true))}>Aucun autre double</button>
            <button type="button" onClick={()=>commitTrainingVisit(qualifyTrainingX01Visit(currentThrow,remaining,outMode))}>Confirmer</button>
          </div>
          <small>Confirmer conserve les intentions non précisées. Aucun autre double les qualifie comme non visées.</small>
        </div></div>}
      {/* OVERLAY PROGRESSION (Sparkline plein écran) */}
      {showProgress && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.85)",
            zIndex: 650,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 10,
          }}
          onClick={() => setShowProgress(false)}
        >
          <div
            style={{
              width: "min(100%,520px)",
              background:
                "linear-gradient(180deg,#14141a 0%,#050509 100%)",
              borderRadius: 16,
              padding: 12,
              border: "1px solid rgba(255,255,255,0.18)",
              boxShadow: "0 16px 36px rgba(0,0,0,0.8)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 800,
                  color: "#ffffff",
                }}
              >
                Progression des stats
              </div>
              <button
                onClick={() => setShowProgress(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#fff",
                  fontSize: 20,
                  fontWeight: 700,
                }}
              >
                ×
              </button>
            </div>

            <Sparkline
              sessions={finishedSessions.filter((session) => !currentProfile?.id || String(session.profileId || "") === String(currentProfile.id))}
              range={rangeKey}
              metric={metricKey}
              onRangeChange={setRangeKey}
              onMetricChange={setMetricKey}
            />
          </div>
        </div>
      )}

      {/* FENÊTRE FLOTTANTE FIN DE PARTIE */}
      {showEndModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            zIndex: 650,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "min(100%,360px)",
              background:
                "linear-gradient(180deg,#15151d 0%,#050509 100%)",
              borderRadius: 18,
              padding: 14,
              border: "1px solid rgba(255,210,130,0.85)",
              boxShadow:
                "0 12px 28px rgba(0,0,0,0.8), 0 0 22px rgba(255,200,80,0.55)",
            }}
          >
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: "#ffffff",
                marginBottom: 8,
                textAlign: "center",
              }}
            >
              Session terminée
            </div>
            <div
              style={{
                fontSize: 12,
                color: "rgba(230,230,245,0.9)",
                marginBottom: 12,
                textAlign: "center",
                lineHeight: 1.45,
              }}
            >
              {isGroupTraining
                ? `${currentProfile?.name || "Joueur"} a terminé son Training ${startScore}.`
                : "Que voulez-vous faire ?"}
              {activeParticipant?.teamName ? <div style={{ color: "#ffcf61", marginTop: 3 }}>{activeParticipant.teamName}</div> : null}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {isGroupTraining && participantIndex < queue.length - 1 ? (
                <button
                  type="button"
                  onClick={handleNextParticipant}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 999,
                    border: "1px solid rgba(70,220,255,.9)",
                    background: "linear-gradient(180deg,#39e4ff,#0aafd9)",
                    color: "#001018",
                    fontWeight: 900,
                    fontSize: 13,
                  }}
                >
                  Joueur suivant : {queue[participantIndex + 1]?.name || "Joueur"}
                </button>
              ) : isGroupTraining ? (
                <button
                  type="button"
                  onClick={buildAndShowGroupSummary}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 999,
                    border: "1px solid rgba(70,220,255,.9)",
                    background: "linear-gradient(180deg,#39e4ff,#0aafd9)",
                    color: "#001018",
                    fontWeight: 900,
                    fontSize: 13,
                  }}
                >
                  Voir le comparatif final
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setShowProgress(true);
                }}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid rgba(255,220,140,0.9)",
                  background: "linear-gradient(180deg,#ffcf61,#c17b0c)",
                  color: "#221600",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                Résumé / progression
              </button>

              <button
                type="button"
                onClick={() => {
                  handleReplay();
                  setShowEndModal(false);
                }}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid rgba(120,240,170,0.9)",
                  background: "linear-gradient(180deg,#11c676,#057a46)",
                  color: "#e9fff4",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                Rejouer ce joueur
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowEndModal(false);
                  handleExit();
                }}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid rgba(255,120,120,0.9)",
                  background: "linear-gradient(180deg,#e63a3a,#8d1212)",
                  color: "#ffecec",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                Quitter
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
