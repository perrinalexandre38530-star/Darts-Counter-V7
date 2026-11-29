import { TRAINING_EXERCISE_CATALOG, isTrainingProgramExercise, type TrainingExerciseDefinition, type TrainingExerciseFamily } from './trainingExerciseCatalog';

export type PlanEvidence = { id?: string; modeId?: string; endedAt?: number; darts?: number; success?: boolean; metrics?: Record<string, any>; config?: Record<string, any> };
export type PlanIntensity = 'accessible' | 'standard' | 'intense';
const catalog = TRAINING_EXERCISE_CATALOG.filter(isTrainingProgramExercise);
const byId = new Map(catalog.map(e=>[e.id,e]));
const families: TrainingExerciseFamily[] = ['precision','scoring','doubles','regularity','bull','checkout'];
export function trainingFixedSector(e: TrainingExerciseDefinition): string | null {
  if(e.engine!=='target_hits'||!e.target)return null;
  return /^(?:S|D|T)(\d+)$/.exec(e.target)?.[1] || (e.target==='BULL'||e.target==='DBULL'?'bull':null);
}
function sectorSet(e: TrainingExerciseDefinition): Set<string> {
  const targets=e.engine==='sequence'?e.sequence||[]:e.engine==='target_hits'?[e.target||'']:[];
  return new Set(targets.map(t=>/^[SDT](\d+)$/.exec(t)?.[1] || (/BULL/.test(t)?'bull':'')).filter(Boolean));
}
function tripleDrill(e:TrainingExerciseDefinition){return (e.engine==='target_hits'&&e.target?.startsWith('T'))||(e.engine==='sequence'&&!!e.sequence?.some(t=>t.startsWith('T')));}
export function compatiblePlanReplacement(candidate:TrainingExerciseDefinition, ids:readonly string[], index:number):boolean {
  if(!isTrainingProgramExercise(candidate)||ids.some((id,i)=>i!==index&&id===candidate.id))return false;
  const other=ids.filter((_,i)=>i!==index).map(id=>byId.get(id)).filter((e):e is TrainingExerciseDefinition=>!!e);
  const sector=trainingFixedSector(candidate);
  if(sector&&other.some(e=>trainingFixedSector(e)===sector))return false;
  if(tripleDrill(candidate)&&other.filter(tripleDrill).length>=Math.max(1,Math.floor(ids.length/4)))return false;
  return true;
}
export function planEvidence(history:readonly PlanEvidence[]){
  const seen=new Set<string>();
  return [...history].sort((a,b)=>(b.endedAt||0)-(a.endedAt||0)).flatMap(row=>{
    if(row.modeId!=='training_lab'||!row.id||seen.has(row.id)||!(Number(row.darts)>0))return [];
    seen.add(row.id);
    const e=byId.get(String(row.metrics?.exerciseId||row.config?.exerciseId||''));
    const perf=row.metrics?.performanceScore;
    return e&&typeof perf==='number'&&Number.isFinite(perf)&&perf>=0&&perf<=100?[{e,perf,success:row.success===true}]:[];
  });
}
export function trainingFamilyDifficulty(family:TrainingExerciseFamily,intensity:PlanIntensity,history?:readonly PlanEvidence[]):number {
  const ceiling=intensity==='accessible'?2:intensity==='standard'?4:5;
  if(history===undefined)return ceiling; // manual callers without player context
  const rows=planEvidence(history).filter(r=>r.e.family===family).slice(0,5);
  if(!rows.length)return 1;
  const avg=rows.reduce((sum,r)=>sum+r.perf,0)/rows.length;
  if(avg<45)return 1;
  if(rows.length<2)return 1; // a single success is not evidence to raise the target
  const wins=rows.filter(r=>r.success&&r.perf>=70);
  // A single difficult success or repeated easy wins cannot certify a higher tier.
  const demonstrated=Math.max(1,...[2,3,4,5].filter(level=>wins.filter(r=>r.e.difficulty>=level).length>=2));
  const ready= wins.filter(r=>r.e.difficulty>=demonstrated&&r.perf>=82).length>=3;
  return Math.min(ceiling,avg<65?Math.min(2,demonstrated):ready&&avg>=82?demonstrated+1:demonstrated);
}
export function buildBalancedExerciseIds(options:{durationMin:15|30|45;focusFamily:TrainingExerciseFamily|'balanced';intensity:PlanIntensity;history?:readonly PlanEvidence[]}):string[]{
  const {durationMin,focusFamily,intensity,history}=options;
  const steps=durationMin===15?4:durationMin===30?6:8;
  const recent=planEvidence(history||[]).slice(0,18);
  const frequency=(family:TrainingExerciseFamily)=>recent.filter(r=>r.e.family===family).length;
  const support=families.filter(f=>f!=='precision'&&f!=='checkout'&&f!==focusFamily).sort((a,b)=>frequency(a)-frequency(b)||families.indexOf(a)-families.indexOf(b));
  const middle:TrainingExerciseFamily[]=[];
  if(focusFamily!=='balanced'&&focusFamily!=='precision'&&focusFamily!=='checkout')middle.push(focusFamily);
  for(const f of support)if(middle.length<steps-2)middle.push(f);
  if(steps===8){
    const extra=focusFamily==='balanced'?'scoring':focusFamily;
    if(middle.length<steps-2)middle.push(extra);
    const second=families.filter(f=>f!==extra&&f!=='checkout'&&f!=='precision').sort((a,b)=>frequency(a)-frequency(b)||families.indexOf(a)-families.indexOf(b))[0];
    if(second&&middle.length<steps-2)middle.push(second);
  }
  const order=['precision',...middle.slice(0,steps-2),'checkout'] as TrainingExerciseFamily[];
  const ids:string[]=[];
  for(const family of order){
    const cap=trainingFamilyDifficulty(family,intensity,history);
    const selected=ids.map(id=>byId.get(id)!);
    const exposure=new Map<string,number>();
    for(const e of selected)for(const sector of sectorSet(e))exposure.set(sector,(exposure.get(sector)||0)+1);
    const rank=(e:TrainingExerciseDefinition)=>{
      const overlap=[...sectorSet(e)].reduce((n,t)=>n+(exposure.get(t)||0),0);
      const recentCount=recent.filter(r=>r.e.id===e.id).length;
      const recentSector=recent.filter(r=>trainingFixedSector(e)&&trainingFixedSector(e)===trainingFixedSector(r.e)).length;
      return overlap*12+recentCount*5+recentSector*2+Math.abs(cap-e.difficulty)*3+(e.engine==='target_hits'&&e.target==='T20'?2:0);
    };
    const candidates=catalog.filter(e=>e.family===family&&e.difficulty<=cap&&e.maxDarts<=(durationMin===15?30:45)&&compatiblePlanReplacement(e,ids,ids.length));
    // Preserve difficulty ceiling even if a focus family runs out of unique targets.
    const fallback=catalog.filter(e=>e.difficulty<=trainingFamilyDifficulty(e.family,intensity,history)&&e.maxDarts<=(durationMin===15?30:45)&&compatiblePlanReplacement(e,ids,ids.length)&&e.family!=='checkout');
    const pool=candidates.length?candidates:fallback;
    pool.sort((a,b)=>rank(a)-rank(b)||a.maxDarts-b.maxDarts||a.id.localeCompare(b.id));
    if(pool[0])ids.push(pool[0].id);
  }
  return ids;
}
