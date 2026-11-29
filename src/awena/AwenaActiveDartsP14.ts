import type { AwenaRuntimeContext, AwenaReply } from './awena.types';
export type DartsRulesSnapshot = { route: string; mode: string; title: string; summary: string; lines: string[] };
let current: DartsRulesSnapshot | undefined;
export function publishDartsRules(value: DartsRulesSnapshot): () => void {
  current = value;
  return () => { if (current === value) current = undefined; };
}
export const yn = (value: boolean) => value ? 'activé' : 'désactivé';
export const entryExit = (value: string) => ({simple:'libre',single:'libre',double:'double obligatoire',master:'double ou triple (Master)'} as Record<string,string>)[value] ?? value;
export const formatVictory = (value: string, count: number) => `${value === 'best_of' ? 'Best of' : value === 'first_to' ? 'First to' : value} ${count}`;
export function answerActiveDarts(question: string, context: AwenaRuntimeContext, detail: (id: string) => string | undefined): AwenaReply | undefined {
  const a = current;
  if (!a || String(context.route || '').replace(/ /g,'_') !== a.route || (context.sport && context.sport !== 'darts')) return;
  const q = question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[?!.,']/g,' ').replace(/\s+/g,' ').trim();
  const token = `MSS-ACTIVE-DETAIL:${a.route}:${a.mode}`;
  const topic = `active-darts:${a.route}:${a.mode}`;
  const full = question.toLowerCase() === token.toLowerCase() || (context.extra?.awenaKnowledgeTopic === topic && /^(oui|oui merci|details|plus de details|vas y)$/.test(q));
  const direct = /^(?:(?:quelles sont|explique moi|donne moi|rappelle moi) )?(?:les )?(?:regles|regles du jeu|regles de ma partie|regles de cette partie|regles actuelles|configuration|ma configuration|mes reglages|mes parametres|parametres|but du jeu|objectif du jeu|principe du jeu)(?: en detail| detaillees)?$/.test(q);
  if (!full && !direct) return;
  if (context.extra?.awenaModeTopic && context.mode && context.mode !== a.mode) return;
  const expanded = full || /detail/.test(q);
  const general = expanded ? detail(a.mode) : undefined;
  return { modeId:a.mode, knowledgeTopic:topic, text: expanded ? `## ${a.title} — RÉGLAGES ACTUELS\n${a.lines.map(x=>`- ${x}`).join('\n')}${general ? `\n\n## RÈGLES GÉNÉRALES (les réglages ci-dessus priment)\n${general}` : ''}` : `## ${a.title}\n${a.summary}\n\nVeux-tu connaître les règles en détail ?`, actions: expanded ? [] : [{id:'active-darts-detail',kind:'ask',label:'Oui, toutes les règles',prompt:token}] };
}
