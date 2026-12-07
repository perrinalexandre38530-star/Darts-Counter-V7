import type { TournamentMatch } from "./types";

/** Shared ranking policy: what spectators see MUST determine who qualifies for KO. */
export type PoolStandingsRules = {
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  ranking: "points" | "wins" | "difference";
  tieBreak: "difference" | "wins" | "scored" | "head_to_head";
};

export const DEFAULT_POOL_STANDINGS_RULES: PoolStandingsRules = {
  winPoints: 2,
  drawPoints: 1,
  lossPoints: 0,
  ranking: "points",
  tieBreak: "difference",
};

export function normalizePoolStandingsRules(source?: Partial<PoolStandingsRules> | null): PoolStandingsRules {
  const cleanPoints = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(20, Math.floor(n))) : fallback;
  };
  return {
    winPoints: cleanPoints(source?.winPoints, 2),
    drawPoints: cleanPoints(source?.drawPoints, 1),
    lossPoints: cleanPoints(source?.lossPoints, 0),
    ranking: source?.ranking === "wins" || source?.ranking === "difference" ? source.ranking : "points",
    tieBreak: source?.tieBreak === "wins" || source?.tieBreak === "scored" || source?.tieBreak === "head_to_head"
      ? source.tieBreak : "difference",
  };
}

export type PoolStandingRow = {
  id: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scored: number;
  conceded: number;
};

/** One source of truth for both the live table and automatic qualification. */
export function computePoolStandings(
  playerIds: string[],
  matches: Array<Pick<TournamentMatch,"aPlayerId"|"bPlayerId"|"winnerId"|"status"|"scoreA"|"scoreB">>,
  settings?: Partial<PoolStandingsRules> | null,
  carriedPoints?: Record<string, number>,
): PoolStandingRow[] {
  const cfg = normalizePoolStandingsRules(settings);
  const rows = new Map<string, PoolStandingRow>();
  const eligible = new Set(playerIds.map(String));
  for (const id of eligible) {
    rows.set(id, { id, played: 0, wins: 0, draws: 0, losses: 0, points: Number.isFinite(carriedPoints?.[id]) ? carriedPoints![id] : 0, scored: 0, conceded: 0 });
  }

  const completed: Array<{a:string;b:string;winner:string;sa:number;sb:number}> = [];
  for (const m of matches) {
    if (m?.status !== "done") continue;
    const a=String(m?.aPlayerId||""), b=String(m?.bPlayerId||"");
    if (!a || !b || !eligible.has(a) || !eligible.has(b) || a === b) continue;
    if (a.startsWith("__") || b.startsWith("__")) continue;
    const sa=Number.isFinite(Number(m.scoreA))?Number(m.scoreA):0;
    const sb=Number.isFinite(Number(m.scoreB))?Number(m.scoreB):0;
    const winner=String(m.winnerId||"");
    const ra=rows.get(a)!,rb=rows.get(b)!;
    ra.played++;rb.played++;
    ra.scored+=sa;ra.conceded+=sb;rb.scored+=sb;rb.conceded+=sa;
    if(winner===a){
      ra.wins++;rb.losses++;ra.points+=cfg.winPoints;rb.points+=cfg.lossPoints;
    }else if(winner===b){
      rb.wins++;ra.losses++;rb.points+=cfg.winPoints;ra.points+=cfg.lossPoints;
    }else if(sa===sb){
      ra.draws++;rb.draws++;ra.points+=cfg.drawPoints;rb.points+=cfg.drawPoints;
    }
    completed.push({a,b,winner,sa,sb});
  }
  const arr=[...rows.values()];
  const diff=(row:PoolStandingRow)=>row.scored-row.conceded;
  const primary=(row:PoolStandingRow)=>cfg.ranking==="wins"?row.wins:cfg.ranking==="difference"?diff(row):row.points;
  const buckets=new Map<number,PoolStandingRow[]>();
  for(const row of arr) buckets.set(primary(row),[...(buckets.get(primary(row))||[]),row]);
  const headToHead=new Map<string,{points:number;wins:number;diff:number}>();
  if(cfg.tieBreak==="head_to_head"){
    for(const samePrimary of buckets.values()){
      const tied=new Set(samePrimary.map(row=>row.id));
      for(const row of samePrimary)headToHead.set(row.id,{points:0,wins:0,diff:0});
      for(const m of completed){
        if(!tied.has(m.a)||!tied.has(m.b))continue;
        const a=headToHead.get(m.a)!,b=headToHead.get(m.b)!;
        a.diff+=m.sa-m.sb;b.diff+=m.sb-m.sa;
        if(m.winner===m.a){a.points+=cfg.winPoints;a.wins++;b.points+=cfg.lossPoints;}
        else if(m.winner===m.b){b.points+=cfg.winPoints;b.wins++;a.points+=cfg.lossPoints;}
        else if(m.sa===m.sb){a.points+=cfg.drawPoints;b.points+=cfg.drawPoints;}
      }
    }
  }
  arr.sort((a,b)=>{
    const main=primary(b)-primary(a);if(main)return main;
    if(cfg.tieBreak==="head_to_head"){
      const ha=headToHead.get(a.id),hb=headToHead.get(b.id);
      if(ha&&hb){
        const h=hb.points-ha.points||hb.wins-ha.wins||hb.diff-ha.diff;
        if(h)return h;
      }
    }else if(cfg.tieBreak==="wins" && b.wins!==a.wins)return b.wins-a.wins;
    else if(cfg.tieBreak==="scored" && b.scored!==a.scored)return b.scored-a.scored;
    else if(cfg.tieBreak==="difference" && diff(b)!==diff(a))return diff(b)-diff(a);
    return b.points-a.points||diff(b)-diff(a)||b.wins-a.wins||b.scored-a.scored||a.id.localeCompare(b.id);
  });
  return arr;
}
