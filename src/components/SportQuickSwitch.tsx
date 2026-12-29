import React from "react";
import { createPortal } from "react-dom";
import { useHomeTopNavSlot } from "./home/useHomeTopNavSlot";
import { useSport, type SportId } from "../contexts/SportContext";
import { filterSportsForCurrentRuntime } from "../config/androidStoreV1";
import { useFloatingCornerAvoidance } from "./useFloatingCornerAvoidance";

import logoBowling from "../assets/games/logo-bowling.webp";
import logoAxeThrowing from "../assets/games/logo-axethrowing.webp";
import logoDarts from "../assets/games/logo-darts.webp";
import logoPetanque from "../assets/games/logo-petanque.webp";
import logoPingPong from "../assets/games/logo-pingpong.webp";
import logoBabyFoot from "../assets/games/logo-babyfoot.webp";
import logoMolkky from "../assets/games/logo-molkky.webp";
import logoDiceGame from "../assets/games/logo-dicegame.webp";
import logoFoot from "../assets/games/logo-foot.webp";
import logoRunning from "../assets/games/logo-running-performance.webp";
import logoFitPerf from "../assets/games/logo-fit-performance.webp";
import logoTossit from "../assets/games/logo-tossit.webp";

type QuickSportId = Extract<SportId, "darts" | "petanque" | "babyfoot" | "pingpong" | "molkky" | "dicegame" | "foot" | "running" | "fit" | "tossit" | "bowling" | "axethrowing">;

const SPORTS: Array<{
  id: QuickSportId;
  label: string;
  logo: string;
  accent: string;
}> = [
  { id: "axethrowing", label: "Axe Throwing", logo: logoAxeThrowing, accent: "#FFAA57" },
  { id: "bowling", label: "Bowling", logo: logoBowling, accent: "#48D9FF" },
  { id: "babyfoot", label: "Babyfoot", logo: logoBabyFoot, accent: "#ffcf5a" },
  { id: "dicegame", label: "Dice Game", logo: logoDiceGame, accent: "#b9a7ff" },
  { id: "darts", label: "Fléchettes", logo: logoDarts, accent: "#cfe48b" },
  { id: "foot", label: "FOOT", logo: logoFoot, accent: "#35d86f" },
  { id: "molkky", label: "Mölkky", logo: logoMolkky, accent: "#f7b267" },
  { id: "petanque", label: "Pétanque", logo: logoPetanque, accent: "#8fd7ff" },
  { id: "pingpong", label: "Ping-Pong", logo: logoPingPong, accent: "#ff8fd7" },
  { id: "running", label: "Running Performance", logo: logoRunning, accent: "#74f7a5" },
  { id: "fit", label: "FIT PERF", logo: logoFitPerf, accent: "#f6c256" },
  { id: "tossit", label: "TOSSIT SCORING", logo: logoTossit, accent: "#48e7cf" },
];

const LS_KEY = "dc-start-game";

function normalizeSport(value: unknown): QuickSportId {
  const s = String(value || "").toLowerCase().trim();
  if (s === "bowling" || s === "axethrowing") return s;
  if (s === "babyfoot") return "babyfoot";
  if (s === "dicegame" || s === "dice" || s === "dice_game") return "dicegame";
  if (s === "molkky") return "molkky";
  if (s === "tossit") return "tossit";
  if (s === "foot" || s === "soccer") return "foot";
  if (s === "petanque") return "petanque";
  if (s === "pingpong") return "pingpong";
  if (s === "running" || s === "run") return "running";
  if (s === "fit" || s === "fitness" || s === "fitperf" || s === "fit_perf") return "fit";
  return "darts";
}

function readStoredSport(): QuickSportId {
  try {
    return normalizeSport(window.localStorage.getItem(LS_KEY));
  } catch {
    return "darts";
  }
}

export default function SportQuickSwitch({ onAfterSwitch, collisionKey, landscapeHeaderDocked = false, embeddedSize: requestedSize, beforeSwitch }: { embeddedSize?: number; beforeSwitch?: () => boolean; onAfterSwitch?: () => void; collisionKey?: string | number | null; landscapeHeaderDocked?: boolean }) {
  const homeSlot = useHomeTopNavSlot(collisionKey === "home" ? "home" : undefined,"sport",!requestedSize);
  const embeddedSize = requestedSize || (homeSlot ? 30 : undefined);
  const sportApi = useSport() as any;
  const availableSports = React.useMemo(() => filterSportsForCurrentRuntime(SPORTS), []);
  const currentSport = normalizeSport(sportApi?.sport ?? readStoredSport());
  const currentIndex = Math.max(0, availableSports.findIndex((sport) => sport.id === currentSport));
  const current = availableSports[currentIndex] || availableSports[0] || SPORTS[0];
  const next = availableSports[(currentIndex + 1) % Math.max(1, availableSports.length)] || current;
  const floating = useFloatingCornerAvoidance({ side: "right", size: 54, baseInset: 8, baseTop: 8, collisionKey, enabled: !embeddedSize });

  const switchSport = React.useCallback(() => {
    if (beforeSwitch && !beforeSwitch()) return;
    const nextSport = next.id;

    try {
      sportApi?.setSport?.(nextSport);
    } catch {}

    try {
      window.localStorage.setItem(LS_KEY, nextSport);
    } catch {}

    try {
      window.dispatchEvent(
        new CustomEvent("dc:sport-change", {
          detail: { sport: nextSport, game: nextSport, source: "sport_quick_switch" },
        })
      );
    } catch {}

    try {
      (navigator as any)?.vibrate?.(10);
    } catch {}

    onAfterSwitch?.();
  }, [next.id, onAfterSwitch, sportApi, beforeSwitch]);

  const launcher = (
    <button
      ref={floating.ref as any}
      data-mss-floating-control={embeddedSize ? undefined : "sport-switch"}
      data-mss-header-docked={!embeddedSize && landscapeHeaderDocked ? "1" : undefined}
      type="button"
      onClick={switchSport}
      aria-label={`Sport actif : ${current.label}. Cliquer pour passer à ${next.label}.`}
      title={`Sport actif : ${current.label} → ${next.label}`}
      style={{
        position: embeddedSize ? "relative" : "fixed",
        top: embeddedSize ? undefined : `calc(env(safe-area-inset-top, 0px) + ${floating.top}px)`,
        right: embeddedSize ? undefined : `calc(env(safe-area-inset-right, 0px) + ${floating.inset}px)`,
        zIndex: embeddedSize ? undefined : 80,
        width: embeddedSize || 54,
        height: embeddedSize || 54,
        padding: 0,
        border: "none",
        borderRadius: 999,
        background: "transparent",
        boxShadow: "none",
        cursor: "pointer",
        WebkitTapHighlightColor: "transparent",
        display: "grid",
        placeItems: "center",
        lineHeight: 1,
      }}
    >
      <img
        src={current.logo}
        alt=""
        aria-hidden="true"
        style={{
          width: embeddedSize ? embeddedSize - 2 : 52,
          height: embeddedSize ? embeddedSize - 2 : 52,
          objectFit: "contain",
          display: "block",
          filter: `drop-shadow(0 0 8px ${current.accent}AA) drop-shadow(0 0 14px rgba(0,0,0,0.75))`,
          pointerEvents: "none",
          userSelect: "none",
        }}
      />
    </button>
  );
  return homeSlot ? createPortal(launcher,homeSlot) : launcher;
}
