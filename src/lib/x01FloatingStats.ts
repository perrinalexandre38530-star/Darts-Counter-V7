import { readX01AimedDouble, finishingDoubleTarget, finishingDoubleIntent, resolveX01DoubleAim, type X01AimedDouble } from './x01AimedDouble';
import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { scoreDartV3, isFinishingDartValidV3, creditedX01Dart, hasX01EntryGate, isMultiContinueMode, previewX01Darts } from './x01v3/x01LogicV3';

export type StatsDart = { segment: number; multiplier: 0|1|2|3 };
export type StatsVisit = { id: number; playerId: string; sideId: string; before: number; after: number; score: number; bust: boolean; finish: boolean; darts: StatsDart[]; scoreOnly: boolean; enteredScore?: number | "BUST"; timestamp?: number; rawIndices?: number[]; doubleIntent?: (boolean | undefined)[]; aimedDouble?: (X01AimedDouble | undefined)[]; finishIntent?: (boolean | undefined)[]; syntheticDartIndices?: number[]; creditedPoints?: number[] };
export type StatsLeg = { key: string; set: number; leg: number; visits: StatsVisit[]; remaining: Record<string, number>; current: boolean; timedWinnerSideId?: string };
export type StatsSide = { id: string; name: string; members: string[] };
/** Older restricted-entry matches cannot be certified retroactively. */
export function supportsX01ProEntry(mode: unknown, version?: unknown): boolean { return mode === 'single' || mode === 'simple' || (version === 1 && (mode === 'double' || mode === 'master')); }
export function isSyntheticX01Dart(d: any): boolean { return !!(d?.autoFilled || d?.missingAsMiss || d?.source === 'missing_dart_miss'); }
export function isEstimatedX01Visit(v: StatsVisit): boolean { return v.scoreOnly || !!v.syntheticDartIndices?.length; }
export function buildFloatingStats(config: X01ConfigV3, state: X01MatchStateV3, raw: any[], parse: (d:any)=>StatsDart) {
  const players = config.players || [];
  const ids = players.map(p=>String(p.id));
  const sides: StatsSide[] = [];
  const byPlayer: Record<string,string> = {};
  if (config.gameMode === 'teams') for (const t of config.teams || []) {
    const members = ((t as any).players || (t as any).playerIds || []).map(String).filter((id:string)=>ids.includes(id));
    if (!members.length) continue;
    const id = `team:${t.id}`; sides.push({id,name:t.name,members}); members.forEach((p:string)=>{byPlayer[p]=id;});
  }
  for (const p of players) if (!byPlayer[p.id]) {const id=`player:${p.id}`; byPlayer[p.id]=id; sides.push({id,name:p.name,members:[p.id]});}
  const map = new Map<string,StatsLeg>();
  const currentKey = `${state.currentSet || 1}:${state.currentLeg || 1}`;
  const ensure = (set:number,leg:number) => {
    const key=`${set}:${leg}`;
    if (!map.has(key)) map.set(key,{key,set,leg,visits:[],remaining:Object.fromEntries(sides.map(s=>[s.id,config.startScore])),current:key===currentKey});
    return map.get(key)!;
  };
  const unsupportedEntry = !supportsX01ProEntry(config.inMode, config.entryRulesVersion);
  let incomplete = unsupportedEntry;
  let pending: {leg:StatsLeg;pid:string;darts:StatsDart[];scoreOnly:boolean;before:number;after:number;stamp:string;batch:boolean;enteredScore?:number|"BUST";timestamp?:number; rawIndices:number[]; doubleIntent:(boolean|undefined)[]; aimedDouble:(X01AimedDouble|undefined)[]; finishIntent:(boolean|undefined)[]; syntheticDartIndices:number[];creditedPoints:number[]} | null=null;
  let seq=0;
  let skipBatch: string|null=null;
  let lastSet=1, lastLeg=1;
  const finishedLegs = new Set<string>();
  const continuesRanking = isMultiContinueMode(config) && players.length > 2;
  const finishVisit = (bust:boolean,finish:boolean) => {
    if (!pending) return;
    const p=pending, sideId=byPlayer[p.pid], after=bust?p.before:p.after;
    p.leg.remaining[sideId]=after;
    p.leg.visits.push({id:++seq,playerId:p.pid,sideId,before:p.before,after,score:Math.max(0,p.before-after),bust,finish,darts:p.darts,scoreOnly:p.scoreOnly,enteredScore:p.enteredScore,timestamp:p.timestamp,rawIndices:p.rawIndices,doubleIntent:p.doubleIntent,aimedDouble:p.aimedDouble,finishIntent:p.finishIntent,syntheticDartIndices:p.syntheticDartIndices,creditedPoints:p.creditedPoints});
    if (finish) finishedLegs.add(p.leg.key);
    if ((bust||finish)&&p.batch&&p.stamp) skipBatch=p.stamp;
    pending=null;
  };
  const hasMultipleLegs=(state.currentSet||1)>1||(state.currentLeg||1)>1;
  for (const [rawIndex,d] of (raw || []).entries()) {
    const pid=String(d?.playerId??d?.pid??d?.profileId??d?.p??'');
    if (!byPlayer[pid]) {incomplete=true;continue;}
    const set=Number(d?.setNo??d?.setIndex??d?.currentSet??1);
    const leg=Number(d?.legInSet??d?.currentLeg??d?.matchLegNo??d?.legNo??1);
    if (hasMultipleLegs && (d?.setNo==null&&d?.setIndex==null&&d?.currentSet==null || d?.legInSet==null&&d?.currentLeg==null&&d?.matchLegNo==null&&d?.legNo==null)) {incomplete=true;continue;}
    if (!Number.isInteger(set)||!Number.isInteger(leg)||set<1||leg<1) {incomplete=true;continue;}
    if (set > (state.currentSet||1) || (set === (state.currentSet||1) && leg > (state.currentLeg||1)) || set < lastSet || (set === lastSet && leg < lastLeg)) {incomplete=true;continue;}
    lastSet=set;lastLeg=leg;
    const group=ensure(set,leg);
    const batch=['manual','bot','visit_score','external_visit','missing_dart_miss'].includes(String(d?.source)) || d?.scoreInputMode==='visit_score';
    const stamp=batch&&d?.ts!=null?`${group.key}:${pid}:${d.ts}`:'';
    if (skipBatch && stamp===skipBatch) continue;
    if (skipBatch!==stamp) skipBatch=null;
    if (!continuesRanking && finishedLegs.has(group.key)) {incomplete=true;continue;}
    if (pending && (pending.pid!==pid||pending.leg.key!==group.key||(pending.stamp&&stamp&&pending.stamp!==stamp))) {incomplete=true;pending=null;}
    if (!pending) {const before: number=group.remaining[byPlayer[pid]];if(before===0){incomplete=true;continue;}pending={leg:group,pid,darts:[],scoreOnly:false,before,after:before,stamp,batch,timestamp:typeof d?.ts==='number'?d.ts:undefined,rawIndices:[],doubleIntent:[],aimedDouble:[],finishIntent:[],syntheticDartIndices:[],creditedPoints:[]};}
    const hit={...parse(d)};
    if (!Number.isInteger(hit.segment)||!Number.isInteger(hit.multiplier)||hit.multiplier<0||hit.multiplier>3||hit.segment<0||(hit.segment>20&&hit.segment!==25)||(hit.segment===25&&hit.multiplier===3)) {incomplete=true;pending=null;continue;}
    if (Number(d?.multiplier??d?.mult??d?.m)===0) hit.multiplier=0;
    pending.scoreOnly ||= d?.source==='visit_score'||d?.scoreInputMode==='visit_score'||d?.visitScoreInput!=null;
    if(d?.visitScoreInput==='BUST'||typeof d?.visitScoreInput==='number') pending.enteredScore=d.visitScoreInput;
    const points=creditedX01Dart(config,pending.after,hit);
    if (hasX01EntryGate(config) && pending.scoreOnly) incomplete=true;
    pending.creditedPoints.push(points);
    if (isSyntheticX01Dart(d)) pending.syntheticDartIndices.push(pending.darts.length);
    pending.darts.push(hit);pending.rawIndices.push(rawIndex);pending.doubleIntent.push(typeof d?.x01DoubleIntent==='boolean'?d.x01DoubleIntent:undefined);pending.aimedDouble.push(readX01AimedDouble(d?.x01AimedDouble));pending.finishIntent.push(typeof d?.x01FinishIntent==='boolean'?d.x01FinishIntent:undefined);pending.after-=points;
    const out=String(config.outMode);
    const finish=pending.after===0&&isFinishingDartValidV3(config.outMode,{...hit,score:points});
    const bust=pending.after<0||(pending.after===0&&!finish)||(pending.after===1&&out!=='single'&&out!=='simple');
    if (bust||finish||pending.darts.length===3) finishVisit(bust,finish);
  }
  // A partial (external) visit is not counted until the engine commits it.
  const current=ensure(state.currentSet||1,state.currentLeg||1);
  for (const side of sides) {
    const expected=pending?.leg===current&&byPlayer[pending.pid]===side.id?pending.after:current.remaining[side.id];
    for (const member of side.members) {const remaining=state.scores?.[member];if (!Number.isFinite(remaining)||remaining!==expected) incomplete=true;}
  }
  const timer = state.timerResult;
  const event = state.timerEvent;
  if (state.status === 'match_end' && event && timer && (timer.reason === 'timer' || timer.reason === 'timer_bull') && event.beforeStatus === 'playing') {
    const timedLeg = ensure(event.currentSet, event.currentLeg);
    const side = sides.find(s => s.id === `${config.gameMode === 'teams' ? 'team' : 'player'}:${timer.winnerSideId}`);
    if (side && !timedLeg.visits.some(v=>v.finish)) timedLeg.timedWinnerSideId = side.id;
  }
  // At clock expiry, an already recorded partial visit is final, not a draft.
  // Preserve its actual darts and credited points without padding or checkout.
  if (pending && pending.leg === current && event?.beforeStatus === 'playing' &&
      state.status === 'match_end' && (timer?.reason === 'timer' || timer?.reason === 'timer_bull' || timer?.reason === 'timer_draw') &&
      event.dartCount === raw.length && event.currentSet === current.set && event.currentLeg === current.leg) {
    finishVisit(false,false);
  }
  const legs=[...map.values()].sort((a,b)=>a.set-b.set||a.leg-b.leg);
  if (state.status === 'match_end' && !current.visits.some(v=>v.finish) && !current.timedWinnerSideId && timer?.reason !== 'timer_draw') incomplete=true;
  if (pending && (state.status !== 'playing' || pending.leg !== current)) incomplete=true;
  if (legs.some((l,i)=>i===0 ? l.set!==1||l.leg!==1 : l.set===legs[i-1].set ? l.leg!==legs[i-1].leg+1 : l.set!==legs[i-1].set+1||l.leg!==1) || legs.some(l=>!l.current&&!l.visits.some(v=>v.finish))) incomplete=true;
  return {sides,legs,incomplete,unsupportedEntry};
}

