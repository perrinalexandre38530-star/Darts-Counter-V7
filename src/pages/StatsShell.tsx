// ============================================
// src/pages/StatsShell.tsx
// Menu Stats — style identique à Games / Training / Profils
// - Carte 1 : Stats joueur actif (vue complète : Général / Local / Online / Training / Cricket)
// - Carte 2 : Stats profils locaux (multi-joueurs)
// - Carte 3 : CLASSEMENTS globaux
// - Carte 4 : Training (stats sessions d’entraînement)
// - Carte 5 : Online
// - Carte 6 : Historique
// - Carte 7 : Sync & Partage (exports / imports / cloud / device-à-device)
// - Bouton "i" : popin d'aide (légère aura animée comme Games)
// ============================================
import { pickLegacyLocalizedText } from "../i18n/legacyLocalizedText";
import React from "react";
import { PageAdBanner } from "../monetization/AdSlot";
import type { Store, Profile } from "../lib/types";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import { useSport } from "../contexts/SportContext";
import ProfileAvatar from "../components/ProfileAvatar";
import ProfileStarRing from "../components/ProfileStarRing";
import statsCenterTicker from "../assets/tickers/ticker_statistics_center_universal.webp";
import { resolveProfileStarScore } from "../lib/profileStarScore";
import BackDot from "../components/BackDot";

type Props = {
  store: Store;
  go: (tab: any, params?: any) => void;
  sportOverride?: string | null;
};

type InfoMode =
  | "active"
  | "locals"
  | "leaderboards"
  | "training"
  | "online"
  | "history"
  | "sync"
  | null;

