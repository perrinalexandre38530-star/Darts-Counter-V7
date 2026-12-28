import React from "react";
import InfoDot from "../InfoDot";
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
/** The original DARTS training menu card, including responsive hero support. */
export function MssTrainingMenuCard({id,title,subtitle,accent,theme,tickerSrc,landscapeImageSrc,visuallyDisabled=false,clickable=true,badge,isFree=false,background,shadow,infoGlow,onClick,onInfo,difficulty}:{
  id:string;title:string;subtitle:string;accent:{hex:string;border:string;glow:string};theme:{textSoft:string;primary:string};tickerSrc?:string|null;landscapeImageSrc?:string|null;visuallyDisabled?:boolean;clickable?:boolean;badge?:string|null;isFree?:boolean;background:string;shadow?:string|null;infoGlow?:string;onClick:()=>void;onInfo:()=>void;difficulty?:React.ReactNode;
}) {
    return (
      <button
        key={id}
        className={`mss-training-menu-card${landscapeImageSrc ? " mss-training-menu-card--hero" : ""}`}
        aria-label={`${title} — ${subtitle}`}
        onClick={onClick}
        style={{
          position: "relative",
          width: "100%",
          padding: 14,
          paddingRight: isFree ? 105 : 50,
          textAlign: "left",
          borderRadius: 16,
          border: `1px solid ${accent.border}`,
          background: background,
          cursor: clickable ? "pointer" : "default",
          opacity: visuallyDisabled ? 0.55 : 1,
          boxShadow: visuallyDisabled ? "none" : (shadow ?? `0 10px 24px rgba(0,0,0,0.55)`),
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
          <TickerOverlay src={tickerSrc} />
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

        {isFree ? <div style={{position:'absolute',right:50,top:'50%',transform:'translateY(-50%)',zIndex:2,pointerEvents:'none'}}>{difficulty}</div> : null}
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
            glow={infoGlow}
            onClick={(e) => {
              e.stopPropagation();
              onInfo();
            }}
          />
        </div>
      </button>
    );
}
