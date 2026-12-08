import {spiderHistoryRows, type SpiderHistoryRow} from './spiderHistory';
/** Same sporting tie-break as the public spider-v1 leaderboard. */
export function compareSpiderChallenge(a:SpiderHistoryRow,b:SpiderHistoryRow){
 const rate=(r:SpiderHistoryRow)=>r.visits&&r.successVisits!==null?100*r.successVisits/r.visits:0;
 return b.score-a.score||rate(b)-rate(a)||b.bestCombo-a.bestCombo||a.darts-b.darts;
}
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
 return profiles.filter(p=>p?.id&&!p.isBot&&!p.bot&&!p.botLevel&&p.type!=='bot'&&p.kind!=='bot').flatMap(p=>{
 const rows=spiderHistoryRows(eligible,String(p.id)).filter(r=>r.participant==='players'&&r.difficulty===preset.difficulty&&r.out===preset.outRule&&r.bull==='split');
 const best=rows.slice().sort((a,b)=>compareSpiderChallenge(a,b)||a.date-b.date||a.id.localeCompare(b.id))[0];
 return best?[{id:String(p.id),name:String(p.name||p.displayName||'—'),games:rows.length,achieved:rows.filter(r=>r.cleared>=preset.goal).length,best}]:[];
 }).sort((a,b)=>compareSpiderChallenge(a.best,b.best)||a.best.date-b.best.date||a.id.localeCompare(b.id));
}
