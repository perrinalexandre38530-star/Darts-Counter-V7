// @ts-nocheck
import React, { useEffect, useMemo, useRef, useState } from "react";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import ScoreInputHub from "../components/ScoreInputHub";
import CapitalContractMatrix from "../components/stats/CapitalContractMatrix";
import CapitalMatchRecap from "../components/stats/CapitalMatchRecap";
import { buildCapitalMatchInsights, capitalMatchHighlights } from "../lib/capitalMatchInsights";
import { useLang } from "../contexts/LangContext";
import { useTheme } from "../contexts/ThemeContext";
import tickerCapital from "../assets/tickers/ticker_capital.png";
import targetBg from "../assets/target_bg.png";
import tickerClassements from "../assets/tickers/ticker_classements.webp";
import euro1Bg from "../assets/capital_money/euro_1.webp";
import euro2Bg from "../assets/capital_money/euro_2.webp";
import euro3Bg from "../assets/capital_money/euro_3.webp";
import money1Bg from "../assets/capital_money/money_1.webp";
import money2Bg from "../assets/capital_money/money_2.webp";
import money3Bg from "../assets/capital_money/money_3.webp";
import money4Bg from "../assets/capital_money/money_4.webp";
import money5Bg from "../assets/capital_money/money_5.webp";
import money6Bg from "../assets/capital_money/money_6.webp";
import money7Bg from "../assets/capital_money/money_7.webp";
import money8Bg from "../assets/capital_money/money_8.webp";
import money9Bg from "../assets/capital_money/money_9.webp";
import money10Bg from "../assets/capital_money/money_10.webp";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PRO_BOTS, proBotToProfile } from "../lib/botsPro";
import { loadBotPlayers } from "../lib/bots";
import ProfileAvatar from "../components/ProfileAvatar";
import { History } from "../lib/history";
import { applyOrganizationPlayContext } from "../organizations/organizationPlayContext";
import { createCapitalHistoryWriteQueue } from "../lib/capitalHistoryQueue";
import { buildDartsTelemetry } from "../lib/dartsTelemetry";
import { playSfx, unlockAudio } from "../lib/sfx";
import {
  applyCapitalVisit,
  applyCapitalAggregateVisit,
  capitalAggregateIsVerifiable,
  capitalTotalPossible,
  evaluateCapitalContract,
  CAPITAL_CONTRACT_META,
  CAPITAL_GRID_PRESETS,
  CAPITAL_CUSTOM_VARIANT_LABEL,
  capitalPresetContracts,
  capitalContractSuccess,
  type CapitalContractId,
  type CapitalGridPresetId,
  type CapitalDart,
  auditCapitalVisitLog,
  buildCapitalMatchStats,
  buildCapitalPlayerStats,
  buildCapitalTeamStats,
  capitalDartLabel,
  makeCapitalBotVisit,
  normalizeCapitalDarts,
  rankCapitalPlayers,
  type CapitalVisit,
} from "../lib/capitalGame";

const CAPITAL_SCORE_BACKGROUNDS = [
  euro1Bg, euro2Bg, euro3Bg,
  money1Bg, money2Bg, money3Bg, money4Bg, money5Bg,
  money6Bg, money7Bg, money8Bg, money9Bg, money10Bg,
];

/** Options exactes de la cible : pas de validation sur un simple total invérifiable. */
const CAPITAL_GUIDED_DART_OPTIONS = [
  { value: "", label: "— Choisir l'impact réel —" },
  { value: "MISS", label: "MISS / tombée au sol (0)" },
  { value: "OUTSIDE", label: "HORS CIBLE · restée plantée (0)" },
  { value: "BULL25", label: "BULL25 (25)" },
  { value: "DBULL50", label: "DBULL50 (50)" },
  ...Array.from({ length: 20 }, (_, i) => i + 1).flatMap(n => ([
    { value: `S${n}`, label: `S${n} · ${n} points` },
    { value: `D${n}`, label: `D${n} · ${n * 2} points` },
    { value: `T${n}`, label: `T${n} · ${n * 3} points` },
    { value: `E${n}`, label: `S EXT ${n} · ${n} points` },
  ])),
];
function decodeCapitalGuidedDart(value: string): CapitalDart | null {
  if (value === "MISS") return { v: 0, mult: 1, zone: "miss" };
  if (value === "OUTSIDE") return { v: 0, mult: 1, zone: "outside" };
  if (value === "BULL25") return { v: 25, mult: 1 };
  if (value === "DBULL50") return { v: 25, mult: 2 };
  const match = /^(S|D|T|E)([1-9]|1[0-9]|20)$/.exec(value);
  if (!match) return null;
  return { v: Number(match[2]), mult: match[1] === "D" ? 2 : match[1] === "T" ? 3 : 1,
    ...(match[1] === "E" ? { zone: "outer-single" as const } : {}) };
}

const CAPITAL_AUDIO = {
  intro: "/sounds/capital/jingle-capital.mp3",
  contractSuccess: "/sounds/capital/contrat-valide.mp3",
  contractFail: "/sounds/capital/echec-contrat.mp3",
  end: "/sounds/capital/capital-end.mp3",
} as const;

const CAPITAL_PLAYER_COLORS = [
  "#2fd8ff",
  "#e761c4",
  "#ff9b52",
  "#8c7dff",
  "#67e2a1",
  "#ffcf57",
  "#ff6f88",
  "#62d7c9",
];

function capitalPlayerColor(index: number): string {
  return CAPITAL_PLAYER_COLORS[Math.max(0, Number(index) || 0) % CAPITAL_PLAYER_COLORS.length];
}

function capitalRankColor(rank: number, fallback: string): string {
  if (rank === 1) return "#f5c84b"; // or
  if (rank === 2) return "#c7ced8"; // argent
  if (rank === 3) return "#c98245"; // bronze
  return fallback;
}

function capitalContractTarget(contract: CapitalContractID, exactTarget = 42): string {
  return contract === "exact_custom" ? String(exactTarget) : CAPITAL_CONTRACT_META[contract]?.short || "MAX";
}

function CapitalStatsTabIcon({ id, size = 22 }: { id: string; size?: number }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  if (id === "resume") return <svg width={size} height={size} viewBox="0 0 24 24"><path {...p} d="M4 19V11"/><path {...p} d="M10 19V5"/><path {...p} d="M16 19v-9"/><path {...p} d="M22 19V8"/></svg>;
  if (id === "evolution") return <svg width={size} height={size} viewBox="0 0 24 24"><path {...p} d="M3 18 9 12l4 3 7-9"/><path {...p} d="M15 6h5v5"/><path {...p} d="M3 21h18"/></svg>;
  if (id === "tableau") return <svg width={size} height={size} viewBox="0 0 24 24"><rect {...p} x="2" y="3" width="20" height="18" rx="2"/><path {...p} d="M2 9h20M2 15h20M9 3v18M16 3v18"/></svg>;
  if (id === "contrats") return <svg width={size} height={size} viewBox="0 0 24 24"><rect {...p} x="5" y="3" width="14" height="18" rx="2"/><path {...p} d="M8 8h8M8 12h8M8 16h5"/><circle {...p} cx="17" cy="18" r="2.5"/></svg>;
  if (id === "precision") return <svg width={size} height={size} viewBox="0 0 24 24"><circle {...p} cx="12" cy="12" r="7"/><circle {...p} cx="12" cy="12" r="3"/><path {...p} d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/></svg>;
  if (id === "comparatif") return <svg width={size} height={size} viewBox="0 0 24 24"><path {...p} d="M12 4v16M5 7h14M6 7l-3 6h6L6 7ZM18 7l-3 6h6l-3-6ZM8 20h8"/></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24"><path {...p} d="m5 19 9-9M13 5l6-2-2 6M10 12l2 2M6 16l2 2M14 7l3 3"/><path {...p} d="m4 20 3-1-2-2-1 3Z"/></svg>;
}

type BotLevel = "easy" | "normal" | "hard";

export type CapitalModeKind = "official" | "custom";

export type CapitalContractID = CapitalContractId;

export type CapitalStartOrderMode = "random" | "fixed" | "alternate" | "manual" | "bull";

export type CapitalConfigPayload = {
  // ✅ Participants
  players: number; // total (humains + bots)
  selectedIds?: string[]; // ids profils/bots (si fourni, il prime)
  startOrderMode?: CapitalStartOrderMode;
  startOrderApplied?: boolean;
  participantMode?: "players" | "teams";
  teamsSourceMode?: "manual" | "saved" | "auto";
  playersList?: any[];
  teams?: Array<{
    id: string;
    name: string;
    color?: string | null;
    logoDataUrl?: string | null;
    playerIds?: string[];
    players?: string[];
  }>;
  playerDartSets?: Record<string, string | null>;

  // Bots
  botsEnabled: boolean;
  botLevel: BotLevel;

  // Mode / Contrats
  mode: CapitalModeKind;
  gridVariant?: CapitalGridPresetId;
  savedVariantId?: string;
  savedVariantName?: string;
  committeeSpecialContract?: CapitalContractID;
  exactTarget?: number;
  shanghaiBonus?: number;
  packetAllowMultipliers?: boolean;
  customContracts?: CapitalContractID[];
  includeCapital?: boolean;

  // Saisie
  inputMethod?: "keypad" | "dartboard" | "presets" | "visit_score";

  // ✅ Victoire / tie-break (optionnel, depuis CapitalConfig)
  victoryMode?: "best_after_contracts" | "first_to_target";
  targetScore?: number;
  tieBreaker?: "none" | "last_contract_total";

  // ✅ Règles
  failDivideBy2?: boolean;
  startingCapital?: number;

  // ✅ Timer
  turnTimerSec?: number; // 0 = off

  // ✅ Bots (comportement)
  botsAutoPlay?: boolean; // true = bot joue tout seul
  botTurnDelayMs?: number; // délai avant action bot (ms)
  botRisk?: "safe" | "normal" | "aggressive";
};

type Dart = CapitalDart;

const OFFICIAL_CONTRACTS: CapitalContractID[] = CAPITAL_GRID_PRESETS.clubs15.contracts;

const INFO_TEXT = `CAPITAL — 4 CATÉGORIES

• CLUB : OFFICIEL, MIROIR et HÉRITAGE.
• BAR : DIAGONALE, PELUCHE, SHANGHAI, 42, ÉCONOME et À LA CARTE.
• NIVEAU : STANDARD (17 tours), CHALLENGER (17 tours), EXPERT (18 tours) et LÉGENDES (30 tours).
• MON CAPITAL : crée, nomme et enregistre tes variantes pour les retrouver sur cet appareil.

RÈGLES
3 fléchettes définissent le capital de départ. Chaque contrat réussi ajoute la volée ; un échec divise le capital par 2 si l'option est activée.
Poubelle : 3 fléchettes plantées hors zone de score, sans gain ni perte de capital.
Diagonale : numéro, BULL25 extérieur (pas de DBULL50), numéro opposé.
Couronne : 3 simples extérieurs (S EXT).
Mauvaise main : confirmer les 3 fléchettes lancées de la main non directrice.
Les détails de chaque contrat restent accessibles depuis l'icône d'information du bandeau.`

/* ================================
   Densité / responsive (style X01End)
================================ */
const D = {
  fsBody: 12,
  fsHead: 12,
  padCellV: 6,
  padCellH: 10,
  radius: 16,
  border: "1px solid rgba(255,255,255,0.12)",
  bg: "rgba(255,255,255,0.04)",
  headBg: "rgba(255,255,255,0.06)",
};

function safeStoreProfiles(store: any): any[] {
  const profiles =
    store?.profiles ??
    store?.profilesStore?.profiles ??
    store?.profileStore?.profiles ??
    store?.profiles_v7 ??
    [];
  return Array.isArray(profiles) ? profiles : [];
}

function safeCustomBotsProfiles(): any[] {
  try {
    return loadBotPlayers().map((b: any) => ({
      ...b,
      id: String(b.id),
      name: String(b?.name || "BOT"),
      avatarDataUrl: b?.avatarDataUrl || b?.avatarUrl || b?.avatar || null,
      avatarUrl: b?.avatarUrl || b?.avatar || null,
      avatar: b?.avatar || b?.avatarUrl || b?.avatarDataUrl || null,
      isBot: true,
      botLevel: b?.botLevel ?? b?.level ?? undefined,
    }));
  } catch {
    return [];
  }
}

function shuffleCopy<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

/**
 * Mapping “classique” des couleurs rouge/vert sur les anneaux double/triple.
 * (Dartboard standard : rouge = 20,12,14,8,7,3,2,10,13,18 ; vert = le reste)
 */
const RED_NUMS = new Set([20, 12, 14, 8, 7, 3, 2, 10, 13, 18]);

function scoreDart(d: Dart): number {
  if (!d) return 0;
  const v = Number(d.v || 0);
  const m = Number(d.mult || 1);
  if (!Number.isFinite(v) || !Number.isFinite(m)) return 0;
  if (v === 25) return 25 * m; // bull=25, double-bull=50
  if (v <= 0) return 0;
  return v * m;
}

function scoreThrow(th: Dart[]): number {
  return (th || []).reduce((acc, d) => acc + scoreDart(d), 0);
}

function isValidNumber(v: number): boolean {
  return Number.isFinite(v) && v >= 1 && v <= 20;
}

function contractLabel(id: CapitalContractID): string {
  return CAPITAL_CONTRACT_META[id]?.label || String(id);
}

type DartColor = "black" | "white" | "red" | "green" | "none";

/** Renvoie une couleur “contrat Couleur” (noir/blanc pour simples, rouge/vert pour doubles/triples, bull vert/rouge) */
function dartColor(d: Dart): DartColor {
  const v = d?.v ?? 0;
  const mult = d?.mult ?? 1;

  if (v === 25) {
    // bull ext = vert, bull int (double) = rouge
    return mult === 2 ? "red" : "green";
  }
  if (!isValidNumber(v)) return "none";

  if (mult === 1) {
    const idx = BOARD_ORDER.indexOf(v);
    if (idx < 0) return "none";
    return idx % 2 === 0 ? "black" : "white"; // 20 (index 0) = noir, puis alternance
  }
  // double/triple
  return RED_NUMS.has(v) ? "red" : "green";
}

function isTripleAny(th: Dart[]): boolean {
  return (th || []).some((d) => d?.mult === 3 && isValidNumber(d?.v ?? 0));
}

function isDoubleAny(th: Dart[]): boolean {
  return (th || []).some((d) => d?.mult === 2 && (isValidNumber(d?.v ?? 0) || d?.v === 25));
}

function hasNumber(th: Dart[], n: number): boolean {
  return (th || []).some((d) => d?.v === n && isValidNumber(n));
}

function isCenter(th: Dart[]): boolean {
  return (th || []).some((d) => d?.v === 25);
}

function isSuite(th: Dart[]): boolean {
  const nums = (th || []).map((d) => d?.v ?? 0).filter((v) => isValidNumber(v));
  if (nums.length !== 3) return false;
  const set = Array.from(new Set(nums));
  if (set.length !== 3) return false;
  set.sort((a, b) => a - b);
  return set[2] - set[0] === 2 && set[1] === set[0] + 1;
}

function isSide(th: Dart[]): boolean {
  // 3 secteurs côte à côte sur la cible (ordre circulaire), bull interdit
  const nums = (th || []).map((d) => d?.v ?? 0).filter((v) => isValidNumber(v));
  if (nums.length !== 3) return false;
  const setNums = Array.from(new Set(nums));
  if (setNums.length !== 3) return false;

  const idxs = setNums.map((n) => BOARD_ORDER.indexOf(n)).filter((i) => i >= 0);
  if (idxs.length !== 3) return false;

  // contiguous triplet on circular ring
  for (let start = 0; start < 20; start++) {
    const needed = new Set([start, (start + 1) % 20, (start + 2) % 20]);
    if (idxs.every((i) => needed.has(i))) return true;
  }
  return false;
}

