import React from "react";
import InfoDot from "../InfoDot";
export function CompetitionCard({
  tag,
  title,
  tone,
  watermark,
  onClick,
  info,
}: {
  tag: string;
  title: string;
  tone: "gold" | "pink" | "blue" | "green";
  watermark?: string | null;
  onClick: () => void;
  info: React.ReactNode;
}) {
  const accent =
    tone === "gold" ? "#f7c85c" :
    tone === "blue" ? "#4fb4ff" :
    tone === "green" ? "#7fe2a9" :
    "#ff7fe2";
  return (
    <div
      role="button"
      className="msc-competition-card"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick();
      }}
      style={{
        position: "relative",
        overflow: "hidden",
        width: "100%",
        textAlign: "left",
        border: `1px solid ${accent}55`,
        borderRadius: 18,
        padding: "18px 16px 16px",
        minHeight: 128,
        color: "white",
        background:
          tone === "gold"
            ? "radial-gradient(130% 120% at 0% 0%, rgba(247,200,92,.20), transparent 58%), linear-gradient(180deg, rgba(24,24,30,.98), rgba(9,9,12,.99))"
            : tone === "blue"
            ? "radial-gradient(130% 120% at 0% 0%, rgba(79,180,255,.18), transparent 58%), linear-gradient(180deg, rgba(24,24,30,.98), rgba(9,9,12,.99))"
            : tone === "green"
            ? "radial-gradient(130% 120% at 0% 0%, rgba(127,226,169,.18), transparent 58%), linear-gradient(180deg, rgba(24,24,30,.98), rgba(9,9,12,.99))"
            : "radial-gradient(130% 120% at 0% 0%, rgba(255,127,226,.18), transparent 58%), linear-gradient(180deg, rgba(24,24,30,.98), rgba(9,9,12,.99))",
        boxShadow: `0 18px 45px rgba(0,0,0,.55), 0 0 22px ${accent}22`,
        cursor: "pointer",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {watermark && <img
        src={watermark}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          position: "absolute",
          right: -48,
          top: "50%",
          width: 190,
          height: 190,
          objectFit: "contain",
          opacity: 0.34,
          pointerEvents: "none",
          transform: "translateY(-50%) rotate(-7deg)",
          filter: `drop-shadow(0 0 18px ${accent}44)`,
          userSelect: "none",
        }}
      />}

      <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span
          style={{
            display: "inline-flex",
            padding: "4px 12px",
            borderRadius: 999,
            border: `1px solid ${accent}77`,
            color: accent,
            background: "rgba(0,0,0,.35)",
            fontSize: 12,
            fontWeight: 950,
            letterSpacing: 0.4,
            textTransform: "uppercase",
          }}
        >
          {tag}
        </span>
        <span
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="msc-competition-card-info" style={{ display: "inline-flex", position: "relative", zIndex: 4 }}
        >
          <InfoDot title={tag} size={35} color={accent} glow={`${accent}77`} content={info} disableAwenaTakeover />
        </span>
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 2,
          marginTop: 18,
          fontSize: 15,
          lineHeight: 1.10,
          fontWeight: 950,
          letterSpacing: 0.1,
          paddingRight: 42,
        }}
      >
        {title}
      </div>

    </div>
  );
}

