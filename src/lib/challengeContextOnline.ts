/** P8. Versioned contextual match rules; never insert these results into individual leaderboards.
 * Only anonymous slot numbers cross the local-publication boundary. */
import {arcadeObjectives,arcadeTerritories,formatArcadeHit,compareArcadeRanks,currentArcadePlayer,evaluateArcadeProgress,isArcadeObjectiveHit,type ArcadeHit,type ArcadeObjective,type ArcadePlayConfig,type ArcadeZone} from './challengeArcadeEngine.ts';
export const CONTEXT_MODES=['architects-duel','exact-copy','perfect-relay','territory-war','revenge'] as const;
export type ContextMode=typeof CONTEXT_MODES[number];
export const isContextMode=(v:unknown):v is ContextMode=>typeof v==='string'&&(CONTEXT_MODES as readonly string[]).includes(v);
export const CONTEXT_MAX_PLAYERS=8,CONTEXT_MAX_DARTS=1200;
export type ContextRules={mode:ContextMode;playerCount:number;rounds:number;line:number;assignments?:number[][]};
export type ContextDart={slot:number;zone:ArcadeZone;segment:number|null;intendedSegment?:number;intendedZone?:'G'|'P'|'D'|'T'};
export type ContextRow={slot:number;rank:number;score:number;darts:number;accuracy:number;successes:number;bestStreak:number;complete:boolean};
export type ContextReport={rules:ContextRules;key:string;complete:boolean;activeSlot:number|null;target:string|null;darts:number;rows:ContextRow[];teamAccuracy:number|null;winners:number[];territories?:{segment:number;slot:number;protected:boolean}[]};
export type ContextSource='local'|'room';
export type ContextPublicMatch={id:string;source:ContextSource;publisher:string;createdAt:string;countryCode?:string|null;report:ContextReport;rank?:number};
export type ContextRoomView={code:string;status:'waiting'|'playing'|'finished'|'cancelled';revision:number;mode:ContextMode;rules:ContextRules;members:{slot:number;name:string;assigned:boolean}[];mySlot:number;isHost:boolean;report:ContextReport|null;published:boolean;updatedAt:string;lastDarts:ContextDart[]};
const zones=['G','P','D','T','BULL','DBULL','MISS'];
const numericZones=['G','P','D','T'];
const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'context_invalid_evidence'});};
const integer=(v:unknown,min:number,max:number,label:string)=>{if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)return bad(label+' invalide.');return v;};
export function contextRules(input:any,allowPending=false):ContextRules{
 if(!isContextMode(input?.mode))return bad('Mode multijoueur inconnu.');
 const mode=input.mode as ContextMode,playerCount=integer(input.playerCount,2,CONTEXT_MAX_PLAYERS,'Nombre de joueurs');
 const rounds=mode==='architects-duel'?3:integer(input.rounds,1,20,'Nombre de volées ou objectifs');
 const line=mode==='perfect-relay'?integer(input.line,1,20,'Secteur de départ'):20;
 let assignments:number[][]|undefined;
 if(mode==='architects-duel'){
  if(allowPending&&input.assignments==null)return {mode,playerCount,rounds,line};
  if(!Array.isArray(input.assignments)||input.assignments.length!==playerCount)return bad('Contrats des architectes incomplets.');
  assignments=input.assignments.map((row:unknown)=>contextAssignment(row));
 }
 return {mode,playerCount,rounds,line,...(assignments?{assignments}:{})};
}
export function contextAssignment(row:unknown):number[]{if(!Array.isArray(row)||row.length!==3)return bad('Trois secteurs simples sont requis.');return row.map(n=>integer(n,1,20,'Secteur'));}
export const contextSlots=(r:ContextRules)=>Array.from({length:r.playerCount},(_,i)=>`p${i}`);
export function contextEngineConfig(input:ContextRules):ArcadePlayConfig{
 const r=contextRules(input),ids=contextSlots(r);
 const catalogAssignments:Record<string,ArcadeObjective[]>={};
 if(r.assignments)r.assignments.forEach((row,i)=>{catalogAssignments[ids[i]!]=row.map(segment=>({zone:'S',segment,label:`S${segment}`}));});
 return {catalogChallengeId:r.mode,catalogLine:r.line,catalogVariant:'classic',catalogRounds:r.rounds,catalogAssignments};
}
export function contextKey(input:ContextRules):string{const r=contextRules(input);return `context-v1-${r.mode}--${r.playerCount}-${r.rounds}-${r.line}${r.assignments?'--'+r.assignments.map(row=>row.join('.')).join('_'):''}`;}
export function parseContextKey(key:unknown):ContextRules|null{
 if(typeof key!=='string'||key.length>180)return null;
 const m=/^context-v1-([a-z-]+)--(\d+)-(\d+)-(\d+)(?:--([0-9._]+))?$/.exec(key);if(!m)return null;
 try{const r=contextRules({mode:m[1],playerCount:Number(m[2]),rounds:Number(m[3]),line:Number(m[4]),assignments:m[5]?.split('_').map(s=>s.split('.').map(Number))});return contextKey(r)===key?r:null;}catch{return null;}
}
export function contextDart(value:any,r:ContextRules):ContextDart{
 const slot=integer(value?.slot,0,r.playerCount-1,'Place du joueur');
 if(!zones.includes(value?.zone))return bad('Zone de touche invalide.');
 const zone=value.zone as ArcadeZone;
 const segment=numericZones.includes(zone)?integer(value.segment,1,20,'Secteur touché'):value.segment===null?null:bad('Le Bull ou le MISS ne porte pas de secteur.');
 if(r.mode==='revenge'&&zone==='MISS'){
  const intendedSegment=integer(value.intendedSegment,1,20,'Secteur visé');
  if(!numericZones.includes(value.intendedZone))return bad('Couronne visée obligatoire en cas de MISS.');
  return {slot,zone,segment,intendedSegment,intendedZone:value.intendedZone};
 }
 return {slot,zone,segment};
}
const toHit=(d:ContextDart):ArcadeHit=>({pid:`p${d.slot}`,zone:d.zone,segment:d.segment,...(d.intendedSegment!==undefined?{intendedSegment:d.intendedSegment,intendedZone:d.intendedZone}:{})});
/** Validate turn order in O(n) for fixed-length modes and for the two path modes.
 * Final scores are always calculated by the original arcade engine. */
