/** Read-only analysis of explicitly recorded impacts. Never infer segments from totals. */
export const IMPACT_BEDS = ['S','D','T','BULL','DBULL','MISS'] as const;
type Bed = typeof IMPACT_BEDS[number];
export type ImpactSession = { id:string; darts:number; endedAt:number; visitHistory?:any[]; telemetry?:any; telemetryCoverage?:string };
export function analyzeTrainingImpacts(sessions:readonly ImpactSession[]) {
  const beds:Record<Bed,number>={S:0,D:0,T:0,BULL:0,DBULL:0,MISS:0};
  const segments=Array.from({length:20},(_,i)=>({segment:i+1,S:0,D:0,T:0}));
  const positions=Array.from({length:3},()=>({known:0,points:0,misses:0,sumSquares:0}));
  const history:{id:string;at:number;known:number;total:number;onBoardPct:number|null}[]=[];
  let total=0,known=0,exact=0,partial=0,missing=0,invalid=0;
  const seen=new Set<string>();
  for(const s of sessions){
    if(!s.id||seen.has(s.id))continue; seen.add(s.id);
    if(!Number.isSafeInteger(s.darts)||s.darts<0){invalid++;continue;}
    total+=s.darts;
    const visits=Array.isArray(s.visitHistory)&&s.visitHistory.length?s.visitHistory:Array.isArray(s.telemetry?.visits)?s.telemetry.visits:[];
    const entries:{bed:Bed;n:number;pos:number}[]=[];
    let malformed=false;
    for(const visit of visits){
      if(!Array.isArray(visit?.darts)){malformed=true;continue;}
      if(visit.darts.length>3)malformed=true;
      visit.darts.forEach((d:any,pos:number)=>{
        const bed=d?.bed as Bed; const n=d?.segment??d?.value;
        if(!IMPACT_BEDS.includes(bed)||(['S','D','T'].includes(bed)&&(!Number.isInteger(n)||n<1||n>20))){malformed=true;return;}
        entries.push({bed,n,pos});
      });
    }
    // An overcount cannot safely be assigned to a real dart; exclude this session's impacts.
    if(entries.length>s.darts){invalid++;entries.length=0;malformed=true;}
    const complete=!malformed&&entries.length===s.darts&&s.darts>0&&s.telemetryCoverage!=='partial'&&s.telemetryCoverage!=='missing';
    let misses=0;
    for(const e of entries){beds[e.bed]++;if(e.bed==='MISS')misses++;
      if(e.bed==='S'||e.bed==='D'||e.bed==='T')segments[e.n-1][e.bed]++;
      if(complete&&e.pos<3){const p=positions[e.pos];p.known++;p.misses+=Number(e.bed==='MISS');const pts=e.bed==='MISS'?0:e.bed==='BULL'?25:e.bed==='DBULL'?50:e.n*(e.bed==='T'?3:e.bed==='D'?2:1);p.points+=pts;p.sumSquares+=pts*pts;}
    }
    known+=entries.length;
    if(complete)exact++;else if(entries.length)partial++;else missing++;
    history.push({id:s.id,at:s.endedAt,known:entries.length,total:s.darts,onBoardPct:entries.length?100*(entries.length-misses)/entries.length:null});
  }
  return {beds,segments,positions,total,known,unknown:total-known,exact,partial,missing,invalid,history:history.sort((a,b)=>a.at-b.at)};
}
