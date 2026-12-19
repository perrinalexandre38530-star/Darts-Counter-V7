/** FOLLOW uses the tested three-block reducer, with a separate persistence namespace. */
import { parseStancePractice, emptyStancePractice, type StancePractice, type StanceRating } from "./academyStancePracticeModel";
export { startStancePractice as startFollowPractice, countStanceVisit as countFollowVisit, rateStanceBlock as rateFollowBlock, emptyStancePractice as emptyFollowPractice, parseStancePractice as parseFollowPractice } from "./academyStancePracticeModel";
export type FollowPractice = StancePractice;
export type FollowRating = StanceRating;
export const FOLLOW_BLOCKS = [
 {title:"Continuité",image:0,instruction:"Lance trois volées sans freiner volontairement le bras au moment du lâcher."},
 {title:"Relâchement",image:2,instruction:"Lance trois volées en laissant la main se détendre naturellement après la libération."},
 {title:"Routine",image:5,instruction:"Lance trois volées en gardant les appuis et une fin de geste confortable. Évalue tes sensations plutôt que le score."},
] as const;
export const FOLLOW_RATINGS = ["À travailler", "Assez régulier", "Régulier"] as const;
type StoragePort = Pick<Storage,"getItem"|"setItem">;
export const followPracticeKey = (id?:string|null) => `mss_academy_follow_practice_v1:${id || "guest"}`;
export function loadFollowPractice(id?:string|null, storage?:StoragePort):FollowPractice {
  try {return parseStancePractice(JSON.parse((storage??localStorage).getItem(followPracticeKey(id))||"null"));} catch {return emptyStancePractice();}
}
export function saveFollowPractice(id:string|null|undefined,state:FollowPractice,storage?:StoragePort):boolean {
  try {(storage??localStorage).setItem(followPracticeKey(id),JSON.stringify(state));return true;} catch {return false;}
}
export function followPracticeAdvice(ratings:readonly FollowRating[]):string {
  if(ratings.length!==FOLLOW_BLOCKS.length)return "Termine les trois blocs pour obtenir ton bilan.";
  const min=Math.min(...ratings);
  if(min===3)return "Tes trois repères d’accompagnement sont jugés réguliers. Reproduis-les lors de ta prochaine séance.";
  return `Priorité : ${FOLLOW_BLOCKS[ratings.indexOf(min as FollowRating)]!.title.toLowerCase()}. Reprends ce geste et ajuste un seul paramètre à la fois.`;
}
