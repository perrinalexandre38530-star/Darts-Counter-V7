import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { restoreTenpinRecord, tenpinRecord, type BowlingHistoryGame } from "../../engine/bowling/bowlingHistory";
/** One exact ID, one checkpoint per validated edit; verify commit before allowing next roll. */
export async function saveTenpinCheckpoint(game:BowlingHistoryGame,scope:string|null) {
  if(getStorageUser()!==scope)throw new Error("ACCOUNT_CHANGED");
  await History.upsertInProgressCheckpoint(tenpinRecord(game));
  if(getStorageUser()!==scope)throw new Error("ACCOUNT_CHANGED");
  const row=await History.get(game.id);
  if(getStorageUser()!==scope||!row||row.status!=="in_progress")throw new Error("CHECKPOINT_NOT_CONFIRMED");
  const restored=restoreTenpinRecord(row);
  if(JSON.stringify(restored.session)!==JSON.stringify(game.session))throw new Error("CHECKPOINT_CONFLICT");
}
