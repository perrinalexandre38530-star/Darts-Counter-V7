import { nineDarterCrowdReaction } from './x01CrowdReactions';
import { getAdaptiveCheckoutSuggestionV3 } from './x01CheckoutV3';

export const X01_ACHIEVEMENTS = [
  {id:'nine', title:'9-DARTER', fr:'9-darters réussis', en:'9-darters hit', color:'#ffd36c'},
  {id:'bigFish', title:'BIG FISH', fr:'Big Fish · finish 170', en:'Big Fish · 170 checkout', color:'#4de4ff'},
  {id:'max180', title:'180', fr:'180 · maximum', en:'180 · maximum', color:'#ffce55'},
  {id:'score177', title:'177', fr:'177', en:'177', color:'#ff8e5e'},
  {id:'score174', title:'174', fr:'174', en:'174', color:'#ff8e5e'},
  {id:'score171', title:'171', fr:'171', en:'171', color:'#ff8e5e'},
  {id:'score170', title:'170', fr:'170 · score', en:'170 · score', color:'#4de4ff'},
  {id:'score168', title:'168', fr:'168', en:'168', color:'#ffce55'},
  {id:'score167', title:'167', fr:'167', en:'167', color:'#62dfff'},
  {id:'score165', title:'165', fr:'165', en:'165', color:'#ff8e5e'},
  {id:'score164', title:'164', fr:'164', en:'164', color:'#79f0ad'},
  {id:'score162', title:'162', fr:'162', en:'162', color:'#cf91ff'},
  {id:'score161', title:'161', fr:'161', en:'161', color:'#cf91ff'},
  {id:'score160', title:'160', fr:'160', en:'160', color:'#ff6576'},
  {id:'score159', title:'159', fr:'159', en:'159', color:'#ffce55'},
  {id:'score158', title:'158', fr:'158', en:'158', color:'#62dfff'},
  {id:'score157', title:'157', fr:'157', en:'157', color:'#ff8e5e'},
  {id:'score156', title:'156', fr:'156', en:'156', color:'#79f0ad'},
  {id:'score155', title:'155', fr:'155', en:'155', color:'#cf91ff'},
  {id:'score154', title:'154', fr:'154', en:'154', color:'#ff6576'},
  {id:'score153', title:'153', fr:'153', en:'153', color:'#cf91ff'},
  {id:'score152', title:'152', fr:'152', en:'152', color:'#ff6576'},
  {id:'score151', title:'151', fr:'151', en:'151', color:'#62dfff'},
  {id:'score150', title:'150', fr:'150 · score', en:'150 · score', color:'#ffce55'},
  {id:'tripleBull', title:'TRIPLE BULL', fr:'150 · Bullseye ×3', en:'150 · Bullseye ×3', color:'#ff6576'},
  {id:'highCheckout', title:'FINISH', fr:'Finish 160 / 161 / 164 / 167', en:'160 / 161 / 164 / 167 checkout', color:'#79f0ad'},
  {id:'nineMiss', title:'9-DARTER', fr:'9-darters manqués', en:'9-darters missed', color:'#b6bcc9'},
] as const;
export type X01AchievementId = typeof X01_ACHIEVEMENTS[number]['id'];
/** All standard-board 3-dart scores from 150 to 180; impossible totals deliberately absent. */
export const X01_HIGH_SCORE_IDS = {
  180:'max180',
  177:'score177',
  174:'score174',
  171:'score171',
  170:'score170',
  168:'score168',
  167:'score167',
  165:'score165',
  164:'score164',
  162:'score162',
  161:'score161',
  160:'score160',
  159:'score159',
  158:'score158',
  157:'score157',
  156:'score156',
  155:'score155',
  154:'score154',
  153:'score153',
  152:'score152',
  151:'score151',
  150:'score150',
} as const satisfies Record<number,X01AchievementId>;
export const X01_HIGH_SCORES = Object.keys(X01_HIGH_SCORE_IDS).map(Number).sort((a,b)=>a-b);
export function x01HighScoreId(score:number):X01AchievementId|undefined {
  return Object.prototype.hasOwnProperty.call(X01_HIGH_SCORE_IDS,score)
    ? X01_HIGH_SCORE_IDS[score as keyof typeof X01_HIGH_SCORE_IDS]
    : undefined;
}
export type X01AchievementCounts = Partial<Record<X01AchievementId,number>>;
export type X01AchievementMap = Record<string,X01AchievementCounts>;
export type AchievementEvent = {id:X01AchievementId; score:number; playerId:string; set:number; leg:number; visitId:number};
type Visit = {id?:number;idx?:number;playerId?:string;pid?:string;before?:number;scoreBefore?:number;after?:number;scoreAfter?:number;score?:number;finish?:boolean;isFinish?:boolean;bust?:boolean;isBust?:boolean;darts?:any[];scoreOnly?:boolean;scoreInputMode?:string;enteredScore?:unknown;visitScoreInput?:unknown;syntheticDartIndices?:number[];creditedPoints?:number[]};
type Rules = {startScore?:unknown;outMode?:unknown;gameMode?:unknown;teams?:unknown;inMode?:unknown};
const legalHit = (d:any) => {
  const s=Number(d?.segment??d?.v),m=Number(d?.multiplier??d?.mult);
  return Number.isInteger(s)&&Number.isInteger(m)&&m>=0&&m<=(s===25?2:3)&&((s>=1&&s<=20)||s===25||s===0);
};
const points = (d:any) => Number(d.segment??d.v)*Number(d.multiplier??d.mult);
const exact = (v:Visit) => !!v.darts?.length&&!v.scoreOnly&&v.scoreInputMode!=='visit_score'&&v.visitScoreInput==null&&v.enteredScore==null&&!v.syntheticDartIndices?.length&&v.darts.every(d=>legalHit(d)&&!d.autoFilled&&!d.missingAsMiss&&d.source!=='missing_dart_miss'&&d.source!=='visit_score'&&d.scoreInputMode!=='visit_score'&&d.visitScoreInput==null);
const before = (v:Visit) => Number(v.before??v.scoreBefore);
const after = (v:Visit) => Number(v.after??v.scoreAfter);
const busted = (v:Visit) => !!(v.bust??v.isBust);
const finished = (v:Visit) => !!(v.finish??v.isFinish);
const pidOf = (v:Visit) => String(v.playerId??v.pid??'');
const actualScore = (v:Visit) => before(v)-after(v);
const validScore = (v:Visit) => !busted(v)&&Number.isInteger(before(v))&&Number.isInteger(after(v))&&after(v)>=0&&actualScore(v)>=0&&actualScore(v)<=180&&Number(v.score??actualScore(v))===actualScore(v);
const realTriple = (v:Visit,s:number,m:number) => exact(v)&&v.darts!.length===3&&v.darts!.every(d=>Number(d.segment??d.v)===s&&Number(d.multiplier??d.mult)===m);
const eligibleRules = (c:Rules) => Number(c.startScore)===501&&String(c.outMode)==='double'&&c.gameMode!=='teams'&&!(Array.isArray(c.teams)&&c.teams.length);
const checkout = (s:number) => s>=141&&s<=170&&!!getAdaptiveCheckoutSuggestionV3({score:s,dartsLeft:3,outMode:'double'});
const validThree = (v:Visit) => exact(v)&&v.darts!.length===3&&validScore(v)&&!finished(v)&&v.darts!.reduce((n,d)=>n+points(d),0)===actualScore(v);

