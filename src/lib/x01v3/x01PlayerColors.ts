/** A match-seeded shuffle: stable after remount, undo, resume and rotation,
 * different matches get a different palette. Keep configured team colours. */
const PALETTE = ["#f6c256","#39d6ee","#ff83be","#9cdb75","#b8a1ff","#ff9c6a","#7decc2","#82aaff","#f4a6ee","#d5d975","#f38b91","#8ad2dc"];
export function x01PlayerColors(matchId: string, ids: readonly string[]): Record<string,string> {
  let seed=2166136261;
  for(const c of String(matchId))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const pool=PALETTE.slice();
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[pool[i],pool[j]]=[pool[j]!,pool[i]!];}
  return Object.fromEntries([...new Set(ids)].sort().map((id,i)=>[id,pool[i%pool.length]!]));
}
