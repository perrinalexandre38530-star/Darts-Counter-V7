import { publishCoachSnapshot } from "../awena/AwenaCoachP16";
import { killerTactics } from "../awena/AwenaCoachP17";
// @ts-nocheck
// ============================================
// src/pages/KillerPlay.tsx
// KILLER — PLAY (V1.3 + BOTS) — UI refacto X01-like
//
// ✅ UI PATCH FINAL (demandes user):
// - Carousel header: ENLEVER le "#" devant le numéro
// - Carousel header: ajouter un mini COEUR + vies restantes (dans le chip, à côté du numéro)
// - Halo joueur actif (carousel + liste) : neon thème autour du bloc (pas un gros cadre)
// - Header joueur actif: numéro GROS sans "#"
// - KPI Vies: supprimer l’intitulé (ne garder que le chiffre dans le cœur)
// - KPI Survivants: silhouette buste (sans "SURV"), valeur même taille que KPI vies
// - Liste joueurs: numéro en couleur thème + nom légèrement plus petit
// - Page NON scrollable: seul le bloc "liste joueurs" scrolle (entre header et keypad)
// - Bouton "L" -> "Log" (affiche un panneau flottant)
// - Keypad: remplacer le total volée (ex: 45) par logo Killer actif quand actif
//
// ✅ SFX (mp3 via /public/sfx + fallback beeps):
// - hit: /public/sfx/dart-hit.mp3 (à chaque fléchette)
// - kill S/D/T: /public/sfx/killer-kill-1.mp3 / killer-kill-2.mp3 / killer-kill-3.mp3
// - dead: /public/sfx/killer-dead.mp3
// - intro: /public/sfx/Killer-song.mp3 (joué au 1er geste utilisateur pour éviter blocage autoplay)
// - lastDead: /public/sfx/killer-last-dead.mp3
//
// IMPORTANT (évite erreur Vite import):
// ➜ mets les fichiers mp3 dans: /public/sfx/ (pas import ESModule)
//   ex: public/sfx/dart-hit.mp3
// ============================================

import React from "react";
import { parseBotLevelValue } from "../lib/bots";
import { setKillerTeamShooter, teamMemberForTurn } from "../lib/killerTeams";
import { useViewport } from "../hooks/useViewport";
import type { Store, MatchRecord, Dart as UIDart } from "../lib/types";
import { History } from "../lib/history";
import { buildDartsTelemetry } from "../lib/dartsTelemetry";
import type {
  KillerConfig,
  KillerDamageRule,
  KillerBecomeRule,
} from "./KillerConfig";
import ScoreInputHub from "../components/ScoreInputHub";
import CameraAssistedOverlay from "../components/CameraAssistedOverlay";
import { useVoiceScoreInput } from "../hooks/useVoiceScoreInput";
import { normalizeKillerInputMethod, readKillerExternalBridge, parseKillerExternalHits } from "../lib/scoreInput/killerInput";
import InfoDot from "../components/InfoDot";
import BackDot from "../components/BackDot";
import tickerKiller from "../assets/tickers/ticker_killer.png";
import tickerKillerProgressiveFr from "../assets/tickers/ticker_killer_progressive_fr.webp";
import tickerKillerProgressiveEn from "../assets/tickers/ticker_killer_progressive_en.webp";
import { useLang } from "../contexts/LangContext";
import { useAwenaOptional } from "../awena/AwenaProvider";

// ✅ Ticker 2 (fond carte JOUEURS) — safe fallback (évite crash si nom diff)
// On scanne les tickers killer existants et on tente de prendre la variante "2".
const tickerKiller2: any = (() => {
  try {
    const mods: any = import.meta.glob("../assets/tickers/ticker_killer*.png", {
      eager: true,
      import: "default",
    });
    const entries = Object.entries(mods || {});
    const pick = (re: RegExp) => entries.find(([k]) => re.test(String(k)))?.[1];
    return (
      pick(/ticker_killer[_-]?2\.png$/i) ||
      pick(/ticker_killer.*[_-]2\.png$/i) ||
      pick(/ticker_killer.*2.*\.png$/i) ||
      (tickerKiller as any)
    );
  } catch {
    return tickerKiller as any;
  }
})();

import killerActiveIcon from "../assets/icons/killer-active.png";
import killerListIcon from "../assets/icons/killer-list.png";
import deadActiveIcon from "../assets/icons/dead-active.png";
import deadListIcon from "../assets/icons/dead-list.png";
import { appendGoogleCastDiag, sendCastSnapshot, subscribeGoogleCastStatus } from "../cast/googleCast";
import { isAudioCategoryEnabled, isMasterAudioEnabled, resolveAudioVolume } from "../lib/audioPreferences";

type Props = {
  store: Store;
  go: (tab: any, params?: any) => void;
  config: KillerConfig;
  onFinish: (m: MatchRecord | any) => void;
};

type Mult = 1 | 2 | 3;

// ------------------------------------------------------------
// ✅ SFX/VOICE pending events
//
// IMPORTANT: ne jamais déduire un son à jouer via une variable
// locale mutée depuis un setState(updater). En React 18, l'updater
// peut être différé (mode concurrent), donc la variable locale peut
// rester à 0 => le mauvais son se joue.
//
// On stocke l'intention dans une ref, puis on joue le son après.
// ------------------------------------------------------------
type PendingSfx =
  | { kind: "hit" }
  | { kind: "kill"; mult: Mult }
  | { kind: "self_hit"; mult: Mult }
  | { kind: "auto_kill"; mult: Mult }
  | { kind: "death" }
  | { kind: "lastDead" }
  | { kind: "resurrect" }
  | null;

type ThrowInput = {
  target: number; // 0 = MISS, 1..20, 25 = BULL
  mult: Mult; // S=1 D=2 T=3
};

type KillerPhase = "SELECT" | "ARMING" | "ACTIVE";

type KillerPlayerState = {
  id: string;
  name: string;
  avatarDataUrl?: string | null;
  isBot?: boolean;
  botLevel?: string;
  teamId?: string;
  teamMembers?: Array<{ id: string; name: string; avatarDataUrl?: string | null; isBot?: boolean; botLevel?: string }>;
  teamTurnsPlayed?: number;
  teamCurrentMemberIndex?: number;

  number: number; // 0..20
  lives: number; // Killer classique >=0 ; progressif peut finir sous 0
  isKiller: boolean;
  eliminated: boolean;

  killerPhase: KillerPhase; // SELECT -> ARMING -> ACTIVE

  kills: number;
  autoKills?: number;
  autoHits?: number;
  // ✅ Variantes (stats)
  // Auto-hit = occurrences de touches sur SON numéro en phase ACTIVE quand l'option est activée.
  // (Version B demandée : occurrences, pas pondéré S/D/T)
  selfPenaltyHits?: number;
  // Vies gagnées via LifeSteal / BullHeal (si options activées)
  livesStolen?: number;
  livesHealed?: number;
  hitsOnSelf: number;
  shieldTurnsLeft?: number;
  shieldJustGranted?: boolean;
  shieldStrength?: number;
  resurrected?: boolean;
  resurrectShield?: boolean;
  disarmsTriggered?: number;
  disarmsReceived?: number;
  shieldBreaks?: number;
  shieldHalfBreaks?: number;
  resurrectionsGiven?: number;
  resurrectionsReceived?: number;
  totalThrows: number;
  killerThrows: number;
  offensiveThrows: number;
  killerHits: number;
  uselessHits: number;

  livesTaken: number;
  livesLost: number;

  throwsToBecomeKiller: number;
  becameAtThrow?: number | null;
  eliminatedAt?: number | null;

  hitsBySegment: Record<string, number>;
  hitsByNumber: Record<string, number>;

  lastVisit?: ThrowInput[] | null;
};

type PendingChoiceNumber = {
  playerId: string;
  shieldTurns: number;
  label?: string;
};

type TeamMemberDerivedStats = {
  throws: number;
  damage: number;
  kills: number;
  autoHits: number;
};

type Snapshot = {
  players: KillerPlayerState[];
  turnIndex: number;
  dartsLeft: number;
  visit: ThrowInput[];
  log: string[];
  finished: boolean;
  elimOrder: string[];
  multiplier: Mult;
  events: any[];
  assignIndex: number;
  assignDone: boolean;
  pendingChoiceNumber: PendingChoiceNumber | null;
  turnCount?: number;
};

function clampInt(n: any, min: number, max: number, fallback: number) {
  const x = Math.floor(Number(n));
  if (!Number.isFinite(x)) return fallback;
  return Math.max(min, Math.min(max, x));
}

function isDouble(mult: Mult) {
  return mult === 2;
}

function canBecomeKiller(rule: KillerBecomeRule, t: ThrowInput) {
  if (rule === "single") return true;
  return isDouble(t.mult);
}

function dmgFrom(mult: Mult, rule: KillerDamageRule): number {
  return rule === "multiplier" ? mult : 1;
}

function nextAliveIndex(players: KillerPlayerState[], from: number) {
  if (!players.length) return 0;
  for (let i = 1; i <= players.length; i++) {
    const idx = (from + i) % players.length;
    if (!players[idx].eliminated) return idx;
  }
  return from;
}

function winner(players: KillerPlayerState[]) {
  const alive = players.filter((p) => !p.eliminated);
  return alive.length === 1 ? alive[0] : null;
}

function isActiveKiller(p: any) {
  return !!p && !p.eliminated && (p.killerPhase === "ACTIVE" || !!p.isKiller);
}

function playerNumberMatchesTarget(player: any, target: any) {
  const pn = Number(player?.number ?? 0);
  const tt = Number(target ?? 0);
  return Number.isFinite(pn) && Number.isFinite(tt) && pn > 0 && pn === tt;
}

function tryResurrectOnHit(args: {
  players: any[];
  actorIndex: number;
  actor: any;
  target: number;
  resurrectionEnabled: boolean;
  resurrectionMode: any;
  resurrectionLives: number;
  resGlobalUsedRef: any;
  resByPidUsedRef: any;
  elimOrderRef: any;
  pushLog: (msg: string) => void;
  pushEvent: (ev: any) => void;
  pendingSfxRef: any;
}) {
  const {
    players,
    actorIndex,
    actor,
    target,
    resurrectionEnabled,
    resurrectionMode,
    resurrectionLives,
    resGlobalUsedRef,
    resByPidUsedRef,
    elimOrderRef,
    pushLog,
    pushEvent,
    pendingSfxRef,
  } = args;

  if (!actor || actor.eliminated) return false;

  const normalizedModeRaw = String(resurrectionMode ?? "").toLowerCase().trim();
  const normalizedMode =
    ["one_player_once", "one-player-once", "one_player", "one", "single", "1", "1_player", "1joueur"].includes(normalizedModeRaw)
      ? "one_player_once"
      : ["all_once", "all-once", "all_1x", "all1x", "all_once_per_player"].includes(normalizedModeRaw)
      ? "all_once"
      : ["all", "unlimited", "illimite", "illimité", "infinite", "∞"].includes(normalizedModeRaw)
      ? "all"
      : normalizedModeRaw;
  const resurrectionOn = !!resurrectionEnabled || normalizedMode !== "off";
  if (!resurrectionOn || normalizedMode === "off") return false;
  if (normalizedMode === "one_player_once" && !!resGlobalUsedRef?.current) return false;

  const tt = Number(target ?? 0);
  if (!Number.isFinite(tt) || tt <= 0 || tt > 20) return false;

  const deadIdx = players.findIndex(
    (p, idx) => idx !== actorIndex && !!p?.eliminated && playerNumberMatchesTarget(p, tt)
  );
  if (deadIdx < 0) return false;

  const dead = players[deadIdx];
  if (!dead || dead.id === actor.id) return false;

  const deadId = String(dead.id || "");
  const usedByPlayer = (resByPidUsedRef?.current || {}) as Record<string, boolean>;
  if (normalizedMode === "all_once" && deadId && usedByPlayer[deadId]) return false;

  if (normalizedMode === "one_player_once") {
    if (resGlobalUsedRef) resGlobalUsedRef.current = true;
  } else if (normalizedMode === "all_once" && deadId) {
    if (resByPidUsedRef) resByPidUsedRef.current = { ...(resByPidUsedRef.current || {}), [deadId]: true };
  }

  dead.eliminated = false;
  dead.eliminatedAt = null;
  dead.lives = clampInt(resurrectionLives, 1, 6, 1);
  dead.isKiller = false;
  dead.killerPhase = "ARMING";
  dead.becameAtThrow = null;
  dead.lastVisit = null;
  dead.resurrected = true;
  dead.resurrectShield = true;
  dead.shieldTurnsLeft = 0;
  dead.shieldJustGranted = false;
  dead.shieldStrength = 0;
  dead.resurrectionsReceived = Number(dead.resurrectionsReceived || 0) + 1;
  actor.resurrectionsGiven = Number(actor.resurrectionsGiven || 0) + 1;

  const prevOrder = Array.isArray(elimOrderRef.current) ? elimOrderRef.current : [];
  elimOrderRef.current = prevOrder.filter((id: string) => id !== dead.id);

  pushLog(
    `🧟‍♂️ ${actor.name} ressuscite ${dead.name} sur le ${tt} (+${dead.lives} vie${dead.lives > 1 ? "s" : ""})`
  );
  pushEvent({
    t: Date.now(),
    type: "RESURRECT",
    actorId: actor.id,
    targetId: dead.id,
    targetNumber: dead.number,
    throw: { target: tt, mult: 1 },
    lives: dead.lives,
    mode: normalizedMode,
  });

  pendingSfxRef.current = { kind: "resurrect" };
  return true;
}

function fmtThrow(t: ThrowInput) {
  const m = t.mult === 1 ? "S" : t.mult === 2 ? "D" : "T";
  if (t.target === 0) return "MISS";
  if (t.target === 25) return t.mult === 2 ? "DBULL" : "BULL";
  return `${m}${t.target}`;
}

function segmentKey(t: ThrowInput) {
  if (t.target === 0) return "MISS";
  if (t.target === 25) return t.mult === 2 ? "DBULL" : "BULL";
  return fmtThrow(t);
}

function incMap(map: any, key: any, by = 1) {
  const k = String(key);
  const next = { ...(map || {}) };
  next[k] = (Number(next[k]) || 0) + by;
  return next;
}

function normalizeNumberFromHit(target: number) {
  const n = clampInt(target, 0, 25, 0);
  if (n >= 1 && n <= 20) return n;
  return null;
}

function getShieldStrength(p: any) {
  const v = Number(p?.shieldStrength ?? 1);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function playerHasShield(p: any) {
  return Number(p?.shieldTurnsLeft || 0) > 0 && getShieldStrength(p) > 0;
}

function grantShieldTurns(p: any, turns: number) {
  const n = clampInt(turns, 1, 9, 1);
  p.shieldTurnsLeft = Math.max(Number(p?.shieldTurnsLeft || 0), n);
  p.shieldJustGranted = true;
  p.shieldStrength = 1;
}

function shieldLabel(turns: number) {
  return `${turns} tour${turns > 1 ? "s" : ""}`;
}

function firstFreeNumber(players: any[], excludeIndex: number) {
  const used = new Set<number>();
  players.forEach((p, idx) => {
    if (idx === excludeIndex) return;
    if (p?.eliminated) return;
    const n = clampInt(p?.number, 0, 20, 0);
    if (n >= 1 && n <= 20) used.add(n);
  });
  for (let n = 1; n <= 20; n++) {
    if (!used.has(n)) return n;
  }
  return 20;
}

// -----------------------------
// BOT helpers
// -----------------------------
function resolveBotSkill(botLevelRaw?: string | null): number {
  // Killer utilise des niveaux visuels par demi-étoile (3.5/5, 4.5/5...).
  // Le moteur IA fonctionne sur 5 paliers comportementaux : on projette donc
  // proprement la demi-étoile vers le palier le plus proche au lieu de laisser
  // les comparaisons strictes ignorer les valeurs 3.5 / 4.5.
  const parsed = parseBotLevelValue(botLevelRaw, 2);
  return Math.max(1, Math.min(5, Math.round(parsed)));
}

function rand01() {
  return Math.random();
}

function pickMultForBot(
  skill: number,
  becomeRule: KillerBecomeRule,
  wantsDouble: boolean
): Mult {
  const r = rand01();

  if (wantsDouble) {
    if (skill >= 4) return r < 0.78 ? 2 : r < 0.9 ? 3 : 1;
    if (skill === 3) return r < 0.65 ? 2 : r < 0.78 ? 1 : 3;
    if (skill === 2) return r < 0.55 ? 2 : r < 0.9 ? 1 : 3;
    return r < 0.45 ? 2 : 1;
  }

  if (skill >= 5) return r < 0.55 ? 2 : r < 0.8 ? 3 : 1;
  if (skill === 4) return r < 0.45 ? 2 : r < 0.65 ? 3 : 1;
  if (skill === 3) return r < 0.3 ? 2 : r < 0.4 ? 3 : 1;
  if (skill === 2) return r < 0.18 ? 2 : r < 0.22 ? 3 : 1;
  return r < 0.1 ? 2 : 1;
}

function decideBotThrow(
  me: KillerPlayerState,
  all: KillerPlayerState[],
  config: KillerConfig,
  assignActive: boolean
): ThrowInput {
  const skill = resolveBotSkill(me.botLevel);

  // helpers
  const randInt = (min: number, max: number) =>
    min + Math.floor(Math.random() * (max - min + 1));

  const pickRandomTargetAvoid = (avoid?: number) => {
    if (!avoid || avoid < 1 || avoid > 20) return randInt(1, 20);
    for (let i = 0; i < 10; i++) {
      const n = randInt(1, 20);
      if (n !== avoid) return n;
    }
    let n = randInt(1, 20);
    if (n === avoid) n = avoid === 20 ? 19 : avoid + 1;
    return n;
  };

  // mult choice when attacking (damage rule)
  const pickAttackMult = (): 1 | 2 | 3 => {
    if (config.damageRule !== "multiplier") return 1;

    const r = rand01();
    if (skill <= 1) return r < 0.92 ? 1 : r < 0.99 ? 2 : 3;
    if (skill === 2) return r < 0.82 ? 1 : r < 0.97 ? 2 : 3;
    if (skill === 3) return r < 0.68 ? 1 : r < 0.92 ? 2 : 3;
    if (skill === 4) return r < 0.52 ? 1 : r < 0.84 ? 2 : 3;
    return r < 0.42 ? 1 : r < 0.78 ? 2 : 3;
  };

  const aliveOthers = all.filter((p) => !p.eliminated && p.id !== me.id);

  const missRate =
    skill <= 1
      ? 0.22
      : skill === 2
      ? 0.16
      : skill === 3
      ? 0.1
      : skill === 4
      ? 0.06
      : 0.03;

  // ----------------------------
  // ✅ Variantes Bull
  // ----------------------------
  const bullSplashOn = !!(config as any)?.bullSplash; // BULL/DBULL dmg zone
  const bullHealOn = !!(config as any)?.bullHeal;     // BULL/DBULL heal
  const isKillerActive = me.killerPhase === "ACTIVE";

  const bullBase = skill >= 4 ? 0.03 : 0.015;

  const manyOpponents = aliveOthers.length >= 3;
  const lowLives = (me.lives ?? 0) <= 2;

  // boost bull UNIQUEMENT si variantes utiles en mode killer actif
  const bullBoost =
    isKillerActive && (bullSplashOn || bullHealOn)
      ? (bullSplashOn && manyOpponents ? 0.03 : 0) + (bullHealOn && lowLives ? 0.03 : 0)
      : 0;

  const bullRate = Math.min(0.12, bullBase + bullBoost);

  // Filet de sécurité pour anciennes sauvegardes : si un bot arrive encore en
  // phase SELECT, il choisit toujours un numéro libre et valide, sans MISS/BULL.
  if (assignActive && me.killerPhase === "SELECT") {
    const used = new Set(
      all
        .filter((p) => p.id !== me.id && !p.eliminated)
        .map((p) => Number(p.number || 0))
        .filter((n) => n >= 1 && n <= 20)
    );
    const available = Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => !used.has(n));
    return { target: available.length ? available[randInt(0, available.length - 1)] : randInt(1, 20), mult: 1 };
  }

  const r = rand01();
  if (r < missRate) return { target: 0, mult: 1 };
  if (r < missRate + bullRate)
    return { target: 25, mult: rand01() < 0.25 ? 2 : 1 };

  // ----------------------------
  // PAS KILLER ACTIF (chercher à devenir killer)
  // ----------------------------
  if (me.killerPhase !== "ACTIVE") {
    if (!me.number) {
      const n = randInt(1, 20);
      return { target: n, mult: 1 };
    }

    const wantsDouble = config.becomeRule === "double";
    const hitOwnRate =
      skill <= 1
        ? 0.55
        : skill === 2
        ? 0.68
        : skill === 3
        ? 0.78
        : skill === 4
        ? 0.88
        : 0.94;

    if (rand01() < hitOwnRate) {
      return {
        target: me.number,
        mult: pickMultForBot(skill, config.becomeRule, wantsDouble),
      };
    }

    const n = randInt(1, 20);
    return { target: n, mult: pickMultForBot(skill, config.becomeRule, false) };
  }

  // ----------------------------
  // KILLER ACTIF : viser une victime
  // ----------------------------
  if (aliveOthers.length === 0) return { target: 0, mult: 1 };

  // ✅ FriendlyFire supprimé => on vise toujours un adversaire vivant
  const eligibleVictims = aliveOthers;

  // si self-penalty ON, on évite aussi son propre numéro en random
  const avoidSelf = !!config.selfHitWhileKiller ? me.number : undefined;

  const hitVictimRate =
    skill <= 1
      ? 0.52
      : skill === 2
      ? 0.66
      : skill === 3
      ? 0.76
      : skill === 4
      ? 0.86
      : 0.92;

  if (rand01() < hitVictimRate) {
    const sorted = [...eligibleVictims].sort(
      (a, b) => (a.lives ?? 0) - (b.lives ?? 0)
    );
    const pick = sorted[0];

    // sécurité anti "même numéro" si ça arrive
    if (avoidSelf && pick.number === avoidSelf) {
      const n = pickRandomTargetAvoid(avoidSelf);
      return { target: n, mult: pickAttackMult() };
    }

    return {
      target: pick.number,
      mult: pickAttackMult(),
    };
  }

  // raté / random : éviter son numéro si self-penalty ON
  const n = pickRandomTargetAvoid(avoidSelf);
  return { target: n, mult: pickAttackMult() };
}

// -----------------------------
// UI helpers
// -----------------------------
const pageBg =
  "radial-gradient(circle at 25% 0%, rgba(255,198,58,.18) 0, rgba(0,0,0,0) 35%), radial-gradient(circle at 80% 30%, rgba(255,198,58,.10) 0, rgba(0,0,0,0) 40%), linear-gradient(180deg, #0a0a0c, #050507 60%, #020203)";

const card: React.CSSProperties = {
  background:
    "linear-gradient(180deg, rgba(22,22,23,.85), rgba(12,12,14,.95))",
  border: "1px solid rgba(255,255,255,.08)",
  borderRadius: 18,
  boxShadow: "0 10px 30px rgba(0,0,0,.35)",
};

const gold = "#ffc63a";
const gold2 = "#ffaf00";

function toKeypadThrow(visit: ThrowInput[]): UIDart[] {
  const v = (visit || []).slice(0, 3);
  const out: UIDart[] = [];
  for (const t of v) {
    const target = clampInt(t?.target, 0, 25, 0);
    const mult = clampInt(t?.mult, 1, 3, 1) as any;
    out.push({ v: target, mult });
  }
  while (out.length < 3) out.push(undefined as any);
  return out;
}

function fmtChip(d?: UIDart) {
  if (!d) return "—";
  if (d.v === 0) return "MISS";
  if (d.v === 25) return d.mult === 2 ? "DBULL" : "BULL";
  return `${d.mult === 3 ? "T" : d.mult === 2 ? "D" : "S"}${d.v}`;
}

function chipStyleBig(d?: UIDart): React.CSSProperties {
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 56,
    height: 34,
    padding: "0 14px",
    borderRadius: 14,
    fontWeight: 900,
    fontSize: 12,
    letterSpacing: 0.5,
    border: "1px solid rgba(255,255,255,.08)",
    background: "rgba(0,0,0,.55)",
    boxShadow: "0 0 22px rgba(250,213,75,.18)",
  };

  if (!d) return base;
  if (d.v === 0) return { ...base, color: "rgba(255,255,255,.65)" };

  if (d.v === 25) {
    return d.mult === 2
      ? {
          ...base,
          background: "rgba(255,80,80,.14)",
          border: "1px solid rgba(255,80,80,.30)",
          color: "#ffd2d2",
        }
      : {
          ...base,
          background: "rgba(80,180,255,.14)",
          border: "1px solid rgba(80,180,255,.30)",
          color: "#d6efff",
        };
  }

  if (d.mult === 3)
    return {
      ...base,
      background: "rgba(164,80,255,.14)",
      border: "1px solid rgba(164,80,255,.30)",
      color: "#e8d6ff",
    };
  if (d.mult === 2)
    return {
      ...base,
      background: "rgba(80,200,255,.12)",
      border: "1px solid rgba(80,200,255,.30)",
      color: "#d6f3ff",
    };
  return {
    ...base,
    background: "rgba(255,198,58,.10)",
    border: "1px solid rgba(255,198,58,.22)",
    color: "#ffe7b0",
  };
}

function chipStyleMini(d?: UIDart): React.CSSProperties {
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 28,
    height: 18,
    padding: "0 6px",
    borderRadius: 999,
    fontWeight: 1000,
    fontSize: 10,
    border: "1px solid rgba(255,255,255,.10)",
    background: "rgba(0,0,0,.55)",
    lineHeight: "18px",
    transform: "translateY(-1px)",
  };

  if (!d) return base;
  if (d.v === 0) return { ...base, color: "rgba(255,255,255,.60)" };

  if (d.v === 25) {
    return d.mult === 2
      ? {
          ...base,
          background: "rgba(255,80,80,.14)",
          border: "1px solid rgba(255,80,80,.30)",
          color: "#ffd2d2",
        }
      : {
          ...base,
          background: "rgba(80,180,255,.14)",
          border: "1px solid rgba(80,180,255,.30)",
          color: "#d6efff",
        };
  }

  if (d.mult === 3)
    return {
      ...base,
      background: "rgba(164,80,255,.14)",
      border: "1px solid rgba(164,80,255,.30)",
      color: "#e8d6ff",
    };
  if (d.mult === 2)
    return {
      ...base,
      background: "rgba(80,200,255,.12)",
      border: "1px solid rgba(80,200,255,.30)",
      color: "#d6f3ff",
    };
  return {
    ...base,
    background: "rgba(255,198,58,.10)",
    border: "1px solid rgba(255,198,58,.22)",
    color: "#ffe7b0",
  };
}

function chipStyleVisit(d?: UIDart) {
  const base = chipStyleMini(d);
  return {
    ...base,
    flex: 1,
    minWidth: 0,
    height: 28,
    padding: "6px 8px",
    fontSize: 13,
    borderRadius: 12,
    lineHeight: "16px",
  } as React.CSSProperties;
}


function isProgressiveKillerConfig(config: any) {
  const variant = String(config?.variantId || config?.gameId || "").toLowerCase();
  return variant === "progressive" || variant === "killer_progressive";
}

function rulesText(config: KillerConfig) {
  if (isProgressiveKillerConfig(config)) {
    const target = clampInt((config as any)?.progressiveTarget, 1, 9, 5);
    return [
      { title: "Objectif", body: "Être le dernier joueur vivant. Un joueur n'est éliminé que lorsque son nombre de cœurs passe sous 0." },
      { title: "Attribution", body: "Chaque joueur humain lance avec sa main opposée puis saisit le numéro obtenu. Les BOTS IA/CPU reçoivent automatiquement un numéro libre unique et ne passent jamais par cet écran." },
      { title: "Progression", body: `Tous commencent à 0 cœur. Sur son propre numéro : simple +1, double +2, triple +3, avec un maximum de ${target}.` },
      { title: "Statut KILLER", body: `À ${target} cœurs, le petit logo KILLER apparaît et le joueur peut attaquer. Dès qu'il redescend sous ${target}, il perd immédiatement ce statut et doit revenir à ${target}.` },
      { title: "Attaques", body: "Seul un KILLER peut toucher le numéro d'un adversaire : simple −1, double −2, triple −3. À 0 le joueur reste vivant ; sous 0 il est éliminé." },
    ];
  }

  const lives = clampInt((config as any)?.lives, 1, 9, 3);

  const numberAssignMode: "none" | "throw" | "random" =
    ((config as any)?.numberAssignMode as any) ||
    (((config as any)?.selectNumberByThrow ? "throw" : "none") as any);


  const becomeRuleText =
    config.becomeRule === "double"
      ? "Pour devenir KILLER, il faut toucher TON numéro en DOUBLE."
      : "Pour devenir KILLER, il suffit de toucher TON numéro, même en SIMPLE.";

  const damageText =
    config.damageRule === "multiplier"
      ? "Les dégâts suivent S/D/T : simple = 1, double = 2, triple = 3."
      : "Chaque touche inflige toujours 1 dégât, peu importe S/D/T.";

  const selfHitWhileKiller = truthy((config as any)?.selfHitWhileKiller ?? (config as any)?.rules?.selfHitWhileKiller);
  const selfHitUsesMultiplier = truthy((config as any)?.selfHitUsesMultiplier ?? (config as any)?.rules?.selfHitUsesMultiplier);
  const lifeSteal = truthy((config as any)?.lifeSteal ?? (config as any)?.rules?.lifeSteal);
  const blindKiller = truthy((config as any)?.blindKiller ?? (config as any)?.rules?.blindKiller ?? (config as any)?.rules?.blind_killer);

  const bullSplash = truthy((config as any)?.bullSplash ?? (config as any)?.rules?.bullSplash);
  const bullHeal = truthy((config as any)?.bullHeal ?? (config as any)?.rules?.bullHeal);
  const bullHealLives = clampInt((config as any)?.bullHealLives ?? (config as any)?.rules?.bullHealLives ?? (config as any)?.bull_heal_lives ?? 1, 1, 3, 1);
  const bullHealFull = truthy((config as any)?.bullHealFull ?? (config as any)?.rules?.bullHealFull ?? (config as any)?.bull_heal_full);
  const bullRotate = truthy((config as any)?.bullRotate ?? (config as any)?.rules?.bullRotate);

  const shieldOnDBull = truthy((config as any)?.shieldOnDBull ?? (config as any)?.rules?.shieldOnDBull ?? (config as any)?.shield_on_dbull);
  const disarmOnDBull = truthy((config as any)?.disarmOnDBull ?? (config as any)?.rules?.disarmOnDBull);
  const dbullRotate = truthy((config as any)?.dbullRotate ?? (config as any)?.rules?.dbullRotate);

  const resurrectionMode = String((config as any)?.resurrectionMode ?? (config as any)?.rules?.resurrectionMode ?? "off");
  const resurrectionLives = clampInt((config as any)?.resurrectionLives ?? (config as any)?.rules?.resurrectionLives ?? 1, 1, 9, 1);

  const shieldLines: string[] = [];
  if (shieldOnDBull) {
    shieldLines.push("Bouclier DBULL : toucher DBULL peut accorder un bouclier bleu qui bloque les dégâts.");
    shieldLines.push("Contre sur DOUBLE : un double adverse sur le numéro du joueur protégé casse totalement le bouclier.");
    shieldLines.push("Contre sur TRIPLE : un triple adverse retire 50 % du bouclier. Deux triples annulent donc le bouclier.");
  }

  const dbullLines: string[] = [];
  if (shieldOnDBull) dbullLines.push("DBULL = Bouclier.");
  if (bullHealFull) dbullLines.push("DBULL = Soins max : le tireur récupère toutes ses vies.");
  if (disarmOnDBull) dbullLines.push("DBULL = Désarmement : tous les autres KILLER sont désarmés, sauf le tireur.");
  if (dbullRotate) dbullLines.push("Rotation DBULL : si plusieurs fonctions DBULL sont actives, la fonction alterne tour après tour.");
  if (!dbullLines.length) dbullLines.push("DBULL : aucune fonction spéciale active.");

  const bullLines: string[] = [];
  if (bullSplash) bullLines.push("BULL dégâts à tous : le bull inflige des dégâts à tous les adversaires vivants selon la configuration.");
  if (bullHeal) bullLines.push(`BULL soin : le bull/DBULL redonne ${bullHealLives} vie(s) au tireur.`);
  if (bullRotate) bullLines.push("Rotation BULL : si plusieurs fonctions BULL sont actives, la fonction alterne tour après tour.");
  if (!bullLines.length) bullLines.push("BULL : aucune fonction spéciale active.");

  const resurrectionLines: string[] = [];
  if (resurrectionMode !== "off") {
    resurrectionLines.push(`Résurrection active : un joueur DEAD peut revenir en jeu si un joueur vivant touche son numéro. Vies rendues : ${resurrectionLives}.`);
    resurrectionLines.push("Après résurrection, le joueur gagne une protection blanche temporaire jusqu’à son prochain tour.");
    resurrectionLines.push("Le contour blanc reste visible pour identifier un joueur ressuscité.");
  } else {
    resurrectionLines.push("Résurrection désactivée.");
  }

  return [
    {
      title: "Objectif",
      body: "Éliminer tous les adversaires. Le dernier joueur vivant gagne la partie.",
    },
    {
      title: "Mise en place",
      body:
        `Chaque joueur commence avec ${lives} vie(s).\n` +
        (numberAssignMode === "throw"
          ? "Les joueurs humains choisissent leur numéro au 1er lancer. Les BOTS IA/CPU reçoivent automatiquement un numéro libre unique."
          : numberAssignMode === "random"
            ? "Les numéros sont attribués aléatoirement avant le début de la partie, sans modifier l'ordre de départ configuré."
            : "Chaque joueur reçoit un numéro dès le départ et doit le toucher pour devenir KILLER."),
    },
    {
      title: "Base du mode",
      body: `${becomeRuleText}\n${damageText}`,
    },
    {
      title: "Variantes générales",
      body:
        `${selfHitWhileKiller ? "Auto-pénalité active : toucher son propre numéro quand on est KILLER fait perdre des vies." : "Auto-pénalité désactivée."}\n` +
        `${selfHitUsesMultiplier ? "La pénalité suit le multiplicateur S/D/T." : "La pénalité reste fixe."}\n` +
        `${lifeSteal ? "Vol de vies actif : les vies perdues par la cible sont transférées au tireur." : "Vol de vies désactivé."}\n` +
        `${blindKiller ? "Blind Killer actif : les numéros sont masqués pendant la partie." : "Blind Killer désactivé."}`,
    },
    {
      title: "Fonctions BULL",
      body: bullLines.join("\n"),
    },
    {
      title: "Fonctions DBULL",
      body: dbullLines.join("\n"),
    },
    {
      title: "Bouclier",
      body: shieldLines.length ? shieldLines.join("\n") : "Aucun bouclier spécial actif dans cette partie.",
    },
    {
      title: "Résurrection",
      body: resurrectionLines.join("\n"),
    },
    {
      title: "Lecture visuelle",
      body:
        "Petit bouclier bleu : bouclier DBULL actif.\n" +
        "Petit bouclier blanc : protection temporaire après résurrection.\n" +
        "Contour blanc : joueur ressuscité identifié visuellement.",
    },
  ];
}


