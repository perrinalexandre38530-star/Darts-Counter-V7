import type { AwenaRuntimeContext, AwenaReply } from './awena.types';
type Snapshot = {route:string; mode:string; summary:string; advice:string};
let active: Snapshot | undefined;
export function publishCoach(snapshot: Snapshot): () => void {
  active = snapshot;
  return () => { if(active === snapshot) active = undefined; };
}
export function answerCoach(question:string, context:AwenaRuntimeContext): AwenaReply | undefined {
  const a=active;
  if(!a || context.route?.replace(/ /g,'_') !== a.route || (context.sport && context.sport !== 'darts')) return;
  const q=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[?!.,']/g,' ').replace(/\s+/g,' ').trim();
  const situation=/^(?:quel est mon score|ou en suis je|quelle est ma situation|mon objectif actuel|mon score|situation actuelle)$/.test(q);
  const advice=/^(?:conseil|un conseil|donne moi un conseil|que viser|quoi viser|que faire|quelle strategie|que me conseilles tu|comment gagner ma partie)$/.test(q);
  if(!situation && !advice) return;
  return {modeId:a.mode,text:`${a.summary}${advice ? `\n\n${a.advice}` : ''}`};
}
export function cricketCoach(score:number, closed:number, total:number, team:boolean): Pick<Snapshot,'summary'|'advice'> {
  return {summary:`Score affiché : ${score} points. Objectifs fermés : ${closed}/${total}.`,advice:team ? 'Tiens compte des marques et du score de ton équipe. Vérifie les cibles encore ouvertes avant de lancer.' : closed < total ? 'Privilégie les objectifs encore ouverts. Selon le scoring choisi, vérifie aussi si tu dois marquer ou éviter des points avant de fermer le dernier objectif.' : 'Tous tes objectifs sont fermés. Vérifie la condition de score et les objectifs adverses : fermer seul ne garantit pas la victoire dans toutes les variantes.'};
}
export function killerCoach(number:number,lives:number,phase:string,darts:number,assign:boolean): Pick<Snapshot,'summary'|'advice'> {
  return {summary:`Secteur : ${number || 'à attribuer'}. Vies : ${lives}. Fléchettes restantes : ${darts}.`,advice:assign || phase==='SELECT' ? 'Termine d’abord l’attribution des secteurs selon la configuration.' : phase==='ACTIVE' ? 'Vise un secteur adverse autorisé. Vérifie les boucliers, les équipes et les pénalités avant de viser ton propre numéro.' : 'Concentre-toi sur ton propre secteur pour atteindre la condition d’activation Killer sélectionnée.'};
}
