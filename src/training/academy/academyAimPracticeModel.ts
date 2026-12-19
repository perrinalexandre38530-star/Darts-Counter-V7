/** AIM uses the tested three-block reducer, with a separate persistence namespace. */
import { parseStancePractice, emptyStancePractice, type StancePractice, type StanceRating } from "./academyStancePracticeModel";
export { startStancePractice as startAimPractice, countStanceVisit as countAimVisit, rateStanceBlock as rateAimBlock, emptyStancePractice as emptyAimPractice, parseStancePractice as parseAimPractice } from "./academyStancePracticeModel";
export type AimPractice = StancePractice;
export type AimRating = StanceRating;
export const AIM_BLOCKS = [
  {title:"Repère visuel",image:0,instruction:"Lance trois volées vers une petite zone du simple 20. Fixe le même repère avant chaque fléchette."},
  {title:"Alignement",image:2,instruction:"Lance trois volées vers le simple 19. Retrouve un alignement naturel œil–fléchette–zone visée, sans forcer la tête."},
  {title:"Routine",image:5,instruction:"Lance trois volées : une fléchette vers le simple 20, une vers le simple 19, une vers le simple 20. Reprends ton repère visuel avant chaque lancer."},
] as const;
export const AIM_RATINGS = ["À travailler", "Assez régulier", "Régulier"] as const;
type StoragePort = Pick<Storage,"getItem"|"setItem">;
export const aimPracticeKey = (id?:string|null) => `mss_academy_aim_practice_v1:${id || "guest"}`;
export function loadAimPractice(id?:string|null, storage?:StoragePort):AimPractice {
  try {return parseStancePractice(JSON.parse((storage??localStorage).getItem(aimPracticeKey(id))||"null"));} catch {return emptyStancePractice();}
}
export function saveAimPractice(id:string|null|undefined,state:AimPractice,storage?:StoragePort):boolean {
  try {(storage??localStorage).setItem(aimPracticeKey(id),JSON.stringify(state));return true;} catch {return false;}
}
export function aimPracticeAdvice(ratings:readonly AimRating[]):string {
  if(ratings.length!==AIM_BLOCKS.length)return "Termine les trois blocs pour obtenir ton bilan.";
  const min=Math.min(...ratings);
  if(min===3)return "Tes trois repères de visée sont jugés réguliers. Reproduis-les lors de ta prochaine séance.";
  return `Priorité : ${AIM_BLOCKS[ratings.indexOf(min as AimRating)]!.title.toLowerCase()}. Reprends ce repère et ajuste un seul paramètre à la fois.`;
}
