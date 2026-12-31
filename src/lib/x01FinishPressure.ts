import { readX01AimedDouble, finishingDoubleIntent } from './x01AimedDouble';
import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { applyLegWinV3, applySetWinV3, checkSetWinV3, checkMatchWinV3 } from './x01v3/x01FlowV3';
import { creditedX01Dart, isFinishingDartValidV3, isMultiContinueMode, previewX01Darts } from './x01v3/x01LogicV3';
import { isSyntheticX01Dart, isX01Finishable, type StatsDart, type StatsVisit, type buildFloatingStats } from './x01FloatingStats';

// A finishing dart is a physical shot aimed at a legal one-dart checkout.
// A "leg dart" includes set/match darts; categories are deliberately nested.
export type FinishLevel = 'leg'|'set'|'match';
export type FinishCounts = {attempts:number; successes:number; unknown:number; unobservedVisits:number; rate:number|null};
export type FinishStreak = {current:number; best:number; uncertain:boolean};
export type FinishPressureRow = {id:string; name:string; level:Record<FinishLevel,FinishCounts>; pressure:FinishCounts; againstCheckout:FinishCounts; firstDart:FinishCounts; finishLengths:[number,number,number]; checkoutBusts:number; maxPressureCheckout:number|null; skippedAfterWinner:number; streaks?:{legs:FinishStreak; doubles:Record<FinishLevel,FinishStreak>}; doubleFinishes?:Record<FinishLevel,FinishCounts>};
export type X01FinishPressureV1 = {version:1; complete:boolean; rows:FinishPressureRow[]};
const blank=():FinishCounts=>({attempts:0,successes:0,unknown:0,unobservedVisits:0,rate:null});
const levels:FinishLevel[]=['leg','set','match'];
const streak=():FinishStreak=>({current:0,best:0,uncertain:false});
const newStreaks=()=>({legs:streak(),doubles:{leg:streak(),set:streak(),match:streak()}});
const updateStreak=(s:FinishStreak,success:boolean|undefined)=>{if(success===true){s.current++;s.best=Math.max(s.best,s.current);}else{s.current=0;if(success===undefined)s.uncertain=true;}};
const row=(id:string,name:string):FinishPressureRow=>({id,name,level:{leg:blank(),set:blank(),match:blank()},pressure:blank(),againstCheckout:blank(),firstDart:blank(),finishLengths:[0,0,0],checkoutBusts:0,maxPressureCheckout:null,skippedAfterWinner:0,streaks:newStreaks(),doubleFinishes:{leg:blank(),set:blank(),match:blank()}});

const targetsCache=new Map<string,StatsDart[]>();
export function oneDartFinishTargets(remaining:number,outMode:X01ConfigV3['outMode']|string):StatsDart[] {
  const targets:StatsDart[]=[];
  if(!Number.isInteger(remaining)||remaining<=0||remaining>60)return targets;
  const key=`${outMode}:${remaining}`;const cached=targetsCache.get(key);if(cached)return cached;
  for(const segment of [...Array.from({length:20},(_,i)=>i+1),25])for(const multiplier of [1,2,3] as const){
    if(segment===25&&multiplier===3)continue;
    if(segment*multiplier===remaining&&isFinishingDartValidV3(outMode==='simple'?'single':outMode as X01ConfigV3['outMode'],{segment,multiplier,score:remaining}))targets.push({segment,multiplier});
  }
  targetsCache.set(key,targets);return targets;
}
export const finishTargetLabel=(d:StatsDart)=>d.segment===25?(d.multiplier===2?'BULL50':'BULL25'):`${['','S','D','T'][d.multiplier]}${d.segment}`;
function knownIntent(raw:any,targets:StatsDart[],success:boolean):boolean|undefined {
  if(success)return true;
  const aim=readX01AimedDouble(raw?.x01AimedDouble);
  if(typeof aim==="number")return targets.some(t=>t.multiplier===2&&t.segment===aim);
  if(aim===null&&targets.every(t=>t.multiplier===2))return false;
  if(aim!==null&&raw?.x01DoubleIntent===true&&targets.some(t=>t.multiplier===2))return true;
  if(typeof raw?.x01FinishIntent==='boolean')return raw.x01FinishIntent;
  if(raw?.x01DoubleIntent===false&&targets.every(t=>t.multiplier===2))return false;
  return undefined;
}
export function getDraftFinishCandidates(darts:readonly any[],before:number,outMode:string,config:X01ConfigV3) {
  if(darts.some(d=>d?.source==='visit_score'||d?.scoreInputMode==='visit_score'||d?.visitScoreInput!=null))return [];
  const result:{index:number;targets:StatsDart[];success:boolean;intent:boolean|undefined}[]=[];
  let remaining=before;
  for(const [index,d] of darts.slice(0,3).entries()) {
    const hit:StatsDart={segment:Number(d.v??d.segment??0),multiplier:Number(d.mult??d.multiplier??0) as StatsDart['multiplier']};
    const targets=oneDartFinishTargets(remaining,outMode);
    const p=previewX01Darts(config,remaining,outMode as X01ConfigV3['outMode'],[hit]);
    if(targets.length&&!isSyntheticX01Dart(d))result.push({index,targets,success:p.isFinish,intent:knownIntent(d,targets,p.isFinish)});
    remaining=p.remaining;if(p.bust||p.isFinish)break;
  }
  return result;
}

