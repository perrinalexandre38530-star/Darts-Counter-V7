// @ts-nocheck
// =============================================================
// BASEBALL DARTS — match complet, tableau, bots, undo, stats/history
// =============================================================

import React from "react";
import BackDot from "../components/BackDot";
import DartboardClickable from "../components/DartboardClickable";
import InfoDot from "../components/InfoDot";
import Keypad from "../components/Keypad";
import PageHeader from "../components/PageHeader";
import ProfileAvatar from "../components/ProfileAvatar";
import ProfileStarRing from "../components/ProfileStarRing";
import { useTheme } from "../contexts/ThemeContext";
import { useBaseballEngine } from "../hooks/useBaseballEngine";
import {
  BaseballEngine,
  type BaseballConfigPayload,
  type BaseballPlayerStats,
  type BaseballStanding,
  type BaseballTeamConfig,
} from "../lib/gameEngines/baseballEngine";
import tickerBaseball from "../assets/tickers/ticker_baseball.png";
import targetBg from "../assets/target_bg.png";

type UiDart = { v: number; mult: 1 | 2 | 3 };
const T = {
  bg: "#040710",
  panel: "var(--dc-card,#101827)",
  stroke: "var(--stroke,rgba(255,255,255,.105))",
  text: "var(--dc-text,#f8fafc)",
  soft: "var(--muted,rgba(226,232,240,.72))",
  cyan: "#42d6ff",
  gold: "#ffd76a",
  green: "#65efb4",
  red: "#ff667e",
  pink: "#ff63b8",
};

function playerName(profile: any) {
  return profile?.name || profile?.displayName || profile?.display_name || profile?.pseudo || "Joueur";
}

function isBot(profile: any, botIds: Set<string>) {
  return botIds.has(String(profile?.id || "")) || Boolean(profile?.isBot || profile?.bot || profile?.botLevel || profile?.kind === "bot");
}

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function emptyStats(): BaseballPlayerStats {
  return {
    darts: 0, visits: 0, hits: 0, targetHits: 0, misses: 0, wastedDarts: 0,
    singles: 0, doubles: 0, triples: 0, bulls: 0, dbulls: 0,
    runs: 0, rawRuns: 0, penalties: 0, penaltyRunsLost: 0,
    scorelessInnings: 0, bestInning: 0, bestDart: 0,
    attackVisits: 0, defenseVisits: 0, attackPower: 0, defensePower: 0,
    duelPoints: 0, runsPrevented: 0, bullAttackBonus: 0, bullDefenseDamage: 0,
    dbullAttackDoubles: 0, dbullDefenseHalves: 0, turnsLostOnMiss: 0,
  };
}

function dartLabel(dart: UiDart) {
  if (!dart || dart.v === 0) return "MISS";
  if (dart.v === 25) return dart.mult === 2 ? "BULL50" : "BULL25";
  return `${dart.mult === 3 ? "T" : dart.mult === 2 ? "D" : "S"}${dart.v}`;
}

function visitRuns(darts: UiDart[], target: number, bullMode: string = "off") {
  return (darts || []).reduce((total, dart) => {
    if (target === 25 && bullMode === "random" && dart.v === 25) return total + (dart.mult === 2 ? 5 : 3);
    if (target < 1 || target > 20 || dart.v !== target) return total;
    return total + (dart.mult === 3 ? 3 : dart.mult === 2 ? 2 : 1);
  }, 0);
}

function botAccuracy(level: string) {
  const normalized = String(level || "").toLowerCase();
  const numeric = Number.parseFloat(normalized.replace(",", "."));
  if (normalized.includes("hard") || normalized.includes("diffic") || normalized.includes("pro") || numeric >= 4) return .72;
  if (normalized.includes("easy") || normalized.includes("facile") || normalized.includes("debut") || normalized.includes("début") || (numeric > 0 && numeric <= 2)) return .36;
  return .54;
}

function truncateAtMiss(darts: UiDart[], missEndsTurn: boolean) {
  if (!missEndsTurn) return darts;
  const index = darts.findIndex((dart) => !dart || dart.v === 0);
  return index >= 0 ? darts.slice(0, index + 1) : darts;
}

function randomBotVisit(target: number, level: string, variant: string, bullMode: string, role: string, missEndsTurn: boolean): UiDart[] {
  const accuracy = botAccuracy(level);
  const darts = Array.from({ length: 3 }, () => {
    const missChance = variant === "attack_defense" ? .08 + (1 - accuracy) * .12 : .07 + (1 - accuracy) * .15;
    if (Math.random() < missChance) return { v: 0, mult: 1 as const };

    const specialBullAllowed = bullMode === "attack" ? role !== "defense" : bullMode === "defense" ? role === "defense" : false;
    if (specialBullAllowed && Math.random() < .12 + accuracy * .12) {
      return { v: 25, mult: Math.random() < .22 + accuracy * .24 ? 2 as const : 1 as const };
    }

    if (Math.random() > accuracy) {
      let value = 1 + Math.floor(Math.random() * 20);
      if (value === target) value = value === 20 ? 19 : value + 1;
      return { v: value, mult: 1 as const };
    }
    if (target === 25) return { v: 25, mult: Math.random() < accuracy * .35 ? 2 as const : 1 as const };
    const roll = Math.random();
    const mult: 1 | 2 | 3 = roll < accuracy * .2 ? 3 : roll < accuracy * .45 ? 2 : 1;
    return { v: target, mult };
  });
  return truncateAtMiss(darts, missEndsTurn);
}

function RulesContent({ config, primary = T.cyan, secondary = T.gold }: { config: BaseballConfigPayload; primary?: string; secondary?: string }) {
  const bullText = config.bullTargetMode === "defense"
    ? `Défense : BULL retire ${config.bullBonusPoints || 4} point(s) à l’adversaire ; DBULL divise son score par 2 avec arrondi supérieur.`
    : config.bullTargetMode === "attack"
      ? `Attaque : BULL ajoute ${config.bullBonusPoints || 4} point(s) à son score ; DBULL double son score courant.`
      : config.bullTargetMode === "random"
        ? "Tirage : le BULL peut devenir la cible d’une manche ; BULL = 3 runs et DBULL = 5 runs."
        : "Jamais : le BULL n’a pas d’effet spécial et n’entre pas dans le tirage.";
  return (
    <div style={{ display: "grid", gap: 11, fontSize: 13, lineHeight: 1.45 }}>
      {config.gameVariant === "attack_defense" ? (
        <>
          <div><strong style={{ color: primary }}>ATTAQUE / DÉFENSE</strong><br />En individuel, la confrontation est strictement 1 contre 1 : J1 attaque/J2 défend, puis J2 attaque/J1 défend sur exactement la même cible. Pour jouer à plusieurs, il faut passer par exactement 2 équipes de même taille.</div>
          <div><strong style={{ color: secondary }}>CALCUL SUR LA CIBLE</strong><br />Seules les touches sur la cible comptent : S=1, D=2, T=3. Toute autre valeur vaut 0. Exemple cible 20 : T20 + S1 + D5 = 3 en attaque ; D20 + MISS = 2 en défense ; l’attaquant marque 3 − 2 = 1 point. En équipes, tous les membres de l’équipe A attaquent d’abord face à leur vis-à-vis de B qui défendent, puis les rôles s’inversent. Chaque joueur attaque et défend une fois, et tous les points obtenus sont additionnés au score de l’équipe pour cette cible. Si BULL est tiré comme cible : BULL=3 et DBULL=5.</div>
        </>
      ) : (
        <>
          <div><strong style={{ color: primary }}>CIBLES</strong><br />Chaque manche tire une cible aléatoire parmi 1 à 20, sans répétition tant que possible. Le BULL ne rejoint la rotation que si cette option est choisie explicitement.</div>
          <div><strong style={{ color: secondary }}>RUNS</strong><br />Sur une cible numérique : Simple = 1, Double = 2, Triple = 3.</div>
        </>
      )}
      <div><strong style={{ color: T.green }}>FORMAT</strong><br />{config.innings} manches{config.extraInnings ? `, puis jusqu’à ${config.maxExtraInnings} manche${config.maxExtraInnings > 1 ? "s" : ""} supplémentaire${config.maxExtraInnings > 1 ? "s" : ""} si nécessaire` : " sans manche supplémentaire"}.</div>
      <div><strong style={{ color: primary }}>BULL / DBULL</strong><br />{bullText}</div>
      <div><strong style={{ color: T.pink }}>MISS</strong><br />{config.missEndsTurn !== false ? "Un MISS met immédiatement fin à la volée et passe au tour/rôle suivant." : "Un MISS vaut 0, mais la volée continue jusqu’à validation."}</div>
      {config.seventhInningRule === "halve_on_zero" ? <div><strong style={{ color: T.pink }}>7e MANCHE</strong><br />0 point pendant la 7e manche divise le score par deux.</div> : null}
      <div><strong style={{ color: primary }}>ANNULER</strong><br />Avec une volée vide, ANNULER restaure le passage précédent. Avec une volée en cours, il retire la dernière fléchette.</div>
    </div>
  );
}

function normalizeConfig(props: any): BaseballConfigPayload {
  const raw = props?.params?.config || props?.config || props?.params || {};
  return {
    mode: "baseball",
    participantMode: raw?.participantMode === "teams" ? "teams" : "players",
    players: Math.max(1, Number(raw?.players || raw?.selectedIds?.length || 2)),
    selectedIds: Array.isArray(raw?.selectedIds) ? raw.selectedIds.map(String) : [],
    playersList: Array.isArray(raw?.playersList) ? raw.playersList : [],
    teamConfigs: Array.isArray(raw?.teamConfigs) ? raw.teamConfigs : [],
    playerDartSets: raw?.playerDartSets || {},
    botIds: Array.isArray(raw?.botIds) ? raw.botIds.map(String) : [],
    botsEnabled: Boolean(raw?.botsEnabled),
    botLevel: raw?.botLevel === "easy" || raw?.botLevel === "hard" ? raw.botLevel : "normal",
    innings: Math.max(1, Math.min(20, Number(raw?.innings || raw?.rounds || 9))),
    extraInnings: raw?.extraInnings !== false,
    maxExtraInnings: Math.max(1, Number(raw?.maxExtraInnings || 3)),
    seventhInningRule: raw?.seventhInningRule === "halve_on_zero" ? "halve_on_zero" : "none",
    gameVariant: raw?.gameVariant === "attack_defense" ? "attack_defense" : "target",
    bullTargetMode: ["defense", "attack", "random"].includes(raw?.bullTargetMode) ? raw.bullTargetMode : "off",
    bullBonusPoints: Math.min(20, Math.max(1, Number(raw?.bullBonusPoints || 4) || 4)),
    missEndsTurn: raw?.missEndsTurn !== false,
    randomOrder: Boolean(raw?.randomOrder),
    scoreInputMethod: raw?.scoreInputMethod === "dartboard" ? "dartboard" : "keypad",
  };
}

