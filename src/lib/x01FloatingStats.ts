import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { scoreDartV3, isFinishingDartValidV3 } from './x01v3/x01LogicV3';

export type StatsDart = { segment: number; multiplier: 0|1|2|3 };
export type StatsVisit = { id: number; playerId: string; sideId: string; before: number; after: number; score: number; bust: boolean; finish: boolean; darts: StatsDart[]; scoreOnly: boolean; enteredScore?: number | "BUST"; timestamp?: number };
export type StatsLeg = { key: string; set: number; leg: number; visits: StatsVisit[]; remaining: Record<string, number>; current: boolean };
export type StatsSide = { id: string; name: string; members: string[] };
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
  let incomplete = false;
  let pending: {leg:StatsLeg;pid:string;darts:StatsDart[];scoreOnly:boolean;before:number;after:number;stamp:string;batch:boolean;enteredScore?:number|"BUST";timestamp?:number} | null=null;
  let seq=0;
  let skipBatch: string|null=null;
  const finishVisit = (bust:boolean,finish:boolean) => {
    if (!pending) return;
    const p=pending, sideId=byPlayer[p.pid], after=bust?p.before:p.after;
    p.leg.remaining[sideId]=after;
    p.leg.visits.push({id:++seq,playerId:p.pid,sideId,before:p.before,after,score:Math.max(0,p.before-after),bust,finish,darts:p.darts,scoreOnly:p.scoreOnly,enteredScore:p.enteredScore,timestamp:p.timestamp});
    if ((bust||finish)&&p.batch&&p.stamp) skipBatch=p.stamp;
    pending=null;
  };
  const hasMultipleLegs=(state.currentSet||1)>1||(state.currentLeg||1)>1;
  for (const d of raw || []) {
    const pid=String(d?.playerId??d?.pid??d?.profileId??d?.p??'');
    if (!byPlayer[pid]) {incomplete=true;continue;}
    const set=Number(d?.setNo??d?.setIndex??d?.currentSet??1);
    const leg=Number(d?.legInSet??d?.currentLeg??d?.matchLegNo??d?.legNo??1);
    if (hasMultipleLegs && (d?.setNo==null&&d?.setIndex==null&&d?.currentSet==null || d?.legInSet==null&&d?.currentLeg==null&&d?.matchLegNo==null&&d?.legNo==null)) {incomplete=true;continue;}
    if (!Number.isInteger(set)||!Number.isInteger(leg)||set<1||leg<1) {incomplete=true;continue;}
    const group=ensure(set,leg);
    const batch=['manual','bot','visit_score','external_visit'].includes(String(d?.source)) || d?.scoreInputMode==='visit_score';
    const stamp=batch&&d?.ts!=null?`${group.key}:${pid}:${d.ts}`:'';
    if (skipBatch && stamp===skipBatch) continue;
    if (skipBatch!==stamp) skipBatch=null;
    if (pending && (pending.pid!==pid||pending.leg.key!==group.key)) {incomplete=true;pending=null;}
    if (!pending) {const before: number=group.remaining[byPlayer[pid]];if(before===0){incomplete=true;continue;}pending={leg:group,pid,darts:[],scoreOnly:false,before,after:before,stamp,batch,timestamp:typeof d?.ts==='number'?d.ts:undefined};}
    const hit=parse(d);
    if (Number(d?.multiplier??d?.mult??d?.m)===0) hit.multiplier=0;
    pending.scoreOnly ||= d?.source==='visit_score'||d?.scoreInputMode==='visit_score'||d?.visitScoreInput!=null;
    if(d?.visitScoreInput==='BUST'||typeof d?.visitScoreInput==='number') pending.enteredScore=d.visitScoreInput;
    const points=scoreDartV3(hit);
    pending.darts.push(hit);pending.after-=points;
    const out=String(config.outMode);
    const finish=pending.after===0&&isFinishingDartValidV3(config.outMode,{...hit,score:points});
    const bust=pending.after<0||(pending.after===0&&!finish)||(pending.after===1&&out!=='single'&&out!=='simple');
    if (bust||finish||pending.darts.length===3) finishVisit(bust,finish);
  }
  // A partial (external) visit is not counted until the engine commits it.
  const current=ensure(state.currentSet||1,state.currentLeg||1);
  for (const side of sides) {
    const remaining=state.scores?.[side.members[0]];
    const expected=pending?.leg===current&&byPlayer[pending.pid]===side.id?pending.after:current.remaining[side.id];
    if (typeof remaining==='number'&&remaining!==expected) incomplete=true;
  }
  return {sides,legs:[...map.values()].sort((a,b)=>a.set-b.set||a.leg-b.leg),incomplete};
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
    for(const d of v.darts){knownDarts++;const s=d.segment,m=d.multiplier;
      if(!s||!m){hits[0]++;continue;} if(s===25){hits[m===2?5:4]++;continue;}
      if(s>=1&&s<=20){hits[m]++;segments[s-1][m-1]++;}
    }
  }
  return {points,darts,best,busts,finishes,opportunities,bestFinish,finish100,avgFinish:finishes?finishTotal/finishes:null,buckets,hits,segments,knownDarts,visits:visits.length,estimated:visits.some(v=>v.scoreOnly),avg:darts?points*3/darts:null};
}

/** Moyenne 3D sur les neuf premières fléchettes des manches qui en contiennent neuf. */
export function summarizeOpeningNine(legs: StatsLeg[], accepts: (v: StatsVisit) => boolean) {
  let total=0, count=0, estimated=false;
  for (const leg of legs) {
    let darts=0,points=0,hasEstimate=false;
    for (const v of leg.visits.filter(accepts)) {
      const n=Math.min(9-darts,v.darts.length);
      if (n<=0) break;
      hasEstimate ||= v.scoreOnly;
      if (!v.bust) points+=n===v.darts.length?v.score:v.darts.slice(0,n).reduce((a,d)=>a+scoreDartV3(d),0);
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
  const wins=legs.filter(l=>l.visits.find(v=>v.finish)?.sideId===sideId);
  const counts=wins.map(l=>l.visits.filter(v=>v.sideId===sideId).reduce((n,v)=>n+v.darts.length,0));
  const played=legs.filter(l=>l.visits.some(v=>v.finish)&&l.visits.some(v=>v.sideId===sideId)).length;
  return {wins:wins.length,played,winRate:played?100*wins.length/played:null,avgDarts:counts.length?counts.reduce((a,b)=>a+b,0)/counts.length:null,bestDarts:counts.length?Math.min(...counts):null,estimated:wins.some(l=>l.visits.some(v=>v.sideId===sideId&&v.scoreOnly))};
}