export function replayContextMatch(input:ContextRules,evidence:unknown,requireComplete=true):{entries:ContextDart[];report:ContextReport}{
 const rules=contextRules(input),config=contextEngineConfig(rules),ids=contextSlots(rules),n=ids.length;
 if(!Array.isArray(evidence)||evidence.length>CONTEXT_MAX_DARTS||(!evidence.length&&requireComplete))return bad('Journal de match absent ou trop long.');
 const entries:ContextDart[]=[],hits:ArcadeHit[]=[],attempts=Array(n).fill(0) as number[],steps=Array(n).fill(0) as number[];
 const relay=rules.mode==='perfect-relay',architect=rules.mode==='architects-duel';
 const objectives=relay?[arcadeObjectives(config)]:architect?ids.map(pid=>arcadeObjectives(config,pid)):[];
 let active:number|null=0,teamStep=0;
 for(const raw of evidence){
  const d=contextDart(raw,rules);if(active===null||d.slot!==active)return bad('Impact hors tour ou après la fin du match.');
  const hit=toHit(d);entries.push(d);hits.push(hit);attempts[d.slot]!++;
  if(relay){if(isArcadeObjectiveHit(objectives[0]![teamStep],hit))teamStep++;active=teamStep===objectives[0]!.length?null:teamStep%n;continue;}
  if(architect){if(isArcadeObjectiveHit(objectives[d.slot]![steps[d.slot]!],hit))steps[d.slot]!++;}
  const done=(slot:number)=>architect?steps[slot]===objectives[slot]!.length:attempts[slot]===rules.rounds*3;
  if(ids.every((_,slot)=>done(slot))){active=null;continue;}
  if(!done(d.slot)&&attempts[d.slot]!%3!==0){active=d.slot;continue;}
  active=null;for(let i=1;i<=n;i++){const slot=(d.slot+i)%n;if(!done(slot)){active=slot;break;}}
 }
 const actual=currentArcadePlayer(hits,ids,config);if(actual!==(active===null?null:ids[active]))return bad('Ordre de jeu incohérent.');
 const complete=active===null;if(requireComplete&&!complete)return bad('Match incomplet.');
 let rows:ContextRow[],winners:number[]=[],teamAccuracy:number|null=null,target:string|null=null;
 if(relay){
  const p=evaluateArcadeProgress(hits,config,hits,ids[0]);teamAccuracy=p.accuracy;target=p.current?.zone==='BULL'?'1/2 BULL':p.current?.zone==='DBULL'?'BULL':p.current?.label??null;
  rows=ids.map((_,slot)=>{const marks=p.hitResults.filter((_,i)=>entries[i]!.slot===slot);let streak=0,bestStreak=0;for(const m of marks){streak=m?streak+1:0;bestStreak=Math.max(streak,bestStreak);}const successes=marks.filter(Boolean).length;return {slot,rank:1,score:successes*100,darts:marks.length,accuracy:marks.length?Math.round(successes/marks.length*1000)/10:0,successes,bestStreak,complete};});
 }else{
  const progress=ids.map((pid,slot)=>({slot,p:evaluateArcadeProgress(hits.filter(h=>h.pid===pid),config,hits,pid)}));
  const sorted=[...progress].sort((a,b)=>compareArcadeRanks(a.p,b.p,config));
  let rank=1;rows=sorted.map(({slot,p},i)=>{if(i>0&&compareArcadeRanks(p,sorted[i-1]!.p,config)!==0)rank=i+1;return {slot,rank,score:p.score,darts:p.attempts,accuracy:p.accuracy,successes:p.successes,bestStreak:p.bestStreak,complete:p.complete};});
  if(complete)winners=rows.filter(p=>p.rank===1).map(p=>p.slot);
  if(active!==null){
   target=progress[active]!.p.current?.label??null;
   const preceding=hits.filter(h=>h.pid!==ids[active!]).slice(-3);
   if(rules.mode==='exact-copy'){const ref=preceding[attempts[active]!%3];target=ref?(ref.zone==='BULL'?'1/2 BULL':ref.zone==='DBULL'?'BULL':formatArcadeHit(ref)):'COMPOSE LA VOLÉE';}
   if(rules.mode==='revenge')target=preceding.filter(h=>h.zone==='MISS'&&h.intendedSegment!==undefined).map(h=>`${h.intendedZone==='G'||h.intendedZone==='P'?'S':h.intendedZone}${h.intendedSegment} ×2`).join(' · ')||'SCORE LIBRE';
   if(rules.mode==='territory-war')target='CONQUÉRIR / VOLER / PROTÉGER';
  }
 }
 const territories=rules.mode==='territory-war'?Object.entries(arcadeTerritories(hits)).map(([segment,t])=>({segment:Number(segment),slot:ids.indexOf(t.owner),protected:t.protectedUntil>Math.floor(hits.length/3)})):undefined;
 return {entries,report:{rules,key:contextKey(rules),complete,activeSlot:active,target,darts:hits.length,rows,teamAccuracy,winners,...(territories?{territories}:{})}};
}
export function localContextEvidence(config:ArcadePlayConfig,ids:string[],hits:readonly ArcadeHit[]){
 if(new Set(ids).size!==ids.length)return bad('Participants en double.');
 const rules=contextRules({mode:config.catalogChallengeId,playerCount:ids.length,rounds:config.catalogRounds,line:config.catalogLine,assignments:config.catalogChallengeId==='architects-duel'?ids.map(id=>config.catalogAssignments?.[id]?.map(o=>{if(o.zone!=='S')return bad('Contrat invalide.');return o.segment;})):undefined});
 const entries=hits.map(h=>contextDart({slot:ids.indexOf(h.pid),zone:h.zone,segment:h.segment,intendedSegment:h.intendedSegment,intendedZone:h.intendedZone},rules));
 return {rules,entries};
}
export const contextRuleLabel=(r:ContextRules)=>`${r.playerCount} joueurs · ${r.mode==='architects-duel'?r.assignments?.map((row,i)=>`J${i+1}: ${row.map(n=>'S'+n).join(' / ')}`).join(' · ')||'3 cibles par joueur':r.mode==='perfect-relay'?`${r.rounds} objectifs · départ ${r.line}`:`${r.rounds} volées / joueur`}`;
