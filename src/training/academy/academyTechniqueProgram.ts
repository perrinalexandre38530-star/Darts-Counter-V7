import { STANCE_STEPS } from './academyStance';
import { GRIP_STEPS } from './academyGrip';
import { AIM_STEPS } from './academyAim';
import { THROW_STEPS } from './academyThrow';
import { RELEASE_STEPS } from './academyRelease';
import { FOLLOW_STEPS } from './academyFollow';
import { parseStancePractice } from './academyStancePracticeModel';
export const PROGRAM_TECHNIQUES = [
 {id:'stance',label:'POSTURE',steps:STANCE_STEPS.length},
 {id:'grip',label:'GRIP',steps:GRIP_STEPS.length},
 {id:'aim',label:'VISÉE',steps:AIM_STEPS.length},
 {id:'throw',label:'LANCER',steps:THROW_STEPS.length},
 {id:'release',label:'LÂCHER',steps:RELEASE_STEPS.length},
 {id:'follow',label:'SUIVI',steps:FOLLOW_STEPS.length},
] as const;
export type ProgramTechnique = typeof PROGRAM_TECHNIQUES[number]['id'];
export function readTechniqueProgram(id?:string|null, storage?:Pick<Storage,'getItem'>){
 let unavailable=false;
 const read=(key:string):unknown=>{try {const value=(storage??localStorage).getItem(key);return value?JSON.parse(value):null;}catch{unavailable=true;return null;}};
 const rows=PROGRAM_TECHNIQUES.map(t=>{
  const progress=read(`mss_academy_${t.id}_v1:${id||'guest'}`) as {done?:unknown}|null;
  const done=Array.isArray(progress?.done)?new Set(progress.done.filter(n=>Number.isInteger(n)&&n>=0&&n<t.steps)).size:0;
  const practice=parseStancePractice(read(`mss_academy_${t.id}_practice_v1:${id||'guest'}`));
  const mean=(ratings:readonly number[])=>ratings.reduce((a,b)=>a+b,0)/ratings.length;
  const latest=practice.sessions[0]; const previous=practice.sessions[1];
  return {...t,done,sessions:practice.sessions.length,draft:!!practice.draft, rating:latest?mean(latest.ratings):null, trend:latest&&previous?mean(latest.ratings)-mean(previous.ratings):null,date:latest?.date??null};
 });
 const priority=[...rows].sort((a,b)=>Number(b.draft)-Number(a.draft)||Number(a.rating!==null)-Number(b.rating!==null)||(a.rating??0)-(b.rating??0)||a.done/a.steps-b.done/b.steps||(a.date??0)-(b.date??0));
 return {rows,priority,unavailable,done:rows.reduce((s,r)=>s+r.done,0),total:rows.reduce((s,r)=>s+r.steps,0),sessions:rows.reduce((s,r)=>s+r.sessions,0)};
}
