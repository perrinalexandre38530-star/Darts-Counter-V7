import type {Tournament,TournamentMatch} from './types';
export function canEditClassificationFixture(t:Tournament,m:TournamentMatch,ms:TournamentMatch[]){
 return m.phase==='classification'&&m.status==='pending'&&!m.startedAt&&!m.startedBy&&!m.sessionId&&!m.historyMatchId&&!m.winnerId&&!(m as any).resultData&&![m.scoreA,m.scoreB,m.legsA,m.legsB,m.setsA,m.setsB].some(v=>v!=null)&&!t.stages.some(s=>s.role==='classification'&&(s as any).sourceStageIndex===m.stageIndex)&&!ms.some(x=>x.id!==m.id&&[x.aFromMatchId,x.bFromMatchId,x.aFromLoserMatchId,x.bFromLoserMatchId,x.nextMatchId].includes(m.id))&&!m.nextMatchId;
}
export function editClassificationFixture(t:Tournament,ms:TournamentMatch[],id:string,a:string,b:string){
 const m=ms.find(x=>x.id===id);if(!m||!canEditClassificationFixture(t,m,ms))throw new Error('Rencontre protégée ou dépendante.');
 const stage=t.stages[m.stageIndex],group=stage?.groupAssignments?.[m.groupIndex??0]||[];
 if(a===b||!group.includes(a)||!group.includes(b))throw new Error('Choisis deux joueurs différents du même groupe.');
 const peers=ms.filter(x=>x.id!==id&&x.phase==='classification'&&x.stageIndex===m.stageIndex&&x.groupIndex===m.groupIndex);
 if(peers.some(x=>x.roundIndex===m.roundIndex&&[x.aPlayerId,x.bPlayerId].some(p=>p===a||p===b)))throw new Error('Un joueur dispute déjà une rencontre à ce tour.');
 if(peers.some(x=>x.aPlayerId===a&&x.bPlayerId===b||stage.rounds!==2&&x.aPlayerId===b&&x.bPlayerId===a))throw new Error('Cette confrontation existe déjà.');
 return ms.map(x=>x.id===id?{...x,aPlayerId:a,bPlayerId:b,updatedAt:Date.now()}:x);
}
export function deleteClassificationFixture(t:Tournament,ms:TournamentMatch[],id:string){
 const m=ms.find(x=>x.id===id);if(!m||!canEditClassificationFixture(t,m,ms))throw new Error('Rencontre protégée ou dépendante.');
 if(ms.filter(x=>x.phase==='classification'&&x.stageIndex===m.stageIndex).length<=1)throw new Error('La phase doit conserver au moins une rencontre.');
 return ms.filter(x=>x.id!==id);
}