const finishSets=new Map<string,Set<number>>();
function getFinishable(outMode:X01ConfigV3['outMode']) {
  const cached=finishSets.get(outMode);if(cached)return cached;
  // Exact mathematical finishability in <= 3 darts, including straight/master 171–180.
  const values = new Set<number>([0]);
  const last = new Set<number>();
  for (const segment of [...Array.from({length:20},(_,i)=>i+1),25]) for (const multiplier of [1,2,3] as const) {
    if (segment===25&&multiplier===3) continue;
    const score=scoreDartV3({segment,multiplier}); values.add(score);
    if(isFinishingDartValidV3(outMode,{segment,multiplier,score})) last.add(score);
  }
  const finishable=new Set<number>();
  for(const a of values) for(const b of values) for(const c of last) finishable.add(a+b+c);
  finishSets.set(outMode,finishable);return finishable;
}
/** Read-only checkout availability for longitudinal pressure analysis. */
export function isX01Finishable(remaining:number,outMode:X01ConfigV3['outMode']) {return getFinishable(outMode).has(remaining);}
export function summarizeFloatingVisits(visits:StatsVisit[],outMode:X01ConfigV3['outMode']) {
  let points=0,darts=0,best=0,busts=0,finishes=0,opportunities=0,bestFinish=0,knownDarts=0,finishTotal=0,finish100=0;
  const buckets=[0,0,0,0,0],hits=[0,0,0,0,0,0],segments=Array.from({length:20},()=>[0,0,0]);
  const finishable=getFinishable(outMode);
  for(const v of visits){
    points+=v.score;darts+=v.darts.length;best=Math.max(best,v.score);busts+=Number(v.bust);
    buckets[v.score===180?4:v.score>=140?3:v.score>=100?2:v.score>=60?1:0]++;
    if(v.finish||finishable.has(v.before)) opportunities++;
    if(v.finish){finishes++;finishTotal+=v.score;finish100+=Number(v.score>=100);bestFinish=Math.max(bestFinish,v.score);}
    if(v.scoreOnly)continue;
    for(const [i,d] of v.darts.entries()){if(v.syntheticDartIndices?.includes(i))continue;knownDarts++;const s=d.segment,m=d.multiplier;
      if(!s||!m){hits[0]++;continue;} if(s===25){hits[m===2?5:4]++;continue;}
      if(s>=1&&s<=20){hits[m]++;segments[s-1][m-1]++;}
    }
  }
  return {points,darts,best,busts,finishes,opportunities,bestFinish,finish100,avgFinish:finishes?finishTotal/finishes:null,buckets,hits,segments,knownDarts,visits:visits.length,estimated:visits.some(isEstimatedX01Visit),avg:darts?points*3/darts:null};
}

