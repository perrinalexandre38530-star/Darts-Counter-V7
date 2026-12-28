import { getBowlingMatchView, type BowlingMatch } from "../../engine/bowling/bowlingEngine";

/** The last incomplete frame is a contiguous suffix: the engine never changes
 * player until that frame (including tenth-frame bonus rolls) completes. */
export function completedFramePrefix(match:BowlingMatch):BowlingMatch {
  const last=match.events.at(-1);
  if(!last)return match;
  const row=getBowlingMatchView(match).players.find(p=>p.player.id===last.playerId);
  const frame=row?.game.frames.filter(f=>f.rolls.length).at(-1);
  if(!frame||frame.complete)return match;
  return {...match,events:match.events.slice(0,-frame.rolls.length)};
}

/** No extra write for draft rolls, including undo inside the unsaved draft.
 * Undo across a committed frame replaces it with the preceding complete prefix. */
export function planTenpinCheckpoint(match:BowlingMatch,persisted:BowlingMatch):BowlingMatch|null {
  const prefix=completedFramePrefix(match);
  // A legacy P5/P6 checkpoint may already contain an incomplete frame.
  // Leave it intact on forward draft entry; only truncate when undo removes saved input.
  if(prefix.events.length<persisted.events.length && JSON.stringify(match.events.slice(0,persisted.events.length))===JSON.stringify(persisted.events))return null;
  return JSON.stringify(prefix.events)===JSON.stringify(persisted.events)?null:prefix;
}
