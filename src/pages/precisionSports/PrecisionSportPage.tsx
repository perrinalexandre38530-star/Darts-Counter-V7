import React from "react";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import type { Store } from "../../lib/types";
import { PRECISION_SPORTS, type PrecisionSportId, type PrecisionSection } from "../../config/precisionSports";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import { PageAdBanner } from "../../monetization/AdSlot";
import BackDot from "../../components/BackDot";
import InfoDot from "../../components/InfoDot";
import ActiveProfileCard from "../../components/home/ActiveProfileCard";
import SportHomeWelcomeHeader from "../../components/home/SportHomeWelcomeHeader";
import bFr from "../../assets/tickers/ticker_bowling_sport_fr.webp";
import bEn from "../../assets/tickers/ticker_bowling_sport_en.webp";
import bFrV from "../../assets/tickers/ticker_bowling_sport_fr_v.webp";
import bEnV from "../../assets/tickers/ticker_bowling_sport_en_v.webp";
import aFr from "../../assets/tickers/ticker_axethrowing_sport_fr.webp";
import aEn from "../../assets/tickers/ticker_axethrowing_sport_en.webp";
import aFrV from "../../assets/tickers/ticker_axethrowing_sport_fr_v.webp";
import aEnV from "../../assets/tickers/ticker_axethrowing_sport_en_v.webp";
import "./precisionSport.css";
import BowlingQuick from "../bowling/BowlingQuick";