/** Moyenne 3D sur les neuf premières fléchettes des manches qui en contiennent neuf. */
export function summarizeOpeningNine(legs: StatsLeg[], accepts: (v: StatsVisit) => boolean) {
  let total=0, count=0, estimated=false;
  for (const leg of legs) {
    let darts=0,points=0,hasEstimate=false;
    for (const v of leg.visits.filter(accepts)) {
      const n=Math.min(9-darts,v.darts.length);
      if (n<=0) break;
      hasEstimate ||= isEstimatedX01Visit(v);
      if (!v.bust) points+=n===v.darts.length?v.score:v.darts.slice(0,n).reduce((a,d,i)=>a+(v.creditedPoints?.[i]??scoreDartV3(d)),0);
      darts+=n;
    }
    if (darts===9) {total+=points;count++;estimated ||= hasEstimate;}
  }
  return {avg:count?total/(count*3):null,count,estimated};
}

export type LiveRankInput={id:string;name:string;score:number;color?:string};
/** The compact ranking remains untouched. This is a read-only, explicit ranking view. */
export function buildFloatingRanking(config:X01ConfigV3,state:X01MatchStateV3,live:LiveRankInput[],scope:'leg'|'match') {
  const teams=config.gameMode==='teams';
  const order=!teams && config.multiFinishMode==='continue_ranking' ? (state.finishOrder||[]).map(String):[];
  const finalRows=!teams && state.status==='match_end' && Array.isArray((state as any).summary?.rankings) ? (state as any).summary.rankings:[];
  const finalOrder=finalRows.map((r:any)=>String(r.id));
  const rows=live.map(r=>({...r,id:String(r.id),legs: (teams?state.teamLegsWon:state.legsWon)?.[r.id]??0,sets:(teams?state.teamSetsWon:state.setsWon)?.[r.id]??0,arrival:order.indexOf(String(r.id))+1}));
  const ordered=(id:string,ids:string[])=>{const n=ids.indexOf(id);return n<0?Infinity:n;};
  const cmp=(a:typeof rows[number],b:typeof rows[number])=>{
    if(scope==='match'&&finalOrder.length&&(finalOrder.includes(a.id)||finalOrder.includes(b.id)))return ordered(a.id,finalOrder)-ordered(b.id,finalOrder);
    if(scope==='leg' || (scope==='match'&&order.length&&config.multiFinishMode==='continue_ranking')) {
      if(a.arrival||b.arrival)return (a.arrival||Infinity)-(b.arrival||Infinity);
    }
    if(scope==='match')return b.sets-a.sets||b.legs-a.legs;
    return a.score-b.score;
  };
  const sorted=rows.sort(cmp);let rank=0;
  return sorted.map((r,i)=>{if(i===0||cmp(sorted[i-1],r)!==0)rank=i+1;return {...r,rank};});
}
export function filterFloatingLog(legs:StatsLeg[],legKey:string|null,player:string|null,filter:'all'|'bust'|'finish'|'power',reverse:boolean) {
  const items=legs.filter(l=>!legKey||l.key===legKey).flatMap(l=>l.visits.map(v=>({...v,set:l.set,leg:l.leg})));
  const result=items.filter(v=>(!player||v.playerId===player)&&(filter==='all'||(filter==='bust'&&v.bust)||(filter==='finish'&&v.finish)||(filter==='power'&&v.score>=100)));
  return reverse?result.reverse():result;
}
export function summarizeLegPerformance(legs:StatsLeg[],sideId:string) {
  const wins=legs.filter(l=>(l.visits.find(v=>v.finish)?.sideId ?? l.timedWinnerSideId)===sideId);
  const counts=wins.map(l=>l.visits.filter(v=>v.sideId===sideId).reduce((n,v)=>n+v.darts.length,0));
  const played=legs.filter(l=>(l.visits.some(v=>v.finish)||!!l.timedWinnerSideId)&&(l.visits.some(v=>v.sideId===sideId)||l.timedWinnerSideId===sideId)).length;
  return {wins:wins.length,played,winRate:played?100*wins.length/played:null,avgDarts:counts.length?counts.reduce((a,b)=>a+b,0)/counts.length:null,bestDarts:counts.length?Math.min(...counts):null,estimated:wins.some(l=>l.visits.some(v=>v.sideId===sideId&&isEstimatedX01Visit(v)))};
}

