// Display projections only: never synthesize an unrecorded throw or modify the journal.
export type CheckoutSheetSegment = {
 attempt:number; before:number; after:number; points:number;
 darts:{v:number;mult:1|2|3}[]; closed:boolean; bust:boolean; playerId?:string;
};
export function checkoutSheetGroups(segments:readonly CheckoutSheetSegment[],target:number,closed:number,attempt:number|null){
 const cap=Math.max(1,Math.min(20,Number.isInteger(target)?target:1));
 const selected=attempt===null?null:Math.max(1,Math.min(cap,attempt));
 const last=Math.min(cap,Math.max(1,closed+1,...segments.map(s=>s.attempt)));
 return (selected===null?Array.from({length:last},(_,i)=>i+1):[selected]).map(n=>{
  const rows=segments.filter(s=>s.attempt===n);
  return {attempt:n,rows,closed:rows.some(s=>s.closed),notStarted:n>closed+1&&!rows.length};
 });
}
export function raceResumeDraft(snapshot:any,method:string,hasDarts:boolean,finished:boolean):string{
 const value=snapshot?.scoreDraft;
 return method==="score"&&!hasDarts&&!finished&&typeof value==="string"&&/^\d{1,3}$/.test(value)?value:"";
}
/** Ordered before the next write, even if a previous write failed.
 *  Prevents a slow checkpoint overtaking a newer, finished match.
 */
export function enqueueRaceSave(previous:Promise<unknown>,write:()=>Promise<unknown>):Promise<unknown>{
 return previous.catch(()=>{}).then(write);
}
