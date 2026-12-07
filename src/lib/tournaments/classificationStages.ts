import type {Tournament,TournamentMatch,TournamentStage} from './types';
import {computePoolStandings,normalizePoolStandingsRules,type PoolStandingsRules} from './poolStandings';
export type ClassificationStage=TournamentStage & {role:'classification';groupAssignments:string[][];sourceStageIndex:number;matchFormat:{bestOf:number;unit:'legs'|'sets'}};
export function classificationStages(tour:Tournament){return (tour.stages||[]).map((s,index)=>({s,index})).filter(x=>x.s.role==='classification') as {s:ClassificationStage;index:number}[];}
export function sourceRankings(tour:Tournament,matches:TournamentMatch[],index:number){
 const stage=tour.stages[index];if(!stage||stage.type!=='round_robin')throw new Error('Choisis une phase de poules ou de ligue.');
 const rows=matches.filter(m=>m.stageIndex===index&&(stage.role==='classification'?m.phase==='classification':m.phase!=='classification'&&m.phase!=='placement'));if(!rows.length||rows.some(m=>m.status!=='done'))throw new Error('Termine les rencontres de la phase source.');
 const groups=Array.from({length:Math.max(1,stage.groups||1)},(_,i)=>{const ms=rows.filter(m=>m.groupIndex===i);const ids=stage.groupAssignments?.[i]||[...new Set(ms.flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(id=>id&&!id.startsWith('__')))];return computePoolStandings(ids,ms,stage.standingsRules||tour.meta?.poolStandingsRules,stage.carriedPoints);});return groups;
}
export function addClassificationStage(tour:Tournament,matches:TournamentMatch[],cfg:{name:string;sourceStageIndex:number;minRank:number;maxRank:number;groups:number;rounds:1|2;bestOf:number;unit:'legs'|'sets';rules:PoolStandingsRules;carryPercent?:number;manualIds?:string[];replace?:'ko'|'repechage'},stamp=Date.now()){
 const rankings=sourceRankings(tour,matches,cfg.sourceStageIndex);const available=new Set(rankings.flat().map(r=>r.id));
 if(!cfg.name.trim()||!Number.isInteger(cfg.minRank)||!Number.isInteger(cfg.maxRank)||cfg.minRank<1||cfg.maxRank<cfg.minRank)throw new Error('Nom ou rangs invalides.');
 const ids=cfg.manualIds||rankings.flatMap(r=>r.slice(cfg.minRank-1,cfg.maxRank).map(x=>x.id));
 if(ids.some(id=>!available.has(id))||new Set(ids).size!==ids.length)throw new Error('Participants invalides ou dupliqués.');
 if(!Number.isInteger(cfg.groups)||cfg.groups<1||ids.length<cfg.groups*2||![1,2].includes(cfg.rounds)||![1,3,5,7,9,11,13,15].includes(cfg.bestOf)||!['legs','sets'].includes(cfg.unit))throw new Error('Deux joueurs minimum par groupe et format valide requis.');
 const index=tour.stages.length; const buckets=Array.from({length:cfg.groups},()=>[] as string[]);ids.forEach((id,i)=>buckets[i%cfg.groups].push(id));
 const carryPercent=cfg.carryPercent??0;
 if(!Number.isInteger(carryPercent)||carryPercent<0||carryPercent>100)throw new Error('Report de points : 0 à 100 % requis.');
 const carriedPoints=Object.fromEntries(rankings.flat().filter(r=>ids.includes(r.id)).map(r=>[r.id,Math.round(r.points*carryPercent)/100]));
 const stage:ClassificationStage={id:`classification_${stamp}_${index}`,name:cfg.name.trim(),type:'round_robin',role:'classification',groups:cfg.groups,rounds:cfg.rounds,groupAssignments:buckets,sourceStageIndex:cfg.sourceStageIndex,carryPercent,carriedPoints,standingsRules:normalizePoolStandingsRules(cfg.rules),matchFormat:{bestOf:cfg.bestOf,unit:cfg.unit}};
 const added:TournamentMatch[]=[];buckets.forEach((bucket,g)=>{const circle:(string|null)[]=[...bucket];if(circle.length%2)circle.push(null);const count=circle.length-1;for(let r=0;r<count;r++){for(let j=0;j<circle.length/2;j++){const a=circle[j],b=circle[circle.length-1-j];if(!a||!b)continue;for(let leg=0;leg<cfg.rounds;leg++)added.push({id:`${stage.id}_${g}_${r}_${j}_${leg}`,tournamentId:tour.id,stageIndex:index,groupIndex:g,roundIndex:r+leg*count,orderIndex:j,aPlayerId:leg?b:a,bPlayerId:leg?a:b,status:'pending',winnerId:null,phase:'classification',createdAt:stamp,updatedAt:stamp});}circle.splice(1,0,circle.pop()!);}});
 let retained=matches; let nextTour=tour;
 if(cfg.replace){
  const target=cfg.replace;
  if(tour.viewKind!=='groups_ko'||cfg.sourceStageIndex!==0)throw new Error('Remplacement réservé aux tableaux issus des qualifications initiales.');
  if(tour.meta?.replacedClassificationPhases?.[target])throw new Error('Ce tableau a déjà été remplacé.');
  if(tour.repechage?.enabled&&tour.repechage.reentryFromMain==='first_round')throw new Error('Désactive le repêchage des perdants de la phase finale avant le remplacement.');
  const removed=matches.filter(m=>m.phase===target||(m.phase==='placement'&&(m.placementPhase||'ko')===target));
  if(!removed.some(m=>m.phase===target))throw new Error('Aucun tableau à remplacer.');
  const real=(id:string)=>!!id&&!id.startsWith('__');
  if(removed.some(m=>m.status==='playing'||String(m.status)==='running'||m.startedAt||m.sessionId||m.historyMatchId||(m as any).resultData||(m.status==='done'&&real(m.aPlayerId)&&real(m.bPlayerId))))throw new Error('Ce tableau contient une rencontre commencée ou jouée. Aucun résultat ne sera supprimé.');
  const removedIds=new Set(removed.map(m=>m.id));
  retained=matches.filter(m=>!removedIds.has(m.id));
  if(retained.some(m=>[m.nextMatchId,m.aFromMatchId,m.bFromMatchId,m.aFromLoserMatchId,m.bFromLoserMatchId].some(id=>id&&removedIds.has(id))))throw new Error('Une autre phase dépend de ce tableau.');
  nextTour={...tour,meta:{...tour.meta,replacedClassificationPhases:{...tour.meta?.replacedClassificationPhases,[target]:stage.id}},...(target==='repechage'?{repechage:{...tour.repechage,enabled:false}}:{})};
 }
 return {tournament:{...nextTour,stages:[...tour.stages,stage],status:'running' as const,updatedAt:stamp},matches:[...retained,...added]};
}
