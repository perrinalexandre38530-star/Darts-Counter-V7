import React from "react";
import cricketDartSvg from "../ui_assets/cricket-dart.svg";
import reviveOffSkullPng from "../ui_assets/killer-revive-off-skull.png";

export type MssSelectorIcon = "filter-usage" | "filter-az" | "filter-search" | "filter-list" | "filter-alphabet" | "filter-level" | "players" | "profiles" | "bots" | "teams" | "manage" | "manual-team" | "saved-teams" | "shuffle" | "bot-teams" | "add-team" | "plus" | "random-order" | "alternate-order" | "manual-order" | "bull-order" | "manual-pick" | "dart-throw" | "damage-one" | "damage-multiplier" | "toggle-on" | "toggle-off" | "revive-off" | "revive-once" | "revive-all-once" | "revive-unlimited";

/** Barre de sélection MSS : iconographie sobre type BottomNav, sans texte visible. */
export default function MssSelectorIconButton({
  icon, label, onClick, accent = "#f6c44d", active = false, disabled = false,
}: {
  icon: MssSelectorIcon;
  label: string;
  onClick: () => void;
  accent?: string;
  active?: boolean;
  disabled?: boolean;
}) {
  const paths: Record<MssSelectorIcon, React.ReactNode> = {
    "filter-usage": <><path d="M4 19V12M10 19V8M16 19V4M3 21h18"/><path d="m17 4 3 3"/></>,
    "filter-az": <><path d="M3 11 7 3l4 8M5 8h4M3 15h8l-8 6h8M17 3v18m-3-3 3 3 3-3"/></>,
    "filter-search": <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>,
    "filter-list": <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 8h8M6 12h8M6 16h8m3-5 2 2 2-2"/></>,
    "filter-alphabet": <><path d="M3 18 8 5l5 13M5 13h6M16 6h5M16 12h5M16 18h5"/></>,
    "filter-level": <><path d="m12 3 2.8 6 6.7.7-5 4.5 1.4 6.5-5.9-3.3-5.9 3.3 1.4-6.5-5-4.5 6.7-.7Z"/></>,
    players: <><circle cx="12" cy="7.5" r="3.2"/><path d="M5.5 20v-1.8A6.5 6.5 0 0 1 12 11.7a6.5 6.5 0 0 1 6.5 6.5V20"/></>,
    profiles: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M5 17c0-2 1.6-3 4-3s4 1 4 3M15 9h4M15 13h4"/></>,
    bots: <><rect x="4" y="6" width="16" height="14" rx="3"/><path d="M12 6V3M9 3h6"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M9 16h6M4 11H2M20 11h2"/></>,
    teams: <><circle cx="7" cy="8.5" r="2.4"/><circle cx="12" cy="6.4" r="2.8"/><circle cx="17" cy="8.5" r="2.4"/><path d="M2.5 19.5v-1a4.5 4.5 0 0 1 6.8-3.8"/><path d="M7.5 20v-1.7A5.4 5.4 0 0 1 12.9 12.9h.2a5.4 5.4 0 0 1 5.4 5.4V20"/><path d="M14.7 14.7a4.5 4.5 0 0 1 6.8 3.8v1"/></>,
    manage: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 9-5.2"/><circle cx="17" cy="17" r="4"/><path d="M17 14v6M14 17h6"/></>,
    "manual-team": <><circle cx="7" cy="8.5" r="2.4"/><circle cx="12" cy="6.4" r="2.8"/><circle cx="17" cy="8.5" r="2.4"/><path d="M2.5 19.5v-1a4.5 4.5 0 0 1 6.8-3.8"/><path d="M7.5 20v-1.7A5.4 5.4 0 0 1 12.9 12.9h.2a5.4 5.4 0 0 1 5.4 5.4V20"/><path d="M14.7 14.7a4.5 4.5 0 0 1 6.8 3.8v1"/></>,
    "saved-teams": <><path d="M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6l-9-4z"/><circle cx="9" cy="11" r="2"/><circle cx="15" cy="11" r="2"/><path d="M5.5 17a4 4 0 0 1 7 0M11.5 17a4 4 0 0 1 7 0"/></>,
    shuffle: <><path d="M3 6h3c5 0 6 12 12 12h3M18 15l3 3-3 3M3 18h3c3 0 4-4 6-6M15 6h6M18 3l3 3-3 3"/></>,
    "bot-teams": <><rect x="2" y="7" width="11" height="12" rx="2"/><path d="M7.5 7V4M5 4h5M5 12h.5M9.5 12h.5M5 16h5"/><rect x="15" y="10" width="7" height="9" rx="2"/><path d="M18.5 10V7M17 14h.5M20 14h.5"/></>,
    plus: <><path d="M12 4v16M4 12h16"/></>,
    "add-team": <><circle cx="6.5" cy="8" r="2.5"/><circle cx="14" cy="8" r="2.5"/><path d="M1 20v-2a5 5 0 0 1 10 0v2M11 18a4 4 0 0 1 7-2"/><circle cx="19" cy="19" r="4"/><path d="M19 17v4M17 19h4"/></>,
    "random-order": <><path d="M4 7h3c4 0 5 10 10 10h3"/><path d="M17 14l3 3-3 3"/><path d="M4 17h3c2.5 0 3.8-3.5 5.5-5.5"/><path d="M15 7h5"/><path d="M17 4l3 3-3 3"/></>,
    "alternate-order": <><path d="M6 8h12"/><path d="M14 5l4 3-4 3"/><path d="M18 16H6"/><path d="M10 13l-4 3 4 3"/></>,
    "manual-order": <><path d="M5 18h14"/><path d="M12 6v9"/><path d="M8.5 9.5 12 6l3.5 3.5"/></>,
    "bull-order": <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 4v2M20 12h-2M12 20v-2M4 12h2"/></>,
    "manual-pick": <><path d="M5 20v-8a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0v4a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v3c0 4-2.5 6-6 6H10c-2.3 0-3.7-.8-5-2"/><path d="M9 10v3M13 10v3M17 12v2"/></>,
    "damage-one": <><circle cx="12" cy="12" r="7.5"/><path d="M9 12h6"/><path d="M17 7l3-3"/><path d="M18.5 5.5l1 1"/></>,
    "damage-multiplier": <><path d="M6 6h4M6 12h6M6 18h8"/><circle cx="16.5" cy="6" r="1.5"/><circle cx="18" cy="12" r="1.7"/><circle cx="19.5" cy="18" r="1.9"/></>,
    "toggle-on": <><rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="16" cy="12" r="3"/></>,
    "toggle-off": <><rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="8" cy="12" r="3"/></>,    "revive-off": null,
    "revive-once": <><circle cx="12" cy="6.7" r="2.7"/><path d="M7.2 20v-2.1a4.8 4.8 0 0 1 9.6 0V20"/><path d="M12 10.2v6"/></>,
    "revive-all-once": <><circle cx="6.5" cy="7.4" r="2.1"/><circle cx="12" cy="5.8" r="2.4"/><circle cx="17.5" cy="7.4" r="2.1"/><path d="M3.2 19.5v-1.1A3.7 3.7 0 0 1 6.9 14.7"/><path d="M8.1 20v-1.7A4.2 4.2 0 0 1 12.3 14h.1a4.2 4.2 0 0 1 4.2 4.2V20"/><path d="M17.1 14.7a3.7 3.7 0 0 1 3.7 3.7v1.1"/></>,
    "revive-unlimited": <><path d="M3.5 12.6c1.1-2 2.3-3 3.8-3 1.6 0 2.7 1 4.7 3.5 2-2.5 3.1-3.5 4.7-3.5 2.3 0 4 1.6 4 3.8 0 2.1-1.7 3.8-4 3.8-1.6 0-2.7-1-4.7-3.5-2 2.5-3.1 3.5-4.7 3.5-2.3 0-4-1.6-4-3.8 0-.2 0-.5.2-.8Z"/></>,
    "dart-throw": null,
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label}
      title={label} aria-pressed={active} data-mss-selector-icon={icon}
      style={{ width: 45, height: 43, minWidth: 45, borderRadius: 13,
        border: active ? `1px solid ${accent}` : `1px solid ${accent}55`,
        background: active ? `${accent}20` : "rgba(255,255,255,.035)",
        color: accent, display: "grid", placeItems: "center",
        boxShadow: active ? `0 0 12px ${accent}33` : "none",
        cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? .4 : 1,
        padding: 0, flex: "0 0 auto", WebkitTapHighlightColor: "transparent" }}>
      {icon === "dart-throw" ? (
        <span aria-hidden="true" style={{ width: 29, height: 24, backgroundColor: "currentColor", display: "block",
          WebkitMaskImage: `url(${cricketDartSvg})`, maskImage: `url(${cricketDartSvg})`,
          WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
          WebkitMaskSize: "contain", maskSize: "contain",
          WebkitMaskPosition: "center", maskPosition: "center" }} />
      ) : icon === "revive-off" ? (
        <span aria-hidden="true" style={{ width: 24, height: 24, backgroundColor: "currentColor", display: "block",
          WebkitMaskImage: `url(${reviveOffSkullPng})`, maskImage: `url(${reviveOffSkullPng})`,
          WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
          WebkitMaskSize: "contain", maskSize: "contain",
          WebkitMaskPosition: "center", maskPosition: "center" }} />
      ) : (
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[icon]}</svg>
      )}
    </button>
  );
}
