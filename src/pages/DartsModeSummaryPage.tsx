import * as React from "react";
import { uniqueHistoryParticipants, historyCanonicalKey } from "../lib/historyIdentityDedupe";
import { dartsFamilyHistoryKey } from "../lib/historyDartsVariants";
import AttrapeMoiMatchStatsView from "../components/AttrapeMoiMatchStatsView";
import ShoveStatsDashboard from "../components/ShoveStatsDashboard";
import DartsPokerBadge from "../components/darts-poker/DartsPokerBadge";
import DartsPokerCard from "../components/darts-poker/DartsPokerCard";
import type { DartsPokerBadgeId } from "../components/darts-poker/DartsPokerBadge";
import { DARTS_WAVE_61 } from "../games/dartsWave61";
import { getWave61Preset } from "../games/dartsWave61Families";
import { deriveDartsPokerMatchStory, deriveDartsPokerPlayerMetrics, deriveDartsPokerSectorHeatmap, pokerRound1, resolveDartsPokerRounds, resolveDartsPokerStateStats, resolveDartsPokerVisits } from "../lib/dartsPokerAnalytics";

type Props = {
  store?: any;
  go: (tab: any, params?: any) => void;
  params?: any;
};

type ModeKind =
  | "battle_royale"
  | "warfare"
  | "five_lives"
  | "scram"
  | "bobs_27"
  | "halve_it"
  | "shooter"
  | "darts_racer"
  | "attrape_moi"
  | "prisoner"
  | "capital"
  | "batard"
  | "territories"
  | "darts_firefighter"
  | "darts_poker"
  | "super_bull"
  | "pendu"
  | "menteur"
  | "crados"
  | "fifty_one_by_five"
  | "looper"
  | "call_three"
  | "steeplechase"
  | "ptit_hun"
  | "castle"
  | "gotcha"
  | "hare_hounds"
  | "cricket_cut_throat"
  | "enculette_vache"
  | "wave61"
  | "unknown";

const MODE_META: Record<ModeKind, { title: string; accent: string; subtitle: string; primary: string; secondary: string; tertiary: string }> = {
  battle_royale: {
    title: "Battle Royale",
    accent: "#ff4d6d",
    subtitle: "Survie, éliminations et classement final.",
    primary: "Éliminations",
    secondary: "Vies restantes",
    tertiary: "Tours",
  },
  warfare: {
    title: "Warfare",
    accent: "#ffb000",
    subtitle: "Armées, soldats éliminés et friendly fire.",
    primary: "Kills",
    secondary: "Friendly fire",
    tertiary: "Flèches",
  },
  five_lives: {
    title: "Les 5 vies",
    accent: "#ff4fb8",
    subtitle: "Objectifs battus, vies perdues et dernier joueur debout.",
    primary: "Vies restantes",
    secondary: "Vies perdues",
    tertiary: "Tours",
  },
  scram: {
    title: "SCRAM",
    accent: "#65d4ff",
    subtitle: "Bloqueur, scoreur et points marqués.",
    primary: "Points",
    secondary: "Fermetures",
    tertiary: "Marks",
  },
  bobs_27: {
    title: "BOB’S 27",
    accent: "#e4c06b",
    subtitle: "Doubles D1 à D20 puis DBULL : précision, sanctions 0/3 et score final.",
    primary: "Score final",
    secondary: "Précision",
    tertiary: "Doubles",
  },
  halve_it: {
    title: "HALVE-IT",
    accent: "#ffd76a",
    subtitle: "Contrats successifs, points marqués et divisions par deux.",
    primary: "Score final",
    secondary: "Précision",
    tertiary: "HALVE",
  },
  shooter: {
    title: "SHOOTER",
    accent: "#42d6ff",
    subtitle: "Course de précision sur une séquence de cibles : progression, marks, score et pénalités.",
    primary: "Cibles",
    secondary: "Précision",
    tertiary: "Marks",
  },
  darts_racer: {
    title: "DARTS RACER",
    accent: "#42d6ff",
    subtitle: "Course arcade : distance, vitesse, boosts, attaques, boucliers, pièges et collisions.",
    primary: "Distance",
    secondary: "Précision",
    tertiary: "Best volée",
  },
  attrape_moi: {
    title: "ATTRAPE-MOI SI TU PEUX !",
    accent: "#ff5d9e",
    subtitle: "Poursuite Fuyard / Chasseur : captures, évasions, manches, sets et comparaison des deux rôles.",
    primary: "Sets",
    secondary: "Manches",
    tertiary: "Captures",
  },
  prisoner: {
    title: "PRISONER",
    accent: "#e4c06b",
    subtitle: "Course autour du cadran : progression, fléchettes prisonnières, captures et possession de fléchettes.",
    primary: "Progression",
    secondary: "Captures",
    tertiary: "Fléchettes",
  },
  capital: {
    title: "Capital",
    accent: "#ffd166",
    subtitle: "Capital conservé, points gagnés et manches survivies.",
    primary: "Capital",
    secondary: "Points",
    tertiary: "Tours",
  },
  batard: {
    title: "Bâtard",
    accent: "#c77dff",
    subtitle: "Cibles imposées, réussites et pénalités.",
    primary: "Réussites",
    secondary: "Pénalités",
    tertiary: "Flèches",
  },
  territories: {
    title: "Territories",
    accent: "#7bd88f",
    subtitle: "Territoires capturés, domination et steals.",
    primary: "Captures",
    secondary: "Steals",
    tertiary: "Tours",
  },
  darts_poker: {
    title: "DARTS POKER",
    accent: "#f6c256",
    subtitle: "Marché dynamique, construction de mains, choix tactiques et showdown.",
    primary: "Mains gagnées",
    secondary: "Meilleure main",
    tertiary: "Précision",
  },
  super_bull: {
    title: "SUPER BULL",
    accent: "#29deff",
    subtitle: "Précision centre : BULL25, BULL50, séries, volées parfaites et efficacité D1/D2/D3.",
    primary: "Score",
    secondary: "Précision centre",
    tertiary: "DBULL",
  },
  darts_firefighter: {
    title: "DARTS FIREFIGHTER",
    accent: "#ff6b27",
    subtitle: "Intervention coopérative : extinction, protections, propagation, zones critiques et soutien Canadair.",
    primary: "Feu réduit",
    secondary: "Extinctions",
    tertiary: "Score",
  },
  pendu: {
    title: "PENDU",
    accent: "#ffb33f",
    subtitle: "Défis, reproductions, erreurs et éliminations jusqu'au dernier joueur encore debout.",
    primary: "Défis réussis",
    secondary: "Erreurs",
    tertiary: "Éliminations",
  },
  menteur: {
    title: "MENTEUR",
    accent: "#ffbf37",
    subtitle: "Enchères, appels MENTEUR, contrats prouvés et vies perdues dans les duels de bluff.",
    primary: "Contrats prouvés",
    secondary: "MENTEUR !",
    tertiary: "Vies perdues",
  },
  crados: {
    title: "CRADOS",
    accent: "#b7f247",
    subtitle: "Contamination de la cible, secteurs possédés, crasse reçue et nettoyage au Bull.",
    primary: "Secteurs",
    secondary: "Crasse reçue",
    tertiary: "Crasse lavée",
  },
  fifty_one_by_five: {
    title: "51 BY 5",
    accent: "#ffd34d",
    subtitle: "Volées divisibles par 5, progression exacte vers l'objectif et gestion des busts.",
    primary: "Score",
    secondary: "Volées valides",
    tertiary: "Best brut",
  },
  looper: {
    title: "LOOPER",
    accent: "#8ff7ff",
    subtitle: "Survie sur cible imposée : boucles réussies, vies, boucliers et cibles posées.",
    primary: "Vies",
    secondary: "Boucles",
    tertiary: "Cibles posées",
  },
  call_three: {
    title: "CALL THREE",
    accent: "#ffb13b",
    subtitle: "Trois cibles appelées par volée, score aux multiplicateurs et Full Calls.",
    primary: "Points",
    secondary: "Touches",
    tertiary: "Full Calls",
  },
  steeplechase: {
    title: "STEEPLECHASE",
    accent: "#7dffbd",
    subtitle: "Course autour de la cible : étapes franchies, haies en Triple et arrivée au Bull.",
    primary: "Étapes",
    secondary: "Haies",
    tertiary: "Précision",
  },
  ptit_hun: {
    title: "P’TIT 1",
    accent: "#f2c84b",
    subtitle: "Anti-score de précision : petits simples, Triple Nul, Jackpot D/T, Bouclier du Hun et chasse au DBULL.",
    primary: "Score final",
    secondary: "Jackpots",
    tertiary: "DBULL",
  },
  castle: {
    title: "CASTLE",
    accent: "#ffb33f",
    subtitle: "Construction, attaques, briques et châteaux : le détail complet de la bataille.",
    primary: "Briques",
    secondary: "Dégâts",
    tertiary: "Précision",
  },
  gotcha: {
    title: "GOTCHA",
    accent: "#ff9b31",
    subtitle: "Course au score exact : GOTCHA infligés, busts, meilleure volée et progression.",
    primary: "GOTCHA",
    secondary: "Best volée",
    tertiary: "Busts",
  },
  hare_hounds: {
    title: "HARE & HOUNDS",
    accent: "#f6b63b",
    subtitle: "Poursuite sur le cadran : étapes parcourues, captures, évasions et précision.",
    primary: "Étapes",
    secondary: "Captures",
    tertiary: "Précision",
  },
  cricket_cut_throat: {
    title: "Cricket Cut-Throat",
    accent: "#7ee081",
    subtitle: "Variante Cricket : marks, points infligés et fermetures.",
    primary: "Marks",
    secondary: "Points infligés",
    tertiary: "MPR",
  },
  enculette_vache: {
    title: "Enculette / Vache",
    accent: "#7ee081",
    subtitle: "Variante Cricket : marks, pressions et fermetures.",
    primary: "Marks",
    secondary: "Points",
    tertiary: "MPR",
  },
  wave61: {
    title: "WAVE61",
    accent: "#ffbd4a",
    subtitle: "Résumé détaillé du mode : score, progression, précision et actions spécifiques.",
    primary: "Score",
    secondary: "Progression",
    tertiary: "Précision",
  },
  unknown: {
    title: "Résumé Darts",
    accent: "#ffbf3c",
    subtitle: "Résumé dédié au mode de jeu.",
    primary: "Score",
    secondary: "Actions",
    tertiary: "Flèches",
  },
};

const aliases: Array<[ModeKind, string[]]> = [
  ["battle_royale", ["battle_royale", "battleroyale", "battle", "royale"]],
  ["warfare", ["warfare"]],
  ["five_lives", ["five_lives", "fivelives", "5vies", "les5vies", "cinqvies"]],
  ["scram", ["scram"]],
  ["bobs_27", ["bobs_27", "bobs27", "bob27", "bob's27", "bobs27"]],
  ["halve_it", ["halve_it", "halve-it", "halveit", "half-it"]],
  ["shooter", ["shooter"]],
  ["darts_racer", ["darts_racer", "dartsracer", "darts racer", "mario_kart", "mariokart"]],
  ["attrape_moi", ["attrape_moi", "attrapemoi", "attrape-moi", "catchme", "catch_me"]],
  ["prisoner", ["prisoner"]],
  ["capital", ["capital"]],
  ["batard", ["batard", "bastard", "batard"]],
  ["territories", ["territories", "territoires", "departements", "departement"]],
  ["darts_firefighter", ["darts_firefighter", "dartsfirefighter", "darts firefighter", "firefighter"]],
  ["darts_poker", ["darts_poker", "dartspoker", "darts poker"]],
  ["super_bull", ["super_bull", "superbull", "super bull"]],
  ["pendu", ["pendu", "hangman"]],
  ["menteur", ["menteur", "liar", "bluff"]],
  ["crados", ["crados", "crado", "dirty", "slime"]],
  ["fifty_one_by_five", ["fifty_one_by_five", "51 by 5", "51_by_5", "51by5"]],
  ["looper", ["looper", "loops", "loopy"]],
  ["call_three", ["call_three", "call three", "callthree"]],
  ["steeplechase", ["steeplechase", "steeple chase"]],
  ["ptit_hun", ["ptit_hun", "ptithun", "p'tit hun", "petit hun", "ptit 1", "p'tit 1", "petit 1", "petit un"]],
  ["castle", ["castle"]],
  ["gotcha", ["gotcha"]],
  ["hare_hounds", ["hare_hounds", "harehounds", "hare & hounds", "hare-hounds"]],
  ["cricket_cut_throat", ["cricket_cut_throat", "cut_throat", "cutthroat", "cut-throat"]],
  ["enculette_vache", ["enculette", "vache", "enculette_vache"]],
];

function norm(v: any): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_\-]+/g, "")
    .trim();
}

const WAVE61_IDS = new Set(DARTS_WAVE_61.map((mode) => mode.id));

function readWave61ModeId(rec: any): string {
  const vals = [
    rec?.modeId,
    rec?.kind,
    rec?.mode,
    rec?.game?.modeId,
    rec?.game?.mode,
    rec?.summary?.modeId,
    rec?.summary?.mode,
    rec?.payload?.modeId,
    rec?.payload?.mode,
    rec?.payload?.stateSnapshot?.modeId,
    rec?.resume?.modeId,
    rec?.resume?.state?.modeId,
  ];
  for (const raw of vals) {
    const id = String(raw || "").trim().toLowerCase();
    if (WAVE61_IDS.has(id)) return id;
    if (id === "galaxyes") return "galaxies";
  }
  return "";
}

function readMode(rec: any): ModeKind {
  const family = dartsFamilyHistoryKey(rec);
  if (family === "chase") return "five_lives";
  if (family === "split_score") return "halve_it";
  if (readWave61ModeId(rec)) return "wave61";
  const vals = [
    rec?.modeId,
    rec?.kind,
    rec?.mode,
    rec?.variant,
    rec?.game?.modeId,
    rec?.game?.mode,
    rec?.summary?.modeId,
    rec?.summary?.mode,
    rec?.summary?.kind,
    rec?.summary?.game?.mode,
    rec?.payload?.modeId,
    rec?.payload?.kind,
    rec?.payload?.mode,
    rec?.payload?.variant,
    rec?.payload?.config?.mode,
    rec?.payload?.game?.mode,
    rec?.decoded?.kind,
    rec?.decoded?.mode,
    rec?.decoded?.config?.mode,
  ].map(norm).filter(Boolean);
  const joined = vals.join("|");
  for (const [key, list] of aliases) {
    if (list.some((a) => joined.includes(norm(a)))) return key;
  }
  return "unknown";
}

