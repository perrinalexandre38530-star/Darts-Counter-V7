import * as React from "react";
import "./GameModeEntryChoice.css";
import { useLang } from "../contexts/LangContext";
import BackDot from "./BackDot";
import GameDifficultyStars from "./GameDifficultyStars";
import DartsModeFamilyBridge from "./DartsModeFamilyBridge";
import DartsRelatedModesPanel from "./DartsRelatedModesPanel";
import tickerArcade from "../assets/tickers/ticker_arcade.png";
import tickerPartieRapide from "../assets/tickers/ticker_partie_rapide.png";

// Les pages d'entrée utilisent les mêmes fichiers tickers que les jeux.
// Vite résout ces URL à la compilation, sans charger les images avant affichage.
const modeTickerFiles = import.meta.glob("../assets/tickers/ticker_*.{png,webp,jpg,jpeg}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const tickerAliases: Record<string, string> = {
  "5 vies": "five_lives",
  "five lives": "five_lives",
  "halve-it": "halve_it",
  "halve it": "halve_it",
  "super bull": "super_bull",
  "superbull": "super_bull",
  "bss king": "bss_king",
  "president": "president",
  "killer progressif": "killer_progressive",
  "killer progressive": "killer_progressive",
  "progressive killer": "killer_progressive",
  "game_170": "v170", "170": "v170", "ptit_hun": "ptit_1",
  "training_super_bull": "super_bull",
  "top_10_training": "top_10",
  "p_tit_1": "ptit_1",
  "p tit 1": "ptit_1",
  "departements": "territories_fr",
  "territoires": "territories_fr",
  "territories": "territories_fr",
  "cricket_cut_throat": "cricket_cut_throat",
  "cricket_no_score": "cricket",
  "cut_throat": "cricket_cut_throat",
  "enculette_vache": "enculette",
};

function resolveEntryTicker(title: string, lang = "fr"): string | null {
  const normalized = String(title || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
  const key = tickerAliases[normalized] || normalized.replace(/\s+/g, "_");
  const preferred = String(lang).toLowerCase() === "fr" ? "fr" : "en";
  const variants = [`${key}_${preferred}`, key, `${key}_en`, `${key}_fr`];
  const path = variants.map((variant) => Object.keys(modeTickerFiles).find((name) =>
    ["png", "webp", "jpg", "jpeg"].some((ext) => name.endsWith(`/ticker_${variant}.${ext}`))
  )).find(Boolean);
  return path ? modeTickerFiles[path] : null;
}

type Props = {
  title: string;
  tickerId?: string;
  subtitle?: string;
  modeTickerSrc?: string;
  hideDifficulty?: boolean;
  onQuick: () => void;
  onArcade: () => void;
  onBack: () => void;
  gameId?: string;
  onOpenRelatedGame?: (gameId: string) => void;
  family?: "five_lives" | "halve_it";
  onVariant?: () => void;
};

export default function GameModeEntryChoice({ title, tickerId, onQuick, onArcade, onBack, gameId, onOpenRelatedGame, family, onVariant, modeTickerSrc, hideDifficulty = false }: Props) {
  const { lang } = useLang();
  const isFr = String(lang || "fr").toLowerCase() === "fr";
  if(gameId==="jdc")title="JDC";
  // Un mode récent peut avoir un libellé différent de son identifiant
  // (ex. 9 DART CENTURY). Le ticker doit provenir de l'ID de la carte.
  const modeTicker = modeTickerSrc || (gameId ? resolveEntryTicker(gameId, lang) : null) || (tickerId ? resolveEntryTicker(tickerId, lang) : null) || resolveEntryTicker(title, lang);

  const labels = isFr
    ? {
        back: "Retour",
        quickAlt: "Partie rapide",
        arcadeAlt: "Arcade",
      }
    : {
        back: "Back",
        quickAlt: "Quick Game",
        arcadeAlt: "Arcade",
      };

  const tickerButton = (src: string | null | undefined, alt: string, onClick: () => void) => (
    <button
      type="button"
      className="mss-entry-choice-button"
      onClick={onClick}
      aria-label={alt}
      style={{
        width: "100%",
        padding: 0,
        margin: 0,
        border: "none",
        background: "transparent",
        cursor: "pointer",
        display: "block",
        lineHeight: 0,
        borderRadius: 18,
        overflow: "visible",
        filter: "drop-shadow(0 10px 22px rgba(0,0,0,.34))",
      }}
    >
      {src ? <img
        src={src}
        alt={alt}
        style={{
          display: "block",
          width: "100%",
          height: "auto",
          objectFit: "contain",
          borderRadius: 18,
        }}
      /> : <span style={{display:"grid",placeItems:"center",minHeight:70,lineHeight:1.2,border:"1px solid #ffffff36",borderRadius:18,background:"#151b28",fontWeight:900,fontSize:20,color:"#fff"}}>{alt}</span>}
    </button>
  );

  return (
    <div
      className="mss-entry-choice" data-mss-entry-choice="1"
      style={{
        minHeight: "0",
        width: "100%",
        boxSizing: "border-box",
        color: "#fff",
        padding: "12px 14px 28px",
        display: "grid",
        alignContent: "start",
        gap: 8,
        overflowX: "hidden",
      }}
    >
      {modeTicker ? (
        <div className="mss-entry-choice-header" style={{ position: "relative", width: "100%", maxWidth: 900, margin: "0 auto" }}>
          <img src={modeTicker} alt={title} style={{ width: "100%", height: "auto", display: "block", borderRadius: 16 }} />
          <div style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}>
            <BackDot onClick={onBack} title={labels.back} size={36} />
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "42px minmax(0,1fr) 42px", alignItems: "center", gap: 8 }}>
          <BackDot onClick={onBack} title={labels.back} size={36} />
          <div style={{ minWidth: 0, textAlign: "center" }}>
            <div
              style={{
                fontSize: 25,
                fontWeight: 950,
                letterSpacing: 0.7,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {title}
            </div>
          </div>
          <div />
        </div>
      )}

      {/* Difficulty belongs to the MODE ticker, not to the Quick/Arcade buttons. */}
      <div data-mss-entry-difficulty="1" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 18, margin: "0 auto 4px" }}>
        {hideDifficulty ? <strong style={{fontWeight:950,letterSpacing:1}}>{title}</strong> : <GameDifficultyStars game={gameId || tickerId || tickerAliases[String(title || '').trim().toLowerCase()] || String(title || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')} compact showValue={false} />}
      </div>

      <div
        className="mss-entry-choice-options"
        style={{
          width: "100%",
          maxWidth: 800,
          minWidth: 0,
          margin: "4px auto 0",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gap: 8,
        }}
      >
        {tickerButton(isFr ? tickerPartieRapide : resolveEntryTicker("quick_game", "en"), labels.quickAlt, onQuick)}
        {tickerButton(tickerArcade, labels.arcadeAlt, onArcade)}
        {gameId && onOpenRelatedGame ? <DartsRelatedModesPanel gameId={gameId} onOpenGame={onOpenRelatedGame} bare />
          : family && onVariant ? <DartsModeFamilyBridge family={family} current="main" onOpenRelated={onVariant} /> : null}
      </div>
    </div>
  );
}
