import { SEGMENTS, summarizePerfectVisits, perfectProfileKey, type PerfectVisit } from './perfectSegments';
export const MASTERY_LEVELS = [
 {min:0,fr:'Découverte',en:'Discovery',es:'Descubrimiento',color:'#a1a1aa',mark:'○'},
 {min:1,fr:'Bronze',en:'Bronze',es:'Bronce',color:'#cd8858',mark:'Ⅰ'},
 {min:10,fr:'Argent',en:'Silver',es:'Plata',color:'#cbd5e1',mark:'Ⅱ'},
 {min:25,fr:'Or',en:'Gold',es:'Oro',color:'#facc15',mark:'Ⅲ'},
 {min:50,fr:'Platine',en:'Platinum',es:'Platino',color:'#67e8f9',mark:'Ⅳ'},
 {min:100,fr:'Diamant',en:'Diamond',es:'Diamante',color:'#60a5fa',mark:'Ⅴ'},
 {min:250,fr:'Master',en:'Master',es:'Máster',color:'#c084fc',mark:'Ⅵ'},
 {min:500,fr:'Légende',en:'Legend',es:'Leyenda',color:'#fb7185',mark:'Ⅶ'},
] as const;
export const masteryIndex=(count:number)=>MASTERY_LEVELS.reduce((n,l,i)=>count>=l.min?i:n,0);
export function masterySummary(stats:ReturnType<typeof summarizePerfectVisits>){
 const index=(s:string)=>masteryIndex(stats.segments[s]?.count||0);
 return {earned:SEGMENTS.reduce((n,s)=>n+index(s),0),possible:62*7,families:['S','D','T','B','ALL'].map(f=>{
  const keys=SEGMENTS.filter(s=>f==='ALL'||s.startsWith(f));
  return {family:f,level:Math.min(...keys.map(index)),size:keys.length,tiers:MASTERY_LEVELS.slice(1).map(l=>keys.filter(s=>(stats.segments[s]?.count||0)>=l.min).length)};
 })};
}
export function comparisonRows(visits:PerfectVisit[],profiles:{id:string;name:string}[]){
 const seen=new Set<string>();return profiles.flatMap(p=>{const key=perfectProfileKey(p);if(!key||seen.has(key))return [];seen.add(key);const s=summarizePerfectVisits(visits.filter(v=>v.key===key));return [{id:p.id,name:p.name,stats:s,medals:masterySummary(s).earned,rate:s.observed?s.total/s.observed:null}];}).sort((a,b)=>b.stats.closed-a.stats.closed||b.stats.total-a.stats.total||a.name.localeCompare(b.name));
}
