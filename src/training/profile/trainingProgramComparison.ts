/** Programs may have equal duration and very different targets/difficulties.
 * Only compare the same ordered stable exercise definitions, including adaptations. */
export function comparableTrainingPrograms(a:{exerciseIds:readonly string[]},b:{exerciseIds:readonly string[]}):boolean {
  return Array.isArray(a.exerciseIds)&&Array.isArray(b.exerciseIds)&&!!a.exerciseIds.length&&a.exerciseIds.length===b.exerciseIds.length&&a.exerciseIds.every((id,i)=>id===b.exerciseIds[i]);
}