export default function StatsShell({ store, go, sportOverride }: Props) {
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const { sport } = useSport();
  const L = React.useCallback((fr: string, en: string, es: string) => pickLegacyLocalizedText(lang, fr, en, es), [lang]);
  const effectiveSport = String(sportOverride || sport || "").toLowerCase();
  const isMolkkySport = effectiveSport === "molkky";
  const isFitSport = effectiveSport === "fit";

  const profiles = store?.profiles ?? [];
  const activeProfileId = store?.activeProfileId ?? null;
  const active =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const playerLabel = active
    ? t("statsShell.players.titleActivePrefix", "STATS ") + active.name
    : t("statsShell.players.titleDefault", "STATS JOUEURS");

  const [infoMode, setInfoMode] = React.useState<InfoMode>(null);

  return (
    <div
      className="stats-shell-page container msc-landscape-page-shell msc-stats-layout"
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        paddingTop: 16,
        paddingBottom: 0,
        alignItems: "center",
        background: theme.pageBackground || theme.bg,
        backgroundAttachment: theme.pageBackground ? "fixed" : undefined,
        backgroundPosition: "center top",
        backgroundSize: "cover",
        color: theme.text,
      }}
    >
      <style>{`
        .stats-shell-page {
          --title-min: 26px;
          --title-ideal: 8vw;
          --title-max: 40px;
          --card-pad: 14px;
          --menu-gap: 10px;
          --menu-title: 14px;
          --menu-sub: 12px;
        }
        @media (max-height: 680px), (max-width: 360px) {
          .stats-shell-page {
            --title-min: 24px;
            --title-ideal: 7vw;
            --title-max: 34px;
            --card-pad: 12px;
            --menu-gap: 8px;
            --menu-title: 13.5px;
            --menu-sub: 11px;
          }
        }

        .stats-shell-card {
          position: relative;
        }
        .stats-shell-card::before {
          content: "";
          position: absolute;
          inset: -2px;
          border-radius: 18px;
          background:
            radial-gradient(circle at 15% 0%, rgba(255,255,255,.10), transparent 60%);
          opacity: 0.0;
          pointer-events: none;
          animation: statsCardGlow 3.6s ease-in-out infinite;
          mix-blend-mode: screen;
        }
        @keyframes statsCardGlow {
          0%, 100% { opacity: 0.02; }
          50% { opacity: 0.12; }
        }

        .stats-shell-info-btn {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid ${theme.primary}88;
          background: radial-gradient(
            circle at 30% 30%,
            ${theme.primary}33,
            rgba(0,0,0,0.85)
          );
          color: #fff;
          display: grid;
          place-items: center;
          font-size: 17px;
          font-weight: 700;
          box-shadow:
            0 0 0 1px ${theme.primary}33,
            0 0 10px ${theme.primary}55;
          cursor: pointer;
          flex-shrink: 0;
          transition:
            transform .15s ease,
            box-shadow .15s ease,
            background .15s ease,
            opacity .15s ease;
          opacity: 0.9;
          position: relative;
          overflow: hidden;
        }
        .stats-shell-info-btn::before {
          content: "";
          position: absolute;
          inset: -40%;
          background: radial-gradient(
            circle,
            ${theme.primary}66,
            transparent 65%
          );
          opacity: 0.0;
          transform: scale(0.8);
          animation: statsInfoGlow 2.6s ease-in-out infinite;
          pointer-events: none;
          mix-blend-mode: screen;
        }
        .stats-shell-info-btn:hover {
          transform: translateY(-1px) scale(1.03);
          box-shadow:
            0 0 0 1px ${theme.primary}77,
            0 0 16px ${theme.primary}88;
          opacity: 1;
        }
        .stats-shell-info-btn:active {
          transform: translateY(0) scale(0.98);
          box-shadow:
            0 0 0 1px ${theme.primary}aa,
            0 0 8px ${theme.primary}aa;
        }
        @keyframes statsInfoGlow {
          0%, 100% {
            opacity: 0.06;
            transform: scale(0.9);
          }
          50% {
            opacity: 0.25;
            transform: scale(1.05);
          }
        }
      `}</style>

      {/* ===== HEADER ===== */}
      <div className="msc-landscape-header msc-stats-header" style={{ width: "100%", maxWidth: "none", paddingInline: 0, marginBottom: 16 }}>
        <div className="msc-stats-ticker" style={{ position: "relative", width: "100%", minWidth: 0 }}>
          <img
            src={statsCenterTicker}
            alt="Statistics Center"
            draggable={false}
            style={{
              width: "100%",
              maxWidth: "none",
              height: "auto",
              display: "block",
              filter: `drop-shadow(0 0 14px ${theme.primary}55)`,
            }}
          />
          <div style={{ position: "absolute", left: 6, top: "50%", transform: "translateY(-50%)", zIndex: 5 }}>
            <BackDot onClick={() => go("games" as any)} />
          </div>
        </div>
      </div>

      <section className="msc-landscape-primary msc-stats-primary">
        <PageAdBanner placement="stats" slotKey="page-stats-under-header" style={{ marginTop: 10, marginBottom: 10, paddingInline: 8 }} />
        <div className="msc-stats-summary" style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, paddingInline: 8 }}>
          <div style={{ fontSize: 13, lineHeight: 1.35, color: theme.textSoft, maxWidth: 320 }}>
            {isMolkkySport
                ? L("Centre de statistiques Mölkky : joueur actif, profils locaux, classements et historique.", "Mölkky statistics center: active player, local profiles, rankings and history.", "Centro de estadísticas Mölkky: jugador activo, perfiles locales, clasificaciones e historial.")
                : isFitSport
                  ? L("Centre de statistiques FIT PERF : volume, séries, 1RM, records, progression et historique.", "FIT PERF statistics center: volume, sets, 1RM, records, progress and history.", "Centro de estadísticas FIT PERF: volumen, series, 1RM, récords, progreso e historial.")
                  : t(
                      "statsShell.subtitle",
                      "Analyse tes performances, ton training, ton historique et synchronise tes stats."
                    )}
          </div>
          <button
            onClick={() => go("sync_center" as any)}
            style={{
              borderRadius: 999,
              border: `1px solid ${theme.primary}`,
              padding: "6px 12px",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              background: theme.card,
              color: theme.primary,
              boxShadow: `0 0 12px ${theme.primary}55`,
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {t("statsShell.syncButton", "Sync & partage")}
          </button>
        </div>

        <div className="stats-shell-list msc-stats-primary-list" style={{ width: "100%", display: "flex", flexDirection: "column", gap: "var(--menu-gap)", paddingInline: 12 }}>
          <StatsShellPlayerCard
            profile={active}
            label={playerLabel}
            theme={theme}
            onClick={() => {
              if (!active) return;
              go("statsHub", {
                tab: "stats",
                mode: "active",
                initialPlayerId: active.id,
                playerId: active.id,
                initialStatsSubTab: "dashboard",
              });
            }}
            onInfo={() => setInfoMode("active")}
          />

          <StatsShellCard
            title={isFitSport ? L("PROFILS FIT PERF", "FIT PERF PROFILES", "PERFILES FIT PERF") : t("statsShell.locals.title", "PROFILS LOCAUX")}
            subtitle={isFitSport
              ? L("Retrouve les profils existants et leurs performances FIT PERF individuelles.", "Open existing profiles and their individual FIT PERF performance.", "Consulta los perfiles existentes y su rendimiento FIT PERF individual.")
              : t("statsShell.locals.subtitle", "Accède aux mêmes vues de stats pour tous les profils locaux.")}
            theme={theme}
            onClick={() => {
              if (isFitSport) {
                go("profiles", { view: "locals", sport: "fit" });
                return;
              }
              go("statsHub", {
                tab: "stats",
                mode: "locals",
                initialPlayerId: null,
              });
            }}
            onInfo={() => setInfoMode("locals")}
          />
        <StatsShellCard
          title={isFitSport ? L("PROGRESSION & RECORDS", "PROGRESS & RECORDS", "PROGRESO Y RÉCORDS") : L("CLASSEMENTS", "RANKINGS", "CLASIFICACIONES")}
          subtitle={isFitSport
            ? L("Volume, évolution hebdomadaire, records personnels et estimation 1RM.", "Volume, weekly progress, personal records and estimated 1RM.", "Volumen, evolución semanal, récords personales y 1RM estimado.")
            : L("Classements globaux par mode de jeu (X01 multi, Cricket, Killer, etc.).", "Global rankings by game mode (X01 multi, Cricket, Killer, etc.).", "Clasificaciones globales por modo de juego (X01 multi, Cricket, Killer, etc.).")}
          theme={theme}
          onClick={() => {
            if (isFitSport) {
              go("statsHub", { tab: "stats", mode: "active", fitView: "progress" });
              return;
            }
            if (isMolkkySport) {
              go("statsHub", { tab: "stats", mode: "locals", initialStatsSubTab: "leaderboards" });
              return;
            }
            go("stats_leaderboards");
          }}
          onInfo={() => setInfoMode("leaderboards")}
        />
        </div>
        <div className="mss-stats-extra-ad"><PageAdBanner placement="stats" slotKey="page-stats-bottom-left" style={{margin:0}} /></div>
      </section>

      {/* ===== LISTE CARTES ===== */}
      <div
        className="stats-shell-list msc-landscape-secondary msc-stats-secondary"
        style={{
          width: "100%",
          maxWidth: "none",
          display: "flex",
          flexDirection: "column",
          gap: "var(--menu-gap)",
          paddingInline: 12,
        }}
      >


        <div className="mss-stats-extra-ad"><PageAdBanner placement="stats" slotKey="page-stats-top-right" style={{margin:0}} /></div>
        {effectiveSport === "darts" && (
          <StatsShellCard
            title="PERFECT SEGMENTS"
            subtitle={L("62 segments à collectionner · 3 fléchettes identiques en une volée.", "62 segments to collect · 3 identical darts in one visit.", "62 segmentos para coleccionar · 3 dardos iguales en una tirada.")}
            theme={theme}
            onClick={() => go("perfect_segments", { profileId: active?.id })}
            onInfo={() => go("perfect_segments", { profileId: active?.id })}
          />
        )}
        {!isMolkkySport && !isFitSport && (
          <>
            <StatsShellCard
              title={t("statsShell.training.title", "TRAINING")}
              subtitle={t(
                "statsShell.training.subtitle",
                "Stats complètes de tes sessions Training X01 et Tour de l’horloge."
              )}
              theme={theme}
              onClick={() => go("statsHub", { tab: "training" })}
              onInfo={() => setInfoMode("training")}
            />

            <StatsShellCard
              title={t("statsShell.online.title", "ONLINE")}
              subtitle={t(
                "statsShell.online.subtitle",
                'Stats de tes parties Online (quand tu joues en mode "Online").'
              )}
              theme={theme}
              onClick={() => go("stats_online")}
              onInfo={() => setInfoMode("online")}
            />
          </>
        )}

        <StatsShellCard
          title={isFitSport ? L("HISTORIQUE DES SÉANCES", "WORKOUT HISTORY", "HISTORIAL DE SESIONES") : t("statsShell.history.title", "HISTORIQUE")}
          subtitle={isFitSport
            ? L("Toutes les séances FIT PERF enregistrées, avec volume, durée et séries réalisées.", "All saved FIT PERF workouts with volume, duration and completed sets.", "Todas las sesiones FIT PERF guardadas con volumen, duración y series completadas.")
            : isMolkkySport
              ? L("Historique des parties Mölkky locales et reprises en cours.", "History of local Mölkky games and games currently in progress.", "Historial de partidas locales de Mölkky y partidas en curso.")
              : t("statsShell.history.subtitle", "Toutes tes parties et reprise des parties en cours.")}
          theme={theme}
          onClick={() =>
            isFitSport
              ? go("statsHub", { tab: "history", fitView: "history" })
              : isMolkkySport
                ? go("statsHub", {
                    tab: "stats",
                    mode: "locals",
                    initialPlayerId: null,
                    initialStatsSubTab: "history",
                  })
                : go("statsHub", { tab: "history" })
          }
          onInfo={() => setInfoMode("history")}
        />

        <StatsShellCard
          title={t("statsShell.sync.title", "SYNC & PARTAGE")}
          subtitle={t(
            "statsShell.sync.subtitle",
            "Export / import de stats, sync entre appareils et via le cloud."
          )}
          theme={theme}
          onClick={() => go("sync_center")}
          onInfo={() => setInfoMode("sync")}
        />
        <div className="mss-stats-extra-ad"><PageAdBanner placement="stats" slotKey="page-stats-bottom-right" style={{margin:0}} /></div>
      </div>


      {infoMode && (
        <InfoOverlay
          mode={infoMode}
          theme={theme}
          t={t}
          onClose={() => setInfoMode(null)}
        />
      )}
    </div>
  );
}