function isColors3(th: Dart[]): boolean {
  const cols = (th || []).map(dartColor).filter((c) => c !== "none");
  if (cols.length !== 3) return false;
  return new Set(cols).size === 3;
}

function isExact(th: Dart[], target: number): boolean {
  return scoreThrow(th) === target;
}

function contractSuccess(contract: CapitalContractID, th: Dart[]): boolean {
  switch (contract) {
    case "capital":
      return (th || []).length === 3; // toujours “réussi” si 3 fléchettes saisies
    case "n20":
      return hasNumber(th, 20);
    case "triple_any":
      return isTripleAny(th);
    case "n19":
      return hasNumber(th, 19);
    case "double_any":
      return isDoubleAny(th);
    case "n18":
      return hasNumber(th, 18);
    case "side":
      return isSide(th);
    case "n17":
      return hasNumber(th, 17);
    case "suite":
      return isSuite(th);
    case "n16":
      return hasNumber(th, 16);
    case "colors_3":
      return isColors3(th);
    case "n15":
      return hasNumber(th, 15);
    case "exact_57":
      return isExact(th, 57);
    case "n14":
      return hasNumber(th, 14);
    case "center":
      return isCenter(th);
    case "peluche":
      // PELUCHE : le moindre MISS fait perdre, même avec un total <= 20.
      return (th || []).length === 3 && (th || []).every((d) => Number(d?.v || 0) > 0) && scoreThrow(th) <= 20;
    default:
      return false;
  }
}

function rand(p: number) {
  return Math.random() < p;
}

function botMakeThrow(contract: CapitalContractID, level: any, risk: any): Dart[] {
  // heuristique simple et stable (pas “parfait”, mais jouable)
  const lvl = level || "normal";
  const rsk = risk || "normal";

  const baseAcc = lvl === "easy" ? 0.45 : lvl === "hard" ? 0.78 : 0.62;
  const riskBoost = rsk === "aggressive" ? 0.1 : rsk === "safe" ? -0.08 : 0;

  const acc = Math.max(0.15, Math.min(0.92, baseAcc + riskBoost));

  const miss = () => ({ v: 0, mult: 1 } as Dart);
  const pick = (v: number, mult: 1 | 2 | 3): Dart => ({ v, mult });
  const N = (n: number) => (rand(acc) ? pick(n, 1) : miss());

  if (contract === "capital") {
    return [
      rand(acc) ? pick(20, rand(acc * 0.55) ? 3 : 1) : miss(),
      rand(acc) ? pick(19, rand(acc * 0.4) ? 3 : 1) : miss(),
      rand(acc) ? pick(18, rand(acc * 0.35) ? 3 : 1) : miss(),
    ];
  }

  if (contract === "n20") return [N(20), miss(), miss()];
  if (contract === "n19") return [N(19), miss(), miss()];
  if (contract === "n18") return [N(18), miss(), miss()];
  if (contract === "n17") return [N(17), miss(), miss()];
  if (contract === "n16") return [N(16), miss(), miss()];
  if (contract === "n15") return [N(15), miss(), miss()];
  if (contract === "n14") return [N(14), miss(), miss()];

  if (contract === "double_any") return [rand(acc) ? pick(20, 2) : miss(), miss(), miss()];
  if (contract === "triple_any") return [rand(acc) ? pick(20, 3) : miss(), miss(), miss()];

  if (contract === "center") {
    return [rand(acc) ? pick(rand(acc * 0.55) ? 50 : 25, 1) : miss(), miss(), miss()];
  }

  if (contract === "exact_57") {
    if (rand(acc * 0.8)) return [pick(19, 3), miss(), miss()];
    return [pick(20, 1), pick(19, 1), pick(18, 1)];
  }

  if (contract === "suite") {
    if (rand(acc)) return [pick(20, 1), pick(19, 1), pick(18, 1)];
    return [pick(12, 1), pick(13, 1), pick(14, 1)];
  }

  if (contract === "side") {
    if (rand(acc)) return [pick(18, 1), pick(19, 1), pick(20, 1)];
    return [pick(9, 1), pick(10, 1), pick(11, 1)];
  }

  if (contract === "colors_3") {
    return [rand(acc) ? pick(25, 1) : miss(), rand(acc) ? pick(20, 2) : miss(), rand(acc) ? pick(19, 3) : miss()];
  }

  if (contract === "peluche") {
    // Le bot vise uniquement des secteurs valides pour rester sous 20 ; un MISS accidentel fait perdre le contrat.
    if (rand(acc)) return [pick(7, 1), pick(6, 1), pick(6, 1)];
    return [N(5), N(5), N(5)];
  }

  return [miss(), miss(), miss()];
}


