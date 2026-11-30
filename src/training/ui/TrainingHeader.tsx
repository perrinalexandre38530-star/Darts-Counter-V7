import React from "react";
import BackDot from "../../components/BackDot";
import InfoDot from "../../components/InfoDot";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import tickerTrainingFr from "../../assets/tickers/ticker_menu_training_fr.png";
import tickerTrainingEn from "../../assets/tickers/ticker_menu_training_en.png";
import tickerTrainingCenterFr from "../../assets/tickers/ticker_training_center_fr.webp";
import tickerTrainingCenterEn from "../../assets/tickers/ticker_training_center_en.webp";

const TICKERS = import.meta.glob("../../assets/tickers/*.{png,webp}", {
  eager: true,
  import: "default",
}) as Record<string, string>;

function norm(value: string) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function findModeTicker(id?: string | null): string | null {
  const raw = norm(id || "");
  if (!raw) return null;

  const candidates = Array.from(
    new Set([
      raw,
      raw.replace(/^training_/, ""),
      raw.replace(/_training$/, ""),
      raw.replace(/^training_/, "").replace(/_training$/, ""),
    ])
  ).filter(Boolean);

  for (const candidate of candidates) {
  for (const [path, src] of Object.entries(TICKERS)) {
    const filename = String(path.split("/").pop() || "")
      .replace(/\.(png|webp)$/i, "")
      .replace(/^ticker_/, "");
    const fileNorm = norm(filename);
    if (candidate === fileNorm) return src;
  }
  }

  return null;
}

type Props = {
  title: string;
  rules: React.ReactNode;
  onBack?: (() => void) | null;
  tickerId?: string | null;
};

export default function TrainingHeader({ title, rules, onBack, tickerId }: Props) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const [open, setOpen] = React.useState(false);

  const modeTicker = React.useMemo(() => findModeTicker(tickerId || title), [tickerId, title]);
  const isTrainingCenter = tickerId === "training_center";
  const trainingCenterTicker = lang === "fr" ? tickerTrainingCenterFr : tickerTrainingCenterEn;
  const fallbackTicker = lang === "fr" ? tickerTrainingFr : tickerTrainingEn;
  const ticker = isTrainingCenter ? trainingCenterTicker : (modeTicker || fallbackTicker);
  const isCenterFamily = isTrainingCenter || tickerId === "finish_do";
  const accent = isCenterFamily ? "#ff9f8b" : tickerId === "training_x01" ? theme.primary : "#27dcff";
  const accentRgba = (opacity: number) => isCenterFamily ? `rgba(255,142,112,${opacity})` : tickerId === "training_x01" && /^#[0-9a-f]{6}$/i.test(accent) ? `${accent}${Math.round(opacity*255).toString(16).padStart(2,"0")}` : `rgba(39,220,255,${opacity})`;

  return (
    <>
      <div
        className="mssTrainingHeader"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 90,
          height: "var(--mss-training-header-height, 92px)",
          boxSizing: "border-box",
          flexShrink: 0,
          paddingTop: "env(safe-area-inset-top)",
          overflow: "hidden",
          background: "#020b14",
          borderBottom: `1px solid ${accentRgba(.28)}`,
          boxShadow: "0 10px 28px rgba(0,0,0,.28)",
        }}
      >
        <img
          src={ticker}
          alt=""
          aria-hidden
          draggable={false}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center",
            opacity: isTrainingCenter || modeTicker ? 0.72 : 0.48,
            filter: "saturate(1.08) contrast(1.08)",
          }}
        />
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg,#020b14 0%,rgba(2,11,20,.32) 20%,rgba(2,11,20,.12) 50%,rgba(2,11,20,.32) 80%,#020b14 100%)",
          }}
        />
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg,rgba(2,11,20,.08),rgba(2,11,20,.58))",
          }}
        />

        <div
          style={{
            position: "relative",
            zIndex: 2,
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 10px",
          }}
        >
          <div>{onBack ? <BackDot onClick={onBack} color={accent} glow={accentRgba(.55)} /> : null}</div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <InfoDot
              onClick={() => setOpen(true)}
              color={accent}
              glow={accentRgba(.55)}
            />
          </div>
        </div>
      </div>

      {open ? (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 600,
            display: "grid",
            placeItems: "center",
            padding: 16,
            background: "rgba(0,0,0,.80)",
            backdropFilter: "blur(6px)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(580px,100%)",
              maxHeight: "80vh",
              overflowY: "auto",
              borderRadius: 22,
              border: `1px solid ${accentRgba(.42)}`,
              background: "linear-gradient(160deg,rgba(6,28,42,.98),rgba(2,10,18,.99))",
              boxShadow: "0 24px 70px rgba(0,0,0,.75)",
              color: theme.text,
              padding: 18,
            }}
          >
            <div
              style={{
                fontSize: 18,
                fontWeight: 950,
                letterSpacing: 0.8,
                textTransform: "uppercase",
                color: accent,
              }}
            >
              {title}
            </div>
            <div style={{ marginTop: 10, fontSize: 13.5, lineHeight: 1.6, opacity: 0.92 }}>
              {rules}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                width: "100%",
                height: 44,
                marginTop: 16,
                borderRadius: 999,
                border: `1px solid ${accentRgba(.42)}`,
                background: isCenterFamily ? "linear-gradient(180deg,#ffb39c,#e37d6b)" : "linear-gradient(180deg,#36e3ff,#0aafd9)",
                color: "#001018",
                fontWeight: 950,
                cursor: "pointer",
              }}
            >
              FERMER
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
