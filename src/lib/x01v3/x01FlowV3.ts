import { x01MatchTimerSeconds } from "./x01TimedRules";
import { fixedDoublesThrowOrder } from "./x01DoublesOrder";
// =======================================================
// src/lib/x01v3/x01FlowV3.ts
// Logique de rotation / flow X01 V3
// - Choix du 1er joueur (random / alternate)
// - Rotation des joueurs (solo / multi)
// - Rotation des équipes (teams)
// - Progression Leg → Set → Match
// - Détection victoires
// =======================================================

import type {
  X01ConfigV3,
  X01MatchStateV3,
  X01PlayerId,
  X01TeamId,
} from "../../types/x01v3";

/* -------------------------------------------------------
   Helpers (local)
------------------------------------------------------- */
type TeamLike = { id: string; players?: X01PlayerId[] };

function safeTeamPlayers(t: TeamLike): X01PlayerId[] {
  return Array.isArray(t.players) ? t.players : [];
}

/**
 * TEAMS: ordre "tour de table joueurs"
 * A1 → B1 → C1 → A2 → B2 → C2 ...
 *
 * - Défensif si players manquants
 * - Fallback vers `base` si aucun joueur exploitable
 */
function buildTeamsOrder(teams: TeamLike[], base: X01PlayerId[]): X01PlayerId[] {
  if (!Array.isArray(teams) || teams.length < 2) return base;

  const maxLen = Math.max(0, ...teams.map((t) => safeTeamPlayers(t).length));
  const out: X01PlayerId[] = [];

  for (let i = 0; i < maxLen; i++) {
    for (const t of teams) {
      const list = safeTeamPlayers(t);
      const pid = list[i];
      if (pid) out.push(pid);
    }
  }

  // Si la config teams est incomplète (aucun joueur assigné), fallback
  return out.length ? out : base;
}

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}


function normalizeVictoryMode(rawValue: any): "best_of" | "first_to" {
  const raw = String(rawValue ?? "best_of")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  return raw.includes("first") ? "first_to" : "best_of";
}

function normalizeMatchVictoryMode(config: any): "best_of" | "first_to" {
  return normalizeVictoryMode(
    config?.setFormat?.type ??
      config?.matchFormat?.type ??
      config?.victoryFormat?.type ??
      config?.setVictoryMode ??
      config?.matchVictoryMode ??
      config?.victoryMode ??
      "best_of"
  );
}

function normalizeLegVictoryMode(config: any): "best_of" | "first_to" {
  return normalizeVictoryMode(
    config?.legFormat?.type ??
      config?.legVictoryMode ??
      // vieux patch "match en legs" : on retombe sur le mode global
      (String(config?.matchFormat?.unit ?? "").toLowerCase().includes("leg")
        ? config?.matchFormat?.type ?? config?.matchVictoryMode ?? config?.victoryMode
        : "best_of")
  );
}

function getMatchTargetSets(config: any): number {
  const rawTarget = Number(
    config?.setFormat?.target ?? config?.setVictoryTarget ?? config?.matchFormat?.target ?? config?.setsToWin ?? 1
  );
  const configuredTarget = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 1;
  const victoryMode = normalizeMatchVictoryMode(config);

  // First To : la cible est exacte (First to 3 sets => 3 sets gagnés).
  if (victoryMode === "first_to") return Math.max(1, Math.floor(configuredTarget));

  // Best Of : BO3 => 2, BO5 => 3, BO7 => 4...
  return configuredTarget <= 1 ? 1 : Math.floor(configuredTarget / 2) + 1;
}

export function getLegsNeeded(config: any): number {
  const mode = normalizeLegVictoryMode(config);
  const totalLegs = Math.max(1, Math.floor(Number(config?.legsPerSet ?? 1) || 1));
  if (mode === "first_to") {
    const rawTarget = Number(config?.legFormat?.target ?? config?.legVictoryTarget ?? null);
    const target = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.floor(rawTarget) : Math.floor(totalLegs / 2) + 1;
    return Math.max(1, target);
  }
  return totalLegs <= 1 ? 1 : Math.floor(totalLegs / 2) + 1;
}

function rotateArray<T>(arr: T[], amount: number): T[] {
  const a = [...arr];
  const n = a.length;
  if (!n) return a;

  const k = ((amount % n) + n) % n;
  if (k === 0) return a;

  // rotate left by k (historique de ton code : shift/push)
  return a.slice(k).concat(a.slice(0, k));
}

