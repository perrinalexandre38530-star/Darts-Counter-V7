import X01AmbienceToggle, {useX01AmbienceChoice} from "../components/X01AmbienceToggle";
import { publishDartsRules, entryExit, formatVictory } from "../awena/AwenaActiveDartsP14";
// @ts-nocheck
// =============================================================
// src/pages/X01ConfigV3.tsx
// Paramètres X01 V3 — style "Cricket params" + gestion d'équipes
// + Sélection de BOTS IA créés dans Profils (LS "dc_bots_v1")
// + Intégration de BOTS IA "pro" prédéfinis (Green Machine, Snake King…)
// + NEW : audio config (Sons Arcade / Bruitages / Voix IA + voix sélection)
// + NEW : Comptage externe (vidéo / bridge) + bouton "i" explicatif (tuto + tests)
// =============================================================

import { pickLegacyLocalizedText } from "../i18n/legacyLocalizedText";
import React from "react";
import "../styles/mss-scoring-palette.css";
import { MssGuidedConfigNav, MssParticipantTypeChoice } from "../components/config/MssGuidedConfigNav";
import { MssConfigFact, MssInputMethodChoice } from "../components/config/MssPremiumConfig";
import MssMatchFormatPanel, { MssStartOrderSection } from "../components/config/MssMatchFormatPanel";
import X01TimedRulesSection, { timedRulesLabel, setTieBreakLabel, defaultSetTieBreak, defaultTimedRules, normalizeX01TimedRules, normalizeSetTieBreak, x01TieBreakAvailable, x01RuleSteps, type X01TimedRules } from "../components/config/X01TimedRulesSection";
import X01DoublesOrderSection, { doublesFormationLabel, doublesLeaderLabel, doublesStartLabel } from "../components/config/X01DoublesOrderSection";
import { DEFAULT_DOUBLES_SETUP, isDoublesRoster } from "../lib/x01v3/x01DoublesOrder";
import MssGuidedAudioPanel from "../components/config/MssGuidedAudioPanel";
import DartsRelatedModesPanel from "../components/DartsRelatedModesPanel";
import { dartsFamilyGameNavigation } from "../games/dartsGameFamilies";
import { applyResolvedBotCountries } from "../lib/botCountries";
import {
  applyResolvedProBotDartsBrands,
  getProBotDartsBrandLabel,
  getProBotDartsBrandLogo,
  type ProBotDartsBrandKey,
} from "../lib/botDartsBrands";
import type { X01ConfigV3 } from "../types/x01v3";
import type { Profile } from "../lib/types";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { AWENA_VOICE_TRANSCRIPT_EVENT, normalizeAwenaVoiceText, setAwenaVoiceDialogOwner } from "../awena/AwenaVoiceCommands";
import ProfileAvatar from "../components/ProfileAvatar";
import DartSetImage from "../components/DartSetImage";
import ProfileStarRing from "../components/ProfileStarRing";
import BotPagedSelector from "../components/BotPagedSelector";
import PlayerPagedSelector from "../components/PlayerPagedSelector";
import MssSelectorIconButton from "../components/MssSelectorIconButton";
import MssIntegratedAvatarPicker from "../components/MssIntegratedAvatarPicker";
import teamGoldLogo from "../ui_assets/teams/team_gold.png";
import teamPinkLogo from "../ui_assets/teams/team_pink.png";
import teamBlueLogo from "../ui_assets/teams/team_blue.png";
import teamGreenLogo from "../ui_assets/teams/team_green.png";
import SelectionStickyBanner from "../components/SelectionStickyBanner";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import X01AwenaRulesVideo from "../components/X01AwenaRulesVideo";
import MssArcadeAwenaTip from "../components/config/MssArcadeAwenaTip";
import tickerX01 from "../assets/tickers/ticker_x01.png";
import GameDifficultyStars from "../components/GameDifficultyStars";
import x01AwenaRulesPoster from "../assets/videos/x01_awena_rules_poster.webp";
import {
  getAllDartSets,
  getAllSelectableDartSets,
  getDartSetsForProfile,
  getPublicDartSetsForSelector,
  getFavoriteDartSetForProfile,
  findRecoverableDartSetsForProfile,
  recoverMissingDartSetForProfile,
  bumpDartSetUsage,
  getDartSetThumbImageSrc,
  getDartSetMainImageSrc,
  type DartSet,
} from "../lib/dartSetsStore";
import { x01EnsureAudioUnlocked, x01SfxV3Preload } from "../lib/x01SfxV3";
import { getAudioPreferences, updateAudioPreferences } from "../lib/audioPreferences";
import { SCORE_INPUT_LS_KEY, sanitizeScoreInputMethod, type ScoreInputMethod } from "../lib/scoreInput/types";
import { loadBots as loadStoredBots, saveBots as saveStoredBots, subscribeBotsChange } from "../lib/bots";
import { useCurrentProfile, useStore } from "../contexts/StoreContext";
import { loadTeamsBySport, createTeam, upsertTeam, type TeamEntity } from "../lib/petanqueTeamsStore";
import { BOT_PRO_TEAMS } from "../lib/botTeams";
import { COUNTRY_NAME_TO_CODE, getCountryFlag } from "../lib/countryNames";
import { getCountryFlagSrc, normalizeCountryAssetCode } from "../lib/geoAssets";
import { recordProfileUsageForMode } from "../lib/profileUsage";
import { scheduleRuntimeIdle } from "../lib/runtimePerformance";
import { createCooperativeYielder } from "../lib/mainThreadYield";
import {
  findRememberedGeneratedTeam,
  generateShuffledTeams,
  playerBalanceLevel,
  playerIdOf,
  playerNameOf,
  rememberGeneratedTeams,
  rerollGeneratedTeamLogo,
  saveGeneratedTeamsToTeamStore,
} from "../lib/teamAutoShuffle";
import {
  TEAM_LOGO_CATEGORIES,
  TEAM_LOGO_LIBRARY,
  teamLogoMatchesCategory,
  type TeamLogoCategory,
  type TeamLogoTemplate,
} from "../assets/teamLogoLibrary";
import { StatsBridge } from "../lib/statsBridge";
import { getX01ProfileStarData, loadX01ProfileStatsForStarring, x01ProfileIdentityKeys as sharedX01ProfileIdentityKeys } from "../lib/x01ProfileStarring";
import botTeamEliteLogo from "../assets/ui/competition_bot_team_elite.webp";
import botTeamProLogo from "../assets/ui/competition_bot_team_pro.webp";
import botTeamChallengerLogo from "../assets/ui/competition_bot_team_challenger.webp";
import botTeamMixLogo from "../assets/ui/competition_bot_team_mix.webp";
import botTeamRisingLogo from "../assets/ui/competition_bot_team_rising.webp";

// 🔽 IMPORTS DE TOUS LES AVATARS BOTS PRO
import avatarGreenMachine from "../assets/avatars/bots-pro/green-machine.png";
import avatarSnakeKing from "../assets/avatars/bots-pro/snake-king.png";
import avatarWonderKid from "../assets/avatars/bots-pro/wonder-kid.png";
import avatarIceMan from "../assets/avatars/bots-pro/ice-man.png";
import avatarFlyingScotsman from "../assets/avatars/bots-pro/flying-scotsman.png";
import avatarCoolHand from "../assets/avatars/bots-pro/cool-hand.png";
import avatarThePower from "../assets/avatars/bots-pro/the-power.png";
import avatarBullyBoy from "../assets/avatars/bots-pro/bully-boy.png";
import avatarTheAsp from "../assets/avatars/bots-pro/the-asp.png";
import avatarHollywood from "../assets/avatars/bots-pro/hollywood.png";
import avatarTheFerret from "../assets/avatars/bots-pro/the-ferret.png";
import avatarJackpot from "../assets/avatars/bots-pro/jackpot.png";
import avatarCraftyCockney from "../assets/avatars/bots-pro/crafty-cockney.png";
import avatarBarney from "../assets/avatars/bots-pro/barney.png";
import avatarTheMenace from "../assets/avatars/bots-pro/the-menace.png";
import avatarDarthMaple from "../assets/avatars/bots-pro/darth-maple.png";
import avatarTheGiant from "../assets/avatars/bots-pro/the-giant.png";
import avatarTheHammer from "../assets/avatars/bots-pro/the-hammer.png";
import avatarVoltage from "../assets/avatars/bots-pro/voltage.png";
import avatarOneDart from "../assets/avatars/bots-pro/one-dart.png";

const BOT_TEAM_LOGO_BY_KEY: Record<string, any> = {
  elite: botTeamEliteLogo,
  pro: botTeamProLogo,
  challenger: botTeamChallengerLogo,
  mix: botTeamMixLogo,
  rising: botTeamRisingLogo,
};

// UI-only: "multi" = plusieurs joueurs en mode classique (pas teams)
type MatchModeV3 = "solo" | "multi" | "teams";
type MultiFinishModeV3 = "stop_on_first" | "continue_ranking";
type MatchVictoryModeV3 = "best_of" | "first_to";
type MatchFormatUnitV3 = "sets" | "legs";
type InModeV3 = "simple" | "double" | "master";
type OutModeV3 = "simple" | "double" | "master";
type ServiceModeV3 = "random" | "alternate" | "manual" | "bull";
type TeamId = "gold" | "pink" | "blue" | "green";
type TeamsSourceMode = "manual" | "saved" | "auto";
type ParticipantMode = "players" | "teams";
type ConfigViewMode = "guided" | "complete";

type Props = {
  profiles: Profile[];
  activeProfileId?: string | null;
  onBack: () => void;
  onStartOrderModeChange?: (mode: ServiceModeV3) => void;
  onStart: (cfg: X01ConfigV3) => void;
  go?: (tab: any, params?: any) => void; // pour ouvrir "Créer BOT"
  /** Déclenche le pilote de configuration X01 entièrement guidé par Awena. */
  voiceSetupRequested?: boolean;
  voiceSetupRequestId?: number | string | null;
};

type X01StartingScore = 301 | 501 | 701 | 901 | 1001;
const START_SCORES: X01StartingScore[] = [301, 501, 701, 901, 1001];

/**
 * X01 — sélecteur de score / IN / OUT, commun aux configurations GUIDÉE et COMPLÈTE.
 * S/D/Master reprennent les tokens S/D/T du keypad MSS ; MASTER = double ou triple.
 * Ne pas recolorer les zones selon le thème : seule la sélection utilise l'accent du thème.
 */
function X01ScoreKeypadSettings({
  startScore, inMode, outMode, onScoreChange, onInChange, onOutChange, accent,
}: {
  startScore: X01StartingScore;
  inMode: InModeV3;
  outMode: OutModeV3;
  onScoreChange: (score: X01StartingScore) => void;
  onInChange: (mode: InModeV3) => void;
  onOutChange: (mode: OutModeV3) => void;
  accent: string;
}) {
  const options: Array<{ id: InModeV3; label: string; keypadClass: string }> = [
    { id: "simple", label: "SIMPLE", keypadClass: "mss-hit-s" },
    { id: "double", label: "DOUBLE", keypadClass: "mss-hit-d" },
    { id: "master", label: "MASTER", keypadClass: "mss-hit-t" },
  ];
  const headingStyle: React.CSSProperties = {
    fontSize: 13, fontWeight: 850, color: "#c8cbe4", marginBottom: 8,
  };
  const keyBase: React.CSSProperties = {
    minWidth: 0, width: "100%", height: 48, borderRadius: 12,
    padding: "0 2px", border: "1px solid transparent", fontWeight: 900,
    fontSize: "clamp(10px, 2.7vw, 14px)", whiteSpace: "nowrap",
    cursor: "pointer", lineHeight: 1.15, transition: "opacity .15s, box-shadow .15s",
  };
  const modeRow = (
    heading: string, suffix: "IN" | "OUT", value: InModeV3 | OutModeV3,
    onChange: (mode: InModeV3) => void,
  ) => (
    <div>
      <div style={headingStyle}>{heading}</div>
      <div role="group" aria-label={heading} style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 7 }}>
        {options.map(({ id, label, keypadClass }) => {
          const active = value === id;
          return (
            <button key={id} type="button" className={keypadClass}
              aria-label={`${label} ${suffix}`} aria-pressed={active}
              onClick={() => onChange(id)}
              style={{ ...keyBase, opacity: active ? 1 : .78,
                boxShadow: active ? `0 0 0 2px ${accent}bb, 0 0 17px ${accent}27` : "none" }}>
              {label} {suffix}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <div data-mss-x01-score-keypad="1" style={{ display: "grid", gap: 16 }}>
      <div>
        <div style={headingStyle}>Score de départ</div>
        <div role="group" aria-label="Score de départ" style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 6 }}>
          {START_SCORES.map((score) => {
            const active = score === startScore;
            return <button type="button" key={score} aria-pressed={active} onClick={() => onScoreChange(score)}
              style={{ ...keyBase, fontSize: "clamp(11px, 2.8vw, 15px)",
                background: active ? `${accent}2b` : "rgba(255,255,255,.045)",
                borderColor: active ? accent : "rgba(255,255,255,.11)",
                color: active ? "#fff" : "#d7dcec",
                boxShadow: active ? `0 0 0 1px ${accent}66 inset,0 0 15px ${accent}21` : "none" }}>
              {score}
            </button>;
          })}
        </div>
      </div>
      {modeRow("Entrée", "IN", inMode, onInChange)}
      {modeRow("Sortie", "OUT", outMode, onOutChange)}
    </div>
  );
}


// Grilles numériques : les boutons restent simples, mais toutes les valeurs utilisées
// par les presets pros doivent rester visibles et sélectionnables.
const COMMON_SET_OPTIONS = [1, 3, 5, 7, 9, 11, 13];
const COMMON_LEG_BEST_OF_OPTIONS = [1, 3, 5, 7, 9, 11, 13, 15];
const COMMON_LEG_FIRST_TO_OPTIONS = [1, 3, 5, 7, 9, 10, 11, 13, 15, 16, 17, 18];

type ProVictoryPresetV3 = {
  id: string;
  label: string;
  detail: string;
  setMode: MatchVictoryModeV3;
  setTarget: number;
  legMode: MatchVictoryModeV3;
  legTarget: number;
};

const PRO_VICTORY_PRESETS: ProVictoryPresetV3[] = [
  // Legs directs / formats courts
  { id: "qualifs", label: "Qualifications", detail: "BO7 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 7 },
  { id: "early-round", label: "Tour 1", detail: "BO9 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 9 },
  { id: "round-2", label: "Tour 2", detail: "BO11 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 11 },
  { id: "protour", label: "Pro Tour", detail: "BO11 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 11 },
  { id: "semi-short", label: "Demi courte", detail: "BO13 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 13 },
  { id: "short-final", label: "Finale courte", detail: "BO15 legs", setMode: "best_of", setTarget: 1, legMode: "best_of", legTarget: 15 },

  // Formats Mondial en sets
  { id: "world-r1-r2", label: "Mondial R1/R2", detail: "BO5 sets • BO5 legs/set", setMode: "best_of", setTarget: 5, legMode: "best_of", legTarget: 5 },
  { id: "world-r3-r4", label: "Mondial R3/R4", detail: "BO7 sets • BO5 legs/set", setMode: "best_of", setTarget: 7, legMode: "best_of", legTarget: 5 },
  { id: "world-qf", label: "Mondial QF", detail: "BO9 sets • BO5 legs/set", setMode: "best_of", setTarget: 9, legMode: "best_of", legTarget: 5 },
  { id: "world-sf", label: "Mondial SF", detail: "BO11 sets • BO5 legs/set", setMode: "best_of", setTarget: 11, legMode: "best_of", legTarget: 5 },
  { id: "world-final", label: "Mondial Finale", detail: "BO13 sets • BO5 legs/set", setMode: "best_of", setTarget: 13, legMode: "best_of", legTarget: 5 },

  // World Matchplay / First To legs
  { id: "matchplay-r1", label: "Matchplay R1", detail: "First to 10 legs", setMode: "best_of", setTarget: 1, legMode: "first_to", legTarget: 10 },
  { id: "matchplay-r2", label: "Matchplay R2", detail: "First to 11 legs", setMode: "best_of", setTarget: 1, legMode: "first_to", legTarget: 11 },
  { id: "matchplay-qf", label: "Matchplay QF", detail: "First to 16 legs", setMode: "best_of", setTarget: 1, legMode: "first_to", legTarget: 16 },
  { id: "matchplay-sf", label: "Matchplay SF", detail: "First to 17 legs", setMode: "best_of", setTarget: 1, legMode: "first_to", legTarget: 17 },
  { id: "matchplay", label: "World Matchplay", detail: "First to 18 legs", setMode: "best_of", setTarget: 1, legMode: "first_to", legTarget: 18 },
];

function getVictoryOptions(mode: MatchVictoryModeV3, unit: MatchFormatUnitV3 = "sets"): number[] {
  if (unit === "sets") return COMMON_SET_OPTIONS;
  return mode === "first_to" ? COMMON_LEG_FIRST_TO_OPTIONS : COMMON_LEG_BEST_OF_OPTIONS;
}

function totalCountFromSelection(mode: MatchVictoryModeV3, target: number): number {
  const safe = Math.max(1, Math.floor(Number(target) || 1));
  return mode === "first_to" ? safe * 2 - 1 : safe;
}

function shortVictoryLabel(mode: MatchVictoryModeV3, target: number): string {
  return mode === "first_to" ? `First to ${target}` : `BO${target}`;
}

function victoryLabel(mode: MatchVictoryModeV3, target: number, unit: MatchFormatUnitV3 = "sets", withUnit = false): string {
  const base = mode === "first_to" ? `First to ${target}` : `BO${target}`;
  if (!withUnit) return base;
  return `${base} ${unit === "legs" ? "legs" : "sets"}`;
}

function formatSummaryLabel(
  setMode: MatchVictoryModeV3,
  setTarget: number,
  setTotal: number,
  legMode: MatchVictoryModeV3,
  legTarget: number,
  legTotal: number
): string {
  const setLabel = victoryLabel(setMode, setTarget, "sets", true);
  const legLabel = victoryLabel(legMode, legTarget, "legs", true);
  if (setTotal <= 1 && setTarget <= 1) return legLabel;
  return `${setLabel} • ${legLabel}`;
}

function proModeCompactLabel(mode: MatchVictoryModeV3, target: number): string {
  return mode === "first_to" ? `F${target}` : `BO${target}`;
}

function getActiveProPresetId(
  presets: ProVictoryPresetV3[],
  setMode: MatchVictoryModeV3,
  setTarget: number,
  legMode: MatchVictoryModeV3,
  legTarget: number
): string | null {
  const found = presets.find((preset) =>
    preset.setMode === setMode &&
    preset.setTarget === setTarget &&
    preset.legMode === legMode &&
    preset.legTarget === legTarget
  );
  return found?.id ?? null;
}

function ProFormatsTable({
  presets,
  activePresetId,
  onSelect,
  primary,
}: {
  presets: ProVictoryPresetV3[];
  activePresetId: string | null;
  onSelect: (preset: ProVictoryPresetV3) => void;
  primary: string;
}) {
  return (
    <div
      style={{
        borderRadius: 14,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,0.08)",
        background: "rgba(8,12,28,0.55)",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "76px minmax(0,1fr) 76px",
          gap: 0,
          background: "rgba(255,255,255,0.04)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ padding: "8px 10px", textAlign: "center", fontSize: 11, fontWeight: 900, color: "#8fe8ff", textTransform: "uppercase", letterSpacing: 0.6 }}>Legs</div>
        <div style={{ padding: "8px 10px", textAlign: "center", fontSize: 11, fontWeight: 900, color: "#cfd5f6", textTransform: "uppercase", letterSpacing: 0.6 }}>Compétition</div>
        <div style={{ padding: "8px 10px", textAlign: "center", fontSize: 11, fontWeight: 900, color: "#8fe8ff", textTransform: "uppercase", letterSpacing: 0.6 }}>Sets</div>
      </div>

      {presets.map((preset, index) => {
        const active = activePresetId === preset.id;
        const legsLabel = proModeCompactLabel(preset.legMode, preset.legTarget);
        const setsLabel = preset.setTarget > 1 ? proModeCompactLabel(preset.setMode, preset.setTarget) : "—";
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset)}
            style={{
              width: "100%",
              display: "grid",
              gridTemplateColumns: "76px minmax(0,1fr) 76px",
              gap: 0,
              alignItems: "center",
              padding: 0,
              background: active ? "rgba(72,205,255,0.10)" : "transparent",
              border: "none",
              borderTop: index === 0 ? "none" : "1px solid rgba(255,255,255,0.06)",
              cursor: "pointer",
            }}
          >
            <div style={{ padding: "10px 8px", textAlign: "center", fontSize: 12, fontWeight: 900, color: active ? "#f7d774" : "#dfe5ff" }}>{legsLabel}</div>
            <div style={{ padding: "10px 8px", textAlign: "center", fontSize: 12.5, fontWeight: active ? 900 : 800, color: active ? primary : "#edf1ff" }}>{preset.label}</div>
            <div style={{ padding: "10px 8px", textAlign: "center", fontSize: 12, fontWeight: 900, color: active ? "#f7d774" : "#dfe5ff" }}>{setsLabel}</div>
          </button>
        );
      })}
    </div>
  );
}

function computeX01VariantForConfig(participantMode: ParticipantMode, matchMode: MatchModeV3, totalPlayers: number): "solo" | "duo" | "multi" | "team" {
  if (participantMode === "teams" || matchMode === "teams") return "team";
  if (matchMode === "multi" || totalPlayers > 2) return "multi";
  if (totalPlayers === 2) return "duo";
  return "solo";
}

const TEAM_LABELS: Record<TeamId, string> = {
  gold: "Team Gold",
  pink: "Team Pink",
  blue: "Team Blue",
  green: "Team Green",
};

const TEAM_COLORS: Record<TeamId, string> = {
  gold: "#f7c85c",
  pink: "#ff4fa2",
  blue: "#4fc3ff",
  green: "#6dff7c",
};

// ---------- Audio / voix ----------
type VoiceOption = { id: string; label: string };

const VOICE_OPTIONS: VoiceOption[] = [
  { id: "default", label: "Défaut" },
  { id: "female", label: "Voix féminine" },
  { id: "male", label: "Voix masculine" },
  { id: "robot", label: "Voix robot" },
  // AWENA reste une voix dédiée : les 4 profils historiques ci-dessus ne sont pas modifiés.
  { id: "awena", label: "Awena · voix officielle" },
];

type BotLite = {
  id: string;
  name: string;
  avatarDataUrl?: string | null;
  avatarUrl?: string | null;
  avatar?: string | null;
  botLevel?: string; // libellé ("Easy", "Standard", "Pro", "Légende", etc.)
  countryCode?: string | null;
  country?: string | null;
  dartsBrandKey?: ProBotDartsBrandKey | null;
  dartBrandKey?: ProBotDartsBrandKey | null;
};

type ResolvedPlayerPrefs = {
  favX01: X01StartingScore;
  favDoubleOut: boolean;
  ttsVoice: string;
  sfxVolume: number;
};

function normalizeFavX01(input: unknown, fallback: X01StartingScore = 501): X01StartingScore {
  const n = Number(input);
  return START_SCORES.includes(n as X01StartingScore) ? (n as X01StartingScore) : fallback;
}

function normalizeFavDoubleOut(input: unknown, fallback = true): boolean {
  if (typeof input === "boolean") return input;
  if (typeof input === "number") return input !== 0;
  const raw = String(input ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (["false", "0", "off", "no", "non", "simple", "simple-out", "single", "single-out"].includes(raw)) return false;
  if (["true", "1", "on", "yes", "oui", "double", "double-out"].includes(raw)) return true;
  return fallback;
}

function normalizeVoiceId(input: unknown, fallback = "default"): string {
  const raw = String(input ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (["default", "female", "male", "robot", "awena"].includes(raw)) return raw;
  if (raw.includes("fem")) return "female";
  if (raw.includes("male") || raw.includes("masc") || raw.includes("homme")) return "male";
  if (raw.includes("robot")) return "robot";
  return fallback;
}

function normalizeSfxVolumePct(input: unknown, fallback = 80): number {
  const n = Number(input);
  if (!Number.isFinite(n)) return fallback;
  if (n <= 0) return 0;
  if (n >= 100) return 100;
  return Math.round(n);
}

function extractProfilePrefs(profile: any): ResolvedPlayerPrefs {
  const preferences = ((profile as any)?.preferences || {}) as Record<string, any>;
  const privateInfo = ((profile as any)?.privateInfo || {}) as Record<string, any>;
  const merged = { ...preferences, ...privateInfo };

  return {
    favX01: normalizeFavX01(
      merged.favX01 ?? merged.prefX01StartScore ?? merged.defaultX01 ?? merged.startScore,
      501
    ),
    favDoubleOut: normalizeFavDoubleOut(
      merged.favDoubleOut ?? merged.doubleOut ?? merged.outMode,
      true
    ),
    ttsVoice: normalizeVoiceId(
      merged.ttsVoice ?? merged.voiceId ?? merged.voice ?? merged.tts,
      "default"
    ),
    sfxVolume: normalizeSfxVolumePct(merged.sfxVolume ?? merged.volumeSfx ?? merged.sfx ?? merged.volume, 80),
  };
}

function buildDefaultSelectedIds(humans: Profile[], activeProfileId: string | null | undefined): string[] {
  const ordered = Array.isArray(humans) ? humans.slice() : [];
  if (activeProfileId) {
    const idx = ordered.findIndex((p) => p.id === activeProfileId);
    if (idx > 0) {
      const [active] = ordered.splice(idx, 1);
      if (active) ordered.unshift(active);
    }
  }
  if (ordered.length >= 2) return [ordered[0].id, ordered[1].id];
  if (ordered.length === 1) return [ordered[0].id];
  return [];
}


const X01_LAST_SELECTED_PLAYERS_KEY = "dc_x01_v3_last_selected_player_ids";
const X01_PLAYER_USAGE_KEY = "dc_x01_v3_player_usage_counts";

function x01ReadJsonObject(key: string): any {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function x01ReadLastSelectedPlayerIds(): string[] {
  const parsed = x01ReadJsonObject(X01_LAST_SELECTED_PLAYERS_KEY);
  const raw = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.ids) ? parsed.ids : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of raw) {
    const sid = String(id || "").trim();
    if (!sid || seen.has(sid)) continue;
    seen.add(sid);
    out.push(sid);
  }
  return out;
}

function x01ReadPlayerUsageCounts(): Record<string, number> {
  const parsed = x01ReadJsonObject(X01_PLAYER_USAGE_KEY);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(parsed || {})) {
    const id = String(k || "").trim();
    const n = Number(v);
    if (id && Number.isFinite(n) && n > 0) out[id] = n;
  }
  return out;
}

function x01PersistLastSelectedPlayerIds(ids: string[]) {
  try {
    if (typeof window === "undefined") return;
    const clean = (ids || []).map((x) => String(x || "").trim()).filter(Boolean);
    window.localStorage.setItem(X01_LAST_SELECTED_PLAYERS_KEY, JSON.stringify({ ids: clean, ts: Date.now() }));
  } catch {}
}

function x01BumpPlayerUsage(ids: string[]) {
  try {
    recordProfileUsageForMode("x01", ids || [], 1);
  } catch {}
}


function buildLastOrDefaultSelectedIds(humans: Profile[], activeProfileId: string | null | undefined): string[] {
  const available = new Set((Array.isArray(humans) ? humans : []).map((p: any) => String(p?.id || "").trim()).filter(Boolean));
  const recent = x01ReadLastSelectedPlayerIds().filter((id) => available.has(id));
  if (recent.length > 0) return recent;
  return buildDefaultSelectedIds(humans, activeProfileId);
}



function x01ProfileNameKey(value: any): string {
  return String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function x01BuildProfileLookup(profiles: any[] = []) {
  const byId = new Map<string, string>();
  const byName = new Map<string, string>();
  const addId = (raw: any, canonical: string) => {
    const id = String(raw || "").trim();
    if (id && canonical) byId.set(id, canonical);
  };
  for (const p of Array.isArray(profiles) ? profiles : []) {
    const canonical = String(p?.id || p?.profileId || p?.localProfileId || p?.playerId || p?.uid || "").trim();
    if (!canonical) continue;
    [p?.id, p?.profileId, p?.localProfileId, p?.playerId, p?.uid, p?.uuid].forEach((v) => addId(v, canonical));
    const nk = x01ProfileNameKey(p?.name || p?.displayName || p?.label);
    if (nk) byName.set(nk, canonical);
  }
  return { byId, byName };
}

function x01ResolveHistoryPlayerId(raw: any, lookup: { byId: Map<string, string>; byName: Map<string, string> }): string {
  const id = String(raw || "").trim();
  if (!id) return "";
  return lookup.byId.get(id) || lookup.byName.get(x01ProfileNameKey(id)) || id;
}

function x01ExtractPlayerIdsFromHistoryRow(row: any, lookup = x01BuildProfileLookup([])): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (v: any) => {
    const id = x01ResolveHistoryPlayerId(v, lookup);
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  const visitPlayer = (p: any, depth = 0) => {
    if (!p || depth > 4) return;
    if (typeof p === "string" || typeof p === "number") {
      add(p);
      return;
    }
    if (Array.isArray(p)) {
      p.forEach((x) => visitPlayer(x, depth + 1));
      return;
    }
    if (typeof p !== "object") return;

    // Champs d'identité fréquents dans les historiques anciens/nouveaux.
    [
      p.id, p.profileId, p.playerId, p.localProfileId, p.uid, p.uuid,
      p.pid, p.userProfileId, p.ownerProfileId, p.linkedTargetLocalProfileId,
      p.name, p.displayName, p.label,
    ].forEach(add);

    // Parcours ciblé : on évite un scan JSON complet trop coûteux mais on couvre
    // les formes réelles des payloads de match X01 / multi / reprise.
    const nestedKeys = [
      "player", "profile", "participant", "players", "profiles", "participants",
      "teamPlayers", "lineup", "members", "opponents", "scores", "scoreByPlayer",
      "stats", "statsByPlayer", "avg3ByPlayer", "config", "state", "summary",
      "payload", "resume", "game",
    ];
    for (const key of nestedKeys) {
      if (p[key] != null) visitPlayer(p[key], depth + 1);
    }
  };

  const buckets = [
    row?.players,
    row?.participants,
    row?.profiles,
    row?.playerIds,
    row?.profileIds,
    row?.summary?.players,
    row?.summary?.participants,
    row?.summary?.profiles,
    row?.summary?.playerIds,
    row?.summary?.profileIds,
    row?.payload?.players,
    row?.payload?.participants,
    row?.payload?.profiles,
    row?.payload?.playerIds,
    row?.payload?.profileIds,
    row?.payload?.config?.players,
    row?.payload?.config?.participants,
    row?.payload?.config?.profiles,
    row?.payload?.config?.playerIds,
    row?.payload?.config?.profileIds,
    row?.payload?.state?.players,
    row?.payload?.state?.participants,
    row?.resume?.players,
    row?.resume?.participants,
    row?.resume?.config?.players,
    row?.resume?.config?.participants,
    row?.game?.players,
    row?.game?.participants,
  ];
  for (const bucket of buckets) visitPlayer(bucket);

  // Certains historiques n'ont pas de tableau players mais uniquement des maps
  // par id joueur : avg3ByPlayer, statsByPlayer, scoreByPlayer...
  const idMaps = [
    row?.summary?.avg3ByPlayer,
    row?.summary?.statsByPlayer,
    row?.summary?.scoreByPlayer,
    row?.payload?.summary?.avg3ByPlayer,
    row?.payload?.summary?.statsByPlayer,
    row?.payload?.statsByPlayer,
    row?.payload?.scoreByPlayer,
    row?.resume?.statsByPlayer,
    row?.resume?.scoreByPlayer,
  ];
  for (const map of idMaps) {
    if (map && typeof map === "object" && !Array.isArray(map)) {
      Object.keys(map).forEach(add);
    }
  }

  return out;
}

function x01MergePlayerUsageFromHistory(rows: any[], base: Record<string, number> = {}, profiles: any[] = []): Record<string, number> {
  const out: Record<string, number> = { ...(base || {}) };
  const lookup = x01BuildProfileLookup(profiles);
  for (const row of Array.isArray(rows) ? rows : []) {
    // On compte uniquement les lignes qui ressemblent à des matchs réels.
    const kind = String(row?.kind || row?.game?.mode || row?.payload?.kind || row?.payload?.game?.mode || "").toLowerCase();
    const ids = x01ExtractPlayerIdsFromHistoryRow(row, lookup);
    if (!ids.length) continue;
    const weight = kind.includes("x01") || !kind ? 1 : 1;
    for (const id of ids) out[id] = Number(out[id] || 0) + weight;
    const winnerId = row?.winnerId ?? row?.summary?.winnerId ?? row?.payload?.winnerId ?? row?.payload?.summary?.winnerId;
    const wid = x01ResolveHistoryPlayerId(winnerId, lookup);
    if (wid) out[wid] = Number(out[wid] || 0) + 0.25;
  }
  return out;
}

let x01ConfigHistoryUsageRefreshedAt = 0;
const X01_CONFIG_HISTORY_USAGE_TTL_MS = 120_000;

function sortProfilesByUsageThenAlpha(profiles: Profile[], usageCounts: Record<string, number>, activeProfileId?: string | null): Profile[] {
  const usageScore = (p: any) => {
    const ids = [p?.id, p?.profileId, p?.playerId, p?.localProfileId, p?.uid].map((x) => String(x || "").trim()).filter(Boolean);
    let best = 0;
    for (const id of ids) best = Math.max(best, Number(usageCounts?.[id] || 0));
    const fields = [p?.usageCount, p?.useCount, p?.uses, p?.timesUsed, p?.matchCount, p?.matchesCount, p?.matchesPlayed, p?.gamesPlayed, p?.played];
    for (const raw of fields) {
      const n = Number(raw);
      if (Number.isFinite(n)) best = Math.max(best, n);
    }
    return best;
  };
  return (Array.isArray(profiles) ? profiles : []).slice().sort((a: any, b: any) => {
    const ua = usageScore(a);
    const ub = usageScore(b);
    if (ua !== ub) return ub - ua;
    // Si aucune stat d'utilisation n'existe encore, on garde le profil actif devant.
    if (ua === 0 && ub === 0 && activeProfileId) {
      if (String(a?.id) === String(activeProfileId) && String(b?.id) !== String(activeProfileId)) return -1;
      if (String(b?.id) === String(activeProfileId) && String(a?.id) !== String(activeProfileId)) return 1;
    }
    return String(a?.name || a?.label || "").localeCompare(String(b?.name || b?.label || ""), undefined, { sensitivity: "base", numeric: true });
  });
}


function parseX01BotLevelValue(input: any, fallback = 1): number {
  if (typeof input === "number" && Number.isFinite(input)) {
    return Math.max(1, Math.min(5, Math.round(input * 2) / 2));
  }

  const raw = String(input ?? "").trim();
  const value = raw.toLowerCase();
  if (!value) return fallback;

  const fraction = value.match(/(\d+(?:[.,]\d+)?)\s*\/\s*5/);
  if (fraction) {
    const n = Number(String(fraction[1]).replace(",", "."));
    if (Number.isFinite(n)) return Math.max(1, Math.min(5, Math.round(n * 2) / 2));
  }

  const decimal = value.match(/(?:niveau|level|lvl|botlevel|stars?|étoiles?)?\s*(\d+(?:[.,]\d+)?)/);
  if (decimal) {
    const n = Number(String(decimal[1]).replace(",", "."));
    if (Number.isFinite(n) && n >= 1 && n <= 5) return Math.max(1, Math.min(5, Math.round(n * 2) / 2));
  }

  if (value.includes("legend") || value.includes("légende") || value.includes("legende")) return 5;
  if (value.includes("prodige")) return 4.5;
  if (value.includes("pro")) return 4;
  if (value.includes("fort") || value.includes("strong") || value.includes("hard") || value.includes("difficile")) return 3;
  if (value.includes("standard") || value.includes("regular") || value.includes("medium") || value.includes("normal") || value.includes("moyen")) return 2;
  if (value.includes("easy") || value.includes("facile") || value.includes("beginner") || value.includes("débutant") || value.includes("debutant") || value.includes("rookie")) return 1;

  return fallback;
}

function x01BotLevelToStarAvg3d(input: any, fallback = 1): number {
  return Math.round(parseX01BotLevelValue(input, fallback) * 20);
}

function toBotLite(input: any): BotLite {
  return {
    id: String(input?.id || ""),
    name: input?.name || "BOT",
    avatarDataUrl: input?.avatarDataUrl ?? input?.avatarUrl ?? input?.avatar ?? null,
    avatarUrl: input?.avatarUrl ?? input?.avatar ?? null,
    avatar: input?.avatar ?? input?.avatarUrl ?? input?.avatarDataUrl ?? null,
    countryCode: input?.countryCode ?? input?.country_code ?? input?.country ?? null,
    country: input?.country ?? input?.countryCode ?? input?.country_code ?? null,
    botLevel:
      input?.botLevel ??
      input?.levelLabel ??
      input?.levelName ??
      input?.performanceLevel ??
      input?.performance ??
      input?.skill ??
      input?.difficulty ??
      input?.level ??
      "",
  };
}

// -------------------------------------------------------------
// PlayerDartBadge
// - Petit badge "jeu de fléchettes" sous un joueur X01
// - Affiche le set courant (image + nom)
// - 1 clic = passe au suivant
// - Inclut "Aucune" dans la boucle
// - Par défaut : Aucune (PAS de favori implicite)
// -------------------------------------------------------------
type PlayerDartBadgeProps = {
  profileId?: string | null;
  dartSetId?: string | null;
  onChange: (id: string | null) => void;
  compact?: boolean;
  allProfiles?: any[];
  autoOpenToken?: any;
  trainingButton?: boolean;
};

function x01IsFavoriteDartSet(set: any): boolean {
  if (!set) return false;
  return set.isFavorite === true;
}

function sortDartSetsForProfilePicker(list: DartSet[]): DartSet[] {
  return (Array.isArray(list) ? list : [])
    .slice()
    .sort((a: any, b: any) => {
      // Ordre demandé dans X01 :
      // 1) sets privés favoris autorisés
      // 2) sets publics favoris
      // 3) sets privés
      // 4) sets publics
      // puis utilisation, puis alphabétique.
      const privateA = !x01IsPublicDartSet(a) ? 1 : 0;
      const privateB = !x01IsPublicDartSet(b) ? 1 : 0;
      const favA = x01IsFavoriteDartSet(a) ? 1 : 0;
      const favB = x01IsFavoriteDartSet(b) ? 1 : 0;

      const groupA = favA * 2 + privateA;
      const groupB = favB * 2 + privateB;
      if (groupA !== groupB) return groupB - groupA;

      const usageA = Number(a?.usageCount || 0);
      const usageB = Number(b?.usageCount || 0);
      if (usageA !== usageB) return usageB - usageA;

      return String(a?.name || "").localeCompare(String(b?.name || ""), undefined, {
        sensitivity: "base",
        numeric: true,
      });
    });
}

function getDartSetThumbSrc(set: any): string | null {
  if (!set) return null;
  return getDartSetMainImageSrc(set) || getDartSetThumbImageSrc(set) || null;
}

const X01_PLAYER_DARTSET_USAGE_KEY = "dc_x01_player_dartset_usage_v1";

function x01ReadPlayerDartSetUsage(): Record<string, Record<string, number>> {
  try {
    if (typeof window === "undefined") return {};
    const raw = window.localStorage.getItem(X01_PLAYER_DARTSET_USAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function x01WritePlayerDartSetUsage(map: Record<string, Record<string, number>>) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(X01_PLAYER_DARTSET_USAGE_KEY, JSON.stringify(map || {}));
  } catch {}
}

export function x01BumpPlayerDartSetUsage(profileId: string, dartSetId: string | null | undefined) {
  const pid = String(profileId || "").trim();
  const dsid = String(dartSetId || "").trim();
  if (!pid || !dsid) return;
  const map = x01ReadPlayerDartSetUsage();
  const current = map[pid] && typeof map[pid] === "object" ? { ...map[pid] } : {};
  current[dsid] = Number(current[dsid] || 0) + 1;
  map[pid] = current;
  x01WritePlayerDartSetUsage(map);
}

export function x01MostUsedDartSetIdForProfile(profileId: string, allProfiles: any[] = []): string | null {
  const pid = String(profileId || "").trim();
  if (!pid) return null;

  const usage = x01ReadPlayerDartSetUsage();
  const counts = usage[pid] && typeof usage[pid] === "object" ? usage[pid] : {};
  const available = x01GetCachedPickerDartSets(pid, allProfiles);
  const availableIds = new Set((available || []).map((set: any) => String(set?.id || "")).filter(Boolean));

  const favorite = getFavoriteDartSetForProfile(pid);
  const visibleFavorite = favorite && available.find(set => x01DartSetMatchesId(set, favorite.id));
  if (visibleFavorite) return String(visibleFavorite.id);

  const best = Object.entries(counts)
    .filter(([id]) => availableIds.has(String(id)))
    .sort((a: any, b: any) => Number(b[1] || 0) - Number(a[1] || 0))[0];
  if (best?.[0]) return String(best[0]);

  return null;
}

function x01DartSetMatchesId(set: any, id: any): boolean {
  const wanted = String(id || "").trim();
  if (!wanted || !set) return false;
  const ids = [
    set?.id, set?.dartSetId, set?.setId, set?.linkedSourceDartSetId, set?.sourceDartSetId,
    ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []),
    ...(Array.isArray(set?.aliasIds) ? set.aliasIds : []),
  ].map((value) => String(value || "").trim()).filter(Boolean);
  return ids.includes(wanted);
}

function x01GetDartSetByIdLoose(id: any): any | null {
  const wanted = String(id || "").trim();
  if (!wanted) return null;
  try {
    return (getAllDartSets() || []).find((set: any) => x01DartSetMatchesId(set, wanted)) || null;
  } catch {
    return null;
  }
}

function x01GetProfileCountryRaw(profile: any): string {
  const candidates = [
    profile?.countryCode,
    profile?.country_code,
    profile?.country,
    profile?.countryName,
    profile?.nation,
    profile?.nationality,
    profile?.privateInfo?.countryCode,
    profile?.privateInfo?.country_code,
    profile?.privateInfo?.country,
    profile?.privateInfo?.countryName,
    profile?.private_info?.countryCode,
    profile?.private_info?.country_code,
    profile?.private_info?.country,
    profile?.private_info?.countryName,
    profile?.preferences?.countryCode,
    profile?.preferences?.country_code,
    profile?.preferences?.country,
    profile?.profile?.countryCode,
    profile?.profile?.country_code,
    profile?.profile?.country,
    profile?.profile?.privateInfo?.country,
    profile?.profile?.private_info?.country,
  ];
  for (const value of candidates) {
    const raw = String(value || "").trim();
    if (raw) return raw;
  }
  return "";
}

function x01CountryRawToIso2(value: any): string {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const normalizedAssetCode = normalizeCountryAssetCode(raw);
  if (/^(?:[A-Z]{2}|ENG|SCO|WAL)$/.test(normalizedAssetCode)) return normalizedAssetCode;

  const chars = Array.from(raw);
  if (chars.length === 2) {
    const a = chars[0].codePointAt(0) || 0;
    const b = chars[1].codePointAt(0) || 0;
    if (a >= 0x1f1e6 && a <= 0x1f1ff && b >= 0x1f1e6 && b <= 0x1f1ff) {
      return String.fromCharCode(65 + a - 0x1f1e6, 65 + b - 0x1f1e6);
    }
  }

  const key = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
  const mapped = (COUNTRY_NAME_TO_CODE as any)?.[key];
  if (mapped) return String(mapped).toUpperCase().slice(0, 2);

  try {
    const emoji = getCountryFlag(raw);
    return x01CountryRawToIso2(emoji);
  } catch {
    return "";
  }
}

function x01GetProfileCountryCode(profile: any): string {
  return x01CountryRawToIso2(x01GetProfileCountryRaw(profile));
}

function x01GetProfileCountryFlag(profile: any): string {
  const raw = x01GetProfileCountryRaw(profile);
  try {
    return getCountryFlag(String(raw || ""));
  } catch {
    return "";
  }
}

function x01GetProfileCountryFlagSrc(profile: any): string {
  const code = x01GetProfileCountryCode(profile);
  try {
    return code ? (getCountryFlagSrc(code) || "") : "";
  } catch {
    return "";
  }
}

function X01CountryFlagBadge({ profile, accent, size = 30, style = {} }: { profile: any; accent: string; size?: number; style?: React.CSSProperties }) {
  const raw = x01GetProfileCountryRaw(profile);
  const src = x01GetProfileCountryFlagSrc(profile);
  const fallback = x01GetProfileCountryFlag(profile);
  if (!src && !fallback) return null;
  return (
    <span
      title={raw || undefined}
      aria-label="Pays du joueur"
      style={{
        position: "absolute",
        right: 8,
        bottom: 6,
        zIndex: 7,
        width: size,
        height: size,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        background: "rgba(3,8,18,.96)",
        border: `1px solid ${accent}`,
        boxShadow: `0 0 10px ${accent}66, 0 8px 18px rgba(0,0,0,.42)`,
        overflow: "hidden",
        color: "#fff",
        fontSize: Math.max(10, Math.round(size * 0.42)),
        fontWeight: 950,
        lineHeight: 1,
        ...style,
      }}
    >
      {src ? (
        <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
      ) : (
        <span style={{ lineHeight: 1 }}>{fallback}</span>
      )}
    </span>
  );
}

function ProBotDartsBrandBadge({ bot, accent }: { bot: any; accent: string }) {
  const logo = getProBotDartsBrandLogo(bot);
  const label = getProBotDartsBrandLabel(bot);
  if (!logo) return null;
  return (
    <span
      title={label || undefined}
      aria-label={label ? `Marque de fléchettes ${label}` : "Marque de fléchettes"}
      style={{
        position: "absolute",
        left: 8,
        bottom: 6,
        zIndex: 7,
        width: 42,
        height: 30,
        borderRadius: 10,
        display: "grid",
        placeItems: "center",
        padding: "4px 5px",
        boxSizing: "border-box",
        background: "linear-gradient(180deg, rgba(9,14,27,.98), rgba(2,6,15,.98))",
        border: `1px solid ${accent}`,
        boxShadow: `0 0 10px ${accent}55, 0 8px 18px rgba(0,0,0,.42)`,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <img
        src={logo}
        alt=""
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />
    </span>
  );
}

function x01ProfileStarValue(profile: any): number {
  const candidates = [
    profile?.profileStarring,
    profile?.profileStars,
    profile?.profileStarRating,
    profile?.starring,
    profile?.stars,
    profile?.levelStars,
    profile?.botLevel,
    profile?.stats?.profileStarring,
    profile?.stats?.profileStars,
    profile?.stats?.stars,
    profile?.stats?.levelStars,
    profile?.stats?.x01?.profileStarring,
    profile?.stats?.x01?.stars,
    profile?.x01?.profileStarring,
    profile?.x01?.stars,
    profile?.privateInfo?.profileStarring,
    profile?.privateInfo?.profileStars,
    profile?.privateInfo?.stars,
    profile?.privateInfo?.levelStars,
    profile?.private_info?.profileStarring,
    profile?.private_info?.profileStars,
    profile?.private_info?.stars,
    profile?.private_info?.levelStars,
    profile?.preferences?.profileStarring,
    profile?.preferences?.profileStars,
    profile?.preferences?.stars,
    profile?.profile?.profileStarring,
    profile?.profile?.profileStars,
    profile?.profile?.stars,
    profile?.profile?.stats?.profileStarring,
    profile?.profile?.stats?.stars,
    profile?.profile?.privateInfo?.profileStarring,
    profile?.profile?.private_info?.profileStarring,
    profile?.x01ProfileStarring,
    profile?.dartsProfileStarring,
    profile?.stats?.darts?.profileStarring,
    profile?.stats?.darts?.stars,
    profile?.x01Stats?.profileStarring,
    profile?.x01Stats?.stars,
    profile?.privateInfo?.x01ProfileStarring,
    profile?.privateInfo?.dartsProfileStarring,
    profile?.private_info?.x01ProfileStarring,
    profile?.preferences?.x01ProfileStarring,
  ];
  for (const raw of candidates) {
    const value = parseX01BotLevelValue(raw, 0);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

function x01ProfileIdentityKeysForStars(profile: any): string[] {
  return sharedX01ProfileIdentityKeys(profile);
}

function x01ProfileStatsQuality(stats: any): number {
  if (!stats || typeof stats !== "object") return 0;
  return (
    Number(stats.avg3 ?? stats.avg3d ?? stats.avg3D ?? 0) +
    Number(stats.games ?? stats.matches ?? stats.sessions ?? 0) * 3 +
    Number(stats.darts ?? stats.totalDarts ?? 0) / 20 +
    Number(stats.bestVisit ?? stats.best_visit ?? 0) / 10 +
    Number(stats.bestCheckout ?? stats.bestCO ?? stats.best_checkout ?? 0) / 10
  );
}

function x01PickBestProfileStats(...items: any[]) {
  let best: any = null;
  let bestQuality = -1;
  for (const item of items) {
    const q = x01ProfileStatsQuality(item);
    if (q > bestQuality) {
      best = item;
      bestQuality = q;
    }
  }
  return bestQuality > 0 ? best : null;
}

function x01ReadQuickStatsFromLocalStorage(profile: any): any | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage?.getItem("dc-quick-stats");
    if (!raw) return null;
    const bag = JSON.parse(raw);
    for (const id of x01ProfileIdentityKeysForStars(profile)) {
      if (bag?.[id]) return bag[id];
    }
    return null;
  } catch {
    return null;
  }
}

async function x01LoadBestProfileStatsForStars(id: string, profile?: any) {
  return loadX01ProfileStatsForStarring(id, profile);
}

function x01NumberFromAny(value: any): number {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function x01ProfileStarRenderData(profile: any, statsById: Record<string, any> = {}): { avg3d?: number; level?: number } | null {
  const sharedStar = getX01ProfileStarData(profile, statsById);
  if (sharedStar?.kind === "avg3d") return { avg3d: sharedStar.value };
  if (sharedStar?.kind === "level") return { level: sharedStar.value };
  const avgCandidates: any[] = [
    profile?.stats?.x01?.avg3d,
    profile?.stats?.x01?.avg3D,
    profile?.x01?.avg3d,
    profile?.x01?.avg3D,
    profile?.x01Stats?.avg3,
    profile?.x01Stats?.avg3d,
    profile?.x01Stats?.avg3D,
    profile?.darts?.avg3,
    profile?.darts?.avg3d,
    profile?.darts?.avg3D,
    profile?.stats?.darts?.avg3,
    profile?.stats?.darts?.avg3d,
    profile?.stats?.darts?.avg3D,
  ];
  const quickStats = x01ReadQuickStatsFromLocalStorage(profile);
  if (quickStats) avgCandidates.push(quickStats?.avg3, quickStats?.avg3d, quickStats?.avg3D, quickStats?.average3Darts);

  for (const id of x01ProfileIdentityKeysForStars(profile)) {
    const s = statsById[id] || {};
    avgCandidates.push(
      s?.avg3,
      s?.avg3d,
      s?.avg3D,
      s?.average3Darts,
      s?.average3D,
      s?.x01?.avg3,
      s?.x01?.avg3d,
      s?.x01?.avg3D,
      s?.summary?.avg3,
      s?.summary?.avg3d,
      s?.stats?.avg3,
      s?.stats?.avg3d,
    );
  }

  // Certaines stats X01 remontent avec une clé de profil différente selon
  // l'écran (profil local, profil online associé, alias legacy). Si les IDs
  // directs ne matchent pas, on tente un rapprochement souple par nom avant
  // de conclure qu'il n'y a pas de niveau à afficher.
  const normalizedName = x01NormText(profile?.name || profile?.displayName || profile?.nickname || profile?.playerName);
  if (normalizedName) {
    for (const row of Object.values(statsById || {})) {
      const r: any = row || {};
      const rowName = x01NormText(r?.name || r?.displayName || r?.nickname || r?.playerName || r?.profileName);
      if (rowName && rowName === normalizedName) {
        avgCandidates.push(r?.avg3, r?.avg3d, r?.avg3D, r?.average3Darts, r?.x01?.avg3, r?.x01?.avg3d);
      }
    }
  }

  const avgValues = avgCandidates
    .map((raw) => x01NumberFromAny(raw))
    .filter((avg3d) => Number.isFinite(avg3d) && avg3d > 0 && avg3d <= 180);
  if (avgValues.length) return { avg3d: Math.max(...avgValues) };
  const level = x01ProfileStarValue(profile);
  return level > 0 ? { level } : null;
}

function x01AutoBalanceLevelForProfile(profile: any, statsById: Record<string, any> = {}): number {
  const clamp = (value: number) => Math.max(0.5, Math.min(5, Math.round(value * 2) / 2));
  const star = x01ProfileStarRenderData(profile, statsById);
  if (star?.level && Number.isFinite(Number(star.level))) return clamp(Number(star.level));
  if (star?.avg3d && Number.isFinite(Number(star.avg3d))) return clamp(Number(star.avg3d) / 20);
  const fallback = playerBalanceLevel(profile);
  return fallback > 0 ? clamp(fallback) : 2.5;
}

function x01NormId(value: any): string {
  return String(value || "").trim();
}

function x01NormText(value: any): string {
  return String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function x01IsGlobalOwnerId(value: any): boolean {
  const id = x01NormText(value);
  return !id || ["global", "public", "shared", "all", "default", "library", "bibliotheque", "commun", "common"].includes(id);
}

function x01ScopeFlag(set: any): string {
  return x01NormText(set?.scope || set?.visibility || set?.access || set?.sharing || set?.shareScope || "");
}

function x01OwnerIds(set: any): string[] {
  const raw = [
    set?.profileId,
    set?.profile_id,
    set?.ownerProfileId,
    set?.localProfileId,
    set?.linkedTargetLocalProfileId,
    set?.privateProfileId,
    set?.targetLocalProfileId,
    set?.targetProfileId,
  ];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    const id = x01NormId(v);
    if (!id || x01IsGlobalOwnerId(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}


function x01GetDartSetOwnerProfile(set: any, allProfiles: any[] = []): any | null {
  if (!set || x01IsPublicDartSet(set)) return null;
  const owners = x01OwnerIds(set);
  if (!owners.length) return null;

  const profiles = Array.isArray(allProfiles) ? allProfiles : [];
  for (const ownerId of owners) {
    const ownerKey = x01NormId(ownerId);
    const found = profiles.find((p: any) => {
      const values = [p?.id, p?.profileId, p?.localProfileId, p?.playerId, p?.uid, p?.uuid];
      return values.some((v) => x01NormId(v) === ownerKey);
    });
    if (found) return found;
  }

  // Fallback minimal : permet quand même d'afficher une pastille avec initiale
  // si le profil complet n'est pas encore chargé dans la liste locale.
  return { id: owners[0], name: "" };
}

function x01ProfileIdentitySet(profileId: string, allProfiles: any[] = []): Set<string> {
  const ids = new Set<string>();
  const add = (v: any) => {
    const id = x01NormId(v);
    if (id && !x01IsGlobalOwnerId(id)) ids.add(id);
  };
  add(profileId);
  const pid = x01NormId(profileId);
  for (const p of Array.isArray(allProfiles) ? allProfiles : []) {
    const values = [p?.id, p?.profileId, p?.localProfileId, p?.playerId, p?.uid, p?.uuid];
    if (values.map(x01NormId).includes(pid)) values.forEach(add);
  }
  return ids;
}

function x01KnownProfileIds(allProfiles: any[] = []): Set<string> {
  const ids = new Set<string>();
  const add = (v: any) => {
    const id = x01NormId(v);
    if (id && !x01IsGlobalOwnerId(id)) ids.add(id);
  };
  for (const p of Array.isArray(allProfiles) ? allProfiles : []) {
    [p?.id, p?.profileId, p?.localProfileId, p?.playerId, p?.uid, p?.uuid].forEach(add);
  }
  return ids;
}

function x01HasExplicitPrivateTarget(set: any): boolean {
  return Boolean(x01NormId(set?.privateProfileId || set?.linkedTargetLocalProfileId || set?.targetLocalProfileId || set?.targetProfileId));
}

function x01HasConcreteOwnerValue(value: any): boolean {
  return x01NormId(value).length > 0;
}

function x01IsExplicitPublic(set: any): boolean {
  const flag = x01ScopeFlag(set);

  // PRIORITÉ ABSOLUE AU PUBLIC EXPLICITE.
  // Des anciennes sauvegardes ont gardé private=true/privateProfileId sur des
  // sets repassés en public. Si on relit ces vieux champs avant le public, X01
  // cache les publics pour les joueurs qui n'ont pas de privé.
  if (flag === "public" || flag === "global" || flag === "shared" || flag === "all") return true;
  if (set?.isPublic === true || set?.public === true || set?.shared === true) return true;

  const ownerValues = [set?.profileId, set?.ownerProfileId, set?.localProfileId, set?.profile_id];
  const hasAnyConcreteOwner = ownerValues.some((v) => x01HasConcreteOwnerValue(v) && !x01IsGlobalOwnerId(v));
  const hasGlobalOrEmptyOwner = !hasAnyConcreteOwner;

  // CORRECTION CIBLÉE : dans tes données actuelles, les publics créés dans
  // MES FLÉCHETTES peuvent rester marqués private=true/scope=private après
  // édition, MAIS sans propriétaire concret. Pour X01, sans propriétaire concret
  // = bibliothèque publique visible par tous. On garde l'exclusion si le set a
  // une cible privée explicite.
  if (hasGlobalOrEmptyOwner && !x01HasExplicitPrivateTarget(set)) return true;

  return false;
}

function x01IsExplicitPrivate(set: any): boolean {
  // IMPORTANT : PUBLIC gagne toujours sur les vieux flags legacy private/isPrivate.
  // Plusieurs versions précédentes ont laissé privateProfileId/private=true sur
  // des sets repassés en public, ce qui cachait tous les publics dans X01.
  if (x01IsExplicitPublic(set)) return false;
  const flag = x01ScopeFlag(set);
  return flag === "private" || flag === "prive" || flag === "privé" || set?.isPrivate === true || set?.private === true || x01HasExplicitPrivateTarget(set);
}

function x01IsPublicDartSet(set: any): boolean {
  // Public uniquement si le set le dit explicitement, ou si son propriétaire
  // legacy est global/public. Un custom sans owner clair ne devient plus public :
  // c'est exactement le cas qui faisait apparaître The Nuke chez Chevroute/Lehna.
  if (x01IsExplicitPublic(set)) return true;
  const hasPrivateMarker = x01IsExplicitPrivate(set) || x01HasExplicitPrivateTarget(set);
  if (hasPrivateMarker) return false;
  const ownerValues = [set?.profileId, set?.ownerProfileId, set?.localProfileId, set?.profile_id];
  return ownerValues.some((v) => x01HasConcreteOwnerValue(v) && x01IsGlobalOwnerId(v));
}

function x01DartSetMatchesProfile(set: any, profileId: string, allProfiles: any[] = []): boolean {
  const ids = x01ProfileIdentitySet(profileId, allProfiles);
  if (!ids.size || !set) return false;
  const owners = x01OwnerIds(set);
  // Un set privé sans propriétaire explicite ne doit pas devenir visible pour tout le monde.
  if (!owners.length) return false;
  return owners.some((id) => ids.has(id));
}

function x01DartSetSelectableForProfile(set: any, profileId: string, allProfiles: any[] = []): boolean {
  if (!set) return false;

  // RÈGLE FINALE X01 :
  // - PUBLIC = visible pour tous, même si des vieux champs privateProfileId/private
  //   sont encore stockés sur l'objet après une ancienne édition.
  // - PRIVÉ = visible uniquement pour le profil propriétaire.
  // L'erreur précédente était le "&& !x01HasExplicitPrivateTarget(set)" :
  // il cachait les sets publics qui portaient encore un champ privé legacy.
  if (x01IsPublicDartSet(set)) return true;

  const owners = x01OwnerIds(set);
  const profileIds = x01ProfileIdentitySet(profileId, allProfiles);
  const knownIds = x01KnownProfileIds(allProfiles);
  const ownerMatchesProfile = owners.some((id) => profileIds.has(id));

  const ownerIsKnownProfile = owners.some((id) => knownIds.has(id));
  if (x01IsExplicitPrivate(set) || ownerIsKnownProfile) return ownerMatchesProfile;

  // Données anciennes non publiques avec propriétaire inconnu : on ne les étend plus
  // à tous les joueurs. Les vrais publics passent déjà par x01IsPublicDartSet().
  return false;
}

function x01DartSetVisualScore(set: any): number {
  if (!set) return 0;
  const candidates = [
    set?.photoThumbDataUrl, set?.thumbDataUrl, set?.thumbImageDataUrl,
    set?.photoDataUrl, set?.mainImageDataUrl, set?.imageDataUrl, set?.dartSetImageDataUrl,
    set?.thumbImageUrl, set?.mainImageUrl,
  ];
  let score = 0;
  for (const raw of candidates) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) continue;
    if (/^data:image\//i.test(value)) score = Math.max(score, 1_000_000 + Math.min(value.length, 500_000));
    else if (/^blob:/i.test(value)) score = Math.max(score, 900_000);
    else if (/^\/assets\/|^\/images\/|^\.\.?\//i.test(value)) score = Math.max(score, 800_000);
    else score = Math.max(score, 300_000);
  }
  if (set?.mainImageAssetId || set?.thumbImageAssetId || set?.photoAssetId) score += 250_000;
  score += Math.min(100_000, Number(set?.mediaUpdatedAt || set?.updatedAt || 0) / 10_000_000);
  return score;
}

function x01DedupeDartSets(list: DartSet[]): DartSet[] {
  const out: DartSet[] = [];
  const indexByKey = new Map<string, number>();
  for (const set of Array.isArray(list) ? list : []) {
    const id = String((set as any)?.id || "").trim();
    const key = id || `${String((set as any)?.name || "").trim().toLowerCase()}|${String((set as any)?.mainImageUrl || (set as any)?.thumbImageUrl || "")}`;
    if (!key) continue;
    const existingIndex = indexByKey.get(key);
    if (existingIndex == null) {
      indexByKey.set(key, out.length);
      out.push(set);
      continue;
    }
    // Plusieurs sources X01 peuvent renvoyer le même ID. On garde la version
    // qui possède le visuel le plus riche/récent au lieu de conserver le premier
    // objet legacy dont l'URL peut être cassée.
    const existing = out[existingIndex] as any;
    if (x01DartSetVisualScore(set) > x01DartSetVisualScore(existing)) {
      out[existingIndex] = set;
    }
  }
  return out;
}


let x01DartSetPickerCache: { version: string; byProfile: Record<string, DartSet[]> } | null = null;
let x01DartSetPickerRevision = 1;

function x01InvalidateDartSetPickerCache() {
  x01DartSetPickerRevision += 1;
  x01DartSetPickerCache = null;
}

// PERF V70 : l'ancienne version lisait la valeur complète dc_dart_sets_v1 dans
// localStorage à CHAQUE badge joueur. Cette clé peut contenir plusieurs photos
// base64 compressées et la lecture synchrone bloquait le thread UI. Le cache est
// maintenant invalidé par événements, sans relire des mégaoctets sur le clic.
try {
  if (typeof window !== "undefined" && !(window as any).__mscX01DartSetCacheEventsV70) {
    (window as any).__mscX01DartSetCacheEventsV70 = true;
    for (const event of ["dc-dartsets-updated","dc-profiles-updated","dc-background-restore-finished","dc-user-media-restored"]) window.addEventListener(event, x01InvalidateDartSetPickerCache as EventListener);
    window.addEventListener("storage", ((event: StorageEvent) => {
      const key = String(event?.key || "");
      if (key === "dc_dart_sets_v1" || key === "dc_dart_sets_v1_meta") {
        x01InvalidateDartSetPickerCache();
      }
    }) as EventListener);
  }
} catch {}

function x01DartSetStorageVersion(): string {
  return String(x01DartSetPickerRevision);
}

function x01DartSetVisualSignature(list: DartSet[]): string {
  return (Array.isArray(list) ? list : []).map((set: any) => {
    const compact = (value: any) => {
      const raw = typeof value === "string" ? value : "";
      if (!raw) return "0";
      return `${raw.length}:${raw.slice(0, 20)}:${raw.slice(-20)}`;
    };
    return [
      String(set?.id || ""),
      String(set?.mediaUpdatedAt || set?.updatedAt || 0),
      String(set?.kind || ""),
      String(set?.name || ""), String(set?.weightGrams ?? ""), String(set?.brand || ""), String(set?.scope || ""), String(set?.profileId || ""), String(Boolean(set?.isFavorite)),
      compact(set?.mainImageUrl),
      compact(set?.thumbImageUrl),
      compact(set?.photoDataUrl),
      compact(set?.mainImageDataUrl),
      compact(set?.photoThumbDataUrl),
      String(set?.mainImageAssetId || set?.photoAssetId || set?.thumbImageAssetId || ""),
    ].join("~");
  }).join("|");
}
export function x01GetCachedPickerDartSets(profileId: string, allProfiles: any[] = []): DartSet[] {
  const pid = String(profileId || "").trim();
  const version = x01DartSetStorageVersion();
  if (!x01DartSetPickerCache || x01DartSetPickerCache.version !== version) {
    x01DartSetPickerCache = { version, byProfile: {} };
  }
  const cacheKey = JSON.stringify([pid, [...x01ProfileIdentitySet(pid,allProfiles)].sort()]);
  if (!x01DartSetPickerCache.byProfile[cacheKey]) {
    // Cache PAR PROFIL + invalidation par contenu localStorage : le changement
    // public/privé/favori est donc visible immédiatement dans X01, même si
    // l'évènement dc-dartsets-updated n'a pas été reçu par cette page.
    // Source robuste du sélecteur X01 :
    // 1) TOUS les sets publics réellement présents dans MES FLÉCHETTES, même si
    //    le store legacy ne les remonte pas via getPublicDartSetsForSelector().
    // 2) Les sets privés du profil demandé uniquement.
    // On ne modifie pas la règle propriétaire : le filtre final garde les privés
    // exclusifs au joueur, mais les publics passent enfin pour tout le monde.
    const allSelectable = getAllSelectableDartSets() || [];
    const allPublics = (allSelectable as any[]).filter((set: any) => x01IsPublicDartSet(set));
    const ownerSets = allSelectable.filter(set=>x01DartSetSelectableForProfile(set,pid,allProfiles));
    const officialSets = getDartSetsForProfile(pid) || [];
    const officialFavorites = getFavoriteDartSetForProfile(pid);
    x01DartSetPickerCache.byProfile[cacheKey] = x01DedupeDartSets([
      ...(getPublicDartSetsForSelector() || []),
      ...allPublics,
      ...ownerSets,
      ...officialSets,
    ] as any).filter((set: any) => officialSets.some(official => x01DartSetMatchesId(set, official.id)) || x01DartSetSelectableForProfile(set, pid, allProfiles))
      .map(set => ({ ...set, isFavorite: Boolean(officialFavorites && x01DartSetMatchesId(set, officialFavorites.id)) }));
  }
  return x01DartSetPickerCache.byProfile[cacheKey] || [];
}

export const PlayerDartBadge: React.FC<PlayerDartBadgeProps> = ({
  profileId,
  dartSetId,
  onChange,
  compact = false,
  allProfiles = [],
  autoOpenToken,
  trainingButton = false,
}) => {
  const { theme, palette } = useTheme() as any;
  const { lang } = useLang() as any;
  const primary = (theme?.primary || palette?.primary || "#f5c35b") as string;

  const [sets, setSets] = React.useState<DartSet[]>([]);
  const [open, setOpen] = React.useState(false);
  const [recoveryCandidates,setRecoveryCandidates] = React.useState<DartSet[] | null>(null);
  const [recoveryMessage,setRecoveryMessage] = React.useState("");
  React.useEffect(()=>{setRecoveryCandidates(null);setRecoveryMessage("");},[profileId,open]);
  const lastAutoOpenTokenRef = React.useRef<any>(null);

  const reloadSets = React.useCallback(() => {
    if (!profileId) {
      setSets([]);
      return;
    }
    // Source finale du sélecteur :
    // - publics reconstruits par le store = visibles pour tous ;
    // - privés retournés par getDartSetsForProfile = uniquement propriétaire.
    // On garde le filtre X01 en sécurité, mais le store fait maintenant la
    // séparation stricte public/privé à la source.
    const all = x01GetCachedPickerDartSets(String(profileId || ""), allProfiles);
    const library = all;

    try {
      if (typeof window !== "undefined" && (window as any).__DARTSETS_DEBUG === true) {
        console.info("[DartSetsDiag:X01Picker] reload", {
          profileId,
          libraryCount: library.length,
          count: all.length,
          publicCount: all.filter((x: any) => x01IsPublicDartSet(x) && !x01IsExplicitPrivate(x)).length,
          privateCount: all.filter((x: any) => x01IsExplicitPrivate(x)).length,
          names: all.map((x: any) => `${x?.name || "SET"}:${x?.scope || "?"}:${x?.profileId || "?"}`).slice(0, 20),
        });
      }
    } catch {}
    const nextSets = sortDartSetsForProfilePicker(all);
    setSets((prev) => {
      // Ne compare plus uniquement les IDs : une photo de dartset peut être créée,
      // restaurée ou remplacée sans changer d'ID. L'ancien code conservait alors
      // l'objet X01 obsolète et son ancienne URL cassée jusqu'au redémarrage.
      const before = x01DartSetVisualSignature(prev || []);
      const after = x01DartSetVisualSignature(nextSets);
      return before === after ? prev : nextSets;
    });
  }, [profileId, allProfiles]);

  React.useEffect(() => {
    reloadSets();
  }, [reloadSets]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onUpdated = () => { x01InvalidateDartSetPickerCache(); reloadSets(); };
    const events = ["dc-dartsets-updated", "dc-profiles-updated", "dc-background-restore-finished", "dc-user-media-restored", "focus", "pageshow", "storage"];
    events.forEach(e => window.addEventListener(e, onUpdated));
    return () => events.forEach(e => window.removeEventListener(e, onUpdated));
  }, [reloadSets]);

  React.useEffect(() => {
    if (!profileId || autoOpenToken == null) return;
    if (lastAutoOpenTokenRef.current === autoOpenToken) return;
    lastAutoOpenTokenRef.current = autoOpenToken;

    // PERF V74 : ouvrir d'abord le modal, puis rafraîchir la bibliothèque.
    // Le clic joueur ne doit jamais attendre le tri/dédoublonnage de tous les sets.
    setOpen(true);
    const cancelIdle = scheduleRuntimeIdle(() => reloadSets(), {
      timeoutMs: 1_500,
      fallbackDelayMs: 40,
    });
    return () => cancelIdle();
  }, [profileId, autoOpenToken, reloadSets]);

  const hasProfile = !!profileId;
  const noneLabel = pickLegacyLocalizedText(lang, "Aucun set", "No set", "Ningún set");
  const chooseLabel = pickLegacyLocalizedText(lang, "Choix SET", "SET choice", "Elegir SET");
  const titleLabel = pickLegacyLocalizedText(lang, "Choisir un set", "Choose dart set", "Elegir un set de dardos");

  // Ordre demandé : favoris d'abord, puis nombre d'utilisation, puis alphabetique.
  const orderedSets: DartSet[] = React.useMemo(() => sortDartSetsForProfilePicker(sets || []), [sets]);
  const selectedSet = React.useMemo(() => {
    const fromPicker = orderedSets.find((s: any) => x01DartSetMatchesId(s, dartSetId)) || null;
    const canonical = fromPicker && dartSetId ? x01GetDartSetByIdLoose(dartSetId) : null;
    if (!fromPicker) return canonical;
    if (!canonical) return fromPicker;
    return x01DartSetVisualScore(canonical) > x01DartSetVisualScore(fromPicker) ? canonical : fromPicker;
  }, [orderedSets, dartSetId]);

  // FIX V73 : un seul pipeline image. V72 lançait une résolution IDB/R2 ici PUIS
  // DartSetImage relançait sa propre résolution, soit deux chaînes asynchrones par
  // joueur sélectionné. En plus, une vieille URL /media truthy pouvait couper la
  // recherche avant le R2. DartSetImage est désormais l'unique source de rendu et
  // sait relancer le coffre média après un vrai onError.

  const selectSet = (id: string | null) => {
    onChange(id);
    setOpen(false);
  };

  if (!hasProfile) return null;
  const compactEmpty = compact && !selectedSet;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          // Réponse visuelle immédiate. La liste est déjà en cache dans la majorité
          // des cas ; son éventuel refresh se fait juste après l'ouverture.
          setOpen(true);
          scheduleRuntimeIdle(() => reloadSets(), {
            timeoutMs: 1_500,
            fallbackDelayMs: 40,
          });
        }}
        className={trainingButton ? "mssTrainingDartsetButton" : undefined}
        aria-label={trainingButton ? "DARTSET" : chooseLabel}
        title={titleLabel}
        style={{
          position: compact ? "absolute" : "relative",
          left: compact ? 8 : undefined,
          bottom: compact ? 6 : undefined,
          zIndex: compact ? 4 : undefined,
          marginTop: compact ? 0 : 6,
          alignSelf: "center",
          padding: compact ? 0 : "7px 12px",
          width: compact ? 30 : undefined,
          height: compact ? 30 : undefined,
          borderRadius: 999,
          border: `1px solid ${selectedSet ? primary : "rgba(255,255,255,.14)"}`,
          background: selectedSet
            ? `radial-gradient(circle at 0% 0%, ${primary}44, rgba(8,8,20,.96))`
            : "rgba(10,11,22,.92)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 0 : 7,
          color: selectedSet ? "#fff" : "rgba(255,255,255,.86)",
          fontSize: 10,
          fontWeight: 900,
          letterSpacing: 0.45,
          textTransform: "uppercase",
          minWidth: compact ? 30 : 98,
          maxWidth: compact ? 30 : 108,
          overflow: "hidden",
          cursor: "pointer",
          pointerEvents: undefined,
          opacity: compactEmpty ? 0.78 : 1,
          boxShadow: selectedSet ? `0 0 14px ${primary}55` : "0 0 10px rgba(0,0,0,.55)",
        }}
      >
        {selectedSet ? (
          <span
            style={{
              width: compact ? 24 : 30,
              height: compact ? 24 : 30,
              borderRadius: "50%",
              overflow: "hidden",
              border: `1px solid ${primary}`,
              boxShadow: `0 0 10px ${primary}66`,
              display: "inline-grid",
              placeItems: "center",
              flex: "0 0 auto",
              background: "rgba(0,0,0,.6)",
            }}
          >
            <DartSetImage
              set={selectedSet}
              preferThumb
              alt=""
              loading="eager"
              recovery="full"
              fallback={<span style={{ fontSize: 13, lineHeight: 1 }}>🎯</span>}
              style={{
                width: "100%",
                height: "100%",
                objectFit: (selectedSet as any)?.kind === "photo" ? "cover" : "contain",
              }}
            />
          </span>
        ) : compact ? (
          <span style={{ fontSize: 14, lineHeight: 1, color: primary, fontWeight: 1000 }}>🎯</span>
        ) : (
          <span style={{ fontSize: 13, lineHeight: 1 }}>+</span>
        )}
        {compact ? null : <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{trainingButton ? "DARTSET" : selectedSet ? "SET" : chooseLabel}</span>}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,.68)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(92vw, 430px)",
              maxHeight: "78vh",
              overflow: "hidden",
              borderRadius: 24,
              border: `1px solid ${primary}66`,
              background: "linear-gradient(180deg, rgba(16,18,32,.98), rgba(5,6,13,.98))",
              boxShadow: `0 0 34px ${primary}44, 0 24px 70px rgba(0,0,0,.75)`,
              padding: 14,
              color: "#fff",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
              <div style={{ color: primary, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", fontSize: 15 }}>
                {titleLabel}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  border: "1px solid rgba(255,255,255,.16)",
                  background: "rgba(255,255,255,.06)",
                  color: "#fff",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 10,
                maxHeight: "calc(78vh - 86px)",
                overflowY: "auto",
                paddingRight: 2,
              }}
              className="dc-scroll-thin"
            >
              <button
                type="button"
                onClick={() => selectSet(null)}
                style={{
                  borderRadius: 18,
                  border: !selectedSet ? `2px solid ${primary}` : "1px solid rgba(255,255,255,.12)",
                  background: !selectedSet ? `radial-gradient(circle at 50% 0%, ${primary}30, rgba(12,13,23,.98))` : "rgba(255,255,255,.04)",
                  color: "#fff",
                  minHeight: 106,
                  padding: 8,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 28 }}>⛔</span>
                <span style={{ fontSize: 10, fontWeight: 900, textTransform: "uppercase" }}>{noneLabel}</span>
              </button>

              {trainingButton && <div style={{gridColumn:"1/-1",display:"grid",gap:6}}>
                <button type="button" onClick={()=>{setRecoveryMessage("");setRecoveryCandidates(findRecoverableDartSetsForProfile(String(profileId || "")));}} style={{minHeight:40,borderRadius:10,border:`1px solid ${primary}55`,background:"#181a26",color:"inherit",fontWeight:800,cursor:"pointer"}}>RECHERCHER DES SETS MANQUANTS</button>
                {recoveryCandidates !== null && <div style={{display:"grid",gap:6,padding:8,border:"1px solid #ffffff22",borderRadius:10}}>
                  <small>{recoveryCandidates.length ? "Fiches retrouvées dans les collections locales. Choisis uniquement le matériel à restaurer." : "Aucune fiche récupérable dans les collections locales. Vérifie tes sauvegardes NAS/R2."}</small>
                  {recoveryCandidates.map(set=><button type="button" key={set.id} style={{minHeight:44,borderRadius:8,border:"1px solid #ffffff33",background:"#171d29",color:"inherit",cursor:"pointer"}} onClick={()=>{
                    if (!window.confirm(`Restaurer ${set.name} dans la bibliothèque de dartsets ?`)) return;
                    const ok = recoverMissingDartSetForProfile(String(profileId || ""),set.id);
                    setRecoveryMessage(ok ? `${set.name} restauré.` : "Récupération impossible ou fiche déjà présente.");
                    x01InvalidateDartSetPickerCache(); reloadSets();
                    setRecoveryCandidates(findRecoverableDartSetsForProfile(String(profileId || "")));
                  }}>{set.name}{set.weightGrams ? ` · ${set.weightGrams} g` : ""} · RESTAURER</button>)}
                </div>}
                {recoveryMessage && <small role="status">{recoveryMessage}</small>}
              </div>}
              {orderedSets.map((set: any) => {
                const selected = String(set?.id) === String(dartSetId || "");
                const ownerProfile = x01GetDartSetOwnerProfile(set, allProfiles);
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => selectSet(set.id)}
                    style={{
                      position: "relative",
                      borderRadius: 18,
                      border: selected ? `2px solid ${primary}` : "1px solid rgba(255,255,255,.12)",
                      background: selected ? `radial-gradient(circle at 50% 0%, ${primary}30, rgba(12,13,23,.98))` : "rgba(255,255,255,.04)",
                      color: "#fff",
                      padding: 8,
                      cursor: "pointer",
                      boxShadow: selected ? `0 0 18px ${primary}55` : "0 10px 22px rgba(0,0,0,.35)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 7,
                      minWidth: 0,
                      contentVisibility: "auto",
                      containIntrinsicSize: "132px 156px",
                    }}
                  >
                    <span
                      style={{
                        width: "100%",
                        aspectRatio: "1 / 1",
                        borderRadius: 15,
                        overflow: "hidden",
                        background: set?.bgColor || "rgba(255,255,255,.06)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                      }}
                    >
                      <DartSetImage
                        set={set}
                        preferThumb
                        alt=""
                        loading="lazy"
                        recovery="local"
                        fallback={<span style={{ fontSize: 26 }}>🎯</span>}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: set?.kind === "photo" ? "cover" : "contain",
                        }}
                      />
                      {x01IsFavoriteDartSet(set) ? (
                        <span
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            left: 7,
                            top: 6,
                            zIndex: 3,
                            color: "#f5c35b",
                            fontSize: 20,
                            lineHeight: "20px",
                            textShadow: "0 0 7px rgba(245,195,91,.95), 0 0 16px rgba(245,195,91,.72)",
                            pointerEvents: "none",
                          }}
                        >
                          ★
                        </span>
                      ) : null}
                      {ownerProfile ? (
                        <span
                          title={ownerProfile?.name ? `Set privé de ${ownerProfile.name}` : "Set privé"}
                          style={{
                            position: "absolute",
                            right: 5,
                            bottom: 5,
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            display: "grid",
                            placeItems: "center",
                            background: "rgba(5,6,12,.72)",
                            border: `1px solid ${primary}`,
                            boxShadow: `0 0 12px ${primary}88`,
                            overflowX: "hidden",
        overflowY: "visible",
                          }}
                        >
                          <ProfileAvatar
                            profile={ownerProfile}
                            size={24}
                            showStars={false}
                            noFrame
                            loading="eager"
                            fallbackMode="local"
                          />
                        </span>
                      ) : null}
                    </span>
                    <span
                      style={{
                        width: "100%",
                        fontSize: 10,
                        fontWeight: 900,
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {set?.name || "SET"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

// ------------------------------------------------------
// BOTS IA "PRO" PRÉDÉFINIS
// ------------------------------------------------------
const PRO_BOTS: BotLite[] = applyResolvedProBotDartsBrands(applyResolvedBotCountries([
  { id: "bot_pro_mvg", name: "Green Machine", botLevel: "5/5", avatarDataUrl: avatarGreenMachine as any },
  { id: "bot_pro_littler", name: "Wonder Kid", botLevel: "5/5", avatarDataUrl: avatarWonderKid as any },
  { id: "bot_pro_humphries", name: "Cool Hand", botLevel: "5/5", avatarDataUrl: avatarCoolHand as any },
  { id: "bot_pro_taylor", name: "The Power", botLevel: "5/5", avatarDataUrl: avatarThePower as any },

  { id: "bot_pro_crafty", name: "Crafty", botLevel: "5/5", avatarDataUrl: avatarCraftyCockney as any },
  { id: "bot_pro_jackpot", name: "Jackpot", botLevel: "4.5/5", avatarDataUrl: avatarJackpot as any },
  { id: "bot_pro_barney", name: "Barney", botLevel: "4.5/5", avatarDataUrl: avatarBarney as any },
  { id: "bot_pro_price", name: "Ice Man", botLevel: "4/5", avatarDataUrl: avatarIceMan as any },

  { id: "bot_pro_wright", name: "Snake King", botLevel: "4/5", avatarDataUrl: avatarSnakeKing as any },
  { id: "bot_pro_anderson", name: "Flying Scotsman", botLevel: "4/5", avatarDataUrl: avatarFlyingScotsman as any },
  { id: "bot_pro_smith", name: "Bully Boy", botLevel: "4/5", avatarDataUrl: avatarBullyBoy as any },
  { id: "bot_pro_clayton", name: "The Ferret", botLevel: "4/5", avatarDataUrl: avatarTheFerret as any },

  { id: "bot_pro_aspinall", name: "The Asp", botLevel: "3.5/5", avatarDataUrl: avatarTheAsp as any },
  { id: "bot_pro_dobey", name: "Hollywood", botLevel: "3.5/5", avatarDataUrl: avatarHollywood as any },
  { id: "bot_pro_darth_maple", name: "Darth Maple", botLevel: "3.5/5", avatarDataUrl: avatarDarthMaple as any },
  { id: "bot_pro_menace", name: "The Menace", botLevel: "3.5/5", avatarDataUrl: avatarTheMenace as any },

  { id: "bot_pro_the_giant", name: "The Giant", botLevel: "3/5", avatarDataUrl: avatarTheGiant as any },
  { id: "bot_pro_voltage", name: "Voltage", botLevel: "3/5", avatarDataUrl: avatarVoltage as any },
  { id: "bot_pro_one_dart", name: "One Dart", botLevel: "3/5", avatarDataUrl: avatarOneDart as any },
  { id: "bot_pro_the_hammer", name: "The Hammer", botLevel: "3/5", avatarDataUrl: avatarTheHammer as any },
])) as BotLite[];

// API partagée par les autres modes de fléchettes : ils réutilisent ainsi
// exactement les mêmes BOTS, équipes IA et sélecteurs que X01.
export const X01_PRO_BOTS = PRO_BOTS;

export function buildX01DartsBotTeams(botProfiles: any[] = []) {
  const botByName = new Map<string, any>();
  for (const bot of botProfiles || []) {
    const nameKey = String(bot?.name || "").trim().toLowerCase();
    if (nameKey && !botByName.has(nameKey)) botByName.set(nameKey, bot);
  }

  return (BOT_PRO_TEAMS || [])
    .map((team: any) => {
      const members = (Array.isArray(team?.members) ? team.members : [])
        .map((member: any) => {
          const byName = botByName.get(String(member?.name || "").trim().toLowerCase());
          const id = String(byName?.id || member?.id || "");
          if (!id) return null;
          return {
            ...member,
            id,
            name: byName?.name || member?.name || "BOT IA",
            avatarDataUrl: byName?.avatarDataUrl || byName?.avatarUrl || byName?.avatar || null,
            botLevel: byName?.botLevel || `${member?.botLevel || team?.botLevel || 1}/5`,
            countryCode: byName?.countryCode ?? byName?.country ?? member?.countryCode ?? member?.country ?? null,
            country: byName?.country ?? byName?.countryCode ?? member?.country ?? member?.countryCode ?? null,
            dartsBrandKey: byName?.dartsBrandKey ?? byName?.dartBrandKey ?? member?.dartsBrandKey ?? member?.dartBrandKey ?? null,
            dartBrandKey: byName?.dartBrandKey ?? byName?.dartsBrandKey ?? member?.dartBrandKey ?? member?.dartsBrandKey ?? null,
            targetAvg3: Number(member?.targetAvg3 || team?.avg3D || 0) || 0,
          };
        })
        .filter(Boolean);

      return {
        id: `botteam_darts_${String(team?.key || team?.name || Date.now())}`,
        key: String(team?.key || "bot"),
        name: String(team?.name || "Équipe BOT IA"),
        sport: "darts",
        isBotTeam: true,
        botTeamLevel: Number(team?.botLevel || 1),
        botLevel: `${team?.botLevel || 1}/5`,
        avg3D: Number(team?.avg3D || 0) || 0,
        logoDataUrl: BOT_TEAM_LOGO_BY_KEY[String(team?.key || "")] || null,
        logoUrl: BOT_TEAM_LOGO_BY_KEY[String(team?.key || "")] || null,
        playerIds: members.map((member: any) => String(member.id)),
        members,
      };
    })
    .filter((team: any) => Array.isArray(team.playerIds) && team.playerIds.length > 0);
}


// Équipes BOTS IA proposées dans le mode Équipes enregistrées.
// Elles utilisent les mêmes IDs que PRO_BOTS pour que X01PlayV3 les joue comme de vrais BOTS IA.
const BOT_TEAM_OPTIONS: any[] = [
  {
    id: "bot_team_elite_ia",
    name: "BOT Élite IA",
    isBotTeam: true,
    botLevel: "5/5",
    logoDataUrl: avatarGreenMachine as any,
    playerIds: ["bot_pro_mvg", "bot_pro_littler", "bot_pro_humphries", "bot_pro_taylor"],
  },
  {
    id: "bot_team_pro_ia",
    name: "BOT Pro IA",
    isBotTeam: true,
    botLevel: "4.5/5",
    logoDataUrl: avatarCraftyCockney as any,
    playerIds: ["bot_pro_crafty", "bot_pro_jackpot", "bot_pro_barney", "bot_pro_price"],
  },
  {
    id: "bot_team_challenger_ia",
    name: "BOT Challenger IA",
    isBotTeam: true,
    botLevel: "4/5",
    logoDataUrl: avatarSnakeKing as any,
    playerIds: ["bot_pro_wright", "bot_pro_anderson", "bot_pro_smith", "bot_pro_clayton"],
  },
  {
    id: "bot_team_mixte_ia",
    name: "BOT Mixte IA",
    isBotTeam: true,
    botLevel: "3.5/5",
    logoDataUrl: avatarTheAsp as any,
    playerIds: ["bot_pro_aspinall", "bot_pro_dobey", "bot_pro_darth_maple", "bot_pro_menace"],
  },
  {
    id: "bot_team_rising_ia",
    name: "BOT Rising IA",
    isBotTeam: true,
    botLevel: "3/5",
    logoDataUrl: avatarTheGiant as any,
    playerIds: ["bot_pro_the_giant", "bot_pro_voltage", "bot_pro_one_dart", "bot_pro_the_hammer"],
  },
];


export function SelectedParticipantsCompactBlock({
  items,
  accent,
  onRemove,
  playerDartSets = {},
  onDartSetChange,
  allProfiles = [],
}: {
  items: any[];
  accent: string;
  onRemove: (id: string) => void;
  playerDartSets?: Record<string, string | null>;
  onDartSetChange?: (profileId: string, dartSetId: string | null) => void;
  allProfiles?: any[];
}) {
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const [selectedStatsById, setSelectedStatsById] = React.useState<Record<string, any>>({});

  React.useEffect(() => {
    let cancelled = false;
    const profilesToLoad = safeItems
      .map((item: any) => item?.profile || item)
      .filter((profile: any) => profile && profile.isBot !== true);
    if (!profilesToLoad.length) {
      setSelectedStatsById({});
      return () => { cancelled = true; };
    }

    // PERF V74 : les stats étoile ne doivent pas retarder l'affichage des joueurs
    // sélectionnés. On les complète après le paint, une par une, en rendant la main.
    const cancelIdle = scheduleRuntimeIdle(() => {
      void (async () => {
        const next: Record<string, any> = {};
        const yieldIfNeeded = createCooperativeYielder(6);
        for (const profile of profilesToLoad) {
          for (const id of x01ProfileIdentityKeysForStars(profile)) {
            if (cancelled) return;
            try {
              const stats = await x01LoadBestProfileStatsForStars(id, profile);
              if (stats) next[id] = stats;
            } catch {}
            await yieldIfNeeded();
          }
        }
        if (!cancelled) React.startTransition(() => setSelectedStatsById(next));
      })();
    }, { timeoutMs: 8_000, fallbackDelayMs: 500 });

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [safeItems.map((item: any) => String(item?.id || item?.profile?.id || "")).join("|")]);

  if (!safeItems.length) return null;
  return (
    <div
      style={{
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        borderRadius: 18,
        border: `1px solid ${accent}66`,
        background: "linear-gradient(180deg, rgba(255,255,255,.055), rgba(0,0,0,.18))",
        padding: 12,
        marginBottom: 14,
        overflow: "hidden",
      }}
    >
      <div style={{ color: accent, fontSize: 12, fontWeight: 950, textTransform: "uppercase", letterSpacing: 1.1, marginBottom: 10 }}>
        Profils sélectionnés
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))",
          gap: 14,
          alignItems: "start",
          maxWidth: "100%",
        }}
      >
        {safeItems.map((item: any) => {
          const profile = item.profile || item;
          const id = String(item.id || profile?.id || "");
          const fullProfile = (Array.isArray(allProfiles) ? allProfiles : []).find((p: any) => String(p?.id || p?.profileId || p?.localProfileId || "") === id) || null;
          const mergedProfile = fullProfile ? { ...fullProfile, ...profile, privateInfo: { ...(fullProfile as any)?.privateInfo, ...(profile as any)?.privateInfo }, private_info: { ...(fullProfile as any)?.private_info, ...(profile as any)?.private_info }, preferences: { ...(fullProfile as any)?.preferences, ...(profile as any)?.preferences } } : profile;
          const name = String(item.name || mergedProfile?.name || mergedProfile?.displayName || "Joueur");
          const isBot = item.kind === "bot" || mergedProfile?.isBot === true;
          const starData = x01ProfileStarRenderData(mergedProfile, selectedStatsById);
          const dartSetId = playerDartSets?.[id] ?? null;
          return (
            <div
              key={`${item.kind || "player"}_${id}`}
              style={{
                position: "relative",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 7,
                padding: "4px 2px 2px",
              }}
            >
              <button
                type="button"
                onClick={() => onRemove(id)}
                title="Retirer"
                style={{
                  position: "absolute",
                  top: -2,
                  right: "calc(50% - 45px)",
                  zIndex: 6,
                  width: 26,
                  height: 26,
                  borderRadius: "50%",
                  border: `2px solid ${accent}`,
                  background: "rgba(2,8,18,.96)",
                  color: accent,
                  fontWeight: 1000,
                  cursor: "pointer",
                  lineHeight: 1,
                  boxShadow: `0 0 12px ${accent}55`,
                }}
              >
                ×
              </button>
              <div style={{ position: "relative", width: 96, height: 102, display: "grid", placeItems: "center", overflow: "visible" }}>
                {starData ? (
                  <ProfileStarRing
                    profile={mergedProfile}
                    {...(starData.avg3d ? { avg3d: starData.avg3d } : { botLevel: starData.level })}
                    anchorSize={82}
                    starSize={11}
                    gapPx={-2}
                  />
                ) : null}
                <div style={{ width: 76, height: 76, borderRadius: "50%", overflow: "hidden", border: `2px solid ${accent}88`, boxShadow: `0 0 16px ${accent}66`, background: "rgba(0,0,0,.58)", display: "grid", placeItems: "center" }}>
                  <div style={{ width: 70, height: 70, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center" }}>
                    <ProfileAvatar profile={mergedProfile} size={70} noFrame showStars={false} />
                  </div>
                </div>
                <X01CountryFlagBadge profile={mergedProfile} accent={accent} size={30} />
                {!isBot && onDartSetChange ? (
                  <PlayerDartBadge
                    profileId={id}
                    dartSetId={dartSetId}
                    onChange={(nextId) => onDartSetChange(id, nextId)}
                    compact
                    allProfiles={allProfiles}
                  />
                ) : isBot ? (
                  <ProBotDartsBrandBadge bot={mergedProfile} accent={accent} />
                ) : null}
              </div>
              <div
                style={{
                  width: "100%",
                  minWidth: 0,
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 950,
                  textAlign: "center",
                  lineHeight: 1.15,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                }}
              >
                {name}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


type X01AwenaVoiceStep =
  | "idle" | "participant" | "team-source" | "players" | "teams"
  | "start-score" | "in-mode" | "out-mode" | "format-unit" | "set-format" | "leg-format"
  | "serve" | "score-input" | "arcade" | "hits" | "game-voice" | "external" | "external-device" | "confirm";

function x01VoiceNorm(value: unknown) {
  return normalizeAwenaVoiceText(String(value || ""));
}

function x01VoiceYes(text: string) {
  const t = x01VoiceNorm(text);
  return /\b(oui|ouais|ok|d accord|dac|yes|yep|active|activer|garde|conserve|correct|valide|lance)\b/.test(t);
}

function x01VoiceNo(text: string) {
  const t = x01VoiceNorm(text);
  return /\b(non|no|desactive|desactiver|coupe|couper|sans|change|modifier)\b/.test(t);
}

function x01VoiceStartScore(text: string): X01StartingScore | null {
  const t = x01VoiceNorm(text).replace(/\s+/g, " ");
  if (/\b(301|trois cent un|trois cent et un)\b/.test(t)) return 301;
  if (/\b(501|cinq cent un|cinq cent et un)\b/.test(t)) return 501;
  if (/\b(701|sept cent un|sept cent et un)\b/.test(t)) return 701;
  if (/\b(901|neuf cent un|neuf cent et un)\b/.test(t)) return 901;
  if (/\b(1001|mille un|mille et un)\b/.test(t)) return 1001;
  return null;
}

function x01VoiceInteger(text: string): number | null {
  const t = x01VoiceNorm(text);
  const direct = t.match(/\b(\d{1,2})\b/);
  if (direct) return Math.max(1, Number(direct[1]));
  const map: Array<[RegExp, number]> = [
    [/\b(un|une|one)\b/,1],[/\b(deux|two)\b/,2],[/\b(trois|three)\b/,3],[/\b(quatre|four)\b/,4],
    [/\b(cinq|five)\b/,5],[/\b(six)\b/,6],[/\b(sept|seven)\b/,7],[/\b(huit|eight)\b/,8],
    [/\b(neuf|nine)\b/,9],[/\b(dix|ten)\b/,10],[/\b(onze|eleven)\b/,11],[/\b(douze|twelve)\b/,12],
    [/\b(treize|thirteen)\b/,13],[/\b(quatorze|fourteen)\b/,14],[/\b(quinze|fifteen)\b/,15],
    [/\b(seize|sixteen)\b/,16],[/\b(dix sept|seventeen)\b/,17],[/\b(dix huit|eighteen)\b/,18],
  ];
  for (const [rx, n] of map) if (rx.test(t)) return n;
  return null;
}

function x01VoiceVictory(text: string): { mode: MatchVictoryModeV3; target: number } | null {
  const t = x01VoiceNorm(text);
  const n = x01VoiceInteger(t);
  if (!n) return null;
  if (/\b(first to|premier a|premiere a|jusqu a|gagner)\b/.test(t)) return { mode: "first_to", target: n };
  if (/\b(bo|best of|meilleur des|meilleure des|sur)\b/.test(t)) {
    const odd = n % 2 === 0 ? n + 1 : n;
    return { mode: "best_of", target: odd };
  }
  // Une valeur seule est interprétée comme un Best Of, cohérent avec les boutons X01.
  return { mode: "best_of", target: n % 2 === 0 ? n + 1 : n };
}

function x01VoiceMode(text: string): InModeV3 | OutModeV3 | null {
  const t = x01VoiceNorm(text);
  if (/\b(master|maitre)\b/.test(t)) return "master";
  if (/\b(double)\b/.test(t)) return "double";
  if (/\b(simple|single|libre|straight)\b/.test(t)) return "simple";
  return null;
}

function x01VoiceNameMatches(transcript: string, name: string) {
  const hay = ` ${x01VoiceNorm(transcript)} `;
  const needle = x01VoiceNorm(name);
  if (!needle || needle.length < 2) return false;
  return hay.includes(` ${needle} `) || (needle.length >= 5 && hay.includes(needle));
}

export default function X01ConfigV3({ profiles, activeProfileId: activeProfileIdProp = null, onBack, onStart, onStartOrderModeChange, go, voiceSetupRequested = false, voiceSetupRequestId = null }: Props) {
  const { theme } = useTheme() as any;
  const { t } = useLang() as any;
  const awena = useAwenaOptional();
  const { update: updateAppStore } = useStore();

  // ⚠️ Garde ces constantes de thème tout en haut du composant.
  // Les versions minifiées peuvent renommer `primary` en R1/B1/etc. ;
  // si une JSX factory ou un handler les lit avant leur initialisation,
  // la page plante en TDZ: "Cannot access 'R1' before initialization".
  const primary = theme?.primary ?? "#f7c85c";
  const primarySoft = theme?.primarySoft ?? "rgba(247,200,92,0.16)";
  const textMain = theme?.text ?? "#f5f5ff";
  const cardBg = "rgba(10, 12, 24, 0.96)";

  const [rulesOpen, setRulesOpen] = React.useState(false);
  const [rulesVideoOpen, setRulesVideoOpen] = React.useState(false);
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    // Always land at the top when entering config screens
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {
      try { window.scrollTo(0, 0); } catch {}
    }
    const el = contentRef.current;
    if (el) el.scrollTop = 0;
  }, []);


  const allProfiles: Profile[] = profiles ?? [];
  const currentProfile = useCurrentProfile<any>();
  const activeProfileId = React.useMemo(() => {
    const fromProp = String(activeProfileIdProp || "").trim();
    if (fromProp) return fromProp;
    const fromContext = String(currentProfile?.id || "").trim();
    if (fromContext) return fromContext;
    try {
      const fromWindow = String((window as any)?.__appStore?.store?.activeProfileId || "").trim();
      return fromWindow || null;
    } catch {
      return null;
    }
  }, [activeProfileIdProp, currentProfile?.id]);
  const humanProfiles = React.useMemo(
    () => allProfiles.filter((p) => !(p as any).isBot),
    [allProfiles]
  );

  // ---- BOTS depuis stockage local (avec écoute live) ----
  const [botsFromLS, setBotsFromLS] = React.useState<BotLite[]>(() => {
    try {
      return loadStoredBots().map(toBotLite);
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    const refresh = () => {
      try {
        setBotsFromLS(loadStoredBots().map(toBotLite));
      } catch (e) {
        console.warn("[X01ConfigV3] load BOTS LS failed:", e);
        setBotsFromLS([]);
      }
    };

    refresh();
    return subscribeBotsChange(refresh);
  }, []);

  // Bots créés dans le store (Profils) marqués isBot
  const userBotsFromStore: BotLite[] = React.useMemo(() => {
    return (allProfiles || [])
      .filter((p) => (p as any).isBot)
      .map((p: any) => ({
        id: p.id,
        name: p.name || "BOT",
        avatarDataUrl: p.avatarDataUrl ?? null,
        countryCode: x01GetProfileCountryCode(p) || null,
        country: x01GetProfileCountryCode(p) || x01GetProfileCountryRaw(p) || null,
        botLevel:
          p.botLevel ??
          p.levelLabel ??
          p.levelName ??
          p.performanceLevel ??
          p.performance ??
          p.skill ??
          p.difficulty ??
          "",
      }));
  }, [allProfiles]);

  // Base user bots = fusion store + LS (évite les pertes si une seule source est à jour)
  const userBots: BotLite[] = React.useMemo(() => {
    const merged = new Map<string, BotLite>();
    for (const bot of botsFromLS || []) merged.set(bot.id, bot);
    for (const bot of userBotsFromStore || []) {
      merged.set(bot.id, { ...(merged.get(bot.id) || {}), ...bot });
    }
    return Array.from(merged.values());
  }, [userBotsFromStore, botsFromLS]);

  // BOTS finaux = PRO + user
  const botProfiles: BotLite[] = React.useMemo(() => {
    return [...PRO_BOTS, ...userBots];
  }, [userBots]);

  // Profils disponibles pour l'assignation d'équipes = profils humains du store + bots PRO/user
  // (sinon les PRO_BOTS ne sont pas trouvés dans `profiles.find(...)` dans TeamsSection)
  const teamProfiles: Profile[] = React.useMemo(() => {
    const m = new Map<string, any>();
    for (const p of allProfiles || []) m.set(p.id, p);
    for (const b of botProfiles || []) {
      if (!m.has(b.id)) {
        m.set(b.id, {
          id: b.id,
          name: b.name || "BOT",
          // components/ProfileAvatar gère avatarDataUrl
          avatarDataUrl: (b as any).avatarDataUrl ?? (b as any).avatarUrl ?? (b as any).avatar ?? null,
          avatarUrl: (b as any).avatarUrl ?? (b as any).avatar ?? null,
          avatar: (b as any).avatar ?? (b as any).avatarUrl ?? (b as any).avatarDataUrl ?? null,
          isBot: true,
          botLevel: b.botLevel || "",
          countryCode: (b as any).countryCode ?? (b as any).country ?? null,
          country: (b as any).country ?? (b as any).countryCode ?? null,
          dartsBrandKey: (b as any).dartsBrandKey ?? (b as any).dartBrandKey ?? null,
          dartBrandKey: (b as any).dartBrandKey ?? (b as any).dartsBrandKey ?? null,
        });
      }
    }
    return Array.from(m.values()) as Profile[];
  }, [allProfiles, botProfiles]);

  // ---- état local des paramètres ----
  const [playerUsageCounts, setPlayerUsageCounts] = React.useState<Record<string, number>>(() => x01ReadPlayerUsageCounts());

  React.useEffect(() => {
    const refreshUsage = () => setPlayerUsageCounts(x01ReadPlayerUsageCounts());
    refreshUsage();
    if (typeof window === "undefined") return;
    window.addEventListener("storage", refreshUsage);
    window.addEventListener("dc-x01-player-usage-updated", refreshUsage as any);
    return () => {
      window.removeEventListener("storage", refreshUsage);
      window.removeEventListener("dc-x01-player-usage-updated", refreshUsage as any);
    };
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let alive = true;

    // PERF V74 : le scan History.list() était lancé à setTimeout(0), donc juste
    // après le premier paint de X01Config. Avec des centaines de matchs il
    // bloquait précisément les clics "Joueurs" / "Choisir joueurs" / "SET".
    //
    // Le store d'usage est désormais la source normale et est alimenté à chaque
    // partie. Le scan historique complet ne sert plus qu'à migrer une vieille
    // installation qui n'a encore AUCUN compteur.
    const persistedUsage = x01ReadPlayerUsageCounts();
    if (Object.keys(persistedUsage).length > 0) return;
    if (Date.now() - x01ConfigHistoryUsageRefreshedAt < X01_CONFIG_HISTORY_USAGE_TTL_MS) return;

    const cancelIdle = scheduleRuntimeIdle(() => {
      void (async () => {
        try {
          const mod = await import("../lib/history");
          const rows = await mod.History.list().catch(() => []);
          if (!alive) return;
          const merged = x01MergePlayerUsageFromHistory(rows as any[], x01ReadPlayerUsageCounts(), humanProfiles);
          x01ConfigHistoryUsageRefreshedAt = Date.now();
          try { window.localStorage.setItem(X01_PLAYER_USAGE_KEY, JSON.stringify(merged)); } catch {}
          if (alive) React.startTransition(() => setPlayerUsageCounts(merged));
          try { window.dispatchEvent(new Event("dc-x01-player-usage-updated")); } catch {}
        } catch {}
      })();
    }, { timeoutMs: 12_000, fallbackDelayMs: 2_000 });

    return () => {
      alive = false;
      cancelIdle();
    };
  }, [humanProfiles]);

  const preferredHumanProfiles = React.useMemo(() => {
    return sortProfilesByUsageThenAlpha(humanProfiles, playerUsageCounts, activeProfileId);
  }, [humanProfiles, playerUsageCounts, activeProfileId]);

  const startTouchedRef = React.useRef(false);
  const outTouchedRef = React.useRef(false);
  const playersTouchedRef = React.useRef(false);

  const [startScore, setStartScore] = React.useState<X01StartingScore>(501);
  const [inMode, setInMode] = React.useState<InModeV3>("simple");
  const [outMode, setOutMode] = React.useState<OutModeV3>("double");
  const [legsPerSet, setLegsPerSet] = React.useState<number>(3);
  const [timedRules, setTimedRules] = React.useState<X01TimedRules>(defaultTimedRules);
  const [tieBreak, setTieBreak] = React.useState(defaultSetTieBreak);
  const [setsToWin, setSetsToWin] = React.useState<number>(1);
  const [matchVictoryMode, setMatchVictoryMode] = React.useState<MatchVictoryModeV3>("best_of");
  const [matchFormatUnit, setMatchFormatUnit] = React.useState<MatchFormatUnitV3>("sets");
  const [legVictoryMode, setLegVictoryMode] = React.useState<MatchVictoryModeV3>("best_of");
  const [setVictoryTarget, setSetVictoryTarget] = React.useState<number>(1);
  const [legVictoryTarget, setLegVictoryTarget] = React.useState<number>(3);
  const [showProFormats, setShowProFormats] = React.useState<boolean>(false);
  const [serveMode, setServeMode] = React.useState<ServiceModeV3>("alternate");
  const [doublesSetup, setDoublesSetup] = React.useState({...DEFAULT_DOUBLES_SETUP});
  React.useEffect(() => { onStartOrderModeChange?.(serveMode); }, [serveMode, onStartOrderModeChange]);
  const [matchMode, setMatchMode] = React.useState<MatchModeV3>("solo");
  const [multiFinishMode, setMultiFinishMode] = React.useState<MultiFinishModeV3>("stop_on_first");

  React.useEffect(() => publishDartsRules({route:'x01_config_v3', mode:'x01',title:'X01 — Configuration',summary:`Pars de ${startScore} points et atteins exactement zéro. Entrée : ${entryExit(inMode)} ; sortie : ${entryExit(outMode)}.`,lines:[`Score initial : ${startScore}`,`Entrée : ${entryExit(inMode)}`,`Sortie : ${entryExit(outMode)}`,`Format : ${matchFormatUnit} · ${formatVictory(matchVictoryMode,setVictoryTarget)}`,`Manches : ${formatVictory(legVictoryMode,legVictoryTarget)}`,`Départ : ${serveMode}`,`Fin multijoueur : ${multiFinishMode}`]}), [startScore,inMode,outMode,matchFormatUnit,matchVictoryMode,setVictoryTarget,legVictoryMode,legVictoryTarget,serveMode,multiFinishMode]);
  const setVictoryOptions = React.useMemo(() => getVictoryOptions(matchVictoryMode, "sets"), [matchVictoryMode]);
  const legVictoryOptions = React.useMemo(() => getVictoryOptions(legVictoryMode, "legs"), [legVictoryMode]);
  const activeProPresetId = React.useMemo(
    () => getActiveProPresetId(PRO_VICTORY_PRESETS, matchVictoryMode, setVictoryTarget, legVictoryMode, legVictoryTarget),
    [matchVictoryMode, setVictoryTarget, legVictoryMode, legVictoryTarget]
  );

  const selectSetVictoryMode = React.useCallback((mode: MatchVictoryModeV3) => {
    setMatchVictoryMode(mode);
    const nextOptions = getVictoryOptions(mode, "sets");
    const nextTarget = nextOptions.includes(Number(setVictoryTarget)) ? Number(setVictoryTarget) : nextOptions[0];
    setSetVictoryTarget(nextTarget);
    setSetsToWin(totalCountFromSelection(mode, nextTarget));
    setMatchFormatUnit(totalCountFromSelection(mode, nextTarget) <= 1 ? "legs" : "sets");
  }, [setVictoryTarget]);

  const selectLegVictoryMode = React.useCallback((mode: MatchVictoryModeV3) => {
    setLegVictoryMode(mode);
    const nextOptions = getVictoryOptions(mode, "legs");
    const nextTarget = nextOptions.includes(Number(legVictoryTarget)) ? Number(legVictoryTarget) : nextOptions[0];
    setLegVictoryTarget(nextTarget);
    setLegsPerSet(totalCountFromSelection(mode, nextTarget));
  }, [legVictoryTarget]);

  const applyProVictoryPreset = React.useCallback((preset: ProVictoryPresetV3) => {
    setTieBreak({...defaultSetTieBreak,scope:preset.id.startsWith("world-")?"deciding":"off",extraPairs:preset.id.startsWith("world-")?3:0});
    setMatchVictoryMode(preset.setMode);
    setSetVictoryTarget(preset.setTarget);
    setSetsToWin(totalCountFromSelection(preset.setMode, preset.setTarget));
    setMatchFormatUnit(totalCountFromSelection(preset.setMode, preset.setTarget) <= 1 ? "legs" : "sets");
    setLegVictoryMode(preset.legMode);
    setLegVictoryTarget(preset.legTarget);
    setLegsPerSet(totalCountFromSelection(preset.legMode, preset.legTarget));
  }, []);

  const selectSetVictoryTarget = React.useCallback((target: number) => {
    setSetVictoryTarget(target);
    const total = totalCountFromSelection(matchVictoryMode, target);
    setSetsToWin(total);
    setMatchFormatUnit(total <= 1 ? "legs" : "sets");
  }, [matchVictoryMode]);

  const selectLegVictoryTarget = React.useCallback((target: number) => {
    setLegVictoryTarget(target);
    setLegsPerSet(totalCountFromSelection(legVictoryMode, target));
  }, [legVictoryMode]);

  // ---- NEW : AUDIO OPTIONS ----
  const [crowdAmbienceEnabled,setCrowdAmbienceEnabled]=useX01AmbienceChoice();
  const [arcadeEnabled, setArcadeEnabled] = React.useState<boolean>(() => { const p = getAudioPreferences(); return p.gameplaySfxEnabled && p.arcadeSfxEnabled; });
  const [hitEnabled, setHitEnabled] = React.useState<boolean>(() => { const p = getAudioPreferences(); return p.gameplaySfxEnabled && p.impactSfxEnabled; });
  const [voiceEnabled, setVoiceEnabled] = React.useState<boolean>(true);
  const [voiceId, setVoiceId] = React.useState<string>("default");
  const [profileSfxVolume, setProfileSfxVolume] = React.useState<number>(0.8);

  React.useEffect(() => {
    updateAudioPreferences({
      gameplaySfxEnabled: arcadeEnabled || hitEnabled,
      arcadeSfxEnabled: arcadeEnabled,
      impactSfxEnabled: hitEnabled,
    });
  }, [arcadeEnabled, hitEnabled]);

  // ---- NEW : COMPTAGE EXTERNE / APPAREILS ----
  const [externalScoringEnabled, setExternalScoringEnabled] = React.useState<boolean>(false);
  const EXTERNAL_DEVICE_LS = "dc:x01v3:external-device:v1";
  const readExternalDevicePrefs = React.useCallback(() => {
    try {
      const raw = window.localStorage.getItem(EXTERNAL_DEVICE_LS);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);
  const [externalDeviceMode, setExternalDeviceModeState] = React.useState<string>(() => {
    const p = readExternalDevicePrefs();
    return p?.mode || p?.externalDeviceMode || "phone_companion";
  });
  const [externalBridgeUrl, setExternalBridgeUrlState] = React.useState<string>(() => {
    const p = readExternalDevicePrefs();
    return p?.bridgeUrl || p?.externalBridgeUrl || "ws://localhost:8765";
  });
  const [externalPollingUrl, setExternalPollingUrlState] = React.useState<string>(() => {
    const p = readExternalDevicePrefs();
    return p?.pollingUrl || p?.externalPollingUrl || "";
  });
  const [externalBluetoothServiceUuid, setExternalBluetoothServiceUuidState] = React.useState<string>(() => {
    const p = readExternalDevicePrefs();
    return p?.bluetoothServiceUuid || p?.externalBluetoothServiceUuid || "";
  });
  const [externalBluetoothCharacteristicUuid, setExternalBluetoothCharacteristicUuidState] = React.useState<string>(() => {
    const p = readExternalDevicePrefs();
    return p?.bluetoothCharacteristicUuid || p?.externalBluetoothCharacteristicUuid || "";
  });

  const persistExternalDevicePrefs = React.useCallback((patch: any) => {
    try {
      const current = readExternalDevicePrefs();
      const next = {
        ...current,
        mode: externalDeviceMode,
        bridgeUrl: externalBridgeUrl,
        pollingUrl: externalPollingUrl,
        bluetoothServiceUuid: externalBluetoothServiceUuid,
        bluetoothCharacteristicUuid: externalBluetoothCharacteristicUuid,
        ...patch,
      };
      window.localStorage.setItem(EXTERNAL_DEVICE_LS, JSON.stringify(next));
    } catch {}
  }, [readExternalDevicePrefs, externalDeviceMode, externalBridgeUrl, externalPollingUrl, externalBluetoothServiceUuid, externalBluetoothCharacteristicUuid]);

  const setExternalDeviceMode = React.useCallback((mode: string) => {
    setExternalDeviceModeState(mode);
    if (mode !== "phone_companion") {
      setExternalPollingUrlState("");
      persistExternalDevicePrefs({ mode, pollingUrl: "", externalPollingUrl: "" });
      return;
    }
    persistExternalDevicePrefs({ mode });
  }, [persistExternalDevicePrefs]);
  const setExternalBridgeUrl = React.useCallback((value: string) => {
    setExternalBridgeUrlState(value);
    persistExternalDevicePrefs({ bridgeUrl: value });
  }, [persistExternalDevicePrefs]);
  const setExternalPollingUrl = React.useCallback((value: string) => {
    setExternalPollingUrlState(value);
    persistExternalDevicePrefs({ pollingUrl: value });
  }, [persistExternalDevicePrefs]);
  const setExternalBluetoothServiceUuid = React.useCallback((value: string) => {
    setExternalBluetoothServiceUuidState(value);
    persistExternalDevicePrefs({ bluetoothServiceUuid: value });
  }, [persistExternalDevicePrefs]);
  const setExternalBluetoothCharacteristicUuid = React.useCallback((value: string) => {
    setExternalBluetoothCharacteristicUuidState(value);
    persistExternalDevicePrefs({ bluetoothCharacteristicUuid: value });
  }, [persistExternalDevicePrefs]);

  // ---- NEW : SAISIE VOCALE DES SCORES (MVP) ----
  const [voiceScoreEnabled, setVoiceScoreEnabled] = React.useState<boolean>(false);

  // ---- METHODE DE SAISIE (Keypad détail / Score de volée / Cible / Presets / Voice) ----
  const [scoreInputMethod, setScoreInputMethod] = React.useState<ScoreInputMethod>(() => {
    try {
      const raw = localStorage.getItem(SCORE_INPUT_LS_KEY) || "keypad";
      const method = sanitizeScoreInputMethod(raw, { allowVisitScore: true });
      if (method !== raw) localStorage.setItem(SCORE_INPUT_LS_KEY, method);
      return method;
    } catch {}
    return "keypad";
  });

  const selectScoreInputMethod = React.useCallback((method: ScoreInputMethod) => {
    const safeMethod = sanitizeScoreInputMethod(method, { allowVisitScore: true });
    setScoreInputMethod(safeMethod);
    try {
      localStorage.setItem(SCORE_INPUT_LS_KEY, safeMethod);
    } catch {}

    if (safeMethod === "voice") {
      setVoiceScoreEnabled(true);
      setExternalScoringEnabled(false);
      return;
    }

    // Une méthode manuelle ou preset coupe la commande vocale pour éviter deux moteurs actifs.
    setVoiceScoreEnabled(false);
  }, []);

  // X01 garde ses 5 méthodes de saisie internes ; CAMÉRA et AUTODARTS
  // utilisent le système de comptage externe existant, sans changer son type.
  const guidedInputChoices = React.useMemo(() => ([
    { id: "keypad", icon: "keypad", label: "KEYPAD", detail: "Saisie détaillée des fléchettes : simples, doubles et triples." },
    { id: "visit_score", icon: "visit_score", label: "SCORE VOLÉE", detail: "Saisis le total d’une volée (0 à 180), sans détail S / D / T." },
    { id: "dartboard", icon: "dartboard", label: "CIBLE", detail: "Saisie directe des impacts sur une cible interactive." },
    { id: "presets", icon: "presets", label: "PRESETS", detail: "Raccourcis de volées avec détail des fléchettes." },
    { id: "voice", icon: "voice", label: "VOCAL", detail: "Annonce les impacts au micro puis confirme la volée." },
    { id: "camera", icon: "camera", label: "CAMÉRA", detail: "Comptage par caméra assistée, après autorisation et calibration." },
    { id: "autodarts", icon: "autodarts", label: "AUTODARTS", detail: "Connexion via un bridge WebSocket de comptage externe." },
    { id: "external_device", icon: "external_device", label: "AUTRE APPAREIL", detail: "Relie un téléphone, Scolia, Grandarts, un bridge réseau ou un périphérique Bluetooth." },
  ]), []);
  const externalDeviceChoices = React.useMemo(() => ([
    { id: "phone_companion", icon: "phone", label: "TÉLÉPHONE", description: "Relie un téléphone qui filme la cible et renvoie les impacts vers X01.", cta: "RELIER LE TÉLÉPHONE", actionHint: "Le téléphone qui filme la cible doit être relié puis calibré avant le lancement." },
    { id: "camera_assisted", icon: "camera", label: "CAMÉRA LOCALE", description: "Utilise la caméra de cet appareil pour assister le comptage.", cta: "CONFIGURER LA CAMÉRA", actionHint: "Autorise la caméra puis calibre la cible avant de jouer." },
    { id: "websocket_bridge", icon: "bridge", label: "BRIDGE", description: "Connexion réseau à un bridge WebSocket qui transmet les fléchettes.", cta: "CONFIGURER LE BRIDGE", actionHint: "Renseigne l’adresse du bridge qui envoie les impacts à X01." },
    { id: "scolia", icon: "scolia", label: "SCOLIA", description: "Connexion à une installation Scolia via une passerelle ou un bridge.", cta: "CONFIGURER SCOLIA", actionHint: "Renseigne l’adresse de la passerelle ou du bridge Scolia." },
    { id: "grandarts", icon: "grandarts", label: "GRANDARTS", description: "Connexion à Grandarts via une passerelle réseau dédiée.", cta: "CONFIGURER GRANDARTS", actionHint: "Renseigne l’adresse de la passerelle Grandarts." },
    { id: "bluetooth", icon: "bluetooth", label: "BLUETOOTH", description: "Connecte un périphérique Bluetooth qui transmet les impacts.", cta: "CONFIGURER LE BLUETOOTH", actionHint: "Option avancée : service et caractéristique à recevoir en notifications." },
  ]), []);
  const guidedInputSelection = externalScoringEnabled
    ? externalDeviceMode === "camera_assisted"
      ? "camera"
      : externalDeviceMode === "websocket_bridge"
      ? "autodarts"
      : "external_device"
    : scoreInputMethod;
  const selectedGuidedInputChoice = React.useMemo(
    () => guidedInputChoices.find((choice: any) => choice.id === guidedInputSelection) || guidedInputChoices[0],
    [guidedInputChoices, guidedInputSelection]
  );
  const selectedExternalDeviceChoice = React.useMemo(
    () => externalDeviceChoices.find((choice: any) => choice.id === externalDeviceMode) || externalDeviceChoices[0],
    [externalDeviceChoices, externalDeviceMode]
  );
  const [showExtraScoringSources, setShowExtraScoringSources] = React.useState(false);
  const [deviceSetupOpen, setDeviceSetupOpen] = React.useState(false);
  const [deviceSetupStep, setDeviceSetupStep] = React.useState<1 | 2 | 3>(1);
  const selectGuidedInput = React.useCallback((method: ScoreInputMethod | "camera" | "autodarts" | "external_device") => {
    if (method === "camera" || method === "autodarts" || method === "external_device") {
      selectScoreInputMethod("keypad");
      if (method === "camera") setExternalDeviceMode("camera_assisted");
      else if (method === "autodarts") setExternalDeviceMode("websocket_bridge");
      else if (!["phone_companion", "scolia", "grandarts", "bluetooth"].includes(externalDeviceMode)) setExternalDeviceMode("phone_companion");
      setExternalScoringEnabled(true);
      setVoiceScoreEnabled(false);
      if (method === "external_device") setShowExtraScoringSources(true);
    } else {
      setExternalScoringEnabled(false);
      selectScoreInputMethod(method);
    }
  }, [externalDeviceMode, selectScoreInputMethod, setExternalDeviceMode]);
  const openExternalDeviceSetup = React.useCallback((step: 1 | 2 | 3 = 1) => {
    setExternalScoringEnabled(true);
    if (!["phone_companion", "camera_assisted", "websocket_bridge", "scolia", "grandarts", "bluetooth"].includes(externalDeviceMode)) {
      setExternalDeviceMode("phone_companion");
    }
    setShowExtraScoringSources(true);
    setDeviceSetupStep(step);
    setDeviceSetupOpen(true);
  }, [externalDeviceMode, setExternalDeviceMode]);
  const selectedVoiceOption = React.useMemo(
    () => VOICE_OPTIONS.find((entry) => entry.id === voiceId) || VOICE_OPTIONS[0],
    [voiceId]
  );
  const inputMethodSummaryLabel = React.useMemo(() => {
    if (externalScoringEnabled) {
      if (externalDeviceMode === "camera_assisted") return "CAMÉRA";
      if (externalDeviceMode === "websocket_bridge") return "AUTODARTS";
      return `AUTRE APPAREIL · ${selectedExternalDeviceChoice?.label || "TÉLÉPHONE"}`;
    }
    return ({
      keypad: "KEYPAD",
      visit_score: "SCORE VOLÉE",
      dartboard: "CIBLE",
      presets: "PRESETS",
      voice: "VOCAL",
    } as Record<string, string>)[scoreInputMethod] || String(scoreInputMethod || "KEYPAD").toUpperCase();
  }, [externalScoringEnabled, externalDeviceMode, selectedExternalDeviceChoice, scoreInputMethod]);

  const [externalInfoOpen, setExternalInfoOpen] = React.useState<boolean>(false);
  const [externalInfoStep, setExternalInfoStep] = React.useState<1 | 2 | 3>(1);

  // ✅ Helpers TEST : envoie des events vers X01PlayV3
  const dispatchExternalDart = React.useCallback((segment: number, multiplier: 1 | 2 | 3) => {
    try {
      if (typeof window === "undefined") return;
      window.dispatchEvent(new CustomEvent("dc:x01v3:dart", { detail: { segment, multiplier } }));
    } catch (e) {
      console.warn("[X01ConfigV3] dispatchExternalDart failed", e);
    }
  }, []);

  const dispatchExternalVisit = React.useCallback(
    (darts: Array<{ segment: number; multiplier: 1 | 2 | 3 }>) => {
      try {
        if (typeof window === "undefined") return;
        window.dispatchEvent(
          new CustomEvent("dc:x01v3:visit", { detail: { darts: (darts || []).slice(0, 3) } })
        );
      } catch (e) {
        console.warn("[X01ConfigV3] dispatchExternalVisit failed", e);
      }
    },
    []
  );

  // évite d’écraser le choix manuel si on change de joueur sélectionné
  const voiceTouchedRef = React.useRef(false);

  // Source principale de participants : joueurs classiques ou équipes fléchettes enregistrées/manuelles.
  const [configViewMode, setConfigViewMode] = React.useState<ConfigViewMode>(() => {
    try {
      const raw = String(window.localStorage.getItem("dc_x01_v3_config_view_mode") || "guided");
      return raw === "complete" ? "complete" : "guided";
    } catch {
      return "guided";
    }
  });
  const [guidedStep, setGuidedStep] = React.useState<number>(0);
  const [participantMode, setParticipantMode] = React.useState<ParticipantMode>("players");
  // Référence de parcours MSS (KILLER) : le format se choisit avant les participants.
  // X01 accepte actuellement 2v2, 3v3, 4v4, 2v2v2 et 2v2v2v2.
  const [teamFormatCount, setTeamFormatCount] = React.useState<2 | 3 | 4>(2);
  const [teamFormatSize, setTeamFormatSize] = React.useState<2 | 3 | 4>(2);
  const [awenaVoiceSetupActive, setAwenaVoiceSetupActive] = React.useState(false);
  const [awenaVoiceStep, setAwenaVoiceStep] = React.useState<X01AwenaVoiceStep>("idle");
  const [awenaVoiceLastHeard, setAwenaVoiceLastHeard] = React.useState("");
  const [awenaVoicePrompt, setAwenaVoicePrompt] = React.useState("");
  const awenaVoiceRequestSeenRef = React.useRef<string | null>(null);

  const selectConfigViewMode = React.useCallback((mode: ConfigViewMode) => {
    setConfigViewMode(mode);
    // Comme dans KILLER, revenir en guidée recommence toujours par la présentation Awena.
    if (mode === "guided") setGuidedStep(0);
    try { window.localStorage.setItem("dc_x01_v3_config_view_mode", mode); } catch {}
    try {
      const el = contentRef.current;
      if (el) el.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    } catch {}
  }, []);

  const [selectedIds, setSelectedIds] = React.useState<string[]>(() =>
    buildLastOrDefaultSelectedIds(preferredHumanProfiles, activeProfileId)
  );

  React.useEffect(() => {
    const availableIds = new Set<string>([
      ...humanProfiles.map((p) => p.id),
      ...botProfiles.map((b) => b.id),
    ]);

    setSelectedIds((prev) => {
      const filtered = (prev || []).filter((id) => availableIds.has(id));
      if (filtered.length > 0 && filtered.length === (prev || []).length) return filtered;
      if (filtered.length > 0) return filtered;
      return buildLastOrDefaultSelectedIds(preferredHumanProfiles, activeProfileId);
    });
  }, [humanProfiles, botProfiles, preferredHumanProfiles, activeProfileId]);

  React.useEffect(() => {
    if (playersTouchedRef.current) return;
    setSelectedIds(buildLastOrDefaultSelectedIds(preferredHumanProfiles, activeProfileId));
  }, [preferredHumanProfiles, activeProfileId]);

  const selectedParticipantProfiles = React.useMemo(() => {
    const humansById = new Map((humanProfiles || []).map((p: any) => [String(p?.id), p]));
    const botsById = new Map((botProfiles || []).map((b: any) => [String(b?.id), b]));
    return (selectedIds || []).map((rawId: any) => {
      const id = String(rawId || "");
      const human = humansById.get(id);
      if (human) return { id, kind: "player", name: human?.name || human?.displayName || "Joueur", profile: human };
      const bot = botsById.get(id);
      if (bot) {
        return {
          id,
          kind: "bot",
          name: bot?.name || "BOT IA",
          profile: {
            ...bot,
            id,
            name: bot?.name || "BOT IA",
            displayName: bot?.name || "BOT IA",
            avatarDataUrl: bot?.avatarDataUrl ?? bot?.avatarUrl ?? bot?.avatar ?? null,
            avatarUrl: bot?.avatarUrl ?? bot?.avatar ?? bot?.avatarDataUrl ?? null,
            avatar: bot?.avatar ?? bot?.avatarUrl ?? bot?.avatarDataUrl ?? null,
            isBot: true,
          },
        };
      }
      return null;
    }).filter(Boolean);
  }, [selectedIds, humanProfiles, botProfiles]);

  const prefProfile = React.useMemo(() => {
    const forcedActiveId =
      activeProfileId ??
      preferredHumanProfiles[0]?.id ??
      humanProfiles[0]?.id ??
      null;

    if (!forcedActiveId) return null;
    return humanProfiles.find((x) => x.id === forcedActiveId) ?? null;
  }, [humanProfiles, activeProfileId, preferredHumanProfiles]);

  const prefProfilePrefs = React.useMemo(
    () => extractProfilePrefs(prefProfile),
    [prefProfile]
  );

  // ⚙️ Pré-remplit les réglages depuis le profil actif / humain sélectionné
  React.useEffect(() => {
    if (!prefProfile) return;

    if (!startTouchedRef.current) {
      setStartScore(prefProfilePrefs.favX01);
    }

    if (!outTouchedRef.current) {
      setOutMode(prefProfilePrefs.favDoubleOut ? "double" : "simple");
    }

    if (!voiceTouchedRef.current) {
      setVoiceId(prefProfilePrefs.ttsVoice);
    }

    setProfileSfxVolume(Math.max(0, Math.min(1, prefProfilePrefs.sfxVolume / 100)));
  }, [prefProfile, prefProfilePrefs]);

  // playerId -> teamId
  const [teamAssignments, setTeamAssignments] = React.useState<Record<string, TeamId | null>>({});
  const [teamsSourceMode, setTeamsSourceMode] = React.useState<TeamsSourceMode>("manual");
  const [selectedStoredTeamIds, setSelectedStoredTeamIds] = React.useState<string[]>([]);
  // Référence KILLER : la sélection s'effectue dans des modales, non dans la page de config.
  const [premiumTeamsOpen, setPremiumTeamsOpen] = React.useState(false);
  const [premiumTeamTab, setPremiumTeamTab] = React.useState<"manual" | "saved" | "auto" | "bots">("manual");
  const [premiumBotCatalogPage, setPremiumBotCatalogPage] = React.useState(0);
  const [premiumBotMembersPage, setPremiumBotMembersPage] = React.useState(0);
  const [premiumBotDraftTeam, setPremiumBotDraftTeam] = React.useState<any>(null);
  const [premiumBotDraftIds, setPremiumBotDraftIds] = React.useState<string[]>([]);
  const [premiumBotEditInstance, setPremiumBotEditInstance] = React.useState<string | null>(null);
  const [premiumSelectorError, setPremiumSelectorError] = React.useState("");
  const [premiumCreateMenu, setPremiumCreateMenu] = React.useState(false);
  const [premiumCreateKind, setPremiumCreateKind] = React.useState<"profile" | "bot" | "team" | "bot-team" | null>(null);
  const [premiumCreateName, setPremiumCreateName] = React.useState("");
  const [premiumCreateAvatar, setPremiumCreateAvatar] = React.useState<string | null>(null);
  const [premiumCreateCountry, setPremiumCreateCountry] = React.useState("");
  const [premiumCreateLevel, setPremiumCreateLevel] = React.useState("medium");
  const [premiumCreateMembers, setPremiumCreateMembers] = React.useState<string[]>([]);
  const [premiumCreatePage, setPremiumCreatePage] = React.useState(0);
  const [premiumAvatarPickerOpen, setPremiumAvatarPickerOpen] = React.useState(false);
  const [premiumCreateBusy, setPremiumCreateBusy] = React.useState(false);
  const [premiumTeamStoreRevision, setPremiumTeamStoreRevision] = React.useState(0);
  const [premiumResumeTeamDraft, setPremiumResumeTeamDraft] = React.useState<any>(null);
  const [botTeamsPanelEnabled, setBotTeamsPanelEnabled] = React.useState<boolean>(false);
  const [selectedBotTeamIds, setSelectedBotTeamIds] = React.useState<string[]>([]);
  const [savedTeamMemberSelections, setSavedTeamMemberSelections] = React.useState<Record<string, string[]>>({});

  // profileId -> dartSetId (ou null)
  const [playerDartSets, setPlayerDartSets] = React.useState<Record<string, string | null>>({});
  const [autoDartSetPicker, setAutoDartSetPicker] = React.useState<{ profileId: string; seq: number } | null>(null);
  const [botsPanelEnabled, setBotsPanelEnabled] = React.useState(false);

  React.useEffect(() => {
    setAutoDartSetPicker(null);
  }, [participantMode, teamsSourceMode, configViewMode]);

  const handleChangePlayerDartSet = React.useCallback((profileId: string, dartSetId: string | null) => {
    const pid = String(profileId || "").trim();
    const dsid = dartSetId ? String(dartSetId) : null;
    if (!pid) return;
    setPlayerDartSets((prev) => ({ ...prev, [pid]: dsid }));
    if (dsid) {
      x01BumpPlayerDartSetUsage(pid, dsid);
      try { bumpDartSetUsage(dsid); } catch {}
    }
  }, []);

  // ---- helpers sélection joueurs (humains + bots) ----
  function togglePlayer(id: string) {
    const pid = String(id || "");
    playersTouchedRef.current = true;
    setSelectedIds((prev) => {
      // En équipes manuelles, les anciens bots du mode individuel ne réservent pas
      // de places dans le format. Le sélecteur de joueurs reste strictement humain.
      const pool = participantMode === "teams" ? prev.filter((id) => humanProfiles.some((p: any) => String(p.id) === String(id))) : prev;
      const exists = pool.includes(pid);
      if (!exists) {
        const capacity = participantMode === "teams" ? teamFormatCount * teamFormatSize : matchMode === "solo" ? 2 : 20;
        if (pool.length >= capacity) return pool;
      }
      const next = exists ? pool.filter((x) => x !== pid) : [...pool, pid];

      if (!exists && humanProfiles.some((p: any) => String(p?.id) === pid)) {
        const preferred = x01MostUsedDartSetIdForProfile(pid, humanProfiles);
        setPlayerDartSets((old) => (old && Object.prototype.hasOwnProperty.call(old, pid) ? old : { ...old, [pid]: preferred }));
      }

      // nettoie l'affectation d'équipe si on retire un joueur
      setTeamAssignments((prevTeams) => {
        if (!exists) return prevTeams;
        const clone = { ...prevTeams };
        delete clone[pid];
        return clone;
      });

      return next;
    });
  }

  const openDartSetPickerAfterPlayerSelection = React.useCallback((id: any, meta?: any) => {
    const pid = String(id || "").trim();
    if (!pid || meta?.selected === false) return;
    if (!humanProfiles.some((p: any) => String(p?.id) === pid)) return;
    setAutoDartSetPicker({ profileId: pid, seq: Date.now() });
  }, [humanProfiles]);

  function setPlayerTeam(playerId: string, teamId: TeamId) {
    setTeamAssignments((prev) => {
      const current = prev[playerId] ?? null;
      if (configViewMode === "guided" && participantMode === "teams" && current !== teamId) {
        const assigned = Object.entries(prev).filter(([pid, tid]) => pid !== playerId && tid && selectedIds.includes(pid));
        const activeTeams = new Set(assigned.map(([, tid]) => String(tid)));
        if (!activeTeams.has(teamId) && activeTeams.size >= teamFormatCount) return prev;
        if (assigned.filter(([, tid]) => tid === teamId).length >= teamFormatSize) return prev;
      }
      const next = { ...prev };
      next[playerId] = current === teamId ? null : teamId;
      return next;
    });
  }

  const storedDartsTeams: TeamEntity[] = React.useMemo(() => {
    try {
      return loadTeamsBySport("darts").filter((team: any) => Array.isArray(team?.playerIds) && team.playerIds.length > 0);
    } catch {
      return [];
    }
  }, [allProfiles, premiumTeamStoreRevision]);

  const botDartsTeams: any[] = React.useMemo(() => {
    const standard = buildX01DartsBotTeams(botProfiles);
    const botIds = new Set((botProfiles || []).map((p: any) => String(p?.id)));
    const customBotTeams = (storedDartsTeams || []).filter((team: any) =>
      team?.isBotTeam === true || (Array.isArray(team?.playerIds) && team.playerIds.length > 0 && team.playerIds.every((id: any) => botIds.has(String(id))))
    ).map((team: any) => ({ ...team, isBotTeam: true }));
    return [...standard, ...customBotTeams.filter((team: any) => !standard.some((base: any) => String(base.id) === String(team.id)))];
  }, [botProfiles, storedDartsTeams]);
  const humanStoredDartsTeams = React.useMemo(() => {
    const humanIds = new Set(humanProfiles.map((p: any) => String(p.id)));
    return (storedDartsTeams || []).filter((team: any) =>
      team?.isBotTeam !== true && Array.isArray(team?.playerIds) && team.playerIds.some((id: any) => humanIds.has(String(id)))
    );
  }, [storedDartsTeams, humanProfiles]);

  const selectableDartsTeams: any[] = React.useMemo(() => {
    return [...storedDartsTeams, ...botDartsTeams];
  }, [storedDartsTeams, botDartsTeams]);

  function x01TeamBaseId(value: any): string {
    return String(value?.baseTeamId || value?.sourceTeamId || value?.id || value || "").split("__slot_")[0];
  }

  function x01TeamSuffix(index: number): string {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return index < letters.length ? letters[index] : `#${index + 1}`;
  }

  const selectedStoredTeams = React.useMemo(() => {
    return (selectedStoredTeamIds || []).map((rawId: any, index: number) => {
      const baseId = x01TeamBaseId(rawId);
      const occurrence = (selectedStoredTeamIds || []).slice(0, index).filter((id: any) => x01TeamBaseId(id) === baseId).length;
      const team = storedDartsTeams.find((t: any) => String(t.id) === baseId) || findRememberedGeneratedTeam(baseId);
      if (!team) return null;
      const suffix = x01TeamSuffix(occurrence);
      return {
        ...team,
        id: occurrence > 0 ? `${baseId}__slot_${suffix}` : baseId,
        baseTeamId: baseId,
        sourceTeamId: baseId,
        teamSlotLabel: suffix,
        // IMPORTANT : le suffixe A/B/C sert uniquement à distinguer les sélections internes.
        // Le nom réel de l'équipe ne doit pas être renommé dans le match, l'historique ou les stats.
        name: team.name,
      };
    }).filter(Boolean);
  }, [storedDartsTeams, selectedStoredTeamIds]);

  const selectedBotTeams = React.useMemo(() => {
    if (!botTeamsPanelEnabled) return [];
    return (selectedBotTeamIds || []).map((rawId: any, index: number) => {
      const baseId = x01TeamBaseId(rawId);
      const occurrence = (selectedBotTeamIds || []).slice(0, index).filter((id: any) => x01TeamBaseId(id) === baseId).length;
      const team = botDartsTeams.find((t: any) => String(t.id) === baseId);
      if (!team) return null;
      const suffix = x01TeamSuffix(occurrence);
      return {
        ...team,
        id: occurrence > 0 ? `${baseId}__slot_${suffix}` : baseId,
        baseTeamId: baseId,
        sourceTeamId: baseId,
        teamSlotLabel: suffix,
        // IMPORTANT : le suffixe A/B/C sert uniquement à distinguer les sélections internes.
        // Le nom réel de l'équipe ne doit pas être renommé dans le match, l'historique ou les stats.
        name: team.name,
      };
    }).filter(Boolean);
  }, [botDartsTeams, selectedBotTeamIds, botTeamsPanelEnabled]);

  const selectedSavedTeams = React.useMemo(() => {
    return [...selectedStoredTeams, ...selectedBotTeams];
  }, [selectedStoredTeams, selectedBotTeams]);

  const savedTeamPlayerIds = React.useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const validProfiles = new Set((teamProfiles || []).map((p: any) => String(p.id)));
    for (const team of selectedSavedTeams as any[]) {
      const tid = String(team?.id || "");
      const allIds = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
      const chosen = Array.isArray(savedTeamMemberSelections[tid]) ? savedTeamMemberSelections[tid] : allIds;
      for (const pid of chosen) {
        const id = String(pid || "");
        if (!id || seen.has(id) || !validProfiles.has(id)) continue;
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }, [selectedSavedTeams, teamProfiles, savedTeamMemberSelections]);

  React.useEffect(() => {
    const ids = Array.from(new Set([...(selectedIds || []), ...(savedTeamPlayerIds || [])].map(String)));
    if (!ids.length) return;
    setPlayerDartSets((prev) => {
      let changed = false;
      const next = { ...(prev || {}) };
      for (const pid of ids) {
        if (!humanProfiles.some((p: any) => String(p?.id) === pid)) continue;
        if (Object.prototype.hasOwnProperty.call(next, pid)) continue;
        next[pid] = x01MostUsedDartSetIdForProfile(pid, humanProfiles);
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [selectedIds, savedTeamPlayerIds, humanProfiles]);

  const botTeamPlayerIds = React.useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const validProfiles = new Set((teamProfiles || []).map((p: any) => String(p.id)));
    for (const team of selectedBotTeams as any[]) {
      const tid = String(team?.id || "");
      const allIds = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
      const chosen = Array.isArray(savedTeamMemberSelections[tid]) ? savedTeamMemberSelections[tid] : allIds;
      for (const pid of chosen) {
        const id = String(pid || "");
        if (!id || seen.has(id) || !validProfiles.has(id)) continue;
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }, [selectedBotTeams, teamProfiles, savedTeamMemberSelections]);

  const totalPlayers = selectedIds.length;
  const selectedSavedTeamsCount = selectedSavedTeams.length;
  const selectedBotTeamsCount = selectedBotTeams.length;
  const manualAssignedTeamsCount = React.useMemo(() => {
    const used = new Set<string>();
    for (const pid of selectedIds || []) {
      const tid = teamAssignments[pid];
      if (tid) used.add(String(tid));
    }
    return used.size;
  }, [selectedIds, teamAssignments]);

  // Bull composition selects four individuals; no provisional manual assignments required.
  const bullPoolMode = participantMode==="teams" && teamFormatCount===2 && teamFormatSize===2 && doublesSetup.doublesFormation!=="configured";
  const bullPoolIds = selectedIds.filter((id: string)=>humanProfiles.some((p: {id: string})=>p.id===id));
  // ---- conditions pour pouvoir démarrer ----
  const canStart = React.useMemo(() => {
    if (bullPoolMode) return bullPoolIds.length===4 && new Set(bullPoolIds).size===4;
    if (configViewMode === "guided" && participantMode === "teams") {
      const selectedTeams = teamsSourceMode === "saved" || teamsSourceMode === "auto"
        ? selectedSavedTeams.map((team: any) => {
            const chosen = savedTeamMemberSelections[String(team?.id)] ?? team?.playerIds ?? [];
            return (chosen || []).map(String).filter((id: string) => teamProfiles.some((p: any) => String(p?.id) === id));
          })
        : [
            ...(["gold", "pink", "blue", "green"] as const).map((tid) =>
              selectedIds.filter((id) => teamAssignments[id] === tid)
            ).filter((ids) => ids.length > 0),
            ...selectedBotTeams.map((team: any) => {
              const chosen = savedTeamMemberSelections[String(team?.id)] ?? team?.playerIds ?? [];
              return (chosen || []).map(String).filter((id: string) => teamProfiles.some((p: any) => String(p?.id) === id));
            }),
          ];
      const ids = selectedTeams.flat().map(String);
      return selectedTeams.length === teamFormatCount && selectedTeams.every((members) => members.length === teamFormatSize)
        && new Set(ids).size === ids.length;
    }
    if (participantMode === "teams") {
      if (teamsSourceMode === "saved" || teamsSourceMode === "auto") return selectedSavedTeamsCount >= 2 && savedTeamPlayerIds.length >= 2;
      if (selectedBotTeamsCount > 0) return manualAssignedTeamsCount + selectedBotTeamsCount >= 2;
      return totalPlayers >= 4;
    }
    if (totalPlayers === 0) return false;
    if (matchMode === "solo") return totalPlayers === 2;
    if (matchMode === "multi") return totalPlayers >= 2;
    return totalPlayers >= 4; // équipes manuelles legacy
  }, [bullPoolMode,bullPoolIds.join("|"), configViewMode, participantMode, totalPlayers, matchMode, teamsSourceMode, selectedSavedTeamsCount, savedTeamPlayerIds.length, selectedBotTeamsCount, manualAssignedTeamsCount, teamFormatCount, teamFormatSize, selectedSavedTeams, selectedBotTeams, savedTeamMemberSelections, teamProfiles, selectedIds, teamAssignments]);

  const matchTimerAvailable=legVictoryTarget===1 && setVictoryTarget===1;
  const effectiveTimedRules=normalizeX01TimedRules(timedRules,matchTimerAvailable);
  React.useEffect(()=>{if(!matchTimerAvailable && timedRules.matchTimerSeconds)setTimedRules(v=>normalizeX01TimedRules(v,false));},[matchTimerAvailable,timedRules.matchTimerSeconds]);
  const tieLegsNeeded = legVictoryMode==="first_to" ? legVictoryTarget : Math.floor(legVictoryTarget/2)+1;
  const tieSides = participantMode==="teams" || matchMode==="teams" ? teamFormatCount : selectedIds.length;
  const tieBreakAvailable=x01TieBreakAvailable(tieSides,tieLegsNeeded,effectiveTimedRules.matchTimerSeconds);
  const effectiveTieBreak=normalizeSetTieBreak(tieBreak,tieBreakAvailable);
  React.useEffect(()=>{if(!tieBreakAvailable && tieBreak.scope!=="off")setTieBreak({...defaultSetTieBreak});},[tieBreakAvailable,tieBreak.scope]);
  const ruleSteps=x01RuleSteps(tieBreakAvailable,effectiveTieBreak,matchTimerAvailable);
  const guidedSteps = ["Awena","Participants",participantMode==="teams"?"Format des équipes":"Duel ou Multi",
    participantMode==="teams"&&!bullPoolMode?"Choix équipes":"Choix joueurs","Ordre de départ","Score","Format de match",...ruleSteps,"Saisie","Audio","Récap"];
  const activeGuidedStep=guidedSteps[Math.min(guidedStep,guidedSteps.length-1)];
  const guidedMaxStep = Math.max(0, guidedSteps.length - 1);
  React.useEffect(() => {
    setGuidedStep((step) => Math.max(0, Math.min(step, guidedMaxStep)));
  }, [guidedMaxStep]);

  const guidedNext = React.useCallback(() => {
    setGuidedStep((step) => Math.min(guidedMaxStep, step + 1));
    try { contentRef.current?.scrollTo({ top: 0, left: 0, behavior: "smooth" }); } catch {}
  }, [guidedMaxStep]);

  const guidedPrev = React.useCallback(() => {
    setGuidedStep((step) => Math.max(0, step - 1));
    try { contentRef.current?.scrollTo({ top: 0, left: 0, behavior: "smooth" }); } catch {}
  }, []);

  const guidedSelectionLabel = React.useMemo(() => {
    if (participantMode === "teams") {
      const teamCount = teamsSourceMode === "saved" || teamsSourceMode === "auto" ? selectedSavedTeamsCount : manualAssignedTeamsCount + selectedBotTeamsCount;
      const playerCount = teamsSourceMode === "saved" || teamsSourceMode === "auto" ? savedTeamPlayerIds.length : totalPlayers + botTeamPlayerIds.length;
      return `${teamCount} équipe${teamCount > 1 ? "s" : ""} • ${playerCount} joueur${playerCount > 1 ? "s" : ""}`;
    }
    return `${totalPlayers} profil${totalPlayers > 1 ? "s" : ""}`;
  }, [participantMode, teamsSourceMode, selectedSavedTeamsCount, manualAssignedTeamsCount, selectedBotTeamsCount, savedTeamPlayerIds.length, totalPlayers, botTeamPlayerIds.length]);

  // ---- désactivation visuelle des modes impossibles ----
  const soloDisabled = totalPlayers !== 2;
  const multiDisabled = totalPlayers < 2;
  const teamsDisabled = false;

  React.useEffect(() => {
    if (participantMode === "teams") setMatchMode("teams");
    else if (matchMode === "teams") setMatchMode(totalPlayers >= 3 ? "multi" : "solo");
  }, [participantMode]);

  React.useEffect(() => {
    if (participantMode === "teams") setMatchMode("teams");
  }, [participantMode, teamsSourceMode]);

  function toggleSavedTeamMember(teamId: string, playerId: string) {
    setSavedTeamMemberSelections((prev) => {
      const tid = String(teamId || "");
      const baseTid = x01TeamBaseId(tid);
      const team = selectableDartsTeams.find((t: any) => String(t.id) === baseTid);
      const allIds = (Array.isArray((team as any)?.playerIds) ? (team as any).playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
      const current = Array.isArray(prev[tid]) ? prev[tid] : allIds;
      const pid = String(playerId || "");
      if (configViewMode === "guided" && participantMode === "teams" && !current.includes(pid) && current.length >= teamFormatSize) return prev;
      const next = current.includes(pid) ? current.filter((id) => id !== pid) : [...current, pid];
      return { ...prev, [tid]: next };
    });
  }

  function ensureSavedTeamMembersInitialized(tid: string, teamList: any[]) {
    setSavedTeamMemberSelections((prev) => {
      if (prev[tid]) return prev;
      const baseTid = x01TeamBaseId(tid);
      const team = teamList.find((t: any) => String(t.id || t.baseTeamId) === baseTid) || findRememberedGeneratedTeam(baseTid);
      const allIds = (Array.isArray((team as any)?.playerIds) ? (team as any).playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
      return { ...prev, [tid]: configViewMode === "guided" && participantMode === "teams" ? allIds.slice(0, teamFormatSize) : allIds };
    });
  }


  function addStoredTeamSelection(teamId: string, playerIds: string[]) {
    const tid = String(teamId || "");
    const picked = Array.from(new Set((playerIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
    if (!tid || picked.length <= 0) return;
    if (configViewMode === "guided" && participantMode === "teams" && picked.length !== teamFormatSize) return;
    setPlayerDartSets((prev) => {
      let changed = false;
      const next = { ...(prev || {}) };
      for (const pid of picked) {
        if (!humanProfiles.some((p: any) => String(p?.id) === String(pid))) continue;
        if (Object.prototype.hasOwnProperty.call(next, pid)) continue;
        next[pid] = x01MostUsedDartSetIdForProfile(pid, humanProfiles);
        changed = true;
      }
      return changed ? next : prev;
    });
    setSelectedStoredTeamIds((prev) => {
      const arr = Array.isArray(prev) ? prev : [];
      if (configViewMode === "guided" && participantMode === "teams" && arr.length + selectedBotTeamIds.length >= teamFormatCount) return arr;
      const same = arr.filter((id: any) => x01TeamBaseId(id) === tid);
      const nextId = same.length > 0 ? `${tid}__slot_${x01TeamSuffix(same.length)}` : tid;
      setSavedTeamMemberSelections((old) => ({ ...old, [nextId]: picked }));
      return [...arr, nextId];
    });
  }

  function removeStoredTeamSelection(instanceId: string) {
    const tid = String(instanceId || "");
    if (!tid) return;
    setSelectedStoredTeamIds((prev) => (Array.isArray(prev) ? prev.filter((id) => String(id) !== tid) : []));
    setSavedTeamMemberSelections((prev) => {
      const next = { ...(prev || {}) };
      delete next[tid];
      return next;
    });
  }

  function toggleStoredTeam(teamId: string) {
    const tid = String(teamId || "");
    const team = (storedDartsTeams as any[]).find((t: any) => String(t.id) === tid);
    setSelectedStoredTeamIds((prev) => {
      const arr = Array.isArray(prev) ? prev : [];
      if (configViewMode === "guided" && participantMode === "teams" && arr.length + selectedBotTeamIds.length >= teamFormatCount) return arr;
      const same = arr.filter((id: any) => x01TeamBaseId(id) === tid);
      const allIds = (Array.isArray((team as any)?.playerIds) ? (team as any).playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
      const used = new Set<string>();
      for (const raw of same) {
        const chosen = savedTeamMemberSelections[String(raw)] || savedTeamMemberSelections[tid] || [];
        for (const pid of (Array.isArray(chosen) ? chosen : [])) used.add(String(pid));
      }
      if (same.length > 0 && allIds.length > 0 && allIds.filter((pid: string) => !used.has(pid)).length < 1) return arr;
      const nextId = same.length > 0 ? `${tid}__slot_${x01TeamSuffix(same.length)}` : tid;
      return [...arr, nextId];
    });
    ensureSavedTeamMembersInitialized(tid, storedDartsTeams as any[]);
  }

  function addBotTeamSelection(teamId: string, playerIds: string[]) {
    const tid = String(teamId || "");
    const picked = Array.from(new Set((playerIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
    if (!tid || picked.length <= 0) return;
    if (configViewMode === "guided" && participantMode === "teams" && picked.length !== teamFormatSize) return;
    setSelectedBotTeamIds((prev) => {
      const arr = Array.isArray(prev) ? prev : [];
      if (configViewMode === "guided" && participantMode === "teams" && arr.length + selectedStoredTeamIds.length >= teamFormatCount) return arr;
      const same = arr.filter((id: any) => x01TeamBaseId(id) === tid);
      const nextId = same.length > 0 ? `${tid}__slot_${x01TeamSuffix(same.length)}` : tid;
      setSavedTeamMemberSelections((old) => ({ ...old, [nextId]: picked }));
      return [...arr, nextId];
    });
  }

  function removeBotTeamSelection(instanceId: string) {
    const tid = String(instanceId || "");
    if (!tid) return;
    setSelectedBotTeamIds((prev) => (Array.isArray(prev) ? prev.filter((id) => String(id) !== tid) : []));
    setSavedTeamMemberSelections((prev) => {
      const next = { ...(prev || {}) };
      delete next[tid];
      return next;
    });
  }

  function toggleBotTeam(teamId: string) {
    const tid = String(teamId || "");
    const team = (botDartsTeams as any[]).find((t: any) => String(t.id) === tid);
    const allIds = (Array.isArray((team as any)?.playerIds) ? (team as any).playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
    addBotTeamSelection(tid, configViewMode === "guided" && participantMode === "teams" ? allIds.slice(0, teamFormatSize) : (allIds.length ? [allIds[0]] : []));
  }

  function buildExternalTeamConfigs(teamList: any[]) {
    return (teamList || [])
      .map((team: any, index: number) => {
        const tid = String(team.id || `saved-${index}`);
        const baseTid = x01TeamBaseId(team);
        const allIds = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((id: any) => String(id || "")).filter(Boolean);
        const occurrence = (teamList || []).slice(0, index).filter((t: any) => x01TeamBaseId(t) === baseTid).length;
        const defaultMembers = allIds.slice(occurrence * 2, occurrence * 2 + 2);
        const selectedMembers = Array.isArray(savedTeamMemberSelections[tid]) ? savedTeamMemberSelections[tid] : (defaultMembers.length ? defaultMembers : allIds);
        const ids = selectedMembers
          .map((id: any) => String(id || ""))
          .filter((id: string) => !!id && teamProfiles.some((p: any) => String(p.id) === id));
        return {
          id: tid,
          name: String(team.name || `Équipe ${index + 1}`),
          color: ["#f7c85c", "#ff4fa2", "#4fc3ff", "#6dff7c"][index % 4],
          logoDataUrl: team.logoDataUrl ?? team.logoUrl ?? team.avatarUrl ?? null,
          avatarUrl: team.logoDataUrl ?? team.logoUrl ?? team.avatarUrl ?? null,
          isBotTeam: !!team.isBotTeam,
          botLevel: team.botLevel ?? team.botTeamLevel ?? undefined,
          botTeamLevel: team.botTeamLevel ?? undefined,
          players: ids,
        };
      })
      .filter((team: any) => Array.isArray(team.players) && team.players.length > 0);
  }

  function validateSavedTeams() {
    if (selectedSavedTeams.length < 2) {
      alert("Sélectionne au moins 2 équipes enregistrées ou équipes BOTS IA.");
      return null;
    }

    const teams = buildExternalTeamConfigs(selectedSavedTeams);

    if (teams.length < 2) {
      alert("Les équipes sélectionnées doivent contenir au moins 1 joueur chacune.");
      return null;
    }
    if (configViewMode === "guided" && participantMode === "teams") {
      const ids = teams.flatMap((team: any) => team.players || []).map(String);
      if (teams.length !== teamFormatCount || teams.some((team: any) => team.players.length !== teamFormatSize) || new Set(ids).size !== ids.length) {
        alert(`Format choisi : exactement ${teamFormatCount} équipes de ${teamFormatSize} membres distincts.`);
        return null;
      }
    }

    return teams;
  }

  // ---- validation mode équipes ----
  function validateTeams() {
    const teamBuckets: Record<TeamId, string[]> = { gold: [], pink: [], blue: [], green: [] };

    selectedIds.forEach((pid) => {
      const tId = teamAssignments[pid];
      if (tId) teamBuckets[tId].push(pid);
    });

    const usedTeams = (Object.keys(teamBuckets) as TeamId[]).filter((tid) => teamBuckets[tid].length > 0);
    const manualTeams = usedTeams.map((tid) => ({
      id: tid,
      name: TEAM_LABELS[tid],
      color: TEAM_COLORS[tid],
      // Les logos existants doivent suivre le passage configuration -> partie.
      logoDataUrl: ({ gold: teamGoldLogo, pink: teamPinkLogo, blue: teamBlueLogo, green: teamGreenLogo } as Record<TeamId, string>)[tid],
      players: teamBuckets[tid],
    }));
    const botTeams = buildExternalTeamConfigs(selectedBotTeams);
    if (configViewMode === "guided" && participantMode === "teams") {
      const combined = [...manualTeams, ...botTeams];
      const ids = combined.flatMap((team: any) => team.players || []).map(String);
      if (combined.length !== teamFormatCount || combined.some((team: any) => team.players.length !== teamFormatSize) || new Set(ids).size !== ids.length) {
        alert(`Format choisi : exactement ${teamFormatCount} équipes de ${teamFormatSize} membres distincts.`);
        return null;
      }
    }

    // Si des équipes BOTS IA sont ajoutées, elles deviennent des équipes adverses
    // à part entière. On autorise donc 1 équipe manuelle + 1 équipe BOT IA,
    // ou 2 équipes BOT IA, sans forcer la règle stricte 2v2/3v3 manuelle.
    if (botTeams.length > 0) {
      if (manualTeams.length + botTeams.length < 2) {
        alert("Compose au moins 1 équipe manuelle ou sélectionne 2 équipes BOTS IA.");
        return null;
      }
      return [...manualTeams, ...botTeams];
    }

    if (usedTeams.length < 2) {
      alert(t("x01v3.teams.needTwoTeams", "Sélectionne au moins 2 équipes (Gold / Pink / Blue / Green)."));
      return null;
    }

    const sizes = Array.from(new Set(usedTeams.map((tid) => teamBuckets[tid].length))).filter((n) => n > 0);

    if (sizes.length !== 1) {
      alert(t("x01v3.teams.sameSize", "Toutes les équipes doivent avoir le même nombre de joueurs."));
      return null;
    }

    const size = sizes[0];
    const teamCount = usedTeams.length;

    const ok =
      (teamCount === 2 && (size === 2 || size === 3 || size === 4)) ||
      (teamCount === 3 && size === 2) ||
      (teamCount === 4 && size === 2);

    if (!ok) {
      alert(
        t(
          "x01v3.teams.invalidCombo",
          "Combinaisons autorisées : 2v2, 3v3, 4v4, 2v2v2 ou 2v2v2v2."
        )
      );
      return null;
    }

    return manualTeams;
  }

  // ---------------------------------------------------------------------------
  // AWENA VOICE X01 V8.6 — dialogue de configuration guidée
  // ---------------------------------------------------------------------------
  const awenaVoiceSpeak = React.useCallback(async (text: string, nextStep?: X01AwenaVoiceStep) => {
    setAwenaVoicePrompt(text);
    if (nextStep) setAwenaVoiceStep(nextStep);
    try { await awena?.say?.(text); } catch {}
  }, [awena]);

  const stopAwenaVoiceSetup = React.useCallback(async (message?: string) => {
    setAwenaVoiceSetupActive(false);
    setAwenaVoiceStep("idle");
    setAwenaVoiceDialogOwner(null);
    if (message) {
      try { await awena?.say?.(message); } catch {}
    }
  }, [awena]);

  const startAwenaVoiceSetup = React.useCallback(async () => {
    setAwenaVoiceDialogOwner("x01-config");
    setAwenaVoiceSetupActive(true);
    setAwenaVoiceLastHeard("");
    setConfigViewMode("guided");
    setGuidedStep(0);
    await awenaVoiceSpeak(
      "Très bien. Je lance la configuration vocale de votre partie X01. Tu peux dire annule à tout moment. Première question : souhaites-tu jouer avec des joueurs individuels, ou avec des équipes enregistrées ?",
      "participant",
    );
  }, [awenaVoiceSpeak]);

  React.useEffect(() => {
    if (!voiceSetupRequested) return;
    const requestKey = String(voiceSetupRequestId ?? "voice-x01");
    if (awenaVoiceRequestSeenRef.current === requestKey) return;
    awenaVoiceRequestSeenRef.current = requestKey;
    void startAwenaVoiceSetup();
  }, [voiceSetupRequested, voiceSetupRequestId, startAwenaVoiceSetup]);

  React.useEffect(() => {
    return () => {
      setAwenaVoiceDialogOwner(null);
    };
  }, []);

  React.useEffect(() => {
    if (!awenaVoiceSetupActive || typeof window === "undefined") return;

    const onTranscript = (event: Event) => {
      const detail = (event as CustomEvent<any>)?.detail || {};
      if (detail.final === false) return;
      const raw = String(detail.text || "").trim();
      const text = x01VoiceNorm(raw);
      if (!text) return;
      setAwenaVoiceLastHeard(raw);

      void (async () => {
        if (/\b(annule|annuler|stop|arrete|arreter|abandonne|quitte)\b/.test(text)) {
          await stopAwenaVoiceSetup("D'accord. J'annule la configuration vocale X01. Les réglages déjà choisis restent visibles à l'écran.");
          return;
        }
        if (/\b(recommence|recommencer|restart|depuis le debut)\b/.test(text)) {
          await startAwenaVoiceSetup();
          return;
        }

        if (awenaVoiceStep === "participant") {
          if (/\b(equipe|equipes|team|teams)\b/.test(text)) {
            setParticipantMode("teams");
            setMatchMode("teams");
            setGuidedStep(0);
            await awenaVoiceSpeak("Très bien, une partie par équipes. Pour ce pilote vocal, je peux sélectionner directement tes équipes enregistrées. Dis équipes enregistrées pour continuer. Tu peux aussi dire joueurs pour revenir en mode individuel.", "team-source");
            return;
          }
          if (/\b(joueur|joueurs|profil|profils|individuel|individuels|duel|multi)\b/.test(text)) {
            setParticipantMode("players");
            setMatchMode(/\bmulti\b/.test(text) ? "multi" : "solo");
            setGuidedStep(3);
            await awenaVoiceSpeak("Parfait. Prononce maintenant les noms des joueurs ou des bots qui participent, dans une seule phrase. Tu peux aussi dire moi pour inclure ton profil actif.", "players");
            return;
          }
          await awenaVoiceSpeak("Je n'ai pas compris. Dis joueurs, ou équipes.");
          return;
        }

        if (awenaVoiceStep === "team-source") {
          if (/\b(joueur|joueurs|individuel)\b/.test(text)) {
            setParticipantMode("players");
            setMatchMode("solo");
            setGuidedStep(3);
            await awenaVoiceSpeak("D'accord, mode joueurs. Prononce les noms des participants.", "players");
            return;
          }
          if (/\b(enregistree|enregistrees|saved|existante|existantes|equipe|equipes)\b/.test(text)) {
            setTeamsSourceMode("saved");
            setGuidedStep(3);
            const names = (storedDartsTeams || []).slice(0, 12).map((team: any) => team?.name).filter(Boolean);
            await awenaVoiceSpeak(names.length
              ? `Prononce le nom d'au moins deux équipes enregistrées. Équipes disponibles : ${names.join(", ")}.`
              : "Je ne trouve aucune équipe enregistrée pour les fléchettes. Tu peux dire joueurs pour configurer une partie individuelle.", "teams");
            return;
          }
          if (/\b(manuel|manuelle|brassage|auto|automatique)\b/.test(text)) {
            await awenaVoiceSpeak("La composition vocale des équipes manuelles et le brassage automatique arriveront dans une prochaine extension. Pour ce pilote X01, dis équipes enregistrées ou joueurs.");
            return;
          }
          await awenaVoiceSpeak("Dis équipes enregistrées, ou joueurs.");
          return;
        }

        if (awenaVoiceStep === "players") {
          const candidates: any[] = [
            ...(humanProfiles || []).map((p: any) => ({ ...p, __voiceName: p?.name || p?.displayName || "" })),
            ...(botProfiles || []).map((p: any) => ({ ...p, __voiceName: p?.name || "" })),
          ];
          let matches = candidates.filter((p: any) => x01VoiceNameMatches(text, p.__voiceName));
          matches = matches.filter((p: any) => !matches.some((other: any) => other !== p && x01VoiceNorm(other.__voiceName).length > x01VoiceNorm(p.__voiceName).length && x01VoiceNorm(other.__voiceName).includes(x01VoiceNorm(p.__voiceName))));
          const ids = Array.from(new Set(matches.map((p: any) => String(p?.id || "")).filter(Boolean)));
          if (/\b(moi|me|mon profil)\b/.test(text) && activeProfileId) ids.unshift(String(activeProfileId));
          const uniqueIds = Array.from(new Set(ids));
          if (uniqueIds.length < 2) {
            const names = candidates.slice(0, 14).map((p: any) => p.__voiceName).filter(Boolean);
            await awenaVoiceSpeak(`Je n'ai identifié que ${uniqueIds.length} participant. Il m'en faut au moins deux. Répète les noms clairement.${names.length ? ` Exemples disponibles : ${names.join(", ")}.` : ""}`);
            return;
          }
          playersTouchedRef.current = true;
          setSelectedIds(uniqueIds);
          setMatchMode(uniqueIds.length === 2 ? "solo" : "multi");
          setGuidedStep(5);
          const pickedNames = candidates.filter((p: any) => uniqueIds.includes(String(p?.id))).map((p: any) => p.__voiceName);
          await awenaVoiceSpeak(`J'ai sélectionné ${pickedNames.join(", ")}. Quel score de départ veux-tu : 301, 501, 701, 901 ou 1001 ?`, "start-score");
          return;
        }

        if (awenaVoiceStep === "teams") {
          const matched = (storedDartsTeams || []).filter((team: any) => x01VoiceNameMatches(text, team?.name || ""));
          if (matched.length < 2) {
            await awenaVoiceSpeak(`Je n'ai identifié que ${matched.length} équipe. Prononce au moins deux noms d'équipes enregistrées.`);
            return;
          }
          setSelectedStoredTeamIds([]);
          setSelectedBotTeamIds([]);
          setSavedTeamMemberSelections({});
          setDoublesSetup({...DEFAULT_DOUBLES_SETUP});
          matched.forEach((team: any) => addStoredTeamSelection(String(team.id), (team.playerIds || []).map(String)));
          setParticipantMode("teams");
          setMatchMode("teams");
          setTeamsSourceMode("saved");
          setGuidedStep(5);
          await awenaVoiceSpeak(`Équipes sélectionnées : ${matched.map((team: any) => team.name).join(", ")}. Quel score de départ veux-tu : 301, 501, 701, 901 ou 1001 ?`, "start-score");
          return;
        }

        if (awenaVoiceStep === "start-score") {
          const value = x01VoiceStartScore(text);
          if (!value) {
            await awenaVoiceSpeak("Je n'ai pas reconnu le score. Dis 301, 501, 701, 901 ou 1001.");
            return;
          }
          startTouchedRef.current = true;
          setStartScore(value);
          await awenaVoiceSpeak(`${value}, c'est noté. Pour l'entrée en jeu, veux-tu Simple In, Double In ou Master In ?`, "in-mode");
          return;
        }

        if (awenaVoiceStep === "in-mode") {
          const mode = x01VoiceMode(text);
          if (!mode) {
            await awenaVoiceSpeak("Dis Simple In, Double In ou Master In.");
            return;
          }
          setInMode(mode as InModeV3);
          await awenaVoiceSpeak(`${mode} in. Et pour terminer : Simple Out, Double Out ou Master Out ?`, "out-mode");
          return;
        }

        if (awenaVoiceStep === "out-mode") {
          const mode = x01VoiceMode(text);
          if (!mode) {
            await awenaVoiceSpeak("Dis Simple Out, Double Out ou Master Out.");
            return;
          }
          outTouchedRef.current = true;
          setOutMode(mode as OutModeV3);
          setGuidedStep(6);
          await awenaVoiceSpeak(`${mode} out. Veux-tu jouer un match directement en legs, ou un format en sets ?`, "format-unit");
          return;
        }

        if (awenaVoiceStep === "format-unit") {
          if (/\b(set|sets|manche|manches)\b/.test(text)) {
            setMatchFormatUnit("sets");
            await awenaVoiceSpeak("D'accord, format en sets. Donne le format des sets, par exemple Best Of 5 sets, ou premier à 3 sets.", "set-format");
            return;
          }
          if (/\b(leg|legs|direct|directement)\b/.test(text)) {
            setMatchFormatUnit("legs");
            setMatchVictoryMode("best_of");
            setSetVictoryTarget(1);
            setSetsToWin(1);
            await awenaVoiceSpeak("D'accord, legs directs. Donne le format, par exemple Best Of 5 legs, ou premier à 3 legs.", "leg-format");
            return;
          }
          await awenaVoiceSpeak("Dis sets, ou legs.");
          return;
        }

        if (awenaVoiceStep === "set-format") {
          const victory = x01VoiceVictory(text);
          if (!victory) {
            await awenaVoiceSpeak("Je n'ai pas reconnu le format. Dis par exemple Best Of 5, ou premier à 3.");
            return;
          }
          const target = Math.max(1, Math.min(13, victory.target));
          setMatchVictoryMode(victory.mode);
          setSetVictoryTarget(target);
          setSetsToWin(totalCountFromSelection(victory.mode, target));
          setMatchFormatUnit("sets");
          await awenaVoiceSpeak(`${victory.mode === "first_to" ? `Premier à ${target}` : `Best Of ${target}`} sets. Maintenant, combien de legs par set ? Dis par exemple Best Of 5 legs, ou premier à 3 legs.`, "leg-format");
          return;
        }

        if (awenaVoiceStep === "leg-format") {
          const victory = x01VoiceVictory(text);
          if (!victory) {
            await awenaVoiceSpeak("Je n'ai pas reconnu le format des legs. Dis par exemple Best Of 5, ou premier à 3.");
            return;
          }
          const target = Math.max(1, Math.min(31, victory.target));
          setLegVictoryMode(victory.mode);
          setLegVictoryTarget(target);
          setLegsPerSet(totalCountFromSelection(victory.mode, target));
          await awenaVoiceSpeak(`${victory.mode === "first_to" ? `Premier à ${target}` : `Best Of ${target}`} legs. Pour l’ordre de départ, ${participantMode==="teams"&&teamFormatCount===2&&teamFormatSize===2 ? "veux-tu décider à la bulle, garder l’ordre actuel, ou choisir au hasard ?" : "veux-tu alterné ou aléatoire ?"}`, "serve");
          return;
        }

        if (awenaVoiceStep === "serve") {
          const isVoiceDouble = participantMode==="teams" && teamFormatCount===2 && teamFormatSize===2;
          if (/\b(aleatoire|random|hasard)\b/.test(text)) {
            setServeMode("random");
            if(isVoiceDouble) setDoublesSetup({...DEFAULT_DOUBLES_SETUP,doublesLeaderMode:"random",doublesStartMode:"random"});
          } else if (/\b(alterne|alternance|tour a tour|ordre actuel|actuel)\b/.test(text)) {
            setServeMode("alternate");
            if(isVoiceDouble) setDoublesSetup({...DEFAULT_DOUBLES_SETUP,doublesLeaderMode:"configured",doublesStartMode:"configured"});
          } else if(isVoiceDouble && /\b(bull|bulle)\b/.test(text)) {
            setServeMode("alternate");
            setDoublesSetup({...DEFAULT_DOUBLES_SETUP});
          } else {
            await awenaVoiceSpeak(isVoiceDouble?"Dis bulle, ordre actuel, ou aléatoire.":"Dis alterné, ou aléatoire.");
            return;
          }
          setGuidedStep(7);
          await awenaVoiceSpeak("Quelle méthode de saisie veux-tu pendant la partie : keypad, cible, presets, ou voice pour annoncer les fléchettes ?", "score-input");
          return;
        }

        if (awenaVoiceStep === "score-input") {
          let method: ScoreInputMethod | null = null;
          if (/\b(voice|voix|vocal|vocale|dictee)\b/.test(text)) method = "voice";
          else if (/\b(cible|dartboard|plateau)\b/.test(text)) method = "dartboard";
          else if (/\b(preset|presets|raccourci|raccourcis)\b/.test(text)) method = "presets";
          else if (/\b(keypad|clavier|manuel|manuelle|bouton|boutons)\b/.test(text)) method = "keypad";
          if (!method) {
            await awenaVoiceSpeak("Dis keypad, cible, presets, ou voice.");
            return;
          }
          selectScoreInputMethod(method);
          await awenaVoiceSpeak(`${method} sélectionné. Veux-tu activer les sons arcade ?`, "arcade");
          return;
        }

        if (awenaVoiceStep === "arcade") {
          if (!x01VoiceYes(text) && !x01VoiceNo(text)) { await awenaVoiceSpeak("Réponds oui ou non pour les sons arcade."); return; }
          setArcadeEnabled(x01VoiceYes(text));
          await awenaVoiceSpeak("Veux-tu activer les bruitages d'impact des fléchettes ?", "hits");
          return;
        }

        if (awenaVoiceStep === "hits") {
          if (!x01VoiceYes(text) && !x01VoiceNo(text)) { await awenaVoiceSpeak("Réponds oui ou non pour les bruitages."); return; }
          setHitEnabled(x01VoiceYes(text));
          await awenaVoiceSpeak("Veux-tu activer la voix pendant la partie ?", "game-voice");
          return;
        }

        if (awenaVoiceStep === "game-voice") {
          if (!x01VoiceYes(text) && !x01VoiceNo(text)) { await awenaVoiceSpeak("Réponds oui ou non pour la voix de partie."); return; }
          setVoiceEnabled(x01VoiceYes(text));
          await awenaVoiceSpeak("Veux-tu utiliser un comptage externe, par exemple un téléphone, une caméra, Scolia ou Grandarts ?", "external");
          return;
        }

        if (awenaVoiceStep === "external") {
          if (x01VoiceNo(text)) {
            setExternalScoringEnabled(false);
          } else if (x01VoiceYes(text)) {
            setExternalScoringEnabled(true);
            setVoiceScoreEnabled(false);
            await awenaVoiceSpeak("Quel appareil externe : téléphone, caméra locale, bridge, Scolia, Grandarts ou Bluetooth ?", "external-device");
            return;
          } else {
            await awenaVoiceSpeak("Réponds oui ou non pour le comptage externe.");
            return;
          }
        }

        if (awenaVoiceStep === "external-device") {
          let device: string | null = null;
          if (/\b(telephone|phone|mobile|smartphone)\b/.test(text)) device = "phone_companion";
          else if (/\b(camera|local)\b/.test(text)) device = "camera_assisted";
          else if (/\b(scolia)\b/.test(text)) device = "scolia";
          else if (/\b(grandarts|gran darts|grand arts)\b/.test(text)) device = "grandarts";
          else if (/\b(bluetooth)\b/.test(text)) device = "bluetooth";
          else if (/\b(bridge|websocket)\b/.test(text)) device = "websocket_bridge";
          if (!device) { await awenaVoiceSpeak("Dis téléphone, caméra locale, bridge, Scolia, Grandarts ou Bluetooth."); return; }
          setExternalDeviceMode(device);
        }

        if (awenaVoiceStep === "external" || awenaVoiceStep === "external-device") {
          setGuidedStep(9);
          const playerLabel = participantMode === "teams"
            ? `${selectedSavedTeamsCount || selectedStoredTeamIds.length} équipes`
            : (selectedParticipantProfiles || []).map((p: any) => p?.name).filter(Boolean).join(", ") || `${selectedIds.length} joueurs`;
          const formatLabel = formatSummaryLabel(matchVictoryMode, setVictoryTarget, setsToWin, legVictoryMode, legVictoryTarget, legsPerSet);
          await awenaVoiceSpeak(`Récapitulatif. ${playerLabel}. Départ ${startScore}. ${inMode} in, ${outMode} out. Format ${formatLabel}. Ordre ${participantMode==="teams"&&teamFormatCount===2&&teamFormatSize===2 ? `ouvreurs : ${doublesLeaderLabel(doublesSetup.doublesLeaderMode)}, première équipe : ${doublesStartLabel(doublesSetup.doublesStartMode)} puis alternance` : serveMode === "alternate" ? "alterné" : serveMode === "random" ? "aléatoire" : serveMode === "bull" ? "bull" : "manuel"}. Saisie ${scoreInputMethod}. Sons arcade ${arcadeEnabled ? "activés" : "désactivés"}, bruitages ${hitEnabled ? "activés" : "désactivés"}, voix de partie ${voiceEnabled ? "activée" : "désactivée"}. Comptage externe ${externalScoringEnabled ? "activé" : "désactivé"}. Si tout est correct, dis oui lance la partie. Sinon, dis recommence ou annule.`, "confirm");
          return;
        }

        if (awenaVoiceStep === "confirm") {
          if (x01VoiceYes(text)) {
            setAwenaVoiceSetupActive(false);
            setAwenaVoiceStep("idle");
            setAwenaVoiceDialogOwner(null);
            try { await awena?.say?.("Parfait. Configuration validée. Je lance la partie X01."); } catch {}
            handleStart();
            return;
          }
          if (x01VoiceNo(text)) {
            await awenaVoiceSpeak("D'accord. Dis recommence pour reprendre la configuration vocale depuis le début, ou annule pour garder la page et modifier les réglages manuellement.");
            return;
          }
          await awenaVoiceSpeak("Dis oui lance la partie, recommence, ou annule.");
        }
      })();
    };

    window.addEventListener(AWENA_VOICE_TRANSCRIPT_EVENT, onTranscript as EventListener);
    return () => window.removeEventListener(AWENA_VOICE_TRANSCRIPT_EVENT, onTranscript as EventListener);
  }, [
    awenaVoiceSetupActive, awenaVoiceStep, awenaVoiceSpeak, stopAwenaVoiceSetup, startAwenaVoiceSetup,
    activeProfileId, humanProfiles, botProfiles, storedDartsTeams, selectedStoredTeamIds.length,
    selectedSavedTeamsCount, selectedParticipantProfiles, selectedIds.length, participantMode,
    matchVictoryMode, setVictoryTarget, setsToWin, legVictoryMode, legVictoryTarget, legsPerSet,
    startScore, inMode, outMode, serveMode, doublesSetup, teamFormatCount, teamFormatSize, scoreInputMethod, arcadeEnabled, hitEnabled, voiceEnabled, crowdAmbienceEnabled,
    externalScoringEnabled, awena,
  ]);

  // ---- validation & lancement ----
  const ruleControl=(section:"timer"|"tie_break"|"sudden_death"|"all")=><X01TimedRulesSection accent={primary} value={effectiveTimedRules} onChange={setTimedRules} matchTimerAvailable={matchTimerAvailable}
      tieBreakAvailable={tieBreakAvailable} tieBreak={effectiveTieBreak} onTieBreak={setTieBreak} legsNeeded={tieLegsNeeded} singleSet={setsToWin<=1} section={section}/>;
  function handleStart() {
    if (!canStart) {
      if (bullPoolMode) { alert("Sélectionne exactement quatre joueurs pour la composition à la bulle."); return; }
      if (configViewMode === "guided" && participantMode === "teams") {
        alert(`Compose exactement ${teamFormatCount} équipes de ${teamFormatSize} membres distincts avant de lancer.`);
        return;
      }
      if (matchMode === "teams" && (teamsSourceMode === "saved" || teamsSourceMode === "auto")) {
        alert("Sélectionne au moins 2 équipes enregistrées avec des joueurs.");
        return;
      }
      if (matchMode === "teams" && teamsSourceMode === "manual" && selectedBotTeamsCount > 0) {
        alert("Assigne au moins une équipe manuelle ou sélectionne 2 équipes BOTS IA.");
        return;
      }
      if (matchMode === "teams" && teamsSourceMode === "manual" && totalPlayers < 4) {
        alert("Sélectionne au moins 4 joueurs pour composer des équipes manuelles.");
        return;
      }
      if (totalPlayers === 0) {
        alert(t("x01v3.config.needPlayer", "Sélectionne au moins un joueur local ou un BOT IA."));
        return;
      }
      if (matchMode === "solo" && totalPlayers !== 2) {
        alert(t("x01v3.config.needTwoPlayersSolo", "En mode Solo (1v1), sélectionne exactement 2 joueurs."));
        return;
      }
      if (totalPlayers < 2) {
        alert(t("x01v3.config.needTwoPlayers", "Sélectionne au moins 2 joueurs pour ce mode."));
        return;
      }
    }

    // 🔓 Audio: preload + unlock (clic utilisateur) -> permet l'intro & les SFX dès l'entrée en match
    try {
      x01SfxV3Preload();
      x01EnsureAudioUnlocked();
    } catch (e) {
      // ignore
    }

    let teams: null | Array<any> = null;

    if (bullPoolMode) {
      teams = [{id:"gold",name:TEAM_LABELS.gold,color:TEAM_COLORS.gold,logoDataUrl:teamGoldLogo,players:bullPoolIds.slice(0,2)},
        {id:"pink",name:TEAM_LABELS.pink,color:TEAM_COLORS.pink,logoDataUrl:teamPinkLogo,players:bullPoolIds.slice(2,4)}];
    } else if (participantMode === "teams" || matchMode === "teams") {
      teams = teamsSourceMode === "saved" || teamsSourceMode === "auto" ? validateSavedTeams() : validateTeams();
      if (!teams) return;
    }

    const effectivePlayerIds = bullPoolMode ? bullPoolIds :
      participantMode === "teams" && (teamsSourceMode === "saved" || teamsSourceMode === "auto")
        ? savedTeamPlayerIds
        : participantMode === "teams" && teamsSourceMode === "manual" && selectedBotTeams.length > 0
        ? Array.from(new Set([...(selectedIds || []), ...(botTeamPlayerIds || [])].map(String)))
        : selectedIds;

    const players = effectivePlayerIds
      .map((id) => {
        const human = allProfiles.find((p) => p.id === id);
        if (human) {
          const dartSetId = playerDartSets[human.id] ?? null;
          return {
            id: human.id,
            profileId: human.id,
            name: human.name,
            avatarDataUrl: (human as any).avatarDataUrl ?? null,
            isBot: !!(human as any).isBot,
            botLevel: (human as any).botLevel ?? undefined,
            countryCode: x01GetProfileCountryCode(human) || null,
            country: x01GetProfileCountryCode(human) || x01GetProfileCountryRaw(human) || null,
            dartSetId,
          };
        }

        const bot = botProfiles.find((b) => b.id === id);
        if (bot) {
          return {
            id: bot.id,
            profileId: null,
            name: bot.name,
            avatarDataUrl: bot.avatarDataUrl ?? null,
            isBot: true,
            botLevel: bot.botLevel ?? undefined,
            countryCode: x01GetProfileCountryCode(bot) || null,
            country: x01GetProfileCountryCode(bot) || x01GetProfileCountryRaw(bot) || null,
            dartsBrandKey: (bot as any).dartsBrandKey ?? (bot as any).dartBrandKey ?? null,
            dartBrandKey: (bot as any).dartBrandKey ?? (bot as any).dartsBrandKey ?? null,
            dartSetId: null,
          };
        }

        return null;
      })
      .filter(Boolean) as any[];

    const x01Variant = computeX01VariantForConfig(participantMode, matchMode, players.length);
    const normalizedVictoryMode: MatchVictoryModeV3 = matchVictoryMode === "first_to" ? "first_to" : "best_of";
    const normalizedLegVictoryMode: MatchVictoryModeV3 = legVictoryMode === "first_to" ? "first_to" : "best_of";
    const directLegsMatch = Number(setsToWin) <= 1 && Number(setVictoryTarget) <= 1;
    const normalizedMatchFormatUnit: MatchFormatUnitV3 = directLegsMatch ? "legs" : (matchFormatUnit === "legs" ? "legs" : "sets");
    const matchFormat = { type: normalizedVictoryMode, target: setVictoryTarget, unit: normalizedMatchFormatUnit };
    const setFormat = { type: normalizedVictoryMode, target: setVictoryTarget, unit: "sets" as MatchFormatUnitV3 };
    const legFormat = { type: normalizedLegVictoryMode, target: legVictoryTarget, unit: "legs" as MatchFormatUnitV3 };

    const baseCfg: any = {
      id: `x01v3-${Date.now()}`,
      startScore,
      x01StartScore: startScore,
      ...effectiveTimedRules,
      matchTimerScope:"bo1",
      setTieBreak: normalizeSetTieBreak(effectiveTieBreak,(teams?.length || players.length) === 2 && tieBreakAvailable),
      x01Variant,
      matchVictoryMode: normalizedVictoryMode,
      victoryMode: normalizedVictoryMode,
      matchFormat,
      setVictoryMode: normalizedVictoryMode,
      setVictoryTarget,
      legVictoryMode: normalizedLegVictoryMode,
      legVictoryTarget,
      setFormat,
      legFormat,
      inMode,
      entryRulesVersion: 1,
      outMode,
      legsPerSet,
      setsToWin,
      serveMode,
      // ✅ L'engine V3 se base sur `gameMode` ("solo" | "multi" | "teams")
      // `matchMode` reste un champ UI/backward-compat ("solo" | "multi" | "teams")
      gameMode: participantMode === "teams" || matchMode === "teams" ? "teams" : matchMode === "multi" ? "multi" : "solo",
      matchMode: participantMode === "teams" ? "teams" : matchMode,
      teamsSourceMode: bullPoolMode ? "manual" : participantMode === "teams" || matchMode === "teams" ? teamsSourceMode : undefined,
      // MULTI / FFA : choix utilisateur après le premier joueur fini
      multiFinishMode: matchMode === "multi" ? multiFinishMode : "stop_on_first",
      players,
      createdAt: Date.now(),

      // ✅ source de scoring (keypad vs appareils externes)
      scoringSource: externalScoringEnabled ? "external" : "manual",
      externalScoring: externalScoringEnabled,
      externalProvider: externalScoringEnabled ? externalDeviceMode : undefined,
      externalDeviceMode: externalScoringEnabled ? externalDeviceMode : undefined,
      externalBridgeUrl: externalScoringEnabled ? String(externalBridgeUrl || "").trim() : undefined,
      externalPollingUrl: externalScoringEnabled ? String(externalPollingUrl || "").trim() : undefined,
      externalBluetoothServiceUuid: externalScoringEnabled ? String(externalBluetoothServiceUuid || "").trim() : undefined,
      externalBluetoothCharacteristicUuid: externalScoringEnabled ? String(externalBluetoothCharacteristicUuid || "").trim() : undefined,

      // ✅ saisie vocale scores (3 fléchettes + confirmation oui/non)
      // (ignorée automatiquement si scoringSource=external)
      voiceScoreInputEnabled: voiceScoreEnabled,

      // ✅ NEW: méthode de saisie préférée (persistée aussi en localStorage)
      scoreInputDefaultMethod: (inMode === "double" || inMode === "master") && scoreInputMethod === "visit_score" ? "keypad" : scoreInputMethod,

      // ✅ audio config consommée par X01PlayV3
      audio: { arcadeEnabled, hitEnabled, voiceEnabled, voiceId, sfxVolume: profileSfxVolume, crowdAmbienceEnabled },
    };

    if ((participantMode === "teams" || matchMode === "teams") && teams) baseCfg.teams = teams;
    if (isDoublesRoster(baseCfg)) Object.assign(baseCfg,{doublesOrderVersion:1,...doublesSetup,serveMode:"alternate"});

    try {
      try {
        localStorage.setItem(SCORE_INPUT_LS_KEY, sanitizeScoreInputMethod(scoreInputMethod, { allowVisitScore: true }));
      } catch {}
      x01PersistLastSelectedPlayerIds(effectivePlayerIds);
      x01BumpPlayerUsage(effectivePlayerIds);
      try {
        if (typeof window !== "undefined") window.dispatchEvent(new Event("dc-x01-player-usage-updated"));
      } catch {}
      onStart(baseCfg as X01ConfigV3);
    } catch (e) {
      console.warn("[X01ConfigV3] onStart a échoué :", e);
    }
  }

  // ---------- MSS : sélecteurs flottants partagés avec le parcours KILLER ----------
  const premiumTeamLogos: Record<string, string> = {
    gold: teamGoldLogo, pink: teamPinkLogo, blue: teamBlueLogo, green: teamGreenLogo,
  };
  const premiumSelectedTeamCards = React.useMemo(() => {
    const teamProfilesById = new Map((teamProfiles || []).map((profile: any) => [String(profile.id), profile]));
    const groups: any[] = [];
    if (teamsSourceMode === "manual") {
      (["gold", "pink", "blue", "green"] as const).slice(0, teamFormatCount).forEach((tid) => {
        const ids = (selectedIds || []).filter((id) => teamAssignments[id] === tid);
        if (ids.length) groups.push({ id: `manual-${tid}`, kind: "manual", teamKey: tid, name: TEAM_LABELS[tid], logo: premiumTeamLogos[tid], ids, members: ids.map((id) => teamProfilesById.get(String(id))).filter(Boolean) });
      });
    }
    if (teamsSourceMode === "saved" || teamsSourceMode === "auto") {
      (selectedStoredTeams || []).forEach((team: any) => {
        const id = String(team.id);
        const ids = (savedTeamMemberSelections[id] || team.playerIds || []).map(String);
        groups.push({ id, kind: "stored", name: team.name, logo: team.logoDataUrl || team.logoUrl || team.avatarDataUrl, ids, members: ids.map((pid: string) => teamProfilesById.get(pid)).filter(Boolean) });
      });
    }
    (selectedBotTeams || []).forEach((team: any) => {
      const id = String(team.id);
      const ids = (savedTeamMemberSelections[id] || team.playerIds || []).map(String);
      groups.push({ id, kind: "bots", name: team.name, logo: team.logoDataUrl || team.logoUrl || team.avatarDataUrl, ids, members: ids.map((pid: string) => teamProfilesById.get(pid)).filter(Boolean) });
    });
    return groups;
  }, [teamsSourceMode, selectedIds, teamAssignments, teamFormatCount, selectedStoredTeams, selectedBotTeams, savedTeamMemberSelections, teamProfiles]);

  const isDoublesUI = bullPoolMode || participantMode==="teams" && (configViewMode==="guided" ? teamFormatCount===2 && teamFormatSize===2 : premiumSelectedTeamCards.length===2 && premiumSelectedTeamCards.every((t:any)=>t.ids.length===2) || premiumSelectedTeamCards.length===0 && teamFormatCount===2 && teamFormatSize===2);

  function premiumOpenTeamTab(tab: "manual" | "saved" | "auto" | "bots") {
    setPremiumTeamTab(tab);
    setPremiumBotDraftTeam(null); setPremiumBotDraftIds([]);
    setPremiumBotEditInstance(null); setPremiumBotMembersPage(0);
    setPremiumSelectorError("");
    if (tab === "bots") {
      setBotTeamsPanelEnabled(true);
      // Une sélection manuelle peut cohabiter avec des équipes bots ; sinon on combine les équipes enregistrées et bots.
      if (!(teamsSourceMode === "manual" && premiumSelectedTeamCards.some((team: any) => team.kind === "manual"))) setTeamsSourceMode("saved");
    } else setTeamsSourceMode(tab);
    setPremiumTeamsOpen(true);
  }

  function premiumRemoveTeam(item: any) {
    if (item.kind === "stored") removeStoredTeamSelection(String(item.id));
    else if (item.kind === "bots") removeBotTeamSelection(String(item.id));
    else if (item.kind === "manual") {
      const ids = new Set(item.ids.map(String));
      setSelectedIds((prev) => prev.filter((id) => !ids.has(String(id))));
      setTeamAssignments((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
    }
  }

  function premiumEditTeam(item: any) {
    if (item.kind === "bots") {
      const found = botDartsTeams.find((team: any) => String(team.id) === x01TeamBaseId(item.id));
      if (!found) return;
      premiumOpenTeamTab("bots");
      setPremiumBotDraftTeam(found);
      setPremiumBotDraftIds([...item.ids]);
      setPremiumBotEditInstance(item.id);
    } else premiumOpenTeamTab(item.kind === "stored" ? "saved" : "manual");
  }

  function premiumOpenCreate(kind: "profile" | "bot" | "team" | "bot-team") {
    setPremiumCreateMenu(false);
    setPremiumCreateKind(kind);
    setPremiumCreateName(""); setPremiumCreateAvatar(null); setPremiumCreateCountry("");
    setPremiumCreateMembers([]); setPremiumCreatePage(0); setPremiumSelectorError("");
    setPremiumCreateLevel("medium");
  }

  function premiumSelectBotMember(rawId: string) {
    const id = String(rawId);
    const selected = premiumBotDraftIds.includes(id);
    const next = selected ? premiumBotDraftIds.filter((pid) => pid !== id) : [...premiumBotDraftIds, id];
    if (!selected && next.length > teamFormatSize) return;
    if (!selected && next.length === teamFormatSize && premiumBotDraftTeam) {
      const used = new Set(premiumSelectedTeamCards.filter((item: any) => item.id !== premiumBotEditInstance).flatMap((item: any) => item.ids).map(String));
      if (next.some((pid) => used.has(pid))) { setPremiumSelectorError("Un de ces bots participe déjà à une autre équipe."); return; }
      if (premiumBotEditInstance) {
        setSavedTeamMemberSelections((prev) => ({ ...prev, [premiumBotEditInstance]: next }));
      } else if (premiumSelectedTeamCards.length < teamFormatCount || configViewMode !== "guided") {
        addBotTeamSelection(String(premiumBotDraftTeam.id), next);
      } else { setPremiumSelectorError(`Maximum ${teamFormatCount} équipes pour ce format.`); return; }
      setPremiumBotDraftTeam(null); setPremiumBotDraftIds([]); setPremiumBotEditInstance(null);
      setPremiumSelectorError(""); setPremiumBotMembersPage(0);
    } else { setPremiumBotDraftIds(next); setPremiumSelectorError(""); }
  }

  async function premiumReadImage(file?: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) { setPremiumSelectorError("Image invalide ou supérieure à 2 Mo."); return; }
    const reader = new FileReader();
    reader.onload = () => setPremiumCreateAvatar(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => setPremiumSelectorError("Impossible de charger l'image.");
    reader.readAsDataURL(file);
  }

  function premiumSaveCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!premiumCreateKind || !premiumCreateName.trim() || premiumCreateBusy) return;
    setPremiumSelectorError(""); setPremiumCreateBusy(true);
    try {
      const name = premiumCreateName.trim();
      const id = `mss-x01-${premiumCreateKind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (premiumCreateKind === "bot") {
        const now = new Date().toISOString();
        const record = { id, name, level: premiumCreateLevel, botLevel: premiumCreateLevel,
          avatarDataUrl: premiumCreateAvatar, country: premiumCreateCountry.trim() || undefined,
          avatarSeed: Math.random().toString(36).slice(2, 10), createdAt: now, updatedAt: now,
          isBot: true, bot: true, cpu: true, type: "bot", kind: "bot" };
        if (!saveStoredBots([...loadStoredBots(), record])) throw new Error("Enregistrement du bot impossible.");
        if (participantMode === "players") setSelectedIds((prev) => prev.includes(id) || prev.length >= (matchMode === "solo" ? 2 : 20) ? prev : [...prev, id]);
      } else if (premiumCreateKind === "profile") {
        const updater = updateAppStore || (window as any)?.__appStore?.update;
        if (typeof updater !== "function") throw new Error("Le magasin de profils n'est pas disponible.");
        const record = { id, name, avatarDataUrl: premiumCreateAvatar, avatarUpdatedAt: Date.now(),
          privateInfo: premiumCreateCountry.trim() ? { country: premiumCreateCountry.trim() } : undefined };
        updater((current: any) => ({ ...current, profiles: [...(Array.isArray(current?.profiles) ? current.profiles : []), record] }));
        if (participantMode === "players") setSelectedIds((prev) => prev.includes(id) || prev.length >= (matchMode === "solo" ? 2 : 20) ? prev : [...prev, id]);
      } else {
        const kind = premiumCreateKind;
        const ids = [...new Set(premiumCreateMembers.map(String))];
        const validIds = new Set((kind === "bot-team" ? botProfiles : humanProfiles).map((p: any) => String(p.id)));
        if (ids.length !== teamFormatSize || ids.some((pid) => !validIds.has(pid))) throw new Error(`Sélectionne exactement ${teamFormatSize} membres distincts.`);
        const used = new Set(premiumSelectedTeamCards.flatMap((team: any) => team.ids).map(String));
        if (ids.some((pid) => used.has(pid))) throw new Error("Un membre appartient déjà à une autre équipe sélectionnée.");
        if (configViewMode === "guided" && premiumSelectedTeamCards.length >= teamFormatCount) throw new Error(`Maximum ${teamFormatCount} équipes.`);
        const team = createTeam({ sport: "darts", name, logoDataUrl: premiumCreateAvatar, teamKind: "leisure" });
        upsertTeam({ ...team, playerIds: ids, isBotTeam: kind === "bot-team" } as any);
        setPremiumTeamStoreRevision((v) => v + 1);
        setSavedTeamMemberSelections((prev) => ({ ...prev, [String(team.id)]: ids }));
        if (kind === "bot-team") {
          setBotTeamsPanelEnabled(true); setSelectedBotTeamIds((prev) => [...prev, String(team.id)]);
        } else setSelectedStoredTeamIds((prev) => [...prev, String(team.id)]);
        setTeamsSourceMode("saved"); setPremiumTeamTab(kind === "bot-team" ? "bots" : "saved");
        setPremiumTeamsOpen(true);
      }
      if (premiumResumeTeamDraft && (premiumCreateKind === "profile" || premiumCreateKind === "bot")) {
        setPremiumCreateKind(premiumResumeTeamDraft.kind);
        setPremiumCreateName(premiumResumeTeamDraft.name);
        setPremiumCreateAvatar(premiumResumeTeamDraft.avatar);
        setPremiumCreateMembers([...new Set([...premiumResumeTeamDraft.members, id])].slice(0, teamFormatSize));
        setPremiumResumeTeamDraft(null);
      } else {
        setPremiumCreateKind(null); setPremiumCreateName(""); setPremiumCreateAvatar(null);
      }
    } catch (error: any) { setPremiumSelectorError(error?.message || "Création impossible."); }
    finally { setPremiumCreateBusy(false); }
  }

  // Une seule UI utilisée par les parcours guidé ET complet. L'ancien formulaire reste
  // disponible en tant que contenu de fenêtre, sans polluer la page principale.
  function renderMssPremiumParticipantSelector() {
    const group = participantMode === "teams";
    const tabIcons = [
      { id: "manual", icon: "teams", label: "Équipes manuelles" },
      { id: "saved", icon: "saved-teams", label: "Équipes enregistrées" },
      { id: "auto", icon: "shuffle", label: "Brassage automatique" },
      { id: "bots", icon: "bot-teams", label: "Teams BOTS IA" },
    ] as const;
    const botTeamCount = Math.max(1, Math.ceil(botDartsTeams.length / 9));
    const availableBotMembers = (botProfiles || []).filter((bot: any) => !!bot?.id);
    const botMemberCount = Math.max(1, Math.ceil(availableBotMembers.length / 4));
    const isCreatingTeam = premiumCreateKind === "team" || premiumCreateKind === "bot-team";
    const eligibleCreateMembers = premiumCreateKind === "bot-team" ? botProfiles : humanProfiles;
    const createMemberPages = Math.max(1, Math.ceil(eligibleCreateMembers.length / 9));
    const pickerNavStyle = { borderRadius: 11, padding: "9px 14px", border: `1px solid ${primary}77`, background: "rgba(255,255,255,.04)", color: primary, cursor: "pointer", fontWeight: 900 } as React.CSSProperties;
    const summaryCards = group ? premiumSelectedTeamCards : [];
    return <section data-mss-x01-killer-selector="true" style={{ borderRadius: 18, padding: "14px 12px", background: cardBg, border: "1px solid rgba(255,255,255,.07)", marginBottom: 14 }}>
      {configViewMode === "complete" && <div style={{ marginBottom: 14, display: "grid", gap: 12 }}>
        <div style={{ color: primary, fontSize: 12, fontWeight: 950, letterSpacing: .8 }}>PARTICIPANTS</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 9 }}>
          <MssParticipantTypeChoice kind="players" active={!group} accent={primary} onClick={() => { setParticipantMode("players"); setMatchMode("solo"); setSelectedIds(prev => prev.slice(0, 2)); setPremiumTeamsOpen(false); }}/>
          <MssParticipantTypeChoice kind="teams" active={group} accent={primary} onClick={() => { setParticipantMode("teams"); setMatchMode("teams"); }}/>
        </div>
        {!group ? <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
          <PillButton label="DUEL 1V1" active={matchMode === "solo"} primary={primary} primarySoft={primarySoft} onClick={() => { setMatchMode("solo"); setSelectedIds(prev => prev.slice(0, 2)); }} compact />
          <PillButton label="MULTI" active={matchMode === "multi"} primary={primary} primarySoft={primarySoft} onClick={() => setMatchMode("multi")} compact />
        </div> : <div style={{ display: "flex", justifyContent: "center", gap: 7, flexWrap: "wrap" }}>
          {([[2,2],[2,3],[2,4],[3,2],[4,2]] as const).map(([count,size]) => <PillButton key={`${count}x${size}`} label={`${count}×${size}`} active={teamFormatCount === count && teamFormatSize === size} primary={primary} primarySoft={primarySoft} compact onClick={() => { setTeamFormatCount(count); setTeamFormatSize(size); }} />)}
        </div>}
      </div>}
      {configViewMode === "complete" && group && teamFormatCount===2 && teamFormatSize===2 && <div style={{marginBottom:14}}><X01DoublesOrderSection accent={primary} value={doublesSetup} onChange={setDoublesSetup} presentation="composition"/></div>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 9, marginBottom: 10 }}>
        <h3 style={{ fontSize: 13, letterSpacing: .7, color: primary, textTransform: "uppercase", margin: 0, fontWeight: 950 }}>{group && !bullPoolMode ? "CHOIX ÉQUIPES" : "CHOIX JOUEURS"}</h3>
        <span style={{ fontSize: 11, color: "#9da6c8", fontWeight: 800 }}>{bullPoolMode ? `${bullPoolIds.length}/4 joueurs` : group ? `${summaryCards.length}/${teamFormatCount} équipes` : `${selectedIds.length} joueurs/bots`}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 9, alignItems: "center", flexWrap: "wrap", marginBottom: 13 }}>
        {group && !bullPoolMode ? <>
          {tabIcons.map((tab) => <MssSelectorIconButton key={tab.id} icon={tab.icon as any} label={tab.label} accent={primary}
            active={premiumTeamsOpen && premiumTeamTab === tab.id} onClick={() => premiumOpenTeamTab(tab.id)} />)}
        </> : <>
          <PlayerPagedSelector usageMode="x01" profiles={preferredHumanProfiles} selectedIds={bullPoolMode?bullPoolIds:selectedIds}
            onToggle={togglePlayer} onAfterToggle={openDartSetPickerAfterPlayerSelection} accent={primary} pageSize={9}
            modalTitle="CHOISIR DES JOUEURS" showSelectedSummary={false} showListButton={true}
            modalHeaderExtra={<MssSelectorIconButton icon="plus" label="Créer un joueur ou un bot CPU" accent={primary} onClick={() => setPremiumCreateMenu(true)} />}
            renderAvatarOverlay={(p: any) => <PlayerDartBadge profileId={p.id} dartSetId={playerDartSets[p.id] ?? null}
              onChange={(id) => handleChangePlayerDartSet(p.id, id)} compact allProfiles={humanProfiles}
              autoOpenToken={autoDartSetPicker?.profileId === String(p.id) ? autoDartSetPicker.seq : null} />}
            onClose={() => setAutoDartSetPicker(null)} />
          {!bullPoolMode && <div style={{ width: 45, flex: "0 0 45px" }}><BotPagedSelector bots={botProfiles} selectedIds={selectedIds} onToggle={togglePlayer}
            accent={primary} pageSize={4} label="BOTS IA" showCheckbox={false} showSelectedSummary={false} hideCompactSelectedSummary/></div>}
        </>}
        <MssSelectorIconButton icon="plus" label={group ? "Créer joueur, bot ou équipe" : "Créer joueur ou bot"} accent={primary} onClick={() => setPremiumCreateMenu(true)}/>
      </div>
      {group && !bullPoolMode ? <div style={{ border: `1px solid ${primary}55`, borderRadius: 16, padding: 9, background: "rgba(255,255,255,.027)" }}>
        <div style={{ color: primary, fontSize: 11, fontWeight: 950, letterSpacing: .65, margin: "0 0 8px" }}>ÉQUIPES SÉLECTIONNÉES</div>
        {summaryCards.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 9 }}>
          {summaryCards.map((item: any) => <article key={item.id} style={{ borderRadius: 14, border: `1px solid ${primary}44`, background: "rgba(255,255,255,.025)", padding: "10px 5px", minWidth: 0, display: "grid", justifyItems: "center", gap: 6 }}>
            <ProfileAvatar name={item.name || "Équipe"} dataUrl={item.logo || null} size={58} />
            <div style={{ fontWeight: 950, fontSize: 12, color: primary, textAlign: "center", overflowWrap: "anywhere" }}>{item.name}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center", flexWrap: "wrap" }}>
              {item.members.map((member: any) => <div key={member.id} title={member.name}><ProfileAvatar profile={member} size={31} /></div>)}
            </div>
            <div style={{ color: item.members.length === teamFormatSize ? "#b5c7d7" : "#ffb3a2", fontSize: 10, fontWeight: 800 }}>{item.members.length}/{teamFormatSize} membres</div>
            <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
              <button type="button" aria-label={`Modifier ${item.name}`} title={`Modifier ${item.name}`} onClick={() => premiumEditTeam(item)} style={{ width: 33, height: 32, border: `1px solid ${primary}88`, borderRadius: 11, background: `${primary}17`, color: primary, cursor: "pointer", fontSize: 16 }}>✎</button>
              <button type="button" aria-label={`Retirer ${item.name}`} title={`Retirer ${item.name}`} onClick={() => premiumRemoveTeam(item)} style={{ width: 33, height: 32, border: "1px solid #f0778b88", borderRadius: 11, background: "rgba(235,75,105,.09)", color: "#ff8da2", cursor: "pointer", fontSize: 19 }}>×</button>
            </div>
          </article>)}
        </div> : <div style={{ textAlign: "center", fontSize: 12, color: "#9ca5bb", padding: 13 }}>Choisis les équipes avec les icônes ci-dessus.</div>}
      </div> : <SelectedParticipantsCompactBlock items={bullPoolMode?selectedParticipantProfiles.filter((entry: {id: string})=>bullPoolIds.includes(entry.id)):selectedParticipantProfiles} accent={primary} onRemove={togglePlayer}
        playerDartSets={playerDartSets} onDartSetChange={handleChangePlayerDartSet} allProfiles={humanProfiles} />}

      {group && !bullPoolMode && premiumTeamsOpen && <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPremiumTeamsOpen(false); }}
        style={{ position: "fixed", inset: 0, zIndex: 9970, background: "rgba(0,0,0,.79)", padding: 12, display: "grid", placeItems: "center" }}>
        <div role="dialog" aria-modal="true" aria-label="CHOIX ÉQUIPES" style={{ width: "min(620px,100%)", boxSizing: "border-box", maxHeight: "89dvh", overflowY: "auto", background: "#090d1b", borderRadius: 18, border: `1px solid ${primary}77`, padding: 13, boxShadow: "0 18px 60px #000" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <strong style={{ color: primary, fontSize: 14, letterSpacing: .7 }}>{premiumBotDraftTeam ? "CHOIX BOTS" : "CHOIX ÉQUIPES"}</strong>
            <button type="button" aria-label="Fermer" onClick={() => setPremiumTeamsOpen(false)} style={{ border: 0, background: "transparent", color: primary, fontSize: 26, cursor: "pointer" }}>×</button>
          </div>
          {!premiumBotDraftTeam && <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {tabIcons.map((tab) => <MssSelectorIconButton key={tab.id} icon={tab.icon as any} label={tab.label} accent={primary} active={premiumTeamTab === tab.id} onClick={() => premiumOpenTeamTab(tab.id)} />)}
            <MssSelectorIconButton icon="plus" label="Créer joueur, bot ou équipe" accent={primary} onClick={() => setPremiumCreateMenu(true)} />
          </div>}
          {!premiumBotDraftTeam && <div style={{ fontSize: 11, color: "#b9c2dc", borderRadius: 12, border: `1px solid ${primary}33`, padding: "8px 10px", marginBottom: 10 }}>
            Format : <b style={{ color: primary }}>{teamFormatCount} équipes de {teamFormatSize} membres</b> · modifiable à l’étape précédente
          </div>}
          {premiumTeamTab === "bots" ? (premiumBotDraftTeam ? <div>
            <button type="button" onClick={() => { setPremiumBotDraftTeam(null); setPremiumBotDraftIds([]); setPremiumBotEditInstance(null); }} style={{ ...pickerNavStyle, marginBottom: 12 }}>← ÉQUIPES BOTS</button>
            <div style={{ color: primary, textAlign: "center", fontWeight: 950, marginBottom: 12 }}>{premiumBotDraftTeam.name} · {premiumBotDraftIds.length}/{teamFormatSize}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
              {availableBotMembers.slice(premiumBotMembersPage * 4, premiumBotMembersPage * 4 + 4).map((bot: any) => {
                const active = premiumBotDraftIds.includes(String(bot.id));
                const occupied = premiumSelectedTeamCards.some((item: any) => item.id !== premiumBotEditInstance && item.ids.includes(String(bot.id)));
                return <button type="button" key={bot.id} disabled={occupied} aria-pressed={active} onClick={() => premiumSelectBotMember(String(bot.id))} style={{ border: `1px solid ${active ? primary : `${primary}55`}`, borderRadius: 13, padding: "9px 4px", background: active ? `${primary}20` : "rgba(255,255,255,.03)", color: "white", display: "grid", justifyItems: "center", gap: 6, minWidth: 0, opacity: occupied ? .32 : 1 }}>
                  <ProfileAvatar profile={bot} size={56} /><span style={{ fontSize: 11, fontWeight: 850, overflowWrap: "anywhere" }}>{bot.name}</span>
                </button>;
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 7, marginTop: 12 }}>
              <button type="button" disabled={premiumBotMembersPage === 0} onClick={() => setPremiumBotMembersPage((v) => Math.max(0,v - 1))} style={pickerNavStyle}>←</button>
              <span style={{ color: primary, fontWeight: 900, fontSize: 12 }}>PAGE {premiumBotMembersPage + 1}/{botMemberCount}</span>
              <button type="button" disabled={premiumBotMembersPage + 1 >= botMemberCount} onClick={() => setPremiumBotMembersPage((v) => Math.min(botMemberCount-1,v+1))} style={pickerNavStyle}>→</button>
            </div>
            <p style={{ textAlign: "center", color: "#a8b1c9", fontSize: 11 }}>Le choix du dernier bot confirme l’équipe et revient au catalogue.</p>
          </div> : <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
              {botDartsTeams.slice(premiumBotCatalogPage * 9, premiumBotCatalogPage * 9 + 9).map((team: any) => <button type="button" key={team.id} onClick={() => { setPremiumBotDraftTeam(team); setPremiumBotDraftIds([]); setPremiumBotMembersPage(0); setPremiumSelectorError(""); }}
                style={{ border: `1px solid ${primary}55`, borderRadius: 12, background: "rgba(255,255,255,.03)", color: "white", minWidth: 0, padding: "12px 5px", display: "grid", gap: 7, justifyItems: "center", cursor: "pointer" }}>
                <ProfileAvatar name={team.name} dataUrl={team.logoDataUrl || team.logoUrl || null} size={58} /><span style={{ fontSize: 11, fontWeight: 900, overflowWrap: "anywhere", textAlign: "center" }}>{team.name}</span>
              </button>)}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 7, marginTop: 12 }}>
              <button type="button" disabled={premiumBotCatalogPage === 0} onClick={() => setPremiumBotCatalogPage((v) => Math.max(0, v-1))} style={pickerNavStyle}>←</button>
              <span style={{ color: primary, fontWeight: 900, fontSize: 12 }}>PAGE {premiumBotCatalogPage+1}/{botTeamCount}</span>
              <button type="button" disabled={premiumBotCatalogPage+1 >= botTeamCount} onClick={() => setPremiumBotCatalogPage((v) => Math.min(botTeamCount-1,v+1))} style={pickerNavStyle}>→</button>
            </div>
          </div>) : <TeamsSection profiles={teamProfiles} selectableProfiles={preferredHumanProfiles} selectedIds={teamsSourceMode === "manual" ? selectedIds.filter((id) => humanProfiles.some((p: any) => String(p.id) === String(id))) : selectedIds}
            teamAssignments={teamAssignments} setPlayerTeam={setPlayerTeam} togglePlayer={togglePlayer}
            playerDartSets={playerDartSets} handleChangePlayerDartSet={handleChangePlayerDartSet}
            autoDartSetPicker={autoDartSetPicker} setAutoDartSetPicker={setAutoDartSetPicker} allProfiles={humanProfiles}
            sourceMode={teamsSourceMode} setSourceMode={setTeamsSourceMode} storedTeams={humanStoredDartsTeams}
            selectedStoredTeamIds={selectedStoredTeamIds} toggleStoredTeam={toggleStoredTeam}
            removeStoredTeamSelection={removeStoredTeamSelection} addStoredTeamSelection={addStoredTeamSelection}
            savedTeamMemberSelections={savedTeamMemberSelections} toggleSavedTeamMember={toggleSavedTeamMember}
            teamCountOverride={teamFormatCount} teamSizeOverride={teamFormatSize} primary={primary} primarySoft={primarySoft} compactContent />}
          {premiumSelectorError && <p role="alert" style={{ color: "#ff999e", fontSize: 12, textAlign: "center" }}>{premiumSelectorError}</p>}
          {!premiumBotDraftTeam && <button type="button" onClick={() => setPremiumTeamsOpen(false)} style={{ width: "100%", minHeight: 42, marginTop: 12, background: `${primary}20`, border: `1px solid ${primary}`, borderRadius: 12, fontWeight: 950, color: primary, cursor: "pointer" }}>TERMINER</button>}
        </div>
      </div>}

      {premiumCreateMenu && <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) { setPremiumCreateMenu(false); setPremiumResumeTeamDraft(null); } }} style={{ position: "fixed", inset: 0, zIndex: 10110, background: "rgba(0,0,0,.83)", padding: 14, display: "grid", placeItems: "center" }}>
        <div role="dialog" aria-modal="true" aria-label="Choisir le type de création" style={{ width: "min(460px,100%)", border: `1px solid ${primary}88`, borderRadius: 18, background: "#090c19", padding: 15, boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}><strong style={{ color: primary }}>CRÉER</strong><button type="button" onClick={() => { setPremiumCreateMenu(false); setPremiumResumeTeamDraft(null); }} aria-label="Fermer" style={{ border: 0, background: "transparent", color: primary, fontSize: 24 }}>×</button></div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${group ? 4 : 2},minmax(0,1fr))`, gap: 7 }}>
            {(premiumResumeTeamDraft ? (premiumResumeTeamDraft.kind === "bot-team" ? [{ id: "bot", icon: "bots", text: "BOT CPU" }] : [{ id: "profile", icon: "players", text: "JOUEUR" }]) : ([{ id: "profile", icon: "players", text: "JOUEUR" }, { id: "bot", icon: "bots", text: "BOT CPU" }, ...(group ? [{ id: "team", icon: "teams", text: "ÉQUIPE" }, { id: "bot-team", icon: "bot-teams", text: "TEAM BOT" }] : [])] as any[])).map((item) =>
              <div key={item.id} style={{ display: "grid", justifyItems: "center", gap: 7 }}><MssSelectorIconButton icon={item.icon} label={item.text} accent={primary} onClick={() => premiumOpenCreate(item.id)} /><span style={{ color: primary, fontSize: 10, fontWeight: 900, textAlign: "center" }}>{item.text}</span></div>)}
          </div>
        </div>
      </div>}

      {premiumCreateKind && <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPremiumCreateKind(null); }} style={{ position: "fixed", inset: 0, zIndex: 10120, background: "rgba(0,0,0,.85)", padding: 12, display: "grid", placeItems: "center" }}>
        <form role="dialog" aria-modal="true" onSubmit={premiumSaveCreate} style={{ width: "min(500px,100%)", maxHeight: "88dvh", overflowY: "auto", boxSizing: "border-box", background: "#0b0e1b", border: `1px solid ${primary}88`, borderRadius: 18, padding: 14, display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><strong style={{ color: primary, fontSize: 14 }}>CRÉER {premiumCreateKind === "profile" ? "UN JOUEUR" : premiumCreateKind === "bot" ? "UN BOT CPU" : premiumCreateKind === "bot-team" ? "UNE TEAM BOT" : "UNE ÉQUIPE"}</strong><button type="button" onClick={() => setPremiumCreateKind(null)} style={{ color: primary, background: "transparent", border: 0, fontSize: 24 }}>×</button></div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button type="button" onClick={() => setPremiumAvatarPickerOpen(true)} title="Choisir un avatar ou un logo MSS" style={{ border: `1px solid ${primary}88`, borderRadius: "50%", width: 70, height: 70, minWidth: 70, background: "#121521", color: primary, overflow: "hidden", padding: 0, cursor: "pointer" }}>
              {premiumCreateAvatar ? <img src={premiumCreateAvatar} alt="Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }}/> : isCreatingTeam ? "LOGO +" : "AVATAR +"}
            </button>
            <div style={{ display: "grid", gap: 8, minWidth: 0, flex: 1 }}><input required maxLength={35} autoFocus value={premiumCreateName} onChange={(e) => setPremiumCreateName(e.target.value)} placeholder={isCreatingTeam ? "Nom de l’équipe" : "Nom du participant"} style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${primary}55`, borderRadius: 11, background: "#151726", color: "#fff", padding: 11 }}/>
              {!isCreatingTeam && <input value={premiumCreateCountry} onChange={(e) => setPremiumCreateCountry(e.target.value)} placeholder="Pays (facultatif)" style={{ width: "100%", boxSizing: "border-box", border: "1px solid #ffffff26", borderRadius: 11, background: "#151726", color: "#fff", padding: 10 }}/>}</div>
          </div>
          {premiumCreateKind === "bot" && <label style={{ color: "#cbd0e2", display: "grid", gap: 5, fontSize: 12 }}>Niveau de performance<select value={premiumCreateLevel} onChange={(e) => setPremiumCreateLevel(e.target.value)} style={{ borderRadius: 11, padding: 10, background: "#151726", color: "white" }}><option value="easy">Débutant</option><option value="medium">Intermédiaire</option><option value="strong">Confirmé</option><option value="pro">Expert</option><option value="legend">Légende</option></select></label>}
          {isCreatingTeam && <>
            <div style={{ color: primary, fontWeight: 900, fontSize: 12 }}>MEMBRES · {premiumCreateMembers.length}/{teamFormatSize}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
              {eligibleCreateMembers.slice(premiumCreatePage*9,premiumCreatePage*9+9).map((profile: any) => <button key={profile.id} type="button" aria-pressed={premiumCreateMembers.includes(String(profile.id))} onClick={() => setPremiumCreateMembers((prev) => prev.includes(String(profile.id)) ? prev.filter((id) => id !== String(profile.id)) : prev.length >= teamFormatSize ? prev : [...prev, String(profile.id)])}
                style={{ minWidth: 0, background: premiumCreateMembers.includes(String(profile.id)) ? `${primary}22` : "rgba(255,255,255,.035)", border: `1px solid ${premiumCreateMembers.includes(String(profile.id)) ? primary : `${primary}44`}`, borderRadius: 12, padding: "8px 4px", color: "white", display: "grid", justifyItems: "center", gap: 5 }}><ProfileAvatar profile={profile} size={52}/><span style={{ fontSize: 10, fontWeight: 900, overflowWrap: "anywhere" }}>{profile.name}</span></button>)}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: primary, fontSize: 12, fontWeight: 900 }}><button type="button" disabled={premiumCreatePage === 0} onClick={() => setPremiumCreatePage((v) => Math.max(0,v-1))} style={pickerNavStyle}>←</button>PAGE {premiumCreatePage+1}/{createMemberPages}<button type="button" disabled={premiumCreatePage+1 >= createMemberPages} onClick={() => setPremiumCreatePage((v) => Math.min(createMemberPages-1,v+1))} style={pickerNavStyle}>→</button></div>
            <button type="button" onClick={() => { setPremiumResumeTeamDraft({ kind: premiumCreateKind, name: premiumCreateName, avatar: premiumCreateAvatar, members: premiumCreateMembers }); setPremiumCreateKind(null); setPremiumCreateMenu(true); }} style={{ color: primary, background: "transparent", border: `1px solid ${primary}55`, borderRadius: 10, padding: 8, fontWeight: 800 }}>{premiumCreateKind === "bot-team" ? "+ CRÉER UN BOT CPU" : "+ CRÉER UN JOUEUR"}</button>
          </>}
          {premiumSelectorError && <p role="alert" style={{ color: "#ff9ba8", fontSize: 12 }}>{premiumSelectorError}</p>}
          <button type="submit" disabled={!premiumCreateName.trim() || premiumCreateBusy || (isCreatingTeam && premiumCreateMembers.length !== teamFormatSize)} style={{ padding: 12, borderRadius: 12, border: `1px solid ${primary}`, background: `${primary}25`, color: primary, fontWeight: 950, opacity: !premiumCreateName.trim() || (isCreatingTeam && premiumCreateMembers.length !== teamFormatSize) ? .45 : 1 }}>CRÉER ET AJOUTER</button>
        </form>
        <MssIntegratedAvatarPicker open={premiumAvatarPickerOpen} onClose={() => setPremiumAvatarPickerOpen(false)} onChooseFile={(file) => premiumReadImage(file)} />
      </div>}
    </section>;
  }

  // ---- Render ----
  return (
    <div
      className={`screen x01-config-v3-screen msc-mode-config ${configViewMode === "guided" ? "msc-mode-config--guided" : "msc-mode-config--split"}`}
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        padding: "12px 12px 76px",
        background: "radial-gradient(circle at top, #15192c 0, #05060c 50%, #020308 100%)",
        color: textMain,
      }}
    >
      {/* HEADER */}
      <header className="msc-mode-config-header" style={{ marginBottom: 10, marginLeft: -12, marginRight: -12 }}>
        {(() => {
          const DOT_SIZE = 36;
          const DOT_GLOW = `${primary}88`;
          return (
            <div
              className="msc-config-ticker-frame"
              style={{
                position: "relative",
                width: "100%",
                paddingTop: "max(6px, env(safe-area-inset-top))",
              }}
            >
              <img
                className="msc-config-ticker-image"
                src={tickerX01}
                alt="X01"
                style={{
                  width: "100%",
                  height: "auto",
                  display: "block",
                  userSelect: "none",
                  pointerEvents: "none",
                }}
                draggable={false}
              />

              <div style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}>
                <BackDot
                  onClick={() =>
                    typeof onBack === "function"
                      ? onBack()
                      : typeof go === "function"
                      ? go("games")
                      : null
                  }
                  title={t("common.back", "Retour")}
                  size={DOT_SIZE}
                  color={primary}
                  glow={DOT_GLOW}
                />
              </div>

              <div className="x01-config-header-info" style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)" }}>
                <InfoDot
                  onClick={() => setRulesOpen(true)}
                  title={t("common.rules", "Règles")}
                  size={DOT_SIZE}
                  color={primary}
                  glow={DOT_GLOW}
                />
              </div>
            </div>
          );
        })()}
      </header>
      <div data-mss-config-difficulty="1" style={{display:"flex",justifyContent:"center",marginTop:0,marginBottom:7}}><GameDifficultyStars game="x01" compact showValue={false} /></div>

      {/* CONTENU SCROLLABLE */}
      <div ref={contentRef} className="msc-mode-config-body" style={{ flex: 1, overflowY: "auto", paddingTop: 4, paddingBottom: 12 }}>
        {configViewMode === "guided" && (
          <MssGuidedConfigNav
            compactLikeKiller
            steps={guidedSteps}
            step={guidedStep}
            selectionSummary={guidedStep >= 3 ? guidedSelectionLabel : undefined}
            accent={primary}
            onStepChange={(next) => {
              setGuidedStep(next);
              try { contentRef.current?.scrollTo({ top: 0, left: 0, behavior: "smooth" }); } catch {}
            }}
            onPrev={guidedPrev}
            onNext={guidedNext}
            onComplete={() => selectConfigViewMode("complete")}
            onAwenaExplain={() => setRulesVideoOpen(true)}
          />
        )}

        {/* Même première étape que KILLER : présentation Awena complète, puis variantes apparentées. */}
        {(configViewMode === "complete" || (configViewMode === "guided" && guidedStep === 0)) && <section
          className="x01-config-overview"
          style={{
            background: "rgba(10,12,24,0.94)",
            borderRadius: 18,
            padding: 12,
            marginBottom: 14,
            boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
            border: `1px solid ${primary}33`,
          }}
        >
          <div className="x01-config-overview-inner" style={{ display: "flex", alignItems: "stretch", justifyContent: "space-between", gap: 12 }}>
            <div className="x01-config-mode-panel" style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, fontWeight: 900, color: primary }}>
                Configuration X01
              </div>

              {configViewMode === "complete" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <PillButton
                  label="Guidée"
                  active={configViewMode === "guided"}
                  onClick={() => selectConfigViewMode("guided")}
                  primary={primary}
                  primarySoft={primarySoft}
                />
                <PillButton
                  label="Complète"
                  active={configViewMode === "complete"}
                  onClick={() => selectConfigViewMode("complete")}
                  primary={primary}
                  primarySoft={primarySoft}
                />
              </div>}

              <div style={{ fontSize: 11, color: "#9298bb", lineHeight: 1.4 }}>
                Configure les joueurs, les équipes, les scores de départ et les règles du X01. Awena peut aussi te présenter les règles en vidéo.
              </div>

              <div className="x01-config-awena-wide-banner" style={{ marginTop: "auto", width: "100%" }}>
                <div
                  style={{
                    position: "relative",
                    height: 44,
                    borderRadius: 14,
                    overflow: "hidden",
                    boxShadow: `0 0 16px ${primary}20`,
                    border: `1px solid ${primary}30`,
                  }}
                >
                  <svg
                    viewBox="0 0 760 88"
                    preserveAspectRatio="none"
                    style={{ display: "block", width: "100%", height: "100%" }}
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="awenaExplainGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={primary} stopOpacity="0.96" />
                        <stop offset="55%" stopColor="#ffe09a" stopOpacity="0.96" />
                        <stop offset="100%" stopColor="#ff9adf" stopOpacity="0.96" />
                      </linearGradient>
                      <mask id="awenaExplainCutoutMask">
                        <rect x="0" y="0" width="760" height="88" rx="16" ry="16" fill="white" />
                        <text
                          x="380"
                          y="57"
                          textAnchor="middle"
                          fontSize="28"
                          fontWeight="900"
                          letterSpacing="1.6"
                          fill="black"
                          style={{ textTransform: "uppercase" }}
                        >
                          AWENA VOUS EXPLIQUE
                        </text>
                      </mask>
                    </defs>
                    <rect x="0" y="0" width="760" height="88" rx="16" ry="16" fill="url(#awenaExplainGradient)" mask="url(#awenaExplainCutoutMask)" />
                  </svg>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="x01-config-awena-sidecard"
              onClick={() => setRulesVideoOpen(true)}
              aria-label="Voir la vidéo Awena des règles du X01"
              title="Awena · Voir l’explication vidéo"
              style={{
                flex: "0 0 auto",
                width: 98,
                alignSelf: "stretch",
                borderRadius: 18,
                border: `1px solid ${primary}66`,
                background: "linear-gradient(180deg, rgba(10,14,28,.98), rgba(6,8,18,.98))",
                padding: 5,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                cursor: "pointer",
                boxShadow: `0 0 20px ${primary}1c`,
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  aspectRatio: "9 / 16",
                  borderRadius: 14,
                  overflow: "hidden",
                  background: "#050713",
                  boxShadow: "inset 0 0 0 1px rgba(255,255,255,.05)",
                }}
              >
                <img src={x01AwenaRulesPoster} alt="Awena vous explique les règles du X01" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "linear-gradient(180deg, rgba(0,0,0,.04), rgba(0,0,0,.36))",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    transform: "translate(-50%, -50%)",
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: "rgba(4,8,18,.82)",
                    border: `1px solid ${primary}77`,
                    boxShadow: `0 0 18px ${primary}30`,
                    display: "grid",
                    placeItems: "center",
                    color: "#fff",
                    fontSize: 14,
                    lineHeight: 1,
                  }}
                >
                  ▶
                </div>
                <div
                  style={{
                    position: "absolute",
                    right: 6,
                    bottom: 6,
                    padding: "2px 6px",
                    borderRadius: 999,
                    background: "rgba(5,8,18,.86)",
                    border: "1px solid rgba(255,255,255,.12)",
                    color: "#fff",
                    fontSize: 9.5,
                    fontWeight: 900,
                  }}
                >
                  35 s
                </div>
              </div>
              <div style={{ textAlign: "left", minWidth: 0, padding: "0 3px 2px" }}>
                <div style={{ color: primary, fontSize: 9.5, fontWeight: 950, letterSpacing: .75, textTransform: "uppercase" }}>
                  AWENA · RÈGLES X01
                </div>
                <div style={{ marginTop: 2, color: "#e9ebf7", fontSize: 10.5, fontWeight: 800, lineHeight: 1.2 }}>
                  Voir la vidéo
                </div>
              </div>
            </button>
          </div>
        </section>}
        {(configViewMode === "complete" || guidedStep === 0) && (
          <DartsRelatedModesPanel gameId="x01" accent={primary} compact onOpenGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go?.(target.tab,target.params); }} />
        )}

        {awenaVoiceSetupActive && (
          <section style={{ borderRadius: 18, padding: 12, marginBottom: 14, border: "1px solid rgba(54,245,154,.55)", background: "linear-gradient(135deg,rgba(21,72,58,.44),rgba(10,17,35,.96))", boxShadow: "0 0 24px rgba(54,245,154,.12)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ color: "#64ffad", fontSize: 12, fontWeight: 950, letterSpacing: .8 }}>🎙️ AWENA VOICE · CONFIGURATION X01</div>
                <div style={{ color: "#dce7e3", fontSize: 11, marginTop: 5, lineHeight: 1.4 }}>{awenaVoicePrompt || "Awena écoute ta réponse…"}</div>
                {awenaVoiceLastHeard && <div style={{ color: "#8ea8a0", fontSize: 10, marginTop: 5 }}>Entendu : « {awenaVoiceLastHeard} »</div>}
              </div>
              <button type="button" onClick={() => void stopAwenaVoiceSetup("Configuration vocale arrêtée.")} style={{ flex: "0 0 auto", borderRadius: 999, border: "1px solid rgba(255,255,255,.18)", background: "rgba(0,0,0,.25)", color: "#fff", padding: "7px 10px", fontSize: 10, fontWeight: 900, cursor: "pointer" }}>ANNULER</button>
            </div>
          </section>
        )}

        {configViewMode === "guided" ? (
          <>
            {/* MSS / KILLER : choix du type, puis FORMAT sur une étape séparée. */}
            {guidedStep === 1 && (
              <section data-mss-guide-section="x01-participant-mode" style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 950, color: primary, margin: "0 0 12px" }}>Participants</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }} role="group" aria-label="Type de participants">
                  <MssParticipantTypeChoice kind="players" active={participantMode === "players"} accent={primary} onClick={() => { setParticipantMode("players"); if (matchMode === "teams") setMatchMode(totalPlayers >= 3 ? "multi" : "solo"); }} />
                  <MssParticipantTypeChoice kind="teams" active={participantMode === "teams"} accent={primary} onClick={() => { setParticipantMode("teams"); setMatchMode("teams"); }} />
                </div>
              </section>
            )}

            {guidedStep === 2 && (
              <section data-mss-guide-section="x01-match-format" style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 950, color: primary, margin: "0 0 12px" }}>
                  {participantMode === "teams" ? "FORMAT DES ÉQUIPES" : "FORMAT JOUEURS"}
                </h3>
                {participantMode === "players" ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }} role="group" aria-label="Format joueurs">
                    {([ ["solo", "DUEL", "2 joueurs"], ["multi", "MULTI", "2 à 20 joueurs"] ] as const).map(([mode, name, subtitle]) => (
                      <button key={mode} type="button" aria-pressed={matchMode === mode} onClick={() => {
                        setMatchMode(mode);
                        if (mode === "solo") { playersTouchedRef.current = true; setSelectedIds((ids) => ids.slice(0, 2)); }
                      }} style={{ minWidth: 0, minHeight: 79, borderRadius: 14, cursor: "pointer", border: `1px solid ${matchMode === mode ? primary : primary + "55"}`, background: matchMode === mode ? `${primary}28` : "rgba(255,255,255,.035)", color: matchMode === mode ? primary : "#fff", display: "grid", justifyItems: "center", alignContent: "center", gap: 5 }}>
                        <strong style={{ fontSize: 15 }}>{name}</strong><span style={{ fontSize: 11, opacity: .8 }}>{subtitle}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, color: "#cbd1e2", marginBottom: 7 }}>Nombre d'équipes</div>
                      <div role="group" aria-label="Nombre d'équipes" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
                        {([2,3,4] as const).map(n => <button key={n} type="button" aria-pressed={teamFormatCount === n} onClick={() => { setTeamFormatCount(n); if (n > 2) setTeamFormatSize(2); }} style={{ minHeight: 43, borderRadius: 12, border: `1px solid ${teamFormatCount === n ? primary : primary + "55"}`, background: teamFormatCount === n ? `${primary}28` : "rgba(255,255,255,.03)", color: teamFormatCount === n ? primary : "#fff", fontWeight: 900, cursor: "pointer" }}>{n}</button>)}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 12, color: "#cbd1e2", marginBottom: 7 }}>Joueurs / bots par équipe</div>
                      <div role="group" aria-label="Membres par équipe" style={{ display: "grid", gridTemplateColumns: `repeat(${teamFormatCount === 2 ? 3 : 1}, minmax(0,1fr))`, gap: 8 }}>
                        {([2,3,4] as const).filter(n => teamFormatCount === 2 || n === 2).map(n => <button key={n} type="button" aria-pressed={teamFormatSize === n} onClick={() => setTeamFormatSize(n)} style={{ minHeight: 43, borderRadius: 12, border: `1px solid ${teamFormatSize === n ? primary : primary + "55"}`, background: teamFormatSize === n ? `${primary}28` : "rgba(255,255,255,.03)", color: teamFormatSize === n ? primary : "#fff", fontWeight: 900, cursor: "pointer" }}>{n}</button>)}
                      </div>
                    </div>
                    <div style={{ textAlign: "center", fontWeight: 850, fontSize: 12, color: primary }}>{teamFormatCount} équipes × {teamFormatSize} membres · {teamFormatCount * teamFormatSize} participants</div>
                    {teamFormatCount===2 && teamFormatSize===2 && <X01DoublesOrderSection accent={primary} value={doublesSetup} onChange={setDoublesSetup} presentation="composition"/>}
                  </div>
                )}
              </section>
            )}

            {guidedStep === 3 && renderMssPremiumParticipantSelector()}

            {guidedStep === 4 && (
              <section data-mss-guide-section="x01-start-order" style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                {isDoublesUI ? <X01DoublesOrderSection accent={primary} value={doublesSetup} onChange={setDoublesSetup} presentation="summary"/> : <MssStartOrderSection accent={primary} value={serveMode} onChange={setServeMode} />}
              </section>
            )}

            {guidedStep === 5 && (
              <section style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 950, color: primary, margin: "0 0 15px" }}>Score et sortie</h3>
                <X01ScoreKeypadSettings startScore={startScore} inMode={inMode} outMode={outMode} accent={primary}
                  onScoreChange={(score) => { startTouchedRef.current = true; setStartScore(score); }}
                  onInChange={setInMode}
                  onOutChange={(mode) => { outTouchedRef.current = true; setOutMode(mode); }} />
              </section>
            )}

            {guidedStep === 6 && (
              <section style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                <MssMatchFormatPanel
                  accent={primary}
                  legMode={legVictoryMode}
                  legValue={legVictoryTarget}
                  legOptions={legVictoryOptions}
                  setMode={matchVictoryMode}
                  setValue={setVictoryTarget}
                  setOptions={setVictoryOptions}
                  startOrder={serveMode}
                  showStartOrder={false}
                  selectedSummary={formatSummaryLabel(matchVictoryMode, setVictoryTarget, setsToWin, legVictoryMode, legVictoryTarget, legsPerSet)}
                  onLegMode={selectLegVictoryMode}
                  onLegValue={selectLegVictoryTarget}
                  onSetMode={selectSetVictoryMode}
                  onSetValue={selectSetVictoryTarget}
                  onStartOrder={setServeMode}
                  proExpanded={showProFormats}
                  onTogglePro={() => setShowProFormats(v => !v)}
                  proContent={<ProFormatsTable presets={PRO_VICTORY_PRESETS} activePresetId={activeProPresetId} onSelect={applyProVictoryPreset} primary={primary} />}
                />
              </section>
            )}

            {ruleSteps.includes(activeGuidedStep) && <section style={{background:cardBg,borderRadius:18,padding:14,marginBottom:14}}>{ruleControl((activeGuidedStep==="Timer"||activeGuidedStep==="Temps de volée")?"timer":activeGuidedStep==="Tie-Break"?"tie_break":"sudden_death")}</section>}
            {activeGuidedStep === "Saisie" && (
              <>
                <section data-mss-guide-section="x01-input-mode" style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                  <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 950, color: primary, margin: "0 0 14px" }}>MODE DE SAISIE</h3>
                  <div role="group" aria-label="Choix du mode de saisie" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 9 }}>
                    {(guidedInputChoices as any[]).map((method) => (
                      <MssInputMethodChoice
                        key={method.id}
                        icon={method.icon}
                        label={method.label}
                        accent={primary}
                        active={guidedInputSelection === method.id}
                        onClick={() => selectGuidedInput(method.id as any)}
                      />
                    ))}
                  </div>

                  <div aria-live="polite" style={{ textAlign: "center", margin: "12px auto 0", display: "grid", gap: 4, maxWidth: 430 }}>
                    <strong style={{ fontSize: 13, color: primary, letterSpacing: .7 }}>{selectedGuidedInputChoice?.label || "KEYPAD"}</strong>
                    <span style={{ color: "#aab4cb", fontSize: 11, lineHeight: 1.35 }}>{selectedGuidedInputChoice?.detail}</span>
                  </div>

                  {(guidedInputSelection === "camera" || guidedInputSelection === "autodarts") && (
                    <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setDeviceSetupOpen(true);
                          setDeviceSetupStep(2);
                        }}
                        style={{ border: `1px solid ${primary}70`, borderRadius: 12, background: `${primary}18`, color: primary, padding: "10px 14px", fontWeight: 900, cursor: "pointer" }}
                      >
                        {guidedInputSelection === "camera" ? "CONFIGURER LA CAMÉRA" : "CONFIGURER LE BRIDGE"}
                      </button>
                    </div>
                  )}

                  {(guidedInputSelection === "external_device" || (showExtraScoringSources && externalScoringEnabled)) && (
                    <div style={{ borderTop: "1px solid rgba(255,255,255,.07)", paddingTop: 12, marginTop: 14, display: "grid", gap: 10 }}>
                      <div style={{ textAlign: "center", color: primary, fontSize: 11, fontWeight: 950, letterSpacing: 1 }}>AUTRES APPAREILS</div>
                      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 9 }}>
                        {(externalDeviceChoices as any[]).map((device) => (
                          <MssInputMethodChoice
                            key={device.id}
                            icon={device.icon}
                            label={device.label}
                            accent={primary}
                            active={externalScoringEnabled && externalDeviceMode === device.id}
                            onClick={() => {
                              setExternalScoringEnabled(true);
                              setExternalDeviceMode(device.id);
                              setShowExtraScoringSources(true);
                            }}
                          />
                        ))}
                      </div>
                      <div style={{ textAlign: "center", display: "grid", gap: 4, maxWidth: 420, margin: "0 auto" }}>
                        <strong style={{ fontSize: 13, color: primary, letterSpacing: .7 }}>{selectedExternalDeviceChoice?.label}</strong>
                        <span style={{ color: "#aab4cb", fontSize: 11, lineHeight: 1.35 }}>{selectedExternalDeviceChoice?.description}</span>
                        <span style={{ color: "#8d96b1", fontSize: 10.5, lineHeight: 1.4 }}>La configuration détaillée s’ouvre dans un bloc flottant sans quitter cette étape.</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                        <button type="button" onClick={() => openExternalDeviceSetup(1)} style={{ border: `1px solid ${primary}70`, borderRadius: 12, background: `${primary}18`, color: primary, padding: "10px 14px", fontWeight: 900, cursor: "pointer" }}>{selectedExternalDeviceChoice?.cta || "CONFIGURER"}</button>
                        <button type="button" onClick={() => { setExternalScoringEnabled(false); setShowExtraScoringSources(false); }} style={{ border: `1px solid ${primary}35`, borderRadius: 12, background: "rgba(255,255,255,.03)", color: "#d8deee", padding: "10px 14px", fontWeight: 900, cursor: "pointer" }}>DÉSACTIVER</button>
                      </div>
                    </div>
                  )}
                </section>

                {deviceSetupOpen && (
                  <div role="dialog" aria-modal="true" aria-label="Configuration appareil externe X01" onClick={() => setDeviceSetupOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 1350, background: "rgba(2,4,10,.74)", backdropFilter: "blur(6px)", display: "grid", placeItems: "center", padding: 18 }}>
                    <div onClick={(e) => e.stopPropagation()} style={{ width: "min(94vw, 520px)", maxHeight: "88vh", overflowY: "auto", borderRadius: 24, border: `1px solid ${primary}55`, background: "linear-gradient(180deg, rgba(10,13,25,.98), rgba(4,6,13,.98))", boxShadow: "0 24px 72px rgba(0,0,0,.72)", padding: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
                        <button type="button" onClick={() => { if (deviceSetupStep > 1) setDeviceSetupStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3); else setDeviceSetupOpen(false); }} style={{ width: 38, height: 38, borderRadius: "50%", border: `1px solid ${primary}45`, background: "rgba(255,255,255,.04)", color: primary, fontWeight: 900, fontSize: 18, cursor: "pointer" }}>←</button>
                        <div style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
                          <div style={{ color: primary, fontSize: 14, fontWeight: 1000, letterSpacing: .8 }}>COMPTAGE EXTERNE X01</div>
                          <div style={{ color: "#aeb7cb", fontSize: 11, marginTop: 4 }}>Configuration guidée de l’appareil sans quitter la page X01.</div>
                        </div>
                        <button type="button" onClick={() => setDeviceSetupOpen(false)} style={{ width: 38, height: 38, borderRadius: "50%", border: "1px solid rgba(255,255,255,.16)", background: "rgba(255,255,255,.04)", color: "#fff", fontWeight: 900, fontSize: 18, cursor: "pointer" }}>×</button>
                      </div>

                      <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                        {([
                          [1, "SOURCE"],
                          [2, "CONFIG"],
                          [3, "TERMINER"],
                        ] as const).map(([stepNumber, label]) => (
                          <button
                            key={stepNumber}
                            type="button"
                            onClick={() => setDeviceSetupStep(stepNumber as 1 | 2 | 3)}
                            style={{
                              borderRadius: 999,
                              padding: "7px 11px",
                              border: `1px solid ${deviceSetupStep === stepNumber ? primary : "rgba(255,255,255,.14)"}`,
                              background: deviceSetupStep === stepNumber ? `${primary}18` : "rgba(255,255,255,.03)",
                              color: deviceSetupStep === stepNumber ? primary : "#dce2f0",
                              fontSize: 10.5,
                              fontWeight: 900,
                              cursor: "pointer",
                            }}
                          >
                            {stepNumber} · {label}
                          </button>
                        ))}
                      </div>

                      {deviceSetupStep === 1 && (
                        <div style={{ display: "grid", gap: 12 }}>
                          <div style={{ borderRadius: 16, border: `1px solid ${primary}25`, background: "rgba(255,255,255,.03)", padding: 12 }}>
                            <div style={{ color: primary, fontWeight: 950, fontSize: 12, marginBottom: 8 }}>1 · SOURCE DE COMPTAGE</div>
                            <div style={{ display: "flex", justifyContent: "center", gap: 9, flexWrap: "wrap" }}>
                              {(externalDeviceChoices as any[]).map((device) => (
                                <MssInputMethodChoice
                                  key={device.id}
                                  icon={device.icon}
                                  label={device.label}
                                  accent={primary}
                                  active={externalDeviceMode === device.id}
                                  onClick={() => {
                                    setExternalScoringEnabled(true);
                                    setExternalDeviceMode(device.id);
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                          <div style={{ textAlign: "center", display: "grid", gap: 4 }}>
                            <strong style={{ color: primary, fontSize: 13, letterSpacing: .7 }}>{selectedExternalDeviceChoice?.label}</strong>
                            <span style={{ color: "#d7deef", fontSize: 12 }}>{selectedExternalDeviceChoice?.description}</span>
                            <span style={{ color: "#98a2bd", fontSize: 10.5, lineHeight: 1.4 }}>{selectedExternalDeviceChoice?.actionHint}</span>
                          </div>
                        </div>
                      )}

                      {deviceSetupStep === 2 && (
                        <div style={{ display: "grid", gap: 12 }}>
                          <div style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)", padding: 14 }}>
                            <div style={{ color: primary, fontWeight: 950, fontSize: 12, marginBottom: 8 }}>2 · CONFIGURATION</div>
                            <div style={{ color: "#eef1fb", fontSize: 12.5, fontWeight: 900, marginBottom: 4 }}>{selectedExternalDeviceChoice?.label}</div>
                            <div style={{ color: "#aeb7cb", fontSize: 11, lineHeight: 1.45 }}>{selectedExternalDeviceChoice?.actionHint}</div>

                            {externalDeviceMode === "phone_companion" && (
                              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                                <div style={{ borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.16)", padding: 12, color: "#dbe2f4", fontSize: 11.5, lineHeight: 1.45 }}>
                                  Relie d’abord le téléphone qui va filmer la cible. Ensuite, autorise la caméra et fais la calibration depuis ce téléphone.
                                </div>
                                <button type="button" onClick={() => go?.("camera_scoring_setup", { returnTab: "x01_config_v3" })} style={{ borderRadius: 12, padding: "11px 13px", border: `1px solid ${primary}60`, background: `${primary}18`, color: "#fff", fontWeight: 900, cursor: "pointer" }}>OUVRIR L’ASSISTANT DE LIAISON</button>
                                <div style={{ color: externalPollingUrl ? primary : "#a0aac3", fontSize: 10.5 }}>{externalPollingUrl ? `URL de polling détectée : ${externalPollingUrl}` : "Aucune URL de polling enregistrée pour le moment."}</div>
                              </div>
                            )}

                            {externalDeviceMode === "camera_assisted" && (
                              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                                <div style={{ borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.16)", padding: 12, color: "#dbe2f4", fontSize: 11.5, lineHeight: 1.45 }}>
                                  La caméra locale sera utilisée pour analyser la cible. Vérifie le cadrage puis lance l’assistant pour calibrer proprement la zone de jeu.
                                </div>
                                <button type="button" onClick={() => go?.("camera_scoring_setup", { returnTab: "x01_config_v3" })} style={{ borderRadius: 12, padding: "11px 13px", border: `1px solid ${primary}60`, background: `${primary}18`, color: "#fff", fontWeight: 900, cursor: "pointer" }}>OUVRIR L’ASSISTANT CAMÉRA</button>
                              </div>
                            )}

                            {(["websocket_bridge", "scolia", "grandarts"] as string[]).includes(externalDeviceMode) && (
                              <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                                <label htmlFor="x01-guided-bridge-url" style={{ color: "#dbe2f4", fontSize: 11, fontWeight: 900 }}>Adresse du bridge / point d’accès</label>
                                <input id="x01-guided-bridge-url" value={externalBridgeUrl} onChange={(e) => setExternalBridgeUrl(e.target.value)} placeholder="ws://adresse-du-bridge:8765" style={{ width: "100%", height: 40, borderRadius: 12, border: `1px solid ${primary}55`, background: "rgba(0,0,0,.24)", color: "#fff", padding: "0 11px", fontSize: 12.5, outline: "none" }} />
                                <div style={{ color: "#99a4bf", fontSize: 10.5 }}>L’adresse sera réutilisée automatiquement au lancement de la partie.</div>
                              </div>
                            )}

                            {externalDeviceMode === "bluetooth" && (
                              <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                                <label htmlFor="x01-guided-bt-service" style={{ color: "#dbe2f4", fontSize: 11, fontWeight: 900 }}>UUID du service Bluetooth</label>
                                <input id="x01-guided-bt-service" value={externalBluetoothServiceUuid} onChange={(e) => setExternalBluetoothServiceUuid(e.target.value)} placeholder="UUID service (optionnel)" style={{ width: "100%", height: 40, borderRadius: 12, border: `1px solid ${primary}55`, background: "rgba(0,0,0,.24)", color: "#fff", padding: "0 11px", fontSize: 12.5, outline: "none" }} />
                                <label htmlFor="x01-guided-bt-char" style={{ color: "#dbe2f4", fontSize: 11, fontWeight: 900 }}>UUID de la caractéristique</label>
                                <input id="x01-guided-bt-char" value={externalBluetoothCharacteristicUuid} onChange={(e) => setExternalBluetoothCharacteristicUuid(e.target.value)} placeholder="UUID caractéristique notifications" style={{ width: "100%", height: 40, borderRadius: 12, border: `1px solid ${primary}55`, background: "rgba(0,0,0,.24)", color: "#fff", padding: "0 11px", fontSize: 12.5, outline: "none" }} />
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {deviceSetupStep === 3 && (
                        <div style={{ display: "grid", gap: 12 }}>
                          <div style={{ borderRadius: 18, border: `1px solid ${primary}28`, background: "rgba(255,255,255,.03)", padding: 14 }}>
                            <div style={{ color: primary, fontWeight: 950, fontSize: 12, marginBottom: 8 }}>3 · TERMINER</div>
                            <div style={{ display: "grid", gap: 1, background: "rgba(0,0,0,.18)", borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", padding: "5px 12px" }}>
                              <MssConfigFact label="Source" value={selectedExternalDeviceChoice?.label} />
                              <MssConfigFact label="Comptage externe" value={externalScoringEnabled ? "ON" : "OFF"} />
                              {(["websocket_bridge", "scolia", "grandarts"] as string[]).includes(externalDeviceMode) && <MssConfigFact label="Bridge" value={externalBridgeUrl || "Non renseigné"} />}
                              {externalDeviceMode === "phone_companion" && <MssConfigFact label="Téléphone" value={externalPollingUrl ? "Liaison détectée" : "Liaison à finaliser"} />}
                              {externalDeviceMode === "bluetooth" && <MssConfigFact label="Bluetooth" value={externalBluetoothServiceUuid || externalBluetoothCharacteristicUuid ? "UUID renseignés" : "UUID à renseigner"} />}
                            </div>
                            <div style={{ marginTop: 10, color: "#aeb7cb", fontSize: 11, lineHeight: 1.45 }}>Une fois validé, tu reviens automatiquement à l’étape de saisie X01, sans repartir au début de la configuration.</div>
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 14 }}>
                        <button type="button" onClick={() => { if (deviceSetupStep > 1) setDeviceSetupStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3); else setDeviceSetupOpen(false); }} style={{ flex: 1, minHeight: 46, borderRadius: 14, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.03)", color: "#fff", fontWeight: 900, cursor: "pointer" }}>← Précédent</button>
                        {deviceSetupStep < 3 ? (
                          <button type="button" onClick={() => setDeviceSetupStep((prev) => Math.min(3, prev + 1) as 1 | 2 | 3)} style={{ flex: 1, minHeight: 46, borderRadius: 14, border: `1px solid ${primary}60`, background: `${primary}18`, color: primary, fontWeight: 900, cursor: "pointer" }}>Suivant →</button>
                        ) : (
                          <button type="button" onClick={() => setDeviceSetupOpen(false)} style={{ flex: 1, minHeight: 46, borderRadius: 14, border: `1px solid ${primary}60`, background: `${primary}18`, color: primary, fontWeight: 900, cursor: "pointer" }}>Terminé</button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {activeGuidedStep === "Audio" && (
              <section data-mss-guide-section="x01-audio" style={{ background: cardBg, borderRadius: 18, padding: 14, marginBottom: 14, border: "1px solid rgba(255,255,255,0.05)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}>
                <MssGuidedAudioPanel accent={primary} arcade={arcadeEnabled} hits={hitEnabled} voice={voiceEnabled}
                  onArcadeChange={setArcadeEnabled} onHitsChange={setHitEnabled} onVoiceChange={setVoiceEnabled}
                  voiceId={voiceId} voices={VOICE_OPTIONS} onVoiceIdChange={value => { voiceTouchedRef.current = true; setVoiceId(value); }} />
                <X01AmbienceToggle enabled={crowdAmbienceEnabled} onChange={setCrowdAmbienceEnabled} accent={primary}/>
              </section>
            )}

            {activeGuidedStep === "Récap" && (
              <section
                style={{ border: `1px solid ${primary}55`, borderRadius: 16, background: "linear-gradient(155deg,rgba(25,26,37,.9),rgba(9,11,21,.94))", padding: "12px 12px 10px", display: "grid", gap: 12, minWidth: 0, marginBottom: 14 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 14, fontWeight: 1000, letterSpacing: .65, color: primary }}>FICHE DE PARTIE</strong>
                    <span style={{ color: "#afb8cb", fontSize: 11 }}>
                      {bullPoolMode ? `${bullPoolIds.length}/4 joueurs · équipes à la bulle` : participantMode === "teams"
                        ? `${premiumSelectedTeamCards.length} équipes · ${teamFormatSize} membres / équipe`
                        : `${selectedParticipantProfiles.length} profils · ${matchMode === "multi" ? "Multi" : "Duel"}`}
                    </span>
                  </div>
                  <span role="status" style={{ border: `1px solid ${canStart ? primary : "#fb7185"}55`, borderRadius: 20, padding: "5px 9px", fontWeight: 950, fontSize: 10, whiteSpace: "nowrap", color: canStart ? primary : "#fb7185" }}>
                    {canStart ? "✓ PRÊT" : "À COMPLÉTER"}
                  </span>
                </div>

                <div style={{ borderTop: "1px solid rgba(255,255,255,.09)", paddingTop: 9 }}>
                  <div style={{ fontWeight: 950, fontSize: 11, letterSpacing: .9, color: primary, textTransform: "uppercase", marginBottom: 7 }}>
                    {participantMode === "teams" && !bullPoolMode ? "ÉQUIPES EN JEU" : "JOUEURS EN JEU"}
                  </div>
                  <div style={{ display: "grid", gap: 5 }}>
                    {participantMode === "teams" && !bullPoolMode ? premiumSelectedTeamCards.map((group: any, index: number) => (
                      <div key={`${group.id}-${index}`} style={{ display: "flex", alignItems: "center", gap: 9, padding: "6px 8px", borderRadius: 10, minWidth: 0, background: "rgba(255,255,255,.025)", borderLeft: `2px solid ${primary}` }}>
                        <div style={{ width: 40, height: 40, borderRadius: 12, overflow: "hidden", border: `1px solid ${primary}55`, background: "rgba(255,255,255,.05)", display: "grid", placeItems: "center", flex: "0 0 40px" }}>
                          {group.logo ? <img src={group.logo} alt={group.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ color: primary, fontWeight: 900 }}>{String(group.name || "Équipe").slice(0, 1).toUpperCase()}</span>}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 950, color: primary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{group.name}</div>
                          <div style={{ fontSize: 10, color: "#bbc2d3", overflowWrap: "anywhere", lineHeight: 1.3 }}>{(group.members || []).map((member: any) => member?.name || member?.displayName || "Joueur").join(" · ")}</div>
                        </div>
                        <div style={{ display: "flex", gap: 4, flexShrink: 0, alignItems: "center" }}>
                          {(group.members || []).slice(0, 4).map((member: any) => {
                            const avatar = member?.avatarDataUrl || member?.avatarUrl || member?.avatar || null;
                            const name = member?.name || member?.displayName || "J";
                            return <div key={String(member?.id || name)} style={{ width: 24, height: 24, borderRadius: "50%", overflow: "hidden", border: `1px solid ${primary}55`, background: "rgba(255,255,255,.04)", display: "grid", placeItems: "center" }}>
                              {avatar ? <img src={avatar} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 10, fontWeight: 900, color: "#fff" }}>{String(name).slice(0, 1).toUpperCase()}</span>}
                            </div>;
                          })}
                        </div>
                      </div>
                    )) : (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
                        {(bullPoolMode?selectedParticipantProfiles.filter((entry: {id: string})=>bullPoolIds.includes(entry.id)):selectedParticipantProfiles).map((entry: any) => {
                          const profile = entry?.profile || {};
                          const avatar = profile?.avatarDataUrl || profile?.avatarUrl || profile?.avatar || null;
                          const name = entry?.name || profile?.name || "Joueur";
                          return (
                            <div key={String(entry?.id || name)} style={{ display: "flex", alignItems: "center", minWidth: 0, gap: 7, padding: 5 }}>
                              <div style={{ width: 30, height: 30, borderRadius: "50%", overflow: "hidden", border: `1px solid ${primary}55`, background: "rgba(255,255,255,.04)", display: "grid", placeItems: "center", flex: "0 0 30px" }}>
                                {avatar ? <img src={avatar} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 11, fontWeight: 900, color: "#fff" }}>{String(name).slice(0, 1).toUpperCase()}</span>}
                              </div>
                              <span style={{ overflowWrap: "anywhere", fontWeight: 850, fontSize: 11, minWidth: 0 }}>{name}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ borderTop: "1px solid rgba(255,255,255,.09)", paddingTop: 8 }}>
                  <div style={{ fontWeight: 950, fontSize: 11, letterSpacing: .9, color: primary, textTransform: "uppercase", marginBottom: 7 }}>PARAMÈTRES ESSENTIELS</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", columnGap: 13, rowGap: 0 }}>
                    <MssConfigFact label="Mode" value={participantMode === "teams" ? "Équipes" : matchMode === "multi" ? "Multi" : "Duel 1v1"} />
                    <MssConfigFact label="Participants" value={guidedSelectionLabel} />
                    <MssConfigFact label="Score" value={`${startScore} · ${inMode.toUpperCase()} IN · ${outMode.toUpperCase()} OUT`} />
                    <MssConfigFact label="Format" value={formatSummaryLabel(matchVictoryMode, setVictoryTarget, setsToWin, legVictoryMode, legVictoryTarget, legsPerSet) + setTieBreakLabel(effectiveTieBreak,tieBreakAvailable,tieLegsNeeded) + timedRulesLabel(effectiveTimedRules)} />
                    <MssConfigFact label="Ordre" value={isDoublesUI?doublesStartLabel(doublesSetup.doublesStartMode):{ alternate: "Alterné", random: "Aléatoire", manual: "Manuel", bull: "Bull" }[serveMode as ServiceModeV3]} />
                    {isDoublesUI && <><MssConfigFact label="Composition" value={doublesFormationLabel(doublesSetup.doublesFormation)}/><MssConfigFact label="Ouvreurs" value={doublesLeaderLabel(doublesSetup.doublesLeaderMode)}/></>}
                    <MssConfigFact label="Voix" value={selectedVoiceOption?.label || "Défaut"} />
                  </div>
                </div>

                <div style={{ borderTop: "1px solid rgba(255,255,255,.09)", paddingTop: 8 }}>
                  <div style={{ fontWeight: 950, fontSize: 11, letterSpacing: .9, color: primary, textTransform: "uppercase", marginBottom: 7 }}>SAISIE & AUDIO</div>
                  <MssConfigFact label="Saisie" value={inputMethodSummaryLabel} />
                  <div style={{ marginTop: 6, display: "flex", gap: 5, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, borderRadius: 20, padding: "4px 8px", border: `1px solid ${primary}4d`, color: "#e2e5ee", background: `${primary}11` }}>{crowdAmbienceEnabled ? "Tribunes ON" : "Tribunes OFF"}</span>
                    <span style={{ fontSize: 10, borderRadius: 20, padding: "4px 8px", border: `1px solid ${primary}4d`, color: "#e2e5ee", background: `${primary}11` }}>{arcadeEnabled ? "Arcade ON" : "Arcade OFF"}</span>
                    <span style={{ fontSize: 10, borderRadius: 20, padding: "4px 8px", border: `1px solid ${primary}4d`, color: "#e2e5ee", background: `${primary}11` }}>{hitEnabled ? "Bruitages ON" : "Bruitages OFF"}</span>
                    <span style={{ fontSize: 10, borderRadius: 20, padding: "4px 8px", border: `1px solid ${primary}4d`, color: "#e2e5ee", background: `${primary}11` }}>{voiceEnabled ? `Voix ON · ${selectedVoiceOption?.label || "Défaut"}` : "Voix OFF"}</span>
                    {externalScoringEnabled && selectedExternalDeviceChoice?.label ? <span style={{ fontSize: 10, borderRadius: 20, padding: "4px 8px", border: `1px solid ${primary}4d`, color: "#e2e5ee", background: `${primary}11` }}>Appareil · {selectedExternalDeviceChoice.label}</span> : null}
                  </div>
                </div>

                {!canStart && <p style={{ fontSize: 10.5, margin: 0, color: "#fca5a5" }}>Complète les choix requis avant de lancer la partie.</p>}
                {canStart && <div style={{ borderRadius: 14, padding: 10, background: `${primary}18`, border: `1px solid ${primary}44`, color: "#fff4ce", fontSize: 12, fontWeight: 800 }}>Tout est prêt. Tu peux lancer la partie avec le bouton en bas.</div>}
              </section>
            )}

            {guidedStep > 0 && <MssArcadeAwenaTip tip={[
              "",
              "Choisis d'abord Joueurs ou Équipes : chacun possède son propre parcours.",
              "En DUEL, deux participants suffisent ; MULTI permet de varier les adversaires.",
              "Vérifie les membres avant de valider les équipes : les avatars suivront la partie.",
              "L'ordre BULL se décide par un lancer physique avant de commencer.",
              "En 501, viser régulièrement les triples prépare des fins de legs efficaces.",
              "Best Of et First To donnent des durées de match différentes : adapte le format.",
              "La cible facilite la saisie visuelle ; le keypad reste une méthode précise.",
              "Vérifie les bruitages et la voix avant la première volée.",
              "Relis les scores, participants et paramètres avant le lancement.",
            ][guidedStep<=6?guidedStep:activeGuidedStep==="Saisie"?7:activeGuidedStep==="Audio"?8:activeGuidedStep==="Récap"?9:6]} />}
          </>
        ) : (
          <>
        {/* Sélecteur commun MSS, même parcours et mêmes galeries que KILLER. */}
        {renderMssPremiumParticipantSelector()}

        {/* --------- BLOC PARAMÈTRES DE BASE + AUDIO + EXTERNAL --------- */}
        <section
          style={{
            background: cardBg,
            borderRadius: 18,
            padding: 12,
            marginBottom: 12,
            boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
            border: `1px solid rgba(255,255,255,0.04)`,
          }}
        >
          <h3
            style={{
              fontSize: 13,
              textTransform: "uppercase",
              letterSpacing: 1,
              fontWeight: 700,
              color: primary,
              marginBottom: 10,
            }}
          >
            {t("x01v3.baseParams", "Paramètres de base")}
          </h3>

          {/* X01 : même rendu Keypad en mode guidé et en mode complet. */}
          <div style={{ marginBottom: 16 }}>
            <X01ScoreKeypadSettings startScore={startScore} inMode={inMode} outMode={outMode} accent={primary}
              onScoreChange={(score) => { startTouchedRef.current = true; setStartScore(score); }}
              onInChange={setInMode}
              onOutChange={(mode) => { outTouchedRef.current = true; setOutMode(mode); }} />
          </div>

          {/* ✅ FORMAT DU MATCH (intégré dans Paramètres de base) */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div
              style={{
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: 1,
                fontWeight: 700,
                color: primary,
                marginBottom: 8,
              }}
            >
              {t("x01v3.format", "Format du match")}
            </div>
		<div style={{ marginBottom: 10 }}>
	            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>Format des legs</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
              <PillButton label="Best Of" active={legVictoryMode === "best_of"} onClick={() => selectLegVictoryMode("best_of")} primary={primary} primarySoft={primarySoft} />
              <PillButton label="First To" active={legVictoryMode === "first_to"} onClick={() => selectLegVictoryMode("first_to")} primary={primary} primarySoft={primarySoft} />
	          </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {legVictoryOptions.map((n) => (
                <PillButton
                  key={`leg-complete-${legVictoryMode}-${n}`}
                  label={String(n)}
                  active={legVictoryTarget === n}
                  onClick={() => selectLegVictoryTarget(n)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
              ))}
	            </div>
	          </div>

	          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>Format des sets</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
              <PillButton label="Best Of" active={matchVictoryMode === "best_of"} onClick={() => selectSetVictoryMode("best_of")} primary={primary} primarySoft={primarySoft} />
              <PillButton label="First To" active={matchVictoryMode === "first_to"} onClick={() => selectSetVictoryMode("first_to")} primary={primary} primarySoft={primarySoft} />
	          </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {setVictoryOptions.map((n) => (
                <PillButton
                  key={`set-complete-${matchVictoryMode}-${n}`}
                  label={String(n)}
                  active={setVictoryTarget === n}
                  onClick={() => selectSetVictoryTarget(n)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
              ))}
	          </div>
	          </div>

            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                <div style={{ fontSize: 12, color: "#c8cbe4" }}>{t("x01v3.proFormats", "Formats Pro / avancés")}</div>
                <PillButton label={showProFormats ? t("common.hide", "Masquer") : t("common.show", "Afficher")} active={showProFormats} onClick={() => setShowProFormats((v) => !v)} primary={primary} primarySoft={primarySoft} compact />
              </div>
              {showProFormats && (
                    <ProFormatsTable
                      presets={PRO_VICTORY_PRESETS}
                      activePresetId={activeProPresetId}
                      onSelect={applyProVictoryPreset}
                      primary={primary}
                    />
                  )}
            </div>

            <div style={{ marginTop: 8, fontSize: 11.5, color: "#aeb3d3", lineHeight: 1.35 }}>
              {t("x01v3.selectedFormat", "Sélection actuelle")} : <b style={{ color: "#f7d774" }}>{formatSummaryLabel(matchVictoryMode, setVictoryTarget, setsToWin, legVictoryMode, legVictoryTarget, legsPerSet)}</b>
            </div>
          </div>

          {ruleControl("all")}
          {/* ✅ SERVICE / ORDRE DE DÉPART (intégré dans Paramètres de base) */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            {isDoublesUI ? <X01DoublesOrderSection accent={primary} value={doublesSetup} onChange={setDoublesSetup} presentation="summary"/> : <>
            <div
              style={{
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: 1,
                fontWeight: 700,
                color: primary,
                marginBottom: 8,
              }}
            >
              {t("x01v3.service", "Service / ordre de départ")}
            </div>

          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>{t("x01v3.service", "Service / ordre de départ")}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <PillButton
                label={t("x01v3.service.random", "Aléatoire")}
                active={serveMode === "random"}
                onClick={() => setServeMode("random")}
                primary={primary}
                primarySoft={primarySoft}
              />
              <PillButton
                label={t("x01v3.service.alternate", "Alterné (officiel)")}
                active={serveMode === "alternate"}
                onClick={() => setServeMode("alternate")}
                primary={primary}
                primarySoft={primarySoft}
              />
              <PillButton label="Manuel" active={serveMode === "manual"} onClick={() => setServeMode("manual")} primary={primary} primarySoft={primarySoft} />
              <PillButton label="Bull" active={serveMode === "bull"} onClick={() => setServeMode("bull")} primary={primary} primarySoft={primarySoft} />
            </div>
          </div>

          </>}
          {/* Le mode Duel / Multi / Équipes est défini uniquement dans le bloc Participants MSS. */}

          {matchMode === "multi" && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
                {t("x01v3.multiFinishMode", "Après le 1er joueur terminé")}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <PillButton
                  label={t("x01v3.multiFinish.stop", "Terminer la partie")}
                  active={multiFinishMode === "stop_on_first"}
                  onClick={() => setMultiFinishMode("stop_on_first")}
                  primary={primary}
                  primarySoft={primarySoft}
                />
                <PillButton
                  label={t("x01v3.multiFinish.continue", "Continuer le classement")}
                  active={multiFinishMode === "continue_ranking"}
                  onClick={() => setMultiFinishMode("continue_ranking")}
                  primary={primary}
                  primarySoft={primarySoft}
                />
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: "rgba(230,234,255,0.68)", lineHeight: 1.35 }}>
                {multiFinishMode === "continue_ranking"
                  ? t("x01v3.multiFinish.continueHelp", "Les joueurs déjà sortis sont sautés, les autres continuent jusqu'au classement final.")
                  : t("x01v3.multiFinish.stopHelp", "La partie se termine dès que le premier joueur atteint 0.")}
              </div>
            </div>
          )}
          </div>

{/* ✅ AUDIO / VOIX */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div
              style={{
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: 1,
                fontWeight: 700,
                color: primary,
                marginBottom: 8,
              }}
            >
              {t("x01v3.audio.title", "Audio")}
            </div>

            <X01AmbienceToggle enabled={crowdAmbienceEnabled} onChange={setCrowdAmbienceEnabled} accent={primary}/>
            {/* Sons Arcade */}
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
                {t("x01v3.audio.arcade", "Sons Arcade")}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <PillButton
                  label={t("common.on", "ON")}
                  active={arcadeEnabled === true}
                  onClick={() => setArcadeEnabled(true)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
                <PillButton
                  label={t("common.off", "OFF")}
                  active={arcadeEnabled === false}
                  onClick={() => setArcadeEnabled(false)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
              </div>
              <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 6 }}>
                {t("x01v3.audio.arcadeHint", "DBULL / BULL / DOUBLE / TRIPLE / 180 / BUST / victoire")}
              </div>
            </div>

            {/* Bruitages */}
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
                {t("x01v3.audio.hit", "Bruitages")}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <PillButton
                  label={t("common.on", "ON")}
                  active={hitEnabled === true}
                  onClick={() => setHitEnabled(true)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
                <PillButton
                  label={t("common.off", "OFF")}
                  active={hitEnabled === false}
                  onClick={() => setHitEnabled(false)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
              </div>
              <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 6 }}>
                {t("x01v3.audio.hitHint", "Son de fléchette (dart-hit)")}
              </div>
            </div>

            {/* Voix IA */}
            <div>
              <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
                {t("x01v3.audio.voice", "Voix IA")}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <PillButton
                  label={t("common.on", "ON")}
                  active={voiceEnabled === true}
                  onClick={() => setVoiceEnabled(true)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
                <PillButton
                  label={t("common.off", "OFF")}
                  active={voiceEnabled === false}
                  onClick={() => setVoiceEnabled(false)}
                  primary={primary}
                  primarySoft={primarySoft}
                  compact
                />
              </div>

              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
                  {t("x01v3.audio.voiceSelect", "Voix")}
                </div>
                <select
                  value={voiceId}
                  onChange={(e) => {
                    voiceTouchedRef.current = true;
                    setVoiceId(e.target.value);
                  }}
                  style={{
                    width: "100%",
                    height: 38,
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.10)",
                    background: "rgba(9,11,20,0.9)",
                    color: "#f2f2ff",
                    padding: "0 10px",
                    fontSize: 13,
                    outline: "none",
                  }}
                >
                  {VOICE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>

                <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 6 }}>
                  {t("x01v3.audio.voiceHint", "Utilisée pour l'annonce des scores / fin de match.")}
                </div>
              </div>
            </div>
          </div>

          {/* ✅ METHODE DE SAISIE (UI) */}
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
              <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, fontWeight: 700, color: primary }}>
                {t("x01v3.inputMethod.title", "Méthode de saisie")}
              </div>
            </div>

            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
              {t(
                "x01v3.inputMethod.desc",
                "Choisis ta saisie : keypad détaillé, score total de volée, cible, presets ou voix."
              )}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <PillButton
                label={t("x01v3.inputMethod.keypad", "KEYPAD")}
                active={scoreInputMethod === "keypad"}
                onClick={() => selectScoreInputMethod("keypad")}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("x01v3.inputMethod.visitScore", "SCORE VOLÉE")}
                active={scoreInputMethod === "visit_score"}
                onClick={() => selectScoreInputMethod("visit_score")}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("x01v3.inputMethod.dartboard", "CIBLE")}
                active={scoreInputMethod === "dartboard"}
                onClick={() => selectScoreInputMethod("dartboard")}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("x01v3.inputMethod.presets", "PRESETS")}
                active={scoreInputMethod === "presets"}
                onClick={() => selectScoreInputMethod("presets")}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("x01v3.inputMethod.voice", "VOICE")}
                active={scoreInputMethod === "voice"}
                onClick={() => selectScoreInputMethod("voice")}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
            </div>

            <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 8 }}>
              {scoreInputMethod === "visit_score"
                ? t("x01v3.inputMethod.hintVisitScore", "SCORE VOLÉE : saisis directement le total 0–180. Les stats S/D/T ne sont pas disponibles pour ces volées agrégées.")
                : scoreInputMethod === "dartboard"
                ? t("x01v3.inputMethod.hintDartboard", "CIBLE : touche la cible pour saisir directement S/D/T.")
                : scoreInputMethod === "presets"
                ? t("x01v3.inputMethod.hintPresets", "PRESETS : raccourcis 1 tap avec détail des fléchettes pour préserver les stats.")
                : scoreInputMethod === "voice"
                ? t("x01v3.inputMethod.hintVoice", "VOICE : commande vocale activée, récapitulatif puis confirmation oui/non.")
                : t("x01v3.inputMethod.hintKeypad", "KEYPAD : saisie manuelle classique.")}
            </div>
          </div>


          {/* ✅ COMMANDE VOCALE (SAISIE SCORES) */}
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 8,
              }}
            >
              <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, fontWeight: 700, color: primary }}>
                {t("x01v3.voiceScore.title", "Commande vocale (saisie scores)")}
              </div>
            </div>

            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
              {t(
                "x01v3.voiceScore.desc",
                "Le joueur dicte ses 3 fléchettes. La voix récapitule et demande confirmation (oui/non)."
              )}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <PillButton
                label={t("common.off", "OFF")}
                active={voiceScoreEnabled === false}
                onClick={() => {
                  setVoiceScoreEnabled(false);
                  if (scoreInputMethod === "voice") selectScoreInputMethod("keypad");
                }}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("common.on", "ON")}
                active={voiceScoreEnabled === true}
                onClick={() => {
                  setVoiceScoreEnabled(true);
                  setExternalScoringEnabled(false);
                  selectScoreInputMethod("voice");
                }}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
            </div>

            <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 8 }}>
              {voiceScoreEnabled
                ? t(
                    "x01v3.voiceScore.onHint",
                    "ON : saisie vocale active au début du tour (si supportée). Confirmation obligatoire."
                  )
                : t("x01v3.voiceScore.offHint", "OFF : saisie au keypad.")}
            </div>

            {voiceScoreEnabled && externalScoringEnabled && (
              <div style={{ fontSize: 11, color: "#ffcc66", marginTop: 8 }}>
                {t(
                  "x01v3.voiceScore.warnExternal",
                  "Note : le comptage externe est activé ; la commande vocale sera ignorée en play."
                )}
              </div>
            )}
          </div>

          {/* ✅ COMPTAGE EXTERNE + bouton info */}
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
              <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, fontWeight: 700, color: primary }}>
                {t("x01v3.external.title", "Comptage externe (vidéo)")}
              </div>

              <button
                type="button"
                onClick={() => {
                  setExternalInfoStep(1);
                  setExternalInfoOpen(true);
                }}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,0.18)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#fff",
                  fontWeight: 900,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 0 12px rgba(0,0,0,0.55)",
                  cursor: "pointer",
                  flex: "0 0 auto",
                }}
                aria-label="Info comptage externe"
                title="Info"
              >
                i
              </button>
            </div>

            <div style={{ fontSize: 12, color: "#c8cbe4", marginBottom: 6 }}>
              {t(
                "x01v3.external.desc",
                "Active si tu veux que le match soit piloté par une source externe vidéo / caméra / bridge, façon Dartsmind."
              )}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <PillButton
                label={t("common.off", "OFF")}
                active={externalScoringEnabled === false}
                onClick={() => setExternalScoringEnabled(false)}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
              <PillButton
                label={t("common.on", "ON")}
                active={externalScoringEnabled === true}
                onClick={() => {
                  setExternalScoringEnabled(true);
                  setVoiceScoreEnabled(false);
                  if (scoreInputMethod === "voice") selectScoreInputMethod("keypad");
                }}
                primary={primary}
                primarySoft={primarySoft}
                compact
              />
            </div>

            <div style={{ fontSize: 11, color: "#7c80a0", marginTop: 8 }}>
              {externalScoringEnabled
                ? t("x01v3.external.onHint", "ON : l'application se connecte à l'appareil choisi et applique ses fléchettes au moteur X01.")
                : t("x01v3.external.offHint", "OFF : mode normal au keypad.")}
            </div>

            {externalScoringEnabled && (
              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: primary }}>Appareil / source de comptage</div>

                <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                  <PillButton label="TÉLÉPHONE" active={externalDeviceMode === "phone_companion"} onClick={() => setExternalDeviceMode("phone_companion")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="CAMÉRA LOCALE" active={externalDeviceMode === "camera_assisted"} onClick={() => setExternalDeviceMode("camera_assisted")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="BRIDGE RÉSEAU" active={externalDeviceMode === "websocket_bridge"} onClick={() => setExternalDeviceMode("websocket_bridge")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="SCOLIA" active={externalDeviceMode === "scolia"} onClick={() => setExternalDeviceMode("scolia")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="GRANDARTS" active={externalDeviceMode === "grandarts"} onClick={() => setExternalDeviceMode("grandarts")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="BLUETOOTH" active={externalDeviceMode === "bluetooth"} onClick={() => setExternalDeviceMode("bluetooth")} primary={primary} primarySoft={primarySoft} compact />
                  <PillButton label="EVENTS DEBUG" active={externalDeviceMode === "local_events"} onClick={() => setExternalDeviceMode("local_events")} primary={primary} primarySoft={primarySoft} compact />
                </div>

                {externalDeviceMode === "phone_companion" && (
                  <div style={{ borderRadius: 14, padding: 10, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.045)", color: "#dfe2ff", fontSize: 12, lineHeight: 1.35 }}>
                    <b>Mode téléphone :</b> tu relies d'abord un téléphone par QR code. La caméra et la calibration se font sur ce téléphone, puis les impacts sont envoyés au moteur X01 par la session de comptage.
                    <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" onClick={() => go?.("camera_scoring_setup", { returnTab: "x01_config_v3" })} style={{ borderRadius: 12, padding: "8px 10px", border: `1px solid ${primary}55`, background: `${primary}22`, color: "#fff", fontWeight: 900, cursor: "pointer" }}>Relier / calibrer téléphone</button>
                    </div>
                    <div style={{ marginTop: 8, fontSize: 11, color: "#9fa4c4" }}>Important : ne lance la partie qu'après liaison + calibration sur le téléphone.</div>
                  </div>
                )}

                {externalDeviceMode === "camera_assisted" && (
                  <div style={{ borderRadius: 14, padding: 10, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.045)", color: "#dfe2ff", fontSize: 12, lineHeight: 1.35 }}>
                    <b>Mode caméra locale :</b> l'application demande l'accès caméra sur cet appareil pendant la partie. À utiliser uniquement si cet appareil filme lui-même la cible.
                    <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" onClick={() => go?.("camera_scoring_setup", { returnTab: "x01_config_v3" })} style={{ borderRadius: 12, padding: "8px 10px", border: `1px solid ${primary}55`, background: `${primary}22`, color: "#fff", fontWeight: 900, cursor: "pointer" }}>Configurer / calibrer</button>
                    </div>
                  </div>
                )}

                {(externalDeviceMode === "websocket_bridge" || externalDeviceMode === "scolia" || externalDeviceMode === "grandarts") && (
                  <div style={{ display: "grid", gap: 8 }}>
                    <label style={{ fontSize: 11, color: "#9fa4c4", fontWeight: 900 }}>URL WebSocket du bridge/appareil</label>
                    <input
                      value={externalBridgeUrl}
                      onChange={(e) => setExternalBridgeUrl(e.target.value)}
                      placeholder="ws://192.168.1.50:8765"
                      style={{ height: 40, borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.30)", color: "#fff", padding: "0 10px", fontWeight: 800 }}
                    />
                    <div style={{ fontSize: 11, color: "#8f94b5", lineHeight: 1.35 }}>
                      Compatible avec un bridge local Scolia / Grandarts / autre qui envoie du JSON : <b>{'{'}segment,multiplier{'}'}</b>, <b>{'{'}darts:[...]{'}'}</b> ou <b>{'{'}score:180{'}'}</b>.
                    </div>
                  </div>
                )}

                {externalDeviceMode === "bluetooth" && (
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ fontSize: 12, color: "#dfe2ff", lineHeight: 1.35 }}>
                      <b>Bluetooth :</b> utilisé pour les périphériques compatibles Web Bluetooth qui publient les tirs en notifications GATT texte/JSON. Le navigateur demandera l'appairage au lancement de la partie.
                    </div>
                    <input value={externalBluetoothServiceUuid} onChange={(e) => setExternalBluetoothServiceUuid(e.target.value)} placeholder="UUID service Bluetooth (optionnel)" style={{ height: 38, borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.30)", color: "#fff", padding: "0 10px", fontWeight: 800 }} />
                    <input value={externalBluetoothCharacteristicUuid} onChange={(e) => setExternalBluetoothCharacteristicUuid(e.target.value)} placeholder="UUID caractéristique notifications (optionnel)" style={{ height: 38, borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.30)", color: "#fff", padding: "0 10px", fontWeight: 800 }} />
                  </div>
                )}

                {externalDeviceMode === "local_events" && (
                  <div style={{ fontSize: 11, color: "#8f94b5", lineHeight: 1.35 }}>
                    Mode debug/intégration interne : l'application écoute uniquement les événements navigateur <b>dc:x01v3:dart</b> et <b>dc:x01v3:visit</b>.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ✅ MODAL FLOTTANT : tuto + pages + scroll interne + tests */}
          {externalInfoOpen && (
            <div
              onClick={() => setExternalInfoOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.55)",
                zIndex: 9999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 12,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: "min(560px, 100%)",
                  maxHeight: "78vh",
                  borderRadius: 18,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "linear-gradient(180deg, rgba(10,12,24,0.96), rgba(6,7,14,0.98))",
                  boxShadow: "0 18px 60px rgba(0,0,0,0.65)",
                  padding: 14,
                  color: "#f2f2ff",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10, flex: "0 0 auto" }}>
                  <div style={{ fontWeight: 900, color: primary, fontSize: 14 }}>
                    {t("x01v3.external.howTitle", "Connexion comptage externe")}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExternalInfoOpen(false)}
                    style={{
                      borderRadius: 10,
                      padding: "6px 10px",
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "rgba(255,255,255,0.06)",
                      color: "#fff",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {t("common.close", "Fermer")}
                  </button>
                </div>

                {/* Step tabs */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, flex: "0 0 auto" }}>
                  <button type="button" onClick={() => setExternalInfoStep(1)} style={pillStep(externalInfoStep === 1, primary)}>
                    1) Activer
                  </button>
                  <button type="button" onClick={() => setExternalInfoStep(2)} style={pillStep(externalInfoStep === 2, primary)}>
                    2) Bridge (clé)
                  </button>
                  <button type="button" onClick={() => setExternalInfoStep(3)} style={pillStep(externalInfoStep === 3, primary)}>
                    3) Tester
                  </button>
                </div>

                {/* Scrollable body */}
                <div
                  style={{
                    flex: "1 1 auto",
                    overflowY: "auto",
                    paddingRight: 6,
                    fontSize: 12,
                    color: "#d7d9f0",
                    lineHeight: 1.42,
                  }}
                  className="dc-scroll-thin"
                >
                  {/* STEP 1 */}
                  {externalInfoStep === 1 && (
                    <div>
                      <div style={{ fontWeight: 900, color: primary, marginBottom: 8 }}>Résumé (rapide)</div>
                      <div style={{ marginBottom: 10 }}>
                        <b>But :</b> recevoir automatiquement les tirs depuis un appareil externe (caméra / système Scolia-like / capteur).
                      </div>

                      <div style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", borderRadius: 14, padding: 10 }}>
                        <div style={{ fontWeight: 900, marginBottom: 6, color: primary }}>Étapes</div>
                        <div style={{ color: "#e7e9ff" }}>
                          <div>1) Dans X01 Config → <b>Comptage externe = ON</b></div>
                          <div>2) Tu lances la partie</div>
                          <div>3) Un <b>bridge</b> envoie les tirs vers l’app</div>
                          <div>4) Le score bouge tout seul (pas besoin du keypad)</div>
                        </div>
                      </div>

                      <div style={{ marginTop: 10, fontSize: 11, color: "#aeb2d3" }}>
                        👉 L’étape 2 est la plus importante : elle explique <b>où tourne le bridge</b> et <b>comment il envoie les tirs</b>.
                      </div>
                    </div>
                  )}

                  {/* STEP 2 */}
                  {externalInfoStep === 2 && (
                    <div>
                      <div style={{ fontWeight: 900, color: primary, marginBottom: 8 }}>Étape 2 — Le bridge (le connecteur)</div>

                      <div style={{ marginBottom: 10 }}>
                        <b>Le bridge</b> est un petit programme externe qui fait le lien entre :
                        <br />• ton <b>appareil de comptage</b> (caméra / board / système tiers)
                        <br />• et <b>Darts Counter</b> (ton navigateur / ton téléphone)
                      </div>

                      <div style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", borderRadius: 14, padding: 10, marginBottom: 10 }}>
                        <div style={{ fontWeight: 900, marginBottom: 6, color: primary }}>Où est-ce que ça tourne ?</div>
                        <div style={{ color: "#e7e9ff" }}>
                          • Sur un <b>PC / Mac / Raspberry Pi</b><br />
                          • Idéalement <b>sur le même réseau (Wi-Fi)</b> que l’appareil qui affiche Darts Counter<br />
                          • Le bridge reste <b>allumé pendant toute la partie</b>
                        </div>
                      </div>

                      <div style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", borderRadius: 14, padding: 10, marginBottom: 10 }}>
                        <div style={{ fontWeight: 900, marginBottom: 6, color: primary }}>Ce que fait le bridge (simple)</div>
                        <div style={{ color: "#e7e9ff" }}>
                          1) Il <b>récupère</b> les tirs (ex : “T20”, “D16”, “Bull”, “Miss”)<br />
                          2) Il <b>convertit</b> en format simple : <code>segment + multiplier</code><br />
                          3) Il <b>envoie</b> à Darts Counter pendant la partie
                        </div>
                      </div>

                      <div style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", borderRadius: 14, padding: 10 }}>
                        <div style={{ fontWeight: 900, marginBottom: 6, color: primary }}>Option A & B (les 2 en même temps)</div>
                        <div style={{ color: "#e7e9ff" }}>
                          <b>A) Même appareil (le plus simple)</b><br />
                          Tu ouvres Darts Counter sur le <b>PC</b> et le bridge tourne sur le <b>même PC</b>. Le bridge envoie directement au navigateur.
                          <div style={{ height: 8 }} />
                          <b>B) Appareil séparé (mobile/tablette)</b><br />
                          Tu joues sur téléphone/tablette, et le bridge tourne sur un PC/Raspberry. Le bridge doit <b>envoyer sur le réseau</b> vers l’appareil (URL locale / WebSocket local / relay page).
                        </div>
                      </div>

                      <div style={{ marginTop: 10, fontSize: 11, color: "#aeb2d3" }}>
                        <b>Important :</b> si ton appareil ne fournit aucun flux exploitable (API/SDK/WebSocket/MQTT/HTTP),
                        alors aucun bridge ne peut “deviner” les tirs.
                      </div>
                    </div>
                  )}

                  {/* STEP 3 */}
                  {externalInfoStep === 3 && (
                    <div>
                      <div style={{ fontWeight: 900, color: primary, marginBottom: 8 }}>Tests & format attendu</div>

                      <div style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", borderRadius: 14, padding: 10, marginBottom: 10 }}>
                        <div style={{ fontWeight: 900, marginBottom: 6, color: primary }}>Events supportés</div>

                        <div style={{ fontSize: 12, color: "#e7e9ff" }}>
                          • <b>dc:x01v3:dart</b> → <code>{`{ segment, multiplier }`}</code>
                          <div style={{ fontSize: 11, opacity: 0.85, marginTop: 4 }}>
                            segment: 0..20 ou 25 (bull). multiplier: 1/2/3 (2 = DBull si segment=25)
                          </div>

                          <div style={{ height: 8 }} />

                          • <b>dc:x01v3:visit</b> → <code>{`{ darts: [{segment,multiplier}, ...] }`}</code> (max 3)
                          <div style={{ fontSize: 11, opacity: 0.85, marginTop: 4 }}>
                            Envoie une volée complète d’un coup (1 à 3 fléchettes).
                          </div>
                        </div>

                        <pre
                          style={{
                            margin: "10px 0 0 0",
                            padding: 10,
                            borderRadius: 12,
                            background: "rgba(0,0,0,0.35)",
                            overflowX: "auto",
                            fontSize: 12,
                            lineHeight: 1.35,
                            border: "1px solid rgba(255,255,255,0.08)",
                            color: "#e7e9ff",
                          }}
                        >{`// 1 fléchette (T20)
window.dispatchEvent(new CustomEvent("dc:x01v3:dart", {
  detail: { segment: 20, multiplier: 3 }
}));

// 1 volée (180)
window.dispatchEvent(new CustomEvent("dc:x01v3:visit", {
  detail: { darts: [
    { segment: 20, multiplier: 3 },
    { segment: 20, multiplier: 3 },
    { segment: 20, multiplier: 3 }
  ] }
}));`}</pre>
                      </div>

                      <div style={{ fontWeight: 900, color: primary, marginBottom: 8 }}>Tests rapides</div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        <button type="button" onClick={() => dispatchExternalDart(20, 3)} style={extTestBtn(primary)}>
                          TEST T20
                        </button>
                        <button type="button" onClick={() => dispatchExternalDart(25, 1)} style={extTestBtn("#4fc3ff")}>
                          TEST BULL
                        </button>
                        <button type="button" onClick={() => dispatchExternalDart(25, 2)} style={extTestBtn("#ff4fa2")}>
                          TEST DBULL
                        </button>
                        <button type="button" onClick={() => dispatchExternalDart(0, 1)} style={extTestBtn("rgba(255,255,255,0.6)")}>
                          TEST MISS
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            dispatchExternalVisit([
                              { segment: 20, multiplier: 3 },
                              { segment: 20, multiplier: 3 },
                              { segment: 20, multiplier: 3 },
                            ])
                          }
                          style={extTestBtn("#6dff7c")}
                        >
                          TEST VISIT 180
                        </button>
                      </div>

                      <div style={{ marginTop: 10, fontSize: 11, color: "#aeb2d3" }}>
                        Lance une partie X01 avec <b>Comptage externe = ON</b> : si le score bouge avec les tests, ton listener est OK.
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer nav */}
                <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", gap: 8, flex: "0 0 auto" }}>
                  <button
                    type="button"
                    onClick={() => setExternalInfoStep((s) => (s === 1 ? 1 : ((s - 1) as any)))}
                    style={navBtn(false)}
                    disabled={externalInfoStep === 1}
                  >
                    ← Précédent
                  </button>

                  <button
                    type="button"
                    onClick={() => setExternalInfoStep((s) => (s === 3 ? 3 : ((s + 1) as any)))}
                    style={navBtn(true)}
                    disabled={externalInfoStep === 3}
                  >
                    Suivant →
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

          </>
        )}

        <div style={{ height: 96 }} />
      </div>

      {/* CTA collée au-dessus de la barre de nav.
          En mode guidé, elle n'apparaît qu'à l'étape récapitulative finale. */}
      {(configViewMode === "complete" || guidedStep >= guidedMaxStep) && (
        <div className="x01-config-start-dock" style={{ position: "fixed", left: 0, right: 0, bottom: 88, padding: "6px 12px 8px", pointerEvents: "none" }}>
          <div style={{ pointerEvents: "auto" }}>
            <button
              type="button"
              onClick={handleStart}
              disabled={!canStart}
              style={{
                width: "100%",
                height: 46,
                borderRadius: 999,
                border: "none",
                fontWeight: 800,
                fontSize: 14,
                letterSpacing: 1,
                textTransform: "uppercase",
                background: canStart ? `linear-gradient(90deg, ${primary}, #ffe9a3)` : "rgba(120,120,120,0.5)",
                color: canStart ? "#151515" : "#2b2b52",
                boxShadow: canStart ? "0 0 18px rgba(255, 207, 120, 0.65)" : "none",
                opacity: canStart ? 1 : 0.6,
                cursor: canStart ? "pointer" : "default",
              }}
            >
              {t("x01v3.start", "Lancer la partie")}
            </button>
          </div>
        </div>
      )}

      {/* RULES OVERLAY */}
      {rulesOpen && (
        <div
          onClick={() => setRulesOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.62)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: 14,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(520px, 100%)",
              maxHeight: "78vh",
              overflowY: "auto",
              borderRadius: 18,
              background: "rgba(12,14,26,0.98)",
              border: `1px solid ${primary}33`,
              boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
              padding: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
              <div style={{ fontWeight: 950, letterSpacing: 1, color: primary, textTransform: "uppercase" }}>Règles — X01</div>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                style={{
                  border: "none",
                  background: "rgba(255,255,255,0.08)",
                  color: "#fff",
                  borderRadius: 12,
                  padding: "6px 10px",
                  cursor: "pointer",
                  fontWeight: 900,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.82)", lineHeight: 1.35 }}>
              <div style={{ marginBottom: 10 }}>
                <b>Objectif</b> : atteindre exactement <b>0</b>. Si tu descends sous 0, c’est <b>Bust</b> et le score revient au début de la volée.
              </div>
              <div style={{ marginBottom: 10 }}>
                <b>IN</b> :
                <ul style={{ margin: "6px 0 0 18px" }}>
                  <li><b>Simple IN</b> : tu peux démarrer sur n’importe quel score.</li>
                  <li><b>Double IN</b> : tu dois commencer par un <b>double</b>.</li>
                  <li><b>Master IN</b> : tu dois commencer par <b>double ou triple</b>.</li>
                </ul>
              </div>
              <div style={{ marginBottom: 10 }}>
                <b>OUT</b> :
                <ul style={{ margin: "6px 0 0 18px" }}>
                  <li><b>Simple OUT</b> : tu peux finir sur n’importe quel score.</li>
                  <li><b>Double OUT</b> : tu dois finir sur un <b>double</b>.</li>
                  <li><b>Master OUT</b> : tu dois finir sur <b>double ou triple</b>.</li>
                </ul>
              </div>
              <div style={{ opacity: 0.8 }}>
                Les options <b>Sets</b>/<b>Manches</b> déterminent le format du match, et l’ordre de service peut être aléatoire ou alterné selon ton réglage.
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setRulesOpen(false);
                setRulesVideoOpen(true);
              }}
              style={{
                width: "100%",
                minHeight: 42,
                marginTop: 14,
                borderRadius: 999,
                border: `1px solid ${primary}66`,
                background: `linear-gradient(90deg, ${primary}22, rgba(255,255,255,.06))`,
                color: "#fff",
                fontWeight: 950,
                fontSize: 11.5,
                letterSpacing: .45,
                cursor: "pointer",
              }}
            >
              ▶ AWENA · VOIR LES RÈGLES EN VIDÉO · 35 S
            </button>
          </div>
        </div>
      )}

      <X01AwenaRulesVideo
        open={rulesVideoOpen}
        onDone={() => setRulesVideoOpen(false)}
      />

    </div>
  );
}

/* --------- Sous-section équipes avec grissage intelligent --------- */

export type TeamsSectionProps = {
  profiles: Profile[];
  selectableProfiles?: Profile[];
  selectedIds: string[];
  teamAssignments: Record<string, TeamId | null>;
  setPlayerTeam: (playerId: string, tid: TeamId) => void;
  togglePlayer?: (id: string) => void;
  playerDartSets?: Record<string, string | null>;
  handleChangePlayerDartSet?: (profileId: string, dartSetId: string | null) => void;
  autoDartSetPicker?: { profileId: string; seq: number } | null;
  setAutoDartSetPicker?: React.Dispatch<React.SetStateAction<{ profileId: string; seq: number } | null>>;
  allProfiles?: Profile[];
  sourceMode: TeamsSourceMode;
  setSourceMode: (mode: TeamsSourceMode) => void;
  storedTeams: TeamEntity[];
  selectedStoredTeamIds: string[];
  toggleStoredTeam: (teamId: string) => void;
  addStoredTeamSelection?: (teamId: string, playerIds: string[]) => void;
  removeStoredTeamSelection?: (instanceId: string) => void;
  botTeams?: any[];
  botTeamsPanelEnabled?: boolean;
  setBotTeamsPanelEnabled?: React.Dispatch<React.SetStateAction<boolean>>;
  selectedBotTeamIds?: string[];
  toggleBotTeam?: (teamId: string) => void;
  addBotTeamSelection?: (teamId: string, playerIds: string[]) => void;
  removeBotTeamSelection?: (instanceId: string) => void;
  savedTeamMemberSelections?: Record<string, string[]>;
  toggleSavedTeamMember?: (teamId: string, playerId: string) => void;
  teamSizeOverride?: number;
  teamCountOverride?: number;
  allowSaveGeneratedTeams?: boolean;
  compactContent?: boolean;
  primary: string;
  primarySoft: string;
};

export function BotTeamsSection({
  botTeams = [],
  selectedBotTeamIds = [],
  toggleBotTeam,
  addBotTeamSelection,
  removeBotTeamSelection,
  botTeamsPanelEnabled = false,
  setBotTeamsPanelEnabled,
  profiles = [],
  savedTeamMemberSelections = {},
  toggleSavedTeamMember,
  primary,
  primarySoft,
}: any) {
  const selected = new Set((selectedBotTeamIds || []).map(String));
  const profileById = React.useMemo(() => {
    const m = new Map<string, any>();
    for (const p of profiles || []) m.set(String(p?.id || ""), p);
    return m;
  }, [profiles]);
  const [botTeamPicker, setBotTeamPicker] = React.useState<any | null>(null);
  const [botTeamPickerPlayerIds, setBotTeamPickerPlayerIds] = React.useState<string[]>([]);
  const selectedBotInstances = React.useMemo(() => {
    return (selectedBotTeamIds || []).map((instanceId: any) => {
      const raw = String(instanceId || "");
      const baseId = raw.split("__slot_")[0];
      const team = (botTeams || []).find((t: any) => String(t?.id || "") === baseId);
      if (!team) return null;
      const chosen = Array.isArray(savedTeamMemberSelections?.[raw]) ? savedTeamMemberSelections[raw].map(String) : [];
      return { instanceId: raw, baseId, team, chosen };
    }).filter(Boolean) as any[];
  }, [selectedBotTeamIds, botTeams, savedTeamMemberSelections]);
  const usedBotPlayersByBase = React.useMemo(() => {
    const out: Record<string, Set<string>> = {};
    for (const item of selectedBotInstances) {
      const base = String(item.baseId || "");
      if (!out[base]) out[base] = new Set<string>();
      for (const id of item.chosen || []) out[base].add(String(id));
    }
    return out;
  }, [selectedBotInstances]);
  const openBotTeamPicker = (team: any) => {
    const baseId = String(team?.id || "");
    const ids = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
    const used = usedBotPlayersByBase[baseId] || new Set<string>();
    const available = ids.filter((id: string) => !used.has(id));
    if (available.length <= 0) return;
    setBotTeamPicker(team);
    setBotTeamPickerPlayerIds(available.slice(0, 1));
  };
  const validateBotTeamPicker = () => {
    const teamId = String(botTeamPicker?.id || "");
    const ids = (botTeamPickerPlayerIds || []).map(String).filter(Boolean);
    if (!teamId || ids.length <= 0) return;
    if (addBotTeamSelection) addBotTeamSelection(teamId, ids);
    else toggleBotTeam && toggleBotTeam(teamId);
    setBotTeamPicker(null);
    setBotTeamPickerPlayerIds([]);
  };

  return (
    <section
      style={{
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        overflow: "hidden",
        background: "rgba(10, 12, 24, 0.96)",
        borderRadius: 18,
        padding: 12,
        marginBottom: 16,
        boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
        border: `1px solid rgba(255,255,255,0.04)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <div>
          <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 800, color: primary, margin: 0 }}>
            Équipes BOTS IA
          </h3>
          <div style={{ marginTop: 5, color: "#8f94b2", fontSize: 11, lineHeight: 1.35 }}>
            Active ce bloc pour ajouter une équipe IA en mode manuel ou avec des équipes enregistrées.
          </div>
        </div>
        <button
          type="button"
          aria-pressed={!!botTeamsPanelEnabled}
          onClick={() => setBotTeamsPanelEnabled && setBotTeamsPanelEnabled((v: boolean) => !v)}
          style={{
            padding: "7px 11px",
            borderRadius: 999,
            border: `1px solid ${primary}88`,
            background: botTeamsPanelEnabled ? `${primary}18` : "rgba(255,255,255,0.04)",
            color: primary,
            fontWeight: 900,
            fontSize: 11,
            textTransform: "uppercase",
            cursor: "pointer",
            flex: "0 0 auto",
          }}
        >
          {botTeamsPanelEnabled ? "☑ ON" : "☐ OFF"}
        </button>
      </div>

      {botTeamsPanelEnabled && selectedBotInstances.length > 0 ? (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>Équipes BOTS validées</div>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
            {selectedBotInstances.map((item: any) => {
              const logo = item.team?.logoDataUrl || item.team?.logoUrl || item.team?.avatarUrl || undefined;
              const names = (item.chosen || []).map((id: string) => profileById.get(String(id))?.name).filter(Boolean).join(", ");
              return (
                <div key={item.instanceId} style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 8, borderRadius: 999, padding: "6px 8px", border: `1px solid ${primary}66`, background: `${primary}12`, color: "#fff", maxWidth: 260 }}>
                  <ProfileAvatar name={item.team?.name || "BOT IA"} dataUrl={logo} size={30} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.team?.name || "BOT IA"}</div>
                    <div style={{ fontSize: 10, color: "#9da3c0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{names || `${item.chosen?.length || 0} joueur`}</div>
                  </div>
                  <button type="button" onClick={() => removeBotTeamSelection && removeBotTeamSelection(item.instanceId)} style={{ border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.25)", color: "#ff7aa8", borderRadius: 999, width: 26, height: 26, cursor: "pointer", fontWeight: 950 }}>×</button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {botTeamsPanelEnabled ? (
        botTeams.length === 0 ? (
          <div style={{ color: "#8f94b2", fontSize: 12, lineHeight: 1.35 }}>Aucune équipe BOT IA disponible.</div>
        ) : (
          <div
            style={{
              display: "flex",
              gap: 12,
              overflowX: "auto",
              overflowY: "hidden",
              padding: "2px 4px 12px",
              margin: "0 -4px",
              scrollSnapType: "x mandatory",
              WebkitOverflowScrolling: "touch",
              overscrollBehaviorX: "contain",
            }}
          >
            {botTeams.map((team: any, index: number) => {
              const tid = String(team?.id || `bot-team-${index}`);
              const used = usedBotPlayersByBase[tid] || new Set<string>();
              const ids = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
              const remaining = ids.filter((id: string) => !used.has(id)).length;
              const active = remaining <= 0;
              const name = String(team?.name || "Équipe BOT IA");
              const logo = team?.logoDataUrl || team?.logoUrl || team?.avatarDataUrl || null;
              const level = Number(team?.botTeamLevel || parseFloat(String(team?.botLevel || "0")) || 0);
              const aiRating = Number(team?.botTeamRating || team?.cradosAiRating || 0);
              const chosen = Array.isArray(savedTeamMemberSelections?.[tid]) ? savedTeamMemberSelections[tid].map(String) : [];
              const members = ids.map((id: string) => profileById.get(id)).filter(Boolean);

              return (
                <button
                  key={tid}
                  type="button"
                  disabled={remaining <= 0}
                  onClick={() => openBotTeamPicker(team)}
                  style={{
                    textAlign: "center",
                    borderRadius: 20,
                    padding: "14px 12px 12px",
                    border: active ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.08)",
                    background: active
                      ? `linear-gradient(180deg, ${primarySoft}, rgba(8,10,20,0.94))`
                      : "rgba(8,10,20,0.90)",
                    color: "#f5f7ff",
                    cursor: "pointer",
                    boxShadow: active ? `0 0 22px ${primary}44` : "none",
                    flex: "0 0 min(68vw, 230px)",
                    minHeight: active ? 232 : 174,
                    scrollSnapAlign: "start",
                  }}
                >
                  <div style={{ display: "grid", justifyItems: "center", gap: 8, minWidth: 0 }}>
                    <div style={{ position: "relative", width: 86, height: 86, display: "grid", placeItems: "center", overflow: "visible" }}>
                      {level > 0 ? <ProfileStarRing botLevel={level} anchorSize={74} starSize={9} gapPx={-5} /> : null}
                      <ProfileAvatar name={name} dataUrl={logo || undefined} size={66} />
                    </div>
                    <div style={{ width: "100%", minWidth: 0 }}>
                      <div style={{ fontWeight: 950, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {name}
                      </div>
                      <div style={{ color: "#9da3c0", fontSize: 11, marginTop: 2 }}>
                        {members.length || ids.length} joueur{(members.length || ids.length) > 1 ? "s" : ""}{level ? ` • Niveau ${level}/5` : ""}{aiRating ? ` • IA ${aiRating}/100` : ""}
                      </div>
                      <span
                        style={{
                          display: "inline-block",
                          marginTop: 7,
                          padding: "2px 7px",
                          borderRadius: 999,
                          border: `1px solid ${primary}77`,
                          color: primary,
                          fontSize: 9,
                          fontWeight: 950,
                          verticalAlign: "middle",
                        }}
                      >
                        IA
                      </span>
                    </div>
                  </div>

                  <div style={{ marginTop: 8, color: remaining > 0 ? "#9da3c0" : "#656a82", fontSize: 11, fontWeight: 850 }}>
                    {remaining} BOT{remaining > 1 ? "S" : ""} disponible{remaining > 1 ? "s" : ""}
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : null}

      {botTeamPicker ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.72)", display: "grid", placeItems: "center", padding: 18 }} onClick={() => setBotTeamPicker(null)}>
          <div style={{ width: "min(560px, 96vw)", maxHeight: "82vh", overflow: "auto", borderRadius: 24, background: "rgba(8,10,20,0.98)", border: `1px solid ${primary}66`, boxShadow: `0 0 40px ${primary}33`, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <ProfileAvatar name={botTeamPicker?.name || "BOT IA"} dataUrl={botTeamPicker?.logoDataUrl || botTeamPicker?.logoUrl || undefined} size={46} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 0.8, fontSize: 13 }}>Choisir les BOTS</div>
                <div style={{ color: "#fff", fontWeight: 950, fontSize: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{botTeamPicker?.name || "Équipe BOT IA"}</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 8 }}>
              {(Array.isArray(botTeamPicker?.playerIds) ? botTeamPicker.playerIds : []).map((pid: any) => String(pid || "")).filter((pid: string) => !(usedBotPlayersByBase[String(botTeamPicker?.id || "")] || new Set<string>()).has(pid)).map((pid: string) => {
                const p = profileById.get(pid);
                if (!p) return null;
                const checked = botTeamPickerPlayerIds.includes(pid);
                return (
                  <button key={pid} type="button" onClick={() => setBotTeamPickerPlayerIds((prev) => checked ? prev.filter((id) => id !== pid) : [...prev, pid])} style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 16, padding: 8, border: checked ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.10)", background: checked ? `${primary}18` : "rgba(255,255,255,0.04)", color: "#fff", cursor: "pointer", fontWeight: 850, minWidth: 0 }}>
                    <ProfileAvatar profile={p} size={34} />
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <button type="button" onClick={() => setBotTeamPicker(null)} style={{ borderRadius: 999, padding: "9px 14px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.04)", color: "#fff", fontWeight: 900, cursor: "pointer" }}>Annuler</button>
              <button type="button" disabled={botTeamPickerPlayerIds.length <= 0} onClick={validateBotTeamPicker} style={{ borderRadius: 999, padding: "9px 16px", border: `1px solid ${primary}`, background: botTeamPickerPlayerIds.length > 0 ? `${primary}22` : "rgba(255,255,255,0.04)", color: botTeamPickerPlayerIds.length > 0 ? primary : "#777", fontWeight: 950, cursor: botTeamPickerPlayerIds.length > 0 ? "pointer" : "not-allowed" }}>Valider</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function TeamsSection({
  profiles,
  selectableProfiles,
  selectedIds,
  teamAssignments,
  setPlayerTeam,
  togglePlayer,
  playerDartSets,
  handleChangePlayerDartSet,
  autoDartSetPicker,
  setAutoDartSetPicker,
  allProfiles,
  sourceMode,
  setSourceMode,
  storedTeams,
  selectedStoredTeamIds,
  toggleStoredTeam,
  addStoredTeamSelection,
  removeStoredTeamSelection,
  botTeams = [],
  botTeamsPanelEnabled = false,
  setBotTeamsPanelEnabled,
  selectedBotTeamIds = [],
  toggleBotTeam,
  removeBotTeamSelection,
  savedTeamMemberSelections,
  toggleSavedTeamMember,
  teamSizeOverride,
  teamCountOverride,
  allowSaveGeneratedTeams = true,
  compactContent = false,
  primary,
  primarySoft,
}: TeamsSectionProps) {
  const { t } = useLang() as any;

  const cardBg = "rgba(10, 12, 24, 0.96)";
  const totalPlayers = selectedIds.length;
  const selectedStored = new Set(selectedStoredTeamIds.map(String));
  const selectedBot = new Set((selectedBotTeamIds || []).map(String));
  const teamByPlayer = React.useMemo(() => new Map((profiles || []).map((p: any) => [String(p.id), p])), [profiles]);
  const [savedTeamsPage, setSavedTeamsPage] = React.useState(0);
  const [savedMembersPage, setSavedMembersPage] = React.useState(0);
  const [teamPicker, setTeamPicker] = React.useState<any | null>(null);
  const [teamPickerInstanceId, setTeamPickerInstanceId] = React.useState<string | null>(null);
  const [teamPickerPlayerIds, setTeamPickerPlayerIds] = React.useState<string[]>([]);
  const [teamPickerStatsById, setTeamPickerStatsById] = React.useState<Record<string, any>>({});
  const [autoTeamsOpen, setAutoTeamsOpen] = React.useState(false);
  const [autoParticipantIds, setAutoParticipantIds] = React.useState<string[]>([]);
  const [autoGeneratedTeams, setAutoGeneratedTeams] = React.useState<any[]>([]);
  const [autoShuffleMode, setAutoShuffleMode] = React.useState("balanced");
  const [autoShuffleError, setAutoShuffleError] = React.useState("");
  const [autoSavedHint, setAutoSavedHint] = React.useState("");
  const [autoStatsById, setAutoStatsById] = React.useState<Record<string, any>>({});
  const [autoLogoPickerTeamId, setAutoLogoPickerTeamId] = React.useState<string | null>(null);
  const [autoLogoCategory, setAutoLogoCategory] = React.useState<TeamLogoCategory | "all">("popular");

  React.useEffect(() => {
    if (sourceMode === "auto") setAutoTeamsOpen(true);
  }, [sourceMode]);

  const allStoredTeams = React.useMemo(() => {
    // Liste affichée dans l'onglet "Équipes enregistrées" : uniquement les vraies
    // équipes sauvegardées. Les équipes de brassage auto restent temporaires et ne
    // doivent pas apparaître ici tant que l'utilisateur n'a pas cliqué sur
    // "Enregistrer ces équipes".
    const byId = new Map<string, any>();
    for (const team of storedTeams || []) {
      const id = String(team?.id || team?.baseTeamId || "");
      if (id) byId.set(id, team);
    }
    return Array.from(byId.values());
  }, [storedTeams]);

  const selectedStoredInstances = React.useMemo(() => {
    return (selectedStoredTeamIds || []).map((instanceId) => {
      const raw = String(instanceId || "");
      const baseId = raw.split("__slot_")[0];
      const team = (allStoredTeams || []).find((t: any) => String(t?.id || t?.baseTeamId || "") === baseId) || findRememberedGeneratedTeam(baseId);
      if (!team) return null;
      const chosen = Array.isArray(savedTeamMemberSelections?.[raw])
        ? savedTeamMemberSelections![raw].map(String)
        : [];
      return { instanceId: raw, baseId, team, chosen };
    }).filter(Boolean) as any[];
  }, [selectedStoredTeamIds, allStoredTeams, savedTeamMemberSelections]);

  const usedStoredPlayersByBase = React.useMemo(() => {
    const out: Record<string, Set<string>> = {};
    for (const item of selectedStoredInstances) {
      const base = String(item.baseId || "");
      if (!out[base]) out[base] = new Set<string>();
      for (const id of item.chosen || []) out[base].add(String(id));
    }
    return out;
  }, [selectedStoredInstances]);

  const autoCandidatePlayers = React.useMemo(() => {
    const source = Array.isArray(selectableProfiles) && selectableProfiles.length ? selectableProfiles : profiles;
    const seen = new Set<string>();
    return (source || []).filter((player: any) => {
      const id = playerIdOf(player);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [selectableProfiles, profiles]);

  const autoCandidateKey = React.useMemo(
    () => autoCandidatePlayers.map((player: any) => playerIdOf(player)).filter(Boolean).join("|"),
    [autoCandidatePlayers]
  );

  const autoSelectedIds = React.useMemo(() => {
    const valid = new Set(autoCandidatePlayers.map((player: any) => playerIdOf(player)).filter(Boolean));
    return (selectedIds || []).map(String).filter((id) => valid.has(id));
  }, [selectedIds, autoCandidateKey]);

  React.useEffect(() => {
    let cancelled = false;
    const players = autoCandidatePlayers || [];
    if (players.length <= 0) {
      setAutoStatsById({});
      return () => { cancelled = true; };
    }
    Promise.all(players.map(async (player: any) => {
      const id = playerIdOf(player);
      if (!id) return null;
      const stats = await x01LoadBestProfileStatsForStars(id, player);
      return [id, stats] as const;
    })).then((entries) => {
      if (cancelled) return;
      const next: Record<string, any> = {};
      for (const entry of entries) {
        if (!entry) continue;
        const [id, stats] = entry;
        if (stats) next[id] = stats;
      }
      setAutoStatsById(next);
    }).catch(() => { if (!cancelled) setAutoStatsById({}); });
    return () => { cancelled = true; };
  }, [autoCandidateKey]);

  const autoSelectedPlayers = React.useMemo(() => {
    const ids = new Set((autoSelectedIds || []).map(String));
    return autoCandidatePlayers
      .filter((player: any) => ids.has(playerIdOf(player)))
      .map((player: any) => {
        const id = playerIdOf(player);
        const stats = autoStatsById[id];
        const withStats = stats ? { ...player, x01Stats: stats, stats: { ...(player?.stats || {}), x01: stats } } : player;
        const level = x01AutoBalanceLevelForProfile(withStats, autoStatsById);
        return {
          ...withStats,
          autoBalanceLevel: level,
          balanceLevel: level,
          level,
          stars: level,
          profileStarring: level,
          x01ProfileStarring: level,
        };
      });
  }, [autoCandidatePlayers, autoSelectedIds, autoStatsById]);

  const configuredTeamSize = Number.isFinite(Number(teamSizeOverride)) && Number(teamSizeOverride) > 0
    ? Math.floor(Number(teamSizeOverride))
    : 0;
  const configuredTeamCount = Number.isFinite(Number(teamCountOverride)) && Number(teamCountOverride) > 0
    ? Math.floor(Number(teamCountOverride))
    : 0;
  const autoTeamSize = configuredTeamSize || 2;
  const autoTeamCount = configuredTeamCount || Math.floor(autoSelectedPlayers.length / autoTeamSize);
  const autoRequiredPlayers = autoTeamSize * (configuredTeamCount || 2);
  const canAutoShuffleTeams = autoCandidatePlayers.length >= autoRequiredPlayers;
  const autoSelectedSetKey = React.useMemo(
    () => [...(autoSelectedIds || [])].map(String).sort().join("|"),
    [autoSelectedIds]
  );

  React.useEffect(() => {
    // En brassage auto, l'aperçu doit toujours correspondre STRICTEMENT aux
    // profils actuellement sélectionnés. Si on retire/ajoute un joueur, on vide
    // l'ancien brassage pour éviter d'afficher des équipes avec d'autres avatars.
    if (sourceMode !== "auto") return;
    const selected = new Set((autoSelectedIds || []).map(String));

    let staleGeneratedTeams = false;
    if ((autoGeneratedTeams || []).length > 0) {
      const generatedIds = Array.from(new Set(
        (autoGeneratedTeams || [])
          .flatMap((team: any) => Array.isArray(team?.playerIds) ? team.playerIds : [])
          .map((id: any) => String(id || ""))
          .filter(Boolean)
      ));
      const samePlayers = generatedIds.length === selected.size && generatedIds.every((id) => selected.has(id));
      staleGeneratedTeams = !samePlayers;
      if (staleGeneratedTeams) {
        updateAutoGeneratedTeams([]);
        setAutoShuffleError("");
        setAutoSavedHint("");
      }
    }

    if (staleGeneratedTeams && removeStoredTeamSelection && (selectedStoredTeamIds || []).length > 0) {
      (selectedStoredTeamIds || []).forEach((raw: any) => {
        const baseId = String(raw || "").split("__slot_")[0];
        if (baseId.startsWith("tmp_shuffle_")) removeStoredTeamSelection(String(raw));
      });
    }
  }, [sourceMode, autoSelectedSetKey, autoGeneratedTeams, selectedStoredTeamIds]);

  function openDartSetPickerAfterTeamPlayerSelection(idRaw: any, meta?: any) {
    const pid = String(idRaw || "").trim();
    if (!pid || meta?.selected === false) return;
    const humanPool = Array.isArray(allProfiles) && allProfiles.length ? allProfiles : (profiles || []);
    const isHuman = humanPool.some((p: any) => String(p?.id || p?.profileId || p?.localProfileId || "") === pid && p?.isBot !== true);
    if (!isHuman) return;
    setAutoDartSetPicker?.({ profileId: pid, seq: Date.now() });
  }

  function updateAutoGeneratedTeams(next: any[]) {
    setAutoGeneratedTeams(next);
    rememberGeneratedTeams(next);
  }

  function onAutoTogglePlayer(idRaw: any) {
    const id = String(idRaw || "");
    if (!id || !togglePlayer) return;
    setAutoShuffleError("");
    setAutoSavedHint("");
    updateAutoGeneratedTeams([]);
    togglePlayer(id);
  }

  function selectAllAutoPlayers() {
    if (!togglePlayer) return;
    const current = new Set((selectedIds || []).map(String));
    setAutoShuffleError("");
    setAutoSavedHint("");
    updateAutoGeneratedTeams([]);
    for (const player of autoCandidatePlayers || []) {
      const id = playerIdOf(player);
      if (id && !current.has(id)) togglePlayer(id);
    }
  }

  function clearAutoPlayers() {
    if (!togglePlayer) return;
    const current = new Set((selectedIds || []).map(String));
    setAutoShuffleError("");
    setAutoSavedHint("");
    updateAutoGeneratedTeams([]);
    for (const player of autoCandidatePlayers || []) {
      const id = playerIdOf(player);
      if (id && current.has(id)) togglePlayer(id);
    }
  }

  function runAutoTeamShuffle(mode: any) {
    setAutoSavedHint("");
    setAutoShuffleMode(mode === "random" ? "random" : "balanced");
    if (configuredTeamCount > 0 && autoSelectedPlayers.length !== autoTeamSize * configuredTeamCount) {
      const required = autoTeamSize * configuredTeamCount;
      setAutoShuffleError(`Sélectionne exactement ${required} joueurs pour créer ${configuredTeamCount} équipes de ${autoTeamSize}.`);
      return;
    }
    if (autoSelectedPlayers.length < autoTeamSize * 2) {
      setAutoShuffleError(`Sélectionne au moins ${autoTeamSize * 2} joueurs pour créer des équipes aléatoires.`);
      return;
    }
    if (autoSelectedPlayers.length % autoTeamSize !== 0) {
      setAutoShuffleError("Nombre de joueurs incompatible : sélectionne un nombre pair de joueurs.");
      return;
    }
    const next = generateShuffledTeams({
      players: autoSelectedPlayers,
      teamSize: autoTeamSize,
      teamCount: autoTeamCount,
      mode: mode === "random" ? "random" : "balanced",
      sport: "darts",
      seed: `x01-${mode}-${Date.now()}-${autoSelectedPlayers.map(playerIdOf).join("-")}`,
      accent: primary,
    });
    updateAutoGeneratedTeams(next);
    setAutoShuffleError("");
  }

  function renameAutoGeneratedTeam(id: string, name: string) {
    updateAutoGeneratedTeams((autoGeneratedTeams || []).map((team: any) => team.id === id ? { ...team, name, originalName: name, updatedAt: Date.now() } : team));
  }

  function rerollAutoGeneratedLogo(id: string) {
    updateAutoGeneratedTeams((autoGeneratedTeams || []).map((team: any) => team.id === id ? rerollGeneratedTeamLogo(team) : team));
  }

  function setAutoGeneratedLogo(id: string, logo: TeamLogoTemplate) {
    if (!id || !logo) return;
    updateAutoGeneratedTeams((autoGeneratedTeams || []).map((team: any) => team.id === id ? {
      ...team,
      logoDataUrl: logo.src,
      logoUrl: logo.src,
      logoLibraryId: logo.id,
      logoLibraryFileName: logo.fileName,
      logoCategory: logo.category,
      updatedAt: Date.now(),
    } : team));
    setAutoLogoPickerTeamId(null);
  }

  function applyAutoGeneratedTeams() {
    if (!autoGeneratedTeams.length || !addStoredTeamSelection) return;
    rememberGeneratedTeams(autoGeneratedTeams);
    for (const id of selectedStoredTeamIds || []) removeStoredTeamSelection?.(String(id));
    for (const id of selectedBotTeamIds || []) removeBotTeamSelection?.(String(id));
    for (const team of autoGeneratedTeams) addStoredTeamSelection(String(team.id), Array.isArray(team.playerIds) ? team.playerIds : []);
  }

  function saveAutoGeneratedTeams() {
    if (!autoGeneratedTeams.length) return;
    const saved = saveGeneratedTeamsToTeamStore(autoGeneratedTeams, "darts");
    setAutoSavedHint(`${saved.length} équipe${saved.length > 1 ? "s" : ""} enregistrée${saved.length > 1 ? "s" : ""}.`);
  }

  const openStoredTeamPicker = (team: any) => {
    const baseId = String(team?.id || "");
    const ids = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
    const used = usedStoredPlayersByBase[baseId] || new Set<string>();
    const available = ids.filter((id: string) => !used.has(id) && teamByPlayer.has(id));
    if (available.length <= 0) return;
    setSavedMembersPage(0);
    setTeamPicker(team);
    setTeamPickerInstanceId(null);
    setTeamPickerPlayerIds(configuredTeamSize > 0 ? available.slice(0, configuredTeamSize) : available);
  };

  const editStoredTeamSelection = (item: any) => {
    const team = item?.team || null;
    const instanceId = String(item?.instanceId || "");
    if (!team || !instanceId) return;
    const chosen = Array.isArray(item?.chosen) ? item.chosen.map(String).filter(Boolean) : [];
    const fallback = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter((id: string) => !!id && teamByPlayer.has(id));
    setSavedMembersPage(0);
    setTeamPicker(team);
    setTeamPickerInstanceId(instanceId);
    const validChosen = chosen.filter((id: string) => teamByPlayer.has(id));
    setTeamPickerPlayerIds(validChosen.length ? validChosen : (configuredTeamSize > 0 ? fallback.slice(0, configuredTeamSize) : fallback));
  };

  React.useEffect(() => {
    let cancelled = false;
    const editableIds = new Set(
      teamPickerInstanceId && Array.isArray(savedTeamMemberSelections?.[teamPickerInstanceId])
        ? savedTeamMemberSelections[teamPickerInstanceId].map(String)
        : []
    );
    const ids = (Array.isArray(teamPicker?.playerIds) ? teamPicker.playerIds : [])
      .map((pid: any) => String(pid || ""))
      .filter((pid: string) => pid && (!(usedStoredPlayersByBase[String(teamPicker?.id || "")] || new Set<string>()).has(pid) || editableIds.has(pid)));
    if (!teamPicker || ids.length <= 0) {
      setTeamPickerStatsById({});
      return () => { cancelled = true; };
    }
    Promise.all(ids.map(async (pid: string) => {
      const profile = teamByPlayer.get(pid);
      const stats = await x01LoadBestProfileStatsForStars(pid, profile);
      return [pid, stats] as const;
    })).then((entries) => {
      if (cancelled) return;
      const next: Record<string, any> = {};
      for (const [pid, stats] of entries) if (stats) next[pid] = stats;
      setTeamPickerStatsById(next);
    }).catch(() => { if (!cancelled) setTeamPickerStatsById({}); });
    return () => { cancelled = true; };
  }, [teamPicker?.id, teamPicker?.playerIds, teamPickerInstanceId, savedTeamMemberSelections, usedStoredPlayersByBase, teamByPlayer]);

  const validateStoredTeamPicker = () => {
    const teamId = String(teamPicker?.id || "");
    const ids = (teamPickerPlayerIds || []).map(String).filter(Boolean);
    if (!teamId || ids.length <= 0 || (configuredTeamSize > 0 && ids.length !== configuredTeamSize)) return;
    if (teamPickerInstanceId) {
      removeStoredTeamSelection?.(teamPickerInstanceId);
      addStoredTeamSelection?.(teamId, ids);
    } else if (addStoredTeamSelection) addStoredTeamSelection(teamId, ids);
    else toggleStoredTeam(teamId);
    setTeamPicker(null);
    setTeamPickerInstanceId(null);
    setTeamPickerPlayerIds([]);
  };

  const counts: Record<TeamId, number> = { gold: 0, pink: 0, blue: 0, green: 0 };

  selectedIds.forEach((pid) => {
    const tId = teamAssignments[pid];
    if (tId) counts[tId]++;
  });

  const orderedTeams: TeamId[] = ["gold", "pink", "blue", "green"];

  const maxTeams = configuredTeamCount || (totalPlayers <= 4 ? 2 : totalPlayers <= 6 ? 3 : 4);
  const maxPerTeamBase = totalPlayers >= 8 ? 4 : totalPlayers >= 6 ? 3 : 2;
  const usedTeamsCount = orderedTeams.filter((tid) => counts[tid] > 0).length;
  const maxPerTeam = configuredTeamSize || (usedTeamsCount >= 3 ? 2 : maxPerTeamBase);
  const manualRequiredPlayers = configuredTeamCount > 0 && configuredTeamSize > 0
    ? configuredTeamCount * configuredTeamSize
    : 4;

  const autoLogoPickerTeam = React.useMemo(
    () => (autoGeneratedTeams || []).find((team: any) => String(team?.id || "") === String(autoLogoPickerTeamId || "")) || null,
    [autoGeneratedTeams, autoLogoPickerTeamId]
  );

  const filteredAutoLogos = React.useMemo(() => {
    const dartsLogos = TEAM_LOGO_LIBRARY.filter((logo) => teamLogoMatchesCategory(logo, "darts"));
    const sportPool = dartsLogos.length ? dartsLogos : TEAM_LOGO_LIBRARY;
    if (autoLogoCategory === "popular") {
      const popular = sportPool.filter((logo) => teamLogoMatchesCategory(logo, "popular"));
      return popular.length ? popular : sportPool;
    }
    return sportPool;
  }, [autoLogoCategory]);

  const x01AutoLogoCategories = React.useMemo(
    () => TEAM_LOGO_CATEGORIES.filter((cat) => cat.id === "popular" || cat.id === "darts"),
    []
  );

  const renderSavedTeamCard = (team: any, active: boolean, toggleTeam?: (teamId: string) => void) => {
    const ids = Array.isArray(team.playerIds) ? team.playerIds.map(String) : [];
    const members = ids.map((id: string) => teamByPlayer.get(id)).filter(Boolean);

    return (
      <button
        key={team.id}
        type="button"
        onClick={() => toggleTeam && toggleTeam(String(team.id))}
        style={{
          textAlign: "left",
          borderRadius: 16,
          padding: 10,
          border: active ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.08)",
          background: active ? primarySoft : "rgba(8,10,20,0.9)",
          color: "#f5f7ff",
          cursor: "pointer",
          boxShadow: active ? `0 0 18px ${primary}33` : "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              overflow: "hidden",
              border: `1px solid ${active ? primary : "rgba(255,255,255,0.12)"}`,
              display: "grid",
              placeItems: "center",
              background: "rgba(16,22,36,0.9)",
              flex: "0 0 auto",
            }}
          >
            {team.logoDataUrl ? (
              <img src={team.logoDataUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <span style={{ color: primary, fontWeight: 950 }}>{String(team.name || "EQ").slice(0, 2).toUpperCase()}</span>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 950, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {team.name || "Équipe"}
              {team.isBotTeam ? (
                <span style={{ marginLeft: 6, padding: "2px 5px", borderRadius: 999, border: `1px solid ${primary}77`, color: primary, fontSize: 9, fontWeight: 950, verticalAlign: "middle" }}>IA</span>
              ) : null}
            </div>
            <div style={{ color: "#9da3c0", fontSize: 11 }}>
              {members.length} joueur{members.length > 1 ? "s" : ""}
              {team.botLevel ? ` • Niveau ${team.botLevel}` : ""}
            </div>
          </div>
        </div>
        {members.length > 0 && active && (
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }} onClick={(e) => e.stopPropagation()}>
            {members.map((p: any) => {
              const tid = String(team.id || "");
              const allIds = ids;
              const chosen = Array.isArray((savedTeamMemberSelections || {})[tid]) ? (savedTeamMemberSelections || {})[tid] : allIds;
              const checked = chosen.map(String).includes(String(p.id));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleSavedTeamMember && toggleSavedTeamMember(tid, String(p.id))}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    borderRadius: 999,
                    padding: "4px 7px",
                    border: checked ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.10)",
                    background: checked ? `${primary}18` : "rgba(255,255,255,0.04)",
                    color: "#fff",
                    fontSize: 10,
                    fontWeight: 900,
                    cursor: "pointer",
                  }}
                >
                  <ProfileAvatar profile={p} size={20} />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </button>
    );
  };

  return (
    <section
      style={{
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        overflowX: "hidden",
        overflowY: "visible",
        background: cardBg,
        borderRadius: 18,
        padding: 12,
        marginBottom: 12,
        boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
        border: `1px solid rgba(255,255,255,0.04)`,
      }}
    >
      {!compactContent && <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: 1, fontWeight: 700, color: "#9fa4c0", marginBottom: 6 }}>
        {t("x01v3.teams.title", "Composition des équipes")}
      </h3>}

      {!compactContent && <p style={{ fontSize: 11, color: "#7c80a0", marginBottom: 10 }}>
        {sourceMode === "saved"
          ? "Choisis tes équipes enregistrées, puis coche les joueurs qui participent au match."
          : sourceMode === "auto"
          ? "Sélectionne les joueurs, puis génère des équipes aléatoires ou équilibrées avec logos et noms éditables."
          : t(
              "x01v3.teams.subtitle",
              "Assigne chaque joueur à une Team : Gold, Pink, Blue ou Green. Combos possibles : 2v2, 3v3, 4v4, 2v2v2 ou 2v2v2v2."
            )}
      </p>}

      {!compactContent && <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 8,
          marginBottom: 12,
        }}
      >
        <button type="button" onClick={() => setSourceMode("manual")} style={x01AutoModeTab(primary, sourceMode === "manual")}>Manuel</button>
        <button type="button" onClick={() => setSourceMode("saved")} style={x01AutoModeTab(primary, sourceMode === "saved")}>Équipes enregistrées</button>
        <button type="button" onClick={() => setSourceMode("auto")} style={x01AutoModeTab(primary, sourceMode === "auto")}>Brassage auto</button>
      </div>}

      {sourceMode === "auto" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {canAutoShuffleTeams ? (
            <section style={{ borderRadius: 22, padding: 12, border: `1px solid ${primary}77`, background: `linear-gradient(180deg, ${primarySoft}, rgba(6,9,20,.72))`, boxShadow: `0 0 28px ${primary}18` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <div>
                  <div style={{ color: primary, fontSize: 13, fontWeight: 1000, textTransform: "uppercase", letterSpacing: 1.1 }}>Composition automatique</div>
                  {!compactContent && <div style={{ color: "#dfe4ff", fontSize: 12, marginTop: 4, lineHeight: 1.35 }}>Sélectionne les joueurs avec le même sélecteur que le mode manuel, puis génère les équipes.</div>}
                </div>
                <span style={{ color: "#dfe6ff", fontWeight: 950, fontSize: 12, whiteSpace: "nowrap" }}>{autoSelectedIds.length} sélectionné{autoSelectedIds.length > 1 ? "s" : ""}</span>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
                <button type="button" onClick={selectAllAutoPlayers} style={x01AutoSmallPill(primary, true)}>Tous les joueurs</button>
                <button type="button" onClick={clearAutoPlayers} style={x01AutoSmallPill(primary, false)}>Vider</button>
              </div>

              {togglePlayer ? (
                <PlayerPagedSelector
                  usageMode="x01"
                  profiles={selectableProfiles || profiles}
                  selectedIds={selectedIds}
                  onToggle={onAutoTogglePlayer}
                  onAfterToggle={openDartSetPickerAfterTeamPlayerSelection}
                  accent={primary}
                  pageSize={9}
                  modalTitle="Choisir les joueurs à brasser"
                  onClose={() => setAutoDartSetPicker && setAutoDartSetPicker(null)}
                  renderAvatarOverlay={(p: any) => (
                    handleChangePlayerDartSet ? (
                      <PlayerDartBadge
                        profileId={p.id}
                        dartSetId={(playerDartSets || {})[p.id] ?? null}
                        onChange={(id) => handleChangePlayerDartSet(p.id, id)}
                        compact
                        allProfiles={allProfiles || profiles}
                        autoOpenToken={autoDartSetPicker?.profileId === String(p.id) ? autoDartSetPicker.seq : null}
                      />
                    ) : null
                  )}
                />
              ) : null}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 8, marginTop: 12, marginBottom: 12 }}>
                <button type="button" onClick={() => runAutoTeamShuffle("random")} style={x01AutoActionButton(primary, autoShuffleMode === "random")}>
                  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9 }}><X01AutoShuffleIcon type="random" /> Aléatoire</span>
                </button>
                <button type="button" onClick={() => runAutoTeamShuffle("balanced")} style={x01AutoActionButton(primary, autoShuffleMode === "balanced")}>
                  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9 }}><X01AutoShuffleIcon type="balanced" /> Équilibré</span>
                </button>
              </div>
              {autoShuffleError ? <div style={{ color: "#ff9db8", fontSize: 12, fontWeight: 850, marginBottom: 10 }}>{autoShuffleError}</div> : null}

              {autoGeneratedTeams.length ? (
                <div style={{ display: "grid", gap: 10 }}>
                  <div style={{ color: primary, fontSize: 12, fontWeight: 950, textTransform: "uppercase", letterSpacing: .9 }}>Aperçu des équipes générées</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 12, minWidth: 0, maxWidth: "100%" }}>
                    {autoGeneratedTeams.map((team: any) => {
                      const members = (team.playerIds || []).map((id: string) => teamByPlayer.get(String(id))).filter(Boolean);
                      return (
                        <article key={team.id} style={{ borderRadius: 24, padding: 14, border: `1px solid ${primary}66`, background: "linear-gradient(180deg, rgba(5,10,24,.94), rgba(3,6,16,.86))", display: "grid", gap: 12, boxShadow: `0 0 18px ${primary}18` }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                            <button
                              type="button"
                              title="Changer le logo"
                              aria-label="Changer le logo de l'équipe"
                              onClick={() => setAutoLogoPickerTeamId(team.id)}
                              style={{ border: "none", background: "transparent", padding: 0, margin: 0, cursor: "pointer", flex: "0 0 auto", borderRadius: 999 }}
                            >
                              <ProfileAvatar name={team.name} dataUrl={team.logoDataUrl || team.logoUrl || undefined} size={74} />
                            </button>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <input value={team.name} onChange={(e) => renameAutoGeneratedTeam(team.id, e.target.value)} style={{ width: "100%", borderRadius: 14, border: `1px solid ${primary}66`, background: "rgba(0,0,0,.34)", color: "#fff", padding: "10px 11px", fontWeight: 1000, fontSize: 16, outline: "none" }} />
                              <div style={{ color: "#aab0ca", fontSize: 12, marginTop: 6, fontWeight: 900 }}>Force : {Number(team.teamPower || 0).toFixed(1)}</div>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", minHeight: 44 }}>
                            {members.map((p: any) => <ProfileAvatar key={p.id} profile={p} size={42} />)}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
                    <button type="button" onClick={applyAutoGeneratedTeams} style={x01AutoActionButton(primary, true)}>Valider ces équipes</button>
                    {allowSaveGeneratedTeams ? (
                      <button type="button" onClick={saveAutoGeneratedTeams} style={x01AutoActionButton(primary, false)}>Enregistrer ces équipes</button>
                    ) : null}
                  </div>
                  {autoSavedHint ? <div style={{ color: primary, fontSize: 12, fontWeight: 900 }}>{autoSavedHint}</div> : null}
                </div>
              ) : null}
            </section>
          ) : (
            <div style={{ color: "#8f94b2", fontSize: 12, lineHeight: 1.35 }}>Il faut au moins 4 joueurs disponibles pour générer des équipes.</div>
          )}

          {selectedStoredInstances.length > 0 ? (
            <div>
              <div style={{ fontSize: 11, color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>Équipes validées</div>
              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {selectedStoredInstances.map((item: any) => {
                  const logo = item.team?.logoDataUrl || item.team?.logoUrl || item.team?.avatarUrl || undefined;
                  const members = (item.chosen || []).map((id: string) => teamByPlayer.get(String(id))).filter(Boolean);
                  return (
                    <div key={item.instanceId} style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 8, borderRadius: 999, padding: "6px 8px", border: `1px solid ${primary}66`, background: `${primary}12`, color: "#fff", maxWidth: 320 }}>
                      <ProfileAvatar name={item.team?.name || "Équipe"} dataUrl={logo} size={32} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.team?.name || "Équipe"}</div>
                        <div style={{ display: "flex", gap: 3, marginTop: 2 }}>{members.map((p: any) => <ProfileAvatar key={p.id} profile={p} size={18} />)}</div>
                      </div>
                      <button type="button" onClick={() => removeStoredTeamSelection && removeStoredTeamSelection(item.instanceId)} style={{ border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.25)", color: "#ff7aa8", borderRadius: 999, width: 26, height: 26, cursor: "pointer", fontWeight: 950 }}>×</button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : sourceMode === "saved" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {selectedStoredInstances.length > 0 ? (
            <div>
              <div style={{ fontSize: 11, color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>
                Équipes validées
              </div>
              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {selectedStoredInstances.map((item: any) => {
                  const logo = item.team?.logoDataUrl || item.team?.logoUrl || item.team?.avatarUrl || undefined;
                  const names = (item.chosen || []).map((id: string) => teamByPlayer.get(String(id))?.name).filter(Boolean).join(", ");
                  return (
                    <div key={item.instanceId} style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 8, borderRadius: 999, padding: "6px 8px", border: `1px solid ${primary}66`, background: `${primary}12`, color: "#fff", maxWidth: 320 }}>
                      <button type="button" onClick={() => editStoredTeamSelection(item)} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, border: "none", background: "transparent", color: "inherit", padding: 0, margin: 0, textAlign: "left", cursor: "pointer" }}>
                        <ProfileAvatar name={item.team?.name || "Équipe"} dataUrl={logo} size={30} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.team?.name || "Équipe"}</div>
                          <div style={{ fontSize: 10, color: "#9da3c0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{names || `${item.chosen?.length || 0} joueur`}</div>
                        </div>
                        <span style={{ color: primary, fontSize: 10, fontWeight: 950, whiteSpace: "nowrap" }}>Modifier</span>
                      </button>
                      <button type="button" onClick={() => removeStoredTeamSelection && removeStoredTeamSelection(item.instanceId)} style={{ border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.25)", color: "#ff7aa8", borderRadius: 999, width: 26, height: 26, cursor: "pointer", fontWeight: 950, flex: "0 0 auto" }}>×</button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div>
            <div style={{ fontSize: 11, color: "#9da3c0", fontWeight: 900, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>
              Équipes enregistrées
            </div>
            {allStoredTeams.length === 0 ? (
              <div style={{ color: "#8f94b2", fontSize: 12, lineHeight: 1.35, marginBottom: 4 }}>
                Aucune équipe fléchettes enregistrée. Crée-les dans Profils → Teams Fléchettes.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, padding: "2px 0 8px", minWidth: 0 }}>
                {allStoredTeams.slice(savedTeamsPage * 9, savedTeamsPage * 9 + 9).map((team: any) => {
                  const baseId = String(team?.id || "");
                  const ids = (Array.isArray(team?.playerIds) ? team.playerIds : []).map((x: any) => String(x || "")).filter(Boolean);
                  const used = usedStoredPlayersByBase[baseId] || new Set<string>();
                  const remaining = ids.filter((id: string) => !used.has(id) && teamByPlayer.has(id)).length;
                  const logo = team?.logoDataUrl || team?.logoUrl || team?.avatarDataUrl || undefined;
                  return (
                    <button key={baseId} type="button" disabled={remaining <= 0} title={remaining <= 0 ? "Aucun membre de cette équipe disponible parmi les profils locaux" : "Choisir les membres de cette équipe"} onClick={() => openStoredTeamPicker(team)} style={{ textAlign: "center", borderRadius: 20, padding: "14px 12px 12px", border: remaining > 0 ? `1px solid ${primary}66` : "1px solid rgba(255,255,255,0.06)", background: remaining > 0 ? "rgba(8,10,20,0.90)" : "rgba(255,255,255,0.025)", color: remaining > 0 ? "#f5f7ff" : "#656a82", cursor: remaining > 0 ? "pointer" : "not-allowed", width: "100%", minWidth: 0, minHeight: 118 }}>
                      <div style={{ display: "grid", justifyItems: "center", gap: 5, minWidth: 0 }}>
                        <ProfileAvatar name={team?.name || "Équipe"} dataUrl={logo} size={48} />
                        <div style={{ width: "100%", minWidth: 0 }}>
                          <div style={{ fontWeight: 950, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{team?.name || "Équipe"}</div>
                          <div style={{ color: "#9da3c0", fontSize: 11, marginTop: 2 }}>{ids.length} membre{ids.length > 1 ? "s" : ""} · {remaining} disponible{remaining > 1 ? "s" : ""}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {allStoredTeams.length > 9 && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 8 }}>
                <button type="button" disabled={savedTeamsPage === 0} onClick={() => setSavedTeamsPage((p) => Math.max(0, p - 1))} style={x01AutoSmallPill(primary, false)} aria-label="Page précédente">←</button>
                <span style={{ color: primary, fontWeight: 900, fontSize: 12 }}>PAGE {savedTeamsPage + 1}/{Math.ceil(allStoredTeams.length / 9)}</span>
                <button type="button" disabled={(savedTeamsPage + 1) * 9 >= allStoredTeams.length} onClick={() => setSavedTeamsPage((p) => p + 1)} style={x01AutoSmallPill(primary, false)} aria-label="Page suivante">→</button>
              </div>
            )}
          </div>

          {teamPicker ? (
            <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.72)", display: "grid", placeItems: "center", padding: 12 }} onClick={() => { setTeamPicker(null); setTeamPickerInstanceId(null); setTeamPickerPlayerIds([]); }}>
              <div style={{ width: "min(680px, 96vw)", maxHeight: "90vh", overflow: "hidden", borderRadius: 24, background: "linear-gradient(180deg, rgba(7,18,35,.98), rgba(3,6,16,.98))", border: `1px solid ${primary}88`, boxShadow: `0 22px 70px rgba(0,0,0,.78), 0 0 28px ${primary}44`, display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
                <div style={{ padding: "12px 14px 10px", borderBottom: `1px solid ${primary}44`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <ProfileAvatar name={teamPicker?.name || "Équipe"} dataUrl={teamPicker?.logoDataUrl || teamPicker?.logoUrl || teamPicker?.avatarDataUrl || undefined} size={46} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 1.1, fontSize: 13 }}>Choisir les joueurs</div>
                      <div style={{ color: "#fff", fontWeight: 950, fontSize: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{teamPicker?.name || "Équipe"}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => { setTeamPicker(null); setTeamPickerInstanceId(null); setTeamPickerPlayerIds([]); }} style={{ width: 40, height: 40, borderRadius: 14, border: `1px solid ${primary}77`, background: "rgba(255,255,255,.04)", color: "#fff", fontWeight: 950, cursor: "pointer", fontSize: 18 }}>×</button>
                </div>
                <div className="dc-scroll-thin" style={{ padding: 14, overflowY: "auto" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(118px, 1fr))", gap: 10 }}>
                    {(Array.isArray(teamPicker?.playerIds) ? teamPicker.playerIds : [])
                      .map((pid: any) => String(pid || ""))
                      .filter((pid: string) => {
                        const editableIds = new Set(teamPickerInstanceId && Array.isArray(savedTeamMemberSelections?.[teamPickerInstanceId]) ? savedTeamMemberSelections[teamPickerInstanceId].map(String) : []);
                        return !(usedStoredPlayersByBase[String(teamPicker?.id || "")] || new Set<string>()).has(pid) || editableIds.has(pid);
                      })
                      .slice(savedMembersPage * 9, savedMembersPage * 9 + 9)
                      .map((pid: string) => {
                        const p = teamByPlayer.get(pid);
                        if (!p) return null;
                        const checked = teamPickerPlayerIds.includes(pid);
                        const starData = x01ProfileStarRenderData(p, teamPickerStatsById);
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => {
                              setTeamPickerPlayerIds((prev) => {
                                const wasChecked = prev.includes(pid);
                                if (!wasChecked && configuredTeamSize > 0 && prev.length >= configuredTeamSize) return prev;
                                const next = wasChecked ? prev.filter((id) => id !== pid) : [...prev, pid];
                                if (!wasChecked) {
                                  const preferred = x01MostUsedDartSetIdForProfile(pid, allProfiles || profiles);
                                  if (handleChangePlayerDartSet && preferred && !((playerDartSets || {})[pid])) handleChangePlayerDartSet(pid, preferred);
                                }
                                return next;
                              });
                            }}
                            style={{
                              minWidth: 0,
                              borderRadius: 18,
                              padding: "10px 6px",
                              background: checked ? `${primary}22` : "rgba(255,255,255,.035)",
                              border: checked ? `1px solid ${primary}` : `1px solid ${primary}33`,
                              boxShadow: checked ? `0 0 22px ${primary}66` : "inset 0 0 16px rgba(255,255,255,.03)",
                              cursor: "pointer",
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 7,
                              color: "#fff",
                            }}
                          >
                            <div style={{ position: "relative", width: 98, height: 98, display: "grid", placeItems: "center", overflowX: "hidden",
        overflowY: "visible", marginTop: 4 }}>
                              {starData ? (
                                <ProfileStarRing
                                  profile={p}
                                  {...(starData.avg3d ? { avg3d: starData.avg3d } : { botLevel: starData.level })}
                                  anchorSize={88}
                                  starSize={12}
                                  gapPx={-2}
                                />
                              ) : null}
                              <div style={{ width: 82, height: 82, borderRadius: "50%", overflow: "hidden", border: `2px solid ${checked ? primary : `${primary}88`}`, boxShadow: `0 0 16px ${primary}55`, background: "rgba(0,0,0,.55)", display: "grid", placeItems: "center" }}>
                                <div style={{ width: 76, height: 76, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center" }}>
                                  <ProfileAvatar profile={p} size={76} noFrame showStars={false} />
                                </div>
                              </div>
                              {checked && handleChangePlayerDartSet ? (
                                <PlayerDartBadge
                                  profileId={pid}
                                  dartSetId={(playerDartSets || {})[pid] ?? null}
                                  onChange={(id) => handleChangePlayerDartSet(pid, id)}
                                  compact
                                  allProfiles={allProfiles || profiles}
                                />
                              ) : null}
                              <X01CountryFlagBadge profile={p} accent={primary} size={30} style={{ right: 8, bottom: 8 }} />
                            </div>
                            <div style={{ color: checked ? "#fff" : "#cbd1e8", fontSize: 12, fontWeight: 950, textAlign: "center", maxWidth: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name || p.displayName || "Joueur"}</div>
                          </button>
                        );
                      })}
                  </div>
                  {(teamPicker?.playerIds || []).length > 9 && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 10, color: primary, fontWeight: 900, fontSize: 12 }}>
                    <button type="button" disabled={savedMembersPage === 0} onClick={() => setSavedMembersPage((p) => Math.max(0,p-1))} style={x01AutoSmallPill(primary,false)}>←</button>
                    PAGE {savedMembersPage+1}/{Math.ceil(teamPicker.playerIds.length/9)}
                    <button type="button" disabled={(savedMembersPage+1)*9>=teamPicker.playerIds.length} onClick={() => setSavedMembersPage((p) => p+1)} style={x01AutoSmallPill(primary,false)}>→</button>
                  </div>}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
                    <button type="button" onClick={() => { setTeamPicker(null); setTeamPickerInstanceId(null); setTeamPickerPlayerIds([]); }} style={{ borderRadius: 999, padding: "10px 15px", border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.04)", color: "#fff", fontWeight: 900, cursor: "pointer" }}>Annuler</button>
                    <button type="button" disabled={teamPickerPlayerIds.length <= 0 || (configuredTeamSize > 0 && teamPickerPlayerIds.length !== configuredTeamSize)} onClick={validateStoredTeamPicker} style={{ borderRadius: 999, padding: "10px 18px", border: `1px solid ${primary}`, background: teamPickerPlayerIds.length > 0 && (!configuredTeamSize || teamPickerPlayerIds.length === configuredTeamSize) ? `${primary}22` : "rgba(255,255,255,.04)", color: teamPickerPlayerIds.length > 0 && (!configuredTeamSize || teamPickerPlayerIds.length === configuredTeamSize) ? primary : "#777", fontWeight: 950, cursor: teamPickerPlayerIds.length > 0 && (!configuredTeamSize || teamPickerPlayerIds.length === configuredTeamSize) ? "pointer" : "not-allowed" }}>Valider</button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {!compactContent && <div style={{ color: "#c8cbe4", fontSize: 12, lineHeight: 1.35 }}>
            Choisir au minimum {manualRequiredPlayers} joueurs, puis assigne-les manuellement à Gold, Pink, Blue ou Green.
          </div>}
          {togglePlayer ? (
            <PlayerPagedSelector
                  usageMode="x01"
              profiles={selectableProfiles || profiles}
              selectedIds={selectedIds}
              onToggle={togglePlayer}
              onAfterToggle={openDartSetPickerAfterTeamPlayerSelection}
              accent={primary}
              pageSize={9}
              modalTitle="Choisir les joueurs des équipes"
              onClose={() => setAutoDartSetPicker && setAutoDartSetPicker(null)}
              renderAvatarOverlay={(p: any) => (
                handleChangePlayerDartSet ? (
                  <PlayerDartBadge
                    profileId={p.id}
                    dartSetId={(playerDartSets || {})[p.id] ?? null}
                    onChange={(id) => handleChangePlayerDartSet(p.id, id)}
                    compact
                    allProfiles={allProfiles || profiles}
                    autoOpenToken={autoDartSetPicker?.profileId === String(p.id) ? autoDartSetPicker.seq : null}
                  />
                ) : null
              )}
            />
          ) : null}
          {selectedIds.length < manualRequiredPlayers && !compactContent && (
            <div style={{ color: "#8f94b2", fontSize: 12, marginBottom: 4 }}>
              Sélectionne au moins {manualRequiredPlayers} joueurs pour composer des équipes manuelles.
            </div>
          )}
          {selectedIds.map((pid) => {
            const p = profiles.find((pr) => pr.id === pid);
            if (!p) return null;
            const team = teamAssignments[pid] ?? null;

            return (
              <div key={pid} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <ProfileAvatar profile={p} size={28} />
                  <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden", maxWidth: 120 }}>
                    {p.name}
                  </span>
                </div>

                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {orderedTeams.map((tid, idx) => {
                    const allowedTeamSlot = idx < maxTeams;
                    const full = counts[tid] >= maxPerTeam && team !== tid;
                    const disabled = !allowedTeamSlot || full || selectedIds.length < manualRequiredPlayers;

                    return (
                      <TeamPillButton
                        key={tid}
                        label={TEAM_LABELS[tid].replace("Team ", "")}
                        color={TEAM_COLORS[tid]}
                        active={team === tid}
                        disabled={disabled}
                        onClick={() => {
                          if (disabled) return;
                          setPlayerTeam(pid, tid);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {autoLogoPickerTeam ? (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.74)", display: "grid", placeItems: "center", padding: 12 }}
          onClick={() => setAutoLogoPickerTeamId(null)}
        >
          <div
            style={{ width: "min(760px, 96vw)", maxHeight: "90vh", overflow: "hidden", borderRadius: 24, background: "linear-gradient(180deg, rgba(7,18,35,.98), rgba(3,6,16,.98))", border: `1px solid ${primary}88`, boxShadow: `0 22px 70px rgba(0,0,0,.78), 0 0 28px ${primary}44`, display: "flex", flexDirection: "column" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "12px 14px 10px", borderBottom: `1px solid ${primary}44`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <ProfileAvatar name={autoLogoPickerTeam?.name || "Équipe"} dataUrl={autoLogoPickerTeam?.logoDataUrl || autoLogoPickerTeam?.logoUrl || undefined} size={50} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: primary, fontWeight: 950, textTransform: "uppercase", letterSpacing: 1.1, fontSize: 13 }}>Sélecteur de logos</div>
                  <div style={{ color: "#fff", fontWeight: 950, fontSize: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{autoLogoPickerTeam?.name || "Équipe"}</div>
                </div>
              </div>
              <button type="button" onClick={() => setAutoLogoPickerTeamId(null)} style={{ width: 40, height: 40, borderRadius: 14, border: `1px solid ${primary}77`, background: "rgba(255,255,255,.04)", color: "#fff", fontWeight: 950, cursor: "pointer", fontSize: 18 }}>×</button>
            </div>

            <div style={{ padding: "12px 14px 8px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="dc-scroll-thin" style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {x01AutoLogoCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAutoLogoCategory(cat.id)}
                    style={x01AutoSmallPill(primary, autoLogoCategory === cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="dc-scroll-thin" style={{ padding: 14, overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))", gap: 10 }}>
                {filteredAutoLogos.map((logo) => {
                  const active = autoLogoPickerTeam?.logoLibraryId === logo.id || autoLogoPickerTeam?.logoDataUrl === logo.src || autoLogoPickerTeam?.logoUrl === logo.src;
                  return (
                    <button
                      key={logo.id}
                      type="button"
                      onClick={() => setAutoGeneratedLogo(autoLogoPickerTeam.id, logo)}
                      style={{ borderRadius: 18, padding: 8, border: active ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.08)", background: active ? `${primary}18` : "rgba(255,255,255,0.035)", cursor: "pointer", color: "#fff", display: "grid", justifyItems: "center", gap: 6, minWidth: 0 }}
                    >
                      <img src={logo.src} alt={logo.label} style={{ width: 68, height: 68, objectFit: "contain", borderRadius: 14, filter: active ? `drop-shadow(0 0 12px ${primary}88)` : "drop-shadow(0 6px 10px rgba(0,0,0,.45))" }} />
                      <span style={{ width: "100%", fontSize: 10, fontWeight: 850, color: active ? primary : "#b8bed8", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{logo.label}</span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
                <button type="button" onClick={() => { rerollAutoGeneratedLogo(autoLogoPickerTeam.id); setAutoLogoPickerTeamId(null); }} style={x01AutoActionButton(primary, false)}>Logo aléatoire</button>
                <button type="button" onClick={() => setAutoLogoPickerTeamId(null)} style={x01AutoActionButton(primary, true)}>Fermer</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ------------------ Helpers UI ------------------ */

function pillStep(active: boolean, primary: string): React.CSSProperties {
  return {
    borderRadius: 999,
    padding: "6px 10px",
    border: active ? `1px solid ${primary}` : "1px solid rgba(255,255,255,0.10)",
    background: active
      ? "radial-gradient(circle at 20% 0%, rgba(245,195,91,.22), rgba(8,8,20,.96))"
      : "rgba(255,255,255,0.06)",
    color: "#fff",
    fontWeight: 900,
    fontSize: 11,
    cursor: "pointer",
    whiteSpace: "nowrap",
  };
}

function navBtn(primaryStyle: boolean): React.CSSProperties {
  return {
    borderRadius: 12,
    padding: "8px 10px",
    border: "1px solid rgba(255,255,255,0.12)",
    background: primaryStyle ? "rgba(245,195,91,0.14)" : "rgba(255,255,255,0.06)",
    color: "#fff",
    fontWeight: 900,
    cursor: "pointer",
    minWidth: 120,
  };
}

function extTestBtn(accent: string): React.CSSProperties {
  return {
    borderRadius: 999,
    padding: "7px 10px",
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(255,255,255,0.06)",
    color: "#fff",
    fontWeight: 900,
    fontSize: 12,
    letterSpacing: 0.4,
    cursor: "pointer",
    boxShadow: `0 0 14px ${accent}33, 0 0 22px rgba(0,0,0,0.55)`,
    whiteSpace: "nowrap",
  };
}

/* --------- Helpers niveau BOT (1 à 5 étoiles) --------- */

function resolveBotLevel(botLevelRaw?: string | null): { level: number } {
  return { level: parseX01BotLevelValue(botLevelRaw, 1) };
}

/* Médaillon BOT – doré pour les PRO IA, bleu pour les bots classiques */
function BotMedallion({
  bot,
  level,
  active,
}: {
  bot: BotLite;
  level: number; // 1..5
  active: boolean;
}) {
  const isPro = String(bot.id || "").startsWith("bot_pro_");
  const COLOR = isPro ? "#f7c85c" : "#00b4ff";
  const COLOR_GLOW = isPro ? "rgba(247,200,92,0.9)" : "rgba(0,172,255,0.65)";

  const SCALE = 0.6;
  const AVATAR = 96 * SCALE;
  const MEDALLION = 104 * SCALE;
  const STAR = 18 * SCALE;
  const WRAP = MEDALLION + STAR;

  const lvl = Math.max(1, Math.min(5, Number(level) || 1));
  const fakeAvg3d = x01BotLevelToStarAvg3d(lvl, 1);

  return (
    <div style={{ position: "relative", width: WRAP, height: WRAP, flex: "0 0 auto", overflow: "visible" }}>
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 3,
          filter: `drop-shadow(0 0 6px ${COLOR_GLOW})`,
        }}
      >
        <ProfileStarRing
          anchorSize={MEDALLION}
          gapPx={-2 * SCALE}
          starSize={STAR}
          stepDeg={10}
          avg3d={fakeAvg3d}
          color={COLOR}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: (WRAP - MEDALLION) / 2,
          left: (WRAP - MEDALLION) / 2,
          width: MEDALLION,
          height: MEDALLION,
          borderRadius: "50%",
          padding: 6 * SCALE,
          background: active
            ? isPro
              ? "linear-gradient(135deg, #fff3c2, #f7c85c)"
              : "linear-gradient(135deg, #7df3ff, #00b4ff)"
            : isPro
            ? "linear-gradient(135deg, #2a2a1f, #1a1a12)"
            : "linear-gradient(135deg, #2c3640, #141b26)",
          boxShadow: active
            ? `0 0 24px ${COLOR_GLOW}, inset 0 0 10px rgba(0,0,0,.7)`
            : `0 0 14px rgba(0,0,0,0.7)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: active ? "scale(1.05)" : "scale(1)",
          transition: "transform .15s ease, box-shadow .15s ease",
          border: active ? `2px solid ${COLOR}` : `2px solid ${isPro ? "rgba(247,200,92,0.5)" : "rgba(144,228,255,0.9)"}`,
        }}
      >
        <ProfileAvatar
          size={AVATAR}
          dataUrl={bot.avatarDataUrl ?? undefined}
          label={bot.name?.[0]?.toUpperCase() || "B"}
          showStars={false}
        />
      </div>
    </div>
  );
}

/* ------------------ Pills réutilisables ------------------ */

type PillProps = {
  label: string;
  active: boolean;
  onClick: () => void;
  primary: string;
  primarySoft: string;
  compact?: boolean;
  disabled?: boolean;
};

export function PillButton({ label, active, onClick, primary, primarySoft, compact, disabled }: PillProps) {
  const isDisabled = !!disabled;

  const bg = isDisabled ? "rgba(40,42,60,0.7)" : active ? primarySoft : "rgba(9,11,20,0.9)";

  const border = isDisabled
    ? "1px solid rgba(255,255,255,0.04)"
    : active
    ? `1px solid ${primary}`
    : "1px solid rgba(255,255,255,0.07)";

  const color = isDisabled ? "#777b92" : active ? "#fdf9ee" : "#d0d3ea";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      style={{
        borderRadius: 999,
        padding: compact ? "4px 9px" : "6px 12px",
        border,
        background: bg,
        color,
        fontSize: 12,
        fontWeight: active && !isDisabled ? 700 : 600,
        boxShadow: active && !isDisabled ? "0 0 12px rgba(0,0,0,0.7)" : "none",
        whiteSpace: "nowrap",
        opacity: isDisabled ? 0.7 : 1,
        cursor: isDisabled ? "default" : "pointer",
      }}
    >
      {label}
    </button>
  );
}

type TeamPillProps = {
  label: string;
  color: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
};

function TeamPillButton({ label, color, active, disabled, onClick }: TeamPillProps) {
  const baseBg = active ? color : "rgba(9,11,20,0.9)";
  const baseColor = active ? "#151515" : "#e5e7f8";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        borderRadius: 999,
        padding: "3px 8px",
        border: disabled
          ? "1px solid rgba(255,255,255,0.06)"
          : active
          ? `1px solid ${color}`
          : "1px solid rgba(255,255,255,0.12)",
        background: disabled ? "rgba(40,42,60,0.6)" : baseBg,
        color: disabled ? "#777b92" : baseColor,
        fontSize: 11,
        fontWeight: 800,
        boxShadow: active && !disabled ? `0 0 10px ${color}55` : "none",
        whiteSpace: "nowrap",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {label}
    </button>
  );
}


function X01AutoShuffleIcon({ type, size = 22 }: { type: "random" | "balanced"; size?: number }) {
  const p = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  if (type === "balanced") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path {...p} d="M12 4v15" />
        <path {...p} d="M6 7h12" />
        <path {...p} d="M7 7l-3 6h6L7 7Z" />
        <path {...p} d="M17 7l-3 6h6l-3-6Z" />
        <path {...p} d="M8 21h8" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect {...p} x="4" y="4" width="16" height="16" rx="4" />
      <circle fill="currentColor" cx="8" cy="8" r="1.3" />
      <circle fill="currentColor" cx="12" cy="12" r="1.3" />
      <circle fill="currentColor" cx="16" cy="16" r="1.3" />
      <circle fill="currentColor" cx="16" cy="8" r="1.3" />
      <circle fill="currentColor" cx="8" cy="16" r="1.3" />
    </svg>
  );
}

function x01AutoSmallPill(primary: string, active: boolean): React.CSSProperties {
  return {
    borderRadius: 999,
    border: `1px solid ${primary}77`,
    background: active ? `${primary}1f` : "rgba(255,255,255,.04)",
    color: primary,
    padding: "7px 10px",
    fontSize: 10,
    fontWeight: 950,
    textTransform: "uppercase",
    letterSpacing: .6,
    cursor: "pointer",
  };
}

function x01AutoModeTab(primary: string, active: boolean): React.CSSProperties {
  return {
    borderRadius: 999,
    border: active ? `1px solid ${primary}` : "1px solid rgba(255,255,255,.10)",
    background: active ? `linear-gradient(135deg, ${primary}2a, rgba(255,230,160,.16))` : "rgba(255,255,255,.035)",
    color: active ? "#fff" : "#cfd4ec",
    padding: "10px 10px",
    fontSize: 11,
    fontWeight: 1000,
    cursor: "pointer",
    boxShadow: active ? `0 0 18px ${primary}33` : "none",
    whiteSpace: "normal",
    lineHeight: 1.12,
    textAlign: "center",
    minWidth: 0,
    wordBreak: "break-word",
  };
}

function x01AutoActionButton(primary: string, active: boolean, disabled = false): React.CSSProperties {
  return {
    borderRadius: 999,
    border: disabled ? "1px solid rgba(255,255,255,.08)" : `1px solid ${primary}88`,
    background: disabled ? "rgba(255,255,255,.035)" : active ? `${primary}22` : "rgba(255,255,255,.055)",
    color: disabled ? "#777" : active ? "#fff" : primary,
    padding: "10px 12px",
    fontSize: 11,
    fontWeight: 1000,
    cursor: disabled ? "not-allowed" : "pointer",
    boxShadow: active && !disabled ? `0 0 18px ${primary}33` : "none",
  };
}
