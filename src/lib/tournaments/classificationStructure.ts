import type {Tournament,TournamentMatch} from './types';
import {classificationStages,sourceRankings} from './classificationStages';
import type {PlannedClassification} from './plannedClassification';

type Result={tournament:Tournament;matches:TournamentMatch[]};
const protectedMatch=(m:TournamentMatch)=>m.status!=='pending'||!!(m.startedAt||m.startedBy||m.sessionId||m.historyMatchId||m.winnerId||(m as any).resultData)||[m.scoreA,m.scoreB,m.legsA,m.legsB,m.setsA,m.setsB].some(v=>v!=null);
function context(t:Tournament,ms:TournamentMatch[],index:number){
 const stage=classificationStages(t).find(x=>x.index===index)?.s;
 if(!stage)throw new Error('Phase de classement inconnue.');
 if(t.stages.some(s=>s.role==='classification'&&(s as any).sourceStageIndex===index))throw new Error('Cette phase alimente déjà une autre phase.');
 const own=ms.filter(m=>m.phase==='classification'&&m.stageIndex===index),ids=new Set(own.map(m=>m.id));
 if(ms.some(m=>!ids.has(m.id)&&[m.nextMatchId,m.aFromMatchId,m.bFromMatchId,m.aFromLoserMatchId,m.bFromLoserMatchId].some(id=>id&&ids.has(id))))throw new Error('Des rencontres externes dépendent de cette phase.');
 return {stage,own,other:ms.filter(m=>!ids.has(m.id))};
}
export function rebuildClassificationStructure(t:Tournament,ms:TournamentMatch[],index:number,groups:string[][],rounds:1|2,stamp=Date.now()):Result & {kept:number;removed:number;added:number}{
 const {stage,own,other}=context(t,ms,index);
 const sourceRows=sourceRankings(t,ms,stage.sourceStageIndex).flat();
 const available=new Set(sourceRows.map(r=>r.id));
 const ids=groups.flat();
 if(!groups.length||groups.some(g=>g.length<2)||new Set(ids).size!==ids.length||ids.some(id=>!available.has(id))||![1,2].includes(rounds))throw new Error('Deux joueurs minimum par groupe, sans doublon, issus de la phase source.');
 const used=new Set<string>(),next:TournamentMatch[]=[];let serial=0;
 const occupied=new Set(ms.map(m=>m.id));
 groups.forEach((g,gi)=>{const circle:(string|null)[]=[...g];if(circle.length%2)circle.push(null);const count=circle.length-1;
 for(let leg=0;leg<rounds;leg++) {const c=[...circle];for(let r=0;r<count;r++){for(let j=0;j<c.length/2;j++){
 const x=c[j],y=c[c.length-1-j];if(!x||!y)continue;const a=leg?y:x,b=leg?x:y;
 const candidates=own.filter(m=>!used.has(m.id)&&m.groupIndex===gi&&((m.aPlayerId===a&&m.bPlayerId===b)||(rounds===1&&m.aPlayerId===b&&m.bPlayerId===a)));
 const old=candidates.find(protectedMatch)||candidates[0];
 if(old){used.add(old.id);next.push(protectedMatch(old)?old:{...old,roundIndex:r+leg*count,orderIndex:j,updatedAt:stamp});}
 else {let id:string;do{id=`${stage.id}_edit_${stamp}_${serial++}`;}while(occupied.has(id));occupied.add(id);next.push({id,tournamentId:t.id,stageIndex:index,groupIndex:gi,roundIndex:r+leg*count,orderIndex:j,aPlayerId:a,bPlayerId:b,status:'pending',winnerId:null,phase:'classification',createdAt:stamp,updatedAt:stamp});}
 }c.splice(1,0,c.pop()!);}}
 });
 if(own.some(m=>protectedMatch(m)&&!used.has(m.id)))throw new Error('Modification refusée : elle supprimerait ou déplacerait une rencontre commencée ou jouée.');
 // Keep past rounds intact; schedule pending fixtures in conflict-free new rounds if history exists.
 if(next.some(protectedMatch)){const base=Math.max(...next.filter(protectedMatch).map(m=>m.roundIndex))+1;for(let i=0;i<next.length;i++){const m=next[i];if(!protectedMatch(m))next[i]={...m,roundIndex:base+m.roundIndex};}}
 const stages=t.stages.map((s,i)=>i===index?{...s,groups:groups.length,groupAssignments:groups.map(g=>[...g]),rounds,carriedPoints:Object.fromEntries(sourceRows.filter(r=>ids.includes(r.id)).map(r=>[r.id,stage.carriedPoints?.[r.id]??Math.round(r.points*(stage.carryPercent??0))/100]))}:s);
 return {tournament:{...t,stages,status:'running',updatedAt:stamp},matches:[...other,...next],kept:used.size,removed:own.length-used.size,added:next.length-used.size};
}
export function deleteClassificationStage(t:Tournament,ms:TournamentMatch[],index:number):Result{
 const {stage,own,other}=context(t,ms,index);
 if(index!==t.stages.length-1)throw new Error('Supprime d’abord les phases suivantes pour conserver les indices de qualification.');
 if(Object.values(t.meta?.replacedClassificationPhases||{}).includes(stage.id))throw new Error('Cette phase remplace un tableau : suppression interdite sans restauration du tableau initial.');
 if((t.meta?.plannedClassificationStages||[] as PlannedClassification[]).some((p:PlannedClassification)=>p.sourceStageIndex===index))throw new Error('Une phase prévue utilise cette source. Modifie son plan d’abord.');
 if(own.some(protectedMatch))throw new Error('La phase contient des rencontres commencées ou jouées.');
 return {tournament:{...t,stages:t.stages.slice(0,-1),updatedAt:Date.now()},matches:other};
}
