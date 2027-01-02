import {normalizeX01HistoryRecord} from "../normalizeX01HistoryRecord";
import {isTrainingX01EvidenceRecord} from "../x01StatEvidence";
/** Read an actual X01 replay without manufacturing darts or dropping set IDs.
 * Use per-leg counters when complete; visit totals are not dart counts. */
export function x01LinkedSummary(record: any): any {
  if(isTrainingX01EvidenceRecord(record))return null;
  const candidates = [record?.payload?.summary, record?.summary, record?.payload];
  const source = candidates.find(s => Array.isArray(s?.legs) && s.legs.some((l:any) => Array.isArray(l?.visits) && l.visits.length)) || candidates.find(s => Array.isArray(s?.legs) && s.legs.length) || candidates.find(Boolean);
  if (!source) return null;
  const ids = (record?.players || []).map((p:any) => String(p.id));
  const legs = Array.isArray(source.legs) ? source.legs : [];
  const perPlayer: Record<string, any> = {};
  const visitsHistoryByPlayer: Record<string, any[]> = {};
  const normalizedLegs = legs.map((leg:any) => {
    const stats = leg.summary || leg.stats || leg;
    const histories: Record<string, any[]> = {};
    for (const id of ids) {
      const visits = Array.isArray(leg.visits) ? leg.visits.filter((v:any) => String(v?.playerId || v?.pid || '') === id) : [];
      histories[id] = visits.length ? visits : stats.visitsHistoryByPlayer?.[id] || stats.perPlayer?.[id]?.visitsHistory || (stats.perPlayer?.[id]?.scorePerVisit || []).map((score:number)=>({score}));
    }
    return {...leg, visitsHistoryByPlayer: histories};
  });
  for (const id of ids) {
    const existing = (Array.isArray(source.perPlayer) ? source.perPlayer.find((p:any)=>String(p?.playerId||p?.id)===id) : source.perPlayer?.[id]) || source.detailedByPlayer?.[id] || {};
    const visits: Array<{finish?:boolean;isFinish?:boolean;checkout?:boolean;isCheckout?:boolean;score?:number;total?:number}> = normalizedLegs.flatMap((leg:any)=>leg.visitsHistoryByPlayer[id] || []);
    const exactRows = normalizedLegs.map((leg:any)=>(leg.summary||leg.stats||leg)?.perPlayer?.[id]);
    const total = (key:string)=>exactRows.length && exactRows.every((p:any)=>typeof p?.[key]==='number'&&Number.isFinite(p[key])) ? exactRows.reduce((sum:number,p:any)=>sum+p[key],0) : undefined;
    const points=total('points') ?? total('pointsScored'); const darts=total('darts');
    const finishValues=visits.filter(v=>v?.finish===true||v?.isFinish===true||v?.checkout===true||v?.isCheckout===true).map(v=>Number(v?.score??v?.total)).filter(Number.isFinite);
    const scoreValues=visits.map(v=>typeof v==="number"?v:Number(v?.score??v?.total)).filter(Number.isFinite);
    const confirmed=visits.length>0&&visits.every(v=>[v?.finish,v?.isFinish,v?.checkout,v?.isCheckout].some(f=>typeof f==="boolean"));
    const legBest = exactRows.map((p:any)=>p?.bestCheckout).filter((v:any)=>typeof v==='number'&&Number.isFinite(v));
    perPlayer[id]={...existing, ...(points!==undefined?{points,pointsScored:points}:{}), ...(darts!==undefined?{darts}:{}),
      ...(points!==undefined&&darts!==undefined&&darts>0?{avg3:points*3/darts}:{}),
      ...(visits.length?{visits:visits.length}:{}), ...(scoreValues.length?{bestVisit:Math.max(...scoreValues)}:{}),
      ...(finishValues.length||legBest.length?{bestCheckout:Math.max(...finishValues,...legBest)}:{}), ...(confirmed?{checkoutSuccesses:finishValues.length}:finishValues.length?{checkoutSuccessesObserved:finishValues.length}:{})};
    visitsHistoryByPlayer[id]=visits.length?visits:source.visitsHistoryByPlayer?.[id]||[];
  }
  // Same participant ID and evidence contract as Statistics Center / PDF.
  // Do not infer the target from an impact or from a possible checkout.
  const canonical=normalizeX01HistoryRecord(record);
  for(const p of canonical?.participants??[]){
    const id=p.historicalPlayerId;if(!Object.hasOwn(perPlayer,id))continue;
    const dest=perPlayer[id];
    if(p.points!==null)dest.points=dest.pointsScored=p.points;
    if(p.darts!==null)dest.darts=p.darts;
    if(p.avg3d!==null)dest.avg3=p.avg3d;
    if(p.bestVisit!==null)dest.bestVisit=p.bestVisit;
    if(p.bestCheckout!==null)dest.bestCheckout=p.bestCheckout;
    if(p.checkoutAttempts!==undefined)dest.checkoutAttempts=p.checkoutAttempts;
    if(p.checkoutHits!==undefined)dest.checkoutSuccesses=p.checkoutHits;
    if(p.aimed){dest.x01AimedDoubles=p.aimed;dest.x01AimedIncomplete=!!p.aimedIncomplete;}
  }
  const statMap=(field:string)=>Object.fromEntries(ids.filter((id:string)=>typeof perPlayer[id]?.[field]==='number').map((id:string)=>[id,perPlayer[id][field]]));
  // Preserve all source fields in History; the tournament projection needs only one copy of the replay.
  const {legDetails,legSummaries,__legStats,visits,darts,...rest}=source;
  return {...rest,legs:normalizedLegs,perPlayer,visitsHistoryByPlayer,avg3ByPlayer:{...source.avg3ByPlayer,...statMap('avg3')},bestVisitByPlayer:{...source.bestVisitByPlayer,...statMap('bestVisit')},bestCheckoutByPlayer:{...source.bestCheckoutByPlayer,...statMap('bestCheckout')}};
}