/** A hit records outcome, not intent. Only a confirmed finishing double or explicit
 * annotation is a known attempt. Never manufacture missed-double counts. */
export function getDoubleCandidates(visits: StatsVisit[], outMode: X01ConfigV3['outMode']) {
  if (outMode !== 'double' && outMode !== 'master') return [];
  return visits.flatMap(v => {
    if (v.scoreOnly) return [];
    let remaining = v.before;
    return v.darts.flatMap((d,i) => {
      const before = remaining;
      remaining -= v.creditedPoints?.[i] ?? scoreDartV3(d);
      const target = before === 50 ? 25 : before >= 2 && before <= 40 && before % 2 === 0 ? before / 2 : null;
      if (target === null || v.syntheticDartIndices?.includes(i)) return [];
      const success = v.finish && i === v.darts.length - 1 && d.multiplier === 2 && d.segment === target;
      const intent = finishingDoubleIntent({x01AimedDouble:v.aimedDouble?.[i],x01DoubleIntent:v.doubleIntent?.[i]},target,success);
      return [{visitId:v.id,playerId:v.playerId,index:i,rawIndex:v.rawIndices?.[i],before,target,success,intent,hit:d}];
    });
  });
}
export function summarizeDoubleAttempts(visits: StatsVisit[], outMode: X01ConfigV3['outMode']) {
  const candidates = getDoubleCandidates(visits,outMode);
  const count = (items: typeof candidates) => {
    const attempts = items.filter(d=>d.intent===true).length;
    const successes = items.filter(d=>d.success).length;
    const unknown = items.filter(d=>d.intent===undefined).length;
    return { attempts,successes,unknown,rate:attempts && !unknown ? successes*100/attempts : null };
  };
  const total = count(candidates);
  const scoreOnly = visits.filter(v=>v.scoreOnly).length;
  const syntheticDarts = visits.reduce((n,v)=>n+(v.syntheticDartIndices?.length||0),0);
  return {...total,rate:scoreOnly||syntheticDarts?null:total.rate,scoreOnly,syntheticDarts,targets:[...Array.from({length:20},(_,i)=>i+1),25].map(target=>({target,...count(candidates.filter(d=>d.target===target)),...(scoreOnly||syntheticDarts?{rate:null}:{})}))};
}

