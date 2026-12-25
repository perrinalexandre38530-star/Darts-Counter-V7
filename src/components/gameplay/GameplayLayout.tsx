// ============================================
// src/components/gameplay/GameplayLayout.tsx
// Layout unifié pour les pages GAMEPLAY.
// - Phone: Header + Profil actif + Joueurs (modal) + Volée + Modes de saisie
// - Tablet (landscape/wide): split 2 colonnes (sidebar + input)
// ============================================

import React from "react";
import X01FitContent from "./X01FitContent";
import BackDot from "../BackDot";
import InfoDot from "../InfoDot";
import RulesModal from "../RulesModal";
import { useTheme } from "../../contexts/ThemeContext";
import tickerX01 from "../../assets/tickers/ticker_x01.png";

// Scale children down (never up) to fit the available box.
function FitBox({
  children,
  minScale = 0.55,
  maxScale = 1,
}: {
  children: React.ReactNode;
  minScale?: number;
  maxScale?: number;
}) {
  const outerRef = React.useRef<HTMLDivElement | null>(null);
  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = React.useState(1);

  React.useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const compute = () => {
      const ob = outer.getBoundingClientRect();
      const ow = ob.width;
      const oh = ob.height;
      const iw = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
      const ih = Math.max(inner.scrollHeight, inner.getBoundingClientRect().height);
      if (!ow || !oh || !iw || !ih) return;

      const s = Math.min(maxScale, ow / iw, oh / ih);
      const clamped = Math.max(minScale, Math.min(maxScale, Math.round(s * 1000) / 1000));
      setScale(clamped);
    };

    compute();
    let ro: ResizeObserver | null = null;
    try {
      ro = new ResizeObserver(() => compute());
      ro.observe(outer);
      ro.observe(inner);
    } catch {
      // ignore
    }
    window.addEventListener("resize", compute);
    window.addEventListener("orientationchange", compute);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("orientationchange", compute);
      if (ro) ro.disconnect();
    };
  }, [minScale, maxScale]);

  return (
    <div ref={outerRef} style={{ height: "100%", width: "100%", overflow: "hidden" }}>
      <div
        ref={innerRef}
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          width: scale < 1 ? `${100 / scale}%` : "100%",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(!!mql.matches);
    onChange();
    try {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    } catch {
      // Safari legacy
      // @ts-ignore
      mql.addListener(onChange);
      // @ts-ignore
      return () => mql.removeListener(onChange);
    }
  }, [query]);

  return matches;
}

type Props = {
  /** Identifiant du mode (ex: "x01"). Sert de fallback pour certains assets (ex ticker). */
  modeId?: string;
  fitActiveLayout?: boolean;
  /** Titre centré du header (optionnel). Si headerCenter est fourni, il prime. */
  title?: string;
  /** Contenu centré du header (ex: scoreboard compact). */
  headerCenter?: React.ReactNode;
  /** Image plein cadre du header. Le contenu/actions restent superposés par-dessus. */
  headerFullBleedImage?: string;
  headerFullBleedAlt?: string;

  /** Actions header */
  onBack?: () => void;
  onInfo?: () => void;
  showInfo?: boolean;

  /** Taille des dots */
  backDotSize?: number;
  infoDotSize?: number;

  /** Contenus (slots) */
  headerScoreboard?: React.ReactNode; // fallback sous le header si headerCenter n'est pas utilisé
  activeProfileHeader?: React.ReactNode;
  landscapeExtra?: React.ReactNode;
  /** Optional fixed scoreboard immediately above the active player (phone and tablet). */
  matchScoreboard?: React.ReactNode;
  volleyInputDisplay?: React.ReactNode;
  inputModes?: React.ReactNode;

  /** Bloc joueurs */
  playersPanelTitle?: string;
  playersPanel?: React.ReactNode;
  playersRowRight?: React.ReactNode;
  /** Commande facultative à gauche du bandeau JOUEURS, hors header et hors zone cliquable. */
  playersRowLeading?: React.ReactNode;
  playersRowLabel?: string;
  /** Affiche la petite flèche ▾ à droite du bandeau joueurs */
  playersRowChevron?: boolean;
  playersPanelMode?: "modal" | "sidebar-auto";
  /** Image de fond (ticker) du bandeau JOUEURS (ex: ticker_x01.png). */
  playersBannerImage?: string;
  /** Opacité du ticker (0..1) */
  playersBannerOpacity?: number;

  /** Tablet */
  forceLayout?: "auto" | "phone" | "tablet";

  /** En mode debug / overlay (optionnel) */
  topRightExtra?: React.ReactNode;
};

