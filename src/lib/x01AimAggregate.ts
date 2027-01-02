import {summarizeAimedDoubles,type X01AllDoubleStats} from './x01FloatingStats';
/** Known counts remain available even for incomplete intent coverage.
 * Percentages use only fully documented matches, explicitly separate cohort. */
export function aggregateX01Aims(rows:readonly {aimed?:X01AllDoubleStats;estimated?:boolean;incomplete?:boolean}[]){
 const observed=rows.flatMap(r=>r.aimed?[r.aimed]:[]);
 const qualified=rows.flatMap(r=>r.aimed&&!r.estimated&&!r.incomplete&&!r.aimed.unknown&&!r.aimed.scoreOnly&&!r.aimed.syntheticDarts?[r.aimed]:[]);
 const counts=(list:readonly X01AllDoubleStats[],select:(a:X01AllDoubleStats)=>{attempts:number;successes:number})=>{
  const attempts=list.reduce((n,a)=>n+select(a).attempts,0),successes=list.reduce((n,a)=>n+select(a).successes,0);
  return {attempts,successes,rate:attempts?100*successes/attempts:null};
 };
 const all=counts(qualified,a=>a),setup=counts(qualified,a=>a.preparation),finish=counts(qualified,a=>a.finishing);
 return {all,setup,finish,observed:counts(observed,a=>a),unknown:observed.reduce((n,a)=>n+a.unknown,0),documented:observed.length,qualified:qualified.length,total:rows.length,
  targets:[...Array.from({length:20},(_,i)=>i+1),25].map(target=>({target,...counts(qualified,a=>a.targets.find(t=>t.target===target)??{attempts:0,successes:0})}))};
}

/** Strict full-scope totals; missing rows have no reliable target or denominator.
 * Also available alongside the explicitly qualified cohort projection. */
export function aggregateX01AimEvidence(rows:readonly {darts:number;aimed?:X01AllDoubleStats|null}[]):X01AllDoubleStats{
 const result=summarizeAimedDoubles([],'double');
 const add=(a:typeof result.preparation,b:typeof result.preparation)=>{a.attempts+=b.attempts;a.successes+=b.successes;a.unknown+=b.unknown;};
 for(const row of rows){
  const s=row.aimed;
  if(!s){result.unknown+=row.darts;result.preparation.unknown+=row.darts;result.finishing.unknown+=row.darts;continue;}
  add(result,s);add(result.preparation,s.preparation);add(result.finishing,s.finishing);
  result.scoreOnly+=s.scoreOnly;result.syntheticDarts+=s.syntheticDarts;
  for(const t of result.targets){const other=s.targets.find(x=>x.target===t.target);if(other)add(t,other);}
 }
 for(const c of [result,result.preparation,result.finishing,...result.targets])
  c.rate=!result.scoreOnly&&!result.syntheticDarts&&!c.unknown&&c.attempts&&(!('target' in c)||!result.unknown)?100*c.successes/c.attempts:null;
 return result;
}