function ResurrectionAura({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div
      style={{
        position: "absolute",
        inset: compact ? -2 : -4,
        borderRadius: "50%",
        border: "2px solid rgba(255,255,255,.95)",
        boxShadow:
          "0 0 0 2px rgba(255,255,255,.18) inset, 0 0 16px rgba(255,255,255,.60), 0 0 30px rgba(255,255,255,.34)",
        background:
          "radial-gradient(circle at 30% 30%, rgba(255,255,255,.22), rgba(255,255,255,.10) 45%, rgba(255,255,255,.04) 68%, transparent 75%)",
        pointerEvents: "none",
        zIndex: 3,
      }}
    />
  );
}

function ShieldAura({
  turns,
  compact = false,
  hideBadge = false,
  showCompactTurns = false,
}: {
  turns: number;
  compact?: boolean;
  hideBadge?: boolean;
  showCompactTurns?: boolean;
}) {
  if (turns <= 0) return null;
  const badgeW = compact ? 24 : 30;
  const badgeH = compact ? 28 : 34;
  const showTurns = !compact || showCompactTurns;
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: compact ? -2 : -3,
          borderRadius: "50%",
          border: "2px solid rgba(90, 220, 255, .96)",
          boxShadow:
            "0 0 0 2px rgba(90,220,255,.18) inset, 0 0 16px rgba(90,220,255,.50), 0 0 28px rgba(90,220,255,.28)",
          background:
            "radial-gradient(circle at 30% 30%, rgba(170,245,255,.18), rgba(80,195,255,.10) 45%, rgba(20,110,190,.05) 68%, transparent 75%)",
          pointerEvents: "none",
          zIndex: 4,
        }}
      />
      {!hideBadge ? (
        <div
          title={`Bouclier actif (${turns} tour${turns > 1 ? "s" : ""})`}
          style={{
            position: "absolute",
            right: compact ? -6 : -4,
            top: compact ? -8 : -10,
            width: badgeW,
            height: badgeH,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            zIndex: 8,
            filter: "drop-shadow(0 4px 12px rgba(0,0,0,.45)) drop-shadow(0 0 12px rgba(90,220,255,.42))",
          }}
        >
          <svg
            width={badgeW}
            height={badgeH}
            viewBox="0 0 44 50"
            style={{ position: "absolute", inset: 0, overflow: "visible" }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`shieldBadgeGrad-${compact ? "c" : "n"}-${turns}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="rgba(128,245,255,.98)" />
                <stop offset="0.55" stopColor="rgba(34,170,236,.98)" />
                <stop offset="1" stopColor="rgba(8,95,176,.98)" />
              </linearGradient>
            </defs>
            <path
              d="M22 2 L39 8 V21 C39 32 31 41 22 47 C13 41 5 32 5 21 V8 Z"
              fill={`url(#shieldBadgeGrad-${compact ? "c" : "n"}-${turns})`}
              stroke="rgba(255,255,255,.9)"
              strokeWidth="1.8"
            />
            <path
              d="M22 6 L35 10 V21 C35 30 29 37 22 42 C15 37 9 30 9 21 V10 Z"
              fill="rgba(255,255,255,.10)"
            />
          </svg>
          <div
            style={{
              position: "relative",
              zIndex: 1,
              display: "grid",
              placeItems: "center",
              color: "#f4fdff",
              fontWeight: 1000,
              fontSize: compact ? 11 : 13,
              lineHeight: 1,
              textShadow: "0 1px 6px rgba(0,0,0,.55)",
              transform: `translateY(${compact ? 1 : 2}px)`,
            }}
          >
            {showTurns ? turns : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function ResurrectShieldAura({ compact = false }: { compact?: boolean }) {
  const badgeW = compact ? 24 : 30;
  const badgeH = compact ? 28 : 34;
  const id = `resShieldBadge-${compact ? "c" : "n"}`;
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: compact ? -2 : -3,
          borderRadius: "50%",
          border: "2px solid rgba(255,255,255,.96)",
          boxShadow:
            "0 0 0 2px rgba(255,255,255,.18) inset, 0 0 16px rgba(255,255,255,.50), 0 0 28px rgba(255,255,255,.28)",
          background:
            "radial-gradient(circle at 30% 30%, rgba(255,255,255,.18), rgba(255,255,255,.10) 45%, rgba(200,200,200,.05) 68%, transparent 75%)",
          pointerEvents: "none",
          zIndex: 4,
        }}
      />
      <div
        title="Protection de résurrection"
        style={{
          position: "absolute",
          right: compact ? -6 : -4,
          top: compact ? -8 : -10,
          width: badgeW,
          height: badgeH,
          display: "grid",
          placeItems: "center",
          pointerEvents: "none",
          zIndex: 8,
          filter: "drop-shadow(0 4px 12px rgba(0,0,0,.45)) drop-shadow(0 0 12px rgba(255,255,255,.42))",
        }}
      >
        <svg
          width={badgeW}
          height={badgeH}
          viewBox="0 0 44 50"
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgba(255,255,255,.98)" />
              <stop offset="0.55" stopColor="rgba(228,228,228,.98)" />
              <stop offset="1" stopColor="rgba(176,176,176,.98)" />
            </linearGradient>
          </defs>
          <path
            d="M22 2 L39 8 V21 C39 32 31 41 22 47 C13 41 5 32 5 21 V8 Z"
            fill={`url(#${id})`}
            stroke="rgba(255,255,255,.9)"
            strokeWidth="1.8"
          />
          <path
            d="M22 6 L35 10 V21 C35 30 29 37 22 42 C15 37 9 30 9 21 V10 Z"
            fill="rgba(255,255,255,.10)"
          />
        </svg>
      </div>
    </>
  );
}

function ShieldTurnsChip({ turns }: { turns: number }) {
  if (turns <= 0) return null;
  return (
    <div
      title={`Bouclier actif (${turns} tour${turns > 1 ? "s" : ""})`}
      style={{
        width: 30,
        height: 36,
        position: "relative",
        display: "grid",
        placeItems: "center",
        filter: "drop-shadow(0 0 10px rgba(60,210,255,.22))",
        flex: "0 0 auto",
      }}
    >
      <svg
        width="30"
        height="36"
        viewBox="0 0 44 50"
        style={{ position: "absolute", inset: 0 }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`shieldChipGrad-${turns}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(120,245,255,.30)" />
            <stop offset="0.6" stopColor="rgba(30,148,220,.28)" />
            <stop offset="1" stopColor="rgba(8,72,130,.32)" />
          </linearGradient>
        </defs>
        <path
          d="M22 2 L39 8 V21 C39 32 31 41 22 47 C13 41 5 32 5 21 V8 Z"
          fill={`url(#shieldChipGrad-${turns})`}
          stroke="rgba(95,230,255,.82)"
          strokeWidth="1.8"
        />
        <path
          d="M22 6 L35 10 V21 C35 30 29 37 22 42 C15 37 9 30 9 21 V10 Z"
          fill="rgba(255,255,255,.06)"
        />
      </svg>
      <div
        style={{
          position: "relative",
          zIndex: 1,
          color: "rgba(220,250,255,.98)",
          fontSize: 12,
          fontWeight: 1000,
          lineHeight: 1,
          transform: "translateY(1px)",
          textShadow: "0 1px 6px rgba(0,0,0,.6)",
        }}
      >
        {turns}
      </div>
    </div>
  );
}

function AvatarMedallion({
  size,
  src,
  name,
  shieldTurns = 0,
  resurrected = false,
  resurrectShield = false,
  compactShield = false,
  hideShieldBadge = false,
  showCompactShieldTurns = false,
}: {
  size: number;
  src?: string | null;
  name?: string;
  shieldTurns?: number;
  resurrected?: boolean;
  resurrectShield?: boolean;
  compactShield?: boolean;
  hideShieldBadge?: boolean;
  showCompactShieldTurns?: boolean;
}) {
  const initials = String(name || "J")
    .trim()
    .slice(0, 1)
    .toUpperCase();
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "visible",
        background: "transparent",
        position: "relative",
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          overflow: "hidden",
          background: "transparent",
          position: "relative",
          zIndex: 1,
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
              borderRadius: "50%",
              background: "rgba(255,255,255,.06)",
              border: "1px solid rgba(255,255,255,.10)",
              fontWeight: 1000,
              color: "#fff",
            }}
          >
            {initials}
          </div>
        )}
      </div>
      {resurrected ? <ResurrectionAura compact={compactShield} /> : null}
      {resurrectShield ? <ResurrectShieldAura compact={compactShield} /> : null}
      <ShieldAura turns={Math.max(0, Number(shieldTurns || 0))} compact={compactShield} hideBadge={hideShieldBadge} showCompactTurns={showCompactShieldTurns} />
    </div>
  );
}

function KillerIcon({
  size = 26,
  variant = "active",
}: {
  size?: number;
  variant?: "active" | "list";
}) {
  const src = variant === "list" ? killerListIcon : killerActiveIcon;
  return (
    <img
      src={src}
      alt="Killer"
      style={{
        width: size,
        height: size,
        marginLeft: 6,
        display: "inline-block",
        verticalAlign: "middle",
        objectFit: "contain",
        filter: "contrast(1.1) brightness(1.05)",
      }}
    />
  );
}

function DeadIcon({
  size = 18,
  variant = "list",
}: {
  size?: number;
  variant?: "active" | "list";
}) {
  const src = variant === "active" ? deadActiveIcon : deadListIcon;
  return (
    <img
      src={src}
      alt="Dead"
      style={{
        width: size,
        height: size,
        marginLeft: 6,
        display: "inline-block",
        verticalAlign: "middle",
        objectFit: "contain",
        filter: "contrast(1.15) brightness(1.05)",
      }}
    />
  );
}

function StatRow({ label, value }: { label: string; value: any }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr auto",
        gap: 10,
        alignItems: "center",
      }}
    >
      <div style={{ fontSize: 11, opacity: 0.85 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 1000 }}>{value}</div>
    </div>
  );
}

// -----------------------------
// ✅ Heart KPI (VIES) — label supprimé
// ✅ coeur rose clair + chiffre BLANC (lisible)
// -----------------------------
function HeartKpi({ value, resurrected = false }: { value: any; resurrected?: boolean }) {
  const pink = "#ff79d6"; // coeur rose clair

  return (
    <div
      style={{
        width: 56,
        height: 48,
        position: "relative",
        display: "grid",
        placeItems: "center",
        filter: resurrected
          ? "drop-shadow(0 0 8px rgba(255,255,255,.42)) drop-shadow(0 0 18px rgba(255,255,255,.30)) drop-shadow(0 10px 18px rgba(255,121,214,.22))"
          : "drop-shadow(0 10px 18px rgba(255,121,214,.22))",
      }}
    >
      <svg
        width="56"
        height="48"
        viewBox="0 0 48 42"
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <linearGradient id="heartPinkG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(255,121,214,.36)" />
            <stop offset="1" stopColor="rgba(0,0,0,.42)" />
          </linearGradient>
        </defs>
        <path
          d="M24 40s-18-10.8-18-24C6 9.6 10.2 5 16 5c3.1 0 6 1.5 8 4.2C26 6.5 28.9 5 32 5c5.8 0 10 4.6 10 11 0 13.2-18 24-18 24z"
          fill="url(#heartPinkG)"
          stroke="rgba(255,121,214,.82)"
          strokeWidth="1.35"
        />
        {/* glow */}
        <path
          d="M24 39s-17-10.2-17-23C7 10.1 11 6 16 6c3 0 5.6 1.6 7.4 4.2C25.4 7.6 28 6 32 6c5 0 9 4.1 9 10 0 12.8-17 23-17 23z"
          fill="rgba(255,121,214,.10)"
        />
      </svg>

      <div
        style={{
          position: "relative",
          textAlign: "center",
          lineHeight: 1,
          fontSize: 18,
          fontWeight: 1000,
          color: "#fff", // ✅ BLANC
          transform: "translateY(2px)",
          textShadow:
            "0 2px 10px rgba(0,0,0,.55), 0 1px 0 rgba(0,0,0,.35)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

// -----------------------------
// ✅ Mini coeur (carousel) — chiffre dedans
// ✅ halo blanc léger (toujours)
// ✅ halo rose léger si actif
// -----------------------------
function MiniHeart({ value, active, resurrected = false }: { value: any; active?: boolean; resurrected?: boolean }) {
  const filter = resurrected
    ? `drop-shadow(0 0 6px rgba(255,255,255,.48)) drop-shadow(0 0 14px rgba(255,255,255,.34))${active ? " drop-shadow(0 0 10px rgba(255,121,214,.26))" : ""}`
    : active
    ? `drop-shadow(0 0 5px rgba(255,255,255,.30)) drop-shadow(0 0 10px rgba(255,121,214,.38))`
    : `drop-shadow(0 0 5px rgba(255,255,255,.22))`;

  return (
    <div
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: 32,
        height: 28,
        position: "relative",
        filter,
      }}
      aria-label={`Vies: ${value}`}
      title={`Vies: ${value}`}
    >
      <svg width="32" height="28" viewBox="0 0 48 42">
        <path
          d="M24 40s-18-10.8-18-24C6 9.6 10.2 5 16 5c3.1 0 6 1.5 8 4.2C26 6.5 28.9 5 32 5c5.8 0 10 4.6 10 11 0 13.2-18 24-18 24z"
          fill="rgba(255,121,214,.36)"
          stroke={resurrected ? "rgba(255,255,255,.92)" : "rgba(255,255,255,.55)"}   // ✅ halo blanc léger via stroke + drop-shadow
          strokeWidth="1.2"
        />
        <path
          d="M24 39s-17-10.2-17-23C7 10.1 11 6 16 6c3 0 5.6 1.6 7.4 4.2C25.4 7.6 28 6 32 6c5 0 9 4.1 9 10 0 12.8-17 23-17 23z"
          fill="rgba(255,121,214,.12)"
        />
      </svg>

      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          fontWeight: 1000,
          color: "#fff",
          transform: "translateY(1px)",
          textShadow: "0 0 6px rgba(255,255,255,.22), 0 2px 8px rgba(0,0,0,.55)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

// -----------------------------
// ✅ Survivants KPI (buste)
// - Silhouette BLANCHE
// - Chiffre ROSE FONCÉ + contour blanc
// - Halo rose TRÈS léger autour de la silhouette
// -----------------------------
function SurvivorKpi({ value }: { value: any }) {
  const textPinkDark = "#7a0f44";

  return (
    <div
      style={{
        width: 56,
        height: 48,
        position: "relative",
        display: "grid",
        placeItems: "center",
        filter: "drop-shadow(0 0 4px rgba(255, 55, 170, .16))", // ✅ halo rose très léger
      }}
    >
      <svg
        width="56"
        height="48"
        viewBox="0 0 56 48"
        style={{ position: "absolute", inset: 0 }}
      >
        {/* tête */}
        <path
          d="M28 25c6 0 11-5 11-11S34 3 28 3 17 8 17 14s5 11 11 11z"
          fill="#ffffff"
          stroke="rgba(255,255,255,.9)"
          strokeWidth="1.1"
        />

        {/* buste */}
        <path
          d="M10 45c1-10 10-16 18-16s17 6 18 16"
          fill="#ffffff"
          stroke="rgba(255,255,255,.85)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>

      {/* chiffre avec CONTOUR BLANC */}
      <div
        style={{
          position: "relative",
          textAlign: "center",
          lineHeight: 1,
          fontSize: 18,
          fontWeight: 1000,
          color: textPinkDark,
          transform: "translateY(2px)",
          textShadow: `
            -1px -1px 0 #fff,
             1px -1px 0 #fff,
            -1px  1px 0 #fff,
             1px  1px 0 #fff,
             0  0  6px rgba(255,255,255,.22)
          `,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function HeaderChip({
  num,
  lives,
  active,
  eliminated,
  name,
  avatar,
}: {
  num: string;
  lives: number;
  active: boolean;
  eliminated: boolean;
  name?: string;
  avatar?: string | null;
}) {
  const halo = active
    ? "0 0 0 1px rgba(255,198,58,.35), 0 0 14px rgba(255,198,58,.25)"
    : "none";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "4px 10px",
        borderRadius: 999,
        background: "rgba(0,0,0,.35)",
        border: "1px solid rgba(255,255,255,.12)",
        boxShadow: halo,
        opacity: eliminated ? 0.4 : 1,
      }}
      title={name}
    >
      <div
        style={{
          fontWeight: 1000,
          fontSize: 13,
          color: "#ffc63a",
        }}
      >
        {num}
      </div>

      <MiniHeart value={lives} active={active} />
    </div>
  );
}

// -----------------------------
// ✅ SFX (mp3 via /public) + fallback beeps
// + UNLOCK (autoplay) : on déclenche au 1er geste utilisateur
// -----------------------------
function useKillerSfx(enabled: boolean) {
  const ctxRef = React.useRef<AudioContext | null>(null);
  const audRef = React.useRef<Record<string, HTMLAudioElement | null>>({});
  const unlockedRef = React.useRef(false);

  // ⚠️ /public/sounds => URL runtime = /sounds/...
  // Robust: essaye plusieurs variantes de casse si ton repo mélange minuscules/majuscules.
  const paths = React.useMemo(() => {
    const cand = (base: string) => {
      // base doit être un chemin "/sounds/xxx.mp3"
      // On tente: tel quel, puis variante avec "Kill"/"Killer" selon les cas.
      const alts: string[] = [base];

      // killer-kill-X => killer-Kill-X
      if (base.includes("killer-kill-")) {
        alts.push(base.replace("killer-kill-", "killer-Kill-"));
      }
      // killer-song => Killer-song
      if (base.includes("killer-song")) {
        alts.push(base.replace("killer-song", "Killer-song"));
      }
      // killer-become => Killer-become
      if (base.includes("killer-become")) {
        alts.push(base.replace("killer-become", "killer-become")); // noop (placeholder)
        alts.push(base.replace("killer-become", "Killer-become"));
      }
      // dead / last-dead => Killer-Dead etc (au cas où)
      if (base.includes("killer-dead")) {
        alts.push(base.replace("killer-dead", "killer-Dead"));
        alts.push(base.replace("killer-dead", "Killer-dead"));
        alts.push(base.replace("killer-dead", "Killer-Dead"));
      }
      if (base.includes("killer-last-dead")) {
        alts.push(base.replace("killer-last-dead", "killer-last-Dead"));
        alts.push(base.replace("killer-last-dead", "Killer-last-dead"));
        alts.push(base.replace("killer-last-dead", "Killer-last-Dead"));
      }
      // dart-hit => Dart-hit
      if (base.includes("dart-hit")) {
        alts.push(base.replace("dart-hit", "dart-Hit"));
        alts.push(base.replace("dart-hit", "Dart-hit"));
        alts.push(base.replace("dart-hit", "Dart-Hit"));
      }

      // unique
      return Array.from(new Set(alts));
    };

    return {
      hit: cand("/sounds/dart-hit.mp3"),
      kill1: cand("/sounds/killer-kill-1.mp3"),
      kill2: cand("/sounds/killer-kill-2.mp3"),
      kill3: cand("/sounds/killer-kill-3.mp3"),
      self1: cand("/sounds/killer-selfhit-1.mp3"),
      self2: cand("/sounds/killer-selfhit-2.mp3"),
      self3: cand("/sounds/killer-selfhit-3.mp3"),
      auto1: cand("/sounds/killer-autokill-1.mp3"),
      auto2: cand("/sounds/killer-autokill-2.mp3"),
      auto3: cand("/sounds/killer-autokill-3.mp3"),
      dead: cand("/sounds/killer-dead.mp3"),
      intro: cand("/sounds/killer-song.mp3"),
      lastDead: cand("/sounds/killer-last-dead.mp3"),
      become: cand("/sounds/killer-become.mp3"),
      resurrect: Array.from(new Set([
        ...cand("/sounds/killer-resurrect.mp3"),
        ...cand("/sounds/Killer-resurrect.mp3"),
        ...cand("/sounds/killer-resurrection.mp3"),
        ...cand("/sounds/resusciter.mp3"),
        ...cand("/sounds/ressusciter.mp3"),
      ])),
    };
  }, []);

  const ensureAudio = React.useCallback((cacheKey: string, src: string) => {
    try {
      if (audRef.current[cacheKey]) return audRef.current[cacheKey]!;
      const a = new Audio(src);
      a.preload = "auto";
      a.volume = 0.85;
      audRef.current[cacheKey] = a;
      return a;
    } catch {
      audRef.current[cacheKey] = null;
      return null;
    }
  }, []);

  const playCandidates = React.useCallback(
    (key: string, sources: string[], vol = 0.85, restart = true) => {
      const category = key === "hit" ? "impact" : "arcade";
      if (!enabled || !isAudioCategoryEnabled(category)) return false;
      const list = (sources || []).filter(Boolean);
      if (!list.length) return false;

      // Tentative séquentielle (best effort). On log uniquement si tout échoue.
      const tryAt = (i: number) => {
        if (i >= list.length) {
          console.warn("[KillerSFX] all candidates failed:", key, sources);
          return;
        }
        const src = list[i];
        const cacheKey = `${key}::${src}`;
        const a = ensureAudio(cacheKey, src);
        if (!a) return tryAt(i + 1);

        try {
          if (restart) {
            a.pause();
            a.currentTime = 0;
          }
          a.volume = resolveAudioVolume(vol, category);

          // Si le fichier n'existe pas, on recevra souvent onerror / promise rejection
          const onError = () => {
            a.removeEventListener("error", onError as any);
            tryAt(i + 1);
          };
          a.addEventListener("error", onError as any, { once: true } as any);

          const p = a.play();
          if (p && typeof (p as any).catch === "function") {
            (p as any).catch((err: any) => {
              a.removeEventListener("error", onError as any);
              console.warn("[KillerSFX] play failed:", key, src, err);
              tryAt(i + 1);
            });
          }
        } catch (err) {
          console.warn("[KillerSFX] play threw:", key, src, err);
          tryAt(i + 1);
        }
      };

      tryAt(0);
      return true;
    },
    [enabled, ensureAudio]
  );

  const beep = React.useCallback(
    (freq: number, durMs: number, gain = 0.06) => {
      if (!enabled || !isAudioCategoryEnabled("arcade")) return;
      try {
        const AC: any =
          (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;

        const ctx = ctxRef.current || new AC();
        ctxRef.current = ctx;

        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = freq;
        const effectiveGain = resolveAudioVolume(gain, "arcade");
        if (effectiveGain <= 0) return;
        g.gain.value = effectiveGain;

        o.connect(g);
        g.connect(ctx.destination);

        const t0 = ctx.currentTime;
        o.start(t0);
        o.stop(t0 + durMs / 1000);

        g.gain.setValueAtTime(effectiveGain, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
      } catch {}
    },
    [enabled]
  );

  const unlock = React.useCallback(() => {
    if (!enabled) return;
    if (unlockedRef.current) return;
    unlockedRef.current = true;

    try {
      const AC: any =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AC) {
        const ctx = ctxRef.current || new AC();
        ctxRef.current = ctx;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      }
    } catch {}

    // précharge (best effort)
    try {
      Object.entries(paths).forEach(([k, srcs]) => {
        const first = (srcs as any)?.[0];
        if (first) ensureAudio(`${k}::${first}`, first);
      });
    } catch {}
  }, [enabled, ensureAudio, paths]);

  return React.useMemo(() => {
    return {
      unlock,

      intro: () => {
        const ok = playCandidates("intro", paths.intro, 0.55, true);
        if (!ok) {
          beep(520, 60, 0.03);
          setTimeout(() => beep(740, 60, 0.03), 80);
        }
      },

      hit: () => {
        const ok = playCandidates("hit", paths.hit, 0.85);
        if (!ok) beep(780, 40, 0.05);
      },

      become: () => {
        const ok = playCandidates("become", paths.become, 0.8, true);
        if (!ok) {
          beep(520, 60, 0.05);
          setTimeout(() => beep(740, 70, 0.05), 70);
          setTimeout(() => beep(980, 90, 0.05), 150);
        }
      },

      resurrect: () => {
        const preferred = Array.from(
          new Set(
            (paths.resurrect || []).filter((src) =>
              /(?:^|\/)(?:Killer-resurrect|killer-resurrection)\.mp3$/i.test(String(src || ""))
            )
          )
        );
        const pool = preferred.length ? preferred : (paths.resurrect || []).filter(Boolean);
        const shuffled = pool.length > 1
          ? pool
              .map((src) => ({ src, sort: Math.random() }))
              .sort((a, b) => a.sort - b.sort)
              .map((x) => x.src)
          : pool;
        const ok = playCandidates("resurrect", shuffled, 0.92, true);
        if (!ok) {
          beep(860, 70, 0.045);
          setTimeout(() => beep(1080, 90, 0.05), 80);
          setTimeout(() => beep(1320, 120, 0.05), 170);
          try {
            const synth = (window as any)?.speechSynthesis;
            if (synth && typeof SpeechSynthesisUtterance !== "undefined") {
              const u = new SpeechSynthesisUtterance("Ressuscité");
              u.lang = "fr-FR";
              u.volume = 0.95;
              u.rate = 0.98;
              u.pitch = 1.12;
              synth.cancel?.();
              synth.speak(u);
            }
          } catch {}
        }
      },

      // ✅ S/D/T : mult => kill1/kill2/kill3
      kill: (mult: Mult) => {
        const ok =
          mult === 3
            ? playCandidates("kill3", paths.kill3, 0.9)
            : mult === 2
            ? playCandidates("kill2", paths.kill2, 0.9)
            : playCandidates("kill1", paths.kill1, 0.9);

        if (!ok) {
          beep(220, 90, 0.07);
          setTimeout(() => beep(160, 120, 0.07), 90);
        }
      },

      // ✅ SELF-HIT (auto-pénalité) : mult => killer-selfhit-1/2/3
      selfHit: (mult: Mult) => {
        const ok =
          mult === 3
            ? playCandidates("self3", paths.self3, 0.9)
            : mult === 2
            ? playCandidates("self2", paths.self2, 0.9)
            : playCandidates("self1", paths.self1, 0.9);

        if (!ok) {
          beep(320, 80, 0.06);
          setTimeout(() => beep(260, 110, 0.06), 80);
        }
      },

      // ✅ AUTO-KILL : mult => killer-autokill-1/2/3
      autoKill: (mult: Mult) => {
        const ok =
          mult === 3
            ? playCandidates("auto3", paths.auto3, 0.9)
            : mult === 2
            ? playCandidates("auto2", paths.auto2, 0.9)
            : playCandidates("auto1", paths.auto1, 0.9);

        if (!ok) {
          beep(180, 120, 0.07);
          setTimeout(() => beep(140, 160, 0.07), 110);
        }
      },

      death: () => {
        const ok = playCandidates("dead", paths.dead, 0.9);
        if (!ok) {
          beep(180, 140, 0.07);
          setTimeout(() => beep(120, 160, 0.07), 120);
        }
      },

      lastDead: () => {
        const ok = playCandidates("lastDead", paths.lastDead, 0.9, true);
        if (!ok) {
          beep(180, 160, 0.08);
          setTimeout(() => beep(120, 200, 0.08), 140);
          setTimeout(() => beep(90, 260, 0.08), 320);
        }
      },
    };
  }, [beep, paths, playCandidates, unlock]);
}

// -----------------------------
// ✅ VOICE PACK (FR) + anti-répétition + délai post-SFX
// -----------------------------
const KILL_VOICES = [
  "{killer} a touché {victim}.",
  "{killer} vient de shooter {victim}.",
  "{victim} prend un tir de {killer}.",
  "{killer} frappe {victim}.",
  "{victim} se fait punir par {killer}.",
  "{killer} ne rate pas {victim}.",
  "{killer} descend {victim}.",
  "{victim} vient de se faire cueillir par {killer}.",
  "{killer} envoie {victim} au tapis.",
  "{killer} règle son compte à {victim}.",
  "{killer} sanctionne {victim}.",
  "{victim} est touché. Tir signé {killer}.",
  "{killer} claque un hit sur {victim}.",
  "{killer} allume {victim}.",
  "{killer} met la pression sur {victim}.",
  "{killer} vient de marquer sur {victim}.",
];

const SELF_HIT_VOICES = [
  "{killer} s'est auto touché.",
  "Aïe. {killer} se tire dessus.",
  "{killer} fait une erreur et se touche.",
  "Oups. Auto-hit pour {killer}.",
  "{killer} se punit tout seul.",
  "{killer} se met en difficulté.",
  "{killer} se sanctionne.",
  "Mauvaise cible : {killer} se touche.",
  "Auto-touche. {killer} perd des vies.",
];

const AUTO_KILL_VOICES = [
  "{killer} vient de s'auto éliminer.",
  "Auto-kill pour {killer}.",
  "{killer} se sort tout seul de la partie.",
  "{killer} s'élimine sur une erreur.",
  "C'est terminé pour {killer}. Auto-kill.",
  "{killer} s'est mis K.O. tout seul.",
  "Fin de parcours : {killer} s'auto kill.",
];

type VoiceKind = "kill" | "self_hit" | "auto_kill";

function useKillerVoice(enabled: boolean) {
  const lastVoiceAtRef = React.useRef(0);
  const lastLineRef = React.useRef("");

  const pickNonRepeating = React.useCallback((arr: string[]) => {
    if (!arr?.length) return "";
    if (arr.length === 1) return arr[0];
    let tries = 6;
    let next = arr[Math.floor(Math.random() * arr.length)];
    while (tries-- > 0 && next === lastLineRef.current) {
      next = arr[Math.floor(Math.random() * arr.length)];
    }
    lastLineRef.current = next;
    return next;
  }, []);

  const renderTpl = React.useCallback((tpl: string, vars: Record<string, string>) => {
    return String(tpl || "").replace(/\{(\w+)\}/g, (_: any, k: string) => vars[k] ?? "");
  }, []);

  const speakLater = React.useCallback(
    (kind: VoiceKind, vars: { killer: string; victim?: string }, delayMs = 2300) => {
      if (!enabled || !isMasterAudioEnabled()) return;
      const synth = (globalThis as any).speechSynthesis as SpeechSynthesis | undefined;
      if (!synth) return;

      const now = Date.now();
      if (now - (lastVoiceAtRef.current || 0) < 1800) return;
      lastVoiceAtRef.current = now;

      let pool: string[] = [];
      if (kind === "kill") pool = KILL_VOICES;
      if (kind === "self_hit") pool = SELF_HIT_VOICES;
      if (kind === "auto_kill") pool = AUTO_KILL_VOICES;

      const tpl = pickNonRepeating(pool);
      const text = renderTpl(tpl, {
        killer: vars.killer || "Quelqu'un",
        victim: vars.victim || "",
      }).trim();

      if (!text) return;

      setTimeout(() => {
        if (!isMasterAudioEnabled()) return;
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = "fr-FR";
          u.rate = 1.0;
          u.pitch = 1.0;
          try {
            // évite superpositions (on préfère une phrase claire)
            synth.cancel();
          } catch {}
          synth.speak(u);
        } catch {}
      }, delayMs);
    },
    [enabled, pickNonRepeating, renderTpl]
  );

  return React.useMemo(() => ({ speakLater }), [speakLater]);
}

// -----------------------------
// ✅ Header carousel (avatar zoom + dégradé + numéro + mini cœur vies)
// ✅ CHANGE: plus de "K" sur la photo -> logo killer AVANT le numéro
// ✅ NEW: auto-center scroll sur joueur actif
// ✅ UX: marges réduites + petit padding-top pour voir le halo
// -----------------------------

function KillerBadgeIcon({ size = 14 }: { size?: number }) {
  return (
    <div
      style={{
        display: "grid",
        placeItems: "center",
        minWidth: size + 6,
        height: size + 8,
      }}
      aria-label="Killer"
      title="Killer"
    >
      <KillerIcon size={size + 4} variant="list" />
    </div>
  );
}

function DeadBadgeIcon({ size = 14 }: { size?: number }) {
  return (
    <div
      style={{
        width: size + 10,
        height: size + 10,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        background: "rgba(255,80,80,.18)",
        border: "1px solid rgba(255,80,80,.35)",
        boxShadow: "0 0 10px rgba(255,80,80,.12)",
      }}
      aria-label="Dead"
      title="Dead"
    >
      <span style={{ fontSize: size, lineHeight: 1, transform: "translateY(-0.5px)" }}>☠</span>
    </div>
  );
}

function ZoomAvatarChip({
  src,
  name,
  num,
  lives,
  isActive,
  eliminated,
  badge,
  theme,
  shieldTurns = 0,
  resurrected = false,
}: {
  src?: string | null;
  name?: string;
  num: string;
  lives: number;
  isActive: boolean;
  eliminated: boolean;
  badge?: "K" | "D" | null;
  theme: string;
  shieldTurns?: number;
  resurrected?: boolean;
}) {
  const initials = String(name || "J")
    .trim()
    .slice(0, 1)
    .toUpperCase();
  const shieldActive = Math.max(0, Number(shieldTurns || 0)) > 0;
  const resurrectedActive = !!resurrected;

  const neon = resurrectedActive
    ? `0 0 0 1px rgba(255,255,255,.42), 0 0 18px rgba(255,255,255,.34), 0 0 38px rgba(255,255,255,.18)`
    : shieldActive
    ? `0 0 0 1px rgba(90,220,255,.36), 0 0 14px rgba(90,220,255,.22), 0 0 28px rgba(90,220,255,.12)`
    : isActive
    ? `0 0 0 1px rgba(255,198,58,.25), 0 0 18px rgba(255,198,58,.18), 0 0 42px rgba(255,198,58,.10)`
    : "none";

  return (
    <div
      style={{
        flex: "0 0 auto",
        height: 42,
        borderRadius: 999,
        overflow: "hidden",
        display: "grid",
        gridTemplateColumns: "52px 1fr",
        alignItems: "stretch",
        border: resurrectedActive
          ? "1px solid rgba(255,255,255,.92)"
          : shieldActive
          ? "1px solid rgba(95,230,255,.72)"
          : "1px solid rgba(255,255,255,0.18)",
        background: resurrectedActive
          ? "linear-gradient(180deg, rgba(42,42,46,.96), rgba(12,12,16,.92))"
          : shieldActive
          ? "linear-gradient(180deg, rgba(14,38,56,.92), rgba(7,22,38,.88))"
          : "rgba(0,0,0,0.22)",
        opacity: eliminated ? 0.45 : 1,
        boxShadow: neon,
      }}
      title={name}
    >
      <div style={{ position: "relative", width: 52, height: 42, overflow: "hidden" }}>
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
              filter: resurrectedActive
                ? "contrast(1.08) saturate(1.02) brightness(1.06) drop-shadow(0 0 10px rgba(255,255,255,.24))"
                : shieldActive
                ? "contrast(1.06) saturate(1.08) drop-shadow(0 0 8px rgba(90,220,255,.12))"
                : "contrast(1.05) saturate(1.05)",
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
              background: resurrectedActive
                ? "rgba(255,255,255,.12)"
                : shieldActive
                ? "rgba(50,140,180,.14)"
                : "rgba(255,255,255,.06)",
              borderRight: "1px solid rgba(255,255,255,.08)",
              fontWeight: 1000,
            }}
          >
            {initials}
          </div>
        )}
      </div>

      {/* ✅ NUM + ICON KILLER/DEAD + COEUR */}
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: "0 10px",
        }}
      >
        {badge === "K" ? <KillerBadgeIcon size={14} /> : badge === "D" ? <DeadBadgeIcon size={14} /> : null}

        <div
          style={{
            fontSize: 20,
            fontWeight: 1000,
            color: theme,
            letterSpacing: 0.6,
            textShadow: isActive ? `0 0 12px rgba(255,198,58,.16)` : "none",
          }}
        >
          {num}
        </div>

        {shieldActive ? <ShieldTurnsChip turns={Math.max(0, Number(shieldTurns || 0))} /> : null}
        <MiniHeart value={lives} active={isActive} resurrected={resurrected} />
      </div>
    </div>
  );
}