export default function GameplayLayout({
  modeId,
  fitActiveLayout = false,
  title = "",
  headerCenter,
  headerFullBleedImage,
  headerFullBleedAlt = "",
  onBack,
  onInfo,
  showInfo,
  backDotSize = 36,
  infoDotSize = 36,
  headerScoreboard,
  activeProfileHeader,
  landscapeExtra,
  matchScoreboard,
  playersPanelTitle = "Joueurs",
  playersPanel,
  playersRowRight,
  playersRowLeading,
  playersRowLabel = "JOUEURS",
  playersRowChevron = true,
  playersPanelMode = "sidebar-auto",
  playersBannerImage,
  playersBannerOpacity = 0.55,
  volleyInputDisplay,
  inputModes,
  forceLayout = "auto",
  topRightExtra,
}: Props) {
  const { theme } = useTheme();
  const [openPlayers, setOpenPlayers] = React.useState(false);

  const canOpenPlayers = !!playersPanel;
  const isTabletByMedia = useMediaQuery("(min-width: 640px) and (orientation: landscape)");
  const isTablet =
    forceLayout === "tablet" ? true : forceLayout === "phone" ? false : isTabletByMedia;

  const fitX01 = modeId === "x01" && fitActiveLayout;
  const playersInSidebar = isTablet && canOpenPlayers && playersPanelMode === "sidebar-auto";
  const showPlayersRowAsButton = canOpenPlayers && !playersInSidebar;
  const x01LandscapeTicker = isTablet && modeId === "x01" && !!headerFullBleedImage;

  // Fallback garanti: si on oublie de passer playersBannerImage, certains modes ont un ticker "obligatoire".
  // (Objectif: éviter que le ticker X01 "disparaisse" au gré des patchs.)
  const effectivePlayersBannerImage =
    playersBannerImage ?? (modeId === "x01" ? (tickerX01 as unknown as string) : undefined);

  const renderPlayersRow = () => (
    <div
      className={fitX01 ? "card x01-players-button" : "card"}
      role={showPlayersRowAsButton ? "button" : undefined}
      tabIndex={showPlayersRowAsButton ? 0 : -1}
      onClick={showPlayersRowAsButton && playersRowChevron ? () => setOpenPlayers(true) : undefined}
      onKeyDown={
        showPlayersRowAsButton
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") setOpenPlayers(true);
            }
          : undefined
      }
      style={{
        padding: "12px 12px",
        ...(playersRowLeading ? { minWidth: 0, margin: 0 } : {}),
        cursor: showPlayersRowAsButton ? "pointer" : "default",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
        border: `1px solid ${theme.borderSoft}`,
        background: showPlayersRowAsButton ? "rgba(0,0,0,0.28)" : "rgba(0,0,0,0.18)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Ticker en fond (NE PAS LE SUPPRIMER côté X01 : c'est une identité visuelle du bandeau) */}
      {effectivePlayersBannerImage ? (
        <>
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: `url(${effectivePlayersBannerImage})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              opacity: playersBannerOpacity,
              filter: "saturate(1.05) contrast(1.05)",
              transform: "scale(1.02)",
            }}
          />
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(90deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.62) 48%, rgba(0,0,0,0.88) 100%)",
            }}
          />
        </>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          position: "relative",
          zIndex: 1,
        }}
      >
        <div style={{ fontWeight: 900, letterSpacing: 0.4, color: theme.primary }}>
          {playersRowLabel}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {playersRowRight}
          {showPlayersRowAsButton && playersRowChevron ? (
            <span
              style={{
                opacity: 0.8,
                fontWeight: 900,
                fontSize: 16,
                transform: "translateY(-1px)",
              }}
            >
              ▾
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );

  // Le bandeau existant reste intact. Une commande indépendante ne doit jamais
  // ouvrir la modale JOUEURS par propagation d'un clic.
  const renderPlayersTools = () => playersRowLeading ? (
    <div data-mss-players-tools="1" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 5, alignItems: "stretch", flex: "0 0 auto", minWidth: 0 }}>
      {playersRowLeading}
      {renderPlayersRow()}
    </div>
  ) : renderPlayersRow();

  // Safe-area (mobile) so nothing collides with system UI / rounded corners.
  const safeBottom = "calc(10px + env(safe-area-inset-bottom))";
  const safeLeft = "calc(10px + env(safe-area-inset-left))";
  const safeRight = "calc(10px + env(safe-area-inset-right))";

  const infoEnabled = (showInfo ?? !!onInfo) && !!onInfo;

  // ⚠️ Barrières anti-dépassement : le layout gameplay ne doit JAMAIS déborder en largeur/hauteur.
  // Sur mobile, 100vh / 100svh peut "raboter" la zone utile (barres navigateur / UI).
  // On préfère 100dvh (dynamic viewport height) pour que la zone INPUT puisse aller jusqu'en bas.
  const outerStyle: React.CSSProperties = {
    height: fitX01 ? "100%" : "100dvh",
    minHeight: fitX01 ? 0 : "100dvh",
    width: "100%",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  };

  const containerStyle: React.CSSProperties = {
    height: "100%",
    flex: 1,
    width: "100%",
    maxWidth: isTablet ? 1180 : 920,
    margin: "0 auto",
    paddingTop: 10,
    paddingBottom: "calc(14px + env(safe-area-inset-bottom))",
    paddingLeft: safeLeft,
    paddingRight: safeRight,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    minHeight: 0,
  };

  return (
    <div data-mss-native-play-layout={fitX01 ? "1" : undefined} className={`msc-gameplay-layout${modeId ? ` msc-gameplay-layout--${modeId}` : ""}${matchScoreboard ? " x01-duel-layout" : ""}`} style={outerStyle}>
      <div className="msc-gameplay-shell" style={containerStyle}>
        {/* 1) HEADER SCOREBOARD + MENU & INFOS */}
        <div
          className="card msc-gameplay-header"
          style={{
            padding: headerFullBleedImage ? 0 : "10px 12px",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {modeId === "x01" && headerFullBleedImage && <div aria-hidden="true" className="x01-ticker-ambient" style={{ backgroundImage: `url(${headerFullBleedImage})` }} />}
          {headerFullBleedImage ? (
            x01LandscapeTicker ? (
              <div
                aria-hidden
                className="msc-x01-landscape-ticker"
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  pointerEvents: "none",
                }}
              >
                <img
                  src={headerFullBleedImage}
                  alt={headerFullBleedAlt}
                  draggable={false}
                  style={{
                    display: "block",
                    width: "auto",
                    height: "100%",
                    maxWidth: "100%",
                    objectFit: "contain",
                    objectPosition: "center",
                    userSelect: "none",
                    pointerEvents: "none",
                  }}
                />
                <span
                  className="msc-x01-landscape-ticker-fade msc-x01-landscape-ticker-fade--left"
                  style={{
                    position: "absolute",
                    inset: "0 auto 0 0",
                    width: "24%",
                    background: "linear-gradient(90deg, rgba(3,7,12,.96) 0%, rgba(3,7,12,.78) 28%, rgba(3,7,12,.24) 68%, rgba(3,7,12,0) 100%)",
                    backdropFilter: "blur(2px)",
                  }}
                />
                <span
                  className="msc-x01-landscape-ticker-fade msc-x01-landscape-ticker-fade--right"
                  style={{
                    position: "absolute",
                    inset: "0 0 0 auto",
                    width: "24%",
                    background: "linear-gradient(270deg, rgba(3,7,12,.96) 0%, rgba(3,7,12,.78) 28%, rgba(3,7,12,.24) 68%, rgba(3,7,12,0) 100%)",
                    backdropFilter: "blur(2px)",
                  }}
                />
              </div>
            ) : (
              <img
                src={headerFullBleedImage}
                alt={headerFullBleedAlt}
                draggable={false}
                style={{
                  position: modeId === "x01" ? "relative" : undefined,
                  width: "100%",
                  height: "auto",
                  minHeight: 64,
                  display: "block",
                  userSelect: "none",
                  pointerEvents: "none",
                }}
              />
            )
          ) : null}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              ...(headerFullBleedImage
                ? { position: "absolute", inset: 0, padding: "10px 12px" }
                : null),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
              <BackDot onClick={onBack} size={backDotSize} />
            </div>

            <div style={{ flex: 1, minWidth: 0, display: "flex", justifyContent: "center" }}>
              {headerCenter ? (
                headerCenter
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    fontWeight: 800,
                    letterSpacing: 0.3,
                    opacity: 0.95,
                  }}
                >
                  {title}
                </div>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {topRightExtra}
              {infoEnabled ? <InfoDot onClick={onInfo} size={infoDotSize} /> : null}
            </div>
          </div>

          {!headerCenter && headerScoreboard ? (
            <div style={{ marginTop: 10 }}>{headerScoreboard}</div>
          ) : null}
        </div>

        {/* 2+) CONTENU */}
        {!isTablet ? (
          <div className={fitX01 ? "x01-portrait-stack" : undefined}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
              gap: matchScoreboard ? 4 : 10,
            }}
          >
            {/*
              PHONE LAYOUT (IMPORTANT UX):
              - Le contenu (profil/joueurs/volée) scroll.
              - Le KEYPAD/CIBLE est docké en bas (sticky), taille "normale".
              - Pas de double scale (ScoreInputHub gère déjà l'auto-fit interne).
            */}

            {matchScoreboard ? <div className="msc-gameplay-match-board">{matchScoreboard}</div> : null}
            {/* Scroll zone (tout sauf la saisie) */}
            <div className={fitX01 ? "x01-active-slot" : undefined}
              style={{
                flex: 1,
                minHeight: 0,
                overflow: fitX01 ? "hidden" : "auto",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                paddingBottom: safeBottom,
              }}
            >
              {/* 2) HEADER PROFIL ACTIF */}
              {activeProfileHeader ? (fitX01 ? <X01FitContent>{activeProfileHeader}</X01FitContent> :
                <div className={matchScoreboard ? "card msc-gameplay-duel-active" : "card"} style={{ padding: "10px 12px" }}>
                  {activeProfileHeader}
                </div>
              ) : null}

              {/* 4) VOLÉE */}
              {volleyInputDisplay ? (
                <div className="card" style={{ padding: "10px 12px" }}>
                  {volleyInputDisplay}
                </div>
              ) : null}
            </div>

            {/* 3) JOUEURS — verrouillé entre le score et le keypad sur téléphone.
                On réutilise EXACTEMENT le bandeau/panneau historique via renderPlayersRow(). */}
            {renderPlayersTools()}

            <RulesModal open={openPlayers} onClose={() => setOpenPlayers(false)} title={playersPanelTitle}>
              <div style={{ padding: 2 }}>{playersPanel}</div>
            </RulesModal>

            {/* 5) DOCK BAS: MODES DE SAISIE (KEYPAD / CIBLE) */}
            {inputModes ? (
              <div className={fitX01 ? "x01-input-dock" : undefined}
                style={{
                  position: "sticky",
                  bottom: 0,
                  zIndex: 30,
                  width: "100%",
                  margin: 0,
                  padding: 0,
                  paddingBottom: safeBottom,
                }}
              >
                <div
                  style={{
                    width: "100%",
                    maxHeight: fitX01 ? "100%" : "min(46dvh, 430px)",
                    height: fitX01 ? "100%" : undefined,
                    overflow: "hidden",
                  }}
                >
                  {inputModes}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className="msc-gameplay-body"
            style={{
              flex: "1 1 0",
              height: "100%",
              minHeight: 0,
              overflow: "hidden",
              display: "flex",
              width: "100%",
            }}
          >
            <div
              className="msc-gameplay-grid"
              style={{
                display: "grid",
                // Contrat paysage : deux zones occupant TOUTE la hauteur restante.
                gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                gridTemplateRows: "minmax(0, 1fr)",
                gap: 10,
                flex: "1 1 0",
                width: "100%",
                height: "100%",
                minHeight: 0,
              }}
            >
              {/* LEFT: profil + joueurs */}
              <div
                className={`msc-gameplay-primary${fitX01 && landscapeExtra && !playersInSidebar ? " x01-landscape-dashboard" : ""}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  minHeight: 0,
                  minWidth: 0,
                  overflow: "hidden",
                }}
              >
                {matchScoreboard ? <div className="msc-gameplay-match-board">{matchScoreboard}</div> : null}
                {activeProfileHeader ? (fitX01 ? <X01FitContent className="x01-active-slot">{activeProfileHeader}</X01FitContent> :
                  <div className={matchScoreboard ? "card msc-gameplay-duel-active" : "card"} style={{ padding: "10px 12px" }}>
                    {activeProfileHeader}
                  </div>
                ) : null}

                {playersInSidebar ? (
                  <div
                    className="card"
                    style={{
                      padding: "10px 12px",
                      flex: 1,
                      minHeight: 0,
                      overflow: "hidden",
                      ...(playersRowLeading ? { display: "flex", flexDirection: "column" as const } : {}),
                    }}
                  >
                    {playersRowLeading ? <div data-mss-players-tools="1" style={{ flex: "0 0 auto", marginBottom: 4 }}>{playersRowLeading}</div> : null}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        marginBottom: 8,
                        ...(playersRowLeading ? { flex: "0 0 auto" } : {}),
                      }}
                    >
                      <div style={{ fontWeight: 900, letterSpacing: 0.4, color: theme.primary, flex: playersRowLeading ? 1 : undefined }}>
                        {playersRowLabel}
                      </div>
                      {playersRowRight}
                    </div>

                    <div style={{ overflow: "auto", maxHeight: "100%", paddingRight: 4, ...(playersRowLeading ? { flex: "1 1 auto", minHeight: 0 } : {}) }}>
                      {playersPanel}
                    </div>
                  </div>
                ) : (
                  <>
                    {renderPlayersTools()}
                    <RulesModal open={openPlayers} onClose={() => setOpenPlayers(false)} title={playersPanelTitle}>
                      <div style={{ padding: 2 }}>{playersPanel}</div>
                    </RulesModal>
                  </>
                )}
                {fitX01 && landscapeExtra && !playersInSidebar ? <div className="x01-landscape-extra">{landscapeExtra}</div> : null}
              </div>

              {/* RIGHT: volée + modes */}
              <div
                className="msc-gameplay-secondary"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  minHeight: 0,
                  minWidth: 0,
                  overflow: "hidden",
                }}
              >
                {volleyInputDisplay ? (
                  <div className="card" style={{ padding: "10px 12px" }}>
                    {volleyInputDisplay}
                  </div>
                ) : null}

                {inputModes ? (
                  <div
                    className="card"
                    style={{
                      padding: "10px 12px",
                      flex: 1,
                      minHeight: 0,
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{inputModes}</div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
