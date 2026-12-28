import { createBowlingMatch, restoreBowlingMatch, bowlingAdjustedScore, type BowlingRules, type BowlingMatch, type BowlingMatchView, type BowlingPlayer } from "./bowlingEngine";

export type BowlingTeam = { id: string; name: string; playerIds: string[] };
export type BowlingSession = { match: BowlingMatch; teams: BowlingTeam[] };
export type BowlingFormat = "solo" | "duel" | "multi" | "teams";

export function validBowlingFormat(format: BowlingFormat, count: number): boolean {
  return format === "solo" ? count === 1 : format === "duel" ? count === 2 : format === "multi" ? count >= 3 && count <= 12 : false;
}

/** All members play their own ten frames. Alternate A1, B1, A2, B2, ... */
export function bowlingTeamOrder(teams: readonly BowlingTeam[],maxSize=4): string[] {
  const [a,b] = teams;
  if (teams.length !== 2 || !a || !b || a.id === b.id) throw new Error("INVALID_TEAMS");
  const size = a.playerIds.length;
  if (size < 2 || size > maxSize || b.playerIds.length !== size) throw new Error("INVALID_TEAM_SIZE");
  const order = Array.from({length:size}, (_,i) => [a.playerIds[i]!, b.playerIds[i]!]).flat();
  if (order.some(id => !id) || new Set(order).size !== order.length) throw new Error("DUPLICATE_TEAM_PLAYER");
  return order;
}

export function createBowlingSession(players: readonly BowlingPlayer[], teams: BowlingTeam[] = [],rules?:BowlingRules): BowlingSession {
  if (!teams.length) return {match:createBowlingMatch(players,rules),teams:[]};
  if(rules?.variant==="baker")throw new Error("INVALID_TEAMS");
  const order = bowlingTeamOrder(teams);
  const byId = new Map(players.map(p => [p.id,p]));
  if (players.length !== order.length || byId.size !== order.length || order.some(id => !byId.has(id))) throw new Error("INVALID_TEAM_ROSTER");
  return {match:createBowlingMatch(order.map(id => byId.get(id)!),rules),teams:teams.map(team => ({...team,playerIds:[...team.playerIds]}))};
}

/** Keep the original P4 match shape; an optional team field is additive. */
export function serializeBowlingSession(session: BowlingSession): string {
  return JSON.stringify({...session.match, teams:session.teams});
}
export function restoreBowlingSession(raw: unknown): BowlingSession {
  const match = restoreBowlingMatch(raw);
  const incoming = (raw as {teams?:unknown}).teams;
  if (incoming === undefined || (Array.isArray(incoming) && incoming.length === 0)) return {match,teams:[]};
  if (match.rules?.variant==="baker")throw new Error("INVALID_TEAMS");
  if (!Array.isArray(incoming)) throw new Error("INVALID_TEAMS");
  const teams: BowlingTeam[] = incoming.map(t => {
    if (!t || typeof t.id !== "string" || !t.id || typeof t.name !== "string" || !t.name.trim() ||
        !Array.isArray(t.playerIds) || t.playerIds.some((id:unknown) => typeof id !== "string")) throw new Error("INVALID_TEAMS");
    return {id:t.id,name:t.name,playerIds:[...t.playerIds]};
  });
  const order = bowlingTeamOrder(teams);
  if (order.length !== match.players.length || order.some((id,i)=>id!==match.players[i]?.id)) throw new Error("INVALID_TEAM_ORDER");
  return {match,teams};
}

export function bowlingTeamScores(view: BowlingMatchView, teams: readonly BowlingTeam[]) {
  const byId = new Map(view.players.map(p=>[p.player.id,p.game]));
  const scores = teams.map(team => {
    const games = team.playerIds.map(id=>byId.get(id));
    const total = games.reduce((sum,game)=>sum+(game?bowlingAdjustedScore(game):0),0);
    const final = games.every(g=>g?.finalScore!=null) ? games.reduce((sum,g)=>sum+bowlingAdjustedScore(g!),0) : null;
    return {team,total,final};
  });
  const best = scores.length && view.finished ? Math.max(...scores.map(s=>s.final??0)) : null;
  return {scores,winnerIds:best===null?[]:scores.filter(s=>s.final===best).map(s=>s.team.id)};
}

/** Baker lanes have one shared frame stream per team; identities are stable across reorderings. */
export function createBakerSession(players:readonly BowlingPlayer[],teams:BowlingTeam[]):BowlingSession {
  const order=bowlingTeamOrder(teams,5),byId=new Map(players.map(p=>[p.id,p]));
  if(players.length!==order.length||byId.size!==order.length||order.some(id=>!byId.has(id)))throw new Error("INVALID_TEAM_ROSTER");
  const lanes=teams.map(t=>({id:"baker:"+JSON.stringify([...t.playerIds].sort()),name:t.name}));
  const rosters=Object.fromEntries(lanes.map((lane,i)=>[lane.id,teams[i]!.playerIds.map(id=>byId.get(id)!)]));
  return createBowlingSession(lanes,[],{variant:"baker",rosters});
}
