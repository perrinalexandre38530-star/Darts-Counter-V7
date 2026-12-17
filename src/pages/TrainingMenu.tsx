import { useKidsVisible } from "../kids/useKidsVisible";
import KidsEntry from "../kids/KidsEntry";
// ============================================
// src/pages/TrainingMenu.tsx
// Menu Training — style harmonisé avec Games.tsx
// - Cartes sombres néon
// - Pastille "i" à droite => panneau d'aide
// - Modes grisés : non cliquables (si enabled = false)
// - Textes pilotés par LangContext (t())
// - ✅ FIX doublons : registry list exclut les cartes déjà affichées en haut
// - ✅ Evolution = carte raccourci STATS, en VERT (pas un jeu)
// - ✅ Evolution TOUT EN HAUT
// - ✅ Suppression du label "Autres modes d’entraînement"
// - ✅ Ajout Training : Double In/Out + Challenges (pinned cards)
// - ✅ NEW: BackDot en haut pour revenir au menu Games
//
// ✅ NEW (cette demande) :
// - En TRAINING, tout mode "en développement" (registry.ready === false)
//   est GRISÉ + NON CLIQUABLE
//
// ✅ NEW (ticker dans cartes, comme Games) :
// - Si src/assets/tickers/ticker_<gameId>.png existe => affichage en fond
// - Fond discret : 75% largeur, 100% hauteur, côté droit
// - Dégradé de chaque côté pour fusionner avec la carte
// - Matching tolérant : ticker_super_bull.png fonctionne aussi si id = training_super_bull, super_bull_training, etc.
// ============================================

import React, { useLayoutEffect } from "react";
import "../styles/mss-training-landscape-images.css";
import { useCurrentProfile } from "../hooks/useCurrentProfile";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { useDevMode } from "../contexts/DevModeContext";
import InfoDot from "../components/InfoDot";
import GameDifficultyStars from "../components/GameDifficultyStars";
import BackDot from "../components/BackDot";
import { PageAdBanner } from "../monetization/AdSlot";
import tickerTrainingFr from "../assets/tickers/ticker_menu_training_fr.png";
import tickerTrainingEn from "../assets/tickers/ticker_menu_training_en.png";
import tickerTrainingCenterFr from "../assets/tickers/ticker_training_center_fr.webp";
import tickerTrainingCenterEn from "../assets/tickers/ticker_training_center_en.webp";
import tickerFreeTrainingFr from "../assets/tickers/ticker_free_training_fr.png";
import tickerFreeTrainingEn from "../assets/tickers/ticker_free_training_en.png";
import { dartsGameRegistry } from "../games/dartsGameRegistry";
import { devClickable, devVisuallyDisabled } from "../lib/devGate";
import { getTrainingDetailedSessions } from "../training/stats/trainingStatsHub";
import { buildTrainingDiagnosis, chooseRecommendedFamily } from "../training/coach/trainingDiagnosis";
import { TRAINING_FAMILY_META } from "../training/catalog/trainingExerciseCatalog";

type Tab =
  | "challenge_config"
  | "games"
  | "kids"
  | "training"
  | "training_x01"
  | "training_perfect_segments"
  | "training_clock"
  | "training_stats"
  | "top_10_config"
  | "training_mode"
  | "darts_mode";

type Props = {
  go?: (tab: Tab, params?: any) => void;
  section?: "free";
};

type ModeDef = {
  id: string;
  titleKey: string;
  titleDefault: string;
  subtitleKey: string;
  subtitleDefault: string;
  infoKey: string;
  infoDefault: string;
  tab: Tab | null; // null = à venir
  params?: any;
  enabled: boolean;
  badge?: string | null;

  // Accent visuel (pour Evolution en vert)
  accentHex?: string | null;
  accentBorder?: string | null;
  accentGlow?: string | null;
  cardBackground?: string | null;
  cardShadow?: string | null;
  infoGlow?: string | null;

  // ✅ ticker overlay
  tickerSrc?: string | null;
};

