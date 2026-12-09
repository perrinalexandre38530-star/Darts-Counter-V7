import { getGameSlot, setGameSlot, removeGameSlot } from "../../lib/gameSlotStorage";
import React from "react";
import "./tossitResponsive.css";
import TossitConfigV2, { AwenaConfigMedallion } from "./TossitConfigV2";
import type { TossitSetupStyle } from "./tossitConfigPreset";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import BackDot from "../../components/BackDot";
import InfoDot from "../../components/InfoDot";
import { History } from "../../lib/history";
import { scopedStorageKey } from "../../lib/storage";
import { encodeTossitDraft, decodeTossitDraft } from "./tossitDraft";
import { PageAdBanner } from "../../monetization/AdSlot";
import { previewBorderRound, previewThiefRound, previewChoreRound } from "./tossitScoringPreview";
import { previewReachTurn, previewRainbowTurn, previewBottleRound } from "./tossitCreativePreview";
import {
  TOSSIT_MODES, TOSSIT_PLANNED, TOSSIT_COLORS, applyTossitAction, newTossitGame, summaryForTossit, undoTossitAction,
  type TossitMode, type TossitPlayer, type TossitState, type RiverLanding, type CornholeLanding, type ThiefCopCapture, TOSSIT_CHORES, type ChoreThrow,
} from "./tossitEngine";
import tickerMenu from "../../assets/tickers/ticker_tossit_games.webp";
import tickerClassic from "../../assets/tickers/ticker_tossit_classic.webp";
import tickerSpeed from "../../assets/tickers/ticker_tossit_speed.webp";
import tickerTarget from "../../assets/tickers/ticker_tossit_target.webp";
import tickerBattle from "../../assets/tickers/ticker_tossit_battle.webp";
import tickerSniper from "../../assets/tickers/ticker_tossit_sniper.webp";
import tickerConquest from "../../assets/tickers/ticker_tossit_conquest.webp";
import tickerRiver from "../../assets/tickers/ticker_tossit_river.webp";
import tickerRiverFr from "../../assets/tickers/ticker_tossit_river_fr.webp";
import tickerRiverEn from "../../assets/tickers/ticker_tossit_river_en.webp";
import tickerCornhole from "../../assets/tickers/ticker_tossit_cornhole.webp";
import tickerCornholeFr from "../../assets/tickers/ticker_tossit_cornhole_fr.webp";
import tickerCornholeEn from "../../assets/tickers/ticker_tossit_cornhole_en.webp";
import tickerGoalkeeper from "../../assets/tickers/ticker_tossit_goalkeeper.webp";
import tickerGoalkeeperFr from "../../assets/tickers/ticker_tossit_goalkeeper_fr.webp";
import tickerGoalkeeperEn from "../../assets/tickers/ticker_tossit_goalkeeper_en.webp";
import tickerFootballPitch from "../../assets/tickers/ticker_tossit_football_pitch.webp";
import tickerFootballPitchFr from "../../assets/tickers/ticker_tossit_football_pitch_fr.webp";
import tickerFootballPitchEn from "../../assets/tickers/ticker_tossit_football_pitch_en.webp";
import tickerThiefCop from "../../assets/tickers/ticker_tossit_thief_cop.webp";
import tickerThiefCopFr from "../../assets/tickers/ticker_tossit_thief_cop_fr.webp";
import tickerThiefCopEn from "../../assets/tickers/ticker_tossit_thief_cop_en.webp";
import tickerReach from "../../assets/tickers/ticker_tossit_reach.webp";
import tickerReachFr from "../../assets/tickers/ticker_tossit_reach_fr.webp";
import tickerReachEn from "../../assets/tickers/ticker_tossit_reach_en.webp";
import tickerRainbow from "../../assets/tickers/ticker_tossit_rainbow.webp";
import tickerRainbowFr from "../../assets/tickers/ticker_tossit_rainbow_fr.webp";
import tickerRainbowEn from "../../assets/tickers/ticker_tossit_rainbow_en.webp";
import menuDecor from "../../assets/tossit/tossit_menu_decor.webp";
import tickerChores from "../../assets/tickers/ticker_tossit_chores.webp";
import tickerChoresFr from "../../assets/tickers/ticker_tossit_chores_fr.webp";
import tickerChoresEn from "../../assets/tickers/ticker_tossit_chores_en.webp";
import tickerBottle from "../../assets/tickers/ticker_tossit_bottle.webp";
import tickerBottleFr from "../../assets/tickers/ticker_tossit_bottle_fr.webp";
import tickerBottleEn from "../../assets/tickers/ticker_tossit_bottle_en.webp";

const ART: Record<TossitMode | "games", string> = { games: tickerMenu, classic: tickerClassic, speed: tickerSpeed, target: tickerTarget, duel: tickerMenu, border: tickerTarget, tictac: tickerTarget, battle: tickerBattle, sniper: tickerSniper, conquest: tickerConquest, river: tickerRiver, cornhole: tickerCornhole, goalkeeper: tickerGoalkeeper, football_pitch: tickerFootballPitch, thief_cop: tickerThiefCop, reach: tickerReach, rainbow: tickerRainbow, chores: tickerChores, bottle: tickerBottle };
const TOSSIT_I18N_ART: Partial<Record<TossitMode, { fr: string; en: string }>> = {
  river: { fr: tickerRiverFr, en: tickerRiverEn },
  cornhole: { fr: tickerCornholeFr, en: tickerCornholeEn },
  goalkeeper: { fr: tickerGoalkeeperFr, en: tickerGoalkeeperEn },
  football_pitch: { fr: tickerFootballPitchFr, en: tickerFootballPitchEn },
  thief_cop: { fr: tickerThiefCopFr, en: tickerThiefCopEn },
  reach: { fr: tickerReachFr, en: tickerReachEn },
  rainbow: { fr: tickerRainbowFr, en: tickerRainbowEn },
  chores: { fr: tickerChoresFr, en: tickerChoresEn },
  bottle: { fr: tickerBottleFr, en: tickerBottleEn },
};
function tickerForTossit(mode: TossitMode | "games", lang: string) {
  return mode === "games" ? ART.games : (TOSSIT_I18N_ART[mode]?.[String(lang || "fr").startsWith("fr") ? "fr" : "en"] ?? ART[mode]);
}
const ACCENT = "#48E7CF";
const rulesUrl = "https://tossit.game/pages/how-to-play";
const MSS_MODES = new Set<TossitMode>(["battle", "conquest", "football_pitch", "thief_cop", "reach", "rainbow", "chores", "bottle"]);
function modeVisualCategory(mode: TossitMode, tr: (fr: string, en: string) => string) {
  if (["classic", "speed", "target", "duel", "border", "tictac"].includes(mode)) return tr("ESSENTIEL", "ESSENTIAL");
  if (["battle", "sniper", "conquest", "thief_cop"].includes(mode)) return tr("VERSUS", "VERSUS");
  if (["river", "cornhole", "goalkeeper", "football_pitch"].includes(mode)) return tr("CHALLENGE", "CHALLENGE");
  return tr("CRÉATIF", "CREATIVE");
}
function modeVisualTarget(mode: TossitMode, tr: (fr: string, en: string) => string) {
  if (mode === "sniper") return tr("Victoire immédiate", "Instant win");
  if (["battle", "conquest", "thief_cop"].includes(mode)) return tr("Manches / points", "Rounds / points");
  if (mode === "reach") return tr("Record en cm", "Record in cm");
  if (mode === "rainbow") return tr("Défi créatif MSS", "MSS creative challenge");
  if (mode === "chores") return tr("Session familiale", "Family session");
  if (mode === "bottle") return tr("Proximité & précision", "Proximity & accuracy");
  const target = TOSSIT_MODES.find(entry => entry.id === mode)?.target || 0;
  return target ? `${tr("Objectif", "Target")} ${target} pts` : tr("Scoring manuel", "Manual scoring");
}
function modeVisualRulesBadge(mode: TossitMode, tr: (fr: string, en: string) => string) {
  return MSS_MODES.has(mode) ? tr("ADAPTATION MSS", "MSS ADAPTATION") : tr("ESPRIT TOSSIT", "TOSSIT SPIRIT");
}
// Local interrupted-game draft only. Finished matches remain in History V4.
const TOSSIT_DRAFT_KEY = "mss:tossit:draft:v132";
function readDraft(): TossitState | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return decodeTossitDraft(
      getGameSlot(TOSSIT_DRAFT_KEY,scopedStorageKey(TOSSIT_DRAFT_KEY)),
      (mode) => TOSSIT_MODES.some(entry => entry.id === mode),
    );
  } catch { return null; }
}
function writeDraft(state: TossitState) {
  try {
    if (typeof localStorage === "undefined") return;
    const key = scopedStorageKey(TOSSIT_DRAFT_KEY);
    const serialized = encodeTossitDraft(state);
    if (serialized === null) removeGameSlot(TOSSIT_DRAFT_KEY,key);
    else setGameSlot(TOSSIT_DRAFT_KEY,serialized,key);
  } catch { /* browsing without storage access must not block gameplay */ }
}

