import React from "react";
import InfoDot from "../InfoDot";

/** Original DARTS Games hub card, shared by disciplines. */
export function MssGamesHubCard(opts: {
    tickerSrc?: string | null;
    textColor: string;
    title: string;
    infoTitle: string;
    infoBody: string;
    tint: { border: string; bg: string; title: string; glow: string };
    onClick: () => void;
  }) {
    const tickerSrc = opts.tickerSrc;

    return (
      <div className="mss-p15-hub" style={{ display: "flex", justifyContent: "center" }}>
        <button
          type="button"
          onClick={opts.onClick}
          className="mss-p15-hub-button"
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

        <div className="mss-p15-hub-copy" style={{display:"none"}}>
          <strong className="mss-p15-title">{opts.title}</strong>
          <span className="mss-p15-copy">{opts.infoBody}</span>
        </div>

        {tickerSrc ? (
          <img
            className="mss-p15-hub-ticker"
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
          <div className="mss-p15-hub-fallback"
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

        <div className="mss-p15-hub-info"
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
            content={<div style={{textAlign:"center",fontSize:15,lineHeight:1.55,fontWeight:750,color:opts.textColor,padding:"10px 8px 14px"}}>{opts.infoBody}</div>}
          />
        </div>
      </button>
    </div>
    );
  }

