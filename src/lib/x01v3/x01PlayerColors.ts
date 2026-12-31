/** Stable match-seeded colours, selected by maximum minimum OKLab distance.
 * SETS (gold) and LEGS (cyan) are reserved; configured team skins are untouched. */
const PALETTE = ["#ff80b5", "#a3e675", "#b49aff", "#ff886e", "#7295ff", "#f05291", "#42d99a", "#d5aef5", "#ff6464", "#9490ff", "#e5e8f0", "#c88aef"];
function lab(hex: string): [number, number, number] {
  const channel = (i: number) => { const v = parseInt(hex.slice(i,i+2),16)/255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4; };
  const [r,g,b] = [channel(1), channel(3), channel(5)];
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
const labs = new Map(PALETTE.map(c=>[c,lab(c)]));
function distance(a:string,b:string):number {
  const x=labs.get(a)!, y=labs.get(b)!;
  return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]);
}
export function x01PlayerColors(matchId: string, ids: readonly string[]): Record<string,string> {
  let seed=2166136261;
  for(const c of String(matchId))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const pool=PALETTE.slice();
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[pool[i],pool[j]]=[pool[j]!,pool[i]!];}
  const chosen=[pool.shift()!];
  while(pool.length){
    let best=0, bestDistance=-1;
    for(let i=0;i<pool.length;i++){
      const d=Math.min(...chosen.map(c=>distance(c,pool[i]!)));
      if(d>bestDistance){best=i;bestDistance=d;}
    }
    chosen.push(pool.splice(best,1)[0]!);
  }
  return Object.fromEntries([...new Set(ids)].sort().map((id,i)=>[id,chosen[i%chosen.length]!]));
}

/** Same seed as the active engine, including records restored from history. */
export function x01RecordPlayerColors(record:any,ids:readonly string[]):Record<string,string>{
  return x01PlayerColors(String(record?.payload?.state?.matchId??record?.resume?.state?.matchId??record?.matchId??record?.id??""),ids);
}
