import {createSpiderState,normalizeSpiderConfig,playSpiderVisit, type SpiderDart} from './gameEngines/spiderEngine.ts';
export const spiderOnlineTarget=(id:string)=>`spider-v1-${id}`;
export const isSpiderOnlineTarget=(key:string)=>/^spider-v1-(precision|double|expert)$/.test(key);
export function spiderSubmission(body:any){
 const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'spider_invalid_evidence'});};
 const id=body?.challengeId;
 if(id!=='precision'&&id!=='double'&&id!=='expert')return bad('Défi SPIDER inconnu.');
 const visits=body?.visits;
 if(!Array.isArray(visits)||visits.length<1||visits.length>15)return bad('Journal invalide.');
 const p={id:'spider',name:'Spider'};
 const config=normalizeSpiderConfig({selectedIds:[p.id],playersList:[p],challengeId:id,difficulty:id==='expert'?'hard':'normal',outRule:id==='precision'?'straight':'double',bullRule:'split'});
 let state=createSpiderState([p],config);
 for(const visit of visits){
  if(state.finished||!Array.isArray(visit)||visit.length<1||visit.length>3)return bad('Volée invalide ou après la fin.');
  const darts:SpiderDart[]=visit.map((d:any)=>{if(!d||!Number.isInteger(d.v)||!Number.isInteger(d.mult)||d.v<0||(d.v>20&&d.v!==25)||d.mult<1||d.mult>3||(d.v===25&&d.mult===3))return bad('Impact invalide.');return {v:d.v,mult:d.v===0?1:d.mult};});
  state=playSpiderVisit(state,darts);
 }
 if(!state.finished)return bad('Partie incomplète.');
 const s=state.perPlayer[p.id];
 const successes=state.history.filter(v=>v.cleared>0&&!v.bust).length;
 return {target:spiderOnlineTarget(id),rule:'arcade',visits:15,score:s.score,darts:s.darts,bestStreak:s.bestCombo,accuracy:100*successes/s.visits,stats:{spiderEvidenceVersion:1,spiderChallengeId:id,spiderStats:s,visits:state.history}};
}