/** Only two opposing sides have an unambiguous hold/break interpretation. */
export function summarizeHoldBreak(legs: StatsLeg[], sideId: string, sideCount: number, incomplete: boolean) {
  if (sideCount !== 2 || incomplete) return null;
  let holds=0,breaks=0,started=0,receiving=0;
  for (const leg of legs) {
    const opener=leg.visits[0]?.sideId, winner=leg.visits.find(v=>v.finish)?.sideId;
    if (!opener || !winner) continue;
    if(opener===sideId){started++;if(winner===sideId) holds++;}
    else {receiving++;if(winner===sideId) breaks++;}
  }
  return {holds,breaks,started,receiving,holdRate:started?holds*100/started:null,breakRate:receiving?breaks*100/receiving:null};
}
export function summarizeProPerformance(visits: StatsVisit[], outMode: X01ConfigV3['outMode']) {
  const finishable=getFinishable(outMode);
  const scoring=visits.filter(v=>!v.finish&&!finishable.has(v.before));
  const finishing=visits.filter(v=>v.finish||finishable.has(v.before));
  let points=0,darts=0;
  const progression=visits.map(v=>{points+=v.score;darts+=v.darts.length;return darts?3*points/darts:0;});
  const full=visits.filter(v=>v.darts.length===3);
  const mean=full.length?full.reduce((n,v)=>n+v.score,0)/full.length:0;
  const deviation=full.length>=2?Math.sqrt(full.reduce((n,v)=>n+(v.score-mean)**2,0)/full.length):null;
  return {scoring:summarizeFloatingVisits(scoring,outMode),finishing:summarizeFloatingVisits(finishing,outMode),progression,deviation};
}

