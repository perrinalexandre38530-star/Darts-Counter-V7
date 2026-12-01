import { TRAINING_FAMILY_META, type TrainingExerciseDefinition } from './trainingExerciseCatalog';

/** Search by words, exact numbered beds and aliases; accents and separators are immaterial. */
export function trainingSearchTokens(value: string): string[] {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(simple|double|triple|s|d|t)\s*[- ]?\s*(20|1[0-9]|[1-9])\b/g,(_,bed,n)=>`${bed[0]}${n}`)
    .replace(/\b(?:double\s*bull|dbull|bull\s*50)\b/g,'bull50')
    .replace(/\bbull\s*25\b/g,'bull25')
    .match(/[a-z0-9]+/g)||[];
}
export function matchesTrainingExercise(exercise:TrainingExerciseDefinition,query:string):boolean {
  const terms=trainingSearchTokens(query);
  if(!terms.length)return true;
  const target=(x:string)=>x==='BULL'?'BULL25':x==='DBULL'?'BULL50':x;
  const tokens=trainingSearchTokens([exercise.title,exercise.subtitle,exercise.id,TRAINING_FAMILY_META[exercise.family].label,...(exercise.tags||[]),...([exercise.target||'',...(exercise.sequence||[])].map(target)),exercise.checkoutScore?`checkout ${exercise.checkoutScore}`:''].join(' '));
  return terms.every(term=>tokens.some(token=>/^(?:[sdt]\d+|bull\d+|\d+)$/.test(term)?token===term:token.startsWith(term)));
}
