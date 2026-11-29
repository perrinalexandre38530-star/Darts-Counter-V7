import type { AwenaReply, AwenaRuntimeContext } from './awena.types';
export type TrainingCoachState = {
  id:string; title:string; session:string; target:string; objective:string;
  darts:number; score:string; performance:number|null; goal?:number;
  final:boolean; rules:readonly string[]; format:string; next:string;
  previous:number|null; exact:number; misses:number; unknown:number;
  compareSets?:()=>{summary:string;detail:string};
};
let read: (()=>TrainingCoachState)|undefined;
export function publishTrainingCoach(source:()=>TrainingCoachState):()=>void {
  read=source; return ()=>{if(read===source)read=undefined;};
}
const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 -]/g,' ').replace(/\s+/g,' ').trim();
export function answerTrainingCoach(question:string,context:AwenaRuntimeContext):AwenaReply|undefined {
  if(!read || context.route?.replace(/ /g,'_')!=='training_mode' || (context.sport&&context.sport!=='darts'))return;
  const q=norm(question);
  const token=/^MSS-COACH-DETAIL:(training-(?:rules|advice|dartsets)):(\w[\w-]*)$/i.exec(question);
  const follow=/^(oui|oui merci|plus de details|details|toutes les regles)$/.test(q);
  const rules=/^(regles|les regles|quelles sont les regles|quelles sont les regles de mon exercice|but du jeu|but de l exercice|regles de mon exercice|explique cet exercice|regles detaillees)$/.test(q);
  const advice=/^(conseil|un conseil|donne moi un conseil|que viser|quoi viser|ou viser|que dois je viser|quelle cible|que faire|ou en suis je|mon objectif|mon objectif actuel|ma progression|mon score|quel est mon score|quelle est ma situation|situation actuelle|quelle strategie|que me conseilles tu|pourquoi cette cible|analyse ma performance|ma performance)$/.test(q);
  const compare=/^(compare mes dartsets|comparaison des dartsets|comparaison dartsets|mes dartsets|quel dartset|compare mes flechettes)$/.test(q);
  if(!token&&!follow&&!rules&&!advice&&!compare)return;
  const s=read();
  const key=`${s.id}-${s.session}`.replace(/[^a-z0-9_-]/gi,'-').toLowerCase();
  const prefix='training-coach:';
  const prior=String(context.extra?.awenaKnowledgeTopic||'');
  const kind=token?token[1].slice(9):follow?prior===`${prefix}rules:${key}`?'rules':prior===`${prefix}advice:${key}`?'advice':prior===`${prefix}dartsets:${key}`?'dartsets':'':compare?'dartsets':rules?'rules':'advice';
  if(!kind||(token&&token[2]!==key))return;
  const full=!!token||follow||q==='regles detaillees';
  const topic=`${prefix}${kind}:${key}`;
  if(kind==='dartsets') {
    if(!s.compareSets)return;
    const comparison=s.compareSets();
    return {knowledgeTopic:topic,text:`## ${s.title} · DARTSETS\n${comparison.summary}${full?`\n\n${comparison.detail}`:'\n\nVeux-tu davantage de détails ?'}`,actions:full?[]:[{id:'training-dartsets-detail',kind:'ask',label:'Oui, plus de détails',prompt:`MSS-COACH-DETAIL:training-dartsets:${key}`}]};
  }
  const situation=[s.final?'Séance terminée.':s.target?`Objectif affiché : ${s.target}.`:'Suis l’objectif affiché.',`${s.darts} fléchette(s) enregistrée(s).`,s.score,s.performance!==null?`Performance ${s.final?'finale':'provisoire'} : ${s.performance}/100.`:''].filter(Boolean).join(' ');
  const coaching=s.final?'Consulte ton résultat et compare-le à tes séances du même exercice.':s.exact>=6&&s.misses/s.exact>=.5?'Sur les impacts identifiés, au moins la moitié sont des MISS. Stabilise ton geste avant de chercher à accélérer.':s.target?`Concentre-toi sur ${s.target}, en respectant les contraintes de cet exercice.`:'Respecte la consigne affichée et privilégie un geste régulier.';
  const detail=[`Format : ${s.format}.`,...s.rules.map(r=>`- ${r}`),s.next?`Progression : ${s.next}.`:'',kind==='advice'&&s.exact?`Impacts identifiés : ${s.exact}, dont ${s.misses} MISS. Une touche hors cible n’est pas forcément un MISS.`:'',kind==='advice'&&s.unknown?`${s.unknown} fléchette(s) sans impact individuel exploitable : aucune précision déduite de ces scores.`:'',kind==='advice'&&s.goal!==undefined?`Objectif de performance du programme : ${s.goal}/100.`:'',kind==='advice'&&s.previous!==null?`Dernière performance enregistrée pour cet exercice : ${s.previous}/100.${s.final&&s.performance!==null?` Écart : ${s.performance-s.previous} point(s).`:' La performance en cours n’est pas un résultat final.'}`:''].filter(Boolean).join('\n');
  return {knowledgeTopic:topic,text:`## ${s.title}\n${kind==='rules'?s.objective:`${situation}\n\n${coaching}`}${full?`\n\n${detail}`:'\n\nVeux-tu davantage de détails ?'}`,actions:full?[]:[{id:'training-coach-detail',kind:'ask',label:'Oui, plus de détails',prompt:`MSS-COACH-DETAIL:training-${kind}:${key}`}]};
}
