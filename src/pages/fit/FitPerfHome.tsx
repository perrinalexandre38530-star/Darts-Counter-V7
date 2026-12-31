import {HomeCompactVariant} from "../../components/home/CompactHomeCard";
import {HomeInfoAction as CompactProfileAction} from "../../components/home/HomeInfoAction";
import SportHomeWelcomeHeader from "../../components/home/SportHomeWelcomeHeader";
import PremiumHome from "../../components/home/PremiumHome";
import React from "react";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import ProfileAvatar from "../../components/ProfileAvatar";
import ArcadeTicker, { type ArcadeTickerItem } from "../../components/home/ArcadeTicker";
import { InlineAdBanner } from "../../monetization/AdSlot";
import {
  buildFitProfileSummary,
  buildFitRecords,
  completedSets,
  exerciseById,
  fitSessionsForProfile,
  formatDuration,
  formatKg,
  formatVolume,
  loadFitSessions,
  sessionDurationMs,
  sessionVolume,
  sessionsSince,
  weekStart,
  type FitSession,
} from "../../fit/fitStore";
import { FitIcon, FitMiniBars, FitProgress, FitRing, fitUiCss, type FitIconName } from "./FitPerfUi";
import fitPerfLogo from "../../assets/games/logo-fit-performance.webp";
import { collectMultisportAgendaEvents, multisportSportMeta, type MultisportAgendaEvent } from "../../planning/multisportAgenda";
import { FIT_PRACTICES, getFitProgramCatalog } from "../../fit/fitProgramCatalog";
import { loadFitUserPreferences, recommendFitPrograms, type FitUserPreferences } from "../../fit/fitUserPreferences";

type Props = { store?: any; go: (route: any, params?: any) => void };
type HomeTab = "today" | "progress" | "records" | "goals" | "profile";

function activeProfile(store: any) {
  const profiles = Array.isArray(store?.profiles) ? store.profiles : [];
  const activeId = String(store?.activeProfileId || "");
  return profiles.find((item: any) => String(item?.id || "") === activeId) || profiles[0] || null;
}

function profileDisplayName(profile: any, fallback: string) {
  return String(
    profile?.privateInfo?.nickname ||
      profile?.name ||
      profile?.surname ||
      profile?.displayName ||
      fallback,
  ).trim() || fallback;
}

function weeklyVolumes(sessions: FitSession[]) {
  const now = Date.now();
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - offset));
    const start = date.getTime();
    const end = start + 86400000;
    return sessions
      .filter((session) => {
        const ts = session.endedAt || session.startedAt;
        return ts >= start && ts < end;
      })
      .reduce((sum, session) => sum + sessionVolume(session), 0);
  });
}

function muscleSummary(sessions: FitSession[]) {
  const counts = new Map<string, number>();
  for (const session of sessions.slice(0, 20)) {
    for (const row of session.exercises) {
      counts.set(row.exerciseId, (counts.get(row.exerciseId) || 0) + row.sets.filter((set) => set.completed).length);
    }
  }

  const groups = [
    { label: "PUSH", ids: ["bench", "incline-db", "cable-fly", "ohp", "lateral-raise", "triceps-push"], accent: "#f6c256" },
    { label: "PULL", ids: ["pullup", "row", "lat-pulldown", "curl", "rdl"], accent: "#72def4" },
    { label: "LEGS", ids: ["squat", "leg-press", "rdl", "hip-thrust", "calf", "goblet"], accent: "#74ef9b" },
  ];
  const raw = groups.map((group) => ({ ...group, value: group.ids.reduce((sum, id) => sum + (counts.get(id) || 0), 0) }));
  const max = Math.max(1, ...raw.map((item) => item.value));
  return raw.map((item) => ({ ...item, pct: Math.round((item.value / max) * 100) }));
}

function Kpi({ label, value, accent }: { label: string; value: React.ReactNode; accent: string }) {
  return (
    <div className="fit-home-kpi">
      <div className="fit-home-kpi-label">{label}</div>
      <div className="fit-home-kpi-line" style={{ background: `linear-gradient(90deg,transparent,${accent},transparent)` }} />
      <div className="fit-home-kpi-value" style={{ color: accent, textShadow: `0 0 12px ${accent}66` }}>{value}</div>
    </div>
  );
}

function MiniStat({ label, value, accent }: { label: string; value: React.ReactNode; accent: string }) {
  return (
    <div className="fit-home-mini-stat">
      <span>{label}</span>
      <strong style={{ color: accent }}>{value}</strong>
    </div>
  );
}

