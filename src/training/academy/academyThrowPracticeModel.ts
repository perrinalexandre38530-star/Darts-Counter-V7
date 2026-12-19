/** THROW uses the tested three-block reducer, with a separate persistence namespace. */
import { parseStancePractice, emptyStancePractice, type StancePractice, type StanceRating } from "./academyStancePracticeModel";
export { startStancePractice as startThrowPractice, countStanceVisit as countThrowVisit, rateStanceBlock as rateThrowBlock, emptyStancePractice as emptyThrowPractice, parseStancePractice as parseThrowPractice } from "./academyStancePracticeModel";
export type ThrowPractice = StancePractice;
export type ThrowRating = StanceRating;
export const THROW_BLOCKS = [
  {title:"Coude",image:1,instruction:"Lance trois volées vers un grand simple. Observe si le coude reste un repère stable pendant la préparation, sans le bloquer."},
  {title:"Fluidité",image:2,instruction:"Lance trois volées à un rythme confortable. Laisse l’avant-bras revenir puis avancer sans à-coup ; ne force pas la vitesse."},
  {title:"Répétition",image:5,instruction:"Lance trois volées en répétant la même préparation et le même rythme. Retrouve tes appuis entre les volées."},
] as const;
export const THROW_RATINGS = ["À travailler", "Assez régulier", "Régulier"] as const;
type StoragePort = Pick<Storage,"getItem"|"setItem">;
export const throwPracticeKey = (id?:string|null) => `mss_academy_throw_practice_v1:${id || "guest"}`;
export function loadThrowPractice(id?:string|null, storage?:StoragePort):ThrowPractice {
  try {return parseStancePractice(JSON.parse((storage??localStorage).getItem(throwPracticeKey(id))||"null"));} catch {return emptyStancePractice();}
}
export function saveThrowPractice(id:string|null|undefined,state:ThrowPractice,storage?:StoragePort):boolean {
  try {(storage??localStorage).setItem(throwPracticeKey(id),JSON.stringify(state));return true;} catch {return false;}
}
export function throwPracticeAdvice(ratings:readonly ThrowRating[]):string {
  if(ratings.length!==THROW_BLOCKS.length)return "Termine les trois blocs pour obtenir ton bilan.";
  const min=Math.min(...ratings);
  if(min===3)return "Tes trois repères de lancer sont jugés réguliers. Reproduis-les lors de ta prochaine séance.";
  return `Priorité : ${THROW_BLOCKS[ratings.indexOf(min as ThrowRating)]!.title.toLowerCase()}. Reprends ce geste et ajuste un seul paramètre à la fois.`;
}