/** Optional pre-validation controls: only real, entered darts, stop at the
 * first terminal dart. Never treat a padded or score-only hit as intent. */
export function getDraftDoubleCandidates(darts: readonly any[], before: number, outMode: string, config?: X01ConfigV3) {
  if (outMode !== 'double' && outMode !== 'master') return [];
  if (!Number.isFinite(before) || before <= 0 || darts.some(d => d?.source === 'visit_score' || d?.scoreInputMode === 'visit_score' || d?.visitScoreInput != null)) return [];
  const result: {index:number;target:number;success:boolean;intent:boolean|undefined;hit:StatsDart}[] = [];
  let remaining = before;
  for (let i = 0; i < Math.min(3, darts.length); i++) {
    const raw = darts[i];
    const hit: StatsDart = {segment:Number(raw?.v ?? raw?.segment ?? 0),multiplier:Number(raw?.mult ?? raw?.multiplier ?? 0) as StatsDart['multiplier']};
    const target = remaining === 50 ? 25 : remaining >= 2 && remaining <= 40 && remaining % 2 === 0 ? remaining / 2 : null;
    remaining -= creditedX01Dart(config, remaining, hit);
    const finish = remaining === 0 && isFinishingDartValidV3(outMode,{...hit,score:scoreDartV3(hit)});
    if (target !== null && !raw?.autoFilled && !raw?.missingAsMiss && raw?.source !== 'missing_dart_miss') {
      const success = finish && hit.multiplier === 2 && hit.segment === target;
      const intent = finishingDoubleIntent(raw,target,success);
      result.push({index:i,target,success,intent,hit});
    }
    if (remaining <= 1) break;
  }
  return result;
}

/** After-visit editor: all physically entered darts, including preparation,
 * stopping exactly at terminal BUST/FINISH. No score-only or synthetic intent. */
