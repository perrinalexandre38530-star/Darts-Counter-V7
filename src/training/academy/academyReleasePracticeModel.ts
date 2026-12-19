/** RELEASE uses the tested three-block reducer, with a separate persistence namespace. */
import { parseStancePractice, emptyStancePractice, type StancePractice, type StanceRating } from "./academyStancePracticeModel";
export { startStancePractice as startReleasePractice, countStanceVisit as countReleaseVisit, rateStanceBlock as rateReleaseBlock, emptyStancePractice as emptyReleasePractice, parseStancePractice as parseReleasePractice } from "./academyStancePracticeModel";
export type ReleasePractice = StancePractice;
export type ReleaseRating = StanceRating;
export const RELEASE_BLOCKS = [
  {title:"Détente",image:0,instruction:"Lance trois volées vers un grand simple. Maintiens une prise légère et contrôlée avant chaque lancer."},
  {title:"Libération",image:1,instruction:"Lance trois volées. Observe l’ouverture naturelle des doigts pendant l’avancée du bras, sans geste brusque."},
  {title:"Régularité",image:5,instruction:"Lance trois volées avec les mêmes repères de préparation et de lâcher. Évalue tes sensations plutôt que le score."},
] as const;
export const RELEASE_RATINGS = ["À travailler", "Assez régulier", "Régulier"] as const;
type StoragePort = Pick<Storage,"getItem"|"setItem">;
export const releasePracticeKey = (id?:string|null) => `mss_academy_release_practice_v1:${id || "guest"}`;
export function loadReleasePractice(id?:string|null, storage?:StoragePort):ReleasePractice {
  try {return parseStancePractice(JSON.parse((storage??localStorage).getItem(releasePracticeKey(id))||"null"));} catch {return emptyStancePractice();}
}
export function saveReleasePractice(id:string|null|undefined,state:ReleasePractice,storage?:StoragePort):boolean {
  try {(storage??localStorage).setItem(releasePracticeKey(id),JSON.stringify(state));return true;} catch {return false;}
}
export function releasePracticeAdvice(ratings:readonly ReleaseRating[]):string {
  if(ratings.length!==RELEASE_BLOCKS.length)return "Termine les trois blocs pour obtenir ton bilan.";
  const min=Math.min(...ratings);
  if(min===3)return "Tes trois repères de lâcher sont jugés réguliers. Reproduis-les lors de ta prochaine séance.";
  return `Priorité : ${RELEASE_BLOCKS[ratings.indexOf(min as ReleaseRating)]!.title.toLowerCase()}. Reprends ce geste et ajuste un seul paramètre à la fois.`;
}
