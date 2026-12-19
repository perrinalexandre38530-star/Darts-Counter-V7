import { useKidsVisible } from "../kids/useKidsVisible";
import KidsEntry from "../kids/KidsEntry";
// ============================================
// src/pages/Games.tsx — Sélecteur de modes de jeu
// Style harmonisé avec TrainingMenu (cartes néon)
//
// ✅ CHANGE (REQUEST FINAL):
// - FAVORIS (centrés, sans i) + AUCUNE annotation
// - FAVORIS calculés automatiquement via le NOMBRE DE PARTIES JOUÉES (history)
// - Remettre les cartes TRAINING et TOURNOIS sous les favoris
//   et AU-DESSUS des onglets, séparés par une barre de séparation thème
// - IMPORTANT ROUTING :
//   * Carte TRAINING => ouvre le HUB Training (tab "training")
//   * Favori TRAINING => ouvre sa CONFIG dédiée si elle existe
//     - training_x01 => tab "training_x01" (TrainingX01Config)
//     - tour_horloge => tab "training_clock" (TrainingClockConfig)
//     - autres trainings => fallback vers "training" (hub)
// - Onglets colorisés par catégorie comme les favoris
// - SUPPRIMER l’onglet "TRAINING" (mais garder la carte TRAINING au-dessus)
//
// ✅ TICKERS
// - Ticker du haut (NewModesTicker): NEW + centre + PLAY (OK)
// - Ticker du bas (juste sous favoris): IMAGE SEULE (sans NEW/PLAY), cliquable
// - ✅ NEW: Intégrer un ticker discret DANS chaque carte de jeu (liste)
//   * 75% de la largeur, 100% de la hauteur
//   * côté droit (sous le bouton "i"), opacity faible
//   * dégradé des deux côtés pour fondre avec la carte
//
// ✅ Chargement images tickers:
// - Mets tes images: src/assets/tickers/ticker_<gameId>.png
// - Chargées via import.meta.glob
// ============================================

import { pickLegacyLocalizedText } from "../i18n/legacyLocalizedText";
import * as React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { useDevMode } from "../contexts/DevModeContext";
import InfoDot from "../components/InfoDot";
import GameDifficultyStars from "../components/GameDifficultyStars";
import GameDifficultyFilter from "../components/GameDifficultyFilter";
import DartsRelatedModesPanel from "../components/DartsRelatedModesPanel";
import { hasCricketVariantPreview } from "../components/MssCricketVariantPreview";
import { dartsGameFamily, dartsGameRelatedIds, dartsGameHasAlliedFamilies, dartsFamilyGameNavigation } from "../games/dartsGameFamilies";
import { mssGameDifficulty } from "../lib/mssVisualCharter";
import BackDot from "../components/BackDot";
import { InlineAdBanner, PageAdBanner } from "../monetization/AdSlot";
import { preloadInterstitialAd, showInterstitialAd } from "../monetization/provider";
import X01AwenaRulesVideo from "../components/X01AwenaRulesVideo";
import KillerAwenaRulesVideo from "../components/KillerAwenaRulesVideo";
import { hasSeenX01AwenaRulesIntro, markX01AwenaRulesIntroSeen } from "../lib/x01AwenaRulesIntro";
import { hasSeenKillerAwenaRulesIntro, markKillerAwenaRulesIntroSeen } from "../lib/killerAwenaRulesIntro";
import {
  DARTS_GAMES,
  GAME_CATEGORIES,
  GAME_SUBCATEGORIES,
  sortByPopularity,
  type GameCategory,
  type DartsGameDef,
} from "../games/dartsGameRegistry";
import { History } from "../lib/history";
import { devClickable, devVisuallyDisabled } from "../lib/devGate";
import { filterDartsGamesForCurrentRuntime } from "../config/androidStoreV1";

// ✅ NEW ticker component (haut seulement)
import NewModesTicker, { type NewModeTickerItem } from "../components/NewModesTicker";
import newGameBadge from "../assets/new_game.png";
import playBadge from "../assets/play.png";

// ✅ Tickers images (Vite): /src/assets/tickers/ticker_<gameId>.(png|webp|jpg|jpeg)
// Les Wave61 récents ont majoritairement été exportés en WEBP. On charge donc
// plusieurs extensions afin que les cartes Games affichent immédiatement les
// tickers déjà créés, sans devoir les réexporter en PNG.
const TICKERS = import.meta.glob([
  "../assets/tickers/*.png",
  "../assets/tickers/*.webp",
  "../assets/tickers/*.jpg",
  "../assets/tickers/*.jpeg",
  "../assets/tickers/*.svg",
], {
  eager: true,
  import: "default",
}) as Record<string, string>;

function findTickerById(id: string): string | null {
  const raw = String(id || "");
  if (!raw) return null;

  const requested = raw;

  // Accepte plusieurs conventions de nommage (underscore, tiret, espaces)
  // pour éviter les "missing ticker" lorsqu'un id diffère du nom de fichier.
  const norm = requested.trim().toLowerCase();
  const candidates = Array.from(
    new Set([
      norm,
      norm.replace(/\s+/g, "_"),
      norm.replace(/\s+/g, "-"),
      norm.replace(/-/g, "_"),
      norm.replace(/_/g, "-"),
      norm.replace(/[^a-z0-9_\-]/g, ""),
    ])
  ).filter(Boolean);

  const exts = ["png", "webp", "jpg", "jpeg", "svg"];

  for (const c of candidates) {
    const suffixes = exts.flatMap((ext) => [
      `/ticker_${c}.${ext}`,
      `/ticker-${c}.${ext}`,
    ]);
    for (const k of Object.keys(TICKERS)) {
      if (suffixes.some((suffix) => k.endsWith(suffix))) return TICKERS[k];
    }
  }
  return null;
}

type GamesView = "hub" | "favorites" | "all";

type Props = {
  setTab: (tab: any, params?: any) => void;
  params?: { gamesView?: string; gamesCategory?: string; gamesSubcategory?: string } | null;
};

type InfoGame = {
  gameId?: string;
  label: string;
  infoTitle?: string;
  infoBody?: string;
  ready: boolean;
};

type PlayCountMap = Record<string, number>;
type LastPlayedMap = Record<string, number>;

function safeUpper(s: string) {
  return (s || "").toUpperCase();
}

// Titres affichés dans la liste de jeux. Le registry reste en français pour ne
// toucher ni aux ids ni au routing, mais l'UI suit la langue active. Pour toute
// langue non FR sans traduction dédiée, on utilise l'anglais par défaut.
const GAME_LABELS_I18N: Record<string, { en: string; es?: string }> = {
  ptit_hun: { en: "LIL’ ONE", es: "PEQUEÑO 1" },
  five_lives: { en: "Five Lives", es: "Cinco vidas" },
  split_score: { en: "Split Score", es: "Split Score" },
  chase: { en: "CHASE", es: "CHASE" },
  gros_6: { en: "Big 6", es: "Gran 6" },
  killer_progressive: { en: "Progressive Killer", es: "Killer progresivo" },
  attrape_moi: { en: "Catch Me If You Can!", es: "¡Atrápame si puedes!" },
  president: { en: "President", es: "Presidente" },
  kilo_de_merde: { en: "Kilo de merde", es: "Kilo de mierda" },
  football: { en: "Football (Soccer)", es: "Fútbol" },
  loterie: { en: "Lottery", es: "Lotería" },
  bastard: { en: "Bastard", es: "Bastardo" },
  fun_gages: { en: "Dares / Fun Mode", es: "Retos / Modo Fun" },
  tour_horloge: { en: "Around the Clock", es: "Vuelta al reloj" },
  enculette: { en: "Enculette / Cow", es: "Enculette / Vaca" },
  une_ptite_raclette: { en: "Fancy a Raclette?", es: "¿Una raclette?" },
};

function localizedGameLabel(game: DartsGameDef | null | undefined, langCode: any): string {
  if (!game) return "";
  const lang = String(langCode || "fr").toLowerCase();
  if(game.id==="jdc")return "JDC";
  const fr = String(game.label || game.id || "");
  const entry = GAME_LABELS_I18N[String(game.id || "")];
  const en = entry?.en || fr;
  const es = entry?.es || en;
  return pickLegacyLocalizedText(lang, fr, en, es);
}

const CATEGORY_LABELS_I18N: Record<string, { en: string; es: string }> = {
  classic: { en: "Classics", es: "Clásicos" },
  variant: { en: "Variants", es: "Variantes" },
  challenge: { en: "Challenges", es: "Desafíos" },
  fun: { en: "Fun", es: "Diversión" },
  training: { en: "Training", es: "Entrenamiento" },
};

function localizedCategoryLabel(id: string, fallback: string, langCode: any): string {
  const lang = String(langCode || "fr").toLowerCase();
  const entry = CATEGORY_LABELS_I18N[id];
  return pickLegacyLocalizedText(lang, fallback, entry?.en || fallback, entry?.es || entry?.en || fallback);
}

const SUBCATEGORY_LABELS_I18N: Record<string, { en: string; es: string }> = {
  "classic:classic": { en: "Classics", es: "Clásicos" },
  "classic:traditional": { en: "Traditional games", es: "Juegos tradicionales" },
  "classic:electronic": { en: "Electronic classics", es: "Clásicos electrónicos" },
  "variant:other": { en: "Other variants", es: "Otras variantes" },
  "challenge:scoring": { en: "Scoring", es: "Puntuación" },
  "challenge:precision": { en: "Precision", es: "Precisión" },
  "challenge:performance": { en: "Performance", es: "Rendimiento" },
  "challenge:duel": { en: "Duel", es: "Duelo" },
  "challenge:elimination": { en: "Elimination", es: "Eliminación" },
  "challenge:other": { en: "Other challenges", es: "Otros desafíos" },
  "fun:arcade": { en: "Arcade", es: "Arcade" },
  "fun:party": { en: "Party & group games", es: "Fiesta y juegos de grupo" },
  "fun:battle": { en: "Duel & combat", es: "Duelo y combate" },
  "fun:strategie": { en: "Strategy", es: "Estrategia" },
  "fun:survie": { en: "Survival", es: "Supervivencia" },
  "fun:reflexion": { en: "Puzzle & board", es: "Reflexión y tablero" },
  "fun:aventure": { en: "Adventure & exploration", es: "Aventura y exploración" },
  "fun:histoire": { en: "History & conquest", es: "Historia y conquista" },
  "fun:mythes": { en: "Myths & fantasy", es: "Mitos y fantasía" },
  "fun:extreme": { en: "Extreme sports & mountains", es: "Deportes extremos y montaña" },
  "fun:science": { en: "Science & cosmos", es: "Ciencia y cosmos" },
  "fun:nature": { en: "Nature", es: "Naturaleza" },
  "fun:coop": { en: "Co-op", es: "Cooperativo" },
  "fun:experimental": { en: "Experimental", es: "Experimental" },
  "fun:other": { en: "Other", es: "Otros" },
  "training:precision": { en: "Precision", es: "Precisión" },
  "training:performance": { en: "Performance", es: "Rendimiento" },
  "training:other": { en: "Other drills", es: "Otros ejercicios" },
};

