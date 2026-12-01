import React from "react";
import { bullZoneLabel } from "../lib/dartsBullTerminology";
import { useLangOptional } from "../contexts/LangContext";
import "../styles/mss-scoring-palette.css";

type Hit = { v: number; mult: number };
export const mssBullLabel = bullZoneLabel;
export function mssHitKind(d: Hit) {
  if (d.v <= 0) return "miss";
  if (d.v === 50) return "bull50";
  if (d.v === 25) return d.mult === 2 ? "bull50" : "bull25";
  return d.mult === 3 ? "t" : d.mult === 2 ? "d" : "s";
}
export function mssHitStyle(d?: Hit, bust = false): React.CSSProperties {
  if (!d) return { background: "rgba(255,255,255,.06)", color: "#bbb", border: "1px solid rgba(255,255,255,.08)" };
  const k = mssHitKind(d);
  return { background: `var(--mss-hit-${k}-bg)`, color: `var(--mss-hit-${k}-text)`, border: `1px solid var(--mss-hit-${k}-border)`, ...(bust ? {outline:"1px solid #ff6464", outlineOffset:1} : {}) };
}
export function MssHitLabel({dart}: {dart?: Hit}) {
  const lang = useLangOptional()?.lang;
  if (!dart) return <>—</>;
  if (dart.v <= 0) return <>MISS</>;
  if (dart.v === 25 || dart.v === 50) return <span translate="no" data-i18n-skip="true" style={{whiteSpace:"nowrap", fontSize: dart.mult === 2 ? "1em" : ".82em"}}>{mssBullLabel(dart.v === 50 ? 2 : dart.mult, lang)}</span>;
  return <>{dart.mult === 3 ? "T" : dart.mult === 2 ? "D" : "S"}{dart.v}</>;
}
