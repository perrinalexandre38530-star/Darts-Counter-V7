import {spiderHistoryRows} from './spiderHistory';
export const SPIDER_CHALLENGES = [
 {id:'precision', difficulty:'normal',outRule:'straight',goal:4},
 {id:'double',difficulty:'normal',outRule:'double',goal:8},
 {id:'expert',difficulty:'hard',outRule:'double',goal:8},
] as const;
export type SpiderChallengeId=typeof SPIDER_CHALLENGES[number]['id'];
export function spiderChallengePreset(id:unknown){return SPIDER_CHALLENGES.find(p=>p.id===id);}
export function spiderChallengeRanking(records:any[],profiles:any[],id:SpiderChallengeId){
 const preset=spiderChallengePreset(id); if(!preset)return [];
 const eligible=records.filter(r=>(r?.payload?.config?.challengeId??r?.summary?.spiderChallengeId)===id && (r?.payload?.config?.participantMode??r?.summary?.spiderChallengeParticipant)==='players' && (r?.summary?.players??r?.payload?.players??r?.players)?.length===1);
 return profiles.filter(p=>p?.id&&!p.isBot&&!p.bot&&!p.botLevel).flatMap(p=>{
 const rows=spiderHistoryRows(eligible,String(p.id)).filter(r=>r.participant==='players'&&r.difficulty===preset.difficulty&&r.out===preset.outRule&&r.bull==='split');
 const best=rows.slice().sort((a,b)=>b.score-a.score||b.cleared-a.cleared||a.rounds-b.rounds)[0];
 return best?[{id:String(p.id),name:String(p.name||p.displayName||'—'),games:rows.length,achieved:rows.filter(r=>r.cleared>=preset.goal).length,best}]:[];
 }).sort((a,b)=>b.best.score-a.best.score||b.best.cleared-a.best.cleared||a.best.rounds-b.best.rounds||a.id.localeCompare(b.id));
}
