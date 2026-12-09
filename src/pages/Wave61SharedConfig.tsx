// @ts-nocheck
import { gameStorage } from "../lib/gameSlotStorage";
import "./wave61/MexicainFiesta.css";
import DartsQuickHeader, { DartsQuickIntro } from "../components/DartsQuickHeader";
import NativeStartOrderConfig from "../components/NativeStartOrderConfig";
import React from "react";
import DartsRelatedModesPanel from "../components/DartsRelatedModesPanel";
import { dartsFamilyGameNavigation } from "../games/dartsGameFamilies";
import BackDot from "../components/BackDot";
import BotPagedSelector from "../components/BotPagedSelector";
import OptionRow from "../components/OptionRow";
import OptionSelect from "../components/OptionSelect";
import OptionToggle from "../components/OptionToggle";
import PageHeader from "../components/PageHeader";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { PremiumAwenaButton } from "./newModes/PremiumPartyModeUi";
import "./newModes/PremiumPartyModeUi.css";
import PlayerPagedSelector from "../components/PlayerPagedSelector";
import ProfileAvatar from "../components/ProfileAvatar";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { DARTS_WAVE_61 } from "../games/dartsWave61";
import { getWave61Preset } from "../games/dartsWave61Families";
import { loadBotPlayers, subscribeBotsChange } from "../lib/bots";
import { recordProfileUsageForMode } from "../lib/profileUsage";
import { getTicker } from "../lib/tickers";
import { WAVE61_ENGINE_VERSION } from "../lib/gameEngines/wave61Engine";
import { mariachiContract, mariachiLegalDarts, mariachiSelectedNumbers } from "../lib/gameEngines/mexicainMariachi";
import { loadTeamsBySport } from "../lib/petanqueTeamsStore";
import {
  BotTeamsSection,
  PillButton,
  TeamsSection,
  X01_PRO_BOTS,
  buildX01DartsBotTeams,
} from "./X01ConfigV3";


