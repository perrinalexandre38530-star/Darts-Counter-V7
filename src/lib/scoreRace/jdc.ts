import { evaluateChallengeEntries, jdcObjectiveForDart, JDC_TOTAL_VISITS, JDC_MAX_SCORE, type ChallengeEntryLike } from "../challengeExercises.ts";
import type { RaceDart, RacePlayer } from "./jdcEngine.ts";
export { jdcObjectiveForDart, JDC_TOTAL_VISITS, JDC_MAX_SCORE };
export type JdcFormat = "duel" | "multi" | "teams";
export const JDC_RULES_TEXT = "19 volées par joueur (57 fléchettes) : Shanghai 10 à 15, doubles D1 à D20 puis Bull 50, Shanghai 15 à 20. Sur les secteurs : valeur réelle des touches et 100 points de bonus pour S+D+T dans la même volée. Chaque double demandé vaut 50 points, le Bull final 100. Maximum 3380 points. Meilleur total après les 19 volées ; en équipes, cumul des deux joueurs.";
export const jdcFormatValid = (format:unknown,count:number) => format==="duel"?count===2:format==="multi"?count>=3&&count<=4:format==="teams"?count===4:false;
export function jdcEntry(d:RaceDart):ChallengeEntryLike {
  return d.v===0?{hit:"MISS"}:d.v===25?{hit:d.mult===2?"50":"25"}:{hit:(["MISS","S","D","T"] as const)[d.mult],segment:d.v};
}
export function jdcVisitScore(darts:RaceDart[],visitIndex:number){
  if(visitIndex<0||visitIndex>=JDC_TOTAL_VISITS)return {score:0,shanghai:0,doubles:0,bulls:0,hits:0,phase:1};
  const prefix:ChallengeEntryLike[]=Array.from({length:visitIndex*3},()=>({hit:"MISS"}));
  const result=evaluateChallengeEntries([...prefix,...darts.map(jdcEntry)],{exerciseType:"jdc",target:"10",rule:"all",visits:JDC_TOTAL_VISITS});
  const phase=jdcObjectiveForDart(visitIndex*3).phase;
  const flags=result.entrySuccessful.slice(prefix.length);
  const hits=flags.filter(Boolean).length;
  return {score:result.visitScores[visitIndex]||0,phase,hits,shanghai:Number(phase!==2&&hits===3&&new Set(darts.map(d=>d.mult)).size===3),doubles:phase===2?flags.filter((ok,i)=>ok&&jdcObjectiveForDart(prefix.length+i).hit==="double").length:0,bulls:phase===2?flags.filter((ok,i)=>ok&&jdcObjectiveForDart(prefix.length+i).hit==="bull").length:0};
}
export function jdcTeamsValid(players:RacePlayer[]){return players.length===4&&players.filter(p=>p.teamId==="A").length===2&&players.filter(p=>p.teamId==="B").length===2;}
export function assignJdcTeams<T extends {id:string}>(players:T[],format:JdcFormat):Array<T&{teamId?:"A"|"B"}>{return players.map((p,i)=>({...p,teamId:format==="teams"?(i%2===0?"A":"B"):undefined}));}
export function jdcTeamStandings(players:RacePlayer[],stats:{id:string;score:number}[]){
 const rows=(["A","B"] as const).map(id=>({id,name:"Équipe "+id,playerIds:players.filter(p=>p.teamId===id).map(p=>p.id),score:stats.filter(s=>players.some(p=>p.id===s.id&&p.teamId===id)).reduce((n,s)=>n+s.score,0)})).sort((a,b)=>b.score-a.score);
 return rows.map(r=>({...r,rank:rows.findIndex(x=>x.score===r.score)+1}));
}