/** A pure replay projection; uses the very same progression rules as the engine,
 * including deciding-set extension and sudden death. Never infer intent from a miss.
 * In FFA continuation only the first finisher wins the leg/match; other places
 * do not create extra match/leg-winning darts. Scope filters statistics, not state. */
export function buildX01FinishPressure(config:X01ConfigV3,state:X01MatchStateV3,model:ReturnType<typeof buildFloatingStats>,scope?:{set?:number;leg?:number}):X01FinishPressureV1 {
  const teams=config.gameMode==='teams';
  const sideRows=model.sides.map(s=>row(s.id,s.name));
  const playerRows=teams?config.players.map(p=>row(`player:${p.id}`,p.name)):[];
  const rows=[...sideRows,...playerRows]; const byId=new Map(rows.map(r=>[r.id,r]));
  const sideId=(id:string)=>id.slice(id.indexOf(':')+1);
  const zero=()=>Object.fromEntries(model.sides.map(s=>[sideId(s.id),0]));
  const cursor={...state,legsWon:teams?{}:zero(),setsWon:teams?{}:zero(),teamLegsWon:teams?zero():undefined,teamSetsWon:teams?zero():undefined} as X01MatchStateV3;
  const ffa=isMultiContinueMode(config)&&config.players.length>2;
  let complete=!model.incomplete, previousSet=1, setEnded=false, matchEnded=false;
  const add=(c:FinishCounts,success:boolean,intent:boolean|undefined)=>{if(success||intent===true){c.attempts++;if(success)c.successes++;}else if(intent===undefined)c.unknown++;};
  const winner=(id:string)=>teams?{winnerTeamId:sideId(id)}:{winnerPlayerId:sideId(id)};
  const advance=(id:string,target:X01MatchStateV3)=>{applyLegWinV3(config,target,winner(id)); const s=checkSetWinV3(config,target);if(s)applySetWinV3(config,target,s);return {set:!!s,match:!!s&&!!checkMatchWinV3(config,target)};};
  for(const leg of model.legs){
    if(leg.set!==previousSet){if(!setEnded||matchEnded)complete=false;cursor.legsWon=teams?{}:zero();cursor.teamLegsWon=teams?zero():undefined;previousSet=leg.set;setEnded=false;}
    else if(setEnded||matchEnded)complete=false;
    cursor.currentSet=leg.set;cursor.currentLeg=leg.leg;
    const stakes=new Map(model.sides.map(s=>{const trial={...cursor,legsWon:{...cursor.legsWon},setsWon:{...cursor.setsWon},teamLegsWon:{...cursor.teamLegsWon},teamSetsWon:{...cursor.teamSetsWon}};const w=advance(s.id,trial);return [s.id,{set:ffa?false:w.set,match:ffa?true:w.match}];}));
    const scores:Record<string,number>=Object.fromEntries(model.sides.map(s=>[s.id,config.startScore]));
    const inScope=(!scope?.set||scope.set===leg.set)&&(!scope?.leg||scope.leg===leg.leg);
    let firstWinner:string|undefined, winningPlayer:string|undefined;
    for(const v of leg.visits){
      if(scores[v.sideId]!==v.before)complete=false;
      const stake=stakes.get(v.sideId); const selected=[byId.get(v.sideId),...(teams?[byId.get(`player:${v.playerId}`)]:[])].filter((r):r is FinishPressureRow=>!!r);
      if(firstWinner){if(inScope)selected.forEach(r=>r.skippedAfterWinner++);scores[v.sideId]=v.after;continue;}
      if(!stake){complete=false;continue;}
      const underPressure=model.sides.some(s=>s.id!==v.sideId&&oneDartFinishTargets(scores[s.id]??config.startScore,config.outMode).length>0);
      const opponentCheckout=model.sides.some(s=>s.id!==v.sideId&&isX01Finishable(scores[s.id]??config.startScore,config.outMode));
      const eligible:FinishLevel[]=['leg',...(stake.set?['set' as const]:[]),...(stake.match?['match' as const]:[])];
      if(inScope){
        for(const r of selected){
          if(v.bust&&isX01Finishable(v.before,config.outMode))r.checkoutBusts++;
          if(v.finish&&underPressure)r.maxPressureCheckout=Math.max(r.maxPressureCheckout??0,v.score);
          if(v.finish&&!v.scoreOnly&&!v.syntheticDartIndices?.length&&v.darts.length>=1&&v.darts.length<=3){const idx=v.darts.length-1;r.finishLengths[idx]=(r.finishLengths[idx]??0)+1;}
        }
        if(v.scoreOnly||v.syntheticDartIndices?.length){
          // Aggregate visits may hide any route to checkout: retain the known
          // successful terminal dart, but never certify their denominator.
          if(isX01Finishable(v.before,config.outMode)||v.finish||v.before<=180){for(const r of selected){
            const group=[...eligible.map(k=>r.level[k]),...(underPressure?[r.pressure]:[]),...(opponentCheckout?[r.againstCheckout]:[])];
            group.forEach(c=>{c.unobservedVisits++;if(v.finish){c.attempts++;c.successes++;}});r.firstDart.unobservedVisits++;eligible.forEach(k=>{const c=r.doubleFinishes![k];c.unobservedVisits++;if(config.outMode==="double"&&v.finish){c.attempts++;c.successes++;}updateStreak(r.streaks!.doubles[k],undefined);if(config.outMode==="double"&&v.finish)updateStreak(r.streaks!.doubles[k],true);});
          }}
        }else{
          let remaining=v.before;
          for(const [i,d] of v.darts.entries()){
            const targets=oneDartFinishTargets(remaining,config.outMode);
            const success=v.finish&&i===v.darts.length-1&&targets.some(t=>t.segment===d.segment&&t.multiplier===d.multiplier);
            if(targets.length){const intent=knownIntent({x01AimedDouble:v.aimedDouble?.[i],x01DoubleIntent:v.doubleIntent?.[i],x01FinishIntent:v.finishIntent?.[i]},targets,success);
              for(const r of selected){eligible.forEach(k=>add(r.level[k],success,intent));if(underPressure)add(r.pressure,success,intent);if(opponentCheckout)add(r.againstCheckout,success,intent);if(i===0)add(r.firstDart,success,intent);
                if(targets.some(t=>t.multiplier===2)){
                  const doubleTarget=targets.find(t=>t.multiplier===2)!;
                  const qualified=finishingDoubleIntent({x01AimedDouble:v.aimedDouble?.[i],x01DoubleIntent:v.doubleIntent?.[i]},doubleTarget.segment,success&&d.multiplier===2);
                  const doubleIntent=success?d.multiplier===2:qualified!==undefined?qualified:targets.every(t=>t.multiplier===2)?intent:undefined;
                  if(doubleIntent!==false)eligible.forEach(k=>{add(r.doubleFinishes![k],success&&d.multiplier===2,doubleIntent);updateStreak(r.streaks!.doubles[k],doubleIntent===undefined?undefined:success&&d.multiplier===2);});
                }}
            }
            remaining-=v.creditedPoints?.[i]??creditedX01Dart(config,remaining,d);
          }
        }
      }
      scores[v.sideId]=v.after;
      if(v.finish){firstWinner=v.sideId;winningPlayer=v.playerId;}
    }
    const won=firstWinner||leg.timedWinnerSideId;
    if(won){if(inScope){for(const r of rows){const winner=r.id===won||!!winningPlayer&&r.id===`player:${winningPlayer}`;if(teams&&r.id.startsWith("player:")&&!winningPlayer)updateStreak(r.streaks!.legs,undefined);else updateStreak(r.streaks!.legs,winner);}}const w=advance(won,cursor);setEnded=w.set;matchEnded=w.match;}
    else if(!leg.current)complete=false;
  }
  if(state.status==='match_end'&&!matchEnded&&!ffa&&!state.timerResult)complete=false;
  for(const r of rows)for(const c of [...levels.map(k=>r.level[k]),...levels.map(k=>r.doubleFinishes![k]),r.pressure,r.againstCheckout,r.firstDart])c.rate=complete&&c.attempts>0&&!c.unknown&&!c.unobservedVisits?100*c.successes/c.attempts:null;
  return {version:1,complete,rows};
}