export type Wave61DedicatedOption = {
  key: string;
  label: string;
  type: "select" | "toggle" | "number";
  defaultValue: any;
  options?: Array<{ value: any; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  help?: string;
};


function dedicatedGroupsForMode(modeId: string) {
  const groups: Record<string, Array<{ title: string; keys: string[] }>> = {
    green_vs_red: [
      { title: "FORMAT & MANCHES", keys: ["seriesFormat"] },
      { title: "RÈGLE DE VOLÉE", keys: ["contractRule", "scoreModel"] },
      { title: "BULL", keys: ["bullAccess", "bullRule", "greenBullBonus", "redBullBonus"] },
      { title: "PÉNALITÉS", keys: ["penaltyModel", "transferBaseErrorPoints", "transferOppMultiplier", "transferMissPoints"] },
    ],
    black_vs_white: [
      { title: "FORMAT & PISTES", keys: ["matchFormat", "seriesFormat", "firstTrack"] },
      { title: "DOUBLES / TRIPLES & BULL", keys: ["dtRule", "bullRule", "bullBonus"] },
      { title: "PÉNALITÉS & BONUS", keys: ["wrongColorPenalty", "missPenalty", "dtPenalty", "perfectVisitBonus"] },
    ],
    three_colors: [
      { title: "FORMAT & SCORE", keys: ["seriesFormat", "scoreMode"] },
      { title: "COULEURS & BULL", keys: ["bullColors"] },
      { title: "BONUS & PÉNALITÉS", keys: ["perfectVisitBonus", "invalidVisitPenalty"] },
    ],
    la_suite: [
      { title: "FORMAT & CONTRAT", keys: ["seriesFormat", "sequenceOrder"] },
      { title: "SCORING & MULTIPLICATEURS", keys: ["sequenceScoring", "doublesTriples"] },
      { title: "BONUS & PÉNALITÉS", keys: ["perfectVisitBonus", "invalidVisitPenalty"] },
    ],
    color_call: [
      { title: "FORMAT & APPEL", keys: ["seriesFormat", "callOrder"] },
      { title: "SCORING", keys: ["scoreMode"] },
      { title: "BONUS & PÉNALITÉS", keys: ["wrongColorPenalty", "missPenalty", "perfectBonus"] },
    ],
    bim_bam_boum: [
      { title: "FORMAT & MANCHES", keys: ["seriesFormat"] },
      { title: "CONTRAT BIM → BAM → BOUM", keys: ["comboRule"] },
      { title: "BOUM & SUPER BOUM", keys: ["comboBonus", "superBoom"] },
      { title: "RISQUE", keys: ["missPenalty"] },
    ],
    saute_moutons: [
      { title: "FORMAT & MANCHES", keys: ["seriesFormat"] },
      { title: "PARCOURS", keys: ["trackLength", "leapfrogBonus"] },
      { title: "BULLS & GRANDS BONDS", keys: ["bull25Jump", "bull50Jump"] },
    ],
    troupeau_en_danger: [
      { title: "FORMAT & MANCHES", keys: ["seriesFormat"] },
      { title: "TROUPEAU & MEUTE", keys: ["flockSize", "wolfDifficulty"] },
      { title: "PATOU & BERGER", keys: ["patouPower", "shepherdSave"] },
    ],
    une_ptite_raclette: [
      { title: "FORMAT & MANCHES", keys: ["seriesFormat"] },
      { title: "SERVICE & RECETTE", keys: ["recipeCheese", "recipePotato", "recipeCharcuterie"] },
      { title: "BONUS", keys: ["racletteBonus", "visitVarietyBonus"] },
      { title: "AMBIANCE", keys: ["missPenalty"] },
    ],
  };
  return groups[modeId] || null;
}

function isBotLike(p: any) { return Boolean(p?.isBot || p?.bot || p?.kind === "bot" || p?.botLevel); }
function avatarOf(p: any) { return p?.avatarDataUrl ?? p?.avatarUrl ?? p?.avatar ?? p?.photoDataUrl ?? null; }
function normalizeProfile(p: any, isBot = false) { return { ...p, id: String(p?.id || p?.profileId || ""), name: String(p?.name || p?.displayName || (isBot ? "BOT" : "Joueur")), avatarDataUrl: avatarOf(p), isBot: isBot || !!p?.isBot }; }
function shuffle<T>(items: T[]) { const out = [...items]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }

export default function Wave61SharedConfig(props: any) {
  const go = props?.go ?? props?.setTab;
  const isQuick = props?.params?.launchMode === "quick";
  const awena = useAwenaOptional();
  const store = props?.store ?? props?.params?.store ?? null;
  const rawModeId = String(props?.forcedModeId || props?.params?.gameId || props?.gameId || "");
  const modeId = rawModeId === "galaxyes" ? "galaxies" : rawModeId;
  const spec = DARTS_WAVE_61.find((m) => m.id === modeId) || DARTS_WAVE_61[0];
  const preset = getWave61Preset(spec.id);
  const { theme } = useTheme();
  const { lang } = useLang();
  const accent = preset.accent || theme?.primary || "#ffb13b";
  const key = `dc_wave61_cfg_${spec.id}`;
  const saved = React.useMemo(() => { try { const parsed = JSON.parse(gameStorage.getItem(key) || "null"); return parsed && typeof parsed === "object" ? parsed : {}; } catch { return {}; } }, [key]);
  const dedicatedOptions: Wave61DedicatedOption[] = Array.isArray(props?.dedicatedOptions) ? props.dedicatedOptions : [];
  const dedicatedIntro = String(props?.dedicatedIntro || "");
  const dedicatedDefaults = React.useMemo(() => Object.fromEntries(dedicatedOptions.map((option) => [option.key, option.defaultValue])), [spec.id]);
  const [modeOptions, setModeOptions] = React.useState<Record<string, any>>(() => {
    const savedModeOptions = saved?.modeOptions && typeof saved.modeOptions === "object" ? { ...saved.modeOptions } : {};
    // GREEN VS RED V221 migration: the former transferMissMultiplier field already behaved
    // as a fixed value in hit-count scoring. Preserve the user's saved setting explicitly.
    if (spec.id === "green_vs_red" && savedModeOptions.transferMissPoints == null && savedModeOptions.transferMissMultiplier != null) {
      savedModeOptions.transferMissPoints = Number(savedModeOptions.transferMissMultiplier);
    }
    return { ...dedicatedDefaults, ...savedModeOptions };
  });

  const storeProfiles = Array.isArray(store?.profiles) ? store.profiles : [];
  const humanProfiles = React.useMemo(() => storeProfiles.filter((p: any) => !isBotLike(p)).map((p: any) => normalizeProfile(p)), [storeProfiles]);
  const [storedBotProfiles, setStoredBotProfiles] = React.useState<any[]>(() => {
    try { return loadBotPlayers(); } catch { return []; }
  });
  React.useEffect(() => subscribeBotsChange(() => {
    try { setStoredBotProfiles(loadBotPlayers()); } catch { setStoredBotProfiles([]); }
  }), []);
  const botProfiles = React.useMemo(() => {
    const map = new Map<string, any>();
    for (const bot of X01_PRO_BOTS || []) {
      const normalized = normalizeProfile({ ...bot, isBot: true, bot: true, source: "pro", isProBot: true }, true);
      if (normalized.id) map.set(normalized.id, normalized);
    }
    for (const bot of storedBotProfiles || []) {
      const id = String(bot?.id || "");
      if (!id) continue;
      const isAwena = id === "bot_awena_official";
      const normalized = normalizeProfile({
        ...bot,
        isBot: true,
        bot: true,
        source: isAwena ? "awena" : "cpu",
        isUserBot: !isAwena,
        groupLabel: isAwena ? "AWENA BOT" : "CPU Home",
      }, true);
      map.set(normalized.id, { ...(map.get(normalized.id) || {}), ...normalized });
    }
    for (const profile of storeProfiles || []) {
      if (!isBotLike(profile)) continue;
      const id = String(profile?.id || "");
      if (!id) continue;
      const isAwena = id === "bot_awena_official";
      const normalized = normalizeProfile({
        ...profile,
        isBot: true,
        bot: true,
        source: isAwena ? "awena" : (String(profile?.source || "cpu") || "cpu"),
        isUserBot: !isAwena && !/^bot_pro_/i.test(id),
        groupLabel: isAwena ? "AWENA BOT" : (/^bot_pro_/i.test(id) ? undefined : "CPU Home"),
      }, true);
      map.set(normalized.id, { ...(map.get(normalized.id) || {}), ...normalized });
    }
    return [...map.values()];
  }, [storedBotProfiles, storeProfiles]);
  const allProfiles = React.useMemo(() => [...humanProfiles, ...botProfiles], [humanProfiles, botProfiles]);
  const profileById = React.useMemo(() => new Map(allProfiles.map((p: any) => [String(p.id), p])), [allProfiles]);

  const lockedRounds = spec.id === "mexicain" ? 60 : spec.id === "nine_dart_century" ? 3 : spec.id === "double_down" ? 9 : spec.id === "green_vs_red" ? 11 : spec.id === "athletisme" ? 6 : null;
  const lockedGoal = spec.id === "nine_dart_century" ? 100 : spec.id === "shove_a_penny" ? (modeOptions?.ruleSet === "electronic" ? 7 : 9) * Math.max(2, Number(modeOptions?.marksPerBox || 3)) : spec.id === "green_vs_red" ? 11 : spec.id === "eperviers" ? Math.max(50, Number(modeOptions?.crossingGoal || 100)) : spec.id === "iceberg" ? Math.max(2, Number(modeOptions?.compartmentGoal || 5)) : spec.id === "apocalypse" ? Math.max(50, Number(modeOptions?.refugeGoal || 100)) : spec.id === "mont_blanc" ? 4809 : spec.id === "everest" ? 8849 : spec.id === "summit_14" ? 14 : null;
  const roundsFieldLabel = spec.id === "une_ptite_raclette" ? "Nombre de services max" : "Nombre de rounds";
  const goalFieldLabel = spec.id === "une_ptite_raclette" ? "Raclettes à servir" : "Objectif moteur";
  const [selectedIds, setSelectedIds] = React.useState<string[]>(Array.isArray(saved.selectedIds) ? saved.selectedIds.map(String).slice(0, spec.maxPlayers) : []);
  const [botsOpen, setBotsOpen] = React.useState(saved.botsOpen === true);
  const [participantMode, setParticipantMode] = React.useState<"players" | "teams">(saved.participantMode === "teams" && spec.supportsTeams ? "teams" : "players");
  const [teamAssignments, setTeamAssignments] = React.useState<Record<string, "gold" | "pink" | "blue" | "green" | null>>(saved.teamAssignments && typeof saved.teamAssignments === "object" ? saved.teamAssignments : {});
  const [teamsSourceMode, setTeamsSourceMode] = React.useState<"manual" | "saved" | "auto">(saved.teamsSourceMode === "saved" || saved.teamsSourceMode === "auto" ? saved.teamsSourceMode : "manual");
  const [selectedStoredTeamIds, setSelectedStoredTeamIds] = React.useState<string[]>(Array.isArray(saved.selectedStoredTeamIds) ? saved.selectedStoredTeamIds.map(String) : []);
  const [botTeamsPanelEnabled, setBotTeamsPanelEnabled] = React.useState(saved.botTeamsPanelEnabled === true);
  const [selectedBotTeamIds, setSelectedBotTeamIds] = React.useState<string[]>(Array.isArray(saved.selectedBotTeamIds) ? saved.selectedBotTeamIds.map(String) : []);
  const [savedTeamMemberSelections, setSavedTeamMemberSelections] = React.useState<Record<string, string[]>>(saved.savedTeamMemberSelections && typeof saved.savedTeamMemberSelections === "object" ? saved.savedTeamMemberSelections : {});
  const greenRedFormat = spec.id === "green_vs_red" ? String(modeOptions?.matchFormat || "duel") : "";
  const greenRedTeamSize = spec.id === "green_vs_red" && [2, 3, 4].includes(Number(modeOptions?.teamPlayersPerSide))
    ? Number(modeOptions?.teamPlayersPerSide)
    : 2;
  const effectiveParticipantMode: "players" | "teams" = spec.id === "green_vs_red"
    ? (greenRedFormat === "teams" ? "teams" : "players")
    : participantMode;
  const [difficulty, setDifficulty] = React.useState<"easy" | "normal" | "hard">(saved.difficulty === "easy" || saved.difficulty === "hard" ? saved.difficulty : "normal");
  const [botLevel, setBotLevel] = React.useState<"easy" | "normal" | "hard">(saved.botLevel === "easy" || saved.botLevel === "hard" ? saved.botLevel : "normal");
  const [rounds, setRounds] = React.useState(Number(lockedRounds ?? saved.rounds ?? preset.defaultRounds));
  const [goal, setGoal] = React.useState(Number(lockedGoal ?? saved.goal ?? preset.defaultGoal));
  const [lives, setLives] = React.useState(Number(saved.lives ?? preset.defaultLives));
  const [randomOrder, setRandomOrder] = React.useState(saved.randomOrder !== false);
  const [scoreInputMethod, setScoreInputMethod] = React.useState<"keypad" | "dartboard" | "target">(saved.scoreInputMethod === "dartboard" ? "dartboard" : saved.scoreInputMethod === "target" && spec.id === "shove_a_penny" ? "target" : saved.scoreInputMethod === "keypad" ? "keypad" : spec.id === "shove_a_penny" ? "target" : "keypad");
  const [targetAdviceEnabled, setTargetAdviceEnabled] = React.useState(saved.targetAdviceEnabled !== false);
  const [awenaCommentaryEnabled, setAwenaCommentaryEnabled] = React.useState(saved.awenaCommentaryEnabled !== false);
  const [wave61SfxEnabled, setWave61SfxEnabled] = React.useState(saved.wave61SfxEnabled !== false);
  const shoveEndMode = spec.id === "shove_a_penny" ? String(modeOptions?.endMode || "first_finish") : "fixed_rounds";
  const shoveUsesRounds = spec.id !== "shove_a_penny" || shoveEndMode === "fixed_rounds";
  // X01 quick-party contract: participants are session-only names, never local profiles.
  const quickMin = Math.max(1, Math.min(spec.maxPlayers, preset.minPlayers));
  const quickMax = Math.max(quickMin, Math.min(spec.maxPlayers, 10));
  const [quickCount, setQuickCount] = React.useState(() => Math.min(quickMax, Math.max(quickMin, quickMin === 1 ? 2 : quickMin)));
  const [quickNames, setQuickNames] = React.useState<string[]>(() => Array.from({length: 10}, (_, i) => `J${i + 1}`));
  const quickPlayersValid = quickCount >= quickMin && quickCount <= quickMax;


  React.useEffect(() => {
    if (selectedIds.length) return;
    const active = String(store?.activeProfileId || "");
    const first = humanProfiles.find((p: any) => String(p.id) === active) || humanProfiles[0];
    const second = humanProfiles.find((p: any) => p.id !== first?.id) || botProfiles[1] || botProfiles[0];
    const seed = [first?.id, preset.minPlayers > 1 ? second?.id : null].filter(Boolean).map(String);
    if (seed.length) setSelectedIds(seed.slice(0, spec.maxPlayers));
  }, [humanProfiles.length, botProfiles.length]);

  React.useEffect(() => {
    try { gameStorage.setItem(key, JSON.stringify({ selectedIds, botsOpen, participantMode, teamAssignments, teamsSourceMode, selectedStoredTeamIds, botTeamsPanelEnabled, selectedBotTeamIds, savedTeamMemberSelections, difficulty, botLevel, rounds, goal, lives, randomOrder, scoreInputMethod, modeOptions, targetAdviceEnabled, awenaCommentaryEnabled, wave61SfxEnabled })); } catch {}
  }, [key, selectedIds, botsOpen, participantMode, teamAssignments, teamsSourceMode, selectedStoredTeamIds, botTeamsPanelEnabled, selectedBotTeamIds, savedTeamMemberSelections, difficulty, botLevel, rounds, goal, lives, randomOrder, scoreInputMethod, modeOptions, targetAdviceEnabled, awenaCommentaryEnabled, wave61SfxEnabled]);

  function togglePlayer(rawId: any) {
    const id = String(rawId || "");
    if (!id) return;
    setSelectedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : prev.length >= spec.maxPlayers ? prev : [...prev, id];
      if (exists) setTeamAssignments((old) => { const copy = { ...old }; delete copy[id]; return copy; });
      return next;
    });
  }

  function setPlayerTeam(playerId: string, teamId: "gold" | "pink" | "blue" | "green") {
    setTeamAssignments((prev) => ({ ...prev, [playerId]: prev[playerId] === teamId ? null : teamId }));
  }

  const teamBaseId = (value: any) => String(value?.baseTeamId || value?.sourceTeamId || value?.id || value || "").split("__slot_")[0];
  const teamSuffix = (index: number) => index < 26 ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[index] : `#${index + 1}`;
  const uniqueIds = (ids: any[]) => Array.from(new Set((ids || []).map((id) => String(id || "").trim()).filter(Boolean)));

  const storedDartsTeams = React.useMemo(() => {
    try { return loadTeamsBySport("darts").filter((team: any) => Array.isArray(team?.playerIds) && team.playerIds.length > 0); }
    catch { return []; }
  }, [allProfiles]);
  const botDartsTeams = React.useMemo(() => buildX01DartsBotTeams(botProfiles), [botProfiles]);
  const selectableDartsTeams = React.useMemo(() => [...storedDartsTeams, ...botDartsTeams], [storedDartsTeams, botDartsTeams]);

  function toggleSavedTeamMember(teamId: string, playerId: string) {
    setSavedTeamMemberSelections((prev) => {
      const tid = String(teamId || "");
      const base = teamBaseId(tid);
      const team: any = selectableDartsTeams.find((t: any) => String(t?.id || "") === base);
      const allIds = uniqueIds(Array.isArray(team?.playerIds) ? team.playerIds : []);
      const current = Array.isArray(prev[tid]) ? prev[tid] : allIds;
      const pid = String(playerId || "");
      return { ...prev, [tid]: current.includes(pid) ? current.filter((id) => id !== pid) : [...current, pid] };
    });
  }
  function ensureTeamMembers(instanceId: string, teamList: any[]) {
    setSavedTeamMemberSelections((prev) => {
      if (prev[instanceId]) return prev;
      const base = teamBaseId(instanceId);
      const team = (teamList || []).find((t: any) => String(t?.id || t?.baseTeamId || "") === base);
      return { ...prev, [instanceId]: uniqueIds(Array.isArray(team?.playerIds) ? team.playerIds : []) };
    });
  }
  function addStoredTeamSelection(teamId: string, playerIds: string[]) {
    const base = String(teamId || "");
    const picked = uniqueIds(playerIds);
    if (!base || !picked.length) return;
    setSelectedStoredTeamIds((prev) => {
      const same = prev.filter((id) => teamBaseId(id) === base);
      const instanceId = same.length ? `${base}__slot_${teamSuffix(same.length)}` : base;
      setSavedTeamMemberSelections((old) => ({ ...old, [instanceId]: picked }));
      return [...prev, instanceId];
    });
  }
  function removeStoredTeamSelection(instanceId: string) {
    const tid = String(instanceId || "");
    setSelectedStoredTeamIds((prev) => prev.filter((id) => String(id) !== tid));
    setSavedTeamMemberSelections((prev) => { const copy = { ...prev }; delete copy[tid]; return copy; });
  }
  function toggleStoredTeam(teamId: string) {
    const base = String(teamId || "");
    const team: any = storedDartsTeams.find((t: any) => String(t?.id || "") === base);
    setSelectedStoredTeamIds((prev) => {
      const same = prev.filter((id) => teamBaseId(id) === base);
      const instanceId = same.length ? `${base}__slot_${teamSuffix(same.length)}` : base;
      return [...prev, instanceId];
    });
    ensureTeamMembers(base, storedDartsTeams);
  }
  function addBotTeamSelection(teamId: string, playerIds: string[]) {
    const base = String(teamId || "");
    const picked = uniqueIds(playerIds);
    if (!base || !picked.length) return;
    setSelectedBotTeamIds((prev) => {
      const same = prev.filter((id) => teamBaseId(id) === base);
      const instanceId = same.length ? `${base}__slot_${teamSuffix(same.length)}` : base;
      setSavedTeamMemberSelections((old) => ({ ...old, [instanceId]: picked }));
      return [...prev, instanceId];
    });
  }
  function removeBotTeamSelection(instanceId: string) {
    const tid = String(instanceId || "");
    setSelectedBotTeamIds((prev) => prev.filter((id) => String(id) !== tid));
    setSavedTeamMemberSelections((prev) => { const copy = { ...prev }; delete copy[tid]; return copy; });
  }
  function toggleBotTeam(teamId: string) {
    const base = String(teamId || "");
    const team: any = botDartsTeams.find((t: any) => String(t?.id || "") === base);
    const ids = uniqueIds(Array.isArray(team?.playerIds) ? team.playerIds : []);
    addBotTeamSelection(base, ids.length ? [ids[0]] : []);
  }

  const resolveTeamInstances = React.useCallback((ids: string[], source: any[]) => ids.map((instanceId) => {
    const base = teamBaseId(instanceId);
    const team: any = source.find((t: any) => String(t?.id || "") === base);
    if (!team) return null;
    const allIds = uniqueIds(Array.isArray(team?.playerIds) ? team.playerIds : []);
    const playerIds = uniqueIds(Array.isArray(savedTeamMemberSelections[instanceId]) ? savedTeamMemberSelections[instanceId] : allIds).filter((id) => profileById.has(id));
    return { ...team, id: instanceId, baseTeamId: base, playerIds };
  }).filter(Boolean), [savedTeamMemberSelections, profileById]);

  const selectedStoredTeams = React.useMemo(() => resolveTeamInstances(selectedStoredTeamIds, storedDartsTeams), [resolveTeamInstances, selectedStoredTeamIds, storedDartsTeams]);
  const selectedBotTeams = React.useMemo(() => resolveTeamInstances(selectedBotTeamIds, botDartsTeams), [resolveTeamInstances, selectedBotTeamIds, botDartsTeams]);

  const manualTeamConfigs = React.useMemo(() => {
    const ids: Array<"gold" | "pink" | "blue" | "green"> = ["gold", "pink", "blue", "green"];
    const labels: any = { gold: "Team Gold", pink: "Team Pink", blue: "Team Blue", green: "Team Green" };
    const human = ids.map((teamId) => ({ id: teamId, name: labels[teamId], playerIds: selectedIds.filter((pid) => teamAssignments[pid] === teamId) })).filter((t) => t.playerIds.length);
    return [...human, ...selectedBotTeams];
  }, [selectedIds, teamAssignments, selectedBotTeams]);
  const savedTeamConfigs = React.useMemo(() => [...selectedStoredTeams, ...selectedBotTeams], [selectedStoredTeams, selectedBotTeams]);
  const activeTeamConfigs = teamsSourceMode === "manual" ? manualTeamConfigs : savedTeamConfigs;
  const activeTeamPlayerIds = uniqueIds(activeTeamConfigs.flatMap((team: any) => team.playerIds || []));
  const activeTeamProfiles = activeTeamPlayerIds.map((id) => profileById.get(id)).filter(Boolean);

  const selectedProfiles = selectedIds.map((id) => profileById.get(id)).filter(Boolean);
  const minPlayers = Math.min(spec.maxPlayers, preset.minPlayers);
  const teamSizes = activeTeamConfigs.map((team: any) => Number(team?.playerIds?.length || 0)).filter(Boolean);
  const activeTeamIdsFlat = activeTeamConfigs.flatMap((team: any) => (team?.playerIds || []).map(String));
  const teamIdsUnique = new Set(activeTeamIdsFlat);
  const greenRedTeamsValid = activeTeamConfigs.length === 2
    && teamSizes.length === 2
    && teamSizes[0] === teamSizes[1]
    && [2, 3, 4].includes(teamSizes[0])
    && teamIdsUnique.size === activeTeamIdsFlat.length;
  const greenRedCountValid = spec.id !== "green_vs_red"
    ? true
    : greenRedFormat === "teams"
      ? greenRedTeamsValid
      : greenRedFormat === "multi_random"
        ? selectedProfiles.length >= 3 && selectedProfiles.length <= 10
        : selectedProfiles.length === 2;
  const participantProfiles = spec.id === "green_vs_red" && greenRedFormat === "teams" ? activeTeamProfiles : selectedProfiles;
  const mariachiPreview = spec.id === "mexicain" && modeOptions?.mariachiEnabled === "yes"
    ? mariachiContract(modeOptions, "mariachi-preview", 0) : null;
  const mariachiValid = !mariachiPreview || Array.from({length:(modeOptions?.mariachiMode==='fiesta'||['families','round'].includes(modeOptions?.mariachiRotation)||(!modeOptions?.mariachiRotation && modeOptions?.mariachiMode==='multisectors'))?5:1},(_,i)=>
    mariachiContract(modeOptions,'mariachi-preview',i)).every(c=>mariachiLegalDarts(c).length>0);
  const valid = participantProfiles.length >= minPlayers && greenRedCountValid && mariachiValid;
  const botCount = participantProfiles.filter(isBotLike).length;
  const familyText = `${preset.label} · moteur mutualisé V${WAVE61_ENGINE_VERSION}`;
  const modeTicker = React.useMemo(() => getTicker(spec.id, lang), [spec.id, lang]);

  function start() {
    if (!(isQuick ? quickPlayersValid : valid) || typeof go !== "function") return;
    // Legacy Mariachi "round" meant a whole new contract in the UI but only
    // re-rolled numbers. New games explicitly store FIESTA family rotation,
    // allowing their final report to name the variant accurately. Do not
    // mutate older running-game snapshots or their precomputed contracts.
    const launchModeOptions = spec.id === "mexicain" && modeOptions?.mariachiEnabled === "yes"
      ? (!modeOptions?.mariachiMode
          ? { ...modeOptions, mariachiMode: "fiesta", mariachiRotation: "families" }
          : (modeOptions?.mariachiRotation === "round" || (!modeOptions?.mariachiRotation && modeOptions?.mariachiMode === "multisectors"))
            ? { ...modeOptions, mariachiRotation: "families" }
            : modeOptions)
      : modeOptions;
    const teamByPlayer: Record<string, string> = {};
    let orderedIds: string[] = [];
    if (spec.id === "green_vs_red" && greenRedFormat === "teams") {
      const [greenTeam, redTeam] = activeTeamConfigs;
      const greenIds = uniqueIds(greenTeam?.playerIds || []);
      const redIds = uniqueIds(redTeam?.playerIds || []);
      const g = randomOrder ? shuffle(greenIds) : greenIds;
      const r = randomOrder ? shuffle(redIds) : redIds;
      const max = Math.max(g.length, r.length);
      for (let i = 0; i < max; i++) {
        if (g[i]) { orderedIds.push(g[i]); teamByPlayer[g[i]] = "A"; }
        if (r[i]) { orderedIds.push(r[i]); teamByPlayer[r[i]] = "B"; }
      }
    } else {
      const baseIds = selectedProfiles.map((p: any) => String(p.id));
      orderedIds = randomOrder ? shuffle(baseIds) : baseIds;
      if (effectiveParticipantMode === "teams") orderedIds.forEach((id, index) => { teamByPlayer[id] = index % 2 === 0 ? "A" : "B"; });
    }
    let playersList = orderedIds.map((id) => profileById.get(id)).filter(Boolean).map((p: any) => ({ ...p, id: String(p.id), name: p?.name || p?.displayName || "Joueur" }));
    if (isQuick) {
      const sessionId = `quick-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      playersList = quickNames.slice(0, quickCount).map((rawName, index) => {
        const id = `${sessionId}-p${index + 1}`;
        return { id, profileId: null, temporaryPlayerId: id, isTemporary: true,
          name: String(rawName || "").trim() || `J${index + 1}`, avatarDataUrl: null, isBot: false };
      });
      orderedIds = playersList.map((p) => p.id);
    }
    const greenRedVariantId = spec.id === "green_vs_red"
      ? `gvr:${String(modeOptions?.contractRule || "official_unique")}:${String(modeOptions?.scoreModel || "hit_count")}:${String(modeOptions?.bullAccess || "final_only")}:${String(modeOptions?.penaltyModel || "transfer")}:${String(modeOptions?.bullRule || "classic")}:base${Number(modeOptions?.transferBaseErrorPoints ?? 1)}:opp${Number(modeOptions?.transferOppMultiplier ?? 2)}:miss${Number(modeOptions?.transferMissPoints ?? modeOptions?.transferMissMultiplier ?? 2)}`
      : undefined;
    const payload = {
      modeId: spec.id,
      variantId: greenRedVariantId,
      selectedIds: orderedIds,
      players: orderedIds.length,
      playersList,
      botIds: playersList.filter(isBotLike).map((p: any) => String(p.id)),
      botsEnabled: playersList.some(isBotLike),
      participantMode: isQuick ? "players" : effectiveParticipantMode,
      teamByPlayer: isQuick ? {} : teamByPlayer,
      difficulty,
      botLevel: "normal", // Fallback des anciens bots non étoilés ; les bots notés utilisent leur niveau individuel.
      rounds: Number(lockedRounds ?? Math.max(1, Math.min(60, Number(rounds) || preset.defaultRounds))),
      goal: Number(lockedGoal ?? Math.max(0, Number(goal) || 0)),
      lives: spec.id === "mexicain" ? (modeOptions?.progressive === "survival" ? 5 : 3) : Math.max(0, Math.min(9, Number(lives) || 0)),
      randomOrder,
      scoreInputMethod,
      modeOptions: isQuick && spec.id === "green_vs_red" ? { ...launchModeOptions, matchFormat: "duel" } : launchModeOptions,
      targetAdviceEnabled,
      awenaCommentaryEnabled,
      wave61SfxEnabled: isQuick ? false : wave61SfxEnabled,
      profileStatsDeferred: isQuick,
      temporaryParticipants: isQuick,
      voiceEnabled: isQuick ? false : undefined,
      audio: isQuick ? { arcadeEnabled: false, hitEnabled: false, voiceEnabled: false, sfxVolume: 0 } : undefined,
      quickParty: isQuick,
      partyMode: isQuick ? "quick" : "arcade",
      engineFamily: preset.family,
      engineVersion: WAVE61_ENGINE_VERSION,
    };
    if (!isQuick) { try { recordProfileUsageForMode(spec.id, orderedIds); } catch {} }
    go("wave61_play", { gameId: spec.id, config: payload, launchMode: isQuick ? "quick_play" : "arcade" });
  }

  const card: React.CSSProperties = { borderRadius: 18, padding: 12, background: "linear-gradient(180deg,rgba(16,18,30,.96),rgba(7,9,16,.98))", border: `1px solid ${accent}35`, boxShadow: "0 15px 36px rgba(0,0,0,.38)" };
  const pill = (active: boolean): React.CSSProperties => ({ minHeight: 36, padding: "7px 12px", borderRadius: 999, border: `1px solid ${active ? accent : "rgba(255,255,255,.12)"}`, background: active ? `${accent}1c` : "rgba(255,255,255,.035)", color: active ? "#fff" : "#aeb5c8", fontWeight: 950 });

  if (isQuick) {
    // Only game-specific decisions belong here. Fixed engine contracts stay in defaults.
    const relevantKeys: Record<string, string[]> = {
      green_vs_red: ["contractRule", "scoreModel"], black_vs_white: ["firstTrack", "matchFormat"],
      three_colors: ["scoreMode", "bullColors"], la_suite: ["sequenceOrder"],
      color_call: ["callOrder", "scoreMode"], bim_bam_boum: ["comboRule"],
      saute_moutons: ["trackLength"], troupeau_en_danger: ["flockSize", "wolfDifficulty"],
      une_ptite_raclette: ["seriesFormat"], mexicain: ["targetMode", "mariachiEnabled", "progressive", "mexicainBonus"],
    };
    const quickOptions = dedicatedOptions.filter((o) =>
      (relevantKeys[spec.id] || dedicatedOptions.filter((x) => x.type === "select").slice(0, 2).map((x) => x.key)).includes(o.key)
    ).slice(0, spec.id === "mexicain" ? 3 : 2);
    const quickChip = (active:boolean):React.CSSProperties => ({ ...pill(active), minHeight: 42, padding: "8px 14px", cursor: "pointer" });
    const quickInput:React.CSSProperties = { width: "100%", minWidth: 0, minHeight: 42, borderRadius: 12,
      border: "1px solid rgba(255,255,255,.18)", color: "#fff", background: "rgba(255,255,255,.05)", padding: "8px 12px", fontSize: 16, fontWeight: 850 };
    return <div className={`page wave61-config-screen wave61-quick-config ${spec.id === "mexicain" ? "mex-fiesta-config" : ""}`} data-wave61-quick="1" style={{ minHeight:"100dvh", paddingBottom:90, color:"#fff", background:"#060811" }}>
      <div style={{padding:"0 12px"}}><DartsQuickHeader modeId={spec.id} title={spec.label} onBack={() => go?.("games", { gamesView: "all" })} /></div>
      <main style={{ maxWidth:760, margin:"0 auto", padding:"12px", display:"grid", gap:12 }}>
        <DartsQuickIntro title={spec.label} />
        <section style={card}>
          <div style={{color:accent,fontWeight:1000,marginBottom:10}}>JOUEURS</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:7,marginBottom:12}}>
            {quickMin <= 1 && <button type="button" style={quickChip(quickCount===1)} onClick={() => setQuickCount(1)}>SOLO</button>}
            {quickMin <= 2 && quickMax >= 2 && <button type="button" style={quickChip(quickCount===2)} onClick={() => setQuickCount(2)}>DUEL</button>}
            {quickMax > 2 && <><button type="button" style={quickChip(quickCount>2)} onClick={() => setQuickCount(Math.max(3,quickMin))}>MULTI</button>
            {quickCount > 2 && <select aria-label="Nombre de joueurs" value={quickCount} onChange={(e) => setQuickCount(Number(e.target.value))} style={{...quickInput,width:90}}>
              {Array.from({length:quickMax-Math.max(3,quickMin)+1},(_,i)=>i+Math.max(3,quickMin)).map(n=><option value={n} key={n}>{n}</option>)}
            </select>}</>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:9}}>
            {quickNames.slice(0,quickCount).map((name,i)=><label key={i} style={{display:"grid",gap:5,fontSize:11,color:"#aab4c7",fontWeight:900}}>JOUEUR {i+1}
              <input aria-label={`Nom du joueur ${i+1}`} maxLength={32} value={name} onChange={(e)=>setQuickNames(prev=>prev.map((v,j)=>i===j?e.target.value:v))} style={quickInput}/>
            </label>)}
          </div>
        </section>
        <section style={card}>
          <div style={{color:accent,fontWeight:1000,marginBottom:10}}>RÈGLES · {spec.label.toUpperCase()}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9}}>
            {lockedRounds == null && (spec.id !== "shove_a_penny" || shoveEndMode === "fixed_rounds") && <label style={{display:"grid",gap:5,fontSize:11,fontWeight:900}}>NOMBRE DE TOURS
              <input type="number" min={1} max={60} value={rounds} onChange={(e)=>setRounds(Number(e.target.value))} style={quickInput}/></label>}
            {preset.defaultGoal > 0 && lockedGoal == null && <label style={{display:"grid",gap:5,fontSize:11,fontWeight:900}}>OBJECTIF
              <input type="number" min={1} max={9999} value={goal} onChange={(e)=>setGoal(Number(e.target.value))} style={quickInput}/></label>}
            {preset.defaultLives > 0 && spec.id !== "mexicain" && <label style={{display:"grid",gap:5,fontSize:11,fontWeight:900}}>VIES
              <select value={lives} onChange={(e)=>setLives(Number(e.target.value))} style={quickInput}>{[3,4,5,6,7].map(n=><option value={n} key={n}>{n}</option>)}</select></label>}
            {quickOptions.filter(option => spec.id !== "mexicain" || option.key !== "fixedTarget" || modeOptions?.targetMode === "fixed").map(option=><label key={option.key} style={{display:"grid",gap:5,fontSize:11,fontWeight:900}}>{option.label}
              {option.type==="select"?<select value={modeOptions[option.key] ?? option.defaultValue} onChange={e=>setModeOptions(p=>({...p,[option.key]:e.target.value}))} style={quickInput}>{(option.options||[]).map(o=><option key={String(o.value)} value={o.value}>{o.label}</option>)}</select>
              :option.type==="toggle"?<input type="checkbox" checked={!!(modeOptions[option.key] ?? option.defaultValue)} onChange={e=>setModeOptions(p=>({...p,[option.key]:e.target.checked}))}/>
              :<input type="number" min={option.min} max={option.max} value={modeOptions[option.key] ?? option.defaultValue} onChange={e=>setModeOptions(p=>({...p,[option.key]:Number(e.target.value)}))} style={quickInput}/>}</label>)}
          </div>
        </section>
        <section style={card}>
          <div style={{color:accent,fontWeight:1000,marginBottom:9}}>ORDRE DE DÉPART</div>
          <div style={{display:"flex",gap:8}}>{[[true,"ALÉATOIRE"],[false,"DANS L’ORDRE"]].map(([v,label]:any)=><button key={label} type="button" style={quickChip(randomOrder===v)} onClick={()=>setRandomOrder(v)}>{label}</button>)}</div>
        </section>
        <button type="button" disabled={!quickPlayersValid} onClick={start} style={{minHeight:54,borderRadius:15,border:`1px solid ${accent}`,background:`${accent}28`,color:"#fff",fontWeight:1100,fontSize:18}}>JOUER</button>
      </main>
    </div>;
  }

  return <div className={`page wave61-config-screen ${spec.id === "mexicain" ? "mex-fiesta-config" : ""}`} data-wave61-config="1" style={{ minHeight: "100dvh", paddingBottom: 88, background: `radial-gradient(circle at 50% 0%,${accent}14,transparent 34%)` }}>
    <div className="wave61-config-header"><PageHeader difficultyGameId={spec.id} tickerSrc={modeTicker || undefined} tickerAlt={spec.label} title={modeTicker ? undefined : spec.label} subtitle={modeTicker ? undefined : familyText} tickerHeight={82} tickerBottomGap={8} tickerFit="cover" left={<div style={{ marginLeft: 7 }}><BackDot onClick={() => go?.("games", { gamesView: "all" })} color={accent} glow={`${accent}88`} /></div>} right={awena?.enabled !== false ? <div style={{ marginRight: 7 }}><PremiumAwenaButton awena={awena} route={`${spec.id}_config`} mode={spec.id} screenLabel={`${spec.label} · Configuration`} accent={accent} /></div> : null} /></div>
    {isQuick ? <div style={{maxWidth:980,margin:"8px auto",padding:"9px 14px",fontWeight:950,color:accent}}>⚡ PARTIE RAPIDE · {spec.label} · JOUEURS ET RÈGLES ESSENTIELLES</div> : null}
    <div className="wave61-config-body" style={{ padding: "8px 10px 20px", maxWidth: 980, margin: "0 auto", display: "grid", gap: 10, width: "100%", minWidth: 0, overflowX: "hidden" }}>
      {spec.id === "mexicain" ? <div data-mss-guide-intro="1" className="mex-fiesta-intro"><span>🌵 FIESTA DE DARDOS</span><strong>CHOISIS TES RÈGLES, PUIS ENTRE DANS L’ARÈNE !</strong><small>Un tirage commun · 3 fléchettes par joueur · le dernier survivant gagne</small></div> : null}
      <section data-mss-guide-section={spec.id === "mexicain" ? "1" : undefined} data-mss-guide-label={spec.id === "mexicain" ? "Choix des participants" : undefined} data-mss-guide-order={spec.id === "mexicain" ? 1 : undefined} className="wave61-config-participants" style={spec.id === "green_vs_red" && greenRedFormat === "teams" ? { padding:0, background:"transparent", border:"none", boxShadow:"none" } : card}>
        {spec.id === "green_vs_red" ? <>
          <div style={greenRedFormat === "teams" ? { ...card, marginBottom:10 } : undefined}>
            <div style={{ color: accent, fontSize: 11, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>Participants</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:greenRedFormat === "teams" ? 10 : 12}}>
              <PillButton label="Joueurs" active={greenRedFormat!=="teams"} onClick={()=>setModeOptions((prev)=>({...prev,matchFormat:greenRedFormat==="teams"?"duel":greenRedFormat}))} primary={accent} primarySoft={`${accent}1c`} />
              <PillButton label="Équipes" active={greenRedFormat==="teams"} onClick={()=>setModeOptions((prev)=>({...prev,matchFormat:"teams"}))} primary={accent} primarySoft={`${accent}1c`} />
            </div>
            {greenRedFormat === "teams" ? <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7}}>
              {[2,3,4].map((size)=><button key={size} type="button" onClick={()=>setModeOptions((prev)=>({...prev,teamPlayersPerSide:size}))} style={{...pill(greenRedTeamSize===size),minWidth:0,padding:"7px 6px"}}>{size}v{size}<div style={{fontSize:8,opacity:.72,marginTop:1}}>{size*2} joueurs</div></button>)}
            </div> : null}
          </div>

          {greenRedFormat !== "teams" ? <>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
              <PillButton label="Duel 1v1" active={greenRedFormat==="duel"} onClick={()=>{setModeOptions((prev)=>({...prev,matchFormat:"duel"}));setSelectedIds((prev)=>prev.slice(0,2));}} primary={accent} primarySoft={`${accent}1c`} />
              <PillButton label="Multi · 3 à 10" active={greenRedFormat==="multi_random"} onClick={()=>setModeOptions((prev)=>({...prev,matchFormat:"multi_random"}))} primary={accent} primarySoft={`${accent}1c`} />
            </div>
            <PlayerPagedSelector usageMode={spec.id} profiles={humanProfiles} selectedIds={selectedIds} onToggle={togglePlayer} accent={accent} pageSize={9} modalTitle="Choisir des joueurs" showSelectedSummary={true} />
            <div style={{ marginTop: 10, color: valid ? accent : "#ff97aa", fontSize: 11, fontWeight: 900 }}>{valid ? `${selectedProfiles.length} participant(s) prêt(s)${botCount ? ` · ${botCount} BOT(S)` : ""}` : greenRedFormat === "multi_random" ? "GREEN VS RED MULTI accepte de 3 à 10 participants." : "GREEN VS RED DUEL demande exactement 2 participants."}</div>
          </> : <>
            <TeamsSection
              profiles={allProfiles as any}
              selectableProfiles={humanProfiles as any}
              selectedIds={selectedIds}
              teamAssignments={teamAssignments as any}
              setPlayerTeam={setPlayerTeam as any}
              togglePlayer={togglePlayer}
              playerDartSets={{}}
              handleChangePlayerDartSet={()=>{}}
              allProfiles={humanProfiles as any}
              sourceMode={teamsSourceMode}
              setSourceMode={setTeamsSourceMode as any}
              storedTeams={storedDartsTeams as any}
              selectedStoredTeamIds={selectedStoredTeamIds}
              toggleStoredTeam={toggleStoredTeam}
              addStoredTeamSelection={addStoredTeamSelection}
              removeStoredTeamSelection={removeStoredTeamSelection}
              botTeams={botDartsTeams}
              botTeamsPanelEnabled={botTeamsPanelEnabled}
              setBotTeamsPanelEnabled={setBotTeamsPanelEnabled}
              selectedBotTeamIds={selectedBotTeamIds}
              toggleBotTeam={toggleBotTeam}
              addBotTeamSelection={addBotTeamSelection}
              removeBotTeamSelection={removeBotTeamSelection}
              savedTeamMemberSelections={savedTeamMemberSelections}
              toggleSavedTeamMember={toggleSavedTeamMember}
              teamCountOverride={2}
              teamSizeOverride={greenRedTeamSize}
              allowSaveGeneratedTeams={true}
              primary={accent}
              primarySoft={`${accent}1c`}
            />
            <div style={{ marginTop: 10, color: valid ? accent : "#ff97aa", fontSize: 11, fontWeight: 900 }}>
              {valid ? `2 équipes prêtes · ${activeTeamPlayerIds.length} joueurs · ${teamSizes[0]} vs ${teamSizes[1]}` : `Choisis exactement 2 équipes de ${greenRedTeamSize} joueurs (${greenRedTeamSize}v${greenRedTeamSize}).`}
            </div>
          </>}
        </> : <>
          <div style={{ color: accent, fontSize: 11, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>Participants</div>
          {spec.supportsTeams ? <div style={{ display: "flex", gap: 8, marginBottom: 12 }}><button style={pill(participantMode === "players")} onClick={() => setParticipantMode("players")}>JOUEURS</button><button style={pill(participantMode === "teams")} onClick={() => setParticipantMode("teams")}>2 ÉQUIPES AUTO</button></div> : null}
          <PlayerPagedSelector usageMode={spec.id} profiles={humanProfiles} selectedIds={selectedIds} onToggle={togglePlayer} accent={accent} pageSize={9} modalTitle="Choisir des joueurs" showSelectedSummary={true} />
          {spec.supportsBots ? <div style={{ marginTop: 10 }}><button type="button" onClick={() => setBotsOpen((v) => !v)} style={pill(botsOpen)}>{botsOpen ? "☑ BOTS OUVERTS" : "☐ AJOUTER DES BOTS"}</button><div style={{ marginTop: botsOpen ? 10 : 0 }}><BotPagedSelector bots={botProfiles} selectedIds={selectedIds} onToggle={togglePlayer} accent={accent} label="BOTS X01 · PRO / CPU / AWENA" showCheckbox={false} showSelectedSummary={false} showChooser={botsOpen} /></div></div> : null}
          <div style={{ marginTop: 10, color: valid ? accent : "#ff97aa", fontSize: 11, fontWeight: 900 }}>{valid ? `${selectedProfiles.length} participant(s) prêt(s)${botCount ? ` · ${botCount} BOT(S)` : ""}` : `Sélectionne au moins ${minPlayers} participant(s).`}</div>
          {effectiveParticipantMode === "teams" ? <div style={{ marginTop: 7, color: "#9299ad", fontSize: 10.5 }}>Répartition Wave61 automatique A/B en alternance.</div> : null}
        </>}
      </section>

      {spec.id === "green_vs_red" && spec.supportsBots && greenRedFormat !== "teams" ? <section className="wave61-config-bots" style={card}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",marginBottom:9}}>
          <div><div style={{color:accent,fontSize:11,fontWeight:1000,letterSpacing:1,textTransform:"uppercase"}}>Bots IA</div><div style={{color:"#7f8798",fontSize:9.5,marginTop:2}}>Même sélecteur BOT que X01.</div></div>
          <button type="button" aria-pressed={botsOpen} onClick={()=>setBotsOpen((v)=>!v)} style={{...pill(botsOpen),minHeight:32,padding:"5px 10px"}}>{botsOpen?"☑ ON":"☐ OFF"}</button>
        </div>
        <BotPagedSelector bots={botProfiles} selectedIds={selectedIds} onToggle={togglePlayer} accent={accent} label="BOTS X01 · PRO / CPU / AWENA" showCheckbox={false} showSelectedSummary={false} showChooser={botsOpen} />
      </section> : spec.id === "green_vs_red" && greenRedFormat === "teams" && teamsSourceMode !== "auto" ? <BotTeamsSection
        botTeams={botDartsTeams}
        selectedBotTeamIds={selectedBotTeamIds}
        toggleBotTeam={toggleBotTeam}
        addBotTeamSelection={addBotTeamSelection}
        removeBotTeamSelection={removeBotTeamSelection}
        botTeamsPanelEnabled={botTeamsPanelEnabled}
        setBotTeamsPanelEnabled={setBotTeamsPanelEnabled}
        profiles={allProfiles as any}
        savedTeamMemberSelections={savedTeamMemberSelections}
        toggleSavedTeamMember={toggleSavedTeamMember}
        primary={accent}
        primarySoft={`${accent}1c`}
      /> : null}

      <DartsRelatedModesPanel gameId={spec.id} accent={accent} compact onOpenGame={id => { const target = dartsFamilyGameNavigation(id); if(target) go?.(target.tab, target.params); }} />
      <section data-mss-guide-section={spec.id === "mexicain" ? "1" : undefined} data-mss-guide-label={spec.id === "mexicain" ? "Options de partie" : undefined} data-mss-guide-order={spec.id === "mexicain" ? 3 : undefined} className="wave61-config-engine" style={card}>
        <div style={{ color: accent, fontSize: 11, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>Moteur · {preset.label}</div>
        {spec.id === "shove_a_penny" ? <section data-shove-variant-selector="1" style={{ marginBottom: 10, padding: 10, borderRadius: 13, border: `1px solid ${accent}80`, background: `${accent}0b` }}>
          <div style={{ color: accent, fontSize: 11, fontWeight: 1100, letterSpacing: .8, marginBottom: 9 }}>VERSION DU JEU · SHOVE A PENNY</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 7 }}>
            {[
              { value: "traditional", title: "TRADITIONNELLE", line: "1 À 9", subtitle: "ORDRE LIBRE" },
              { value: "electronic", title: "ÉLECTRONIQUE", line: "15 À BULL", subtitle: "DANS L’ORDRE" },
            ].map((variant) => {
              const active = String(modeOptions?.ruleSet || "traditional") === variant.value;
              return <button type="button" key={variant.value} aria-pressed={active} onClick={() => setModeOptions((prev) => ({ ...prev, ruleSet: variant.value }))}
                style={{ display: "grid", justifyItems: "center", alignContent: "center", gap: 3, minHeight: 85, borderRadius: 11, cursor: "pointer", border: `1px solid ${active ? accent : "rgba(255,255,255,.14)"}`, background: active ? `${accent}24` : "rgba(5,9,17,.70)", color: active ? accent : "#d0d7e4", boxShadow: active ? `inset 0 0 16px ${accent}12` : "none" }}>
                <span style={{ fontSize: 9.3, fontWeight: 1000 }}>{variant.title}</span>
                <strong style={{ fontSize: 19, fontWeight: 1150, lineHeight: 1.1 }}>{variant.line}</strong>
                <small style={{ fontSize: 9, fontWeight: 950 }}>{variant.subtitle}</small>
              </button>;
            })}
          </div>
          <div style={{ marginTop: 8, color: "#afb9c9", fontSize: 10.2, lineHeight: 1.45 }}>
            {String(modeOptions?.ruleSet || "traditional") === "traditional"
              ? "Numéros 1 à 9, trois marques par case, dans l’ordre de ton choix. Pas de BULL."
              : "Numéros 15, 16, 17, 18, 19, 20 puis BULL. Fermeture obligatoire dans cet ordre."}
          </div>
        </section> : null}
        <OptionRow label="Difficulté"><OptionSelect value={difficulty} options={[{ value: "easy", label: "Facile" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Difficile" }]} onChange={setDifficulty} /></OptionRow>
        {botCount ? <div data-wave61-individual-bot-levels="1" style={{ fontSize: 10, color: "#b8c4d7", padding: "5px 2px 8px", lineHeight: 1.4 }}>
          Les bots jouent selon leur propre niveau en étoiles, affiché sur leurs avatars.
        </div> : null}
        {spec.id === "shove_a_penny" ? <><OptionRow label="Fin de partie"><OptionSelect value={shoveEndMode} options={[{ value: "first_finish", label: "Victoire au 1er joueur qui ferme tout" }, { value: "full_ranking", label: "Continuer jusqu’au classement final" }, { value: "fixed_rounds", label: "Limiter par nombre de rounds" }]} onChange={(value: any) => setModeOptions((prev) => ({ ...prev, endMode: value }))} /></OptionRow><div style={{ color: "#7f8798", fontSize: 9.3, lineHeight: 1.4, padding: "0 4px 4px" }}>{shoveEndMode === "full_ranking" ? "Le premier joueur prend la 1re place, puis la partie continue jusqu’au dernier pour obtenir un classement complet." : shoveEndMode === "fixed_rounds" ? "La partie s’arrête à la limite choisie et le classement est figé à cet instant." : "La partie s’arrête dès qu’un joueur ferme toutes ses cases."}</div></> : null}
        {shoveUsesRounds ? <OptionRow label={`${roundsFieldLabel}${lockedRounds ? " · verrouillé" : ""}`}><input type="number" min={1} max={60} value={lockedRounds ?? rounds} disabled={lockedRounds != null} onChange={(e) => setRounds(Number(e.target.value))} style={{ width: 82, borderRadius: 10, border: "1px solid rgba(255,255,255,.14)", background: lockedRounds != null ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.28)", color: lockedRounds != null ? "#9ba2b3" : "#fff", padding: "8px 9px", fontWeight: 900 }} /></OptionRow> : null}
        {preset.defaultGoal > 0 ? <OptionRow label={`${goalFieldLabel}${lockedGoal ? " · verrouillé" : ""}`}><input type="number" min={1} max={9999} value={lockedGoal ?? goal} disabled={lockedGoal != null} onChange={(e) => setGoal(Number(e.target.value))} style={{ width: 82, borderRadius: 10, border: "1px solid rgba(255,255,255,.14)", background: lockedGoal != null ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.28)", color: lockedGoal != null ? "#9ba2b3" : "#fff", padding: "8px 9px", fontWeight: 900 }} /></OptionRow> : null}
        {preset.defaultLives > 0 && spec.id !== "mexicain" ? <OptionRow label="Vies"><OptionSelect value={lives} options={[3,4,5,6,7]} onChange={(v: any) => setLives(Number(v))} /></OptionRow> : null}
        <NativeStartOrderConfig initialMode={randomOrder ? "random" : "alternate"} onModeChange={(mode) => setRandomOrder(mode === "random")} />
        <OptionRow label="Saisie"><OptionSelect value={scoreInputMethod} options={[...(spec.id === "shove_a_penny" ? [{ value: "target", label: "Cibles successives · Keypad Cricket" }] : []), { value: "keypad", label: "Keypad classique" }, { value: "dartboard", label: "Cible interactive" }]} onChange={setScoreInputMethod} /></OptionRow>
      </section>

      {!isQuick ? <section data-mss-guide-section={spec.id === "mexicain" ? "1" : undefined} data-mss-guide-label={spec.id === "mexicain" ? "Assistance et ambiance" : undefined} data-mss-guide-order={spec.id === "mexicain" ? 4 : undefined} className="wave61-config-assistance" style={{ ...card, borderColor: `${accent}45` }}>
        <div className="wave61-config-awena-card" aria-hidden="true">
          <img src="/awena/awena-avatar.webp" alt="" />
          <div><b>AWENA VOUS EXPLIQUE</b><span>{spec.infoBody}</span></div>
        </div>
        <div style={{ color: accent, fontSize: 11, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>Assistance & ambiance</div>
        <div style={{ color: "#aeb5c8", fontSize: 10.5, lineHeight: 1.45, marginBottom: 6 }}>Ces réglages sont communs à tout le catalogue Wave61 et restent mémorisés séparément pour chaque jeu.</div>
        <OptionRow label="Conseil de cible · 3 secondes"><OptionToggle value={targetAdviceEnabled} onChange={setTargetAdviceEnabled} /></OptionRow>
        <OptionRow label="Awena · conseils & commentaires brefs"><OptionToggle value={awenaCommentaryEnabled} onChange={setAwenaCommentaryEnabled} /></OptionRow>
        <OptionRow label="Bruitages Wave61"><OptionToggle value={wave61SfxEnabled} onChange={setWave61SfxEnabled} /></OptionRow>
      </section> : null}


      {dedicatedOptions.length ? <section data-mss-guide-section={spec.id === "mexicain" ? "1" : undefined} data-mss-guide-label={spec.id === "mexicain" ? "Cible, BULL et variante" : undefined} data-mss-guide-order={spec.id === "mexicain" ? 2 : undefined} className="wave61-config-dedicated" style={{ ...card, borderColor: `${accent}4d` }}>
        <div style={{ color: accent, fontSize: 11, fontWeight: 1000, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>Réglages propres à {spec.label}</div>
        {!isQuick && dedicatedIntro ? <div style={{ color: "#aeb5c8", fontSize: 10.5, lineHeight: 1.5, marginBottom: 8 }}>{dedicatedIntro}</div> : null}
        {dedicatedGroupsForMode(spec.id) ? (() => {
          const optionMap = new Map(dedicatedOptions.map((option) => [option.key, option]));
          const groups = dedicatedGroupsForMode(spec.id) || [];
          return <div data-wave61-dedicated-groups={spec.id} style={{ display:"grid", gap:9 }}>
            {groups.map((group) => <div key={group.title} style={{ borderRadius:14, border:"1px solid rgba(255,255,255,.07)", background:"linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,.018))", padding:8, minWidth:0, boxShadow:"inset 0 1px 0 rgba(255,255,255,.025)" }}>
              <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",gap:8, color:accent, fontSize:9, fontWeight:1100, letterSpacing:.8, marginBottom:5 }}><span>{group.title}</span><span aria-hidden="true" style={{width:6,height:6,borderRadius:999,background:accent,boxShadow:`0 0 10px ${accent}`}} /></div>
              {group.keys.map((key) => optionMap.get(key)).filter(Boolean).map((option:any) => {
                const value = modeOptions?.[option.key] ?? option.defaultValue;
                const setValue = (next:any) => setModeOptions((prev) => ({ ...prev, [option.key]: next }));
                return <div key={option.key} style={{ marginBottom:4 }}>
                  <OptionRow label={option.label}>{option.type === "toggle" ? <OptionToggle value={!!value} onChange={setValue} /> : option.type === "number" ? <input type="number" min={option.min} max={option.max} step={option.step || 1} value={value} onChange={(e) => setValue(Number(e.target.value))} style={{ width:72, borderRadius:10, border:"1px solid rgba(255,255,255,.14)", background:"rgba(0,0,0,.28)", color:"#fff", padding:"8px 7px", fontWeight:900 }} /> : <OptionSelect value={value} options={option.options || []} onChange={option.key === 'mariachiEnabled' ? (v:any) => { setValue(v); if(v === 'yes') setModeOptions(prev => prev.mariachiMode ? prev : {...prev,mariachiMode:'fiesta',mariachiRotation:'families'}); } : setValue} />}</OptionRow>
                  {option.help ? <div style={{ color:"#777f91", fontSize:9.1, lineHeight:1.35, padding:"0 4px 5px" }}>{option.help}</div> : null}
                </div>;
              })}
            </div>)}
          </div>;
        })() : dedicatedOptions.filter((option) => !(spec.id === "shove_a_penny" && option.key === "ruleSet") && !(spec.id === "mexicain" && modeOptions?.mariachiEnabled === "yes" && (["targetMode","fixedTarget"].includes(option.key) || (option.key === "bullEnabled" && !["colors","fiesta"].includes(modeOptions?.mariachiMode)))) && !(spec.id === "mexicain" && option.key === "fixedTarget" && modeOptions?.targetMode !== "fixed")).map((option) => {
          const value = modeOptions?.[option.key] ?? option.defaultValue;
          const setValue = (next: any) => setModeOptions((prev) => ({ ...prev, [option.key]: next }));
          return <div key={option.key} style={{ marginBottom: 4 }}>
            <OptionRow label={option.key === "bullEnabled" && modeOptions?.mariachiEnabled === "yes" ? "BULL autorisé avec les couleurs" : option.label}>{option.type === "toggle" ? <OptionToggle value={!!value} onChange={setValue} /> : option.type === "number" ? <input type="number" min={option.min} max={option.max} step={option.step || 1} value={value} onChange={(e) => setValue(Number(e.target.value))} style={{ width: 82, borderRadius: 10, border: "1px solid rgba(255,255,255,.14)", background: "rgba(0,0,0,.28)", color: "#fff", padding: "8px 9px", fontWeight: 900 }} /> : <OptionSelect value={value} options={option.options || []} onChange={option.key === 'mariachiEnabled' ? (v:any) => { setValue(v); if(v === 'yes') setModeOptions(prev => prev.mariachiMode ? prev : {...prev,mariachiMode:'fiesta',mariachiRotation:'families'}); } : setValue} />}</OptionRow>
            {option.help ? <div style={{ color: "#777f91", fontSize: 9.3, lineHeight: 1.35, padding: "0 4px 5px" }}>{option.help}</div> : null}
          </div>;
        })}
        {spec.id === "mexicain" && modeOptions?.mariachiEnabled === "yes" ? <div className="mex-mariachi-config" data-mariachi-config="1">
          <strong className="mex-mariachi-config-heading">🎺 MARIACHI · CONTRAT DE TIR</strong>
          <p className="mex-mariachi-config-help">Un contrat commun par RONDA. Pour alterner les secteurs, doubles, triples, couleurs et pairs/impairs, choisis FIESTA ou « Rotation des familles ». Sinon, seule la cible de la famille sélectionnée change.</p>
          <OptionRow label="Type de contrat"><OptionSelect value={modeOptions.mariachiMode || "multisectors"} options={[
            {value:"multisectors",label:"MULTISECTEURS"},{value:"doubles",label:"DOUBLES sur plusieurs secteurs"},
            {value:"triples",label:"TRIPLES sur plusieurs secteurs"},{value:"colors",label:"COULEURS de la cible"},
            {value:"parity",label:"PAIRS / IMPAIRS"},{value:"custom",label:"PERSONNALISÉ · critères combinés"},
            {value:"fiesta",label:"FIESTA · 5 familles, une différente à chaque RONDA"},
          ]} onChange={(v:any)=>setModeOptions((prev)=>({...prev,mariachiMode:v,mariachiRotation:v==="fiesta"?"families":"targets"}))}/></OptionRow>
          {modeOptions.mariachiMode === "fiesta" ? <p className="mex-mariachi-config-help">FIESTA alterne cinq familles sans répétition : MULTISECTEURS, DOUBLES, TRIPLES, COULEURS et PAIRS/IMPAIRS. La prochaine ronde change de contrat pour TOUS les joueurs.</p> : <OptionRow label="Changement de contrat"><OptionSelect value={modeOptions.mariachiRotation === "round" ? "families" : (modeOptions.mariachiRotation || (modeOptions.mariachiMode === "multisectors" ? "families" : "targets"))} options={[{value:"families",label:"FIESTA · familles différentes à chaque RONDA"},{value:"targets",label:"Même FAMILLE · renouveler les cibles"},{value:"fixed",label:"Même contrat pendant toute la partie"}]} onChange={(v:any)=>setModeOptions(prev=>({...prev,mariachiRotation:v}))}/></OptionRow>}
          {!["colors","parity"].includes(modeOptions.mariachiMode||"multisectors") ? <>
            <OptionRow label="Choix des secteurs"><OptionSelect value={modeOptions.mariachiPick || "random"} options={[{value:"random",label:"Tirage automatique"},{value:"manual",label:"Choix manuel"}]} onChange={(v:any)=>setModeOptions(prev=>({...prev,mariachiPick:v}))}/></OptionRow>
            {modeOptions.mariachiPick === "manual" ? <div className="mex-mariachi-select-numbers" role="group" aria-label="Secteurs MARIACHI sélectionnés">
              {Array.from({length:20},(_,i)=>i+1).map(n=>{
                const selected=mariachiSelectedNumbers(modeOptions.mariachiNumbers);
                return <button key={n} type="button" aria-pressed={selected.includes(n)} className={selected.includes(n)?"is-selected":""} onClick={()=>setModeOptions(prev=>{
                  const a=mariachiSelectedNumbers(prev.mariachiNumbers);return {...prev,mariachiNumbers:a.includes(n)?a.filter(x=>x!==n):[...a,n]};
                })}>{n}</button>;
              })}
            </div> : <OptionRow label="Nombre de secteurs"><OptionSelect value={Number(modeOptions.mariachiSegmentCount||3)} options={[2,3,4,5,6,7,8,9,10,12,15,20].map(n=>({value:n,label:`${n} secteurs`}))} onChange={(v:any)=>setModeOptions(prev=>({...prev,mariachiSegmentCount:Number(v)}))}/></OptionRow>}
          </> : null}
          {["multisectors","parity","colors","custom","fiesta"].includes(modeOptions.mariachiMode||"multisectors") ? <OptionRow label="Zones acceptées"><OptionSelect value={modeOptions.mariachiBeds || "all"} options={[
            {value:"all",label:"SIMPLES + DOUBLES + TRIPLES"},{value:"single",label:"SIMPLES uniquement"},
            {value:"double",label:"DOUBLES uniquement"},{value:"triple",label:"TRIPLES uniquement"},
            {value:"dt",label:"DOUBLES + TRIPLES"},
          ]} onChange={(v:any)=>setModeOptions(prev=>({...prev,mariachiBeds:v}))}/></OptionRow> : null}
          {["colors","custom","fiesta"].includes(modeOptions.mariachiMode) ? <div className="mex-mariachi-config-colors"><strong>Couleurs autorisées</strong><div>
            {([['RED','ROUGE'],['GREEN','VERT'],['BLACK','NOIR'],['WHITE','BLANC']] as const).map(([color,label])=>{
              const list=String(modeOptions.mariachiColors ?? 'RED,GREEN').split(',');
              return <button key={color} type="button" aria-pressed={list.includes(color)} className={list.includes(color)?'is-selected':''} onClick={()=>setModeOptions(prev=>{
                const current=String(prev.mariachiColors??'RED,GREEN').split(',');
                return {...prev,mariachiColors:(current.includes(color)?current.filter(c=>c!==color):[...current,color]).join(',')};
              })}>{label}</button>;
            })}
          </div></div> : null}
          {["parity","custom","fiesta"].includes(modeOptions.mariachiMode) ? <OptionRow label="Numéros"><OptionSelect value={modeOptions.mariachiParity || "even"} options={[{value:"even",label:"PAIRS"},{value:"odd",label:"IMPAIRS"},...(modeOptions.mariachiMode==='custom'?[{value:'all',label:'PAIRS et IMPAIRS'}]:[])]} onChange={(v:any)=>setModeOptions(prev=>({...prev,mariachiParity:v}))}/></OptionRow> : null}
          <div className="mex-mariachi-contract-preview"><strong>{(modeOptions.mariachiMode === "fiesta" || ["families","round"].includes(modeOptions.mariachiRotation) || (!modeOptions.mariachiRotation && modeOptions.mariachiMode === "multisectors")) ? "5 CONTRATS À VENIR · ROTATION DES FAMILLES" : "CONTRAT EXEMPLE"}</strong>
            {(modeOptions.mariachiMode === "fiesta" || ["families","round"].includes(modeOptions.mariachiRotation) || (!modeOptions.mariachiRotation && modeOptions.mariachiMode === "multisectors")) ? <><small>Ordre indicatif : le tirage réel des contrats est effectué au lancement de la partie.</small>{Array.from({length:5},(_,i)=>mariachiContract(modeOptions,"mariachi-preview",i)).map((example,i)=><span key={i}>Exemple {i+1} · {example.label} <small>({mariachiLegalDarts(example).length} impacts possibles)</small></span>)}</> : <><span>{mariachiPreview?.label}</span><small>{mariachiPreview ? mariachiLegalDarts(mariachiPreview).length : 0} impacts possibles · les autres valent 0</small></>}
          </div>
          {!mariachiValid ? <p role="alert" className="mex-mariachi-error">Contrat impossible : adapte les secteurs, les multiplicateurs ou les couleurs avant de jouer.</p> : null}
        </div> : null}
      </section> : null}

      <section data-mss-guide-section={spec.id === "mexicain" ? "1" : undefined} data-mss-guide-label={spec.id === "mexicain" ? "Lancer la partie" : undefined} data-mss-guide-order={spec.id === "mexicain" ? 5 : undefined} className="wave61-config-launch" style={{ ...card, borderColor: valid ? `${accent}66` : "rgba(255,255,255,.08)" }}>
        {!isQuick && spec.id !== "mexicain" ? <div style={{ color: "#aeb5c8", fontSize: 11, lineHeight: 1.55 }}><b style={{ color: "#fff" }}>{spec.label}</b> utilise désormais le moteur <b style={{ color: accent }}>{preset.label}</b>. La sauvegarde/reprise, l'Undo, les bots, le scoring par dart et l'écran de fin sont branchés dans le socle commun.</div> : null}
        <button disabled={!valid} onClick={start} style={{ width: "100%", minHeight: 48, marginTop: 12, borderRadius: 14, border: `1px solid ${valid ? accent : "rgba(255,255,255,.1)"}`, background: valid ? `linear-gradient(180deg,${accent}33,${accent}12)` : "rgba(255,255,255,.03)", color: valid ? "#fff" : "#5e6474", fontWeight: 1100, letterSpacing: .8 }}>{spec.id === "mexicain" ? "🇲🇽 ENTRER DANS L’ARÈNE" : isQuick ? "JOUER" : `LANCER ${spec.label}`}</button>
      </section>
    </div>
  </div>;
}