const TICKERS = import.meta.glob(["../assets/tickers/*.png", "../assets/tickers/*.webp"], {
  eager: true,
  import: "default",
}) as Record<string, string>;

function normId(id: string) {
  return String(id || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function findTickerSmart(gameId: string): string | null {
  const raw = normId(gameId);
  if (!raw) return null;

  // candidats (tolérant)
  const candidates = Array.from(
    new Set([
      raw,
      raw.replace(/^training_/, ""),
      raw.replace(/_training$/, ""),
      raw.replace(/^training/, ""),
      raw.replace(/training$/, ""),
    ])
  ).filter(Boolean);

  // on cherche ticker_<candidate>.png dans /src/assets/tickers/
  for (const c of candidates) {
    for (const ext of [".webp", ".png"]) {
      const suffix = `/ticker_${c}${ext}`;
      for (const k of Object.keys(TICKERS)) {
        if (k.toLowerCase().endsWith(suffix)) return TICKERS[k];
      }
    }
  }
  return null;
}

function TickerOverlay({ src }: { src?: string | null }) {
  if (!src) return null;

  // ✅ 75% largeur, 100% hauteur, à droite
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          bottom: 0,
          width: "89%",
          opacity: 0.34,
          overflow: "hidden",
          // Real transparency mask (not an abrupt rectangle starting at 25%).
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,.08) 8%, rgba(0,0,0,.38) 27%, rgba(0,0,0,.86) 53%, black 70%)",
          maskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,.08) 8%, rgba(0,0,0,.38) 27%, rgba(0,0,0,.86) 53%, black 70%)",
        }}
      >
        <img
          src={src}
          alt=""
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover", // remplit toute la zone (100% hauteur)
            display: "block",
            transform: "translateZ(0)",
            filter: "saturate(1.05) contrast(1.05)",
          }}
          draggable={false}
        />

        {/* Left edge fades through the alpha mask above; no hard overlay seam. */}

        {/* ✅ fondu droit */}
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: "18%",
            background:
              "linear-gradient(270deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 55%, rgba(0,0,0,0.0) 100%)",
          }}
        />
      </div>
    </div>
  );
}