export function readX01FinishPressure(v:unknown):X01FinishPressureV1|undefined {
  const p=v as X01FinishPressureV1;
  const n=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
  const count=(c:FinishCounts)=>c&&n(c.attempts)&&n(c.successes)&&c.successes<=c.attempts&&n(c.unknown)&&n(c.unobservedVisits)&&(c.rate===null||(typeof c.rate==='number'&&Number.isFinite(c.rate)&&c.rate>=0&&c.rate<=100));
  if(p?.version!==1||typeof p.complete!=='boolean'||!Array.isArray(p.rows)||!p.rows.every(r=>r&&typeof r.id==='string'&&typeof r.name==='string'&&levels.every(k=>count(r.level?.[k]))&&count(r.pressure)&&count(r.againstCheckout)&&count(r.firstDart)&&Array.isArray(r.finishLengths)&&r.finishLengths.length===3&&r.finishLengths.every(n)&&n(r.checkoutBusts)&&(r.maxPressureCheckout===null||n(r.maxPressureCheckout))&&n(r.skippedAfterWinner)))return undefined;
  const validStreak=(s:FinishStreak)=>s&&n(s.current)&&n(s.best)&&s.current<=s.best&&typeof s.uncertain==='boolean';
  if(p.rows.some(r=>r.doubleFinishes&&!levels.every(k=>count(r.doubleFinishes![k]))))return undefined;
  if(p.rows.some(r=>r.streaks&&(!validStreak(r.streaks.legs)||!levels.every(k=>validStreak(r.streaks!.doubles?.[k])))))return undefined;
  return p;
}

// Prefer a complete projection, then the newer one containing streaks. Old
// summary and compact copies may coexist and must not hide a valid snapshot.
export function readX01RecordFinishPressure(record:any):X01FinishPressureV1|undefined {
  const values=[record?.payload?.summary?.proFinishPressureV1,record?.summary?.proFinishPressureV1,record?.decoded?.summary?.proFinishPressureV1,record?.compact?.d?.xp,record?.payload?.compact?.d?.xp,record?.proFinishPressureV1];
  const valid=values.map(readX01FinishPressure).filter((p):p is X01FinishPressureV1=>!!p&&p.rows.length>0);
  return valid.find(p=>p.complete&&p.rows.every(r=>!!r.streaks))??valid.find(p=>p.complete)??valid[0];
}
