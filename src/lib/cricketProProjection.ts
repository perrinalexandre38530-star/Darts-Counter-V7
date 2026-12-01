// CRICKET PRO P1 — Read-only projection of the engine's accepted dart history.
// Physical impacts are not the same as marks credited by the game rules.
export function cricketHistoryForPlayer(state: any, playerId: string): any[] {
  const idx = (state?.players ?? []).findIndex((p: any) => String(p.id) === playerId);
  if (idx < 0 || !Array.isArray(state?.history)) return [];
  return state.history.filter((e: any) => e && e.playerIndex === idx);
}

export function cricketDartPosition(state: any, playerId: string) {
  const history = cricketHistoryForPlayer(state, playerId);
  const dartIndex = Math.max(0, Math.min(2, 3 - Number(state?.remainingDarts ?? 3))) as 0 | 1 | 2;
  const starts = history.filter(e => e.prevRemainingDarts === 3).length;
  return { visitIndex: Math.max(0, starts - (dartIndex ? 1 : 0)), dartIndex };
}

export function cricketPhysicalHit(target: number, mult: number): string | null {
  if (target === 0) return "MISS";
  if (target === 25 && (mult === 1 || mult === 2)) return mult === 2 ? "DBULL" : "SBULL";
  if (Number.isInteger(target) && target >= 1 && target <= 20 && [1, 2, 3].includes(mult)) {
    return `${mult === 3 ? "T" : mult === 2 ? "D" : "S"}${target}`;
  }
  return null;
}

export type CricketGoalCredit = { segment: number; marks: number; closed: boolean };

export function cricketGoalCredits(before: any, after: any, playerIndex: number): CricketGoalCredit[] {
  const a = before?.players?.[playerIndex]?.marks;
  const b = after?.players?.[playerIndex]?.marks;
  if (!a || !b || before.variant === "enculette") return [];
  const out: CricketGoalCredit[] = [];
  for (const key of Object.keys(b)) {
    const segment = Number(key), prev = Number(a[key] ?? 0), next = Number(b[key]);
    if (!Number.isInteger(segment) || !((segment >= 1 && segment <= 20) || (segment >= 25 && segment <= 28))) continue;
    if (!Number.isFinite(prev) || !Number.isFinite(next) || next <= prev) continue;
    out.push({ segment, marks: next - prev, closed: prev < 3 && next >= 3 });
  }
  return out;
}
