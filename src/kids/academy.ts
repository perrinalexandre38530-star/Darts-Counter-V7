import type { Level } from './engine.js';
export const MISSIONS = [
 {id:'target',icon:'🎯',fr:'Premiers lancers',en:'First throws',level:'discovery',max:1},
 {id:'repeat',icon:'⭐',fr:'Régularité',en:'Consistency',level:'discovery',max:1},
 {id:'numbers',icon:'🔢',fr:'Chiffres de 1 à 5',en:'Numbers 1 to 5',level:'numbers',max:5},
 {id:'ten',icon:'🌈',fr:'Chiffres de 1 à 10',en:'Numbers 1 to 10',level:'numbers',max:10},
 {id:'sectors',icon:'🦊',fr:'Secteurs de 1 à 20',en:'Sectors 1 to 20',level:'precision',max:20},
 {id:'champion',icon:'🏆',fr:'Défi précision',en:'Precision challenge',level:'precision',max:20},
] as const satisfies readonly {id:string;icon:string;fr:string;en:string;level:Level;max:number}[];
export type MissionId=typeof MISSIONS[number]['id'];
export type Skill={sessions:number;attempts:number;hits:number;best:number;recent:number[];mastered:boolean};
export type Academy=Partial<Record<MissionId,Skill>>;
export type AcademyRun={id:MissionId;attempts:number;hits:number;limit:number;goal:number;target:number;range:number;seed:number};
const ranks:Level[]=['discovery','numbers','precision'];
export function accessible(id:MissionId,level:Level,a:Academy={}){const i=MISSIONS.findIndex(m=>m.id===id);return i>=0&&ranks.indexOf(MISSIONS[i]!.level)<=ranks.indexOf(level)&&(i===0||!!a[MISSIONS[i-1]!.id]?.mastered);}
export function recommend(level:Level,a:Academy={}){return MISSIONS.find(m=>accessible(m.id,level,a)&&!a[m.id]?.mastered)?.id;}
export function beginMission(id:MissionId,level:Level,a:Academy={}):AcademyRun{if(!accessible(id,level,a))throw Error('Locked mission');const m=MISSIONS.find(m=>m.id===id)!;const prev=a[id];const recent=prev?.recent??[];const easy=recent.length>0&&recent[recent.length-1]!<4;const range=easy?Math.min(m.max,5):m.max;const seed=prev?.sessions??0;return {id,attempts:0,hits:0,limit:9,goal:easy?4:6,target:1+seed%range,range,seed};}
export function missionThrow(s:AcademyRun,hit:boolean):AcademyRun{if(s.attempts>=s.limit)return s;const attempts=s.attempts+1;return {...s,attempts,hits:s.hits+Number(hit),target:hit?1+(s.seed+attempts*7)%s.range:s.target};}
export function recordMission(a:Academy,s:AcademyRun):Academy{if(s.attempts!==s.limit)return a;const p=a[s.id]??{sessions:0,attempts:0,hits:0,best:0,recent:[],mastered:false};const recent=[...p.recent,s.goal===6?s.hits:Math.min(s.hits,5)].slice(-3);const mastered=p.mastered||(s.goal===6&&recent.length>=2&&recent.slice(-2).every(n=>n>=6));return {...a,[s.id]:{sessions:p.sessions+1,attempts:p.attempts+s.attempts,hits:p.hits+s.hits,best:Math.max(p.best,s.hits),recent,mastered}};}
export function cleanAcademy(value:unknown):Academy{const out:Academy={};if(!value||typeof value!=='object')return out;for(const m of MISSIONS){const p=(value as Record<string,Skill>)[m.id];if(p&&[p.sessions,p.attempts,p.hits,p.best].every(n=>Number.isSafeInteger(n)&&n>=0)&&p.hits<=p.attempts&&p.best<=9&&Array.isArray(p.recent)&&p.recent.length<=3&&p.recent.every(n=>Number.isInteger(n)&&n>=0&&n<=9)&&typeof p.mastered==='boolean')out[m.id]=p;}return out;}
