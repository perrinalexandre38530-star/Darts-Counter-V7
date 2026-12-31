import type {X01AllDoubleStats} from './x01FloatingStats';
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