export default function FitPerfHome({ store, go }: Props) {
  const { theme } = useTheme();
  const langApi = useLang() as any;
  const lang = String(langApi?.lang || "fr").toLowerCase();
  const t = (fr: string, en: string, es: string) => pickLegacyLocalizedText(lang, fr, en, es);
  const accent = (theme as any)?.primary || (theme as any)?.accent || "#f6c256";
  const textSoft = (theme as any)?.textSoft || "#9ea4af";
  const profile = activeProfile(store);
  const [sessions, setSessions] = React.useState<FitSession[]>(() => loadFitSessions());
  const [agendaEvents, setAgendaEvents] = React.useState<MultisportAgendaEvent[]>(() => collectMultisportAgendaEvents());
  const [fitPreferences, setFitPreferences] = React.useState<FitUserPreferences | null>(() => loadFitUserPreferences());
  const [tab, setTab] = React.useState<HomeTab>("today");
  const [tickerIndex, setTickerIndex] = React.useState(0);

  React.useEffect(() => {
    const refresh = () => setSessions(loadFitSessions());
    window.addEventListener("focus", refresh);
    window.addEventListener("dc:fit-session-saved", refresh as EventListener);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("dc:fit-session-saved", refresh as EventListener);
    };
  }, []);

  React.useEffect(() => {
    const refreshAgenda = () => setAgendaEvents(collectMultisportAgendaEvents());
    window.addEventListener("dc:multisport-agenda-changed", refreshAgenda as EventListener);
    window.addEventListener("focus", refreshAgenda);
    return () => {
      window.removeEventListener("dc:multisport-agenda-changed", refreshAgenda as EventListener);
      window.removeEventListener("focus", refreshAgenda);
    };
  }, []);

  React.useEffect(() => {
    const refreshPreferences = () => setFitPreferences(loadFitUserPreferences());
    window.addEventListener("dc:fit-preferences-changed", refreshPreferences as EventListener);
    return () => window.removeEventListener("dc:fit-preferences-changed", refreshPreferences as EventListener);
  }, []);

  const scoped = fitSessionsForProfile(sessions, profile?.id);
  const summary = buildFitProfileSummary(sessions, profile?.id);
  const week = sessionsSince(scoped, weekStart());
  const records = buildFitRecords(scoped);
  const recent = scoped[0];
  const bars = weeklyVolumes(scoped);
  const muscles = muscleSummary(scoped);
  const weeklyGoal = 3;
  const goalPct = Math.min(100, (summary.weekSessions / weeklyGoal) * 100);
  const weekSets = week.reduce((sum, session) => sum + completedSets(session), 0);
  const profileName = profileDisplayName(profile, t("Joueur", "Player", "Jugador"));
  const nowTs = Date.now();
  const nextSportEvent = agendaEvents.find((event) => event.startAt >= nowTs - 60 * 60 * 1000 && event.status !== "declined") || null;
  const weekAgendaStart = weekStart(nowTs);
  const agendaWeekDays = Array.from({ length: 7 }, (_, index) => {
    const startAt = weekAgendaStart + index * 86400000;
    const endAt = startAt + 86400000;
    const event = agendaEvents.find((item) => item.startAt >= startAt && item.startAt < endAt && item.status !== "declined") || null;
    return { startAt, event };
  });
  const homeRecommendation = React.useMemo(() => fitPreferences ? recommendFitPrograms(getFitProgramCatalog(), fitPreferences, 1)[0] || null : null, [fitPreferences]);
  const homeRecommendationPractice = homeRecommendation ? FIT_PRACTICES.find((item) => item.id === homeRecommendation.program.practice) || null : null;

  const openSportEvent = (event: MultisportAgendaEvent) => {
    if (!event.route) { go("agenda", { agendaView: "week" }); return; }
    if (["fit", "running", "darts", "foot", "babyfoot", "pingpong", "petanque", "molkky", "dicegame", "esports"].includes(event.sport)) {
      try { localStorage.setItem("dc-start-game", event.sport); } catch {}
      try { window.dispatchEvent(new CustomEvent("dc:sport-change", { detail: { sport: event.sport, game: event.sport, source: "fit_home_agenda" } })); } catch {}
    }
    window.requestAnimationFrame(() => go(event.route as any, event.routeParams));
  };

  const tickerItems = React.useMemo<ArcadeTickerItem[]>(() => {
    const lastSessionLabel = recent
      ? new Date(recent.endedAt || recent.startedAt).toLocaleDateString()
      : t("Aucune séance", "No workout", "Sin sesión");

    return [
      {
        id: "fit-score",
        metrics: summary.sessions ? [{label:"FIT SCORE",value:`${summary.score}/99`},{label:t("Séances","Workouts","Sesiones"),value:summary.sessions},{label:"Records",value:summary.records}] : [],
        metricNote: summary.sessions ? `${t("Volume","Volume","Volumen")} : ${formatVolume(summary.volumeKg)}` : undefined,
        title: "FIT SCORE",
        text: summary.sessions
          ? t(
              `Ton score de performance est de ${summary.score}/99.`,
              `Your performance score is ${summary.score}/99.`,
              `Tu puntuación de rendimiento es ${summary.score}/99.`,
            )
          : t(
              "Démarre ta première séance pour lancer ton FIT SCORE.",
              "Start your first workout to activate your FIT SCORE.",
              "Inicia tu primera sesión para activar tu FIT SCORE.",
            ),
        detail: t(
          `${summary.sessions} séances · ${summary.records} records · ${formatVolume(summary.volumeKg)}`,
          `${summary.sessions} workouts · ${summary.records} records · ${formatVolume(summary.volumeKg)}`,
          `${summary.sessions} sesiones · ${summary.records} récords · ${formatVolume(summary.volumeKg)}`,
        ),
        accentColor: accent,
      },
      {
        id: "fit-week",
        metrics: [{label:t("Séances","Workouts","Sesiones"),value:`${summary.weekSessions}/${weeklyGoal}`},{label:t("Volume","Volume","Volumen"),value:formatVolume(summary.weekVolumeKg)},{label:t("Séries","Sets","Series"),value:weekSets}],
        title: t("CETTE SEMAINE", "THIS WEEK", "ESTA SEMANA"),
        text: t(
          `${summary.weekSessions}/${weeklyGoal} séances réalisées · ${formatVolume(summary.weekVolumeKg)} de volume.`,
          `${summary.weekSessions}/${weeklyGoal} workouts completed · ${formatVolume(summary.weekVolumeKg)} volume.`,
          `${summary.weekSessions}/${weeklyGoal} sesiones completadas · ${formatVolume(summary.weekVolumeKg)} de volumen.`,
        ),
        detail: t(
          `${weekSets} séries terminées cette semaine.`,
          `${weekSets} completed sets this week.`,
          `${weekSets} series completadas esta semana.`,
        ),
        accentColor: "#72def4",
      },
      {
        id: "fit-records",
        metrics: records.length ? [{label:"Records",value:records.length},{label:"1RM",value:formatKg(summary.bestOneRm)}] : [],
        title: t("RECORDS", "RECORDS", "RÉCORDS"),
        text: records.length
          ? t(
              `${records.length} records suivis automatiquement dans FIT PERF.`,
              `${records.length} records tracked automatically in FIT PERF.`,
              `${records.length} récords seguidos automáticamente en FIT PERF.`,
            )
          : t(
              "Tes premiers records apparaîtront ici dès tes prochaines séries.",
              "Your first records will appear here after your next sets.",
              "Tus primeros récords aparecerán aquí tras tus próximas series.",
            ),
        detail: t(
          `Meilleur 1RM estimé : ${formatKg(summary.bestOneRm)}`,
          `Best estimated 1RM: ${formatKg(summary.bestOneRm)}`,
          `Mejor 1RM estimado: ${formatKg(summary.bestOneRm)}`,
        ),
        accentColor: "#b59cff",
      },
      {
        id: "fit-activity",
        title: t("ACTIVITÉ", "ACTIVITY", "ACTIVIDAD"),
        text: t(
          `Dernière séance : ${lastSessionLabel}.`,
          `Last workout: ${lastSessionLabel}.`,
          `Última sesión: ${lastSessionLabel}.`,
        ),
        detail: t(
          `${summary.sets} séries · ${formatDuration(summary.totalDurationMs)} d'entraînement cumulé`,
          `${summary.sets} sets · ${formatDuration(summary.totalDurationMs)} total training`,
          `${summary.sets} series · ${formatDuration(summary.totalDurationMs)} de entrenamiento total`,
        ),
        accentColor: "#74ef9b",
      },
      {
        id: "fit-goal",
        title: t("OBJECTIF HEBDO", "WEEKLY GOAL", "OBJETIVO SEMANAL"),
        text: goalPct >= 100
          ? t(
              "Objectif hebdomadaire atteint. Maintiens le rythme.",
              "Weekly goal completed. Keep the rhythm.",
              "Objetivo semanal completado. Mantén el ritmo.",
            )
          : t(
              `Encore ${Math.max(0, weeklyGoal - summary.weekSessions)} séance(s) pour atteindre l'objectif.`,
              `${Math.max(0, weeklyGoal - summary.weekSessions)} workout(s) left to reach the goal.`,
              `Faltan ${Math.max(0, weeklyGoal - summary.weekSessions)} sesión(es) para alcanzar el objetivo.`,
            ),
        detail: `${Math.round(goalPct)}%`,
        accentColor: "#f6c256",
      },
    ];
  }, [
    accent,
    goalPct,
    recent,
    records.length,
    summary.bestOneRm,
    summary.records,
    summary.score,
    summary.sessions,
    summary.sets,
    summary.totalDurationMs,
    summary.volumeKg,
    summary.weekSessions,
    summary.weekVolumeKg,
    t,
    weekSets,
  ]);

  React.useEffect(() => {
    if (!tickerItems.length) {
      setTickerIndex(0);
      return;
    }
    setTickerIndex((current) => Math.min(current, tickerItems.length - 1));
  }, [tickerItems.length]);

  const tabs: Array<{ id: HomeTab; label: string; icon: FitIconName }> = [
    { id: "today", label: t("AUJOURD'HUI", "TODAY", "HOY"), icon: "today" },
    { id: "progress", label: t("PROGRESSION", "PROGRESS", "PROGRESO"), icon: "progress" },
    { id: "records", label: t("RECORDS", "RECORDS", "RÉCORDS"), icon: "records" },
    { id: "goals", label: t("OBJECTIFS", "GOALS", "OBJETIVOS"), icon: "goals" },
    { id: "profile", label: t("PROFIL", "PROFILE", "PERFIL"), icon: "profile" },
  ];

  const panelTitle =
    tab === "today" ? t("AUJOURD'HUI", "TODAY", "HOY") :
    tab === "progress" ? t("PROGRESSION", "PROGRESS", "PROGRESO") :
    tab === "records" ? t("RECORDS", "RECORDS", "RÉCORDS") :
    tab === "goals" ? t("OBJECTIFS", "GOALS", "OBJETIVOS") :
    t("PROFIL JOUEUR", "PLAYER PROFILE", "PERFIL DEL JUGADOR");

  return (<>
      <style>{fitUiCss}</style>
      <style>{`
        .fit-home-shell{height:100%;width:100%;max-width:520px;margin:0 auto;padding:12px 12px 8px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;overflow:hidden}
        .fit-home-header{position:relative;overflow:hidden;isolation:isolate;flex:0 0 auto;border-radius:25px;padding:12px 16px;background:linear-gradient(135deg,rgba(8,10,20,.99),rgba(14,18,34,.985));border:1px solid rgba(255,255,255,.10);box-shadow:0 20px 40px rgba(0,0,0,.7);display:flex;flex-direction:column;align-items:center}.fit-home-header>*:not(.fit-home-logo-watermark){position:relative;z-index:2}.fit-home-logo-watermark{position:absolute;z-index:0;left:-52px;top:50%;width:190px;height:190px;transform:translateY(-50%) scale(1.25);object-fit:contain;opacity:.14;filter:grayscale(1) saturate(0) brightness(.78) contrast(1.18);pointer-events:none}
        .fit-home-panel{flex:0 0 clamp(246px,34vh,302px);min-height:0;border-radius:22px;padding:10px 11px;background:radial-gradient(circle at top,rgba(255,255,255,.045),rgba(0,0,0,.95));border:1px solid rgba(255,255,255,.10);box-shadow:0 0 24px rgba(0,0,0,.8),0 0 30px ${accent}22;display:flex;flex-direction:column;overflow:hidden}
        .fit-home-panel-title{font-size:13px;font-weight:950;letter-spacing:1.15px;text-transform:uppercase;text-align:center;color:${accent};text-shadow:0 0 12px ${accent}55;flex:0 0 auto}
        .fit-home-snapshot{flex:0 0 auto;margin-top:7px;min-height:47px;border-radius:15px;border:1px solid rgba(255,255,255,.07);background:linear-gradient(135deg,${accent}0d,rgba(255,255,255,.025));display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:9px;align-items:center;padding:6px 8px;min-width:0}
        .fit-home-snapshot-name{font-size:11px;font-weight:1000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fit-home-snapshot-sub{margin-top:2px;color:${textSoft};font-size:7.3px;font-weight:850;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fit-home-snapshot-score{min-width:58px;text-align:right}.fit-home-snapshot-score strong{display:block;color:${accent};font-size:15px;line-height:1;font-weight:1000}.fit-home-snapshot-score span{display:block;margin-top:3px;color:${textSoft};font-size:6.2px;font-weight:1000;letter-spacing:.6px}
        .fit-home-panel-body{flex:1 1 auto;min-height:0;margin-top:7px;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
        .fit-home-kpi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        .fit-home-kpi{border-radius:14px;padding:7px 8px 9px;background:radial-gradient(circle at 0 0,rgba(255,255,255,.06),rgba(5,7,16,.96));border:1px solid rgba(255,255,255,.13);box-shadow:0 10px 22px rgba(0,0,0,.55);text-align:center;min-width:0}
        .fit-home-kpi-label{font-size:9px;letter-spacing:.45px;opacity:.76;text-transform:lowercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-kpi-line{height:2px;width:32px;border-radius:999;margin:4px auto}
        .fit-home-kpi-value{font-size:19px;font-weight:1000;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-mini-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:9px}
        .fit-home-mini-stat{min-width:0;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.025);padding:8px;text-align:center;display:flex;flex-direction:column;gap:3px}
        .fit-home-mini-stat span{font-size:7.5px;font-weight:900;letter-spacing:.55px;text-transform:uppercase;opacity:.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-mini-stat strong{font-size:13px;line-height:1;font-weight:1000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-cta{margin-top:9px;min-height:38px;border-radius:12px;border:1px solid ${accent}66;background:linear-gradient(135deg,${accent}1e,rgba(255,255,255,.055));color:${accent};font-weight:1000;letter-spacing:.65px;text-transform:uppercase;cursor:pointer;box-shadow:0 0 18px ${accent}12}
        .fit-home-tabs{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:5px;border-radius:18px;border:1px solid rgba(255,255,255,.07);background:rgba(3,5,10,.76);box-shadow:0 12px 30px rgba(0,0,0,.42);overflow:hidden}
        .fit-home-tab{flex:0 0 42px;width:42px;min-width:42px;height:45px;border-radius:13px;border:1px solid transparent;background:transparent;color:rgba(255,255,255,.58);display:flex;align-items:center;justify-content:center;gap:0;padding:0;cursor:pointer;transition:flex-basis .18s ease,width .18s ease,color .18s ease,background .18s ease,border-color .18s ease}
        .fit-home-tab span{min-width:0;font-size:7px;font-weight:1000;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-tab.is-active{flex:1 1 118px;width:auto;min-width:90px;gap:7px;padding:0 10px;border-color:${accent}68;background:linear-gradient(135deg,${accent}1c,rgba(255,255,255,.055));color:${accent};box-shadow:0 0 16px ${accent}16,inset 0 0 0 1px ${accent}0d}
        .fit-home-profile-grid{display:grid;grid-template-columns:112px minmax(0,1fr);gap:10px;height:100%;min-height:0}
        .fit-home-profile-card{border-radius:20px;padding:10px;background:radial-gradient(circle at 0 0,${accent}22,rgba(5,7,16,.96));border:1px solid ${accent}77;box-shadow:0 0 26px ${accent}38;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:0}
        .fit-home-profile-name{margin-top:7px;max-width:100%;font-size:19px;font-weight:1000;color:${accent};text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 12px ${accent}66}
        .fit-home-record-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:9px;align-items:center;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.025);padding:8px 9px;margin-top:6px;min-width:0}
        .fit-home-record-rank{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:${accent}14;border:1px solid ${accent}34;color:${accent};font-size:10px;font-weight:1000}
        .fit-home-record-name{min-width:0;font-size:10.5px;font-weight:950;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .fit-home-record-value{font-size:10px;font-weight:1000;color:${accent};white-space:nowrap}
        .fit-home-ticker-wrap{flex:0 0 auto;min-height:0}
        .fit-home-ticker-wrap>div:first-child{margin-top:0!important}
        .fit-home-layout{display:flex;flex-direction:column;gap:8px;min-height:0}.fit-home-primary,.fit-home-secondary{display:flex;flex-direction:column;gap:8px;min-width:0}
        html[data-msc-orientation="landscape"] .fit-home-shell{max-width:none;padding:12px 12px 8px}
        html[data-msc-orientation="landscape"] .fit-home-layout{display:grid;grid-template-columns:minmax(320px,.94fr) minmax(360px,1.06fr);gap:14px;align-items:start}
        html[data-msc-orientation="landscape"] .fit-home-primary{position:sticky;top:0;align-self:start}
        html[data-msc-orientation="landscape"] .fit-home-secondary{min-height:0}
        html[data-msc-orientation="landscape"] .fit-home-secondary .fit-home-ticker-wrap{margin-top:0}
        @media(max-height:720px){
          .fit-home-shell{padding-top:7px;gap:5px}.fit-home-header{padding:8px 12px;border-radius:21px}.fit-home-panel{flex-basis:205px;padding:7px 8px}.fit-home-snapshot{margin-top:5px;min-height:39px;grid-template-columns:34px minmax(0,1fr) auto;padding:4px 6px}.fit-home-snapshot-name{font-size:9px}.fit-home-snapshot-score strong{font-size:13px}.fit-home-panel-body{margin-top:5px}.fit-home-tabs{gap:3px;padding:3px}.fit-home-tab{height:39px;flex-basis:36px;width:36px;min-width:36px}.fit-home-tab.is-active{min-width:82px;padding:0 7px}.fit-home-tab span{font-size:6px}.fit-home-kpi{padding:4px 5px 6px}.fit-home-kpi-value{font-size:15px}.fit-home-mini-row{margin-top:5px}.fit-home-mini-stat{padding:5px}.fit-home-cta{margin-top:5px;min-height:30px}
        }
      `}</style>

      
      <PremiumHome sport="fit" go={go} compactExtra={<div key="p10-fit-plan" className="mss-p10-info-card">
          <strong>{t("Mon programme","My plan","Mi programa")}</strong>
          {nextSportEvent&&<button type="button" className="mss-premium-fallback" onClick={()=>openSportEvent(nextSportEvent)}>{nextSportEvent.title} ›</button>}
          <CompactProfileAction id="fit-goal"/>
          <CompactProfileAction id="fit-activity"/>
        </div>}
        header={<SportHomeWelcomeHeader sport="fit" title="FIT PERF" welcome={t("Bienvenue","Welcome","Bienvenido")} accent={accent}/>}
        topAd={<InlineAdBanner placement="home" slotKey="fit-home-top" offset={0} compact/>}
        bottomAd={<InlineAdBanner placement="home_secondary" slotKey="fit-home-player" offset={2} compact/>}>
        <div className="mss-fit-home-panel"><HomeCompactVariant compact={<div className="mss-p10-profile-card">
          <div className="mss-p10-player">{profile?<ProfileAvatar size={34} profile={profile as any} ringColor={accent} showStars={false}/>:<FitIcon name="profile" size={24}/>}<strong>{profileName}</strong></div>
          <div className="mss-p10-kpis">
            <div className="mss-p10-kpi"><strong>{summary.score}/99</strong><span>FIT SCORE</span></div>
            <div className="mss-p10-kpi"><strong>{summary.weekSessions}/{weeklyGoal}</strong><span>{t("Séances / semaine","Workouts / week","Sesiones / semana")}</span></div>
            <div className="mss-p10-kpi"><strong>{formatVolume(summary.weekVolumeKg)}</strong><span>{t("Volume / semaine","Volume / week","Volumen / semana")}</span></div>
          </div><CompactProfileAction id="global" profileId={profile?.id}/>
        </div>}><section className="fit-home-panel" aria-live="polite">
              <div className="fit-home-panel-title">FIT PERF · {panelTitle}</div>
              <div className="fit-home-snapshot">
                <div style={{ width: 40, height: 40, display: "grid", placeItems: "center" }}>
                  {profile ? <ProfileAvatar size={38} profile={profile as any} ringColor={accent} showStars={false} /> : <FitIcon name="profile" size={24} />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="fit-home-snapshot-name">{profileName}</div>
                  <div className="fit-home-snapshot-sub">{summary.weekSessions}/{weeklyGoal} {t("séances cette semaine", "workouts this week", "sesiones esta semana")} · {formatVolume(summary.weekVolumeKg)}</div>
                </div>
                <div className="fit-home-snapshot-score"><strong>{summary.score}/99</strong><span>FIT SCORE</span></div>
              </div>
              <div className="fit-home-panel-body">
            {tab === "today" && (
              <div style={{ display: "flex", flexDirection: "column", minHeight: 0, height: "100%" }}>
                {nextSportEvent ? (() => {
                  const sportMeta = multisportSportMeta(nextSportEvent.sport);
                  const eventAccent = nextSportEvent.accent || sportMeta.accent;
                  const sameDay = new Date(nextSportEvent.startAt).toDateString() === new Date().toDateString();
                  return (
                    <div style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
                      <div style={{ width: 62, height: 62, borderRadius: 18, display: "grid", placeItems: "center", background: `${eventAccent}12`, border: `1px solid ${eventAccent}55`, boxShadow: `0 0 20px ${eventAccent}20`, fontSize: 27 }}>{sportMeta.icon}</div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: eventAccent, fontSize: 7.4, fontWeight: 1000, letterSpacing: .9 }}>{sameDay ? t("À FAIRE AUJOURD'HUI", "TODAY'S ACTIVITY", "ACTIVIDAD DE HOY") : t("PROCHAINE ACTIVITÉ", "NEXT ACTIVITY", "PRÓXIMA ACTIVIDAD")} · {sportMeta.label}</div>
                        <div style={{ marginTop: 3, color: "#fff", fontSize: 15, fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nextSportEvent.title}</div>
                        <div style={{ marginTop: 3, color: textSoft, fontSize: 8.4 }}>{new Date(nextSportEvent.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{nextSportEvent.durationMin ? ` · ${nextSportEvent.durationMin} min` : ""}</div>
                        <button className="fit-home-cta" style={{ marginTop: 7, width: "100%" }} type="button" onClick={() => openSportEvent(nextSportEvent)}>{nextSportEvent.route ? t("COMMENCER / OUVRIR", "START / OPEN", "EMPEZAR / ABRIR") : t("VOIR L'ACTIVITÉ", "VIEW ACTIVITY", "VER ACTIVIDAD")}</button>
                      </div>
                    </div>
                  );
                })() : homeRecommendation ? (
                  <div style={{ display: "grid", gridTemplateColumns: "58px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
                    <div style={{ width: 56, height: 56, borderRadius: 18, display: "grid", placeItems: "center", background: `${homeRecommendation.program.accent}12`, border: `1px solid ${homeRecommendation.program.accent}55`, boxShadow: `0 0 18px ${homeRecommendation.program.accent}18`, fontSize: 24 }}>{homeRecommendationPractice?.icon || homeRecommendation.program.icon}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: homeRecommendation.program.accent, fontSize: 7.2, fontWeight: 1000, letterSpacing: .8 }}>{t("POUR TOI", "FOR YOU", "PARA TI")} · {homeRecommendation.score}%</div>
                      <div style={{ marginTop: 3, color: "#fff", fontSize: 14, fontWeight: 1000, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{homeRecommendation.program.title}</div>
                      <div style={{ marginTop: 3, color: textSoft, fontSize: 8 }}>{homeRecommendation.program.sessionsPerWeek}× / {t("semaine", "week", "semana")} · {homeRecommendation.program.typicalDurationMin} min</div>
                      <button className="fit-home-cta" style={{ marginTop: 7, width: "100%", borderColor: `${homeRecommendation.program.accent}66`, color: homeRecommendation.program.accent, background: `${homeRecommendation.program.accent}0d` }} type="button" onClick={() => go("fit_plan")}>{t("VOIR LE PROGRAMME", "VIEW PROGRAM", "VER PROGRAMA")}</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
                    <div style={{ width: 54, height: 54, borderRadius: 17, display: "grid", placeItems: "center", background: `${accent}10`, border: `1px solid ${accent}35`, color: accent }}><FitIcon name="goals" size={25} /></div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 1000 }}>{t("Trouvons ton programme", "Let's find your program", "Busquemos tu programa")}</div>
                      <div style={{ marginTop: 3, color: textSoft, fontSize: 8 }}>{t("Objectif, niveau, matériel et temps : 30 secondes suffisent.", "Goal, level, equipment and time: 30 seconds is enough.", "Objetivo, nivel, material y tiempo: bastan 30 segundos.")}</div>
                      <button className="fit-home-cta" style={{ marginTop: 7, width: "100%" }} type="button" onClick={() => go("fit_plan")}>{t("PERSONNALISER FIT PERF", "PERSONALIZE FIT PERF", "PERSONALIZAR FIT PERF")}</button>
                    </div>
                  </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4, marginTop: 10 }}>
                  {agendaWeekDays.map(({ startAt, event }, index) => {
                    const date = new Date(startAt);
                    const isToday = date.toDateString() === new Date().toDateString();
                    const meta = event ? multisportSportMeta(event.sport) : null;
                    const hot = event?.accent || meta?.accent || "rgba(255,255,255,.18)";
                    return <button key={startAt} type="button" onClick={() => event ? openSportEvent(event) : go("agenda", { agendaView: "week" })} style={{ minWidth: 0, height: 43, borderRadius: 10, border: `1px solid ${isToday ? accent + "66" : event ? hot + "40" : "rgba(255,255,255,.06)"}`, background: isToday ? `${accent}11` : event ? `${hot}0d` : "rgba(255,255,255,.02)", color: isToday ? accent : event ? "#fff" : "rgba(255,255,255,.38)", display: "grid", placeItems: "center", alignContent: "center", gap: 2, padding: 0 }}>
                      <span style={{ fontSize: 6.8, fontWeight: 1000 }}>{["L","M","M","J","V","S","D"][index]}</span>
                      <span style={{ fontSize: event ? 13 : 8, lineHeight: 1 }}>{event ? meta?.icon : "·"}</span>
                    </button>;
                  })}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 8 }}>
                  <button type="button" onClick={() => go("games", { fitTemplateId: "free" })} style={{ minHeight: 35, borderRadius: 11, border: `1px solid ${accent}38`, background: `${accent}08`, color: accent, fontSize: 7.2, fontWeight: 1000 }}>{t("SÉANCE LIBRE", "FREE WORKOUT", "SESIÓN LIBRE")}</button>
                  <button type="button" onClick={() => go("fit_plan")} style={{ minHeight: 35, borderRadius: 11, border: "1px solid rgba(114,222,244,.28)", background: "rgba(114,222,244,.06)", color: "#72def4", fontSize: 7.2, fontWeight: 1000 }}>{t("PROGRAMMES", "PROGRAMS", "PROGRAMAS")}</button>
                  <button type="button" onClick={() => go("agenda", { agendaView: "week" })} style={{ minHeight: 35, borderRadius: 11, border: "1px solid rgba(181,156,255,.28)", background: "rgba(181,156,255,.06)", color: "#b59cff", fontSize: 7.2, fontWeight: 1000 }}>{t("AGENDA", "AGENDA", "AGENDA")}</button>
                </div>
              </div>
            )}

            {tab === "progress" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,.7fr)", gap: 10, alignItems: "stretch" }}>
                  <div style={{ borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.025)", padding: 11 }}>
                    <div style={{ fontSize: 8.5, color: textSoft, fontWeight: 900, letterSpacing: .7 }}>{t("VOLUME · 7 JOURS", "VOLUME · 7 DAYS", "VOLUMEN · 7 DÍAS")}</div>
                    <div style={{ marginTop: 7 }}><FitMiniBars values={bars} accent="#72def4" height={86} /></div>
                  </div>
                  <div style={{ display: "grid", gap: 7 }}>
                    <MiniStat label={t("semaine", "week", "semana")} value={formatVolume(summary.weekVolumeKg)} accent="#72def4" />
                    <MiniStat label={t("séances", "sessions", "sesiones")} value={summary.weekSessions} accent={accent} />
                    <MiniStat label={t("séries", "sets", "series")} value={weekSets} accent="#74ef9b" />
                  </div>
                </div>
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  {muscles.map((item) => (
                    <div key={item.label}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, fontWeight: 950 }}><span style={{ color: item.accent }}>{item.label}</span><span>{item.value}</span></div>
                      <div style={{ marginTop: 4 }}><FitProgress value={item.pct} accent={item.accent} height={6} /></div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === "records" && (
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", minHeight: 0 }}>
                {records.length ? records.slice(0, 4).map((record, index) => (
                  <div key={record.exerciseId} className="fit-home-record-row">
                    <div className="fit-home-record-rank">#{index + 1}</div>
                    <div style={{ minWidth: 0 }}>
                      <div className="fit-home-record-name">{record.exerciseName}</div>
                      <div style={{ marginTop: 2, color: textSoft, fontSize: 8.3 }}>{formatKg(record.weightKg)} × {record.reps}</div>
                    </div>
                    <div className="fit-home-record-value">1RM {formatKg(record.oneRm)}</div>
                  </div>
                )) : (
                  <div style={{ textAlign: "center", color: textSoft }}>
                    <FitIcon name="records" size={42} />
                    <div style={{ marginTop: 9, color: "#fff", fontSize: 17, fontWeight: 1000 }}>{t("Aucun record", "No records yet", "Sin récords")}</div>
                    <div style={{ marginTop: 5, fontSize: 10 }}>{t("Tes PR apparaîtront ici automatiquement.", "Your PRs will appear here automatically.", "Tus récords aparecerán aquí automáticamente.")}</div>
                  </div>
                )}
              </div>
            )}

            {tab === "goals" && (
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 108px", gap: 16, alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 1000 }}>{summary.weekSessions}/{weeklyGoal} {t("séances", "sessions", "sesiones")}</div>
                  <div style={{ marginTop: 5, color: textSoft, fontSize: 10 }}>{goalPct >= 100 ? t("Objectif hebdomadaire atteint 🔥", "Weekly goal completed 🔥", "Objetivo semanal cumplido 🔥") : t("Objectif principal : régularité.", "Main goal: consistency.", "Objetivo principal: constancia.")}</div>
                  <div style={{ marginTop: 12 }}><FitProgress value={goalPct} accent={accent} height={8} /></div>
                  <div className="fit-home-mini-row">
                    <MiniStat label={t("reste", "remaining", "restan")} value={Math.max(0, weeklyGoal - summary.weekSessions)} accent={accent} />
                    <MiniStat label={t("volume semaine", "week volume", "vol. semana")} value={formatVolume(summary.weekVolumeKg)} accent="#72def4" />
                    <MiniStat label={t("score", "score", "puntuación")} value={summary.score} accent="#b59cff" />
                  </div>
                </div>
                <FitRing value={goalPct} label={t("OBJECTIF", "GOAL", "OBJETIVO")} accent={accent} size={100} />
              </div>
            )}

            {tab === "profile" && (
              profile ? (
                <div className="fit-home-profile-grid">
                  <div className="fit-home-profile-card">
                    <ProfileAvatar size={86} profile={profile as any} ringColor={accent} showStars={false} />
                    <div className="fit-home-profile-name">{profileName}</div>
                    <div style={{ marginTop: 4, color: textSoft, fontSize: 8.5, fontWeight: 800 }}>{t("PROFIL FIT PERF", "FIT PERF PROFILE", "PERFIL FIT PERF")}</div>
                  </div>
                  <div style={{ borderRadius: 18, padding: 11, background: `linear-gradient(135deg,${accent}18,rgba(0,0,0,.98))`, border: `1px solid ${accent}88`, boxShadow: `0 0 24px ${accent}30`, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
                    <div className="fit-home-kpi-grid">
                      <Kpi label={t("score", "score", "puntuación")} value={summary.score} accent={accent} />
                      <Kpi label={t("séances", "sessions", "sesiones")} value={summary.sessions} accent="#72def4" />
                      <Kpi label={t("volume", "volume", "volumen")} value={formatVolume(summary.volumeKg)} accent="#74ef9b" />
                      <Kpi label={t("records", "records", "récords")} value={summary.records} accent="#b59cff" />
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: "center", color: textSoft }}>
                  <FitIcon name="profile" size={42} />
                  <div style={{ marginTop: 8, color: "#fff", fontWeight: 1000 }}>{t("Aucun profil actif", "No active profile", "Sin perfil activo")}</div>
                </div>
              )
            )}
              </div>
            </section></HomeCompactVariant>

            <nav className="fit-home-tabs" aria-label={t("Navigation accueil FIT PERF", "FIT PERF home navigation", "Navegación de inicio FIT PERF")}>
              {tabs.map((item) => {
                const selected = item.id === tab;
                return (
                  <button
                    key={item.id}
                    className={`fit-home-tab${selected ? " is-active" : ""}`}
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => setTab(item.id)}
                  >
                    <FitIcon name={item.icon} size={19} />
                    {selected ? <span>{item.label}</span> : null}
                  </button>
                );
              })}
            </nav></div>
        <div className="fit-home-ticker-wrap">
              <ArcadeTicker
                items={tickerItems}
                activeIndex={tickerIndex}
                intervalMs={7000}
                onIndexChange={(index) => setTickerIndex(index)}
                onActiveIndexChange={(index) => setTickerIndex(index)}
              />
            </div>
      </PremiumHome>
    </>
  );
}