function num(v: any, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function pick(...vals: any[]) {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

function asArray(v: any): any[] {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") return Object.entries(v).map(([id, val]: any) => ({ id, ...(val || {}) }));
  return [];
}

function playerId(p: any): string {
  return String(p?.id ?? p?.playerId ?? p?.profileId ?? p?.uid ?? p?.name ?? "");
}

function playerName(p: any, playersById: Record<string, any>): string {
  const id = playerId(p);
  return String((p?.name ?? p?.displayName ?? p?.playerName ?? playersById[id]?.name ?? playersById[id]?.displayName ?? id) || "Joueur");
}

function historicalSummaryRoster(rec: any): any[] {
  const summary = rec?.summary || rec?.payload?.summary || {};
  const ranking = uniqueHistoryParticipants(rec, asArray(pick(summary?.ranking, summary?.rankings)));
  const roster = uniqueHistoryParticipants(rec, asArray(pick(rec?.players, summary?.players, rec?.payload?.players)));
  if (roster.length) {
    const rosterKeys = new Set(roster.map((p) => historyCanonicalKey(rec, p)));
    if (ranking.length === roster.length && ranking.every((r) => rosterKeys.has(historyCanonicalKey(rec, r)))) return ranking;
    return roster;
  }
  return ranking;
}

function collectPlayers(rec: any): any[] {
  const canonical = historicalSummaryRoster(rec);
  if (canonical.length) return canonical;
  const pools = [rec?.summary?.perPlayer, rec?.payload?.summary?.perPlayer, rec?.payload?.config?.players, rec?.payload?.finalPlayers];
  return asArray(pools.find((pool) => asArray(pool).length));
}

function collectPlayerStats(rec: any): Record<string, any> {
  const sources = [
    rec?.stats?.players,
    rec?.summary?.playerStats,
    rec?.summary?.statsByPlayer,
    rec?.summary?.perPlayer,
    rec?.summary?.byPlayer,
    rec?.summary?.detailedByPlayer,
    rec?.payload?.stats?.players,
    rec?.payload?.stateSnapshot?.statsByPlayer,
    rec?.resume?.state?.statsByPlayer,
    rec?.payload?.summary?.playerStats,
    rec?.payload?.summary?.statsByPlayer,
    rec?.payload?.summary?.perPlayer,
    rec?.payload?.summary?.byPlayer,
    rec?.payload?.summary?.detailedByPlayer,
    rec?.payload?.finalPlayers,
  ];
  const out: Record<string, any> = {};
  for (const src of sources) {
    for (const row of asArray(src)) {
      const id = playerId(row);
      if (!id) continue;
      out[id] = { ...(out[id] || {}), ...(row || {}), id };
    }
  }
  return out;
}

function valueFor(mode: ModeKind, key: "primary" | "secondary" | "tertiary", row: any, rank: number): number | string {
  if (mode === "battle_royale") {
    if (key === "primary") return num(pick(row.eliminations, row.kills, row.hits, row.score), 0);
    if (key === "secondary") return num(pick(row.lives, row.livesLeft, row.remainingLives), 0);
    return num(pick(row.rounds, row.roundsPlayed, row.turns), 0);
  }
  if (mode === "warfare") {
    if (key === "primary") return num(pick(row.kills, row.eliminations), 0);
    if (key === "secondary") return num(pick(row.friendlyKills, row.friendlyFire, row.teamKills), 0);
    return num(pick(row.darts, row.dartsThrown, row.totalThrows), 0);
  }
  if (mode === "five_lives") {
    if (key === "primary") return num(pick(row.lives, row.livesLeft, row.remainingLives), rank === 1 ? 1 : 0);
    if (key === "secondary") return num(pick(row.lostLives, row.damageTaken, row.deaths), 0);
    return num(pick(row.rounds, row.turns, row.visits), 0);
  }
  if (mode === "scram") {
    if (key === "primary") return num(pick(row.points, row.score), 0);
    if (key === "secondary") return num(pick(row.closed, row.closes, row.closedNumbers), 0);
    return num(pick(row.marks, row.totalMarks), 0);
  }
  if (mode === "bobs_27") {
    if (key === "primary") return num(pick(row.finalScore, row.score, row.points), 0);
    if (key === "secondary") {
      const darts = num(pick(row.dartsThrown, row.darts), 0);
      const hits = num(pick(row.targetHits, row.validDoubles, row.validHits), 0);
      const accuracy = num(pick(row.doubleAccuracy), darts > 0 ? (hits / darts) * 100 : 0);
      return `${Math.round(accuracy * 10) / 10}%`;
    }
    return num(pick(row.targetHits, row.validDoubles, row.validHits), 0);
  }
  if (mode === "halve_it") {
    if (key === "primary") return num(pick(row.finalScore, row.score, row.points), 0);
    if (key === "secondary") {
      const darts = num(pick(row.dartsThrown, row.darts), 0);
      const hits = num(pick(row.validHits, row.targetHits), 0);
      const accuracy = num(row.accuracy, darts > 0 ? (hits / darts) * 100 : 0);
      return `${Math.round(accuracy * 10) / 10}%`;
    }
    return num(pick(row.halvingEvents, row.penaltyEvents), 0);
  }
  if (mode === "shooter") {
    if (key === "primary") {
      const cleared = num(pick(row.targetsCleared, row.progressTargetIndex), 0);
      const total = num(pick(row.sequenceLength, row.totalTargets), 0);
      return total > 0 ? `${cleared}/${total}` : cleared;
    }
    if (key === "secondary") {
      const darts = num(pick(row.darts, row.dartsThrown), 0);
      const hits = num(pick(row.validDarts, row.validHits, row.targetHits), 0);
      const accuracy = num(row.accuracy, darts > 0 ? (hits / darts) * 100 : 0);
      return `${Math.round(accuracy * 10) / 10}%`;
    }
    return num(pick(row.marks, row.marksApplied), 0);
  }
  if (mode === "darts_racer") {
    if (key === "primary") {
      const distance = num(pick(row.position, row.distance, row.finalPosition, row.netDistance), 0);
      const total = num(pick(row.totalDistance, row.trackDistance), 0);
      return total > 0 ? `${distance}/${total}` : distance;
    }
    if (key === "secondary") {
      const darts = num(pick(row.darts, row.dartsThrown), 0);
      const hits = num(row.hits, 0);
      const accuracy = num(row.accuracy, darts > 0 ? (hits / darts) * 100 : 0);
      return `${Math.round(accuracy * 10) / 10}%`;
    }
    return `+${num(row.bestVisitDistance, 0)}`;
  }
  if (mode === "attrape_moi") {
    if (key === "primary") return num(pick(row.setsWon, row.setWins), 0);
    if (key === "secondary") return num(pick(row.legsWon, row.manchesWon), 0);
    return num(pick(row.captureCredits, row.captures, row.teamCaptures), 0);
  }
  if (mode === "prisoner") {
    if (key === "primary") return `${num(pick(row.progress, row.targetsCompleted, row.progressHits), 0)}/20`;
    if (key === "secondary") return num(pick(row.captures, row.opponentCaptures), 0);
    return num(pick(row.finalDartsOwned, row.dartsOwned, row.availableDarts), 0);
  }
  if (mode === "capital") {
    if (key === "primary") return num(pick(row.capital, row.finalCapital, row.score), 0);
    if (key === "secondary") return num(pick(row.points, row.pointsWon, row.score), 0);
    return num(pick(row.rounds, row.turns), 0);
  }
  if (mode === "batard") {
    if (key === "primary") return num(pick(row.success, row.successes, row.hits), 0);
    if (key === "secondary") return num(pick(row.penalties, row.misses, row.fails), 0);
    return num(pick(row.darts, row.dartsThrown, row.totalThrows), 0);
  }
  if (mode === "territories") {
    if (key === "primary") return num(pick(row.captures, row.territories, row.owned), 0);
    if (key === "secondary") return num(pick(row.steals, row.stolen), 0);
    return num(pick(row.rounds, row.turns), 0);
  }
  if (mode === "darts_poker") {
    if (key === "primary") return num(pick(row.handsWon, row.points, row.score), 0);
    if (key === "secondary") return String(pick(row.bestHandLabel, row.bestHand, "—"));
    const darts = num(pick(row.darts, row.dartsThrown), 0);
    const hits = num(row.hits, 0);
    const accuracy = num(row.accuracy, darts > 0 ? (hits / darts) * 100 : 0);
    return `${Math.round(accuracy * 10) / 10}%`;
  }
  if (mode === "super_bull") {
    if (key === "primary") return num(pick(row.score, row.points), 0);
    if (key === "secondary") {
      const darts = num(pick(row.darts, row.dartsThrown), 0);
      const hits = num(pick(row.centreHits, row.hits), num(row.bulls) + num(row.dbulls));
      const accuracy = num(row.centreAccuracy, darts > 0 ? (hits / darts) * 100 : 0);
      return `${Math.round(accuracy * 10) / 10}%`;
    }
    return num(row.dbulls, 0);
  }
  if (mode === "castle") {
    if (key === "primary") return num(pick(row.builds, row.bricks), 0);
    if (key === "secondary") return num(row.damage, 0);
    const darts = num(pick(row.darts, row.dartsThrown), 0);
    const useful = num(pick(row.usefulHits, row.hits), 0);
    return `${Math.round((darts > 0 ? (useful / darts) * 100 : 0) * 10) / 10}%`;
  }
  if (mode === "gotcha") {
    if (key === "primary") return num(row.gotchas, 0);
    if (key === "secondary") return num(row.bestVisit, 0);
    return num(row.busts, 0);
  }
  if (mode === "hare_hounds") {
    if (key === "primary") return num(row.steps, 0);
    if (key === "secondary") return num(row.catches, 0);
    const darts = num(pick(row.darts, row.dartsThrown), 0);
    const hits = num(pick(row.validHits, row.hits), 0);
    return `${Math.round((darts > 0 ? (hits / darts) * 100 : 0) * 10) / 10}%`;
  }
  if (mode === "darts_firefighter") {
    if (key === "primary") return num(pick(row.fireReduced, row.totalFireReduced), 0);
    if (key === "secondary") return num(pick(row.firesExtinguished, row.extinguished), 0);
    return num(pick(row.score, row.points), 0);
  }
  if (mode === "pendu") {
    if (key === "primary") return num(pick(row.challengesPassed, row.successes), 0);
    if (key === "secondary") return num(pick(row.errorsTaken, row.errors), 0);
    return num(pick(row.eliminations), 0);
  }
  if (mode === "menteur") {
    if (key === "primary") return num(pick(row.contractsProven, row.proofs), 0);
    if (key === "secondary") return num(pick(row.liarCalls, row.calls), 0);
    return num(pick(row.livesLost), 0);
  }
  if (mode === "crados") {
    if (key === "primary") return num(pick(row.sectorsClaimed, row.sectors), 0);
    if (key === "secondary") return num(pick(row.dirtTaken, row.dirt), 0);
    return num(pick(row.dirtWashed, row.cleaned), 0);
  }
  if (mode === "fifty_one_by_five") {
    if (key === "primary") return num(pick(row.score, row.quotientPoints), 0);
    if (key === "secondary") return num(row.validVisits, 0);
    return num(row.highestRaw, 0);
  }
  if (mode === "looper") {
    if (key === "primary") return num(pick(row.lives, row.remainingLives), 0);
    if (key === "secondary") return num(pick(row.loopsSurvived, row.hits), 0);
    return num(row.targetsSet, 0);
  }
  if (mode === "call_three") {
    if (key === "primary") return num(pick(row.score, row.points), 0);
    if (key === "secondary") return num(row.hits, 0);
    return num(row.perfectRounds, 0);
  }
  if (mode === "steeplechase") {
    if (key === "primary") return num(row.steps, 0);
    if (key === "secondary") return num(row.fencesCleared, 0);
    const darts = num(pick(row.darts, row.dartsThrown), 0);
    const hits = num(row.hits, 0);
    return `${Math.round((darts > 0 ? (hits / darts) * 100 : 0) * 10) / 10}%`;
  }
  if (mode === "ptit_hun") {
    if (key === "primary") return num(pick(row.score, row.finalScore), 0);
    if (key === "secondary") return num(pick(row.jackpotVisits, row.jackpotHits), 0);
    return num(row.dbulls, 0);
  }
  if (mode === "wave61") {
    if (key === "primary") return num(pick(row.score, row.points), 0);
    if (key === "secondary") return `${Math.round(num(pick(row.progress), 0))}%`;
    const darts = num(pick(row.darts, row.dartsThrown), 0);
    const hits = num(pick(row.hits), 0);
    const accuracy = num(pick(row.accuracy), darts > 0 ? (hits / darts) * 100 : 0);
    return `${Math.round(accuracy * 10) / 10}%`;
  }
  if (mode === "cricket_cut_throat" || mode === "enculette_vache") {
    if (key === "primary") return num(pick(row.marks, row.totalMarks, row.hits), 0);
    if (key === "secondary") return num(pick(row.pointsGiven, row.points, row.score), 0);
    return Number(pick(row.mpr, row.MPR, 0)).toFixed(2);
  }
  if (key === "primary") return num(pick(row.score, row.points, row.kills, row.captures), 0);
  if (key === "secondary") return num(pick(row.actions, row.hits, row.marks), 0);
  return num(pick(row.darts, row.dartsThrown, row.turns), 0);
}

function buildRows(rec: any, mode: ModeKind) {
  const players = collectPlayers(rec);
  const playersById = Object.fromEntries(players.map((p) => [playerId(p), p]));
  const stats = collectPlayerStats(rec);
  const ranking = uniqueHistoryParticipants(rec, asArray(pick(rec?.summary?.ranking, rec?.summary?.rankings, rec?.payload?.summary?.ranking, rec?.payload?.summary?.rankings, rec?.rankings)));
  // Rank list must match the canonical participants, not raw technical aliases.
  const playerKeys = new Set(players.map((p) => historyCanonicalKey(rec, p)));
  const ranked = ranking.length === players.length && ranking.every((r: any) => playerKeys.has(historyCanonicalKey(rec, r)));
  const seed = ranked ? ranking : players;
  const scoreMap = pick(rec?.summary?.finalScores, rec?.payload?.stateSnapshot?.scores, rec?.resume?.state?.scores, {}) || {};
  const progressMap = pick(rec?.summary?.finalProgress, rec?.payload?.stateSnapshot?.progress, rec?.resume?.state?.progress, {}) || {};
  const healthMap = pick(rec?.summary?.health, rec?.payload?.stateSnapshot?.health, rec?.resume?.state?.health, {}) || {};
  const livesMap = pick(rec?.summary?.lives, rec?.payload?.stateSnapshot?.lives, rec?.resume?.state?.lives, {}) || {};
  const wave61ModeId = mode === "wave61" ? readWave61ModeId(rec) : "";
  const wave61Special = pick(rec?.payload?.stateSnapshot?.special, rec?.resume?.state?.special, rec?.summary?.stateSnapshot?.special, {}) || {};
  const rows = seed.map((p, index) => {
    const id = playerId(p);
    const aliasStats = Object.values(stats).find((v: any) => String(v?.playerId || v?.profileId || "") === id) || {};
    const merged = { ...(playersById[id] || {}), ...(aliasStats as any), ...(stats[id] || {}), ...(p || {}), id };
    if (mode === "wave61") {
      merged.score = pick(merged.score, scoreMap?.[id], 0);
      merged.progress = pick(merged.progress, progressMap?.[id], 0);
      merged.health = pick(merged.health, healthMap?.[id], 0);
      merged.lives = pick(merged.lives, livesMap?.[id], 0);
      if (wave61ModeId === "green_vs_red") {
        const step = Math.max(0, Math.min(11, num(wave61Special?.greenRedStepByPlayer?.[id], 0)));
        merged.greenRedStep = step;
        merged.greenRedColor = String(wave61Special?.greenRedColorByPlayer?.[id] || "GREEN");
        merged.progress = Math.round((step / 11) * 1000) / 10;
      }
    }
    return {
      id,
      name: playerName(merged, playersById),
      avatar: pick(merged.avatarDataUrl, merged.avatarUrl, merged.avatar),
      rank: num(pick(merged.rank, merged.position, index + 1), index + 1),
      isWinner: Boolean(
        pick(merged.isWinner, merged.winner, false) ||
        (id && [
          rec?.winnerId,
          rec?.summary?.winnerId,
          rec?.payload?.winnerId,
          rec?.payload?.summary?.winnerId,
          ...asArray(rec?.winnerIds),
          ...asArray(rec?.summary?.winnerIds),
          ...asArray(rec?.payload?.winnerIds),
          ...asArray(rec?.payload?.summary?.winnerIds),
        ].map(String).includes(String(id)))
      ),
      primary: valueFor(mode, "primary", merged, index + 1),
      secondary: valueFor(mode, "secondary", merged, index + 1),
      tertiary: valueFor(mode, "tertiary", merged, index + 1),
      raw: merged,
    };
  });
  return rows.sort((a, b) => (a.isWinner === b.isWinner ? a.rank - b.rank : a.isWinner ? -1 : 1));
}

function readRec(params: any) {
  return params?.rec || params?.record || params?.match || params?.payload || null;
}

function ptit1SummaryIsFrench() {
  try {
    const raw = localStorage.getItem("dc_lang_v1");
    if (raw) {
      try { return String(JSON.parse(raw)?.lang || "").toLowerCase().startsWith("fr"); }
      catch { return String(raw).toLowerCase().startsWith("fr"); }
    }
    return String(navigator.language || "en").toLowerCase().startsWith("fr");
  } catch { return false; }
}

const pageStyle: React.CSSProperties = {
  minHeight: "100dvh",
  padding: "14px 12px 90px",
  color: "#f7f7fb",
  background: "radial-gradient(circle at 50% 0%, rgba(255,190,60,.14), transparent 34%), #05060b",
};

export default function DartsModeSummaryPage({ go, params }: Props) {
  const rec = readRec(params) || {};
  const mode = readMode(rec);
  const wave61ModeId = readWave61ModeId(rec);
  const wave61Spec = wave61ModeId ? DARTS_WAVE_61.find((entry) => entry.id === wave61ModeId) : null;
  const wave61Preset = wave61ModeId ? getWave61Preset(wave61ModeId) : null;
  const familyKey = dartsFamilyHistoryKey(rec);
  const baseMeta = MODE_META[mode] || MODE_META.unknown;
  let meta = mode === "wave61" && wave61Spec && wave61Preset ? {
    ...baseMeta,
    title: wave61Spec.label,
    accent: wave61Preset.accent || baseMeta.accent,
    subtitle: `${wave61Preset.label} · ${wave61Spec.infoBody}`,
  } : baseMeta;
  // Une variante conserve les mêmes tables que son jeu parent, mais pas son titre.
  if (familyKey === "chase" && mode === "five_lives") meta = {
    ...meta, title: "CHASE", accent: "#ff964f",
    subtitle: "Variante des 5 vies : cible à égaler ou dépasser, ordre de passage renouvelé.",
  };
  if (familyKey === "split_score" && mode === "halve_it") meta = {
    ...meta, title: "SPLIT SCORE", accent: "#5ce2ff",
    subtitle: "9 manches : 15, 16, DOUBLE, 17, 18, TRIPLE, 19, 20, BULL. Échec = score divisé par deux.",
  };
  const ptit1Fr = mode === "ptit_hun" ? ptit1SummaryIsFrench() : true;
  if (mode === "ptit_hun" && !ptit1Fr) meta = { ...meta, subtitle: "Precision anti-score: small singles, Triple Zero, D/T Jackpot, Hun Shield and DBULL hunting.", primary: "Final score", secondary: "Jackpots", tertiary: "DBULL" };
  const rows = React.useMemo(() => buildRows(rec, mode), [rec, mode]);
  const winner = rows.find((r) => r.isWinner) || rows[0] || null;
  const bobsSummary = mode === "bobs_27" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const bobsMatchStats = mode === "bobs_27" ? (pick(bobsSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const shooterSummary = mode === "shooter" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const shooterMatchStats = mode === "shooter" ? (pick(shooterSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const racerSummary = mode === "darts_racer" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const racerMatchStats = mode === "darts_racer" ? (pick(racerSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const attrapeSummary = mode === "attrape_moi" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const attrapeMatchStats = mode === "attrape_moi" ? (pick(attrapeSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const prisonerSummary = mode === "prisoner" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const prisonerMatchStats = mode === "prisoner" ? (pick(prisonerSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const capitalSummary = mode === "capital" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const capitalMatchStats = mode === "capital" ? (pick(capitalSummary?.matchStats, capitalSummary?.stats, rec?.payload?.stats?.match, {}) || {}) : {};
  const firefighterSummary = mode === "darts_firefighter" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const firefighterMatchStats = mode === "darts_firefighter" ? (pick(firefighterSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const pokerSummary = mode === "darts_poker" ? (pick(rec?.summary, rec?.payload?.summary, {}) || {}) : {};
  const pokerMatchStats = mode === "darts_poker" ? (pick(pokerSummary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {}) : {};
  const winnerLabel = mode === "capital" && capitalSummary?.winnerTeamName ? String(capitalSummary.winnerTeamName) : mode === "attrape_moi" && attrapeSummary?.winnerName ? String(attrapeSummary.winnerName) : (winner?.name || "—");
  const date = pick(rec?.createdAt, rec?.updatedAt, rec?.summary?.createdAt, rec?.payload?.createdAt);
  const createdLabel = date ? new Date(Number(date) || date).toLocaleString(mode === "ptit_hun" && !ptit1Fr ? "en-GB" : "fr-FR") : "—";

  const totalDarts = mode === "bobs_27"
    ? num(bobsMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0))
    : mode === "shooter"
      ? num(shooterMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0))
      : mode === "darts_racer"
        ? num(racerMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0))
      : mode === "attrape_moi"
        ? num(attrapeMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0))
      : mode === "prisoner"
        ? num(prisonerMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0))
        : mode === "darts_firefighter"
          ? num(firefighterMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown), 0), 0))
          : mode === "darts_poker"
            ? num(pokerMatchStats?.totalDarts, rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown), 0), 0))
          : rows.reduce((sum, r) => sum + num(pick(r.raw?.darts, r.raw?.dartsThrown, r.raw?.totalThrows), 0), 0);
  const totalActions = mode === "capital"
    ? num(capitalMatchStats?.contractsPlayed, rows.reduce((sum, r) => sum + num(r.raw?.contractsPlayed, 0), 0))
    : mode === "bobs_27"
      ? num(bobsMatchStats?.totalHits, rows.reduce((sum, r) => sum + num(pick(r.raw?.targetHits, r.raw?.validDoubles, r.raw?.validHits), 0), 0))
      : mode === "halve_it"
        ? rows.reduce((sum, r) => sum + num(pick(r.raw?.validHits, r.raw?.targetHits), 0), 0)
      : mode === "shooter"
        ? num(shooterMatchStats?.totalMarks, rows.reduce((sum, r) => sum + num(pick(r.raw?.marks, r.raw?.marksApplied), 0), 0))
        : mode === "darts_racer"
          ? num(racerMatchStats?.totalNetDistance, rows.reduce((sum, r) => sum + num(pick(r.raw?.netDistance, r.raw?.distance, r.raw?.position), 0), 0))
        : mode === "attrape_moi"
          ? num(attrapeMatchStats?.totalCaptures, rows.reduce((sum, r) => sum + num(pick(r.raw?.captureCredits, r.raw?.captures), 0), 0))
        : mode === "prisoner"
          ? num(prisonerMatchStats?.totalCaptures, rows.reduce((sum, r) => sum + num(r.raw?.captures, 0), 0))
          : mode === "castle"
            ? rows.reduce((sum, r) => sum + num(r.raw?.builds, 0) + num(r.raw?.damage, 0), 0)
          : mode === "gotcha"
            ? rows.reduce((sum, r) => sum + num(r.raw?.gotchas, 0), 0)
          : mode === "hare_hounds"
            ? rows.reduce((sum, r) => sum + num(r.raw?.steps, 0), 0)
          : mode === "darts_firefighter"
            ? num(firefighterMatchStats?.totalFireReduced, rows.reduce((sum, r) => sum + num(r.raw?.fireReduced, 0), 0))
            : mode === "darts_poker"
              ? num(pokerMatchStats?.totalHandsWon, rows.reduce((sum, r) => sum + num(r.raw?.handsWon, 0), 0))
            : mode === "super_bull"
              ? rows.reduce((sum, r) => sum + num(pick(r.raw?.centreHits, r.raw?.hits), num(r.raw?.bulls) + num(r.raw?.dbulls)), 0)
            : mode === "pendu"
              ? rows.reduce((sum, r) => sum + num(r.raw?.challengesPassed, 0), 0)
            : mode === "menteur"
              ? rows.reduce((sum, r) => sum + num(r.raw?.liarCalls, 0), 0)
            : mode === "crados"
              ? rows.reduce((sum, r) => sum + num(r.raw?.sectorsClaimed, 0), 0)
            : mode === "fifty_one_by_five"
              ? rows.reduce((sum, r) => sum + num(r.raw?.validVisits, 0), 0)
            : mode === "looper"
              ? rows.reduce((sum, r) => sum + num(r.raw?.loopsSurvived, 0), 0)
            : mode === "call_three"
              ? rows.reduce((sum, r) => sum + num(r.raw?.hits, 0), 0)
            : mode === "steeplechase"
              ? rows.reduce((sum, r) => sum + num(r.raw?.steps, 0), 0)
            : mode === "ptit_hun"
              ? rows.reduce((sum, r) => sum + num(pick(r.raw?.zeroVisits, num(r.raw?.tripleNuls, 0) + num(r.raw?.jackpotVisits, 0)), 0), 0)
            : mode === "wave61"
              ? rows.reduce((sum, r) => sum + num(r.raw?.hits, 0), 0)
            : rows.reduce((sum, r) => sum + num(pick(r.raw?.kills, r.raw?.captures, r.raw?.marks, r.raw?.hits, r.raw?.points, r.raw?.score), 0), 0);

  if (mode === "attrape_moi") {
    return (
      <div style={pageStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
          <button onClick={() => go("stats", { tab: "history" })} style={pill(meta.accent, true)}>← Historique</button>
          <button onClick={() => go("games")} style={pill(meta.accent, false)}>Quitter</button>
        </div>
        <AttrapeMoiMatchStatsView record={rec} primary={meta.accent} historyMode />
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
        <button onClick={() => go("stats", { tab: "history" })} style={pill(meta.accent, true)}>← {mode === "ptit_hun" && !ptit1Fr ? "History" : "Historique"}</button>
        <button onClick={() => go("games")} style={pill(meta.accent, false)}>{mode === "ptit_hun" && !ptit1Fr ? "Exit" : "Quitter"}</button>
      </div>

      <section style={card(meta.accent)}>
        <div style={{ fontSize: 11, fontWeight: 900, opacity: 0.75 }}>{mode === "ptit_hun" && !ptit1Fr ? "SUMMARY" : "RÉSUMÉ"}</div>
        <h1 style={{ margin: "4px 0 2px", color: meta.accent, fontSize: 28, lineHeight: 1, textTransform: "uppercase", textShadow: `0 0 16px ${meta.accent}66` }}>
          {meta.title}
        </h1>
        <div style={{ color: "#d7d7e0", fontSize: 12 }}>{createdLabel}</div>
        <p style={{ margin: "10px 0 0", color: "#c9c9d4", fontSize: 13, lineHeight: 1.35 }}>{meta.subtitle}</p>
      </section>

      <section style={card(meta.accent)}>
        <div style={sectionTitle(meta.accent)}>{mode === "ptit_hun" && !ptit1Fr ? "Overview" : "Vue générale"}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <Kpi label={mode === "ptit_hun" && !ptit1Fr ? "Winner" : "Vainqueur"} value={winnerLabel} accent={meta.accent} />
          <Kpi label={mode === "ptit_hun" && !ptit1Fr ? "Players" : "Joueurs"} value={rows.length || "—"} accent={meta.accent} />
          <Kpi label={mode === "ptit_hun" && !ptit1Fr ? "Total darts" : "Total flèches"} value={totalDarts || "—"} accent={meta.accent} />
          <Kpi label={mode === "wave61" && wave61ModeId === "shove_a_penny" ? "Cases fermées" : mode === "capital" ? "Contrats tentés" : mode === "bobs_27" ? "Doubles réussis" : mode === "halve_it" ? "Touches valides" : mode === "shooter" ? "Marks" : mode === "darts_racer" ? "Distance nette" : mode === "attrape_moi" ? "Captures" : mode === "prisoner" ? "Captures" : mode === "darts_firefighter" ? "Niveaux de feu supprimés" : mode === "darts_poker" ? "Mains gagnées" : mode === "super_bull" ? "Centres touchés" : mode === "pendu" ? "Défis réussis" : mode === "menteur" ? "Appels MENTEUR" : mode === "crados" ? "Secteurs contaminés" : mode === "fifty_one_by_five" ? "Volées valides" : mode === "looper" ? "Boucles sauvées" : mode === "call_three" ? "Cibles réussies" : mode === "steeplechase" ? "Étapes franchies" : mode === "ptit_hun" ? (ptit1Fr ? "Volées à 0" : "Zero visits") : mode === "castle" ? "Briques / dégâts" : mode === "gotcha" ? "GOTCHA" : mode === "hare_hounds" ? "Étapes" : mode === "wave61" ? "Touches moteur" : "Total actions"} value={mode === "wave61" && wave61ModeId === "shove_a_penny"
            ? rows.some(r => Number.isFinite(Number(r.raw?.shoveAPenny?.closedCases)))
              ? rows.reduce((sum, r) => sum + (Number(r.raw?.shoveAPenny?.closedCases) || 0), 0)
              : "—"
            : totalActions || "—"} accent={meta.accent} />
        </div>
      </section>

      <section style={card(meta.accent)}>
        <div style={sectionTitle(meta.accent)}>{mode === "ptit_hun" && !ptit1Fr ? "Ranking" : "Classement"}</div>
        <div style={{ display: "grid", gap: 8 }}>
          {rows.length ? rows.map((r, i) => (
            <div key={`${r.id}-${i}`} style={{ display: "grid", gridTemplateColumns: "34px 1fr auto", gap: 10, alignItems: "center", padding: 10, borderRadius: 14, background: r.isWinner ? `${meta.accent}20` : "rgba(255,255,255,.045)", border: `1px solid ${r.isWinner ? meta.accent : "rgba(255,255,255,.10)"}` }}>
              <div style={{ width: 28, height: 28, borderRadius: 999, display: "grid", placeItems: "center", background: r.isWinner ? meta.accent : "rgba(255,255,255,.08)", color: r.isWinner ? "#05060b" : "#fff", fontWeight: 1000 }}>{i + 1}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                {r.avatar ? <img src={String(r.avatar)} alt="" style={{ width: 30, height: 30, borderRadius: 999, objectFit: "cover", border: `1px solid ${meta.accent}88` }} /> : null}
                <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</div>
                <div style={{ fontSize: 11, color: "#b8b8c6" }}>{meta.primary}: {r.primary} • {meta.secondary}: {r.secondary}</div>
                </div>
              </div>
              <div style={{ fontWeight: 1000, color: meta.accent }}>{r.isWinner ? "WIN" : r.tertiary}</div>
            </div>
          )) : <div style={{ color: "#c9c9d4" }}>{mode === "ptit_hun" && !ptit1Fr ? "No player found in this summary." : "Aucun joueur trouvé dans ce résumé."}</div>}
        </div>
      </section>

      {mode === "five_lives" ? <FiveLivesSummaryTables rec={rec} rows={rows} accent={meta.accent} /> : mode === "scram" ? (
        <ScramSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "bobs_27" ? (
        <Bobs27SummaryTables rec={rec} accent={meta.accent} />
      ) : mode === "shooter" ? (
        <ShooterSummaryTables rec={rec} accent={meta.accent} />
      ) : mode === "darts_racer" ? (
        <DartsRacerSummaryTables rec={rec} accent={meta.accent} />
      ) : mode === "attrape_moi" ? (
        <AttrapeMoiSummaryTables rec={rec} accent={meta.accent} />
      ) : mode === "prisoner" ? (
        <PrisonerSummaryTables rec={rec} accent={meta.accent} />
      ) : mode === "capital" ? (
        <CapitalSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "darts_firefighter" ? (
        <DartsFirefighterSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "darts_poker" ? (
        <DartsPokerSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "super_bull" ? (
        <SuperBullSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "ptit_hun" ? (
        <PtitHunSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : ["pendu", "menteur", "crados", "fifty_one_by_five", "looper", "call_three", "steeplechase"].includes(mode) ? (
        <OriginalPartyModeSummaryTables mode={mode as any} rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "castle" ? (
        <CastleSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "gotcha" ? (
        <GotchaSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "hare_hounds" ? (
        <HareHoundsSummaryTables rec={rec} rows={rows} accent={meta.accent} />
      ) : mode === "wave61" ? (
        <Wave61SummaryTables rec={rec} rows={rows} accent={meta.accent} familyLabel={wave61Preset?.label || "Wave61"} />
      ) : (
        <section style={card(meta.accent)}>
          <div style={sectionTitle(meta.accent)}>Stats détaillées</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead><tr style={{ color: meta.accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>{meta.primary}</th><th style={th}>{meta.secondary}</th><th style={th}>{meta.tertiary}</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={`stat-${r.id}`}><td style={td}>{r.name}</td><td style={td}>{r.primary}</td><td style={td}>{r.secondary}</td><td style={td}>{r.tertiary}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}


function PtitHunSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const fr = ptit1SummaryIsFrench();
  const cfg = pick(rec?.summary?.config, rec?.payload?.config, rec?.game, {}) || {};
  const rules = cfg?.rules || {};
  const sum = (key: string) => rows.reduce((total, row) => total + num(row?.raw?.[key]), 0);
  const totalInner = sum("innerSingles");
  const totalDarts = sum("darts");
  const totalPetitOne = sum("petitOneHits");
  const totalTripleNuls = sum("tripleNuls");
  const totalJackpots = sum("jackpotVisits");
  const totalZeroVisits = rows.reduce((total, row) => total + num(pick(row?.raw?.zeroVisits, num(row?.raw?.tripleNuls) + num(row?.raw?.jackpotVisits)), 0), 0);
  const totalDbulls = sum("dbulls");
  const totalShieldSaved = sum("shieldSaved");
  const totalDbullSaved = sum("dbullSaved");
  const totalJackpotSaved = sum("jackpotSaved");
  const totalTripleNulSaved = sum("tripleNulSaved");
  const totalSaved = totalShieldSaved + totalDbullSaved + totalJackpotSaved + totalTripleNulSaved;
  const cleanVisits = sum("shieldQualifyingVisits") || sum("cleanVisits");
  const totalVisits = sum("visits");
  const innerPct = totalDarts > 0 ? Math.round((totalInner / totalDarts) * 1000) / 10 : 0;
  const cleanPct = totalVisits > 0 ? Math.round((cleanVisits / totalVisits) * 1000) / 10 : 0;
  const jackpotRing = rules?.jackpotRingMode === "double" ? "Doubles" : rules?.jackpotRingMode === "triple" ? "Triples" : "Doubles / Triples";
  const missRule = rules?.missMode === "add" ? `+${num(rules?.missValue, 50)}` : `×${num(rules?.missValue, 5)}`;
  const baseDbull = num(rules?.dbullDivider, 2);
  const visits = (Array.isArray(rec?.payload?.visits) ? rec.payload.visits : Array.isArray(rec?.payload?.visitHistory) ? rec.payload.visitHistory : []) as any[];
  const maxBy = (key: string) => rows.reduce((best: any, row: any) => !best || num(row?.raw?.[key]) > num(best?.raw?.[key]) ? row : best, null as any);
  const maxByFn = (fn: (row:any)=>number) => rows.reduce((best:any,row:any)=>!best || fn(row)>fn(best)?row:best,null as any);
  const catastrophe = maxBy("worstVisitDelta");
  const comeback = maxBy("bestScoreDrop");
  const cleanKing = maxBy("bestCleanStreak");
  const shieldKing = maxBy("shieldSaved");
  const dbullKing = maxBy("dbullSaved");
  const jackpotKing = maxBy("jackpotSaved");
  const missKing = maxByFn((row:any)=>num(row?.raw?.missDamage)+num(row?.raw?.bull25Damage));
  const precisionKing = maxByFn((row:any)=>num(row?.raw?.tripleNuls)*100+num(row?.raw?.petitOneTriples)*500+num(row?.raw?.innerSingles));
  const palette = ["#f2c84b","#78f3d4","#88c8ff","#ff8b63","#d780ff","#ff6f78","#9be15d","#ffb454","#67e8f9","#f9a8d4","#c4b5fd","#facc15"];
  const startScore = num(pick(rec?.summary?.config?.rules?.startScore, rec?.payload?.config?.rules?.startScore, 20), 20);

  const hitSeries = rows.map((row:any, rowIndex:number) => {
    const pv = visits.filter((v:any)=>String(v?.playerId)===String(row.id));
    const points:number[] = [startScore];
    for (const v of pv) {
      const steps = Array.isArray(v?.dartSteps) ? v.dartSteps : [];
      if (steps.length) {
        for (const step of steps) points.push(num(step?.after));
        if (num(v?.after) !== points[points.length-1]) points.push(num(v?.after));
      } else points.push(num(v?.after));
    }
    return { row, color: palette[rowIndex % palette.length], points };
  });
  const allChartScores = hitSeries.flatMap((s:any)=>s.points);
  const chartMin = Math.min(0, ...allChartScores);
  const chartMax = Math.max(startScore, 1, ...allChartScores);
  const maxPoints = Math.max(2, ...hitSeries.map((s:any)=>s.points.length));
  const chartX = (idx:number) => 36 + (idx / Math.max(1,maxPoints-1)) * 824;
  const chartY = (score:number) => 18 + ((chartMax - score) / Math.max(1,chartMax-chartMin)) * 164;

  const aggregateZones = [
    [fr ? "Petit" : "Small",sum("innerSingles"),"#f2c84b"],
    [fr ? "Gros" : "Big",sum("outerSingles"),"#ff9b55"],
    ["Double",sum("doubles"),"#65d8ff"],
    ["Triple",sum("triples"),"#d780ff"],
    ["Bull25",sum("bulls25"),"#ff7b72"],
    ["DBULL",sum("dbulls"),"#78f3d4"],
    ["MISS",sum("misses"),"#ff5570"],
  ] as any[];
  const maxZone = Math.max(1,...aggregateZones.map((z:any)=>Number(z[1]||0)));

  const sectorTotals = Array.from({length:20},(_,idx)=>{
    const n=idx+1;
    return {
      n,
      count: rows.reduce((acc,row)=>acc+num(row?.raw?.innerByNumber?.[String(n)]),0),
    };
  });
  const topSectors = [...sectorTotals].sort((a,b)=>b.count-a.count || a.n-b.n).slice(0,5);
  const maxSector = Math.max(1,...sectorTotals.map(s=>s.count));

  return <>
    <section style={{ ...card(accent), background: "radial-gradient(circle at 50% 0%,rgba(242,200,75,.10),transparent 44%),rgba(255,255,255,.018)" }}>
      <div style={sectionTitle(accent)}>ADN P’TIT 1</div>
      <div style={{ color:"#aeb5c8",fontSize:11,marginBottom:9 }}>{fr ? "Le match en un coup d’œil : précision, risques, bonus et dégâts réellement évités." : "The match at a glance: precision, risks, bonuses and damage actually avoided."}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        <Kpi label={fr ? "P’tit 1 touchés" : "P’TIT 1 hits"} value={totalPetitOne} accent={accent} />
        <Kpi label={fr ? "Volées à 0" : "Zero visits"} value={totalZeroVisits} accent={accent} />
        <Kpi label={fr ? "Triple Nul" : "Triple Zero"} value={totalTripleNuls} accent={accent} />
        <Kpi label="Jackpots" value={totalJackpots} accent={accent} />
        <Kpi label="DBULL" value={totalDbulls} accent={accent} />
        <Kpi label={fr ? "Points sauvés / effacés" : "Points saved / erased"} value={totalSaved} accent={accent} />
        <Kpi label={fr ? "Petits simples" : "Small singles"} value={`${innerPct}%`} accent={accent} />
        <Kpi label={fr ? "Qualif. Bouclier" : "Shield qualifiers"} value={`${cleanPct}%`} accent={accent} />
      </div>
    </section>

    {visits.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Trajectoire anti-score · hit après hit" : "Anti-score trajectory · hit by hit"}</div>
      <div style={{ color:"#aeb5c8",fontSize:11,marginBottom:8 }}>{fr ? "Chaque impact modifie immédiatement le total. Les retours à zéro, Jackpot et Triple Nul apparaissent comme de vraies ruptures de trajectoire." : "Every hit immediately changes the total. Zero resets, Jackpot and Triple Zero appear as real breaks in the trajectory."}</div>
      <div style={{ overflowX:"auto" }}>
        <svg viewBox="0 0 900 210" style={{ width:"100%",minWidth:620,display:"block",borderRadius:12,background:"linear-gradient(180deg,rgba(255,255,255,.025),rgba(0,0,0,.15))" }}>
          {[0,.25,.5,.75,1].map((t,i)=><line key={i} x1="34" x2="874" y1={18+t*164} y2={18+t*164} stroke="rgba(255,255,255,.07)" strokeWidth="1"/>)}
          {hitSeries.map((serie:any)=><g key={`series-${serie.row.id}`}>
            <polyline points={serie.points.map((score:number,idx:number)=>`${chartX(idx)},${chartY(score)}`).join(" ")} fill="none" stroke={serie.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
            {serie.points.map((score:number,idx:number)=><circle key={idx} cx={chartX(idx)} cy={chartY(score)} r={idx===serie.points.length-1?4.5:2.1} fill={serie.color}/>)}
          </g>)}
          <text x="6" y="22" fill="#8f96aa" fontSize="10">{chartMax}</text>
          <text x="6" y="184" fill="#8f96aa" fontSize="10">{chartMin}</text>
          <text x="36" y="202" fill="#8f96aa" fontSize="9">{fr ? "Départ" : "Start"}</text>
          <text x="835" y="202" fill="#8f96aa" fontSize="9">{fr ? "Fin" : "End"}</text>
        </svg>
      </div>
      <div style={{ display:"flex",gap:10,flexWrap:"wrap",marginTop:7 }}>{hitSeries.map((s:any)=><span key={`legend-${s.row.id}`} style={{ color:s.color,fontSize:9,fontWeight:900 }}>● {s.row.name}</span>)}</div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Répartition des impacts" : "Hit distribution"}</div>
      <div style={{ display:"grid",gap:7 }}>
        {aggregateZones.map(([label,count,color]:any)=><div key={label} style={{ display:"grid",gridTemplateColumns:"78px minmax(0,1fr) 48px",gap:8,alignItems:"center" }}>
          <span style={{ color,fontSize:10,fontWeight:950 }}>{label}</span>
          <div style={{ height:13,borderRadius:999,background:"rgba(255,255,255,.05)",overflow:"hidden" }}><i style={{ display:"block",height:"100%",width:`${Math.max(count?2:0,(Number(count||0)/maxZone)*100)}%`,background:color,borderRadius:999 }} /></div>
          <b style={{ textAlign:"right",fontSize:10 }}>{count}</b>
        </div>)}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Carte des petits simples · secteurs 1→20" : "Small-single map · sectors 1→20"}</div>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(10,minmax(0,1fr))",gap:5 }}>
        {sectorTotals.map((s:any)=>{
          const strength=s.count/maxSector;
          return <div key={s.n} title={`${fr ? "Petit" : "Small"} ${s.n} : ${s.count} ${fr ? "touche(s)" : "hit(s)"}`} style={{ minWidth:0,borderRadius:9,padding:"7px 2px",textAlign:"center",border:`1px solid rgba(242,200,75,${.18+.55*strength})`,background:`rgba(242,200,75,${.025+.18*strength})` }}>
            <b style={{ display:"block",color:accent,fontSize:11 }}>{s.n}</b><span style={{ display:"block",marginTop:2,color:"#fff",fontSize:9 }}>{s.count}</span>
          </div>;
        })}
      </div>
      <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginTop:8,color:"#9ea7b9",fontSize:9 }}>TOP : {topSectors.map((s:any)=><b key={s.n} style={{ color:accent }}>P{s.n} · {s.count}</b>)}</div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Règles jouées" : "Rules played"}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))", gap: 8 }}>
        <Kpi label={fr ? "Gros simple" : "Big single"} value={`${fr ? "valeur" : "value"} ×${num(rules?.outerSingleFactor, 10)}`} accent={accent} />
        <Kpi label="Double / Triple" value={`${fr ? "valeur" : "value"} D ×${num(rules?.doubleFactor, 2)} / ${fr ? "valeur" : "value"} T ×${num(rules?.tripleFactor, 3)}`} accent={accent} />
        <Kpi label="Bull25" value={`25 ×${num(rules?.bull25Factor, 4)}`} accent={accent} />
        <Kpi label="MISS" value={missRule} accent={accent} />
        <Kpi label={fr ? "DBULL progressif" : "Progressive DBULL"} value={rules?.dbullEnabled === false ? "OFF" : `${fr ? "1er" : "1st"} ÷${baseDbull} · ${fr ? "2e" : "2nd"} ÷${Math.pow(baseDbull,2)}`} accent={accent} />
        <Kpi label={fr ? "Zéro Absolu" : "Absolute Zero"} value={rules?.zeroAbsoluteEnabled === false ? "OFF" : `${fr ? `${num(rules?.dbullsForZero, 3)}e` : `#${num(rules?.dbullsForZero, 3)}`} DBULL`} accent={accent} />
        <Kpi label={fr ? "Bouclier" : "Shield"} value={rules?.shieldEnabled === false ? "OFF" : `${num(rules?.cleanVisitsForShield, 3)} ${fr ? "Triple Nul d’affilée · pénalités" : "Triple Zero in a row · penalties"} ÷${num(rules?.shieldDivider, 2)}`} accent={accent} />
        <Kpi label="Jackpot" value={rules?.jackpotEnabled === false ? "OFF" : `${jackpotRing} · ${num(rules?.jackpotZones, 1)} zone${num(rules?.jackpotZones, 1) > 1 ? "s" : ""} · ${fr ? "volée annulée" : "visit cancelled"}`} accent={accent} />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Records de la partie" : "Match records"}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 8 }}>
        <Kpi label={fr ? "Plus grosse catastrophe" : "Biggest disaster"} value={catastrophe ? `${catastrophe.name} · +${num(catastrophe.raw?.worstVisitDelta)}` : "—"} accent={accent} />
        <Kpi label={fr ? "Meilleure chute de score" : "Best score drop"} value={comeback ? `${comeback.name} · -${num(comeback.raw?.bestScoreDrop)}` : "—"} accent={accent} />
        <Kpi label={fr ? "Meilleure série Triple Nul" : "Best Triple Zero streak"} value={cleanKing ? `${cleanKing.name} · ${num(cleanKing.raw?.bestCleanStreak)}` : "—"} accent={accent} />
        <Kpi label={fr ? "Bouclier sauvés" : "Shield points saved"} value={shieldKing ? `${shieldKing.name} · ${num(shieldKing.raw?.shieldSaved)} pts` : "—"} accent={accent} />
        <Kpi label={fr ? "DBULL le plus rentable" : "Most profitable DBULL"} value={dbullKing ? `${dbullKing.name} · ${num(dbullKing.raw?.dbullSaved)} pts retirés` : "—"} accent={accent} />
        <Kpi label={fr ? "Jackpot le plus rentable" : "Most profitable Jackpot"} value={jackpotKing ? `${jackpotKing.name} · ${num(jackpotKing.raw?.jackpotSaved)} pts annulés` : "—"} accent={accent} />
        <Kpi label="Kamikaze" value={missKing ? `${missKing.name} · ${num(missKing.raw?.missDamage)+num(missKing.raw?.bull25Damage)} pts de casse` : "—"} accent={accent} />
        <Kpi label={fr ? "Sniper petits simples" : "Small-single sniper"} value={precisionKing ? `${precisionKing.name} · ${num(precisionKing.raw?.tripleNuls)} Triple Nul` : "—"} accent={accent} />
      </div>
    </section>

    {visits.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Trajectoire anti-score · événements" : "Anti-score trajectory · events"}</div>
      <div style={{ color: "#aeb5c8", fontSize: 11, marginBottom: 8 }}>{fr ? "Chaque ligne retrace les scores après les volées. Les marqueurs signalent les moments qui ont réellement retourné la partie." : "Each line tracks scores after every visit. Markers show the moments that truly changed the match."}</div>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((row: any) => {
          const pv = visits.filter((v: any) => String(v?.playerId) === String(row.id));
          const shown = pv.slice(-12);
          return <div key={`traj-${row.id}`} style={{ border: "1px solid rgba(255,255,255,.08)", borderRadius: 12, padding: 9, background: "rgba(255,255,255,.025)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><strong>{row.name}</strong><span style={{ color: accent, fontWeight: 1000 }}>{num(row.raw?.score, row.primary)} pts</span></div>
            <div style={{ display: "flex", gap: 5, alignItems: "center", overflowX: "auto", paddingTop: 7, paddingBottom: 2 }}>
              <span style={{ fontSize: 10, color: "#8f96aa", flex: "0 0 auto" }}>{pv.length > 12 ? "…" : `${fr ? "Départ" : "Start"} ${startScore}`}</span>
              {shown.map((v: any, idx: number) => <span key={`${v?.id || idx}`} title={(v?.events || []).join(" · ")} style={{ flex: "0 0 auto", minWidth: 48, textAlign: "center", padding: "5px 6px", borderRadius: 9, border: `1px solid ${v?.zeroAbsoluteNow ? "#78f3d4" : v?.jackpotHit || v?.tripleNul ? `${accent}aa` : "rgba(255,255,255,.09)"}`, background: v?.zeroAbsoluteNow ? "rgba(120,243,212,.10)" : v?.jackpotHit || v?.tripleNul ? `${accent}12` : "rgba(255,255,255,.025)", fontSize: 10, fontWeight: 900 }}>
                {v?.zeroAbsoluteNow ? "💎" : v?.jackpotHit ? "✦" : v?.petitOnePerfect ? "1️⃣" : v?.tripleNul ? "🎯" : v?.shieldUnlockedNow ? "🛡" : ""}{num(v?.after)}
              </span>)}
            </div>
          </div>;
        })}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{fr ? "Détails joueurs" : "Player details"}</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1450, fontSize: 10.5 }}>
          <thead><tr style={{ color: accent, textAlign: "left" }}>
            {(fr ? ["Joueur","Score","Min","Max","P’tit 1","P’tit 1 parfait","Petits","Petit %","Triple Nul","Jackpot","DBULL","Zéro Absolu","MISS","Dégâts MISS","DBULL retirés","Jackpot annulés","Triple Nul annulés","Bouclier sauvés","D / T / 25"] : ["Player","Score","Min","Max","P’TIT 1","Perfect P’TIT 1","Small","Small %","Triple Zero","Jackpot","DBULL","Absolute Zero","MISS","MISS damage","DBULL removed","Jackpot cancelled","Triple Zero cancelled","Shield saved","D / T / 25"]).map((h)=><th key={h} style={th}>{h}</th>)}
          </tr></thead>
          <tbody>{rows.map((row) => {
            const raw = row.raw || {};
            const darts = num(raw.darts);
            const ppct = darts ? Math.round(num(raw.innerSingles)/darts*1000)/10 : 0;
            return <tr key={`ptit1-${row.id}`}>
              <td style={td}>{row.name}</td>
              <td style={td}>{num(pick(raw.score, row.primary))}</td>
              <td style={td}>{num(raw.lowestScore)}</td>
              <td style={td}>{num(raw.highestScore)}</td>
              <td style={td}>{num(raw.petitOneHits)}</td>
              <td style={td}>{num(raw.petitOneTriples)}</td>
              <td style={td}>{num(raw.innerSingles)}</td>
              <td style={td}>{ppct}%</td>
              <td style={td}>{num(raw.tripleNuls)}</td>
              <td style={td}>{num(raw.jackpotVisits)}</td>
              <td style={td}>{num(raw.dbulls)}</td>
              <td style={td}>{num(raw.zeroAbsolute)}</td>
              <td style={td}>{num(raw.misses)}</td>
              <td style={td}>{num(raw.missDamage)}</td>
              <td style={td}>{num(raw.dbullSaved)}</td>
              <td style={td}>{num(raw.jackpotSaved)}</td>
              <td style={td}>{num(raw.tripleNulSaved)}</td>
              <td style={td}>{num(raw.shieldSaved)}</td>
              <td style={td}>{num(raw.doubles)} / {num(raw.triples)} / {num(raw.bulls25)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  </>;
}

function Wave61SummaryTables({ rec, rows, accent, familyLabel }: { rec: any; rows: any[]; accent: string; familyLabel: string }) {
  const modeId = readWave61ModeId(rec);
  const match = pick(rec?.summary?.matchStats, rec?.payload?.stats?.match, {}) || {};
  const totalDarts = num(match?.totalDarts, rows.reduce((sum, row) => sum + num(row?.raw?.darts), 0));
  const totalHits = num(match?.totalHits, rows.reduce((sum, row) => sum + num(row?.raw?.hits), 0));
  const accuracy = num(match?.accuracy, totalDarts > 0 ? (totalHits / totalDarts) * 100 : 0);
  const totalVisits = num(match?.totalVisits, rows.reduce((sum, row) => sum + num(row?.raw?.visits), 0));
  const visitHistory = asArray(pick(rec?.payload?.visits, rec?.payload?.stateSnapshot?.visits, rec?.resume?.state?.visits, rec?.summary?.state?.visits));
  const bulls = num(match?.bulls, rows.reduce((sum, row) => sum + num(row?.raw?.bulls), 0));
  const bestVisit = num(match?.bestVisit, Math.max(0, ...rows.map((row) => num(row?.raw?.bestVisit))));
  const winnerTeam = pick(rec?.winnerTeamId, rec?.summary?.winnerTeamId, rec?.payload?.stateSnapshot?.winnerTeamId);
  const maxBy = (field: string) => rows.reduce((best: any, row: any) => {
    const value = num(row?.raw?.[field]);
    if (!best || value > num(best?.raw?.[field])) return row;
    return best;
  }, null as any);
  const catastrophe = maxBy("worstVisitDelta");
  const comeback = maxBy("bestScoreDrop");
  const cleanKing = maxBy("bestCleanStreak");
  const shieldKing = maxBy("shieldSaved");

  if (modeId === "shove_a_penny") {
    const snapshot = pick(rec?.payload?.stateSnapshot, rec?.resume?.state, {}) || {};
    const saved = rec?.summary?.shoveAPenny || {};
    const players = rows.map((row:any)=>({id:String(row.id),name:String(row.name||"Joueur")}));
    const profileList = rows.map((row:any)=>({id:String(row.id),name:String(row.name||"Joueur"),avatarDataUrl:row.avatar||row?.raw?.avatarDataUrl||null}));
    const config = snapshot?.config || rec?.summary?.config || rec?.payload?.config || {modeOptions:{ruleSet:saved.ruleSet||"traditional",marksPerBox:saved.marksPerBox||3,endMode:saved.endMode||"first_finish"}};
    const fromHistory = snapshot?.special?.shoveMarksByPlayer || saved.marksByPlayer || Object.fromEntries(rows.map((row:any)=>[String(row.id),row?.raw?.shoveAPenny?.marksBySector||{}]));
    const playerStats = snapshot?.statsByPlayer || Object.fromEntries(rows.map((row:any)=>[String(row.id),{
      darts:num(row?.raw?.darts),visits:num(row?.raw?.visits),hits:num(row?.raw?.hits),misses:num(row?.raw?.misses),doubles:num(row?.raw?.doubles),triples:num(row?.raw?.triples)
    }]));
    const data = { ...snapshot, config, players: snapshot?.players||players,
      statsByPlayer:playerStats, visits: snapshot?.visits||visitHistory,
      progress:snapshot?.progress||rec?.summary?.finalProgress||Object.fromEntries(rows.map((row:any)=>[String(row.id),num(row?.raw?.progress)])),
      winnerId:snapshot?.winnerId||rec?.winnerId||rec?.summary?.winnerId||null,
      special:{...(snapshot?.special||{}),shoveMarksByPlayer:fromHistory,shoveFinishOrder:snapshot?.special?.shoveFinishOrder||saved.finishOrder||[]},
    };
    return <section data-shove-history-stats="1" style={card(accent)}>
      <ShoveStatsDashboard state={data} profiles={profileList} accent={accent} activePlayerId={data.winnerId||players[0]?.id} isFinal={String(rec?.status||"") === "finished"}/>
    </section>;
  }

  if (modeId === "green_vs_red") {
    const snapshot = pick(rec?.payload?.stateSnapshot, rec?.resume?.state, {}) || {};
    const special = snapshot?.special || {};
    const gvrOptions = snapshot?.config?.modeOptions || rec?.payload?.config?.modeOptions || rec?.summary?.config?.modeOptions || {};
    const contractRule = String(gvrOptions?.contractRule || "official_unique");
    const scoreModel = String(gvrOptions?.scoreModel || "hit_count");
    const bullAccess = String(gvrOptions?.bullAccess || "final_only");
    const penaltyModel = String(gvrOptions?.penaltyModel || "transfer");
    const variantId = String(snapshot?.config?.variantId || rec?.payload?.variantId || rec?.summary?.variantId || special?.greenRedVariantId || "gvr:legacy");
    const transferBase = Number(gvrOptions?.transferBaseErrorPoints ?? 1);
    const transferOpp = Number(gvrOptions?.transferOppMultiplier ?? 2);
    const transferMiss = Number(gvrOptions?.transferMissPoints ?? gvrOptions?.transferMissMultiplier ?? 2);
    const penaltyLabel = penaltyModel === "official" ? "PÉNALITÉ OFFICIELLE" : penaltyModel === "transfer" ? `TRANSFERT MSS · ERR ${transferBase} · ADV ×${transferOpp} · MISS ${transferMiss}` : penaltyModel === "none" ? "SANS PÉNALITÉ" : "PÉNALITÉS MSS LEGACY";
    const variantLabel = `${contractRule === "official_unique" ? "OFFICIEL 1D+1T" : "LIBRE 3 D/T"} · ${scoreModel === "hit_count" ? "1 TOUCHE = 1 PT" : "VALEUR CIBLE"} · ${bullAccess === "color_anytime" ? "BULL COULEUR À CHAQUE TOUR" : "BULL FINAL"} · ${penaltyLabel}`;
    const visits = visitHistory;
    const history = asArray(special?.greenRedHistory);
    const colorByPlayer = special?.greenRedColorByPlayer || {};
    const stepByPlayer = special?.greenRedStepByPlayer || {};
    const penaltyByPlayer = special?.greenRedPenaltyByPlayer || {};
    const transferGivenByPlayer = special?.greenRedTransferGivenByPlayer || {};
    const transferReceivedByPlayer = special?.greenRedTransferReceivedByPlayer || {};
    const bonusByPlayer = special?.greenRedBullBonusByPlayer || {};
    const scoreByPlayer = snapshot?.scores || rec?.summary?.finalScores || {};
    const GREEN = "#39e6a0";
    const RED = "#ff586a";

    const playerStats = rows.map((row:any) => {
      const id = String(row.id);
      const pv = visits.filter((v:any) => String(v?.playerId) === id);
      const darts = pv.flatMap((v:any) => asArray(v?.darts));
      const trajectory = history.filter((h:any) => String(h?.playerId) === id);
      const validResults = trajectory.flatMap((h:any) => asArray(h?.dartResults)).filter((r:any) => String(r?.result) === "valid");
      const validHits = validResults.length || pv.reduce((sum:number, v:any) => sum + num(v?.hits), 0);
      const bulls = validResults.filter((r:any) => ["OB","IB"].includes(String(r?.dart?.bed || "").toUpperCase())).length;
      const doubles = validResults.filter((r:any) => String(r?.dart?.bed || "").toUpperCase() === "D").length;
      const triples = validResults.filter((r:any) => String(r?.dart?.bed || "").toUpperCase() === "T").length;
      const bestVisit = trajectory.reduce((best:number, h:any) => Math.max(best, num(h?.delta)), 0);
      const dartCount = darts.length;
      const accuracy = dartCount > 0 ? (validHits / dartCount) * 100 : 0;
      const color = String(colorByPlayer?.[id] || row?.raw?.greenRedColor || "GREEN");
      const tone = color === "RED" ? RED : GREEN;
      const step = Math.max(0, Math.min(11, num(stepByPlayer?.[id], row?.raw?.greenRedStep || 0)));
      const score = num(scoreByPlayer?.[id], row?.raw?.score || row?.primary || 0);
      const penalties = num(penaltyByPlayer?.[id], 0);
      const transferGiven = num(transferGivenByPlayer?.[id], 0);
      const transferReceived = num(transferReceivedByPlayer?.[id], 0);
      const bonus = num(bonusByPlayer?.[id], 0);
      return { ...row, id, color, tone, step, score, penalties, transferGiven, transferReceived, bonus, darts: dartCount, visits: pv.length, validHits, bulls, doubles, triples, bestVisit, accuracy, trajectory };
    });

    const totalDartsGvr = playerStats.reduce((s:number,p:any)=>s+p.darts,0);
    const totalVisitsGvr = playerStats.reduce((s:number,p:any)=>s+p.visits,0);
    const totalHitsGvr = playerStats.reduce((s:number,p:any)=>s+p.validHits,0);
    const totalBullsGvr = playerStats.reduce((s:number,p:any)=>s+p.bulls,0);
    const bestVisitGvr = playerStats.reduce((m:number,p:any)=>Math.max(m,p.bestVisit),0);
    const globalAccuracy = totalDartsGvr ? (totalHitsGvr / totalDartsGvr) * 100 : 0;
    const bestScore = [...playerStats].sort((a:any,b:any)=>b.score-a.score)[0];
    const bestAccuracy = [...playerStats].sort((a:any,b:any)=>b.accuracy-a.accuracy)[0];
    const bestVisitPlayer = [...playerStats].sort((a:any,b:any)=>b.bestVisit-a.bestVisit)[0];
    const cleanest = [...playerStats].sort((a:any,b:any)=>a.penalties-b.penalties)[0];

    const medallion = (p:any, size=42) => p?.avatar
      ? <img src={String(p.avatar)} alt="" style={{width:size,height:size,borderRadius:999,objectFit:"cover",border:`2px solid ${p.tone || accent}`,boxShadow:`0 0 14px ${(p.tone || accent)}44`,flex:"0 0 auto"}}/>
      : <div style={{width:size,height:size,borderRadius:999,display:"grid",placeItems:"center",background:`${p?.tone || accent}18`,border:`2px solid ${p?.tone || accent}`,color:p?.tone || accent,fontWeight:1100,flex:"0 0 auto"}}>{String(p?.name||"?").slice(0,1).toUpperCase()}</div>;

    const recordCard = (label:string, p:any, value:string) => <div style={{minWidth:0,borderRadius:14,border:"1px solid rgba(255,255,255,.09)",background:"rgba(255,255,255,.035)",padding:9,display:"grid",gridTemplateColumns:"38px minmax(0,1fr)",gap:8,alignItems:"center"}}>
      {medallion(p,38)}
      <div style={{minWidth:0}}><div style={{fontSize:8.2,fontWeight:1000,color:"#aeb7c9",letterSpacing:.45}}>{label}</div><div style={{fontSize:12.5,fontWeight:1100,color:p?.tone || accent,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{value}</div></div>
    </div>;

    return <>
      <section style={{...card(accent),overflow:"hidden",minWidth:0}}>
        <div style={sectionTitle(accent)}>Performance GREEN VS RED</div>
        <div style={{ display:"grid", gap:5, marginBottom:8 }}><div style={{color:accent,fontSize:8.2,fontWeight:1050,lineHeight:1.35}}>{variantLabel}</div><div style={{color:"#6f7889",fontSize:7.5,overflowWrap:"anywhere"}}>VARIANTE · {variantId}</div><div style={{ color: "#aeb5c8", fontSize: 10.5 }}>Ces statistiques sont rattachées à cette variante précise et ne doivent pas être comparées directement à un autre modèle de scoring.</div></div>
        <div style={{ display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,minWidth:0 }}>
          <Kpi label="Volées" value={totalVisitsGvr || "—"} accent={accent}/>
          <Kpi label="Précision" value={totalDartsGvr ? `${Math.round(globalAccuracy*10)/10}%` : "—"} accent={accent}/>
          <Kpi label="Bulls" value={totalBullsGvr} accent={accent}/>
          <Kpi label="Best volée" value={bestVisitGvr || "—"} accent={accent}/>
        </div>
      </section>

      <section style={{...card(accent),overflow:"hidden",minWidth:0}}>
        <div style={sectionTitle(accent)}>Joueurs · pistes & efficacité</div>
        <div style={{display:"grid",gap:9,minWidth:0}}>
          {playerStats.map((p:any)=><div key={`gvr-player-${p.id}`} style={{minWidth:0,borderRadius:16,border:`1px solid ${p.tone}55`,background:`linear-gradient(145deg,${p.tone}12,rgba(255,255,255,.025))`,padding:10,display:"grid",gap:9}}>
            <div style={{display:"grid",gridTemplateColumns:"46px minmax(0,1fr) auto",gap:9,alignItems:"center",minWidth:0}}>
              {medallion(p,46)}
              <div style={{minWidth:0}}><div style={{fontSize:14,fontWeight:1100,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}</div><div style={{fontSize:9,color:p.tone,fontWeight:1000,marginTop:2}}>{p.color} · ÉTAPE {p.step}/11</div></div>
              <div style={{textAlign:"right"}}><div style={{fontSize:7.5,color:"#aeb5c8",fontWeight:950}}>SCORE</div><div style={{fontSize:24,lineHeight:1,fontWeight:1200,color:p.tone}}>{p.score}</div></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,minWidth:0}}>
              {(penaltyModel === 'transfer'
                ? [['PRÉCISION',p.darts?`${Math.round(p.accuracy*10)/10}%`:'—'],['D / T',`${p.doubles} / ${p.triples}`],['BULLS',String(p.bulls)],['FLÈCHES',String(p.darts)],['OFFERTS',p.transferGiven?`+${p.transferGiven}`:'0'],['REÇUS',p.transferReceived?`+${p.transferReceived}`:'0']]
                : [['PRÉCISION',p.darts?`${Math.round(p.accuracy*10)/10}%`:'—'],['D / T',`${p.doubles} / ${p.triples}`],['BULLS',String(p.bulls)],['FLÈCHES',String(p.darts)],['PÉNALITÉS',p.penalties?`-${p.penalties}`:'Aucune'],['BONUS',p.bonus?`+${p.bonus}`:'—']]
              ).map(([label,value])=><div key={label} style={{minWidth:0,borderRadius:10,padding:"7px 5px",textAlign:"center",background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.07)"}}><div style={{fontSize:6.8,color:"#9fa9bb",fontWeight:950,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{label}</div><div style={{fontSize:11.5,color:(label==='PÉNALITÉS'&&p.penalties)?RED:(label==='REÇUS'&&p.transferReceived)?p.tone:'#fff',fontWeight:1100,marginTop:2}}>{value}</div></div>)}
            </div>
          </div>)}
        </div>
      </section>

      <section style={{...card(accent),overflow:"hidden",minWidth:0}}>
        <div style={sectionTitle(accent)}>Records de la partie</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,minWidth:0}}>
          {recordCard("MEILLEUR SCORE",bestScore,bestScore?`${bestScore.score} pts`:"—")}
          {recordCard("MEILLEURE PRÉCISION",bestAccuracy,bestAccuracy?.darts?`${Math.round(bestAccuracy.accuracy*10)/10}%`:"—")}
          {recordCard("BEST VOLÉE",bestVisitPlayer,bestVisitPlayer?.bestVisit?String(bestVisitPlayer.bestVisit):"—")}
          {penaltyModel === "transfer"
            ? recordCard("MOINS DE POINTS OFFERTS",cleanest,cleanest?`${cleanest.transferGiven || 0} offert(s)`:"—")
            : recordCard("PLUS PROPRE",cleanest,cleanest?(cleanest.penalties?`${cleanest.penalties} pénalité(s)`:"Aucune pénalité"):"—")}
        </div>
      </section>

      <section style={{...card(accent),overflow:"hidden",minWidth:0}}>
        <div style={sectionTitle(accent)}>Trajectoire des scores</div>
        <div style={{ color:"#aeb5c8",fontSize:10.5,marginBottom:8 }}>Évolution réelle du score après chaque volée enregistrée.</div>
        <div style={{display:"grid",gap:9,minWidth:0}}>
          {playerStats.map((p:any)=><div key={`gvr-traj-${p.id}`} style={{minWidth:0,borderRadius:14,border:`1px solid ${p.tone}35`,background:"rgba(255,255,255,.025)",padding:9}}>
            <div style={{display:"flex",alignItems:"center",gap:8,minWidth:0}}>{medallion(p,34)}<div style={{minWidth:0}}><div style={{fontWeight:1100,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}</div><div style={{fontSize:8,color:p.tone,fontWeight:950}}>{p.color}</div></div></div>
            <div style={{display:"flex",flexWrap:"wrap",gap:5,marginTop:8,minWidth:0}}>
              {p.trajectory.length ? p.trajectory.map((h:any,idx:number)=><span key={`${p.id}-${idx}`} style={{minWidth:34,borderRadius:9,padding:"5px 7px",textAlign:"center",border:`1px solid ${p.tone}40`,background:`${p.tone}10`,color:"#fff",fontSize:9,fontWeight:1000}}>{num(h?.score)}</span>) : <span style={{color:"#7f8998",fontSize:9}}>Aucune trajectoire enregistrée</span>}
            </div>
          </div>)}
        </div>
      </section>
    </>;
  }

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance Wave61</div>
      <div style={{ color: "#aeb5c8", fontSize: 11, marginBottom: 8 }}>{familyLabel}{winnerTeam ? ` · Team ${winnerTeam} victorieuse` : ""}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        <Kpi label="Volées" value={totalVisits || "—"} accent={accent} />
        <Kpi label="Précision" value={`${Math.round(accuracy * 10) / 10}%`} accent={accent} />
        <Kpi label="Bulls" value={bulls} accent={accent} />
        <Kpi label="Best volée" value={bestVisit} accent={accent} />
      </div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Records de la partie</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 8 }}>
        <Kpi label="Plus grosse catastrophe" value={catastrophe ? `${catastrophe.name} · +${num(catastrophe.raw?.worstVisitDelta)}` : "—"} accent={accent} />
        <Kpi label="Meilleure chute de score" value={comeback ? `${comeback.name} · -${num(comeback.raw?.bestScoreDrop)}` : "—"} accent={accent} />
        <Kpi label="Meilleure série propre" value={cleanKing ? `${cleanKing.name} · ${num(cleanKing.raw?.bestCleanStreak)}` : "—"} accent={accent} />
        <Kpi label="Bouclier le plus rentable" value={shieldKing ? `${shieldKing.name} · ${num(shieldKing.raw?.shieldSaved)} sauvés` : "—"} accent={accent} />
      </div>
    </section>
    {visitHistory.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Trajectoire anti-score</div>
      <div style={{ color: "#aeb5c8", fontSize: 11, marginBottom: 8 }}>Chaque ligne retrace les scores après les volées. Les marqueurs signalent les moments qui ont réellement retourné la partie.</div>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((row: any) => {
          const pv = visitHistory.filter((v: any) => String(v?.playerId) === String(row.id));
          const start = num(pick(rec?.summary?.config?.rules?.startScore, rec?.payload?.config?.rules?.startScore, 20), 20);
          const shown = pv.slice(-12);
          return <div key={`traj-${row.id}`} style={{ border: "1px solid rgba(255,255,255,.08)", borderRadius: 12, padding: 9, background: "rgba(255,255,255,.025)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><strong>{row.name}</strong><span style={{ color: accent, fontWeight: 1000 }}>{num(row.raw?.score, row.primary)} pts</span></div>
            <div style={{ display: "flex", gap: 5, alignItems: "center", overflowX: "auto", paddingTop: 7, paddingBottom: 2 }}>
              <span style={{ fontSize: 10, color: "#8f96aa", flex: "0 0 auto" }}>{pv.length > 12 ? "…" : `Départ ${start}`}</span>
              {shown.map((v: any, idx: number) => <span key={`${v?.id || idx}`} title={(v?.events || []).join(" · ")} style={{ flex: "0 0 auto", minWidth: 42, textAlign: "center", padding: "5px 6px", borderRadius: 9, border: `1px solid ${v?.zeroAbsoluteNow ? "#78f3d4" : v?.jackpotHit || v?.tripleNul ? `${accent}aa` : "rgba(255,255,255,.09)"}`, background: v?.zeroAbsoluteNow ? "rgba(120,243,212,.10)" : v?.jackpotHit || v?.tripleNul ? `${accent}12` : "rgba(255,255,255,.025)", fontSize: 10, fontWeight: 900 }}>
                {v?.zeroAbsoluteNow ? "💎" : v?.jackpotHit ? "✦" : v?.petitOnePerfect ? "1️⃣" : v?.tripleNul ? "🎯" : v?.shieldUnlockedNow ? "🛡" : ""}{num(v?.after)}
              </span>)}
            </div>
          </div>;
        })}
      </div>
    </section> : null}
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Détails joueurs</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760, fontSize: 11 }}>
          <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Score</th><th style={th}>Progression</th><th style={th}>Flèches</th><th style={th}>Touches</th><th style={th}>Précision</th><th style={th}>Bulls</th><th style={th}>D</th><th style={th}>T</th><th style={th}>Best</th><th style={th}>Combo</th></tr></thead>
          <tbody>{rows.map((row) => {
            const raw = row.raw || {};
            const darts = num(raw.darts);
            const hits = num(raw.hits);
            const playerAccuracy = num(raw.accuracy, darts > 0 ? (hits / darts) * 100 : 0);
            return <tr key={`wave61-${row.id}`}><td style={td}>{row.name}</td><td style={td}>{num(raw.score)}</td><td style={td}>{Math.round(num(raw.progress))}%</td><td style={td}>{darts}</td><td style={td}>{hits}</td><td style={td}>{Math.round(playerAccuracy * 10) / 10}%</td><td style={td}>{num(raw.bulls)}</td><td style={td}>{num(raw.doubles)}</td><td style={td}>{num(raw.triples)}</td><td style={td}>{num(raw.bestVisit)}</td><td style={td}>{num(raw.bestCombo)}</td></tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  </>;
}


function SuperBullSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const visits = asArray(pick(rec?.payload?.visitHistory, rec?.payload?.events, rec?.resume?.state?.visitHistory));
  const perPlayer = asArray(pick(summary?.perPlayer, rec?.payload?.superBull?.perPlayer));
  const byId = new Map(perPlayer.map((p: any) => [String(playerId(p)), p]));

  const enriched = rows.map((row: any) => {
    const raw = { ...(row?.raw || {}), ...(byId.get(String(row?.id)) || {}) };
    const darts = num(pick(raw?.darts, raw?.dartsThrown), 0);
    const bulls = num(raw?.bulls, 0);
    const dbulls = num(raw?.dbulls, 0);
    const centres = num(pick(raw?.centreHits, raw?.hits), bulls + dbulls);
    const misses = num(raw?.misses, Math.max(0, darts - centres));
    const accuracy = num(raw?.centreAccuracy, darts > 0 ? centres / darts * 100 : 0);
    const dbullRate = num(raw?.dbullRate, darts > 0 ? dbulls / darts * 100 : 0);
    const positions = asArray(raw?.positionStats);
    return { ...row, raw, darts, bulls, dbulls, centres, misses, accuracy, dbullRate, positions };
  });

  const totalDarts = enriched.reduce((sum: number, r: any) => sum + r.darts, 0);
  const totalBull25 = enriched.reduce((sum: number, r: any) => sum + r.bulls, 0);
  const totalBull50 = enriched.reduce((sum: number, r: any) => sum + r.dbulls, 0);
  const totalCentres = totalBull25 + totalBull50;
  const totalMiss = Math.max(0, totalDarts - totalCentres);
  const overallAccuracy = totalDarts > 0 ? totalCentres / totalDarts * 100 : 0;
  const bestVisit = Math.max(0, ...enriched.map((r: any) => num(r.raw?.bestVisit)));
  const bestStreak = Math.max(0, ...enriched.map((r: any) => num(r.raw?.bestBullStreak)));
  const perfectVisits = enriched.reduce((sum: number, r: any) => sum + num(r.raw?.perfectBullVisits), 0);

  const dartName = (d: any) => {
    if (!d) return "—";
    const bed = String(d?.bed || "").toUpperCase();
    if (bed === "DBULL" || bed === "IB" || (num(d?.value) === 25 && num(d?.multiplier) === 2)) return "BULL50";
    if (bed === "BULL" || bed === "OB" || num(d?.value) === 25) return "BULL25";
    return "MISS";
  };
  const dartPoints = (d: any) => dartName(d) === "BULL50" ? 50 : dartName(d) === "BULL25" ? 25 : 0;
  const playerNameById = (id: string) => enriched.find((r: any) => String(r.id) === String(id))?.name || String(id || "Joueur");

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bilan SUPER BULL</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Précision centre" value={`${Math.round(overallAccuracy * 10) / 10}%`} accent={accent} />
        <Kpi label="BULL25" value={totalBull25} accent="#55e89b" />
        <Kpi label="BULL50" value={totalBull50} accent="#ff5a69" />
        <Kpi label="MISS" value={totalMiss} accent="#9ba6b3" />
        <Kpi label="Best volée" value={bestVisit} accent="#ffd76a" />
        <Kpi label="Série max" value={bestStreak} accent="#29deff" />
        <Kpi label="Volées parfaites" value={perfectVisits} accent="#c983ff" />
        <Kpi label="Flèches" value={totalDarts} accent="#ffffff" />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Détail par participant</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 980, borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead>
            <tr style={{ color: accent, textAlign: "left" }}>
              <th style={th}>Participant</th><th style={th}>Score</th><th style={th}>Flèches</th>
              <th style={th}>BULL25</th><th style={th}>BULL50</th><th style={th}>MISS</th>
              <th style={th}>Centre</th><th style={th}>BULL50 %</th><th style={th}>Best</th>
              <th style={th}>Moy./volée</th><th style={th}>Série</th><th style={th}>Parfaites</th>
              <th style={th}>D1</th><th style={th}>D2</th><th style={th}>D3</th>
            </tr>
          </thead>
          <tbody>
            {enriched.map((r: any) => {
              const pos = (slot: number) => r.positions.find((p: any) => num(p?.position) === slot);
              return <tr key={`super-bull-${r.id}`}>
                <td style={td}>{r.name}</td>
                <td style={td}>{num(pick(r.raw?.score, r.raw?.points))}</td>
                <td style={td}>{r.darts}</td>
                <td style={td}>{r.bulls}</td>
                <td style={td}>{r.dbulls}</td>
                <td style={td}>{r.misses}</td>
                <td style={td}>{Math.round(r.accuracy * 10) / 10}%</td>
                <td style={td}>{Math.round(r.dbullRate * 10) / 10}%</td>
                <td style={td}>{num(r.raw?.bestVisit)}</td>
                <td style={td}>{num(r.raw?.avgVisit).toFixed(1)}</td>
                <td style={td}>{num(r.raw?.bestBullStreak)}</td>
                <td style={td}>{num(r.raw?.perfectBullVisits)}</td>
                {[1,2,3].map((slot) => {
                  const p = pos(slot);
                  return <td key={slot} style={td}>{p ? `${num(p?.accuracy).toFixed(0)}%` : "—"}</td>;
                })}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Log des volées</div>
      {visits.length ? <div style={{ display: "grid", gap: 6, maxHeight: 360, overflowY: "auto", paddingRight: 2 }}>
        {visits.map((visit: any, index: number) => {
          const darts = asArray(visit?.darts).slice(0, 3);
          const total = darts.reduce((sum: number, d: any) => sum + dartPoints(d), 0);
          return <div key={`sb-visit-${index}`} style={{ display: "grid", gridTemplateColumns: "44px minmax(90px,1fr) repeat(3,minmax(60px,.7fr)) 58px", gap: 6, alignItems: "center", padding: "7px 8px", borderRadius: 10, background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.08)", fontSize: 11 }}>
            <strong style={{ color: accent }}>#{index + 1}</strong>
            <span style={{ fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{playerNameById(String(visit?.playerId || ""))}{visit?.teamMemberName ? ` · ${visit.teamMemberName}` : ""}</span>
            {[0,1,2].map((slot) => <span key={slot} style={{ color: dartName(darts[slot]) === "BULL50" ? "#ff6b79" : dartName(darts[slot]) === "BULL25" ? "#62e8a3" : "#a8b1bc", fontWeight: 900 }}>{dartName(darts[slot])}</span>)}
            <strong style={{ textAlign: "right", color: "#fff" }}>{total}</strong>
          </div>;
        })}
      </div> : <div style={{ color: "#aeb2c3", fontSize: 12 }}>Aucun log détaillé disponible pour cette partie.</div>}
    </section>
  </>;
}


function OriginalPartyModeSummaryTables({ mode, rec, rows, accent }: { mode: "pendu" | "menteur" | "crados" | "fifty_one_by_five" | "looper" | "call_three" | "steeplechase"; rec: any; rows: any[]; accent: string }) {
  const sum = (key: string) => rows.reduce((total, row) => total + num(row?.raw?.[key]), 0);
  const cfg = pick(rec?.summary?.config, rec?.payload?.config, rec?.game, {}) || {};
  const rules = cfg?.rules || {};
  const modeStats = mode === "pendu"
    ? [
        ["Défis posés", sum("challengesSet")],
        ["Défis réussis", sum("challengesPassed")],
        ["Défis ratés", sum("challengesFailed")],
        ["Défis du meneur réussis", sum("callerSuccesses")],
        ["Copies réussies", sum("copySuccesses")],
        ["Erreurs prises", sum("errorsTaken")],
        ["Éliminations", sum("eliminations")],
        ["Meilleure série", Math.max(0, ...rows.map((r) => num(r?.raw?.bestSuccessStreak)))],
        ["Best volée", Math.max(0, ...rows.map((r) => num(r?.raw?.bestVisit)))],
      ]
    : mode === "menteur"
      ? [
          ["Enchères", sum("raises")],
          ["Ouvertures", sum("openingBids")],
          ["Appels MENTEUR", sum("liarCalls")],
          ["Appels gagnés", sum("successfulCalls")],
          ["Appels perdus", sum("failedCalls")],
          ["Contrats prouvés", sum("contractsProven")],
          ["Mensonges démasqués", sum("liesCaught")],
          ["Vies perdues", sum("livesLost")],
          ["Plus haute enchère", Math.max(0, ...rows.map((r) => num(r?.raw?.maxBid)))],
          ["Meilleure série preuve", Math.max(0, ...rows.map((r) => num(r?.raw?.bestProofStreak)))],
          ["Best volée", Math.max(0, ...rows.map((r) => num(r?.raw?.bestVisit)))],
        ]
      : mode === "crados"
        ? [
            ["Couches posées", sum("layersPlaced")],
            ["Secteurs contaminés", sum("sectorsClaimed")],
            ["Secteurs volés", sum("sectorsStolen")],
            ["Crasse reçue", sum("dirtTaken")],
            ["Crasse lavée", sum("dirtWashed")],
            ["Volées", sum("visits")],
          ]
        : mode === "fifty_one_by_five"
          ? [
              ["Volées valides", sum("validVisits")],
              ["Volées invalides", sum("invalidVisits")],
              ["Busts", sum("busts")],
              ["Points bruts", sum("rawPoints")],
              ["Points ÷5", sum("quotientPoints")],
              ["Best brut", Math.max(0, ...rows.map((r) => num(r?.raw?.highestRaw)))],
            ]
          : mode === "looper"
            ? [
                ["Boucles sauvées", sum("loopsSurvived")],
                ["Cibles posées", sum("targetsSet")],
                ["Vies perdues", sum("lifeLosses")],
                ["Boucliers gagnés", sum("shieldsEarned")],
                ["Boucliers utilisés", sum("shieldsUsed")],
                ["Touches", sum("hits")],
              ]
            : mode === "call_three"
              ? [
                  ["Points", sum("points")],
                  ["Cibles réussies", sum("hits")],
                  ["Cibles ratées", sum("misses")],
                  ["Full Calls", sum("perfectRounds")],
                  ["Appels donnés", sum("callsMade")],
                  ["Volées", sum("visits")],
                ]
              : [
                  ["Étapes franchies", sum("steps")],
                  ["Haies franchies", sum("fencesCleared")],
                  ["Arrivées Bull", sum("bullFinishes")],
                  ["Touches", sum("hits")],
                  ["Ratés", sum("misses")],
                  ["Volées", sum("visits")],
                ];
  const ruleText = mode === "pendu"
    ? `${num(rules?.partsToLose, 6)} erreurs · ${String(rules?.challengeMode || "caller")} · ${String(rules?.executionMode || "strict")}`
    : mode === "menteur"
      ? `${num(rules?.lives, 5)} vies · pas ${num(rules?.raiseStep, 5)} · ${String(rules?.contractDeck || "score")}`
      : mode === "crados"
        ? `${num(rules?.dirtLimit, 10)} crasses · ${num(rules?.layersToOwn, 3)} couches · ${String(rules?.stealMode || "block")}`
        : mode === "fifty_one_by_five"
          ? `objectif ${num(rules?.target, 51)} · total divisible par ${num(rules?.divisor, 5)} · bust ${String(rules?.bustRule || "hold")}`
          : mode === "looper"
            ? `${num(rules?.lives, 5)} vies · départ ${String(rules?.startTarget || "offhand")} · bouclier ${rules?.setterShield === false ? "OFF" : "ON"}`
            : mode === "call_three"
              ? `${num(rules?.rounds, 10)} rounds · ${String(rules?.callerMode || "next")} · ordre ${rules?.orderedTargets === false ? "libre" : "strict"}`
              : `${String(rules?.direction || "clockwise")} · haies ${rules?.fencesEnabled === false ? "OFF" : "ON"} · arrivée ${String(rules?.finishBull || "any")}`;
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques de la partie</div>
      <div style={{ color: "#aeb2c3", fontSize: 11, marginBottom: 10 }}>{ruleText}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        {modeStats.map(([label, value]) => <Kpi key={String(label)} label={String(label)} value={value as any} accent={accent} />)}
      </div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Détail par joueur</div>
      <div style={{ overflowX: "auto" }}>
        {mode === "pendu" ? (
          <table style={{ width: "100%", minWidth: 980, borderCollapse: "collapse", fontSize: 11.5 }}>
            <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Manches</th><th style={th}>Erreurs</th><th style={th}>Défis</th><th style={th}>Meneur</th><th style={th}>Copies</th><th style={th}>Série</th><th style={th}>S/D/T</th><th style={th}>BULL/DBULL</th><th style={th}>MISS</th><th style={th}>Best</th><th style={th}>Flèches</th><th style={th}>Réussite</th></tr></thead>
            <tbody>{rows.map((r) => { const p = r.raw || {}; const attempts = num(p.callerAttempts) + num(p.copyAttempts); const successes = num(p.callerSuccesses) + num(p.copySuccesses); const rate = attempts > 0 ? Math.round((successes / attempts) * 1000) / 10 : 0; return <tr key={`party-mode-${r.id}`}><td style={td}>{r.name}</td><td style={td}>{num(p.legsWon ?? p.wins)}</td><td style={td}>{num(p.errorsTaken ?? p.errors)}</td><td style={td}>{num(p.challengesPassed)}/{num(p.challengesFailed)}</td><td style={td}>{num(p.callerSuccesses)}/{num(p.callerAttempts)}</td><td style={td}>{num(p.copySuccesses)}/{num(p.copyAttempts)}</td><td style={td}>{num(p.bestSuccessStreak)}</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.bulls)}/{num(p.dbulls)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{num(p.bestVisit)}</td><td style={td}>{num(p.darts)}</td><td style={td}>{rate}%</td></tr>; })}</tbody>
          </table>
        ) : mode === "menteur" ? (
          <table style={{ width: "100%", minWidth: 1080, borderCollapse: "collapse", fontSize: 11.5 }}>
            <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Manches</th><th style={th}>Enchères</th><th style={th}>Max bid</th><th style={th}>MENTEUR</th><th style={th}>Appels gagnés</th><th style={th}>Preuves</th><th style={th}>Mensonges</th><th style={th}>Série</th><th style={th}>S/D/T</th><th style={th}>BULL/DBULL</th><th style={th}>MISS</th><th style={th}>Best</th><th style={th}>Flèches</th><th style={th}>Taux preuve</th></tr></thead>
            <tbody>{rows.map((r) => { const p = r.raw || {}; const attempted = num(p.contractsAttempted); const proven = num(p.contractsProven); const rate = attempted > 0 ? Math.round((proven / attempted) * 1000) / 10 : 0; return <tr key={`party-mode-${r.id}`}><td style={td}>{r.name}</td><td style={td}>{num(p.legsWon ?? p.wins)}</td><td style={td}>{num(p.raises)}</td><td style={td}>{num(p.maxBid)}</td><td style={td}>{num(p.liarCalls)}</td><td style={td}>{num(p.successfulCalls)}</td><td style={td}>{proven}/{attempted}</td><td style={td}>{num(p.liesCaught)}</td><td style={td}>{num(p.bestProofStreak)}</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.bulls)}/{num(p.dbulls)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{num(p.bestVisit)}</td><td style={td}>{num(p.darts)}</td><td style={td}>{rate}%</td></tr>; })}</tbody>
          </table>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Flèches</th><th style={th}>{MODE_META[mode].primary}</th><th style={th}>{MODE_META[mode].secondary}</th><th style={th}>{MODE_META[mode].tertiary}</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={`party-mode-${r.id}`}><td style={td}>{r.name}</td><td style={td}>{num(pick(r.raw?.darts, r.raw?.dartsThrown), 0)}</td><td style={td}>{r.primary}</td><td style={td}>{r.secondary}</td><td style={td}>{r.tertiary}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </section>
  </>;
}


function simpleDartLabel(d: any): string {
  if (!d || d?.bed === "MISS") return "MISS";
  if (d?.bed === "IB") return "BULL50";
  if (d?.bed === "OB") return "BULL25";
  return `${String(d?.bed || "")}${num(d?.number, 0) || ""}`;
}

function CastleSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const config = pick(summary?.config, rec?.payload?.config, {}) || {};
  const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory));
  const totalDarts = rows.reduce((sum, row) => sum + num(row?.raw?.darts), 0);
  const totalUseful = rows.reduce((sum, row) => sum + num(row?.raw?.usefulHits), 0);
  const totalBuilds = rows.reduce((sum, row) => sum + num(row?.raw?.builds), 0);
  const totalDamage = rows.reduce((sum, row) => sum + num(row?.raw?.damage), 0);
  const accuracy = totalDarts > 0 ? (totalUseful / totalDarts) * 100 : 0;
  const bestImpact = rows.reduce((best, row) => Math.max(best, num(row?.raw?.bestImpactVisit)), 0);
  const bestStreak = rows.reduce((best, row) => Math.max(best, num(row?.raw?.bestUsefulStreak)), 0);
  const targetBricks = num(pick(summary?.targetBricks, config?.rules?.targetBricks), 15);
  const attacks = pick(config?.rules?.attacksEnabled, true) !== false;
  const assignment = String(pick(config?.rules?.numberAssignment, "random")) === "offhand" ? "Main opposée" : "Aléatoire";
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bilan des châteaux</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Objectif" value={`${targetBricks} briques`} accent={accent} />
        <Kpi label="Briques construites" value={totalBuilds} accent="#ffd166" />
        <Kpi label="Dégâts infligés" value={totalDamage} accent="#ff6b55" />
        <Kpi label="Touches utiles" value={`${totalUseful}/${totalDarts}`} accent="#5ce6a8" />
        <Kpi label="Précision utile" value={`${Math.round(accuracy * 10) / 10}%`} accent="#5ce6a8" />
        <Kpi label="Best impact / volée" value={bestImpact} accent="#ffd166" />
        <Kpi label="Meilleure série utile" value={bestStreak} accent="#55c7ff" />
        <Kpi label="Attaques" value={attacks ? "ACTIVES" : "OFF"} accent={attacks ? "#ff6b55" : "#aeb2c3"} />
        <Kpi label="Attribution" value={assignment} accent="#55c7ff" />
        <Kpi label="Manches à gagner" value={num(config?.seriesWins, 1)} accent="#f5f7fb" />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bâtisseurs & assaillants</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 1030, borderCollapse: "collapse", fontSize: 11.5 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Secteur</th><th style={th}>Manches</th><th style={th}>Briques</th><th style={th}>Dégâts</th><th style={th}>Touches utiles</th><th style={th}>Best impact</th><th style={th}>Série</th><th style={th}>S/D/T</th><th style={th}>MISS</th><th style={th}>BULL/DBULL</th><th style={th}>Flèches</th><th style={th}>Préc.</th></tr></thead>
        <tbody>{rows.map((row: any) => { const p = row.raw || {}; const darts = num(p.darts); const useful = num(p.usefulHits); const pct = darts > 0 ? useful / darts * 100 : 0; return <tr key={`castle-${row.id}`}><td style={td}>{row.name}</td><td style={td}>{num(p.target) || "—"}</td><td style={td}>{num(p.wins ?? p.legsWon)}</td><td style={td}>{num(p.builds)}</td><td style={td}>{num(p.damage)}</td><td style={td}>{useful}</td><td style={td}>{num(p.bestImpactVisit)}</td><td style={td}>{num(p.bestUsefulStreak)}</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{num(p.bulls)}/{num(p.dbulls)}</td><td style={td}>{darts}</td><td style={td}>{Math.round(pct * 10) / 10}%</td></tr>; })}</tbody>
      </table></div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Journal des volées</div>
      <div style={{ display: "grid", gap: 7 }}>{visits.length ? [...visits].reverse().slice(0, 80).map((visit: any, index: number) => {
        const row = rows.find((r: any) => String(r.id) === String(visit?.playerId));
        const deltas = Object.keys(visit?.after || {}).map((id) => num(visit?.after?.[id]) - num(visit?.before?.[id])).filter((v) => v !== 0);
        return <div key={String(visit?.id || index)} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{row?.name || "Joueur"} · M{num(visit?.leg, 1)} · T{num(visit?.turn, 1)}</strong><strong style={{ color: accent }}>{asArray(visit?.darts).map(simpleDartLabel).join(" · ") || "—"}</strong></div><div style={{ color: "#9fa5b2", fontSize: 10, marginTop: 3 }}>{asArray(visit?.events).join(" · ") || (deltas.length ? "Château modifié" : "Aucun effet")}</div></div>;
      }) : <div style={{ color: "#c9c9d4" }}>Aucune volée enregistrée.</div>}</div>
    </section>
  </>;
}

function GotchaSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const config = pick(summary?.config, rec?.payload?.config, {}) || {};
  const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory));
  const targetScore = num(pick(summary?.targetScore, config?.rules?.targetScore), 301);
  const totalDarts = rows.reduce((sum, row) => sum + num(row?.raw?.darts), 0);
  const gotchas = rows.reduce((sum, row) => sum + num(row?.raw?.gotchas), 0);
  const victims = rows.reduce((sum, row) => sum + num(row?.raw?.victims), 0);
  const busts = rows.reduce((sum, row) => sum + num(row?.raw?.busts), 0);
  const bestVisit = rows.reduce((best, row) => Math.max(best, num(row?.raw?.bestVisit)), 0);
  const highestScore = rows.reduce((best, row) => Math.max(best, num(row?.raw?.highestScore)), 0);
  const exactFinishes = rows.reduce((sum, row) => sum + num(row?.raw?.exactFinishes), 0);
  const outMode = ({ straight: "STRAIGHT OUT", double: "DOUBLE OUT", master: "MASTER OUT" } as any)[String(config?.rules?.outMode)] || "STRAIGHT OUT";
  const bustRule = String(config?.rules?.bustRule || "turn") === "zero" ? "Retour à 0" : "Volée annulée";
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bilan GOTCHA</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Cible" value={targetScore} accent={accent} />
        <Kpi label="GOTCHA" value={gotchas} accent="#ff9b31" />
        <Kpi label="Victimes remises à 0" value={victims} accent="#ff5b55" />
        <Kpi label="BUST" value={busts} accent="#ff5b55" />
        <Kpi label="Best volée" value={bestVisit} accent="#5ce6a8" />
        <Kpi label="Plus haut score" value={highestScore} accent="#ffd166" />
        <Kpi label="Finishes exacts" value={exactFinishes} accent="#5ce6a8" />
        <Kpi label="Total flèches" value={totalDarts} accent="#55c7ff" />
        <Kpi label="Sortie" value={outMode} accent="#ffd166" />
        <Kpi label="Règle BUST" value={bustRule} accent="#f5f7fb" />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques joueurs</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 1050, borderCollapse: "collapse", fontSize: 11.5 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Score final</th><th style={th}>Manches</th><th style={th}>GOTCHA</th><th style={th}>Victimes</th><th style={th}>BUST</th><th style={th}>Points</th><th style={th}>Best</th><th style={th}>Max score</th><th style={th}>Finishes</th><th style={th}>S/D/T</th><th style={th}>Bull/DBull</th><th style={th}>MISS</th><th style={th}>Flèches</th></tr></thead>
        <tbody>{rows.map((row: any) => { const p = row.raw || {}; return <tr key={`gotcha-${row.id}`}><td style={td}>{row.name}</td><td style={td}>{num(p.score)}</td><td style={td}>{num(p.wins ?? p.legsWon)}</td><td style={td}>{num(p.gotchas)}</td><td style={td}>{num(p.victims)}</td><td style={td}>{num(p.busts)}</td><td style={td}>{num(p.points)}</td><td style={td}>{num(p.bestVisit)}</td><td style={td}>{num(p.highestScore)}</td><td style={td}>{num(p.exactFinishes)}</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.bulls)}/{num(p.dbulls)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{num(p.darts)}</td></tr>; })}</tbody>
      </table></div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Journal des volées</div>
      <div style={{ display: "grid", gap: 7 }}>{visits.length ? [...visits].reverse().slice(0, 100).map((visit: any, index: number) => {
        const row = rows.find((r: any) => String(r.id) === String(visit?.playerId));
        const victimsCount = asArray(visit?.gotchaVictimIds).length;
        return <div key={String(visit?.id || index)} style={{ padding: 9, borderRadius: 13, background: visit?.bust ? "rgba(255,80,80,.055)" : victimsCount ? `${accent}14` : "rgba(255,255,255,.035)", border: `1px solid ${visit?.bust ? "#ff5b5555" : victimsCount ? accent + "55" : "rgba(255,255,255,.08)"}` }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{row?.name || "Joueur"} · M{num(visit?.leg, 1)} · R{num(visit?.round, 1)}</strong><strong style={{ color: visit?.bust ? "#ff5b55" : victimsCount ? accent : "#5ce6a8" }}>{num(visit?.startScore)} → {num(visit?.endScore)}</strong></div><div style={{ marginTop: 3, color: "#d7dbe5", fontSize: 10 }}>{asArray(visit?.darts).map(simpleDartLabel).join(" · ") || "—"} · volée {num(visit?.visitScore)}{visit?.bust ? " · BUST" : victimsCount ? ` · GOTCHA ×${victimsCount}` : ""}</div><div style={{ color: "#9fa5b2", fontSize: 10, marginTop: 2 }}>{asArray(visit?.events).join(" · ") || "Aucun effet spécial"}</div></div>;
      }) : <div style={{ color: "#c9c9d4" }}>Aucune volée enregistrée.</div>}</div>
    </section>
  </>;
}

function HareHoundsSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const config = pick(summary?.config, rec?.payload?.config, {}) || {};
  const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory));
  const totalDarts = rows.reduce((sum, row) => sum + num(row?.raw?.darts), 0);
  const validHits = rows.reduce((sum, row) => sum + num(row?.raw?.validHits), 0);
  const steps = rows.reduce((sum, row) => sum + num(row?.raw?.steps), 0);
  const catches = rows.reduce((sum, row) => sum + num(row?.raw?.catches), 0);
  const escapes = rows.reduce((sum, row) => sum + num(row?.raw?.escapes), 0);
  const accuracy = totalDarts > 0 ? validHits / totalDarts * 100 : 0;
  const bestVisitSteps = rows.reduce((best, row) => Math.max(best, num(row?.raw?.bestVisitSteps)), 0);
  const bestHitStreak = rows.reduce((best, row) => Math.max(best, num(row?.raw?.bestHitStreak)), 0);
  const direction = String(config?.rules?.direction || "clockwise") === "counter" ? "ANTI-HORAIRE" : "HORAIRE";
  const zone = String(config?.rules?.targetZone || "any") === "double" ? "DOUBLES" : String(config?.rules?.targetZone || "any") === "triple" ? "TRIPLES" : "S / D / T";
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bilan de la poursuite</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Départ Lièvre" value={num(config?.rules?.hareStart, 20)} accent="#ffd166" />
        <Kpi label="Départ Limier" value={num(config?.rules?.houndStart, 5)} accent="#55c7ff" />
        <Kpi label="Étapes" value={steps} accent={accent} />
        <Kpi label="Captures" value={catches} accent="#55c7ff" />
        <Kpi label="Évasions" value={escapes} accent="#ffd166" />
        <Kpi label="Précision" value={`${Math.round(accuracy * 10) / 10}%`} accent="#5ce6a8" />
        <Kpi label="Best volée" value={`${bestVisitSteps} étape${bestVisitSteps > 1 ? "s" : ""}`} accent="#ffd166" />
        <Kpi label="Meilleure série" value={bestHitStreak} accent="#55c7ff" />
        <Kpi label="Sens" value={direction} accent="#f5f7fb" />
        <Kpi label="Zone valide" value={zone} accent="#f5f7fb" />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Lièvres & limiers</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 1010, borderCollapse: "collapse", fontSize: 11.5 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Manches</th><th style={th}>Étapes</th><th style={th}>Captures</th><th style={th}>Évasions</th><th style={th}>Touches</th><th style={th}>Best volée</th><th style={th}>Série</th><th style={th}>S/D/T</th><th style={th}>MISS</th><th style={th}>Flèches</th><th style={th}>Préc.</th><th style={th}>Secteur final</th></tr></thead>
        <tbody>{rows.map((row: any) => { const p = row.raw || {}; const darts = num(p.darts); const hits = num(p.validHits); const pct = darts > 0 ? hits / darts * 100 : 0; return <tr key={`hare-${row.id}`}><td style={td}>{row.name}</td><td style={td}>{num(p.wins ?? p.legsWon)}</td><td style={td}>{num(p.steps)}</td><td style={td}>{num(p.catches)}</td><td style={td}>{num(p.escapes)}</td><td style={td}>{hits}</td><td style={td}>{num(p.bestVisitSteps)}</td><td style={td}>{num(p.bestHitStreak)}</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{darts}</td><td style={td}>{Math.round(pct * 10) / 10}%</td><td style={td}>{num(p.currentSegment) || "—"}</td></tr>; })}</tbody>
      </table></div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Journal de la poursuite</div>
      <div style={{ display: "grid", gap: 7 }}>{visits.length ? [...visits].reverse().slice(0, 100).map((visit: any, index: number) => {
        const row = rows.find((r: any) => String(r.id) === String(visit?.playerId));
        const role = String(visit?.role) === "hare" ? "🐇 LIÈVRE" : "🐕 LIMIER";
        return <div key={String(visit?.id || index)} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{row?.name || "Joueur"} · {role} · M{num(visit?.leg, 1)}</strong><strong style={{ color: num(visit?.steps) > 0 ? accent : "#aeb2c3" }}>{num(visit?.startSegment)} → {num(visit?.endSegment)} · +{num(visit?.steps)}</strong></div><div style={{ color: "#d7dbe5", fontSize: 10, marginTop: 3 }}>{asArray(visit?.darts).map(simpleDartLabel).join(" · ") || "—"}</div><div style={{ color: "#9fa5b2", fontSize: 10, marginTop: 2 }}>{asArray(visit?.events).join(" · ") || "Aucune progression"}</div></div>;
      }) : <div style={{ color: "#c9c9d4" }}>Aucune volée enregistrée.</div>}</div>
    </section>
  </>;
}

function DartsPokerSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const match = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const rounds = resolveDartsPokerRounds(rec);
  const visits = resolveDartsPokerVisits(rec);
  const contractsEnabled = pick(rec?.payload?.config?.contractsEnabled, summary?.contractsEnabled, true) !== false;
  const pokerRows = rows.map((row: any) => {
    const snapshot = resolveDartsPokerStateStats(rec, String(row.id));
    const base = { ...(snapshot || {}), ...(row.raw || {}) };
    const metrics = deriveDartsPokerPlayerMetrics({ playerId: String(row.id), stats: base, rounds, visits, contractsEnabled });
    return { ...row, raw: { ...base, ...metrics } };
  });
  const suit = (value: any) => ({ S: "♠", H: "♥", D: "♦", C: "♣" } as any)[String(value || "")] || "";
  const rank = (value: any) => ({ 11: "J", 12: "Q", 13: "K", 14: "A" } as any)[Number(value)] || String(value || "");
  const cardLabel = (c: any) => c?.joker ? "JOKER" : `${rank(c?.rank)}${suit(c?.suit)}`;
  const sum = (key: string) => pokerRows.reduce((total, row) => total + num(row?.raw?.[key]), 0);
  const totalHands = sum("handsPlayed"), handsWon = sum("handsWon"), handsTied = sum("handsTied");
  const choices = sum("choicesUsed"), choicesEarned = sum("choicesEarned"), exchanges = sum("exchangesUsed"), exchangesEarned = sum("exchangesEarned");
  const jokers = sum("jokers"), cards = sum("cardsCollected"), marketCards = sum("marketCards"), autoDraws = sum("autoDraws"), powerCards = sum("powerCards");
  const points = sum("points") || sum("roundPoints"), contracts = sum("contractHits"), contractAttempts = sum("contractsAttempted"), contractBonus = sum("contractBonusPoints");
  const darts = sum("darts"), hits = sum("hits"), misses = sum("misses"), powersUsed = choices + exchanges, powersEarned = choicesEarned + exchangesEarned;
  const pctText = (a:any,b?:any) => b === undefined ? `${pokerRound1(num(a))}%` : num(b)>0 ? `${pokerRound1(num(a)/num(b)*100)}%` : "0%";
  const fmt = (value:any,digits=1) => { const nValue=num(value); return Number.isInteger(nValue)?String(nValue):nValue.toFixed(digits); };
  const categories = [
    ["Carte haute","highCardHands"],["Paire","pairs"],["Double paire","twoPairs"],["Brelan","threeOfAKinds"],["Suite","straights"],["Couleur","flushes"],["Full","fullHouses"],["Carré","fourOfAKinds"],["Quinte flush","straightFlushes"],["Royale","royalFlushes"],
  ];
  const pokerAwardWinner = (metric: (row: any) => number) => [...pokerRows].sort((a: any, b: any) => metric(b) - metric(a))[0] || null;
  const matchAwards: Array<{ label: string; badgeId: DartsPokerBadgeId; color: string; row: any; value: (row: any) => string }> = [
    { label: "SHARK DE LA TABLE", badgeId: "shark", color: "#f6c256", row: pokerAwardWinner((r) => num(r?.raw?.points)), value: (r) => `${fmt(r?.raw?.points)} pts` },
    { label: "TIREUR D'ÉLITE", badgeId: "sniper", color: "#5ce6a8", row: pokerAwardWinner((r) => num(r?.raw?.accuracy)), value: (r) => pctText(r?.raw?.accuracy) },
    { label: "CHASSEUR DE CONTRATS", badgeId: "contract_master", color: "#e83a43", row: pokerAwardWinner((r) => num(r?.raw?.contractHits)), value: (r) => `${fmt(r?.raw?.contractHits)}/${fmt(r?.raw?.contractsAttempted)}` },
    { label: "MAÎTRE DES POUVOIRS", badgeId: "power_player", color: "#ff63b8", row: pokerAwardWinner((r) => num(r?.raw?.powerUseRate)), value: (r) => pctText(r?.raw?.powerUseRate) },
    { label: "LUCKY JOKER", badgeId: "joker_master", color: "#55c7ff", row: pokerAwardWinner((r) => num(r?.raw?.jokers)), value: (r) => `${fmt(r?.raw?.jokers)} joker(s)` },
    { label: "MAÎTRE DE LA TABLE", badgeId: "table_leader", color: "#55c7ff", row: pokerAwardWinner((r) => num(r?.raw?.leadRounds)), value: (r) => `${fmt(r?.raw?.leadRounds)} manche(s)` },
    { label: "CLOSER", badgeId: "closer", color: "#5ce6a8", row: pokerAwardWinner((r) => Number(Boolean(r?.raw?.closingRoundWin)) * 1000 + num(r?.raw?.lastThreePoints)), value: (r) => `${fmt(r?.raw?.lastThreePoints)} pts · fin` },
  ];
  const bestHands = pokerRows.map((row: any) => {
    const roundRows = rounds.flatMap((round: any) => asArray(round?.rows).filter((item: any) => String(item?.playerId) === String(row.id)).map((item: any) => ({ round, item })));
    const best = roundRows.sort((a: any, b: any) => num(b?.item?.evaluation?.score) - num(a?.item?.evaluation?.score))[0] || null;
    return { row, best };
  }).filter((entry: any) => entry.best);
  const sectorMaps = pokerRows.map((row: any) => ({ row, sectors: deriveDartsPokerSectorHeatmap(row.raw || {}) }));
  const matchStory = deriveDartsPokerMatchStory(rounds);
  const savedBadgeUnlocks = asArray(pick(summary?.newBadgeUnlocks, summary?.dartsPokerProgress?.unlocks, rec?.payload?.newBadgeUnlocks, rec?.payload?.dartsPokerProgress?.unlocks, []));
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Table de poker · statistiques complètes</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Manches jouées" value={num(pick(summary?.roundsPlayed, rounds.length), rounds.length)} accent={accent} />
        <Kpi label="Mains évaluées" value={totalHands || num(match?.totalHands)} accent="#f5f7fb" />
        <Kpi label="Mains gagnées" value={handsWon} accent="#5ce6a8" />
        <Kpi label="Égalités" value={handsTied} accent="#55c7ff" />
        <Kpi label="Total fléchettes" value={darts || num(match?.totalDarts)} accent="#55c7ff" />
        <Kpi label="Précision table" value={pctText(hits,darts)} accent="#5ce6a8" />
        <Kpi label="MISS" value={misses} accent="#e83a43" />
        <Kpi label="Cartes collectées" value={cards || num(match?.cardsCollected)} accent="#55c7ff" />
        <Kpi label="Marché" value={marketCards} accent="#55c7ff" />
        <Kpi label="Auto-draw" value={autoDraws} accent="#aeb2c3" />
        <Kpi label="Via pouvoirs" value={powerCards} accent="#ff63b8" />
        <Kpi label="Jokers" value={jokers} accent="#e83a43" />
        <Kpi label="Pouvoirs utilisés" value={`${powersUsed}/${powersEarned}`} accent="#ff63b8" />
        <Kpi label="Points distribués" value={points || num(match?.totalPoints)} accent="#f6c256" />
        <Kpi label="Contrats" value={`${contracts}/${contractAttempts}`} accent="#5ce6a8" />
        <Kpi label="Bonus contrats" value={`+${contractBonus}`} accent="#f6c256" />
      </div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Lecture du match · leadership & comeback</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Changements leader" value={num(matchStory?.leadChanges)} accent="#55c7ff" />
        <Kpi label="Leaders différents" value={num(matchStory?.uniqueLeaders)} accent="#f6c256" />
        <Kpi label="Plus grosse avance" value={`${num(matchStory?.largestLead)} pt`} accent="#5ce6a8" />
        <Kpi label="Marge finale" value={`${num(matchStory?.finalMargin)} pt`} accent="#f6c256" />
        <Kpi label="Comeback vainqueur" value={`${num(matchStory?.winnerMaxDeficit)} pt`} accent="#ff9b52" />
        <Kpi label="Manche décisive" value={num(matchStory?.decisiveRound) || "—"} accent="#e83a43" />
      </div>
    </section>
    {savedBadgeUnlocks.length ? <section style={card(accent)}>
      <div style={sectionTitle("#f6c256")}>Badges débloqués pendant cette partie</div>
      <div style={{ color: "#9097a8", fontSize: 9, marginBottom: 8 }}>Ces badges ont été réellement débloqués lors de cette partie et sont conservés dans son historique.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 8 }}>
        {savedBadgeUnlocks.map((unlock: any, index: number) => {
          const row = pokerRows.find((item: any) => String(item.id) === String(unlock?.playerId));
          return <div key={`${unlock?.playerId}-${unlock?.badgeId}-${index}`} style={{ padding: 8, borderRadius: 14, display: "grid", gridTemplateColumns: "70px minmax(0,1fr)", gap: 9, alignItems: "center", background: "rgba(246,194,86,.055)", border: "1px solid rgba(246,194,86,.30)" }}>
            <div style={{ width: 70, height: 70, borderRadius: 14, overflow: "hidden", display: "grid", placeItems: "center", background: "rgba(255,255,255,.025)" }}><DartsPokerBadge id={unlock?.badgeId as DartsPokerBadgeId} size="100%" /></div>
            <div style={{ minWidth: 0 }}><div style={{ color: "#f6c256", fontSize: 8.5, fontWeight: 1100 }}>{unlock?.detail || "Badge Darts Poker débloqué"}</div><div style={{ color: "#fff", fontSize: 11, fontWeight: 1000, marginTop: 2 }}>{row?.name || unlock?.playerName || "Joueur"}</div><div style={{ color: "#8f96a8", fontSize: 8, marginTop: 3 }}>{num(unlock?.current).toFixed(num(unlock?.target) === 75 ? 1 : 0)} / {num(unlock?.target)}{num(unlock?.target) === 75 ? "%" : ""}</div></div>
          </div>;
        })}
      </div>
    </section> : null}
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Distinctions de la partie</div>
      <div style={{ color: "#9097a8", fontSize: 9, marginBottom: 8 }}>Les trophées visuels reprennent les performances marquantes de cette partie Darts Poker.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 8 }}>
        {matchAwards.map((award) => { const row = award.row; return <div key={award.label} style={{ padding: 8, borderRadius: 14, display: "grid", gridTemplateColumns: "66px minmax(0,1fr)", gap: 8, alignItems: "center", background: `${award.color}0b`, border: `1px solid ${award.color}3d` }}>
          <div style={{ width: 66, height: 66, borderRadius: 13, display: "grid", placeItems: "center", overflow: "hidden", background: "rgba(255,255,255,.025)", border: `1px solid ${award.color}33` }}><DartsPokerBadge id={award.badgeId} size="100%" /></div>
          <div style={{ minWidth: 0 }}><div style={{ color: award.color, fontSize: 8, fontWeight: 1000 }}>{award.label}</div><div style={{ color: "#fff", fontSize: 11, fontWeight: 1000, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row?.name || "—"}</div><div style={{ color: "#9ca3b5", fontSize: 8.5, marginTop: 2 }}>{award.value(row)}</div></div>
        </div>; })}
      </div>
    </section>
    {bestHands.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Meilleures mains · deck MSS Signature</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 8 }}>
        {bestHands.map(({ row, best }: any) => <div key={`best-${row.id}`} style={{ padding: 9, borderRadius: 14, background: "rgba(255,255,255,.025)", border: `1px solid ${accent}33` }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}><strong style={{ color: "#fff" }}>{row.name}</strong><span style={{ color: accent, fontSize: 9, fontWeight: 1000 }}>{best?.item?.evaluation?.label || "—"}</span></div>
          <div style={{ color: "#8f96a8", fontSize: 8, marginTop: 2 }}>Manche {num(best?.round?.round, 1)} · +{num(best?.item?.pointsAwarded)} pt</div>
          <div style={{ display: "flex", gap: 4, overflowX: "auto", marginTop: 7, paddingBottom: 2 }}>{asArray(best?.item?.bestFive).map((cardValue: any, index: number) => <DartsPokerCard key={`${cardValue?.id || index}-${index}`} card={cardValue} size="mini" />)}</div>
        </div>)}
      </div>
    </section> : null}
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Cartographie des secteurs · 1 à 20</div>
      <div style={{ display: "grid", gap: 9 }}>
        {sectorMaps.map(({ row, sectors }: any) => { const maxHits = Math.max(1, ...sectors.map((sector: any) => num(sector.total))); return <div key={`sector-map-${row.id}`}>
          <div style={{ color: "#fff", fontWeight: 1000, marginBottom: 5 }}>{row.name}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(10,minmax(0,1fr))", gap: 4 }}>{sectors.map((sector: any) => { const intensity = Math.min(1, num(sector.total) / maxHits); return <div key={sector.sector} style={{ padding: "5px 2px", textAlign: "center", borderRadius: 9, border: `1px solid ${num(sector.total) ? accent : "rgba(255,255,255,.08)"}44`, background: num(sector.total) ? `rgba(246,194,86,${.04 + intensity * .16})` : "rgba(255,255,255,.02)" }}><div style={{ color: "#fff", fontSize: 8, fontWeight: 1000 }}>{sector.sector}</div><div style={{ color: accent, fontSize: 8 }}>{num(sector.total)}</div><div style={{ color: "#7f8799", fontSize: 6 }}>S{num(sector.singles)} D{num(sector.doubles)} T{num(sector.triples)}</div></div>; })}</div>
        </div>; })}
      </div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Tableau complet des joueurs</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 2600, borderCollapse: "collapse", fontSize: 10 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}>{["Joueur","Rang","Points","Mains","V","Égal.","Win %","Podiums","Rang moy.","Contrats","Contrat %","Bonus","Darts","Hits","Préc.","S","D","T","Bull","DB","MISS","Série hit","Segment fav.","Cartes","Marché","Auto","Pouvoir","Joker","Choix E/U","Éch. E/U","Pouvoir %","Best","Force moy.","Fortes","Premium","Rang carte","Couleur","Pts/main","Pts/dart"].map((label)=><th key={label} style={th}>{label}</th>)}</tr></thead>
        <tbody>{pokerRows.map((row: any) => { const p=row.raw||{}; return <tr key={`poker-${row.id}`}>
          <td style={td}><b>{row.name}</b></td><td style={td}>#{row.rank||"—"}</td><td style={{...td,color:"#f6c256",fontWeight:900}}>{fmt(p.points)}</td><td style={td}>{fmt(p.handsPlayed)}</td><td style={td}>{fmt(p.handsWon)}</td><td style={td}>{fmt(p.handsTied)}</td><td style={td}>{pctText(p.handWinRate)}</td><td style={td}>{fmt(p.podiums)}</td><td style={td}>{p.averageRoundRank?fmt(p.averageRoundRank):"—"}</td>
          <td style={td}>{fmt(p.contractHits)}/{fmt(p.contractsAttempted)}</td><td style={td}>{pctText(p.contractSuccessRate)}</td><td style={td}>+{fmt(p.contractBonusPoints)}</td><td style={td}>{fmt(p.darts)}</td><td style={td}>{fmt(p.hits)}</td><td style={{...td,color:"#5ce6a8"}}>{pctText(p.accuracy)}</td><td style={td}>{fmt(p.singles)}</td><td style={td}>{fmt(p.doubles)}</td><td style={td}>{fmt(p.triples)}</td><td style={td}>{fmt(p.bulls)}</td><td style={td}>{fmt(p.dbulls)}</td><td style={td}>{fmt(p.misses)}</td><td style={td}>{fmt(p.bestHitStreak)}</td><td style={td}>{p.favoriteSegment} ×{fmt(p.favoriteSegmentHits)}</td>
          <td style={td}>{fmt(p.cardsCollected)}</td><td style={td}>{fmt(p.marketCards)}</td><td style={td}>{fmt(p.autoDraws)}</td><td style={td}>{fmt(p.powerCards)}</td><td style={td}>{fmt(p.jokers)}</td><td style={td}>{fmt(p.choicesEarned)}/{fmt(p.choicesUsed)}</td><td style={td}>{fmt(p.exchangesEarned)}/{fmt(p.exchangesUsed)}</td><td style={td}>{pctText(p.powerUseRate)}</td><td style={{...td,color:"#f6c256"}}>{String(p.bestHandLabel||"—")}</td><td style={td}>{fmt(p.averageCategoryRank)}/9</td><td style={td}>{fmt(p.strongHands)} ({pctText(p.strongHandRate)})</td><td style={td}>{fmt(p.premiumHands)} ({pctText(p.premiumHandRate)})</td><td style={td}>{p.favoriteCardRank} ×{fmt(p.favoriteCardRankCount)}</td><td style={td}>{p.favoriteCardSuit} ×{fmt(p.favoriteCardSuitCount)}</td><td style={td}>{fmt(p.pointsPerHand,2)}</td><td style={td}>{fmt(p.pointsPerDart,3)}</td>
        </tr>; })}</tbody>
      </table></div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Répartition des combinaisons par joueur</div>
      <div style={{ overflowX:"auto" }}><table style={{ width:"100%", minWidth:1050, borderCollapse:"collapse", fontSize:10 }}><thead><tr style={{color:accent,textAlign:"left"}}><th style={th}>Joueur</th>{categories.map(([label])=><th key={label} style={th}>{label}</th>)}</tr></thead><tbody>{pokerRows.map((row:any)=><tr key={`cats-${row.id}`}><td style={td}><b>{row.name}</b></td>{categories.map(([label,key])=><td key={key} style={td}>{num(row.raw?.[key])}</td>)}</tr>)}</tbody></table></div>
    </section>
    {rounds.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Showdowns manche par manche</div>
      <div style={{ display: "grid", gap: 7 }}>{rounds.map((round: any, index: number) => <div key={String(round?.round || index)} style={{ padding: 10, borderRadius: 14, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.09)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><div><strong style={{ color: accent }}>MANCHE {num(round?.round, index + 1)}</strong>{round?.contract ? <div style={{ color: "#f6c256", fontSize: 9, marginTop: 2 }}>CONTRAT · {round.contract.label}</div> : null}</div><strong>{asArray(round?.winnerNames).join(" / ") || asArray(round?.winnerIds).map((id:any) => pokerRows.find((r:any)=>String(r.id)===String(id))?.name || id).join(" / ") || "—"}</strong></div><div style={{ marginTop: 7, display: "grid", gap: 5 }}>{asArray(round?.rows).map((r:any) => <div key={String(r?.playerId)} style={{ display: "grid", gridTemplateColumns: "28px minmax(100px,1fr) minmax(125px,1.5fr) minmax(150px,2fr)", gap: 6, fontSize: 10, alignItems: "center" }}><b style={{ color: r?.win ? accent : "#aeb2bf" }}>#{num(r?.rank)}</b><span>{pokerRows.find((x:any)=>String(x.id)===String(r?.playerId))?.name || r?.playerName || r?.playerId}</span><div><strong style={{ color: r?.win ? "#5ce6a8" : "#fff" }}>{r?.evaluation?.label || "—"}</strong><div style={{ color: r?.contractCompleted ? "#f6c256" : "#8d94a2", fontSize: 8 }}>{r?.contractCompleted ? `CONTRAT ✓ · +${num(r?.pointsAwarded)} pt` : `+${num(r?.pointsAwarded)} pt`}</div></div><span style={{ color: "#c5cad5", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{asArray(r?.bestFive).map(cardLabel).join(" ")}</span></div>)}</div></div>)}</div>
    </section> : null}
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Journal complet des lancers</div>
      <div style={{ display: "grid", gap: 7 }}>{visits.length ? [...visits].reverse().slice(0, 120).map((visit:any,index:number) => <div key={String(visit?.id || index)} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{pokerRows.find((r:any)=>String(r.id)===String(visit?.playerId))?.name || visit?.playerName || "Joueur"} · M{num(visit?.round,1)} · L{num(visit?.visit,1)}</strong><strong style={{ color: accent }}>{asArray(visit?.labels).join(" / ") || "—"}</strong></div><div style={{ color: "#9fa5b2", fontSize: 10, marginTop: 3 }}>{asArray(visit?.events).map((event:any)=>event?.label).filter(Boolean).join(" · ") || "Aucun effet"}</div></div>) : <div style={{ color: "#c9c9d4" }}>Aucun lancer enregistré.</div>}</div>
    </section>
  </>;
}

function DartsFirefighterSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const match = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const territories = asArray(pick(summary?.finalTerritories, rec?.payload?.finalTerritories));
  const visits = asArray(pick(summary?.visits, rec?.payload?.visits, rec?.payload?.visitHistory));
  const won = Boolean(pick(summary?.won, rec?.payload?.won, false));
  const score = num(pick(summary?.score, match?.score, rec?.payload?.state?.score), 0);
  const durationMs = num(pick(summary?.durationMs, match?.durationMs), 0);
  const duration = durationMs > 0 ? (() => { const sec = Math.round(durationMs / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; })() : "—";
  const statusColor = (zone: any) => zone?.destroyed ? "#30343c" : num(zone?.fireLevel) >= 3 ? "#ff343f" : num(zone?.fireLevel) === 2 ? "#ff6b27" : num(zone?.fireLevel) === 1 ? "#ffb13c" : zone?.smoke ? "#a9afb9" : num(zone?.protection) > 0 ? "#25c9ff" : "#5ce6a8";
  const difficulty = ({ recruit: "Recrue", firefighter: "Pompier", commander: "Commandant", inferno: "Enfer" } as any)[String(summary?.difficulty || rec?.payload?.config?.difficulty)] || String(summary?.difficulty || rec?.payload?.config?.difficulty || "—");
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bilan de l’intervention</div>
      <div style={{ textAlign: "center", padding: 12, marginBottom: 10, borderRadius: 15, background: won ? "rgba(92,230,168,.08)" : "rgba(255,76,85,.08)", border: `1px solid ${won ? "#5ce6a8" : "#ff4c55"}55` }}>
        <div style={{ color: won ? "#5ce6a8" : "#ff4c55", fontWeight: 1000, fontSize: 18 }}>{won ? "✅ MISSION RÉUSSIE" : "🚨 MISSION ÉCHOUÉE"}</div>
        <div style={{ color: "#ffd76a", fontWeight: 1000, fontSize: 25, marginTop: 3 }}>{score} POINTS</div>
        <div style={{ color: "#aeb4c1", fontSize: 11 }}>{String(summary?.mapId || rec?.payload?.config?.mapId || "Carte")} · {difficulty} · {duration}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 7 }}>
        <Kpi label="Feux éteints" value={num(pick(summary?.totalExtinguished, match?.totalExtinguished))} accent="#5ce6a8" />
        <Kpi label="Feu réduit" value={num(match?.totalFireReduced)} accent="#25c9ff" />
        <Kpi label="Zones perdues" value={num(pick(summary?.totalDestroyed, match?.totalDestroyed))} accent="#ff4c55" />
        <Kpi label="Propagations" value={num(pick(summary?.totalSpread, match?.totalSpread))} accent="#ff6b27" />
        <Kpi label="Blocages" value={num(pick(summary?.propagationBlocked, match?.propagationBlocked))} accent="#25c9ff" />
        <Kpi label="Protections" value={num(match?.protectionsPlaced)} accent="#25c9ff" />
        <Kpi label="Canadairs" value={num(match?.canadairs)} accent="#ffd76a" />
        <Kpi label="Précision" value={`${num(match?.accuracy).toFixed(1)}%`} accent="#5ce6a8" />
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Contribution de la brigade</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 980, borderCollapse: "collapse", fontSize: 11 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Pompier</th><th style={th}>Score</th><th style={th}>Feu réduit</th><th style={th}>Extinctions</th><th style={th}>Blocages</th><th style={th}>Protections</th><th style={th}>Eau</th><th style={th}>Préc.</th><th style={th}>S/D/T</th><th style={th}>Bull/DB</th><th style={th}>MISS</th><th style={th}>Best</th></tr></thead>
        <tbody>{rows.map((row: any) => { const p = row.raw || {}; const darts = num(p.darts); const hits = num(p.hits); const accuracy = num(p.accuracy, darts > 0 ? (hits / darts) * 100 : 0); return <tr key={`firefighter-${row.id}`}><td style={td}>{row.name}</td><td style={td}>{num(p.score)}</td><td style={td}>{num(p.fireReduced)}</td><td style={td}>{num(p.firesExtinguished)}</td><td style={td}>{num(p.propagationBlocked)}</td><td style={td}>{num(p.protectionsPlaced)}</td><td style={td}>{num(p.waterApplied)}</td><td style={td}>{accuracy.toFixed(1)}%</td><td style={td}>{num(p.singles)}/{num(p.doubles)}/{num(p.triples)}</td><td style={td}>{num(p.bulls)}/{num(p.dbulls)}</td><td style={td}>{num(p.misses)}</td><td style={td}>{num(p.bestVisitScore)}</td></tr>; })}</tbody>
      </table></div>
    </section>

    {territories.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>État final du territoire</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(135px,1fr))", gap: 7 }}>{[...territories].sort((a,b) => num(a?.target)-num(b?.target)).map((zone: any) => { const color = statusColor(zone); const label = zone?.destroyed ? "DÉTRUIT" : num(zone?.fireLevel) > 0 ? `FEU N${num(zone.fireLevel)}` : zone?.smoke ? "FUMÉE" : num(zone?.protection) > 0 ? `PROTÉGÉ ${num(zone.protection)}` : "SAIN"; return <div key={String(zone?.id || zone?.target)} style={{ padding: 9, borderRadius: 13, background: `${color}0d`, border: `1px solid ${color}44` }}><div style={{ display: "flex", justifyContent: "space-between" }}><strong style={{ color: "#ffd76a" }}>{num(zone?.target)}</strong><span>{zone?.critical ? "⚠️" : ""}</span></div><div style={{ marginTop: 3, fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{String(zone?.name || zone?.id || "Zone")}</div><div style={{ marginTop: 2, color, fontSize: 10, fontWeight: 950 }}>{label}</div></div>; })}</div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Journal des volées</div>
      <div style={{ display: "grid", gap: 7 }}>{visits.length ? [...visits].reverse().slice(0, 40).map((visit: any, index: number) => { const row = rows.find((r:any) => String(r.id) === String(visit?.playerId)); return <div key={String(visit?.id || index)} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{row?.name || visit?.playerName || "Pompier"} · R{num(visit?.round,1)} · {asArray(visit?.labels).join(" / ") || "—"}</strong><strong style={{ color: num(visit?.score) >= 0 ? "#5ce6a8" : "#ff4c55" }}>{num(visit?.score) >= 0 ? "+" : ""}{num(visit?.score)}</strong></div><div style={{ color: "#9fa5b2", fontSize: 10, marginTop: 3 }}>{asArray(visit?.events).slice(-4).map((event:any) => event?.label).filter(Boolean).join(" · ") || "Aucun effet"}</div></div>; }) : <div style={{ color: "#c9c9d4" }}>Aucune volée enregistrée.</div>}</div>
    </section>
  </>;
}

function AttrapeMoiSummaryTables({ rec, accent }: { rec: any; accent: string }) {
  const [tab, setTab] = React.useState<"resume" | "camps" | "players" | "roles" | "legs" | "charts">("resume");
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const matchStats = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const players = asArray(pick(rec?.payload?.stats?.players, summary?.players, summary?.perPlayer, rec?.payload?.players, rec?.players));
  const entities = asArray(pick(summary?.entities, summary?.standings, rec?.payload?.stats?.entities));
  const legs = asArray(pick(summary?.legResults, rec?.payload?.legResults));
  const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory));
  const headStart = num(pick(summary?.headStart, rec?.payload?.config?.headStart), 100);
  const pursuitRounds = num(pick(summary?.pursuitRounds, rec?.payload?.config?.pursuitRounds), 10);
  const legsBestOf = num(pick(summary?.legsBestOf, rec?.payload?.config?.legsBestOf), 3);
  const setsBestOf = num(pick(summary?.setsBestOf, rec?.payload?.config?.setsBestOf), 1);
  const captures = num(matchStats?.totalCaptures, legs.filter((r: any) => String(r?.reason) === "capture").length);
  const escapes = num(matchStats?.totalEscapes, legs.filter((r: any) => String(r?.reason) === "escape").length);
  const duration = num(pick(matchStats?.durationMs, summary?.durationMs, summary?.duration), 0);
  const totalDarts = num(matchStats?.totalDarts, players.reduce((sum,p)=>sum+num(p?.darts??p?.dartsThrown),0));
  const totalPoints = num(matchStats?.totalPoints, players.reduce((sum,p)=>sum+num(p?.points??p?.score),0));
  const totalVisits = num(matchStats?.totalVisits, players.reduce((sum,p)=>sum+num(p?.visits),0));
  const avg3 = num(matchStats?.avg3, totalDarts ? (totalPoints/totalDarts)*3 : 0);
  const hitRate = num(matchStats?.hitRate, totalDarts ? ((totalDarts-players.reduce((sum,p)=>sum+num(p?.misses),0))/totalDarts)*100 : 0);
  const bestVisit = num(matchStats?.bestVisit, players.reduce((best,p)=>Math.max(best,num(p?.bestVisit)),0));
  const fmtDuration = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  const tabs = [["resume","RÉSUMÉ"],["camps","CAMPS"],["players","JOUEURS"],["roles","RÔLES"],["legs","MANCHES"],["charts","GRAPHIQUES"]] as const;
  const btn = (active:boolean,color:string):React.CSSProperties => ({minHeight:34,padding:"0 11px",borderRadius:999,border:`1px solid ${active?color:"rgba(255,255,255,.12)"}`,background:active?`${color}18`:"rgba(255,255,255,.035)",color:active?color:"rgba(255,255,255,.65)",fontWeight:1000,fontSize:9,whiteSpace:"nowrap"});
  const roleColor=(id:string)=>id==="roles"?"#ff5d9e":id==="legs"?"#42d6ff":accent;
  const barRows=(rows:Array<{label:string,value:number,color:string}>)=>{const max=Math.max(1,...rows.map(x=>x.value));return <div style={{display:"grid",gap:7}}>{rows.map(x=><div key={x.label} style={{display:"grid",gridTemplateColumns:"90px 1fr 42px",gap:7,alignItems:"center"}}><span style={{fontSize:10,color:"#aeb2bf"}}>{x.label}</span><div style={{height:9,borderRadius:999,background:"rgba(255,255,255,.06)",overflow:"hidden"}}><div style={{height:"100%",width:`${x.value/max*100}%`,background:x.color,borderRadius:999}}/></div><b style={{textAlign:"right",fontSize:11}}>{Math.round(x.value*10)/10}</b></div>)}</div>};
  const lineChart=(values:number[],color:string,label:string)=>{const clean=values.map(Number).filter(Number.isFinite);if(!clean.length)return null;const w=520,h=110,p=12,min=Math.min(0,...clean),max=Math.max(1,...clean),span=max-min||1;const pts=clean.map((v,i)=>({x:p+(clean.length===1?0:i/(clean.length-1)*(w-p*2)),y:h-p-((v-min)/span)*(h-p*2)}));const d=pts.map((q,i)=>`${i?"L":"M"}${q.x},${q.y}`).join(" ");return <div style={{padding:10,borderRadius:14,background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.08)"}}><div style={{fontSize:10,color, fontWeight:1000,marginBottom:4}}>{label}</div><svg viewBox={`0 0 ${w} ${h}`} style={{width:"100%",height:95,display:"block"}}><line x1={p} y1={h-p} x2={w-p} y2={h-p} stroke="rgba(255,255,255,.12)"/><path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{pts.map((q,i)=><circle key={i} cx={q.x} cy={q.y} r="3" fill={color}/>)}</svg></div>};

  return <>
    <section style={card(accent)}>
      <div style={{display:"flex",gap:6,overflowX:"auto",paddingBottom:2}}>{tabs.map(([id,label])=><button key={id} onClick={()=>setTab(id as any)} style={btn(tab===id,roleColor(id))}>{label}</button>)}</div>
    </section>

    {tab === "resume" ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Vue complète de la poursuite</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Score cumulé" value={totalPoints} accent="#ffd76a" />
        <Kpi label="AVG/3 match" value={avg3.toFixed(1)} accent={accent} />
        <Kpi label="Best volée" value={bestVisit || "—"} accent="#ffd76a" />
        <Kpi label="Précision" value={`${Math.round(hitRate*10)/10}%`} accent="#f5f7fb" />
        <Kpi label="Avance Fuyard" value={`${headStart} pts`} accent="#ff5d9e" />
        <Kpi label="Rounds max" value={pursuitRounds} accent="#42d6ff" />
        <Kpi label="Manches" value={`BO${legsBestOf}`} accent="#ffd76a" />
        <Kpi label="Sets" value={`BO${setsBestOf}`} accent="#ffd76a" />
        <Kpi label="Captures" value={captures} accent="#42d6ff" />
        <Kpi label="Évasions" value={escapes} accent="#ff5d9e" />
        <Kpi label="Manches jouées" value={legs.length} accent={accent} />
        <Kpi label="Flèches / Volées" value={`${totalDarts} / ${totalVisits}`} accent="#f5f7fb" />
        <Kpi label="Pts / volée" value={totalVisits ? (totalPoints/totalVisits).toFixed(1) : "—"} accent="#ffd76a" />
        <Kpi label="Capture + rapide" value={matchStats?.fastestCaptureRound ? `R${num(matchStats.fastestCaptureRound)}` : "—"} accent="#42d6ff" />
        <Kpi label="Capture moyenne" value={matchStats?.avgCaptureRound ? `R${num(matchStats.avgCaptureRound).toFixed(1)}` : "—"} accent="#42d6ff" />
        <Kpi label="Durée" value={duration ? fmtDuration(duration) : "—"} accent={accent} />
      </div>
    </section> : null}

    {tab === "camps" && entities.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Comparaison des camps</div>
      <div style={{display:"grid",gap:9}}>{entities.slice().sort((a:any,b:any)=>num(b?.winner)-num(a?.winner)).map((e:any,index:number)=>{const score=num(e?.totalPoints??e?.points??e?.score,num(e?.runnerPoints)+num(e?.chaserPoints));return <div key={String(e?.id||index)} style={{padding:11,borderRadius:15,background:"rgba(255,255,255,.035)",border:`1px solid ${e?.winner?"#ffd76a":"rgba(255,255,255,.09)"}`}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><b style={{fontSize:16}}>{String(e?.name||`Camp ${index+1}`)}{e?.winner?" 🏆":""}</b><b style={{color:"#ffd76a",fontSize:22}}>{score} pts</b></div><div style={{marginTop:8,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(100px,1fr))",gap:6}}><Kpi label="Sets" value={num(e?.setWins??e?.setsWon)} accent="#ffd76a"/><Kpi label="Manches" value={num(e?.legsWon)} accent={accent}/><Kpi label="Victoires Fuyard" value={num(e?.runnerLegWins)} accent="#ff5d9e"/><Kpi label="Victoires Chasseur" value={num(e?.chaserLegWins)} accent="#42d6ff"/><Kpi label="Captures" value={num(e?.captures)} accent="#42d6ff"/><Kpi label="Évasions" value={num(e?.escapes)} accent="#ff5d9e"/><Kpi label="Capture + rapide" value={e?.fastestCaptureRound?`R${num(e.fastestCaptureRound)}`:"—"} accent="#42d6ff"/><Kpi label="Capture moy." value={e?.avgCaptureRound?`R${num(e.avgCaptureRound).toFixed(1)}`:"—"} accent="#42d6ff"/><Kpi label="Distance max" value={num(e?.maxRunnerLead)} accent="#ff5d9e"/><Kpi label="Évasion max" value={num(e?.bestEscapeLead)} accent="#ff5d9e"/><Kpi label="Plus proche" value={e?.closestChaseGap??"—"} accent="#42d6ff"/><Kpi label="Taux rôle" value={`${num(e?.roleWinRate).toFixed(1)}%`} accent={accent}/></div></div>})}</div>
    </section> : null}

    {tab === "players" ? <section style={card(accent)}><div style={sectionTitle(accent)}>Statistiques joueurs</div><div style={{overflowX:"auto"}}><table style={{width:"100%",minWidth:1260,borderCollapse:"collapse",fontSize:11}}><thead><tr style={{color:accent,textAlign:"left"}}>{["Joueur","Score","Sets","Manches","AVG/3","Best","Pts/dart","Pts/volée","Préc.","AVG Fuyard","Best F.","AVG Chasseur","Best C.","Captures","Évasions","Darts","Volées","60+","100+","140+","180"].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead><tbody>{players.map((p:any,index:number)=><tr key={String(p?.id||index)}><td style={td}>{String(p?.name||p?.playerName||`Joueur ${index+1}`)}{p?.winner?" 🏆":""}</td><td style={td}>{num(p?.points??p?.score)}</td><td style={td}>{num(p?.setsWon)}</td><td style={td}>{num(p?.legsWon)}</td><td style={td}>{num(p?.avg3).toFixed(1)}</td><td style={td}>{num(p?.bestVisit)}</td><td style={td}>{num(p?.pointsPerDart).toFixed(1)}</td><td style={td}>{num(p?.pointsPerVisit).toFixed(1)}</td><td style={td}>{num(p?.hitRate).toFixed(1)}%</td><td style={td}>{num(p?.runnerAvg3).toFixed(1)}</td><td style={td}>{num(p?.runnerBestVisit)}</td><td style={td}>{num(p?.chaserAvg3).toFixed(1)}</td><td style={td}>{num(p?.chaserBestVisit)}</td><td style={td}>{num(p?.captureCredits)}</td><td style={td}>{num(p?.escapeCredits)}</td><td style={td}>{num(p?.darts??p?.dartsThrown)}</td><td style={td}>{num(p?.visits)}</td><td style={td}>{num(p?.visits60Plus)}</td><td style={td}>{num(p?.visits100Plus)}</td><td style={td}>{num(p?.visits140Plus)}</td><td style={td}>{num(p?.visits180)}</td></tr>)}</tbody></table></div></section> : null}

    {tab === "roles" ? <section style={card(accent)}><div style={sectionTitle(accent)}>Fuyard vs Chasseur</div><div style={{display:"grid",gap:9}}>{players.map((p:any,index:number)=><div key={String(p?.id||index)} style={{padding:10,borderRadius:14,background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.08)"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b>{String(p?.name||`Joueur ${index+1}`)}</b><span style={{color:"#ffd76a",fontWeight:1000}}>{num(p?.points)} pts</span></div><div style={{marginTop:8,display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:7}}><div style={{padding:9,borderRadius:12,background:"rgba(255,93,158,.055)",border:"1px solid rgba(255,93,158,.22)"}}><b style={{color:"#ff5d9e"}}>FUYARD</b><div style={{marginTop:6,display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}><Kpi label="AVG/3" value={num(p?.runnerAvg3).toFixed(1)} accent="#ff5d9e"/><Kpi label="Best" value={num(p?.runnerBestVisit)} accent="#ffd76a"/><Kpi label="Points" value={num(p?.runnerPoints)} accent="#fff"/></div></div><div style={{padding:9,borderRadius:12,background:"rgba(66,214,255,.055)",border:"1px solid rgba(66,214,255,.22)"}}><b style={{color:"#42d6ff"}}>CHASSEUR</b><div style={{marginTop:6,display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}><Kpi label="AVG/3" value={num(p?.chaserAvg3).toFixed(1)} accent="#42d6ff"/><Kpi label="Best" value={num(p?.chaserBestVisit)} accent="#ffd76a"/><Kpi label="Points" value={num(p?.chaserPoints)} accent="#fff"/></div></div></div></div>)}</div></section> : null}

    {tab === "legs" && legs.length ? <section style={card(accent)}><div style={sectionTitle(accent)}>Frise des manches</div><div style={{display:"grid",gap:6}}>{legs.map((r:any,index:number)=><div key={String(r?.globalLegNo||index)} style={{display:"grid",gridTemplateColumns:"70px minmax(0,1fr) auto auto",gap:8,alignItems:"center",padding:9,borderRadius:12,background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.08)"}}><div style={{color:accent,fontWeight:1000}}>S{num(r?.setNo,1)} · M{num(r?.legNo,index+1)}</div><div><div style={{fontWeight:1000}}>{String(r?.winnerName||r?.winnerEntityId||"—")} · {String(r?.reason)==="capture"?"💥 CAPTURE":"🏁 ÉVASION"}</div><div style={{color:"#9da2b4",fontSize:10}}>{String(r?.runnerName||"Fuyard")} {num(r?.runnerScore)} — {num(r?.chaserScore)} {String(r?.chaserName||"Chasseur")}</div></div><div style={{color:String(r?.reason)==="capture"?"#42d6ff":"#ff5d9e",fontWeight:1000}}>R{num(r?.pursuitRound)}</div><div style={{color:"#ffd76a",fontWeight:1000}}>{num(r?.finalDistance)>0?`+${num(r.finalDistance)}`:num(r?.finalDistance)}</div></div>)}</div></section> : null}

    {tab === "charts" ? <section style={card(accent)}><div style={sectionTitle(accent)}>Graphiques du match</div><div style={{display:"grid",gap:10}}>{lineChart(legs.map((r:any)=>num(r?.finalDistance)),"#42d6ff","Écart final par manche")}{lineChart(legs.map((r:any)=>num(r?.pursuitRound)),"#ff5d9e","Round de fin par manche")}<div style={{padding:10,borderRadius:14,background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.08)"}}><b style={{color:"#ffd76a"}}>Répartition des impacts</b><div style={{marginTop:9}}>{barRows([["Simple",players.reduce((a,p)=>a+num(p?.singles),0),"#fff"],["Double",players.reduce((a,p)=>a+num(p?.doubles),0),"#42d6ff"],["Triple",players.reduce((a,p)=>a+num(p?.triples),0),"#c967ff"],["Bull",players.reduce((a,p)=>a+num(p?.bulls),0),"#65efb4"],["DBull",players.reduce((a,p)=>a+num(p?.dbulls),0),"#ffd76a"],["Miss",players.reduce((a,p)=>a+num(p?.misses),0),"#ff667e"]].map(([label,value,color]:any)=>({label,value,color})))}</div></div><div style={{padding:10,borderRadius:14,background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.08)"}}><b style={{color:accent}}>Distribution des volées</b><div style={{marginTop:9}}>{barRows([["0",players.reduce((a,p)=>a+num(p?.zeroVisits),0),"#ff667e"],["1-39",players.reduce((a,p)=>a+num(p?.score1_39),0),"#fff"],["40-59",players.reduce((a,p)=>a+num(p?.score40_59),0),"#ffd76a"],["60-99",players.reduce((a,p)=>a+num(p?.score60_99),0),"#42d6ff"],["100-139",players.reduce((a,p)=>a+num(p?.score100_139),0),"#c967ff"],["140-179",players.reduce((a,p)=>a+num(p?.score140_179),0),"#ff5d9e"],["180",players.reduce((a,p)=>a+num(p?.score180),0),"#ffd76a"]].map(([label,value,color]:any)=>({label,value,color})))}</div></div></div></section> : null}
  </>;
}

function DartsRacerSummaryTables({ rec, accent }: { rec: any; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const matchStats = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const players = asArray(pick(rec?.payload?.stats?.players, summary?.players, summary?.perPlayer, rec?.payload?.players, rec?.players));
  const standings = asArray(pick(summary?.standings, summary?.rankings, rec?.payload?.state?.standings));
  const teams = asArray(pick(summary?.teams, rec?.payload?.teams, rec?.teams));
  const totalDarts = num(matchStats?.totalDarts, players.reduce((sum, p) => sum + num(p?.darts ?? p?.dartsThrown), 0));
  const totalHits = num(matchStats?.totalHits, players.reduce((sum, p) => sum + num(p?.hits), 0));
  const accuracy = num(matchStats?.accuracy, totalDarts ? (totalHits / totalDarts) * 100 : 0);
  const distance = num(pick(summary?.totalDistance, matchStats?.totalDistance, rec?.payload?.state?.totalDistance), 0);
  const rounds = num(pick(summary?.roundsPlayed, matchStats?.roundsPlayed), 0);
  const duration = num(pick(matchStats?.durationMs, summary?.durationMs, summary?.duration), 0);
  const style = String(pick(summary?.raceStyle, rec?.payload?.config?.raceStyle, "arcade")).toUpperCase();
  const fmtDuration = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  const sums = (key: string) => players.reduce((sum, p) => sum + num(p?.[key]), 0);

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance DARTS RACER</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Style" value={style} accent={accent} />
        <Kpi label="Piste" value={`${distance || "—"} cases`} accent={accent} />
        <Kpi label="Tours" value={num(summary?.laps, 1)} accent="#ffd76a" />
        <Kpi label="Rounds" value={rounds || "—"} accent={accent} />
        <Kpi label="Précision" value={`${Math.round(accuracy * 10) / 10}%`} accent="#65efb4" />
        <Kpi label="Touches" value={`${totalHits}/${totalDarts}`} accent={accent} />
        <Kpi label="Boosts piste" value={sums("specialBoosts")} accent="#ff63b8" />
        <Kpi label="Attaques" value={sums("attacksLanded")} accent="#ff63b8" />
        <Kpi label="Boucliers" value={sums("shieldsPicked")} accent="#ffd76a" />
        <Kpi label="Pièges" value={sums("hazards")} accent="#ff7c93" />
        <Kpi label="Collisions" value={sums("collisions")} accent={accent} />
        <Kpi label="Durée" value={duration ? fmtDuration(duration) : "—"} accent={accent} />
      </div>
    </section>

    {standings.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Classement de la course</div>
      <div style={{ display: "grid", gap: 7 }}>
        {standings.slice().sort((a:any,b:any)=>num(a?.rank,99)-num(b?.rank,99)).map((row: any, index: number) => {
          const team = teams.find((t: any) => String(t?.id) === String(row?.id));
          return <div key={String(row?.id || index)} style={{ display: "grid", gridTemplateColumns: "34px minmax(0,1fr) auto", gap: 8, alignItems: "center", padding: 9, borderRadius: 13, background: index === 0 ? `${accent}18` : "rgba(255,255,255,.04)", border: `1px solid ${index === 0 ? accent : "rgba(255,255,255,.09)"}` }}>
            <div style={{ color: index === 0 ? "#ffd76a" : "#d7d9e3", fontWeight: 1000 }}>#{num(row?.rank, index + 1)}</div>
            <div><div style={{ fontWeight: 1000 }}>{String(row?.name || team?.name || `Kart ${index + 1}`)}{index === 0 ? " 🏁" : ""}</div><div style={{ color: "#9da2b4", fontSize: 10.5 }}>Tour {num(row?.lap, 1)}/{num(summary?.laps, 1)} • {num(row?.progressPct)}%</div></div>
            <div style={{ color: accent, fontWeight: 1000, fontSize: 18 }}>{num(row?.position)}/{distance || "?"}</div>
          </div>;
        })}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques joueurs</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 1160, borderCollapse: "collapse", fontSize: 11.5 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}>{["Joueur","Rang","Case","Préc.","Darts","Distance","Best","D","T","BULL25","BULL50","Boost","Att.","Shield","Piège","Coll.","Leader"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{players.slice().sort((a:any,b:any)=>num(a?.rank,99)-num(b?.rank,99)).map((p:any,index:number)=>{const darts=num(p?.darts??p?.dartsThrown);const hits=num(p?.hits);const acc=num(p?.accuracy,darts?(hits/darts)*100:0);return <tr key={String(p?.id||index)}><td style={td}>{String(p?.name||p?.playerName||`Joueur ${index+1}`)}{p?.winner?" 🏆":""}</td><td style={td}>{num(p?.rank,index+1)}</td><td style={td}>{num(p?.position??p?.distance)}/{distance||"?"}</td><td style={td}>{Math.round(acc*10)/10}%</td><td style={td}>{darts}</td><td style={td}>{num(p?.netDistance)}</td><td style={td}>+{num(p?.bestVisitDistance)}</td><td style={td}>{num(p?.doubles)}</td><td style={td}>{num(p?.triples)}</td><td style={td}>{num(p?.bulls)}</td><td style={td}>{num(p?.dbulls)}</td><td style={td}>{num(p?.specialBoosts)}</td><td style={td}>{num(p?.attacksLanded)}</td><td style={td}>{num(p?.shieldsPicked)}</td><td style={td}>{num(p?.hazards)}</td><td style={td}>{num(p?.collisions)}</td><td style={td}>{num(p?.leadVisits)}</td></tr>})}</tbody>
      </table></div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Impacts & interactions</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 8 }}>
        <Kpi label="Singles" value={sums("singles")} accent={accent} />
        <Kpi label="Doubles" value={sums("doubles")} accent={accent} />
        <Kpi label="Triples" value={sums("triples")} accent="#ff63b8" />
        <Kpi label="BULL" value={sums("bulls")} accent="#ffd76a" />
        <Kpi label="DBULL" value={sums("dbulls")} accent="#ffd76a" />
        <Kpi label="MISS" value={sums("misses")} accent="#ff7c93" />
        <Kpi label="Bonus distance" value={`+${sums("bonusDistance")}`} accent="#65efb4" />
        <Kpi label="Distance perdue" value={`−${sums("penaltyDistance")}`} accent="#ff7c93" />
        <Kpi label="Attaque infligée" value={sums("attackDistance")} accent="#ff63b8" />
        <Kpi label="Collision infligée" value={sums("collisionDistance")} accent={accent} />
      </div>
    </section>

    {(() => {
      const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory, rec?.visits));
      const dartPts = (d: any) => d?.bed === "IB" ? 50 : d?.bed === "OB" ? 25 : d?.bed === "MISS" ? 0 : num(d?.number) * (d?.bed === "T" ? 3 : d?.bed === "D" ? 2 : 1);
      const visitDistances = visits.map((v:any)=>num(v?.netDistance));
      const visitScores = visits.map((v:any)=>asArray(v?.darts).reduce((a:number,d:any)=>a+dartPts(d),0));
      const productive = visitDistances.filter((v:number)=>v>0).length;
      const neutral = visitDistances.filter((v:number)=>v===0).length;
      const backward = visitDistances.filter((v:number)=>v<0).length;
      const perfect = visits.filter((v:any)=>asArray(v?.darts).length===3&&asArray(v?.darts).every((d:any)=>d?.bed&&d.bed!=="MISS")).length;
      const bestScore = Math.max(0,num(matchStats?.bestVisitPoints),...visitScores);
      const totalPoints = num(matchStats?.totalDartPoints,visitScores.reduce((a:number,v:number)=>a+v,0));
      const avg3d = totalDarts ? totalPoints / totalDarts * 3 : 0;
      const segmentMap:any = {};
      players.forEach((p:any)=>Object.entries(p?.hitsBySegment||{}).forEach(([k,v]:any)=>segmentMap[k]=(segmentMap[k]||0)+num(v)));
      if (!Object.keys(segmentMap).length) visits.forEach((v:any)=>asArray(v?.darts).forEach((d:any)=>{const label=d?.bed==="IB"?"DBULL":d?.bed==="OB"?"BULL":d?.bed==="MISS"?"MISS":`${d?.bed||"S"}${d?.number||""}`;segmentMap[label]=(segmentMap[label]||0)+1;}));
      const topSegments=Object.entries(segmentMap).filter(([k])=>k!=="MISS").sort((a:any,b:any)=>num(b[1])-num(a[1])).slice(0,8);
      const maxSeg=Math.max(1,...topSegments.map((x:any)=>num(x[1])));
      return <>
        <section style={card(accent)}>
          <div style={sectionTitle(accent)}>Rythme & qualité des volées</div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:8 }}>
            <Kpi label="Volées" value={visits.length || num(matchStats?.totalVisits)} accent={accent}/>
            <Kpi label="Productives" value={productive || num(matchStats?.productiveVisits)} accent="#65efb4"/>
            <Kpi label="À zéro" value={neutral || num(matchStats?.emptyVisits)} accent="#aeb3c5"/>
            <Kpi label="Recul" value={backward || num(matchStats?.backwardVisits)} accent="#ff7c93"/>
            <Kpi label="3/3 touchées" value={perfect || num(matchStats?.perfectVisits)} accent="#ffd76a"/>
            <Kpi label="Dist./volée" value={(visits.length ? (visitDistances.reduce((a:number,v:number)=>a+v,0)/Math.max(1,visitDistances.length)) : num(matchStats?.averageDistancePerVisit)).toFixed(2)} accent={accent}/>
            <Kpi label="Avg 3D" value={avg3d.toFixed(1)} accent={accent}/>
            <Kpi label="Best score" value={bestScore || "—"} accent="#ffd76a"/>
          </div>
        </section>
        {topSegments.length ? <section style={card(accent)}>
          <div style={sectionTitle(accent)}>Segments les plus touchés</div>
          <div style={{display:"grid",gap:6}}>{topSegments.map(([label,value]:any)=><div key={label} style={{display:"grid",gridTemplateColumns:"52px minmax(0,1fr) 34px",gap:7,alignItems:"center"}}><div style={{color:"#d5d8e2",fontWeight:1000,fontSize:10}}>{label}</div><div style={{height:8,borderRadius:99,overflow:"hidden",background:"rgba(255,255,255,.07)"}}><div style={{width:`${Math.min(100,num(value)/maxSeg*100)}%`,height:"100%",background:`linear-gradient(90deg,${accent}99,${accent})`}}/></div><div style={{color:accent,fontWeight:1000,fontSize:10,textAlign:"right"}}>{value}</div></div>)}</div>
        </section> : null}
        {visits.length ? <section style={card(accent)}>
          <div style={sectionTitle(accent)}>Dernières volées</div>
          <div style={{display:"grid",gap:6}}>{visits.slice(-12).reverse().map((v:any,index:number)=>{const row=players.find((p:any)=>String(p?.id||p?.playerId)===String(v?.playerId));const score=asArray(v?.darts).reduce((a:number,d:any)=>a+dartPts(d),0);const events=asArray(v?.specialEvents).map((ev:any)=>String(ev?.label||ev?.type||"")).filter(Boolean).join(" · ");return <div key={String(v?.id||index)} style={{padding:8,borderRadius:12,background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.07)"}}><div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:8}}><div style={{fontWeight:1000,fontSize:10}}>{String(row?.name||row?.playerName||v?.playerId||"Joueur")} · R{num(v?.round,1)} · {asArray(v?.labels).join(" / ")}</div><div style={{color:num(v?.netDistance)>=0?accent:"#ff7c93",fontWeight:1000}}>{num(v?.netDistance)>=0?"+":""}{num(v?.netDistance)}</div></div><div style={{marginTop:2,color:"#9096a8",fontSize:9}}>Score {score} · {num(v?.positionBefore)}→{num(v?.positionAfter)}{events?` · ${events}`:""}</div></div>})}</div>
        </section> : null}
      </>;
    })()}
  </>;
}

function ShooterSummaryTables({ rec, accent }: { rec: any; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const matchStats = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const players = asArray(pick(rec?.payload?.stats?.players, summary?.players, summary?.perPlayer, rec?.payload?.players, rec?.players));
  const standings = asArray(pick(summary?.standings, summary?.rankings, rec?.payload?.state?.standings));
  const teams = asArray(pick(summary?.teams, rec?.payload?.teams, rec?.teams));
  const sequence = asArray(pick(summary?.targetSequence, rec?.payload?.state?.sequence)).map((v: any) => num(typeof v === "object" ? pick(v?.value, v?.target) : v, 0)).filter((v) => v > 0);
  const totalDarts = num(matchStats?.totalDarts, players.reduce((sum, p) => sum + num(p?.darts ?? p?.dartsThrown), 0));
  const totalHits = num(matchStats?.totalHits, players.reduce((sum, p) => sum + num(p?.validDarts ?? p?.validHits ?? p?.targetHits), 0));
  const accuracy = num(matchStats?.accuracy, totalDarts ? (totalHits / totalDarts) * 100 : 0);
  const duration = num(pick(matchStats?.durationMs, summary?.durationMs, summary?.duration), 0);
  const fmtDuration = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  const targetLabel = (target: number) => target === 25 ? "BULL" : String(target);

  const targetAgg = new Map<number, { darts: number; hits: number; marks: number; points: number }>();
  for (const target of sequence) targetAgg.set(target, { darts: 0, hits: 0, marks: 0, points: 0 });
  for (const player of players) {
    const targetStats: any = pick(player?.targetStats, player?.rawStats?.targets, {});
    if (!targetStats || typeof targetStats !== "object") continue;
    for (const [key, raw] of Object.entries(targetStats)) {
      const target = num(key, 0); if (!target) continue;
      const stat: any = raw || {}; const cur = targetAgg.get(target) || { darts: 0, hits: 0, marks: 0, points: 0 };
      cur.darts += num(stat?.darts); cur.hits += num(pick(stat?.validDarts, stat?.hits), 0); cur.marks += num(stat?.marks); cur.points += num(stat?.points);
      targetAgg.set(target, cur);
    }
  }
  const targetRows = [...targetAgg.entries()].map(([target, stat]) => ({ target, ...stat, accuracy: stat.darts ? (stat.hits / stat.darts) * 100 : 0 }));

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance SHOOTER</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
        <Kpi label="Parcours" value={`${sequence.length || num(matchStats?.sequenceLength, 0)} cibles`} accent={accent} />
        <Kpi label="Marks / cible" value={num(pick(summary?.marksToClear, rec?.payload?.rules?.marksToClear), 0) || "—"} accent={accent} />
        <Kpi label="Précision" value={`${Math.round(accuracy * 10) / 10}%`} accent={accent} />
        <Kpi label="Touches" value={`${totalHits}/${totalDarts}`} accent={accent} />
        <Kpi label="Marks" value={num(matchStats?.totalMarks, players.reduce((sum, p) => sum + num(p?.marks), 0))} accent={accent} />
        <Kpi label="Points" value={num(matchStats?.totalPoints, players.reduce((sum, p) => sum + num(p?.pointsWon ?? p?.points), 0))} accent={accent} />
        <Kpi label="3/3 parfaits" value={num(matchStats?.perfectVisits, players.reduce((sum, p) => sum + num(p?.perfectVisits), 0))} accent={accent} />
        <Kpi label="Pénalités" value={num(matchStats?.penaltyEvents, players.reduce((sum, p) => sum + num(p?.penaltyEvents), 0))} accent={accent} />
        <Kpi label="Rounds" value={num(pick(matchStats?.roundsPlayed, summary?.roundsPlayed), 0)} accent={accent} />
        <Kpi label="Durée" value={duration ? fmtDuration(duration) : "—"} accent={accent} />
      </div>
    </section>

    {String(summary?.participantMode || rec?.payload?.config?.participantMode) === "teams" && standings.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Classement équipes</div>
      <div style={{ display: "grid", gap: 7 }}>
        {standings.map((row: any, index: number) => { const team = teams.find((t: any) => String(t?.id) === String(row?.id)); return <div key={String(row?.id || index)} style={{ display: "grid", gridTemplateColumns: "32px 1fr auto", gap: 8, alignItems: "center", padding: 9, borderRadius: 13, background: index === 0 ? `${accent}18` : "rgba(255,255,255,.04)", border: `1px solid ${index === 0 ? accent : "rgba(255,255,255,.09)"}` }}><div style={{ color: index === 0 ? accent : "#d7d9e3", fontWeight: 1000 }}>#{num(row?.rank, index + 1)}</div><div><div style={{ fontWeight: 1000 }}>{String(row?.name || team?.name || `Équipe ${index + 1}`)}</div><div style={{ color: "#9da2b4", fontSize: 10.5 }}>{num(row?.targetsCleared, 0)}/{sequence.length || "?"} cibles • {num(row?.marksOnTarget, 0)} marks en cours</div></div><div style={{ color: accent, fontWeight: 1000, fontSize: 18 }}>{num(row?.score, 0)} pts</div></div>; })}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques joueurs</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 960, borderCollapse: "collapse", fontSize: 11.5 }}>
        <thead><tr style={{ color: accent, textAlign: "left" }}>{["Joueur","Rang","Cibles","Préc.","Marks","Points","0/3","1/3","2/3","3/3","Best marks","Best pts","Série","Flèches"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{players.slice().sort((a: any,b: any) => num(a?.rank,99)-num(b?.rank,99)).map((p: any, index: number) => { const darts=num(p?.darts ?? p?.dartsThrown); const hits=num(p?.validDarts ?? p?.validHits ?? p?.targetHits); const acc=num(p?.accuracy,darts?(hits/darts)*100:0); return <tr key={String(p?.id || index)}><td style={td}>{String(p?.name || p?.playerName || `Joueur ${index+1}`)}</td><td style={td}>{num(p?.rank,index+1)}</td><td style={td}>{num(p?.targetsCleared ?? p?.progressTargetIndex)}/{sequence.length || "?"}</td><td style={td}>{Math.round(acc*10)/10}%</td><td style={td}>{num(p?.marks)}</td><td style={td}>{num(p?.pointsWon ?? p?.points)}</td><td style={td}>{num(p?.failedVisits)}</td><td style={td}>{num(p?.oneHitVisits)}</td><td style={td}>{num(p?.twoHitVisits)}</td><td style={td}>{num(p?.threeHitVisits ?? p?.perfectVisits)}</td><td style={td}>{num(p?.bestVisitMarks)}</td><td style={td}>{num(p?.bestVisitPoints)}</td><td style={td}>{num(p?.bestHitStreak)}</td><td style={td}>{darts}</td></tr>; })}</tbody>
      </table></div>
    </section>

    {targetRows.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Détail par cible</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(86px,1fr))", gap: 7 }}>
        {targetRows.map((row) => <div key={row.target} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.09)", textAlign: "center" }}><div style={{ color: "#b7bbc8", fontSize: 10, fontWeight: 900 }}>{targetLabel(row.target)}</div><div style={{ color: accent, fontSize: 18, fontWeight: 1000, marginTop: 2 }}>{row.hits}/{row.darts}</div><div style={{ color: "#dfe2ea", fontSize: 10 }}>{Math.round(row.accuracy*10)/10}%</div><div style={{ color: "#858b9d", fontSize: 9, marginTop: 2 }}>{row.marks} marks • {row.points} pts</div></div>)}
      </div>
    </section> : null}
  </>;
}

function Bobs27SummaryTables({ rec, accent }: { rec: any; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const matchStats = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const playerPools = [rec?.payload?.stats?.players, rec?.payload?.summary?.players, rec?.payload?.players, summary?.players, summary?.perPlayer, rec?.players];
  const byId = new Map<string, any>();
  for (const pool of playerPools) {
    for (const row of asArray(pool)) {
      const id = playerId(row);
      if (!id) continue;
      byId.set(id, { ...(byId.get(id) || {}), ...(row || {}), id });
    }
  }
  const players = [...byId.values()].sort((a, b) => num(a?.rank, 999) - num(b?.rank, 999) || num(b?.finalScore ?? b?.score, 0) - num(a?.finalScore ?? a?.score, 0));
  const standings = asArray(pick(summary?.standings, summary?.rankings, rec?.payload?.state?.standings));
  const participantMode = String(pick(summary?.participantMode, rec?.payload?.config?.participantMode, "players"));
  const teams = asArray(pick(summary?.teams, rec?.payload?.teams, rec?.teams));
  const targetSequence = asArray(pick(summary?.targetSequence, rec?.payload?.state?.targets)).map((v: any) => typeof v === "object" ? num(v?.value ?? v?.target, 0) : num(v, 0)).filter(Boolean);
  const targetAgg: Record<string, any> = {};
  for (const player of players) {
    const targetStats = pick(player?.targetStats, player?.rawStats?.targets, {});
    if (!targetStats || typeof targetStats !== "object") continue;
    for (const [key, raw] of Object.entries(targetStats)) {
      const stat: any = raw || {};
      const cur = targetAgg[key] || { darts: 0, hits: 0, attempts: 0, pointsWon: 0, penaltyLost: 0, bestHits: 0 };
      cur.darts += num(stat?.darts); cur.hits += num(stat?.hits); cur.attempts += num(stat?.attempts);
      cur.pointsWon += num(stat?.pointsWon); cur.penaltyLost += num(stat?.penaltyLost); cur.bestHits = Math.max(cur.bestHits, num(stat?.bestHits));
      targetAgg[key] = cur;
    }
  }
  const targetRows = Object.entries(targetAgg).map(([key, stat]: any) => ({ key, ...stat, accuracy: stat.darts > 0 ? (stat.hits / stat.darts) * 100 : 0 })).sort((a: any, b: any) => (a.key === "25" ? 25 : num(a.key)) - (b.key === "25" ? 25 : num(b.key)));
  const totalDarts = num(matchStats?.totalDarts, players.reduce((a, p) => a + num(p?.dartsThrown ?? p?.darts), 0));
  const totalHits = num(matchStats?.totalHits, players.reduce((a, p) => a + num(p?.targetHits ?? p?.validDoubles), 0));
  const accuracy = num(matchStats?.doubleAccuracy, totalDarts > 0 ? (totalHits / totalDarts) * 100 : 0);
  const perfect = num(matchStats?.perfectVisits, players.reduce((a, p) => a + num(p?.perfectVisits), 0));
  const won = num(matchStats?.totalPointsWon, players.reduce((a, p) => a + num(p?.pointsWon), 0));
  const lost = num(matchStats?.totalPointsLost, players.reduce((a, p) => a + num(p?.pointsLost), 0));
  const duration = num(pick(matchStats?.durationMs, summary?.durationMs, summary?.duration), 0);
  const fmtDuration = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  const targetLabel = (key: string) => String(key) === "25" ? "DBULL" : `D${key}`;

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance du match</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <Kpi label="Score de départ" value={num(summary?.startingScore ?? rec?.payload?.config?.startingScore, 27)} accent={accent} />
        <Kpi label="Parcours" value={`${targetSequence.length || num(matchStats?.targets, 21)} cibles`} accent={accent} />
        <Kpi label="Précision double" value={`${Math.round(accuracy * 10) / 10}%`} accent={accent} />
        <Kpi label="Doubles réussis" value={`${totalHits}/${totalDarts}`} accent={accent} />
        <Kpi label="Perfect 3/3" value={perfect} accent={accent} />
        <Kpi label="Points +/-" value={`+${won} / -${lost}`} accent={accent} />
        <Kpi label="Durée" value={duration ? fmtDuration(duration) : "—"} accent={accent} />
        <Kpi label="Règle sous 0" value={String(rec?.payload?.config?.negativeRule || rec?.payload?.rules?.negativeRule || "eliminate") === "continue" ? "Continuer" : "Élimination"} accent={accent} />
      </div>
    </section>

    {participantMode === "teams" && standings.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Classement équipes</div>
      <div style={{ display: "grid", gap: 7 }}>
        {standings.map((row: any, index: number) => {
          const meta = teams.find((team: any) => String(team?.id) === String(row?.id));
          return <div key={String(row?.id || index)} style={{ display: "grid", gridTemplateColumns: "32px 1fr auto", gap: 8, alignItems: "center", padding: 9, borderRadius: 13, background: index === 0 ? `${accent}18` : "rgba(255,255,255,.04)", border: `1px solid ${index === 0 ? accent : "rgba(255,255,255,.09)"}` }}>
            <div style={{ color: index === 0 ? accent : "#d7d9e3", fontWeight: 1000 }}>#{num(row?.rank, index + 1)}</div>
            <div><div style={{ fontWeight: 1000 }}>{String(row?.name || meta?.name || `Équipe ${index + 1}`)}</div><div style={{ color: "#9da2b4", fontSize: 10.5 }}>{asArray(meta?.playerIds || meta?.players).length || num(row?.members, 0)} joueur(s) • {num(row?.hits, 0)} hits</div></div>
            <div style={{ color: accent, fontWeight: 1000, fontSize: 18 }}>{num(row?.score, 0)}</div>
          </div>;
        })}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques joueurs</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Score</th><th style={th}>Hits</th><th style={th}>Préc.</th><th style={th}>0/3</th><th style={th}>3/3</th><th style={th}>+ / -</th><th style={th}>Best</th><th style={th}>Série</th><th style={th}>Dernière cible</th></tr></thead>
          <tbody>{players.map((p: any, index: number) => {
            const darts = num(p?.dartsThrown ?? p?.darts); const hits = num(p?.targetHits ?? p?.validDoubles ?? p?.validHits); const pAcc = num(p?.doubleAccuracy, darts ? (hits / darts) * 100 : 0);
            return <tr key={String(p?.id || index)}><td style={td}>{String(p?.name || p?.playerName || `Joueur ${index + 1}`)}{p?.eliminated ? " • ÉLIM." : ""}</td><td style={td}>{num(p?.finalScore ?? p?.score)}</td><td style={td}>{hits}/{darts}</td><td style={td}>{Math.round(pAcc * 10) / 10}%</td><td style={td}>{num(p?.failedVisits ?? p?.penaltyEvents)}</td><td style={td}>{num(p?.perfectVisits ?? p?.threeHitVisits)}</td><td style={td}>+{num(p?.pointsWon)} / -{num(p?.pointsLost)}</td><td style={td}>{num(p?.bestVisit)} ({num(p?.bestVisitHits)}/3)</td><td style={td}>{num(p?.bestSuccessStreak)}</td><td style={td}>{num(p?.lastTargetReached) === 25 ? "DBULL" : `D${num(p?.lastTargetReached)}`}</td></tr>;
          })}</tbody>
        </table>
      </div>
    </section>

    {targetRows.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Détail D1 → DBULL</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(86px,1fr))", gap: 7 }}>
        {targetRows.map((row: any) => <div key={row.key} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.09)", textAlign: "center" }}><div style={{ color: "#b7bbc8", fontSize: 10, fontWeight: 900 }}>{targetLabel(row.key)}</div><div style={{ color: accent, fontSize: 18, fontWeight: 1000, marginTop: 2 }}>{row.hits}/{row.darts}</div><div style={{ color: "#dfe2ea", fontSize: 10 }}>{Math.round(row.accuracy * 10) / 10}%</div><div style={{ color: "#858b9d", fontSize: 9, marginTop: 2 }}>+{row.pointsWon} / -{row.penaltyLost}</div></div>)}
      </div>
    </section> : null}
  </>;
}

function PrisonerSummaryTables({ rec, accent }: { rec: any; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const matchStats = pick(summary?.matchStats, rec?.payload?.stats?.match, rec?.payload?.stats?.global, {}) || {};
  const playerPools = [rec?.payload?.stats?.players, rec?.payload?.summary?.players, summary?.players, summary?.perPlayer, rec?.payload?.players, rec?.players];
  const byId = new Map<string, any>();
  for (const pool of playerPools) {
    for (const row of asArray(pool)) {
      const id = playerId(row);
      if (!id) continue;
      byId.set(id, { ...(byId.get(id) || {}), ...(row || {}), id });
    }
  }
  const players = [...byId.values()].sort((a, b) => num(a?.rank, 999) - num(b?.rank, 999) || num(b?.progress, 0) - num(a?.progress, 0));
  const standings = asArray(pick(summary?.standings, summary?.rankings, rec?.payload?.state?.standings));
  const sequence = asArray(pick(summary?.sequence, rec?.payload?.state?.sequence));
  const totalDarts = num(matchStats?.totalDarts, players.reduce((a, p) => a + num(p?.dartsThrown ?? p?.darts), 0));
  const totalCaptures = num(matchStats?.totalCaptures, players.reduce((a, p) => a + num(p?.captures), 0));
  const totalPrisoners = num(matchStats?.totalPrisonersCreated, players.reduce((a, p) => a + num(p?.prisonersCreated), 0));
  const totalProgress = num(matchStats?.totalProgress, players.reduce((a, p) => a + num(p?.progressHits), 0));
  const totalMisses = num(matchStats?.totalMisses, players.reduce((a, p) => a + num(p?.offboardMisses ?? p?.misses), 0));
  const accuracy = num(matchStats?.progressAccuracy, totalDarts ? (totalProgress / totalDarts) * 100 : 0);
  const duration = num(pick(matchStats?.durationMs, summary?.durationMs, summary?.duration), 0);
  const fmtDuration = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  const targetAgg: Record<string, any> = {};
  for (const player of players) {
    const source = pick(player?.targetStats, player?.rawStats?.targets, {}) || {};
    for (const [key, raw] of Object.entries(source)) {
      const stat: any = raw || {};
      const cur = targetAgg[key] || { dartsAimed: 0, progressHits: 0, outerSingles: 0, doubles: 0, triples: 0, prisonerMistakes: 0 };
      cur.dartsAimed += num(stat?.dartsAimed); cur.progressHits += num(stat?.progressHits); cur.outerSingles += num(stat?.outerSingles);
      cur.doubles += num(stat?.doubles); cur.triples += num(stat?.triples); cur.prisonerMistakes += num(stat?.prisonerMistakes);
      targetAgg[key] = cur;
    }
  }
  const targetRows = Object.entries(targetAgg).map(([key, stat]: any) => ({ key, ...stat, accuracy: stat.dartsAimed ? (stat.progressHits / stat.dartsAimed) * 100 : 0 }));
  const seqIndex = new Map(sequence.map((v: any, i: number) => [String(v), i]));
  targetRows.sort((a: any, b: any) => num(seqIndex.get(String(a.key)), 999) - num(seqIndex.get(String(b.key)), 999));

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance du match</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <Kpi label="Parcours" value={`${sequence.length || num(matchStats?.courseLength, 20)} cibles`} accent={accent} />
        <Kpi label="Fléchettes de départ" value={num(summary?.startingDarts ?? rec?.payload?.config?.startingDarts, 3)} accent={accent} />
        <Kpi label="Progressions" value={totalProgress} accent={accent} />
        <Kpi label="Précision progression" value={`${Math.round(accuracy * 10) / 10}%`} accent={accent} />
        <Kpi label="Captures" value={totalCaptures} accent={accent} />
        <Kpi label="Prisonniers créés" value={totalPrisoners} accent={accent} />
        <Kpi label="MISS hors cible" value={totalMisses} accent={accent} />
        <Kpi label="Durée" value={duration ? fmtDuration(duration) : "—"} accent={accent} />
      </div>
    </section>

    {standings.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Classement final</div>
      <div style={{ display: "grid", gap: 7 }}>
        {standings.map((row: any, index: number) => <div key={String(row?.id || index)} style={{ display: "grid", gridTemplateColumns: "34px 1fr auto", gap: 8, alignItems: "center", padding: 9, borderRadius: 13, background: index === 0 ? `${accent}18` : "rgba(255,255,255,.04)", border: `1px solid ${index === 0 ? accent : "rgba(255,255,255,.09)"}` }}><div style={{ color: index === 0 ? accent : "#d7d9e3", fontWeight: 1000 }}>#{num(row?.rank, index + 1)}</div><div><div style={{ fontWeight: 1000 }}>{String(row?.name || `Joueur ${index + 1}`)}</div><div style={{ color: "#9da2b4", fontSize: 10.5 }}>{row?.completed ? "Parcours terminé" : row?.eliminated ? "Éliminé" : `${num(row?.progress, 0)}/20`} • {num(row?.captures, 0)} capture(s)</div></div><div style={{ color: accent, fontWeight: 1000 }}>{num(row?.dartsOwned, 0)} 🎯</div></div>)}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Statistiques joueurs</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 980, borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead><tr style={{ color: accent, textAlign: "left" }}><th style={th}>Joueur</th><th style={th}>Progression</th><th style={th}>Flèches fin</th><th style={th}>Captures</th><th style={th}>Adv.</th><th style={th}>Sauvetages</th><th style={th}>Perdues</th><th style={th}>Prisonniers</th><th style={th}>SI</th><th style={th}>SE</th><th style={th}>D</th><th style={th}>T</th><th style={th}>MISS</th><th style={th}>Best volée</th></tr></thead>
          <tbody>{players.map((p: any, index: number) => <tr key={String(p?.id || index)}><td style={td}>{String(p?.name || p?.playerName || `Joueur ${index + 1}`)}{p?.eliminated ? " • OUT" : p?.completed ? " • FINI" : ""}</td><td style={td}>{num(p?.progress ?? p?.targetsCompleted)}/20</td><td style={td}>{num(p?.finalDartsOwned ?? p?.dartsOwned)}</td><td style={td}>{num(p?.captures)}</td><td style={td}>{num(p?.opponentCaptures)}</td><td style={td}>{num(p?.ownRescues)}</td><td style={td}>{num(p?.captureLosses)}</td><td style={td}>{num(p?.prisonersCreated)}</td><td style={td}>{num(p?.innerSingles)}</td><td style={td}>{num(p?.outerSingles)}</td><td style={td}>{num(p?.doubles)}</td><td style={td}>{num(p?.triples)}</td><td style={td}>{num(p?.offboardMisses ?? p?.misses)}</td><td style={td}>+{num(p?.bestProgressVisit)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>

    {targetRows.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Efficacité par cible</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(82px,1fr))", gap: 7 }}>
        {targetRows.map((row: any) => <div key={row.key} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.09)", textAlign: "center" }}><div style={{ color: accent, fontSize: 17, fontWeight: 1000 }}>{row.key}</div><div style={{ color: "#e8ebf2", fontSize: 12, fontWeight: 1000 }}>{row.progressHits}/{row.dartsAimed}</div><div style={{ color: "#a0a5b7", fontSize: 9.5 }}>{Math.round(row.accuracy * 10) / 10}%</div><div style={{ color: "#ff7abf", fontSize: 8.5, marginTop: 2 }}>{row.prisonerMistakes} piège(s)</div></div>)}
      </div>
    </section> : null}
  </>;
}

function CapitalSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const visits = asArray(pick(summary?.visits, rec?.payload?.stats?.visits, rec?.payload?.visits, rec?.visits));
  const teams = asArray(pick(summary?.teams, rec?.payload?.stats?.teams, rec?.teams));
  const matchStats = pick(summary?.matchStats, summary?.stats, rec?.payload?.stats?.match, rec?.payload?.summary?.matchStats, {}) || {};
  const winnerTeamId = String(pick(summary?.winnerTeamId, rec?.winnerTeamId, rec?.payload?.winnerTeamId, ""));
  const contracts = asArray(pick(summary?.contracts, rec?.payload?.summary?.contracts, rec?.config?.contracts));
  const contractLabels = new Map<string, string>();
  contracts.forEach((item: any) => {
    if (typeof item === "string") contractLabels.set(item, item);
    else contractLabels.set(String(item?.id || ""), String(item?.label || item?.id || ""));
  });
  const labelContract = (id: any) => contractLabels.get(String(id)) || String(id || "CAPITAL").replaceAll("_", " ");
  const fmtDuration = (value: any) => {
    const ms = num(value, 0);
    if (!ms) return "—";
    const seconds = Math.max(0, Math.round(ms / 1000));
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min}m ${String(sec).padStart(2, "0")}s`;
  };
  const columns: Array<[string, (p: any) => any]> = [
    ["Joueur", (p) => pick(p.name, p.playerName, "Joueur")],
    ["Capital", (p) => num(pick(p.finalCapital, p.capital, p.score), 0)],
    ["Départ", (p) => num(p.startingCapital, 0)],
    ["Pic", (p) => num(p.peakCapital, 0)],
    ["Mini", (p) => num(p.lowestCapital, 0)],
    ["Net", (p) => `${num(p.netCapitalChange, 0) >= 0 ? "+" : ""}${num(p.netCapitalChange, 0)}`],
    ["Conservé", (p) => `${num(p.capitalRetentionRate, 0).toFixed(1)}%`],
    ["Réussis", (p) => num(pick(p.successfulContracts, p.successfulVisits), 0)],
    ["Échecs", (p) => num(pick(p.failedContracts, p.failedVisits, p.fails), 0)],
    ["Réussite", (p) => `${num(p.successRate, 0).toFixed(1)}%`],
    ["Série +", (p) => num(p.successStreakMax, 0)],
    ["Série −", (p) => num(p.failStreakMax, 0)],
    ["Gagnés", (p) => num(pick(p.pointsWon, p.points), 0)],
    ["Perdus", (p) => num(pick(p.capitalLost, p.penaltyLost), 0)],
    ["Pénalités", (p) => num(p.penaltyEvents, 0)],
    ["Moy. pén.", (p) => num(p.avgPenalty, 0).toFixed(1)],
    ["AVG volée", (p) => num(pick(p.averageVisit, p.avgVisit), 0).toFixed(1)],
    ["AVG/3", (p) => num(p.avg3, 0).toFixed(1)],
    ["Best", (p) => num(p.bestVisit, 0)],
    ["Gain max", (p) => `+${num(p.bestGain, 0)}`],
    ["Perte max", (p) => `-${num(p.biggestLoss, 0)}`],
  ];
  const precisionColumns: Array<[string, (p: any) => any]> = [
    ["Joueur", (p) => pick(p.name, p.playerName, "Joueur")],
    ["Volées", (p) => num(p.visits, 0)],
    ["Flèches", (p) => num(p.dartsThrown, 0)],
    ["Hit %", (p) => `${num(p.hitRate, 0).toFixed(1)}%`],
    ["S", (p) => num(p.singles, 0)], ["D", (p) => num(p.doubles, 0)], ["T", (p) => num(p.triples, 0)],
    ["BULL25", (p) => num(p.bulls, 0)], ["BULL50", (p) => num(p.dbulls, 0)], ["Miss", (p) => num(p.misses, 0)],
    ["60+", (p) => num(p.visits60Plus, 0)], ["100+", (p) => num(p.visits100Plus, 0)], ["140+", (p) => num(p.visits140Plus, 0)], ["180", (p) => num(p.visits180, 0)],
    ["57 exact", (p) => num(p.exact57, 0)],
    ["Top secteur", (p) => p.topSector ? `${p.topSector} (${num(p.topSectorHits, 0)})` : "—"],
    ["Top pts secteur", (p) => p.topScoringSector ? `${p.topScoringSector} (${num(p.topScoringSectorPoints, 0)} pts)` : "—"],
  ];
  const dartLabel = (dart: any) => {
    const value = num(dart?.v, 0);
    const mult = num(dart?.mult, 1);
    if (!value) return "MISS";
    if (value === 25) return mult === 2 ? "BULL50" : "BULL25";
    return `${mult === 3 ? "T" : mult === 2 ? "D" : "S"}${value}`;
  };
  const matchKpis = [
    ["Durée", fmtDuration(matchStats?.durationMs || summary?.durationMs)],
    ["Contrats tentés", num(matchStats?.contractsPlayed, 0)],
    ["Réussite globale", `${num(matchStats?.successRate, 0).toFixed(1)}%`],
    ["Total fléchettes", num(matchStats?.totalDarts, 0)],
    ["Précision", `${num(matchStats?.hitRate, 0).toFixed(1)}%`],
    ["Points gagnés", num(matchStats?.totalPointsWon, 0)],
    ["Capital perdu", num(matchStats?.totalCapitalLost, 0)],
    ["Capital final moy.", num(matchStats?.averageFinalCapital, 0).toFixed(1)],
    ["Meilleur capital", num(matchStats?.bestFinalCapital, 0)],
    ["Best volée", num(matchStats?.bestVisit, 0)],
    ["Moy. / volée", num(matchStats?.averageVisit, 0).toFixed(1)],
    ["AVG / 3", num(matchStats?.avg3, 0).toFixed(1)],
    ["Pénalités", num(matchStats?.penaltyEvents, 0)],
    ["Plus grosse perte", `-${num(matchStats?.biggestLoss, 0)}`],
    ["60+ / 100+", `${num(matchStats?.visits60Plus, 0)} / ${num(matchStats?.visits100Plus, 0)}`],
    ["140+ / 180", `${num(matchStats?.visits140Plus, 0)} / ${num(matchStats?.visits180, 0)}`],
  ];

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Synthèse CAPITAL</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 8 }}>
        {matchKpis.map(([label, value]) => <Kpi key={String(label)} label={String(label)} value={value} accent={accent} />)}
      </div>
    </section>

    {teams.length ? <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Classement des équipes</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
        {[...teams].sort((a, b) => num(b?.score, 0) - num(a?.score, 0)).map((team: any) => {
          const color = String(team?.color || accent);
          const winner = String(team?.id) === winnerTeamId;
          return <div key={String(team?.id)} style={{ padding: 12, borderRadius: 15, background: `${color}12`, border: `1px solid ${winner ? color : `${color}55`}` }}>
            <div style={{ color, fontSize: 11, fontWeight: 1000 }}>{winner ? "🏆 " : ""}{pick(team?.name, "Équipe")}</div>
            <div style={{ marginTop: 5, fontSize: 28, fontWeight: 1000 }}>{num(pick(team?.score, team?.capital), 0)}</div>
            <div style={{ marginTop: 5, fontSize: 10.5, color: "#aeb0bd", lineHeight: 1.45 }}>
              Départ {num(team?.startingCapital, 0)} • Net {num(team?.netCapitalChange, 0) >= 0 ? "+" : ""}{num(team?.netCapitalChange, 0)}<br />
              Contrats {num(team?.successfulContracts, 0)}/{num(team?.contractsPlayed, 0)} • {num(team?.successRate, 0).toFixed(1)}%<br />
              Points +{num(team?.pointsWon, 0)} • Pertes -{num(team?.capitalLost, 0)} • Best {num(team?.bestVisit, 0)}<br />
              Hit {num(team?.hitRate, 0).toFixed(1)}% • AVG/3 {num(team?.avg3, 0).toFixed(1)}
            </div>
          </div>;
        })}
      </div>
    </section> : null}

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Capital & contrats — tableau complet</div>
      <div style={{ color: "#aeb0bd", fontSize: 11, marginBottom: 9 }}>{contracts.length || "—"} contrat(s) au programme</div>
      <div style={{ overflowX: "auto", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)" }}>
        <table style={{ width: "100%", minWidth: 1750, borderCollapse: "collapse", fontSize: 11 }}>
          <thead><tr style={{ color: accent, textAlign: "left", background: `${accent}12` }}>{columns.map(([label]) => <th key={label} style={th}>{label}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={`capital-${row.id}`} style={{ background: row.isWinner ? `${accent}0e` : "transparent" }}>{columns.map(([label, read]) => <td key={label} style={{ ...td, color: label === "Joueur" && row.isWinner ? accent : td.color }}>{read(row.raw)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Précision, impacts & grosses volées</div>
      <div style={{ overflowX: "auto", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)" }}>
        <table style={{ width: "100%", minWidth: 1250, borderCollapse: "collapse", fontSize: 11 }}>
          <thead><tr style={{ color: accent, textAlign: "left", background: `${accent}12` }}>{precisionColumns.map(([label]) => <th key={label} style={th}>{label}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={`capital-precision-${row.id}`}>{precisionColumns.map(([label, read]) => <td key={label} style={td}>{read(row.raw)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Performance contrat par contrat</div>
      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((row) => {
          const contractStats = row?.raw?.contractStats && typeof row.raw.contractStats === "object" ? Object.entries(row.raw.contractStats) as Array<[string, any]> : [];
          return <div key={`contracts-${row.id}`} style={{ padding: 11, borderRadius: 14, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)" }}>
            <div style={{ color: row.isWinner ? accent : "#fff", fontWeight: 1000, marginBottom: 8 }}>{row.name}{row.isWinner ? " 🏆" : ""}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 6 }}>
              {contractStats.length ? contractStats.map(([id, stat]) => <div key={id} style={{ padding: 8, borderRadius: 11, background: stat?.successes ? `${accent}10` : "rgba(255,70,100,.06)", border: `1px solid ${stat?.successes ? `${accent}42` : "rgba(255,100,130,.20)"}` }}>
                <div style={{ fontSize: 10, fontWeight: 1000 }}>{labelContract(id)}</div>
                <div style={{ marginTop: 3, fontSize: 10, color: "#b5b8c5", lineHeight: 1.35 }}>
                  {num(stat?.successes, 0)}/{num(stat?.attempts, 0)} • {num(stat?.successRate, 0).toFixed(1)}%<br />
                  +{num(stat?.pointsWon, 0)} pts • -{num(stat?.capitalLost, 0)} cap.<br />Best {num(stat?.bestVisit, 0)} • Moy. {num(stat?.averageVisit, 0).toFixed(1)}
                </div>
              </div>) : <div style={{ color: "#aeb0bd", fontSize: 11 }}>Pas de ventilation disponible.</div>}
            </div>
          </div>;
        })}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Historique complet des contrats</div>
      <div style={{ display: "grid", gap: 7 }}>
        {visits.length ? visits.map((visit: any, index: number) => {
          const player = rows.find((row) => String(row.id) === String(visit?.playerId));
          const success = Boolean(visit?.success);
          return <div key={visit?.id || index} style={{ display: "grid", gridTemplateColumns: "48px minmax(0,1fr) auto", gap: 9, alignItems: "center", padding: "9px 10px", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.035)" }}>
            <div style={{ color: success ? "#72f0a8" : "#ff8aa6", fontWeight: 1000 }}>#{num(visit?.contractIndex, 0) + 1}</div>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 1000 }}>{player?.name || visit?.playerName || "Joueur"} • {labelContract(visit?.contractId)}</div><div style={{ color: "#aeb0bd", fontSize: 10.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{asArray(visit?.darts).map(dartLabel).join(" · ") || "—"} • {visit?.scoreBefore} → {visit?.scoreAfter}</div></div>
            <div style={{ color: success ? "#72f0a8" : "#ff8aa6", fontWeight: 1000 }}>{success ? `+${num(visit?.visitScore, 0)}` : `-${num(visit?.penaltyLost, 0)}`}</div>
          </div>;
        }) : <div style={{ color: "#c9c9d4" }}>Aucun détail de volée enregistré.</div>}
      </div>
    </section>
  </>;
}

function ScramSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const summary = pick(rec?.summary, rec?.payload?.summary, {}) || {};
  const scoreA = num(pick(summary?.scoreA, rec?.payload?.state?.scores?.A, 0), 0);
  const scoreB = num(pick(summary?.scoreB, rec?.payload?.state?.scores?.B, 0), 0);
  const winnerTeam = String(pick(summary?.winnerTeam, rec?.winnerTeam, rec?.payload?.winnerTeam, "")).toUpperCase();
  const tied = Boolean(pick(summary?.tied, rec?.payload?.tied, scoreA === scoreB));
  const phaseRounds = pick(summary?.phaseRounds, rec?.payload?.state?.phaseRounds, {}) || {};
  const visits = asArray(pick(rec?.payload?.visits, rec?.payload?.visitHistory, rec?.visits));
  const teams = asArray(pick(summary?.teams, rec?.payload?.teams, rec?.game?.teams));
  const participantMode = String(pick(summary?.participantMode, rec?.payload?.stats?.global?.participantMode, rec?.payload?.config?.participantMode, "players"));
  const isSolo = participantMode !== "teams" && rows.length === 2;
  const teamColor = (team: string) => team === "A" ? "#ff4ad1" : "#ffd76a";
  const teamMeta = (slot: string, index: number) => {
    const team = teams.find((item: any) => String(pick(item?.id, item?.slot, "")).toUpperCase() === slot) || teams[index] || {};
    const fallbackRow = rows.find((row) => String(row?.raw?.team || "").toUpperCase() === slot);
    return {
      name: String(pick(team?.name, isSolo ? fallbackRow?.name : `Équipe ${slot}`)),
      logo: pick(team?.logoDataUrl, team?.logoUrl, team?.avatarDataUrl, isSolo ? fallbackRow?.avatar : null),
      darts: num(team?.darts, 0), visits: num(team?.visits, 0), marks: num(team?.marks, 0), closes: num(team?.closes, 0),
    };
  };
  const columns: Array<[string, (p: any) => any]> = [
    ["Joueur", (p) => p.name], ...(!isSolo ? [["Équipe", (p: any) => pick(p.team, "—")] as [string, (p: any) => any]] : []),
    ["Points", (p) => num(pick(p.points, p.score), 0)], ["Marks", (p) => num(pick(p.totalMarks, p.marksTotal, p.marks), 0)],
    ["Ferm.", (p) => num(pick(p.closed, p.closes, p.closedNumbers), 0)], ["Darts", (p) => num(pick(p.dartsThrown, p.darts), 0)],
    ["Volées", (p) => num(p.visits, 0)], ["Hit %", (p) => `${num(p.hitRate, 0).toFixed(1)}%`], ["Cible %", (p) => `${num(p.targetRate, 0).toFixed(1)}%`],
    ["MPR", (p) => num(p.mpr, 0).toFixed(2)], ["Marks/vol.", (p) => num(p.marksPerStopperVisit, 0).toFixed(2)],
    ["Pts/vol.", (p) => num(p.pointsPerScorerVisit, 0).toFixed(1)], ["Pts/dart", (p) => num(p.pointsPerScorerDart, 0).toFixed(2)],
    ["Best pts", (p) => num(pick(p.bestScoringVisit, p.bestVisit), 0)], ["Best marks", (p) => num(p.bestMarksVisit, 0)],
    ["Score hits", (p) => num(p.scoringHits, 0)], ["Score %", (p) => `${num(p.scorerEfficiency, 0).toFixed(1)}%`],
    ["Bloquées", (p) => num(p.blockedDarts, 0)], ["Bloc %", (p) => `${num(p.blockedRate, 0).toFixed(1)}%`], ["Hors cible", (p) => num(p.wastedDarts, 0)],
    ["S", (p) => num(p.singles, 0)], ["D", (p) => num(p.doubles, 0)], ["T", (p) => num(p.triples, 0)],
    ["BULL25", (p) => num(p.bulls, 0)], ["BULL50", (p) => num(p.dbulls, 0)], ["Miss", (p) => num(p.misses, 0)],
  ];
  const total = (key: string) => rows.reduce((sum, row) => sum + num(row?.raw?.[key], 0), 0);
  const best = (key: string) => rows.reduce((value, row) => Math.max(value, num(row?.raw?.[key], 0)), 0);
  const durationMs = num(summary?.duration, 0);
  const duration = durationMs ? `${Math.floor(durationMs / 60000)}:${String(Math.floor((durationMs % 60000) / 1000)).padStart(2, "0")}` : "—";

  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>{isSolo ? "Duel SCRAM" : "Duel des équipes"}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 10, alignItems: "center" }}>
        {(["A", "B"] as const).map((team, index) => {
          const meta = teamMeta(team, index);
          return <React.Fragment key={team}>
            {index ? <div style={{ color: "#8c91a1", fontWeight: 1000 }}>—</div> : null}
            <div style={{ padding: 13, borderRadius: 15, textAlign: "center", border: `1px solid ${winnerTeam === team ? teamColor(team) : "rgba(255,255,255,.11)"}`, background: winnerTeam === team ? `${teamColor(team)}16` : "rgba(255,255,255,.035)", boxShadow: winnerTeam === team ? `0 0 18px ${teamColor(team)}25` : "none" }}>
              {meta.logo ? <img src={String(meta.logo)} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", border: `1px solid ${teamColor(team)}`, marginBottom: 5 }} /> : null}
              <div style={{ color: teamColor(team), fontWeight: 1000, fontSize: 11 }}>{winnerTeam === team ? "🏆 " : ""}{isSolo ? meta.name : `ÉQUIPE ${team}`}</div>
              {!isSolo ? <div style={{ fontSize: 12, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta.name}</div> : null}
              <div style={{ fontSize: 32, fontWeight: 1000, marginTop: 2 }}>{team === "A" ? scoreA : scoreB}</div>
              <div style={{ fontSize: 9.5, color: "#aeb0bd" }}>{meta.visits} volées • {meta.darts} darts • {meta.marks} marks</div>
            </div>
          </React.Fragment>;
        })}
      </div>
      <div style={{ marginTop: 10, color: "#b8bcc8", textAlign: "center", fontSize: 11.5 }}>
        {tied ? "Partie nulle" : `Vainqueur : ${winnerTeam ? teamMeta(winnerTeam, winnerTeam === "A" ? 0 : 1).name : "—"}`} • Phase 1 : {num(phaseRounds?.[1], 0)} rounds • Phase 2 : {num(phaseRounds?.[2], 0)} rounds • {duration}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Résumé statistique de la partie</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 7 }}>
        {[["Volées", total("visits")], ["Darts", total("dartsThrown") || total("darts")], ["Points", total("points")], ["Marks", total("marks")], ["Fermetures", total("closed")], ["Score hits", total("scoringHits")], ["Best score", best("bestScoringVisit") || best("bestVisit")], ["Best marks", best("bestMarksVisit")]].map(([label, value]) => <div key={String(label)} style={{ padding: 9, borderRadius: 13, background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.07)", textAlign: "center" }}><div style={{ color: "#9da1b1", fontSize: 9.5 }}>{label}</div><div style={{ marginTop: 2, fontWeight: 1000, fontSize: 18, color: accent }}>{value}</div></div>)}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Tableau complet de fin de partie</div>
      <div style={{ overflowX: "auto", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)" }}>
        <table style={{ width: "100%", minWidth: 1700, borderCollapse: "collapse", fontSize: 10.5 }}>
          <thead><tr style={{ color: accent, textAlign: "left", background: `${accent}12` }}>{columns.map(([label]) => <th key={label} style={{ ...th, whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={`scram-stat-${r.id}`} style={{ background: r.isWinner ? `${accent}0e` : "transparent" }}>{columns.map(([label, read]) => <td key={label} style={{ ...td, whiteSpace: "nowrap", color: label === "Équipe" ? teamColor(String(r.raw?.team || "")) : label === "Joueur" && r.isWinner ? accent : td.color }}>{read(r.raw)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Bloqueur / Scoreur par joueur</div>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((row) => {
          const p = row.raw || {};
          return <div key={`roles-${row.id}`} style={{ padding: 10, borderRadius: 14, border: `1px solid ${teamColor(String(p.team || "A"))}44`, background: `${teamColor(String(p.team || "A"))}08` }}>
            <div style={{ fontWeight: 1000, marginBottom: 7, color: row.isWinner ? accent : "#fff" }}>{row.name}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6 }}>
              {[["Vol. bloqueur", num(p.stopperVisits)], ["Darts bloqueur", num(p.stopperDarts)], ["MPR", num(p.mpr).toFixed(2)], ["Best marks", num(p.bestMarksVisit)], ["Vol. scoreur", num(p.scorerVisits)], ["Darts scoreur", num(p.scorerDarts)], ["Pts/volée", num(p.pointsPerScorerVisit).toFixed(1)], ["Best score", num(pick(p.bestScoringVisit,p.bestVisit))]].map(([label,value]) => <div key={String(label)} style={{ padding: 7, borderRadius: 11, background: "rgba(255,255,255,.04)", textAlign: "center" }}><div style={{ fontSize: 8.8, color: "#9da1b1" }}>{label}</div><div style={{ marginTop: 2, fontWeight: 1000, color: accent }}>{value}</div></div>)}
            </div>
          </div>;
        })}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Efficacité par segment</div>
      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((row) => {
          const segments = row.raw?.segmentStats || {};
          return <div key={`segments-${row.id}`}>
            <div style={{ fontWeight: 1000, marginBottom: 6 }}>{row.name}</div>
            <div style={{ overflowX: "auto", borderRadius: 12, border: "1px solid rgba(255,255,255,.07)" }}>
              <table style={{ width: "100%", minWidth: 620, borderCollapse: "collapse", fontSize: 10.5 }}><thead><tr style={{ color: accent }}><th style={th}>Segment</th><th style={th}>Darts</th><th style={th}>Marks</th><th style={th}>Ferm.</th><th style={th}>Score hits</th><th style={th}>Points</th><th style={th}>Bloquées</th></tr></thead><tbody>{["15","16","17","18","19","20","25"].map((key) => { const seg = segments?.[key] || {}; return <tr key={key}><td style={td}>{key === "25" ? "Bull" : key}</td><td style={td}>{num(seg.darts)}</td><td style={td}>{num(seg.marks)}</td><td style={td}>{num(seg.closes)}</td><td style={td}>{num(seg.scoringHits)}</td><td style={td}>{num(seg.points)}</td><td style={td}>{num(seg.blockedDarts)}</td></tr>; })}</tbody></table>
            </div>
          </div>;
        })}
      </div>
    </section>

    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Déroulé des volées</div>
      <div style={{ display: "grid", gap: 7 }}>
        {visits.length ? visits.map((visit, index) => {
          const team = String(visit?.team || "").toUpperCase();
          const player = rows.find((row) => String(row.id) === String(visit?.playerId));
          const closed = asArray(visit?.targetsClosed).map((target) => Number(target) === 25 ? "Bull" : target).join(", ");
          return <div key={visit?.id || index} style={{ display: "grid", gridTemplateColumns: "42px minmax(0,1fr) auto", gap: 9, alignItems: "center", padding: "9px 10px", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.035)" }}>
            <div style={{ color: teamColor(team), fontWeight: 1000 }}>P{pick(visit?.phase, "—")}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 1000 }}>{player?.name || "Joueur"} <span style={{ color: teamColor(team), fontSize: 10 }}>{isSolo ? (visit?.role === "stopper" ? "BLOQUEUR" : "SCOREUR") : `${teamMeta(team, team === "A" ? 0 : 1).name} • ${visit?.role === "stopper" ? "Bloqueur" : "Scoreur"}`}</span></div>
              <div style={{ color: "#aeb0bd", fontSize: 10.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Round {pick(visit?.round, "—")} • {asArray(visit?.labels).join(" · ") || "—"}{closed ? ` • fermé : ${closed}` : ""}</div>
            </div>
            <div style={{ color: num(visit?.points, 0) > 0 ? "#72f0a8" : accent, fontWeight: 1000 }}>{num(visit?.points, 0) > 0 ? `+${num(visit?.points, 0)} pts` : `+${num(visit?.marks, 0)} marks`}</div>
          </div>;
        }) : <div style={{ color: "#c9c9d4" }}>Aucun détail de volée enregistré.</div>}
      </div>
    </section>
  </>;
}

function FiveLivesSummaryTables({ rec, rows, accent }: { rec: any; rows: any[]; accent: string }) {
  const visits = asArray(pick(rec?.payload?.visitHistory, rec?.payload?.events, rec?.visitHistory, rec?.events));
  const columns: Array<[string, (p: any) => any]> = [
    ["#", (p) => p.rank], ["Joueur", (p) => p.name], ["Vies", (p) => pick(p.livesLeft, p.remainingLives, p.lives, 0)],
    ["Perdues", (p) => pick(p.livesLost, p.lostLives, 0)], ["Volées", (p) => pick(p.visits, p.turns, 0)],
    ["Objectifs", (p) => pick(p.targetsFaced, 0)], ["Réussite", (p) => `${num(p.successRate, 0)}%`],
    ["Moy.", (p) => num(p.avgVisit, 0).toFixed(1)], ["Best", (p) => pick(p.bestVisit, 0)],
    ["Échecs", (p) => pick(p.failedVisits, p.fails, 0)], ["Best marge", (p) => `+${num(p.bestMargin, 0)}`],
    ["S", (p) => pick(p.singles, 0)], ["D", (p) => pick(p.doubles, 0)], ["T", (p) => pick(p.triples, 0)],
    ["Bull", (p) => pick(p.bulls, 0)], ["DBull", (p) => pick(p.dbulls, 0)], ["Miss", (p) => pick(p.misses, 0)],
  ];
  return <>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Tableau complet de fin de partie</div>
      <div style={{ overflowX: "auto", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)" }}>
        <table style={{ width: "100%", minWidth: 1020, borderCollapse: "collapse", fontSize: 11 }}>
          <thead><tr style={{ color: accent, textAlign: "left", background: `${accent}12` }}>{columns.map(([label]) => <th key={label} style={th}>{label}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={`five-stat-${r.id}`} style={{ background: r.isWinner ? `${accent}0e` : "transparent" }}>{columns.map(([label, read]) => <td key={label} style={{ ...td, color: label === "Joueur" && r.isWinner ? accent : td.color }}>{read(r.raw)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
    <section style={card(accent)}>
      <div style={sectionTitle(accent)}>Déroulé des volées</div>
      <div style={{ display: "grid", gap: 7 }}>
        {visits.length ? visits.map((v, index) => {
          const margin = v?.margin == null ? null : num(v.margin, 0);
          return <div key={v?.id || index} style={{ display: "grid", gridTemplateColumns: "36px minmax(0,1fr) auto", gap: 9, alignItems: "center", padding: "9px 10px", borderRadius: 13, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.035)" }}>
            <div style={{ color: "#9295a5", fontWeight: 900 }}>#{pick(v?.turn, index + 1)}</div>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 1000 }}>{pick(v?.playerName, "Joueur")}</div><div style={{ color: "#aeb0bd", fontSize: 10.5 }}>{v?.openingVisit ? "Référence initiale" : `Objectif ${pick(v?.required, "—")} • ${v?.success ? `réussi +${Math.max(0, margin || 0)}` : `échoué ${margin ?? "—"}`}`}{v?.lifeLost ? " • −1 vie" : ""}</div></div>
            <div style={{ color: v?.success ? "#72f0a8" : "#ff7187", fontWeight: 1000, fontSize: 17 }}>{num(v?.score, 0)}</div>
          </div>;
        }) : <div style={{ color: "#c9c9d4" }}>Aucun détail de volée enregistré.</div>}
      </div>
    </section>
  </>;
}

function Kpi({ label, value, accent }: { label: string; value: any; accent: string }) {
  return (
    <div style={{ padding: 10, borderRadius: 14, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.045)" }}>
      <div style={{ color: "#aeb0bc", fontSize: 10, fontWeight: 900, textTransform: "uppercase" }}>{label}</div>
      <div style={{ color: accent, fontSize: 18, fontWeight: 1000, marginTop: 4 }}>{String(value)}</div>
    </div>
  );
}

function card(accent: string): React.CSSProperties {
  return {
    borderRadius: 18,
    border: `1px solid ${accent}44`,
    background: "linear-gradient(180deg, rgba(255,255,255,.07), rgba(255,255,255,.025))",
    boxShadow: `0 16px 40px rgba(0,0,0,.42), 0 0 22px ${accent}14`,
    padding: 14,
    marginBottom: 12,
  };
}

function pill(accent: string, fill: boolean): React.CSSProperties {
  return {
    border: `1px solid ${accent}77`,
    background: fill ? accent : "rgba(255,255,255,.04)",
    color: fill ? "#05060b" : "#fff",
    borderRadius: 999,
    padding: "9px 12px",
    fontWeight: 1000,
    cursor: "pointer",
  };
}

function sectionTitle(accent: string): React.CSSProperties {
  return { display: "inline-block", color: accent, fontWeight: 1000, fontSize: 15, marginBottom: 10, padding: "5px 9px", borderRadius: 999, border: "1px solid rgba(255,255,255,.12)", background: "rgba(0,0,0,.25)" };
}

const th: React.CSSProperties = { padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,.12)" };
const td: React.CSSProperties = { padding: "9px 6px", borderBottom: "1px solid rgba(255,255,255,.07)", color: "#f4f4f8", fontWeight: 800 };