/** Only actual visits; one attempt per player and leg, and no attempt if the third turn never occurred. */
export function detectLegAchievements(visits:readonly Visit[],rules:Rules,set=1,leg=1):AchievementEvent[] {
  const events:AchievementEvent[]=[];
  const own=new Map<string,Visit[]>();
  for (const v of visits) {
    const pid=pidOf(v); if(!pid)continue;
    const previous=own.get(pid)??[]; own.set(pid,[...previous,v]);
    const push=(id:X01AchievementId,score=actualScore(v))=>events.push({id,score,playerId:pid,set,leg,visitId:Number(v.id??v.idx??0)});
    // The visit score is recorded, not reconstructed from a guessed segment pattern.
    // Special Triple Bull and nine-darter require real per-dart evidence.
    const recordedScore=v.enteredScore??v.visitScoreInput;
    const scoreEvidence=exact(v)?v.darts!.length===3&&v.darts!.reduce((n,d)=>n+points(d),0)===actualScore(v):Number.isFinite(Number(recordedScore))&&recordedScore!=null&&Number(recordedScore)===actualScore(v);
    if(validScore(v)&&scoreEvidence) {
      const score=actualScore(v);
      const scoreId=x01HighScoreId(score);
      // One celebration per score category; retain the distinct special finishes.
      if(finished(v)&&after(v)===0&&score===170)push('bigFish');
      else if(finished(v)&&after(v)===0&&[160,161,164,167].includes(score))push('highCheckout');
      else if(score===150&&realTriple(v,25,2))push('tripleBull');
      else if(scoreId)push(scoreId);
    }
    if(previous.length!==2||!eligibleRules(rules))continue;
    const [a,b]=previous;
    if(!a||!b)continue;
    if(!validThree(a)||!validThree(b)||before(a)!==501||after(a)!==before(b)||after(b)!==before(v)||!checkout(before(v)))continue;
    if(!exact(v)){
      // An automatic missing-dart pad does not constitute a real miss.
      // However a previously recorded real dart may already have killed the attempt.
      if(v.scoreOnly||v.scoreInputMode==='visit_score'||v.visitScoreInput!=null||v.enteredScore!=null)continue;
      const prefix:any[]=[];
      for(const [i,d] of (v.darts??[]).entries()){
        if(v.syntheticDartIndices?.includes(i)||!exact({...v,darts:[d],syntheticDartIndices:[]}))break;
        prefix.push({v:Number(d.segment??d.v),mult:Number(d.multiplier??d.mult)});
        if(nineDarterCrowdReaction(prefix,before(v),{startScore:501,inMode:'single'},true)==='disappointed'){push('nineMiss',before(v));break;}
      }
      continue;
    }
    const darts=v.darts!;
    // Short, non-bust/non-finish drafts are not completed visits.
    if(darts.length!==3&&!busted(v)&&!finished(v))continue;
    const last=darts[darts.length-1];
    const success=darts.length===3&&validScore(v)&&finished(v)&&after(v)===0&&Number(last.multiplier??last.mult)===2&&darts.reduce((n,d)=>n+points(d),0)===before(v);
    push(success?'nine':'nineMiss',before(v));
  }
  return events;
}

