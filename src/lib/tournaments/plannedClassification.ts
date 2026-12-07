import type {Tournament,TournamentMatch} from './types';
import {normalizePoolStandingsRules} from './poolStandings';
import {addClassificationStage,sourceRankings} from './classificationStages';
export type PlannedClassification = Omit<Parameters<typeof addClassificationStage>[2],'sourceStageIndex'|'manualIds'> & {sourceStageIndex?:number};
export function validateClassificationPlans(plans:PlannedClassification[], sizes:number[], consolation:boolean, reentry:boolean):string {
 const targets=new Set<string>();
 for(const p of plans){
  if(!Number.isInteger(p.carryPercent??0)||(p.carryPercent??0)<0||(p.carryPercent??0)>100)return 'Report de points : 0 à 100 % requis.';
  if(!p.name.trim()||!Number.isInteger(p.minRank)||!Number.isInteger(p.maxRank)||p.minRank<1||p.maxRank<p.minRank||p.maxRank>Math.max(0,...sizes))return 'Nom ou rangs invalides.';
  const count=sizes.reduce((n,s)=>n+Math.max(0,Math.min(s,p.maxRank)-p.minRank+1),0);
  if(!Number.isInteger(p.groups)||p.groups<1||count<2*p.groups||![1,2].includes(p.rounds)||![1,3,5,7,9,11,13,15].includes(p.bestOf)||!['legs','sets'].includes(p.unit))return 'Participants insuffisants ou format invalide.';
  if(p.replace){if(targets.has(p.replace))return 'Un tableau ne peut être remplacé deux fois.';targets.add(p.replace);if(p.replace==='repechage'&&!consolation)return 'Active la consolante à remplacer.';if(reentry)return 'Désactive le repêchage des perdants de phase finale.';}
 }
 return '';
}
export function activateClassificationPlans(tournament:Tournament,matches:TournamentMatch[],stamp=Date.now(),readyOnly=false){
 const plans:PlannedClassification[]=tournament.meta?.plannedClassificationStages||[];
 if(!plans.length){if(readyOnly)return {tournament,matches};throw new Error('Aucune phase planifiée.');}
 let result={tournament,matches};const waiting:PlannedClassification[]=[];
 for(const p of plans){
  const source=p.sourceStageIndex??0;
  let ranks:ReturnType<typeof sourceRankings>;
  try{ranks=sourceRankings(tournament,matches,source);}catch(e){if(readyOnly){waiting.push(p);continue;}throw e;}
  if(source!==0&&p.replace)throw new Error('Remplacement réservé aux qualifications initiales.');
  const error=validateClassificationPlans([p],ranks.map(r=>r.length),!!tournament.repechage?.enabled,tournament.repechage?.reentryFromMain==='first_round');if(error)throw new Error(error);
  result=addClassificationStage(result.tournament,result.matches,{...p,sourceStageIndex:source},stamp);
 }
 if(waiting.length===plans.length)return result;
 return {...result,tournament:{...result.tournament,meta:{...result.tournament.meta,plannedClassificationStages:waiting}}};
}
export function autoClassificationPlans(tournament:Tournament,matches:TournamentMatch[]){
 if(tournament.meta?.classificationAuto===false)return {tournament,matches};
 return activateClassificationPlans(tournament,matches,Date.now(),true);
}
export function saveClassificationPlans(tournament:Tournament,matches:TournamentMatch[],plans:PlannedClassification[],automatic:boolean){
 const targets=new Set<string>();
 for(const p of plans){
  const source=p.sourceStageIndex??0,stage=tournament.stages[source];
  if(!stage||stage.type!=='round_robin'||(p.replace&&source!==0))throw new Error('Phase source invalide.');
  const sizes=stage.groupAssignments?.map(g=>g.length)||Array.from({length:stage.groups||1},(_,i)=>new Set(matches.filter(m=>m.stageIndex===source&&m.groupIndex===i).flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(id=>id&&!id.startsWith('__'))).size);
  const error=validateClassificationPlans([p],sizes,!!tournament.repechage?.enabled,tournament.repechage?.reentryFromMain==='first_round');if(error)throw new Error(error);
  if(p.replace){if(targets.has(p.replace)||tournament.meta?.replacedClassificationPhases?.[p.replace])throw new Error('Tableau déjà réservé ou remplacé.');targets.add(p.replace);}
 }
 return {tournament:{...tournament,updatedAt:Date.now(),meta:{...tournament.meta,plannedClassificationStages:plans,classificationAuto:automatic}},matches};
}

/** Edit a generated phase without changing fixture identities or past scores. */
export function editGeneratedClassification(tournament:Tournament,matches:TournamentMatch[],index:number,patch:{name:string;bestOf:number;unit:'legs'|'sets';rules:PlannedClassification['rules']}){
 const stage=tournament.stages[index];if(!stage||stage.role!=='classification')throw new Error('Phase inconnue.');
 if(!patch.name.trim()||![1,3,5,7,9,11,13,15].includes(patch.bestOf)||!['legs','sets'].includes(patch.unit))throw new Error('Nom ou format invalide.');
 const current=stage as typeof stage & {matchFormat:{bestOf:number;unit:'legs'|'sets'};sourceStageIndex:number};
 const formatChanged=current.matchFormat.bestOf!==patch.bestOf||current.matchFormat.unit!==patch.unit;
 const rules=normalizePoolStandingsRules(patch.rules);
 const rulesChanged=JSON.stringify(stage.standingsRules)!==JSON.stringify(rules);
 if(formatChanged&&matches.some(m=>m.stageIndex===index&&(m.status!=='pending'||m.startedAt||m.historyMatchId||m.sessionId)))throw new Error('Format protégé : une rencontre a commencé.');
 if(rulesChanged&&tournament.stages.some(s=>s.role==='classification'&&(s as any).sourceStageIndex===index))throw new Error('Classement protégé : cette phase a déjà alimenté une autre phase.');
 const stages=tournament.stages.map((s,i)=>i===index?{...s,name:patch.name.trim(),matchFormat:{bestOf:patch.bestOf,unit:patch.unit},standingsRules:rules}:s);
 return {tournament:{...tournament,stages,updatedAt:Date.now()},matches};
}
