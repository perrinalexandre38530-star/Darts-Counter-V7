import type {Tournament,TournamentMatch,TournamentStage} from './types';
import {computePoolStandings,normalizePoolStandingsRules,type PoolStandingsRules} from './poolStandings';
export type ClassificationStage=TournamentStage & {role:'classification';groupAssignments:string[][];sourceStageIndex:number;matchFormat:{bestOf:number;unit:'legs'|'sets'}};
export function classificationStages(tour:Tournament){return tour.stages.map((s,index)=>({s,index})).filter(x=>x.s.role==='classification') as {s:ClassificationStage;index:number}[];}
export function sourceRankings(tour:Tournament,matches:TournamentMatch[],index:number){
 const stage=tour.stages[index];if(!stage||stage.type!=='round_robin')throw new Error('Choisis une phase de poules ou de ligue.');
 const rows=matches.filter(m=>m.stageIndex===index&&(stage.role==='classification'?m.phase==='classification':m.phase!=='classification'&&m.phase!=='placement'));if(!rows.length||rows.some(m=>m.status!=='done'))throw new Error('Termine les rencontres de la phase source.');
 const groups=Array.from({length:Math.max(1,stage.groups||1)},(_,i)=>{const ms=rows.filter(m=>m.groupIndex===i);const ids=stage.groupAssignments?.[i]||[...new Set(ms.flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(id=>id&&!id.startsWith('__')))];return computePoolStandings(ids,ms,stage.standingsRules||tour.meta?.poolStandingsRules);});return groups;
}
export function addClassificationStage(tour:Tournament,matches:TournamentMatch[],cfg:{name:string;sourceStageIndex:number;minRank:number;maxRank:number;groups:number;rounds:1|2;bestOf:number;unit:'legs'|'sets';rules:PoolStandingsRules;manualIds?:string[]},stamp=Date.now()){
 const rankings=sourceRankings(tour,matches,cfg.sourceStageIndex);const available=new Set(rankings.flat().map(r=>r.id));
 if(!cfg.name.trim()||!Number.isInteger(cfg.minRank)||!Number.isInteger(cfg.maxRank)||cfg.minRank<1||cfg.maxRank<cfg.minRank)throw new Error('Nom ou rangs invalides.');
 const ids=cfg.manualIds||rankings.flatMap(r=>r.slice(cfg.minRank-1,cfg.maxRank).map(x=>x.id));
 if(ids.some(id=>!available.has(id))||new Set(ids).size!==ids.length)throw new Error('Participants invalides ou dupliqués.');
 if(!Number.isInteger(cfg.groups)||cfg.groups<1||ids.length<cfg.groups*2||![1,2].includes(cfg.rounds)||![1,3,5,7,9,11,13,15].includes(cfg.bestOf)||!['legs','sets'].includes(cfg.unit))throw new Error('Deux joueurs minimum par groupe et format valide requis.');
 const index=tour.stages.length; const buckets=Array.from({length:cfg.groups},()=>[] as string[]);ids.forEach((id,i)=>buckets[i%cfg.groups].push(id));
 const stage:ClassificationStage={id:`classification_${stamp}_${index}`,name:cfg.name.trim(),type:'round_robin',role:'classification',groups:cfg.groups,rounds:cfg.rounds,groupAssignments:buckets,sourceStageIndex:cfg.sourceStageIndex,standingsRules:normalizePoolStandingsRules(cfg.rules),matchFormat:{bestOf:cfg.bestOf,unit:cfg.unit}};
 const added:TournamentMatch[]=[];buckets.forEach((bucket,g)=>{const circle:(string|null)[]=[...bucket];if(circle.length%2)circle.push(null);const count=circle.length-1;for(let r=0;r<count;r++){for(let j=0;j<circle.length/2;j++){const a=circle[j],b=circle[circle.length-1-j];if(!a||!b)continue;for(let leg=0;leg<cfg.rounds;leg++)added.push({id:`${stage.id}_${g}_${r}_${j}_${leg}`,tournamentId:tour.id,stageIndex:index,groupIndex:g,roundIndex:r+leg*count,orderIndex:j,aPlayerId:leg?b:a,bPlayerId:leg?a:b,status:'pending',winnerId:null,phase:'classification',createdAt:stamp,updatedAt:stamp});}circle.splice(1,0,circle.pop()!);}});
 return {tournament:{...tour,stages:[...tour.stages,stage],status:'running' as const,updatedAt:stamp},matches:[...matches,...added]};
}