export function countAchievementEvents(events:readonly AchievementEvent[]):X01AchievementMap {
  const out:X01AchievementMap=Object.create(null);
  for(const e of events){const p=out[e.playerId]??(out[e.playerId]={});p[e.id]=(p[e.id]??0)+1;}
  return out;
}
export function mergeAchievementCounts(rows:readonly (X01AchievementCounts|undefined)[]):X01AchievementCounts {
  const result:X01AchievementCounts={};
  for(const row of rows)for(const {id} of X01_ACHIEVEMENTS){const n=Number(row?.[id]);if(Number.isSafeInteger(n)&&n>0)result[id]=(result[id]??0)+n;}
  return result;
}
export function achievementsFromLegs(legs:readonly {set:number;leg:number;visits:readonly Visit[]}[],rules:Rules) {
  return legs.flatMap(l=>detectLegAchievements(l.visits,rules,l.set,l.leg));
}
export type X01AchievementsReport = {version:1;byPlayer:X01AchievementMap;scoreRange?:1};
/** Prefer complete saved scores; older reports can be enriched from documented visits without adding overlapping counts. */
export function readX01Achievements(record:any):X01AchievementsReport|undefined {
  const value=record?.summary?.x01AchievementsV1??record?.payload?.summary?.x01AchievementsV1??record?.x01AchievementsV1;
  let stored:X01AchievementsReport|undefined;
  if(value?.version===1&&value.byPlayer&&typeof value.byPlayer==='object'&&!Array.isArray(value.byPlayer)){
    const byPlayer:X01AchievementMap=Object.create(null);
    for(const [pid,counts] of Object.entries(value.byPlayer))if(counts&&typeof counts==='object')byPlayer[pid]=mergeAchievementCounts([counts as X01AchievementCounts]);
    stored={version:1,byPlayer,...(value.scoreRange===1?{scoreRange:1 as const}:{})};
    if(stored.scoreRange===1)return stored;
  }
  {
    const payload=record?.payload??{};
    const summary=record?.summary??payload.summary??{};
    const cfg=payload.config??record?.config??{};
    const variant=String(payload.variant??record?.variant??summary.variant??'');
    if(variant!=='x01_v3'&&!(record?.kind==='x01'&&record?.x01Variant&&record?.x01StartScore))return stored;
    const visits=[payload.visitHistory,record?.visitHistory,summary.visitHistory].find(v=>Array.isArray(v)&&v.length) as any[]|undefined;
    if(!visits||!visits.every(v=>Number.isInteger(Number(v.setNo))&&Number(v.setNo)>0&&Number.isInteger(Number(v.legInSet))&&Number(v.legInSet)>0&&pidOf(v)&&Array.isArray(v.darts)&&Number.isFinite(before(v))&&Number.isFinite(after(v))))return stored;
    const groups=new Map<string,{set:number;leg:number;visits:Visit[]}>();
    for(const v of visits){
      const set=Number(v.setNo),leg=Number(v.legInSet),key=set+':'+leg;
      if(!groups.has(key))groups.set(key,{set,leg,visits:[]});
      groups.get(key)!.visits.push(v);
    }
    const rules={startScore:cfg.startScore??payload.startScore??summary.startScore??record?.startScore??record?.x01StartScore,outMode:cfg.outMode??payload.outMode??summary.outMode??record?.outMode??record?.x01OutMode,gameMode:cfg.gameMode??(['team','teams'].includes(String(payload.x01Variant??summary.x01Variant??record?.x01Variant))?'teams':undefined),teams:cfg.teams??(Array.isArray(record?.teams)?record.teams:undefined)};
    const byPlayer=countAchievementEvents(achievementsFromLegs([...groups.values()],rules));
    // Don't turn a possibly truncated historical replay into a certified zero.
    if(!stored)return Object.keys(byPlayer).length?{version:1,byPlayer,scoreRange:1}:undefined;
    // The old lightweight summary knew fewer scores. The replay may be incomplete:
    // keep the saved values and use only a maximum of observed numeric counts, never sum.
    for(const [pid,observed] of Object.entries(byPlayer)){
      const out=stored.byPlayer[pid]??(stored.byPlayer[pid]={});
      for(const id of Object.values(X01_HIGH_SCORE_IDS)){
        const n=Math.max(out[id]??0,observed[id]??0);
        if(n>0)out[id]=n;
      }
    }
    return stored;
  }
}
