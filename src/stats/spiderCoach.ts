import {spiderHistoryRows} from './spiderHistory';
import {spiderChallengeRanking, type SpiderChallengeId} from './spiderChallenge';
/** Advice from up to five comparable completed challenges, not from casual games. */
export function spiderCoach(records:any[],profile:any,id:SpiderChallengeId){
 const eligible=records.filter(r=>(r?.payload?.config?.challengeId??r?.summary?.spiderChallengeId)===id&&(r?.payload?.config?.participantMode??r?.summary?.spiderChallengeParticipant)==='players'&&(r?.summary?.players??r?.payload?.players??r?.players)?.length===1);
 if(!profile||!spiderChallengeRanking(eligible,[profile],id).length)return {kind:'start',games:0,bustRate:0,clearRate:0} as const;
 const rows=spiderHistoryRows(eligible,String(profile.id)).filter(r=>r.participant==='players'&&r.bull==='split'&&r.difficulty===(id==='expert'?'hard':'normal')&&r.out===(id==='precision'?'straight':'double')).slice(0,5);
 const visits=rows.reduce((s,r)=>s+r.visits,0),bustRate=visits?rows.reduce((s,r)=>s+r.busts,0)/visits:0,clearRate=rows.filter(r=>r.cleared>=(id==='precision'?4:8)).length/rows.length;
 const kind=bustRate>=.25?'bust':clearRate>=.8?'advance':id==='precision'?'precision':'double';
 return {kind,games:rows.length,bustRate,clearRate} as const;
}