function localizedSubcategoryLabel(category: string, id: string, fallback: string, langCode: any): string {
  const lang = String(langCode || "fr").toLowerCase();
  const entry = SUBCATEGORY_LABELS_I18N[`${category}:${id}`];
  return pickLegacyLocalizedText(lang, fallback, entry?.en || fallback, entry?.es || entry?.en || fallback);
}

// Les historiques des modes les plus récents ne portent pas tous exactement
// le même identifiant que le registry (ex: game_170 -> v170,
// territories -> departements, clock -> tour_horloge, Cricket + variantId).
// On canonise ici UNE FOIS pour que les favoris reflètent réellement les parties jouées.
const GAME_IDS = new Set(DARTS_GAMES.map((g) => String(g.id)));
const VARIANT_GAME_IDS = new Set(
  DARTS_GAMES.filter((g) => g.category === "variant").map((g) => String(g.id))
);

const HISTORY_GAME_ALIASES: Record<string, string> = {
  // Variantes Cricket
  enculette_vache: "enculette",
  vache: "enculette",
  cut_throat: "cricket_cut_throat",
  cutthroat: "cricket_cut_throat",
  cricket_cutthroat: "cricket_cut_throat",

  // Killer progressif
  progressive: "killer_progressive",
  killer_progressif: "killer_progressive",

  // 170 : le play historique utilise encore game_170
  "170": "v170",
  game_170: "v170",
  mode_170: "v170",

  // Renommage Wave61
  galaxyes: "galaxies",

  // Défis / fun / training avec noms historiques différents du registry
  territories: "departements",
  territory: "departements",
  departments: "departements",
  batard: "bastard",
  clock: "tour_horloge",
  training_clock: "tour_horloge",
  tour_de_l_horloge: "tour_horloge",
};

function normalizeHistoryToken(raw: any): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
}

function canonicalGameId(raw: any): string | null {
  const token = normalizeHistoryToken(raw);
  if (!token) return null;
  const aliased = HISTORY_GAME_ALIASES[token] || token;
  return GAME_IDS.has(aliased) ? aliased : null;
}

function historyVariantRaw(rec: any): any {
  return (
    rec?.variantId ??
    rec?.presetVariantId ??
    rec?.scoringVariant ??
    rec?.summary?.variantId ??
    rec?.summary?.presetVariantId ??
    rec?.summary?.scoringVariant ??
    rec?.game?.variantId ??
    rec?.game?.presetVariantId ??
    rec?.game?.scoringVariant ??
    rec?.payload?.variantId ??
    rec?.payload?.presetVariantId ??
    rec?.payload?.scoringVariant ??
    rec?.payload?.meta?.variantId ??
    rec?.payload?.meta?.presetVariantId ??
    rec?.payload?.meta?.scoringVariant ??
    rec?.payload?.config?.variantId ??
    rec?.payload?.config?.presetVariantId ??
    rec?.payload?.config?.scoringVariant ??
    null
  );
}

function historyVariantGameId(rec: any): string | null {
  // CRICKET MASTER utilise l'identifiant moteur "extended" tout en possédant sa carte Games dédiée.
  if (normalizeHistoryToken(historyVariantRaw(rec)) === "extended" &&
      normalizeHistoryToken(rec?.kind ?? rec?.modeId ?? rec?.mode ?? rec?.gameId) === "cricket" &&
      VARIANT_GAME_IDS.has("cricket_tactics")) return "cricket_tactics";
  // Anciennes sauvegardes Cut-Throat n'ont parfois qu'un booléen dédié.
  const cutThroat =
    rec?.cutThroat === true ||
    rec?.isCutThroat === true ||
    rec?.summary?.cutThroat === true ||
    rec?.summary?.isCutThroat === true ||
    rec?.payload?.cutThroat === true ||
    rec?.payload?.isCutThroat === true;
  if (cutThroat && VARIANT_GAME_IDS.has("cricket_cut_throat")) return "cricket_cut_throat";

  const candidate = canonicalGameId(historyVariantRaw(rec));
  return candidate && VARIANT_GAME_IDS.has(candidate) ? candidate : null;
}

function hasVisibleCricketVariantMetadata(rec: any): boolean {
  // Un scoringVariant générique (ex. "points") ne suffit PAS : les vieux
  // headers peuvent l'exposer sans variantId alors que le vrai preset est
  // encore caché dans payload. On ne considère donc comme discriminants que
  // variantId/presetVariantId ou les flags Cut-Throat visibles.
  const explicitVariant =
    rec?.variantId ??
    rec?.presetVariantId ??
    rec?.summary?.variantId ??
    rec?.summary?.presetVariantId ??
    rec?.game?.variantId ??
    rec?.game?.presetVariantId ??
    null;
  if (explicitVariant != null) return true;

  return (
    rec?.cutThroat != null ||
    rec?.isCutThroat != null ||
    rec?.summary?.cutThroat != null ||
    rec?.summary?.isCutThroat != null
  );
}

// History.listFinished() lit volontairement les headers légers IndexedDB et ne
// décompresse pas payload. Or les anciennes parties Cricket stockaient variantId
// uniquement dans payload : elles apparaissaient donc comme Cricket classique et
// la carte FAVORI — VARIANTES restait sur son fallback (Enculette).
// On hydrate uniquement ces lignes ambiguës et on mémorise le résultat.
const HISTORY_GAME_ID_DETAIL_CACHE = new Map<string, { updatedAt: number; gameId: string | null }>();

function historyRecordNeedsDetail(rec: any): boolean {
  const kind = canonicalGameId(rec?.kind ?? rec?.gameId ?? rec?.modeId ?? rec?.mode);
  return kind === "cricket" && !hasVisibleCricketVariantMetadata(rec);
}

async function resolveHistoryRecordGameId(rec: any): Promise<string | null> {
  const direct = historyRecordGameId(rec);
  if (!historyRecordNeedsDetail(rec)) return direct;

  const id = String(rec?.id ?? rec?.matchId ?? "").trim();
  if (!id) return direct;

  const updatedAt = Number(rec?.updatedAt ?? rec?.createdAt ?? 0) || 0;
  const cached = HISTORY_GAME_ID_DETAIL_CACHE.get(id);
  if (cached && cached.updatedAt === updatedAt) return cached.gameId;

  try {
    const full = await History.get(id);
    const gameId = historyRecordGameId(full || rec);
    HISTORY_GAME_ID_DETAIL_CACHE.set(id, { updatedAt, gameId });
    return gameId;
  } catch {
    HISTORY_GAME_ID_DETAIL_CACHE.set(id, { updatedAt, gameId: direct });
    return direct;
  }
}

async function resolveHistoryGameIds(rows: any[]): Promise<Array<{ rec: any; gameId: string | null }>> {
  // Limite les lectures IndexedDB simultanées sur de gros historiques.
  const out: Array<{ rec: any; gameId: string | null }> = new Array(rows.length);
  let cursor = 0;
  const workerCount = Math.min(8, Math.max(1, rows.length));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= rows.length) return;
        const rec = rows[idx];
        out[idx] = { rec, gameId: await resolveHistoryRecordGameId(rec) };
      }
    })
  );

  return out;
}

function historyRecordGameId(rec: any): string | null {
  // IMPORTANT : une partie Cricket Enculette/Cut-Throat doit compter dans la
  // variante correspondante, pas aussi dans le Cricket classique.
  const variantGameId = historyVariantGameId(rec);
  if (variantGameId) return variantGameId;

  const candidates = [
    rec?.kind,
    rec?.gameId,
    rec?.modeId,
    rec?.mode,
    rec?.game?.id,
    rec?.game?.gameId,
    rec?.game?.mode,
    rec?.summary?.kind,
    rec?.summary?.gameId,
    rec?.summary?.modeId,
    rec?.summary?.mode,
    rec?.summary?.game?.mode,
    rec?.payload?.kind,
    rec?.payload?.gameId,
    rec?.payload?.modeId,
    rec?.payload?.mode,
    rec?.payload?.game?.mode,
    rec?.payload?.config?.gameId,
    rec?.payload?.config?.modeId,
    rec?.payload?.config?.mode,
  ];

  for (const raw of candidates) {
    const id = canonicalGameId(raw);
    if (id) return id;
  }
  return null;
}

