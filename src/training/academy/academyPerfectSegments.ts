import { SEGMENTS, summarizePerfectVisits, type PerfectVisit } from '../../lib/perfectSegments';
import { MASTERY_LEVELS, masteryIndex } from '../../lib/perfectSegmentsMastery';

// A count is evidence of success, not an estimate of accuracy on that bed:
// ordinary match visits do not tell us which bed the player was aiming at.
const preferred = ['S20','S19','S18','D20','D16','D10','T20','T19','T18','B25','B50', ...SEGMENTS];
const order = (a:string,b:string) => preferred.indexOf(a)-preferred.indexOf(b);
const DAY = 86400000;
export function academyPerfectPlan(visits: PerfectVisit[], now = Date.now()) {
  const stats = summarizePerfectVisits(visits);
  const count = (s:string) => stats.segments[s]?.count ?? 0;
  const families = ['S','D','T','B'].map(f=>{
    const keys=SEGMENTS.filter(s=>s.startsWith(f));
    return {family:f, size:keys.length, closed:keys.filter(s=>count(s)>0).length, total:keys.reduce((n,s)=>n+count(s),0)};
  });
  const missing = SEGMENTS.filter(s=>!count(s)).sort(order);
  const weakest = [...SEGMENTS].sort((a,b)=>count(a)-count(b)||order(a,b));
  // Start with simple grouping if no exact visits exist; otherwise offer a
  // short mixed-family discovery session, favouring the least covered family.
  const discovery = !stats.observed ? missing.slice(0,3) : families.slice().sort((a,b)=>a.closed/a.size-b.closed/b.size)
    .flatMap(f=>missing.filter(s=>s.startsWith(f.family)).slice(0,1)).slice(0,3);
  for(const s of missing) if(discovery.length<3&&!discovery.includes(s))discovery.push(s);
  const mastery = SEGMENTS.filter(s=>count(s)>0&&masteryIndex(count(s))<MASTERY_LEVELS.length-1).map(segment=>{
    const next=MASTERY_LEVELS[masteryIndex(count(segment))+1]!;
    return {segment,count:count(segment),next:next.fr,remaining:next.min-count(segment)};
  }).sort((a,b)=>a.remaining-b.remaining||order(a.segment,b.segment))[0] ?? null;
  const recent = visits.filter(v=>v.date>0&&v.date<=now&&v.date>now-30*DAY);
  const previous = visits.filter(v=>v.date>0&&v.date<=now-30*DAY&&v.date>now-60*DAY);
  return {stats,families,discovery,weakest:weakest.slice(0,3),mastery,recent:summarizePerfectVisits(recent),previous:summarizePerfectVisits(previous)};
}