/* -------------------------------------------------------
   1. Générer l'ordre de tir du set actuel
------------------------------------------------------- */
export function generateThrowOrderV3(
  config: X01ConfigV3,
  previousOrder: X01PlayerId[] | null,
  setIndex: number
): X01PlayerId[] {
  const doubles = fixedDoublesThrowOrder(config, 0);
  if (doubles) return previousOrder?.[0] === doubles[0] ? fixedDoublesThrowOrder(config, 1)! : doubles;
  // SOLO / MULTI (comportement historique)
  const base: X01PlayerId[] = Array.isArray(config.players)
    ? config.players.map((p) => p.id)
    : [];

  // TEAMS : ordre intercalé officiel (A1,B1,C1,...,A2,B2,...)
  if (config.gameMode === "teams" && Array.isArray(config.teams) && config.teams.length >= 2) {
    // Premier set
    if (!previousOrder) {
      if (config.serveMode === "random") {
        // "random" : on randomise l'ordre des équipes, MAIS on conserve le tour de table joueurs
        const shuffledTeams = shuffleArray(config.teams);
        return buildTeamsOrder(shuffledTeams, base);
      }
      // "alternate" : ordre des équipes tel que configuré
      return buildTeamsOrder(config.teams, base);
    }

    // Sets suivants : on décale l'ordre précédent (cohérent avec solo/multi)
    return rotateArray(previousOrder, 1);
  }

  // ----- SOLO / MULTI -----
  if (config.serveMode === "random" && !previousOrder) {
    // Premier set : random intégral
    return shuffleArray(base);
  }

  if (config.serveMode === "random" && previousOrder) {
    // Sets suivants : on décale
    return rotateArray(previousOrder, 1);
  }

  if (config.serveMode === "alternate") {
    // Alternance stricte : chaque set → joueur suivant commence
    if (!previousOrder) return base; // premier set, ordre original
    return rotateArray(previousOrder, 1);
  }

  return base; // fallback
}

/* -------------------------------------------------------
   2. Next player (solo / multi / teams)
------------------------------------------------------- */
export function getNextPlayerV3(state: X01MatchStateV3): X01PlayerId {
  const order = state.throwOrder || [];
  if (!order.length) return state.activePlayer;

  const idx = order.indexOf(state.activePlayer);
  const nextIndex = (idx >= 0 ? idx + 1 : 0) % order.length;
  return order[nextIndex];
}

/* -------------------------------------------------------
   3. Victoire d’un LEG
------------------------------------------------------- */
export function checkLegWinV3(
  config: X01ConfigV3,
  state: X01MatchStateV3
): { winnerPlayerId?: X01PlayerId; winnerTeamId?: X01TeamId } | null {
  // En solo / multi : leg gagné si score = 0
  for (const pid of Object.keys(state.scores || {})) {
    if ((state.scores as any)[pid] === 0) {
      if (config.gameMode !== "teams") {
        return { winnerPlayerId: pid as X01PlayerId };
      }

      // MODE TEAMS : déterminer l'équipe gagnante
      const teams = Array.isArray(config.teams) ? config.teams : [];
      const team = teams.find((t) => safeTeamPlayers(t).includes(pid as X01PlayerId));
      if (team) return { winnerTeamId: team.id as X01TeamId };

      // Si pas trouvé (config incomplète) → fallback winnerPlayer
      return { winnerPlayerId: pid as X01PlayerId };
    }
  }

  return null;
}

/* -------------------------------------------------------
   4. Mise à jour des legs gagnés
------------------------------------------------------- */
export function applyLegWinV3(
  config: X01ConfigV3,
  state: X01MatchStateV3,
  winner: { winnerPlayerId?: string; winnerTeamId?: string }
) {
  if (config.gameMode === "teams") {
    if (!winner.winnerTeamId) return;
    state.teamLegsWon = state.teamLegsWon || {};
    state.teamLegsWon[winner.winnerTeamId as X01TeamId] =
      (state.teamLegsWon[winner.winnerTeamId as X01TeamId] || 0) + 1;
  } else {
    if (!winner.winnerPlayerId) return;
    state.legsWon = state.legsWon || ({} as any);
    state.legsWon[winner.winnerPlayerId as X01PlayerId] =
      (state.legsWon[winner.winnerPlayerId as X01PlayerId] || 0) + 1;
  }
}

/* -------------------------------------------------------
   5. Détection SET gagné (règle tennis)
------------------------------------------------------- */
/** Returns the active two-leg-gap rule and its optional sudden-death threshold.
 * extraPairs counts tied pairs after the normal deciding score (e.g. 2–2).
 * Zero means no sudden-death limit. Legacy configurations retain the old 5–5 rule.
 */