function historyPlayedAt(rec: any): number {
  const values = [
    rec?.updatedAt,
    rec?.finishedAt,
    rec?.summary?.finishedAt,
    rec?.payload?.finishedAt,
    rec?.createdAt,
  ];
  for (const raw of values) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

// ✅ TERRITORIES: ticker watermark depends on UI language (dc_lang_v1)
// Assets attendus: ticker_territories_<code>.png (ou ticker-territories-<code>.png)
// Mapping langue -> code ticker: fr->fr, en->en, es->es, de->de, it->it, ru->ru, zh->cn, ja->jp, défaut->world
function territoriesTickerKeyForLang(langCode: any): string {
  const l = String(langCode || '').toLowerCase();
  const map: Record<string, string> = {
    fr: 'fr',
    en: 'en',
    es: 'es',
    de: 'de',
    it: 'it',
    ru: 'ru',
    zh: 'cn',
    ja: 'jp',
  };
  const code = map[l] || 'world';
  return `territories_${code}`;
}

// ✅ Sélection du favori par nombre de parties lancées/jouées.
// En cas d'égalité, la partie la plus récente départage les modes : cela évite
// qu'un ancien favori reste figé uniquement à cause de l'ordre du registry.
function pickDefaultFavorite(cat: GameCategory): DartsGameDef | null {
  const list = filterDartsGamesForCurrentRuntime(DARTS_GAMES).filter((g) => g.category === cat).slice().sort(sortByPopularity);
  return list[0] ?? null;
}

function pickFavoriteByCounts(
  cat: GameCategory,
  counts: PlayCountMap,
  lastPlayed: LastPlayedMap
): DartsGameDef | null {
  const list = filterDartsGamesForCurrentRuntime(DARTS_GAMES).filter((g) => g.category === cat).slice().sort(sortByPopularity);
  if (!list.length) return null;

  let best: DartsGameDef | null = null;
  let bestCount = 0;
  let bestLastPlayed = 0;

  for (const g of list) {
    const c = counts[g.id] ?? 0;
    const last = lastPlayed[g.id] ?? 0;
    if (c > bestCount || (c === bestCount && c > 0 && last > bestLastPlayed)) {
      bestCount = c;
      bestLastPlayed = last;
      best = g;
    }
  }

  if (!best || bestCount <= 0) return pickDefaultFavorite(cat);
  return best;
}

export default function Games({ setTab, params }: Props) {
  const kidsVisible = useKidsVisible();
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const dev = useDevMode() as any;

  // Tickers localisés : si un asset ticker_<id>_<lang>.png existe, il est
  // prioritaire. Pour toute langue non FR sans asset dédié, on tente _en avant
  // le ticker générique. Cela rend automatique l'ajout futur de nouveaux _en/_es.
  const gameTickerForLang = React.useCallback((gameId: string): string | null => {
    const id = String(gameId || "");

    if (id === "departements") {
      return (
        findTickerById(territoriesTickerKeyForLang(lang)) ||
        (lang !== "fr" ? findTickerById("territories_en") : null) ||
        findTickerById("territories_fr")
      );
    }

    // Always prefer the correct artwork of each Cricket variant. When the
    // dedicated artwork is not validated, use the generic Cricket backdrop,
    // never another variant's named ticker (TACTICS != MASTER CRICKET).
    const dedicatedCricket = hasCricketVariantPreview(id) ? findTickerById(id) : null;
    if (dedicatedCricket) return dedicatedCricket;
    const baseId = (hasCricketVariantPreview(id) || id === "cricket_master") ? (id === "cricket_master" ? "cricket_master" : "cricket") : id === "mario_kart"
      ? "darts_racer"
      : id === "fifty_one_by_five"
          ? "51_by_5"
          : id === "ptit_hun"
            ? "ptit_1"
            : id;

    // Tous les modes avec tickers localisés doivent trouver leur version FR,
    // même si aucun ticker générique n'existe (ex. KILO DE MERDE).
    if (lang === "fr") {
      const french = findTickerById(`${baseId}_fr`);
      if (french) return french;
    }
    if (lang !== "fr") {
      const preferred = lang === "es" ? "es" : "en";
      const localized =
        findTickerById(`${baseId}_${preferred}`) ||
        (preferred !== "en" ? findTickerById(`${baseId}_en`) : null);
      if (localized) return localized;
    }

    return findTickerById(baseId);
  }, [lang]);

  const [activeCat, setActiveCat] = React.useState<GameCategory>(() =>
    GAME_CATEGORIES.some((cat) => cat.id === params?.gamesCategory) ? params!.gamesCategory as GameCategory : "classic"
  );
  // Les filtres font partie de la route : un changement sur le téléphone doit
  // déplacer la TV dans le même sous-menu, même sans changement d'onglet.
  React.useEffect(() => {
    if (GAME_CATEGORIES.some((cat) => cat.id === params?.gamesCategory)) {
      setActiveCat(params!.gamesCategory as GameCategory);
    }
    setActiveSubCat(String(params?.gamesSubcategory || "all"));
  }, [params?.gamesCategory, params?.gamesSubcategory]);
  // Sous-onglet métier de la catégorie active. "all" affiche tous les groupes.
  const [activeSubCat, setActiveSubCat] = React.useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = React.useState<number>(0);
  const [difficultyQuery, setDifficultyQuery] = React.useState("");
  const [infoGame, setInfoGame] = React.useState<InfoGame | null>(null);
  const [x01RulesIntroOpen, setX01RulesIntroOpen] = React.useState(false);
  const [x01IntroBusy, setX01IntroBusy] = React.useState(false);
  const x01PendingLaunchRef = React.useRef<null | (() => void)>(null);
  const [killerRulesIntroOpen, setKillerRulesIntroOpen] = React.useState(false);
  const [killerIntroBusy, setKillerIntroBusy] = React.useState(false);
  const killerPendingLaunchRef = React.useRef<null | (() => void)>(null);

  // Menu JEUX à 3 niveaux : HUB -> FAVORIS / TOUS LES JEUX / TRAINING.
  // Le bottom-nav appelle "games" sans params : on retombe donc toujours
  // sur le HUB intermédiaire, même si on était précédemment dans un sous-menu.
  const gamesView: GamesView = React.useMemo(() => {
    const raw = String(params?.gamesView || "").trim().toLowerCase();
    if (raw === "favorites" || raw === "favoris") return "favorites";
    if (raw === "all" || raw === "all_games" || raw === "tous") return "all";
    return "hub";
  }, [params?.gamesView]);

  // ✅ usage depuis l'historique (parties terminées + parties en cours)
  const [counts, setCounts] = React.useState<PlayCountMap>({});
  const [lastPlayed, setLastPlayed] = React.useState<LastPlayedMap>({});

  // TV Viewer shares exactly the same card actions/graphics as the handset.
  // Render the hub cards in its visible content lane: the older portrait/landscape
  // secondary-column contract may be hidden or empty on Tizen.
  const isSamsungSharedTv = typeof document !== "undefined" &&
    document.documentElement.dataset.mssSamsungTvSharedApp === "1";

  const PAGE_BG = theme.pageBackground || theme.bg;
  const CARD_BG = theme.card;

  function navigate(tab: string, params?: any) {
    setTab(tab, params);
  }

  function openGamesView(view: Exclude<GamesView, "hub">) {
    setTab("games", { gamesView: view });
  }

  function backFromGamesView() {
    if (gamesView === "hub") setTab("home");
    else setTab("games");
  }

  React.useEffect(() => {
    if (hasSeenX01AwenaRulesIntro() && hasSeenKillerAwenaRulesIntro(lang)) return;
    // Précharge l'interstitiel Android si au moins une vidéo de règles de première ouverture
    // n'a pas encore été vue. Le provider gère Premium / consentement / indisponibilité.
    void preloadInterstitialAd(false);
  }, [lang]);

  async function openX01WithFirstRules(launch: () => void) {
    if (hasSeenX01AwenaRulesIntro()) {
      launch();
      return;
    }
    if (x01IntroBusy || x01RulesIntroOpen) return;

    setX01IntroBusy(true);
    try {
      // L'interstitiel est tenté AVANT la vidéo. S'il est indisponible, Premium,
      // sans consentement ou en erreur, l'accès aux règles n'est jamais bloqué.
      try { await showInterstitialAd("x01_rules_first_open"); } catch {}
      x01PendingLaunchRef.current = launch;
      markX01AwenaRulesIntroSeen();
      setX01RulesIntroOpen(true);
    } finally {
      setX01IntroBusy(false);
    }
  }

  function finishX01RulesIntro() {
    const launch = x01PendingLaunchRef.current;
    x01PendingLaunchRef.current = null;
    setX01RulesIntroOpen(false);
    if (launch) launch();
  }

  async function openKillerWithFirstRules(launch: () => void) {
    if (hasSeenKillerAwenaRulesIntro(lang)) {
      launch();
      return;
    }
    if (killerIntroBusy || killerRulesIntroOpen) return;

    setKillerIntroBusy(true);
    try {
      // Même parcours que X01 : publicité interstitielle FREE, puis Awena.
      // Une indisponibilité pub ne bloque jamais l'accès au mode.
      try { await showInterstitialAd("killer_rules_first_open"); } catch {}
      killerPendingLaunchRef.current = launch;
      markKillerAwenaRulesIntroSeen(lang);
      setKillerRulesIntroOpen(true);
    } finally {
      setKillerIntroBusy(false);
    }
  }

  function finishKillerRulesIntro() {
    const launch = killerPendingLaunchRef.current;
    killerPendingLaunchRef.current = null;
    setKillerRulesIntroOpen(false);
    if (launch) launch();
  }

  // Smart navigation for ticker items
  // Les modes qui gèrent déjà leur propre page Quick / Arcade ne sont pas
  // encapsulés une seconde fois. Les autres passent par l'entrée commune.
  const NATIVE_ENTRY_TABS = new Set([
    "x01_config_v3", "cricket", "killer", "killer_config", "five_lives_config", "training", "mode_not_ready",
    "shanghai", "halve_it_config", "super_bull_config", "shooter_config",
    "bowling_config", "baseball_config", "president_config", "bss_king_config",
  ]);

  function launchDartsCard(g: DartsGameDef) {
    const path = configPathForGame(g);
    const raw = path.startsWith("tab:") ? path.slice(4) : path;
    const [destination, query] = raw.split("?");
    if (!destination || /[\/#]/.test(destination)) { navSmart(path); return; }
    const destinationParams: Record<string, string> = {};
    if (query) for (const piece of query.split("&")) {
      const [key, val] = piece.split("=");
      if (key) destinationParams[decodeURIComponent(key)] = decodeURIComponent(val || "");
    }
    if (g.variantId && !destinationParams.variantId) destinationParams.variantId = g.variantId;
    if (g.id && (destination === "wave61_config" || destination === "darts_mode_config") && !destinationParams.gameId) destinationParams.gameId = g.id;

    if (NATIVE_ENTRY_TABS.has(destination) && !(
      // Ces presets accèdent directement à une configuration dans V156.
      (destination === "five_lives_config" && g.id === "chase") ||
      (destination === "halve_it_config" && g.id === "split_score")
    )) {
      navigate(destination, Object.keys(destinationParams).length ? destinationParams : undefined);
      return;
    }
    navigate("darts_entry_choice", {
      gameId: g.id, entryTitle: localizedGameLabel(g, lang), destination,
      destinationParams, gamesCategory: g.category,
    });
  }

  function openRelatedFamilyGame(gameId: string) {
    const destination = dartsFamilyGameNavigation(gameId);
    if (destination) navigate(destination.tab, destination.params);
  }

  function navSmart(path: string) {
    if (!path) return;
    const p = String(path);

    if (p.startsWith("tab:")) {
      const target = p.replace("tab:", "");
      const [tab, qs] = target.split("?");
      const params: Record<string, string> = {};
      if (qs) {
        for (const part of qs.split("&")) {
          if (!part) continue;
          const [k, v] = part.split("=");
          if (!k) continue;
          params[decodeURIComponent(k)] = decodeURIComponent(v || "");
        }
      }
      if (Object.keys(params).length) navigate(tab, params);
      else navigate(tab);
      return;
    }

    if (!p.includes("/") && !p.includes("#") && !p.includes("?")) {
      navigate(p);
      return;
    }

    if (p.startsWith("#")) {
      window.location.hash = p.replace(/^#/, "");
      return;
    }

    window.location.href = p;
  }

  function configPathForGame(g: any): string {
    const raw = String(g?.configTab || g?.configPath || "");
    if (raw) return raw.startsWith("tab:") ? raw : `tab:${raw}`;

    // Les cartes Training et placeholders n'ont pas de route dédiée avec `_config`.
    if (g?.tab === "training" || g?.tab === "mode_not_ready") return `tab:${g.tab}`;

    // Trois routes natives n'ont volontairement PAS le suffixe `_config`.
    // Sinon la carte CRICKET / SHANGHAI / BATTLE ROYALE tombe sur GameSelect.
    if (g?.id === "enculette") return "tab:enculette_config";
    if (g?.tab === "cricket") {
      return g?.variantId ? `tab:cricket?variantId=${encodeURIComponent(String(g.variantId))}` : "tab:cricket";
    }
    if (["shanghai", "battle_royale"].includes(String(g?.tab || ""))) return `tab:${g.tab}`;

    // ✅ Variantes Cricket : ouvre l'onglet Cricket avec pré-sélection
    const baseGame = String(g?.baseGame || "");
    const variantId = String(g?.variantId || "");
    if ((baseGame || g?.tab) === "cricket" && variantId) {
      return `tab:cricket?variantId=${encodeURIComponent(variantId)}`;
    }
    if (g?.tab === "halve_it_config" && variantId === "split_score") {
      return "tab:halve_it_config?variantId=split_score";
    }
    if (g?.tab === "five_lives_config" && variantId === "chase") {
      return "tab:five_lives_config?variantId=chase";
    }
    if (g?.tab === "killer_config" && variantId) {
      return `tab:killer_config?gameId=${encodeURIComponent(String(g?.id || "killer_progressive"))}&variantId=${encodeURIComponent(variantId)}`;
    }

    const tab = String(g?.tab || "");
    if (tab) {
      // Wave61 partage un routeur de configuration : le gameId est obligatoire
      // pour que chaque carte ouvre bien SON mode au lieu du fallback (tug_rush).
      if (tab === "wave61_config") {
        return `tab:wave61_config?gameId=${encodeURIComponent(String(g?.id || ""))}`;
      }
      if (/config/i.test(tab)) return `tab:${tab}`;
      if (/_play$/i.test(tab)) return `tab:${tab.replace(/_play$/i, "_config")}`;
      if (/Play$/i.test(tab)) return `tab:${tab.replace(/Play$/i, "Config")}`;
      if (/Play/i.test(tab)) return `tab:${tab.replace(/Play/gi, "Config")}`;

      // ✅ si un jeu a un baseGame, on utilise cet onglet
      if (baseGame) return `tab:${baseGame}`;

      return `tab:${g.id}_config`;
    }
    if (baseGame) return `tab:${baseGame}`;
    return `tab:${g.id}_config`;
  }

  // ✅ Séparateur visuel (barre néon)
  const separatorBar = (
    <div
      style={{
        height: 1,
        margin: "12px 4px",
        background: `linear-gradient(90deg,
          rgba(0,0,0,0),
          ${theme.primary}AA,
          rgba(255,255,255,0.10),
          ${theme.primary}AA,
          rgba(0,0,0,0)
        )`,
        boxShadow: `0 0 14px ${theme.primary}55`,
        borderRadius: 999,
      }}
    />
  );

  // ✅ Recharge les favoris au montage ET dès qu'une partie finit.
  // Plusieurs modes récents sauvegardent l'historique en asynchrone : auparavant
  // Games pouvait se monter juste avant la fin du History.upsert et rester figé
  // jusqu'au prochain remount. L'événement dc-history-updated corrige cette course.
  React.useEffect(() => {
    let alive = true;
    let requestSeq = 0;
    let refreshTimer: number | null = null;
    let refreshInFlight = false;
    let refreshPending = false;

    const loadUsage = async () => {
      if (!alive) return;
      if (refreshInFlight) { refreshPending = true; return; }
      refreshInFlight = true;
      const seq = ++requestSeq;
      try {
        // Un favori représente un mode réellement LANCÉ, pas uniquement un match
        // arrivé jusqu'à l'écran de fin. C'est important pour les variantes comme
        // Killer Progressif : dès que le Play crée son autosave in_progress, le mode
        // doit pouvoir devenir le favori VARIANTES.
        const [finishedRows, inProgressRows] = await Promise.all([
          History.listFinished(),
          History.listInProgress(),
        ]);

        // Sécurité anti-doublon : un même match peut changer de statut pendant un
        // rafraîchissement asynchrone. On ne le compte qu'une seule fois.
        const rowsById = new Map<string, any>();
        let anonymousRow = 0;
        for (const rec of [...(finishedRows as any[]), ...(inProgressRows as any[])]) {
          const rawId = String(rec?.id ?? rec?.matchId ?? '').trim();
          const key = rawId || `__anonymous_${anonymousRow++}`;
          const previous = rowsById.get(key);
          if (!previous || historyPlayedAt(rec) >= historyPlayedAt(previous)) {
            rowsById.set(key, rec);
          }
        }
        const rows = Array.from(rowsById.values());

        const map: PlayCountMap = {};
        const recent: LastPlayedMap = {};

        const resolvedRows = await resolveHistoryGameIds(rows);
        for (const { rec, gameId } of resolvedRows) {
          if (!gameId) continue;
          map[gameId] = (map[gameId] ?? 0) + 1;
          recent[gameId] = Math.max(recent[gameId] ?? 0, historyPlayedAt(rec));
        }

        if (alive && seq === requestSeq) {
          setCounts(map);
          setLastPlayed(recent);
        }
      } catch {
        if (alive && seq === requestSeq) {
          setCounts({});
          setLastPlayed({});
        }
      } finally {
        refreshInFlight = false;
        if (refreshPending && alive) {
          refreshPending = false;
          scheduleRefresh(250);
        }
      }
    };

    // Coalesce history/focus/visibility events into one scan. Never run two
    // History reads concurrently when a match is being saved.
    const scheduleRefresh = (delay = 240) => {
      if (!alive) return;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void loadUsage();
      }, delay);
    };
    const refresh = () => scheduleRefresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };

    void loadUsage();
    // A pending History.upsert emits dc-history-updated; the listener below
    // refreshes after the write rather than scheduling a redundant full scan.

    window.addEventListener("dc-history-updated", refresh as EventListener);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      alive = false;
      requestSeq += 1;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      window.removeEventListener("dc-history-updated", refresh as EventListener);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // ✅ Remove TRAINING tab entirely (keep its card above)
  const visibleCategories = React.useMemo(
    () => GAME_CATEGORIES.filter((c) => c.id !== "training"),
    []
  );

  React.useEffect(() => {
    if (activeCat === "training") setActiveCat("classic");
    else if (!params?.gamesSubcategory) setActiveSubCat("all");
  }, [activeCat, params?.gamesSubcategory]);

  // Recherche et niveau sont des filtres GLOBAUX sur tout le catalogue.
  // Sans filtre, les onglets et sous-onglets retrouvent leur comportement habituel.
  const globalModeFilter = Boolean(difficultyQuery.trim()) || difficultyFilter > 0;
  const gamesForCat = React.useMemo(() => {
    const search = difficultyQuery.trim().toLocaleLowerCase();
    const global = Boolean(search) || difficultyFilter > 0;
    return filterDartsGamesForCurrentRuntime(DARTS_GAMES)
      .filter((g) => global || g.category === activeCat)
      .filter((g) => !difficultyFilter || mssGameDifficulty(g) === difficultyFilter)
      .filter((g) => !search || `${g.id} ${g.label} ${g.infoTitle || ''}`.toLocaleLowerCase().includes(search))
      .slice().sort((a,b) => mssGameDifficulty(a) - mssGameDifficulty(b) || sortByPopularity(a,b));
  }, [activeCat, difficultyFilter, difficultyQuery]);

  const subCategoryKeyForGame = React.useCallback((game: DartsGameDef) => {
    if (game.subCategory) return String(game.subCategory);
    // Les modes historiques Classiques n'avaient pas de subCategory : ils
    // appartiennent au groupe Classiques, pas à un artificiel « Autres ».
    return game.category === "classic" ? "classic" : "other";
  }, []);

  const visibleSubCategories = React.useMemo(() => {
    const used = new Set(gamesForCat.map((g) => subCategoryKeyForGame(g)));
    const configured = (GAME_SUBCATEGORIES?.[activeCat] || []).filter((s) => used.has(String(s.id)));
    const configuredIds = new Set(configured.map((s) => String(s.id)));
    const unknown = Array.from(used)
      .filter((id) => !configuredIds.has(id))
      .map((id) => ({ id, label: id }));
    return [...configured, ...unknown];
  }, [activeCat, gamesForCat, subCategoryKeyForGame]);

  React.useEffect(() => {
    if (activeSubCat === "all") return;
    if (!visibleSubCategories.some((s) => String(s.id) === activeSubCat)) setActiveSubCat("all");
  }, [activeSubCat, visibleSubCategories]);

  // Favorites (computed from counts)
  const favClassic = React.useMemo(() => pickFavoriteByCounts("classic", counts, lastPlayed), [counts, lastPlayed]);
  const favTraining = React.useMemo(() => pickFavoriteByCounts("training", counts, lastPlayed), [counts, lastPlayed]);
  const favVariant = React.useMemo(() => pickFavoriteByCounts("variant", counts, lastPlayed), [counts, lastPlayed]);
  const favChallenge = React.useMemo(() => pickFavoriteByCounts("challenge", counts, lastPlayed), [counts, lastPlayed]);
  const favFun = React.useMemo(() => pickFavoriteByCounts("fun", counts, lastPlayed), [counts, lastPlayed]);

  // ✅ Routing du favori training : config dédiée quand disponible
  function trainingFavoriteTarget(game: DartsGameDef | null): { tab: string; params?: any } {
    if (!game) return { tab: "training" };
    if (game.id === "training_x01") return { tab: "training_x01" };
    if (game.id === "tour_horloge") return { tab: "training_clock" };
    return { tab: "training" };
  }

  // Styles helpers
  function tintedCardStyle(tint: { border: string; bg: string; title: string; glow: string }) {
    return {
      border: `1px solid ${tint.border}`,
      background: tint.bg,
      boxShadow: `0 10px 24px rgba(0,0,0,0.55), 0 0 18px ${tint.glow}`,
    } as React.CSSProperties;
  }

  const TINT_STATS = {
    border: "rgba(120,255,180,0.40)",
    bg: "linear-gradient(180deg, rgba(120,255,180,0.14), rgba(255,255,255,0.05))",
    title: "#8CFFCB",
    glow: "rgba(120,255,180,0.22)",
  };

  const TINT_CLASSIC = {
    border: "rgba(255,215,120,0.45)",
    bg: "linear-gradient(180deg, rgba(255,215,120,0.16), rgba(255,255,255,0.05))",
    title: "#FFD88A",
    glow: "rgba(255,215,120,0.24)",
  };

  const TINT_TRAINING = {
    border: "rgba(255,170,90,0.45)",
    bg: "linear-gradient(180deg, rgba(255,170,90,0.16), rgba(255,255,255,0.05))",
    title: "#FFBE7A",
    glow: "rgba(255,170,90,0.24)",
  };

  const TINT_VARIANT = {
    border: "rgba(160,120,255,0.45)",
    bg: "linear-gradient(180deg, rgba(160,120,255,0.16), rgba(255,255,255,0.05))",
    title: "#C7A7FF",
    glow: "rgba(160,120,255,0.24)",
  };

  const TINT_CHALLENGE = {
    border: "rgba(120,200,255,0.45)",
    bg: "linear-gradient(180deg, rgba(120,200,255,0.16), rgba(255,255,255,0.05))",
    title: "#9FD7FF",
    glow: "rgba(120,200,255,0.24)",
  };

  const TINT_FUN = {
    border: "rgba(255,120,200,0.48)",
    bg: "linear-gradient(180deg, rgba(255,120,200,0.16), rgba(255,255,255,0.05))",
    title: "#FF9FDC",
    glow: "rgba(255,120,200,0.26)",
  };

  function tintForCategory(cat: GameCategory) {
    if (cat === "classic") return TINT_CLASSIC;
    if (cat === "variant") return TINT_VARIANT;
    if (cat === "challenge") return TINT_CHALLENGE;
    return TINT_FUN;
  }

  function renderFavoriteCard(opts: {
    title: string;
    tint: { border: string; bg: string; title: string; glow: string };
    game: DartsGameDef | null;
    fallbackTab: string;
    kind: "classic" | "training" | "variant" | "challenge" | "fun";
  }) {
    const g = opts.game;

    const ready = !!g?.ready;
    const visuallyDisabled = g ? devVisuallyDisabled(ready) : true;
    const clickable = g ? devClickable(ready, !!dev?.enabled) : false;
    const label = g ? safeUpper(localizedGameLabel(g, lang)) : safeUpper(t("games.fav.none", "AUCUN"));

    let goTab = g ? g.tab : opts.fallbackTab;
    let params: any = undefined;

    if (opts.kind === "training") {
      const target = trainingFavoriteTarget(g);
      goTab = target.tab;
      params = target.params;
    }

    const glow = opts.tint.glow;
    const border = opts.tint.border;
    const titleColor = opts.tint.title;

    const handleClick = () => {
      if (!clickable) {
        setTab("mode_not_ready");
        return;
      }

      // Training : cible spéciale (tab + params)
      if (opts.kind === "training") {
        setTab(goTab, params);
        return;
      }

      // Tous les autres (classic/variant/challenge/fun) :
      // on passe par le routeur "configPath" pour supporter les presets/variantes (ex: Cricket -> Enculette/Cut-Throat)
      if (g) {
        if (String(g.id) === "x01") {
          void openX01WithFirstRules(() => launchDartsCard(g));
          return;
        }
        if (String(g.id) === "killer") {
          void openKillerWithFirstRules(() => launchDartsCard(g));
          return;
        }
        launchDartsCard(g);
        return;
      }

      // Fallback
      setTab(opts.fallbackTab);
    };

    return (
      <button
        onClick={handleClick}
        style={{
          position: "relative",
          width: "100%",
          padding: 14,
          textAlign: "center",
          borderRadius: 16,
          cursor: "pointer",
          overflow: "hidden",
          userSelect: "none",
          WebkitTapHighlightColor: "transparent",

          border: `1px solid ${border}`,
          background: opts.tint.bg,
          boxShadow: visuallyDisabled
            ? `0 8px 18px rgba(0,0,0,0.45)`
            : `0 14px 28px rgba(0,0,0,0.60), 0 0 22px ${glow}`,
          opacity: visuallyDisabled ? 0.6 : 1,
          transform: "translateZ(0)",
          transition: "transform 140ms ease, box-shadow 140ms ease, opacity 140ms ease",
        }}
        onMouseDown={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = "scale(0.992)";
        }}
        onMouseUp={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)";
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: -40,
            background: `radial-gradient(320px 180px at 50% 15%, ${glow}, rgba(0,0,0,0) 60%)`,
            opacity: visuallyDisabled ? 0.35 : 0.7,
            pointerEvents: "none",
            filter: "blur(2px)",
          }}
        />

        <div
          aria-hidden
          style={{
            position: "absolute",
            top: -60,
            left: -80,
            width: 180,
            height: 220,
            transform: "rotate(20deg)",
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0.0) 70%)",
            opacity: visuallyDisabled ? 0.12 : 0.22,
            pointerEvents: "none",
          }}
        />

        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 1,
            borderRadius: 15,
            border: "1px solid rgba(255,255,255,0.08)",
            pointerEvents: "none",
          }}
        />

        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            fontSize: 64,
            fontWeight: 900,
            color: "rgba(255,255,255,0.08)",
            transform: "translateY(6px)",
            pointerEvents: "none",
            textShadow: `0 0 24px ${glow}`,
            opacity: visuallyDisabled ? 0.05 : 0.08,
          }}
        >
          ★
        </div>

        <div
          aria-hidden
          style={{
            position: "absolute",
            right: 10,
            top: 10,
            width: 10,
            height: 10,
            borderRadius: 999,
            background: titleColor,
            boxShadow: `0 0 10px ${glow}, 0 0 18px ${glow}`,
            opacity: visuallyDisabled ? 0.35 : 0.85,
            pointerEvents: "none",
          }}
        />

        <div
          style={{
            fontSize: 12,
            fontWeight: 900,
            letterSpacing: 1.0,
            color: titleColor,
            textTransform: "uppercase",
            textShadow: `0 0 12px ${glow}`,
            position: "relative",
            zIndex: 1,
          }}
        >
          {opts.title}
        </div>

        <div
          style={{
            marginTop: 6,
            fontSize: 13,
            fontWeight: 950,
            letterSpacing: 0.6,
            color: "#fff",
            textTransform: "uppercase",
            textShadow: visuallyDisabled ? "none" : "0 0 10px rgba(0,0,0,0.35)",
            position: "relative",
            zIndex: 1,
          }}
        >
          {label}
        </div>

        {g ? <div style={{position:"absolute",right:64,top:"50%",transform:"translateY(-50%)",zIndex:4,pointerEvents:"none"}}><GameDifficultyStars game={g} compact showValue={false} /></div> : null}
        {g ? (
          <div
            style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", zIndex: 4 }}
            onClick={(event) => event.stopPropagation()}
          >
            <InfoDot
              disableAwenaTakeover
              title={lang === "fr" ? g.infoTitle : localizedGameLabel(g, lang)}
              content={g.infoBody}
              color={titleColor}
              glow={glow}
            />
          </div>
        ) : null}
      </button>
    );
  }

  // ✅ Ticker NEW GAME : les 10 derniers modes réellement ajoutés à l'application.
  // L'ordre est du plus récent au plus ancien afin que le premier affiché soit
  // toujours le dernier mode intégré. Le composant les fait ensuite défiler en boucle.
  const RECENT_GAME_IDS = React.useMemo(
    () => [
      "spider",
      "split_score",
      "chase",
      "fifty_one_by_five",
      "looper",
      "call_three",
      "steeplechase",
      "pendu",
      "menteur",
      "crados",
      "castle",
      "gotcha",
      "hare_hounds",
      "ocean_control",
      "cargo",
      "darts_poker",
      "darts_firefighter",
      "halve_it",
      "mario_kart",
      "president",
      "kilo_de_merde",
      "attrape_moi",
      "prisoner",
      "shooter",
      "bobs_27",
      "baseball",
      "capital",
      "departements",
      "scram",
    ],
    []
  );

  const newModes: NewModeTickerItem[] = React.useMemo(() => {
    const byId = new Map(filterDartsGamesForCurrentRuntime(DARTS_GAMES || []).map((g: any) => [String(g.id), g]));

    return RECENT_GAME_IDS
      .map((id) => byId.get(id))
      .filter((g: any) => !!g && !!g.ready)
      .slice(0, 10)
      .map((g: any) => ({
        id: String(g.id),
        label: localizedGameLabel(g, lang),
        configPath: configPathForGame(g),
        // Utiliser le même résolveur de ticker que le carrousel rapide du bas.
        // C'est indispensable pour les identifiants techniques historiques
        // (ex. mario_kart -> ticker_darts_racer.png) et les tickers localisés.
        tickerSrc: gameTickerForLang(String(g.id)) || undefined,
      }));
  }, [RECENT_GAME_IDS, gameTickerForLang, lang]);

  // ✅ Ticker du bas: tous les modes (random), IMAGE SEULE (sans NEW/PLAY)
  const allTickerPool = React.useMemo(() => {
    return filterDartsGamesForCurrentRuntime(DARTS_GAMES || [])
      .filter((g: any) => g && g.ready)
      .map((g: any) => {
        const id = String(g.id);
        const tickerSrc = gameTickerForLang(id);
        return {
          id,
          label: localizedGameLabel(g, lang) || id,
          tickerSrc,
          configPath: configPathForGame(g),
        };
      })
      .filter((x: any) => !!x.tickerSrc);
  }, [gameTickerForLang, lang]);

  const [allTickerIdx, setAllTickerIdx] = React.useState(0);

  React.useEffect(() => {
    if (allTickerPool.length <= 1) return;
    let timer: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const syncVisibility = () => {
      stop();
      // Aucun changement d'image ni re-render quand l'onglet est masqué.
      if (document.visibilityState !== "visible") return;
      timer = window.setInterval(() => {
        setAllTickerIdx((prev) => {
          const n = allTickerPool.length;
          let next = Math.floor(Math.random() * n);
          if (next === prev) next = (next + 1) % n;
          return next;
        });
      }, 2600);
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      stop();
    };
  }, [allTickerPool.length]);

  function renderQuickLaunchTicker(className = "") {
    const current = allTickerPool.length
      ? allTickerPool[allTickerIdx % allTickerPool.length]
      : null;

    if (!current) return null;

    return (
      <div className={["msc-games-quick-launch", className].filter(Boolean).join(" ")} style={{ display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          className="msc-games-quick-launch-card"
          onClick={() => {
            const game = DARTS_GAMES.find((g) => String(g.id) === String(current.id));
            if (!game) { navSmart(current.configPath); return; }
            if (String(current.id) === "x01") {
              void openX01WithFirstRules(() => launchDartsCard(game));
              return;
            }
            if (String(current.id) === "killer") {
              void openKillerWithFirstRules(() => launchDartsCard(game));
              return;
            }
            launchDartsCard(game);
          }}
          style={{
            width: "100%",
            maxWidth: 800,
            aspectRatio: "800 / 230",
            position: "relative",
            overflow: "hidden",
            borderRadius: 18,
            border: `1px solid ${TINT_STATS.border}`,
            background: `linear-gradient(180deg, rgba(120,255,180,0.10), rgba(0,0,0,0.18))`,
            boxShadow: `0 12px 26px rgba(0,0,0,0.55), 0 0 18px ${TINT_STATS.glow}`,
            padding: 0,
            cursor: "pointer",
          }}
          aria-label={`Lancement rapide : ${current.label}`}
          title={`Lancement rapide : ${current.label}`}
        >
          <img
            src={current.tickerSrc as any}
            alt={current.label}
            decoding="async"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
              transform: "translateZ(0)",
              filter: "drop-shadow(0 0 10px rgba(0,0,0,0.35))",
            }}
            draggable={false}
          />
        </button>
      </div>
    );
  }

  const menuLanguage = lang === "fr" ? "fr" : "en"; // ES reuses EN ticker assets until dedicated ES images exist
  const menuTextLanguage = pickLegacyLocalizedText(lang, "fr", "en", "es");

  const HUB_COPY = React.useMemo(() => {
    if (menuTextLanguage === "fr") {
      return {
        favorites: {
          title: "FAVORIS",
          infoTitle: "FAVORIS",
          infoBody: "Retrouve immédiatement tes modes les plus joués, classés par catégorie.",
        },
        all: {
          title: "TOUS LES JEUX",
          infoTitle: "TOUS LES JEUX",
          infoBody: "Parcours l’ensemble des catégories, variantes, défis et modes fun disponibles.",
        },
        training: {
          title: "TRAINING",
          infoTitle: "TRAINING",
          infoBody: "Accède uniquement aux modes et outils d’entraînement pour travailler ta progression.",
        },
      };
    }

    if (menuTextLanguage === "es") {
      return {
        favorites: {
          title: "FAVORITOS",
          infoTitle: "FAVORITOS",
          infoBody: "Accede directamente a tus modos más jugados, agrupados por categoría.",
        },
        all: {
          title: "TODOS LOS JUEGOS",
          infoTitle: "TODOS LOS JUEGOS",
          infoBody: "Explora todas las categorías, variantes, desafíos y modos divertidos disponibles.",
        },
        training: {
          title: "ENTRENAMIENTO",
          infoTitle: "ENTRENAMIENTO",
          infoBody: "Abre los modos y herramientas de entrenamiento para mejorar tu juego.",
        },
      };
    }

    return {
      favorites: {
        title: "FAVORITES",
        infoTitle: "FAVORITES",
        infoBody: "Jump straight to your most-played modes, grouped by category.",
      },
      all: {
        title: "ALL GAMES",
        infoTitle: "ALL GAMES",
        infoBody: "Browse every available category, variant, challenge and fun mode.",
      },
      training: {
        title: "TRAINING",
        infoTitle: "TRAINING",
        infoBody: "Open training modes and practice tools dedicated to improving your game.",
      },
    };
  }, [menuTextLanguage]);

  function menuTicker(id: "games" | "favorites" | "all_games" | "training") {
    return findTickerById(`menu_${id}_${menuLanguage}`);
  }

  function renderHubInfoContent(body: string) {
    return (
      <div
        style={{
          textAlign: "center",
          fontSize: 15,
          lineHeight: 1.55,
          fontWeight: 750,
          color: theme.text,
          padding: "10px 8px 14px",
        }}
      >
        {body}
      </div>
    );
  }

  function renderHubCard(opts: {
    title: string;
    infoTitle: string;
    infoBody: string;
    tickerId: "favorites" | "all_games" | "training";
    tint: { border: string; bg: string; title: string; glow: string };
    onClick: () => void;
  }) {
    const tickerSrc = menuTicker(opts.tickerId);

    return (
      <div style={{ display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          onClick={opts.onClick}
          aria-label={opts.title}
          style={{
            position: "relative",
            width: "100%",
            maxWidth: 800,
            aspectRatio: "800 / 180",
            minHeight: 0,
            padding: 0,
            textAlign: "left",
            borderRadius: 20,
            border: `1px solid ${opts.tint.border}`,
            background: opts.tint.bg,
            boxShadow: `0 12px 26px rgba(0,0,0,0.55), 0 0 20px ${opts.tint.glow}`,
            cursor: "pointer",
            overflow: "hidden",
            WebkitTapHighlightColor: "transparent",
          }}
        >
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: -50,
            background: `radial-gradient(320px 180px at 18% 0%, ${opts.tint.glow}, rgba(0,0,0,0) 62%)`,
            pointerEvents: "none",
          }}
        />

        {tickerSrc ? (
          <img
            src={tickerSrc}
            alt=""
            loading="lazy"
            decoding="async"
            aria-hidden
            draggable={false}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "center",
              display: "block",
              pointerEvents: "none",
              filter: "saturate(1.05) contrast(1.04)",
            }}
          />
        ) : (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              color: opts.tint.title,
              fontSize: 21,
              fontWeight: 950,
              letterSpacing: 1,
              textTransform: "uppercase",
            }}
          >
            {opts.title}
          </div>
        )}

        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, rgba(0,0,0,.08), rgba(0,0,0,0) 60%, rgba(0,0,0,.24))",
            pointerEvents: "none",
          }}
        />

        <div
          style={{
            position: "absolute",
            right: 12,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 3,
          }}
        >
          <InfoDot
            disableAwenaTakeover
            title={opts.infoTitle}
            size={38}
            color={opts.tint.title}
            glow={opts.tint.glow}
            content={renderHubInfoContent(opts.infoBody)}
          />
        </div>
      </button>
    </div>
    );
  }

  // ✅ helper: watermark ticker inside game cards (same visual treatment for all cards)
  function renderGameTickerWatermark(gameId: string) {
    const src = gameTickerForLang(gameId);
    if (!src) return null;

    return (
      <div
        aria-hidden
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          height: "100%",
          width: "75%",
          pointerEvents: "none",
          opacity: 0.22,
          zIndex: 0,
          // watermark identique aux autres cartes : décalé à droite + fondu sur la gauche
          WebkitMaskImage:
            "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.22) 10%, rgba(0,0,0,.9) 22%, rgba(0,0,0,1) 46%, rgba(0,0,0,1) 100%)",
          maskImage:
            "linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.22) 10%, rgba(0,0,0,.9) 22%, rgba(0,0,0,1) 46%, rgba(0,0,0,1) 100%)",
        }}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover", // 100% hauteur garanti (peut crop un peu)
            objectPosition: "center",
            transform: "translateZ(0)",
            filter: "contrast(1.05) saturate(1.05) drop-shadow(0 0 10px rgba(0,0,0,0.25))",
          }}
          draggable={false}
        />
        {/* Nom de la variante sur fond de famille en attendant son ticker définitif. */}
        {hasCricketVariantPreview(gameId) && !findTickerById(gameId) && <div style={{
          position: "absolute", inset: 0, display: "grid", placeItems: "center", paddingLeft: 15,
          background: "linear-gradient(90deg,transparent,rgba(0,0,0,.48))", color: "#ffd77b",
          fontWeight: 1000, fontSize: 17, textAlign: "center", letterSpacing: .7,
          textShadow: "0 1px 5px #000,0 0 8px #000", textTransform: "uppercase",
        }}>{DARTS_GAMES.find(g => g.id === gameId)?.label || "CRICKET"}</div>}
        {/* légère couche pour fondre avec la carte */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.00) 35%, rgba(0,0,0,0.00) 65%, rgba(0,0,0,0.35) 100%)",
            opacity: 0.55,
          }}
        />
      </div>
    );
  }

  const pageTitle =
    gamesView === "favorites"
      ? t("games.favorites.pageTitle", "FAVORIS")
      : gamesView === "all"
        ? t("games.title", "TOUS LES JEUX")
        : menuLanguage === "fr"
          ? "JEUX"
          : "GAMES";

  const pageSubtitle =
    gamesView === "favorites"
      ? t("games.favorites.subtitle", "Tes modes les plus joués, par catégorie")
      : gamesView === "all"
        ? t("games.subtitle", "Choisis un mode de jeu")
        : "";

  const renderCategoryKpis = (variant: "landscape" | "portrait") => (
    <div
      className={`msc-games-all-categories msc-games-all-categories--${variant}`}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
        gap: 6,
        width: "100%",
      }}
    >
      {visibleCategories.map((c) => {
        const on = c.id === activeCat;
        const tint = tintForCategory(c.id);
        return (
          <button
            key={`${variant}-${c.id}`}
            type="button"
            className="msc-games-category-kpi"
            data-cat={String(c.id)}
            data-active={on ? "1" : "0"}
            onClick={() => {
              setActiveCat(c.id);
              setActiveSubCat("all");
              // Navigation interne GAMES publiée aussi au Viewer Samsung.
              setTab("games", { gamesView: "all", gamesCategory: c.id, gamesSubcategory: "all" });
            }}
            style={{
              minHeight: 52,
              borderRadius: 14,
              border: `1px solid ${tint.border}`,
              background: tint.bg,
              color: tint.title,
              fontWeight: 1000,
              fontSize: 10,
              lineHeight: 1.05,
              padding: "7px 4px",
              cursor: "pointer",
              boxShadow: on ? `0 0 18px ${tint.glow}` : `inset 0 0 14px ${tint.glow}`,
              opacity: on ? 1 : 0.78,
              textTransform: "uppercase",
              letterSpacing: ".01em",
              whiteSpace: "normal",
              textAlign: "center",
            }}
          >
            {localizedCategoryLabel(String(c.id), String(c.label), lang)}
          </button>
        );
      })}
    </div>
  );

  const renderSubcategoryTabs = (variant: "landscape" | "portrait") => {
    if (visibleSubCategories.length <= 1) return null;
    const allLabel = pickLegacyLocalizedText(lang, "Tous", "All", "Todos");
    return (
      <div
        className={`msc-games-subcategory-tabs msc-games-subcategory-tabs--${variant}`}
        style={{
          display: "flex",
          gap: 7,
          width: "100%",
          overflowX: "auto",
          padding: "7px 1px 3px",
          scrollbarWidth: "thin",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {[{ id: "all", label: allLabel }, ...visibleSubCategories].map((sub) => {
          const id = String(sub.id);
          const on = activeSubCat === id;
          const label = id === "all"
            ? String(sub.label)
            : localizedSubcategoryLabel(String(activeCat), id, String(sub.label), lang);
          return (
            <button
              key={`${variant}-${activeCat}-${id}`}
              type="button"
              onClick={() => {
                setActiveSubCat(id);
                setTab("games", { gamesView: "all", gamesCategory: activeCat, gamesSubcategory: id });
              }}
              aria-pressed={on}
              style={{
                flex: "0 0 auto",
                minHeight: 34,
                padding: "7px 11px",
                borderRadius: 999,
                border: `1px solid ${on ? theme.primary : theme.borderSoft}`,
                background: on ? `${theme.primary}1f` : "rgba(255,255,255,0.035)",
                color: on ? theme.primary : theme.textSoft,
                boxShadow: on ? `0 0 14px ${theme.primary}33` : "none",
                fontSize: 10.5,
                lineHeight: 1,
                fontWeight: 950,
                letterSpacing: 0.35,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                cursor: "pointer",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className={`msc-landscape-page-shell msc-games-layout${gamesView === "hub" ? " mss-games-hub-p26" : ""}${isSamsungSharedTv && gamesView === "hub" ? " mss-tv-games-hub-mode" : ""}`}
      style={{
        minHeight: "100vh",
        padding: 16,
        paddingBottom: 90,
        background: PAGE_BG,
        color: theme.text,
      }}
    >
      {/* Header : ticker JEUX/GAMES sur le hub, titres texte dans les sous-menus */}
      <div
        className="msc-landscape-header msc-games-header"
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: gamesView === "hub" ? 14 : 6,
          minHeight: gamesView === "hub" ? 0 : 36,
          // Sur le HUB, le ticker JEUX/GAMES sort volontairement du padding de page
          // pour occuper 100% de la largeur disponible. Le BackDot flotte par-dessus.
          ...(gamesView === "hub"
            ? {
                width: "calc(100% + 32px)",
                marginLeft: -16,
                marginRight: -16,
              }
            : {}),
        }}
      >
        <div
          style={{
            position: "absolute",
            left: gamesView === "hub" ? 12 : 0,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 5,
          }}
        >
          <BackDot onClick={backFromGamesView} />
        </div>

        {gamesView === "hub" ? (
          menuTicker("games") ? (
            <img
              src={menuTicker("games") as string}
              alt={pageTitle}
              decoding="async"
              draggable={false}
              style={{
                width: "100%",
                height: "auto",
                maxWidth: "none",
                objectFit: "contain",
                display: "block",
                position: "relative",
                zIndex: 1,
                filter: `drop-shadow(0 0 12px ${theme.primary}55)`,
              }}
            />
          ) : (
            <h1
              style={{
                margin: 0,
                fontSize: 24,
                color: theme.primary,
                textAlign: "center",
                textShadow: `0 0 12px ${theme.primary}66`,
              }}
            >
              {pageTitle}
            </h1>
          )
        ) : gamesView === "all" && menuTicker("all_games") ? (
          <img
            src={menuTicker("all_games") as string}
            alt={pageTitle}
              decoding="async"
            draggable={false}
            style={{
              width: "min(100%, 760px)",
              height: "100%",
              objectFit: "contain",
              display: "block",
              filter: `drop-shadow(0 0 12px ${theme.primary}55)`,
            }}
          />
        ) : (
          <div
            style={{
              width: "min(100%, 760px)",
              minHeight: 48,
              borderRadius: 18,
              border: `1px solid ${theme.primary}88`,
              background: "linear-gradient(90deg, rgba(4,6,14,.96), rgba(18,22,36,.92), rgba(4,6,14,.96))",
              boxShadow: `0 0 18px ${theme.primary}44, inset 0 0 18px rgba(255,255,255,.035)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 18px",
              overflow: "hidden",
            }}
          >
            <h1
              style={{
                margin: 0,
                fontSize: 24,
                color: theme.primary,
                textAlign: "center",
                textShadow: `0 0 12px ${theme.primary}66`,
              }}
            >
              {pageTitle}
            </h1>
          </div>
        )}
      </div>

      <section className="msc-landscape-primary msc-games-primary">
      {pageSubtitle ? (
        <div
          style={{
            fontSize: 13,
            color: theme.textSoft,
            marginBottom: 18,
            textAlign: "center",
          }}
        >
          {pageSubtitle}
        </div>
      ) : null}

      <div className={gamesView === "hub" ? "mss-games-left-slot mss-games-left-ad" : undefined}>
        <PageAdBanner
          placement="games"
          slotKey={`page-games-darts-${gamesView}-under-header`}
          style={{ marginBottom: gamesView === "hub" ? 0 : 14 }}
        />
        {gamesView === "hub" && !isSamsungSharedTv ? (
          <div className="mss-games-left-ad-secondary">
            <InlineAdBanner
              placement="games"
              slotKey="page-games-darts-hub-landscape-second-promo"
              compact
              offset={1}
              style={{ margin: 0 }}
            />
          </div>
        ) : null}
      </div>

      {gamesView === "all" ? renderCategoryKpis("landscape") : null}
      {gamesView === "all" ? renderSubcategoryTabs("landscape") : null}


      {(gamesView === "hub" || gamesView === "favorites") ? (
        <div className={gamesView === "hub" ? "mss-games-left-slot mss-games-left-news" : undefined}>
          <NewModesTicker
            items={newModes}
            intervalMs={3000}
            leftLogoSrc={newGameBadge}
            playLogoSrc={playBadge}
            onNavigate={(path) => navSmart(String(path || ""))}
          />
        </div>
      ) : null}

      {gamesView === "hub" && isSamsungSharedTv ? (
        <div className="mss-tv-games-hub-cards" aria-label="Choisir une rubrique de jeux">
          {kidsVisible && <KidsEntry lang={lang} variant="games" onClick={() => navigate("kids", { origin: "games" })} />}
          {renderHubCard({
            title: HUB_COPY.favorites.title,
            infoTitle: HUB_COPY.favorites.infoTitle,
            infoBody: HUB_COPY.favorites.infoBody,
            tickerId: "favorites",
            tint: TINT_CLASSIC,
            onClick: () => openGamesView("favorites"),
          })}
          {renderHubCard({
            title: HUB_COPY.all.title,
            infoTitle: HUB_COPY.all.infoTitle,
            infoBody: HUB_COPY.all.infoBody,
            tickerId: "all_games",
            tint: TINT_CHALLENGE,
            onClick: () => openGamesView("all"),
          })}
          {renderHubCard({
            title: HUB_COPY.training.title,
            infoTitle: HUB_COPY.training.infoTitle,
            infoBody: HUB_COPY.training.infoBody,
            tickerId: "training",
            tint: TINT_TRAINING,
            onClick: () => navigate("training"),
          })}
        </div>
      ) : null}

      {gamesView === "hub" && !isSamsungSharedTv ? (
        <div className="msc-games-hub-favorite-landscape mss-games-favorite-extra">
          {renderHubCard({
            title: HUB_COPY.favorites.title,
            infoTitle: HUB_COPY.favorites.infoTitle,
            infoBody: HUB_COPY.favorites.infoBody,
            tickerId: "favorites",
            tint: TINT_CLASSIC,
            onClick: () => openGamesView("favorites"),
          })}
        </div>
      ) : null}

      {gamesView === "hub" ? <div className="msc-games-hub-quick-landscape mss-games-left-slot mss-games-left-feature">{renderQuickLaunchTicker("msc-games-hub-quick-card")}</div> : null}
      {kidsVisible && gamesView === "hub" && !isSamsungSharedTv ? <div className="mss-games-left-slot mss-games-left-kids"><KidsEntry compact lang={lang} variant="games" onClick={() => navigate("kids", { origin: "games" })} /></div> : null}
      {gamesView === "all" ? <div className="msc-games-primary-quick">{renderQuickLaunchTicker("msc-games-primary-quick-card")}</div> : null}
      {gamesView === "all" ? renderCategoryKpis("portrait") : null}
      {gamesView === "all" ? renderSubcategoryTabs("portrait") : null}
      </section>

      <aside className="msc-landscape-secondary msc-games-secondary">
      {/* ============================================================
          HUB JEUX : NEW GAME + 3 cartes + lancement rapide défilant
         ============================================================ */}
      {gamesView === "hub" && !isSamsungSharedTv && (
        <div className="mss-games-right-stack" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="mss-games-right-cards" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="msc-games-hub-favorite-portrait mss-games-right-card">
              {renderHubCard({
                title: HUB_COPY.favorites.title,
                infoTitle: HUB_COPY.favorites.infoTitle,
                infoBody: HUB_COPY.favorites.infoBody,
                tickerId: "favorites",
                tint: TINT_CLASSIC,
                onClick: () => openGamesView("favorites"),
              })}
            </div>

            <div className="mss-games-right-card">
              {renderHubCard({
                title: HUB_COPY.all.title,
                infoTitle: HUB_COPY.all.infoTitle,
                infoBody: HUB_COPY.all.infoBody,
                tickerId: "all_games",
                tint: TINT_CHALLENGE,
                onClick: () => openGamesView("all"),
              })}
            </div>

            <div className="mss-games-right-card">
              {renderHubCard({
                title: HUB_COPY.training.title,
                infoTitle: HUB_COPY.training.infoTitle,
                infoBody: HUB_COPY.training.infoBody,
                tickerId: "training",
                tint: TINT_TRAINING,
                onClick: () => navigate("training"),
              })}
            </div>
          </div>

          <div className="msc-games-hub-secondary-quick">
            {separatorBar}
            {renderQuickLaunchTicker("msc-games-hub-secondary-quick-card")}
          </div>
        </div>
      )}

      {/* ============================================================
          FAVORIS : NEW GAME + favoris + lancement rapide défilant
         ============================================================ */}
      {gamesView === "favorites" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {renderFavoriteCard({
            title: t("games.fav.classic.title", "FAVORI — CLASSIQUES"),
            tint: TINT_CLASSIC,
            game: favClassic,
            fallbackTab: "mode_not_ready",
            kind: "classic",
          })}

          {renderFavoriteCard({
            title: t("games.fav.training.title", "FAVORI — TRAINING"),
            tint: TINT_TRAINING,
            game: favTraining,
            fallbackTab: "training",
            kind: "training",
          })}

          {renderFavoriteCard({
            title: t("games.fav.variant.title", "FAVORI — VARIANTES"),
            tint: TINT_VARIANT,
            game: favVariant,
            fallbackTab: "mode_not_ready",
            kind: "variant",
          })}

          {renderFavoriteCard({
            title: t("games.fav.challenge.title", "FAVORI — DÉFIS"),
            tint: TINT_CHALLENGE,
            game: favChallenge,
            fallbackTab: "mode_not_ready",
            kind: "challenge",
          })}

          {renderFavoriteCard({
            title: t("games.fav.fun.title", "FAVORI — FUN"),
            tint: TINT_FUN,
            game: favFun,
            fallbackTab: "mode_not_ready",
            kind: "fun",
          })}

          <div className="msc-games-favorites-secondary-quick">
            {separatorBar}
            {renderQuickLaunchTicker("msc-games-hub-secondary-quick-card")}
          </div>
        </div>
      )}

      {/* ============================================================
          TOUS LES JEUX : PAS de NEW GAME ici.
          Lancement rapide défilant -> onglets -> liste complète.
         ============================================================ */}
      {gamesView === "all" && (
        <>
          <section data-mss-difficulty-filter="1" aria-label="Filtrer les jeux par difficulté" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(135px,170px)",gap:7,padding:"10px 9px",border:`1px solid ${theme.primary}38`,borderRadius:14,background:"rgba(255,255,255,.035)",marginBottom:10}}>
            <input type="search" value={difficultyQuery} onChange={e=>setDifficultyQuery(e.target.value)} placeholder="Rechercher un mode…" aria-label="Rechercher un jeu" style={{minWidth:0,padding:"9px 10px",borderRadius:10,background:"#121723",color:"#fff",border:"1px solid rgba(255,255,255,.15)",fontSize:11}} />
<GameDifficultyFilter label="Niveau de difficulté" value={difficultyFilter} onChange={setDifficultyFilter} />
          </section>
          {globalModeFilter && (
            <div role="status" style={{ margin: '0 2px 10px', color: theme.textSoft, fontSize: 11, fontWeight: 800 }}>
              {gamesForCat.length} mode{gamesForCat.length > 1 ? 's' : ''} · toutes catégories
            </div>
          )}
          {/* Cartes de jeux (liste) */}
          <div className="msc-games-mode-groups" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {(() => {
              // En filtrage global, conserver la catégorie dans la clé pour éviter
              // de mélanger deux sous-catégories portant le même identifiant.
              const ordered = globalModeFilter ? [] : (GAME_SUBCATEGORIES?.[activeCat] || []).map((s) => s.id);
              const groups: Record<string, typeof gamesForCat> = {};
              const sourceGames = globalModeFilter || activeSubCat === "all"
                ? gamesForCat
                : gamesForCat.filter((g) => subCategoryKeyForGame(g) === activeSubCat);
              for (const g of sourceGames) {
                const key = globalModeFilter ? `${g.category}::${subCategoryKeyForGame(g)}` : subCategoryKeyForGame(g);
                (groups[key] ||= []).push(g);
              }
              const keys = Array.from(new Set([...ordered, ...Object.keys(groups)])).filter(
                (k) => (groups[k] || []).length > 0
              );

              const labelFor = (k: string) => {
                const [category, subKey] = globalModeFilter ? k.split('::') : [String(activeCat), k];
                const cat = GAME_CATEGORIES.find(c => String(c.id) === category);
                const def = (GAME_SUBCATEGORIES?.[category as GameCategory] || []).find(s => s.id === subKey);
                const subLabel = def?.label
                  ? localizedSubcategoryLabel(category, subKey, String(def.label), lang)
                  : subKey === "other" ? t("games.subcat.other", "Autres") : subKey;
                if (!globalModeFilter) return subLabel;
                const catLabel = cat ? localizedCategoryLabel(category, String(cat.label), lang) : category;
                return subKey === "classic" || !def ? catLabel : `${catLabel} · ${subLabel}`;
              };

              return keys.map((k) => (
                <div key={k} className="msc-games-mode-group" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div
                    style={{
                      marginTop: 6,
                      marginBottom: 2,
                      padding: "6px 10px",
                      borderRadius: 999,
                      alignSelf: "flex-start",
                      border: `1px solid ${theme.borderSoft}`,
                      background: `linear-gradient(180deg, rgba(255,255,255,0.06), rgba(0,0,0,0.08))`,
                      color: theme.textSoft,
                      fontWeight: 900,
                      fontSize: 11,
                      letterSpacing: 0.6,
                      textTransform: "uppercase",
                    }}
                  >
                    {labelFor(k)}
                  </div>

                  {(groups[k] || []).map((g) => {
                    const forcedReady = (g?.id === "enculette" || g?.id === "cricket_cut_throat");
                    const ready = forcedReady ? true : !!g?.ready;
                    const visuallyDisabled = devVisuallyDisabled(ready);
                    const clickable = devClickable(ready, !!dev?.enabled);
                    const comingSoon = visuallyDisabled ? t("games.status.comingSoon", "Bientôt disponible") : null;

                    return (
                      <button
                        key={g.id}
                        onClick={() => {
                          if (!clickable) {
                            return navigate("mode_not_ready", {
                              gameId: g.id,
                              title: localizedGameLabel(g, lang),
                              body: g.infoBody,
                            });
                          }
                          if (String(g.id) === "x01") {
                            void openX01WithFirstRules(() => launchDartsCard(g));
                            return;
                          }
                          if (String(g.id) === "killer") {
                            void openKillerWithFirstRules(() => launchDartsCard(g));
                            return;
                          }
                          return launchDartsCard(g);
                        }}
                        style={{
                          position: "relative",
                          width: "100%",
                          padding: 14,
                          paddingRight: 130,
                          textAlign: "left",
                          borderRadius: 16,
                          border: `1px solid ${theme.borderSoft}`,
                          background: CARD_BG,
                          cursor: "pointer",
                          opacity: visuallyDisabled ? 0.55 : 1,
                          boxShadow: visuallyDisabled
                            ? "none"
                            : `0 10px 24px rgba(0,0,0,0.55)`,
                          overflow: "hidden",
                        }}
                      >
                        {renderGameTickerWatermark(g.id)}

                        <div style={{ position: "relative", zIndex: 1 }}>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 800,
                              letterSpacing: 0.8,
                              color: visuallyDisabled
                                ? theme.textSoft
                                : theme.primary,
                              textTransform: "uppercase",
                              textShadow: visuallyDisabled
                                ? "none"
                                : `0 0 12px ${theme.primary}55`,
                            }}
                          >
                            {localizedGameLabel(g, lang)}
                          </div>
                          {dartsGameFamily(g.id) ? <div style={{ marginTop: 4, fontSize: 9, color: "#c9b5f5", fontWeight: 900, letterSpacing: .2 }}>
                            {g.id === dartsGameFamily(g.id)?.mainId
                              ? `${dartsGameRelatedIds(g.id).length} MODE${dartsGameRelatedIds(g.id).length > 1 ? "S" : ""} APPARENTÉ${dartsGameRelatedIds(g.id).length > 1 ? "S" : ""}`
                              : `${dartsGameHasAlliedFamilies(g.id) ? "SURVIE · " : ""}FAMILLE ${DARTS_GAMES.find(item => item.id === dartsGameFamily(g.id)?.mainId)?.label || "DARTS"}`}
                          </div> : null}

                          <div
                            style={{
                              marginTop: 5,
                              minHeight: 18,
                              fontSize: 12,
                              color: theme.textSoft,
                              opacity: 0.94,
                            }}
                          >
                            {comingSoon ? (
                              <span style={{ fontSize: 11, fontStyle: "italic", opacity: 0.9 }}>
                                {comingSoon}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div style={{position:"absolute",zIndex:2,right:64,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}>
                          <GameDifficultyStars game={g} compact showValue={false} />
                        </div>
                        <div
                          style={{
                            position: "absolute",
                            right: 10,
                            top: "50%",
                            transform: "translateY(-50%)",
                            zIndex: 2,
                          }}
                        >
                          <InfoDot
                            disableAwenaTakeover
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setInfoGame({
                                gameId: String(g.id),
                                label: localizedGameLabel(g, lang),
                                ready: g.ready,
                                infoTitle: lang === "fr" ? g.infoTitle : localizedGameLabel(g, lang),
                                infoBody: g.infoBody,
                              });
                            }}
                            glow={theme.primary + "88"}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ));
            })()}
          </div>
        </>
      )}

      </aside>

      <X01AwenaRulesVideo
        open={x01RulesIntroOpen}
        firstLaunch
        onDone={finishX01RulesIntro}
      />

      <KillerAwenaRulesVideo
        open={killerRulesIntroOpen}
        firstLaunch
        onDone={finishKillerRulesIntro}
      />

      {/* Overlay d'information */}
      {infoGame && (
        <div
          onClick={() => setInfoGame(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 420,
              margin: 16,
              padding: 18,
              borderRadius: 18,
              background: theme.card,
              border: `1px solid ${theme.primary}55`,
              boxShadow: `0 18px 40px rgba(0,0,0,.7)`,
              color: theme.text,
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginBottom: 8,
                color: theme.primary,
                textTransform: "uppercase",
                textShadow: `0 0 10px ${theme.primary}55`,
              }}
            >
              {infoGame.infoTitle ?? infoGame.label}
            </div>

            <div
              style={{
                fontSize: 13,
                lineHeight: 1.4,
                color: theme.textSoft,
                marginBottom: 12,
              }}
            >
              {infoGame.infoBody ?? ""}
            </div>

            {infoGame.gameId && dartsGameFamily(infoGame.gameId) ? <DartsRelatedModesPanel
              gameId={infoGame.gameId}
              accent={theme.primary}
              compact
              onOpenGame={id => { setInfoGame(null); openRelatedFamilyGame(id); }}
            /> : null}

            {!infoGame.ready && (
              <div style={{ fontSize: 12, fontWeight: 600, color: theme.primary, marginBottom: 10 }}>
                {t("games.status.comingSoon", "Bientôt disponible")}
              </div>
            )}

            <button
              type="button"
              onClick={() => setInfoGame(null)}
              style={{
                display: "block",
                marginLeft: "auto",
                padding: "6px 14px",
                borderRadius: 999,
                border: "none",
                background: theme.primary,
                color: "#000",
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("games.info.close", "Fermer")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
