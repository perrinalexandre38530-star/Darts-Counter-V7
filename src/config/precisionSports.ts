// Bowling and Axe Throwing navigation contracts (P1/P2 only).
export type PrecisionSportId = "bowling" | "axethrowing";
export function isPrecisionSport(id: unknown): id is PrecisionSportId {
  return id === "bowling" || id === "axethrowing";
}
export type PrecisionSection = "home" | "games" | "favorites" | "all" | "entry" | "quick" | "arcade" | "training" | "challenges" | "competitions" | "stats" | "academy";
export function precisionGamesSection(value: unknown): PrecisionSection {
  return value === "quick" || value === "arcade" || value === "favorites" || value === "all" || value === "entry" || value === "challenges" || value === "academy" ? value : "games";
}
export const PRECISION_SPORTS = {
  bowling: { title: "BOWLING", accent: "#48D9FF", modes: ["Ten-pin", "No Tap 9", "No Tap 8", "Baker", "Handicap"] },
  axethrowing: { title: "AXE THROWING", accent: "#FFAA57", modes: ["WATL", "IATF", "Duals", "Big Axe", "X01", "Cricket", "Killer", "Survival"] },
} as const;