const tinfo: Record<TossitMode, string> = {
  classic: "Le joueur le plus proche du cochonnet noir gagne la manche et marque 1 point par fléchette collée, puis les bonus : Kiss +2, French Kiss +3, Jackiss +3 et bonus de fléchettes, Jumpover +9 et remise à zéro adverse. Jackover gagne immédiatement. Premier à 13.",
  speed: "Deux joueurs jouent simultanément. Chaque fléchette collée vaut 1 point. Le Kiss peut ajouter des points ; aucun lancer réussi entraîne une pénalité. Jumpover gagne immédiatement. Premier à atteindre 21.",
  target: "Chaque fléchette vaut 0, 1, 2 ou 3 selon sa zone. Bonus de 1 point lorsque toutes les fléchettes collent. Atteignez exactement 21 ; un dépassement annule les points de la volée.",
  duel: "Deux joueurs jouent alternativement. Six fléchettes colorées, puis la noire : si le cochonnet ne colle pas, 0 point. Sinon 1 point par fléchette collée, Kiss +1 et Jumpover +3. Premier à 21.",
  border: "Deux joueurs lancent de part et d’autre d’une ligne. Mesurer la distance en centimètres des ventouses valides à la ligne. Celui qui s’en approche le plus marque pour chaque ventouse mieux placée que la meilleure adverse. Ventouse collée du mauvais côté : +1 à l’adversaire. Premier à 13.",
  tictac: "Deux joueurs alternent les lancers sur une grille : 4×4 pour aligner 3 couleurs, ou 5×5 pour en aligner 4. Une case déjà occupée ne change pas de propriétaire. Touchez la case réellement atteinte ou indiquez un tir raté.",
  battle: "Deux joueurs lancent leurs ventouses colorées simultanément. Celui qui en colle le plus lance le cochonnet noir (égalité : pierre-feuille-ciseaux). Si la noire reste collée, la couleur la plus proche remporte la manche. Format MSS : premier à 3/5/7 manches gagnées.",
  sniper: "Installez la Mega dart sur une surface lisse. Tout le monde lance en même temps : le premier à coller une ventouse au-dessus de la Mega dart gagne. Ultimate Trick : une ventouse sur une ventouse déjà empilée sur la Mega dart. Victoire immédiate.",
  conquest: "Deux équipes reçoivent une consigne de couleur et une quantité, par exemple 3 ventouses rouges. La première équipe qui colle le bon nombre de la bonne couleur dans sa zone gagne la manche. Format MSS : premier à 3/5/7 manches gagnées.",
  river: "Avec un tapis TOSSIT River, lancer dans le camp adverse : la zone touchée indique les points. Tir dans son propre camp : points pour l'autre équipe. Rivière touchée : fin immédiate du tour. Kiss +2 et Jumpover +9 avec remise à zéro adverse. Premier à 50 points.",
  cornhole: "Poster Cornhole : trois fléchettes par équipe, trou +3, planche +1, ratée 0. Série parfaite des trois trous : +9 et relance immédiate. Kiss +1, Jumpover multiplie la manche. Les points des deux camps s'annulent ; exactement 21 pour gagner. Dépassement : 13, deux dépassements consécutifs : 0.",
  goalkeeper: "Poster World Football : trois tirs par tour. Coin haut et entre les jambes du gardien +3, au-dessus du but +2, côté du but +1, gardien −1, tir raté 0. Premier à 11 points.",
  football_pitch: "Poster Football Pitch : attaquant et défenseur alternent chacun une ventouse. Validez manuellement un chemin continu depuis le centre jusqu'au but (ventouses en contact). Une passe longue par attaque. Le défenseur peut bloquer ; les tirs ratés restent hors jeu. Premier à cinq buts. Les rôles tournent entre les attaques (adaptation MSS).",
  thief_cop: "Deux joueurs : voleur et policier alternent chaque manche (4 manches, ou 2 en rapide), 6 à 9 ventouses. Seul le policier gagne des points : proche +1, direct +2, menottes +4, double verrou +6. Un Takedown capture immédiatement la manche. Le plus de points gagne.",
  reach: "Lancez les ventouses sur une surface verticale lisse. Le meilleur lancer atteint la hauteur la plus élevée. Le nombre total de ventouses collées départage les égalités. Classement et passages : adaptation MSS, sans barème officiel TOSSIT.",
  rainbow: "Créez un anneau, un motif coloré ou une tour de ventouses. En défi MSS, chaque couleur distincte ou niveau empilé rapporte 1 point, plus 3 pour un motif réussi. 3 ou 5 passages par joueur : ce barème n'est pas officiel TOSSIT.",
  chores: "Visez les cases de corvées sur le poster. Une cible valide attribue une tâche ; Free Day efface les corvées du bénéficiaire, Kiss et Double Trouble annulent une tâche, Jumpover en attribue deux. La session se termine après 3 ou 5 passages par joueur : format MSS, sans classement ni punition obligatoire.",
  bottle: "Placez une bouteille vide au milieu d'une table. Chaque joueur lance ses ventouses en visant le plus près ou directement sur la bouteille. Variante familiale MSS sans alcool : +1 pour le plus proche et +3 par ventouse sur la bouteille ; le meilleur score après 3 ou 5 manches gagne.",
};
// FR/EN text for new TOSSIT modes; official names remain unchanged.
const newModeEnglish: Partial<Record<TossitMode, { description: string; help: string }>> = {
  thief_cop: { description: "Alternate Thief/Cop roles for four rounds (two quick). Only the Cop earns points for arrests; takedown secures a round.", help: "2 players, 6 to 9 darts. Close arrest +1, direct arrest +2, Handcuff +4, Double Lock +6. Takedown secures that round immediately. Only the Cop scores, then players switch roles. Highest total after 4 rounds wins (2 quick)." },
  reach: { description: "Reach the highest point on a smooth vertical surface. MSS challenge ranking uses height and stuck darts.", help: "Throw at a smooth vertical surface. Record the highest stuck dart in cm; total stuck darts break height ties. Three or five turns per player. Competition format is an MSS adaptation, not an official TOSSIT score." },
  rainbow: { description: "Build colourful rings, creative shapes and dart towers, with an optional MSS challenge format.", help: "Create a colourful ring, shape or stacked tower. MSS scores 1 per distinct colour or stack level, plus 3 for a completed creation. Three or five turns per player. This is an MSS creative scoring format, not official TOSSIT points." },
  chores: { description: "Hit household chore targets and assign tasks. Free Day and special moves cancel tasks. MSS 3/5-turn family session, no competitive winner.", help: "Choose each dart's target and who receives the task. Free Day clears the recipient's chores; Kiss or Double Trouble cancels the most recent chore; Jumpover assigns two. The official poster has additional physical positioning rules. MSS tracks tasks, not points." },
  bottle: { description: "Family-friendly target challenge around a bottle. Closest dart +1, each dart stuck to the bottle +3 (MSS rules, no drinking).", help: "Place an empty bottle on a stable table, toss darts and score the result manually. The published party mode uses drinking penalties; MSS provides an alcohol-free adaptation with +1 for the closest stuck dart and +3 per dart on the bottle. Highest points after 3/5 rounds wins." },
};
function useCopy() {
  const { lang } = useLang();
  const english = String(lang || "fr").toLowerCase().split("-")[0] !== "fr";
  return (fr: string, en: string) => english ? en : fr;
}
function Header({ title, mode, onBack, play = false }: { title: string; mode: TossitMode | "games"; onBack: () => void; play?: boolean }) {
  const { theme } = useTheme();
  const tr = useCopy();
  const { lang } = useLang();
  return <div className={play ? "tossit-play-ticker" : undefined} style={{ position: "relative", marginBottom: 14 }}>
    <img className="tossit-header-img" src={tickerForTossit(mode, lang)} alt={`TOSSIT • ${title}`} style={{ width: "100%", height: "clamp(90px,23vw,140px)", objectFit: "cover", borderRadius: 15, display: "block", border: `1px solid ${theme.borderSoft || "#ffffff33"}` }} />
    <div style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}><BackDot onClick={onBack} color={ACCENT} /></div>
    <div className="tossit-header-right" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}>{play && mode !== "games"
      ? <AwenaConfigMedallion mode={mode} phase="play" help={tr(tinfo[mode], newModeEnglish[mode]?.help || tinfo[mode])} />
      : <InfoDot color={ACCENT} title="Règles TOSSIT" content={<div style={{ lineHeight: 1.6 }}><strong>{title}</strong><p>{mode === "games" ? "TOSSIT : des fléchettes à ventouse lancées sur une surface lisse, autour du cochonnet ou d'un objectif." : tr(tinfo[mode], newModeEnglish[mode]?.help || tinfo[mode])}</p><a href={rulesUrl} target="_blank" rel="noreferrer">Règlement officiel TOSSIT</a></div>} />}</div>
  </div>;
}
function Layout({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const { theme } = useTheme();
  const wide = className.includes("tossit-play-page");
  return <main className={`tossit-page ${className}`} style={{ minHeight: "100vh", width: "100%", boxSizing: "border-box", background: theme.bg, color: theme.text, padding: "12px 14px calc(110px + env(safe-area-inset-bottom, 0px))", maxWidth: wide ? 1180 : 950, margin: "0 auto" }}>{children}</main>;
}
const panel: React.CSSProperties = { padding: 15, background: "rgba(18,30,39,.88)", border: "1px solid rgba(110,229,215,.22)", borderRadius: 17, marginBottom: 13 };
const button: React.CSSProperties = { color: "#07151B", background: ACCENT, border: "none", borderRadius: 10, fontWeight: 900, padding: "12px 16px", cursor: "pointer", minHeight: 44 };
const secondary: React.CSSProperties = { ...button, color: "#E1FDF5", background: "rgba(83,111,118,.3)", border: "1px solid rgba(145,231,213,.26)" };
const input: React.CSSProperties = { minHeight: 44, fontSize: 16, minWidth: 0, borderRadius: 10, border: "1px solid #547C7B", background: "#0F2026", color: "#FFF", padding: "10px 12px", width: "100%", boxSizing: "border-box" };
function MenuDecorCard() {
  return <section className="tossit-decor-card tossit-identity-shell" aria-hidden="true" style={{ ...panel, padding: 0, overflow: "hidden", background: "linear-gradient(180deg, rgba(255,224,55,.08), rgba(14,24,29,.92))" }}>
    <img src={menuDecor} alt="" style={{ display: "block", width: "100%", height: "auto", objectFit: "cover" }} />
  </section>;
}
function tossitProgress(state: TossitState, tr: (fr: string, en: string) => string): string {
  if (state.finished) return tr("PARTIE TERMINÉE", "GAME FINISHED");
  const n = state.events.length + 1;
  const first = tr("MANCHE", "ROUND");
  if (state.mode === "tictac") return `${tr("TOUR", "TURN")} ${n} • ${state.gridSize}×${state.gridSize} • ${tr("ALIGNER", "CONNECT")} ${state.gridSize - 1}`;
  if (["reach", "rainbow", "chores"].includes(state.mode)) {
    const pass = Math.floor(state.events.length / Math.max(state.players.length, 1)) + 1;
    return `${tr("PASSAGE", "TURN")} ${pass}/${state.victoryTarget}`;
  }
  if (["thief_cop", "bottle"].includes(state.mode)) return `${first} ${n}/${state.victoryTarget}`;
  if (["battle", "conquest"].includes(state.mode)) return `${first} ${n} • ${tr("PREMIER À", "FIRST TO")} ${state.victoryTarget} ${tr("MANCHES", "ROUNDS")}`;
  if (state.mode === "sniper") return `${tr("ESSAI", "ATTEMPT")} ${n} • ${tr("VICTOIRE IMMÉDIATE", "INSTANT WIN")}`;
  const target = TOSSIT_MODES.find(mode => mode.id === state.mode)?.target || 0;
  return `${["target", "duel", "goalkeeper", "football_pitch"].includes(state.mode) ? tr("TOUR", "TURN") : first} ${n}${target ? ` • ${tr("CIBLE", "TARGET")} ${target}` : ""}`;
}

type TossitQuickOption<T extends string | number> = { value: T; label: string };
function TossitQuickChoices<T extends string | number>({ value, options, onChange, label, columns = 3 }: {
  value: T;
  options: ReadonlyArray<TossitQuickOption<T>>;
  onChange: (value: T) => void;
  label: string;
  columns?: number;
}) {
  return <div className="tossit-quick-choices" role="group" aria-label={label}
    style={{ "--tossit-quick-columns": columns } as React.CSSProperties}>
    {options.map(option => <button key={String(option.value)} type="button" className="tossit-quick-choice"
      aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}


function TossitCountChoices({ value, max, label, onChange, from = 0, columns = 4 }: {
  value: number; max: number; label: string; onChange: (value: number) => void; from?: number; columns?: number;
}) {
  return <TossitQuickChoices<number> value={value} label={label} onChange={onChange} columns={columns}
    options={Array.from({ length: Math.max(0, max - from + 1) }, (_, i) => ({ value: from + i, label: String(from + i) }))}/>;
}
function TossitEntrySummary({ children }: { children: React.ReactNode }) {
  return <div className="tossit-entry-summary" role="status" aria-live="polite">{children}</div>;
}

// Same profile avatars/teams as CONFIG. Keep scoring and visual highlighting separate:
// several modes score a simultaneous round instead of a sequential player's turn.
const TOSSIT_ROUND_MODES = new Set<TossitMode>(["classic", "speed", "border", "battle", "sniper", "conquest", "cornhole", "thief_cop", "bottle"]);
function TossitPlayerAvatar({ player, large = false }: { player: TossitPlayer; large?: boolean }) {
  const initials = String(player.name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
  return <span className={`tossit-play-avatar${large ? " tossit-play-avatar--large" : ""}`} aria-hidden="true">
    {player.avatarDataUrl ? <img src={player.avatarDataUrl} alt="" /> : <span>{initials || "?"}</span>}
  </span>;
}
function ScoreCards({ state, tr }: { state: TossitState; tr: (fr: string, en: string) => string }) {
  const isSharedRound = TOSSIT_ROUND_MODES.has(state.mode);
  const unit = state.mode === "reach" ? "cm" : state.mode === "chores" ? tr("tâches", "chores") : ["battle", "conquest"].includes(state.mode) ? tr("manches", "rounds") : tr("points", "points");
  return <div className="tossit-score-grid tossit-play-scoreboard" aria-label={tr("Tableau des scores", "Scoreboard")}>
    {state.players.map((p, index) => {
      const winner = state.winnerId === p.id;
      const active = !state.finished && !isSharedRound && index === state.nextPlayerIndex;
      return <div key={p.id} className="tossit-score-card tossit-play-score-card" data-active={active ? "true" : "false"} data-winner={winner ? "true" : "false"}>
        <div className="tossit-play-score-card__identity"><TossitPlayerAvatar player={p}/><div className="tossit-play-score-card__name">{p.name}</div></div>
        <div className="tossit-play-score-card__value">{state.scores[p.id] ?? 0}<small>{unit}</small></div>
        <div className="tossit-play-score-card__status">{winner ? `🏆 ${tr("GAGNANT", "WINNER")}` : active ? tr("À TOI DE JOUER", "YOUR TURN") : tr("EN JEU", "IN GAME")}</div>
      </div>;
    })}
  </div>;
}
function TossitActivePlayerPanel({ state, tr }: { state: TossitState; tr: (fr: string, en: string) => string }) {
  const shared = TOSSIT_ROUND_MODES.has(state.mode);
  const active = state.players[state.nextPlayerIndex] ?? state.players[0];
  const turnLabel = state.finished ? tr("PARTIE TERMINÉE", "GAME FINISHED") : shared ? tr("MANCHE COLLECTIVE", "SHARED ROUND") : tr("JOUEUR ACTIF", "ACTIVE PLAYER");
  const subLabel = state.mode === "football_pitch" && !state.finished
    ? (active.id === state.pitch.attackerId ? tr("ATTAQUE", "ATTACK") : tr("DÉFENSE", "DEFENCE"))
    : shared ? tr("Saisir le résultat de la manche", "Enter this round's result") : `${state.dartsPerPlayer} ${tr("ventouses par tour", "darts per turn")}`;
  return <section className="tossit-play-active" aria-label={turnLabel}>
    <div className="tossit-play-active__label">{turnLabel}</div>
    {shared ? <div className="tossit-play-active__row">
      <div className="tossit-play-active__stack">{state.players.slice(0, 4).map(p => <TossitPlayerAvatar key={p.id} player={p} large />)}</div>
      <div className="tossit-play-active__details"><strong>{tr("TOUS LES CAMPS", "ALL SIDES")}</strong><span>{subLabel}</span></div>
    </div> : <div className="tossit-play-active__row">
      <TossitPlayerAvatar player={active} large />
      <div className="tossit-play-active__details"><strong>{active.name}</strong><span>{subLabel}</span></div>
    </div>}
  </section>;
}
export function TossitMenu({ go }: { go: (route: any, params?: any) => void }) {
  const tr = useCopy();
  const { lang } = useLang();
  const [draft] = React.useState<TossitState | null>(readDraft);
  const [query, setQuery] = React.useState("");
  const filteredModes = React.useMemo(() => {
    const term = query.toLocaleLowerCase().trim();
    return term ? TOSSIT_MODES.filter(m => `${m.title} ${m.category} ${m.description} ${newModeEnglish[m.id]?.description || ""}`.toLocaleLowerCase().includes(term)) : TOSSIT_MODES;
  }, [query]);
  return <Layout className="tossit-menu-page"><Header title="GAMES" mode="games" onBack={() => go("gameSelect")} />
    <PageAdBanner placement="games" slotKey="page-games-tossit-under-header" />
    <div className="tossit-games-entrypaths" role="group" aria-label={tr("Démarrer un match TOSSIT", "Start a TOSSIT match")}>
      <button type="button" className="tossit-games-quick" onClick={() => go("tossit_config", { mode: "classic", setupStyle: "quick", modePicker: true })}>
        <span>⚡ {tr("PARTIE RAPIDE", "QUICK GAME")}</span><small>{tr("Choisir les joueurs, puis jouer", "Choose players and play")}</small>
      </button>
      <button type="button" className="tossit-games-arcade" onClick={() => go("tossit_config", { mode: "classic", setupStyle: "arcade", modePicker: true })}>
        <span>🏆 ARCADE</span><small>{tr("Format long et configuration avancée", "Longer format and advanced setup")}</small>
      </button>
    </div>
    {draft && <section style={{ ...panel, border: "1px solid #48E7CF" }}>
      <strong>{tr("Partie TOSSIT interrompue", "Interrupted TOSSIT match")}</strong>
      <p style={{ opacity: .8, fontSize: 13 }}>{TOSSIT_MODES.find((m) => m.id === draft.mode)?.title} · {draft.players.map((p) => p.name).join(" / ")} · {draft.events.length} {tr("tours validés", "confirmed turns")}</p>
      <button style={button} onClick={() => go("tossit_play", { mode: draft.mode, resume: true })}>{tr("REPRENDRE LA PARTIE", "RESUME MATCH")}</button>
      <p style={{ opacity: .65, fontSize: 11 }}>{tr("Brouillon conservé uniquement sur cet appareil.", "Draft stored on this device only.")}</p>
    </section>}
    <section className="tossit-identity-hero tossit-identity-shell">
      <img src={tickerForTossit("games", lang)} alt="" className="tossit-identity-hero__image" />
      <div className="tossit-identity-hero__overlay">
        <div className="tossit-identity-hero__eyebrow">TOSSIT SCORING</div>
        <h2>{tr("MODES DE JEU", "GAME MODES")}</h2>
        <p>{tr("Une présentation plus proche de l'identité visuelle DartsCounter : grands tickers, tuiles lisibles, catégories claires et accès rapide aux variantes.", "A layout closer to the DartsCounter identity: bold tickers, readable tiles, clear categories and quick access to every variant.")}</p>
        <div className="tossit-identity-hero__badges">
          <span>{filteredModes.length} / {TOSSIT_MODES.length} {tr("modes jouables", "playable modes")}</span>
          <span>{tr("Visuels arcade", "Arcade visuals")}</span>
          <span>{tr("Scoring manuel guidé", "Guided manual scoring")}</span>
        </div>
      </div>
    </section>
    <MenuDecorCard />
    <div className="tossit-menu-toolbar tossit-identity-shell" role="search">
      <label htmlFor="tossit-mode-search">{tr("Rechercher un mode", "Find a game mode")}
        <input id="tossit-mode-search" type="search" autoComplete="off" placeholder={tr("Nom, catégorie, règle…", "Name, category, rule…")} value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <span aria-live="polite">{filteredModes.length} / {TOSSIT_MODES.length} {tr("modes jouables", "playable modes")}</span>
    </div>
    <div className="tossit-mode-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
    {filteredModes.map((mode) => <button key={mode.id} className="tossit-mode-tile tossit-identity-shell" type="button" style={{ ...panel, textAlign: "left", color: "white", cursor: "pointer", padding: 0, overflow: "hidden" }} onClick={() => go("tossit_config", { mode: mode.id })}>
      <div className="tossit-mode-tile__media">
        <img src={tickerForTossit(mode.id, lang)} alt="" style={{ display: "block", width: "100%", height: 112, objectFit: "cover" }} />
        <div className="tossit-mode-tile__chips">
          <span>{modeVisualCategory(mode.id, tr)}</span>
          <span>{modeVisualRulesBadge(mode.id, tr)}</span>
        </div>
      </div>
      <div className="tossit-mode-tile__body">
        <div className="tossit-mode-tile__titleRow">
          <strong>{mode.title}</strong>
          <small>{mode.category}</small>
        </div>
        <p style={{ opacity: .82, fontSize: 13 }}>{tr(mode.description, newModeEnglish[mode.id]?.description || mode.description)}</p>
        <div className="tossit-mode-tile__footer">
          <span>{modeVisualTarget(mode.id, tr)}</span>
          <b>{tr("CONFIGURER", "CONFIGURE")}</b>
        </div>
      </div>
    </button>)}
    </div>
    {filteredModes.length === 0 && <p role="status">{tr("Aucun mode ne correspond à la recherche.", "No game modes match your search.")}</p>}
    <h3 style={{ marginTop: 20 }}>{tr("AU CATALOGUE • EN PRÉPARATION", "CATALOGUE • IN DEVELOPMENT")}</h3>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 8 }}>
      {TOSSIT_PLANNED.map((mode) => <div key={mode.title} className="tossit-planned-card tossit-identity-shell" style={{ ...panel, opacity: .82 }}><strong>{mode.title}</strong><small style={{ float: "right", color: ACCENT }}>SOON</small><p style={{ fontSize: 13 }}>{mode.description}</p></div>)}
    </div>
    <button style={secondary} onClick={() => go("tossit_stats")}>{tr("Historique & statistiques TOSSIT", "TOSSIT history & statistics")}</button>
    
  </Layout>;
}

// TossitConfigV2 renders the "tossit-config-page" with MSS native selectors.
export function TossitConfig({ go, store, params }: { go: (route: any, params?: any) => void; store?: any; params?: any }) {
  const { lang } = useLang();
  const initialMode: TossitMode = TOSSIT_MODES.some(entry => entry.id === params?.mode) ? params.mode : "classic";
  const [mode, setMode] = React.useState<TossitMode>(initialMode);
  const initialStyle: TossitSetupStyle = params?.setupStyle === "arcade" ? "arcade" : "quick";
  return <TossitConfigV2 key={mode} go={go} store={store} mode={mode} onModeChange={setMode}
    ticker={tickerForTossit(mode, lang)} initialStyle={initialStyle} showModePicker={Boolean(params?.modePicker)} />;
}

export function TossitPlay({ go, params, onFinish }: { go: (route: any, params?: any) => void; params?: any; onFinish?: (match: any) => void }) {
  const tr = useCopy();
  const resumeState = React.useMemo(() => params?.resume ? readDraft() : null, [params?.resume]);
  const mode: TossitMode = resumeState?.mode ?? (TOSSIT_MODES.some((x) => x.id === params?.mode) ? params.mode : "classic");
  const players: TossitPlayer[] = resumeState?.players ?? (Array.isArray(params?.players) && params.players.length ? params.players : [{ id: "tossit-guest-1", name: "Joueur 1" }, { id: "tossit-guest-2", name: "Joueur 2" }]);
  const [state, setState] = React.useState<TossitState>(() => resumeState ?? newTossitGame(mode, players, Number(params?.darts) || 3, Date.now(), params?.gridSize === 5 ? 5 : 4, Number(params?.victoryTarget) || undefined));
  const [error, setError] = React.useState("");
  const [roundWinner, setRoundWinner] = React.useState(players[0]?.id || "");
  const [closestDarts, setClosestDarts] = React.useState(1);
  const [kiss, setKiss] = React.useState(0);
  const [frenchKiss, setFrenchKiss] = React.useState(0);
  const [jackiss, setJackiss] = React.useState(false);
  const [jackissExtra, setJackissExtra] = React.useState(0);
  const [jumpover, setJumpover] = React.useState(false);
  const [jackover, setJackover] = React.useState(false);
  const [stuck, setStuck] = React.useState<Record<string, number>>({});
  const [speedKiss, setSpeedKiss] = React.useState<Record<string, number>>({});
  const [speedJumpoverWinner, setSpeedJumpoverWinner] = React.useState("");
  const [hits, setHits] = React.useState<number[]>([]);
  const [tictacSelection, setTictacSelection] = React.useState<number | "miss" | null>(null);
  const [duelStuck, setDuelStuck] = React.useState(0);
  const [duelJack, setDuelJack] = React.useState(false);
  const [duelKiss, setDuelKiss] = React.useState(0);
  const [duelJump, setDuelJump] = React.useState(0);
  const [battleStuck, setBattleStuck] = React.useState<Record<string, number>>({});
  const [battleTieWinner, setBattleTieWinner] = React.useState("");
  const [battleJack, setBattleJack] = React.useState(false);
  const [battleClosest, setBattleClosest] = React.useState("");
  const [sniperOutcome, setSniperOutcome] = React.useState<"miss" | "mega" | "ultimate">("miss");
  const [sniperWinner, setSniperWinner] = React.useState("");
  const [conquestColor, setConquestColor] = React.useState<string>("Rouge");
  const [conquestRequired, setConquestRequired] = React.useState(3);
  const [conquestStuck, setConquestStuck] = React.useState<Record<string, number>>({});
  const [conquestFirst, setConquestFirst] = React.useState("");
  const [riverLandings, setRiverLandings] = React.useState<RiverLanding[]>(() => Array.from({ length: state.dartsPerPlayer }, (): RiverLanding => ({ kind: "miss", points: 0 })));
  const [riverKiss, setRiverKiss] = React.useState(0);
  const [riverJump, setRiverJump] = React.useState(false);
  const [cornThrows, setCornThrows] = React.useState<Record<string, CornholeLanding[]>>(() => Object.fromEntries(players.map(p => [p.id, ["miss", "miss", "miss"] as CornholeLanding[]])));
  const [cornKiss, setCornKiss] = React.useState<Record<string, number>>({});
  const [cornJump, setCornJump] = React.useState<Record<string, number>>({});
  const [goalZones, setGoalZones] = React.useState<number[]>([0, 0, 0]);
  const [pitchOutcome, setPitchOutcome] = React.useState<"centre" | "linked" | "longpass" | "goal" | "block" | "miss">("miss");
  const [captures, setCaptures] = React.useState<ThiefCopCapture[]>(() => Array(state.dartsPerPlayer).fill("miss"));
  const [reachCm, setReachCm] = React.useState("0");
  const [reachStuck, setReachStuck] = React.useState(0);
  const [rainbowPattern, setRainbowPattern] = React.useState<"ring" | "shape" | "stack">("ring");
  const [rainbowColors, setRainbowColors] = React.useState(0);
  const [rainbowStack, setRainbowStack] = React.useState(0);
  const [rainbowCompleted, setRainbowCompleted] = React.useState(false);
  const [choreThrows, setChoreThrows] = React.useState<ChoreThrow[]>(() => Array.from({ length: state.dartsPerPlayer }, () => ({ effect: "miss", recipientId: players[1]?.id ?? players[0]?.id, chore: TOSSIT_CHORES[0].id })));
  const [bottleStuck, setBottleStuck] = React.useState<Record<string, number>>({});
  const [bottleOn, setBottleOn] = React.useState<Record<string, number>>({});
  const [bottleClosest, setBottleClosest] = React.useState("");
  type BorderDart = { kind: "miss" | "wrong" | "valid"; cm: string };
  const [borderDarts, setBorderDarts] = React.useState<Record<string, BorderDart[]>>(() => Object.fromEntries(players.map((p) => [p.id, Array.from({ length: state.dartsPerPlayer }, () => ({ kind: "miss", cm: "" }))])));
  const saved = React.useRef(false);
  // Ignore double taps after a successful validation (no timer, no hidden navigation).
  const lastCommitAt = React.useRef(0);
  const meta = TOSSIT_MODES.find((x) => x.id === mode)!;

  React.useEffect(() => { writeDraft(state); }, [state]);

  React.useEffect(() => {
    if (!state.finished || saved.current) return;
    saved.current = true;
    const end = Date.now();
    const match = {
      id: `tossit-${state.createdAt}-${Math.random().toString(36).slice(2, 8)}`,
      kind: "tossit", sport: "tossit", mode, status: "finished", winnerId: state.winnerId,
      players: state.players, createdAt: state.createdAt, updatedAt: end, finishedAt: end,
      summary: summaryForTossit(state),
      payload: { sport: "tossit", mode, dartsPerPlayer: state.dartsPerPlayer, players: state.players, events: state.events, scores: state.scores, winnerId: state.winnerId },
    };
    onFinish?.(match);
  }, [state, mode, onFinish]);
  const commit = (action: Parameters<typeof applyTossitAction>[1]): boolean => {
    // Prevent a double tap from recording the same physical throw twice.
    if (Date.now() - lastCommitAt.current < 550) return false;
    try {
      // Validate before scheduling React state updates: exceptions inside an
      // updater run during rendering and would bypass this error boundary.
      const next = applyTossitAction(state, action);
      lastCommitAt.current = Date.now();
      setState(next);
      setError("");
      setHits([]);
      return true;
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
      return false;
    }
  };
  const targetActive = state.players[state.nextPlayerIndex];
  const pitchOptions: Array<TossitQuickOption<typeof pitchOutcome>> = [{ value: "miss", label: tr("Ratée / hors-jeu", "Miss / out") }];
  if (targetActive.id === state.pitch.attackerId) {
    if (!state.pitch.chainLength) pitchOptions.push({ value: "centre", label: tr("Centre · départ", "Centre · start") });
    else {
      pitchOptions.push({ value: "linked", label: tr("Ventouse reliée", "Linked dart") });
      if (!state.pitch.longPassUsed) pitchOptions.push({ value: "longpass", label: tr("Passe longue", "Long pass") });
      pitchOptions.push({ value: "goal", label: tr("BUT !", "GOAL!") });
    }
  } else pitchOptions.push({ value: "block", label: tr("Blocage", "Block") });
  const resetClassic = () => { setClosestDarts(1); setKiss(0); setFrenchKiss(0); setJackiss(false); setJackissExtra(0); setJumpover(false); setJackover(false); };
  const borderPreview = previewBorderRound(state.players, borderDarts, state.dartsPerPlayer);
  const thiefPreview = previewThiefRound(captures);
  const chorePreview = previewChoreRound(state.players, state.chores, choreThrows, TOSSIT_CHORES.map(chore => chore.id));
  const reachPreview = previewReachTurn(reachStuck, reachCm, state.dartsPerPlayer, state.reach[targetActive.id] ?? { bestCm: 0, stuck: 0 });
  const rainbowPreview = previewRainbowTurn(rainbowPattern, rainbowColors, rainbowStack, rainbowCompleted, state.dartsPerPlayer);
  const bottlePreview = previewBottleRound(state.players, bottleStuck, bottleOn, bottleClosest, state.dartsPerPlayer);
  // These are display-only previews: applyTossitAction remains the sole scoring authority.
  const riverStop = riverLandings.findIndex(hit => hit.kind === "river");
  const riverEntered = riverLandings.slice(0, riverStop >= 0 ? riverStop + 1 : riverLandings.length);
  const riverAttackPoints = riverEntered.filter(hit => hit.kind === "opponent").reduce((n, hit) => n + hit.points, 0) + riverKiss * 2 + (riverJump ? 9 : 0);
  const riverOwnPoints = riverEntered.filter(hit => hit.kind === "own").reduce((n, hit) => n + hit.points, 0);
  const riverOpponent = state.players.find(player => player.id !== targetActive.id);
  const pitchAttacker = state.players.find(player => player.id === state.pitch.attackerId);
  const pitchDefender = state.players.find(player => player.id !== state.pitch.attackerId);
  const isPitchAttackerTurn = state.pitch.attackerId === targetActive.id;
  const displayedPitchOutcome = pitchOptions.some(option => option.value === pitchOutcome) ? pitchOutcome : "miss";

  const submitBorder = () => {
    if (!borderPreview.ready) {
      setError(tr("Saisissez une distance valide en cm pour chaque ventouse valide.", "Enter a valid distance in cm for every valid dart."));
      return;
    }
    if (commit({ kind: "border", valid: borderPreview.valid, wrongSide: borderPreview.wrongSide })) {
      setBorderDarts(Object.fromEntries(state.players.map((p) => [p.id, Array.from({ length: state.dartsPerPlayer }, () => ({ kind: "miss", cm: "" }))])));
    }
  };
  return <Layout className="tossit-play-page"><Header title={meta.title} mode={mode} play onBack={() => go("tossit_config", { mode })} />
    <div className="tossit-play-grid">
    <aside className="tossit-play-sidebar" aria-label={tr("Score de la partie", "Match scoreboard")}>
      <div className="tossit-play-brand"><span>{params?.setupStyle === "arcade" ? "ARCADE" : params?.setupStyle === "quick" ? tr("PARTIE RAPIDE", "QUICK GAME") : "TOSSIT SCORING"}</span><b>{meta.title}</b></div>
      <div className="tossit-round-label" role="status">{tossitProgress(state, tr)}</div>
      <TossitActivePlayerPanel state={state} tr={tr} />
      <ScoreCards state={state} tr={tr} />
      {state.events.length > 0 && <div className="tossit-play-last-round"><span>{tr("DERNIÈRE SAISIE", "LATEST ENTRY")}</span><p>{state.events[state.events.length - 1].explanation}</p></div>}
    </aside>
    <div className="tossit-play-main">
      {!state.finished && <div className="tossit-play-entry-heading"><strong>{tr("SAISIE DU TOUR", "ROUND ENTRY")}</strong><span>{tr("VALIDATION MANUELLE", "MANUAL CONFIRMATION")}</span></div>}
    {(["battle", "conquest"].includes(mode)) && <p style={{ textAlign: "center", fontSize: 12, opacity: .75, marginTop: -6 }}>{tr("Scores = manches gagnées, pas des points de fléchettes.", "Scores = rounds won, not dart points.")}</p>}
    {state.finished ? <section style={{ ...panel, textAlign: "center", border: `2px solid ${ACCENT}` }}><h2>{state.winnerId ? `🏆 ${state.players.find((p) => p.id === state.winnerId)?.name}` : mode === "chores" ? tr("SESSION TERMINÉE", "SESSION COMPLETE") : tr("MATCH NUL", "DRAW")}</h2><p>{tr("Résultat transmis à l'historique.", "Result sent to history.")}</p><div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}><button style={button} onClick={() => go("tossit_stats")}>{tr("Historique & stats", "History & stats")}</button><button style={secondary} onClick={() => go("games")}>{tr("Autre partie", "New game")}</button></div></section> : <>
      {mode === "classic" && <section className="tossit-mode-panel" style={panel}>
        <h3 style={{ marginTop: 0 }}>{tr("Résultat de la manche", "Round result")}</h3>
        <div className="tossit-entry-field"><strong>{tr("Joueur le plus proche", "Closest player")}</strong>
          <TossitQuickChoices value={roundWinner} label={tr("Joueur le plus proche", "Closest player")}
            options={players.map(p => ({ value: p.id, label: p.name }))} onChange={setRoundWinner} columns={Math.min(players.length, 3)} />
        </div>
        <div className="tossit-entry-field"><strong>{tr("Ventouses collées par le vainqueur", "Stuck darts for round winner")}</strong>
          <TossitQuickChoices value={closestDarts} label={tr("Ventouses collées", "Stuck darts")}
            options={Array.from({ length: state.dartsPerPlayer + 1 }, (_, value) => ({ value, label: String(value) }))} onChange={setClosestDarts} columns={4}/>
        </div>
        <div className="tossit-classic-bonus-grid">
          <div className="tossit-entry-field"><strong>Kiss (+2)</strong><TossitQuickChoices value={kiss} label="Kiss"
            options={Array.from({ length: state.dartsPerPlayer + 1 }, (_, value) => ({ value, label: String(value) }))} onChange={setKiss} columns={4}/></div>
          <div className="tossit-entry-field"><strong>French Kiss (+3)</strong><TossitQuickChoices value={frenchKiss} label="French Kiss"
            options={Array.from({ length: state.dartsPerPlayer + 1 }, (_, value) => ({ value, label: String(value) }))} onChange={setFrenchKiss} columns={4}/></div>
          {jackiss && <div className="tossit-entry-field"><strong>{tr("Jackiss supplémentaires", "Extra Jackiss points")}</strong>
            <TossitQuickChoices value={jackissExtra} label={tr("Points supplémentaires Jackiss", "Extra Jackiss points")}
              options={Array.from({ length: state.dartsPerPlayer + 1 }, (_, value) => ({ value, label: String(value) }))} onChange={setJackissExtra} columns={4}/></div>}
        </div>
        <div className="tossit-bonus-options" style={{ display: "grid", gap: 8, margin: "12px 0" }}>
          <label><input type="checkbox" checked={jackiss} onChange={(e) => setJackiss(e.target.checked)} /> Jackiss (+3 + extras)</label>
          <label><input type="checkbox" checked={jumpover} onChange={(e) => setJumpover(e.target.checked)} /> Jumpover (+9 et scores adverses remis à zéro)</label>
          <label><input type="checkbox" checked={jackover} onChange={(e) => setJackover(e.target.checked)} /> Jackover (victoire immédiate)</label>
        </div>
        <strong style={{ color: ACCENT, display: "block", marginBottom: 10 }}>+{closestDarts + kiss * 2 + frenchKiss * 3 + (jackiss ? 3 + jackissExtra : 0) + (jumpover ? 9 : 0)} points</strong>
        <button className="tossit-confirm-button" style={{ ...button, width: "100%" }} onClick={() => { if (commit({ kind: "classic", playerId: roundWinner, closestDarts, kiss, frenchKiss, jackiss, jackissExtra, jumpover, jackover })) resetClassic(); }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      {mode === "speed" && <section className="tossit-mode-panel" style={panel}>
        <h3>{tr("Lancers simultanés", "Simultaneous throws")}</h3>
        <p className="tossit-assist-text">{tr("Sélectionnez les ventouses collées et les Kiss pour chacun. Les valeurs ne sont enregistrées qu'après validation.", "Choose stuck darts and Kisses for each player. Nothing is recorded until confirmation.")}</p>
        {players.map((p) => <div className="tossit-score-entry-card" key={p.id}>
          <strong>{p.name}</strong>
          <div className="tossit-entry-field"><strong>{tr("Ventouses collées", "Stuck darts")}</strong>
            <TossitCountChoices label={`${p.name} — ${tr("Ventouses collées", "Stuck darts")}`} value={stuck[p.id] ?? 0} max={state.dartsPerPlayer}
              onChange={value => setStuck(old => ({ ...old, [p.id]: value }))}/></div>
          <div className="tossit-entry-field"><strong>Kiss (+1)</strong>
            <TossitCountChoices label={`${p.name} — Kiss`} value={speedKiss[p.id] ?? 0} max={state.dartsPerPlayer}
              onChange={value => setSpeedKiss(old => ({ ...old, [p.id]: value }))}/></div>
          <TossitEntrySummary>{tr("Points provisoires", "Provisional points")}: +{(stuck[p.id] ?? 0) + (speedKiss[p.id] ?? 0)}</TossitEntrySummary>
        </div>)}
        <div className="tossit-entry-field"><strong>Jumpover — {tr("victoire immédiate", "instant win")}</strong>
          <TossitQuickChoices<string> label="Jumpover" value={speedJumpoverWinner} columns={Math.min(players.length + 1, 3)}
            options={[{ value: "", label: tr("Aucun", "None") }, ...players.map(p => ({ value: p.id, label: p.name }))]}
            onChange={setSpeedJumpoverWinner}/></div>
        <TossitEntrySummary>{speedJumpoverWinner ? `${players.find(p => p.id === speedJumpoverWinner)?.name} — Jumpover` : tr("La validation calculera aussi les pénalités en cas de zéro ventouse collée.", "Confirmation also applies penalties for zero stuck darts.")}</TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%", marginTop: 13 }} onClick={() => { if (commit({ kind: "speed", stuck, kiss: speedKiss, jumpoverWinnerId: speedJumpoverWinner || undefined })) { setStuck({}); setSpeedKiss({}); setSpeedJumpoverWinner(""); } }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      {mode === "target" && <section className="tossit-mode-panel" style={panel}><h3>{tr("Au tour de", "Now playing")}: {targetActive?.name}</h3><p style={{ opacity: .75 }}>{tr("Touchez la valeur de chaque fléchette. 0 = manquée.", "Select each dart value. 0 = miss.")}</p>
        <div className="tossit-touch-keypad" role="group" aria-label={tr("Valeurs des ventouses", "Dart values")}>{[0, 1, 2, 3].map((v) => <button type="button" key={v} className="tossit-touch-key" style={v === 0 ? secondary : button} aria-label={v === 0 ? tr("Ventouse manquée", "Missed dart") : `${v} ${tr("points", "points")}`} disabled={hits.length >= state.dartsPerPlayer} onClick={() => setHits((old) => old.length < state.dartsPerPlayer ? [...old, v] : old)}>{v}</button>)}</div>
        <p role="status" aria-live="polite" className="tossit-dart-progress">{tr("Ventouses", "Darts")} {hits.length}/{state.dartsPerPlayer} : {hits.length ? `${hits.map(String).join(" + ")} = ${hits.reduce((s, n) => s + n, 0) + (hits.length === state.dartsPerPlayer && hits.every((v) => v > 0) ? 1 : 0)} ${tr("pts", "pts")}` : "—"}</p>
        <div style={{ display: "flex", gap: 8 }}><button style={secondary} onClick={() => setHits((old) => old.slice(0, -1))}>{tr("Effacer", "Backspace")}</button><button className="tossit-confirm-button" style={{ ...button, flex: 1 }} disabled={hits.length !== state.dartsPerPlayer} onClick={() => commit({ kind: "target", hits })}>{tr("VALIDER LA VOLÉE", "CONFIRM THROWS")}</button></div>
      </section>}
      {mode === "duel" && <section className="tossit-mode-panel" style={panel}>
        <h3>{tr("Au tour de", "Now playing")}: {targetActive?.name}</h3>
        <p className="tossit-assist-text">{tr("Lancez les six ventouses colorées, puis le cochonnet noir. Sans cochonnet collé, le tour vaut zéro.", "Throw six coloured darts, followed by the black jack. If the jack does not stick, the turn scores zero.")}</p>
        <div className="tossit-entry-field"><strong>{tr("Ventouses collées", "Stuck darts")}</strong>
          <TossitCountChoices value={duelStuck} max={state.dartsPerPlayer} label={tr("Ventouses collées", "Stuck darts")} onChange={setDuelStuck}/></div>
        <label className="tossit-check-option"><input type="checkbox" checked={duelJack} onChange={e => setDuelJack(e.target.checked)}/>{tr("Cochonnet noir collé", "Black jack stuck")}</label>
        <div className="tossit-entry-field"><strong>Kiss (+1)</strong>
          <TossitCountChoices value={duelKiss} max={state.dartsPerPlayer} label="Kiss" onChange={setDuelKiss}/></div>
        <div className="tossit-entry-field"><strong>Jumpover (+3)</strong>
          <TossitCountChoices value={duelJump} max={state.dartsPerPlayer} label="Jumpover" onChange={setDuelJump}/></div>
        <TossitEntrySummary>{tr("Points du tour", "Turn points")}: +{duelJack ? duelStuck + duelKiss + duelJump * 3 : 0}{!duelJack && ` · ${tr("cochonnet non collé", "black jack not stuck")}`}</TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} onClick={() => { if (commit({ kind: "duel", stuck: duelStuck, jackStuck: duelJack, kiss: duelKiss, jumpover: duelJump })) { setDuelStuck(0); setDuelJack(false); setDuelKiss(0); setDuelJump(0); } }}>{tr("VALIDER LE TOUR", "CONFIRM TURN")}</button>
      </section>}
      {mode === "border" && <section className="tossit-mode-panel" style={panel}>
        <h3 style={{ marginTop: 0 }}>CROSS THE BORDER</h3>
        <p className="tossit-assist-text">{tr("Pour chaque ventouse : ratée, mauvais côté ou valide. Mesurez en cm seulement les ventouses valides. Les points sont calculés avant validation.", "For each dart: miss, wrong side or valid. Only valid darts need a distance in cm. Points are previewed before confirmation.")}</p>
        {state.players.map(player => <div key={player.id} className="tossit-score-entry-card">
          <strong>{player.name}</strong>
          {(borderDarts[player.id] || []).map((dart, index) => <div key={index} className="tossit-throw-row">
            <strong>{tr("Ventouse", "Dart")} {index + 1}</strong>
            <TossitQuickChoices<BorderDart["kind"]> value={dart.kind} columns={3} label={`${player.name} — ${tr("Ventouse", "Dart")} ${index + 1}`}
              options={[{ value: "miss", label: tr("Ratée", "Miss") }, { value: "wrong", label: tr("Mauvais côté", "Wrong side") }, { value: "valid", label: tr("Valide", "Valid") }]}
              onChange={kind => setBorderDarts(old => ({ ...old, [player.id]: old[player.id].map((d,n) => n === index ? { ...d, kind } : d) }))}/>
            {dart.kind === "valid" && <label className="tossit-border-distance">{tr("Distance à la ligne (cm)", "Distance to line (cm)")}
              <input type="text" inputMode="decimal" autoComplete="off" aria-label={`${tr("Distance", "Distance")} ${player.name} ${index + 1}`}
                placeholder="ex. 2,5" style={input} value={dart.cm}
                onChange={e => setBorderDarts(old => ({ ...old, [player.id]: old[player.id].map((d,n) => n === index ? { ...d, cm: e.target.value } : d) }))}/>
            </label>}
          </div>)}
        </div>)}
        <TossitEntrySummary>
          <strong>{tr("Aperçu avant validation", "Preview before confirmation")}</strong>
          {state.players.map(player => <span key={player.id} className="tossit-preview-line">
            {player.name} : <b>+{borderPreview.ready ? borderPreview.gain[player.id] : "—"}</b> {tr("point(s)", "point(s)")}
            <small>· {borderPreview.wrongSide[player.id] || 0} {tr("mauvais côté", "wrong side")}</small>
          </span>)}
          {!borderPreview.ready && <span role="status">{tr("Renseignez les distances des ventouses valides.", "Enter distances for all valid darts.")}</span>}
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={!borderPreview.ready} onClick={submitBorder}>{tr("CALCULER & VALIDER LA MANCHE", "SCORE ROUND")}</button>
      </section>}
      {mode === "tictac" && <section className="tossit-mode-panel tossit-mode-panel--tictac" style={panel}>
        <div className="tossit-special-mode-heading"><span>✦ {tr("MORPION TOSSIT", "TIC-TAC-TOSSIT")}</span><b>{state.gridSize}×{state.gridSize} · {tr("ALIGNER", "CONNECT")} {state.gridSize - 1}</b></div>
        <div className="tossit-special-turn"><TossitPlayerAvatar player={targetActive}/><div><small>{tr("À TOI DE JOUER", "YOUR TURN")}</small><strong>{targetActive.name}</strong></div></div>
        <p className="tossit-assist-text">{tr("Choisissez la case réellement atteinte, même occupée, ou un raté. Aucun tour n'est enregistré avant confirmation.", "Choose the actual hit cell, including an occupied one, or a miss. No turn is recorded until confirmation.")}</p>
        <div className="tossit-tictac-board" role="group" aria-label={tr("Grille Morpion TOSSIT", "TOSSIT tic-tac grid")}
          style={{ "--tossit-grid-size": state.gridSize } as React.CSSProperties}>
          {state.board.map((cell, index) => <button type="button" key={index} className="tossit-tictac-cell" data-occupied={cell ? "true" : "false"} data-owner={cell === state.players[0].id ? "first" : cell ? "second" : "none"}
            aria-pressed={tictacSelection === index} aria-label={`${tr("Case", "Cell")} ${index + 1}${cell ? ` · ${tr("Occupée par", "Occupied by")} ${state.players.find(p => p.id === cell)?.name}` : ` · ${tr("Libre", "Free")}`}`}
            onClick={() => setTictacSelection(tictacSelection === index ? null : index)}>
            <small aria-hidden="true">{String(index + 1).padStart(2, "0")}</small><span aria-hidden="true">{cell ? (cell === state.players[0].id ? "●" : "✦") : "·"}</span>
          </button>)}
        </div>
        <div className="tossit-tictac-legend"><span><i aria-hidden="true">●</i> {state.players[0]?.name}</span><span><i aria-hidden="true">✦</i> {state.players[1]?.name}</span><b>{tr("Aligner", "Connect")} {state.gridSize - 1}</b></div>
        <div className="tossit-tictac-actions">
          <button type="button" aria-pressed={tictacSelection === "miss"} className="tossit-tictac-miss" style={secondary} onClick={() => setTictacSelection(tictacSelection === "miss" ? null : "miss")}>{tr("VENTOUSE MANQUÉE", "MISSED DART")}</button>
          <button type="button" className="tossit-confirm-button" style={button} disabled={tictacSelection === null} onClick={() => { if (tictacSelection !== null && commit({ kind: "tictac", cell: tictacSelection === "miss" ? null : tictacSelection })) setTictacSelection(null); }}>{tr("CONFIRMER LE TOUR", "CONFIRM TURN")}</button>
        </div>
        <p className="tossit-selection-feedback" role="status" aria-live="polite">{tictacSelection === null ? tr("Choisissez d’abord une case ou un raté.", "First choose a cell or a miss.") : tictacSelection === "miss" ? tr("Raté sélectionné — à confirmer", "Miss selected — confirm to record") : state.board[tictacSelection] !== null ? `${tr("Case", "Cell")} ${tictacSelection + 1} · ${tr("déjà occupée : aucun nouveau point, tour consommé", "already occupied: no new point, turn used")}` : `${tr("Case", "Cell")} ${tictacSelection + 1} · ${tr("libre, à confirmer", "free, confirm to record")}`}</p>
      </section>}
      {mode === "battle" && <section className="tossit-mode-panel" style={panel}>
        <h3>⚔️ BATTLE MODE</h3>
        <p className="tossit-assist-text">{tr("Comptez les ventouses collées de chaque joueur. Le meilleur total désigne qui lance la noire ; une égalité se départage avec pierre-feuille-ciseaux.", "Count each player's stuck darts. The highest count throws the black jack; settle ties with rock-paper-scissors.")}</p>
        {players.map(p => <div className="tossit-entry-field" key={p.id}><strong>{p.name} · {tr("ventouses collées", "stuck darts")}</strong>
          <TossitCountChoices value={battleStuck[p.id] ?? 0} max={state.dartsPerPlayer} label={`${p.name} · ${tr("ventouses collées", "stuck darts")}`}
            onChange={value => { setBattleStuck(old => ({ ...old, [p.id]: value })); setBattleClosest(""); setBattleTieWinner(""); }}/></div>)}
        {(battleStuck[players[0].id] ?? 0) === (battleStuck[players[1].id] ?? 0) && <div className="tossit-entry-field">
          <strong>{tr("Gagnant pierre-feuille-ciseaux", "Rock-paper-scissors winner")}</strong>
          <TossitQuickChoices<string> value={battleTieWinner} label={tr("Gagnant du départage", "Tiebreak winner")} columns={2}
            options={players.map(p => ({ value: p.id, label: p.name }))} onChange={setBattleTieWinner}/></div>}
        <TossitEntrySummary>{tr("Lance la noire", "Throws black jack")}: {(() => { const [a, b] = players; const sa = battleStuck[a.id] ?? 0, sb = battleStuck[b.id] ?? 0; return sa === sb ? (players.find(p => p.id === battleTieWinner)?.name || "—") : (sa > sb ? a : b).name; })()}</TossitEntrySummary>
        <label className="tossit-check-option"><input type="checkbox" checked={battleJack} onChange={e => { setBattleJack(e.target.checked); setBattleClosest(""); }}/>{tr("Cochonnet noir collé", "Black jack stuck")}</label>
        {battleJack && (battleStuck[players[0].id] ?? 0) + (battleStuck[players[1].id] ?? 0) > 0 && <div className="tossit-entry-field">
          <strong>{tr("Couleur la plus proche", "Closest coloured dart")}</strong>
          <TossitQuickChoices<string> value={battleClosest} label={tr("Couleur la plus proche", "Closest coloured dart")} columns={2}
            options={players.filter(p => (battleStuck[p.id] ?? 0) > 0).map(p => ({ value: p.id, label: p.name }))} onChange={setBattleClosest}/></div>}
        <TossitEntrySummary>{battleJack && battleClosest ? `${players.find(p => p.id === battleClosest)?.name} · +1 ${tr("manche", "round")}` : tr("Aucune manche attribuée avant confirmation d'une couleur proche et du cochonnet.", "No round is awarded until the jack and closest colour are confirmed.")}</TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }}
          disabled={((battleStuck[players[0].id] ?? 0) === (battleStuck[players[1].id] ?? 0) && !battleTieWinner) || (battleJack && (battleStuck[players[0].id] ?? 0) + (battleStuck[players[1].id] ?? 0) > 0 && !battleClosest)}
          onClick={() => { if (commit({ kind: "battle", stuck: battleStuck, tieWinnerId: (battleStuck[players[0].id] ?? 0) === (battleStuck[players[1].id] ?? 0) ? battleTieWinner || undefined : undefined, jackStuck: battleJack, closestPlayerId: battleJack ? battleClosest || undefined : undefined })) { setBattleStuck({}); setBattleTieWinner(""); setBattleJack(false); setBattleClosest(""); } }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      {mode === "sniper" && <section className="tossit-mode-panel" style={panel}>
        <h3>🎯 EL SNIPER</h3>
        <p className="tossit-assist-text">{tr("Validez un essai sans réussite ou la première ventouse réellement empilée sur la Mega dart.", "Confirm an unsuccessful attempt or the first dart actually stacked on the Mega dart.")}</p>
        <div className="tossit-entry-field"><strong>{tr("Résultat observé", "Observed result")}</strong>
          <TossitQuickChoices<typeof sniperOutcome> value={sniperOutcome} label={tr("Résultat observé", "Observed result")} columns={3}
            options={[{ value: "miss", label: tr("Raté", "Miss") }, { value: "mega", label: "Mega dart" }, { value: "ultimate", label: "Ultimate trick" }]}
            onChange={value => { setSniperOutcome(value); setSniperWinner(""); }}/></div>
        {sniperOutcome !== "miss" && <div className="tossit-entry-field"><strong>{tr("Joueur ayant réussi en premier", "First successful player")}</strong>
          <TossitQuickChoices<string> value={sniperWinner} label={tr("Joueur gagnant", "Winning player")} columns={Math.min(players.length, 3)}
            options={players.map(p => ({ value: p.id, label: p.name }))} onChange={setSniperWinner}/></div>}
        <TossitEntrySummary>{sniperOutcome === "miss" ? tr("Aucun vainqueur — le défi continue.", "No winner — challenge continues.") : sniperWinner ? `${players.find(p => p.id === sniperWinner)?.name} · ${tr("victoire immédiate", "instant win")}` : tr("Sélectionnez le vainqueur avant de confirmer.", "Select the winner before confirming.")}</TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={sniperOutcome !== "miss" && !sniperWinner}
          onClick={() => { if (commit({ kind: "sniper", outcome: sniperOutcome, playerId: sniperOutcome !== "miss" ? sniperWinner || undefined : undefined })) { setSniperOutcome("miss"); setSniperWinner(""); } }}>{tr("VALIDER LE RÉSULTAT", "CONFIRM RESULT")}</button>
      </section>}
      {mode === "conquest" && <section className="tossit-mode-panel" style={panel}>
        <h3>🌈 COLOR CONQUEST</h3>
        <p className="tossit-assist-text">{tr("Sélectionnez la couleur annoncée et le nombre à atteindre ; seules les ventouses de cette couleur comptent.", "Choose the called colour and required number; only matching stuck darts count.")}</p>
        <div className="tossit-entry-field"><strong>{tr("Couleur demandée", "Called colour")}</strong>
          <TossitQuickChoices<string> value={conquestColor} label={tr("Couleur demandée", "Called colour")} columns={3}
            options={TOSSIT_COLORS.map((color, i) => ({ value: color, label: tr(color, ["Red", "Blue", "Green", "Yellow", "Pink", "Purple"][i] ?? color) }))}
            onChange={value => { setConquestColor(value); setConquestFirst(""); }}/></div>
        <div className="tossit-entry-field"><strong>{tr("Nombre à atteindre", "Required darts")}</strong>
          <TossitCountChoices from={1} value={Math.min(conquestRequired, state.dartsPerPlayer)} max={state.dartsPerPlayer} label={tr("Nombre à atteindre", "Required darts")} onChange={value => { setConquestRequired(value); setConquestFirst(""); }}/></div>
        {players.map(p => <div className="tossit-entry-field" key={p.id}><strong>{p.name} · {tr("ventouses de la couleur collées", "matching darts stuck")}</strong>
          <TossitCountChoices value={conquestStuck[p.id] ?? 0} max={state.dartsPerPlayer} label={`${p.name} · ${tr("ventouses de la couleur collées", "matching darts stuck")}`}
            onChange={value => { setConquestStuck(old => ({ ...old, [p.id]: value })); setConquestFirst(""); }}/></div>)}
        {players.every(p => (conquestStuck[p.id] ?? 0) >= Math.min(conquestRequired, state.dartsPerPlayer)) && <div className="tossit-entry-field"><strong>{tr("Quelle équipe a réussi en premier ?", "Which team completed first?")}</strong>
          <TossitQuickChoices<string> value={conquestFirst} label={tr("Équipe la plus rapide", "First completing team")} columns={2}
            options={players.map(p => ({ value: p.id, label: p.name }))} onChange={setConquestFirst}/></div>}
        <TossitEntrySummary>{(() => { const qualified = players.filter(p => (conquestStuck[p.id] ?? 0) >= Math.min(conquestRequired, state.dartsPerPlayer)); const lead = qualified.length === 1 ? qualified[0] : qualified.length === 2 ? players.find(p => p.id === conquestFirst) : null; return lead ? `${lead.name} · +1 ${tr("manche", "round")}` : qualified.length === 2 ? tr("Sélectionnez l'équipe qui a terminé en premier.", "Select the team that completed first.") : tr("Objectif non atteint — aucune manche attribuée.", "Target not reached — no round awarded."); })()}</TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%", marginTop: 14 }}
          disabled={players.every(p => (conquestStuck[p.id] ?? 0) >= Math.min(conquestRequired, state.dartsPerPlayer)) && !conquestFirst}
          onClick={() => { if (commit({ kind: "conquest", color: conquestColor, required: Math.min(conquestRequired, state.dartsPerPlayer), stuck: conquestStuck, firstId: state.players.every(p => (conquestStuck[p.id] ?? 0) >= Math.min(conquestRequired, state.dartsPerPlayer)) ? conquestFirst || undefined : undefined })) { setConquestStuck({}); setConquestFirst(""); } }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      {mode === "river" && <section className="tossit-mode-panel tossit-mode-panel--river" style={panel}>
        <div className="tossit-special-mode-heading"><span>🌊 RIVER</span><b>{tr("CIBLE", "TARGET")} 50 {tr("PTS", "PTS")}</b></div>
        <div className="tossit-river-lanes" aria-label={tr("Repère des zones du tapis", "Mat zone guide")}>
          <div><strong>{tr("CAMP ADVERSE", "OPPONENT SIDE")}</strong><small>{tr("Mes points", "My points")}</small></div>
          <div className="tossit-river-lanes__water"><strong>{tr("RIVIÈRE", "RIVER")}</strong><small>{tr("Fin du tour", "Ends turn")}</small></div>
          <div><strong>{tr("MON CAMP", "MY SIDE")}</strong><small>{tr("Points adverses", "Opponent points")}</small></div>
        </div>
        <div className="tossit-dart-rail" aria-label={tr("Suivi des ventouses", "Dart progress")}>{riverLandings.map((hit, i) =>
          <span key={i} data-stop={riverStop >= 0 && i > riverStop ? "true" : "false"} data-water={hit.kind === "river" ? "true" : "false"}>
            {tr("V", "D")}{i + 1} · {riverStop >= 0 && i > riverStop ? "—" : hit.kind === "river" ? "🌊" : hit.kind === "miss" ? "×" : hit.points}
          </span>)}</div>
        <p className="tossit-assist-text">{tr("Renseignez la zone de chaque ventouse. Les points sont ceux inscrits sur votre tapis ; jouer dans son camp rapporte à l'adversaire. La rivière termine immédiatement le tour.", "Record each dart's zone. Use the points printed on your mat; landing on your own side scores for the opponent. The river ends the turn immediately.")}</p>
        {riverLandings.map((hit, i) => { const cutAt = riverLandings.findIndex(x => x.kind === "river"); return cutAt >= 0 && i > cutAt ? null : <div key={i} className="tossit-throw-row">
          <strong>{tr("Ventouse", "Dart")} {i + 1}</strong>
          <TossitQuickChoices<RiverLanding["kind"]> value={hit.kind} label={`${tr("Résultat", "Result")} ${i + 1}`} columns={4}
            options={[{value:"miss",label:tr("Ratée", "Miss")}, {value:"opponent",label:tr("Adverse", "Opp.")}, {value:"own",label:tr("Mon camp", "Own")}, {value:"river",label:tr("Rivière", "River")}]}
            onChange={kind => setRiverLandings(v => v.map((x, idx) => idx === i ? { kind, points: kind === "own" || kind === "opponent" ? x.points : 0 } : x))}/>
          {(hit.kind === "own" || hit.kind === "opponent") && <label className="tossit-river-points">{tr("Points de la zone", "Zone points")}
            <input aria-label={`${tr("Valeur", "Value")} ${i + 1}`} type="number" inputMode="numeric" min={0} max={100} step={1} style={input} value={hit.points}
              onChange={e => setRiverLandings(v => v.map((x, idx) => idx === i ? { ...x, points: Math.min(100, Math.max(0, Number(e.target.value) || 0)) } : x))}/></label>}
        </div>; })}
        <div className="tossit-river-preview" role="status" aria-live="polite">
          <div><small>{tr("CAMP QUI LANCE", "THROWING SIDE")}</small><strong>{targetActive.name}</strong><b>+{riverAttackPoints}</b></div>
          <div><small>{tr("CAMP ADVERSE", "OTHER SIDE")}</small><strong>{riverOpponent?.name || "—"}</strong><b>+{riverOwnPoints}</b></div>
        </div>
        <div className="tossit-entry-field"><strong>{tr("Bonus Kiss (+2)", "Kiss bonus (+2)")}</strong>
          <TossitCountChoices value={riverKiss} max={state.dartsPerPlayer} label={tr("Nombre de Kiss", "Number of Kisses")} onChange={setRiverKiss} columns={4}/></div>
        <label className="tossit-check-option"><input type="checkbox" checked={riverJump} onChange={e => setRiverJump(e.target.checked)}/>{tr("Jumpover (+9) · score adverse remis à zéro", "Jumpover (+9) · resets opponent's score")}</label>
        {riverStop >= 0 && <div className="tossit-river-stop-note" role="status">🌊 {tr(`Rivière à la ventouse ${riverStop + 1} : tirs suivants annulés.`, `River on dart ${riverStop + 1}: later throws are ignored.`)}</div>}
        <button className="tossit-confirm-button" style={{ ...button, width: "100%", marginTop: 14 }} onClick={() => { const cutAt = riverLandings.findIndex(x => x.kind === "river"); const landings = cutAt >= 0 ? riverLandings.slice(0, cutAt + 1) : riverLandings; if (commit({ kind: "river", landings, kiss: riverKiss, jumpover: riverJump })) { setRiverLandings(Array.from({ length: state.dartsPerPlayer }, (): RiverLanding => ({ kind: "miss", points: 0 }))); setRiverKiss(0); setRiverJump(false); } }}>{tr("VALIDER LE TOUR", "CONFIRM TURN")}</button>
      </section>}
      {mode === "cornhole" && <section className="tossit-mode-panel" style={panel}>
        <h3 style={{ marginTop: 0 }}>🎯 CORNHOLE</h3>
        <p style={{ fontSize: 13, opacity: .78 }}>{tr("Chaque équipe lance trois ventouses : trou +3, planche +1, ratée 0. Si les trois vont dans le trou, ajoutez la série de relance. Kiss +1 et Jumpover multiplient le total de manche.", "Each side throws 3 darts: hole +3, board +1, miss 0. If all three land in the hole, add the immediate extra set. Kiss +1; Jumpovers multiply the round subtotal.")}</p>
        {state.players.map(p => { const darts = cornThrows[p.id] ?? ["miss", "miss", "miss"]; const canRethrow = darts.length < 30 && darts.slice(-3).every(x => x === "hole"); return <div key={p.id} style={{ ...panel, marginBottom: 10 }}>
          <strong>{p.name}</strong><div className="tossit-throw-list">
            {darts.map((hit, i) => <div key={i} className="tossit-throw-row"><strong>{tr("Ventouse", "Dart")} {i + 1}</strong>
              <TossitQuickChoices<CornholeLanding> value={hit} label={`${p.name} — ${tr("ventouse", "dart")} ${i + 1}`} columns={3}
                options={[{value:"miss",label:tr("0 · Ratée", "0 · Miss")}, {value:"board",label:tr("1 · Planche", "1 · Board")}, {value:"hole",label:tr("3 · Trou", "3 · Hole")} ]}
                onChange={landing => setCornThrows(v => ({ ...v, [p.id]: darts.map((x, idx) => idx === i ? landing : x) }))}/>
            </div>)}
          </div>
          <div className="tossit-selection-feedback" role="status">
            {tr("Total brut de la manche", "Raw round total")}: {(darts.reduce((n,hit)=>n+(hit === "hole"?3:hit === "board"?1:0),0)
              + Array.from({length:darts.length/3},(_,i)=>darts.slice(i*3,i*3+3).every(hit=>hit === "hole")?9:0).reduce((a,b)=>a+b,0)
              +(cornKiss[p.id]??0))*(1+(cornJump[p.id]??0))} pts
          </div>
          {canRethrow && <button style={secondary} onClick={() => setCornThrows(v => ({ ...v, [p.id]: [...darts, "miss", "miss", "miss"] as CornholeLanding[] }))}>+ {tr("Série de 3 relances", "3 extra throws")}</button>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, marginTop: 8 }}><label>Kiss (+1)<select style={input} value={cornKiss[p.id] ?? 0} onChange={e => setCornKiss(v => ({ ...v, [p.id]: Number(e.target.value) }))}>{Array.from({ length: darts.length + 1 }, (_, i) => <option key={i}>{i}</option>)}</select></label><label>Jumpover (×2, ×3…)<select style={input} value={cornJump[p.id] ?? 0} onChange={e => setCornJump(v => ({ ...v, [p.id]: Number(e.target.value) }))}>{Array.from({ length: darts.length + 1 }, (_, i) => <option key={i}>{i}</option>)}</select></label></div>
        </div>; })}
        <p style={{ opacity: .73, fontSize: 12 }}>{tr("Annulation : seul l'écart des deux manches est marqué. Plus de 21 → 13 ; second bust consécutif → 0.", "Cancellation scoring: only the round difference counts. Over 21 → 13; consecutive bust → 0.")}</p>
        <button className="tossit-confirm-button" style={{ ...button, width: "100%" }} onClick={() => { if (commit({ kind: "cornhole", throws: cornThrows, kiss: Object.fromEntries(players.map(p => [p.id, cornKiss[p.id] ?? 0])), jumpover: Object.fromEntries(players.map(p => [p.id, cornJump[p.id] ?? 0])) })) { setCornThrows(Object.fromEntries(players.map(p => [p.id, ["miss", "miss", "miss"] as CornholeLanding[]]))); setCornKiss({}); setCornJump({}); } }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      {mode === "goalkeeper" && <section className="tossit-mode-panel" style={panel}>
        <h3 style={{ marginTop: 0 }}>⚽ GOALKEEPER — {targetActive.name}</h3>
        <p style={{ opacity: .75, fontSize: 13 }}>{tr("Saisissez les valeurs de trois fléchettes. Coin supérieur ou entre les jambes +3, au-dessus du but +2, côté +1, gardien −1, ratée 0.", "Record 3 darts. Top corner or between the legs +3, over goal +2, side +1, goalkeeper −1, miss 0.")}</p>
        {goalZones.map((hit, i) => <div key={i} className="tossit-throw-row"><strong>{tr("Ventouse", "Dart")} {i + 1}</strong>
          <TossitQuickChoices value={hit} label={`${tr("Ventouse", "Dart")} ${i + 1}`} columns={5}
            options={[{value:-1,label:"−1"},{value:0,label:"0"},{value:1,label:"+1"},{value:2,label:"+2"},{value:3,label:"+3"}]}
            onChange={score => setGoalZones(v => v.map((x,idx) => idx===i?score:x))}/>
        </div>)}
        <strong style={{ color: ACCENT, display: "block", marginBottom: 10 }}>{tr("Total", "Total")} {goalZones.reduce((n,v)=>n+v,0)} pts</strong>
        <button className="tossit-confirm-button" style={{ ...button, width: "100%" }} onClick={() => { if (commit({ kind: "goalkeeper", zones: goalZones })) setGoalZones([0,0,0]); }}>{tr("VALIDER LES 3 TIRS", "CONFIRM 3 THROWS")}</button>
      </section>}
      {mode === "football_pitch" && <section className="tossit-mode-panel tossit-mode-panel--football" style={panel}>
        <div className="tossit-special-mode-heading"><span>⚽ FOOTBALL PITCH</span><b>{tr("ATTAQUE", "DRIVE")} {state.pitch.drive}</b></div>
        <div className="tossit-football-duel">
          <div data-current={isPitchAttackerTurn ? "true" : "false"}><small>{tr("ATTAQUANT", "ATTACKER")}</small><strong>{pitchAttacker?.name || "—"}</strong><b>{state.pitch.attackerThrows}/6 {tr("TIRS", "SHOTS")}</b></div>
          <div className="tossit-football-duel__versus">VS</div>
          <div data-current={!isPitchAttackerTurn ? "true" : "false"}><small>{tr("DÉFENSEUR", "DEFENDER")}</small><strong>{pitchDefender?.name || "—"}</strong><b>{state.pitch.defenderThrows}/6 {tr("TIRS", "SHOTS")}</b></div>
        </div>
        <div className="tossit-football-progress">
          <div><small>{tr("CHEMIN VALIDÉ", "CONFIRMED PATH")}</small><strong>{state.pitch.chainLength}</strong></div>
          <div><small>{tr("BLOCAGES", "BLOCKS")}</small><strong>{state.pitch.blocks}</strong></div>
          <div><small>{tr("PASSE LONGUE", "LONG PASS")}</small><strong>{state.pitch.longPassUsed ? tr("UTILISÉE", "USED") : tr("DISPONIBLE", "READY")}</strong></div>
        </div>
        <div className="tossit-football-throw-track" aria-label={tr("Progression des lancers", "Throw progress")}>{Array.from({length:6}, (_,i) => <span key={i} data-attacker={i < state.pitch.attackerThrows ? "true" : "false"} data-defender={i < state.pitch.defenderThrows ? "true" : "false"}>{i + 1}</span>)}</div>
        <div className="tossit-special-turn"><TossitPlayerAvatar player={targetActive}/><div><small>{isPitchAttackerTurn ? tr("À L’ATTAQUE", "ATTACKING") : tr("EN DÉFENSE", "DEFENDING")}</small><strong>{targetActive.name}</strong></div></div>
        <p className="tossit-assist-text">{tr("Validez vous-même les contacts entre ventouses et l'action observée. Aucun suivi caméra automatique.", "Manually confirm dart contacts and the observed action. There is no automatic camera tracking.")}</p>
        <TossitQuickChoices<typeof pitchOutcome> value={displayedPitchOutcome}
          label={tr("Action du lancer", "Throw action")} columns={2} options={pitchOptions} onChange={setPitchOutcome}/>
        <div className="tossit-football-selected" role="status" aria-live="polite">{tr("Sélection provisoire", "Provisional selection")}: <strong>{pitchOptions.find(option => option.value === displayedPitchOutcome)?.label || "—"}</strong></div>
        <button className="tossit-confirm-button" style={{ ...button, width: "100%", marginTop: 12 }}
          onClick={() => { if (commit({ kind: "football_pitch", outcome: displayedPitchOutcome })) setPitchOutcome("miss"); }}>
          {tr("VALIDER LE LANCER", "CONFIRM THROW")}</button>
      </section>}
      {mode === "thief_cop" && <section className="tossit-mode-panel" style={panel}>
        <h3>🚔 THIEF & COP — {tr("Manche", "Round")} {state.events.length + 1}/{state.victoryTarget}</h3>
        <p style={{ color: ACCENT, fontWeight: 800 }}>{tr("Voleur", "Thief")}: {players[state.events.length % 2]?.name} · {tr("Policier", "Cop")}: {players[(state.events.length + 1) % 2]?.name}</p>
        <p className="tossit-assist-text">{tr("Chaque capture est sélectionnée par une touche. Takedown termine immédiatement la manche ; les tentatives suivantes sont ignorées.", "Select each capture with a touch. Takedown ends the round immediately; later attempts do not count.")}</p>
        {captures.map((hit, i) => <div key={i} className="tossit-throw-row">
          <strong>{tr("Tentative", "Attempt")} {i + 1}</strong>
          {thiefPreview.stoppedAfter >= 0 && i > thiefPreview.stoppedAfter ? <span className="tossit-assist-text">{tr("Terminée après Takedown", "Stopped after Takedown")}</span> :
            <TossitQuickChoices<ThiefCopCapture> value={hit} columns={3} label={`${tr("Tentative", "Attempt")} ${i + 1}`}
              options={[{ value: "miss", label: tr("0 · Échappé", "0 · Escaped") }, { value: "close", label: tr("+1 · Proche", "+1 · Close") }, { value: "direct", label: tr("+2 · Directe", "+2 · Direct") }, { value: "handcuff", label: "+4 · Handcuff" }, { value: "double_lock", label: "+6 · Double Lock" }, { value: "takedown", label: "Takedown" }]}
              onChange={result => setCaptures(old => old.map((value, n) => n === i ? result : (result === "takedown" && n > i ? "miss" : value)))}/>
          }
        </div>)}
        <TossitEntrySummary>
          {tr("Policier", "Cop")} {players[(state.events.length + 1) % 2]?.name} : <b>+{thiefPreview.points}</b> {tr("points prévus", "provisional points")}
          {thiefPreview.takedown ? ` · ${tr("Takedown : manche capturée", "Takedown: round captured")}` : ""}
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} onClick={() => { if (commit({ kind: "thief_cop", captures: thiefPreview.selected })) setCaptures(Array(state.dartsPerPlayer).fill("miss")); }}>{tr("VALIDER LES CAPTURES", "CONFIRM ARRESTS")}</button>
      </section>}
      {mode === "reach" && <section className="tossit-mode-panel" style={panel}>
        <h3>🟡 STICK & REACH — {targetActive.name}</h3>
        <p className="tossit-assist-text">{tr("Indiquez le nombre de ventouses collées et la plus haute mesure en centimètres. Saisie provisoire, sans enregistrement avant validation.", "Enter the number of stuck darts and the highest measurement in centimetres. Values are provisional until confirmed.")}</p>
        <div className="tossit-entry-field"><strong>{tr("Ventouses collées", "Stuck darts")}</strong>
          <TossitCountChoices label={tr("Ventouses collées", "Stuck darts")} value={reachStuck} max={state.dartsPerPlayer}
            onChange={n => { setReachStuck(n); if (n === 0) setReachCm("0"); else if (reachCm === "0") setReachCm(""); }}/>
        </div>
        <label className="tossit-measure-field">{tr("Hauteur maximale (cm)", "Maximum height (cm)")}
          <input type="text" inputMode="decimal" autoComplete="off" placeholder={tr("Ex. 145,5", "e.g. 145.5")}
            style={input} disabled={reachStuck === 0} value={reachCm}
            onChange={e => setReachCm(e.target.value)} aria-invalid={!reachPreview.ready && reachStuck > 0}/>
        </label>
        <TossitEntrySummary>
          <strong>{tr("Aperçu du passage", "Turn preview")}</strong>
          <span className="tossit-preview-line">{tr("Mesure", "Height")} : <b>{reachPreview.ready ? `${reachPreview.cm} cm` : "—"}</b>
            · {tr("Record conservé", "Best record")} : <b>{reachPreview.recordCm} cm</b>
            · {tr("Cumul collées", "Total stuck")} : <b>{reachPreview.totalStuck}</b></span>
          {!reachPreview.ready && <small>{tr("Entrez une hauteur de 0,1 à 350 cm (une décimale maximum) dès qu'au moins une ventouse colle.", "Enter a height from 0.1 to 350 cm (max one decimal) when at least one dart sticks.")}</small>}
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={!reachPreview.ready}
          onClick={() => { if (commit({ kind: "reach", stuck: reachStuck, bestCm: reachPreview.cm })) { setReachCm("0"); setReachStuck(0); } }}>{tr("VALIDER LE PASSAGE", "CONFIRM TURN")}</button>
      </section>}
      {mode === "rainbow" && <section className="tossit-mode-panel" style={panel}>
        <h3>🌈 RAINBOW RING & STACK — {targetActive.name}</h3>
        <p className="tossit-assist-text">{tr("Défi créatif MSS : 1 point par couleur distincte ou niveau empilé, +3 si la création est terminée. Barème non officiel.", "MSS creative challenge: 1 point per distinct colour or stacked level, +3 for a completed creation. Not official scoring.")}</p>
        <div className="tossit-entry-field"><strong>{tr("Type de création", "Creative challenge")}</strong>
          <TossitQuickChoices value={rainbowPattern} columns={3} label={tr("Type de création", "Creative challenge")}
            options={[{ value: "ring", label: tr("Anneau", "Ring") }, { value: "shape", label: tr("Motif", "Shape") }, { value: "stack", label: tr("Tour", "Stack") }]}
            onChange={pattern => { setRainbowPattern(pattern); setRainbowColors(0); setRainbowStack(0); setRainbowCompleted(false); }}/>
        </div>
        <div className="tossit-entry-field"><strong>{rainbowPattern === "stack" ? tr("Niveaux empilés", "Stacked levels") : tr("Couleurs distinctes", "Distinct colours")}</strong>
          {rainbowPattern === "stack" ?
            <TossitCountChoices value={rainbowStack} max={state.dartsPerPlayer} label={tr("Niveaux empilés", "Stacked levels")}
              onChange={n => { setRainbowStack(n); if (n < 2) setRainbowCompleted(false); }}/> :
            <TossitCountChoices value={rainbowColors} max={6} label={tr("Couleurs distinctes", "Distinct colours")}
              onChange={n => { setRainbowColors(n); if (n < 3) setRainbowCompleted(false); }}/>}</div>
        <div className="tossit-entry-field"><strong>{tr("Création terminée", "Creation completed")}</strong>
          <TossitQuickChoices value={rainbowCompleted ? "yes" : "no"} columns={2} label={tr("Création terminée", "Creation completed")}
            options={[{ value: "no", label: tr("Non · +0", "No · +0") }, { value: "yes", label: tr("Oui · +3", "Yes · +3") }]}
            onChange={answer => setRainbowCompleted(answer === "yes" && rainbowPreview.eligibleToComplete)}/>
          {!rainbowPreview.eligibleToComplete && <small>{tr("Bonus +3 disponible dès 3 couleurs distinctes ou 2 niveaux empilés.", "The +3 bonus requires 3 distinct colours or 2 stacked levels.")}</small>}
        </div>
        <TossitEntrySummary><strong>{tr("Points provisoires MSS", "Provisional MSS points")}</strong>
          <span className="tossit-preview-line"><b>+{rainbowPreview.points}</b> = {rainbowPreview.base} {rainbowPattern === "stack" ? tr("niveaux", "levels") : tr("couleurs", "colours")} + {rainbowPreview.bonus} {tr("bonus", "bonus")}</span>
          <small>{targetActive.name} : {state.scores[targetActive.id] ?? 0} + {rainbowPreview.points} = {(state.scores[targetActive.id] ?? 0) + rainbowPreview.points}</small>
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={!rainbowPreview.ready}
          onClick={() => { if (commit({ kind: "rainbow", pattern: rainbowPattern, colors: rainbowPattern === "stack" ? 0 : rainbowColors, stackHeight: rainbowPattern === "stack" ? rainbowStack : 0, completed: rainbowCompleted })) { setRainbowColors(0); setRainbowStack(0); setRainbowCompleted(false); } }}>{tr("VALIDER LE DÉFI", "CONFIRM CHALLENGE")}</button>
      </section>}
      {mode === "chores" && <section className="tossit-mode-panel" style={panel}>
        <h3>🧹 CHORES — {targetActive?.name}</h3>
        <p className="tossit-assist-text">{tr("Choisissez l'action, le destinataire et la corvée de chaque ventouse. Le récapitulatif est provisoire : aucune tâche ne change avant validation.", "Choose an effect, recipient and chore for each dart. The summary is provisional: no task changes before confirmation.")}</p>
        {choreThrows.map((dart, i) => <div key={i} className="tossit-score-entry-card">
          <strong>{tr("Ventouse", "Dart")} {i + 1}</strong>
          <div className="tossit-entry-field"><strong>{tr("Action", "Effect")}</strong>
            <TossitQuickChoices<ChoreThrow["effect"]> value={dart.effect} columns={3} label={`${tr("Action", "Effect")} ${i + 1}`}
              options={[{ value: "miss", label: tr("Ratée", "Miss") }, { value: "chore", label: tr("+1 · Corvée", "+1 · Chore") }, { value: "free_day", label: "Free Day" }, { value: "kiss", label: "Kiss (−1)" }, { value: "jumpover", label: "Jumpover (+2)" }, { value: "double_trouble", label: "Double Trouble (−1)" }]}
              onChange={effect => setChoreThrows(old => old.map((value,n) => n === i ? { ...value, effect } : value))}/>
          </div>
          {dart.effect !== "miss" && <div className="tossit-entry-field"><strong>{tr("Destinataire", "Recipient")}</strong>
            <TossitQuickChoices value={dart.recipientId || ""} columns={Math.min(players.length, 3)} label={`${tr("Destinataire", "Recipient")} ${i + 1}`}
              options={players.map(player => ({ value: player.id, label: player.name }))}
              onChange={recipientId => setChoreThrows(old => old.map((value,n) => n === i ? { ...value, recipientId } : value))}/>
          </div>}
          {(["chore", "jumpover"].includes(dart.effect)) && <div className="tossit-entry-field"><strong>{tr("Corvée", "Chore")}</strong>
            <TossitQuickChoices value={dart.chore || ""} columns={3} label={`${tr("Corvée", "Chore")} ${i + 1}`}
              options={TOSSIT_CHORES.map(chore => ({ value: chore.id, label: tr(chore.fr, chore.en) }))}
              onChange={chore => setChoreThrows(old => old.map((value,n) => n === i ? { ...value, chore } : value))}/>
          </div>}
        </div>)}
        <TossitEntrySummary>
          <strong>{tr("Tâches après validation", "Tasks after confirmation")}</strong>
          {players.map(p => <span key={p.id} className="tossit-preview-line">
            {p.name} : <b>{chorePreview.counts[p.id] ?? 0}</b> {tr("tâche(s)", "task(s)")}
            <small>· {(chorePreview.pending[p.id] || []).map(id => tr(TOSSIT_CHORES.find(x => x.id === id)?.fr || id, TOSSIT_CHORES.find(x => x.id === id)?.en || id)).join(" · ") || "—"}</small>
          </span>)}
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={!chorePreview.ready} onClick={() => { if (commit({ kind: "chores", throws: choreThrows })) setChoreThrows(Array.from({ length: state.dartsPerPlayer }, () => ({ effect: "miss", recipientId: players[1]?.id ?? players[0]?.id, chore: TOSSIT_CHORES[0].id }))); }}>{tr("VALIDER LES TROIS TIRS", "CONFIRM THREE THROWS")}</button>
      </section>}
      {mode === "bottle" && <section className="tossit-mode-panel" style={panel}>
        <h3>🍾 CAPTURE THE BOTTLE — {tr("Manche", "Round")} {state.events.length + 1}/{state.victoryTarget}</h3>
        <p className="tossit-assist-text">{tr("Version familiale sans alcool (barème MSS) : +1 pour la ventouse la plus proche et +3 par ventouse sur la bouteille. Choisissez les résultats avant de confirmer la manche.", "Alcohol-free family version (MSS scoring): +1 for the closest dart and +3 per dart on the bottle. Enter results before confirming the round.")}</p>
        {players.map(p => <div key={p.id} className="tossit-score-entry-card">
          <strong>{p.name}</strong>
          <div className="tossit-entry-field"><strong>{tr("Ventouses collées", "Stuck darts")}</strong>
            <TossitCountChoices value={bottleStuck[p.id] ?? 0} max={state.dartsPerPlayer} label={`${p.name} · ${tr("Ventouses collées", "Stuck darts")}`}
              onChange={n => { setBottleStuck(old => ({ ...old, [p.id]: n })); setBottleOn(old => ({ ...old, [p.id]: Math.min(old[p.id] ?? 0, n) })); if (n === 0 && bottleClosest === p.id) setBottleClosest(""); }}/>
          </div>
          <div className="tossit-entry-field"><strong>{tr("Sur la bouteille", "On bottle")}</strong>
            <TossitCountChoices value={bottleOn[p.id] ?? 0} max={bottleStuck[p.id] ?? 0} label={`${p.name} · ${tr("Sur la bouteille", "On bottle")}`}
              onChange={n => setBottleOn(old => ({ ...old, [p.id]: n }))}/>
          </div>
          <span className="tossit-preview-line">{tr("Points provisoires", "Provisional points")} : <b>+{bottlePreview.points[p.id] ?? 0}</b></span>
        </div>)}
        <div className="tossit-entry-field"><strong>{tr("Ventouse la plus proche", "Closest dart")}</strong>
          <TossitQuickChoices value={bottleClosest} columns={Math.min(players.length + 1, 3)} label={tr("Ventouse la plus proche", "Closest dart")}
            options={[{ value: "", label: tr("Aucune", "None") }, ...players.filter(p => (bottleStuck[p.id] ?? 0) > 0).map(p => ({ value: p.id, label: p.name }))]}
            onChange={setBottleClosest}/>
        </div>
        <TossitEntrySummary><strong>{tr("Bilan de manche (barème MSS)", "Round summary (MSS scoring)")}</strong>
          {players.map(p => <span key={p.id} className="tossit-preview-line">{p.name} : <b>+{bottlePreview.points[p.id] ?? 0}</b> · {tr("Total prévu", "Projected total")} <b>{(state.scores[p.id] ?? 0) + (bottlePreview.points[p.id] ?? 0)}</b></span>)}
          {bottlePreview.needsClosest && <small>{tr("Choisissez le joueur dont la ventouse est la plus proche avant de valider.", "Choose the player with the closest dart before confirming.")}</small>}
        </TossitEntrySummary>
        <button type="button" className="tossit-confirm-button" style={{ ...button, width: "100%" }} disabled={!bottlePreview.ready}
          onClick={() => { if (commit({ kind: "bottle", stuck: Object.fromEntries(players.map(p => [p.id, bottleStuck[p.id] ?? 0])), onBottle: Object.fromEntries(players.map(p => [p.id, bottleOn[p.id] ?? 0])), closestPlayerId: bottlePreview.closestPlayerId })) { setBottleStuck({}); setBottleOn({}); setBottleClosest(""); } }}>{tr("VALIDER LA MANCHE", "CONFIRM ROUND")}</button>
      </section>}
      <button type="button" className="tossit-undo-button" style={{ ...secondary, width: "100%" }} disabled={!state.previous} onClick={() => { lastCommitAt.current = 0; setState((old) => undoTossitAction(old)); setTictacSelection(null); setError(""); }}>{tr("ANNULER LA DERNIÈRE SAISIE", "UNDO LAST ENTRY")}</button>
    </>}
    {error && <p role="alert" style={{ color: "#FFD3A0" }}>{error}</p>}
    {state.events.length > 0 && <section style={{ ...panel, marginTop: 14 }}><h3>{tr("Déroulement", "Round history")}</h3>{state.events.slice().reverse().map((event) => <p key={event.index} style={{ borderBottom: "1px solid #29494B", paddingBottom: 6, fontSize: 13 }}>#{event.index} — {event.explanation}</p>)}</section>}
    </div>
    </div>
  </Layout>;
}

export function TossitStats({ go }: { go: (route: any, params?: any) => void }) {
  const tr = useCopy();
  const [matches, setMatches] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    let active = true;
    History.list().then((rows) => { if (active) setMatches(rows.filter((r) => r?.kind === "tossit" || r?.sport === "tossit" || r?.payload?.sport === "tossit").filter((r) => r?.status === "finished")); })
      .catch(() => { if (active) setMatches([]); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const wins: Record<string, { name: string; games: number; wins: number }> = {};
  const modeCounts: Record<string, number> = {};
  for (const match of matches) {
    const id = String(match.summary?.mode || match.payload?.mode || match.mode || "classic");
    modeCounts[id] = (modeCounts[id] ?? 0) + 1;
  }
  matches.forEach((r) => { const people = Array.isArray(r.players) ? r.players : [];
    people.forEach((p: any) => { const id = String(p.id); if (!id) return; const entry = wins[id] || { name: String(p.name || id), games: 0, wins: 0 }; entry.games += 1; entry.wins += String(r.winnerId || r.summary?.winnerId) === id ? 1 : 0; wins[id] = entry; });
  });
  return <Layout className="tossit-stats-page"><Header title={tr("HISTORIQUE & STATS", "HISTORY & STATS")} mode="games" onBack={() => go("games")} />
    <h2>{tr("Statistiques TOSSIT", "TOSSIT statistics")}</h2><section style={panel}><strong>{tr("Parties enregistrées", "Recorded games")}</strong><div style={{ fontSize: 34, fontWeight: 900, color: ACCENT }}>{matches.length}</div></section>
    <MenuDecorCard />
    {loading && <p>{tr("Chargement de l'historique…", "Loading history…")}</p>}
    <h3>{tr("Modes joués", "Modes played")}</h3>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 9, marginBottom: 15 }}>
      {TOSSIT_MODES.filter(m => modeCounts[m.id]).map(m => <div key={m.id} style={{ ...panel, margin: 0, textAlign: "center" }}><strong style={{ fontSize: 12 }}>{m.title}</strong><div style={{ fontSize: 29, color: ACCENT, fontWeight: 900 }}>{modeCounts[m.id]}</div></div>)}
    </div>
    <h3>{tr("Classement joueurs", "Player ranking")}</h3><p style={{ opacity: .72, fontSize: 12 }}>{tr("Seules les victoires sont cumulées : les modes TOSSIT utilisent des unités de score différentes.", "Only wins are aggregated: TOSSIT modes use different scoring units.")}</p>{Object.values(wins).sort((a, b) => b.wins - a.wins).map((p) => <div key={p.name} style={{ ...panel, display: "flex", justifyContent: "space-between" }}><strong>{p.name}</strong><span>{p.wins}/{p.games} {tr("victoires", "wins")} · {Math.round(100 * p.wins / Math.max(1, p.games))}%</span></div>)}
    <h3>{tr("Dernières parties", "Recent matches")}</h3>{matches.slice(0, 40).map((r) => <div key={r.id} style={panel}><strong>{String(r.summary?.mode || r.payload?.mode || "tossit").toUpperCase()}</strong><span style={{ float: "right", fontSize: 12 }}>{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ""}</span><p style={{ marginBottom: 0 }}>{tr("Vainqueur", "Winner")}: {(r.players || []).find((p: any) => String(p.id) === String(r.winnerId || r.summary?.winnerId))?.name || "—"}</p></div>)}
    {!loading && !matches.length && <p>{tr("Aucune partie TOSSIT terminée pour le moment.", "No finished TOSSIT games yet.")}</p>}
    <button style={button} onClick={() => go("games")}>{tr("JOUER", "PLAY")}</button>
  </Layout>;
}
