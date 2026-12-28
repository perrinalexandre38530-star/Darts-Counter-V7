import duelMask from "../../ui_assets/participants/duel.png";
import teamsMask from "../../ui_assets/participants/teams.png";
import multiMask from "../../ui_assets/participants/multi.png";

/**
 * Pictogrammes MSS normalisés pour les formats de participants.
 * Les PNG servent de MASQUES alpha : la couleur vient toujours de currentColor,
 * elle-même héritée du ThemeContext par le bouton parent.
 */
export type MssParticipantMode = "solo" | "duel" | "teams" | "multi";

const modeMasks: Record<Exclude<MssParticipantMode, "solo">, string> = {
  duel: duelMask,
  teams: teamsMask,
  multi: multiMask,
};

export default function MssParticipantModeIcon({
  kind,
  size = 36,
}: {
  kind: MssParticipantMode;
  size?: number;
}) {
  if (kind === "solo") return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="3"/><path d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2"/></svg>;
  const mask = `url("${modeMasks[kind]}")`;
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flexShrink: 0,
        backgroundColor: "currentColor",
        maskImage: mask,
        WebkitMaskImage: mask,
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskPosition: "center",
        WebkitMaskPosition: "center",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }}
    />
  );
}
