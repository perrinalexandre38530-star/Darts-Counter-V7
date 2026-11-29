import type { AwenaRuntimeContext, AwenaReply } from './awena.types';
export type CoachSnapshot = { route: string; mode: string; title: string; situation: string; advice: string; detail: string };
let current: CoachSnapshot | undefined;
export function publishCoachSnapshot(snapshot: CoachSnapshot): () => void {
  current = snapshot;
  return () => { if (current === snapshot) current = undefined; };
}
export function answerCoachP16(question: string, context: AwenaRuntimeContext): AwenaReply | undefined {
  const s = current;
  if (!s || context.route?.replace(/ /g, '_') !== s.route || (context.sport && context.sport !== 'darts')) return;
  const q = question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 -]/g,' ').replace(/\s+/g,' ').trim();
  const topic = `coach-p16:${s.route}:${s.mode}`;
  const detail = q === `mss-coach-detail ${s.mode}` || (context.extra?.awenaKnowledgeTopic === topic && /^(oui|oui merci|plus de details|details)$/.test(q));
  if (!detail && !/^(quel est mon score|mon score|quelle est ma situation|situation actuelle|mon objectif actuel|quelle strategie|que me conseilles tu|comment gagner ma partie|que viser|quoi viser|ou viser|que dois je viser|quelle cible|conseil|un conseil|donne moi un conseil|que faire|ou en suis je|mon objectif|ma progression|pourquoi cette cible)$/.test(q)) return;
  return {modeId:s.mode, knowledgeTopic:topic, text:`## ${s.title}\n${s.situation}\n\n${s.advice}${detail ? `\n\n${s.detail}` : '\n\nVeux-tu davantage de détails ?'}`, actions:detail?[]:[{id:'coach-p16-detail',kind:'ask',label:'Oui, plus de détails',prompt:`MSS-COACH-DETAIL:${s.mode}`}]};
}
