/** Brouillons locaux des deux aperçus Arcade disponibles depuis le Centre.
 * Jamais confondus avec une partie Challenge ou l'Historique compétitif. */
import {FISH_ID,fishHasClock,type FishConfig} from '../../lib/challengeFishTheFish.ts';
import type { ArcadeHit, ArcadeObjective } from '../../lib/challengeArcadeEngine';
import type { ChallengeConfigData } from '../../pages/ChallengeConfig';
const STORAGE_KEY='dc_training_challenge_arcade_drafts_v1';
export type TrainingArcadeDraft={participantId:string;presetId:string;savedAt:number;hits:ArcadeHit[];config?:(ChallengeConfigData&FishConfig);assignments?:Record<string,ArcadeObjective[]>;ghost?:number[];sessionId?:string;createdAt?:number};
const hasProgress=(d:TrainingArcadeDraft)=>Array.isArray(d.hits)&&(d.hits.length>0||(d.config?.catalogChallengeId===FISH_ID&&fishHasClock(d.config)));
const keyFor=(participantId:string,presetId:string)=>`${participantId}::${presetId}`;
const read=():Record<string,TrainingArcadeDraft>=>{
 try{
  const data=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
 }catch{return {}}
};
const write=(data:Record<string,TrainingArcadeDraft>):boolean=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));return true}catch{return false}};
export function loadTrainingArcadeDraft(participantId:string,presetId:string):TrainingArcadeDraft|null{
 if(!participantId||!presetId)return null;
 const d=read()[keyFor(participantId,presetId)];
 return d?.participantId===participantId&&d.presetId===presetId&&hasProgress(d)?d:null;
}
export function saveTrainingArcadeDraft(draft:TrainingArcadeDraft):boolean{
 if(!draft.participantId||!draft.presetId||!hasProgress(draft))return false;
 const all=read();
 const valid=draft.hits.filter(h=>Boolean(h?.pid)&&['G','P','D','T','BULL','DBULL','MISS'].includes(h.zone));
 // Never truncate a journal: the start of a streak and the turn order depend on it.
 if(valid.length!==draft.hits.length)return false;
 all[keyFor(draft.participantId,draft.presetId)]={...draft,savedAt:Date.now(),hits:valid};
 const keys=Object.keys(all).sort((a,b)=>Number(all[b]?.savedAt||0)-Number(all[a]?.savedAt||0));
 for(const key of keys.slice(24))delete all[key];
 return write(all);
}
export function clearTrainingArcadeDraft(participantId:string,presetId:string):void{
 const data=read();const key=keyFor(participantId,presetId);
 if(Object.prototype.hasOwnProperty.call(data,key)){delete data[key];write(data)}
}
