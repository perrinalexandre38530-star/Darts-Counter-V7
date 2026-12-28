import { androidOptionalMedia } from "../../lib/androidOptionalMedia";
export function bodyGuideLocale(lang:string):"fr"|"es"|"en" {
 const code=lang.toLowerCase().split(/[-_]/)[0];
 return code==="fr"||code==="es"?code:"en";
}
export function bodyGuideAsset(lang:string,asset:number|"guide.pdf"):string {
 return androidOptionalMedia(`/awena/academy/body-v5/${bodyGuideLocale(lang)}/${typeof asset==="number"?`${asset}.webp`:asset}`);
}
export const bodyGuideLabels={
 fr:{title:"Le corps du joueur",sections:["Préparation","Posture","Bras et articulations","Respiration et récupération","Résumé interactif"],items:["Échauffement","Posture","Pauses","Eau"],prep:"PRÉPARATION"},
 en:{title:"The darts player's body",sections:["Preparation","Stance","Arm and joints","Breathing and recovery","Interactive summary"],items:["Warm-up","Stance","Breaks","Water"],prep:"PREPARATION"},
 es:{title:"El cuerpo del jugador",sections:["Preparación","Postura","Brazo y articulaciones","Respiración y recuperación","Resumen interactivo"],items:["Calentamiento","Postura","Pausas","Agua"],prep:"PREPARACIÓN"},
};
