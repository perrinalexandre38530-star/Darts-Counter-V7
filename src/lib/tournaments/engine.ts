// ============================================
// src/lib/tournaments/engine.ts
// Engine tournois LOCAL — V2
// ✅ 4 types: single_ko / double_ko / round_robin / groups_ko
// ✅ Repêchage: stage dédié (phase="repechage") + onglet possible
// ✅ Brackets: mapping nextMatchId/nextSlot + TBD via aFromMatchId/bFromMatchId
// ✅ RR: schedule "circle method" + standings basiques
// ✅ Auto-advance BYE (winner direct)
// ✅ submitResult: propage vainqueur au match suivant
//
// ✅ FIX IMPORTANT (2026-01):
// - groupIndex est UNIQUEMENT pour les matchs de POULES.
// - Les matchs KO / losers / grand final / repechage doivent avoir groupIndex = -1
//   Sinon l'UI croit que tous les KO appartiennent à la "Poule A".
// ============================================

import { drawCompetitionGroups } from "./groupDraw";
import { defaultQualifiedSeedCodes, eligibleConsolationPlayers, canReseedConsolation } from "./adminStructure";
import { computePoolStandings, type PoolStandingsRules } from "./poolStandings";
import { syncPlacementLosers } from "./manualPlacement";
import type {
  Tournament,
  TournamentMatch,
  TournamentPlayer,
  TournamentStage,
  TournamentViewKind,
  StageRole,
} from "./types";

const BYE = "__BYE__";

const TBD = "__TBD__";

function now() {
  return Date.now();
}