function CapitalLiveStatsModal({ open, onClose, participants, playerStats, visits, selectedIndex, onSelectPlayer, contracts, scores, initialTab = "resume" }: any) {
  const [tab, setTab] = useState<"resume" | "evolution" | "contrats" | "tableau" | "precision" | "comparatif" | "volees">("resume");
  useEffect(() => { if (open) setTab(initialTab === "tableau" ? "tableau" : "resume"); }, [open, initialTab]);
  const [compareSelected, setCompareSelected] = useState<number[]>(() => (participants || []).map((_: any, index: number) => index));

  useEffect(() => {
    const valid = compareSelected.filter((index) => index >= 0 && index < (participants || []).length);
    if (valid.length !== compareSelected.length || (!valid.length && (participants || []).length)) {
      setCompareSelected(valid.length ? valid : (participants || []).map((_: any, index: number) => index));
    }
  }, [(participants || []).length]);

  if (!open) return null;

  const safeIndex = Math.max(0, Math.min(Number(selectedIndex || 0), Math.max(0, participants.length - 1)));
  const profile = participants[safeIndex] || {};
  const stats = playerStats[safeIndex] || {};
  const currentPlayerColor = capitalPlayerColor(safeIndex);
  const playerId = String(stats?.id || stats?.playerId || profile?.id || "");
  const rows = (visits || []).filter((visit: any) => String(visit?.playerId || "") === playerId);
  const evolutionData = [
    { label: "Départ", capital: Number(stats?.startingCapital || 0), volee: 0, delta: 0 },
    ...rows.map((visit: any, index: number) => ({
      label: `R${Number(visit?.contractIndex ?? index) + 1}`,
      capital: Number(visit?.scoreAfter || 0),
      volee: Number(visit?.visitScore || 0),
      delta: Number(visit?.delta || 0),
      contrat: contractLabel(visit?.contractId),
    })),
  ];

  const evolutionByPlayer = (participants || []).map((participant: any, index: number) => {
    const rowStats = playerStats[index] || {};
    const rowId = String(rowStats?.id || rowStats?.playerId || participant?.id || "");
    const rowVisits = (visits || []).filter((visit: any) => String(visit?.playerId || "") === rowId);
    return {
      index,
      name: participant?.nickname || participant?.name || rowStats?.name || `J${index + 1}`,
      color: capitalPlayerColor(index),
      points: [Number(rowStats?.startingCapital || 0), ...rowVisits.map((visit: any) => Number(visit?.scoreAfter || 0))],
    };
  });
  const evolutionMaxPoints = Math.max(1, ...evolutionByPlayer.map((row: any) => row.points.length));
  const comparisonEvolutionData = Array.from({ length: evolutionMaxPoints }, (_, pointIndex) => {
    const datum: any = { label: pointIndex === 0 ? "Départ" : `R${pointIndex}` };
    evolutionByPlayer.forEach((row: any) => {
      datum[`p${row.index}`] = row.points[pointIndex] ?? null;
    });
    return datum;
  });

  const contractData = Object.entries(stats?.contractStats || {}).map(([id, value]: any) => ({
    id,
    contrat: contractLabel(id as CapitalContractID),
    tentatives: Number(value?.attempts || 0),
    reussites: Number(value?.successes || 0),
    echecs: Number(value?.failures || 0),
    taux: Number(value?.successRate || 0),
    points: Number(value?.pointsWon || 0),
    brut: Number(value?.rawPoints || 0),
    perdu: Number(value?.capitalLost || 0),
    best: Number(value?.bestVisit || 0),
    moyenne: Number(value?.averageVisit || 0),
  })).sort((a: any, b: any) => b.tentatives - a.tentatives || b.points - a.points);
  const impactsData = [
    { name: "Simples", value: Number(stats?.singles || 0) },
    { name: "Doubles", value: Number(stats?.doubles || 0) },
    { name: "Triples", value: Number(stats?.triples || 0) },
    { name: "Bull", value: Number(stats?.bulls || 0) },
    { name: "DBull", value: Number(stats?.dbulls || 0) },
    { name: "Miss", value: Number(stats?.misses || 0) },
  ];
  const radarData = [
    { metric: "Contrats", value: Number(stats?.successRate || 0) },
    { metric: "Précision", value: Number(stats?.hitRate || 0) },
    { metric: "Rétention", value: Math.min(100, Number(stats?.capitalRetentionRate || 0)) },
    { metric: "60+", value: Math.min(100, Number(stats?.visits60Plus || 0) * 15) },
    { metric: "Best", value: Math.min(100, (Number(stats?.bestVisit || 0) / 180) * 100) },
    { metric: "Série", value: Math.min(100, Number(stats?.successStreakMax || 0) * 18) },
  ];
  const compareData = (playerStats || []).map((row: any, index: number) => ({
    index,
    name: participants[index]?.nickname || participants[index]?.name || row?.name || `J${index + 1}`,
    color: capitalPlayerColor(index),
    capital: Number(row?.finalCapital || row?.capital || 0),
    reussite: Number(row?.successRate || 0),
    precision: Number(row?.hitRate || 0),
    avg3: Number(row?.avg3 || 0),
    best: Number(row?.bestVisit || 0),
  }));
  const sectors = Object.entries(stats?.sectorHits || {}).map(([sector, hits]: any) => ({ sector, hits: Number(hits || 0), points: Number(stats?.sectorPoints?.[sector] || 0) })).sort((a: any, b: any) => b.hits - a.hits || b.points - a.points).slice(0, 10);
  const kpis = [
    ["Capital actuel", stats?.finalCapital ?? stats?.capital ?? 0],
    ["Capital départ", stats?.startingCapital ?? 0],
    ["Pic capital", stats?.peakCapital ?? 0],
    ["Plancher", stats?.lowestCapital ?? 0],
    ["Gain net", `${Number(stats?.netCapitalChange || 0) >= 0 ? "+" : ""}${Number(stats?.netCapitalChange || 0)}`],
    ["Rétention", `${stats?.capitalRetentionRate ?? 0}%`],
    ["Points gagnés", stats?.pointsWon ?? 0],
    ["Capital perdu", stats?.capitalLost ?? 0],
    ["Contrats réussis", `${stats?.successfulContracts ?? 0}/${stats?.contractsPlayed ?? 0}`],
    ["Réussite", `${stats?.successRate ?? 0}%`],
    ["Best volée", stats?.bestVisit ?? 0],
    ["Moy. volée", stats?.averageVisit ?? 0],
    ["AVG / 3", stats?.avg3 ?? 0],
    ["Précision impacts", Number(stats?.knownDarts || 0) > 0 ? `${stats?.hitRate ?? 0}%` : "—"],
    ["Fléchettes", stats?.dartsThrown ?? 0],
    ["Impacts non détaillés", stats?.unmeasuredDarts ?? 0],
    ["Pénalités", stats?.penaltyEvents ?? 0],
    ["Pénalité moy.", stats?.avgPenalty ?? 0],
    ["Série réussie", stats?.successStreakMax ?? 0],
    ["Série échecs", stats?.failStreakMax ?? 0],
    ["Secteur favori", stats?.topSector ? `${stats.topSector} (${stats?.topSectorHits || 0})` : "—"],
  ];
  const tabs = [
    ["resume", "Résumé"], ["evolution", "Évolution"], ["contrats", "Contrats"], ["tableau", "Tableau"],
    ["precision", "Précision"], ["comparatif", "Comparatif"], ["volees", "Volées"],
  ];
  const chartTooltip = { background: "rgba(4,8,14,.96)", border: `1px solid ${currentPlayerColor}55`, borderRadius: 10, color: "#fff", fontSize: 11 };
  const toggleComparisonPlayer = (index: number) => {
    setCompareSelected((current) => {
      if (current.includes(index)) {
        if (current.length === 1) return current;
        return current.filter((value) => value !== index);
      }
      return [...current, index].sort((a, b) => a - b);
    });
  };

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 12000, background: "rgba(0,0,0,.78)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 10 }}>
      <div onClick={(event) => event.stopPropagation()} style={{ width: "min(760px, 97vw)", maxHeight: "94dvh", overflow: "hidden", borderRadius: 22, border: "1px solid rgba(53,216,255,.42)", background: "linear-gradient(180deg, rgba(7,17,25,.99), rgba(2,7,12,.99))", boxShadow: "0 24px 90px rgba(0,0,0,.74), 0 0 30px rgba(53,216,255,.10)", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 13px 10px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
          <ProfileAvatar profile={profile} size={42} showStars={false} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ color: currentPlayerColor, fontSize: 9, fontWeight: 1000, letterSpacing: .9 }}>STATS LIVE — CAPITAL</div>
            <div style={{ marginTop: 2, fontSize: 17, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{profile?.nickname || profile?.name || stats?.name || "Joueur"}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ width: 36, height: 36, borderRadius: "50%", border: "1px solid rgba(255,255,255,.14)", background: "rgba(255,255,255,.06)", color: "#fff", fontSize: 18, fontWeight: 1000 }}>×</button>
        </div>

        {participants.length > 1 ? <div className="dc-scroll-thin" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "8px 11px 3px" }}>
          {participants.map((participant: any, index: number) => {
            const participantColor = capitalPlayerColor(index);
            return <button key={String(participant?.id || index)} type="button" onClick={() => onSelectPlayer(index)} style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 5, minHeight: 32, padding: "4px 8px", borderRadius: 999, border: index === safeIndex ? `1px solid ${participantColor}` : "1px solid rgba(255,255,255,.10)", background: index === safeIndex ? `${participantColor}16` : "rgba(255,255,255,.035)", color: index === safeIndex ? participantColor : "#fff", fontSize: 10, fontWeight: 950 }}><ProfileAvatar profile={participant} size={22} showStars={false} />{participant?.nickname || participant?.name || `Joueur ${index + 1}`}</button>;
          })}
        </div> : null}

        <div className="dc-scroll-thin" style={{ display: "flex", alignItems: "stretch", gap: 0, overflowX: "auto", margin: "7px 11px 5px", borderTop: "1px solid rgba(255,255,255,.07)", borderBottom: "1px solid rgba(255,255,255,.09)", background: "rgba(0,0,0,.12)" }}>
          {tabs.map(([id, label], index) => {
            const selected = tab === id;
            return <button
              key={id}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => setTab(id as any)}
              style={{
                flex: selected ? "1 0 auto" : "0 0 42px",
                minWidth: selected ? 86 : 42,
                height: 46,
                padding: selected ? "0 10px" : 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                border: 0,
                borderLeft: index ? "1px solid rgba(255,255,255,.06)" : "none",
                borderBottom: selected ? `2px solid ${currentPlayerColor}` : "2px solid transparent",
                background: selected ? `${currentPlayerColor}10` : "transparent",
                color: selected ? currentPlayerColor : "rgba(255,255,255,.72)",
                fontSize: 9.5,
                fontWeight: 1000,
                whiteSpace: "nowrap",
              }}
            >
              <CapitalStatsTabIcon id={id} size={21} />
              {selected ? <span>{label}</span> : null}
            </button>;
          })}
        </div>

        <div className="dc-scroll-thin" style={{ maxHeight: "calc(94dvh - 150px)", overflowY: "auto", padding: "2px 11px 14px" }}>
          {tab === "resume" ? <>
            <div style={{ overflow: "hidden", borderRadius: 14, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.018)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
                {kpis.map(([label, value], index) => {
                  const col = index % 3;
                  const accent = label === "Capital actuel" || label === "Gain net" || label === "Série réussie"
                    ? currentPlayerColor
                    : label === "Réussite" || label === "Contrats réussis"
                      ? "#ffcf57"
                      : String(label).includes("perdu") || String(label).includes("Pénalit") || String(label).includes("échecs")
                        ? "#ff7189"
                        : label === "Rétention"
                          ? "#6de4a1"
                          : "#f4f7fb";
                  return <div key={String(label)} style={{ minWidth: 0, minHeight: 45, padding: "6px 7px 5px", borderRight: col < 2 ? "1px solid rgba(255,255,255,.065)" : "none", borderBottom: index < kpis.length - 3 ? "1px solid rgba(255,255,255,.065)" : "none" }}>
                    <div style={{ color: "rgba(255,255,255,.48)", fontSize: 7.1, lineHeight: 1.05, fontWeight: 950, textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</div>
                    <div style={{ marginTop: 3, color: accent, fontSize: 13.2, lineHeight: 1, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
                  </div>;
                })}
              </div>
            </div>
            <div style={{ marginTop: 7, height: 150, padding: "7px 3px 1px", borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)" }}>
              <div style={{ padding: "0 7px 2px", fontSize: 8.8, fontWeight: 1000, color: currentPlayerColor }}>COURBE DU CAPITAL</div>
              <ResponsiveContainer width="100%" height="88%"><LineChart data={evolutionData} margin={{ top: 3, right: 8, left: -8, bottom: 0 }}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.46)", fontSize: 7 }} /><YAxis tick={{ fill: "rgba(255,255,255,.46)", fontSize: 7 }} width={34} /><Tooltip contentStyle={chartTooltip as any} /><Line type="monotone" dataKey="capital" stroke={currentPlayerColor} strokeWidth={2.2} dot={{ r: 2.2, fill: currentPlayerColor }} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer>
            </div>
          </> : null}

          {tab === "evolution" ? <div style={{ display: "grid", gap: 8 }}>
            <div className="dc-scroll-thin" style={{ display: "flex", gap: 5, overflowX: "auto", padding: "1px 1px 2px" }}>
              {evolutionByPlayer.map((row: any) => {
                const enabled = compareSelected.includes(row.index);
                return <button key={`compare-player-${row.index}`} type="button" onClick={() => toggleComparisonPlayer(row.index)} style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 5, minHeight: 28, padding: "3px 7px", borderRadius: 999, border: `1px solid ${enabled ? row.color : "rgba(255,255,255,.09)"}`, background: enabled ? `${row.color}16` : "rgba(255,255,255,.02)", color: enabled ? row.color : "rgba(255,255,255,.50)", fontSize: 8.5, fontWeight: 950 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: enabled ? row.color : "rgba(255,255,255,.22)", boxShadow: enabled ? `0 0 8px ${row.color}66` : "none" }} />{row.name}</button>;
              })}
            </div>
            <div style={{ height: 230, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}>
              <div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor, marginBottom: 5 }}>CAPITAUX COMPARÉS — APRÈS CHAQUE CONTRAT</div>
              <ResponsiveContainer width="100%" height="90%"><LineChart data={comparisonEvolutionData}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><YAxis width={36} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/>{evolutionByPlayer.filter((row: any) => compareSelected.includes(row.index)).map((row: any) => <Line key={`line-${row.index}`} type="monotone" dataKey={`p${row.index}`} name={row.name} connectNulls stroke={row.color} strokeWidth={2.2} dot={{ r: 2.2, fill: row.color }} activeDot={{ r: 4 }} />)}</LineChart></ResponsiveContainer>
            </div>
            <div style={{ height: 185, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor, marginBottom: 5 }}>VARIATION — {profile?.nickname || profile?.name || `Joueur ${safeIndex + 1}`}</div><ResponsiveContainer width="100%" height="90%"><BarChart data={evolutionData.slice(1)}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><YAxis width={36} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/><Bar dataKey="delta" fill={currentPlayerColor} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>
          </div> : null}

          {tab === "contrats" ? <>
            <div style={{ height: 220, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor, marginBottom: 5 }}>RÉUSSITE PAR CONTRAT</div><ResponsiveContainer width="100%" height="90%"><BarChart data={contractData}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="contrat" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 7 }}/><YAxis domain={[0,100]} width={32} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/><Bar dataKey="taux" fill={currentPlayerColor} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>
            <div style={{ marginTop: 8, display: "grid", gap: 5 }}>{contractData.length ? contractData.map((row: any) => <div key={row.id} style={{ display: "grid", gridTemplateColumns: "minmax(78px,1.4fr) repeat(5,minmax(44px,.7fr))", gap: 4, alignItems: "center", padding: "7px 6px", borderRadius: 10, background: "rgba(255,255,255,.03)", fontSize: 9 }}><b style={{ color: currentPlayerColor, overflow: "hidden", textOverflow: "ellipsis" }}>{row.contrat}</b><span>{row.taux}%</span><span>+{row.points}</span><span>-{row.perdu}</span><span>Best {row.best}</span><span>Moy {row.moyenne}</span></div>) : <div style={{ opacity: .55, padding: 12 }}>Aucun contrat joué pour l’instant.</div>}</div>
          </> : null}

          {tab === "precision" ? <div style={{ display: "grid", gap: 9 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 9 }}>
              <div style={{ height: 230, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor, marginBottom: 5 }}>PROFIL DE PERFORMANCE</div><ResponsiveContainer width="100%" height="90%"><RadarChart data={radarData}><PolarGrid stroke="rgba(255,255,255,.12)"/><PolarAngleAxis dataKey="metric" tick={{ fill: "rgba(255,255,255,.65)", fontSize: 8 }}/><Radar dataKey="value" stroke={currentPlayerColor} fill={currentPlayerColor} fillOpacity={.22}/><Tooltip contentStyle={chartTooltip as any}/></RadarChart></ResponsiveContainer></div>
              <div style={{ height: 230, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor, marginBottom: 5 }}>IMPACTS</div><ResponsiveContainer width="100%" height="90%"><BarChart data={impactsData}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,.5)", fontSize: 7 }}/><YAxis width={28} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/><Bar dataKey="value" fill={currentPlayerColor} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>
            </div>
            <div style={{ padding: 10, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.025)" }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: currentPlayerColor }}>SECTEURS LES PLUS TOUCHÉS</div><div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>{sectors.length ? sectors.map((row: any) => <span key={row.sector} style={{ padding: "6px 8px", borderRadius: 999, border: "1px solid rgba(255,255,255,.09)", background: "rgba(0,0,0,.20)", fontSize: 9 }}><b style={{ color: currentPlayerColor }}>{row.sector}</b> · {row.hits} hits · {row.points} pts</span>) : <span style={{ opacity: .5 }}>Aucun impact enregistré.</span>}</div></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6 }}>{[["60+",stats?.visits60Plus],["100+",stats?.visits100Plus],["140+",stats?.visits140Plus],["180",stats?.visits180]].map(([label,value]) => <div key={String(label)} style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,.035)", textAlign: "center" }}><div style={{ fontSize: 8, opacity: .5 }}>{label}</div><b style={{ color: currentPlayerColor, fontSize: 17 }}>{value ?? 0}</b></div>)}</div>
          </div> : null}

          {tab === "comparatif" ? <div style={{ display: "grid", gap: 9 }}>
            <div style={{ height: 240, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: "rgba(255,255,255,.82)", marginBottom: 5 }}>CAPITAL / BEST — COULEURS JOUEURS</div><ResponsiveContainer width="100%" height="90%"><BarChart data={compareData}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,.6)", fontSize: 8 }}/><YAxis width={36} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/><Bar dataKey="capital" name="Capital" radius={[4,4,0,0]}>{compareData.map((row: any) => <Cell key={`capital-${row.index}`} fill={row.color} fillOpacity={1}/>)}</Bar><Bar dataKey="best" name="Best" radius={[4,4,0,0]}>{compareData.map((row: any) => <Cell key={`best-${row.index}`} fill={row.color} fillOpacity={.48}/>)}</Bar></BarChart></ResponsiveContainer></div>
            <div style={{ height: 220, borderRadius: 15, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.18)", padding: 8 }}><div style={{ fontSize: 9.5, fontWeight: 1000, color: "rgba(255,255,255,.82)", marginBottom: 5 }}>RÉUSSITE / PRÉCISION — COULEURS JOUEURS</div><ResponsiveContainer width="100%" height="90%"><BarChart data={compareData}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,.6)", fontSize: 8 }}/><YAxis domain={[0,100]} width={32} tick={{ fill: "rgba(255,255,255,.5)", fontSize: 8 }}/><Tooltip contentStyle={chartTooltip as any}/><Bar dataKey="reussite" name="Réussite" radius={[4,4,0,0]}>{compareData.map((row: any) => <Cell key={`success-${row.index}`} fill={row.color} fillOpacity={1}/>)}</Bar><Bar dataKey="precision" name="Précision" radius={[4,4,0,0]}>{compareData.map((row: any) => <Cell key={`precision-${row.index}`} fill={row.color} fillOpacity={.48}/>)}</Bar></BarChart></ResponsiveContainer></div>
          </div> : null}

          {tab === "tableau" ? <CapitalContractMatrix contracts={contracts || []} participants={participants || []} visits={visits || []} scores={scores} compact /> : null}
          {tab === "volees" ? <div style={{ display: "grid", gap: 6 }}>{rows.length ? [...rows].reverse().map((visit: any) => <div key={visit.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, padding: "8px 9px", borderRadius: 12, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.025)" }}><div style={{ minWidth: 0 }}><div style={{ color: currentPlayerColor, fontSize: 9, fontWeight: 1000 }}>{contractLabel(visit.contractId)} · R{Number(visit.contractIndex || 0) + 1}</div><div style={{ marginTop: 3, fontSize: 11, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{visit.scoreInputMode === "visit_score" ? `SCORE VOLÉE · ${visit.visitScore} · ${visit.dartsUsed || 3} flèche(s)` : (visit.darts || []).map((dart: any) => capitalDartLabel(dart)).join(" · ")}</div><div style={{ marginTop: 2, fontSize: 8.5, opacity: .5 }}>{visit.scoreBefore} → {visit.scoreAfter}</div></div><div style={{ textAlign: "right" }}><b style={{ color: visit.success ? "#71e7a6" : "#ff7b8d", fontSize: 15 }}>{visit.success ? `+${Number(visit.visitScore || 0) + Number(visit.bonusPoints || 0)}` : `-${visit.penaltyLost || 0}`}</b><div style={{ fontSize: 8, opacity: .55 }}>{visit.success ? "RÉUSSI" : "ÉCHEC"}</div></div></div>) : <div style={{ opacity: .55, padding: 14 }}>Aucune volée enregistrée.</div>}</div> : null}
        </div>
      </div>
    </div>
  );
}


/** Programme de la partie : lecture seule, la manche en cours est toujours visible. */
function CapitalContractRouteModal({ open, onClose, contracts, currentIndex, visits, variantName }: {
  open: boolean;
  onClose: () => void;
  contracts: CapitalContractID[];
  currentIndex: number;
  visits: CapitalVisit[];
  variantName: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onEscape);
    const list = listRef.current;
    const active = activeRef.current;
    if (list && active) {
      list.scrollTop = Math.max(0, active.offsetTop - list.offsetTop - list.clientHeight / 2 + active.clientHeight / 2);
    }
    return () => window.removeEventListener("keydown", onEscape);
  }, [open, currentIndex, onClose]);
  if (!open) return null;
  const completed = Math.min(currentIndex, contracts.length);
  return <div role="presentation" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 14500, display: "grid", placeItems: "center", padding: 12, background: "rgba(0,4,10,.83)", backdropFilter: "blur(7px)", WebkitBackdropFilter: "blur(7px)" }}>
    <section role="dialog" aria-modal="true" aria-label="Liste des contrats de la partie CAPITAL" onClick={(event) => event.stopPropagation()} style={{ width: "min(520px,96vw)", maxHeight: "min(86dvh,850px)", minHeight: 220, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: 21, color: "#fff", border: "1px solid rgba(255,205,83,.58)", background: "linear-gradient(155deg,#132433,#080e17 80%)", boxShadow: "0 24px 70px #000b,0 0 26px #ffce3426" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "15px 14px 12px", borderBottom: "1px solid #ffffff1e" }}>
        <span aria-hidden="true" style={{ fontSize: 26 }}>📜</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: "#ffd369", fontSize: 12, fontWeight: 1000, letterSpacing: .6 }}>CONTRATS DE LA PARTIE</div>
          <div style={{ marginTop: 3, fontSize: 11, opacity: .75, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{variantName} · {contracts.length} tours</div>
        </div>
        <button type="button" aria-label="Fermer la liste des contrats" onClick={onClose} style={{ width: 36, height: 36, flex: "0 0 36px", borderRadius: "50%", border: "1px solid #ffffff38", background: "#ffffff12", color: "#fff", fontSize: 19, cursor: "pointer" }}>×</button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 14px", color: "#bac8d2", fontWeight: 900, fontSize: 10 }}>
        <span>{completed} / {contracts.length} manches terminées</span>
        <span style={{ color: "#ffdb75" }}>{completed >= contracts.length ? "PARTIE TERMINÉE" : `EN COURS : #${currentIndex + 1}`}</span>
      </div>
      <div ref={listRef} className="dc-scroll-thin" style={{ overflowY: "auto", overscrollBehavior: "contain", position: "relative", minHeight: 0, flex: 1, padding: "4px 10px 13px" }}>
        {contracts.map((contractId, index) => {
          const current = index === currentIndex && currentIndex < contracts.length;
          const done = index < currentIndex || currentIndex >= contracts.length;
          const lineVisits = (visits || []).filter((visit) => Number(visit.contractIndex) === index);
          const passed = lineVisits.filter((visit) => visit.success).length;
          return <div key={`${contractId}-${index}`} ref={current ? activeRef : undefined} aria-current={current ? "step" : undefined} style={{ display: "grid", gridTemplateColumns: "36px minmax(0,1fr) auto", gap: 8, alignItems: "center", minHeight: 53, padding: "7px 10px", margin: "4px 0", borderRadius: 12, border: current ? "1px solid #ffce48" : "1px solid #ffffff18", background: current ? "linear-gradient(90deg,rgba(255,196,47,.22),rgba(255,196,47,.06))" : done ? "rgba(77,255,137,.055)" : "rgba(255,255,255,.028)", boxShadow: current ? "inset 3px 0 #ffd15b,0 0 15px #ffcc3d24" : "none" }}>
            <span style={{ color: current ? "#ffd15b" : done ? "#5fff99" : "#95a4b2", fontSize: 11, fontWeight: 1000 }}>#{index + 1}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: current ? "#ffe085" : "#fff", fontSize: 12, fontWeight: current ? 1000 : 900 }}>{CAPITAL_CONTRACT_META[contractId]?.label || contractId}</div>
              {current ? <div style={{ marginTop: 3, fontSize: 9, opacity: .76 }}>{CAPITAL_CONTRACT_META[contractId]?.rule || ""}</div> : null}
            </div>
            <span style={{ fontSize: 9, whiteSpace: "nowrap", fontWeight: 950, color: current ? "#ffe085" : done ? "#59e897" : "#8494a2" }}>{current ? "▶ EN COURS" : done ? `✓ ${passed}/${lineVisits.length}` : "À VENIR"}</span>
          </div>;
        })}
      </div>
      <button type="button" onClick={onClose} style={{ height: 43, margin: "10px 12px 12px", borderRadius: 12, border: "1px solid #ffd36988", background: "#ffd3691a", color: "#ffe49a", fontWeight: 1000, cursor: "pointer" }}>RETOUR À LA PARTIE</button>
    </section>
  </div>;
}

function CapitalLiveRankingModal({ open, onClose, participants, scores, activeIndex }: any) {
  if (!open) return null;
  const ranked = (participants || []).map((profile: any, index: number) => ({
    index,
    profile,
    score: Number(scores?.[index] || 0),
    name: profile?.nickname || profile?.name || `Joueur ${index + 1}`,
  })).sort((a: any, b: any) => b.score - a.score || a.index - b.index);

  return <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 12100, background: "rgba(0,0,0,.78)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
    <div onClick={(event) => event.stopPropagation()} style={{ width: "min(520px,96vw)", maxHeight: "88dvh", overflow: "hidden", borderRadius: 22, border: "1px solid rgba(53,216,255,.42)", background: "linear-gradient(180deg,rgba(7,17,25,.99),rgba(2,7,12,.99))", boxShadow: "0 24px 90px rgba(0,0,0,.75),0 0 28px rgba(53,216,255,.10)", color: "#fff" }}>
      <div style={{ position: "relative", minHeight: 60, display: "grid", placeItems: "center", borderBottom: "1px solid rgba(255,192,68,.30)", padding: "8px 54px", backgroundImage: `linear-gradient(90deg,rgba(10,6,1,.20),rgba(11,6,1,.50),rgba(10,6,1,.20)),url(${tickerCapital})`, backgroundSize: "cover", backgroundPosition: "center 76%" }}>
        <img src={tickerClassements} alt="Classement" style={{ display: "block", width: "min(220px,70vw)", height: "auto", objectFit: "contain", filter: "sepia(.75) saturate(1.8) drop-shadow(0 0 8px rgba(255,181,53,.30))" }} />
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ position: "absolute", right: 10, top: 9, width: 36, height: 36, borderRadius: "50%", border: "1px solid rgba(255,255,255,.14)", background: "rgba(255,255,255,.06)", color: "#fff", fontSize: 18, fontWeight: 1000 }}>×</button>
      </div>
      <div className="dc-scroll-thin" style={{ maxHeight: "calc(88dvh - 58px)", overflowY: "auto", padding: 10, display: "grid", gap: 6 }}>
        {ranked.map((row: any, position: number) => {
          const playerColor = capitalPlayerColor(row.index);
          const rankColor = capitalRankColor(position + 1, playerColor);
          const active = row.index === activeIndex;
          return <div key={`live-rank-${row.index}`} style={{ display: "grid", gridTemplateColumns: "34px 38px minmax(0,1fr) auto", alignItems: "center", gap: 8, minHeight: 52, padding: "6px 9px", borderRadius: 14, border: `1px solid ${active ? playerColor : "rgba(255,255,255,.08)"}`, background: active ? `${playerColor}10` : "rgba(255,255,255,.025)", boxShadow: active ? `inset 3px 0 0 ${playerColor}` : "none" }}>
            <span style={{ width: 29, height: 29, borderRadius: "50%", display: "grid", placeItems: "center", border: `1.5px solid ${rankColor}`, background: `${rankColor}18`, color: rankColor, fontSize: 12, fontWeight: 1000 }}>{position + 1}</span>
            <ProfileAvatar profile={row.profile} size={34} showStars={false} />
            <div style={{ minWidth: 0 }}><div style={{ color: playerColor, fontSize: 11.5, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</div><div style={{ marginTop: 2, color: "rgba(255,255,255,.42)", fontSize: 8.5, fontWeight: 850 }}>{active ? "EN JEU" : "CLASSEMENT LIVE"}</div></div>
            <div style={{ color: playerColor, fontSize: 20, lineHeight: 1, fontWeight: 1000 }}>{row.score}K</div>
          </div>;
        })}
      </div>
    </div>
  </div>;
}

export default function CapitalPlay(props: any) {
  const { t } = useLang();
  useTheme();
  const restored = props?.params?.snapshot;
  const restoredRecord = props?.params?.rec;

  const cfg: CapitalConfigPayload =
    (props?.params?.config as CapitalConfigPayload) ||
    (props?.config as CapitalConfigPayload) || {
      players: 2,
      botsEnabled: false,
      botLevel: "normal",
      mode: "official",
      includeCapital: true,
      customContracts: OFFICIAL_CONTRACTS,
    };

  const store = props?.store;

  const profiles = useMemo(() => safeStoreProfiles(store), [store]);
  const proBots = useMemo(() => PRO_BOTS.map((b) => proBotToProfile(b) as any), []);
  const customBots = useMemo(() => safeCustomBotsProfiles(), []);
  const allEntities = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of profiles) if (p?.id) m.set(String(p.id), p);
    for (const b of [...proBots, ...customBots]) if (b?.id) m.set(String(b.id), b);
    return m;
  }, [profiles, proBots, customBots]);

  const participants = useMemo(() => {
    const ids =
      Array.isArray(cfg?.selectedIds) && cfg.selectedIds.length ? cfg.selectedIds.map((x) => String(x)).filter(Boolean) : [];
    let resolved: any[] = [];
    const configuredPlayers = Array.isArray(cfg?.playersList) ? cfg.playersList : [];
    const configuredById = new Map(configuredPlayers.map((player: any) => [String(player?.id), player]));
    if (ids.length) {
      resolved = ids.map((id) => configuredById.get(id) || allEntities.get(id) || { id, name: id, isBot: false });
    } else {
      resolved = Array.from({ length: Math.max(1, cfg.players || 2) }, (_, i) => ({
        id: String(i + 1),
        name: `Joueur ${i + 1}`,
      }));
    }
    // CapitalConfig applique l'ordre aléatoire une seule fois. Compatibilité avec
    // les anciennes configurations qui ne possèdent pas startOrderApplied.
    if (cfg?.startOrderMode === "random" && !cfg?.startOrderApplied && ids.length) resolved = shuffleCopy(resolved);
    return resolved;
  }, [cfg, allEntities]);

  const playerCount = participants.length || Math.max(1, cfg.players || 2);

  const scoreCardBackgrounds = useMemo(() => {
    // Toutes les images Euro/Money fournies font partie du pool.
    // On mélange une seule fois pour cette composition de participants afin
    // que le visuel reste stable pendant la partie mais change d'une partie à l'autre.
    const pool = [...CAPITAL_SCORE_BACKGROUNDS];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return participants.map((_: any, index: number) => pool[index % pool.length]);
  }, [participants]);

  const contracts = useMemo<CapitalContractID[]>(() => {
    if (Array.isArray(restored?.contracts)) return restored.contracts;
    if (cfg.mode === "official") return capitalPresetContracts(cfg.gridVariant || "clubs15", cfg.committeeSpecialContract);

    const base = Array.isArray(cfg.customContracts) ? cfg.customContracts.filter(Boolean) : [];
    const includeCapital = cfg.includeCapital !== false;

    let out = base.slice(0, 30);
    if (includeCapital) {
      out = out.filter((x) => x !== "capital");
      out.unshift("capital");
    }
    if (out.length === 0) out = OFFICIAL_CONTRACTS;
    return out;
  }, [cfg.mode, cfg.gridVariant, cfg.committeeSpecialContract, cfg.customContracts, cfg.includeCapital, restored?.contracts]);

  const rounds = contracts.length;

  const [roundIdx, setRoundIdx] = useState<number>(restored?.roundIdx ?? 0);
  const [playerIdx, setPlayerIdx] = useState<number>(restored?.playerIdx ?? 0);

  const [scores, setScores] = useState<number[]>(() =>
    restored?.scores || Array.from({ length: playerCount }, () => (cfg?.includeCapital === false ? (cfg?.startingCapital ?? 0) : 0))
  );
  const [visits, setVisits] = useState<CapitalVisit[]>(restored?.visits || []);
  const [finishedRecord, setFinishedRecord] = useState<any>(null);
  // Le résultat est affichable immédiatement, mais l'Historique n'est confirmé
  // qu'après l'écriture autoritaire History V4 (et non après un second upsert App).
  const [historySaveStatus, setHistorySaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [historySaveError, setHistorySaveError] = useState("");
  const historySavedRef = useRef(false);
  // Les checkpoints et la sauvegarde finale partagent une file FIFO. Sinon un
  // checkpoint asynchrone de la volée précédente peut arriver après la fin.
  const historyWriteQueueRef = useRef<((record: any) => Promise<void>) | null>(null);
  if (!historyWriteQueueRef.current) {
    historyWriteQueueRef.current = createCapitalHistoryWriteQueue(
      (record: any) => History.upsert(record),
      (error: unknown) => console.warn("[Capital] historique : écriture impossible", error),
    );
  }
  function enqueueCapitalHistoryWrite(record: any) {
    return historyWriteQueueRef.current!(record);
  }
  function commitFinishedCapitalRecord(record: any) {
    setHistorySaveStatus("saving");
    setHistorySaveError("");
    // Ne pas publier le match vers le miroir App avant le commit local.
    // Le callback App est une notification uniquement : il n'écrit plus dans History.
    void enqueueCapitalHistoryWrite(record).then(() => {
      setHistorySaveStatus("saved");
      try { props?.onFinish?.(record); }
      catch (error) { console.warn("[Capital] affichage du résultat enregistré impossible", error); }
    }).catch((error: unknown) => {
      console.error("[Capital] sauvegarde finale History V4 impossible", error);
      setHistorySaveError("Enregistrement non confirmé. Vérifie l'espace disponible, puis réessaie avant de quitter la partie.");
      setHistorySaveStatus("error");
    });
  }
  const matchIdRef = useRef(restoredRecord?.id || `capital-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const startedAtRef = useRef(Number(restoredRecord?.createdAt)||Date.now());

  const [currentThrow, setCurrentThrow] = useState<Dart[]>([]);
  const [manualValidated, setManualValidated] = useState(false);
  const [outerSingleArmed, setOuterSingleArmed] = useState(false);
  const [multiplier, setMultiplier] = useState<1 | 2 | 3>(1);

  // ✅ Timer state (affichage)
  const [timeLeft, setTimeLeft] = useState<number>(0);

  // ✅ Fin de partie: overlay résumé (tableau)
  const [endModalOpen, setEndModalOpen] = useState<boolean>(false);
  const [liveStatsOpen, setLiveStatsOpen] = useState<boolean>(false);
  const [liveStatsPlayerIdx, setLiveStatsPlayerIdx] = useState<number>(0);
  const [liveRankingOpen, setLiveRankingOpen] = useState<boolean>(false);
  const [contractRouteOpen, setContractRouteOpen] = useState<boolean>(false);
  const [liveStatsInitialTab, setLiveStatsInitialTab] = useState<"resume" | "tableau">("resume");
  const [pendingVisitScore, setPendingVisitScore] = useState<{ score: number; dartsUsed: 1 | 2 | 3; declaredSuccess: boolean; dartChoices: string[] } | null>(null);

  // ✅ Patch: tie-break + victoire + bots
  const [winnerIdx, setWinnerIdx] = useState<number | null>(null);
  const [lastContractTotals, setLastContractTotals] = useState<number[]>(() => restored?.lastContractTotals || Array.from({ length: playerCount }, () => 0));
  const botActingRef = useRef(false);

  const currentContract = contracts[Math.min(roundIdx, rounds - 1)];
  const isFinished = roundIdx >= rounds;

  function goBack() {
    if (props?.setTab) return props.setTab("capital_config", { config: cfg, returnTab: "games" });
    if (props?.go) return props.go("capital_config", { config: cfg, returnTab: "games" });
    window.history.back();
  }

  function pushDart(d: Dart) {
    setCurrentThrow((prev) => {
      if (prev.length >= 3) return prev;
      // Impact court à chaque fléchette qui touche la cible. MISS reste silencieux.
      if (Number(d?.v || 0) > 0) playSfx("hit", { volume: 0.78 });
      return [...prev, d];
    });
  }

  function cancelTurn() {
    setCurrentThrow([]);
    setMultiplier(1);
    setManualValidated(false);
    setOuterSingleArmed(false);
  }

  function requestVisitScore(score: number, options?: { dartsUsed?: number }) {
    if (isFinished) return;
    if (!Number.isInteger(score) || score < 0 || score > 180) return;
    const dartsUsed = Math.max(1, Math.min(3, Number(options?.dartsUsed) || 3)) as 1 | 2 | 3;
    const exact = currentContract === "exact_57" ? 57 : currentContract === "exact_42" ? 42 : currentContract === "exact_69" ? 69 : currentContract === "exact_custom" ? Number(cfg?.exactTarget ?? 42) : null;
    setPendingVisitScore({ score, dartsUsed, declaredSuccess: currentContract === "capital" || (exact !== null && score === exact), dartChoices: Array.from({ length: 3 }, () => "") });
  }

  function validateTurn(force: boolean = false, forcedThrow?: Dart[], aggregate?: { score: number; dartsUsed: 1 | 2 | 3; declaredSuccess: boolean }, source?: "visit_detailed") {
    if (isFinished || (pendingVisitScore && !aggregate && !forcedThrow)) return;
    if (!force && currentThrow.length === 0) return;

    if (aggregate && (!capitalAggregateIsVerifiable(currentContract) || !capitalTotalPossible(aggregate.score, aggregate.dartsUsed))) return;
    const recordedDarts = (aggregate ? [] : forcedThrow ? [...forcedThrow] : [...currentThrow]) as Dart[];
    const th = normalizeCapitalDarts(recordedDarts as any) as Dart[];
    const before = Number(scores[playerIdx] || 0);
    const rules = {
      exactTarget: cfg?.exactTarget,
      shanghaiBonus: cfg?.shanghaiBonus,
      packetAllowMultipliers: cfg?.packetAllowMultipliers,
      manualValidated: forcedThrow && source !== "visit_detailed" ? currentContract === "bad_hand" : manualValidated,
    };
    const applied = aggregate
      ? applyCapitalAggregateVisit(before, currentContract as any, aggregate.score, aggregate.declaredSuccess, cfg?.failDivideBy2 !== false, rules, aggregate.dartsUsed)
      : applyCapitalVisit(before, currentContract as any, th as any, cfg?.failDivideBy2 !== false, rules);
    if ("requiresDetail" in applied && applied.requiresDetail) return;

    // Ambiance arcade CAPITAL : les bots passent directement par validateTurn(),
    // donc on restitue aussi leurs impacts ici sans doubler les sons des saisies humaines.
    if (forcedThrow) {
      th.forEach((dart: Dart, index: number) => {
        if (Number(dart?.v || 0) <= 0) return;
        window.setTimeout(() => playSfx("hit", { volume: 0.72 }), index * 105);
      });
    }
    window.setTimeout(
      () => playSfx(applied.success ? CAPITAL_AUDIO.contractSuccess : CAPITAL_AUDIO.contractFail, { volume: 0.9 }),
      forcedThrow ? 340 : 80,
    );

    const nextScores = [...scores];
    nextScores[playerIdx] = applied.scoreAfter;
    setScores(nextScores);

    const participant = participants[playerIdx] || {};
    const teamId = cfg?.teams?.find((team: any) => (team.players || team.playerIds || []).map(String).includes(String(participant.id)))?.id || participant?.teamId || null;
    const newVisit: CapitalVisit = {
      id: `capital-visit-${Date.now()}-${playerIdx}-${roundIdx}`,
      contractId: currentContract as any,
      contractIndex: roundIdx,
      playerId: String(participant?.id ?? playerIdx),
      playerIndex: playerIdx,
      playerName: participant?.nickname ?? participant?.name ?? `Joueur ${playerIdx + 1}`,
      teamId,
      darts: recordedDarts as any,
      ...(aggregate ? { scoreInputMode: "visit_score" as const, dartsUsed: aggregate.dartsUsed } :
        { scoreInputMode: source === "visit_detailed" ? "visit_detailed" as const : "keypad" as const, dartsUsed: recordedDarts.length as 1 | 2 | 3 }),
      visitScore: applied.visitScore,
      rawVisitScore: applied.rawVisitScore,
      qualifiedDarts: applied.qualifiedDarts,
      bonusPoints: applied.bonusPoints,
      success: applied.success,
      scoreBefore: before,
      scoreAfter: applied.scoreAfter,
      delta: applied.delta,
      penaltyLost: applied.penaltyLost,
      createdAt: Date.now(),
      ...(currentContract === "exact_custom" ? { exactTarget: cfg?.exactTarget ?? 42 } : {}),
      ...(currentContract === "bad_hand" ? { manualValidated: forcedThrow && source !== "visit_detailed" ? true : manualValidated } : {}),
    };
    const nextVisits = [...visits, newVisit];
    setVisits(nextVisits);

    const targetReached = (() => {
      if (cfg?.victoryMode !== "first_to_target" || !Number(cfg?.targetScore)) return false;
      if (cfg?.participantMode !== "teams") return applied.scoreAfter >= Number(cfg.targetScore);
      const team = cfg?.teams?.find((candidate: any) => String(candidate.id) === String(teamId));
      if (!team) return false;
      const memberIds = (team.players || team.playerIds || []).map(String);
      const total = participants.reduce((sum, player, index) => memberIds.includes(String(player?.id)) ? sum + Number(nextScores[index] || 0) : sum, 0);
      return total >= Number(cfg.targetScore);
    })();

    const nextPlayerIndex = (playerIdx + 1) % playerCount;
    const nextRoundIndex = nextPlayerIndex === 0 ? roundIdx + 1 : roundIdx;
    const savedRoundIndex = targetReached ? rounds : nextRoundIndex;
    const savedPlayerIndex = targetReached ? playerIdx : nextPlayerIndex;

    // Sauvegarde durable après chaque volée : même une partie interrompue garde
    // l'ordre exact S/D/T/BULL/DBULL/MISS et peut être recalculée plus tard.
    try {
      const progress: any = {
        id: matchIdRef.current,
        matchId: matchIdRef.current,
        kind: "capital",
        mode: "capital",
        sport: "darts",
        status: "in_progress",
        createdAt: startedAtRef.current,
        updatedAt: Date.now(),
        players: participants.map((p: any, i: number) => ({ id: String(p?.id ?? i), name: p?.nickname ?? p?.name ?? `Joueur ${i + 1}`, avatarDataUrl: p?.avatarDataUrl ?? null })),
        summary: { mode: "capital", finished: false, turnsCompleted: nextVisits.length, finalScores: Object.fromEntries(participants.map((p: any, i: number) => [String(p?.id ?? i), Number(nextScores[i] || 0)])) },
        payload: { mode: "capital", sport: "darts", config: cfg, scores: nextScores, roundIdx: savedRoundIndex, playerIdx: savedPlayerIndex, visitHistory: nextVisits, visits: nextVisits, events: nextVisits, dartLog: nextVisits },
      };
      if (!Number(cfg.turnTimerSec || 0) && savedRoundIndex < rounds) {
        const portableConfig = { ...cfg, playersList: participants.map((p:any) => ({...p,id:String(p.id)})), selectedIds: participants.map((p:any)=>String(p.id)), startOrderApplied:true };
        const last = [...lastContractTotals]; if (roundIdx === rounds - 1) last[playerIdx] = applied.visitScore;
        progress.payload.config = portableConfig;
        progress.resume = {version:12,route:"capital_play",mode:"capital",config:portableConfig,state:{contracts,roundIdx:savedRoundIndex,playerIdx:savedPlayerIndex,scores:nextScores,visits:nextVisits,lastContractTotals:last}};
      }
      // Checkpoint léger : History.upsert ne stocke pas la télémétrie dérivée
      // en cours de jeu. Le calcul exhaustif ne doit se faire qu'à la fin.
      // Les impacts bruts et le nombre exact de fléchettes restent dans nextVisits.
      progress.summary.telemetryExact = !nextVisits.some((visit: CapitalVisit) => visit.scoreInputMode === "visit_score");
      progress.summary.telemetryCoverage = progress.summary.telemetryExact ? "full" : "partial";
      void enqueueCapitalHistoryWrite(progress);
    } catch {}


    if (targetReached) {
      setWinnerIdx(playerIdx);
      setRoundIdx(rounds);
    }

    if (roundIdx === rounds - 1) {
      setLastContractTotals((prev) => {
        const out = [...prev];
        out[playerIdx] = applied.visitScore;
        return out;
      });
    }

    if (!targetReached) {
      setPlayerIdx(nextPlayerIndex);
      setRoundIdx(nextRoundIndex);
    }

    cancelTurn();
  }

  const leaderIdx = useMemo(() => {
    let best = -Infinity;
    let bestIdx = 0;
    scores.forEach((s, i) => {
      if (s > best) {
        best = s;
        bestIdx = i;
      }
    });
    return bestIdx;
  }, [scores]);

  const normalizedTeams = useMemo(() => (Array.isArray(cfg?.teams) ? cfg.teams : []).map((team: any, index: number) => ({
    id: String(team?.id || `team-${index + 1}`),
    name: String(team?.name || `Équipe ${index + 1}`),
    color: team?.color || (index === 0 ? "#ff4fa2" : index === 1 ? "#f7c85c" : index === 2 ? "#4fc3ff" : "#6dff7c"),
    logoDataUrl: team?.logoDataUrl || null,
    players: (team?.players || team?.playerIds || []).map(String),
  })), [cfg?.teams]);

  const teamScores = useMemo(() => normalizedTeams.map((team: any) => ({
    ...team,
    score: participants.reduce((total, player, index) => team.players.includes(String(player?.id)) ? total + Number(scores[index] || 0) : total, 0),
    last: participants.reduce((total, player, index) => team.players.includes(String(player?.id)) ? total + Number(lastContractTotals[index] || 0) : total, 0),
  })), [normalizedTeams, participants, scores, lastContractTotals]);

  const finalWinnerIdx = useMemo(() => {
    if (winnerIdx !== null) return winnerIdx;
    if (!isFinished) return null;

    const best = Math.max(...scores);
    const tied = scores
      .map((s, i) => ({ s, i }))
      .filter((x) => x.s === best)
      .map((x) => x.i);

    if (tied.length <= 1) return tied[0] ?? 0;

    if (cfg?.tieBreaker === "last_contract_total") {
      let bestLC = -Infinity;
      let bestIdx = tied[0];
      for (const i of tied) {
        const v = lastContractTotals[i] ?? 0;
        if (v > bestLC) {
          bestLC = v;
          bestIdx = i;
        }
      }
      return bestIdx;
    }

    return tied[0];
  }, [winnerIdx, isFinished, scores, cfg?.tieBreaker, lastContractTotals]);

  const winnerTeam = useMemo(() => {
    if (cfg?.participantMode !== "teams" || !teamScores.length) return null;
    const ranked = [...teamScores].sort((a, b) => b.score - a.score || (cfg?.tieBreaker === "last_contract_total" ? b.last - a.last : 0));
    if (winnerIdx !== null) {
      const winnerPlayerId = String(participants[winnerIdx]?.id || "");
      return teamScores.find((team: any) => team.players.includes(winnerPlayerId)) || ranked[0];
    }
    return ranked[0] || null;
  }, [cfg?.participantMode, cfg?.tieBreaker, teamScores, winnerIdx, participants]);

  const capitalIntroPlayedRef = useRef(false);
  const capitalEndPlayedRef = useRef(false);

  useEffect(() => {
    if (capitalIntroPlayedRef.current) return;
    capitalIntroPlayedRef.current = true;
    // Tentative immédiate (desktop/PWA déjà déverrouillée). Le premier geste
    // utilisateur déverrouille ensuite le pool audio pour les SFX suivants.
    playSfx(CAPITAL_AUDIO.intro, { volume: 0.82 });
  }, []);

  useEffect(() => {
    if (!isFinished) return;
    setEndModalOpen(true);
    if (!capitalEndPlayedRef.current) {
      capitalEndPlayedRef.current = true;
      window.setTimeout(() => playSfx(CAPITAL_AUDIO.end, { volume: 0.9 }), 1100);
    }
  }, [isFinished]);

  useEffect(() => {
    const unlock = () => { void unlockAudio(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const pendingRequiresDetail = !!pendingVisitScore && !capitalAggregateIsVerifiable(currentContract);
  const pendingDetailedDarts: Dart[] = pendingVisitScore
    ? pendingVisitScore.dartChoices.slice(0, pendingVisitScore.dartsUsed).map(decodeCapitalGuidedDart).filter(Boolean) as Dart[] : [];
  const pendingDetailsComplete = !!pendingVisitScore && pendingDetailedDarts.length === pendingVisitScore.dartsUsed;
  const pendingDetailTotal = pendingDetailedDarts.reduce((sum, dart) => sum + (dart.zone === "outside" || dart.zone === "miss" ? 0 : dart.v === 25 ? (dart.mult === 2 ? 50 : 25) : dart.v * dart.mult), 0);
  const pendingEvaluation = pendingDetailsComplete ? evaluateCapitalContract(currentContract, pendingDetailedDarts, {
    exactTarget: cfg?.exactTarget, packetAllowMultipliers: cfg?.packetAllowMultipliers,
    manualValidated,
  }) : null;

  const currentEvaluation = useMemo(() => {
    if (isFinished || currentThrow.length === 0) return null;
    return evaluateCapitalContract(currentContract, currentThrow, {
      exactTarget: cfg?.exactTarget, manualValidated, packetAllowMultipliers: cfg?.packetAllowMultipliers,
    });
  }, [isFinished, currentThrow, currentContract, cfg?.exactTarget, cfg?.packetAllowMultipliers, manualValidated]);
  const successNow = Boolean(currentEvaluation?.success);

  // ✅ Timer par tour: affichage + timeout => volée = 3 misses (0) puis validation
  useEffect(() => {
    if (pendingVisitScore) return; // Mettre le chrono en pause pendant la confirmation du contrat.
    const sec = Number(cfg?.turnTimerSec || 0);
    if (!sec || sec <= 0) {
      setTimeLeft(0);
      return;
    }
    if (isFinished) {
      setTimeLeft(0);
      return;
    }

    const currentEnt = participants[playerIdx];
    const isBot = !!currentEnt?.isBot;
    if (isBot && cfg?.botsEnabled && cfg?.botsAutoPlay) {
      setTimeLeft(0);
      return;
    }

    setTimeLeft(sec);

    const tickId = window.setInterval(() => {
      setTimeLeft((v) => (v > 0 ? v - 1 : 0));
    }, 1000);

    const timeoutId = window.setTimeout(() => {
      validateTurn(true, [
        { v: 0, mult: 1 },
        { v: 0, mult: 1 },
        { v: 0, mult: 1 },
      ]);
    }, sec * 1000);

    return () => {
      window.clearInterval(tickId);
      window.clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerIdx, roundIdx, isFinished, cfg?.turnTimerSec, cfg?.botsEnabled, cfg?.botsAutoPlay, pendingVisitScore]);

  // ✅ Bot auto-play: génère une volée puis valide
  useEffect(() => {
    if (isFinished) return;
    if (!cfg?.botsEnabled) return;
    if (!cfg?.botsAutoPlay) return;

    const ent = participants[playerIdx];
    if (!ent?.isBot) return;

    if (botActingRef.current) return;
    botActingRef.current = true;

    const delay = Number(cfg?.botTurnDelayMs ?? 650);
    const level = cfg?.botLevel ?? "normal";
    const risk = cfg?.botRisk ?? "normal";

    const id = window.setTimeout(() => {
      const th = makeCapitalBotVisit(currentContract as any, level, risk, { exactTarget: cfg?.exactTarget }) as Dart[];
      validateTurn(true, th);
      botActingRef.current = false;
    }, Math.max(0, delay));

    return () => {
      window.clearTimeout(id);
      botActingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playerIdx,
    roundIdx,
    isFinished,
    cfg?.botsEnabled,
    cfg?.botsAutoPlay,
    cfg?.botTurnDelayMs,
    cfg?.botLevel,
    cfg?.botRisk,
    currentContract,
    cfg?.exactTarget,
  ]);

  const winnerI = finalWinnerIdx ?? leaderIdx;
  const capitalPlayers = useMemo(() => participants.map((player: any, index: number) => ({
    ...player,
    id: String(player?.id ?? index),
    profileId: player?.isBot ? null : String(player?.profileId || player?.id || index),
    name: player?.nickname ?? player?.name ?? `Joueur ${index + 1}`,
    teamId: normalizedTeams.find((team: any) => team.players.includes(String(player?.id)))?.id || player?.teamId || null,
  })), [participants, normalizedTeams]);
  const rawPlayerStats = useMemo(() => buildCapitalPlayerStats(capitalPlayers as any, visits, scores), [capitalPlayers, visits, scores]);
  const winningPlayerIds = useMemo(() => winnerTeam
    ? [...winnerTeam.players]
    : finalWinnerIdx !== null ? [String(capitalPlayers[finalWinnerIdx]?.id || "")] : [], [winnerTeam, finalWinnerIdx, capitalPlayers]);
  const playerStats = useMemo(() => rankCapitalPlayers(rawPlayerStats, winningPlayerIds), [rawPlayerStats, winningPlayerIds]);
  const teamStats = useMemo(() => buildCapitalTeamStats(normalizedTeams as any, playerStats), [normalizedTeams, playerStats]);
  const matchStats = useMemo(() => buildCapitalMatchStats(playerStats, teamStats, visits), [playerStats, teamStats, visits]);
  const capitalIntegrity = useMemo(() => auditCapitalVisitLog(capitalPlayers as any, contracts as any, visits, {
    includeCapital: cfg?.includeCapital,
    startingCapital: cfg?.startingCapital,
    failDivideBy2: cfg?.failDivideBy2,
    exactTarget: cfg?.exactTarget,
    shanghaiBonus: cfg?.shanghaiBonus,
    packetAllowMultipliers: cfg?.packetAllowMultipliers,
    expectedScores: scores,
  }), [capitalPlayers, contracts, visits, scores, cfg?.includeCapital, cfg?.startingCapital, cfg?.failDivideBy2, cfg?.exactTarget, cfg?.shanghaiBonus, cfg?.packetAllowMultipliers]);
  const activeProfile = participants[playerIdx] || null;
  const activeStats = rawPlayerStats[playerIdx] || {};
  const activeName = activeProfile?.nickname || activeProfile?.name || `${t("generic.player", "Joueur")} ${playerIdx + 1}`;
  const activeTeam = normalizedTeams.find((team: any) => (team.players || []).includes(String(activeProfile?.id || ""))) || null;
  const rankedScoreRows = useMemo(() => scores.map((score, index) => ({
    index,
    score: Number(score || 0),
    name: participants[index]?.nickname || participants[index]?.name || `${t("generic.player", "Joueur")} ${index + 1}`,
    profile: participants[index],
  })).sort((a, b) => b.score - a.score || a.index - b.index), [scores, participants, t]);
  const scoreRankByIndex = useMemo(() => {
    const map = new Map<number, number>();
    rankedScoreRows.forEach((row, position) => map.set(row.index, position + 1));
    return map;
  }, [rankedScoreRows]);

  useEffect(() => {
    if (!isFinished || historySavedRef.current || !visits.length) return;
    historySavedRef.current = true;
    const now = Date.now();
    const startedAt = Number(visits[0]?.createdAt || now);
    const savedMatchStats = { ...matchStats, durationMs: Math.max(Number(matchStats?.durationMs || 0), Math.max(0, now - startedAt)) };
    const capitalAuditSummary = {
      verified: capitalIntegrity.ok,
      checkedVisits: capitalIntegrity.checkedVisits,
      unverifiableVisits: capitalIntegrity.unverifiableVisits,
      issueCount: capitalIntegrity.issues.length,
      issueCodes: [...new Set(capitalIntegrity.issues.map((issue) => issue.code))],
    };
    if (!capitalIntegrity.ok) console.warn("[Capital] incohérences à vérifier avant toute réparation", capitalIntegrity.issues);
    // Entête légère lisible par Historique V4 sans décoder tout le journal de fléchettes.
    const capitalVariant = cfg?.mode === "custom"
      ? { id: "custom", savedVariantId: cfg?.savedVariantId || null, label: cfg?.savedVariantName || "MON CAPITAL", category: "mon-capital" }
      : { id: cfg?.gridVariant || "clubs15", label: (CAPITAL_GRID_PRESETS[cfg?.gridVariant || "clubs15"]?.label || "OFFICIEL").replace(/\s*·\s*\d+\s*tours?$/i, ""), category: CAPITAL_GRID_PRESETS[cfg?.gridVariant || "clubs15"]?.category || "club" };
    const winnerIds = winningPlayerIds.filter(Boolean);
    const highlights = capitalMatchHighlights(buildCapitalMatchInsights(capitalPlayers, contracts, visits));
    const record = {
      id: matchIdRef.current,
      matchId: matchIdRef.current,
      kind: "capital",
      mode: "capital",
      sport: "darts",
      status: "finished",
      createdAt: startedAtRef.current || startedAt,
      updatedAt: now,
      players: playerStats,
      teams: teamStats,
      winnerId: winnerIds[0] || null,
      winnerIds,
      winnerTeamId: winnerTeam?.id || null,
      config: cfg,
      summary: {
        mode: "capital",
        title: "CAPITAL",
        capitalIntegrity: capitalAuditSummary,
        capitalHighlights: highlights,
        capitalVariant,
        participantMode: cfg?.participantMode || "players",
        winnerId: winnerIds[0] || null,
        winnerIds,
        winnerTeamId: winnerTeam?.id || null,
        winnerTeamName: winnerTeam?.name || null,
        contracts: contracts.map((id) => ({ id, label: contractLabel(id) })),
        contractsPlayed: contracts.length,
        rounds: contracts.length,
        durationMs: savedMatchStats.durationMs,
        matchStats: savedMatchStats,
        stats: savedMatchStats,
        players: playerStats,
        perPlayer: playerStats,
        teams: teamStats,
        visits,
        finishedAt: now,
      },
      payload: {
        kind: "capital",
        mode: "capital",
        sport: "darts",
        visitHistory: visits,
        capitalIntegrity: capitalAuditSummary,
        capitalHighlights: highlights,
        visits,
        events: visits,
        dartLog: visits,
        config: cfg,
        players: playerStats,
        teams: teamStats,
        winnerId: winnerIds[0] || null,
        winnerIds,
        winnerTeamId: winnerTeam?.id || null,
        stats: { players: playerStats, teams: teamStats, visits, match: savedMatchStats },
        summary: {
          mode: "capital",
          capitalVariant,
          capitalHighlights: highlights,
          winnerId: winnerIds[0] || null,
          winnerIds,
          winnerTeamId: winnerTeam?.id || null,
          winnerTeamName: winnerTeam?.name || null,
          players: playerStats,
          perPlayer: playerStats,
          teams: teamStats,
          visits,
          contracts: contracts.map((id) => ({ id, label: contractLabel(id) })),
          contractsPlayed: contracts.length,
          rounds: contracts.length,
          durationMs: savedMatchStats.durationMs,
          matchStats: savedMatchStats,
          stats: savedMatchStats,
          finishedAt: now,
        },
      },
    };
    const telemetry = buildDartsTelemetry(record, record.payload);
    if (telemetry) {
      record.payload.telemetry = telemetry;
      record.payload.dartTelemetry = telemetry;
      record.summary.hitSummary = { ...telemetry.totals, byPlayer: telemetry.perPlayer };
      record.summary.perPlayerTelemetry = telemetry.perPlayer;
      record.summary.telemetryExact = !visits.some((visit: CapitalVisit) => visit.scoreInputMode === "visit_score");
      record.summary.telemetryCoverage = record.summary.telemetryExact ? "full" : "partial";
    }
    // Organisation / installation active : métadonnées appliquées à la SEULE
    // écriture History V4, avant le commit (elles ne seront pas perdues).
    try { applyOrganizationPlayContext(record); } catch (error) {
      console.warn("[Capital] contexte organisation indisponible", error);
    }
    setFinishedRecord(record);
    commitFinishedCapitalRecord(record);
  }, [isFinished, visits, playerStats, teamStats, matchStats, winningPlayerIds, winnerTeam, cfg, contracts, capitalPlayers, capitalIntegrity, props?.onFinish]);

  const CapitalSaveIndicator = () => (
    <div role={historySaveStatus === "error" ? "alert" : "status"}
      style={{ margin: "8px 12px", padding: "9px 11px", borderRadius: 10,
        background: historySaveStatus === "error" ? "rgba(255,120,70,.12)" : "rgba(245,191,64,.10)",
        border: `1px solid ${historySaveStatus === "error" ? "#ff985e" : "rgba(255,205,96,.45)"}`,
        color: historySaveStatus === "error" ? "#ffcab1" : "#ffe3a4", fontSize: 12 }}>
      {historySaveStatus === "saving" ? "Sauvegarde de la partie dans l’Historique V4…" :
       historySaveStatus === "saved" ? "✓ Partie enregistrée dans l’Historique V4." :
       historySaveStatus === "error" ? historySaveError : "Résultat en préparation…"}
      {historySaveStatus === "error" && finishedRecord ? (
        <button type="button" onClick={() => commitFinishedCapitalRecord(finishedRecord)}
          style={{ display: "block", marginTop: 8, padding: "8px 12px", borderRadius: 8,
            background: "#ffd16f", border: 0, color: "#201000", fontWeight: 950 }}>
          RÉESSAYER LA SAUVEGARDE
        </button>
      ) : null}
    </div>
  );

  const EndModal = () => {
    if (!isFinished || !endModalOpen) return null;

    const cols = participants.map((p, i) => ({
      i,
      name: p?.nickname ?? p?.name ?? `Joueur ${i + 1}`,
      isBot: !!p?.isBot,
      score: Number(scores[i] ?? 0),
      last: Number(lastContractTotals[i] ?? 0),
      stats: playerStats.find((row: any) => String(row.id || row.playerId) === String(p?.id)),
    }));

    const ranked = [...cols].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (cfg?.tieBreaker === "last_contract_total") return b.last - a.last;
      return a.i - b.i;
    });

    const rankOf = new Map<number, number>();
    ranked.forEach((r, idx) => rankOf.set(r.i, idx + 1));

    const headerCell = (children: any) => (
      <div
        style={{
          fontSize: D.fsHead,
          fontWeight: 950,
          opacity: 0.9,
          padding: `${D.padCellV}px ${D.padCellH}px`,
          background: D.headBg,
          borderBottom: "1px solid rgba(255,255,255,0.10)",
          whiteSpace: "nowrap",
        }}
      >
        {children}
      </div>
    );

    const rowLabelCell = (label: string) => (
      <div
        style={{
          fontSize: D.fsBody,
          fontWeight: 950,
          opacity: 0.85,
          padding: `${D.padCellV}px ${D.padCellH}px`,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(0,0,0,0.20)",
          position: "sticky",
          left: 0,
          zIndex: 1,
        }}
      >
        {label}
      </div>
    );

    const cell = (val: any, highlight?: boolean) => (
      <div
        style={{
          fontSize: D.fsBody,
          padding: `${D.padCellV}px ${D.padCellH}px`,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          textAlign: "center",
          background: highlight ? "rgba(255,230,120,0.06)" : "transparent",
          fontWeight: highlight ? 1000 : 900,
        }}
      >
        {val}
      </div>
    );

    const gridCols = `220px repeat(${cols.length}, minmax(140px, 1fr))`;

    return (
      <div
        onClick={() => setEndModalOpen(false)}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 60,
          background: "rgba(0,0,0,0.70)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          padding: 12,
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: 980,
            borderRadius: D.radius,
            border: D.border,
            background: "rgba(18,20,34,0.96)",
            boxShadow: "0 24px 70px rgba(0,0,0,0.55)",
            maxHeight: "94dvh",
            overflowY: "auto",
          }}
        >
          <CapitalSaveIndicator />
          {/* Header */}
          <div
            style={{
              padding: 14,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              borderBottom: "1px solid rgba(255,255,255,0.10)",
              background: "rgba(255,255,255,0.04)",
            }}
          >
            <div>
              <div style={{ fontSize: 12, opacity: 0.75, fontWeight: 950, letterSpacing: 1 }}>FIN DE PARTIE — CAPITAL</div>
              <div style={{ marginTop: 6, fontSize: 16, fontWeight: 1000 }}>
                🏆 Vainqueur :{" "}
                <span style={{ color: "rgba(255,230,120,0.95)" }}>
                  {winnerTeam?.name || participants[winnerI]?.name || `Joueur ${winnerI + 1}`}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button
                onClick={() => finishedRecord && (props?.go || props?.setTab)?.("darts_mode_summary", { record: finishedRecord })}
                disabled={!finishedRecord}
                style={{ padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(255,215,106,.35)", background: "rgba(255,215,106,.10)", fontWeight: 1000, opacity: finishedRecord ? 1 : .5 }}
              >
                Stats détaillées
              </button>
              <button
                onClick={() => setEndModalOpen(false)}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.08)",
                  fontWeight: 1000,
                }}
              >
                Fermer
              </button>
              <button
                onClick={goBack}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.10)",
                  fontWeight: 1000,
                }}
              >
                Rejouer / config
              </button>
            </div>
          </div>

          {!capitalIntegrity.ok && <div role="status" style={{ margin: "10px 14px 0", padding: 10, borderRadius: 10, border: "1px solid #ffad45", color: "#ffd28f", fontSize: 12 }}>
            ⚠ Vérification des scores : {capitalIntegrity.issues.length} écart(s) détecté(s). Le résultat est conservé tel quel ; aucune correction automatique n'est appliquée.
          </div>}
          {/* Évolution et moments décisifs fondés sur les volées validées. */}
          <CapitalMatchRecap players={capitalPlayers} scores={scores} contracts={contracts} visits={visits} contractLabel={contractLabel} />
          {/* Tableau commun à la partie et au résumé final. */}
          <div style={{ padding: "12px 14px 0" }}><CapitalContractMatrix contracts={contracts} participants={participants} visits={visits} scores={scores} /></div>
          {/* Table */}
          <div style={{ padding: 14 }}>
            <div style={{ marginBottom: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 8 }}>
              {[
                ["Contrats", matchStats.contractsPlayed],
                ["Réussite", `${matchStats.successRate}%`],
                ["Fléchettes", matchStats.totalDarts],
                ["Précision impacts", Number(matchStats.knownDarts || 0) > 0 ? `${matchStats.hitRate}%` : "—"],
                ["Impacts non détaillés", matchStats.unmeasuredDarts || 0],
                ["Points gagnés", matchStats.totalPointsWon],
                ["Capital perdu", matchStats.totalCapitalLost],
                ["Best volée", matchStats.bestVisit],
                ["Moy. / volée", matchStats.averageVisit],
              ].map(([label, value]) => (
                <div key={String(label)} style={{ padding: 10, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}>
                  <div style={{ fontSize: 9.5, opacity: .65, fontWeight: 950, textTransform: "uppercase" }}>{label}</div>
                  <div style={{ marginTop: 3, color: "#ffd76a", fontSize: 18, fontWeight: 1000 }}>{value}</div>
                </div>
              ))}
            </div>
            <div
              style={{
                borderRadius: D.radius,
                border: D.border,
                background: D.bg,
                overflow: "auto",
                maxHeight: "70vh",
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: gridCols }}>
                {headerCell("STAT")}
                {cols.map((p) =>
                  headerCell(
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {p.name} {p.isBot ? <span style={{ opacity: 0.7 }}>(BOT)</span> : null}
                      </div>
                      <div style={{ fontSize: 11, opacity: 0.75, fontWeight: 900 }}>Rang #{rankOf.get(p.i) ?? "—"}</div>
                    </div>
                  )
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: gridCols }}>
                {rowLabelCell("Score final")}
                {cols.map((p) => cell(p.score, p.i === winnerI))}

                {rowLabelCell("Capital de départ")}
                {cols.map((p) => cell(p.stats?.startingCapital ?? 0, p.i === winnerI))}

                {rowLabelCell("Pic de capital")}
                {cols.map((p) => cell(p.stats?.peakCapital ?? 0, p.i === winnerI))}

                {rowLabelCell("Capital minimum")}
                {cols.map((p) => cell(p.stats?.lowestCapital ?? 0, p.i === winnerI))}

                {rowLabelCell("Variation nette")}
                {cols.map((p) => cell(`${Number(p.stats?.netCapitalChange ?? 0) >= 0 ? "+" : ""}${p.stats?.netCapitalChange ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Capital conservé")}
                {cols.map((p) => cell(`${p.stats?.capitalRetentionRate ?? 0}%`, p.i === winnerI))}

                {rowLabelCell("Dernier contrat (tie-break)")}
                {cols.map((p) => cell(p.last, p.i === winnerI))}

                {rowLabelCell("Contrats joués")}
                {cols.map((p) => cell(p.stats?.contractsPlayed ?? rounds, p.i === winnerI))}

                {rowLabelCell("Contrats réussis")}
                {cols.map((p) => cell(p.stats?.successfulContracts ?? 0, p.i === winnerI))}

                {rowLabelCell("Taux de réussite")}
                {cols.map((p) => cell(`${p.stats?.successRate ?? 0}%`, p.i === winnerI))}

                {rowLabelCell("Points gagnés")}
                {cols.map((p) => cell(p.stats?.pointsWon ?? 0, p.i === winnerI))}

                {rowLabelCell("Capital perdu")}
                {cols.map((p) => cell(p.stats?.capitalLost ?? 0, p.i === winnerI))}

                {rowLabelCell("Pénalités")}
                {cols.map((p) => cell(`${p.stats?.penaltyEvents ?? 0} • moy. ${p.stats?.avgPenalty ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Série réussites max")}
                {cols.map((p) => cell(p.stats?.successStreakMax ?? 0, p.i === winnerI))}

                {rowLabelCell("Série échecs max")}
                {cols.map((p) => cell(p.stats?.failStreakMax ?? 0, p.i === winnerI))}

                {rowLabelCell("Volées / fléchettes")}
                {cols.map((p) => cell(`${p.stats?.visits ?? 0} / ${p.stats?.dartsThrown ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Moyenne / volée")}
                {cols.map((p) => cell(p.stats?.averageVisit ?? 0, p.i === winnerI))}

                {rowLabelCell("Moyenne / 3 flèches")}
                {cols.map((p) => cell(p.stats?.avg3 ?? 0, p.i === winnerI))}

                {rowLabelCell("Meilleure volée")}
                {cols.map((p) => cell(p.stats?.bestVisit ?? 0, p.i === winnerI))}

                {rowLabelCell("Meilleur gain")}
                {cols.map((p) => cell(`+${p.stats?.bestGain ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Plus grosse perte")}
                {cols.map((p) => cell(`-${p.stats?.biggestLoss ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Précision impacts")}
                {cols.map((p) => cell(Number(p.stats?.knownDarts || 0) > 0 ? `${p.stats?.hitRate ?? 0}%` : "—", p.i === winnerI))}

                {rowLabelCell("Fléchettes sans détail S/D/T")}
                {cols.map((p) => cell(p.stats?.unmeasuredDarts ?? 0, p.i === winnerI))}

                {rowLabelCell("S / D / T")}
                {cols.map((p) => cell(`${p.stats?.singles ?? 0} / ${p.stats?.doubles ?? 0} / ${p.stats?.triples ?? 0}`, p.i === winnerI))}

                {rowLabelCell("Bull / DBull / Miss")}
                {cols.map((p) => cell(`${p.stats?.bulls ?? 0} / ${p.stats?.dbulls ?? 0} / ${p.stats?.misses ?? 0}`, p.i === winnerI))}

                {rowLabelCell("60+ / 100+ / 140+ / 180")}
                {cols.map((p) => cell(`${p.stats?.visits60Plus ?? 0} / ${p.stats?.visits100Plus ?? 0} / ${p.stats?.visits140Plus ?? 0} / ${p.stats?.visits180 ?? 0}`, p.i === winnerI))}

                {rowLabelCell("57 exact")}
                {cols.map((p) => cell(p.stats?.exact57 ?? 0, p.i === winnerI))}

                {rowLabelCell("Secteur le + touché")}
                {cols.map((p) => cell(p.stats?.topSector ? `${p.stats.topSector} (${p.stats?.topSectorHits ?? 0})` : "—", p.i === winnerI))}

                {rowLabelCell("Mode")}
                {cols.map((p) => cell(cfg?.mode ?? "official", p.i === winnerI))}

                {rowLabelCell("Victoire")}
                {cols.map((p) =>
                  cell(cfg?.victoryMode === "first_to_target" ? `Score cible ${cfg?.targetScore ?? "?"}` : "Après contrats", p.i === winnerI)
                )}

                {rowLabelCell("/2 si échec")}
                {cols.map((p) => cell(cfg?.failDivideBy2 === false ? "OFF" : "ON", p.i === winnerI))}
              </div>
            </div>

            {teamStats.length ? (
              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                {teamStats.map((team: any) => (
                  <div key={team.id} style={{ padding: 11, borderRadius: 14, background: `${team.color || "#ffd76a"}12`, border: `1px solid ${team.color || "#ffd76a"}55` }}>
                    <div style={{ fontSize: 11, opacity: .72, fontWeight: 900 }}>ÉQUIPE</div>
                    <div style={{ marginTop: 3, fontWeight: 1000 }}>{team.name}</div>
                    <div style={{ marginTop: 6, color: team.color || "#ffd76a", fontSize: 22, fontWeight: 1000 }}>{team.score}</div>
                  </div>
                ))}
              </div>
            ) : null}

            <div style={{ marginTop: 12, padding: 10, borderRadius: 14, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}>
              <div style={{ fontSize: 11, fontWeight: 1000, opacity: .72 }}>DERNIÈRES VOLÉES</div>
              <div style={{ marginTop: 7, display: "grid", gap: 5 }}>
                {visits.slice(-8).reverse().map((visit) => (
                  <div key={visit.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, fontSize: 11.5 }}>
                    <span><b>{visit.playerName}</b> • {contractLabel(visit.contractId as any)} • {visit.darts.map(capitalDartLabel as any).join(" · ")}</span>
                    <b style={{ color: visit.success ? "#72f0a8" : "#ff8aa6" }}>{visit.success ? `+${Number(visit.visitScore || 0) + Number(visit.bonusPoints || 0)}` : `/${cfg?.failDivideBy2 === false ? "—" : "2"}`}</b>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75, lineHeight: 1.35 }}>
              Astuce: clique en dehors du panneau pour fermer.
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="page">
      <PageHeader
        title="CAPITAL"
        tickerSrc={tickerCapital}
        left={<BackDot onClick={goBack} />}
        right={<InfoDot title="Règles CAPITAL" content={`${INFO_TEXT}\n\nVariante : ${cfg.mode === "custom" ? (cfg.savedVariantName || CAPITAL_CUSTOM_VARIANT_LABEL) : CAPITAL_GRID_PRESETS[cfg.gridVariant || "clubs15"]?.label || "OFFICIEL"}\n\nContrat actuel : ${CAPITAL_CONTRACT_META[currentContract]?.rule || ""}`} />}
      />

      <div style={{ padding: "10px 8px 8px", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
        <section
          style={{
            marginBottom: 5,
            padding: 0,
            overflow: "hidden",
            borderRadius: 19,
            border: "1px solid rgba(47,216,255,.55)",
            background: "linear-gradient(180deg, rgba(7,17,24,.94), rgba(3,8,12,.96))",
            boxShadow: "0 0 22px rgba(47,216,255,.09), 0 14px 34px rgba(0,0,0,.34)",
          }}
        >
          <div style={{ position: "relative", minHeight: 112, display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(124px,138px)", gap: 4, alignItems: "stretch", padding: "7px 9px" }}>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(0,0,0,.38), rgba(0,0,0,.16) 36%, rgba(0,0,0,.10) 62%, rgba(0,0,0,.30))" }} />

            <div style={{ position: "absolute", left: -20, top: -5, bottom: -5, width: "27%", minWidth: 86, overflow: "hidden", opacity: .34, pointerEvents: "none" }}>
              <div style={{ position: "absolute", left: -14, top: 11, transform: "scale(1.28)", transformOrigin: "left top", filter: "saturate(.98) brightness(.96) drop-shadow(0 0 8px rgba(53,216,255,.16))" }}>
                {activeProfile ? <ProfileAvatar profile={activeProfile} size={84} showStars={false} /> : null}
              </div>
            </div>

            {cfg?.participantMode === "teams" && (activeTeam?.logoDataUrl || activeTeam?.logoUrl || activeTeam?.logo) ? (
              <div style={{ position: "absolute", right: "calc(124px + 11px)", top: -5, bottom: -5, width: "24%", minWidth: 82, overflow: "hidden", opacity: .16, pointerEvents: "none" }}>
                <div style={{ position: "absolute", right: -16, top: 13, transform: "scale(1.24)", transformOrigin: "right top", filter: "saturate(.92)" }}>
                  <img src={activeTeam.logoDataUrl || activeTeam.logoUrl || activeTeam.logo} alt="" style={{ width: 82, height: 82, borderRadius: "50%", objectFit: "cover", display: "block" }} />
                </div>
              </div>
            ) : null}

            <div style={{ gridColumn: "1 / 2", position: "relative", zIndex: 2, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "2px 9px 2px 5px" }}>
              <div style={{ color: activeTeam?.color || capitalPlayerColor(playerIdx), fontSize: 13.2, fontWeight: 1000, letterSpacing: .75, lineHeight: 1.02, maxWidth: "100%", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{isFinished ? "—" : activeName}</div>
              <div style={{ marginTop: 4, color: "#f5f7fb", fontSize: 51, fontWeight: 1000, lineHeight: .95, letterSpacing: -1.8, textShadow: "0 4px 18px rgba(0,0,0,.52)" }}>{isFinished ? "—" : `${scores[playerIdx] ?? 0}K`}</div>
              <div style={{ marginTop: 4, color: "rgba(255,255,255,.48)", fontSize: 8.2, fontWeight: 950, letterSpacing: .42, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>#{Math.max(1, scoreRankByIndex.get(playerIdx) || playerIdx + 1)}/{playerCount}{activeTeam ? ` • ${activeTeam.name}` : ""}</div>
            </div>

            <button type="button" onClick={() => setContractRouteOpen(true)} title="Voir tous les contrats dans l’ordre" aria-label="Afficher la liste des contrats de la partie" style={{ gridColumn: "2 / 3", position: "relative", zIndex: 2, display: "flex", alignItems: "stretch", justifyContent: "center", minWidth: 0, overflow: "hidden", borderRadius: 17, border: "1px solid rgba(255,207,87,.28)", background: "#050913", isolation: "isolate", cursor: "pointer", color: "inherit", padding: 0, boxShadow: "inset 0 0 10px #ffd05f15" }}>
              <div style={{ position: "absolute", inset: 0, borderRadius: 17, backgroundImage: `linear-gradient(180deg, rgba(4,8,16,.26), rgba(4,8,16,.60)), url(${targetBg})`, backgroundPosition: "center", backgroundSize: "cover", backgroundRepeat: "no-repeat" }} />
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 38, background: "linear-gradient(90deg, rgba(4,8,16,.98), rgba(4,8,16,.76) 44%, rgba(4,8,16,0))", pointerEvents: "none" }} />
              <div style={{ position: "absolute", left: 0, top: 9, bottom: 9, width: 1, background: "linear-gradient(180deg, rgba(255,255,255,.02), rgba(255,207,87,.72), rgba(255,255,255,.02))", boxShadow: "0 0 12px rgba(255,207,87,.24)", pointerEvents: "none" }} />
              <div style={{ position: "relative", width: "100%", padding: "5px 4px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
                <div style={{ color: "rgba(255,255,255,.62)", fontSize: 8.2, fontWeight: 950, letterSpacing: .75 }}>CONTRAT</div>
                {!isFinished && String(contractLabel(currentContract)).trim().toLowerCase() !== String(capitalContractTarget(currentContract, cfg?.exactTarget)).trim().toLowerCase() ? (
                  <div style={{ marginTop: 1, color: "rgba(255,255,255,.76)", fontSize: 9.6, lineHeight: 1, fontWeight: 900, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{contractLabel(currentContract)}</div>
                ) : null}
                <div style={{ marginTop: 1, color: "#ffcf57", fontSize: capitalContractTarget(currentContract, cfg?.exactTarget).length > 4 ? 22 : 46, lineHeight: .92, fontWeight: 1000, letterSpacing: capitalContractTarget(currentContract, cfg?.exactTarget).length > 4 ? -.4 : -1.2, textShadow: "0 0 18px rgba(255,207,87,.38)" }}>{isFinished ? "—" : capitalContractTarget(currentContract, cfg?.exactTarget)}</div>
                <div style={{ marginTop: 3, color: "#35d8ff", fontSize: 8.4, fontWeight: 1000 }}>ROUND {Math.min(roundIdx + 1, rounds)}/{rounds}</div>
                {timeLeft > 0 && !isFinished ? <div style={{ marginTop: 1, color: "#fff", fontSize: 8.2, fontWeight: 950 }}>⏱ {timeLeft}s</div> : null}
                <div style={{ position: "absolute", bottom: 3, right: 5, color: "#ffdc6e", fontSize: 9, lineHeight: 1, opacity: .8 }} aria-hidden="true">▤</div>
              </div>
            </button>
          </div>
        </section>

        {teamScores.length ? (
          <div className="dc-scroll-thin" style={{ marginTop: 4, display: "flex", gap: 5, overflowX: "auto", paddingBottom: 1 }}>
            {teamScores.map((team: any) => {
              const active = !isFinished && team.players.includes(String(participants[playerIdx]?.id));
              const winner = isFinished && String(winnerTeam?.id) === String(team.id);
              return <div key={team.id} style={{ flex: "1 0 110px", minHeight: 32, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 7, padding: "4px 7px", borderRadius: 11, background: `${team.color}0d`, border: `1px solid ${active || winner ? team.color : `${team.color}44`}` }}>
                <div style={{ minWidth: 0, fontSize: 8.8, opacity: .78, fontWeight: 950, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{winner ? "🏆 " : ""}{team.name}</div>
                <div style={{ color: team.color, fontSize: 14, fontWeight: 1000 }}>{team.score}</div>
              </div>;
            })}
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setLiveRankingOpen(true)}
          title="Afficher le classement live"
          aria-label="Ouvrir le classement CAPITAL en direct"
          style={{
            width: "100%",
            height: "clamp(38px, 5.5vw, 44px)",
            marginTop: 5,
            padding: 0,
            position: "relative",
            display: "block",
            overflow: "hidden",
            borderRadius: 13,
            border: "1px solid rgba(255,194,68,.72)",
            background: "#2a1205",
            cursor: "pointer",
            boxShadow: "inset 0 0 13px rgba(255,191,60,.22), 0 0 10px rgba(255,125,23,.12)",
          }}
        >
          <img
            src="/images/capital/classements_capital_v155.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", pointerEvents: "none" }}
          />
          <span aria-hidden="true" style={{ position: "absolute", zIndex: 1, right: 8, top: "50%", transform: "translateY(-50%)", width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", border: "1px solid rgba(255,209,99,.75)", background: "rgba(15,9,4,.82)", color: "#ffe08a", fontSize: 16, fontWeight: 1000 }}>›</span>
        </button>

        <div
          className={scores.length > 2 ? "dc-scroll-thin" : undefined}
          style={scores.length > 2
            ? { marginTop: 5, display: "flex", gap: 7, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 2 }
            : { marginTop: 5, display: "grid", gridTemplateColumns: scores.length === 1 ? "1fr" : "1fr 1fr", gap: 7 }}
        >
          {scores.map((s, i) => {
            const active = !isFinished && i === playerIdx;
            const leader = isFinished ? winningPlayerIds.includes(String(participants[i]?.id)) : false;
            const rank = scoreRankByIndex.get(i) || i + 1;
            const playerColor = capitalPlayerColor(i);
            const rankColor = capitalRankColor(rank, playerColor);
            const scoreDecoration = scoreCardBackgrounds[i] || CAPITAL_SCORE_BACKGROUNDS[i % CAPITAL_SCORE_BACKGROUNDS.length];
            const playerName = participants[i]?.nickname || participants[i]?.name || `${t("generic.player", "Joueur")} ${i + 1}`;
            return (
              <div
                key={i}
                style={{
                  position: "relative",
                  overflow: "hidden",
                  flex: scores.length > 2 ? "0 0 min(46vw, 205px)" : undefined,
                  minWidth: scores.length > 2 ? 160 : 0,
                  minHeight: 108,
                  scrollSnapAlign: scores.length > 2 ? "start" : undefined,
                  borderRadius: 17,
                  padding: "6px 7px 6px",
                  border: `1px solid ${active || leader ? playerColor : `${playerColor}66`}`,
                  background: `linear-gradient(150deg, ${playerColor}18, rgba(2,7,11,.74) 56%, rgba(0,0,0,.88))`,
                  boxShadow: active ? `0 0 19px ${playerColor}20, inset 0 0 22px ${playerColor}0d` : "none",
                  isolation: "isolate",
                }}
              >
                <img
                  src={scoreDecoration}
                  alt=""
                  aria-hidden
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "center center",
                    opacity: active ? .22 : .17,
                    filter: `saturate(${active ? 1 : .72}) contrast(1.06)`,
                    transform: "scale(1.02)",
                    pointerEvents: "none",
                    zIndex: 0,
                  }}
                />
                <div style={{ position: "absolute", inset: 0, zIndex: 0, background: `linear-gradient(180deg, rgba(1,5,9,.18), rgba(1,5,9,.45) 58%, ${playerColor}12)` }} />

                <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 0 }}>
                  <span style={{ flex: "0 0 auto", width: 21, height: 21, borderRadius: "50%", display: "grid", placeItems: "center", background: `${rankColor}20`, border: `1.5px solid ${rankColor}`, color: rankColor, boxShadow: `0 0 9px ${rankColor}22`, fontSize: 9.5, fontWeight: 1000 }}>{rank}</span>
                  <div style={{ minWidth: 0, maxWidth: "calc(100% - 32px)", color: active ? playerColor : "rgba(255,255,255,.95)", fontSize: 10.5, lineHeight: 1, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{playerName}{leader ? " 🏆" : ""}</div>
                </div>

                <div style={{ position: "relative", zIndex: 1, marginTop: 2, display: "flex", justifyContent: "center", filter: "drop-shadow(0 4px 12px rgba(0,0,0,.55))" }}>
                  <ProfileAvatar profile={participants[i]} size={48} showStars={false} />
                </div>

                <div style={{ position: "relative", zIndex: 1, marginTop: 1, textAlign: "center", color: playerColor, fontSize: 22, lineHeight: 1, fontWeight: 1000, letterSpacing: -.8, textShadow: `0 0 12px ${playerColor}2e, 0 2px 8px rgba(0,0,0,.72)` }}>{s}K</div>
              </div>
            );
          })}
        </div>

        {!isFinished ? (
          <button type="button" onClick={() => { setLiveStatsPlayerIdx(playerIdx); setLiveStatsInitialTab("tableau"); setLiveStatsOpen(true); }}
            title="Tableau des capitaux après chaque contrat" aria-label="TABLEAU · CONTRATS / JOUEURS"
            style={{ width: "100%", height: "clamp(54px, 7vw, 72px)", marginTop: 6, padding: 0, borderRadius: 13, border: "1px solid rgba(255,178,51,.66)", background: "#230b02", display: "block", overflow: "hidden", cursor: "pointer", boxShadow: "inset 0 0 14px #ffb53336, 0 0 8px #ff9d2117" }}>
            <picture style={{ display: "block", width: "100%", height: "100%", overflow: "hidden" }}>
              <source media="(max-width: 600px)" srcSet="/images/capital/contrat_tableau_signature_mobile_v154.webp"/>
              <img src="/images/capital/contrat_tableau_signature_v154.webp" alt="" aria-hidden="true" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", pointerEvents: "none" }}/>
            </picture>
          </button>
        ) : null}

        {!isFinished ? (
          <button
            type="button"
            onClick={() => { setLiveStatsInitialTab("resume"); setLiveStatsPlayerIdx(playerIdx); setLiveStatsOpen(true); }}
            title="Ouvrir les statistiques détaillées"
            style={{
              width: "100%",
              marginTop: 5,
              padding: 0,
              color: "inherit",
              display: "grid",
              gridTemplateColumns: "repeat(5,minmax(0,1fr))",
              borderRadius: 16,
              border: "1px solid rgba(53,216,255,.18)",
              background: "rgba(255,255,255,.028)",
              overflow: "hidden",
              cursor: "pointer",
              boxShadow: "0 0 0 rgba(53,216,255,0)",
            }}
          >
            {[
              ["DÉPART", activeStats?.startingCapital ?? 0, "#ffcf57"],
              ["ACTUEL", scores[playerIdx] ?? 0, "#35d8ff"],
              ["BEST", activeStats?.bestVisit ?? 0, "#ffcf57"],
              ["RÉUSSITE", `${activeStats?.successRate ?? 0}%`, "#71e7a6"],
              ["PÉNAL.", activeStats?.penaltyEvents ?? 0, "#ff7b8d"],
            ].map(([label, value, color], index) => (
              <div key={String(label)} style={{ minWidth: 0, padding: "5px 3px 6px", textAlign: "center", borderLeft: index ? "1px solid rgba(255,255,255,.07)" : "none" }}>
                <div style={{ color: "rgba(255,255,255,.46)", fontSize: 7.2, lineHeight: 1, fontWeight: 950, letterSpacing: .35, whiteSpace: "nowrap" }}>{label}</div>
                <div style={{ marginTop: 4, color: String(color), fontSize: 12.5, lineHeight: 1, fontWeight: 1000 }}>{value}</div>
              </div>
            ))}
          </button>
        ) : null}

        {isFinished ? (
          <div style={{ marginTop: 14, opacity: 0.9 }}>
            <div style={{ fontSize: 14, fontWeight: 900 }}>Fin de partie — vainqueur : {winnerTeam?.name || participants[winnerI]?.name || `Joueur ${winnerI + 1}`}</div>
            <div style={{ marginTop: 10, display: "flex", gap: 10 }}>
              <button
                onClick={() => setEndModalOpen(true)}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.08)",
                  fontWeight: 1000,
                }}
              >
                Résumé
              </button>
              <button
                onClick={goBack}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.10)",
                  fontWeight: 1000,
                }}
              >
                Rejouer / config
              </button>
              <button
                disabled={!finishedRecord}
                onClick={() => finishedRecord && (props?.go || props?.setTab)?.("darts_mode_summary", { record: finishedRecord })}
                style={{ padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(255,215,106,.35)", background: "rgba(255,215,106,.10)", fontWeight: 1000, opacity: finishedRecord ? 1 : .5 }}
              >
                Stats détaillées
              </button>
            </div>
            <CapitalSaveIndicator />
            <div style={{ fontSize: 12, opacity: 0.75, marginTop: 6 }}>Appuie sur retour pour rejouer / reconfigurer.</div>
          </div>
        ) : (
          <div style={{ marginTop: 5 }}>
            <div style={{ display: ["outer_single", "poubelle", "bad_hand"].includes(currentContract) ? "block" : "none", marginBottom: ["outer_single", "poubelle", "bad_hand"].includes(currentContract) ? 7 : 0 }}>
              {currentContract === "outer_single" ? (
                <button type="button" onClick={() => setOuterSingleArmed((v) => !v)}
                  style={{ marginTop: 8, borderRadius: 11, border: `1px solid ${outerSingleArmed ? "#35d8ff" : "rgba(255,255,255,.18)"}`, background: outerSingleArmed ? "rgba(53,216,255,.18)" : "rgba(255,255,255,.04)", color: "#fff", fontSize: 11, fontWeight: 1000, padding: "9px 12px" }}>
                  {outerSingleArmed ? "✓ S EXT ARMÉ · prochain impact uniquement" : "S EXT · activer avant CHAQUE simple extérieur"}
                </button>
              ) : null}
              {currentContract === "poubelle" ? (
                <button type="button" disabled={currentThrow.length >= 3} onClick={() => pushDart({ v: 0, mult: 1, zone: "outside" })}
                  style={{ marginTop: 8, padding: "10px 14px", borderRadius: 11, background: "rgba(255,207,87,.14)", border: "1px solid #ffcf57", color: "#fff", fontSize: 11, fontWeight: 1000, opacity: currentThrow.length >= 3 ? .5 : 1 }}>
                  + HORS CIBLE · fléchette plantée (≠ MISS)
                </button>
              ) : null}
              {currentContract === "bad_hand" ? (
                <label style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 8, fontSize: 11, fontWeight: 850, color: "#fff" }}>
                  <input type="checkbox" checked={manualValidated} onChange={(event) => setManualValidated(event.target.checked)} />
                  Je confirme : les 3 fléchettes ont été lancées de la mauvaise main
                </label>
              ) : null}
              {currentThrow.length > 0 ? <div role="status" aria-live="polite" style={{ fontSize: 10, marginTop: 7, padding: "8px 10px", background: "rgba(10,19,29,.8)", borderRadius: 9, border: "1px solid rgba(255,255,255,.12)" }}>
                <div style={{ color: "#e3eaf5" }}>{currentThrow.map(capitalDartLabel).join(" · ")}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 5, fontWeight: 900 }}>
                  <span style={{ color: "#a7b6c8" }}>BRUT : {currentEvaluation?.rawVisitScore ?? 0}</span>
                  <span style={{ color: successNow ? "#4dff89" : "#ffad45" }}>CONTRAT : {currentEvaluation?.visitScore ?? 0}</span>
                  <span style={{ color: successNow ? "#4dff89" : "#ffad45" }}>{successNow ? "✓ VALIDÉ" : "• NON VALIDÉ"}</span>
                </div>
                {successNow && (currentEvaluation?.rawVisitScore ?? 0) > (currentEvaluation?.visitScore ?? 0) ? <div style={{ marginTop: 4, color: "#ffce77" }}>{(currentEvaluation?.rawVisitScore ?? 0) - (currentEvaluation?.visitScore ?? 0)} points hors contrat ignorés</div> : null}
              </div> : null}
            </div>
            <div>
              <ScoreInputHub
                preferredMethod={cfg?.inputMethod || "keypad"}
                allowVisitScore
                onSubmitVisitScore={requestVisitScore}
                hideQuickVisitHint
                currentThrow={currentThrow as any}
                multiplier={multiplier as any}
                onSimple={() => setMultiplier(1)}
                onDouble={() => setMultiplier(2)}
                onTriple={() => setMultiplier(3)}
                onBackspace={() => setCurrentThrow((prev) => prev.slice(0, -1))}
                onCancel={cancelTurn}
                onNumber={(n) => {
                  const v = Number(n);
                  if (!Number.isFinite(v)) return;
                  pushDart({ v, mult: v === 0 ? 1 : multiplier, ...(currentContract === "outer_single" && outerSingleArmed && multiplier === 1 && v > 0 && v <= 20 ? { zone: "outer-single" as const } : {}) });
                  setMultiplier(1);
                  setOuterSingleArmed(false);
                }}
                onBull={() => {
                  const mult = multiplier === 2 ? 2 : 1;
                  pushDart({ v: 25, mult });
                  setMultiplier(1);
                  setOuterSingleArmed(false);
                }}
                onValidate={validateTurn as any}
                onDirectDart={(d: any) => {
                  const v = Number(d?.v ?? 0), mult = Number(d?.mult ?? 1) as any;
                  pushDart({ v, mult, ...(d?.zone ? { zone: d.zone } : currentContract === "outer_single" && outerSingleArmed && mult === 1 && v > 0 && v <= 20 ? { zone: "outer-single" as const } : {}) });
                  setMultiplier(1);
                  setOuterSingleArmed(false);
                }}
                onMiss={() => {
                  pushDart({ v: 0, mult: 1, zone: "miss" });
                  setMultiplier(1);
                  setOuterSingleArmed(false);
                }}
              />
            </div>

          </div>
        )}
      </div>

      {pendingVisitScore ? <div role="presentation" style={{ position: "fixed", inset: 0, zIndex: 15000, display: "grid", placeItems: "center", background: "rgba(1,6,12,.87)", backdropFilter: "blur(7px)", padding: 12 }}>
        <section role="dialog" aria-modal="true" aria-label="Contrôle du score de volée CAPITAL" style={{ width: "min(460px,96vw)", maxHeight: "92dvh", overflowY: "auto", padding: 17, border: "1px solid rgba(255,207,87,.63)", borderRadius: 19, background: "linear-gradient(155deg,#142433,#080f18)", color: "#fff", boxShadow: "0 18px 60px #000a" }}>
          <div style={{ fontSize: 11, color: "#ffcf57", fontWeight: 1000, letterSpacing: 1 }}>CAPITAL · SCORE VOLÉE · {contractLabel(currentContract)}</div>
          <div style={{ fontSize: 32, fontWeight: 1000, textAlign: "center", margin: "9px 0" }}>{pendingVisitScore.score} <span style={{ fontSize: 12, opacity: .6 }}>points bruts</span></div>
          <div style={{ fontSize: 11, opacity: .8, marginBottom: 8 }}>Nombre réel de fléchettes lancées</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 9, marginBottom: 13 }}>
            {([1,2,3] as const).map(count => <button key={count} type="button" onClick={() => setPendingVisitScore(previous => previous && ({ ...previous, dartsUsed: count }))} aria-pressed={pendingVisitScore.dartsUsed === count} style={{ padding: 12, borderRadius: 12, fontWeight: 1000, border: pendingVisitScore.dartsUsed === count ? "1px solid #35d8ff" : "1px solid #ffffff3b", background: pendingVisitScore.dartsUsed === count ? "rgba(53,216,255,.21)" : "rgba(255,255,255,.04)", color: "#fff" }}>{count}</button>)}
          </div>
          {pendingRequiresDetail ? <>
            <div style={{ fontSize: 12, fontWeight: 950, color: "#ffdc85", marginBottom: 6 }}>DÉTAIL DES IMPACTS OBLIGATOIRE</div>
            <p style={{ fontSize: 11, opacity: .82, margin: "0 0 9px" }}>Le total seul ne prouve pas le contrat. Indique chaque impact réel pour calculer les points admissibles (S/D/T, Bull, MISS ou hors cible).</p>
            <div style={{ display: "grid", gap: 8 }}>
              {Array.from({ length: pendingVisitScore.dartsUsed }, (_, index) => <label key={index} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, fontWeight: 850 }}>
                <span style={{ width: 64, flexShrink: 0 }}>Flèche {index + 1}</span>
                <select aria-label={`Impact réel flèche ${index + 1}`} value={pendingVisitScore.dartChoices[index] || ""}
                  onChange={event => setPendingVisitScore(previous => previous ? ({ ...previous, dartChoices: previous.dartChoices.map((value,i) => i === index ? event.target.value : value) }) : null)}
                  style={{ width: "100%", minWidth: 0, padding: "10px 7px", border: "1px solid #677482", borderRadius: 9, background: "#121e2d", color: "white", fontSize: 12 }}>
                  {CAPITAL_GUIDED_DART_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>)}
            </div>
            {currentContract === "bad_hand" ? <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 11 }}><input type="checkbox" checked={manualValidated} onChange={event => setManualValidated(event.target.checked)} />Je confirme les lancers de la main opposée</label> : null}
            <div aria-live="polite" style={{ marginTop: 11, padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,.15)", background: "rgba(0,0,0,.28)", fontSize: 11 }}>
              {pendingDetailsComplete ? <>
                <div>Somme des impacts : <b style={{ color: pendingDetailTotal === pendingVisitScore.score ? "#4dff89" : "#ffad45" }}>{pendingDetailTotal} / {pendingVisitScore.score}</b>{pendingDetailTotal !== pendingVisitScore.score ? " · total incohérent" : " · total vérifié"}</div>
                {pendingDetailTotal === pendingVisitScore.score && pendingEvaluation ? <div style={{ marginTop: 5, fontWeight: 1000, color: pendingEvaluation.success ? "#4dff89" : "#ffad45" }}>
                  {pendingEvaluation.success ? `✓ CONTRAT RÉUSSI · +${pendingEvaluation.visitScore} points valides` : "✕ CONTRAT RATÉ · pénalité du Capital"}
                  {pendingEvaluation.success && pendingEvaluation.rawVisitScore !== pendingEvaluation.visitScore ? <span style={{ fontWeight: 650, color: "#c9d6e2" }}> · {pendingEvaluation.rawVisitScore - pendingEvaluation.visitScore} points hors contrat ignorés</span> : null}
                </div> : null}
              </> : <span style={{ color: "#ffdc85" }}>Complète chaque impact pour valider automatiquement le contrat.</span>}
            </div>
          </> : <div style={{ fontSize: 12, opacity: .84 }}>
            {currentContract === "capital" ? "Capital initial : le total brut constitue le capital de départ." : "Contrat à score exact : la réussite est déterminée automatiquement par le total."}
          </div>}
          {!capitalTotalPossible(pendingVisitScore.score, pendingVisitScore.dartsUsed) ? <div role="alert" style={{ marginTop: 10, color: "#ffad45", fontSize: 11 }}>Score impossible avec {pendingVisitScore.dartsUsed} fléchette(s) sur une cible standard.</div> : null}
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button type="button" onClick={() => setPendingVisitScore(null)} style={{ padding: 12, borderRadius: 12, border: "1px solid #ffffff3b", background: "rgba(255,255,255,.06)", color: "white", fontWeight: 950 }}>ANNULER</button>
            <button type="button"
              disabled={!capitalTotalPossible(pendingVisitScore.score, pendingVisitScore.dartsUsed) || (pendingRequiresDetail && (!pendingDetailsComplete || pendingDetailTotal !== pendingVisitScore.score))}
              onClick={() => { const entry = pendingVisitScore; if (pendingRequiresDetail) { if (!pendingDetailsComplete || pendingDetailTotal !== entry.score) return; validateTurn(true, pendingDetailedDarts, undefined, "visit_detailed"); } else { validateTurn(true, undefined, entry); } setPendingVisitScore(null); }}
              style={{ padding: 12, borderRadius: 12, border: "1px solid #ffd05f", background: "#ffbe2f", color: "#1c1305", fontWeight: 1000, opacity: !capitalTotalPossible(pendingVisitScore.score, pendingVisitScore.dartsUsed) || (pendingRequiresDetail && (!pendingDetailsComplete || pendingDetailTotal !== pendingVisitScore.score)) ? .45 : 1 }}>VALIDER</button>
          </div>
        </section>
      </div> : null}
      <CapitalContractRouteModal
        open={contractRouteOpen}
        onClose={() => setContractRouteOpen(false)}
        contracts={contracts}
        currentIndex={roundIdx}
        visits={visits}
        variantName={cfg.mode === "custom" ? (cfg.savedVariantName || CAPITAL_CUSTOM_VARIANT_LABEL) : (CAPITAL_GRID_PRESETS[cfg.gridVariant || "clubs15"]?.label || "OFFICIEL")}
      />
      <CapitalLiveRankingModal
        open={liveRankingOpen}
        onClose={() => setLiveRankingOpen(false)}
        participants={participants}
        scores={scores}
        activeIndex={playerIdx}
      />
      <CapitalLiveStatsModal
        open={liveStatsOpen}
        onClose={() => setLiveStatsOpen(false)}
        participants={participants}
        playerStats={rawPlayerStats}
        visits={visits}
        contracts={contracts}
        scores={scores}
        initialTab={liveStatsInitialTab}
        selectedIndex={liveStatsPlayerIdx}
        onSelectPlayer={setLiveStatsPlayerIdx}
      />
      <EndModal />
    </div>
  );
}
