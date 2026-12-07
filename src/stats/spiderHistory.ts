/** Historical SPIDER statistics; no writes to match history. */
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
const pick = (...values: unknown[]) => values.find(v => typeof v === 'number' && Number.isFinite(v) && v >= 0);
export function spiderHistoryRows(records: any[], playerId: string) {
  if (!playerId) return [];
  const seen = new Set<string>();
  return (records || []).flatMap(r => {
    if (![r?.mode,r?.kind,r?.payload?.mode,r?.summary?.mode].some(v=>String(v||'').toLowerCase()==='spider')) return [];
    if ((r.status && !['finished','completed','done'].includes(String(r.status).toLowerCase())) || r?.payload?.state?.finished===false) return [];
    const id=String(r.matchId||r.id||'');
    if (id && seen.has(id)) return [];
    const p=[r?.payload?.players,r?.summary?.players,r?.players].flatMap(a=>Array.isArray(a)?a:[]).find(p=>[p?.id,p?.profileId,p?.playerId].some(v=>String(v||'')===playerId));
    if (!p) return [];
    if(id)seen.add(id);
    const c=r?.payload?.config||r?.config||r?.summary?.spiderConfig||{};
    const raw=p.rawStats||{};
    const v=number(pick(p.visits,raw.visits));
    const success=pick(p.successVisits);
    const visits=(r?.payload?.visits||r?.payload?.visitHistory||[]);
    const own=Array.isArray(visits)?visits.filter(x=>String(x?.playerId)===playerId):[];
    const successVisits=success!==undefined?Math.min(v,number(success)):own.length===v&&v>0?own.filter(x=>number(x.cleared)>0&&!x.bust).length:null;
    const cleared=number(pick(p.spidersCleared,p.targetsCleared,raw.cleared));
    const rounds=number(pick(p.rounds,raw.rounds));
    const tied=r?.summary?.tied===true||r?.payload?.tied===true;
    return [{id:id||`legacy-${playerId}-${r.createdAt||0}-${r.updatedAt||0}`, date:number(pick(r.updatedAt,r.createdAt)), dartSetId: String(p.dartSetId || c.playerDartSets?.[playerId] || ""), difficulty:['normal','hard'].includes(c.difficulty)?String(c.difficulty):'unknown',out:['straight','double','master'].includes(c.outRule)?String(c.outRule):'unknown',bull:['split','full'].includes(c.bullRule)?String(c.bullRule):'unknown',participant:['players','teams'].includes(c.participantMode)?String(c.participantMode):'unknown',score:number(pick(p.score,p.finalScore,p.points,raw.score)),cleared,rounds,visits:v,successVisits,darts:number(pick(p.darts,p.dartsThrown,raw.darts)),dartPoints:number(pick(p.dartPoints,raw.dartPoints)),bestCombo:number(pick(p.bestCombo,raw.bestCombo)),clearBonus:number(pick(p.clearBonus,raw.clearBonus)),busts:number(pick(p.busts,raw.busts)),bulls:number(pick(p.bulls,raw.bulls)),dbulls:number(pick(p.dbulls,raw.dbulls)),doubles:number(pick(p.doubles,raw.doubles)),triples:number(pick(p.triples,raw.triples)),win:!tied&&(p.win===true||p.winner===true),tied, bestVisit:own.length?Math.max(...own.map(x=>Math.max(0,number(x.points)-number(x.bonusClear)))):null}];
  }).sort((a,b)=>b.date-a.date);
}
export type SpiderHistoryRow=ReturnType<typeof spiderHistoryRows>[number];
export function summarizeSpiderHistory(rows: SpiderHistoryRow[]) {
  const sum=(f:(r:SpiderHistoryRow)=>number)=>rows.reduce((s,r)=>s+f(r),0);
  const max=(f:(r:SpiderHistoryRow)=>number)=>rows.length?Math.max(...rows.map(f)):null;
  const known=rows.filter(r=>r.successVisits!==null);
  const knownVisits=known.reduce((s,r)=>s+r.visits,0);
  const clear=rows.filter(r=>r.cleared>=8);
  const timed=clear.filter(r=>r.rounds>0);
  const bestVisits=rows.flatMap(r=>r.bestVisit===null?[]:[r.bestVisit]);
  const darts=sum(r=>r.darts);
  return { games:rows.length,wins:rows.filter(r=>r.win).length,ties:rows.filter(r=>r.tied).length,score:sum(r=>r.score),cleared:sum(r=>r.cleared),clearGames:clear.length,darts,visits:sum(r=>r.visits),busts:sum(r=>r.busts),bulls:sum(r=>r.bulls),dbulls:sum(r=>r.dbulls),doubles:sum(r=>r.doubles),triples:sum(r=>r.triples),successRate:knownVisits?100*known.reduce((s,r)=>s+(r.successVisits??0),0)/knownVisits:null,knownGames:known.length,bestScore:max(r=>r.score),bestCombo:max(r=>r.bestCombo),bestClearBonus:max(r=>r.clearBonus),bestCleared:max(r=>r.cleared),fastestClear:timed.length?Math.min(...timed.map(r=>r.rounds)):null,bestVisit:bestVisits.length?Math.max(...bestVisits):null,avgScore:rows.length?sum(r=>r.score)/rows.length:null,avg3:darts?3*sum(r=>r.dartPoints)/darts:null};
}

/** Compare non-overlapping chronological windows, using only dated games. */
export function spiderProgress(rows: SpiderHistoryRow[], windowSize: number) {
  const size=Math.max(1,Math.floor(windowSize)||1);
  const ordered=rows.filter(r=>r.date>0).slice().sort((a,b)=>a.date-b.date||a.id.localeCompare(b.id));
  return {points:ordered.slice(-size),recent:summarizeSpiderHistory(ordered.slice(-size)),previous:summarizeSpiderHistory(ordered.slice(0,Math.max(0,ordered.length-size)).slice(-size))};
}
export function spiderDartsetGroups(rows: SpiderHistoryRow[]) {
  const groups=new Map<string,SpiderHistoryRow[]>();
  for(const row of rows) {const group=groups.get(row.dartSetId)||[];group.push(row);groups.set(row.dartSetId,group);}
  return [...groups].map(([id,group])=>({id,...summarizeSpiderHistory(group)})).sort((a,b)=>b.games-a.games||a.id.localeCompare(b.id));
}