export default function TrainingMenu({ go, section }: Props) {
  const kidsVisible = useKidsVisible();
  const { theme } = useTheme();
  const currentProfile=useCurrentProfile();
  const participantId=String(currentProfile?.id||"");
  const { t, lang } = useLang();
  const dev = useDevMode() as any;
  
  useLayoutEffect(() => {
    try {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    } catch {}
  }, [section]);
  const [infoMode, setInfoMode] = React.useState<ModeDef | null>(null);
  const [trainingRevision, setTrainingRevision] = React.useState(0);

  React.useEffect(() => {
    const refresh = () => setTrainingRevision((value) => value + 1);
    window.addEventListener("dc-training-stats-updated", refresh);
    window.addEventListener("dc-training-history-updated", refresh);
    return () => {
      window.removeEventListener("dc-training-stats-updated", refresh);
      window.removeEventListener("dc-training-history-updated", refresh);
    };
  }, []);

  const trainingDiagnosis = React.useMemo(() => {
    void trainingRevision;
    return buildTrainingDiagnosis(participantId ? getTrainingDetailedSessions({participantId,limit:250}) : []);
  }, [trainingRevision,participantId]);
  const recommendedFamily = React.useMemo(() => chooseRecommendedFamily(trainingDiagnosis), [trainingDiagnosis]);

  const PAGE_BG = theme.bg;
  const CARD_BG = theme.card;

  const regById = React.useMemo(() => {
    const m = new Map<string, any>();
    for (const g of dartsGameRegistry || []) m.set(g.id, g);
    return m;
  }, []);

  function navigate(tab: Tab | null, params?: any) {
    if (!tab) return;
    if (!go) {
      console.warn("[TrainingMenu] go() manquant");
      return;
    }
    go(tab, section === "free" && tab !== "training" ? { ...params, trainingSection: "free" } : params);
  }

  // IDs des trainings déjà affichés en cartes fixes (donc exclus de la liste auto)
  const pinnedRegistryIds = React.useMemo(
    () =>
      new Set<string>([
        "training_x01",
        "tour_horloge",
        "training_doubleio",
        "training_challenges",
        "evolution",
        "training_evolution",
      ]),
    []
  );

  const MODES: ModeDef[] = React.useMemo(() => {
    const comingSoon = t("training.menu.comingSoon", "En développement");

    const doubleio = regById.get("training_doubleio");

    const isReady = (g: any) => {
      if (!g) return false;
      if (typeof g.ready === "boolean") return g.ready;
      return true;
    };

    const badgeFromRegistry = (g: any) => {
      if (!g) return comingSoon;
      if (typeof g.ready === "boolean") return g.ready ? null : comingSoon;
      return null;
    };

    const evolution: ModeDef = {
      id: "evolution",
      titleKey: "training.menu.evolution.title",
      titleDefault: "Évolution",
      subtitleKey: "training.menu.evolution.subtitle",
      subtitleDefault: "Accès direct aux stats Training X01",
      infoKey: "training.menu.evolution.info",
      infoDefault:
        "Accède directement aux statistiques détaillées de tes sessions Training X01 dans l’onglet Stats.",
      tab: "training_stats",
      enabled: true,
      accentHex: "#8CFFCB",
      accentBorder: "rgba(120,255,180,0.35)",
      accentGlow: "rgba(120,255,180,0.55)",
      tickerSrc: findTickerSmart("evolution"),
    };

    const x01: ModeDef = {
      id: "x01",
      titleKey: "training.menu.x01.title",
      titleDefault: "Training X01",
      subtitleKey: "training.menu.x01.subtitle",
      subtitleDefault: "Travaille ton scoring et tes fins",
      infoKey: "training.menu.x01.info",
      infoDefault:
        "Entraînement X01 dédié à la progression : scoring, régularité, finitions, stats détaillées.",
      tab: "training_x01",
      enabled: true,
      tickerSrc: findTickerSmart("training_x01") ?? findTickerSmart("x01"),
    };

    const clock: ModeDef = {
      id: "clock",
      titleKey: "training.menu.clock.title",
      titleDefault: "Tour de l’horloge",
      subtitleKey: "training.menu.clock.subtitle",
      subtitleDefault: "Simple / Double / Triple",
      infoKey: "training.menu.clock.info",
      infoDefault: "Atteins chaque segment du 1 au 20 puis Bull. Mode simple, double ou triple.",
      tab: "training_clock",
      enabled: true,
      tickerSrc: findTickerSmart("tour_horloge") ?? findTickerSmart("training_clock"),
    };

    const doubleIOCard: ModeDef = {
      id: "doubleio",
      titleKey: "training.menu.doubleio.title",
      titleDefault: "Double In / Double Out",
      subtitleKey: "training.menu.doubleio.subtitle",
      subtitleDefault: "Travail DI/DO — précision & régularité",
      infoKey: "training.menu.doubleio.info",
      infoDefault:
        "Entraînement dédié aux doubles : Double In, Double Out ou les deux. Objectif : fiabiliser tes entrées et sorties.",
      tab: "training_mode",
      params: { modeId: "training_doubleio" },
      enabled: isReady(doubleio),
      badge: badgeFromRegistry(doubleio),
      tickerSrc: findTickerSmart("training_doubleio"),
    };

    const labCard: ModeDef = {
      id: "lab",
      titleKey: "training.menu.lab.title",
      titleDefault: "Centre d’entraînement",
      subtitleKey: "training.menu.lab.subtitle",
      subtitleDefault: "Programme • Exercices • Diagnostic • Progression",
      infoKey: "training.menu.lab.info",
      infoDefault:
        "Bibliothèque d’exercices pilotée par un moteur générique : scoring, doubles, checkout, précision, bull et régularité. Les résultats alimentent ton diagnostic et tes recommandations.",
      tab: "training_mode",
      params: { modeId: "training_lab" },
      enabled: true,
      accentHex: "#ff9f8b",
      accentBorder: "rgba(255,142,112,0.34)",
      accentGlow: "rgba(255,140,116,0.44)",
      tickerSrc: lang === "fr" ? tickerTrainingCenterFr : tickerTrainingCenterEn,
    };

    const freeCard: ModeDef = {
      id: "free_training", titleKey: "training.menu.free.title", titleDefault: "Entraînements libres",
      subtitleKey: "training.menu.free.subtitle", subtitleDefault: "Pratique à ton rythme",
      infoKey: "training.menu.free.info", infoDefault: "Retrouve tous les entraînements libres.",
      tab: "training", params: { section: "free" }, enabled: true,
      tickerSrc: lang === "fr" ? tickerFreeTrainingFr : tickerFreeTrainingEn,
    };
    const challengesCard: ModeDef = {
      id: "challenges", titleKey: "training.menu.sharedChallenge.title", titleDefault: "CHALLENGE",
      subtitleKey: "training.menu.sharedChallenge.subtitle", subtitleDefault: "Défis • Records • Classements",
      infoKey: "training.menu.sharedChallenge.info", infoDefault: "Le même catalogue de défis que dans Jeux.",
      tab: "challenge_config", params: { challengeReturn: "training" }, enabled: true,
      tickerSrc: findTickerSmart("challenge"),
    };
    const finishDo: ModeDef = {
      id: "finish_do", titleKey: "training.finishdo.title", titleDefault: "FINISHS DO",
      subtitleKey: "training.finishdo.subtitle", subtitleDefault: "Checkouts • Astuces Awena • Plans B",
      infoKey: "training.finishdo.info", infoDefault: "Entraîne exclusivement les sorties Double Out, apprends à recalculer après une erreur et évite les BUST.",
      tab: "training_mode", params: { modeId: "training_finish_do" }, enabled: true,
      badge: "DO",
      accentHex: "#ff9f8b",
      accentBorder: "rgba(255,142,112,0.34)",
      accentGlow: "rgba(255,140,116,0.44)",
      tickerSrc: findTickerSmart("finish_do"),
    };
    const perfectSegments: ModeDef = {
      id: "perfect_segments", titleKey: "training.perfectSegments.title", titleDefault: "PERFECT SEGMENTS",
      subtitleKey: "training.perfectSegments.subtitle", subtitleDefault: lang === "fr" ? "Précision · 3 impacts identiques" : "Precision · 3 identical hits",
      infoKey: "training.perfectSegments.info", infoDefault: lang === "fr" ? "Ferme les segments en une volée de trois fléchettes identiques. Chaque réussite alimente ta collection." : "Close segments with three identical darts. Every success feeds your collection.",
      tab: "training_perfect_segments", enabled: true,
    };
    return section === "free" ? [perfectSegments, finishDo, x01, clock, doubleIOCard] : [evolution, labCard, freeCard, challengesCard];
  }, [t, lang, regById, section]);

  const extraModes: ModeDef[] = React.useMemo(() => {
    const comingSoon = t("training.menu.comingSoon", "En développement");

    const isReady = (g: any) => {
      if (!g) return false;
      if (typeof g.ready === "boolean") return g.ready;
      return true;
    };

    const trainings = (dartsGameRegistry || [])
      .filter((g: any) => g.entry === "training")
      .filter((g: any) => !pinnedRegistryIds.has(g.id) && !["training_lab", "training_finish_do", "training_finish_challenge"].includes(g.id))
      .filter((g: any) => {
        const id = String(g.id || "").toLowerCase();
        return id !== "evolution" && id !== "training_evolution";
      });

    trainings.sort((a: any, b: any) => a.label.localeCompare(b.label, "fr"));

    return trainings.map((g: any) => {
      const ready = isReady(g);
      return {
        id: g.id,
        titleKey: `training.registry.${g.id}.title`,
        titleDefault: g.label,
        subtitleKey: `training.registry.${g.id}.subtitle`,
        subtitleDefault: "Entraînement dédié",
        infoKey: `training.registry.${g.id}.info`,
        infoDefault:
          "Ce mode est enregistré dans l’application. S’il n’est pas encore implémenté, il sera affiché comme “En développement”.",
        tab: g.id === "top_10_training" ? "top_10_config" : "training_mode",
        params: g.id === "top_10_training" ? { training: true } : { modeId: g.id },
        enabled: ready,
        badge: ready ? null : comingSoon,
        tickerSrc: g.id === "top_10_training"
          ? (lang === "fr" ? findTickerSmart("top_10") : (findTickerSmart("top_10_en") ?? findTickerSmart("top_10")))
          : g.id === "training_super_bull" ? findTickerSmart("super_bull")
          : g.id === "training_x01" ? findTickerSmart("x01")
          : findTickerSmart(g.id),
      };
    });
  }, [t, lang, pinnedRegistryIds]);

  const renderCard = (m: ModeDef, accent: { hex: string; border: string; glow: string }) => {
    // Les quatre visuels comprennent leurs propres textes FR/EN.
    // Les autres cartes et l'affichage portrait conservent leur rendu actuel.
    const landscapeImages: Record<string, string> = {
      lab: "training-center",
      evolution: "progress",
      free_training: "free-training",
      challenges: "challenge",
    };
    const landscapeImageId = landscapeImages[m.id];
    const landscapeImageSrc = landscapeImageId
      ? `/images/training/landscape/${landscapeImageId}-${String(lang).toLowerCase().startsWith("en") ? "en" : "fr"}.webp`
      : null;

    const title = t(m.titleKey, m.titleDefault);
    const subtitle = m.id === "lab" && trainingDiagnosis.some(row => row.sessions > 0) ? `Priorité Awena : ${TRAINING_FAMILY_META[recommendedFamily].label}` : t(m.subtitleKey, m.subtitleDefault);
    const visuallyDisabled = devVisuallyDisabled(!!m.enabled);
    const clickable = devClickable(!!m.enabled, !!dev?.enabled);

    const badge = m.badge ?? (visuallyDisabled ? t("training.menu.comingSoon", "En développement") : null);

    return (
      <button
        key={m.id}
        className={`mss-training-menu-card${landscapeImageSrc ? " mss-training-menu-card--hero" : ""}`}
        aria-label={`${title} — ${subtitle}`}
        onClick={() => clickable && navigate(m.tab, m.params)}
        style={{
          position: "relative",
          width: "100%",
          padding: 14,
          paddingRight: section === "free" ? 105 : 50,
          textAlign: "left",
          borderRadius: 16,
          border: `1px solid ${accent.border}`,
          background: m.cardBackground ?? CARD_BG,
          cursor: clickable ? "pointer" : "default",
          opacity: visuallyDisabled ? 0.55 : 1,
          boxShadow: visuallyDisabled ? "none" : (m.cardShadow ?? `0 10px 24px rgba(0,0,0,0.55)`),
          overflow: "hidden",
          filter: visuallyDisabled ? "grayscale(0.65)" : "none",
        }}
      >
        {/* Paysage : le WebP FR/EN remplace le ticker et les textes au-dessus. */}
        {landscapeImageSrc && (
          <img
            className="mss-training-card-landscape-image"
            src={landscapeImageSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        )}
        <div className="mss-training-card-original-ticker">
          <TickerOverlay src={m.tickerSrc} />
        </div>

        {/* Les titres et descriptions restent visibles en portrait uniquement. */}
        <div className="mss-training-card-copy" style={{ position: "relative", zIndex: 1 }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              letterSpacing: 0.8,
              color: visuallyDisabled ? theme.textSoft : accent.hex,
              textTransform: "uppercase",
              textShadow: visuallyDisabled ? "none" : `0 0 12px ${accent.glow}`,
            }}
          >
            {title}
          </div>

          <div
            style={{
              marginTop: 4,
              fontSize: 12,
              color: theme.textSoft,
              opacity: 0.9,
            }}
          >
            {subtitle}
            {badge && (
              <span
                style={{
                  marginLeft: 6,
                  fontSize: 11,
                  fontStyle: "italic",
                  opacity: 0.9,
                }}
              >
                • {badge}
              </span>
            )}
          </div>
        </div>

        {section === "free" ? <div style={{position:'absolute',right:50,top:'50%',transform:'translateY(-50%)',zIndex:2,pointerEvents:'none'}}><GameDifficultyStars game={m.id} compact showValue={false} /></div> : null}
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
            size={30}
            color="#FFFFFF"
            glow={m.accentGlow ?? m.infoGlow ?? `${theme.primary}55`}
            onClick={(e) => {
              e.stopPropagation();
              setInfoMode(m);
            }}
          />
        </div>
      </button>
    );
  };

  return (
    <div
      className="container mss-training-menu-responsive"
      style={{
        minHeight: "100vh",
        padding: 16,
        paddingBottom: 90,
        background: PAGE_BG,
        color: theme.text,
      }}
    >
      {/* ✅ Header : BackDot + Titre centré */}
      {/* HEADER TICKER (full-width) */}
<div
  style={{
    position: "sticky",
    top: 0,
    zIndex: 60,
    paddingTop: "env(safe-area-inset-top)",
    marginLeft: -16,
    marginRight: -16,
    marginBottom: 10,
  }}
>
  <div style={{ position: "relative" }}>
    <img
      src={section === "free" ? (findTickerSmart(lang === "fr" ? "free_training_fr" : "free_training_en") ?? (lang === "fr" ? tickerTrainingFr : tickerTrainingEn)) : (lang === "fr" ? tickerTrainingFr : tickerTrainingEn)}
      alt="Training"
      draggable={false}
      style={{
        width: "100%",
        height: 92,
        objectFit: "cover",
        display: "block",
      }}
    />
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 12px",
        pointerEvents: "none",
      }}
    >
      <div style={{ pointerEvents: "auto" }}>
        <BackDot onClick={() => navigate(section === "free" ? "training" : "games")} glow={theme.primary + "88"} />
      </div>
      <div style={{ width: 42 }} />
    </div>
  </div>
