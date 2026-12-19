/** GRIP uses the tested three-block reducer, with a separate persistence namespace. */
import { parseStancePractice, emptyStancePractice, type StancePractice, type StanceRating } from "./academyStancePracticeModel";
export { startStancePractice as startGripPractice, countStanceVisit as countGripVisit, rateStanceBlock as rateGripBlock, emptyStancePractice as emptyGripPractice, parseStancePractice as parseGripPractice } from "./academyStancePracticeModel";
export type GripPractice = StancePractice;
export type GripRating = StanceRating;
export const GRIP_BLOCKS = [
  {title:"Contact",image:1,instruction:"Lance trois volées sur le simple 20. Retrouve la même zone du barrel et les mêmes points de contact avant chaque lancer."},
  {title:"Pression",image:3,instruction:"Lance trois volées sur le simple 20. Garde une pression confortable et suffisante, sans serrer davantage après un raté."},
  {title:"Régularité",image:5,instruction:"Lance trois volées sur le simple 20. Reconstitue ta prise à chaque fléchette et observe la sensation du lâcher."},
] as const;
export const GRIP_RATINGS = ["À travailler", "Assez régulier", "Régulier"] as const;
type StoragePort = Pick<Storage,"getItem"|"setItem">;
export const gripPracticeKey = (id?:string|null) => `mss_academy_grip_practice_v1:${id || "guest"}`;
export function loadGripPractice(id?:string|null, storage?:StoragePort):GripPractice {
  try {return parseStancePractice(JSON.parse((storage??localStorage).getItem(gripPracticeKey(id))||"null"));} catch {return emptyStancePractice();}
}
export function saveGripPractice(id:string|null|undefined,state:GripPractice,storage?:StoragePort):boolean {
  try {(storage??localStorage).setItem(gripPracticeKey(id),JSON.stringify(state));return true;} catch {return false;}
}
export function gripPracticeAdvice(ratings:readonly GripRating[]):string {
  if(ratings.length!==GRIP_BLOCKS.length)return "Termine les trois blocs pour obtenir ton bilan.";
  const min=Math.min(...ratings);
  if(min===3)return "Tes trois repères de prise sont jugés réguliers. Reproduis-les lors de ta prochaine séance.";
  return `Priorité : ${GRIP_BLOCKS[ratings.indexOf(min as GripRating)]!.title.toLowerCase()}. Reprends ce repère et ajuste un seul paramètre à la fois.`;
}