/* ---------- Carte joueur avec avatar + ring ---------- */
function StatsShellPlayerCard({
  profile,
  label,
  theme,
  onClick,
  onInfo,
}: {
  profile: Profile | null;
  label: string;
  theme: any;
  onClick?: () => void;
  onInfo?: () => void;
}) {
  return (
    <div
      className="stats-shell-card"
      style={{
        position: "relative",
        borderRadius: 16,
        background: theme.card,
        border: `1px solid ${theme.borderSoft}`,
        boxShadow: `0 16px 32px rgba(0,0,0,.55), 0 0 18px ${theme.primary}22`,
        overflow: "hidden",
      }}
    >
      <button
        onClick={onClick}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "var(--card-pad)",
          paddingRight: 54,
          background: "transparent",
          border: "none",
          cursor: "pointer",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <StatsPlayerAvatar profile={profile} theme={theme} />
          <div
            style={{
              fontSize: "var(--menu-title)",
              fontWeight: 900,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: theme.primary,
              textShadow: `0 0 10px ${theme.primary}55`,
              whiteSpace: "normal",
              overflow: "hidden",
              textAlign: "left",
            }}
          >
            {label}
          </div>
        </div>
      </button>

      <button
        type="button"
        className="stats-shell-info-btn"
        onClick={(e) => {
          e.stopPropagation();
          onInfo?.();
        }}
        aria-label="Informations"
        style={{
          position: "absolute",
          right: 10,
          top: "50%",
          transform: "translateY(-50%)",
        }}
      >
        i
      </button>
    </div>
  );
}