export function getX01SetTieBreak(config: X01ConfigV3, state: X01MatchStateV3) {
  const legsNeeded = getLegsNeeded(config);
  const target = getMatchTargetSets(config), teams = config.gameMode === "teams";
  const sides = teams ? config.teams : config.players;
  const rule = config.setTieBreak;
  if (sides?.length !== 2 || legsNeeded < 2) return null;
  if (rule) {
    if (!(rule.scope === "all" || rule.scope === "deciding") || x01MatchTimerSeconds(config) > 0) return null;
  } else if (!config.decidingSetTieBreak || legsNeeded !== 3 || target < 2) return null;
  const sets: Record<string,number> = (teams ? state.teamSetsWon : state.setsWon) ?? {};
  const legs: Record<string,number> = (teams ? state.teamLegsWon : state.legsWon) ?? {};
  const a = sides[0]!.id, b = sides[1]!.id;
  // Only the deciding set is eligible, including imported legacy "all" settings.
  // Both opponents must be exactly one set away from winning the match.
  if ((sets[a] ?? 0) !== target-1 || (sets[b] ?? 0) !== target-1) return null;
  const scores = [legs[a] ?? 0, legs[b] ?? 0] as const;
  const pairs = rule ? Math.max(0, Math.min(99, Math.floor(Number(rule.extraPairs) || 0))) : 3;
  const suddenDeathAt = pairs > 0 ? legsNeeded-1+pairs : null;
  const phase = suddenDeathAt !== null && Math.min(...scores) >= suddenDeathAt ? "sudden_death" :
    Math.min(...scores) >= legsNeeded-1 ? "extension" : "normal";
  return {scores, legsNeeded, suddenDeathAt, phase} as const;
}
export function decidingSetScores(config: X01ConfigV3, state: X01MatchStateV3) {
  return getX01SetTieBreak(config, state)?.scores ?? null;
}
export function checkSetWinV3(
  config: X01ConfigV3,
  state: X01MatchStateV3
): { winnerPlayerId?: X01PlayerId; winnerTeamId?: X01TeamId } | null {
  const rule=getX01SetTieBreak(config,state);
  if(rule && rule.phase!=="normal"){
    const [a,b]=rule.scores;
    if(a===b || Math.max(a,b)<rule.legsNeeded ||
      (Math.abs(a-b)<2 && !(rule.suddenDeathAt!==null && Math.min(a,b)>=rule.suddenDeathAt)))return null;
    const i=a>b?0:1;
    return config.gameMode==="teams"?{winnerTeamId:config.teams![i]!.id}:{winnerPlayerId:config.players[i]!.id};
  }
  const legsNeeded = getLegsNeeded(config);

  if (config.gameMode === "teams") {
    const teamLegs = state.teamLegsWon || {};
    for (const tid of Object.keys(teamLegs)) {
      if ((teamLegs as any)[tid] >= legsNeeded) {
        return { winnerTeamId: tid as X01TeamId };
      }
    }
  } else {
    const legsWon = state.legsWon || ({} as any);
    for (const pid of Object.keys(legsWon)) {
      if ((legsWon as any)[pid] >= legsNeeded) {
        return { winnerPlayerId: pid as X01PlayerId };
      }
    }
  }

  return null;
}

/* -------------------------------------------------------
   6. Appliquer SET gagné
------------------------------------------------------- */
export function applySetWinV3(
  config: X01ConfigV3,
  state: X01MatchStateV3,
  winner: { winnerPlayerId?: string; winnerTeamId?: string }
) {
  if (config.gameMode === "teams") {
    if (!winner.winnerTeamId) return;
    state.teamSetsWon = state.teamSetsWon || {};
    state.teamSetsWon[winner.winnerTeamId as X01TeamId] =
      (state.teamSetsWon[winner.winnerTeamId as X01TeamId] || 0) + 1;
  } else {
    if (!winner.winnerPlayerId) return;
    state.setsWon = state.setsWon || ({} as any);
    state.setsWon[winner.winnerPlayerId as X01PlayerId] =
      (state.setsWon[winner.winnerPlayerId as X01PlayerId] || 0) + 1;
  }
}

/* -------------------------------------------------------
   7. Détection MATCH gagné
   - best_of : BO3/BO5/BO7 => cible majorité (2/3/4...)
   - first_to : First to 3/5/7 => cible exacte (3/5/7...)
------------------------------------------------------- */
export function checkMatchWinV3(
  config: X01ConfigV3,
  state: X01MatchStateV3
): { winnerPlayerId?: X01PlayerId; winnerTeamId?: X01TeamId } | null {
  const target = getMatchTargetSets(config);

  if (config.gameMode === "teams") {
    const teamSets = state.teamSetsWon || {};
    for (const tid of Object.keys(teamSets)) {
      if (((teamSets as any)[tid] ?? 0) >= target) {
        return { winnerTeamId: tid as X01TeamId };
      }
    }
  } else {
    const setsWon = state.setsWon || ({} as any);
    for (const pid of Object.keys(setsWon)) {
      if (((setsWon as any)[pid] ?? 0) >= target) {
        return { winnerPlayerId: pid as X01PlayerId };
      }
    }
  }

  return null;
}