// Read-only presentation. Never derive match wins from remaining points.
const arr = (v: any): any[] => Array.isArray(v) ? v : [];
const id = (v: any): string => String(typeof v === 'string' ? v : v?.playerId ?? v?.id ?? v?.profileId ?? v?.teamId ?? v?.entityId ?? v?.pid ?? '');
const name = (v: any): string => String(v?.name ?? v?.playerName ?? v?.teamName ?? v?.displayName ?? v?.label ?? v?.nickname ?? '').trim();
function sources(e: any): any[] {
  return [e, e?.summary, e?.summary?.result, e?.payload, e?.payload?.summary, e?.payload?.summary?.result, e?.decoded, e?.decoded?.summary, e?.resume?.summary, e?.payload?.state?.summary].filter(Boolean);
}
export function historyX01Format(e: any, count: number, teamCount: number): 'duo'|'teams'|'multi'|'solo' {
  if (teamCount >= 2) return 'teams';
  const roots = sources(e);
  const tokens = [...roots.flatMap(r => [r.x01Variant, r.game?.x01Variant, r.config?.x01Variant]), e?.resume?.config?.x01Variant];
  const normalize = (v: any) => String(v ?? '').toLowerCase().replace(/^x01[_-]/,'');
  const known = (v: any) => ['duo','duel','team','teams','multi','solo'].includes(normalize(v));
  const explicit = tokens.find(known) ?? [e?.payload?.config?.gameMode,e?.payload?.config?.matchMode,e?.resume?.config?.gameMode,e?.resume?.config?.matchMode,e?.config?.gameMode,e?.config?.matchMode,e?.variant,e?.kind,e?.mode].find(known);
  const v = normalize(explicit);
  if (v === 'team' || v === 'teams') return 'teams';
  if (v === 'multi' || count > 2) return 'multi';
  if (v === 'duo' || v === 'duel' || count === 2) return 'duo';
  return 'solo';
}
export type HistoryWinCount = number | '—';
function countValue(v: any): number | undefined {
  if (typeof v !== 'number' && (typeof v !== 'string' || !/^\d+$/.test(v.trim()))) return undefined;
  const n = Number(v); return Number.isSafeInteger(n) && n >= 0 ? n : undefined;
}
export function historyWinCount(e: any, participant: any, unit: 'sets'|'legs', team: boolean): HistoryWinCount {
  const key = id(participant); if (!key) return '—';
  const field = `${unit}Won`;
  const teamField = unit === 'sets' ? 'teamSetsWon' : 'teamLegsWon';
  const mapKeys = team ? [teamField] : [field, `${unit}ByPlayer`, `${unit}WonByPlayer`, `${unit}Score`];
  const roots = sources(e);
  for (const root of [...roots, e?.payload?.state, e?.resume?.state, e?.decoded?.state, e?.state].filter(Boolean)) {
    for (const k of mapKeys) {
      const map = root[k];
      if (map && typeof map === 'object' && !Array.isArray(map) && Object.prototype.hasOwnProperty.call(map,key)) {
        const n = countValue(map[key]); if (n !== undefined) return n;
      }
    }
  }
  for (const root of roots) {
    for (const rows of (team ? [root.teams] : [root.rankings,root.ranking,root.players])) {
      const match = arr(rows).find(r=>id(r)===key);
      const n = countValue(match?.[field]); if(n!==undefined) return n;
    }
  }
  return '—';
}
export type HistoryPlacement = { id: string; name: string; rank: number | null };
const rankOf = (r: any) => {const n = countValue(r?.finalRank ?? r?.rank ?? r?.placement ?? r?.place ?? r?.position); return n && n>0 ? n : null;};
export function historyFinalPlacements(e: any, roster: any[], teams: any[] = []): HistoryPlacement[] {
  const roots = sources(e);
  const participants = teams.length ? teams : roster;
  const byId = new Map(participants.map(p=>[id(p),p]));
  const rankingPools = roots.flatMap(r=>[r.rankings,r.ranking,r.finalRanking,r.standings,r.finishOrder]);
  // Prefer explicitly ranked lists, not an arbitrary roster order or score sort.
  const suitable = (rows: any[]) => rows.length > 0 && (!teams.length || rows.every(r=>byId.has(id(r))));
  const ranking = rankingPools.map(arr).find(suitable) ?? [];
  const rankedRows = roots.flatMap(r=>[r.players,r.perPlayer,r.teams,r.entities]).map(arr).find(rows=>suitable(rows)&&rows.some(r=>rankOf(r)!==null)) ?? [];
  const result: HistoryPlacement[] = [];
  const seen = new Set<string>();
  const add = (r:any,rank:number|null) => {
    const k=id(r); const label=name(r)||name(byId.get(k))||(typeof r==='string'&&!byId.has(k)?'': '');
    const dedupe=k||label; if(!label||!dedupe||seen.has(dedupe))return;
    seen.add(dedupe);result.push({id:k||label,name:label,rank});
  };
  const ordered = ranking.length ? ranking : rankedRows;
  ordered.forEach((r,i)=>add(r,rankOf(r) ?? (ranking.length ? i+1 : null)));
  const winnerIds = roots.flatMap(r=>teams.length ? [r.teamWinnerId,r.winnerTeamId,r.winnerEntityId] : [r.winnerId,r.winner?.id]).filter(Boolean).map(String);
  const winnerNames = roots.flatMap(r=>teams.length?[r.teamWinnerName,r.winnerTeamName]:[r.winnerName]).filter(Boolean).map(String);
  if (!result.some(r=>r.rank===1)) {
    const winners=participants.filter(p=>winnerIds.includes(id(p)) || winnerNames.includes(name(p)) || p?.isWinner===true || p?.winner===true || p?.win===true);
    if(winners.length===1){const w=winners[0]; const found=result.find(r=>r.id===id(w)); if(found)found.rank=1;else add(w,1);}
  }
  for (const p of participants) add(p,rankOf(p));
  if(result.length===2&&result.filter(r=>r.rank===1).length===1&&result.some(r=>r.rank===null)) result.find(r=>r.rank===null)!.rank=2;
  return result.sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
}