function StatsPlayerAvatar({
  profile,
  theme,
}: {
  profile: Profile | null;
  theme: any;
}) {
  const AVA = 44;
  const PAD = 6;
  const STAR = 10;

  const legacy = (profile as any)?.stats || {};
  const avg3n =
    typeof legacy.avg3 === "number" && !Number.isNaN(legacy.avg3)
      ? legacy.avg3
      : 0;

  return (
    <div style={{ position: "relative", width: AVA, height: AVA, flexShrink: 0 }}>
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: -(PAD + STAR / 2),
          top: -(PAD + STAR / 2),
          width: AVA + (PAD + STAR / 2) * 2,
          height: AVA + (PAD + STAR / 2) * 2,
          pointerEvents: "none",
        }}
      >
        <ProfileStarRing
          profile={profile}
          anchorSize={AVA}
          gapPx={-2}
          starSize={STAR}
          stepDeg={10}
          rotationDeg={0}
          avg3d={resolveProfileStarScore(profile) || avg3n}
          animateGlow
        />
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          border: `2px solid ${theme.primary}88`,
          boxShadow: `0 0 14px ${theme.primary}55`,
          overflow: "hidden",
          background: "#000",
        }}
      >
        {profile && (profile as any).avatarDataUrl ? (
          <img
            src={(profile as any).avatarDataUrl}
            alt={profile.name}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            draggable={false}
          />
        ) : (
          <ProfileAvatar
            size={AVA}
            dataUrl={undefined}
            label={profile?.name?.[0]?.toUpperCase() || "?"}
            showStars={false}
          />
        )}

        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            boxShadow: `inset 0 0 0 2px ${theme.primary}40`,
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}

