import React from "react";
import SportWelcomeWatermark from "./SportWelcomeWatermark";
import { getSeasonHeaderBackground, getAppSeason } from "../../lib/seasonalThemes";
import SeasonalDoodle from "../SeasonalDoodle";

/**
 * En-tête HOME commun à tous les sports.
 * Référence visuelle volontairement calée sur src/pages/Home.tsx (DARTS SCORING).
 * L'auto-fit ne change pas la taille nominale (32 px) : il évite seulement
 * qu'un nom de sport long soit coupé sur les écrans étroits.
 */
export default function SportHomeWelcomeHeader({
  sport,
  title,
  welcome,
  accent,
  borderSoft = "rgba(255,255,255,0.10)",
}: {
  sport: string;
  title: React.ReactNode;
  welcome: React.ReactNode;
  accent: string;
  borderSoft?: string;
}) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const textRef = React.useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = React.useState(32);
  const [safeTitleWidth, setSafeTitleWidth] = React.useState(360);

  React.useLayoutEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      const text = textRef.current;
      if (!wrap || !text) return;
      const card=wrap.closest<HTMLElement>(".msc-sport-home-welcome-card");
      const nominal=card?.closest(".mss-premium-welcome") ? Math.min(32,Math.max(12,(card.clientHeight||86)*.38)) : 32;
      text.style.fontSize = `${nominal}px`;
      text.style.transform = "none";
      const available = wrap.clientWidth;
      let next=nominal;
      // Measure real glyphs and letter spacing, including translated titles.
      while(available>0 && text.scrollWidth>available && next>8){
        next=Math.max(8,next-1);
        text.style.fontSize=`${next}px`;
      }
      setFontSize(next);
      setSafeTitleWidth(Math.round(text.scrollWidth + 34));
    };

    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if(wrapRef.current) {observer?.observe(wrapRef.current); const card=wrapRef.current.closest(".msc-sport-home-welcome-card");if(card)observer?.observe(card);}
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [title]);

  return (
    <>
      <style>{`
        @keyframes dcTitlePulse { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.18); } }
        @keyframes dcTitleShimmer { 0% { background-position: 0% 0%; } 100% { background-position: 200% 0%; } }
        @keyframes mssTitleFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-1px); } }
      `}</style>
      <div
      className="msc-sport-home-welcome-card"
      style={{
        width: "100%",
        boxSizing: "border-box",
        borderRadius: 28,
        padding: 18,
        marginBottom: 16,
        background: getSeasonHeaderBackground(),
        border: `1px solid ${borderSoft}`,
        boxShadow: "0 20px 40px rgba(0,0,0,0.7)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        position: "relative",
        overflow: "hidden",
        isolation: "isolate",
        ["--mss-safe-title-width" as any]: `${safeTitleWidth}px`,
          ["--mss-theme-accent" as any]: accent,

      }}
    >
      <SportWelcomeWatermark sport={sport} opacity={0.12} size={205} />
      <SeasonalDoodle season={getAppSeason()} />

      <div
        className={`msc-sport-home-welcome-pill mss-doodle-welcome mss-seasonal-doodle--${getAppSeason()}`}
        style={{
          position: "relative",
          zIndex: 2,
          display: "inline-flex",
          padding: "5px 18px",
          borderRadius: 999,
          border: `1px solid ${accent}`,
          background: "linear-gradient(135deg, rgba(0,0,0,0.9), rgba(255,255,255,0.06))",
          marginBottom: 10,
        }}
      >
        <span
          style={{
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 1.1,
            textTransform: "uppercase",
            color: accent,
          }}
        >
          {welcome}
        </span>
      </div>

      <div className="msc-sport-home-title-wrap" ref={wrapRef} style={{ position: "relative", zIndex: 2, width: "100%", overflow: "hidden" }}>
        <div
          className={`msc-sport-home-title mss-seasonal-title mss-seasonal-title--${getAppSeason()}`}
          ref={textRef}
          style={{
            width: "fit-content",
            marginInline: "auto",
            fontSize,
            fontWeight: 900,
            letterSpacing: 3,
            textAlign: "center",
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            animation: "dcTitlePulse 3.6s ease-in-out infinite, dcTitleShimmer 7s linear infinite",
            transform: "none",
            transformOrigin: "center",
          }}
        >
          {title}
        </div>
      </div>
      </div>
    </>
  );
}