type Props = { sport: PrecisionSportId; section: PrecisionSection; store?: Store; go: (route: any, params?: any) => void };
type MenuItem = { key: PrecisionSection; label: string; icon: string };
const gameIcon: Record<string, string> = {
  games: "▦", quick: "⚡", arcade: "✦", training: "◎", challenges: "◇", competitions: "★", stats: "▥", academy: "▤",
};
export default function PrecisionSportPage({ sport, section, store, go }: Props) {
  const { lang } = useLang();
  const { theme } = useTheme();
  const t = (fr: string, en: string, es: string) => pickLegacyLocalizedText(lang, fr, en, es);
  const french = String(lang).startsWith("fr");
  const cfg = PRECISION_SPORTS[sport];
  const title = sport === "bowling" ? cfg.title : t("LANCER DE HACHES", "AXE THROWING", "LANZAMIENTO DE HACHAS");
  const [wide, compact] = sport === "bowling" ? (french ? [bFr,bFrV] : [bEn,bEnV]) : (french ? [aFr,aFrV] : [aEn,aEnV]);
  const activeProfile = store?.profiles?.find(p => p.id === store.activeProfileId) ?? store?.profiles?.[0] ?? null;
  const labels: Record<PrecisionSection,string> = {
    home: t("ACCUEIL","HOME","INICIO"), games: t("JEUX","GAMES","JUEGOS"),
    quick: t("PARTIE RAPIDE","QUICK GAME","PARTIDA RÁPIDA"), arcade: "ARCADE",
    training: t("ENTRAÎNEMENT","TRAINING","ENTRENAMIENTO"), challenges: t("DÉFIS","CHALLENGES","DESAFÍOS"),
    competitions: t("COMPÉTITIONS","COMPETITIONS","COMPETICIONES"), stats: t("STATISTIQUES","STATISTICS","ESTADÍSTICAS"), academy: "AWENA ACADEMY",
  };
  const nav = (next: PrecisionSection) => {
    if (next === "competitions") go("tournaments");
    else if (next === "stats" || next === "training" || next === "home") go(next);
    else go("games", { precisionSport: sport, ...(next === "games" ? {} : { precisionSection: next }) });
  };
  const items = (keys: PrecisionSection[]) => keys.map(key => ({ key, label: labels[key], icon: gameIcon[key] || "•" }));
  const mainItems = section === "home"
    ? items(["games","quick","arcade","competitions","training","challenges","stats","academy"])
    : section === "games" ? items(["quick","arcade","training","challenges","competitions","academy"])
    : section === "training" ? items(["academy","challenges"]) : [];
  const renderItem = (item: MenuItem) => <button key={item.key} type="button" className="mss-precision-tile" onClick={() => nav(item.key)}>
    <span aria-hidden="true" className="mss-precision-icon">{item.icon}</span><strong>{item.label}</strong><span aria-hidden="true">›</span>
  </button>;
  const placement = section === "home" ? "home" : section === "stats" ? "stats" : section === "competitions" ? "competitions" : "games";
  const pending = t("Disponible lors d’une prochaine phase. Le moteur de jeu n’est pas encore actif.", "Available in a later phase. The scoring engine is not active yet.", "Disponible en una fase posterior. El motor de puntuación aún no está activo.");
  const showModes = section === "arcade" || section === "quick";
  const modeNames = section === "quick" ? cfg.modes.slice(0, 1) : cfg.modes;
  if (sport === "bowling" && section === "quick") return <BowlingQuick store={store} french={french} onBack={() => nav("games")} />;
  return <main className="mss-precision-page" style={{ "--precision-accent": cfg.accent, color: theme.text } as React.CSSProperties} aria-label={title}>
    <header className="mss-precision-header">
      <picture><source media="(orientation: portrait)" srcSet={compact}/><img src={wide} alt={title + " SCORING"}/></picture>
      {section !== "home" && <div className="mss-precision-back"><BackDot onClick={() => nav(section === "games" || section === "stats" || section === "competitions" || section === "training" ? "home" : "games")} title={t("Retour","Back","Atrás")} /></div>}
      <div className="mss-precision-info"><InfoDot disableAwenaTakeover title={labels[section]} content={<p>{pending}</p>} /></div>
      <h2>{labels[section]}</h2>
    </header>
    <div className="mss-precision-columns">
      <section className="mss-precision-primary">
        {section === "home" && <>
          <SportHomeWelcomeHeader sport={sport} title={title} welcome={t("Bienvenue","Welcome","Bienvenido")} accent={cfg.accent} borderSoft={theme.borderSoft}/>
          <ActiveProfileCard profile={activeProfile} hideStarRing hideStatus suppressDefaultStatsSlides stats={{}}
            globalTitle={labels.stats} globalKpis={[{label:t("Parties","Games","Partidas"),value:"—"},{label:t("Records","Records","Récords"),value:"—"}]}/>
          <button type="button" className="mss-precision-tile" onClick={() => go("profiles")}>{t("PROFILS","PROFILES","PERFILES")} ›</button>
        </>}
        {section !== "home" && <div className="mss-precision-panel" role="status">{pending}</div>}
        {showModes && <div className="mss-precision-grid">{modeNames.map(mode => <button type="button" disabled className="mss-precision-tile mss-precision-disabled" key={mode}><strong>{mode}</strong><small>{t("À venir","Coming soon","Próximamente")}</small></button>)}</div>}
        <PageAdBanner placement={placement} slotKey={`page-${sport}-${section}`}/>
      </section>
      <section className="mss-precision-secondary">
        {mainItems.length > 0 && <div className="mss-precision-grid">{mainItems.map(renderItem)}</div>}
        {section === "stats" && <div className="mss-precision-grid">{[t("HISTORIQUE","HISTORY","HISTORIAL"),t("RECORDS","RECORDS","RÉCORDS"),t("CLASSEMENTS","LEADERBOARDS","CLASIFICACIONES")].map(label => <button type="button" disabled key={label} className="mss-precision-tile mss-precision-disabled">{label}</button>)}</div>}
        {section === "competitions" && <div className="mss-precision-grid">{[t("TOURNOIS","TOURNAMENTS","TORNEOS"),t("CHAMPIONNATS","LEAGUES","LIGAS")].map(label => <button type="button" disabled key={label} className="mss-precision-tile mss-precision-disabled">{label}</button>)}</div>}
        {section !== "home" && section !== "games" && <button type="button" className="mss-precision-tile" onClick={() => nav("games")}>{labels.games} ›</button>}
      </section>
    </div>
  </main>;
}
