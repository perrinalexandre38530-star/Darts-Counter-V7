// CRICKET PRO P3 — physical frequency and credited marks are separate measures.
import type { CricketLiveVisit } from "./cricketProLive";
import type { CricketDartEvent } from "./cricketStats";

export function summarizeCricketPerformance(visits: readonly CricketLiveVisit[], journal: readonly CricketDartEvent[], marksGame: boolean) {
  const segments = Array.from({length:20}, () => [0,0,0]);
  let bull=0, dbull=0, miss=0, unknown=0, darts=0;
  for (const visit of visits) for (const hit of visit.hits) {
    darts++;
    if (hit==="MISS") miss++;
    else if (hit==="SBULL") bull++;
    else if (hit==="DBULL") dbull++;
    else {
      const match=/^([SDT])([1-9]|1[0-9]|20)$/.exec(hit);
      if (!match) { unknown++; continue; }
      segments[Number(match[2])-1]["SDT".indexOf(match[1])]++;
    }
  }
  const known=darts-unknown;
  const physical={
    darts, known, unknown, segments, bull, dbull, miss,
    singles:segments.reduce((n,row)=>n+row[0],0),
    doubles:segments.reduce((n,row)=>n+row[1],0),
    triples:segments.reduce((n,row)=>n+row[2],0),
  };
  // No record or rate from an unverified journal. A virtual objective may
  // award more than one mark per dart; it is not a physical dartboard ring.
  const validGoals=(e:CricketDartEvent)=>Array.isArray(e.goalCredits) &&
    e.goalCredits.every(g=>g && Number.isSafeInteger(g.segment)&&((g.segment>=1&&g.segment<=20)||(g.segment>=25&&g.segment<=28))&&Number.isSafeInteger(g.marks)&&g.marks>0) &&
    e.goalCredits.reduce((n,g)=>n+g.marks,0)===e.marks;
  const creditValid=marksGame && !unknown && journal.length===darts &&
    journal.every(e=>Number.isSafeInteger(e.marks)&&e.marks>=0&&(e.goalCredits===undefined||validGoals(e))) &&
    visits.every(v=>Number.isSafeInteger(v.marks)&&Number(v.marks)>=0);
  const completed=visits.filter(v=>v.complete);
  if (!creditValid) return {physical, credits:null};
  const totalMarks=journal.reduce((n,e)=>n+e.marks,0);
  if (totalMarks!==visits.reduce((n,v)=>n+Number(v.marks),0)) return {physical,credits:null};
  const effectiveDarts=journal.filter(e=>e.marks>0).length;
  const bins=Array<number>(11).fill(0); // 0..9, then >9 for extended rules.
  let bestCompleted:number|null=null, completedMarks=0, completedDarts=0;
  for (const visit of completed) {
    const marks=Number(visit.marks);
    bins[Math.min(10,marks)]++;
    bestCompleted=Math.max(bestCompleted??0,marks);
    completedMarks+=marks;
    completedDarts+=visit.hits.length;

  }
  const byGoal = new Map<number,number>();
  // Legacy logs without goalCredits cannot certify individual objective attribution.
  const goalsKnown=journal.every(validGoals);
  if(goalsKnown) for(const e of journal) for(const g of e.goalCredits!) byGoal.set(g.segment,(byGoal.get(g.segment)??0)+g.marks);
  return {physical,credits:{
    totalMarks,effectiveDarts, efficiency:darts?effectiveDarts/darts:null,
    mpr3:darts?3*totalMarks/darts:null,
    completedCount:completed.length, completedDarts,
    completedMpr:completed.length?completedMarks/completed.length:null,
    bins,bestCompleted,byGoal:goalsKnown?Array.from(byGoal,([segment,marks])=>({segment,marks})):null
  }};
}