export default function BaseballPlay(props: any) {
  const { theme } = useTheme();
  const config = React.useMemo(() => normalizeConfig(props), []);
  const store = props?.store;
  const go = props?.go ?? props?.setTab;
  const onFinish = props?.onFinish as ((record: any, options?: { navigate?: boolean }) => void) | undefined;

  const profiles = React.useMemo(() => {
    const fromPayload = Array.isArray(config.playersList) ? config.playersList : [];
    const resolved = typeof store?.resolveSelectedProfiles === "function" ? store.resolveSelectedProfiles(config.selectedIds || []) : [];
    const pool = [...fromPayload, ...(Array.isArray(resolved) ? resolved : []), ...(Array.isArray(store?.profiles) ? store.profiles : [])];
    const byId = new Map<string, any>();
    pool.forEach((profile: any) => {
      const id = String(profile?.id || profile?.profileId || "");
      if (id) byId.set(id, { ...(byId.get(id) || {}), ...profile, id, name: playerName(profile) });
    });
    const ordered = (config.selectedIds || []).map((id) => byId.get(String(id))).filter(Boolean);
    if (ordered.length) return ordered;
    return Array.from({ length: config.players }, (_, index) => ({ id: `p${index + 1}`, name: `Joueur ${index + 1}` }));
  }, [store, config.selectedIds, config.playersList, config.players]);

  const teamConfigs = React.useMemo<BaseballTeamConfig[]>(() => (config.teamConfigs || []).map((team: any, index: number) => ({
    id: String(team?.id || `team-${index + 1}`),
    name: String(team?.name || `Équipe ${index + 1}`),
    color: team?.color || [T.pink, T.gold, T.cyan, T.green][index % 4],
    logoDataUrl: team?.logoDataUrl || team?.logoUrl || null,
    playerIds: Array.isArray(team?.playerIds) ? team.playerIds.map(String) : [],
    isBotTeam: Boolean(team?.isBotTeam),
  })), [config.teamConfigs]);

  const rules = React.useMemo(() => ({
    mode: "baseball" as const,
    innings: config.innings,
    extraInnings: config.extraInnings,
    maxExtraInnings: config.maxExtraInnings,
    seventhInningRule: config.seventhInningRule,
    gameVariant: config.gameVariant,
    bullTargetMode: config.bullTargetMode,
    bullBonusPoints: config.bullBonusPoints,
    missEndsTurn: config.missEndsTurn,
    participantMode: config.participantMode,
  }), [config.innings, config.extraInnings, config.maxExtraInnings, config.seventhInningRule, config.gameVariant, config.bullTargetMode, config.bullBonusPoints, config.missEndsTurn, config.participantMode]);
  const { state, play, undo, reset, canUndo, isFinished } = useBaseballEngine(profiles as any, rules, teamConfigs);

  const [multiplier, setMultiplier] = React.useState<1 | 2 | 3>(1);
  const [throwDarts, setThrowDarts] = React.useState<UiDart[]>([]);
  const [showEnd, setShowEnd] = React.useState(false);
  const [botThinking, setBotThinking] = React.useState(false);
  const [showInningsModal, setShowInningsModal] = React.useState(false);
  const matchIdRef = React.useRef(`baseball-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const savedRef = React.useRef(new Set<string>());
  const lastBackRef = React.useRef(0);

  React.useEffect(() => { if (isFinished) setShowEnd(true); }, [isFinished]);

  const byId = React.useMemo(() => new Map(profiles.map((profile: any) => [String(profile.id), profile])), [profiles]);
  const teamById = React.useMemo(() => new Map(teamConfigs.map((team) => [team.id, team])), [teamConfigs]);
  const activePlayerId = state?.turnOrder?.[state.activePlayerIndex] || state?.players?.[state.activePlayerIndex]?.id;
  const activePlayer = state?.players?.find((player: any) => player.id === activePlayerId) || state?.players?.[0];
  const activeProfile = byId.get(String(activePlayer?.id || "")) || activePlayer;
  const activeStats = state?.statsByPlayer?.[String(activePlayer?.id || "")] || emptyStats();
  const activeTeamId = state?.teamByPlayer?.[String(activePlayer?.id || "")] || null;
  const activeTeam = activeTeamId ? teamById.get(activeTeamId) : null;
  const primary = theme?.primary || T.cyan;
  const secondary = theme?.accent1 || primary;
  const themeText = theme?.text || T.text;
  const themeSoft = theme?.textSoft || T.soft;
  const themeStroke = theme?.borderSoft || T.stroke;
  const accent = activeTeam?.color || primary;
  const botIds = React.useMemo(() => new Set((config.botIds || []).map(String)), [config.botIds]);

  React.useEffect(() => {
    if (!activeProfile || state.finished || !isBot(activeProfile, botIds)) {
      setBotThinking(false);
      return;
    }
    setBotThinking(true);
    const level = activeProfile?.botLevel || config.botLevel || "normal";
    const timer = window.setTimeout(() => {
      play(randomBotVisit(state.target, String(level), state.rules.gameVariant, state.rules.bullTargetMode, state.duelPhase || "classic", state.rules.missEndsTurn));
      setThrowDarts([]);
      setMultiplier(1);
      setBotThinking(false);
    }, 720);
    return () => window.clearTimeout(timer);
  }, [state.history.length, state.inning, state.duelPhase, state.duelPairIndex, state.finished, activePlayer?.id, botIds, config.botLevel]);

  function addDart(value: number, directMultiplier?: 1 | 2 | 3) {
    if (state.finished || botThinking || throwDarts.length >= 3) return;
    const mult = directMultiplier || multiplier;
    const normalized: UiDart = value === 25
      ? { v: 25, mult: mult === 2 ? 2 : 1 }
      : { v: Math.max(0, Math.min(20, Number(value) || 0)), mult };
    if (normalized.v === 0 && state.rules.missEndsTurn) {
      play([...throwDarts, normalized]);
      setThrowDarts([]);
      setMultiplier(1);
      return;
    }
    setThrowDarts((previous) => [...previous, normalized]);
    if (mult >= 2) setMultiplier(1);
  }

  function validateVisit() {
    if (!throwDarts.length || state.finished || botThinking) return;
    play(throwDarts);
    setThrowDarts([]);
    setMultiplier(1);
  }

  function cancelOrUndo() {
    if (botThinking) return;
    if (throwDarts.length) {
      setThrowDarts((previous) => previous.slice(0, -1));
      setMultiplier(1);
      return;
    }
    if (canUndo) {
      undo();
      setShowEnd(false);
      setMultiplier(1);
    }
  }

  function backToConfig() {
    const now = Date.now();
    if (now - lastBackRef.current < 350) return;
    lastBackRef.current = now;
    if (state.history.length && !state.finished && !window.confirm("Quitter cette partie de Baseball Darts en cours ?")) return;
    if (typeof go === "function") go("baseball_config", { ...config, launchMode: props?.params?.quickParty === true ? "quick" : "arcade", quickParty: props?.params?.quickParty === true });
  }

  function entityInningScore(standing: BaseballStanding, inning: number) {
    const base = standing.playerIds.reduce((total, id) => total + Number(state.inningScoresByPlayer[id]?.[inning] || 0), 0);
    return base + Number(state.inningAdjustmentsByEntity?.[standing.id]?.[inning] || 0);
  }

  function entityInningPlayed(standing: BaseballStanding, inning: number) {
    if (config.participantMode === "teams") {
      const hasAnyPlayerScore = standing.playerIds.some((id) => state.inningScoresByPlayer[id]?.[inning] !== undefined);
      const hasEntityAdjustment = state.inningAdjustmentsByEntity?.[standing.id]?.[inning] !== undefined;
      return hasAnyPlayerScore || hasEntityAdjustment;
    }
    return standing.playerIds.every((id) => state.inningScoresByPlayer[id]?.[inning] !== undefined);
  }

  function buildHistoryRecord() {
    const now = Date.now();
    const winnerEntityIds = new Set(state.winnerIds || []);
    const teams = (state.teams || []).map((team) => {
      const standing = state.standings.find((row) => row.id === team.id);
      return {
        ...team,
        players: team.playerIds,
        score: standing?.total || 0,
        runs: standing?.total || 0,
        winner: winnerEntityIds.has(team.id),
      };
    });
    const playerRows = state.players.map((player: any) => {
      const profile: any = byId.get(String(player.id)) || player;
      const stats = state.statsByPlayer[player.id] || emptyStats();
      const teamId = state.teamByPlayer[player.id] || null;
      const entityId = config.participantMode === "teams" ? teamId : player.id;
      const standing = state.standings.find((row) => row.id === entityId);
      const win = Boolean(entityId && winnerEntityIds.has(entityId));
      return {
        id: player.id,
        playerId: player.id,
        profileId: player.id,
        name: playerName(profile),
        avatarDataUrl: profile?.avatarDataUrl ?? profile?.avatarUrl ?? profile?.avatar ?? null,
        dartSetId: config.playerDartSets?.[player.id] ?? profile?.dartSetId ?? null,
        teamId,
        team: teamId,
        teamName: teamId ? teamById.get(teamId)?.name : null,
        win,
        winner: win,
        rank: standing?.rank || 1,
        score: config.participantMode === "players" ? (standing?.total || 0) : (state.totalsByPlayer[player.id] || 0),
        points: config.participantMode === "players" ? (standing?.total || 0) : (state.totalsByPlayer[player.id] || 0),
        runs: config.participantMode === "players" ? (standing?.total || 0) : (state.totalsByPlayer[player.id] || 0),
        rawRuns: stats.rawRuns,
        innings: { ...state.inningScoresByPlayer[player.id] },
        inningsPlayed: stats.visits,
        darts: stats.darts,
        dartsThrown: stats.darts,
        visits: stats.visits,
        hits: stats.hits,
        targetHits: stats.targetHits,
        validHits: stats.targetHits,
        misses: stats.misses,
        wastedDarts: stats.wastedDarts,
        singles: stats.singles,
        doubles: stats.doubles,
        triples: stats.triples,
        bulls: stats.bulls,
        dbulls: stats.dbulls,
        penalties: stats.penalties,
        penaltyRunsLost: stats.penaltyRunsLost,
        scorelessInnings: stats.scorelessInnings,
        bestInning: stats.bestInning,
        bestVisit: stats.bestInning,
        bestDart: stats.bestDart,
        attackVisits: stats.attackVisits,
        defenseVisits: stats.defenseVisits,
        attackPower: stats.attackPower,
        defensePower: stats.defensePower,
        duelPoints: stats.duelPoints,
        runsPrevented: stats.runsPrevented,
        bullAttackBonus: stats.bullAttackBonus,
        bullDefenseDamage: stats.bullDefenseDamage,
        dbullAttackDoubles: stats.dbullAttackDoubles,
        dbullDefenseHalves: stats.dbullDefenseHalves,
        turnsLostOnMiss: stats.turnsLostOnMiss,
        targetAccuracy: percent(stats.targetHits, stats.darts),
        rawStats: stats,
      };
    });
    const teamStatsRows = teams.map((team) => {
      const members = playerRows.filter((player) => String(player.teamId || "") === String(team.id));
      const standing = state.standings.find((row) => row.id === team.id);
      const darts = members.reduce((total, row) => total + Number(row.darts || 0), 0);
      const targetHits = members.reduce((total, row) => total + Number(row.targetHits || 0), 0);
      return {
        id: team.id,
        teamId: team.id,
        name: team.name,
        color: team.color,
        logoDataUrl: team.logoDataUrl || null,
        playerIds: [...team.playerIds],
        players: members.map((row) => row.playerId),
        winner: winnerEntityIds.has(team.id),
        rank: standing?.rank || 1,
        total: standing?.total || 0,
        points: standing?.total || 0,
        runs: standing?.total || 0,
        innings: members.reduce((acc, row) => {
          Object.entries(row.innings || {}).forEach(([key, value]) => { acc[key] = (acc[key] || 0) + Number(value || 0); });
          return acc;
        }, {} as any),
        darts,
        dartsThrown: darts,
        visits: members.reduce((total, row) => total + Number(row.visits || 0), 0),
        hits: members.reduce((total, row) => total + Number(row.hits || 0), 0),
        targetHits,
        misses: members.reduce((total, row) => total + Number(row.misses || 0), 0),
        wastedDarts: members.reduce((total, row) => total + Number(row.wastedDarts || 0), 0),
        singles: members.reduce((total, row) => total + Number(row.singles || 0), 0),
        doubles: members.reduce((total, row) => total + Number(row.doubles || 0), 0),
        triples: members.reduce((total, row) => total + Number(row.triples || 0), 0),
        bulls: members.reduce((total, row) => total + Number(row.bulls || 0), 0),
        dbulls: members.reduce((total, row) => total + Number(row.dbulls || 0), 0),
        penalties: members.reduce((total, row) => total + Number(row.penalties || 0), 0),
        penaltyRunsLost: members.reduce((total, row) => total + Number(row.penaltyRunsLost || 0), 0),
        rawRuns: members.reduce((total, row) => total + Number(row.rawRuns || 0), 0),
        bestInning: members.reduce((best, row) => Math.max(best, Number(row.bestInning || 0)), 0),
        bestDart: members.reduce((best, row) => Math.max(best, Number(row.bestDart || 0)), 0),
        attackVisits: members.reduce((total, row) => total + Number(row.attackVisits || 0), 0),
        defenseVisits: members.reduce((total, row) => total + Number(row.defenseVisits || 0), 0),
        attackPower: members.reduce((total, row) => total + Number(row.attackPower || 0), 0),
        defensePower: members.reduce((total, row) => total + Number(row.defensePower || 0), 0),
        duelPoints: members.reduce((total, row) => total + Number(row.duelPoints || 0), 0),
        runsPrevented: members.reduce((total, row) => total + Number(row.runsPrevented || 0), 0),
        bullAttackBonus: members.reduce((total, row) => total + Number(row.bullAttackBonus || 0), 0),
        bullDefenseDamage: members.reduce((total, row) => total + Number(row.bullDefenseDamage || 0), 0),
        dbullAttackDoubles: members.reduce((total, row) => total + Number(row.dbullAttackDoubles || 0), 0),
        dbullDefenseHalves: members.reduce((total, row) => total + Number(row.dbullDefenseHalves || 0), 0),
        turnsLostOnMiss: members.reduce((total, row) => total + Number(row.turnsLostOnMiss || 0), 0),
        targetAccuracy: percent(targetHits, darts),
      };
    });
    const winnerStanding = state.standings[0] || null;
    const winnerId = state.tied ? null : winnerStanding?.id || null;
    const summary = {
      kind: "baseball",
      mode: "baseball",
      sport: "darts",
      finished: true,
      participantMode: config.participantMode,
      gameVariant: state.rules.gameVariant,
      bullTargetMode: state.rules.bullTargetMode,
      winnerId,
      winnerIds: state.winnerIds,
      winnerName: state.tied ? "Égalité" : winnerStanding?.name || "—",
      tied: state.tied,
      innings: state.inning,
      regularInnings: state.rules.innings,
      extraInningsPlayed: Math.max(0, state.inning - state.rules.innings),
      targetSequence: [...state.targetSequence],
      duration: Math.max(0, now - state.startedAt),
      standings: state.standings,
      rankings: state.standings,
      players: playerRows,
      perPlayer: playerRows,
      teams: teamStatsRows,
      scoreLine: state.standings.map((standing) => `${standing.name} ${standing.total}`).join(" • "),
      game: { mode: "baseball", teams: teamStatsRows },
    };
    return {
      id: matchIdRef.current,
      matchId: matchIdRef.current,
      kind: "baseball",
      mode: "baseball",
      sport: "darts",
      status: "finished",
      createdAt: state.startedAt,
      updatedAt: now,
      winnerId,
      winnerIds: state.winnerIds,
      players: playerRows,
      teams: teamStatsRows,
      game: { mode: "baseball", teams: teamStatsRows },
      summary,
      payload: {
        kind: "baseball",
        mode: "baseball",
        sport: "darts",
        winnerId,
        winnerIds: state.winnerIds,
        tied: state.tied,
        config,
        rules: state.rules,
        players: playerRows,
        teams: teamStatsRows,
        summary,
        visits: state.history,
        visitHistory: state.history,
        state: {
          inning: state.inning,
          target: state.target,
          targetSequence: [...state.targetSequence],
          totalsByPlayer: state.totalsByPlayer,
          inningScoresByPlayer: state.inningScoresByPlayer,
          scoreAdjustmentsByEntity: state.scoreAdjustmentsByEntity,
          inningAdjustmentsByEntity: state.inningAdjustmentsByEntity,
          duelPhase: state.duelPhase,
          duelPairIndex: state.duelPairIndex,
          standings: state.standings,
          finishReason: state.finishReason,
        },
        stats: {
          sport: "darts",
          mode: "baseball",
          players: playerRows,
          teams: teamStatsRows,
          global: {
            duration: Math.max(0, now - state.startedAt),
            innings: state.inning,
            darts: playerRows.reduce((total, player) => total + player.dartsThrown, 0),
            runs: playerRows.reduce((total, player) => total + player.runs, 0),
            visits: state.history.length,
          },
        },
      },
    };
  }

  function persistFinished(navigate: boolean) {
    const id = matchIdRef.current;
    if (savedRef.current.has(id)) return;
    savedRef.current.add(id);
    onFinish?.(buildHistoryRecord(), { navigate });
  }

  function saveAndQuit() { persistFinished(true); }
  function saveAndReplay() {
    persistFinished(false);
    reset();
    matchIdRef.current = `baseball-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setThrowDarts([]);
    setMultiplier(1);
    setShowEnd(false);
  }

  const previewRuns = visitRuns(throwDarts, state.target, state.rules.bullTargetMode);
  const previewPower = visitRuns(throwDarts, state.target, state.rules.bullTargetMode);
  const shownInnings = Array.from({ length: Math.max(state.rules.innings, state.inning) }, (_, index) => index + 1);
  const currentDuel = state.rules.gameVariant === "attack_defense" ? BaseballEngine.getCurrentDuel(state) : null;
  const duelOpponentId = currentDuel
    ? (state.duelPhase === "defense" ? currentDuel.attackerId : currentDuel.defenderId)
    : null;
  const duelOpponent = duelOpponentId ? (byId.get(String(duelOpponentId)) || state.players.find((player: any) => player.id === duelOpponentId)) : null;
  const activeEntityIdForScore = config.participantMode === "teams" ? activeTeamId : activePlayer?.id;
  const activeStanding = state.standings.find((standing) => standing.id === activeEntityIdForScore);
  const activeScore = activeStanding?.total || 0;
  const specialBullInThrow = throwDarts.some((dart) => dart.v === 25) && (state.rules.bullTargetMode === "attack" || state.rules.bullTargetMode === "defense");
  const scoreBandRows = state.standings.slice(0, 2);
  const isTeamDuel = state.rules.gameVariant === "attack_defense" && config.participantMode === "teams";
  const duelPhaseColor = state.duelPhase === "defense" ? T.green : T.red;
  const teamAttackPressure = Math.max(0, Number(state.pendingAttackPower || 0));
  const inningChunks = React.useMemo(() => {
    const source = Array.from({ length: Math.max(shownInnings.length, 1) }, (_, index) => index + 1);
    const chunks: number[][] = [];
    for (let i = 0; i < source.length; i += 10) chunks.push(source.slice(i, i + 10));
    return chunks;
  }, [shownInnings.length]);

  return (
    <div style={{ minHeight: "100dvh", color: themeText, background: `radial-gradient(circle at 50% -5%, ${primary}22 0, ${theme?.bg || "#080c17"} 46%, #020309 100%)`, paddingBottom: 8, overflowX: "hidden" }}>
      <PageHeader tickerSrc={tickerBaseball} tickerAlt="BASEBALL DARTS" tickerBottomGap={10} left={<div style={{ marginLeft: 6 }}><BackDot onClick={backToConfig} color={primary} glow={`${primary}88`} title="Retour à la configuration" /></div>} right={<div style={{ marginRight: 6 }}><InfoDot title="Règles du Baseball Darts" color={secondary} glow={`${secondary}77`} content={<RulesContent config={config} primary={primary} secondary={secondary} />} /></div>} />

      <div style={{ padding: "10px 8px 8px", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
        <section style={{ ...panelStyle(), marginBottom: 6, padding: 0, overflow: "hidden", borderColor: `${primary}88`, boxShadow: `0 0 24px ${primary}20` }}>
          <div style={{ position: "relative", minHeight: 126, display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(128px,140px)", gap: 4, alignItems: "stretch", padding: "8px 10px" }}>
            <div style={{ position: "absolute", inset: 0, background: `linear-gradient(90deg, rgba(0,0,0,.36), rgba(0,0,0,.18) 36%, rgba(0,0,0,.10) 62%, rgba(0,0,0,.30))` }} />
            <div style={{ position: "absolute", left: -20, top: -4, bottom: -4, width: "24%", minWidth: 82, overflow: "hidden", opacity: .12, pointerEvents: "none" }}>
              <div style={{ position: "absolute", left: -16, top: 16, transform: "scale(1.22)", transformOrigin: "left top", filter: "saturate(.84)" }}>
                <ProfileAvatar profile={activeProfile as any} size={82} />
              </div>
            </div>
            {config.participantMode === "teams" && (activeTeam?.logoDataUrl || activeTeam?.logoUrl || activeTeam?.logo) ? <div style={{ position: "absolute", right: "calc(128px + 12px)", top: -4, bottom: -4, width: "24%", minWidth: 82, overflow: "hidden", opacity: .16, pointerEvents: "none" }}><div style={{ position: "absolute", right: -16, top: 16, transform: "scale(1.22)", transformOrigin: "right top", filter: "saturate(.92)" }}><img src={activeTeam.logoDataUrl || activeTeam.logoUrl || activeTeam.logo} alt="" style={{ width: 82, height: 82, borderRadius: "50%", objectFit: "cover", display: "block" }} /></div></div> : null}
            <div style={{ gridColumn: "1 / 2", position: "relative", zIndex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 0, textAlign: "center", padding: "2px 10px 2px 6px" }}>
              {botThinking ? <div style={{ color: accent, fontSize: 11.5, fontWeight: 1000, letterSpacing: 1, marginBottom: 2 }}>BOT EN RÉFLEXION</div> : null}
              <div style={{ color: activeTeam?.color || primary, fontSize: 14, fontWeight: 1000, letterSpacing: .8, lineHeight: 1.02, textAlign: "center", maxWidth: "100%", textTransform: "uppercase", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}>{playerName(activeProfile)}</div>
              <div style={{ marginTop: 6, color: "#ffcf57", fontSize: 64, fontWeight: 900, lineHeight: 1.02, textShadow: "0 4px 18px rgba(255,195,26,.25)" }}>{activeScore}</div>
              {state.rules.gameVariant === "attack_defense" ? <div style={{ marginTop: 4, color: state.duelPhase === "defense" ? T.green : T.red, fontSize: 8.5, fontWeight: 950, letterSpacing: .6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>{state.duelPhase === "defense" ? "DÉFENSE" : "ATTAQUE"}</div> : null}
            </div>
            <div style={{ gridColumn: "2 / 3", position: "relative", zIndex: 2, display: "flex", alignItems: "stretch", justifyContent: "center", minWidth: 0, overflow: "hidden", borderRadius: 18, background: "#050913", isolation: "isolate" }}>
              <div style={{ position: "absolute", inset: 0, borderRadius: 18, backgroundImage: `linear-gradient(180deg, rgba(4,8,16,.34), rgba(4,8,16,.62)), url(${targetBg})`, backgroundPosition: "center", backgroundSize: "cover", opacity: 1 }} />
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 42, borderTopLeftRadius: 18, borderBottomLeftRadius: 18, background: "linear-gradient(90deg, rgba(4,8,16,.98) 0%, rgba(4,8,16,.82) 42%, rgba(4,8,16,.28) 76%, rgba(4,8,16,0) 100%)", pointerEvents: "none" }} />
              <div style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 1, background: `linear-gradient(180deg, rgba(255,255,255,.02), ${secondary}66, rgba(255,255,255,.02))`, boxShadow: `0 0 12px ${secondary}22`, pointerEvents: "none" }} />
              <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 0, width: "100%", padding: "6px 4px" }}>
                <div style={{ color: themeSoft, fontSize: 10, fontWeight: 950, marginBottom: 4 }}>CIBLE</div>
                <div style={{ color: secondary, fontSize: state.target === 25 ? 22 : 44, lineHeight: 1, fontWeight: 1100, textShadow: `0 0 18px ${secondary}88` }}>{state.target === 25 ? "BULL" : state.target}</div>
                <div style={{ color: themeSoft, fontSize: 8.5, fontWeight: 900, marginTop: 6, letterSpacing: .4 }}>MANCHE {state.inning}{state.inning > state.rules.innings ? " EXTRA" : ""}</div>
              </div>
            </div>
          </div>
        </section>

        <section style={{ ...panelStyle(), marginBottom: 8, padding: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 4 }}>
            {state.rules.gameVariant === "attack_defense" ? (
              <>
                <MiniKpi label="POINTS" value={activeScore} color={accent} />
                <MiniKpi label={isTeamDuel ? (state.duelPhase === "defense" ? "À CONTRER" : "ATTAQUE CUM.") : "PUISS. ATT"} value={isTeamDuel ? teamAttackPressure : activeStats.attackPower} color={state.duelPhase === "defense" ? T.green : T.red} />
                <MiniKpi label="PUISS. DEF" value={activeStats.defensePower} color={T.green} />
                <MiniKpi label="BLOQUÉS" value={activeStats.runsPrevented} color={primary} />
              </>
            ) : (
              <>
                <MiniKpi label="RUNS" value={activeScore} color={accent} />
                <MiniKpi label="BEST" value={activeStats.bestInning} color={secondary} />
                <MiniKpi label="HITS CIBLE" value={activeStats.targetHits} color={T.green} />
                <MiniKpi label="PRÉCISION" value={`${percent(activeStats.targetHits, activeStats.darts)}%`} color={primary} />
              </>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4, marginTop: 4 }}>
            <MiniKpi compact label="DARTS" value={activeStats.darts} color={primary} />
            <MiniKpi compact label="SIMPLES" value={activeStats.singles} color={themeText} />
            <MiniKpi compact label="DOUBLES" value={activeStats.doubles} color="#31c9ef" />
            <MiniKpi compact label="TRIPLES" value={activeStats.triples} color="#c24cff" />
            <MiniKpi compact label="BULL" value={activeStats.bulls} color={T.green} />
            <MiniKpi compact label="DBULL" value={activeStats.dbulls} color={secondary} />
            <MiniKpi compact label="MISS" value={activeStats.misses} color={T.red} />
          </div>
        </section>

        <section style={{ ...panelStyle(), marginBottom: 8, padding: 10, overflow: "hidden" }}>
          <button type="button" onClick={() => setShowInningsModal(true)} style={{ position: "relative", width: "100%", minHeight: 88, borderRadius: 18, border: `1px solid ${themeStroke}`, overflow: "hidden", background: "rgba(255,255,255,.02)", padding: 0, cursor: "pointer", textAlign: "left" }}>
            {scoreBandRows[0] ? <BandBackdrop standing={scoreBandRows[0]} side="left" participantMode={config.participantMode} profilesById={byId} teamById={teamById} /> : null}
            {scoreBandRows[1] ? <BandBackdrop standing={scoreBandRows[1]} side="right" participantMode={config.participantMode} profilesById={byId} teamById={teamById} /> : null}
            <ScoreBandCenterFade />
            <div style={{ position: "absolute", right: 4, top: 4, width: 34, height: 34, borderRadius: 999, border: `1px solid ${primary}88`, background: "rgba(0,0,0,.26)", color: primary, display: "grid", placeItems: "center", fontSize: 16, fontWeight: 1000, zIndex: 2 }}>☰</div>
            <div style={{ position: "relative", zIndex: 2, minHeight: 88, display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8, padding: "10px 38px 10px 10px" }}>
              <BandEntity standing={scoreBandRows[0]} participantMode={config.participantMode} profilesById={byId} teamById={teamById} align="left" />
              <div style={{ color: "rgba(255,207,87,.9)", fontSize: 34, fontWeight: 1100, letterSpacing: 1, textShadow: `0 0 18px rgba(255,207,87,.28)`, whiteSpace: "nowrap", background: "transparent" }}>{scoreBandRows[0]?.total ?? 0} - {scoreBandRows[1]?.total ?? 0}</div>
              <BandEntity standing={scoreBandRows[1]} participantMode={config.participantMode} profilesById={byId} teamById={teamById} align="right" />
            </div>
          </button>

          {showInningsModal ? (
            <div role="dialog" aria-modal="true" onClick={() => setShowInningsModal(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.64)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
              <div onClick={(e) => e.stopPropagation()} style={{ ...panelStyle(), width: "min(760px, 100%)", maxHeight: "82vh", overflow: "hidden", borderRadius: 20, position: "relative" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: `1px solid ${themeStroke}`, gap: 10 }}>
                  <button type="button" onClick={() => setShowInningsModal(false)} style={{ width: 34, height: 34, borderRadius: 999, border: `1px solid ${primary}88`, background: "rgba(0,0,0,.30)", color: primary, fontWeight: 1000, cursor: "pointer", flex: "0 0 auto" }}>✕</button>
                  <div style={{ flex: 1, textAlign: "center", fontWeight: 1000, color: primary, letterSpacing: .8 }}>TABLEAU DES MANCHES</div>
                  <div style={{ width: 34, flex: "0 0 auto" }} />
                </div>
                <div style={{ padding: 12, overflowY: "auto", maxHeight: "calc(82vh - 56px)" }}>
                  <div style={{ ...panelStyle(), padding: 10, marginBottom: 12, borderRadius: 16, background: "rgba(255,255,255,.02)", position: "relative", overflow: "hidden" }}>
                    {scoreBandRows[0] ? <BandBackdrop standing={scoreBandRows[0]} side="left" participantMode={config.participantMode} profilesById={byId} teamById={teamById} /> : null}
                    {scoreBandRows[1] ? <BandBackdrop standing={scoreBandRows[1]} side="right" participantMode={config.participantMode} profilesById={byId} teamById={teamById} /> : null}
                    <ScoreBandCenterFade />
                    <div style={{ position: "relative", zIndex: 2, display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 10 }}>
                      <BandEntity standing={scoreBandRows[0]} participantMode={config.participantMode} profilesById={byId} teamById={teamById} align="left" compact />
                      <div style={{ color: "rgba(255,207,87,.95)", fontSize: 30, fontWeight: 1100, whiteSpace: "nowrap", textShadow: `0 0 16px rgba(255,207,87,.24)` }}>{scoreBandRows[0]?.total ?? 0} - {scoreBandRows[1]?.total ?? 0}</div>
                      <BandEntity standing={scoreBandRows[1]} participantMode={config.participantMode} profilesById={byId} teamById={teamById} align="right" compact />
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {inningChunks.map((chunk, blockIndex) => (
                      <div key={blockIndex} style={{ ...panelStyle(), padding: 0, overflow: "hidden", borderRadius: 16 }}>
                        <div style={{ padding: "8px 12px", borderBottom: `1px solid ${themeStroke}`, color: primary, fontWeight: 1000 }}>MANCHES {chunk[0]}–{chunk[chunk.length - 1]}</div>
                        <div style={{ overflowX: "auto" }} className="dc-scroll-thin">
                          <table style={{ width: "100%", minWidth: 320, borderCollapse: "collapse", fontSize: 10.5 }}>
                            <thead>
                              <tr style={{ background: `${primary}12`, color: primary }}>
                                <th style={{ ...thStyle(), minWidth: 74, width: 74, textAlign: "center", position: "sticky", left: 0, zIndex: 3, background: theme?.card || "#0d1421" }}>PROFIL</th>
                                {chunk.map((inning) => {
                                  const target = state.targetSequence?.[inning - 1];
                                  return <th key={inning} style={{ ...thStyle(), minWidth: 44, boxShadow: state.rules.gameVariant === "attack_defense" && inning === state.inning ? `inset 0 0 0 2px ${duelPhaseColor}` : "none", borderRadius: state.rules.gameVariant === "attack_defense" && inning === state.inning ? 6 : 0 }}><div style={{ fontSize: 8, opacity: .75 }}>M{inning}</div><div style={{ color: "rgba(255,255,255,.96)", fontSize: 10.5, marginTop: 1, fontWeight: 1000 }}>{target === 25 ? "BULL" : target || "—"}</div></th>;
                                })}
                              </tr>
                            </thead>
                            <tbody>
                              {state.standings.map((standing) => {
                                const activeEntityId = config.participantMode === "teams" ? activeTeamId : activePlayer?.id;
                                const active = standing.id === activeEntityId;
                                const color = config.participantMode === "teams" ? teamById.get(standing.id)?.color || primary : active ? accent : themeText;
                                return (
                                  <tr key={standing.id} style={{ background: active ? `${color}12` : "rgba(255,255,255,.018)" }}>
                                    <td style={{ ...tdStyle(), color, fontWeight: 1000, minWidth: 74, width: 74, padding: "4px 5px", borderLeft: active ? `3px solid ${color}` : "3px solid transparent", position: "sticky", left: 0, zIndex: 2, background: active ? `${color}14` : (theme?.card || "#0d1421") }}><StandingMedallion standing={standing} participantMode={config.participantMode} profilesById={byId} teamById={teamById} color={color} /></td>
                                    {chunk.map((inning) => {
                                      const value = entityInningScore(standing, inning);
                                      const played = entityInningPlayed(standing, inning);
                                      const currentRoleCell = state.rules.gameVariant === "attack_defense" && inning === state.inning && standing.id === activeEntityId;
                                      return <td key={inning} style={{ ...tdStyle(), color: played ? (value > 0 ? "rgba(255,255,255,.96)" : "rgba(255,255,255,.46)") : "rgba(255,255,255,.20)", fontWeight: value > 0 ? 1000 : 750, boxShadow: currentRoleCell ? `inset 0 0 0 2px ${duelPhaseColor}` : "none" }}>{played ? value : "·"}</td>;
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
        <section style={{ ...panelStyle(), padding: 8 }}>
          {config.scoreInputMethod === "dartboard" ? (
            <div style={{ padding: "2px 0 10px" }}>
              <DartboardClickable multiplier={multiplier} disabled={state.finished || botThinking || throwDarts.length >= 3} onHit={(segment, mult) => addDart(segment, mult)} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 8 }}>
                <ModeButton label="SIMPLE" color={T.green} active={multiplier === 1} onClick={() => setMultiplier(1)} disabled={state.finished || botThinking} />
                <ModeButton label="DOUBLE" color="#31c9ef" active={multiplier === 2} onClick={() => setMultiplier(2)} disabled={state.finished || botThinking} />
                <ModeButton label="TRIPLE" color="#c24cff" active={multiplier === 3} onClick={() => setMultiplier(3)} disabled={state.finished || botThinking} />
              </div>
              <VisitStrip darts={throwDarts} activeName={playerName(activeProfile)} runs={state.rules.gameVariant === "attack_defense" ? previewPower : previewRuns} valueLabel={state.rules.gameVariant === "attack_defense" ? "PUISS." : "R"} color={accent} botThinking={botThinking} specialBull={specialBullInThrow} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 7, marginTop: 9 }}>
                <ActionButton label="MISS" color={T.red} disabled={botThinking || state.finished} onClick={() => addDart(0, 1)} />
                <ActionButton label="ANNULER" color={secondary} disabled={botThinking || (!throwDarts.length && !canUndo)} onClick={cancelOrUndo} />
                <ActionButton label="VALIDER" color={T.green} disabled={botThinking || !throwDarts.length || state.finished} onClick={validateVisit} />
              </div>
            </div>
          ) : (
            <div style={{ opacity: botThinking ? .48 : 1, pointerEvents: botThinking || state.finished ? "none" : "auto" }}>
              <Keypad
                currentThrow={throwDarts as any}
                multiplier={multiplier}
                onSimple={() => setMultiplier(1)}
                onDouble={() => setMultiplier(2)}
                onTriple={() => setMultiplier(3)}
                onBackspace={() => setThrowDarts((previous) => previous.slice(0, -1))}
                onCancel={cancelOrUndo}
                onNumber={(number) => addDart(number)}
                onBull={(bull) => addDart(25, bull === 50 ? 2 : 1)}
                onValidate={validateVisit}
                hidePreview={false}
                centerSlot={<span style={{ display: "inline-block", minWidth: 56, textAlign: "center", padding: "8px 14px", borderRadius: 14, background: "rgba(255,187,51,.12)", border: "1px solid rgba(255,187,51,.4)", color: "#ffc63a", fontWeight: 900, fontSize: 22, lineHeight: 1, boxShadow: "0 0 16px rgba(255,170,0,.22)" }}>{state.rules.gameVariant === "attack_defense" ? previewPower : previewRuns}</span>}
              />
            </div>
          )}
        </section>
      </div>

      {showEnd && state.finished ? <EndModal state={state} profilesById={byId} teamById={teamById} primary={primary} secondary={secondary} onClose={() => setShowEnd(false)} onSave={saveAndQuit} onReplay={saveAndReplay} /> : null}
    </div>
  );
}

function panelStyle(): React.CSSProperties {
  return { borderRadius: 16, border: `1px solid ${T.stroke}`, background: "linear-gradient(180deg, rgba(255,255,255,.07), rgba(5,8,16,.72))", boxShadow: "0 10px 22px rgba(0,0,0,.24)", minWidth: 0, maxWidth: "100%", boxSizing: "border-box" };
}

function thStyle(): React.CSSProperties {
  return { padding: "6px 5px", borderBottom: `1px solid ${T.stroke}`, textAlign: "center", fontSize: 8.5, fontWeight: 1000, letterSpacing: .35 };
}

function tdStyle(): React.CSSProperties {
  return { padding: "6px 5px", borderBottom: "1px solid rgba(255,255,255,.055)", textAlign: "center" };
}

function MiniKpi({ label, value, color, compact = false }: { label: string; value: React.ReactNode; color: string; compact?: boolean }) {
  return <div style={{ padding: compact ? "5px 2px" : "6px 4px", borderRadius: compact ? 10 : 12, textAlign: "center", background: "rgba(255,255,255,.045)", border: `1px solid ${T.stroke}`, minWidth: 0 }}><div style={{ color: T.soft, fontSize: compact ? "clamp(6.2px,1.55vw,7.5px)" : 8.2, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</div><div style={{ color, fontSize: compact ? "clamp(10px,3.2vw,14px)" : 14.5, fontWeight: 1000, marginTop: compact ? 1 : 2, lineHeight: 1 }}>{value}</div></div>;
}


function bandEntitySource(standing: any, participantMode: string, profilesById: Map<string, any>, teamById: Map<string, BaseballTeamConfig>) {
  if (!standing) return { name: "—", image: null };
  if (participantMode === "teams") {
    const team = teamById.get(String(standing.id || ""));
    return { name: standing.name || team?.name || "Équipe", image: team?.logoDataUrl || team?.logoUrl || team?.logo || null, profile: null };
  }
  const playerId = String(standing?.playerIds?.[0] || standing?.id || "");
  const profile = profilesById.get(playerId) || { id: playerId, name: standing?.name || "Joueur" };
  return { name: playerName(profile), image: profile?.avatarDataUrl || profile?.avatarUrl || profile?.avatar || null, profile };
}

function BandBackdrop({ standing, side, participantMode, profilesById, teamById }: any) {
  const source = bandEntitySource(standing, participantMode, profilesById, teamById);
  if (!source?.image && !source?.profile) return null;
  const outward = -72;
  const fadeBg = side === "left"
    ? "linear-gradient(90deg, rgba(5,9,19,0) 0%, rgba(5,9,19,.02) 36%, rgba(5,9,19,.10) 58%, rgba(5,9,19,.26) 76%, rgba(5,9,19,.70) 100%)"
    : "linear-gradient(270deg, rgba(5,9,19,0) 0%, rgba(5,9,19,.02) 36%, rgba(5,9,19,.10) 58%, rgba(5,9,19,.26) 76%, rgba(5,9,19,.70) 100%)";
  const fadeMask = side === "left"
    ? "linear-gradient(90deg, rgba(0,0,0,1) 0%, rgba(0,0,0,.98) 34%, rgba(0,0,0,.88) 52%, rgba(0,0,0,.58) 74%, rgba(0,0,0,.18) 88%, rgba(0,0,0,0) 100%)"
    : "linear-gradient(270deg, rgba(0,0,0,1) 0%, rgba(0,0,0,.98) 34%, rgba(0,0,0,.88) 52%, rgba(0,0,0,.58) 74%, rgba(0,0,0,.18) 88%, rgba(0,0,0,0) 100%)";
  return (
    <div aria-hidden style={{ position: "absolute", top: 0, bottom: 0, [side]: 0, width: "54%", overflow: "hidden", opacity: .34, pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, WebkitMaskImage: fadeMask, maskImage: fadeMask, WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat" }}>
        <div style={{ position: "absolute", [side]: outward, top: -14, transform: `scale(2.54)`, transformOrigin: side === "left" ? "left center" : "right center", filter: "saturate(.94)" }}>
          {source.profile ? <ProfileAvatar profile={source.profile} size={82} /> : <img src={source.image} alt="" style={{ width: 82, height: 82, borderRadius: "50%", objectFit: "cover", display: "block" }} />}
        </div>
      </div>
      <div style={{ position: "absolute", inset: 0, background: fadeBg }} />
    </div>
  );
}

function ScoreBandCenterFade() {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: "50%",
        top: 0,
        bottom: 0,
        width: "42%",
        transform: "translateX(-50%)",
        pointerEvents: "none",
        zIndex: 1,
        background: [
          "radial-gradient(circle at center, rgba(7,12,22,.82) 0%, rgba(7,12,22,.72) 18%, rgba(7,12,22,.54) 34%, rgba(7,12,22,.28) 56%, rgba(7,12,22,0) 78%)",
          "linear-gradient(90deg, rgba(7,12,22,0) 0%, rgba(7,12,22,.10) 14%, rgba(7,12,22,.34) 28%, rgba(7,12,22,.62) 42%, rgba(7,12,22,.78) 50%, rgba(7,12,22,.62) 58%, rgba(7,12,22,.34) 72%, rgba(7,12,22,.10) 86%, rgba(7,12,22,0) 100%)"
        ].join(', '),
        filter: "blur(8px)",
      }}
    />
  );
}

function BandEntity({ standing, participantMode, profilesById, teamById, align = "left", compact = false }: any) {
  const source = bandEntitySource(standing, participantMode, profilesById, teamById);
  const teamColor = teamById.get(String(standing?.id || ""))?.color || T.cyan;
  const labelColor = participantMode === "teams" ? teamColor : T.text;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: align === "right" ? "flex-end" : "flex-start", minWidth: 0 }}>
      <div style={{ minWidth: 0, maxWidth: "100%", textAlign: align === "right" ? "right" : "left" }}>
        <div style={{ color: labelColor, fontSize: compact ? 8.5 : 9.5, fontWeight: 1000, lineHeight: 1.02, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textTransform: "uppercase", wordBreak: "break-word" }}>{source.name}</div>
      </div>
    </div>
  );
}


function StandingMedallion({ standing, participantMode, profilesById, teamById, color, compact = false }: any) {
  const title = standing?.name || "Participant";
  const badge = (
    <span style={{ position: "absolute", right: -3, bottom: -2, minWidth: compact ? 14 : 17, height: compact ? 14 : 17, padding: compact ? "0 3px" : "0 4px", display: "grid", placeItems: "center", borderRadius: 999, background: "#05070c", border: `1px solid ${color}`, color, fontSize: compact ? 7 : 8, fontWeight: 1100, boxShadow: `0 0 8px ${color}55` }}>
      {standing?.rank || 1}
    </span>
  );

  if (participantMode === "teams") {
    const team = teamById.get(String(standing?.id || ""));
    const logo = team?.logoDataUrl || team?.logoUrl || team?.logo || null;
    const initials = String(team?.name || standing?.name || "EQ").split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase();
    const box = compact ? 26 : 38;
    const inner = compact ? 24 : 36;
    return (
      <div title={title} aria-label={title} style={{ width: box, height: box, margin: compact ? "0" : "0 auto", position: "relative" }}>
        <div style={{ width: inner, height: inner, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", background: `${color}18`, border: `2px solid ${color}`, boxShadow: `0 0 10px ${color}44`, color, fontWeight: 1100, fontSize: compact ? 8 : 10 }}>
          {logo ? <img src={logo} alt={title} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : initials || "EQ"}
        </div>
        {badge}
      </div>
    );
  }

  const playerId = String(standing?.playerIds?.[0] || standing?.id || "");
  const profile = profilesById.get(playerId) || { id: playerId, name: title };
  const box = compact ? 26 : 40;
  const avatarSize = compact ? 20 : 32;
  const ringSize = compact ? 26 : 40;
  return (
    <div title={title} aria-label={title} style={{ width: box, height: box, margin: compact ? "0" : "0 auto", position: "relative" }}>
      <div style={{ position: "absolute", inset: compact ? 3 : 4 }}><ProfileAvatar profile={profile} size={avatarSize} /></div>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}><ProfileStarRing profile={profile} size={ringSize} glow /></div>
      {badge}
    </div>
  );
}

function ModeButton({ label, color, active, onClick, disabled }: any) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ minHeight: 42, borderRadius: 999, border: `1px solid ${active ? color : T.stroke}`, background: active ? `linear-gradient(180deg,${color}55,${color}18)` : "rgba(0,0,0,.24)", color: active ? "#fff" : color, fontWeight: 1000, letterSpacing: .6, boxShadow: active ? `0 0 18px ${color}55` : "none", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? .42 : 1 }}>{label}</button>;
}

function ActionButton({ label, color, disabled, onClick }: any) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ minHeight: 48, borderRadius: 999, border: `1px solid ${color}88`, background: disabled ? "rgba(255,255,255,.055)" : `linear-gradient(180deg,${color}88,${color}32)`, color: disabled ? "rgba(255,255,255,.4)" : "#fff", fontWeight: 1000, letterSpacing: 1, cursor: disabled ? "not-allowed" : "pointer", boxShadow: disabled ? "none" : `0 0 15px ${color}38` }}>{label}</button>;
}

function VisitStrip({ darts, activeName, runs, valueLabel = "R", color, botThinking, specialBull }: any) {
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 9, minHeight: 48, padding: "8px 10px", borderRadius: 15, border: `1px solid ${T.stroke}`, background: "rgba(0,0,0,.20)", marginTop: 9 }}><div style={{ minWidth: 0 }}><div style={{ fontSize: 10, color: T.soft, fontWeight: 900 }}>{botThinking ? "BOT EN RÉFLEXION" : `VOLÉE DE ${activeName}`}</div><div style={{ fontSize: 13, fontWeight: 1000, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{botThinking ? "…" : darts.length ? darts.map(dartLabel).join(" • ") : "—"}</div></div><div style={{ textAlign: "right" }}><div style={{ color, fontSize: 18, fontWeight: 1100, whiteSpace: "nowrap" }}>{valueLabel === "R" ? `+${runs} R` : `${valueLabel} ${runs}`}</div>{specialBull ? <div style={{ color: T.gold, fontSize: 8, fontWeight: 1000 }}>EFFET BULL</div> : null}</div></div>;
}


function EndModal({ state, profilesById, teamById, primary = T.cyan, secondary = T.gold, onClose, onSave, onReplay }: any) {
  const [tab, setTab] = React.useState<"overview" | "teams" | "players" | "momentum" | "innings">("overview");
  const winnerLabel = state.tied ? "ÉGALITÉ" : `${state.standings[0]?.name || "—"} GAGNE`;
  const scoreLabel = state.rules.gameVariant === "attack_defense" ? "POINTS" : "RUNS";
  const totalInnings = Math.max(Number(state.rules?.innings || 0), Number(state.inning || 0), Number(state.targetSequence?.length || 0));
  const innings = React.useMemo(() => Array.from({ length: totalInnings }, (_, index) => index + 1), [totalInnings]);

  const rows = React.useMemo(() => state.players.map((player: any) => ({
    player,
    profile: profilesById.get(String(player.id)) || player,
    team: state.teamByPlayer[player.id] ? teamById.get(state.teamByPlayer[player.id]) : null,
    stats: state.statsByPlayer[player.id] || emptyStats(),
    score: state.totalsByPlayer[player.id] || 0,
  })), [state.players, state.teamByPlayer, state.statsByPlayer, state.totalsByPlayer, profilesById, teamById]);

  const entityInningScore = React.useCallback((standing: any, inning: number) => {
    const memberIds = Array.isArray(standing?.playerIds) ? standing.playerIds : [];
    const base = memberIds.reduce((total: number, id: string) => total + Number(state.inningScoresByPlayer?.[id]?.[inning] || 0), 0);
    const adjust = Number(state.inningAdjustmentsByEntity?.[standing?.id]?.[inning] || 0);
    return base + adjust;
  }, [state.inningScoresByPlayer, state.inningAdjustmentsByEntity]);

  const teamRows = React.useMemo(() => (state.teams || []).map((team: any) => {
    const members = rows.filter((row: any) => String(row.team?.id || row.team?.teamId || "") === String(team.id));
    const standing = state.standings.find((row: any) => row.id === team.id);
    const darts = members.reduce((total: number, row: any) => total + Number(row.stats.darts || 0), 0);
    const targetHits = members.reduce((total: number, row: any) => total + Number(row.stats.targetHits || 0), 0);
    const visits = members.reduce((total: number, row: any) => total + Number(row.stats.visits || 0), 0);
    const misses = members.reduce((total: number, row: any) => total + Number(row.stats.misses || 0), 0);
    const rawRuns = members.reduce((total: number, row: any) => total + Number(row.stats.rawRuns || 0), 0);
    const scoreless = members.reduce((total: number, row: any) => total + Number(row.stats.scorelessInnings || 0), 0);
    const attackPower = members.reduce((total: number, row: any) => total + Number(row.stats.attackPower || 0), 0);
    const defensePower = members.reduce((total: number, row: any) => total + Number(row.stats.defensePower || 0), 0);
    const duelPoints = members.reduce((total: number, row: any) => total + Number(row.stats.duelPoints || 0), 0);
    const runsPrevented = members.reduce((total: number, row: any) => total + Number(row.stats.runsPrevented || 0), 0);
    const penalties = members.reduce((total: number, row: any) => total + Number(row.stats.penalties || 0), 0);
    const wastedDarts = members.reduce((total: number, row: any) => total + Number(row.stats.wastedDarts || 0), 0);
    const bullAttackBonus = members.reduce((total: number, row: any) => total + Number(row.stats.bullAttackBonus || 0), 0);
    const bullDefenseDamage = members.reduce((total: number, row: any) => total + Number(row.stats.bullDefenseDamage || 0), 0);
    const dbullAttackDoubles = members.reduce((total: number, row: any) => total + Number(row.stats.dbullAttackDoubles || 0), 0);
    const dbullDefenseHalves = members.reduce((total: number, row: any) => total + Number(row.stats.dbullDefenseHalves || 0), 0);
    const turnsLostOnMiss = members.reduce((total: number, row: any) => total + Number(row.stats.turnsLostOnMiss || 0), 0);
    return {
      team,
      standing,
      members,
      score: standing?.total || 0,
      darts,
      visits,
      targetHits,
      rawRuns,
      scoreless,
      wastedDarts,
      singles: members.reduce((total: number, row: any) => total + Number(row.stats.singles || 0), 0),
      doubles: members.reduce((total: number, row: any) => total + Number(row.stats.doubles || 0), 0),
      triples: members.reduce((total: number, row: any) => total + Number(row.stats.triples || 0), 0),
      bulls: members.reduce((total: number, row: any) => total + Number(row.stats.bulls || 0), 0),
      dbulls: members.reduce((total: number, row: any) => total + Number(row.stats.dbulls || 0), 0),
      misses,
      attackPower,
      defensePower,
      duelPoints,
      runsPrevented,
      bestInning: members.reduce((best: number, row: any) => Math.max(best, Number(row.stats.bestInning || 0)), 0),
      bestDart: members.reduce((best: number, row: any) => Math.max(best, Number(row.stats.bestDart || 0)), 0),
      penalties,
      penaltyRunsLost: members.reduce((total: number, row: any) => total + Number(row.stats.penaltyRunsLost || 0), 0),
      bullAttackBonus,
      bullDefenseDamage,
      dbullAttackDoubles,
      dbullDefenseHalves,
      turnsLostOnMiss,
      accuracy: percent(targetHits, darts),
      avgPerVisit: percent(standing?.total || 0, visits),
    };
  }), [state.teams, rows, state.standings]);

  const entityRows = React.useMemo(() => {
    if (state.rules.participantMode === "teams" && teamRows.length) {
      return teamRows.map((row: any) => ({
        id: row.team.id,
        name: row.team.name,
        color: row.team.color || primary,
        standing: row.standing || { id: row.team.id, name: row.team.name, total: row.score, playerIds: row.team.playerIds || [] },
        total: row.score,
        logoDataUrl: row.team.logoDataUrl || null,
        type: "team",
      }));
    }
    return rows.map((row: any) => ({
      id: row.player.id,
      name: playerName(row.profile),
      color: row.team?.color || primary,
      standing: { id: row.player.id, name: playerName(row.profile), total: row.score, playerIds: [row.player.id] },
      total: row.score,
      profile: row.profile,
      type: "player",
    }));
  }, [state.rules.participantMode, teamRows, rows, primary]);

  const momentum = React.useMemo(() => {
    const cumulative = new Map<string, number>();
    entityRows.forEach((entity: any) => cumulative.set(String(entity.id), 0));
    let previousLeader: string | null = null;
    let leadChanges = 0;
    let biggestGap = 0;
    let biggestGapLabel = "—";
    let bestInning = { inning: 0, totalDelta: 0, label: "—" };
    const frames = innings.map((inning) => {
      const deltas = entityRows.map((entity: any) => {
        const value = entityInningScore(entity.standing, inning);
        const total = (cumulative.get(String(entity.id)) || 0) + value;
        cumulative.set(String(entity.id), total);
        return { id: entity.id, name: entity.name, color: entity.color, delta: value, total, type: entity.type };
      });
      const sorted = [...deltas].sort((a: any, b: any) => b.total - a.total);
      const leader = sorted[0] || null;
      const runnerUp = sorted[1] || null;
      const gap = leader ? Math.max(0, Number(leader.total || 0) - Number(runnerUp?.total || 0)) : 0;
      if (leader && previousLeader && leader.id !== previousLeader) leadChanges += 1;
      previousLeader = leader?.id || previousLeader;
      if (gap > biggestGap) {
        biggestGap = gap;
        biggestGapLabel = leader ? `M${inning} • ${leader.name}` : "—";
      }
      const totalDelta = deltas.reduce((sum: number, row: any) => sum + Number(row.delta || 0), 0);
      if (totalDelta > bestInning.totalDelta) {
        bestInning = { inning, totalDelta, label: `M${inning}` };
      }
      return { inning, deltas, leader, gap, totalDelta };
    });
    return { frames, leadChanges, biggestGap, biggestGapLabel, bestInning };
  }, [entityRows, innings, entityInningScore]);

  const totalDarts = rows.reduce((total: number, row: any) => total + Number(row.stats.darts || 0), 0);
  const totalVisits = rows.reduce((total: number, row: any) => total + Number(row.stats.visits || 0), 0);
  const totalHits = rows.reduce((total: number, row: any) => total + Number(row.stats.targetHits || 0), 0);
  const totalPoints = state.standings.reduce((total: number, standing: any) => total + Number(standing.total || 0), 0);
  const totalMisses = rows.reduce((total: number, row: any) => total + Number(row.stats.misses || 0), 0);
  const totalBulls = rows.reduce((total: number, row: any) => total + Number(row.stats.bulls || 0), 0);
  const totalDBulls = rows.reduce((total: number, row: any) => total + Number(row.stats.dbulls || 0), 0);
  const totalAttack = rows.reduce((total: number, row: any) => total + Number(row.stats.attackPower || 0), 0);
  const totalDefense = rows.reduce((total: number, row: any) => total + Number(row.stats.defensePower || 0), 0);
  const totalBlocked = rows.reduce((total: number, row: any) => total + Number(row.stats.runsPrevented || 0), 0);
  const totalPenalties = rows.reduce((total: number, row: any) => total + Number(row.stats.penalties || 0), 0);
  const targetAccuracy = percent(totalHits, totalDarts);
  const extraInnings = Math.max(0, Number(state.inning || 0) - Number(state.rules?.innings || 0));
  const mvp = [...rows].sort((a: any, b: any) => {
    const byScore = Number(b.score || 0) - Number(a.score || 0);
    if (byScore) return byScore;
    const byTarget = Number(b.stats.targetHits || 0) - Number(a.stats.targetHits || 0);
    if (byTarget) return byTarget;
    return Number(b.stats.attackPower || 0) - Number(a.stats.attackPower || 0);
  })[0] || null;
  const bestAttacker = [...rows].sort((a: any, b: any) => Number(b.stats.attackPower || 0) - Number(a.stats.attackPower || 0))[0] || null;
  const bestDefender = [...rows].sort((a: any, b: any) => Number(b.stats.runsPrevented || 0) - Number(a.stats.runsPrevented || 0))[0] || null;
  const cleanest = [...rows].sort((a: any, b: any) => Number(a.stats.misses || 0) - Number(b.stats.misses || 0))[0] || null;

  const teamColumns: Array<[string, (row: any) => React.ReactNode]> = state.rules.gameVariant === "attack_defense" ? [
    ["Équipe", (row) => row.team?.name || "—"], ["Pts", (row) => row.score], ["P.Att", (row) => row.attackPower], ["P.Def", (row) => row.defensePower], ["Bloq.", (row) => row.runsPrevented],
    ["Darts", (row) => row.darts], ["Vis.", (row) => row.visits], ["Cible", (row) => row.targetHits], ["Préc.", (row) => `${row.accuracy}%`], ["Moy/vis", (row) => row.avgPerVisit],
    ["Bull+", (row) => row.bullAttackBonus], ["Bull-", (row) => row.bullDefenseDamage], ["DB+", (row) => row.dbullAttackDoubles], ["DB/2", (row) => row.dbullDefenseHalves],
    ["S", (row) => row.singles], ["D", (row) => row.doubles], ["T", (row) => row.triples], ["Bull", (row) => row.bulls], ["DB", (row) => row.dbulls], ["Miss", (row) => row.misses], ["Tours MISS", (row) => row.turnsLostOnMiss],
  ] : [
    ["Équipe", (row) => row.team?.name || "—"], ["Runs", (row) => row.score], ["Bruts", (row) => row.rawRuns], ["Best", (row) => row.bestInning], ["Best dart", (row) => row.bestDart],
    ["Cible", (row) => row.targetHits], ["Préc.", (row) => `${row.accuracy}%`], ["0 pt", (row) => row.scoreless], ["Pén.", (row) => row.penalties], ["Runs perdus", (row) => row.penaltyRunsLost],
    ["Darts", (row) => row.darts], ["Vis.", (row) => row.visits], ["Hors cible", (row) => row.wastedDarts], ["S", (row) => row.singles], ["D", (row) => row.doubles], ["T", (row) => row.triples], ["Bull", (row) => row.bulls], ["DB", (row) => row.dbulls], ["Miss", (row) => row.misses],
  ];

  const playerColumns: Array<[string, (row: any) => React.ReactNode]> = state.rules.gameVariant === "attack_defense" ? [
    ["Joueur", (row) => playerName(row.profile)], ["Équipe", (row) => row.team?.name || "—"], ["Pts", (row) => row.score],
    ["P.Att", (row) => row.stats.attackPower], ["P.Def", (row) => row.stats.defensePower], ["Bloq.", (row) => row.stats.runsPrevented], ["Duel", (row) => row.stats.duelPoints],
    ["Darts", (row) => row.stats.darts], ["Vis.", (row) => row.stats.visits], ["Cible", (row) => row.stats.targetHits], ["Préc.", (row) => `${percent(row.stats.targetHits, row.stats.darts)}%`],
    ["S", (row) => row.stats.singles], ["D", (row) => row.stats.doubles], ["T", (row) => row.stats.triples], ["Bull", (row) => row.stats.bulls], ["DB", (row) => row.stats.dbulls], ["Miss", (row) => row.stats.misses],
    ["Bull+", (row) => row.stats.bullAttackBonus], ["Bull-", (row) => row.stats.bullDefenseDamage], ["DB+", (row) => row.stats.dbullAttackDoubles], ["DB/2", (row) => row.stats.dbullDefenseHalves], ["Tours MISS", (row) => row.stats.turnsLostOnMiss],
  ] : [
    ["Joueur", (row) => playerName(row.profile)], ["Équipe", (row) => row.team?.name || "—"], ["Runs", (row) => row.score], ["Bruts", (row) => row.stats.rawRuns], ["Best", (row) => row.stats.bestInning],
    ["Best dart", (row) => row.stats.bestDart], ["Cible", (row) => row.stats.targetHits], ["Préc.", (row) => `${percent(row.stats.targetHits, row.stats.darts)}%`], ["0 pt", (row) => row.stats.scorelessInnings],
    ["Darts", (row) => row.stats.darts], ["Vis.", (row) => row.stats.visits], ["Hors cible", (row) => row.stats.wastedDarts], ["S", (row) => row.stats.singles], ["D", (row) => row.stats.doubles], ["T", (row) => row.stats.triples], ["Bull", (row) => row.stats.bulls], ["DB", (row) => row.stats.dbulls], ["Miss", (row) => row.stats.misses], ["Pén.", (row) => row.stats.penalties], ["Runs perdus", (row) => row.stats.penaltyRunsLost],
  ];

  function sectionTitle(label: string, color: string, right?: React.ReactNode) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}><div style={{ color, fontSize: 12.5, fontWeight: 1000, letterSpacing: .7 }}>{label}</div>{right}</div>;
  }

  function tabButton(id: "overview" | "teams" | "players" | "momentum" | "innings", label: string) {
    const active = tab === id;
    return <button type="button" onClick={() => setTab(id)} style={{ minHeight: 37, borderRadius: 999, padding: "0 14px", border: `1px solid ${active ? primary : T.stroke}`, background: active ? `linear-gradient(180deg,${primary}44,${primary}14)` : "rgba(255,255,255,.035)", color: active ? primary : T.text, fontWeight: 1000, cursor: "pointer", whiteSpace: "nowrap" }}>{label}</button>;
  }

  function statCard(label: string, value: React.ReactNode, color: string, sub?: React.ReactNode) {
    return (
      <div style={{ padding: 11, borderRadius: 15, border: `1px solid ${T.stroke}`, background: "rgba(255,255,255,.04)", minWidth: 0 }}>
        <div style={{ color: T.soft, fontSize: 10, fontWeight: 1000, letterSpacing: .4 }}>{label}</div>
        <div style={{ color, fontSize: 24, fontWeight: 1100, marginTop: 4, lineHeight: 1 }}>{value}</div>
        {sub ? <div style={{ color: T.soft, fontSize: 9.5, marginTop: 5 }}>{sub}</div> : null}
      </div>
    );
  }

  function topPlayerCard(title: string, row: any, accentColor: string, metricLabel: string, metricValue: React.ReactNode) {
    return (
      <div style={{ padding: 12, borderRadius: 16, border: `1px solid ${accentColor}66`, background: `linear-gradient(180deg,${accentColor}18,rgba(255,255,255,.03))`, minWidth: 0 }}>
        <div style={{ color: accentColor, fontSize: 10, fontWeight: 1000 }}>{title}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
          <div style={{ position: "relative", width: 38, height: 38, flex: "0 0 auto" }}>
            <div style={{ position: "absolute", inset: 3 }}><ProfileAvatar profile={row?.profile || { name: "—" }} size={32} /></div>
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}><ProfileStarRing profile={row?.profile || {}} size={38} glow /></div>
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ color: row?.team?.color || T.text, fontWeight: 1000, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row ? playerName(row.profile) : "—"}</div>
            <div style={{ color: T.soft, fontSize: 10 }}>{row?.team?.name || "Sans équipe"}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ color: accentColor, fontSize: 20, fontWeight: 1100, lineHeight: 1 }}>{metricValue}</div>
            <div style={{ color: T.soft, fontSize: 9 }}>{metricLabel}</div>
          </div>
        </div>
      </div>
    );
  }

  function renderTable(columns: Array<[string, (row: any) => React.ReactNode]>, data: any[], kind: "player" | "team") {
    const minWidth = Math.max(920, columns.length * 82);
    return (
      <div style={{ overflowX: "auto", borderRadius: 16, border: `1px solid ${T.stroke}` }}>
        <table style={{ width: "100%", minWidth, borderCollapse: "collapse", fontSize: 11.2 }}>
          <thead>
            <tr style={{ color: kind === "team" ? secondary : primary, background: kind === "team" ? `${secondary}12` : `${primary}12`, textAlign: "left" }}>
              {columns.map(([label]) => <th key={label} style={{ padding: "9px 8px", borderBottom: `1px solid ${T.stroke}`, whiteSpace: "nowrap" }}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((row: any) => (
              <tr key={kind === "team" ? row.team.id : row.player.id}>
                {columns.map(([label, read]) => <td key={label} style={{ padding: "9px 8px", borderBottom: "1px solid rgba(255,255,255,.06)", fontWeight: label === "Joueur" || label === "Équipe" ? 1000 : 800, color: label === "Équipe" ? row.team?.color || T.text : label === "Joueur" ? row.team?.color || T.text : T.text, whiteSpace: label === "Joueur" || label === "Équipe" ? "nowrap" : "normal" }}>{read(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderScoreRibbon(sourceStandingA: any, sourceStandingB: any) {
    if (!sourceStandingA || !sourceStandingB) return null;
    return (
      <div style={{ position: "relative", minHeight: 82, borderRadius: 18, overflow: "hidden", border: `1px solid ${T.stroke}`, background: "linear-gradient(90deg, rgba(10,18,34,.96), rgba(16,28,46,.94) 50%, rgba(10,18,34,.96))" }}>
        <BandBackdrop standing={sourceStandingA} side="left" participantMode={state.rules.participantMode} profilesById={profilesById} teamById={teamById} />
        <BandBackdrop standing={sourceStandingB} side="right" participantMode={state.rules.participantMode} profilesById={profilesById} teamById={teamById} />
        <ScoreBandCenterFade />
        <div style={{ position: "relative", zIndex: 2, display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 14, alignItems: "center", minHeight: 82, padding: "0 16px" }}>
          <div style={{ minWidth: 0 }}><div style={{ color: state.rules.participantMode === "teams" ? (teamById.get(String(sourceStandingA.id || ""))?.color || secondary) : T.text, fontSize: 14, fontWeight: 1000, textTransform: "uppercase", lineHeight: 1.05 }}>{sourceStandingA.name}</div></div>
          <div style={{ color: secondary, fontSize: 36, fontWeight: 1100, letterSpacing: 1.2, textShadow: `0 0 18px ${secondary}44` }}>{Number(sourceStandingA.total || 0)} <span style={{ opacity: .85 }}>–</span> {Number(sourceStandingB.total || 0)}</div>
          <div style={{ minWidth: 0, textAlign: "right" }}><div style={{ color: state.rules.participantMode === "teams" ? (teamById.get(String(sourceStandingB.id || ""))?.color || primary) : T.text, fontSize: 14, fontWeight: 1000, textTransform: "uppercase", lineHeight: 1.05 }}>{sourceStandingB.name}</div></div>
        </div>
      </div>
    );
  }

  function renderInningsTables() {
    const chunkSize = 10;
    const chunks = [] as number[][];
    for (let index = 0; index < innings.length; index += chunkSize) chunks.push(innings.slice(index, index + chunkSize));
    return (
      <div style={{ display: "grid", gap: 14 }}>
        {renderScoreRibbon(state.standings[0], state.standings[1])}
        {chunks.map((chunk, idx) => (
          <div key={idx} style={{ borderRadius: 18, border: `1px solid ${T.stroke}`, overflow: "hidden", background: "rgba(255,255,255,.03)" }}>
            <div style={{ padding: "10px 14px", color: primary, fontSize: 14, fontWeight: 1000, borderBottom: `1px solid ${T.stroke}` }}>MANCHES {chunk[0]}–{chunk[chunk.length - 1]}</div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 540, borderCollapse: "collapse", fontSize: 11.5 }}>
                <thead>
                  <tr style={{ background: `${primary}10`, color: primary }}>
                    <th style={{ padding: "9px 8px", borderBottom: `1px solid ${T.stroke}`, textAlign: "left", width: 120 }}>PROFIL</th>
                    {chunk.map((inning) => <th key={inning} style={{ padding: "9px 8px", borderBottom: `1px solid ${T.stroke}` }}>M{inning}</th>)}
                    <th style={{ padding: "9px 8px", borderBottom: `1px solid ${T.stroke}` }}>TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {entityRows.map((entity: any) => {
                    const source = bandEntitySource(entity.standing, state.rules.participantMode, profilesById, teamById);
                    return (
                      <tr key={entity.id}>
                        <td style={{ padding: "10px 8px", borderBottom: "1px solid rgba(255,255,255,.06)", fontWeight: 1000, color: entity.color, display: "flex", alignItems: "center", gap: 9 }}>
                          {state.rules.participantMode === "teams"
                            ? <div style={{ width: 28, height: 28, borderRadius: "50%", overflow: "hidden", border: `2px solid ${entity.color}`, boxShadow: `0 0 10px ${entity.color}33` }}>{source.image ? <img src={source.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}</div>
                            : <div style={{ position: "relative", width: 28, height: 28 }}><div style={{ position: "absolute", inset: 3 }}><ProfileAvatar profile={source.profile || {}} size={22} /></div><div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}><ProfileStarRing profile={source.profile || {}} size={28} glow /></div></div>}
                          <span>{source.name}</span>
                        </td>
                        {chunk.map((inning) => {
                          const value = entityInningScore(entity.standing, inning);
                          const active = Number(state.inning || 0) === inning;
                          return <td key={inning} style={{ padding: "10px 8px", borderBottom: "1px solid rgba(255,255,255,.06)", textAlign: "center", color: Number(value || 0) > 0 ? T.text : "rgba(255,255,255,.28)", fontWeight: Number(value || 0) > 0 ? 1000 : 700, outline: active ? `2px solid ${state.duelPhase === "defense" ? T.green : T.red}` : "none", outlineOffset: active ? -2 : 0 }}>{Number(value || 0) > 0 || state.inning > inning ? Number(value || 0) : "·"}</td>;
                        })}
                        <td style={{ padding: "10px 8px", borderBottom: "1px solid rgba(255,255,255,.06)", textAlign: "center", color: secondary, fontWeight: 1100 }}>{Number(entity.total || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    );
  }

  function renderOverview() {
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 9 }}>
          {state.standings.map((standing: BaseballStanding) => <div key={standing.id} style={{ padding: 12, borderRadius: 16, textAlign: "center", border: `1px solid ${standing.rank === 1 ? secondary : T.stroke}`, background: standing.rank === 1 ? `${secondary}18` : "rgba(255,255,255,.035)" }}><div style={{ color: standing.rank === 1 ? secondary : T.soft, fontSize: 10, fontWeight: 1000 }}>{standing.rank}. {standing.name}</div><div style={{ fontSize: 30, fontWeight: 1100, marginTop: 3 }}>{standing.total}</div><div style={{ color: T.soft, fontSize: 9 }}>{scoreLabel}</div></div>)}
        </div>

        {sectionTitle("PAGE D’ACCUEIL DU MATCH", primary)}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(122px,1fr))", gap: 9 }}>
          {statCard(scoreLabel, totalPoints, secondary, `${state.inning} manche${state.inning > 1 ? "s" : ""}`)}
          {statCard("Darts", totalDarts, primary, `${totalVisits} visites`)}
          {statCard("Précision cible", `${targetAccuracy}%`, T.green, `${totalHits} touches cibles`)}
          {statCard("Momentum", momentum.leadChanges, T.pink, momentum.leadChanges ? "changements de leader" : "aucun renversement")}
          {state.rules.gameVariant === "attack_defense" ? statCard("P.Att cumulé", totalAttack, secondary, "puissance d’attaque") : statCard("Bull / DB", `${totalBulls} / ${totalDBulls}`, T.gold, "bonus spéciaux")}
          {state.rules.gameVariant === "attack_defense" ? statCard("Bloqués", totalBlocked, T.green, `${totalDefense} défense cumulée`) : statCard("Miss", totalMisses, T.red, `${totalPenalties} pénalité${totalPenalties > 1 ? "s" : ""}`)}
          {statCard("Écart max", momentum.biggestGap, T.cyan, momentum.biggestGapLabel)}
          {statCard("Extra manches", extraInnings, extraInnings ? T.gold : T.soft, extraInnings ? "prolongation jouée" : "aucune")}
        </div>

        {sectionTitle("TOPS DU MATCH", secondary)}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
          {topPlayerCard("MVP", mvp, secondary, scoreLabel, mvp?.score ?? 0)}
          {topPlayerCard("MEILLEURE ATTAQUE", bestAttacker, T.red, "P.Att", bestAttacker?.stats?.attackPower ?? bestAttacker?.score ?? 0)}
          {topPlayerCard("MEILLEURE DÉFENSE", bestDefender, T.green, state.rules.gameVariant === "attack_defense" ? "Bloqués" : "Miss", state.rules.gameVariant === "attack_defense" ? (bestDefender?.stats?.runsPrevented ?? 0) : (cleanest?.stats?.misses ?? 0))}
        </div>

        {state.rules.participantMode === "teams" && teamRows.length ? <>
          {sectionTitle("RÉSUMÉ ÉQUIPES", secondary)}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
            {teamRows.map((row: any) => <div key={row.team.id} style={{ padding: 12, borderRadius: 16, border: `1px solid ${(row.team?.color || primary)}66`, background: "rgba(255,255,255,.035)" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}><div style={{ minWidth: 0 }}><div style={{ color: row.team?.color || secondary, fontSize: 13, fontWeight: 1000, textTransform: "uppercase" }}>{row.team?.name}</div><div style={{ color: T.soft, fontSize: 10 }}>{row.members.length} joueur{row.members.length > 1 ? "s" : ""}</div></div><div style={{ color: secondary, fontSize: 26, fontWeight: 1100 }}>{row.score}</div></div><div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 7, marginTop: 9 }}>{MiniKpi({ label: scoreLabel, value: row.score, color: secondary, compact: true })}{MiniKpi({ label: "Préc.", value: `${row.accuracy}%`, color: T.green, compact: true })}{MiniKpi({ label: "Darts", value: row.darts, color: primary, compact: true })}{MiniKpi({ label: state.rules.gameVariant === "attack_defense" ? "P.Att" : "Best", value: state.rules.gameVariant === "attack_defense" ? row.attackPower : row.bestInning, color: T.gold, compact: true })}{MiniKpi({ label: state.rules.gameVariant === "attack_defense" ? "Bloq." : "0 pt", value: state.rules.gameVariant === "attack_defense" ? row.runsPrevented : row.scoreless, color: T.red, compact: true })}{MiniKpi({ label: "Bull/DB", value: `${row.bulls}/${row.dbulls}`, color: T.cyan, compact: true })}</div></div>)}
          </div>
        </> : null}
      </div>
    );
  }

  function renderMomentum() {
    return (
      <div style={{ display: "grid", gap: 14 }}>
        {sectionTitle("MOMENTUM & FRISE DE MANCHES", primary, <div style={{ color: T.soft, fontSize: 10 }}>inspiré du tableau Babyfoot • lecture par manche</div>)}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 9 }}>
          {statCard("Leader changes", momentum.leadChanges, T.pink, "changements de leader")}
          {statCard("Écart maximal", momentum.biggestGap, secondary, momentum.biggestGapLabel)}
          {statCard("Meilleure manche", momentum.bestInning.label, T.green, `+${momentum.bestInning.totalDelta} au total`)}
          {statCard("Extra manches", extraInnings, extraInnings ? T.gold : T.soft, extraInnings ? "prolongation" : "aucune")}
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          {momentum.frames.map((frame: any) => (
            <div key={frame.inning} style={{ borderRadius: 16, border: `1px solid ${T.stroke}`, background: "rgba(255,255,255,.03)", padding: 11 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 7 }}>
                <div style={{ color: primary, fontWeight: 1000 }}>MANCHE {frame.inning}</div>
                <div style={{ color: T.soft, fontSize: 10 }}>{frame.leader ? `Leader : ${frame.leader.name} • écart ${frame.gap}` : ""}</div>
              </div>
              <div style={{ display: "grid", gap: 7 }}>
                {frame.deltas.map((item: any) => (
                  <div key={item.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 10, alignItems: "center" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: item.color, fontWeight: 1000, fontSize: 12.5, textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
                      <div style={{ marginTop: 5, height: 8, borderRadius: 999, background: "rgba(255,255,255,.06)", overflow: "hidden" }}><div style={{ width: `${Math.max(4, Math.min(100, (item.total / Math.max(1, state.standings[0]?.total || item.total || 1)) * 100))}%`, height: "100%", borderRadius: 999, background: `linear-gradient(90deg, ${item.color}aa, ${item.color}44)` }} /></div>
                    </div>
                    <div style={{ color: T.soft, fontSize: 10, minWidth: 66, textAlign: "right" }}>M{frame.inning}: <span style={{ color: item.delta > 0 ? secondary : T.soft, fontWeight: 1000 }}>{item.delta}</span></div>
                    <div style={{ color: secondary, fontSize: 20, fontWeight: 1100, minWidth: 34, textAlign: "right" }}>{item.total}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", padding: 14, background: "rgba(0,0,0,.78)", backdropFilter: "blur(8px)" }}>
      <div onClick={(event) => event.stopPropagation()} style={{ width: "min(960px,96vw)", maxHeight: "89dvh", overflowY: "auto", borderRadius: 22, padding: 15, color: T.text, background: "linear-gradient(180deg,#16283d,#070a12)", border: `1px solid ${state.tied ? primary : secondary}99`, boxShadow: `0 0 34px ${state.tied ? primary : secondary}30` }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: T.soft, fontWeight: 1000, letterSpacing: 1.3 }}>APERÇU • FIN DU BASEBALL • {state.inning} MANCHE{state.inning > 1 ? "S" : ""}</div>
          <div style={{ marginTop: 4, fontSize: 26, fontWeight: 1000, color: state.tied ? primary : secondary, textShadow: "0 0 14px currentColor" }}>{winnerLabel}</div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", margin: "14px 0 16px" }}>
          {tabButton("overview", "ACCUEIL")}
          {state.rules.participantMode === "teams" ? tabButton("teams", "ÉQUIPES") : null}
          {tabButton("players", "JOUEURS")}
          {tabButton("momentum", "MOMENTUM")}
          {tabButton("innings", "MANCHES")}
        </div>

        {tab === "overview" ? renderOverview() : null}
        {tab === "teams" && state.rules.participantMode === "teams" ? <div style={{ display: "grid", gap: 12 }}><div>{sectionTitle("STATISTIQUES ÉQUIPES", secondary, <div style={{ color: T.soft, fontSize: 10 }}>{teamRows.length} équipe{teamRows.length > 1 ? "s" : ""}</div>)}</div>{renderTable(teamColumns, teamRows, "team")}</div> : null}
        {tab === "players" ? <div style={{ display: "grid", gap: 12 }}><div>{sectionTitle("STATISTIQUES JOUEURS", primary, <div style={{ color: T.soft, fontSize: 10 }}>{rows.length} joueur{rows.length > 1 ? "s" : ""}</div>)}</div>{renderTable(playerColumns, rows, "player")}</div> : null}
        {tab === "momentum" ? renderMomentum() : null}
        {tab === "innings" ? renderInningsTables() : null}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, marginTop: 16 }}>
          <ActionButton label="SAUVER & QUITTER" color={T.red} onClick={onSave} disabled={false} />
          <ActionButton label="SAUVER & REJOUER" color={T.green} onClick={onReplay} disabled={false} />
        </div>
        <button type="button" onClick={() => setTab("innings")} style={{ width: "100%", minHeight: 42, marginTop: 9, borderRadius: 999, border: `1px solid ${T.stroke}`, background: "rgba(255,255,255,.04)", color: T.soft, fontWeight: 900 }}>REVOIR LE TABLEAU DES MANCHES</button>
      </div>
    </div>
  );
}