export function getDraftAimedDoubles(darts:readonly any[],before:number,outMode:string,config?:X01ConfigV3){
  if (!Number.isFinite(before)||before<=0||darts.some(d=>d?.source==='visit_score'||d?.scoreInputMode==='visit_score'||d?.visitScoreInput!=null))return [];
  const result:{index:number;before:number;target:number|null;aim:X01AimedDouble|undefined;success:boolean;hit:StatsDart}[]=[];
  let remaining=before;
  for(const [index,raw] of darts.slice(0,3).entries()){
    const hit:StatsDart={segment:Number(raw?.v??raw?.segment??0),multiplier:Number(raw?.mult??raw?.multiplier??0) as StatsDart['multiplier']};
    const p=previewX01Darts(config,remaining,outMode as X01ConfigV3['outMode'],[hit]);
    const target=finishingDoubleTarget(remaining);
    const success=p.isFinish&&hit.multiplier===2&&hit.segment===target;
    if(!isSyntheticX01Dart(raw))result.push({index,before:remaining,target,aim:resolveX01DoubleAim(raw,remaining,success,hit,outMode),success,hit});
    remaining=p.remaining;
    if(p.bust||p.isFinish)break;
  }
  return result;
}
type AimCount={attempts:number;successes:number;unknown:number;rate:number|null};
export type X01AllDoubleStats=AimCount & {preparation:AimCount;finishing:AimCount;scoreOnly:number;syntheticDarts:number;targets:(AimCount&{target:number})[]};
export function summarizeAimedDoubles(visits:StatsVisit[],outMode:X01ConfigV3['outMode']):X01AllDoubleStats {
  const blank=():AimCount=>({attempts:0,successes:0,unknown:0,rate:null});
  const all=blank(),preparation=blank(),finishing=blank();
  const targets=[...Array.from({length:20},(_,i)=>i+1),25].map(target=>({target,...blank()}));
  let scoreOnly=0,syntheticDarts=0;
  const add=(c:AimCount,success:boolean)=>{c.attempts++;if(success)c.successes++;};
  for(const v of visits){
    if(v.scoreOnly){scoreOnly++;continue;}
    let remaining=v.before;
    for(const [i,d] of v.darts.entries()){
      const target=finishingDoubleTarget(remaining);
      const checkout=v.finish&&i===v.darts.length-1&&target!==null&&d.segment===target&&d.multiplier===2;
      if(v.syntheticDartIndices?.includes(i))syntheticDarts++;
      else{
        const aim=resolveX01DoubleAim({x01AimedDouble:v.aimedDouble?.[i],x01DoubleIntent:v.doubleIntent?.[i]},remaining,checkout,d,outMode);
        if(aim===undefined){
          all.unknown++;preparation.unknown++;
          if(target!==null&&v.doubleIntent?.[i]!==false)finishing.unknown++;
        }else if(aim!==null){
          const isFinish=target===aim;
          const hit=d.segment===aim&&d.multiplier===2;
          add(all,hit);add(targets.find(t=>t.target===aim)!,hit);
          add(isFinish?finishing:preparation,isFinish?checkout:hit);
        }
      }
      remaining-=v.creditedPoints?.[i]??scoreDartV3(d);
    }
  }
  // An unknown target cannot be attributed to any sector; omit sector percentage
  // whenever some physical darts remain unqualified. Confirmed counts still shown.
  for(const c of [all,preparation,finishing,...targets])c.rate=!scoreOnly&&!syntheticDarts&&!c.unknown&&c.attempts&&(!targets.includes(c as any)||!all.unknown)?100*c.successes/c.attempts:null;
  return {...all,preparation,finishing,scoreOnly,syntheticDarts,targets};
}