function uid(prefix = "m") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function isByeId(x: any) {
  return String(x || "") === BYE;
}
function isTbdId(x: any) {
  return String(x || "") === TBD;
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pow2Ceil(n: number) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function stageRoleDefault(viewKind: TournamentViewKind, stage: TournamentStage, idx: number): StageRole {
  if (stage.role) return stage.role;
  if (stage.type === "round_robin") return "groups";
  // KO / double / etc :
  if (viewKind === "groups_ko" && idx === 0) return "groups";
  return "ko";
}

export function createTournamentDraft(opts: {
  name: string;
  source: "local" | "online";
  ownerProfileId?: string | null;
  players: TournamentPlayer[];
  game: { mode: any; rules: Record<string, any> };
  stages: TournamentStage[];
  viewKind: TournamentViewKind;
  repechage?: Tournament["repechage"];
  meta?: Record<string, any>;
}): Tournament {
  const t = now();
  const id = uid("tour");
  return {
    id,
    source: opts.source,
    name: opts.name,
    status: "draft",
    createdAt: t,
    updatedAt: t,
    ownerProfileId: opts.ownerProfileId ?? null,
    players: opts.players || [],
    viewKind: opts.viewKind,
    // La configuration complète passée par TournamentCreate doit être conservée
    // AVANT buildInitialMatches (chapeaux, classements, matchs de classement…).
    meta: opts.meta ? { ...opts.meta } : {},
    repechage: opts.repechage ? { enabled: !!opts.repechage.enabled, ...opts.repechage } : { enabled: false },
    stages: (opts.stages || []).map((s, i) => ({
      ...s,
      role: s.role ?? stageRoleDefault(opts.viewKind, s, i),
    })),
    game: opts.game as any,
    currentStageIndex: 0,
  };
}

/* -------------------------------------------
   RR Schedule (circle method)
-------------------------------------------- */

function buildRoundRobinSchedule(playerIds: string[]) {
  const ids = playerIds.slice();
  if (ids.length % 2 === 1) ids.push(BYE);
  const n = ids.length;
  const rounds = n - 1;

  const fixed = ids[0];
  let rot = ids.slice(1);

  const pairsByRound: Array<Array<[string, string]>> = [];

  for (let r = 0; r < rounds; r++) {
    const roundPairs: Array<[string, string]> = [];
    const left = [fixed, ...rot.slice(0, (n / 2) - 1)];
    const right = rot.slice((n / 2) - 1).slice().reverse();

    for (let i = 0; i < n / 2; i++) {
      const a = left[i];
      const b = right[i];
      roundPairs.push([a, b]);
    }

    pairsByRound.push(roundPairs);

    // rotate
    rot = [rot[rot.length - 1], ...rot.slice(0, rot.length - 1)];
  }

  return pairsByRound; // rounds -> pairs
}

function computeStandingsFromMatches(
  playerIds: string[], matches: TournamentMatch[], policy?: Partial<PoolStandingsRules> | null,
) {
  return computePoolStandings(playerIds, matches, policy);
}


/* -------------------------------------------
   Bracket Single Elim builder
-------------------------------------------- */

function buildSingleElimBracket(opts: {
  tournamentId: string;
  stageIndex: number;
  phase: StageRole;
  playerIds: string[];
  seeding?: "random" | "manual" | "by_rating";
  createdAt: number;
}): TournamentMatch[] {
  const { tournamentId, stageIndex, phase, seeding, createdAt } = opts;

  const ids = (opts.playerIds || []).filter(Boolean).map(String);
  let seeded = ids.slice();

  // seeding basic: random
  if (seeding === "random" || !seeding) seeded = shuffle(seeded);

  const size = pow2Ceil(seeded.length);
  while (seeded.length < size) seeded.push(BYE);

  const matches: TournamentMatch[] = [];
  const rounds = Math.log2(size) | 0;

  const matchIdAt: Record<string, string> = {}; // key: R{r}_M{o} -> id

  // create matches per round
  let orderGlobal = 0;
  for (let r = 0; r < rounds; r++) {
    const mCount = size / (2 ** (r + 1));
    for (let o = 0; o < mCount; o++) {
      const id = uid(`ko_s${stageIndex}_r${r}_m${o}`);
      matchIdAt[`R${r}_M${o}`] = id;

      const m: TournamentMatch = {
        id,
        tournamentId,
        stageIndex,

        // IMPORTANT: groupIndex est UNIQUEMENT pour les matchs de poules.
        // Si on laisse 0 ici, l’UI croit que tout est "Poule A" (même les KO).
        groupIndex: -1,

        roundIndex: r,
        orderIndex: orderGlobal++,
        aPlayerId: TBD,
        bPlayerId: TBD,
        status: "pending",
        winnerId: null,
        createdAt,
        updatedAt: createdAt,
        nextMatchId: null,
        nextSlot: null,
        aFromMatchId: null,
        bFromMatchId: null,
        phase,
      };
      matches.push(m);
    }
  }

  // fill first round participants
  const firstRoundCount = size / 2;
  for (let o = 0; o < firstRoundCount; o++) {
    const m = matches.find((x) => x.id === matchIdAt[`R0_M${o}`])!;
    const a = seeded[o * 2];
    const b = seeded[o * 2 + 1];
    m.aPlayerId = a || BYE;
    m.bPlayerId = b || BYE;

    // auto-wire sources for round0 (optional)
    m.aFromMatchId = null;
    m.bFromMatchId = null;
  }

  // wire nextMatchId / nextSlot + set feeder refs (aFromMatchId/bFromMatchId) for next matches
  for (let r = 0; r < rounds - 1; r++) {
    const mCount = size / (2 ** (r + 1));
    for (let o = 0; o < mCount; o++) {
      const curId = matchIdAt[`R${r}_M${o}`];
      const nextO = (o / 2) | 0;
      const nextId = matchIdAt[`R${r + 1}_M${nextO}`];
      const nextSlot: "a" | "b" = o % 2 === 0 ? "a" : "b";

      const cur = matches.find((x) => x.id === curId)!;
      cur.nextMatchId = nextId;
      cur.nextSlot = nextSlot;

      const next = matches.find((x) => x.id === nextId)!;
      if (nextSlot === "a") next.aFromMatchId = curId;
      else next.bFromMatchId = curId;
    }
  }

  // auto-advance BYE in round0
  for (const m of matches.filter((x) => x.roundIndex === 0)) {
    const a = String(m.aPlayerId || "");
    const b = String(m.bPlayerId || "");
    if (isByeId(a) && isByeId(b)) {
      // Propagate an empty seed as BYE, so a partially filled consolation
      // bracket can advance across multiple empty first-round matches.
      m.status = "done";
      m.winnerId = BYE;
      m.updatedAt = now();
      continue;
    }
    if (isByeId(a) && !isByeId(b)) {
      m.status = "done";
      m.winnerId = b;
      m.updatedAt = now();
    } else if (isByeId(b) && !isByeId(a)) {
      m.status = "done";
      m.winnerId = a;
      m.updatedAt = now();
    }
  }

  return matches;
}

/** Optional classification tournament for players eliminated at the same KO round.
 * Example: two semifinal losers play for 3rd, four quarterfinal losers fight for 5th.
 * Their results never affect qualification to the main bracket. */
function appendPlacementBrackets(tour: Tournament, matches: TournamentMatch[], mainStageIndex: number) {
  const requested = Array.isArray((tour.meta as any)?.placementPlaces) ? (tour.meta as any).placementPlaces.map(Number) : [];
  if (!requested.length) return;
  const main = matches.filter(m => m.phase === 'ko' && m.stageIndex === mainStageIndex);
  for (const round of Array.from(new Set(main.map(m => m.roundIndex))).sort((a,b)=>a-b)) {
    const sources = main.filter(m => m.roundIndex === round).sort((a,b)=>a.orderIndex-b.orderIndex);
    const place = sources.length + 1;
    if (sources.length < 2 || !requested.includes(place)) continue;
    const seeded = Array.from({length:sources.length},()=>TBD);
    const bracket = buildSingleElimBracket({tournamentId:tour.id,stageIndex:tour.stages.length + place,
      phase:'placement',playerIds:seeded,seeding:'manual',createdAt:now()});
    const first=bracket.filter(m=>m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
    for (let i=0;i<first.length;i++) {
      const a=sources[i*2],b=sources[i*2+1];
      (first[i] as any).aFromLoserMatchId=a?.id||null;
      (first[i] as any).bFromLoserMatchId=b?.id||null;
    }
    bracket.forEach(m => {(m as any).placementRank=place;});
    matches.push(...bracket);
  }
}

/** A two-step consolation: preliminary consolation winners cross with losers
 * from the FIRST main KO round; no semifinal/final losers are injected. */
function appendConsolationReentry(tour: Tournament, matches: TournamentMatch[], stageIndex: number,
  maxEliminatedFromPools: number, mainStageIndex: number) {
  const mainR0=matches.filter(m=>m.stageIndex===mainStageIndex && m.phase==='ko' && m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
  // 4 main KO matches = quarter-final: latest allowed reentry in this model.
  if(mainR0.length<4) return false;
  const prelimSize=pow2Ceil(Math.max(2,maxEliminatedFromPools));
  const prelim=buildSingleElimBracket({tournamentId:tour.id,stageIndex,phase:'repechage',
    playerIds:Array.from({length:prelimSize},()=>TBD),seeding:'manual',createdAt:now()})
    .filter(m=>m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
  const requiredSlots=2*Math.max(prelim.length,mainR0.length);
  const merge=buildSingleElimBracket({tournamentId:tour.id,stageIndex,phase:'repechage',
    playerIds:Array.from({length:requiredSlots},()=>TBD),seeding:'manual',createdAt:now()});
  const first=merge.filter(m=>m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
  first.forEach((m,index)=>{
    const qualifier=prelim[index];
    const loser=mainR0[index];
    m.aPlayerId=qualifier?TBD:BYE;
    m.bPlayerId=loser?TBD:BYE;
    if(qualifier){m.aFromMatchId=qualifier.id;qualifier.nextMatchId=m.id;qualifier.nextSlot='a';(m as any).aSeedLabel='Gagnant 1er tour consolante';}
    if(loser){(m as any).bFromLoserMatchId=loser.id;(m as any).bSeedLabel='Éliminé 1er tour principal';}
  });
  merge.forEach(m=>{m.roundIndex+=1;m.orderIndex+=prelim.length;});
  matches.push(...prelim,...merge);
  return true;
}

/* -------------------------------------------
   Double Elim (simplifié mais fonctionnel)
   - winners bracket (SE)
   - losers bracket (SE) : alimenté par losers winners R0.. etc via TBD feeders
   - grand final: winner(W) vs winner(L)
   NOTE: pour N puissance de 2 uniquement propre. Pour le reste : ok (BYE).
-------------------------------------------- */

function buildDoubleElimBracket(opts: {
  tournamentId: string;
  stageIndexW: number;
  stageIndexL: number;
  stageIndexGF: number;
  playerIds: string[];
  seeding?: "random" | "manual" | "by_rating";
  createdAt: number;
}): TournamentMatch[] {
  const tId = opts.tournamentId;
  const createdAt = opts.createdAt;
  const seeded = (opts.seeding === "random" || !opts.seeding) ? shuffle(opts.playerIds.slice()) : opts.playerIds.slice();

  // winners bracket
  const winners = buildSingleElimBracket({
    tournamentId: tId,
    stageIndex: opts.stageIndexW,
    phase: "ko",
    playerIds: seeded,
    seeding: "manual",
    createdAt,
  });

  // losers bracket: size = pow2Ceil(n) ; rounds in losers = (2*roundsW - 1)
  const size = pow2Ceil(seeded.length);
  const roundsW = Math.log2(size) | 0;
  const roundsL = Math.max(1, 2 * roundsW - 1);

  const losers: TournamentMatch[] = [];
  const idAt: Record<string, string> = {};
  let order = 0;

  // build L rounds structure: roundIndex 0..roundsL-1
  const countForL = (lr: number) => {
    const k = (lr / 2) | 0;
    const base = size / (2 ** (k + 2)); // size/4, size/8, size/16...
    return Math.max(1, base);
  };

  for (let lr = 0; lr < roundsL; lr++) {
    const mCount = countForL(lr);
    for (let o = 0; o < mCount; o++) {
      const id = uid(`lb_s${opts.stageIndexL}_r${lr}_m${o}`);
      idAt[`L${lr}_M${o}`] = id;
      losers.push({
        id,
        tournamentId: tId,
        stageIndex: opts.stageIndexL,

        // Losers bracket = KO (jamais une poule)
        groupIndex: -1,

        roundIndex: lr,
        orderIndex: order++,
        aPlayerId: TBD,
        bPlayerId: TBD,
        status: "pending",
        winnerId: null,
        createdAt,
        updatedAt: createdAt,
        nextMatchId: null,
        nextSlot: null,
        aFromMatchId: null,
        bFromMatchId: null,
        phase: "repechage",
      });
    }
  }

  // link losers rounds sequentially
  for (let lr = 0; lr < roundsL - 1; lr++) {
    const mCount = countForL(lr);
    for (let o = 0; o < mCount; o++) {
      const cur = losers.find((m) => m.id === idAt[`L${lr}_M${o}`])!;
      const nextCount = countForL(lr + 1);
      const nextO = (nextCount === mCount) ? o : ((o / 2) | 0);
      const next = losers.find((m) => m.id === idAt[`L${lr + 1}_M${nextO}`])!;
      cur.nextMatchId = next.id;
      cur.nextSlot = (nextCount === mCount) ? (o % 2 === 0 ? "a" : "b") : (o % 2 === 0 ? "a" : "b");
      if (cur.nextSlot === "a") next.aFromMatchId = cur.id;
      else next.bFromMatchId = cur.id;
    }
  }

  // feed L0 from losers of winners R0
  const wR0 = winners.filter((m) => m.roundIndex === 0);
  const l0Count = countForL(0);
  for (let i = 0; i < Math.min(l0Count, wR0.length / 2); i++) {
    const mL = losers.find((m) => m.id === idAt[`L0_M${i}`])!;
    const w1 = wR0[i * 2];
    const w2 = wR0[i * 2 + 1];
    mL.aFromMatchId = w1.id;
    mL.bFromMatchId = w2.id;
  }

  // grand final
  const gfId = uid(`gf_s${opts.stageIndexGF}`);
  const grandFinal: TournamentMatch[] = [
    {
      id: gfId,
      tournamentId: tId,
      stageIndex: opts.stageIndexGF,

      // Grand Final = KO (jamais une poule)
      groupIndex: -1,

      roundIndex: 0,
      orderIndex: 0,
      aPlayerId: TBD,
      bPlayerId: TBD,
      status: "pending",
      winnerId: null,
      createdAt,
      updatedAt: createdAt,
      nextMatchId: null,
      nextSlot: null,
      aFromMatchId: null,
      bFromMatchId: null,
      phase: "ko",
    },
  ];

  // winners champion feeds GF.a, losers champion feeds GF.b
  const wFinal = winners.filter((m) => m.nextMatchId == null).slice(-1)[0];
  const lFinal = losers.filter((m) => m.nextMatchId == null).slice(-1)[0];
  if (wFinal) {
    grandFinal[0].aFromMatchId = wFinal.id;
    wFinal.nextMatchId = gfId;
    wFinal.nextSlot = "a";
  }
  if (lFinal) {
    grandFinal[0].bFromMatchId = lFinal.id;
    lFinal.nextMatchId = gfId;
    lFinal.nextSlot = "b";
  }

  return [...winners, ...losers, ...grandFinal];
}

/* -------------------------------------------
   Build Initial Matches for all viewKinds
-------------------------------------------- */

export function buildInitialMatches(tour: Tournament): TournamentMatch[] {
  if((tour.stages||[]).some(s=>s.role==='classification')) throw new Error("Une compétition multiphase ne peut pas être régénérée intégralement.");
  const t = now();
  const tournamentId = tour.id;
  const players = (tour.players || []).map((p) => String(p.id)).filter(Boolean);

  const stages = tour.stages || [];
  const out: TournamentMatch[] = [];

  // helper
  const stageAt = (i: number) => stages[i];
  const roleOf = (i: number) => stageAt(i)?.role || stageRoleDefault(tour.viewKind, stageAt(i), i);

  if (tour.viewKind === "round_robin") {
    const st = stageAt(0);
    const groups = Math.max(1, Number(st?.groups || 1));
    const roundsRR = Math.max(1, Number(st?.rounds || 1));
    const draw = drawCompetitionGroups(tour.players || [], groups,
      st?.groupAssignments ? "manual" : st?.drawMode === "by_level" ? "by_level" : "random",
      { manualGroups: st?.groupAssignments, pots: st?.pots, ratings: Object.fromEntries((tour.players || []).map(p => [p.id, Number(p.rating) || 0])) },
    );
    const buckets = draw.groups;

    let orderIndex = 0;
    for (let g = 0; g < groups; g++) {
      const base = buckets[g];
      for (let rep = 0; rep < roundsRR; rep++) {
        const schedule = buildRoundRobinSchedule(base);
        for (let r = 0; r < schedule.length; r++) {
          const pairs = schedule[r];
          for (let m = 0; m < pairs.length; m++) {
            const [a, b] = pairs[m];
            const id = uid(`rr_s0_g${g}_r${r}_m${m}`);
            out.push({
              id,
              tournamentId,
              stageIndex: 0,
              groupIndex: g,
              roundIndex: r + rep * schedule.length,
              orderIndex: orderIndex++,
              aPlayerId: a,
              bPlayerId: b,
              status: "pending",
              winnerId: null,
              createdAt: t,
              updatedAt: t,
              phase: roleOf(0),
            });
          }
        }
      }
    }

    // auto-advance BYE (RR): mark done winner = real
    for (const m of out) {
      const a = String(m.aPlayerId || "");
      const b = String(m.bPlayerId || "");
      if (isByeId(a) && !isByeId(b)) {
        m.status = "done";
        m.winnerId = b;
        m.updatedAt = now();
      } else if (isByeId(b) && !isByeId(a)) {
        m.status = "done";
        m.winnerId = a;
        m.updatedAt = now();
      } else if (isByeId(a) && isByeId(b)) {
        m.status = "done";
        m.winnerId = null;
        m.updatedAt = now();
      }
    }

    return out;
  }

  if (tour.viewKind === "single_ko") {
    const st = stageAt(0);
    out.push(
      ...buildSingleElimBracket({
        tournamentId,
        stageIndex: 0,
        phase: "ko",
        playerIds: players,
        seeding: (st?.seeding as any) || "random",
        createdAt: t,
      })
    );
    appendPlacementBrackets(tour,out,0);
    return applyAutoProgress(tour, out);
  }

  if (tour.viewKind === "double_ko") {
    const matches = buildDoubleElimBracket({
      tournamentId,
      stageIndexW: 0,
      stageIndexL: 1,
      stageIndexGF: 2,
      playerIds: players,
      seeding: "random",
      createdAt: t,
    });
    return applyAutoProgress(tour, matches);
  }

  // groups_ko
  if (tour.viewKind === "groups_ko") {
    const stRR = stageAt(0);
    const stKO = stageAt(1);

    const groups = Math.max(1, Number(stRR?.groups || 2));
    const qualifiers = Math.max(1, Number(stRR?.qualifiersPerGroup || 2));
    const roundsRR = Math.max(1, Number(stRR?.rounds || 1));

    const draw = drawCompetitionGroups(tour.players || [], groups,
      stRR?.groupAssignments ? "manual" : stRR?.drawMode === "by_level" ? "by_level" : "random",
      { manualGroups: stRR?.groupAssignments, pots: stRR?.pots, ratings: Object.fromEntries((tour.players || []).map(p => [p.id, Number(p.rating) || 0])) },
    );
    const buckets = draw.groups;

    let orderIndex = 0;

    // RR matches stageIndex 0
    for (let g = 0; g < groups; g++) {
      const base = buckets[g];
      for (let rep = 0; rep < roundsRR; rep++) {
        const schedule = buildRoundRobinSchedule(base);
        for (let r = 0; r < schedule.length; r++) {
          const pairs = schedule[r];
          for (let m = 0; m < pairs.length; m++) {
            const [a, b] = pairs[m];
            const id = uid(`rr_s0_g${g}_r${r}_m${m}`);
            out.push({
              id,
              tournamentId,
              stageIndex: 0,
              groupIndex: g,
              roundIndex: r + rep * schedule.length,
              orderIndex: orderIndex++,
              aPlayerId: a,
              bPlayerId: b,
              status: "pending",
              winnerId: null,
              createdAt: t,
              updatedAt: t,
              phase: "groups",
            });
          }
        }
      }
    }

    // KO bracket stageIndex 1 built with TBD for participants (filled when poules terminées)
    const koSize = pow2Ceil(groups * qualifiers);
    const koSlots: string[] = Array.from({ length: koSize }, () => TBD);

    if (!tour.meta?.replacedClassificationPhases?.ko) out.push(
      ...buildSingleElimBracket({
        tournamentId,
        stageIndex: 1,
        phase: "ko",
        playerIds: koSlots,
        seeding: (stKO?.seeding as any) || "random",
        createdAt: t,
      }).map((m) => m)
    );

    // Expose the planned cross-group seed positions BEFORE group matches finish.
    // The real IDs replace __TBD__ after group rankings; no fake participant ID.
    if (qualifiers === 2 && groups > 1) {
      const firstRoundKO=out.filter(m=>m.phase==='ko' && m.stageIndex===1 && m.roundIndex===0)
        .sort((a,b)=>a.orderIndex-b.orderIndex);
      firstRoundKO.forEach((match,index)=>{
        (match as any).aSeedLabel=`1er poule ${String.fromCharCode(65+index%groups)}`;
        (match as any).bSeedLabel=`2e poule ${String.fromCharCode(65+(index+1)%groups)}`;
      });
    }

    // Consolante KO is a reserved bracket until all group results are known.
    // Consolante championship (round-robin) fixtures are generated only once
    // the final ranked entrants are known. Both phases remain isolated from KO.
    if (tour.repechage?.enabled && tour.repechage.format !== "round_robin") {
      const maxEntrants = Math.max(2, players.length - groups * qualifiers);
      const repSlots = Array.from({ length: pow2Ceil(maxEntrants) }, () => TBD);
      const reentry=String(tour.repechage?.reentryFromMain||'none')==='first_round';
      if(!reentry || !appendConsolationReentry(tour,out,2,maxEntrants,1)) {
        out.push(...buildSingleElimBracket({
          tournamentId, stageIndex: 2, phase: "repechage",
          playerIds: repSlots, seeding: "random", createdAt: t,
        }));
      }
    }

    // auto BYE RR + propagate
    for (const m of out.filter((x) => x.stageIndex === 0)) {
      const a = String(m.aPlayerId || "");
      const b = String(m.bPlayerId || "");
      if (isByeId(a) && !isByeId(b)) {
        m.status = "done";
        m.winnerId = b;
        m.updatedAt = now();
      } else if (isByeId(b) && !isByeId(a)) {
        m.status = "done";
        m.winnerId = a;
        m.updatedAt = now();
      } else if (isByeId(a) && isByeId(b)) {
        m.status = "done";
        m.winnerId = null;
        m.updatedAt = now();
      }
    }

    appendPlacementBrackets(tour,out,1);
    return applyAutoProgress(tour, out);
  }

  return out;
}

/* -------------------------------------------
   Progression logic
-------------------------------------------- */

function setSlot(target: TournamentMatch, slot: "a" | "b", playerId: string) {
  if (slot === "a") target.aPlayerId = playerId;
  else target.bPlayerId = playerId;
}

function loserId(m: TournamentMatch) {
  const w = String(m.winnerId || "");
  const a = String(m.aPlayerId || "");
  const b = String(m.bPlayerId || "");
  if (!w) return "";
  if (w === a) return b;
  if (w === b) return a;
  return "";
}

function applyWinnerToNext(matches: TournamentMatch[], m: TournamentMatch) {
  const nextId = m.nextMatchId ? String(m.nextMatchId) : "";
  const slot = (m.nextSlot as any) as "a" | "b" | null;
  const w = String(m.winnerId || "");
  if (!nextId || !slot || !w) return;

  const next = matches.find((x) => String(x.id) === nextId);
  if (!next) return;

  // Le lien de provenance fait foi. Ne jamais garder un adversaire figé si
  // le résultat de la rencontre source le contredit : c'était la cause d'une
  // propagation apparente du perdant dans les tours suivants.
  const feederId = String(slot === "a" ? (next as any).aFromMatchId || "" : (next as any).bFromMatchId || "");
  if (feederId && feederId !== String(m.id)) return;
  if (["playing", "running", "done"].includes(String(next.status))) return;
  const cur = slot === "a" ? String(next.aPlayerId || "") : String(next.bPlayerId || "");
  if (cur !== w) {
    setSlot(next, slot, w);
    next.updatedAt = now();
  }
}

function applyLoserToRepechageIfFeeder(matches: TournamentMatch[], m: TournamentMatch) {
  const mid = String(m.id || "");
  if (!mid) return;
  const l = loserId(m);
  if (!l) return;

  for (const target of matches) {
    if (String(target.phase) !== "repechage" && String(target.phase) !== "placement") continue;
    if (String(target.status) !== "pending") continue;
    if (String((target as any).aFromLoserMatchId || "") === mid) {
      if (!target.aPlayerId || isTbdId(target.aPlayerId)) {target.aPlayerId=l;target.updatedAt=now();}
    }
    if (String((target as any).bFromLoserMatchId || "") === mid) {
      if (!target.bPlayerId || isTbdId(target.bPlayerId)) {target.bPlayerId=l;target.updatedAt=now();}
    }
    // Legacy losers bracket (double elimination) uses these slots as loser feeders.
    if (String(target.aFromMatchId || "") === mid && String(target.phase) === 'repechage' && String(m.phase)==='ko') {
      const cur = String(target.aPlayerId || "");
      if (!cur || isTbdId(cur)) {
        target.aPlayerId = l;
        target.updatedAt = now();
      }
    }
    if (String(target.bFromMatchId || "") === mid && String(target.phase) === 'repechage' && String(m.phase)==='ko') {
      const cur = String(target.bPlayerId || "");
      if (!cur || isTbdId(cur)) {
        target.bPlayerId = l;
        target.updatedAt = now();
      }
    }
  }
}

function applyByeAutoDone(matches: TournamentMatch[]) {
  for (const m of matches) {
    if (String(m.status) !== "pending") continue;
    const a = String(m.aPlayerId || "");
    const b = String(m.bPlayerId || "");
    if (!a || !b) continue;

    if (isByeId(a) && isByeId(b)) {
      m.status = "done";
      m.winnerId = BYE;
      m.updatedAt = now();
    } else if (isByeId(a) && !isByeId(b) && !isTbdId(b)) {
      m.status = "done";
      m.winnerId = b;
      m.updatedAt = now();
    } else if (isByeId(b) && !isByeId(a) && !isTbdId(a)) {
      m.status = "done";
      m.winnerId = a;
      m.updatedAt = now();
    }
  }
}

function applyAutoProgress(tour: Tournament, matches: TournamentMatch[]) {
  let changed = true;
  let guard = 0;

  while (changed && guard++ < 50) {
    changed = false;

    const before = JSON.stringify(matches.map((m) => [m.id, m.status, m.winnerId, m.aPlayerId, m.bPlayerId]));
    applyByeAutoDone(matches);

    for (const m of matches) {
      if (String(m.status) !== "done") continue;
      applyWinnerToNext(matches, m);
      applyLoserToRepechageIfFeeder(matches, m);
    }

    if (tour.viewKind === "groups_ko") {
      const rrStageMatches = matches.filter((m) => m.stageIndex === 0);
      const rrDone = rrStageMatches.length > 0 && rrStageMatches.every((m) => String(m.status) === "done");
      if (rrDone) {
        const rrMatches = matches.filter((m) => m.stageIndex === 0);
        const stRR = tour.stages[0];
        const groups = Math.max(1, Number(stRR?.groups || 2));
        const qualifiers = Math.max(1, Number(stRR?.qualifiersPerGroup || 2));

        const groupPlayers: string[][] = Array.from({ length: groups }, () => []);
        for (const pid of (tour.players || []).map((p) => String(p.id))) {
          const mm = rrMatches.find((m) => m.aPlayerId === pid || m.bPlayerId === pid);
          if (mm) groupPlayers[mm.groupIndex] = Array.from(new Set([...groupPlayers[mm.groupIndex], pid]));
        }

        const qualifiersIds: string[] = [];
        const qualifiedByGroup: string[][] = Array.from({length:groups},()=>[]);
        const consolationRanked: Array<{id: string; group: number; rank: number}> = [];
        const consolation = tour.repechage;
        const allGroupStandings: Array<Array<{id:string}>> = [];
        for (let g = 0; g < groups; g++) {
          const pids = groupPlayers[g].filter((x) => x && !isByeId(x));
          const groupMatches = rrMatches.filter((m) => m.groupIndex === g);
          const standings = computeStandingsFromMatches(pids, groupMatches, (stRR as any)?.standingsRules || (tour.meta as any)?.poolStandingsRules);
          allGroupStandings[g] = standings;
          qualifiedByGroup[g] = standings.slice(0, qualifiers).map((r) => r.id);
          qualifiersIds.push(...qualifiedByGroup[g]);
        }

        const koR0 = matches.filter((m) => m.phase === "ko" && m.stageIndex === 1 && m.roundIndex === 0)
          .sort((a,b) => a.orderIndex - b.orderIndex);
        // Placement croisé des qualifiés : vainqueur de poule contre second
        // d'une AUTRE poule, et pas de revanche immédiate intra-poule.
        // L'ordre est déterministe afin que les rechargements/simulations
        // donnent le même tableau et ne permutent pas les places.
        // Les correspondances de poules sont explicites, stables et modifiables
        // depuis ADMINISTRATION, même si les poules étaient encore en cours.
        const defaultCodes=defaultQualifiedSeedCodes(groups,qualifiers);
        const manualCodes=(tour.meta as any)?.openingDraw?.ko;
        const codes=Array.isArray(manualCodes) && manualCodes.length===defaultCodes.length &&
          manualCodes.slice().sort().join('|')===defaultCodes.slice().sort().join('|')
            ? manualCodes : defaultCodes;
        const slots: string[]=codes.map((code:string)=>{
          if(code==='BYE')return BYE;
          const g=code.charCodeAt(0)-65;
          const rank=Number(code.slice(1))-1;
          return qualifiedByGroup[g]?.[rank]||BYE;
        });
        const size = pow2Ceil(Math.max(2,koR0.length*2));
        while (slots.length < size) slots.push(BYE);

        for (let i = 0; i < koR0.length; i++) {
          const m = koR0[i];
          const a = slots[i * 2] ?? BYE;
          const b = slots[i * 2 + 1] ?? BYE;
          const curA = String(m.aPlayerId || "");
          const curB = String(m.bPlayerId || "");
          if (isTbdId(curA) || !curA) {
            m.aPlayerId = a;
            m.updatedAt = now();
          }
          if (isTbdId(curB) || !curB) {
            m.bPlayerId = b;
            m.updatedAt = now();
          }
        }

        if (consolation?.enabled && !tour.meta?.replacedClassificationPhases?.repechage) {
          // Tous les rangs admissibles sont pris en compte, même le 5e joueur
          // d'une poule à 5. Possibilité de sélectionner explicitement les rangs.
          const selectedIds = eligibleConsolationPlayers(allGroupStandings,qualifiers,consolation||{});
          const selected = selectedIds.map(id=>{
            const group=allGroupStandings.findIndex(rows=>rows.some(row=>row.id===id));
            return {id,group,rank:allGroupStandings[group]?.findIndex(row=>row.id===id)??999};
          });
          const ordering = consolation.draw || "random";
          const entrants = ordering === "random" ? shuffle(selected) : selected.slice().sort((a,b) =>
            a.rank - b.rank || a.group - b.group);
          let ordered = entrants.slice();
          if (consolation.format !== "round_robin" && ordering === "by_rank") {
            // High seeds face low seeds in the first round, without duplicating a middle seed.
            ordered = [];
            for (let left = 0, right = entrants.length - 1; left <= right; left++, right--) {
              ordered.push(entrants[left]);
              if (right !== left) ordered.push(entrants[right]);
            }
          } else if (consolation.format !== "round_robin" && ordering === "by_group") {
            // Build actual first-round crossings, not just a rank-sorted list.
            // Greedily avoid same-group pairings when the entrants permit it.
            const pending = entrants.slice();
            ordered = [];
            while (pending.length) {
              const first = pending.shift()!;
              ordered.push(first);
              const opposite = pending.findIndex(candidate => candidate.group !== first.group);
              const partner = opposite >= 0 ? opposite : 0;
              if (pending.length) ordered.push(pending.splice(partner,1)[0]);
            }
          } else if (consolation.format !== "round_robin" && ordering === "same_group") {
            ordered = entrants.slice().sort((a,b) => a.group - b.group || a.rank - b.rank);
          }
          const ids = ordered.map((entry) => entry.id);
          if (consolation.format === "round_robin") {
            if (!matches.some((m) => m.stageIndex === 2 && m.phase === "repechage") && ids.length >= 2) {
              const repeats = consolation.rounds === 2 ? 2 : 1;
              const schedule = buildRoundRobinSchedule(ids);
              let index = 0;
              for (let rep = 0; rep < repeats; rep++) {
                for (let round = 0; round < schedule.length; round++) {
                  for (const [a,b] of schedule[round]) {
                    matches.push({
                      id: uid(`cons_rr_r${round + rep * schedule.length}`),
                      tournamentId: tour.id, stageIndex: 2, groupIndex: -1,
                      roundIndex: round + rep * schedule.length, orderIndex: index++,
                      aPlayerId: rep === 1 ? b : a, bPlayerId: rep === 1 ? a : b,
                      status: "pending", winnerId: null, phase: "repechage",
                      createdAt: now(), updatedAt: now(),
                    });
                  }
                }
              }
            }
          } else {
            // The reserved bracket is only a placeholder until the pool rankings are final.
            const reserved = matches.filter(m => m.phase === 'repechage');
            const opening = reserved.filter(m => m.roundIndex === 0);
            const unseeded = !reserved.length || (opening.length > 0 && opening.every(m => isTbdId(m.aPlayerId) && isTbdId(m.bPlayerId)));
            if (unseeded && (reserved.length || ids.length >= 2)) {
              const expected = ids.length >= 2 ? pow2Ceil(ids.length) : 0;
              const reentry = consolation.reentryFromMain === 'first_round';
              if (!reserved.length || opening.length * 2 !== expected) {
                for (let i = matches.length - 1; i >= 0; i--) if (matches[i].phase === 'repechage') matches.splice(i, 1);
                if (expected && (!reentry || !appendConsolationReentry(tour, matches, 2, ids.length, 1))) {
                  matches.push(...buildSingleElimBracket({tournamentId:tour.id,stageIndex:2,phase:'repechage',playerIds:Array.from({length:expected},()=>TBD),seeding:'manual',createdAt:now()}));
                }
              }
            }
            const repR0 = matches.filter((m) => m.phase === 'repechage' && m.stageIndex === 2 && m.roundIndex === 0)
              .sort((a,b) => a.orderIndex - b.orderIndex);
            // Re-distribute qualified eliminations across the reserved bracket.
            const repSlots = ids.slice();
            while (repSlots.length < repR0.length * 2) repSlots.push(BYE);
            for (let i = 0; i < repR0.length; i++) {
              const m = repR0[i];
              if (isTbdId(m.aPlayerId)) m.aPlayerId = repSlots[i * 2] ?? BYE;
              if (isTbdId(m.bPlayerId)) m.bPlayerId = repSlots[i * 2 + 1] ?? BYE;
            }
          }
        }
      }
    }

    // P36 : actualiser les perdants alimentant les matchs de classement.
    syncPlacementLosers(matches);
    const after = JSON.stringify(matches.map((m) => [m.id, m.status, m.winnerId, m.aPlayerId, m.bPlayerId]));
    if (before !== after) changed = true;
  }

  return matches;
}

/* -------------------------------------------
   Public API
-------------------------------------------- */

export function getPlayableMatches(tour: Tournament, matches: TournamentMatch[]) {
  const arr = Array.isArray(matches) ? matches : [];
  return arr.filter((m) => {
    if (String(m.status) !== "pending") return false;
    if (!m.aPlayerId || !m.bPlayerId) return false;
    const a = String(m.aPlayerId);
    const b = String(m.bPlayerId);
    if (isTbdId(a) || isTbdId(b)) return false;
    if (isByeId(a) || isByeId(b)) return false;
    if (isByeId(a) && isByeId(b)) return false;
    return true;
  });
}

export function startMatch(opts: { tournament: Tournament; matches: TournamentMatch[]; matchId: string }) {
  const t = { ...(opts.tournament as any) } as Tournament;
  const ms = (Array.isArray(opts.matches) ? opts.matches.slice() : []) as TournamentMatch[];

  const m = ms.find((x) => String(x.id) === String(opts.matchId));
  if (!m) return { tournament: t, matches: ms };

  if (t.status === "draft") t.status = "running";
  t.updatedAt = now();

  m.status = "playing";
  m.startedAt = now();
  m.updatedAt = now();

  return { tournament: t, matches: ms };
}

export function submitResult(opts: {
  tournament: Tournament;
  matches: TournamentMatch[];
  matchId: string;
  winnerId: string;
  historyMatchId: string | null;
  scoreA?: number | null;
  scoreB?: number | null;
  legsA?: number | null;
  legsB?: number | null;
  setsA?: number | null;
  setsB?: number | null;
}) {
  const t = { ...(opts.tournament as any) } as Tournament;
  const ms = (Array.isArray(opts.matches) ? opts.matches.slice() : []) as TournamentMatch[];

  const m = ms.find((x) => String(x.id) === String(opts.matchId));
  if (!m) return { tournament: t, matches: ms };

  const w = String(opts.winnerId || "");
  const a = String(m.aPlayerId || ""), b = String(m.bPlayerId || "");
  if (!w || (w !== a && w !== b) || isTbdId(w) || isByeId(w)) {
    throw new Error("Le vainqueur doit être l'un des deux participants de la rencontre.");
  }
  m.status = "done";
  m.winnerId = w || null;
  (m as any).historyMatchId = opts.historyMatchId ?? null;
  if (typeof opts.scoreA === "number" && Number.isFinite(opts.scoreA)) (m as any).scoreA = Math.max(0, Math.floor(opts.scoreA));
  if (typeof opts.scoreB === "number" && Number.isFinite(opts.scoreB)) (m as any).scoreB = Math.max(0, Math.floor(opts.scoreB));
  if (typeof opts.legsA === "number" && Number.isFinite(opts.legsA)) (m as any).legsA = Math.max(0, Math.floor(opts.legsA));
  if (typeof opts.legsB === "number" && Number.isFinite(opts.legsB)) (m as any).legsB = Math.max(0, Math.floor(opts.legsB));
  if (typeof opts.setsA === "number" && Number.isFinite(opts.setsA)) (m as any).setsA = Math.max(0, Math.floor(opts.setsA));
  if (typeof opts.setsB === "number" && Number.isFinite(opts.setsB)) (m as any).setsB = Math.max(0, Math.floor(opts.setsB));
  m.updatedAt = now();

  applyAutoProgress(t, ms);

  const allDone = ms.every((x) => String(x.status) === "done" || isByeId(x.aPlayerId) || isByeId(x.bPlayerId));
  if (allDone) {
    t.status = "finished";
    t.updatedAt = now();
  } else {
    if (t.status === "draft") t.status = "running";
    t.updatedAt = now();
  }

  return { tournament: t, matches: ms };
}


/** Recalcule les inscriptions de consolante après une modification d'administration.
 * Les résultats humains restent intouchables ; les BYE automatiques sont rejoués. */
export function reseedConsolation(tour:Tournament, existing:TournamentMatch[]):TournamentMatch[] {
  if(tour.meta?.replacedClassificationPhases?.repechage) throw new Error("La consolante a été remplacée par une phase de classement.");
  if(!canReseedConsolation(existing)) throw new Error('La consolante comporte des matchs joués. Corrige/rouvre-les avant de changer les admis.');
  if (tour.viewKind !== 'groups_ko') throw new Error('Reconstruction réservée aux tournois avec poules.');
  const pools=existing.filter(m=>m.phase==='groups');
  if (!pools.length || pools.some(m=>m.status!=='done')) throw new Error('Termine les poules avant de reconstruire la consolante.');
  const removed=new Set(existing.filter(m=>m.phase==='repechage').map(m=>m.id));
  const retained=existing.filter(m=>m.phase!=='repechage');
  if(retained.some(m=>[m.nextMatchId,m.aFromMatchId,m.bFromMatchId,(m as any).aFromLoserMatchId,(m as any).bFromLoserMatchId].some(id=>removed.has(String(id))))) throw new Error('Une autre phase dépend de la consolante : reconstruction refusée.');
  const rebuilt=applyAutoProgress(tour,retained.map(m=>({...m})));
  // Preserve all other phases exactly, including their schedules and results.
  return [...retained,...rebuilt.filter(m=>m.phase==='repechage')];
}

/** Reconstruit uniquement les passages automatiques BYE d'un tableau non joué.
 * Les résultats de poules et les autres phases sont conservés. */
export function recalculateUnplayedBracket(tour:Tournament,matches:TournamentMatch[],phase:'ko'|'repechage'):TournamentMatch[]{
  const played=matches.some(m=>m.phase===phase && ['playing','running'].includes(String(m.status)) ||
    (m.phase===phase && String(m.status)==='done' && m.winnerId && !isByeId(m.winnerId) &&
      !isByeId(m.aPlayerId) && !isByeId(m.bPlayerId)));
  if(played)throw new Error('Cette phase possède déjà des résultats : le tirage ne peut pas être reconstruit automatiquement.');
  const copied=matches.map(m=>({...m}));
  for(const m of copied.filter(row=>row.phase===phase)){
    m.status='pending';m.winnerId=null;m.scoreA=null;m.scoreB=null;
    if(m.roundIndex>0){m.aPlayerId=TBD;m.bPlayerId=TBD;}
  }
  return applyAutoProgress(tour,copied);
}