// Read the saved exit rule; never assume Double Out for an old archive.
export function historyX01OutLabel(e: any): string {
  const roots = [...sources(e), e?.game, e?.config, e?.resume?.config, e?.payload?.config, e?.decoded?.config].filter(Boolean);
  for (const root of roots) {
    for (const value of [root.x01OutMode, root.outMode, root.finishMode, root.checkoutMode, root.game?.outMode, root.config?.outMode]) {
      const token = String(value ?? '').toLowerCase().replace(/[\s_-]/g, '');
      if (['double','doubleout','do'].includes(token)) return 'DO';
      if (['simple','single','straight','simpleout','singleout','straightout','so'].includes(token)) return 'SO';
      if (['master','masterout','mo'].includes(token)) return 'MO';
    }
  }
  for (const root of roots) if (typeof root.doubleOut === 'boolean') return root.doubleOut ? 'DO' : 'SO';
  return '';
}

export type HistorySetLegRow = { setNo: number; legs: HistoryWinCount[] };
// A set breakdown comes only from explicitly numbered saved legs. No guessed
// set boundaries from BO/FT or remaining points. Read aliases independently.
export function historySetLegRows(e: any, sides: any[], team: boolean): HistorySetLegRow[] {
  if (sides.length < 2) return [];
  const positive = (v: any) => {const n = countValue(v); return n && n > 0 ? n : undefined;};
  const sideIds = sides.map(id);
  const members = sides.map(s => team ? arr(s?.playerIds ?? s?.players).map(id).filter(Boolean) : []);
  const sideOf = (leg: any) => {
    const winner = String(leg?.winnerId ?? leg?.winner ?? '');
    const teamWinner = String(leg?.winnerTeamId ?? leg?.teamWinnerId ?? '');
    const matches = sideIds.map((key,i) => key && (team ? (teamWinner ? key === teamWinner : key === winner || members[i]?.includes(winner)) : key === winner) ? i : -1).filter(i=>i>=0);
    return matches.length === 1 ? (matches[0] ?? -1) : -1;
  };
  const pools = sources(e).flatMap(root => [root.legDetails,root.legSummaries,root.legs,root.__legStats?.legs]);
  let best: HistorySetLegRow[] = [], bestCount = 0;
  for (const pool of pools) {
    const groups = new Map<number, Map<number, number>>();
    for (const leg of arr(pool)) {
      const setNo = positive(leg?.setNo ?? leg?.setIndex);
      const legNo = positive(leg?.legInSet ?? leg?.matchLegNo ?? leg?.legNo ?? leg?.legIndex);
      if (!setNo || !legNo) continue;
      const side = sideOf(leg);
      if (!groups.has(setNo)) groups.set(setNo,new Map());
      const group = groups.get(setNo)!;
      if (!group.has(legNo)) group.set(legNo,side);
      else if (group.get(legNo)! !== side) group.set(legNo,-1);
    }
    let count = 0;
    const rows = [...groups].map(([setNo,group]) => {
      const legs: HistoryWinCount[] = sides.map(()=>0);
      const keys = [...group.keys()].sort((a,b)=>a-b);
      const hasGap = keys.some((key,i)=>i>0 && key!==keys[i-1]!+1);
      if (hasGap || [...group.values()].some(i=>i<0)) return {setNo,legs:sides.map(()=> '—' as const)};
      for (const i of group.values()) { legs[i] = Number(legs[i])+1; count++; }
      return {setNo,legs};
    }).sort((a,b)=>b.setNo-a.setNo);
    if(count>bestCount){best=rows;bestCount=count;}
  }
  // Missing intermediate set numbers are not silently compressed.
  const latest = best[0];
  if(latest && latest.setNo <= 100) {
    const bySet = new Map(best.map(row=>[row.setNo,row]));
    best = Array.from({length:latest.setNo},(_,i)=>latest.setNo-i).map(setNo=>bySet.get(setNo)??{setNo,legs:sides.map(()=> '—' as const)});
  }
  return best;
}
