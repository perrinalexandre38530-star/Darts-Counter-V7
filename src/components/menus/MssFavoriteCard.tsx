import React from "react";
/** Presentation extracted from the original DARTS "Favoris" cards. */
export function MssFavoriteCard({title,label,tint,visuallyDisabled,onClick,difficulty,info}:{title:string;label:string;tint:{border:string;bg:string;title:string;glow:string};visuallyDisabled:boolean;onClick:()=>void;difficulty?:React.ReactNode;info?:React.ReactNode}) {
const {glow,border,title:titleColor}=tint;
    return (
      <button
        onClick={onClick}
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
          background: tint.bg,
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
          {title}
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

        {difficulty ? <div style={{position:"absolute",right:64,top:"50%",transform:"translateY(-50%)",zIndex:4,pointerEvents:"none"}}>{difficulty}</div> : null}
        {info ? <div style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",zIndex:4}} onClick={event=>event.stopPropagation()}>{info}</div> : null}
      </button>
    );
}