</div>

      
      {!section && <PageAdBanner placement="games" slotKey="page-games-training-under-header" style={{ marginBottom: 14 }} />}

      {/* Pinned modes */}
      <div className="mss-training-menu-cards" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {kidsVisible && !section && <KidsEntry lang={lang} variant="training" onClick={() => navigate("kids", { origin: "training" })} />}
        {MODES.map((m) => {
          const accentHex = m.accentHex || theme.primary;
          const accentBorder = m.accentBorder || theme.borderSoft;
          const accentGlow = m.accentGlow || `${theme.primary}55`;
          return renderCard(m, { hex: accentHex, border: accentBorder, glow: accentGlow });
        })}
      </div>

      {/* Extra registry modes (sans label "Autres...") */}
      {section === "free" && extraModes.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {extraModes.map((m) => renderCard(m, { hex: theme.primary, border: theme.borderSoft, glow: `${theme.primary}55` }))}
          </div>
        </div>
      )}

      {/* Overlay info */}
      {infoMode && (
        <div
          onClick={() => setInfoMode(null)}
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
              border:
                `1px solid ${infoMode.accentBorder ?? `${theme.primary}55`}`,
              boxShadow: `0 18px 40px rgba(0,0,0,.7)`,
              color: theme.text,
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginBottom: 8,
                color: infoMode.accentHex ?? theme.primary,
                textTransform: "uppercase",
                textShadow:
                  `0 0 10px ${infoMode.accentGlow ?? `${theme.primary}55`}`,
              }}
            >
              {t(infoMode.titleKey, infoMode.titleDefault)}
            </div>

            <div
              style={{
                fontSize: 13,
                lineHeight: 1.4,
                color: theme.textSoft,
                marginBottom: 12,
              }}
            >
              {t(infoMode.infoKey, infoMode.infoDefault)}
            </div>

            <button
              type="button"
              onClick={() => setInfoMode(null)}
              style={{
                display: "block",
                marginLeft: "auto",
                padding: "6px 14px",
                borderRadius: 999,
                border: "none",
                background: infoMode.accentHex ?? theme.primary,
                color: "#000",
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("training.menu.info.close", t("games.info.close", "Fermer"))}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}