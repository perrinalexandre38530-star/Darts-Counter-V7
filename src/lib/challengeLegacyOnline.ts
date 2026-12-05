import {challengeExerciseType,normalizedSequence,normalizedDoublesTargets,evaluateChallengeEntries,analyzeChallengeExercise,exerciseTitle,objectiveForVisit,classicHitAllowed,isChallengeObjectiveToken,jdcObjectiveForDart,type ChallengeExerciseConfigLike,type ChallengeEntryLike} from './challengeExercises.ts';
const PREFIX='legacy-v1-';
const integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
const sector=(n:unknown)=>integer(n,1,20);
export function legacyOnlineKey(c:ChallengeExerciseConfigLike):string|null{
 if(c.exerciseType==='arcade'||!integer(c.visits,1,999))return null;
 const type=challengeExerciseType(c),v=c.visits;
 let suffix='';
 if(type==='classic'){
  const t=c.target,r=c.rule;
  if(!((/^(?:[1-9]|1\d|20)$/.test(t)&&['all','single','double','triple'].includes(r))||(t==='bull'&&r==='bull')||(t==='any-double'&&r==='double')||(t==='any-triple'&&r==='triple')))return null;
  suffix=`${t}_${r}`;
 }else if(type==='clock'){if(v!==(c.clockIncludeBull?21:20))return null;suffix=`${c.clockIncludeBull?1:0}_${c.clockScoreMode==='real'?'real':'challenge'}`;}
 else if(type==='sequence'||type==='half-it'){
  const seq=normalizedSequence(c);if(seq.length!==v)return null;
  const encoded=seq.map(t=>t==='any-double'?'d':t==='any-triple'?'t':t==='bull'?'b':t).join('.');
  const start=c.halfItStartScore??40;if(type==='half-it'&&!integer(start,0,100000))return null;
  suffix=`${type==='half-it'?start:c.sequenceScoreMode==='challenge'?'challenge':'real'}_${encoded}`;
 }else if(type==='grouping'){
  const a=c.groupingMin??15,b=c.groupingMax??20,h=c.groupingHits??2;if(!sector(a)||!sector(b)||![2,3].includes(h))return null;suffix=`${Math.min(a,b)}_${Math.max(a,b)}_${h}`;
 }else if(type==='jdc'){if(v!==19)return null;suffix='standard';}
 else if(type==='doubles8'){const targets=normalizedDoublesTargets(c);if(v!==targets.length*3+1)return null;suffix=targets.join('.');}
 else return null;
 const key=`${PREFIX}${type}--${v}_${suffix}`;return key.length<=180?key:null;
}
export function parseLegacyOnlineKey(key:string):ChallengeExerciseConfigLike|null{
 const m=/^legacy-v1-(classic|clock|half-it|sequence|grouping|jdc|doubles8)--(\d+)_(.+)$/.exec(key);if(!m||key.length>180)return null;
 const type=m[1] as ChallengeExerciseConfigLike['exerciseType'],v=Number(m[2]),p=m[3].split('_');
 const c:ChallengeExerciseConfigLike={exerciseType:type,target:'20',rule:'all',visits:v};
 if(type==='classic'){c.target=p[0];c.rule=p[1];}
 else if(type==='clock'){c.clockIncludeBull=p[0]==='1';c.clockScoreMode=p[1] as any;}
 else if(type==='sequence'||type==='half-it'){const seq=(p[1]||'').split('.').map(t=>t==='d'?'any-double':t==='t'?'any-triple':t==='b'?'bull':t);if(!seq.every(isChallengeObjectiveToken))return null;c.sequenceObjectives=seq as any;if(type==='half-it')c.halfItStartScore=Number(p[0]);else c.sequenceScoreMode=p[0] as any;}
 else if(type==='grouping'){c.groupingMin=Number(p[0]);c.groupingMax=Number(p[1]);c.groupingHits=Number(p[2]) as 2|3;c.target=String(c.groupingMin);}
 else if(type==='jdc')c.target='10';
 else if(type==='doubles8'){c.doublesTargets=p[0].split('.').map(Number);c.target=String(c.doublesTargets[0]);c.rule='double';}
 return legacyOnlineKey(c)===key?c:null;
}
export function legacyOnlineFamilyTarget(key:string){const c=parseLegacyOnlineKey(key);return c?.exerciseType==='classic'&&(c.target==='any-double'||c.target==='any-triple');}
export function legacyOnlineLabel(c:ChallengeExerciseConfigLike){return `${exerciseTitle(c)} · ${c.visits} VOLÉES · ${c.exerciseType==='classic'?`${c.target} / ${c.rule}`:c.exerciseType==='grouping'?`${c.groupingMin}–${c.groupingMax} ×${c.groupingHits}`:c.exerciseType==='sequence'||c.exerciseType==='half-it'?`${c.exerciseType==='half-it'?`DÉPART ${c.halfItStartScore??40}`:c.sequenceScoreMode==='challenge'?'TOUCHES':'POINTS'} · ${normalizedSequence(c).join(' → ')}`:c.exerciseType==='doubles8'?normalizedDoublesTargets(c).map(n=>`D${n}`).join(' · '):c.exerciseType==='clock'?`${c.clockScoreMode==='real'?'POINTS':'TOUCHES'}`:'STANDARD'}`;}
export function legacyOnlineSubmission(body:any){
 const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'legacy_invalid_evidence'});};
 const target=String(body?.target||''),c=parseLegacyOnlineKey(target);if(!c)return bad('Règlement invalide.');
 if(!Array.isArray(body.entries)||body.entries.length!==c.visits*3)return bad('Journal incomplet ou trop long.');
 const type=challengeExerciseType(c);let bonus:number|undefined;
 const entries:ChallengeEntryLike[]=body.entries.map((e:any,i:number)=>{
  if(!e||!['S','D','T','25','50','MISS'].includes(e.hit))return bad('Impact invalide.');
  const h=e.hit,seg=e.segment==null?null:e.segment;
  if(seg!==null&&!sector(seg))return bad('Secteur invalide.');
  const obj=objectiveForVisit(c,Math.floor(i/3));
  let expected:number|null=null;
  if(type==='doubles8'){
   if(i>=normalizedDoublesTargets(c).length*9){if(!normalizedDoublesTargets(c).includes(e.bonusTarget))return bad('Double bonus absent.');if(bonus!==undefined&&bonus!==e.bonusTarget)return bad('Double bonus modifié.');bonus=e.bonusTarget;expected=bonus!;}else expected=Number(obj.split(':')[1]);
   if(h!=='D'&&h!=='MISS')return bad('Impact double invalide.');
  }else if(type==='jdc'){
   const j=jdcObjectiveForDart(i);if(j.hit==='bull'){if(!['50','MISS'].includes(h))return bad('Bull invalide.');}else {expected=j.sector;if(j.hit==='double'&&!['D','MISS'].includes(h))return bad('Double invalide.');}
  }else if(type==='grouping'){if(h!=='MISS'&&(!['S','D','T'].includes(h)||seg===null||seg<c.groupingMin!||seg>c.groupingMax!))return bad('Groupement invalide.');}
  else if(type==='classic'){if(!classicHitAllowed(h,c.rule,c.target))return bad('Impact incompatible.');if(/^\d+$/.test(obj))expected=Number(obj);}
  else if(/^\d+$/.test(obj))expected=Number(obj);
  else if(obj==='bull'&&!['25','50','MISS'].includes(h))return bad('Bull invalide.');
  if(obj==='any-double'||obj==='any-triple'){if(h!=='MISS'&&(h!==(obj==='any-double'?'D':'T')||seg===null))return bad('Secteur obligatoire.');}
  if(expected!==null&&h!=='MISS'&&(!['S','D','T'].includes(h)||(seg!==null&&seg!==expected)))return bad('Impact hors objectif.');
  if(type==='doubles8'&&h==='D'&&seg!==expected)return bad('Double détaillé obligatoire.');
  if(type==='jdc'&&h!=='MISS'&&expected!==null&&seg!==expected)return bad('Secteur JDC obligatoire.');
  return {hit:h,segment:seg,...(bonus!==undefined?{bonusTarget:bonus}:{})};
 });
 const evaluated=evaluateChallengeEntries(entries,c),analytics=analyzeChallengeExercise(entries,c);let run=0,streak=0;for(const ok of evaluated.entrySuccessful){run=ok?run+1:0;streak=Math.max(streak,run);}
 const tieBreakPoints=entries.reduce((s,e)=>s+(c.target==='any-double'&&e.hit==='D'||c.target==='any-triple'&&e.hit==='T'?Number(e.segment||0):0),0);
 const hitCounts=Object.fromEntries(['S','D','T','25','50','MISS'].map(h=>[h,entries.filter(e=>e.hit===h).length]));
 const accuracy=type==='classic'?Math.round(evaluated.entrySuccessful.filter(Boolean).length/entries.length*1000)/10:analytics.validationRate;
 return {target,rule:'arcade' as const,visits:c.visits,score:evaluated.score,darts:entries.length,accuracy,tieBreakPoints,bestStreak:type==='classic'?streak:analytics.bestValidatedVisitStreak,stats:{legacyEvidenceVersion:1,exerciseConfig:c,exerciseStats:analytics,entries,visitScores:evaluated.visitScores,cumulativeScores:evaluated.cumulativeScores,tieBreakPoints,hitCounts,bestVisit:Math.max(0,...evaluated.visitScores),avgVisit:Math.round(evaluated.visitScores.reduce((a,b)=>a+b,0)/c.visits*10)/10}};
}
