import type { X01SetTieBreak } from "../../types/x01v3";
import { normalizeX01TimerSeconds } from "./x01TimedRules";

export type X01TimedRules = { matchTimerSeconds:number; visitTimerSeconds:number };
export const defaultSetTieBreak:X01SetTieBreak={scope:"off",extraPairs:0};
export const defaultTimedRules:X01TimedRules={matchTimerSeconds:0,visitTimerSeconds:0};

export function normalizeX01TimedRules(value:Partial<X01TimedRules>,matchAvailable=true):X01TimedRules {
  return {matchTimerSeconds:matchAvailable?normalizeX01TimerSeconds(value.matchTimerSeconds):0,visitTimerSeconds:normalizeX01TimerSeconds(value.visitTimerSeconds)};
}
export function normalizeSetTieBreak(rule:Partial<X01SetTieBreak>|undefined,available:boolean):X01SetTieBreak {
  if(!available || !rule || (rule.scope!=="deciding" && rule.scope!=="all"))return {...defaultSetTieBreak};
  return {scope:"deciding",extraPairs:Math.max(0,Math.min(99,Math.floor(Number(rule.extraPairs)||0)))};
}
export function x01TieBreakAvailable(sides:number,legsNeeded:number,matchSeconds:number) {
  return sides===2 && legsNeeded>=2 && normalizeX01TimerSeconds(matchSeconds)===0;
}
/** Timer is configured first, so incompatible tie-break steps cannot be entered. */
export function x01RuleSteps(available:boolean,tieBreak:X01SetTieBreak,matchTimerAvailable=true):string[] {
  return [matchTimerAvailable?"Timer":"Temps de volée",...(available?["Tie-Break",...(tieBreak.scope!=="off"?["Sudden Death"]:[])]:[])];
}
