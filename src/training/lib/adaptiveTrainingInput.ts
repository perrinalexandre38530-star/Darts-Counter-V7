import type { Dart } from "../../lib/types";
import { parseTrainingTarget } from "./trainingDarts";

/** Only objective-relevant keys are shown. Full exact input remains available
 * on demand; an off-target hit is never silently rewritten as MISS. */
export type TrainingInputProfile =
  | { kind: "fixed" | "sequence"; targets: readonly string[] }
  | { kind: "positions"; groups: readonly (readonly string[])[] }
  | { kind: "clock_marks"; start: number };
/** A positional objective advances on every dart, even a miss. */
export const positionalTrainingTargets = (groups: readonly (readonly string[])[]): TrainingInputProfile => ({ kind: "positions", groups });
export const sectorTargetLabels = (sector: number): string[] => sector === 25 ? ["BULL", "DBULL"] : sector >= 1 && sector <= 20 ? [`S${sector}`, `D${sector}`, `T${sector}`] : [];
export const clockMarksTrainingTargets = (start: number): TrainingInputProfile => ({ kind: "clock_marks", start });
export const allTripleTrainingTargets = () => fixedTrainingTargets(...Array.from({length:20}, (_,i)=>`T${i+1}`));
export const fixedTrainingTargets = (...targets: string[]): TrainingInputProfile | undefined =>
  targets.some(t => !!parseTrainingTarget(t)) ? { kind: "fixed", targets } : undefined;
export const sequenceTrainingTargets = (targets: readonly string[], index: number): TrainingInputProfile | undefined => {
  const remaining = targets.slice(Math.max(0, index));
  return remaining.length && remaining.every(t => !!parseTrainingTarget(t)) ? { kind: "sequence", targets: remaining } : undefined;
};
export const sectorTrainingTargets = (sector: number): TrainingInputProfile | undefined =>
  fixedTrainingTargets(...sectorTargetLabels(sector));
export const allDoubleTrainingTargets = () => fixedTrainingTargets(...Array.from({length:20}, (_, i) => `D${i+1}`), "DBULL");
export function standardTrainingInput(exercise: {engine: string; target?: string; sequence?: readonly string[]}, progress: number): TrainingInputProfile | undefined {
  if (exercise.engine === "target_hits") return fixedTrainingTargets(exercise.target || "");
  if (exercise.engine === "sequence") return sequenceTrainingTargets(exercise.sequence || [], progress);
  return undefined; // scoring and checkout must accept every real impact, including busts.
}
export function usefulTrainingDarts(profile: TrainingInputProfile, pending: readonly Dart[]): Dart[] {
  let targets: readonly string[];
  if (profile.kind === "positions") targets = profile.groups[pending.length] || [];
  else if (profile.kind === "clock_marks") {
    let sector = profile.start;
    for (const dart of pending) if (sector <= 20 && dart.v === sector) sector += dart.mult;
    targets = sectorTargetLabels(sector);
  } else targets = profile.targets;
  if (profile.kind === "sequence") {
    let i = 0;
    for (const dart of pending) {
      const expected = parseTrainingTarget(targets[i]);
      if (expected && dart.v === expected.v && dart.mult === expected.mult) i++;
    }
    targets = i < targets.length ? [targets[i]] : [];
  }
  const keys = new Map<string, Dart>();
  for (const t of targets) {
    const hit = parseTrainingTarget(t);
    if (hit) keys.set(`${hit.v}:${hit.mult}`, {v:hit.v, mult:hit.mult});
  }
  return [...keys.values()];
}

/** Actual Clock variants: classic any ring, doubles / triples / ordered S-D-T.
 * There is no triple bull: the triples route stops at T20. */
export type ClockInputMode = "classic" | "doubles" | "triples" | "sdt";
export function clockTargetCount(mode: ClockInputMode): number { return mode === "triples" ? 20 : 21; }
export function clockTargetLabels(target: number | "BULL", mode: ClockInputMode, stage: 0|1|2): string[] {
  if (target === "BULL") {
    if (mode === "triples") return [];
    if (mode === "doubles" || (mode === "sdt" && stage === 1)) return ["DBULL"];
    if (mode === "sdt") return ["BULL"];
    return ["BULL", "DBULL"];
  }
  if (mode === "classic") return sectorTargetLabels(target);
  return [`${mode === "doubles" ? "D" : mode === "triples" ? "T" : ["S","D","T"][stage]}${target}`];
}

/** Chain scoring accepts the actual ring (D1..D20 does not include DBULL).
 * Hybrid tracks every segment and therefore must keep exact input. */
export function chainTrainingInput(key: string): TrainingInputProfile | undefined {
  if (key === "HIT") return undefined;
  if (key === "25") return fixedTrainingTargets("BULL");
  if (key === "50") return fixedTrainingTargets("DBULL");
  if (key === "BULL") return fixedTrainingTargets("BULL", "DBULL");
  if (/^[SDT]$/.test(key)) return fixedTrainingTargets(...Array.from({length:20}, (_,i)=>`${key}${i+1}`));
  return fixedTrainingTargets(key);
}
/** The academy target exercise ends on the first successful dart. */
export function academyTrainingInput(practice: {kind: string; target?: string}): TrainingInputProfile | undefined {
  return practice.kind === "target" ? sequenceTrainingTargets([practice.target || ""], 0) : undefined;
}
export type TrainingVisitSlots = 1 | 2 | 3;
export function trainingVisitSlots(remaining: number): TrainingVisitSlots {
  return Math.max(1, Math.min(3, Math.floor(remaining) || 1)) as TrainingVisitSlots;
}
