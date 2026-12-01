import type { AcademyLesson } from "./academyLessons";
import type { AcademyProgress } from "./academyStore";
import type { AcademyReviewJournal } from "./academyRevision";
import { makeAcademyReviewRound } from "./academyRevision";

/** Keep free practice and pedagogy separate; advance within each family only after foundations. */
export function recommendAcademyLesson(catalogue: readonly AcademyLesson[], progress: AcademyProgress, journal: AcademyReviewJournal, priorityFamily?: string, now = Date.now(), excludeId?: string): AcademyLesson | undefined {
  const available = catalogue.filter(l=>l.id!==excludeId);
  const dueQuestion = makeAcademyReviewRound(available,journal,1,now)[0];
  if(dueQuestion){const due=available.find(l=>l.id===dueQuestion.lessonId);if(due)return due;}
  // Excluding the current lesson is a display/navigation choice, not a passed prerequisite.
  const pending = catalogue.filter(l=>(progress[l.id]?.best??0)<80);
  const levelByFamily = new Map<string,number>();
  for(const l of pending)levelByFamily.set(l.family,Math.min(levelByFamily.get(l.family)??Infinity,l.level));
  const accessible = pending.filter(l=>l.id!==excludeId&&l.level===levelByFamily.get(l.family));
  const order=(a:AcademyLesson,b:AcademyLesson)=>a.level-b.level || (progress[a.id]?.attempts??0)-(progress[b.id]?.attempts??0) || catalogue.indexOf(a)-catalogue.indexOf(b);
  const next=accessible.filter(l=>l.family===priorityFamily).sort(order)[0] || accessible.sort(order)[0];
  if(next)return next;
  if(pending.length){
    // If all remaining accessible lessons were excluded, return no next lesson
    // rather than bypassing an unfinished foundation.
    return undefined;
  }
  return available.slice().sort((a,b)=>(progress[a.id]?.updatedAt??0)-(progress[b.id]?.updatedAt??0)||order(a,b))[0];
}