function TargetsCarousel({
  players,
  activeId,
  theme,
  blindMask,
}: {
  players: KillerPlayerState[];
  activeId?: string | null;
  theme: string;
  blindMask?: boolean;
}) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  React.useEffect(() => {
    if (!activeId) return;
    const wrap = wrapRef.current;
    const el = itemRefs.current[activeId];
    if (!wrap || !el) return;

    const wrapRect = wrap.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();

    const wrapCenter = wrapRect.left + wrapRect.width / 2;
    const elCenter = elRect.left + elRect.width / 2;

    const delta = elCenter - wrapCenter;
    wrap.scrollBy({ left: delta, behavior: "smooth" });
  }, [activeId, players.length]);

  return (
    <div style={{ padding: "2px 2px 0px", marginTop: 2 }}>
      <div
        ref={wrapRef}
        style={{
          display: "flex",
          gap: 10,
          overflowX: "auto",
          paddingBottom: 4,
          paddingTop: 2, // ✅ laisse respirer pour voir halo
          WebkitOverflowScrolling: "touch",
        }}
      >
        {players.map((p) => {
          const isActive = p.id === activeId;
          const num = blindMask
            ? "?"
            : p.killerPhase === "SELECT"
            ? "?"
            : String(p.number || "?");
          const badge = p.eliminated
            ? ("D" as any)
            : p.killerPhase === "ACTIVE"
            ? ("K" as any)
            : null;

          return (
            <div key={p.id} ref={(node) => (itemRefs.current[p.id] = node)}>
              <ZoomAvatarChip
                src={p.avatarDataUrl}
                name={p.name}
                num={num}
                lives={p.lives ?? 0}
                isActive={isActive}
                eliminated={!!p.eliminated}
                badge={badge}
                theme={theme}
                shieldTurns={Math.max(0, Number((p as any)?.shieldTurnsLeft || 0))}
                resurrected={!!(p as any)?.resurrected}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}


// -----------------------------
// ✅ Assign overlay + keypad 1..20 (CENTRÉ)
// -----------------------------
function AssignOverlay({
  open,
  player,
  index,
  total,
  takenNumbers,
  selectBonusShieldOn,
  pendingChoiceNumber,
  progressiveMode = false,
  onPickThrow,
  onPickFreeNumber,
  onPickBullNumber,
  onUndo,
  canUndo,
  assignmentPlayers = [],
}: {
  open: boolean;
  player?: KillerPlayerState | null;
  index: number;
  total: number;
  takenNumbers: Set<number>;
  selectBonusShieldOn: boolean;
  pendingChoiceNumber: PendingChoiceNumber | null;
  progressiveMode?: boolean;
  onPickThrow: (thr: Throw) => void;
  onPickFreeNumber: (n: number) => void;
  onPickBullNumber: (n: number, isDBull: boolean) => void;
  onUndo: () => void;
  canUndo: boolean;
  assignmentPlayers?: KillerPlayerState[];
}) {
  if (!open || !player) return null;

  const btn: React.CSSProperties = {
    height: 40,
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,.12)",
    background: "rgba(0,0,0,.42)",
    color: "#fff",
    fontWeight: 1000,
    cursor: "pointer",
    boxShadow: "0 10px 24px rgba(0,0,0,.25)",
    userSelect: "none",
    WebkitTapHighlightColor: "transparent",
  };

  // Réutilise les tokens CSS officiels du keypad MSS/X01, sans palette locale.
  const pickModeBtn = (mode: "single" | "double" | "triple" | "bull" | "dbull", active: boolean): React.CSSProperties => {
    const tone = mode === "single" ? "s" : mode === "double" ? "d" : mode === "triple" ? "t" : mode === "bull" ? "bull25" : "bull50";
    return {
      ...btn,
      height: 34,
      fontSize: 12,
      letterSpacing: 0.3,
      background: `var(--mss-hit-${tone}-bg)`,
      border: `1px solid var(--mss-hit-${tone}-border)`,
      color: `var(--mss-hit-${tone}-text)`,
      boxShadow: active ? "0 0 0 2px rgba(255,198,58,.90) inset" : (btn.boxShadow as any),
    };
  };
  const undoKeyStyle: React.CSSProperties = {
    ...btn,
    height: 34,
    fontSize: 20,
    background: "linear-gradient(180deg, rgba(255,198,58,.96), rgba(255,175,0,.90))",
    color: "#1a1a1a",
    border: "1px solid rgba(255,180,0,.34)",
    boxShadow: "0 10px 22px rgba(255,170,0,.24)",
    opacity: canUndo ? 1 : 0.45,
    cursor: canUndo ? "pointer" : "not-allowed",
  };

  const [pickMode, setPickMode] = React.useState<"single" | "double" | "triple" | "bull" | "dbull">("single");

  React.useEffect(() => {
    if (!open) return;
    if (pendingChoiceNumber?.playerId === player?.id) return;
    setPickMode("single");
  }, [open, player?.id, pendingChoiceNumber?.playerId]);

  // Sans bonus d’assignation, le choix du secteur est toujours un simple.
  React.useEffect(() => {
    if (!selectBonusShieldOn && pickMode !== "single") setPickMode("single");
  }, [selectBonusShieldOn, pickMode]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9000,
        display: "grid",
        placeItems: "center",
        padding: 14,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          ...card,
          pointerEvents: "auto",
          width: "min(520px, 100%)",
          padding: 14,
          border: "1px solid rgba(255,198,58,.22)",
          background:
            "linear-gradient(180deg, rgba(22,22,23,.92), rgba(8,8,10,.96))",
          boxShadow: "0 18px 55px rgba(0,0,0,.65)",
        }}
      >
        <div
          style={{
            marginTop: 4,
            display: "grid",
            gridTemplateColumns: "72px 1fr",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div style={{ display: "grid", justifyItems: "center", gap: 6 }}>
            <AvatarMedallion
              size={64}
              src={player.avatarDataUrl}
              name={player.name}
              shieldTurns={Math.max(0, Number(player.shieldTurnsLeft || 0))}
              resurrected={!!player.resurrected}
              resurrectShield={!!player.resurrectShield}
            />
            <div
              style={{
                fontSize: 12,
                fontWeight: 1000,
                textAlign: "center",
                textTransform: "uppercase",
                color: gold,
              }}
            >
              {player.name}
            </div>
            {Array.isArray(player.teamMembers) && player.teamMembers.length > 0 && (
              <div style={{ fontSize: 10, textAlign: "center", color: "#fff", maxWidth: 86 }}>
                {teamMemberForTurn(player)?.name || "—"}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "grid", gap: 4, justifyItems: "center", textAlign: "center", minHeight: 48 }}>
              <div
                style={{
                  fontWeight: 1000,
                  letterSpacing: 1.6,
                  textTransform: "uppercase",
                  color: gold,
                  textAlign: "center",
                  fontSize: 12,
                }}
              >
                ASSIGNATION DU NUMÉRO
              </div>
              <div style={{ fontSize: 12, opacity: 0.94, lineHeight: 1.25 }}>
                <b>{progressiveMode ? "Lance avec ta main opposée puis sélectionne le numéro obtenu" : "Sélectionne le résultat réel du lancer"}</b>
              </div>
            </div>
            {pendingChoiceNumber?.playerId === player.id ? (
              <div style={{ display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12, opacity: 0.92, lineHeight: 1.25, textAlign: "center" }}>
                  <b>Choisis maintenant ton numéro libre</b>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "0.58fr 1fr 1fr", gap: 8, justifyContent: "stretch" }}>
                  <button type="button" onClick={onUndo} disabled={!canUndo} style={undoKeyStyle} aria-label="Retour : corriger la dernière attribution" title="Retour / annuler">
                    <span style={{ display: "inline-block", transform: "scaleX(-1)" }}>➜</span>
                  </button>
                  <div />
                  <div />
                </div>
                <div style={{ fontSize: 11, opacity: 0.82, textAlign: "center", color: "rgba(255,214,102,.95)" }}>
                  {pendingChoiceNumber.shieldTurns > 0
                    ? `Numéro libre + bouclier ${shieldLabel(pendingChoiceNumber.shieldTurns)}`
                    : "Numéro libre"}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(5, 1fr)",
                    gap: 8,
                  }}
                >
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
                    const isTaken = takenNumbers?.has(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={isTaken}
                        onClick={() => {
                          if (isTaken) return;
                          onPickFreeNumber(n);
                        }}
                        style={{
                          ...btn,
                          opacity: isTaken ? 0.35 : 1,
                          cursor: isTaken ? "not-allowed" : "pointer",
                          filter: isTaken ? "grayscale(1)" : "none",
                          border: isTaken
                            ? "1px solid rgba(255,255,255,.08)"
                            : "1px solid rgba(255,198,58,.35)",
                          background: isTaken
                            ? "rgba(0,0,0,.25)"
                            : "linear-gradient(180deg,#3a2b10,#1b1408)",
                          color: isTaken ? "rgba(255,255,255,.45)" : "#fff",
                          boxShadow: isTaken ? "none" : (btn.boxShadow as any),
                        }}
                        title={isTaken ? "Déjà pris" : `Choisir ${n}`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {progressiveMode && (
                  <div style={{ display: "grid", gridTemplateColumns: "0.58fr 1fr 1fr", gap: 8 }}>
                    <button type="button" onClick={onUndo} disabled={!canUndo} style={undoKeyStyle} aria-label="Retour : corriger la dernière attribution">
                      <span style={{ display: "inline-block", transform: "scaleX(-1)" }}>➜</span>
                    </button>
                    <div />
                    <div />
                  </div>
                )}
                {!progressiveMode && selectBonusShieldOn && (
                <div style={{ display: "grid", gap: 8 }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: 8,
                    }}
                  >
                    <button type="button" onClick={() => setPickMode("single")} style={pickModeBtn("single", pickMode === "single")}>SIMPLE</button>
                    <button type="button" onClick={() => setPickMode("double")} style={pickModeBtn("double", pickMode === "double")}>DOUBLE</button>
                    <button type="button" onClick={() => setPickMode("triple")} style={pickModeBtn("triple", pickMode === "triple")}>TRIPLE</button>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "0.58fr 1fr 1fr",
                      gap: 8,
                    }}
                  >
                    <button type="button" onClick={onUndo} disabled={!canUndo} style={undoKeyStyle} aria-label="Retour : corriger la dernière attribution" title="Retour / annuler la dernière attribution">
                      <span style={{ display: "inline-block", transform: "scaleX(-1)" }}>➜</span>
                    </button>
                    <button type="button" onClick={() => setPickMode("bull")} style={pickModeBtn("bull", pickMode === "bull")}>BULL25</button>
                    <button type="button" onClick={() => setPickMode("dbull")} style={pickModeBtn("dbull", pickMode === "dbull")}>BULL50</button>
                  </div>
                </div>
                )}
                {!progressiveMode && !selectBonusShieldOn && (
                  <div style={{ display: "grid", gridTemplateColumns: "0.58fr 1fr 1fr", gap: 8 }}>
                    <button type="button" onClick={onUndo} disabled={!canUndo} style={undoKeyStyle} aria-label="Retour : corriger la dernière attribution" title="Retour / annuler la dernière attribution">
                      <span style={{ display: "inline-block", transform: "scaleX(-1)" }}>➜</span>
                    </button>
                  </div>
                )}

                {(pickMode === "double" || pickMode === "triple" || pickMode === "bull" || pickMode === "dbull") && selectBonusShieldOn && !progressiveMode && (
                  <div style={{ fontSize: 11, opacity: 0.82, textAlign: "center", color: "rgba(255,214,102,.95)" }}>
                    {pickMode === "double" && "DOUBLE → numéro choisi + bouclier 2 tours"}
                    {pickMode === "triple" && "TRIPLE → numéro choisi + bouclier 3 tours"}
                    {pickMode === "bull" && "BULL → choix libre du numéro + bouclier 2 tours"}
                    {pickMode === "dbull" && "DBULL → choix libre du numéro + bouclier 3 tours"}
                  </div>
                )}

                {(progressiveMode || !selectBonusShieldOn || pickMode === "single" || pickMode === "double" || pickMode === "triple") && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(5, 1fr)",
                      gap: 8,
                    }}
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
                      const isTaken = takenNumbers?.has(n);
                      const mult = (progressiveMode || !selectBonusShieldOn) ? 1 : pickMode === "triple" ? 3 : pickMode === "double" ? 2 : 1;
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={isTaken}
                          onClick={() => {
                            if (isTaken) return;
                            onPickThrow({ target: n, mult });
                          }}
                          style={{
                            ...btn,
                            opacity: isTaken ? 0.35 : 1,
                            cursor: isTaken ? "not-allowed" : "pointer",
                            filter: isTaken ? "grayscale(1)" : "none",
                            border: isTaken
                              ? "1px solid rgba(255,255,255,.08)"
                              : "1px solid rgba(255,255,255,.12)",
                            background: isTaken
                              ? "rgba(0,0,0,.25)"
                              : "rgba(0,0,0,.42)",
                            color: isTaken ? "rgba(255,255,255,.45)" : "#fff",
                            boxShadow: isTaken ? "none" : (btn.boxShadow as any),
                          }}
                          title={isTaken ? "Déjà pris" : `Choisir ${n}`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!progressiveMode && selectBonusShieldOn && (pickMode === "bull" || pickMode === "dbull") && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(5, 1fr)",
                      gap: 8,
                    }}
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
                      const isTaken = takenNumbers?.has(n);
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={isTaken}
                          onClick={() => {
                            if (isTaken) return;
                            // Un seul commit pour le numéro + bouclier : pas de 2e lancer
                            // qui serait refusé lorsque dartsLeft vient de passer à zéro.
                            onPickBullNumber(n, pickMode === "dbull");
                          }}
                          style={{
                            ...btn,
                            opacity: isTaken ? 0.35 : 1,
                            cursor: isTaken ? "not-allowed" : "pointer",
                            filter: isTaken ? "grayscale(1)" : "none",
                            border: isTaken
                              ? "1px solid rgba(255,255,255,.08)"
                              : "1px solid rgba(255,198,58,.35)",
                            background: isTaken
                              ? "rgba(0,0,0,.25)"
                              : "linear-gradient(180deg,#3a2b10,#1b1408)",
                            color: isTaken ? "rgba(255,255,255,.45)" : "#fff",
                            boxShadow: isTaken ? "none" : (btn.boxShadow as any),
                          }}
                          title={isTaken ? "Déjà pris" : `Choisir ${n}`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                flexWrap: "nowrap",
                overflowX: "auto",
                paddingTop: 2,
              }}
            >
              {assignmentPlayers.map((ap, apIndex) => {
                const assigned = Number.isFinite(Number(ap?.number)) && Number(ap?.number) >= 1 && Number(ap?.number) <= 20 && ap?.killerPhase !== "SELECT";
                const isCurrent = ap?.id === player?.id;
                return (
                  <div
                    key={ap?.id || apIndex}
                    style={{
                      position: "relative",
                      flex: "0 0 auto",
                      opacity: assigned ? 1 : 0.42,
                      filter: assigned ? "none" : "grayscale(1)",
                      transform: isCurrent ? "scale(1.06)" : "none",
                      transition: "all .18s ease",
                    }}
                    title={String(ap?.name || `Joueur ${apIndex + 1}`)}
                  >
                    <div
                      style={{
                        position: "absolute",
                        inset: -3,
                        borderRadius: 999,
                        border: isCurrent ? "1px solid rgba(255,198,58,.60)" : "1px solid transparent",
                        boxShadow: isCurrent ? "0 0 0 2px rgba(255,198,58,.16)" : "none",
                        pointerEvents: "none",
                      }}
                    />
                    <AvatarMedallion
                      size={26}
                      src={ap?.avatarDataUrl}
                      name={ap?.name}
                      shieldTurns={0}
                      resurrected={false}
                      resurrectShield={false}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ✅ Ajoute ce helper (au-dessus de KillerPlay, avec les autres helpers)
function truthy(v: any) {
  if (v === true || v === 1) return true;
  const s = String(v ?? "").toLowerCase().trim();
  return s === "true" || s === "1" || s === "on" || s === "yes" || s === "enabled";
}

export default function KillerPlay({ store, go, config, onFinish }: Props) {
  const { lang } = useLang();
  const awena = useAwenaOptional();
  const awenaSayRef = React.useRef(awena?.say);
  awenaSayRef.current = awena?.say;
  const assignmentIntroSpokenRef = React.useRef(false);
  const assignmentPlayerSpokenRef = React.useRef<string | null>(null);
  const [castStatusTick, setCastStatusTick] = React.useState(0);
  React.useEffect(() => subscribeGoogleCastStatus(() => setCastStatusTick((n) => n + 1)), []);
  const startedAt = React.useMemo(() => Date.now(), []);
  const progressiveMode = isProgressiveKillerConfig(config);
  const progressiveTarget = clampInt((config as any)?.progressiveTarget, 1, 9, 5);
  const historyGameId = progressiveMode ? "killer_progressive" : "killer";
  const matchIdRef = React.useRef<string>(
    (config as any)?.matchId ?? `${historyGameId}-${startedAt}-${Math.random().toString(36).slice(2, 8)}`
  );
  const finishedRef = React.useRef(false);
  const elimOrderRef = React.useRef<string[]>([]);
  const introPlayedRef = React.useRef(false);
  const lastDeadPlayedRef = React.useRef(false);

  // ✅ Son/voix à jouer après la mise à jour d'état (robuste React 18)
  const pendingSfxRef = React.useRef<PendingSfx>(null);
  const pendingDeathAfterRef = React.useRef(false);
  // Quand un joueur se tue lui-même (MISS auto-hit, auto-kill, auto-pénalité),
  // on doit vider immédiatement le buffer de volée AVANT que le profil actif passe au suivant.
  // Sinon la volée affichée reste collée au joueur suivant et l'undo semble repartir au mauvais endroit.
  const pendingSelfDeathTurnResetRef = React.useRef(false);
  const pendingVoiceRef = React.useRef<
    { kind: VoiceKind; killer: string; victim?: string } | null
  >(null);

  const numberAssignMode: "none" | "throw" | "random" =
    ((config as any)?.numberAssignMode as any) ||
    (((config as any)?.selectNumberByThrow ? "throw" : "none") as any);

  // Seul le mode "1er lancer" possède une vraie phase d’assignation en jeu.
  // Le mode aléatoire doit arriver directement en ARMING avec ses numéros déjà tirés,
  // sinon assignDone reste faux et KillerPlay peut se comporter comme si une assignation
  // était encore en cours.
  const inNumberAssignRound = numberAssignMode === "throw";
  const killerInputMethod = normalizeKillerInputMethod((config as any)?.inputMode);

  // ✅ AutoKill ON/OFF (ROBUSTE : supporte plusieurs structures de config)
const autoKillOn = truthy(
  (config as any)?.autoKill ??
    (config as any)?.autokill ??
    (config as any)?.auto_kill ??
    (config as any)?.autoKillOn ??
    (config as any)?.autoKillEnabled ??
    (config as any)?.variants?.autoKill ??
    (config as any)?.variants?.autokill ??
    (config as any)?.options?.autoKill ??
    (config as any)?.rules?.autoKill ??
    (config as any)?.settings?.autoKill ??
    (config as any)?.config?.autoKill
);

React.useEffect(() => {
  console.log("[KILLER] autoKillOn =", autoKillOn, "config =", config);
}, [autoKillOn, config]);

  // ✅ SFX enabled by default (sauf config.sfx === false)
  const sfxEnabled = (config as any)?.sfx === false ? false : true;
  const sfx = useKillerSfx(sfxEnabled);

  // ✅ Voice IA (TTS navigateur) — ON par défaut (désactivable via config.voice === false)
  const voiceEnabled = (config as any)?.voice === false ? false : true;
  const voice = useKillerVoice(voiceEnabled);

// ✅ UNLOCK audio + intro :
// - si l'utilisateur a déjà interagi avant d'arriver ici => on tente DIRECT
// - sinon => on écoute le 1er geste en CAPTURE (les overlays peuvent stopPropagation)
React.useEffect(() => {
  if (!sfxEnabled) return;

  const tryStartIntroNow = () => {
    try {
      sfx.unlock?.();
    } catch {}
    if (!introPlayedRef.current) {
      introPlayedRef.current = true;
      try {
        sfx.intro?.();
      } catch {}
    }
  };

  // ✅ cas #1 : le user a déjà cliqué (ex: "Lancer la partie" juste avant)
  try {
    const ua: any = (navigator as any).userActivation;
    if (ua?.hasBeenActive) {
      tryStartIntroNow();
      return;
    }
  } catch {}

  // ✅ cas #2 : sinon on attend le 1er geste utilisateur (CAPTURE)
  const onFirstGesture = () => {
    tryStartIntroNow();
  };

  window.addEventListener("pointerdown", onFirstGesture, { once: true, capture: true } as any);
  window.addEventListener("touchstart", onFirstGesture, { once: true, capture: true } as any);
  window.addEventListener("mousedown", onFirstGesture, { once: true, capture: true } as any);
  window.addEventListener("keydown", onFirstGesture, { once: true, capture: true } as any);

  return () => {
    window.removeEventListener("pointerdown", onFirstGesture as any, true as any);
    window.removeEventListener("touchstart", onFirstGesture as any, true as any);
    window.removeEventListener("mousedown", onFirstGesture as any, true as any);
    window.removeEventListener("keydown", onFirstGesture as any, true as any);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [sfxEnabled]);

  const resumeState = React.useMemo(() => {
    const s: any = (config as any)?.__resumeState ?? (config as any)?.resumeState ?? null;
    return s && typeof s === "object" ? s : null;
  }, [config]);

  const [events, setEvents] = React.useState<any[]>(() => Array.isArray(resumeState?.events) ? resumeState.events : []);
  const eventsRef = React.useRef<any[]>(Array.isArray(resumeState?.events) ? resumeState.events : []);
  const MAX_SAVED_EVENTS = 10000;

  React.useEffect(() => {
    eventsRef.current = Array.isArray(events) ? events : [];
  }, [events]);

  function pushEvent(e: any) {
    const now = Number(e?.at ?? e?.t) || Date.now();
    const actorId = e?.actorId ?? e?.playerId ?? e?.by ?? null;
    const actorTeam = Array.isArray(players) ? players.find((p) => p?.id === actorId) : null;
    const member = actorTeam ? teamMemberForTurn(actorTeam) : null;
    const hasExactThrow = !!(e?.throw || e?.dart || (Array.isArray(e?.darts) && e.darts.length));
    const enriched = {
      ...(e || {}),
      t: Number(e?.t) || now,
      at: now,
      actorId,
      playerId: actorId,
      teamId: actorTeam?.teamId || e?.teamId || undefined,
      teamMemberId: member?.id || e?.teamMemberId || undefined,
      teamMemberName: member?.name || e?.teamMemberName || undefined,
      visitIndex: e?.visitIndex ?? (hasExactThrow ? Number(turnCount || 0) : undefined),
      roundIndex: e?.roundIndex ?? (hasExactThrow ? Number(turnCount || 0) : undefined),
      dartIndex: e?.dartIndex ?? (hasExactThrow ? Math.max(0, 3 - Number(dartsLeft || 3)) : undefined),
    };
    setEvents((prev) => [enriched, ...prev].slice(0, MAX_SAVED_EVENTS));
  }

  const [assignDone, setAssignDone] = React.useState<boolean>(() => {
    if (!inNumberAssignRound) return true;

    // Reprise robuste : si tous les humains ont déjà un numéro, une ancienne sauvegarde
    // ne doit pas rester bloquée en assignation uniquement parce que assignDone=false.
    const resumedPlayers = Array.isArray(resumeState?.players) ? resumeState.players : null;
    if (resumedPlayers?.length) {
      const humanStillNeedsNumber = resumedPlayers.some((p: any) => {
        if (p?.eliminated || p?.isBot) return false;
        const n = Number(p?.number || 0);
        return p?.killerPhase === "SELECT" || n < 1 || n > 20;
      });
      if (!humanStillNeedsNumber) return true;
    }

    if (typeof resumeState?.assignDone === "boolean") return !!resumeState.assignDone;

    // Une partie 100% bots n'a aucune saisie humaine à attendre.
    return !(config?.players || []).some((p: any) => !p?.isBot);
  });
  const [assignIndex, setAssignIndex] = React.useState<number>(() => {
    const resumedPlayers = Array.isArray(resumeState?.players) ? resumeState.players : null;
    const source = resumedPlayers?.length ? resumedPlayers : (config?.players || []);
    if (inNumberAssignRound && Array.isArray(source)) {
      const firstHumanPending = source.findIndex((p: any) => {
        if (p?.eliminated || p?.isBot) return false;
        if (!resumedPlayers?.length) return true;
        const n = Number(p?.number || 0);
        return p?.killerPhase === "SELECT" || n < 1 || n > 20;
      });
      if (firstHumanPending >= 0) return firstHumanPending;
    }
    const v = Number(resumeState?.assignIndex ?? 0);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  });

  const [pendingChoiceNumber, setPendingChoiceNumber] = React.useState<PendingChoiceNumber | null>(() => {
    return resumeState?.pendingChoiceNumber ?? null;
  });

  const [log, setLog] = React.useState<string[]>([]);
  function pushLog(line: string) {
    setLog((prev) => [line, ...prev].slice(0, 200));
  }

  const [showLog, setShowLog] = React.useState(false);
  const [playersOpen, setPlayersOpen] = React.useState(false);

  const profileAvatarById = React.useMemo(() => {
    const map = new Map<string, string | null>();
    const list = Array.isArray((store as any)?.profiles) ? (store as any).profiles : [];
    for (const prof of list) {
      const id = String(prof?.id || "").trim();
      if (!id) continue;
      const avatar =
        (typeof prof?.avatarDataUrl === "string" && prof.avatarDataUrl) ||
        (typeof prof?.avatarUrl === "string" && prof.avatarUrl) ||
        null;
      map.set(id, avatar || null);
    }
    return map;
  }, [store]);

  const hydrateAvatarForPlayer = React.useCallback((playerLike: any, fallback: any = null) => {
    const id = String(playerLike?.id || "").trim();
    const fromProfiles = id ? profileAvatarById.get(id) : null;
    return (
      fromProfiles ||
      (typeof playerLike?.avatarDataUrl === "string" && playerLike.avatarDataUrl) ||
      (typeof playerLike?.avatarUrl === "string" && playerLike.avatarUrl) ||
      fallback ||
      null
    );
  }, [profileAvatarById]);

  const initialPlayers: KillerPlayerState[] = React.useMemo(() => {
    const lives = progressiveMode ? 0 : clampInt(config?.lives, 1, 9, 3);

    const base = (Array.isArray(config?.players) ? config.players : []).filter(Boolean).map((p) => {
      const waitsForHumanThrow = inNumberAssignRound && !p.isBot;
      const phase: KillerPhase = waitsForHumanThrow ? "SELECT" : "ARMING";
      return {
        id: p.id,
        name: p.name,
        avatarDataUrl: hydrateAvatarForPlayer(p, null),
        isBot: !!p.isBot,
        botLevel: p.botLevel ?? "",
        teamId: (p as any).teamId,
        teamMembers: Array.isArray((p as any).teamMembers) ? (p as any).teamMembers.map((m: any) => ({ ...m })) : undefined,
        teamTurnsPlayed: 0,
        teamCurrentMemberIndex: 0,
        // En "1er lancer", seuls les humains attendent une saisie. Les bots sont
        // attribués automatiquement juste après la construction de la liste.
        number: waitsForHumanThrow ? 0 : (inNumberAssignRound ? 0 : clampInt(p.number, 1, 20, 1)),
        lives,
        isKiller: false,
        eliminated: false,
        killerPhase: phase,
        kills: 0,
        autoKills: 0,
        autoHits: 0,
        selfPenaltyHits: 0,
        livesStolen: 0,
        livesHealed: 0,
        hitsOnSelf: 0,
        shieldTurnsLeft: 0,
        shieldJustGranted: false,
        shieldStrength: 0,
        resurrected: false,
        resurrectShield: false,
        disarmsTriggered: 0,
        disarmsReceived: 0,
        shieldBreaks: 0,
        shieldHalfBreaks: 0,
        resurrectionsGiven: 0,
        resurrectionsReceived: 0,
        totalThrows: 0,
        killerThrows: 0,
        offensiveThrows: 0,
        killerHits: 0,
        uselessHits: 0,
        livesTaken: 0,
        livesLost: 0,
        throwsToBecomeKiller: 0,
        becameAtThrow: null,
        eliminatedAt: null,
        hitsBySegment: {},
        hitsByNumber: {},
        lastVisit: null,
      };
    });

    if (numberAssignMode === "random") {
      // 🎯 Numéros aléatoires uniquement. L'ordre des joueurs est déjà décidé par
      // KillerConfig via randomStartOrder : ne surtout pas le remélanger ici.
      const pool = Array.from({ length: 20 }, (_, i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      base.forEach((p, idx) => {
        p.number = pool[idx % pool.length];
        p.killerPhase = "ARMING";
        p.isKiller = false;
        p.eliminated = false;
      });
    }

    if (numberAssignMode === "throw") {
      // 🤖 Les BOTS IA/CPU ne doivent jamais apparaître dans l'écran de saisie du
      // "1er lancer". On leur attribue immédiatement un numéro libre et unique.
      const used = new Set<number>();
      for (const p of base) {
        if (p.isBot) continue;
        const n = Number(p.number || 0);
        if (n >= 1 && n <= 20) used.add(n);
      }

      const pool = Array.from({ length: 20 }, (_, i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let poolIndex = 0;
      for (const p of base) {
        if (!p.isBot) continue;
        while (poolIndex < pool.length && used.has(pool[poolIndex])) poolIndex += 1;
        let n = poolIndex < pool.length ? pool[poolIndex++] : 0;
        if (!n) {
          n = Array.from({ length: 20 }, (_, i) => i + 1).find((x) => !used.has(x)) || 1;
        }
        p.number = n;
        p.killerPhase = "ARMING";
        p.isKiller = false;
        used.add(n);
      }
    }

    return base;
  }, [config, inNumberAssignRound, numberAssignMode, hydrateAvatarForPlayer, progressiveMode]);

  const [players, setPlayers] = React.useState<KillerPlayerState[]>(() => {
    const resumed = resumeState?.players;
    if (!Array.isArray(resumed) || resumed.length === 0) return initialPlayers;
    const byId = new Map(initialPlayers.map((p) => [p.id, p] as const));
    const hydrated = resumed.map((rp: any) => {
      const base = byId.get(rp?.id) || initialPlayers.find((p) => p.name === rp?.name) || initialPlayers[0];
      const merged: any = {
        ...(base as any),
        ...(rp || {}),
        avatarDataUrl: hydrateAvatarForPlayer(rp, base?.avatarDataUrl ?? null),
        number: clampInt((rp as any)?.number ?? (base as any)?.number, 0, 20, 0),
        lives: progressiveMode
          ? Math.max(-3, Number((rp as any)?.lives ?? (base as any)?.lives ?? 0) || 0)
          : Math.max(0, Number((rp as any)?.lives ?? (base as any)?.lives ?? 0) || 0),
        shieldTurnsLeft: Math.max(0, Number((rp as any)?.shieldTurnsLeft ?? 0) || 0),
        shieldStrength: Math.max(0, Math.min(1, Number((rp as any)?.shieldStrength ?? ((rp as any)?.shieldTurnsLeft ? 1 : 0)) || 0)),
        resurrected: !!((rp as any)?.resurrected),
        resurrectShield: !!((rp as any)?.resurrectShield),
        disarmsTriggered: Math.max(0, Number((rp as any)?.disarmsTriggered ?? 0) || 0),
        disarmsReceived: Math.max(0, Number((rp as any)?.disarmsReceived ?? 0) || 0),
        shieldBreaks: Math.max(0, Number((rp as any)?.shieldBreaks ?? 0) || 0),
        shieldHalfBreaks: Math.max(0, Number((rp as any)?.shieldHalfBreaks ?? 0) || 0),
        resurrectionsGiven: Math.max(0, Number((rp as any)?.resurrectionsGiven ?? 0) || 0),
        resurrectionsReceived: Math.max(0, Number((rp as any)?.resurrectionsReceived ?? 0) || 0),
        throwsToBecomeKiller: Math.max(0, Number((rp as any)?.throwsToBecomeKiller ?? 0) || 0),
        killerThrows: Math.max(0, Number((rp as any)?.killerThrows ?? 0) || 0),
        offensiveThrows: Math.max(0, Number((rp as any)?.offensiveThrows ?? 0) || 0),
        totalThrows: Math.max(0, Number((rp as any)?.totalThrows ?? 0) || 0),
        hitsBySegment: { ...((base as any)?.hitsBySegment || {}), ...((rp as any)?.hitsBySegment || {}) },
        hitsByNumber: { ...((base as any)?.hitsByNumber || {}), ...((rp as any)?.hitsByNumber || {}) },
        lastVisit: Array.isArray(rp?.lastVisit) ? rp.lastVisit.map((t: any) => ({ ...(t || {}) })) : ((base as any)?.lastVisit || null),
      };
      const resumeNeedsHumanNumber =
        numberAssignMode === "throw" &&
        !merged.isBot &&
        !merged.eliminated &&
        ((rp as any)?.killerPhase === "SELECT" || Number(merged.number || 0) < 1 || Number(merged.number || 0) > 20);

      // Ne pas écraser SELECT lors d'une reprise interrompue pendant le choix
      // des numéros (notamment en Killer Progressif). Sinon l'humain peut se
      // retrouver ARMING avec le numéro 0 et la partie reste bloquée.
      if (resumeNeedsHumanNumber) {
        merged.isKiller = false;
        merged.killerPhase = "SELECT";
      } else if (progressiveMode && !merged.eliminated) {
        merged.isKiller = Number(merged.lives) === progressiveTarget;
        merged.killerPhase = merged.isKiller ? "ACTIVE" : "ARMING";
      } else if (merged.isKiller && merged.killerPhase !== "ACTIVE") {
        merged.killerPhase = "ACTIVE";
      }
      return merged as KillerPlayerState;
    });

    // Compatibilité des sauvegardes créées avant l'automatisation : un bot qui
    // avait été sauvegardé en SELECT/numéro 0 reçoit ici un numéro libre au chargement.
    if (numberAssignMode === "throw") {
      const used = new Set<number>(
        hydrated
          .filter((p: any) => !p?.isBot)
          .map((p: any) => Number(p?.number || 0))
          .filter((n: number) => n >= 1 && n <= 20)
      );
      const pool = Array.from({ length: 20 }, (_, i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let pi = 0;
      for (const p of hydrated as any[]) {
        if (!p?.isBot) continue;
        const existing = Number(p?.number || 0);
        if (existing >= 1 && existing <= 20 && !used.has(existing)) {
          used.add(existing);
          if (p.killerPhase === "SELECT") p.killerPhase = "ARMING";
          continue;
        }
        while (pi < pool.length && used.has(pool[pi])) pi += 1;
        const n = pi < pool.length ? pool[pi++] : (Array.from({ length: 20 }, (_, i) => i + 1).find((x) => !used.has(x)) || 1);
        p.number = n;
        p.killerPhase = "ARMING";
        p.isKiller = false;
        used.add(n);
      }
    }

    return hydrated as KillerPlayerState[];
  });

  // Les statistiques sont dérivées des joueurs déjà initialisés. Ce useMemo doit
  // impérativement rester APRÈS useState(players) : sinon React lit `players`
  // dans sa temporal dead zone dès le premier rendu et KillerPlay plante.
  const teamMemberStatsByPlayer = React.useMemo<Record<string, Record<string, TeamMemberDerivedStats>>>(() => {
    const makeStats = (): TeamMemberDerivedStats => ({ throws: 0, damage: 0, kills: 0, autoHits: 0 });
    const out: Record<string, Record<string, TeamMemberDerivedStats>> = {};

    (Array.isArray(players) ? players : []).forEach((player) => {
      if (!Array.isArray(player?.teamMembers) || player.teamMembers.length === 0) return;
      out[player.id] = out[player.id] || {};
      player.teamMembers.forEach((member) => {
        out[player.id][member.id] = out[player.id][member.id] || makeStats();
      });
    });

    const seenThrows = new Set<string>();
    (Array.isArray(events) ? events : []).forEach((event) => {
      const playerId = String(event?.actorId || event?.playerId || "");
      const memberId = String(event?.teamMemberId || "");
      if (!playerId || !memberId) return;
      out[playerId] = out[playerId] || {};
      const stats = out[playerId][memberId] || (out[playerId][memberId] = makeStats());

      if (event?.throw) {
        const throwKey = `${playerId}|${memberId}|${event?.visitIndex ?? "na"}|${event?.dartIndex ?? event?.t ?? Math.random()}`;
        if (!seenThrows.has(throwKey)) {
          seenThrows.add(throwKey);
          stats.throws += 1;
        }
      }

      switch (String(event?.type || "")) {
        case "HIT_VICTIM":
        case "PROGRESSIVE_HIT":
          stats.damage += Math.max(0, Number(event?.actualLoss ?? event?.dmg ?? 0) || 0);
          break;
        case "BULL_SPLASH":
          stats.damage += Math.max(0, Number(event?.totalLoss ?? 0) || 0);
          break;
        case "KILL":
        case "PROGRESSIVE_KILL":
          stats.kills += 1;
          break;
        case "MISS_AUTO_HIT":
          stats.autoHits += 1;
          break;
        default:
          break;
      }
    });

    return out;
  }, [events, players]);


  const humanAssignIndices = players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => !p.eliminated && !p.isBot)
    .map(({ idx }) => idx);

  const pendingHumanAssignIndices = players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => !p.eliminated && !p.isBot && p.killerPhase === "SELECT")
    .map(({ idx }) => idx);

  const effectiveAssignIndex =
    pendingHumanAssignIndices.includes(assignIndex)
      ? assignIndex
      : (pendingHumanAssignIndices[0] ?? assignIndex ?? 0);

  const assignActive =
    inNumberAssignRound &&
    !assignDone &&
    numberAssignMode === "throw" &&
    pendingHumanAssignIndices.length > 0;

  const assignPlayer = assignActive ? (players[effectiveAssignIndex] || null) : null;
  const assignHumanOrdinal = Math.max(0, humanAssignIndices.indexOf(effectiveAssignIndex));
  const assignHumanTotal = humanAssignIndices.length;

  const assignmentOverlayPlayers = React.useMemo(() => {
    const ordered = humanAssignIndices
      .map((idx) => players[idx])
      .filter(Boolean) as KillerPlayerState[];
    return ordered;
  }, [humanAssignIndices, players]);

  // Awena : consigne une seule fois à l'ouverture, puis appel de chaque joueur.
  // La voix centrale respecte les réglages audio/voix Awena (dont le mode silencieux).
  React.useEffect(() => {
    if (!assignActive || !assignPlayer || !voiceEnabled) {
      assignmentPlayerSpokenRef.current = null;
      return;
    }
    if (assignmentPlayerSpokenRef.current === assignPlayer.id) return;
    assignmentPlayerSpokenRef.current = assignPlayer.id;
    const isFirst = !assignmentIntroSpokenRef.current;
    assignmentIntroSpokenRef.current = true;
    const teamShooter = teamMemberForTurn(assignPlayer);
    const callerName = teamShooter ? `${teamShooter.name}, pour ${assignPlayer.name}` : assignPlayer.name;
    const message = isFirst
      ? `Lance ta flèche pour déterminer ton secteur. ${callerName}, à toi de lancer ta flèche.`
      : `${callerName}, à toi de lancer ta flèche.`;
    void awenaSayRef.current?.(message);
  }, [assignActive, assignPlayer?.id, voiceEnabled]);

  function nextPendingHumanAssignIndex(fromIndex: number): number {
    if (!players.length) return 0;
    for (let step = 1; step < players.length; step += 1) {
      const idx = (fromIndex + step) % players.length;
      const p = players[idx];
      if (p && !p.eliminated && !p.isBot && p.killerPhase === "SELECT") return idx;
    }
    return fromIndex;
  }

  const [turnIndex, setTurnIndex] = React.useState<number>(() => {
    const v = Number(resumeState?.turnIndex);
    if (Number.isFinite(v) && v >= 0) return v;
    const i = initialPlayers.findIndex((p) => !p.eliminated);
    return i >= 0 ? i : 0;
  });

  const [dartsLeft, setDartsLeft] = React.useState<number>(() => {
    const v = Number(resumeState?.dartsLeft);
    if (Number.isFinite(v) && v >= 0) return v;
    const me = initialPlayers[turnIndex] ?? initialPlayers[0];
    return me?.killerPhase === "SELECT" ? 1 : 3;
  });

  const [turnCount, setTurnCount] = React.useState<number>(() => {
    const v = Number((resumeState as any)?.turnCount);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  });
  const [bullRotateStep, setBullRotateStep] = React.useState<number>(() => {
    const v = Number((resumeState as any)?.bullRotateStep);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  });
  const [dbullRotateStep, setDbullRotateStep] = React.useState<number>(() => {
    const v = Number((resumeState as any)?.dbullRotateStep);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  });

  // ✅ RÉSURRECTION / SHIELD (declared early because resumeConfig depends on them)
  type ResurrectionMode = "off" | "one_player_once" | "all_once" | "all";

  const resurrectionMode: ResurrectionMode = ((config as any)?.resurrectionMode ??
    (config as any)?.resurrection_mode ??
    (config as any)?.variants?.resurrectionMode ??
    (config as any)?.options?.resurrectionMode ??
    ((truthy((config as any)?.resurrectionEnabled ?? (config as any)?.resurrection ?? (config as any)?.variants?.resurrection ?? (config as any)?.options?.resurrection)) ? "all" : "off")) as any;

  const resurrectionEnabled = truthy(
    (config as any)?.resurrectionEnabled ??
    (config as any)?.resurrection ??
    (config as any)?.variants?.resurrection ??
    (config as any)?.options?.resurrection
  ) || resurrectionMode !== "off";

  const resurrectionLives = clampInt(
    (config as any)?.resurrectionLives ??
      (config as any)?.resurrection_lives ??
      (config as any)?.variants?.resurrectionLives ??
      (config as any)?.options?.resurrectionLives ??
      1,
    1,
    6,
    1
  );

  const resumeConfig = React.useMemo(() => ({
    variantId: progressiveMode ? "progressive" : ((config as any)?.variantId ?? "classic"),
    gameId: historyGameId,
    progressiveTarget: progressiveMode ? progressiveTarget : undefined,
    lives: progressiveMode ? 5 : clampInt((config as any)?.lives, 1, 9, 3),
    becomeRule: (config as any)?.becomeRule ?? "single",
    damageRule: (config as any)?.damageRule ?? "multiplier",
    numberAssignMode: (config as any)?.numberAssignMode ?? "random",
    randomStartOrder: !!(config as any)?.randomStartOrder,
    selfHitWhileKiller: !!(config as any)?.selfHitWhileKiller,
    selfHitUsesMultiplier: !!(config as any)?.selfHitUsesMultiplier,
    lifeSteal: !!(config as any)?.lifeSteal,
    blindKiller: !!(config as any)?.blindKiller,
    bullSplash: !!(config as any)?.bullSplash,
    bullHeal: !!(config as any)?.bullHeal,
    shieldOnDBull: truthy((config as any)?.shieldOnDBull ?? (config as any)?.shield_on_dbull),
    shieldTurns: clampInt((config as any)?.shieldTurns, 1, 6, 1),
    selectBonusShield: truthy((config as any)?.selectBonusShield ?? (config as any)?.select_bonus_shield),
    missAutoHit: truthy((config as any)?.missAutoHit ?? (config as any)?.miss_auto_hit),
    resurrectionMode,
    resurrectionLives,
  }), [config, resurrectionMode, resurrectionLives, progressiveMode, progressiveTarget, historyGameId]);

  const saveInProgress = React.useCallback(() => {
    try {
      if (finishedRef.current) return;
      const updatedAt = Date.now();
      const dartSetIdsByPlayer = (config as any)?.dartSetIdsByPlayer ?? null;
      const dartSetId = (() => {
        try {
          const map = dartSetIdsByPlayer || {};
          const vals = Object.values(map).filter(Boolean) as string[];
          const uniq = Array.from(new Set(vals));
          return uniq.length === 1 ? String(uniq[0]) : null;
        } catch {
          return null;
        }
      })();
      // Conserve l'intégralité chronologique des saisies exactes. Les événements
      // sont stockés du plus récent au plus ancien dans l'UI, mais chaque ligne
      // garde son timestamp, son joueur, sa volée et sa position dans la volée.
      const compactEvents = (eventsRef.current || []).slice(0, MAX_SAVED_EVENTS).map((e: any) => ({
        ...e,
        kind: e?.kind ?? e?.type ?? null,
        type: e?.type ?? e?.kind ?? null,
        label: e?.label ?? e?.text ?? null,
        actorId: e?.actorId ?? e?.playerId ?? e?.by ?? null,
        playerId: e?.playerId ?? e?.actorId ?? e?.by ?? null,
        targetId: e?.targetId ?? e?.to ?? null,
        throw: e?.throw ? { ...e.throw } : undefined,
        dart: e?.dart ? { ...e.dart } : undefined,
        darts: Array.isArray(e?.darts) ? e.darts.map((d: any) => ({ ...(d || {}) })) : undefined,
        visitIndex: Number.isFinite(Number(e?.visitIndex)) ? Number(e.visitIndex) : null,
        roundIndex: Number.isFinite(Number(e?.roundIndex)) ? Number(e.roundIndex) : null,
        dartIndex: Number.isFinite(Number(e?.dartIndex)) ? Number(e.dartIndex) : null,
        value: Number.isFinite(Number(e?.value)) ? Number(e.value) : null,
        mult: Number.isFinite(Number(e?.mult)) ? Number(e.mult) : null,
        t: Number.isFinite(Number(e?.t)) ? Number(e.t) : updatedAt,
        at: Number.isFinite(Number(e?.at ?? e?.t)) ? Number(e?.at ?? e?.t) : updatedAt,
      }));
      const rec: any = {
        id: matchIdRef.current,
        kind: historyGameId,
        status: "in_progress",
        createdAt: startedAt,
        updatedAt,
        winnerId: null,
        // L'en-tête Historique doit contenir l'état vivant de chaque joueur.
        // History.list() lit principalement cet en-tête : sans ces champs, la carte
        // "En cours" ne voyait que les identités et affichait des initiales sans score.
        gameId: historyGameId,
        variantId: progressiveMode ? "progressive" : "classic",
        game: { mode: historyGameId },
        players: (players || []).map((p: any) => ({
          id: p.id,
          playerId: p.id,
          profileId: p.id,
          name: p.name,
          avatarDataUrl: p.avatarDataUrl ?? null,
          isBot: !!p.isBot,
          botLevel: p.botLevel ?? "",
          number: Number(p.number || 0),
          lives: Number(p.lives ?? 0),
          isKiller: !!p.isKiller,
          killerPhase: p.killerPhase,
          eliminated: !!p.eliminated,
          kills: Number(p.kills || 0),
        })),
        summary: {
          mode: "killer",
          gameId: historyGameId,
          variantId: progressiveMode ? "progressive" : "classic",
          progressiveTarget: progressiveMode ? progressiveTarget : undefined,
          players: (players || []).map((p: any) => ({
            id: p.id,
            playerId: p.id,
            profileId: p.id,
            name: p.name,
            avatarDataUrl: p.avatarDataUrl ?? null,
            number: Number(p.number || 0),
            lives: Number(p.lives ?? 0),
            isKiller: !!p.isKiller,
            killerPhase: p.killerPhase,
            eliminated: !!p.eliminated,
            kills: Number(p.kills || 0),
          })),
        },
        sport: "darts",
        payload: {
          mode: "killer",
          sport: "darts",
          gameId: historyGameId,
          variantId: progressiveMode ? "progressive" : "classic",
          progressiveTarget: progressiveMode ? progressiveTarget : undefined,
          config,
          resumeConfig,
          resumeId: (config as any)?.resumeId ?? null,
          meta: { dartSetId, dartSetIdsByPlayer, resumeConfig },
          visitHistory: compactEvents,
          visits: compactEvents,
          events: compactEvents,
          dartLog: compactEvents,
          state: {
            resumeConfig,
            players: (players || []).map((p: any) => ({
              ...p,
              avatarDataUrl: p.avatarDataUrl ?? null,
            })),
            turnIndex,
            dartsLeft,
            assignDone,
            assignIndex,
            pendingChoiceNumber,
            events: compactEvents,
            turnCount,
            bullRotateStep,
            dbullRotateStep,
          },
        },
      };
      const telemetry = buildDartsTelemetry(rec, rec.payload);
      if (telemetry) {
        rec.payload.telemetry = telemetry;
        rec.payload.dartTelemetry = telemetry;
        rec.summary.hitSummary = { ...telemetry.totals, byPlayer: telemetry.perPlayer };
        rec.summary.perPlayer = telemetry.perPlayer;
        rec.summary.telemetryExact = true;
        rec.summary.telemetryCoverage = "full";
      }
      void History.upsert(rec as any);
    } catch {}
  }, [players, turnIndex, dartsLeft, assignDone, assignIndex, pendingChoiceNumber, turnCount, bullRotateStep, dbullRotateStep, config, startedAt, resumeConfig, historyGameId, progressiveMode, progressiveTarget]);

  const initialHistorySaveDoneRef = React.useRef(false);

  React.useEffect(() => {
    // Dès l'entrée dans KillerPlay, la partie est considérée comme LANCÉE.
    // On crée donc immédiatement l'enregistrement in_progress : le favori du
    // menu JEUX peut refléter Killer Progressif même si l'utilisateur revient
    // au menu avant le premier autosave différé.
    if (initialHistorySaveDoneRef.current || finishedRef.current) return;
    initialHistorySaveDoneRef.current = true;
    saveInProgress();
  }, [saveInProgress]);

  React.useEffect(() => {
    // ✅ AUTOSAVE in_progress pour reprise (debounce léger après les changements d'état)
    if (finishedRef.current) return;
    const t = window.setTimeout(() => {
      saveInProgress();
    }, 1200);
    return () => window.clearTimeout(t);
  }, [saveInProgress]);

  React.useEffect(() => {
    // 🔒 Protection anti-refresh mobile + reload accidentel pendant une partie KILLER
    let startY = 0;

    const canAllowInnerScroll = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      return !!el?.closest('[data-allow-scroll="true"], .allow-touch-scroll');
    };

    const onTouchStart = (e: TouchEvent) => {
      startY = e.touches?.[0]?.clientY ?? 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (finishedRef.current) return;
      if (canAllowInnerScroll(e.target)) return;
      const currentY = e.touches?.[0]?.clientY ?? 0;
      const pullingDown = currentY > startY + 6;
      if (window.scrollY <= 0 && pullingDown) {
        e.preventDefault();
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (finishedRef.current) return;
      try { saveInProgress(); } catch {}
      e.preventDefault();
      e.returnValue = "";
    };

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverscroll = html.style.overscrollBehaviorY;
    const prevBodyOverscroll = body.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = "none";
    body.style.overscrollBehaviorY = "none";

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("touchstart", onTouchStart, { passive: false });
    document.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("touchstart", onTouchStart as EventListener);
      document.removeEventListener("touchmove", onTouchMove as EventListener);
      html.style.overscrollBehaviorY = prevHtmlOverscroll;
      body.style.overscrollBehaviorY = prevBodyOverscroll;
    };
  }, [saveInProgress]);

  const [visit, setVisit] = React.useState<ThrowInput[]>([]);
  const [finished, setFinished] = React.useState<boolean>(false);
  const [multiplier, setMultiplier] = React.useState<Mult>(1);
  const [showRules, setShowRules] = React.useState(false);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [externalConnection, setExternalConnection] = React.useState("déconnecté");
  const externalInjectRef = React.useRef<(hit: { target: number; mult: Mult }) => void>(() => {});

  React.useEffect(() => {
    if (!resumeState || !Array.isArray(resumeState?.events)) return;
    setEvents(resumeState.events || []);
  }, [resumeState]);

  const [endRec, setEndRec] = React.useState<any>(null);
  const [showEnd, setShowEnd] = React.useState(false);

  const undoRef = React.useRef<Snapshot[]>([]);
  const botTimerRef = React.useRef<any>(null);
  const botBusyRef = React.useRef(false);

  const currentIndexForUi = assignActive ? effectiveAssignIndex : turnIndex;
  const current = players[currentIndexForUi] ?? players[0];
  const w = winner(players);
  const aliveCount = players.filter((p) => !p.eliminated).length;
  const isBotTurn = !!current?.isBot;
  React.useEffect(() => {
    if (!current || current.eliminated || finished || w) return;
    const cfg = config as any;
    const blind = truthy(cfg?.blindKiller ?? cfg?.blind_killer ?? cfg?.blind ?? cfg?.variants?.blindKiller ?? cfg?.variants?.blind_killer ?? cfg?.options?.blindKiller ?? cfg?.options?.blind_killer ?? cfg?.rules?.blindKiller ?? cfg?.rules?.blind_killer);
    const snapshotPlayer = (p: KillerPlayerState) => ({...p, protected: playerHasShield(p) || !!p.resurrectShield});
    return publishCoachSnapshot({route:'killer_play',mode:'killer',...killerTactics(snapshotPlayer(current),players.map(snapshotPlayer),{blind,assign:assignActive,remaining:dartsLeft,double:config.becomeRule==='double',progressive:progressiveMode})});
  }, [current,players,finished,w,dartsLeft,assignActive,config,progressiveMode]);


  React.useEffect(() => {
    if (!Array.isArray(players) || !players.length) return;
    try {
      const eventList = Array.isArray(events) ? events : [];
      const autoHitByActor = new Map<string, number>();
      for (const evt of eventList) {
        if (String((evt as any)?.type || "") !== "MISS_AUTO_HIT") continue;
        const actorId = String((evt as any)?.actorId || "");
        if (!actorId) continue;
        autoHitByActor.set(actorId, Number(autoHitByActor.get(actorId) || 0) + 1);
      }

      const castPlayers = players.map((p: any, idx: number) => {
        const rawAvatar = typeof (p?.avatarDataUrl ?? p?.avatarUrl ?? p?.avatar ?? p?.photoUrl) === "string"
          ? String(p?.avatarDataUrl ?? p?.avatarUrl ?? p?.avatar ?? p?.photoUrl)
          : "";
        const isDataAvatar = /^data:image\//i.test(rawAvatar);
        const isUrlAvatar = /^(https?:|blob:|\/)/i.test(rawAvatar);

        return {
          id: String(p?.id ?? idx),
          name: String(p?.name || "Joueur"),
          score: Number(p?.lives ?? 0),
          lives: Number(p?.lives ?? 0),
          active: idx === turnIndex,
          avatarDataUrl: isDataAvatar ? rawAvatar : "",
          avatarUrl: isUrlAvatar ? rawAvatar : "",
          number: Number(p?.number ?? 0),
          isKiller: !!p?.isKiller,
          eliminated: !!p?.eliminated,
          killerPhase: String(p?.killerPhase || ""),
          shieldTurnsLeft: Number(p?.shieldTurnsLeft ?? 0),
          shieldStrength: Number(p?.shieldStrength ?? 0),
          resurrected: !!p?.resurrected,
          resurrectShield: !!p?.resurrectShield,
          isBot: !!p?.isBot,
          lastVisit: Array.isArray(p?.lastVisit)
            ? p.lastVisit.slice(0, 3).map((hit: any) => ({
                target: Number(hit?.target ?? 0),
                mult: String(hit?.mult || "S"),
              }))
            : [],
          stats: {
            avg3d: Number(p?.kills ?? 0),
            bestVisit: Number(p?.number ?? 0),
            hits: Number(p?.killerHits ?? 0),
            miss: Number(p?.uselessHits ?? 0),
            simple: Number(p?.hitsBySegment?.S ?? 0),
            double: Number(p?.hitsBySegment?.D ?? 0),
            triple: Number(p?.hitsBySegment?.T ?? 0),
            bull: Number(p?.hitsBySegment?.BULL ?? 0),
            dbull: Number(p?.hitsBySegment?.DBULL ?? 0),
            bust: Number(p?.livesLost ?? 0),
            totalThrows: Number(p?.totalThrows ?? 0),
            kills: Number(p?.kills ?? 0),
            livesTaken: Number(p?.livesTaken ?? 0),
            livesLost: Number(p?.livesLost ?? 0),
            killerHits: Number(p?.killerHits ?? 0),
            uselessHits: Number(p?.uselessHits ?? 0),
            shieldTurns: Number(p?.shieldTurnsLeft ?? 0),
            lives: Number(p?.lives ?? 0),
            number: Number(p?.number ?? 0),
            autoHits: Number(p?.autoHits ?? autoHitByActor.get(String(p?.id ?? idx)) ?? 0),
            resurrectionsGiven: Number(p?.resurrectionsGiven ?? 0),
            resurrectionsReceived: Number(p?.resurrectionsReceived ?? 0),
          },
        };
      });

      const cfg = (config as any) || {};
      const castBullSplashOn = truthy(
        cfg?.bullSplash ?? cfg?.variants?.bullSplash ?? cfg?.options?.bullSplash ?? cfg?.rules?.bullSplash
      );
      const castBullHealOn = truthy(
        cfg?.bullHeal ?? cfg?.variants?.bullHeal ?? cfg?.options?.bullHeal ?? cfg?.rules?.bullHeal
      );
      const castBullHealLives = clampInt(
        cfg?.bullHealLives ?? cfg?.rules?.bullHealLives ?? cfg?.bull_heal_lives ?? 1,
        1,
        3,
        1
      );
      const castShieldOnDBull = truthy(
        cfg?.shieldOnDBull ?? cfg?.shield_on_dbull ?? cfg?.variants?.shieldOnDBull ?? cfg?.options?.shieldOnDBull ?? cfg?.rules?.shieldOnDBull
      );
      const castShieldTurns = clampInt(
        cfg?.shieldTurns ?? cfg?.shield_turns ?? cfg?.variants?.shieldTurns ?? cfg?.options?.shieldTurns ?? 1,
        1,
        9,
        1
      );
      const castDisarmOnDBull = truthy(
        cfg?.disarmOnDBull ?? cfg?.disarm_on_dbull ?? cfg?.variants?.disarmOnDBull ?? cfg?.options?.disarmOnDBull ?? cfg?.rules?.disarmOnDBull
      );
      const castSelectBonusShieldOn = truthy(
        cfg?.selectBonusShield ?? cfg?.select_bonus_shield ?? cfg?.variants?.selectBonusShield ?? cfg?.options?.selectBonusShield ?? cfg?.rules?.selectBonusShield
      );
      const castMissAutoHitOn = truthy(
        cfg?.missAutoHit ?? cfg?.miss_auto_hit ?? cfg?.variants?.missAutoHit ?? cfg?.options?.missAutoHit ?? cfg?.rules?.missAutoHit
      );
      const castBullRotateOn = truthy(
        cfg?.bullRotate ?? cfg?.bull_rotate ?? cfg?.variants?.bullRotate ?? cfg?.options?.bullRotate ?? cfg?.rules?.bullRotate
      );
      const castDbullRotateOn = truthy(
        cfg?.dbullRotate ?? cfg?.dbull_rotate ?? cfg?.variants?.dbullRotate ?? cfg?.options?.dbullRotate ?? cfg?.rules?.dbullRotate
      );
      const castBlindKillerOn = truthy(
        cfg?.blindKiller ?? cfg?.blind_killer ?? cfg?.blind ?? cfg?.variants?.blindKiller ?? cfg?.variants?.blind_killer ?? cfg?.options?.blindKiller ?? cfg?.options?.blind_killer ?? cfg?.rules?.blindKiller ?? cfg?.rules?.blind_killer
      );
      const castResurrectionMode = String(
        cfg?.resurrectionMode ?? cfg?.resurrection_mode ?? cfg?.variants?.resurrectionMode ?? cfg?.options?.resurrectionMode ?? ((truthy(cfg?.resurrectionEnabled ?? cfg?.resurrection ?? cfg?.variants?.resurrection ?? cfg?.options?.resurrection)) ? "all" : "off")
      );
      const castResurrectionLives = clampInt(
        cfg?.resurrectionLives ?? cfg?.resurrection_lives ?? cfg?.variants?.resurrectionLives ?? cfg?.options?.resurrectionLives ?? 1,
        1,
        9,
        1
      );
      const castOptionBits: string[] = [];
      const castOptionGroups: Record<string, string[]> = {
        bull: [],
        dbull: [],
        miss: [],
        resurrection: [],
        multiplicateur: [`x${Number(multiplier || 1)}`],
      };
      if (castShieldOnDBull) {
        castOptionBits.push(`DBULL = Bouclier (${castShieldTurns}T)`);
        castOptionGroups.dbull.push(`Bouclier (${castShieldTurns}T)`);
      }
      if (castDisarmOnDBull) {
        castOptionBits.push("DBULL = Désarmement");
        castOptionGroups.dbull.push("Désarmement");
      }
      if (castDbullRotateOn) {
        castOptionBits.push("Rotation DBULL");
        castOptionGroups.dbull.push("Rotation DBULL");
      }
      if (castBullSplashOn) {
        castOptionBits.push("BULL = Dégâts de zone");
        castOptionGroups.bull.push("Dégâts de zone");
      }
      if (castBullHealOn) {
        castOptionBits.push(`BULL = Soin (+${castBullHealLives})`);
        castOptionGroups.bull.push(`Soin (+${castBullHealLives})`);
      }
      if (castBullRotateOn) {
        castOptionBits.push("Rotation BULL");
        castOptionGroups.bull.push("Rotation BULL");
      }
      if (castSelectBonusShieldOn) castOptionBits.push("Choix = bonus bouclier");
      if (castMissAutoHitOn) {
        castOptionBits.push("Miss = Auto-hit");
        castOptionGroups.miss.push("Auto-hit");
      }
      if (castBlindKillerOn) castOptionBits.push("Killer aveugle");
      if (castResurrectionMode !== "off") {
        castOptionBits.push(`Résurrection (${castResurrectionLives} vie${castResurrectionLives > 1 ? "s" : ""})`);
        castOptionGroups.resurrection.push(`${castResurrectionLives} vie${castResurrectionLives > 1 ? "s" : ""} rendue${castResurrectionLives > 1 ? "s" : ""}`);
      }

      const snapshot = {
        screen: "game",
        game: "killer",
        title: "Killer",
        status: finished || !!w ? "finished" : "live",
        players: castPlayers,
        currentPlayer: String(current?.id || ""),
        scores: castPlayers.map((p: any) => Number(p?.score ?? 0)),
        meta: {
          aliveCount: Number(aliveCount || 0),
          dartsLeft: Number(dartsLeft || 0),
          multiplier: Number(multiplier || 1),
          assignDone: assignDone ? "yes" : "no",
          turnCount: Number(turnCount || 0),
          currentNumber: Number(current?.number ?? 0),
          currentPhase: String(current?.killerPhase || ""),
          optionBadges: castOptionBits.join("||"),
          optionSummary: castOptionBits.join(" • "),
          optionGroupsJson: JSON.stringify(castOptionGroups),
          shieldTurnsConfig: Number(castShieldTurns || 0),
        },
        updatedAt: Date.now(),
      };

      appendGoogleCastDiag("killer_snapshot_send_now", {
        players: castPlayers.length,
        currentPlayer: snapshot.currentPlayer,
        status: snapshot.status,
        aliveCount,
      });

      void appendGoogleCastDiag("killer_snapshot_payload_slim", { hasBase64Avatar: castPlayers.some((p: any) => !!p?.avatarDataUrl) });

      Promise.resolve(sendCastSnapshot(snapshot))
        .then((ok) => appendGoogleCastDiag(ok ? "killer_snapshot_sent" : "killer_snapshot_not_sent", { players: castPlayers.length }))
        .catch((err) => appendGoogleCastDiag("killer_snapshot_throw", String(err)));
    } catch (err) {
      appendGoogleCastDiag("killer_snapshot_build_failed", String(err));
    }
  }, [players, turnIndex, current?.id, aliveCount, dartsLeft, multiplier, assignDone, finished, w, castStatusTick, turnCount, config, events]);

  const inputDisabledBase =
    finished || !!w || !current || current.eliminated || showEnd;

  // Les modes de saisie sont de vrais flux connectés au moteur KILLER.
  // Les callbacks externes et vocaux utilisent applyThrow (même validation que le clavier).
  externalInjectRef.current = (hit) => {
    if (assignActive || inputDisabledBase || isBotTurn || dartsLeft <= 0) return;
    applyThrow(hit);
  };
  const voiceInput = useVoiceScoreInput({
    enabled: killerInputMethod === "voice" && !assignActive && !inputDisabledBase && !isBotTurn,
    lang: String(lang || "fr").startsWith("fr") ? "fr-FR" : "en-US",
    announcePlayer: false,
    playerName: current?.name || "",
    onDart: (dart: any) => {
      const kind = String(dart?.kind || "S").toUpperCase();
      const target = kind === "MISS" ? 0 : (kind === "BULL" || kind === "DBULL") ? 25 : Number(dart?.base);
      const mult = kind === "DBULL" || kind === "D" ? 2 : kind === "T" ? 3 : 1;
      if (Number.isInteger(target) && (target === 0 || target === 25 || (target >= 1 && target <= 20))) {
        externalInjectRef.current({ target, mult: mult as Mult });
      }
    },
  });
  React.useEffect(() => {
    voiceInput.resetTurn();
    // Réinitialiser le micro après chaque passage de joueur, sans validation forcée.
  }, [turnIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // WebSocket AutoDarts : une seule connexion, pas de scoring simulé.
  React.useEffect(() => {
    if (killerInputMethod !== "autodarts") return;
    const bridge = readKillerExternalBridge();
    if (!/^wss?:\/\//i.test(bridge.bridgeUrl)) {
      setExternalConnection("bridge non configuré"); return;
    }
    let socket: WebSocket | null = null;
    let disposed = false;
    const pending: number[] = [];
    try {
      setExternalConnection("connexion…");
      socket = new WebSocket(bridge.bridgeUrl);
      socket.onopen = () => { if (!disposed) setExternalConnection("connecté"); };
      socket.onerror = () => { if (!disposed) setExternalConnection("erreur de connexion"); };
      socket.onclose = () => { if (!disposed) setExternalConnection("déconnecté"); };
      socket.onmessage = (event) => {
        if (disposed) return;
        const hits = parseKillerExternalHits(event.data);
        hits.forEach((hit, idx) => {
          const handle = window.setTimeout(() => externalInjectRef.current(hit), idx * 180);
          pending.push(handle);
        });
      };
    } catch { setExternalConnection("bridge indisponible"); }
    return () => {
      disposed = true;
      pending.forEach((id) => clearTimeout(id));
      try { socket?.close(); } catch {}
    };
  }, [killerInputMethod]);

  const waitingValidate =
    !inputDisabledBase && !isBotTurn && dartsLeft === 0;

  const takenNumbers = React.useMemo(() => {
    const s = new Set<number>();
    for (const p of players) {
      if (!p) continue;
      if (p.eliminated) continue;
      if (p.killerPhase === "SELECT") continue;
      const n = clampInt(p.number, 0, 25, 0);
      if (n >= 1 && n <= 20) s.add(n);
    }
    return s;
  }, [players]);

  function snapshot() {
    const snap: Snapshot = {
      players: players.map((p) => ({
        ...p,
        hitsBySegment: { ...(p.hitsBySegment || {}) },
        hitsByNumber: { ...(p.hitsByNumber || {}) },
        lastVisit: (p.lastVisit || []).map((t) => ({ ...t })),
      })),
      turnIndex,
      dartsLeft,
      visit: visit.map((t) => ({ ...t })),
      log: log.slice(),
      finished,
      elimOrder: (elimOrderRef.current || []).slice(),
      multiplier,
      events: events.slice(),
      assignIndex,
      assignDone,
      pendingChoiceNumber: pendingChoiceNumber ? { ...pendingChoiceNumber } : null,
      turnCount,
      bullRotateStep,
      dbullRotateStep,
    };
    undoRef.current = [snap, ...undoRef.current].slice(0, 60);
  }

  function undo() {
    const s = undoRef.current[0];
    if (!s) return;

    undoRef.current = undoRef.current.slice(1);

    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    botBusyRef.current = false;

    setPlayers(s.players);
    setTurnIndex(s.turnIndex);
    setDartsLeft(s.dartsLeft);
    setVisit(s.visit);
    setLog(s.log);
    setFinished(s.finished);
    setMultiplier((s.multiplier || 1) as Mult);
    setEvents(s.events || []);
    setAssignIndex(s.assignIndex || 0);
    setAssignDone(!!s.assignDone);
    setPendingChoiceNumber(s.pendingChoiceNumber || null);
    setTurnCount(Number((s as any).turnCount || 0));
    setBullRotateStep(Number((s as any).bullRotateStep || 0));
    setDbullRotateStep(Number((s as any).dbullRotateStep || 0));
  }

  function endTurn(nextPlayers?: KillerPlayerState[]) {
    const base = nextPlayers || players;

    setPlayers((prev) => {
      const nextActorIndex = nextAliveIndex(base, turnIndex);
      const next = prev.map((p, i) => {
        // Équipes : une entrée = une équipe, mais le lanceur change à chaque passage.
        // Le bouclier et les vies restent sur l'équipe, indépendamment du membre.
        if (i === nextActorIndex && nextActorIndex !== turnIndex && Array.isArray(p.teamMembers) && p.teamMembers.length) {
          return setKillerTeamShooter(p, Number(p.teamTurnsPlayed || 0));
        }
        if (i !== turnIndex) return p;
        const shieldTurnsLeft = Math.max(0, Number(p.shieldTurnsLeft || 0));
        const shieldJustGranted = !!p.shieldJustGranted;
        return {
          ...p,
          lastVisit: (visit || []).slice(0, 3).map((t) => ({ ...t })),
          shieldTurnsLeft:
            shieldTurnsLeft <= 0
              ? 0
              : shieldJustGranted
              ? shieldTurnsLeft
              : Math.max(0, shieldTurnsLeft - 1),
          shieldStrength:
            shieldTurnsLeft <= 0
              ? 0
              : Math.max(0, Math.min(1, Number(p.shieldStrength ?? (shieldTurnsLeft > 0 ? 1 : 0)) || 0)),
          shieldJustGranted: false,
          teamTurnsPlayed: Array.isArray(p.teamMembers) ? Math.max(0, Number(p.teamTurnsPlayed || 0)) + 1 : p.teamTurnsPlayed,
        };
      });
      return next;
    });

    setVisit([]);
    setMultiplier(1);

    setTurnIndex((prev) => {
      const nextIdx = nextAliveIndex(base, prev);
      const nextP = base[nextIdx];
      setPlayers((curr) => curr.map((p, i) => (i === nextIdx && p.resurrectShield ? { ...p, resurrectShield: false } : p)));
      setDartsLeft(nextP?.killerPhase === "SELECT" ? 1 : 3);
      setTurnCount((n) => (nextIdx <= prev ? n + 1 : n));
      if (bullRotateOn) setBullRotateStep((n) => n + 1);
      if (dbullRotateOn) setDbullRotateStep((n) => n + 1);
      return nextIdx;
    });
  }

  function finishAssignIfReady() {
    setPlayers((prev) => {
      const allHave = prev.every(
        (p) => p.eliminated || (p.number && p.number >= 1 && p.number <= 20)
      );
      if (!allHave) return prev;

      const next = prev.map((p) => {
        if (p.eliminated) return p;
        return {
          ...p,
          killerPhase: p.killerPhase === "SELECT" ? "ARMING" : p.killerPhase,
          isKiller: false,
        };
      });

      setAssignDone(true);
      setPendingChoiceNumber(null);

      next.forEach((p) => {
        p.shieldJustGranted = false;
      });

      const firstAlive = next.findIndex((p) => !p.eliminated);
      const idx = firstAlive >= 0 ? firstAlive : 0;
      setTurnIndex(idx);
      setDartsLeft(3);
      setVisit([]);
      setMultiplier(1);
      setTurnCount(0);

      pushLog("✅ Assignation terminée. La partie commence !");
      pushEvent({ t: Date.now(), type: "ASSIGN_DONE" });

      return next;
    });
  }

  function getOrderedFinalPlayers(finalPlayers: KillerPlayerState[], elimOrder: string[]) {
    const alive = finalPlayers.filter((p) => !p.eliminated);

    const seen = new Set<string>();
    const deadIds = (elimOrder || [])
      .filter(Boolean)
      .filter((id) => {
        const k = String(id);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

    const deadById = new Map(
      finalPlayers.filter((p) => p.eliminated).map((p) => [p.id, p])
    );

    const orderedDead: KillerPlayerState[] = [];
    for (let i = deadIds.length - 1; i >= 0; i--) {
      const p = deadById.get(deadIds[i]);
      if (p) orderedDead.push(p);
    }

    const already = new Set(orderedDead.map((p) => p.id));
    const remainingDead = finalPlayers
      .filter((p) => p.eliminated && !already.has(p.id))
      .sort((a, b) => Number(b.eliminatedAt || 0) - Number(a.eliminatedAt || 0));

    return [...alive, ...orderedDead, ...remainingDead];
  }

  function makeMatchId(prefix: string, ts: number) {
    return `${prefix}-${ts}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function buildMatchRecord(
    finalPlayersRaw: KillerPlayerState[],
    winnerId: string,
    elim: string[]
  ) {
    const finishedAt = Date.now();
    const id = matchIdRef.current;

    const ordered = getOrderedFinalPlayers(finalPlayersRaw, elim);

    const dartSetIdsByPlayer: Record<string, string | null> = Object.fromEntries(
      (ordered || []).map((p: any) => [p.id, null])
    );
    const dartSetId = (() => {
      try {
        const vals = Object.values(dartSetIdsByPlayer).filter(Boolean) as string[];
        const uniq = Array.from(new Set(vals));
        return uniq.length === 1 ? String(uniq[0]) : null;
      } catch {
        return null;
      }
    })();


    const detailedByPlayer: Record<string, any> = {};
    for (const p of finalPlayersRaw) {
      detailedByPlayer[p.id] = {
        playerId: p.id,
        profileId: p.id,
        id: p.id,
        teamId: p.teamId || undefined,
        teamMembers: Array.isArray(p.teamMembers) ? p.teamMembers.map((m) => ({ id: m.id, name: m.name, isBot: !!m.isBot })) : undefined,
        name: p.name,
        avatarDataUrl: p.avatarDataUrl ?? null,
        isBot: !!p.isBot,
        botLevel: p.botLevel ?? "",
        teamId: (p as any).teamId,
        teamMembers: (p as any).teamMembers,
        number: p.number,
        eliminated: !!p.eliminated,
        isKiller: isActiveKiller(p),
        killerPhase: p.killerPhase,
        lives: p.lives,
        kills: p.kills,
        autoKills: p.autoKills ?? 0,
        autoHits: p.autoHits ?? 0,
        selfPenaltyHits: p.selfPenaltyHits ?? 0,
        livesStolen: p.livesStolen ?? 0,
        livesHealed: p.livesHealed ?? 0,
        disarmsTriggered: p.disarmsTriggered ?? 0,
        disarmsReceived: p.disarmsReceived ?? 0,
        shieldBreaks: p.shieldBreaks ?? 0,
        shieldHalfBreaks: p.shieldHalfBreaks ?? 0,
        resurrectionsGiven: p.resurrectionsGiven ?? 0,
        resurrectionsReceived: p.resurrectionsReceived ?? 0,
        hitsOnSelf: p.hitsOnSelf,
        totalThrows: p.totalThrows,
        throws: p.totalThrows,
        darts: p.totalThrows,
        dartsThrown: p.totalThrows,
        totalDarts: p.totalThrows,
        killerThrows: p.killerThrows,
        offensiveThrows: p.offensiveThrows,
        killerHits: p.killerHits,
        offensiveHits: p.killerHits,
        successfulHits: p.killerHits,
        totalHits: Object.values(p.hitsBySegment || {}).reduce((s: number, v: any) => s + (Number(v) || 0), 0),
        hitsTotal: Object.values(p.hitsBySegment || {}).reduce((s: number, v: any) => s + (Number(v) || 0), 0),
        segmentHitsTotal: Object.values(p.hitsBySegment || {}).reduce((s: number, v: any) => s + (Number(v) || 0), 0),
        uselessHits: p.uselessHits,
        livesTaken: p.livesTaken,
        livesLost: p.livesLost,
        deaths: p.eliminated ? 1 : 0,
        deathCount: p.eliminated ? 1 : 0,
        win: p.id === winnerId,
        winner: p.id === winnerId,
        finalRank: 0,
        placement: 0,
        place: 0,
        position: 0,
        throwsToBecomeKiller: p.becameAtThrow ? p.becameAtThrow : p.throwsToBecomeKiller,
        rearmThrows: p.becameAtThrow ? p.becameAtThrow : p.throwsToBecomeKiller,
        hitsBySegment: p.hitsBySegment || {},
        hits_by_segment: p.hitsBySegment || {},
        hitsByNumber: p.hitsByNumber || {},
        hits_by_number: p.hitsByNumber || {},
      };
    }

    const ranking = ordered.map((p, idx) => ({
      playerId: p.id,
      profileId: p.id,
      id: p.id,
      rank: idx + 1,
      finalRank: idx + 1,
      placement: idx + 1,
      place: idx + 1,
      position: idx + 1,
      name: p.name,
      number: p.number,
      eliminated: p.eliminated,
      kills: p.kills,
      autoKills: p.autoKills ?? 0,
      autoHits: p.autoHits ?? 0,
      livesTaken: p.livesTaken,
      win: p.id === winnerId,
      winner: p.id === winnerId,
    }));
    for (const row of ranking) {
      if (!detailedByPlayer[row.playerId]) continue;
      detailedByPlayer[row.playerId].finalRank = row.rank;
      detailedByPlayer[row.playerId].rank = row.rank;
      detailedByPlayer[row.playerId].placement = row.rank;
      detailedByPlayer[row.playerId].place = row.rank;
      detailedByPlayer[row.playerId].position = row.rank;
    }

    const resumeId = (config as any)?.resumeId || null;
    const perPlayer = (config as any)?.perPlayer || Object.values(detailedByPlayer);
    const perPlayerMap = detailedByPlayer;
    const rankings = ranking;
    const hitsBySegmentByPlayer = Object.fromEntries(finalPlayersRaw.map((p) => [p.id, p.hitsBySegment || {}]));
    const hitsByNumberByPlayer = Object.fromEntries(finalPlayersRaw.map((p) => [p.id, p.hitsByNumber || {}]));

    // ✅ Normalisation "StatsHub": bloc stats unifié (lecture simple côté hub)
    const unifiedStats: any = {
      sport: "darts",
      mode: "killer",
      gameId: historyGameId,
      variantId: progressiveMode ? "progressive" : "classic",
      createdAt: startedAt,
      finishedAt,
      meta: {
        livesStart: progressiveMode ? 0 : config.lives,
        progressiveTarget: progressiveMode ? progressiveTarget : undefined,
        gameId: historyGameId,
        variantId: progressiveMode ? "progressive" : "classic",
        becomeRule: config.becomeRule,
        damageRule: config.damageRule,
        bullSplash: !!bullSplashOn,
        bullHeal: !!bullHealOn,
        bullHealFull: !!bullHealFullOn,
        shieldOnDBull: !!shieldOnDBull,
        disarmOnDBull: !!disarmOnDBull,
        shieldTurns: Number(shieldTurns || 0),
        bullRotate: !!bullRotateOn,
        dbullRotate: !!dbullRotateOn,
        bullRotateStep,
        dbullRotateStep,
        resurrectionMode,
        resurrectionLives,
      },
      players: finalPlayersRaw.map((p) => ({
        id: p.id,
        name: p.name,
        win: p.id === winnerId,
        eliminated: !!p.eliminated,
        darts: {
          thrown: Number(p.totalThrows || 0),
          hits: Number(Object.values(p.hitsBySegment || {}).reduce((s: number, v: any) => s + (Number(v) || 0), 0) || 0),
        },
        special: {
          kills: Number(p.kills || 0),
          autoKills: Number(p.autoKills || 0),
          autoHits: Number(p.autoHits || 0),
          livesTaken: Number(p.livesTaken || 0),
          livesLost: Number(p.livesLost || 0),
          uselessHits: Number(p.uselessHits || 0),
          selfPenaltyHits: Number(p.selfPenaltyHits || 0),
          livesStolen: Number(p.livesStolen || 0),
          livesHealed: Number(p.livesHealed || 0),
          disarmsTriggered: Number(p.disarmsTriggered || 0),
          disarmsReceived: Number(p.disarmsReceived || 0),
          shieldBreaks: Number(p.shieldBreaks || 0),
          shieldHalfBreaks: Number(p.shieldHalfBreaks || 0),
          resurrectionsGiven: Number(p.resurrectionsGiven || 0),
          resurrectionsReceived: Number(p.resurrectionsReceived || 0),
        },
      })),
      global: {
        winnerId,
        eliminatedOrder: elim,
      },
    };

    const rec: any = {
      id,
      resumeId,
      kind: historyGameId,
      mode: "killer",
      sport: "darts",
      status: "finished",
      createdAt: startedAt,
      updatedAt: finishedAt,
      winnerId,
      players: finalPlayersRaw.map((p) => ({
        id: p.id,
        name: p.name,
        avatarDataUrl: p.avatarDataUrl ?? null,
        isBot: !!p.isBot,
        botLevel: p.botLevel ?? "",
      })),
      summary: {
        mode: "killer",
        gameId: historyGameId,
        variantId: progressiveMode ? "progressive" : "classic",
        progressiveTarget: progressiveMode ? progressiveTarget : undefined,
        winnerId,
        livesStart: progressiveMode ? 0 : config.lives,
        becomeRule: config.becomeRule,
        damageRule: config.damageRule,
        playerCount: finalPlayersRaw.length,
        players: finalPlayersRaw.map((p) => ({ id: p.id, playerId: p.id, profileId: p.id, name: p.name, win: p.id === winnerId, eliminated: !!p.eliminated, finalRank: detailedByPlayer[p.id]?.finalRank || 0, placement: detailedByPlayer[p.id]?.placement || 0 })),
        detailedByPlayer,
        perPlayer,
        perPlayerMap,
        ranking,
        rankings,
        hitsBySegmentByPlayer,
        hitsByNumberByPlayer,
      },
      payload: {
        mode: "killer",
        sport: "darts",
        gameId: historyGameId,
        variantId: progressiveMode ? "progressive" : "classic",
        progressiveTarget: progressiveMode ? progressiveTarget : undefined,
        meta: { dartSetId, dartSetIdsByPlayer, gameId: historyGameId, variantId: progressiveMode ? "progressive" : "classic" },
        config,
        resumeId,
        visitHistory: (eventsRef.current || []).slice(0, MAX_SAVED_EVENTS),
        visits: (eventsRef.current || []).slice(0, MAX_SAVED_EVENTS),
        events: (eventsRef.current || []).slice(0, MAX_SAVED_EVENTS),
        dartLog: (eventsRef.current || []).slice(0, MAX_SAVED_EVENTS),
        summary: { mode: "killer", gameId: historyGameId, variantId: progressiveMode ? "progressive" : "classic", progressiveTarget: progressiveMode ? progressiveTarget : undefined, winnerId, detailedByPlayer, perPlayer, perPlayerMap, ranking, rankings, hitsBySegmentByPlayer, hitsByNumberByPlayer },
        // ✅ Bloc unifié pour StatsHub
        stats: unifiedStats as any,
      },
    };

    const telemetry = buildDartsTelemetry(rec, rec.payload);
    if (telemetry) {
      rec.payload.telemetry = telemetry;
      rec.payload.dartTelemetry = telemetry;
      rec.summary.hitSummary = { ...telemetry.totals, byPlayer: telemetry.perPlayer };
      rec.summary.telemetryExact = true;
      rec.summary.telemetryCoverage = "full";
    }
    return rec as MatchRecord;
  }

  // ✅ Variantes robustes (supporte plusieurs structures config)
const selfPenaltyOn = truthy(
  (config as any)?.selfHitWhileKiller ??
    (config as any)?.selfPenalty ??
    (config as any)?.self_penalty ??
    (config as any)?.variants?.selfHitWhileKiller ??
    (config as any)?.variants?.selfPenalty ??
    (config as any)?.variants?.self_penalty ??
    (config as any)?.options?.selfPenalty ??
    (config as any)?.rules?.selfPenalty
);

const selfPenaltyMultOn = truthy(
  (config as any)?.selfHitUsesMultiplier ??
    (config as any)?.selfPenaltyMultiplier ??
    (config as any)?.self_penalty_multiplier ??
    (config as any)?.variants?.selfHitUsesMultiplier ??
    (config as any)?.variants?.selfPenaltyMultiplier ??
    (config as any)?.options?.selfPenaltyMultiplier ??
    (config as any)?.rules?.selfPenaltyMultiplier
);

const lifeStealOn = truthy(
  (config as any)?.lifeSteal ??
    (config as any)?.life_steal ??
    (config as any)?.variants?.lifeSteal ??
    (config as any)?.variants?.life_steal ??
    (config as any)?.options?.lifeSteal ??
    (config as any)?.rules?.lifeSteal
);

const bullSplashOn = truthy(
  (config as any)?.bullSplash ??
    (config as any)?.bull_splash ??
    (config as any)?.variants?.bullSplash ??
    (config as any)?.variants?.bull_splash ??
    (config as any)?.options?.bullSplash ??
    (config as any)?.rules?.bullSplash
);

const bullHealOn = truthy(
  (config as any)?.bullHeal ??
    (config as any)?.bull_heal ??
    (config as any)?.variants?.bullHeal ??
    (config as any)?.variants?.bull_heal ??
    (config as any)?.options?.bullHeal ??
    (config as any)?.rules?.bullHeal
);
const bullHealFullOn = truthy(
  (config as any)?.bullHealFull ??
    (config as any)?.bull_heal_full ??
    (config as any)?.variants?.bullHealFull ??
    (config as any)?.options?.bullHealFull ??
    (config as any)?.rules?.bullHealFull
);
const bullHealLives = clampInt(
  (config as any)?.bullHealLives ??
    (config as any)?.bull_heal_lives ??
    (config as any)?.variants?.bullHealLives ??
    (config as any)?.options?.bullHealLives ??
    (config as any)?.rules?.bullHealLives ??
    1,
  1,
  3,
  1
);

// ✅ BLIND KILLER (VRAI): masque les numéros pour TOUS les joueurs pendant la partie.
// Le joueur actif ne voit pas non plus son propre numéro.
// Les numéros réapparaissent uniquement à la fin (overlay de fin) / après victoire.
const blindKillerOn = truthy(
  (config as any)?.blindKiller ??
    (config as any)?.blind_killer ??
    (config as any)?.blind ??
    (config as any)?.variants?.blindKiller ??
    (config as any)?.variants?.blind_killer ??
    (config as any)?.options?.blindKiller ??
    (config as any)?.options?.blind_killer ??
    (config as any)?.rules?.blindKiller ??
    (config as any)?.rules?.blind_killer
);

// ✅ RÉSURRECTION (declared earlier)

const shieldOnDBull = truthy(
  (config as any)?.shieldOnDBull ??
    (config as any)?.shield_on_dbull ??
    (config as any)?.variants?.shieldOnDBull ??
    (config as any)?.options?.shieldOnDBull ??
    (config as any)?.rules?.shieldOnDBull
);

const shieldTurns = clampInt(
  (config as any)?.shieldTurns ??
    (config as any)?.shield_turns ??
    (config as any)?.variants?.shieldTurns ??
    (config as any)?.options?.shieldTurns ??
    1,
  1,
  9,
  1
);

const disarmOnDBull = truthy(
  (config as any)?.disarmOnDBull ??
    (config as any)?.disarm_on_dbull ??
    (config as any)?.variants?.disarmOnDBull ??
    (config as any)?.options?.disarmOnDBull ??
    (config as any)?.rules?.disarmOnDBull
);

const selectBonusShieldOn = truthy(
  (config as any)?.selectBonusShield ??
    (config as any)?.select_bonus_shield ??
    (config as any)?.variants?.selectBonusShield ??
    (config as any)?.options?.selectBonusShield ??
    (config as any)?.rules?.selectBonusShield
);

const missAutoHitOn = truthy(
  (config as any)?.missAutoHit ??
    (config as any)?.miss_auto_hit ??
    (config as any)?.variants?.missAutoHit ??
    (config as any)?.options?.missAutoHit ??
    (config as any)?.rules?.missAutoHit
);

const bullRotateOn = truthy(
  (config as any)?.bullRotate ??
    (config as any)?.bull_rotate ??
    (config as any)?.variants?.bullRotate ??
    (config as any)?.options?.bullRotate ??
    (config as any)?.rules?.bullRotate
);

const dbullRotateOn = truthy(
  (config as any)?.dbullRotate ??
    (config as any)?.dbull_rotate ??
    (config as any)?.variants?.dbullRotate ??
    (config as any)?.options?.dbullRotate ??
    (config as any)?.rules?.dbullRotate
);

function pickRotatingFunction(keys: string[], rotationOn: boolean, idx: number): string | null {
  const active = keys.filter(Boolean);
  if (!active.length) return null;
  if (!rotationOn || active.length === 1) return active[0];
  return active[((idx % active.length) + active.length) % active.length] || active[0];
}

// Tracking usages
const resGlobalUsedRef = React.useRef<boolean>(false); // Mode "1 Joueur (1x)" : UNE SEULE résurrection totale dans toute la partie
const resByPidUsedRef = React.useRef<Record<string, boolean>>({}); // "All 1×"

  // Branche entièrement isolée du Killer classique.
  // Elle réutilise les mêmes états/visuels (cœur + logo KILLER), mais applique
  // uniquement la progression 0..5 et l'élimination sous zéro.
  function applyProgressiveThrowToState(
    next: KillerPlayerState[],
    actorIndex: number,
    thr: ThrowInput,
    bot = false
  ): boolean {
    if (!progressiveMode) return false;
    const me = next[actorIndex];
    if (!me || me.eliminated || me.killerPhase === "SELECT") return false;

    const wasKiller = Number(me.lives) === progressiveTarget && isActiveKiller(me);
    me.isKiller = Number(me.lives) === progressiveTarget;
    me.killerPhase = me.isKiller ? "ACTIVE" : "ARMING";

    // Sur son propre numéro : progression vers 5. Une fois à 5, la touche
    // n'ajoute rien et ne provoque aucune auto-pénalité.
    if (me.number && thr.target === me.number) {
      me.hitsOnSelf = Number(me.hitsOnSelf || 0) + 1;
      const before = Number(me.lives || 0);

      if (before < progressiveTarget) {
        const after = Math.min(progressiveTarget, before + thr.mult);
        const gained = Math.max(0, after - before);
        me.lives = after;
        me.isKiller = after === progressiveTarget;
        me.killerPhase = me.isKiller ? "ACTIVE" : "ARMING";

        if (me.isKiller) {
          if (!me.becameAtThrow) me.becameAtThrow = Math.max(1, me.throwsToBecomeKiller || me.totalThrows);
          pushLog(`🟡 ${me.name} atteint ${progressiveTarget}/${progressiveTarget} et devient KILLER (${fmtThrow(thr)})`);
          pushEvent({
            t: Date.now(),
            type: "PROGRESSIVE_BECOME_KILLER",
            actorId: me.id,
            before,
            after,
            gained,
            throw: thr,
            bot,
          });
          try { sfx.become?.(); } catch {}
        } else {
          pushLog(`❤️ ${me.name} progresse : ${before} → ${after}/${progressiveTarget} (${fmtThrow(thr)})`);
          pushEvent({
            t: Date.now(),
            type: "PROGRESSIVE_GAIN",
            actorId: me.id,
            before,
            after,
            gained,
            throw: thr,
            bot,
          });
        }
      } else {
        me.uselessHits += 1;
        pushLog(`🎯 ${me.name} est déjà KILLER : ${fmtThrow(thr)} sur son numéro n'a aucun effet`);
        pushEvent({ t: Date.now(), type: "PROGRESSIVE_SELF_NO_EFFECT", actorId: me.id, throw: thr, bot });
      }
      return true;
    }

    // Un joueur sous 5 n'a pas le droit d'attaquer.
    if (!wasKiller) {
      me.uselessHits += 1;
      pushLog(`🎯 ${me.name} : ${fmtThrow(thr)} (pas encore KILLER)`);
      pushEvent({ t: Date.now(), type: "PROGRESSIVE_THROW", actorId: me.id, throw: thr, bot });
      return true;
    }

    const victimIdx = next.findIndex(
      (p, idx) => idx !== actorIndex && !p.eliminated && playerNumberMatchesTarget(p, thr.target)
    );
    if (victimIdx < 0) {
      me.uselessHits += 1;
      pushLog(`🎯 ${me.name} : ${fmtThrow(thr)}`);
      pushEvent({ t: Date.now(), type: "PROGRESSIVE_THROW", actorId: me.id, throw: thr, bot });
      return true;
    }

    const victim = next[victimIdx];
    const before = Number(victim.lives || 0);
    const dmg = thr.mult;
    const after = before - dmg;
    const victimWasKiller = before === progressiveTarget && isActiveKiller(victim);

    victim.lives = after;
    victim.livesLost += dmg;
    me.offensiveThrows += 1;
    me.killerHits += 1;
    me.livesTaken += dmg;

    victim.isKiller = after === progressiveTarget;
    victim.killerPhase = victim.isKiller ? "ACTIVE" : "ARMING";

    pendingSfxRef.current = { kind: "kill", mult: thr.mult };
    pendingVoiceRef.current = { kind: "kill", killer: me.name, victim: victim.name };

    pushEvent({
      t: Date.now(),
      type: "PROGRESSIVE_HIT",
      actorId: me.id,
      targetId: victim.id,
      targetNumber: victim.number,
      before,
      after,
      dmg,
      throw: thr,
      bot,
    });

    if (after < 0) {
      victim.eliminated = true;
      victim.isKiller = false;
      victim.killerPhase = "ARMING";
      victim.resurrected = false;
      victim.resurrectShield = false;
      victim.shieldTurnsLeft = 0;
      victim.shieldJustGranted = false;
      victim.shieldStrength = 0;
      victim.eliminatedAt = Date.now();
      me.kills += 1;

      if (!elimOrderRef.current.includes(victim.id)) {
        elimOrderRef.current = [...(elimOrderRef.current || []), victim.id];
      }

      pushLog(`💀 ${me.name} élimine ${victim.name} : ${before} → ${after} (${fmtThrow(thr)})`);
      pushEvent({
        t: Date.now(),
        type: "PROGRESSIVE_KILL",
        actorId: me.id,
        targetId: victim.id,
        targetNumber: victim.number,
        before,
        after,
        throw: thr,
        bot,
      });
      pendingDeathAfterRef.current = true;
    } else if (victimWasKiller && after < progressiveTarget) {
      pushLog(`🔻 ${me.name} touche ${victim.name} : ${before} → ${after}. ${victim.name} perd son statut KILLER.`);
    } else {
      pushLog(`🔻 ${me.name} touche ${victim.name} : ${before} → ${after} (${fmtThrow(thr)})`);
    }

    return true;
  }


  function applyThrow(t: ThrowInput, chosenBullAssignmentNumber?: number) {
    if (inputDisabledBase) return;
    if (dartsLeft <= 0) return;
    if (isBotTurn) return;

    // Pendant l'assignation, effectiveAssignIndex saute les bots déjà automatisés.
    // On l'utilise aussi dans le handler pour éviter une fenêtre d'un rendu où
    // actingTurnIndex pointe encore sur le bot qui vient d'être sauté.
    const actingTurnIndex = assignActive ? effectiveAssignIndex : turnIndex;

    if (pendingChoiceNumber && current?.id === pendingChoiceNumber.playerId) {
      const chosen = normalizeNumberFromHit(t.target);
      if (!chosen) return;
      const alreadyTaken = players.some(
        (p, idx) => idx !== actingTurnIndex && !p.eliminated && p.number === chosen
      );
      if (alreadyTaken) {
        pushLog(`⚠️ ${current?.name || "Joueur"} : le numéro ${chosen} est déjà pris`);
        return;
      }

      snapshot();
      setPlayers((prev) => {
        const next = prev.map((p) => ({ ...p }));
        const me = next[actingTurnIndex];
        if (!me || me.id !== pendingChoiceNumber.playerId) return prev;
        me.number = chosen;
        me.killerPhase = "ARMING";
        me.isKiller = false;
        if (pendingChoiceNumber.shieldTurns > 0) {
          grantShieldTurns(me, pendingChoiceNumber.shieldTurns);
        }
        pushLog(
          `🧩 ${me.name} choisit librement le numéro ${chosen}${
            pendingChoiceNumber.shieldTurns > 0 ? ` + bouclier ${shieldLabel(pendingChoiceNumber.shieldTurns)}` : ""
          }`
        );
        pushEvent({
          t: Date.now(),
          type: "SELECT_NUMBER_FREE",
          actorId: me.id,
          number: chosen,
          shieldTurns: pendingChoiceNumber.shieldTurns,
        });
        return next;
      });
      setPendingChoiceNumber(null);

      setTimeout(() => {
        const nextIdx = nextPendingHumanAssignIndex(actingTurnIndex);
        setAssignIndex(nextIdx);
        setTurnIndex(nextIdx);
        setDartsLeft(1);
        setVisit([]);
        setTimeout(() => finishAssignIfReady(), 0);
      }, 0);
      return;
    }
  
    // unlock audio if not yet
    try {
      sfx.unlock?.();
    } catch {}
  
    if (assignActive && turnIndex !== actingTurnIndex) {
      setTurnIndex(actingTurnIndex);
      setDartsLeft(1);
      setVisit([]);
    }
  
    snapshot();
    setMultiplier(1);
  
    const thr: ThrowInput = {
      target: clampInt(t.target, 0, 25, 0),
      mult: clampInt(t.mult, 1, 3, 1) as Mult,
    };
  
    setVisit((v) => [...v, thr].slice(0, 3));
    setDartsLeft((d) => Math.max(0, d - 1));
  
    // ✅ Reset pending events (sera rempli dans setPlayers)
    pendingSfxRef.current = null;
    pendingDeathAfterRef.current = false;
    pendingSelfDeathTurnResetRef.current = false;
    pendingVoiceRef.current = null;
  
    setPlayers((prev) => {
      const next = prev.map((p) => ({
        ...p,
        hitsBySegment: { ...(p.hitsBySegment || {}) },
        hitsByNumber: { ...(p.hitsByNumber || {}) },
      }));
  
      const me = next[actingTurnIndex];
      if (!me || me.eliminated) return prev;
  
      me.totalThrows += 1;
  
      const seg = segmentKey(thr);
      me.hitsBySegment = incMap(me.hitsBySegment, seg, 1);
      if (thr.target !== 0) me.hitsByNumber = incMap(me.hitsByNumber, thr.target, 1);
  
      if (me.killerPhase !== "ACTIVE" && !me.becameAtThrow) me.throwsToBecomeKiller += 1;
      if (me.killerPhase === "ACTIVE") me.killerThrows += 1;
  
      if (thr.target === 0) {
        me.uselessHits += 1;

        if (missAutoHitOn) {
          me.autoHits = (me.autoHits ?? 0) + 1;
          const beforeMiss = me.lives;
          me.lives = Math.max(0, me.lives - 1);
          const missLoss = Math.max(0, beforeMiss - me.lives);
          if (missLoss > 0) me.livesLost += missLoss;

          pushLog(`🎯 ${me.name} : MISS → auto-hit (-1 vie)`);
          pushEvent({ t: Date.now(), type: "MISS_AUTO_HIT", actorId: me.id, throw: thr, loss: missLoss });

          if (me.lives <= 0) {
            me.autoKills = (me.autoKills ?? 0) + 1;
            me.eliminated = true;
            me.resurrected = false;
            me.resurrectShield = false;
            me.shieldTurnsLeft = 0;
            me.shieldJustGranted = false;
            me.shieldStrength = 0;
            me.eliminatedAt = Date.now();
            me.killerPhase = "ARMING";
            me.isKiller = false;
            if (!elimOrderRef.current.includes(me.id)) {
              elimOrderRef.current = [...(elimOrderRef.current || []), me.id];
            }
            pendingDeathAfterRef.current = true;
            pendingSelfDeathTurnResetRef.current = true;
          }
          return next;
        }

        pushLog(`🎯 ${me.name} : MISS`);
        pushEvent({ t: Date.now(), type: "THROW", actorId: me.id, throw: thr });
        return next;
      }
  
      // BULL / DBULL (25) — variantes possibles si KILLER ACTIF
      if (thr.target === 25) {
  const isDBull = thr.mult === 2;

  if (assignActive && numberAssignMode === "throw" && me.killerPhase === "SELECT") {
    // Le pavé d'assignation BULL25/BULL50 envoie le numéro libre choisi
    // dans le même appel : un seul lancer, une attribution et un seul bonus.
    if (selectBonusShieldOn && chosenBullAssignmentNumber !== undefined) {
      const chosen = normalizeNumberFromHit(chosenBullAssignmentNumber);
      if (!chosen || next.some((p, idx) => idx !== actingTurnIndex && !p.eliminated && p.number === chosen)) {
        pushLog(`⚠️ ${me.name} : numéro libre indisponible`);
        return next;
      }
      const freeShield = isDBull ? 3 : 2;
      me.number = chosen;
      me.killerPhase = "ARMING";
      me.isKiller = false;
      grantShieldTurns(me, freeShield);
      setPendingChoiceNumber(null);
      pushLog(`🛡️ ${me.name} fait ${fmtThrow(thr)} → numéro ${chosen} + bouclier ${shieldLabel(freeShield)}`);
      pushEvent({
        t: Date.now(),
        type: "SELECT_NUMBER_FREE",
        actorId: me.id,
        number: chosen,
        throw: thr,
        shieldTurns: freeShield,
      });
      setTimeout(() => {
        const nextIdx = nextPendingHumanAssignIndex(actingTurnIndex);
        setAssignIndex(nextIdx);
        setTurnIndex(nextIdx);
        setDartsLeft(1);
        setVisit([]);
        setTimeout(() => finishAssignIfReady(), 0);
      }, 0);
      return next;
    }
    if (selectBonusShieldOn && (thr.mult === 1 || thr.mult === 2)) {
      const freeShield = thr.mult === 2 ? 3 : 2;
      setPendingChoiceNumber({
        playerId: me.id,
        shieldTurns: freeShield,
        label: thr.mult === 2 ? "DBULL" : "BULL",
      });
      pushLog(`🛡️ ${me.name} fait ${fmtThrow(thr)} → choix libre du numéro + bouclier ${shieldLabel(freeShield)}`);
      pushEvent({
        t: Date.now(),
        type: "SELECT_NUMBER_FREE_PENDING",
        actorId: me.id,
        throw: thr,
        shieldTurns: freeShield,
      });
      return next;
    }

    me.uselessHits += 1;
    pushLog(`🎯 ${me.name} : ${fmtThrow(thr)}`);
    pushEvent({ t: Date.now(), type: "THROW", actorId: me.id, throw: thr });
    return next;
  }

  const activeBullFn = pickRotatingFunction([
    bullSplashOn ? "splash" : "",
    bullHealOn ? "heal" : "",
  ], bullRotateOn, bullRotateStep);
  const activeDBullFn = pickRotatingFunction([
    bullSplashOn ? "splash" : "",
    bullSplashOn ? "splash" : "",
    bullHealFullOn ? "healmax" : "",
    shieldOnDBull ? "shield" : "",
    disarmOnDBull ? "disarm" : "",
  ], dbullRotateOn, dbullRotateStep);

  const splashEnabled = (isDBull ? activeDBullFn === "splash" : activeBullFn === "splash");
  const healEnabled = activeBullFn === "heal" && !(isDBull && !!activeDBullFn);
  const healMaxEnabled = isDBull && activeDBullFn === "healmax";
  const shieldEnabled = isDBull && activeDBullFn === "shield";
  const disarmEnabled = isDBull && activeDBullFn === "disarm";

  // ✅ DBULL = bouclier : doit fonctionner même si le joueur n'est PAS KILLER
  let didSomething = false;

  if (shieldEnabled) {
    grantShieldTurns(me, shieldTurns);
    didSomething = true;
    pushLog(`🛡️ ${me.name} gagne un bouclier pendant ${shieldLabel(shieldTurns)}`);
    pushEvent({ t: Date.now(), type: "SHIELD_GAIN", actorId: me.id, throw: thr, shieldTurns });
  }

  if (disarmEnabled) {
    const disarmed = next.filter((p, idx) => idx !== actingTurnIndex && !p.eliminated && isActiveKiller(p));
    if (disarmed.length > 0) {
      for (const p of disarmed) {
        p.isKiller = false;
        p.killerPhase = "ARMING";
        p.disarmsReceived = Number(p.disarmsReceived || 0) + 1;
      }
      me.disarmsTriggered = Number(me.disarmsTriggered || 0) + disarmed.length;
      didSomething = true;
      pushLog(`💫 ${me.name} touche DBULL et désarme ${disarmed.length} killer${disarmed.length > 1 ? "s" : ""}`);
      pushEvent({ t: Date.now(), type: "DISARM", actorId: me.id, throw: thr, count: disarmed.length, targetIds: disarmed.map((p) => p.id) });
    }
  }

  const killerCanUseBullVariants = isActiveKiller(me);

  // Si pas killer actif et pas de bouclier DBULL -> comportement "inutile"
  if (!killerCanUseBullVariants && !didSomething) {
    me.uselessHits += 1;
    pushLog(`🎯 ${me.name} : ${fmtThrow(thr)}`);
    pushEvent({ t: Date.now(), type: "THROW", actorId: me.id, throw: thr });
    return next;
  }

  // 1) Splash dmg: enlève 1 à tous (BULL) / 2 à tous (DBULL)
  if (killerCanUseBullVariants && splashEnabled) {
    const dmg = isDBull ? 2 : 1;
    const victims = next.filter((p, idx) => idx !== actingTurnIndex && !p.eliminated);

    let totalLoss = 0;
    let anyElim = false;

    for (const v of victims) {
      if (playerHasShield(v) || v.resurrectShield) {
        pushLog(v.resurrectShield ? `🤍 ${v.name} est protégé après sa résurrection` : `🛡️ ${v.name} bloque les dégâts de zone`);
        continue;
      }
      const before = v.lives;
      v.lives = Math.max(0, v.lives - dmg);
      const loss = Math.max(0, before - v.lives);
      if (loss > 0) {
        totalLoss += loss;
        v.livesLost += loss;
        didSomething = true;

        if (v.lives <= 0) {
          v.eliminated = true;
          v.resurrected = false;
          v.resurrectShield = false;
          v.shieldTurnsLeft = 0;
          v.shieldJustGranted = false;
          v.shieldStrength = 0;
          v.eliminatedAt = Date.now();
          me.kills += 1;
          anyElim = true;
          if (!elimOrderRef.current.includes(v.id)) {
            elimOrderRef.current = [...(elimOrderRef.current || []), v.id];
          }
        }
      }
    }

    if (totalLoss > 0) {
      me.killerHits += 1;
      me.livesTaken += totalLoss;
      pendingSfxRef.current = { kind: "kill", mult: thr.mult };
      if (anyElim) pendingDeathAfterRef.current = true;
    }

    pushLog(
      didSomething
        ? `💥 ${me.name} fait ${fmtThrow(thr)} → dégâts de zone (-${dmg} à tous)`
        : `🎯 ${me.name} : ${fmtThrow(thr)}`
    );
    pushEvent({
      t: Date.now(),
      type: "BULL_SPLASH",
      actorId: me.id,
      dmg,
      throw: thr,
      totalLoss,
    });
  }

  // 2) Heal: récupère des vies sur 1/2 BULL
  if (killerCanUseBullVariants && healEnabled) {
    const heal = bullHealLives;
    const before = me.lives;
    me.lives = Math.max(0, me.lives + heal);
    const gained = Math.max(0, me.lives - before);
    if (gained > 0) didSomething = true;

    if (gained > 0) {
      me.livesHealed = (me.livesHealed ?? 0) + gained;
    }

    pushLog(`💚 ${me.name} fait ${fmtThrow(thr)} → +${gained} vie(s)`);
    pushEvent({ t: Date.now(), type: "BULL_HEAL", actorId: me.id, heal: gained, throw: thr });
  }

  if (killerCanUseBullVariants && healMaxEnabled) {
    const maxLives = clampInt((config as any)?.lives, 1, 9, 3);
    const before = me.lives;
    me.lives = Math.max(before, maxLives);
    const gained = Math.max(0, me.lives - before);
    if (gained > 0) didSomething = true;
    if (gained > 0) me.livesHealed = (me.livesHealed ?? 0) + gained;
    pushLog(`💚 ${me.name} fait ${fmtThrow(thr)} → soins max (+${gained})`);
    pushEvent({ t: Date.now(), type: "BULL_HEAL_MAX", actorId: me.id, heal: gained, throw: thr });
  }

  if (!didSomething) {
    me.uselessHits += 1;
  }

  return next;
}
  
      // SELECT NUMBER (assignation au lancer)
      if (assignActive && numberAssignMode === "throw" && me.killerPhase === "SELECT") {
        const n = normalizeNumberFromHit(thr.target);
  
        const alreadyTaken = next.some(
          (p, idx) => idx !== actingTurnIndex && !p.eliminated && p.number === n
        );
  
        if (alreadyTaken) {
          me.uselessHits += 1;
          pushLog(`⚠️ ${me.name} vise ${n} mais il est déjà pris → numéro NON attribué`);
          pushEvent({
            t: Date.now(),
            type: "SELECT_NUMBER_CONFLICT",
            actorId: me.id,
            number: n,
            throw: thr,
          });
  
          setTimeout(() => {
            const nextIdx = nextPendingHumanAssignIndex(actingTurnIndex);
            setAssignIndex(nextIdx);
            setTurnIndex(nextIdx);
            setDartsLeft(1);
            setVisit([]);
            setTimeout(() => finishAssignIfReady(), 0);
          }, 0);
  
          return next;
        }
  
        me.number = n;
        me.killerPhase = "ARMING";
        me.isKiller = false;

        const selectShieldTurns =
          selectBonusShieldOn
            ? thr.mult === 3
              ? 3
              : thr.mult === 2
              ? 2
              : 0
            : 0;
        if (selectShieldTurns > 0) {
          grantShieldTurns(me, selectShieldTurns);
        }
  
        pushLog(`🧩 ${me.name} choisit le numéro ${n}${
          selectShieldTurns > 0 ? ` + bouclier ${shieldLabel(selectShieldTurns)}` : ""
        }`);
        pushEvent({
          t: Date.now(),
          type: "SELECT_NUMBER",
          actorId: me.id,
          number: n,
          throw: thr,
          shieldTurns: selectShieldTurns,
        });
  
        setTimeout(() => {
          const nextIdx = nextPendingHumanAssignIndex(actingTurnIndex);
          setAssignIndex(nextIdx);
          setTurnIndex(nextIdx);
          setDartsLeft(1);
          setVisit([]);
          setTimeout(() => finishAssignIfReady(), 0);
        }, 0);
  
        return next;
      }

      if (applyProgressiveThrowToState(next, actingTurnIndex, thr, false)) {
        return next;
      }
  
      // AUTOKILL
      if (autoKillOn && me.number && thr.target === me.number) {
        me.hitsOnSelf += 1;
        me.autoKills = (me.autoKills ?? 0) + 1;
        me.autoHits = (me.autoHits ?? 0) + 1;
        me.livesLost += Math.max(0, me.lives);
        me.lives = 0;
        me.eliminated = true;
        me.resurrected = false;
        me.resurrectShield = false;
        me.shieldTurnsLeft = 0;
        me.shieldJustGranted = false;
        me.shieldStrength = 0;
        me.eliminatedAt = Date.now();
        me.killerPhase = "ARMING";
        me.isKiller = false;
  
        if (!elimOrderRef.current.includes(me.id)) {
          elimOrderRef.current = [...(elimOrderRef.current || []), me.id];
        }
  
        pushLog(`☠️ ${me.name} s'AUTO-KILL sur ${me.number} (${fmtThrow(thr)})`);
        pushEvent({
          t: Date.now(),
          type: "AUTOKILL",
          actorId: me.id,
          number: me.number,
          throw: thr,
        });

        // ✅ SFX + voice (après commit)
        pendingSfxRef.current = { kind: "auto_kill", mult: thr.mult };
        pendingDeathAfterRef.current = true;
        pendingSelfDeathTurnResetRef.current = true;
        pendingVoiceRef.current = { kind: "auto_kill", killer: me.name };
  
        return next;
      }
  
      if (tryResurrectOnHit({
        players: next,
        actorIndex: actingTurnIndex,
        actor: me,
        target: thr.target,
        resurrectionEnabled,
        resurrectionMode,
        resurrectionLives,
        resGlobalUsedRef,
        resByPidUsedRef,
        elimOrderRef,
        pushLog,
        pushEvent,
        pendingSfxRef,
      })) {
        return next;
      }

      if (!me.number) {
        me.uselessHits += 1;
        pushLog(`🎯 ${me.name} : ${fmtThrow(thr)}`);
        pushEvent({ t: Date.now(), type: "THROW", actorId: me.id, throw: thr });
        return next;
      }
  
      // ARMING => devient killer
      if (
        me.killerPhase !== "ACTIVE" &&
        thr.target === me.number &&
        canBecomeKiller(config.becomeRule, thr)
      ) {
        me.killerPhase = "ACTIVE";
        me.isKiller = true;
        me.hitsOnSelf += 1;
        if (!me.becameAtThrow) me.becameAtThrow = me.throwsToBecomeKiller;
  
        pushLog(`🟡 ${me.name} devient KILLER (${fmtThrow(thr)} sur ${thr.target})`);
        pushEvent({
          t: Date.now(),
          type: "BECOME_KILLER",
          actorId: me.id,
          number: me.number,
          throw: thr,
        });
  
        try {
          sfx.become?.();
        } catch {}
  
        return next;
      }

      // ACTIVE => attaque
if (isActiveKiller(me)) {
      // ✅ AUTO-PÉNALITÉ (KILLER qui touche SON numéro)
  if (me.number && thr.target === me.number && selfPenaltyOn) {
    me.hitsOnSelf = (me.hitsOnSelf ?? 0) + 1;
    me.selfPenaltyHits = (me.selfPenaltyHits ?? 0) + 1;
    me.autoHits = (me.autoHits ?? 0) + 1;

    const dmg = selfPenaltyMultOn ? dmgFrom(thr.mult, "multiplier") : 1;

    const beforeMe = me.lives;
    me.lives = Math.max(0, me.lives - dmg);
    const actualLossMe = Math.max(0, beforeMe - me.lives);

    if (actualLossMe > 0) {
      me.livesLost += actualLossMe;

      // ✅ IMPORTANT SFX: self-hit dédié
      pendingSfxRef.current = { kind: "self_hit", mult: thr.mult };
      pendingVoiceRef.current = { kind: "self_hit", killer: me.name };

    }

    pushLog(
      `⚠️ ${me.name} se pénalise (${fmtThrow(thr)} sur ${thr.target}, -${dmg}) → ${me.lives} vie(s)`
    );
    pushEvent({
      t: Date.now(),
      type: "SELF_PENALTY",
      actorId: me.id,
      number: me.number,
      dmg,
      throw: thr,
    });

    if (me.lives <= 0) {
      me.autoKills = (me.autoKills ?? 0) + 1;
      me.eliminated = true;
      me.resurrected = false;
      me.resurrectShield = false;
      me.shieldTurnsLeft = 0;
      me.shieldJustGranted = false;
      me.shieldStrength = 0;
      me.eliminatedAt = Date.now();
      me.killerPhase = "ARMING";
      me.isKiller = false;

      if (!elimOrderRef.current.includes(me.id)) {
        elimOrderRef.current = [...(elimOrderRef.current || []), me.id];
      }

      pushLog(`☠️ ${me.name} meurt par auto-pénalité`);
      // ✅ enchaîner death après le SFX de self-hit
      pendingSfxRef.current = pendingSfxRef.current || { kind: "self_hit", mult: thr.mult };
      pendingDeathAfterRef.current = true;
      pendingSelfDeathTurnResetRef.current = true;
    }

    return next;
  }

	// HIT VICTIME (numéro d'un adversaire vivant)
  const victimIdx = next.findIndex(
    (p, idx) => idx !== actingTurnIndex && !p.eliminated && playerNumberMatchesTarget(p, thr.target)
  );

  if (victimIdx >= 0) {
    const victim = next[victimIdx];

    me.offensiveThrows += 1;

    if (playerHasShield(victim) || victim.resurrectShield) {
      if (victim.resurrectShield) {
        pushLog(`🤍 ${victim.name} est protégé après sa résurrection`);
        pushEvent({
          t: Date.now(),
          type: "RESURRECT_SHIELD_BLOCK",
          actorId: me.id,
          targetId: victim.id,
          targetNumber: victim.number,
          throw: thr,
        });
        return next;
      }

      const beforeStrength = getShieldStrength(victim);
      if (thr.mult === 2) {
        victim.shieldTurnsLeft = 0;
        victim.shieldStrength = 0;
        victim.shieldJustGranted = false;
        victim.shieldBreaks = Number(victim.shieldBreaks || 0) + 1;
        pushLog(`💥 ${me.name} casse totalement le bouclier de ${victim.name} avec ${fmtThrow(thr)}`);
        pushEvent({
          t: Date.now(),
          type: "SHIELD_BREAK",
          actorId: me.id,
          targetId: victim.id,
          targetNumber: victim.number,
          throw: thr,
          beforeStrength,
          afterStrength: 0,
        });
        return next;
      }
      if (thr.mult === 3) {
        const afterStrength = beforeStrength > 0.5 ? 0.5 : 0;
        victim.shieldStrength = afterStrength;
        if (afterStrength <= 0) {
          victim.shieldTurnsLeft = 0;
          victim.shieldJustGranted = false;
          victim.shieldBreaks = Number(victim.shieldBreaks || 0) + 1;
          pushLog(`💥 ${me.name} annule le bouclier de ${victim.name} avec ${fmtThrow(thr)}`);
          pushEvent({
            t: Date.now(),
            type: "SHIELD_BREAK",
            actorId: me.id,
            targetId: victim.id,
            targetNumber: victim.number,
            throw: thr,
            beforeStrength,
            afterStrength: 0,
          });
        } else {
          victim.shieldHalfBreaks = Number(victim.shieldHalfBreaks || 0) + 1;
          pushLog(`⚡ ${me.name} affaiblit le bouclier de ${victim.name} à 50% avec ${fmtThrow(thr)}`);
          pushEvent({
            t: Date.now(),
            type: "SHIELD_WEAKEN",
            actorId: me.id,
            targetId: victim.id,
            targetNumber: victim.number,
            throw: thr,
            beforeStrength,
            afterStrength,
          });
        }
        return next;
      }

      pushLog(`🛡️ ${victim.name} bloque l'attaque de ${me.name}`);
      pushEvent({
        t: Date.now(),
        type: "SHIELD_BLOCK",
        actorId: me.id,
        targetId: victim.id,
        targetNumber: victim.number,
        throw: thr,
      });
      return next;
    }

    const dmg = dmgFrom(thr.mult, config.damageRule);
    const before = victim.lives;
    victim.lives = Math.max(0, victim.lives - dmg);

    const actualLoss = Math.max(0, before - victim.lives);
    if (actualLoss > 0) {
      me.killerHits += 1;
      me.livesTaken += actualLoss;
      victim.livesLost += actualLoss;

      // ✅ LIFE STEAL
      if (lifeStealOn) {
        me.lives = Math.max(0, (me.lives ?? 0) + actualLoss);
        me.livesStolen = (me.livesStolen ?? 0) + actualLoss;
      }

      pendingSfxRef.current = { kind: "kill", mult: thr.mult };
      pendingVoiceRef.current = { kind: "kill", killer: me.name, victim: victim.name };

    }

    pushEvent({
      t: Date.now(),
      type: "HIT_VICTIM",
      actorId: me.id,
      targetId: victim.id,
      targetNumber: victim.number,
      dmg,
      actualLoss,
      throw: thr,
    });

    if (victim.lives <= 0) {
      victim.eliminated = true;
      victim.resurrected = false;
      victim.resurrectShield = false;
      victim.shieldTurnsLeft = 0;
      victim.shieldJustGranted = false;
      victim.shieldStrength = 0;
      victim.eliminatedAt = Date.now();
      me.kills += 1;

      if (!elimOrderRef.current.includes(victim.id)) {
        elimOrderRef.current = [...(elimOrderRef.current || []), victim.id];
      }

      pushLog(
        `💀 ${me.name} élimine ${victim.name} (${fmtThrow(thr)} sur ${thr.target}, -${dmg})`
      );
      pushEvent({
        t: Date.now(),
        type: "KILL",
        actorId: me.id,
        targetId: victim.id,
        targetNumber: victim.number,
        throw: thr,
      });

      // ✅ enchaîner un "death" APRÈS le SFX de dégâts
      pendingSfxRef.current = pendingSfxRef.current || { kind: "kill", mult: thr.mult };
      pendingDeathAfterRef.current = true;
    } else {
      pushLog(
        `🔻 ${me.name} touche ${victim.name} (${fmtThrow(thr)} sur ${thr.target}, -${dmg}) → ${victim.lives} vie(s)`
      );
    }

    return next;
  }
}
  
      me.uselessHits += 1;
      pushLog(`🎯 ${me.name} : ${fmtThrow(thr)}`);
      pushEvent({ t: Date.now(), type: "THROW", actorId: me.id, throw: thr });
      return next;
    });
  
    // ✅ Si le lancer tue le joueur actif lui-même, on purge tout de suite la volée locale.
    // La sélection du prochain joueur est ensuite faite par l'effet de sécurité sur players.
    if (pendingSelfDeathTurnResetRef.current) {
      setVisit([]);
      setDartsLeft(0);
      setMultiplier(1);
    }

    // ✅ Jouer SFX + Voice APRÈS la maj d'état (robuste React 18)
    setTimeout(() => {
      const ps = pendingSfxRef.current;
      const pv = pendingVoiceRef.current;
      const thenDeath = pendingDeathAfterRef.current;

      // reset
      pendingSfxRef.current = null;
      pendingVoiceRef.current = null;
      pendingDeathAfterRef.current = false;
      pendingSelfDeathTurnResetRef.current = false;

      try {
        if (!ps) {
          sfx.hit?.();
        } else if (ps.kind === "hit") {
          sfx.hit?.();
        } else if (ps.kind === "kill") {
          sfx.kill?.(ps.mult);
        } else if (ps.kind === "self_hit") {
          sfx.selfHit?.(ps.mult);
        } else if (ps.kind === "auto_kill") {
          sfx.autoKill?.(ps.mult);
        } else if (ps.kind === "death") {
          sfx.death?.();
        } else if (ps.kind === "lastDead") {
          sfx.lastDead?.();
        } else if (ps.kind === "resurrect") {
          sfx.resurrect?.();
        }

        if (thenDeath) {
          setTimeout(() => {
            try {
              sfx.death?.();
            } catch {}
          }, 180);
        }
      } catch {}

      try {
        if (pv) {
          voice.speakLater(pv.kind, { killer: pv.killer, victim: pv.victim });
        }
      } catch {}
    }, 0);
  }
  

  // ✅ fin de partie (son lastDead + record)
  React.useEffect(() => {
    const ww = winner(players);
    if (ww && !finishedRef.current) {
      if (!lastDeadPlayedRef.current) {
        lastDeadPlayedRef.current = true;
        try {
          sfx.lastDead?.();
        } catch {}
      }

      finishedRef.current = true;
      setFinished(true);
      pushLog(`🏆 ${ww.name} gagne !`);

      let rec: any = null;
      try {
        rec = buildMatchRecord(players, ww.id, elimOrderRef.current || []);
      } catch {
        rec = null;
      }

      if (!rec) {
        const dartSetIdsByPlayer = (config as any)?.dartSetIdsByPlayer ?? null;
        const dartSetId = (() => {
          try {
            const map = dartSetIdsByPlayer || {};
            const vals = Object.values(map).filter(Boolean) as string[];
            const uniq = Array.from(new Set(vals));
            return uniq.length === 1 ? String(uniq[0]) : null;
          } catch {
            return null;
          }
        })();
        rec = {
          id: `${historyGameId}-${Date.now()}`,
          kind: historyGameId,
          mode: "killer",
          sport: "darts",
          status: "finished",
          createdAt: startedAt,
          updatedAt: Date.now(),
          winnerId: ww.id,
          players: players.map((p) => ({
            id: p.id,
            name: p.name,
            avatarDataUrl: p.avatarDataUrl ?? null,
          })),
          summary: { mode: "killer", gameId: historyGameId, variantId: progressiveMode ? "progressive" : "classic", progressiveTarget: progressiveMode ? progressiveTarget : undefined, ranking: [] },
          payload: { mode: "killer", sport: "darts", gameId: historyGameId, variantId: progressiveMode ? "progressive" : "classic", progressiveTarget: progressiveMode ? progressiveTarget : undefined, config, meta: { dartSetId, dartSetIdsByPlayer }, visitHistory: (eventsRef.current || []).slice(), visits: (eventsRef.current || []).slice(), events: (eventsRef.current || []).slice(), dartLog: (eventsRef.current || []).slice() },
        };
      }

      setEndRec(rec);
      setShowEnd(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players]);

  // BOT AUTOPLAY
React.useEffect(() => {
  if (!players.length) return;
  if (finishedRef.current || finished) return;
  if (winner(players)) return;

  const activeTurnIndex = assignActive ? effectiveAssignIndex : turnIndex;
  const me = players[activeTurnIndex];
  if (!me || me.eliminated) return;
  if (!me.isBot) return;

  if (dartsLeft <= 0) {
    if (botBusyRef.current) return;
    botBusyRef.current = true;
    botTimerRef.current = setTimeout(() => {
      botTimerRef.current = null;
      if (finishedRef.current || finished) {
        botBusyRef.current = false;
        return;
      }
      if (assignActive) {
        const nextIdx = (assignIndex + 1) % players.length;
        setAssignIndex(nextIdx);
        setTurnIndex(nextIdx);
        setDartsLeft(1);
        setVisit([]);
        setTimeout(() => finishAssignIfReady(), 0);
      } else {
        endTurn(players);
      }
      botBusyRef.current = false;
    }, 340);

    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
      botBusyRef.current = false;
    };
  }

  if (botBusyRef.current) return;
  botBusyRef.current = true;

  const delay = 320 + Math.floor(Math.random() * 420);
  botTimerRef.current = setTimeout(() => {
    botTimerRef.current = null;
    if (finishedRef.current || finished) {
      botBusyRef.current = false;
      return;
    }

    const nowMe = players[activeTurnIndex];
    if (!nowMe || nowMe.eliminated || !nowMe.isBot) {
      botBusyRef.current = false;
      return;
    }

    snapshot();
    setMultiplier(1);

    const thr = decideBotThrow(nowMe, players, config, assignActive);
    const thrSafe: ThrowInput = {
      target: clampInt(thr.target, 0, 25, 0),
      mult: clampInt(thr.mult, 1, 3, 1) as Mult,
    };

    setVisit((v) => [...v, thrSafe].slice(0, 3));
    setDartsLeft((d) => Math.max(0, d - 1));

    try {
      sfx.unlock?.();
    } catch {}

    // ✅ Reset pending events BOT (sera rempli dans setPlayers)
    pendingSfxRef.current = null;
    pendingVoiceRef.current = null;
    pendingDeathAfterRef.current = false;
    pendingSelfDeathTurnResetRef.current = false;

    setPlayers((prev) => {
      const next = prev.map((p) => ({
        ...p,
        hitsBySegment: { ...(p.hitsBySegment || {}) },
        hitsByNumber: { ...(p.hitsByNumber || {}) },
      }));

      const me2 = next[activeTurnIndex];
      if (!me2 || me2.eliminated) return prev;

      me2.totalThrows += 1;
      if (me2.killerPhase !== "ACTIVE" && !me2.becameAtThrow) me2.throwsToBecomeKiller += 1;
      if (me2.killerPhase === "ACTIVE") me2.killerThrows += 1;

      const seg = segmentKey(thrSafe);
      me2.hitsBySegment = incMap(me2.hitsBySegment, seg, 1);
      if (thrSafe.target !== 0)
        me2.hitsByNumber = incMap(me2.hitsByNumber, thrSafe.target, 1);

      if (thrSafe.target === 0) {
        me2.uselessHits += 1;

        if (missAutoHitOn) {
          me2.autoHits = (me2.autoHits ?? 0) + 1;
          const beforeMiss = me2.lives;
          me2.lives = Math.max(0, me2.lives - 1);
          const missLoss = Math.max(0, beforeMiss - me2.lives);
          if (missLoss > 0) me2.livesLost += missLoss;

          pushLog(`🎯 ${me2.name} : MISS → auto-hit (-1 vie)`);
          pushEvent({
            t: Date.now(),
            type: "MISS_AUTO_HIT",
            actorId: me2.id,
            throw: thrSafe,
            loss: missLoss,
            bot: true,
          });

          if (me2.lives <= 0) {
            me2.autoKills = (me2.autoKills ?? 0) + 1;
            me2.eliminated = true;
            me2.resurrected = false;
            me2.resurrectShield = false;
            me2.shieldTurnsLeft = 0;
            me2.shieldJustGranted = false;
            me2.shieldStrength = 0;
            me2.eliminatedAt = Date.now();
            me2.killerPhase = "ARMING";
            me2.isKiller = false;
            if (!elimOrderRef.current.includes(me2.id)) {
              elimOrderRef.current = [...(elimOrderRef.current || []), me2.id];
            }
            pendingDeathAfterRef.current = true;
            pendingSelfDeathTurnResetRef.current = true;
          }

          return next;
        }

        pushLog(`🎯 ${me2.name} : MISS`);
        pushEvent({
          t: Date.now(),
          type: "THROW",
          actorId: me2.id,
          throw: thrSafe,
          bot: true,
        });
        return next;
      }

      // BULL / DBULL (25) — variantes possibles si KILLER ACTIF
      if (thrSafe.target === 25) {
        const isDBull = thrSafe.mult === 2;

        if (assignActive && numberAssignMode === "throw" && me2.killerPhase === "SELECT") {
          if (selectBonusShieldOn && (thrSafe.mult === 1 || thrSafe.mult === 2)) {
            const freeChoiceNumber = firstFreeNumber(next, activeTurnIndex);
            const freeShield = thrSafe.mult === 2 ? 3 : 2;
            me2.number = freeChoiceNumber;
            me2.killerPhase = "ARMING";
            me2.isKiller = false;
            grantShieldTurns(me2, freeShield);

            pushLog(`🛡️ ${me2.name} fait ${fmtThrow(thrSafe)} → numéro ${freeChoiceNumber} + bouclier ${shieldLabel(freeShield)}`);
            pushEvent({
              t: Date.now(),
              type: "SELECT_NUMBER_FREE",
              actorId: me2.id,
              number: freeChoiceNumber,
              throw: thrSafe,
              shieldTurns: freeShield,
              bot: true,
            });

            setTimeout(() => {
              const nextIdx = (assignIndex + 1) % players.length;
              setAssignIndex(nextIdx);
              setTurnIndex(nextIdx);
              setDartsLeft(1);
              setVisit([]);
              setTimeout(() => finishAssignIfReady(), 0);
            }, 0);

            return next;
          }

          me2.uselessHits += 1;
          pushLog(`🎯 ${me2.name} : ${fmtThrow(thrSafe)}`);
          pushEvent({
            t: Date.now(),
            type: "THROW",
            actorId: me2.id,
            throw: thrSafe,
            bot: true,
          });
          return next;
        }

        const activeBullFn = pickRotatingFunction([
          bullSplashOn ? "splash" : "",
          bullHealOn ? "heal" : "",
        ], bullRotateOn, bullRotateStep);
        const activeDBullFn = pickRotatingFunction([
          bullSplashOn ? "splash" : "",
          bullSplashOn ? "splash" : "",
          bullHealFullOn ? "healmax" : "",
          shieldOnDBull ? "shield" : "",
          disarmOnDBull ? "disarm" : "",
        ], dbullRotateOn, dbullRotateStep);
        const splashEnabled = (isDBull ? activeDBullFn === "splash" : activeBullFn === "splash");
        const healEnabled = activeBullFn === "heal" && !(isDBull && !!activeDBullFn);
        const healMaxEnabled = isDBull && activeDBullFn === "healmax";
        const shieldEnabled = isDBull && activeDBullFn === "shield";
        const disarmEnabled = isDBull && activeDBullFn === "disarm";

        // ✅ DBULL = bouclier BOT : doit fonctionner même sans statut KILLER
        let didSomething = false;

        if (shieldEnabled) {
          grantShieldTurns(me2, shieldTurns);
          didSomething = true;
          pushLog(`🛡️ ${me2.name} gagne un bouclier pendant ${shieldLabel(shieldTurns)}`);
          pushEvent({
            t: Date.now(),
            type: "SHIELD_GAIN",
            actorId: me2.id,
            throw: thrSafe,
            shieldTurns,
            bot: true,
          });
        }

        if (disarmEnabled) {
          const disarmed = next.filter((p, idx) => idx !== activeTurnIndex && !p.eliminated && isActiveKiller(p));
          if (disarmed.length > 0) {
            for (const p of disarmed) {
              p.isKiller = false;
              p.killerPhase = "ARMING";
              p.disarmsReceived = Number(p.disarmsReceived || 0) + 1;
            }
            me2.disarmsTriggered = Number(me2.disarmsTriggered || 0) + disarmed.length;
            didSomething = true;
            pushLog(`💫 ${me2.name} touche DBULL et désarme ${disarmed.length} killer${disarmed.length > 1 ? "s" : ""}`);
            pushEvent({
              t: Date.now(),
              type: "DISARM",
              actorId: me2.id,
              throw: thrSafe,
              count: disarmed.length,
              targetIds: disarmed.map((p) => p.id),
              bot: true,
            });
          }
        }

        const killerCanUseBullVariants2 = isActiveKiller(me2);

        // Si pas killer actif et pas de bouclier DBULL -> inutile
        if (!killerCanUseBullVariants2 && !didSomething) {
          me2.uselessHits += 1;
          pushLog(`🎯 ${me2.name} : ${fmtThrow(thrSafe)}`);
          pushEvent({
            t: Date.now(),
            type: "THROW",
            actorId: me2.id,
            throw: thrSafe,
            bot: true,
          });
          return next;
        }

        // 1) Splash dmg: -1 à tous (BULL) / -2 à tous (DBULL)
        if (killerCanUseBullVariants2 && splashEnabled) {
          const dmg = isDBull ? 2 : 1;
          const victims = next.filter((p, idx) => idx !== activeTurnIndex && !p.eliminated);

          let totalLoss = 0;
          let anyElim = false;

          for (const v of victims) {
            if (playerHasShield(v) || v.resurrectShield) {
              pushLog(v.resurrectShield ? `🤍 ${v.name} est protégé après sa résurrection` : `🛡️ ${v.name} bloque les dégâts de zone`);
              continue;
            }
            const before = v.lives;
            v.lives = Math.max(0, v.lives - dmg);
            const loss = Math.max(0, before - v.lives);
            if (loss > 0) {
              totalLoss += loss;
              v.livesLost += loss;
              didSomething = true;

              if (v.lives <= 0) {
                v.eliminated = true;
                v.resurrected = false;
                v.resurrectShield = false;
                v.shieldTurnsLeft = 0;
                v.shieldJustGranted = false;
                v.shieldStrength = 0;
                v.eliminatedAt = Date.now();
                me2.kills += 1;
                anyElim = true;
                if (!elimOrderRef.current.includes(v.id)) {
                  elimOrderRef.current = [...(elimOrderRef.current || []), v.id];
                }
              }
            }
          }

          if (totalLoss > 0) {
            me2.killerHits += 1;
            me2.livesTaken += totalLoss;
            pendingSfxRef.current = { kind: "kill", mult: thrSafe.mult };
            if (anyElim) pendingDeathAfterRef.current = true;
          }

          pushLog(
            didSomething
              ? `💥 ${me2.name} fait ${fmtThrow(thrSafe)} → dégâts de zone (-${dmg} à tous)`
              : `🎯 ${me2.name} : ${fmtThrow(thrSafe)}`
          );

          pushEvent({
            t: Date.now(),
            type: "BULL_SPLASH",
            actorId: me2.id,
            dmg,
            totalLoss,
            throw: thrSafe,
            bot: true,
          });
        }

        // 2) Heal: 1/2 BULL
        if (killerCanUseBullVariants2 && healEnabled) {
          const heal = bullHealLives;
          const before = me2.lives;
          me2.lives = Math.max(0, me2.lives + heal);
          const gained = Math.max(0, me2.lives - before);
          if (gained > 0) didSomething = true;

          if (gained > 0) {
            me2.livesHealed = (me2.livesHealed ?? 0) + gained;
          }

          pushLog(`💚 ${me2.name} fait ${fmtThrow(thrSafe)} → +${gained} vie(s)`);
          pushEvent({
            t: Date.now(),
            type: "BULL_HEAL",
            actorId: me2.id,
            heal: gained,
            throw: thrSafe,
            bot: true,
          });
        }

        if (killerCanUseBullVariants2 && healMaxEnabled) {
          const maxLives = clampInt((config as any)?.lives, 1, 9, 3);
          const before = me2.lives;
          me2.lives = Math.max(before, maxLives);
          const gained = Math.max(0, me2.lives - before);
          if (gained > 0) didSomething = true;
          if (gained > 0) me2.livesHealed = (me2.livesHealed ?? 0) + gained;
          pushLog(`💚 ${me2.name} fait ${fmtThrow(thrSafe)} → soins max (+${gained})`);
          pushEvent({
            t: Date.now(),
            type: "BULL_HEAL_MAX",
            actorId: me2.id,
            heal: gained,
            throw: thrSafe,
            bot: true,
          });
        }

        if (!didSomething) me2.uselessHits += 1;
        return next;
      }

      if (
        assignActive &&
        numberAssignMode === "throw" &&
        me2.killerPhase === "SELECT"
      ) {
        const n = normalizeNumberFromHit(thrSafe.target);

        const alreadyTaken = next.some(
          (p, idx) => idx !== activeTurnIndex && !p.eliminated && p.number === n
        );

        if (alreadyTaken) {
          me2.uselessHits += 1;
          pushLog(`⚠️ ${me2.name} vise ${n} déjà pris → numéro NON attribué`);
          pushEvent({
            t: Date.now(),
            type: "SELECT_NUMBER_CONFLICT",
            actorId: me2.id,
            number: n,
            throw: thrSafe,
            bot: true,
          });

          setTimeout(() => {
            const nextIdx = (assignIndex + 1) % players.length;
            setAssignIndex(nextIdx);
            setTurnIndex(nextIdx);
            setDartsLeft(1);
            setVisit([]);
            setTimeout(() => finishAssignIfReady(), 0);
          }, 0);

          return next;
        }

        me2.number = n;
        me2.killerPhase = "ARMING";
        me2.isKiller = false;

        const selectShieldTurns =
          selectBonusShieldOn
            ? thrSafe.mult === 3
              ? 3
              : thrSafe.mult === 2
              ? 2
              : 0
            : 0;
        if (selectShieldTurns > 0) {
          grantShieldTurns(me2, selectShieldTurns);
        }

        pushLog(
          `🧩 ${me2.name} choisit le numéro ${n}${
            selectShieldTurns > 0 ? ` + bouclier ${shieldLabel(selectShieldTurns)}` : ""
          }`
        );
        pushEvent({
          t: Date.now(),
          type: "SELECT_NUMBER",
          actorId: me2.id,
          number: n,
          throw: thrSafe,
          shieldTurns: selectShieldTurns,
          bot: true,
        });

        setTimeout(() => {
          const nextIdx = (assignIndex + 1) % players.length;
          setAssignIndex(nextIdx);
          setTurnIndex(nextIdx);
          setDartsLeft(1);
          setVisit([]);
          setTimeout(() => finishAssignIfReady(), 0);
        }, 0);

        return next;
      }

      if (applyProgressiveThrowToState(next, activeTurnIndex, thrSafe, true)) {
        return next;
      }

      if (tryResurrectOnHit({
        players: next,
        actorIndex: activeTurnIndex,
        actor: me2,
        target: thrSafe.target,
        resurrectionEnabled,
        resurrectionMode,
        resurrectionLives,
        resGlobalUsedRef,
        resByPidUsedRef,
        elimOrderRef,
        pushLog,
        pushEvent,
        pendingSfxRef,
      })) {
        return next;
      }

      if (autoKillOn && me2.number && thrSafe.target === me2.number) {
        me2.hitsOnSelf += 1;
        me2.autoKills = (me2.autoKills ?? 0) + 1;
        me2.autoHits = (me2.autoHits ?? 0) + 1;
        me2.livesLost += Math.max(0, me2.lives);
        me2.lives = 0;
        me2.eliminated = true;
        me2.resurrected = false;
        me2.resurrectShield = false;
        me2.shieldTurnsLeft = 0;
        me2.shieldJustGranted = false;
        me2.shieldStrength = 0;
        me2.eliminatedAt = Date.now();
        me2.killerPhase = "ARMING";
        me2.isKiller = false;

        if (!elimOrderRef.current.includes(me2.id)) {
          elimOrderRef.current = [...(elimOrderRef.current || []), me2.id];
        }

        pushLog(
          `☠️ ${me2.name} s'AUTO-KILL sur ${me2.number} (${fmtThrow(thrSafe)})`
        );
        pushEvent({
          t: Date.now(),
          type: "AUTOKILL",
          actorId: me2.id,
          number: me2.number,
          throw: thrSafe,
          bot: true,
        });

        pendingSfxRef.current = { kind: "auto_kill", mult: thrSafe.mult };
        pendingDeathAfterRef.current = true;
        pendingSelfDeathTurnResetRef.current = true;
        pendingVoiceRef.current = { kind: "auto_kill", killer: me2.name };

        return next;
      }

      if (
        me2.killerPhase !== "ACTIVE" &&
        me2.number &&
        thrSafe.target === me2.number &&
        canBecomeKiller(config.becomeRule, thrSafe)
      ) {
        me2.killerPhase = "ACTIVE";
        me2.isKiller = true;
        me2.hitsOnSelf += 1;
        if (!me2.becameAtThrow) me2.becameAtThrow = me2.throwsToBecomeKiller;

        pushLog(
          `🟡 ${me2.name} devient KILLER (${fmtThrow(thrSafe)} sur ${thrSafe.target})`
        );
        pushEvent({
          t: Date.now(),
          type: "BECOME_KILLER",
          actorId: me2.id,
          number: me2.number,
          throw: thrSafe,
          bot: true,
        });
        return next;
      }


      if (isActiveKiller(me2)) {
        // ✅ AUTO-PÉNALITÉ (BOT)
        if (me2.number && thrSafe.target === me2.number && selfPenaltyOn) {
          me2.hitsOnSelf = (me2.hitsOnSelf ?? 0) + 1;
          me2.selfPenaltyHits = (me2.selfPenaltyHits ?? 0) + 1;
          me2.autoHits = (me2.autoHits ?? 0) + 1;
      
          const dmg = selfPenaltyMultOn ? dmgFrom(thrSafe.mult, "multiplier") : 1;
      
          const beforeMe = me2.lives;
          me2.lives = Math.max(0, me2.lives - dmg);
          const actualLossMe = Math.max(0, beforeMe - me2.lives);
      
          if (actualLossMe > 0) {
            me2.livesLost += actualLossMe;
            pendingSfxRef.current = { kind: "self_hit", mult: thrSafe.mult };
            pendingVoiceRef.current = { kind: "self_hit", killer: me2.name };
          }
      
          pushLog(
            `⚠️ ${me2.name} se pénalise (${fmtThrow(thrSafe)} sur ${thrSafe.target}, -${dmg}) → ${me2.lives} vie(s)`
          );
          pushEvent({
            t: Date.now(),
            type: "SELF_PENALTY",
            actorId: me2.id,
            number: me2.number,
            dmg,
            throw: thrSafe,
            bot: true,
          });
      
          if (me2.lives <= 0) {
            me2.eliminated = true;
            me2.resurrected = false;
            me2.resurrectShield = false;
            me2.shieldTurnsLeft = 0;
            me2.shieldJustGranted = false;
            me2.shieldStrength = 0;
            me2.eliminatedAt = Date.now();
            me2.killerPhase = "ARMING";
            me2.isKiller = false;
      
            if (!elimOrderRef.current.includes(me2.id)) {
              elimOrderRef.current = [...(elimOrderRef.current || []), me2.id];
            }
      
            pushLog(`☠️ ${me2.name} meurt par auto-pénalité`);
            pendingSfxRef.current = pendingSfxRef.current || { kind: "self_hit", mult: thrSafe.mult };
            pendingDeathAfterRef.current = true;
          }
      
          return next;
        }
      
        // ✅ HIT VICTIME (BOT)
        const victimIdx = next.findIndex(
          (p, idx) => idx !== activeTurnIndex && !p.eliminated && playerNumberMatchesTarget(p, thrSafe.target)
        );
      
        if (victimIdx >= 0) {
          const victim = next[victimIdx];
      
          me2.offensiveThrows += 1;

          // Même règle que pour un joueur humain : un BOT ne traverse jamais un
          // bouclier ni la protection blanche de résurrection.
          if (playerHasShield(victim) || victim.resurrectShield) {
            if (victim.resurrectShield) {
              pushLog(`🤍 ${victim.name} est protégé après sa résurrection`);
              pushEvent({
                t: Date.now(),
                type: "RESURRECT_SHIELD_BLOCK",
                actorId: me2.id,
                targetId: victim.id,
                targetNumber: victim.number,
                throw: thrSafe,
                bot: true,
              });
              return next;
            }

            const beforeStrength = getShieldStrength(victim);
            if (thrSafe.mult === 2) {
              victim.shieldTurnsLeft = 0;
              victim.shieldStrength = 0;
              victim.shieldJustGranted = false;
              victim.shieldBreaks = Number(victim.shieldBreaks || 0) + 1;
              pushLog(`💥 ${me2.name} casse totalement le bouclier de ${victim.name} avec ${fmtThrow(thrSafe)}`);
              pushEvent({
                t: Date.now(),
                type: "SHIELD_BREAK",
                actorId: me2.id,
                targetId: victim.id,
                targetNumber: victim.number,
                throw: thrSafe,
                beforeStrength,
                afterStrength: 0,
                bot: true,
              });
              return next;
            }

            if (thrSafe.mult === 3) {
              const afterStrength = beforeStrength > 0.5 ? 0.5 : 0;
              victim.shieldStrength = afterStrength;
              if (afterStrength <= 0) {
                victim.shieldTurnsLeft = 0;
                victim.shieldJustGranted = false;
                victim.shieldBreaks = Number(victim.shieldBreaks || 0) + 1;
                pushLog(`💥 ${me2.name} annule le bouclier de ${victim.name} avec ${fmtThrow(thrSafe)}`);
                pushEvent({
                  t: Date.now(),
                  type: "SHIELD_BREAK",
                  actorId: me2.id,
                  targetId: victim.id,
                  targetNumber: victim.number,
                  throw: thrSafe,
                  beforeStrength,
                  afterStrength: 0,
                  bot: true,
                });
              } else {
                victim.shieldHalfBreaks = Number(victim.shieldHalfBreaks || 0) + 1;
                pushLog(`⚡ ${me2.name} affaiblit le bouclier de ${victim.name} à 50% avec ${fmtThrow(thrSafe)}`);
                pushEvent({
                  t: Date.now(),
                  type: "SHIELD_WEAKEN",
                  actorId: me2.id,
                  targetId: victim.id,
                  targetNumber: victim.number,
                  throw: thrSafe,
                  beforeStrength,
                  afterStrength,
                  bot: true,
                });
              }
              return next;
            }

            pushLog(`🛡️ ${victim.name} bloque l'attaque de ${me2.name}`);
            pushEvent({
              t: Date.now(),
              type: "SHIELD_BLOCK",
              actorId: me2.id,
              targetId: victim.id,
              targetNumber: victim.number,
              throw: thrSafe,
              bot: true,
            });
            return next;
          }
      
          const dmg = dmgFrom(thrSafe.mult, config.damageRule);
          const before = victim.lives;
          victim.lives = Math.max(0, victim.lives - dmg);
      
          const actualLoss = Math.max(0, before - victim.lives);
          if (actualLoss > 0) {
            me2.killerHits += 1;
            me2.livesTaken += actualLoss;
            victim.livesLost += actualLoss;
      
            // ✅ LIFE STEAL
            if (lifeStealOn) {
              me2.lives = Math.max(0, (me2.lives ?? 0) + actualLoss);
              me2.livesStolen = (me2.livesStolen ?? 0) + actualLoss;
            }
      
            pendingSfxRef.current = { kind: "kill", mult: thrSafe.mult };
            pendingVoiceRef.current = { kind: "kill", killer: me2.name, victim: victim.name };
          }
      
          pushEvent({
            t: Date.now(),
            type: "HIT_VICTIM",
            actorId: me2.id,
            targetId: victim.id,
            targetNumber: victim.number,
            dmg,
            actualLoss,
            throw: thrSafe,
            bot: true,
          });
      
          if (victim.lives <= 0) {
            victim.eliminated = true;
            victim.resurrected = false;
            victim.resurrectShield = false;
            victim.shieldTurnsLeft = 0;
            victim.shieldJustGranted = false;
            victim.shieldStrength = 0;
            victim.eliminatedAt = Date.now();
            me2.kills += 1;
      
            if (!elimOrderRef.current.includes(victim.id)) {
              elimOrderRef.current = [...(elimOrderRef.current || []), victim.id];
            }
      
            pushLog(
              `💀 ${me2.name} élimine ${victim.name} (${fmtThrow(thrSafe)} sur ${thrSafe.target}, -${dmg})`
            );
            pushEvent({
              t: Date.now(),
              type: "KILL",
              actorId: me2.id,
              targetId: victim.id,
              targetNumber: victim.number,
              throw: thrSafe,
              bot: true,
            });
      
            // ✅ enchaîner death après le SFX de dégâts
            pendingSfxRef.current = pendingSfxRef.current || { kind: "kill", mult: thrSafe.mult };
            pendingDeathAfterRef.current = true;
          } else {
            pushLog(
              `🔻 ${me2.name} touche ${victim.name} (${fmtThrow(thrSafe)} sur ${thrSafe.target}, -${dmg}) → ${victim.lives} vie(s)`
            );
          }
      
          return next;
        }
      }

      me2.uselessHits += 1;
      pushLog(`🎯 ${me2.name} : ${fmtThrow(thrSafe)}`);
      pushEvent({
        t: Date.now(),
        type: "THROW",
        actorId: me2.id,
        throw: thrSafe,
        bot: true,
      });
      return next;
    });

    if (pendingSelfDeathTurnResetRef.current) {
      setVisit([]);
      setDartsLeft(0);
      setMultiplier(1);
    }

    // ✅ Jouer SFX + Voice BOT APRÈS la maj d'état (robuste React 18)
    setTimeout(() => {
      const ps = pendingSfxRef.current;
      const pv = pendingVoiceRef.current;
      const thenDeath = pendingDeathAfterRef.current;

      // reset
      pendingSfxRef.current = null;
      pendingVoiceRef.current = null;
      pendingDeathAfterRef.current = false;
      pendingSelfDeathTurnResetRef.current = false;

      try {
        if (!ps) {
          sfx.hit?.();
        } else if (ps.kind === "hit") {
          sfx.hit?.();
        } else if (ps.kind === "kill") {
          sfx.kill?.(ps.mult);
        } else if (ps.kind === "self_hit") {
          sfx.selfHit?.(ps.mult);
        } else if (ps.kind === "auto_kill") {
          sfx.autoKill?.(ps.mult);
        } else if (ps.kind === "death") {
          sfx.death?.();
        } else if (ps.kind === "lastDead") {
          sfx.lastDead?.();
        } else if (ps.kind === "resurrect") {
          sfx.resurrect?.();
        }

        if (thenDeath) {
          setTimeout(() => {
            try {
              sfx.death?.();
            } catch {}
          }, 180);
        }
      } catch {}

      try {
        if (pv) {
          voice.speakLater(pv.kind, { killer: pv.killer, victim: pv.victim });
        }
      } catch {}
    }, 0);

    botBusyRef.current = false;
  }, delay);

  return () => {
    if (botTimerRef.current) clearTimeout(botTimerRef.current);
    botTimerRef.current = null;
    botBusyRef.current = false;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [turnIndex, dartsLeft, finished, players, assignActive, assignIndex]);

  // keep turnIndex safe
  React.useEffect(() => {
    if (!players.length) return;
    const me = players[turnIndex];
    if (!me || me.eliminated) {
      const nextIdx = nextAliveIndex(players, turnIndex);
      setVisit([]);
      setMultiplier(1);
      setDartsLeft(players[nextIdx]?.killerPhase === "SELECT" ? 1 : 3);
      setTurnIndex(nextIdx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players]);

  // boot assign : toujours pointer vers le prochain HUMAIN en attente.
  React.useEffect(() => {
    if (!assignActive) return;
    if (assignIndex !== effectiveAssignIndex) setAssignIndex(effectiveAssignIndex);
    setTurnIndex(effectiveAssignIndex);
    setDartsLeft(1);
    setVisit([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignActive, effectiveAssignIndex]);

  // Si les bots ont été attribués automatiquement et qu'aucun humain ne reste à
  // traiter (partie 100% bots ou fin de la dernière saisie), finaliser proprement.
  React.useEffect(() => {
    if (!inNumberAssignRound || assignDone) return;
    if (pendingHumanAssignIndices.length > 0) return;
    const allHaveNumber = players.every(
      (p) => p.eliminated || (Number(p.number || 0) >= 1 && Number(p.number || 0) <= 20)
    );
    if (!allHaveNumber) return;
    finishAssignIfReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, assignDone, inNumberAssignRound, pendingHumanAssignIndices.length]);

  // ✅ FULLSCREEN PLAY: cache tabbar (sans toucher au scroll global)
// - On NE modifie PAS overflow html/body (plus stable desktop/StackBlitz)
// - On force un "top" au montage pour éviter l'arrivée à mi-page si on venait d'une page scrollée
React.useEffect(() => {
  if (typeof document === "undefined") return;

  try {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    // double-safety (certains navigateurs gardent des valeurs séparées)
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  } catch {}

  document.body.classList.add("dc-fullscreen-play");

  const st = document.createElement("style");
  st.setAttribute("data-dc-killer-fullscreen", "1");
  st.textContent = `
    body.dc-fullscreen-play .dc-tabbar,
    body.dc-fullscreen-play .tabbar,
    body.dc-fullscreen-play .bottom-tabbar,
    body.dc-fullscreen-play .bottom-nav,
    body.dc-fullscreen-play nav[role="navigation"],
    body.dc-fullscreen-play [data-app-tabbar],
    body.dc-fullscreen-play [data-tabbar]{
      display:none !important;
      visibility:hidden !important;
      height:0 !important;
    }

    /* ✅ Force hide ScoreInputHub tabs (KEYPAD / CIBLE / PRESETS / VOICE) */
    body.dc-fullscreen-play [role="tablist"],
    body.dc-fullscreen-play [role="tab"] {
      display:none !important;
      visibility:hidden !important;
      height:0 !important;
    }

    /* ✅ KILLER: on force la disparition du total volée (toutes variantes possibles) */
    .dc-killer-keypad .keypad-total,
    .dc-killer-keypad .Keypad-total,
    .dc-killer-keypad [data-keypad-total],
    .dc-killer-keypad [data-total],
    .dc-killer-keypad .total,
    .dc-killer-keypad .visit-total,
    .dc-killer-keypad .score,
    .dc-killer-keypad .sum,
    .dc-killer-keypad .result,
    .dc-killer-keypad .center,
    .dc-killer-keypad .middle{
      display:none !important;
      visibility:hidden !important;
      opacity:0 !important;
    }
  
/* ✅ KILLER: masquer les onglets / tabs du ScoreInputHub (S/D/T etc) */
.dc-killer-keypad .tabs,
.dc-killer-keypad .Tabs,
.dc-killer-keypad .tab,
.dc-killer-keypad .Tab,
.dc-killer-keypad .mult-tabs,
.dc-killer-keypad .multTabs,
.dc-killer-keypad .multiplier-tabs,
.dc-killer-keypad .multiplierTabs,
.dc-killer-keypad [data-tabs],
.dc-killer-keypad [data-multipliers],
.dc-killer-keypad [data-multiplier-tabs],
.dc-killer-keypad [data-mult-tabs],
.dc-killer-keypad [role="tablist"],
.dc-killer-keypad [role="tab"]{

  display:none !important;
  visibility:hidden !important;
  height:0 !important;
}
`;
  document.head.appendChild(st);

  return () => {
    document.body.classList.remove("dc-fullscreen-play");
    try {
      st.remove();
    } catch {}
  };
}, []);


if (!config || !config.players || config.players.length < 2) {
  return (
    <div style={{ padding: 16, color: "#fff" }}>
      <button onClick={() => { saveInProgress(); go("killer_config", { launchMode: (config as any)?.quickParty ? "quick" : "arcade", variantId: (config as any)?.variantId, gameId: (config as any)?.gameId }); }}>← Retour</button>
      <p>Configuration KILLER invalide.</p>
    </div>
  );
}

// ✅ HARDENING first-throw flow:
// On conserve le mode d'assignation minimal, mais SANS return anticipé
// avant les hooks suivants. Sinon React voit un ordre de hooks différent
// entre assignation et jeu normal, ce qui déclenche l'erreur minifiée #310.
const assignOnlyMode = assignActive;

const currentThrow = toKeypadThrow(visit);
const canValidateTurn =
  !inputDisabledBase && !isBotTurn && (visit.length > 0 || dartsLeft === 0);

function handleValidate() {
  if (inputDisabledBase) return;
  if (isBotTurn) return;
  if (!canValidateTurn) return;
  endTurn(players);
}

const RULES = rulesText(config);

function saveAndGoSummary(rec: any) {
  try {
    if (rec) onFinish(rec);
  } catch {}

  const matchId = rec?.id || rec?.matchId || rec?.payload?.matchId || null;
  if (matchId) go("killer_summary", { matchId, recordId: matchId, record: rec });
  else go("statsHub", { tab: "history", mode: "killer" });
}

const endPlayersOrdered = React.useMemo(() => {
  if (!showEnd) return players;
  return getOrderedFinalPlayers(players, elimOrderRef.current || []);
}, [showEnd, players]);

const theme = gold;

  const { isLandscapeTablet } = useViewport({ tabletMinWidth: 900 });

  const tickerHeight = isLandscapeTablet ? 74 : 104;

// ✅ BLIND KILLER: on masque les numéros pour tous les joueurs pendant la partie.
// (On révèle à la fin uniquement.)
const blindMask = !!blindKillerOn && !showEnd && !finished && !w;

const isCurrentKillerActive =
  !!current && current.killerPhase === "ACTIVE" && !current.eliminated;

if (assignOnlyMode) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        height: "100dvh",
        overflow: "hidden",
        background: pageBg,
        color: "#fff",
      }}
    >
      <AssignOverlay
        open={true}
        player={assignPlayer}
        index={assignHumanOrdinal}
        total={Math.max(1, assignHumanTotal)}
        takenNumbers={takenNumbers}
        selectBonusShieldOn={selectBonusShieldOn}
        pendingChoiceNumber={pendingChoiceNumber}
        progressiveMode={progressiveMode}
        onUndo={undo}
        canUndo={undoRef.current.length > 0}
        assignmentPlayers={assignmentOverlayPlayers}
        onPickThrow={(thr) => {
          applyThrow(thr);
        }}
        onPickFreeNumber={(n) => {
          applyThrow({ target: n, mult: 1 });
        }}
        onPickBullNumber={(n, isDBull) => {
          applyThrow({ target: 25, mult: isDBull ? 2 : 1 }, n);
        }}
      />
    </div>
  );
}

return (
  <div
    className="killer-play-screen msc-gameplay-layout"
    style={{
      position: "fixed",
      inset: 0,
      height: "100dvh",
      overflow: "hidden",
      background: pageBg,
      color: "#fff",
      display: "flex",
      flexDirection: "column",
      padding: isLandscapeTablet ? 6 : 10,
      gap: isLandscapeTablet ? 6 : 10,
      overscrollBehavior: "none",
    }}
  >
    {/* ✅ SCRIM BLOQUANT (fond/menu/list/keypad inactifs) */}
    {assignActive && (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 8500,
          background: "rgba(0,0,0,.72)",
          backdropFilter: "blur(3px) grayscale(1)",
          WebkitBackdropFilter: "blur(3px) grayscale(1)",
          pointerEvents: "auto",
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      />
    )}

    <AssignOverlay
      open={assignActive}
      player={assignPlayer}
      index={assignHumanOrdinal}
      total={Math.max(1, assignHumanTotal)}
      takenNumbers={takenNumbers}
      selectBonusShieldOn={selectBonusShieldOn}
      pendingChoiceNumber={pendingChoiceNumber}
      progressiveMode={progressiveMode}
      onUndo={undo}
      canUndo={undoRef.current.length > 0}
      assignmentPlayers={assignmentOverlayPlayers}
      onPickThrow={(thr) => {
        applyThrow(thr);
      }}
      onPickFreeNumber={(n) => {
        applyThrow({ target: n, mult: 1 });
      }}
      onPickBullNumber={(n, isDBull) => {
        applyThrow({ target: 25, mult: isDBull ? 2 : 1 }, n);
      }}
    />

    {/* ✅ LOG POPIN */}
    {showLog && (
      <div
        role="dialog"
        aria-modal="true"
        onClick={() => setShowLog(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,.55)",
          zIndex: 9999,
          padding: 14,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: 520,
            ...card,
            padding: 14,
            marginTop: 70,
            border: "1px solid rgba(255,198,58,.25)",
            boxShadow: "0 18px 55px rgba(0,0,0,.6)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div
              style={{
                fontWeight: 1000,
                letterSpacing: 1.2,
                color: gold,
                textTransform: "uppercase",
              }}
            >
              Log
            </div>
            <button
              type="button"
              onClick={() => setShowLog(false)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,.10)",
                background: "rgba(255,255,255,.06)",
                color: "#fff",
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>

          <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
            {(log || []).slice(0, 60).map((l, i) => (
              <div key={i} style={{ fontSize: 12, opacity: 0.9 }}>
                {l}
              </div>
            ))}
            {!log?.length && (
              <div style={{ fontSize: 12, opacity: 0.7 }}>
                (vide pour l’instant)
              </div>
            )}
          </div>
        </div>
      </div>
    )}

    {/* RULES POPIN */}
    {showRules && (
      <div
        role="dialog"
        aria-modal="true"
        onClick={() => setShowRules(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,.55)",
          zIndex: 9999,
          padding: 14,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: 520,
            ...card,
            padding: 14,
            marginTop: 70,
            border: "1px solid rgba(255,198,58,.25)",
            boxShadow: "0 18px 55px rgba(0,0,0,.6)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div
              style={{
                fontWeight: 1000,
                letterSpacing: 1.2,
                color: gold,
                textTransform: "uppercase",
              }}
            >
              Règles KILLER
            </div>
            <button
              type="button"
              onClick={() => setShowRules(false)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,.10)",
                background: "rgba(255,255,255,.06)",
                color: "#fff",
                fontWeight: 900,
                cursor: "pointer",
              }}
              aria-label="Fermer"
              title="Fermer"
            >
              ✕
            </button>
          </div>

          <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
            {RULES.map((r, idx) => (
              <div
                key={idx}
                style={{
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,.08)",
                  background: "rgba(0,0,0,.25)",
                  padding: 10,
                }}
              >
                <div
                  style={{
                    fontWeight: 950,
                    fontSize: 12,
                    color: "#ffe7b0",
                    textTransform: "uppercase",
                  }}
                >
                  {r.title}
                </div>
                <div
                  style={{
                    marginTop: 4,
                    fontSize: 12,
                    opacity: 0.9,
                    lineHeight: 1.35,
                    whiteSpace: "pre-line",
                  }}
                >
                  {r.body}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )}

    {/* ✅ END OVERLAY */}
    {showEnd && (
      <div
        role="dialog"
        aria-modal="true"
        onClick={() => setShowEnd(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,.72)",
          zIndex: 10000,
          padding: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: 520,
            ...card,
            padding: 16,
            border: "1px solid rgba(255,198,58,.22)",
            boxShadow: "0 18px 65px rgba(0,0,0,.65)",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 1000,
                letterSpacing: 1.6,
                textTransform: "uppercase",
                color: gold,
              }}
            >
              FIN DE PARTIE
            </div>
            <div style={{ marginTop: 6, fontSize: 20, fontWeight: 1000 }}>
              🏆 {winner(players)?.name || "—"} gagne !
            </div>
          </div>

          <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
            {endPlayersOrdered.map((p, i) => (
              <div
                key={p.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "32px 1fr auto",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 14,
                  background: p.resurrected
                    ? "linear-gradient(180deg, rgba(46,46,50,.94), rgba(12,12,16,.98))"
                    : i === 0
                    ? "rgba(255,198,58,.12)"
                    : "rgba(0,0,0,.25)",
                  border: p.resurrected
                    ? "1px solid rgba(255,255,255,.42)"
                    : "1px solid rgba(255,255,255,.08)",
                  boxShadow: p.resurrected ? "0 0 0 1px rgba(255,255,255,.16), 0 0 20px rgba(255,255,255,.16)" : "none",
                  opacity: p.eliminated ? 0.85 : 1,
                }}
              >
                <div
                  style={{
                    fontWeight: 1000,
                    color: i === 0 ? gold : "#fff",
                  }}
                >
                  {i + 1}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <AvatarMedallion
                    size={28}
                    src={p.avatarDataUrl}
                    name={p.name}
                    shieldTurns={Math.max(0, Number(p.shieldTurnsLeft || 0))}
                    compactShield
                    resurrected={!!p.resurrected}
                    resurrectShield={!!p.resurrectShield}
                  />
                  <span style={{ fontWeight: 1000 }}>{p.name}</span>
                  <span style={{ fontSize: 12, opacity: 0.8, color: gold }}>
                    {p.number || "?"}
                  </span>
                </div>
                <div
                  style={{
                    fontWeight: 1000,
                    color: i === 0 ? gold : "rgba(255,255,255,.75)",
                  }}
                >
                  {i === 0 ? "WIN" : p.eliminated ? "DEAD" : ""}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 16,
              display: "flex",
              gap: 12,
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setShowEnd(false);
                setTimeout(() => {
                  if (endRec) onFinish(endRec);
                  go("killer_config", { launchMode: (config as any)?.quickParty ? "quick" : "arcade", variantId: (config as any)?.variantId, gameId: (config as any)?.gameId });
                }, 0);
              }}
              style={{
                height: 44,
                padding: "0 16px",
                borderRadius: 14,
                border: "1px solid rgba(255,180,0,.30)",
                background: `linear-gradient(180deg, ${gold}, ${gold2})`,
                color: "#1a1a1a",
                fontWeight: 1000,
                cursor: "pointer",
              }}
            >
              Quitter
            </button>

            <button
              type="button"
              onClick={() => {
                setShowEnd(false);
                setTimeout(() => saveAndGoSummary(endRec), 0);
              }}
              style={{
                height: 44,
                padding: "0 16px",
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,.14)",
                background: "rgba(255,255,255,.06)",
                color: "#fff",
                fontWeight: 1000,
                cursor: "pointer",
              }}
            >
              Voir résumé
            </button>
          </div>
        </div>
      </div>
    )}

    {/* =========================
        ✅ TOP FIXED AREA (non scrollable)
       ========================= */}
    <div className="killer-play-top">
{/* ✅ HEADER (ticker like KillerConfig) */}
<div
  className="killer-play-header msc-gameplay-header"
  style={{
    position: "sticky",
    top: 0,
    zIndex: 60,
    paddingTop: "env(safe-area-inset-top)",
    marginBottom: 8,
    flex: "0 0 auto",
  }}
>
  <div style={{ position: "relative", marginLeft: -12, marginRight: -12 }}>
    <img
      src={progressiveMode ? (String(lang).startsWith("fr") ? tickerKillerProgressiveFr : tickerKillerProgressiveEn) : tickerKiller}
      alt={progressiveMode ? "Killer Progressif" : "Killer"}
      draggable={false}
      style={{ width: "100%", height: tickerHeight, objectFit: "cover", display: "block" }}
    />

    {/* ✅ side fades (si le ticker ne remplit pas parfaitement la largeur) */}
    <div
      data-killer-ticker-fade="left"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        width: 40,
        pointerEvents: "none",
        background: "linear-gradient(90deg, rgba(5,5,7,.95), rgba(5,5,7,0))",
      }}
    />
    <div
      data-killer-ticker-fade="right"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        right: 0,
        width: 40,
        pointerEvents: "none",
        background: "linear-gradient(270deg, rgba(5,5,7,.95), rgba(5,5,7,0))",
      }}
    />

    {/* overlay controls */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 10px",
        pointerEvents: "none",
      }}
    >
      {/* ✅ BackDot à gauche (comme en config) */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, pointerEvents: "auto" }}>
        <BackDot
          onClick={() => { saveInProgress(); go("killer_config", { launchMode: (config as any)?.quickParty ? "quick" : "arcade", variantId: (config as any)?.variantId, gameId: (config as any)?.gameId }); }}
          title="Retour"
          size={38}
          color={gold}
          glow={`${gold}AA`}
        />
      </div>

      {/* ✅ InfoDot à droite (comme en config) */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, pointerEvents: "auto" }}>
        <InfoDot onClick={() => setShowRules(true)} size={38} color={gold} glow={`${gold}AA`} />
      </div>
    </div>
  </div>

  {/* ✅ Carousel just under ticker */}
  <div style={{ ...card, padding: 6, marginTop: 6 }}>
    <TargetsCarousel players={players} activeId={current?.id || null} theme={theme} blindMask={blindKillerOn} />
  </div>
</div>{/* ✅ ACTIVE PLAYER (FIXED) */}
      <div className="killer-play-active msc-gameplay-primary" style={{
        marginTop: 6,
        ...card,
        padding: 10,
        border: !!current?.resurrected ? "1px solid rgba(255,255,255,.42)" : (card.border as any),
        boxShadow: !!current?.resurrected
          ? `${String(card.boxShadow || "")}${card.boxShadow ? ", " : ""}0 0 0 1px rgba(255,255,255,.18), 0 0 24px rgba(255,255,255,.16)`
          : (card.boxShadow as any),
      }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "86px 1fr 104px",
            gap: 10,
            alignItems: "center",
          }}
        >
          <div style={{ display: "grid", justifyItems: "center", gap: 6 }}>
            <AvatarMedallion
              size={76}
              src={current?.avatarDataUrl}
              name={current?.name}
              shieldTurns={Math.max(0, Number(current?.shieldTurnsLeft || 0))}
              resurrected={!!current?.resurrected}
              resurrectShield={!!current?.resurrectShield}
            />
            <div
              style={{
                fontSize: 12,
                fontWeight: 1000,
                color: gold,
                textTransform: "uppercase",
                textAlign: "center",
                width: 86,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
              title={current?.name}
            >
              {current?.name ?? "—"}
            </div>
            {Array.isArray(current?.teamMembers) && current.teamMembers.length > 0 && (
              <div style={{ fontSize: 10, fontWeight: 850, color: "#f5f2ff", textAlign: "center", maxWidth: 100, lineHeight: 1.2 }} title="Lanceur de l’équipe">
                🎯 {current.teamMembers[Math.max(0, Number(current.teamCurrentMemberIndex || 0)) % current.teamMembers.length]?.name || "—"}
              </div>
            )}
          </div>

          <div
            style={{
              borderRadius: 16,
              border: "1px solid rgba(255,255,255,.08)",
              background: "rgba(0,0,0,.28)",
              padding: 8,
              display: "grid",
              gap: 6,
            }}
          >
            <StatRow label="Darts" value={dartsLeft} />
            <StatRow label="Lancers" value={current?.totalThrows ?? 0} />
            <StatRow label="Dégâts" value={current?.livesTaken ?? 0} />
            <StatRow label="Kills" value={current?.kills ?? 0} />
            <StatRow
              label="Bouclier"
              value={Math.max(0, Number(current?.shieldTurnsLeft || 0)) > 0 ? `${Math.max(0, Number(current?.shieldTurnsLeft || 0))} tour(s)` : "OFF"}
            />
          </div>

          <div style={{ display: "grid", justifyItems: "end", gap: 8 }}>
            {/* ✅ numéro GROS sans # */}
            <div
              style={{
                width: 104,
                textAlign: "center",
                fontWeight: 1000,
                fontSize: 24,
                color: gold,
                letterSpacing: 0.8,
                lineHeight: 1,
                textShadow: "0 0 14px rgba(255,198,58,.22)",
              }}
            >
              {blindMask
                ? "?"
                : current?.killerPhase === "SELECT"
                ? "?"
                : current?.number ?? "?"}
              {current?.killerPhase === "ACTIVE" && (
                <KillerIcon size={46} variant="active" />
              )}
              {current?.eliminated && <DeadIcon size={46} variant="active" />}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "52px 52px",
                gap: 6,
                width: 104,
                justifyContent: "end",
              }}
            >
              <HeartKpi value={current?.lives ?? 0} resurrected={!!current?.resurrected} />
              <SurvivorKpi value={aliveCount} />
            </div>


<div
  style={{
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 4,
    width: 112,
    }}
>
  <span style={chipStyleVisit(currentThrow[0])}>
    {fmtChip(currentThrow[0])}
  </span>
  <span style={chipStyleVisit(currentThrow[1])}>
    {fmtChip(currentThrow[1])}
  </span>
  <span style={chipStyleVisit(currentThrow[2])}>
    {fmtChip(currentThrow[2])}
  </span>
</div>
          </div>
        </div>

        {(waitingValidate || isBotTurn) && !finished && !w && (
          <div
            style={{
              marginTop: 10,
              display: "flex",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                borderRadius: 999,
                padding: "8px 12px",
                background: "rgba(0,0,0,.35)",
                border: "1px solid rgba(255,198,58,.18)",
                boxShadow: "0 12px 35px rgba(0,0,0,.35)",
                fontSize: 12,
                fontWeight: 900,
                color: "#ffe7b0",
                textAlign: "center",
              }}
            >
              {isBotTurn
                ? "🤖 Le bot joue…"
                : "Appuie sur VALIDER pour passer au joueur suivant"}
            </div>
          </div>
        )}
      </div>

      {/* ✅ CARTE "LISTE DES JOUEURS" sous le joueur actif (X01PlayV3-like) */}
      <button
        className="killer-play-players"
        type="button"
        onClick={() => setPlayersOpen(true)}
        style={{
          marginTop: 10,
          width: "100%",
          borderRadius: 18,
          border: "1px solid rgba(255,255,255,.10)",
          padding: 0,
          overflow: "hidden",
          cursor: "pointer",
          textAlign: "left",
          backgroundImage: `url(${progressiveMode ? (String(lang).startsWith("fr") ? tickerKillerProgressiveFr : tickerKillerProgressiveEn) : tickerKiller2})`,
          backgroundBlendMode: "screen",
          backgroundColor: "rgba(0,0,0,.18)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          boxShadow: "0 14px 34px rgba(0,0,0,.45)",
        }}
        title="Liste des joueurs"
      >
        <div
          style={{
            padding: "10px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            background:
              "linear-gradient(90deg, rgba(0,0,0,.45), rgba(0,0,0,.14) 55%, rgba(0,0,0,.35))",
            borderBottom: "1px solid rgba(255,255,255,.10)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span
              style={{
                fontWeight: 1000,
                letterSpacing: 1.2,
                color: gold,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
              }}
            >
              Joueurs
            </span>

          </div>

          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 999,
              border: "2px solid rgba(255,198,58,.75)",
              color: gold,
              background: "rgba(0,0,0,0.25)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 1000,
              boxShadow: "0 0 14px rgba(255,198,58,.35)",
              flex: "0 0 auto",
            }}
          >
            {players.length}
          </span>
        </div>

	        {/* mini preview compact: avatars only, in play order */}
        <div
          style={{
            padding: "8px 10px 10px 10px",
            background: "rgba(0,0,0,.32)",
            backdropFilter: "blur(2px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              overflowX: "auto",
              paddingTop: 4,
              paddingBottom: 4,
              paddingLeft: 2,
            }}
          >
            {players.map((p) => (
              <div
                key={p.id}
                style={{
                  flex: "0 0 auto",
                  opacity: p.eliminated ? 0.45 : 1,
                  marginTop: 2,
                  marginBottom: 2,
                  marginLeft: 2,
                }}
              >
                <AvatarMedallion
                  size={42}
                  src={p.avatarDataUrl}
                  name={p.name}
                  shieldTurns={Math.max(0, Number(p.shieldTurnsLeft || 0))}
                  compactShield
                  resurrected={!!p.resurrected}
                  resurrectShield={!!p.resurrectShield}
                />
              </div>
            ))}
          </div>
        </div>
      </button>
    </div>

   
{/* ✅ zone centrale (non scroll) — la liste est dans le bloc flottant */}
<div className="killer-play-spacer" style={{ flex: "1 1 auto", minHeight: 0 }} />


{/* ✅ bloc flottant joueurs (X01PlayV3-like) */}
{playersOpen && (
  <div
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 999,
      background: "rgba(0,0,0,.55)",
      backdropFilter: "blur(6px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "12px",
      paddingBottom: "max(12px, env(safe-area-inset-bottom))",
    }}
    onClick={() => setPlayersOpen(false)}
  >
    <div
      style={{
        width: "100%",
        maxWidth: 520,
        borderRadius: 20,
        border: "1px solid rgba(255,255,255,.14)",
        background: "linear-gradient(180deg, rgba(20,20,24,.92), rgba(8,8,10,.98))",
        boxShadow: "0 24px 80px rgba(0,0,0,.75)",
        overflow: "hidden",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        style={{
          padding: "12px 12px 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid rgba(255,255,255,.10)",
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 1000, color: "#fff" }}>Joueurs</div>
        <button
          type="button"
          onClick={() => setPlayersOpen(false)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,.16)",
            background: "rgba(0,0,0,.35)",
            color: "#fff",
            fontWeight: 1000,
            cursor: "pointer",
          }}
          aria-label="Fermer"
          title="Fermer"
        >
          ×
        </button>
      </div>

      <div
        style={{
          maxHeight: "min(62vh, 520px)",
          overflowY: "auto",
          padding: 12,
          WebkitOverflowScrolling: "touch",
        }}
      >
        <div style={{ display: "grid", gap: 8 }}>
          {players.map((p, idx) => {
      const isMe = idx === turnIndex;
      const last = (p.lastVisit || []).slice(0, 3);
      const lastDarts = toKeypadThrow(last as any);

      const neonHalo = isMe
        ? "0 0 0 1px rgba(255,198,58,.25), 0 0 16px rgba(255,198,58,.18), 0 0 40px rgba(255,198,58,.10)"
        : "none";

      const shieldTurns = Math.max(0, Number(p.shieldTurnsLeft || 0));
      const shielded = shieldTurns > 0;
      const resurrectedGlow = !!p.resurrected;

      return (
        <div
          key={p.id}
          style={{
            ...card,
            padding: "8px 10px",
            opacity: p.eliminated ? 0.92 : 1,
            border: resurrectedGlow
              ? "1px solid rgba(255,255,255,.92)"
              : shielded
              ? "1px solid rgba(95,230,255,.72)"
              : "1px solid rgba(255,255,255,.08)",
            boxShadow: resurrectedGlow
              ? `${neonHalo === "none" ? "" : neonHalo + ", "}0 0 0 1px rgba(255,255,255,.28), 0 0 20px rgba(255,255,255,.22), 0 0 42px rgba(255,255,255,.12)`
              : shielded
              ? `${neonHalo === "none" ? "" : neonHalo + ", "}0 0 0 1px rgba(95,230,255,.18), 0 0 18px rgba(60,210,255,.18)`
              : neonHalo,
            background: p.eliminated
              ? "linear-gradient(180deg, rgba(70,10,10,.90), rgba(16,8,10,.98))"
              : resurrectedGlow
              ? "linear-gradient(180deg, rgba(46,46,50,.94), rgba(12,12,16,.98))"
              : shielded
              ? "linear-gradient(180deg, rgba(16,30,38,.90), rgba(8,14,20,.98))"
              : "linear-gradient(180deg, rgba(22,22,23,.78), rgba(12,12,14,.95))",
            display: "grid",
            gridTemplateColumns: "auto 1fr auto",
            alignItems: "center",
            gap: 10,
          }}
        >
          <AvatarMedallion
            size={40}
            src={p.avatarDataUrl}
            name={p.name}
            shieldTurns={shieldTurns}
            compactShield
            hideShieldBadge
            resurrected={!!p.resurrected}
            resurrectShield={!!p.resurrectShield}
          />

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
              }}
            >
              <div style={{ fontWeight: 1000, minWidth: 0 }}>
                <span
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  <span
                    style={{
                      color: p.eliminated ? "rgba(255,140,140,.95)" : "#fff",
                      fontSize: 13,
                      fontWeight: 1000,
                    }}
                  >
                    {p.name}
                  </span>{" "}
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 1000,
                      color: p.eliminated ? "rgba(255,140,140,.85)" : gold,
                      opacity: 0.95,
                    }}
                  >
                    {blindMask ? "?" : p.killerPhase === "SELECT" ? "?" : p.number || "?"}
                  </span>
                </span>

                {p.killerPhase === "ACTIVE" && !p.eliminated && (
                  <KillerIcon size={18} variant="list" />
                )}
                {p.eliminated && <DeadIcon size={18} variant="list" />}

                {p.isBot && (
                  <span
                    style={{
                      marginLeft: 6,
                      fontSize: 11,
                      opacity: 0.85,
                      whiteSpace: "nowrap",
                    }}
                  >
                    🤖{p.botLevel ? ` ${p.botLevel}` : ""}
                  </span>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 4,
                  flex: "0 0 auto",
                  transform: "scale(.92)",
                  transformOrigin: "right center",
                }}
              >
                <span style={chipStyleMini(lastDarts[0])}>{fmtChip(lastDarts[0])}</span>
                <span style={chipStyleMini(lastDarts[1])}>{fmtChip(lastDarts[1])}</span>
                <span style={chipStyleMini(lastDarts[2])}>{fmtChip(lastDarts[2])}</span>
              </div>
            </div>

            {Array.isArray(p.teamMembers) && p.teamMembers.length > 0 && (
              <div style={{ marginTop: 6, display: "grid", gap: 5 }}>
                {p.teamMembers.map((member, memberIndex) => {
                  const memberStats = teamMemberStatsByPlayer[p.id]?.[member.id] || { throws: 0, damage: 0, kills: 0, autoHits: 0 };
                  const isCurrentShooter = memberIndex === Math.max(0, Number(p.teamCurrentMemberIndex || 0)) % p.teamMembers.length;
                  return (
                    <div
                      key={`${p.id}-${member.id}-modal`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "auto minmax(0,1fr)",
                        alignItems: "center",
                        gap: 7,
                        borderRadius: 10,
                        padding: "5px 7px",
                        background: isCurrentShooter ? "rgba(38,196,255,.10)" : "rgba(255,255,255,.035)",
                        border: isCurrentShooter ? "1px solid rgba(64,212,255,.34)" : "1px solid rgba(255,255,255,.05)",
                      }}
                    >
                      <AvatarMedallion size={26} src={member.avatarDataUrl} name={member.name} compactShield />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{member.name}</span>
                          {isCurrentShooter && <span style={{ fontSize: 9.5, fontWeight: 900, color: "#7fe9ff", whiteSpace: "nowrap" }}>🎯</span>}
                          {member.isBot && <span style={{ fontSize: 9.5, color: "#d7dbeb" }}>🤖</span>}
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 2, fontSize: 10, color: "#cfd6eb" }}>
                          <span>Darts <b style={{ color: gold }}>{memberStats.throws}</b></span>
                          <span>Dégâts <b style={{ color: gold }}>{memberStats.damage}</b></span>
                          <span>Kills <b style={{ color: gold }}>{memberStats.kills}</b></span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              minWidth: 52,
              textAlign: "center",
              fontWeight: 1000,
              borderRadius: 14,
              padding: "8px 10px",
              background: p.eliminated
                ? "rgba(255,80,80,.12)"
                : resurrectedGlow
                ? "rgba(255,255,255,.10)"
                : shielded
                ? "rgba(10,24,34,.78)"
                : "rgba(0,0,0,.45)",
              border: p.eliminated
                ? "1px solid rgba(255,80,80,.35)"
                : resurrectedGlow
                ? "1px solid rgba(255,255,255,.42)"
                : shielded
                ? "1px solid rgba(95,230,255,.38)"
                : "1px solid rgba(255,255,255,.08)",
              color: p.eliminated ? "rgba(255,140,140,.95)" : gold,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            {p.eliminated ? (
              "DEAD"
            ) : (
              <>
                <ShieldTurnsChip turns={shieldTurns} />
                <div style={{ transform: "scale(1.18)" }}>
                  <MiniHeart value={p.lives ?? 0} active={false} resurrected={!!p.resurrected} />
                </div>
              </>
            )}
          </div>
        </div>
      );
    })}
        </div>
      </div>

      <div style={{ padding: "10px 12px 14px", borderTop: "1px solid rgba(255,255,255,.10)" }}>
        <button
          type="button"
          onClick={() => setPlayersOpen(false)}
          style={{
            width: "100%",
            height: 42,
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,.14)",
            background: "rgba(255,255,255,.06)",
            color: "#fff",
            fontWeight: 1000,
            cursor: "pointer",
          }}
        >
          Fermer
        </button>
      </div>
    </div>
  </div>
)}


      {/* ✅ BOTTOM sticky KEYPAD */}

{!assignActive && !w && !finished && !isBotTurn && !showEnd && (
  <div
    className="killer-play-input msc-gameplay-secondary"
    style={{
      flex: "0 0 auto",
      position: "sticky",
      bottom: 0,
      zIndex: 60,
      paddingBottom: "max(8px, env(safe-area-inset-bottom))",
      background:
        "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.25) 30%, rgba(0,0,0,.45))",
    }}
  >
    

    {(killerInputMethod === "camera" || killerInputMethod === "autodarts") && (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 5, fontSize: 11, color: "#dce7fb" }}>
        {killerInputMethod === "camera" ? (
          <button type="button" onClick={() => setCameraOpen(true)}
            style={{ border: "1px solid #57cbdf88", borderRadius: 13, color: "#9ce8ff", padding: "7px 15px", fontWeight: 900, background: "rgba(21,79,98,.3)" }}>
            📷 OUVRIR LA CAMÉRA ASSISTÉE
          </button>
        ) : <span role="status">AUTODARTS · {externalConnection} · Saisie manuelle de secours disponible</span>}
      </div>
    )}
    <div
      style={{
        marginTop: 8,
        transform: "scale(.92)",
        transformOrigin: "bottom center",
      }}
      className="dc-killer-keypad"
    >
      <ScoreInputHub
        preferredMethod={killerInputMethod === "dartboard" ? "dartboard" : killerInputMethod === "voice" ? "voice" : "keypad"}
        voiceControl={killerInputMethod === "voice" ? {
          enabled: !assignActive && !inputDisabledBase && !isBotTurn,
          supported: voiceInput.supported,
          phase: voiceInput.phase,
          activity: voiceInput.activity,
          lastHeard: voiceInput.lastHeard,
          dartsLabel: voiceInput.dartsLabel,
          dartsTotal: voiceInput.dartsTotal,
          permissionHint: voiceInput.permissionHint,
          expectedIndex: voiceInput.expectedIndex,
          awaitingConfirm: voiceInput.awaitingConfirm,
          onStart: voiceInput.beginTurn,
          onStop: voiceInput.stop,
          onReset: voiceInput.resetTurn,
        } : undefined}
        currentThrow={currentThrow}
        multiplier={multiplier}
        onSimple={() => setMultiplier(1)}
        onDouble={() => setMultiplier(2)}
        onTriple={() => setMultiplier(3)}
        onBackspace={() => {}}
        onCancel={undo}
        onNumber={(n: number) => applyThrow({ target: n, mult: multiplier })}
        onBull={() => {
          const m: Mult = multiplier === 2 ? 2 : 1;
          applyThrow({ target: 25, mult: m });
        }}
        onValidate={handleValidate}
        onDirectDart={(d) => applyThrow({ target: d.v, mult: d.mult as any })}
        hidePreview={true}
        hideTotal={true}
        hideTabs={true}
        compact={true}
        centerSlot={
          isCurrentKillerActive ? (
            <div
              style={{
                width: 110,
                height: 44,
                borderRadius: 22,
                background: "rgba(10,10,12,.98)",
                border: "1px solid rgba(255,255,255,.14)",
                boxShadow: "0 14px 30px rgba(0,0,0,.65)",
                display: "grid",
                placeItems: "center",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  opacity: 0.98,
                  filter: "drop-shadow(0 14px 18px rgba(255,198,58,.26))",
                }}
              >
                <KillerIcon size={40} variant="active" />
              </div>
            </div>
          ) : null
        }
      />
    </div>
    {killerInputMethod === "camera" && <CameraAssistedOverlay open={cameraOpen} onClose={() => setCameraOpen(false)}
      onDart={(hit) => externalInjectRef.current({ target: hit.segment, mult: (hit.multiplier === 2 ? 2 : hit.multiplier === 3 ? 3 : 1) as Mult })} />}
  </div>
)}
  </div>
);
}