/* ---------- Carte générique ---------- */
function StatsShellCard({
  title,
  subtitle,
  theme,
  onClick,
  onInfo,
}: {
  title: string;
  subtitle: string;
  theme: any;
  onClick?: () => void;
  onInfo?: () => void;
}) {
  return (
    <div
      className="stats-shell-card"
      style={{
        position: "relative",
        borderRadius: 16,
        background: theme.card,
        border: `1px solid ${theme.borderSoft}`,
        boxShadow: `0 16px 32px rgba(0,0,0,.55), 0 0 18px ${theme.primary}22`,
        overflow: "hidden",
      }}
    >
      <button
        onClick={onClick}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "var(--card-pad)",
          paddingRight: 54,
          background: "transparent",
          border: "none",
          cursor: "pointer",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 3, textAlign: "left" }}>
          <div
            style={{
              fontSize: "var(--menu-title)",
              fontWeight: 900,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: theme.primary,
              textShadow: `0 0 10px ${theme.primary}55`,
              whiteSpace: "normal",
              overflow: "hidden",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "var(--menu-sub)",
              color: theme.textSoft,
              lineHeight: 1.3,
              maxWidth: 360,
              whiteSpace: "normal",
              overflow: "hidden",
            }}
          >
            {subtitle}
          </div>
        </div>
      </button>

      <button
        type="button"
        className="stats-shell-info-btn"
        onClick={(e) => {
          e.stopPropagation();
          onInfo?.();
        }}
        aria-label="Informations"
        style={{
          position: "absolute",
          right: 10,
          top: "50%",
          transform: "translateY(-50%)",
        }}
      >
        i
      </button>
    </div>
  );
}

/* ---------- Popin d'aide ---------- */
function InfoOverlay({
  mode,
  theme,
  t,
  onClose,
}: {
  mode: InfoMode;
  theme: any;
  t: (k: string, f: string) => string;
  onClose: () => void;
}) {
  let title = "";
  let body = "";

  switch (mode) {
    case "active":
      title = t("statsShell.info.active.title", "STATS — Joueur actif");
      body = t(
        "statsShell.info.active.body",
        "Accède aux statistiques complètes du joueur sélectionné : vue générale, stats locales, online et training pour tous les modes (X01, Cricket, etc.)."
      );
      break;
    case "locals":
      title = t("statsShell.info.locals.title", "STATS — Profils locaux");
      body = t(
        "statsShell.info.locals.body",
        "Retrouve les mêmes vues de statistiques pour tous les profils enregistrés sur cet appareil et compare leurs performances."
      );
      break;
    case "leaderboards":
      title = t("statsShell.info.leaderboards.title", "CLASSEMENTS");
      body = t(
        "statsShell.info.leaderboards.body",
        "Vue dédiée aux classements globaux : tous les profils sont comparés pour chaque mode de jeu (X01 multi, Cricket, Killer, etc.)."
      );
      break;
    case "training":
      title = t("statsShell.info.training.title", "TRAINING");
      body = t(
        "statsShell.info.training.body",
        "Analyse détaillée de tes séances d'entraînement : Training X01, Tour de l’horloge, progression globale et par segment."
      );
      break;
    case "online":
      title = t("statsShell.info.online.title", "ONLINE");
      body = t(
        "statsShell.info.online.body",
        "Analyse complète de tes matchs joués en mode Online : sessions, moyennes, gros scores, classement et progression."
      );
      break;
    case "history":
      title = t("statsShell.info.history.title", "HISTORIQUE");
      body = t(
        "statsShell.info.history.body",
        "Liste complète de l'historique de tes parties locales avec reprise des parties en cours et accès au détail de chaque match."
      );
      break;
    case "sync":
      title = t("statsShell.info.sync.title", "SYNC & PARTAGE");
      body = t(
        "statsShell.info.sync.body",
        "Centralise toutes les options d’export / import : fichiers, JSON, sync directe entre appareils et synchronisation via le cloud."
      );
      break;
  }

  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 999,
      }}
    >
      <div
        style={{
          maxWidth: 420,
          marginInline: 16,
          borderRadius: 18,
          background: theme.card,
          border: `1px solid ${theme.borderSoft}`,
          boxShadow: "0 18px 40px rgba(0,0,0,.85)",
          padding: 14,
          pointerEvents: "auto",
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 800,
            color: theme.primary,
            marginBottom: 6,
            textTransform: "uppercase",
            letterSpacing: 0.6,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 12.5,
            lineHeight: 1.4,
            color: theme.textSoft,
            marginBottom: 10,
          }}
        >
          {body}
        </div>
        <div style={{ textAlign: "right" }}>
          <button
            onClick={onClose}
            style={{
              borderRadius: 999,
              border: "none",
              padding: "6px 16px",
              fontSize: 12.5,
              fontWeight: 700,
              background: theme.primary,
              color: "#000",
              cursor: "pointer",
              boxShadow: `0 0 14px ${theme.primary}55`,
            }}
          >
            {t("statsShell.info.close", "Fermer")}
          </button>
        </div>
      </div>
    </div>
  );
}
