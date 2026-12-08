import type {Tournament,TournamentMatch} from './types';
import type {PlannedClassification} from './plannedClassification';
export function adminPhaseMap(tour:Tournament,matches:TournamentMatch[]){
 const plans:PlannedClassification[]=tour.meta?.plannedClassificationStages||[];
 const stages=tour.stages.map((s,index)=>{
  const replaced=(s.role==='ko'||s.role==='repechage')&&!!tour.meta?.replacedClassificationPhases?.[s.role];
  const rows=matches.filter(m=>m.stageIndex===index&&m.phase!=='placement'&&(s.role?m.phase===s.role||(!m.phase&&s.role!=='classification'):m.phase!=='classification')&&m.aPlayerId!=='__BYE__'&&m.bPlayerId!=='__BYE__');
  const done=rows.filter(m=>m.status==='done').length;
  const source=(s as typeof s & {sourceStageIndex?:number}).sourceStageIndex??(tour.viewKind==='groups_ko'&&(s.role==='ko'||s.role==='repechage')?0:undefined);
  return {id:s.id,index,name:s.name|| (s.role==='ko'?'Phase finale':s.role==='repechage'?'Consolante':`Phase ${index+1}`),role:s.role,type:s.type,source,groups:s.groups||1,total:rows.length,done,replaced,status:replaced?'replaced':!rows.length?'waiting':done===rows.length?'done':done||rows.some(m=>m.status==='playing')?'running':'pending'};
 });
 return {stages,plans:plans.map((p,index)=>({index,name:p.name,source:p.sourceStageIndex??0,minRank:p.minRank,maxRank:p.maxRank,groups:p.groups,rounds:p.rounds,bestOf:p.bestOf,unit:p.unit,replace:p.replace,automatic:tour.meta?.classificationAuto!==false}))};
}
