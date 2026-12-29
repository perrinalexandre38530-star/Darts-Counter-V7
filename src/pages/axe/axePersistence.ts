import { History } from "../../lib/history";
import {getStorageUser} from "../../lib/storage";
import {axeRecord,restoreAxe,isAxeRecord,type AxeGame} from "../../engine/axe/axeEngine";
export async function saveAxe(g:AxeGame,scope:string|null){
 if(getStorageUser()!==scope)throw Error("ACCOUNT_CHANGED");
 await History.upsertInProgressCheckpoint(axeRecord(g));
 const row=await History.get(g.id);
 if(getStorageUser()!==scope||!row||row.status!=="in_progress"||JSON.stringify(restoreAxe(row))!==JSON.stringify(g))throw Error("CHECKPOINT_NOT_CONFIRMED");
}

/** Hydrate compact headers only when statistics are absent. */
export async function readAxeRows(scope:string|null){
 const rows=(await History.list()).filter(isAxeRecord),result:any[]=[];
 for(const r of rows){
   if(getStorageUser()!==scope)throw Error("ACCOUNT_CHANGED");
   if(Array.isArray(r.summary?.axeStats)){result.push(r);continue;}
   const full=await History.get(r.id);
   if(full){try{const g=restoreAxe(full);result.push(axeRecord(g,full.status==="finished"));}catch{result.push(r);}}else result.push(r);
 }
 if(getStorageUser()!==scope)throw Error("ACCOUNT_CHANGED");
 return result;
}
