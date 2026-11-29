import type { AwenaReply, AwenaRuntimeContext } from './awena.types';
export type P19Snapshot = {route:string; sport:string; key:string; title:string; situation:string; advice:string; detail:string};
const sources = new Map<string,()=>P19Snapshot>();
export function publishP19(route:string, read:()=>P19Snapshot):()=>void {
  sources.set(route,read); return ()=>{if(sources.get(route)===read)sources.delete(route);};
}
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 -]/g,' ').replace(/\s+/g,' ').trim();
export function answerCoachP19(question:string, ctx:AwenaRuntimeContext):AwenaReply|undefined {
  const route=ctx.route?.replace(/ /g,'_')||''; const read=sources.get(route); if(!read)return;
  const q=norm(question), token=/^MSS-COACH-DETAIL:p19:([a-z0-9_-]+)$/i.exec(question);
  const follow=/^(oui|oui merci|plus de details|details)$/.test(q);
  const ask=/^(conseil|un conseil|donne moi un conseil|que viser|quoi viser|ou viser|que dois je viser|quelle cible|que faire|ou en suis je|mon objectif|mon objectif actuel|ma progression|mon score|quel est mon score|quelle est ma situation|situation actuelle|quelle strategie|que me conseilles tu|pourquoi cette cible|pourquoi cette penalite|pourquoi je perds une vie|pourquoi ce bonus|qui sert|a qui de servir)$/.test(q);
  if(!token&&!follow&&!ask)return;
  const s=read(); if(s.route!==route || (ctx.sport&&ctx.sport!==s.sport))return;
  const key=`${route}-${s.key}`.toLowerCase().replace(/[^a-z0-9_-]/g,'-'); const topic=`coach-p19:${key}`;
  if(token&&token[1]!==key || follow&&ctx.extra?.awenaKnowledgeTopic!==topic)return;
  const full=!!token||follow;
  return {knowledgeTopic:topic,text:`## ${s.title}\n${s.situation}\n\n${s.advice}${full?`\n\n${s.detail}`:'\n\nVeux-tu davantage de détails ?'}`,actions:full?[]:[{id:'coach-p19-detail',kind:'ask',label:'Oui, plus de détails',prompt:`MSS-COACH-DETAIL:p19:${key}`} ]};
}
export type SetComparison = {id:string;key?:string;name:string;sessions:number;measuredCount:number;average:number|null;best:{score:number}|null};
export function summarizeDartSets(sets:readonly SetComparison[], active?:{id:string;name:string;key?:string}|null):{summary:string;detail:string} {
  const measured=sets.filter(s=>s.measuredCount>0&&s.average!==null);
  const summary=active?`DartSet actuel : ${active.name}. ${measured.length} matériel(s) avec une performance mesurée pour cet exercice.`:`${measured.length} matériel(s) avec une performance mesurée pour cet exercice.`;
  const detail=sets.map(s=>`- ${s.name}${(active?.key ? s.key===active.key : s.id===active?.id)?' (actuel)':''} : ${s.sessions} séance(s), ${s.measuredCount} mesurée(s), moyenne des 5 dernières au maximum : ${s.average===null?'indisponible':`${s.average}/100`}, record : ${s.best?`${s.best.score}/100`:'indisponible'}.`).join('\n');
  return {summary,detail:`${detail||'Aucune séance antérieure attribuée à un DartSet.'}\n\nLes séances sans matériel renseigné sont exclues. Compare à exercice identique et sur plusieurs séances ; ces écarts ne prouvent pas un effet causal du matériel.`};
}