/** Derived archive projection; original tagged replay remains the source. */
export function buildArchivedDoubleStats(config: X01ConfigV3, state: X01MatchStateV3, raw: any[], parse: (d:any)=>StatsDart) {
  if (!supportsX01ProEntry(config.inMode, config.entryRulesVersion)) return undefined;
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const model = buildFloatingStats(config,state,raw,parse);
  const visits = model.legs.flatMap(l=>l.visits);
  if (!visits.length) return undefined;
  return {
    version: 1 as const,
    incomplete: model.incomplete,
    players: config.players.map(p => {
      const stats = summarizeDoubleAttempts(visits.filter(v=>v.playerId===p.id), config.outMode);
      const aimed=summarizeAimedDoubles(visits.filter(v=>v.playerId===p.id),config.outMode);
      if(model.incomplete){aimed.rate=null;aimed.preparation.rate=null;aimed.finishing.rate=null;aimed.targets.forEach(t=>t.rate=null);}
      return {id:p.id, ...stats, aimed, rate:model.incomplete ? null : stats.rate,
        targets:stats.targets.filter(t=>t.attempts||t.unknown).map(t=>({...t,rate:model.incomplete||stats.scoreOnly?null:t.rate}))};
    }),
  };
}

/** Validate persisted double projections before using them in history/UI. Old V1
 * snapshots may omit syntheticDarts; do not require new fields retroactively. */
export function readArchivedDoubleStats(value: unknown): ReturnType<typeof buildArchivedDoubleStats> {
  const v=value as NonNullable<ReturnType<typeof buildArchivedDoubleStats>>|undefined;
  const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
  const validCounts=(r:any)=>!!r&&count(r.attempts)&&count(r.successes)&&count(r.unknown)&&r.successes<=r.attempts;
  const validRate=(r:any,blocked:boolean)=>r.rate===null||(!blocked&&r.attempts>0&&!r.unknown&&typeof r.rate==='number'&&Number.isFinite(r.rate)&&Math.abs(r.rate-100*r.successes/r.attempts)<1e-8);
  if(v?.version!==1||typeof v.incomplete!=='boolean'||!Array.isArray(v.players)||!v.players.length)return undefined;
  const ids=new Set<string>();
  for(const p of v.players){
    if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||!validCounts(p)||!count(p.scoreOnly)||(p.syntheticDarts!=null&&!count(p.syntheticDarts))||!validRate(p,v.incomplete||!!p.scoreOnly||!!p.syntheticDarts)||!Array.isArray(p.targets))return undefined;
    if(p.aimed!==undefined){
      const a=p.aimed; if(!a||typeof a!=='object')return undefined; const blocked=v.incomplete||!!a.scoreOnly||!!a.syntheticDarts;
      if(!validCounts(a)||!count(a.scoreOnly)||!count(a.syntheticDarts)||!validRate(a,blocked)||!validCounts(a.preparation)||!validCounts(a.finishing)||!validRate(a.preparation,blocked)||!validRate(a.finishing,blocked)||!Array.isArray(a.targets)||a.targets.length!==21||new Set(a.targets.map(t=>t?.target)).size!==21||a.targets.some(t=>!validCounts(t)||!((t.target>=1&&t.target<=20&&Number.isInteger(t.target))||t.target===25)||!validRate(t,blocked||!!a.unknown))||a.targets.reduce((n,t)=>n+t.attempts,0)!==a.attempts||a.targets.reduce((n,t)=>n+t.successes,0)!==a.successes||a.preparation.attempts+a.finishing.attempts!==a.attempts||a.preparation.successes+a.finishing.successes!==a.successes)return undefined;
    }
    ids.add(p.id);const targets=new Set<number>();
    for(const t of p.targets){
      if(!t||!count(t.target)||!((t.target>=1&&t.target<=20)||t.target===25)||targets.has(t.target)||!validCounts(t)||!validRate(t,v.incomplete||!!p.scoreOnly||!!p.syntheticDarts))return undefined;
      targets.add(t.target);
    }
    if(['attempts','successes','unknown'].some(key=>p.targets.reduce((n,t)=>n+t[key as 'attempts'|'successes'|'unknown'],0)!==p[key as 'attempts'|'successes'|'unknown']))return undefined;
  }
  return v;
}
