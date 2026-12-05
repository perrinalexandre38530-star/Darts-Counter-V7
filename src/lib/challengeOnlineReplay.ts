import {parseLegacyOnlineKey,legacyOnlineLabel,legacyOnlineSubmission,legacyOnlineFamilyTarget} from './challengeLegacyOnline.ts';
/** Portable, versioned rule keys and the same replay/ordering contract for clients and Cloudflare. */
import {arcadeOnlineConfigLabel,arcadeOnlineKey,arcadeOnlineMin,arcadeOnlineSubmission,parseArcadeOnlineKey} from './challengeArcadeOnline.ts';
import {IMPACT_ID,impactKey,impactConfigLabel,impactConfigFromKey} from './challengeTripleImpact.ts';
import {impactSubmission} from './challengeImpactSubmission.ts';
import {CHAIN_ID,chainLabel,chainOnlineTarget,chainOnlineVisits,parseChainOnlineTarget} from './challengeChains.ts';
import {chainSubmissionBatch} from './challengeChainSubmission.ts';
import {FISH_ID,fishDarts,fishMinutes,fishAttempts,fishConfigKey,parseFishConfigKey} from './challengeFishTheFish.ts';
import {fishSubmission} from './challengeFishSubmission.ts';
import type {ArcadePlayConfig} from './challengeArcadeEngine.ts';
export const onlineReplayCode=(target:string)=>`MSS1:${target}`;
export function onlineReplayRules(value:unknown){
 const key=String(value??'').trim();const target=key.startsWith('MSS1:')?key.slice(5):key;
 if(target.length>180)return null;
 const legacy=parseLegacyOnlineKey(target);if(legacy)return {target,rule:'arcade' as const,visits:legacy.visits,config:{...legacy,catalogChallengeId:''},label:legacyOnlineLabel(legacy),min:false,unit:'PTS'};
 const variant=impactConfigFromKey(target),arcade=parseArcadeOnlineKey(target),chain=parseChainOnlineTarget(target),fish=parseFishConfigKey(target);
 if(!variant&&!arcade&&!chain&&!fish)return null;
 const base={catalogVariant:'classic' as const,catalogLine:20,catalogRounds:5};
 let config:ArcadePlayConfig;let visits:number;let label:string;let unit:string;let canonical:string;
 if(arcade){config=arcade;visits=arcade.catalogRounds;label=arcadeOnlineConfigLabel(arcade);unit=arcadeOnlineMin(target)?'FL.':'PTS';canonical=arcadeOnlineKey(arcade);}
 else if(variant){config={...base,catalogChallengeId:IMPACT_ID,...variant};visits=1;label=impactConfigLabel(variant.catalogVariant,variant.impactCustom);unit='FL.';canonical=impactKey(variant.catalogVariant,variant.impactCustom);}
 else if(chain){config={...base,...chain.config,catalogChallengeId:CHAIN_ID,catalogLine:chain.config.catalogLine||20,catalogRounds:chainOnlineVisits(chain.config)};visits=chainOnlineVisits(chain.config);label=`${chainLabel(chain.key)} · ${chain.config.chainFormat==='rounds'?`${chain.config.chainDarts} FL.`:chain.config.chainFormat==='goal'?`${chain.config.chainGoal} MAILLONS`:chain.config.chainFormat==='single'?'CHAÎNE UNIQUE':'DURÉE LIBRE'}`;unit='MAILLONS';canonical=chainOnlineTarget(chain.config,chain.key);}
 else {config={...base,...fish!,catalogChallengeId:FISH_ID};visits=fishDarts(fish!)/3;label=`${fishDarts(fish!)} FL. / ${fishMinutes(fish!)||'LIBRE'} MIN · ${fishAttempts(fish!)||'LIBRE'} ESSAIS`;unit='PTS';canonical=fishConfigKey(fish!);}
 return {target:canonical,rule:'arcade' as const,visits,config,label,min:unit==='FL.',unit};
}
export function replayGameConfig(target:string,playerId:string,duelId?:string,benchmark?:OnlineBenchmark){
 const r=onlineReplayRules(target);if(!r||!playerId)return null;
 const legacy=parseLegacyOnlineKey(r.target);
 return {...r.config,...(legacy||{target:r.target,rule:r.rule,visits:r.visits,exerciseType:'arcade' as const}),playerIds:[playerId],teamIds:[],participantMode:'players',participantSource:'direct',matchMode:'solo',configMode:'complete',soundsEnabled:true,onlineReplayTarget:r.target,...(duelId?{onlineDuelId:duelId}:{}),...(benchmark?{onlineBenchmark:benchmark}:{})};
}
/** Recompute a response from the server's frozen configuration, never the supplied score. */
export function onlineReplaySubmission(target:string,input:any){
 const r=onlineReplayRules(target);if(!r||r.target!==input?.target)throw Object.assign(new Error('Règlement du défi invalide.'),{status:400,code:'duel_configuration_changed'});
 const chain=parseChainOnlineTarget(target),fish=parseFishConfigKey(target);
 const result=parseLegacyOnlineKey(target)?legacyOnlineSubmission(input):chain?chainSubmissionBatch({config:{...chain.config,chainEnded:input.chainEnded===true},entries:input.entries,keys:[chain.key]})[0]!:fish?fishSubmission({config:fish,entries:input.entries,elapsed:input.elapsed,stopped:input.stopped===true}):impactConfigFromKey(target)?impactSubmission(input):arcadeOnlineSubmission(input);
 if(!result||result.target!==r.target||result.rule!==r.rule||result.visits!==r.visits)throw Object.assign(new Error('Règlement du défi incohérent.'),{status:400,code:'duel_configuration_changed'});
 return result;
}
export type OnlineBenchmark={score:number;accuracy:number;bestStreak:number;darts:number;displayName:string;tieBreakPoints?:number};
export type OnlineDuel={id:string;sender_id:string;recipient_id:string;sender_name:string;recipient_name:string;target:string;status:'pending'|'completed'|'declined'|'cancelled';created_at:string;benchmark_score:number;benchmark_accuracy:number;benchmark_streak:number;benchmark_darts:number;benchmark_tie_break_points?:number;response_score:number|null;response_accuracy:number|null;response_streak:number|null;response_darts:number|null;outcome:string|null};
export function compareOnlineBenchmark(target:string,a:Omit<OnlineBenchmark,'displayName'>,b:Omit<OnlineBenchmark,'displayName'>){
 const min=arcadeOnlineMin(target);const first=min?a.score-b.score:b.score-a.score;
 return first||(legacyOnlineFamilyTarget(target)?Number(b.tieBreakPoints||0)-Number(a.tieBreakPoints||0):0)||(!min&&parseArcadeOnlineKey(target)?b.bestStreak-a.bestStreak:0)||b.accuracy-a.accuracy||b.bestStreak-a.bestStreak||a.darts-b.darts;
}
