/** X01 2v2: fixed order inside each team, alternating starting team per actual leg.
 * Only explicitly versioned matches use the new rule. Legacy saves are unchanged.
 */
export type X01DoublesFormation = "configured" | "bull_14_23" | "bull_13_24" | "bull_12_34" | "bull_captain";
export type X01DoublesLeader = "formation" | "bull_all" | "manual" | "configured" | "random";
export type X01DoublesStart = "leader_ranking" | "formation" | "bull_leaders" | "manual" | "configured" | "random";
export type X01DoublesSetup = { doublesFormation: X01DoublesFormation; doublesLeaderMode: X01DoublesLeader; doublesStartMode: X01DoublesStart };
export const DEFAULT_DOUBLES_SETUP: X01DoublesSetup = { doublesFormation: "configured", doublesLeaderMode: "bull_all", doublesStartMode: "leader_ranking" };

type Team = { id: string; name: string; players: string[]; [key: string]: any };
type Config = { gameMode?: string; matchMode?: string; teams?: Team[] | null; players?: {id:string; [key: string]: any}[]; [key: string]: any };

export function isDoublesRoster(config: Config | null | undefined): boolean {
  if (!config || (config.gameMode || config.matchMode) !== "teams") return false;
  const teams = config.teams;
  const players = config.players;
  if (!Array.isArray(teams) || teams.length !== 2 || !Array.isArray(players) || players.length !== 4) return false;
  if (!teams.every(t => !!t.id && Array.isArray(t.players) && t.players.length === 2)) return false;
  if (new Set(teams.map(t => t.id)).size !== 2) return false;
  const ids = teams.flatMap(t => t.players);
  return new Set(ids).size === 4 && players.every(p => ids.includes(p.id)) && new Set(players.map(p=>p.id)).size === 4;
}

export function usesFixedDoublesOrder(config: Config | null | undefined): boolean {
  return config?.doublesOrderVersion === 1 && isDoublesRoster(config);
}

export function fixedDoublesThrowOrder(config: Config, globalLegIndex = 0): string[] | null {
  if (config.doublesOrderVersion !== 1) return null;
  if (!usesFixedDoublesOrder(config) || !config.doublesStartApplied || !config.doublesLeadersApplied) throw new Error("X01_DOUBLES_SETUP_INCOMPLETE");
  const teams = config.teams!;
  // Team identities/colours never swap, only the serving side.
  const first = teams.findIndex(t => t.id === config.doublesStartingTeamId);
  if(first<0 || !Number.isInteger(globalLegIndex) || globalLegIndex<0) throw new Error("X01_DOUBLES_INVALID_START");
  const a = teams[(first + globalLegIndex % 2) % 2];
  if(!a)throw new Error("X01_DOUBLES_INVALID_START");
  const b = teams.find(t => t.id !== a.id);
  const order=[a.players[0],b?.players[0],a.players[1],b?.players[1]];
  if(!order.every((id): id is string=>typeof id==="string" && id.length>0))throw new Error("X01_DOUBLES_SETUP_INCOMPLETE");
  return order;
}

function validateRanking(config: Config, ranking: string[]): void {
  if (!isDoublesRoster(config) || !Array.isArray(ranking) || ranking.length !== 4 ||
      new Set(ranking).size !== 4 || ranking.some(id => !config.players!.some(p=>p.id===id)))
    throw new Error("Le classement doit contenir exactement les quatre joueurs sélectionnés.");
}

export function formDoublesTeams<T extends Config>(config: T, ranking: string[], partnerId?: string): T {
  validateRanking(config, ranking);
  const kind: X01DoublesFormation = config.doublesFormation ?? "configured";
  if (kind === "configured") return config;
  const [a,b,c,d] = ranking;
  if(!a||!b||!c||!d)throw new Error("Classement incomplet.");
  let pairs: string[][];
  switch (kind) {
    case "bull_14_23": pairs = [[a,d],[b,c]]; break;
    case "bull_13_24": pairs = [[a,c],[b,d]]; break;
    case "bull_12_34": pairs = [[a,b],[c,d]]; break;
    case "bull_captain":
      if (!partnerId || partnerId === a || !ranking.includes(partnerId)) throw new Error("Choisis un partenaire parmi les trois autres joueurs.");
      pairs = [[a,partnerId],ranking.filter(id=>id!==a && id!==partnerId)]; break;
    default: throw new Error("Règle de composition inconnue.");
  }
  // Recomposition at the bull produces ephemeral match teams. Never overwrite
  // a saved club/team identity or persist a modified roster into Profiles.
  const sessionId = String(config.id || config.createdAt || "x01");
  const teams = pairs.map((players,i)=>({ id: `${sessionId}-bull-team-${i+1}`, name: `ÉQUIPE ${i+1}`, players, color: i===0?"#ffb85c":"#ff4fa2" }));
  return {
    ...config, teams, teamsSourceMode:"manual",
    doublesFormationRanking: [...ranking], doublesFormationPartnerId: partnerId,
    doublesFormationApplied: true,
  };
}

export function randomDoublesRanking(config: Config, random = Math.random): string[] {
  const ids = config.players?.map(p=>p.id) ?? [];
  validateRanking(config, ids);
  for(let i=ids.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    const a=ids[i],b=ids[j];
    if(a===undefined||b===undefined)throw new Error("Classement aléatoire invalide.");
    [ids[i],ids[j]]=[b,a];
  }
  return ids;
}

/** Independently resolve the fixed openers and the first serving team. */
export function resolveDoublesLeaders<T extends Config>(config: T, ranking: string[]): T {
  validateRanking(config, ranking);
  if (config.doublesFormation && config.doublesFormation !== "configured" && !config.doublesFormationApplied) throw new Error("La composition à la bulle n’a pas été validée.");
  const rank = new Map(ranking.map((id,i)=>[id,i]));
  const teams = config.teams!.map(t=>({...t, players:[...t.players].sort((a,b)=>rank.get(a)!-rank.get(b)!)}));
  return {...config, teams, doublesLeaderRanking:[...ranking], doublesLeadersApplied:true};
}

export function resolveDoublesStart<T extends Config>(config: T, startingTeamId: string, ranking?: string[]): T {
  if (!isDoublesRoster(config) || !config.doublesLeadersApplied) throw new Error("Valide les deux ouvreurs avant de jouer.");
  if (!config.teams!.some(t=>t.id===startingTeamId)) throw new Error("Équipe de départ inconnue.");
  if (ranking && (ranking.length !== 2 || new Set(ranking).size !== 2 || config.teams!.some(t=>!t.players[0] || !ranking.includes(t.players[0])))) throw new Error("Le départ doit être décidé entre les deux ouvreurs.");
  if (ranking && !config.teams!.find(t=>t.players[0]===ranking[0] && t.id===startingTeamId)) throw new Error("Le classement ne correspond pas à l’équipe de départ.");
  const next = {
    ...config, doublesOrderVersion:1, doublesStartingTeamId:startingTeamId,
    doublesStartRanking:ranking ? [...ranking] : [config.teams!.find(t=>t.id===startingTeamId)!.players[0],config.teams!.find(t=>t.id!==startingTeamId)!.players[0]], doublesStartApplied:true,
    startOrderApplied:true, serveMode:"alternate", startOrderMode:"fixed", randomOrder:false,
  };
  return {...next,chosenStartOrder:fixedDoublesThrowOrder(next,0)!} as T;
}

export function normalizeDoublesSetup(value: any): X01DoublesSetup {
  const f = ["configured","bull_14_23","bull_13_24","bull_12_34","bull_captain"].includes(value?.doublesFormation) ? value.doublesFormation : "configured";
  let l = ["formation","bull_all","manual","configured","random"].includes(value?.doublesLeaderMode) ? value.doublesLeaderMode : f==="configured" ? "bull_all" : "formation";
  let s = ["leader_ranking","formation","bull_leaders","manual","configured","random"].includes(value?.doublesStartMode) ? value.doublesStartMode : "leader_ranking";
  if(f==="configured" && l==="formation") l="bull_all";
  if(f==="configured" && s==="formation") s="leader_ranking";
  return {doublesFormation:f,doublesLeaderMode:l,doublesStartMode:s};
}

/** Advance automatic choices. Return only the next interactive step or final preview. */
export function advanceDoublesSetup<T extends Config>(config: T, random = Math.random): {stage:"leaders"|"start"|"review";config:T} {
  let c=config;
  if(!c.doublesLeadersApplied) {
    const mode=c.doublesLeaderMode;
    if(mode==="bull_all"||mode==="manual") return {stage:"leaders",config:c};
    const ranking=mode==="formation" ? c.doublesFormationRanking : mode==="random" ? randomDoublesRanking(c,random) : c.teams!.flatMap(t=>t.players);
    c=resolveDoublesLeaders(c,ranking);
  }
  const mode=c.doublesStartMode;
  if(mode==="bull_leaders"||mode==="manual") return {stage:"start",config:c};
  const ranking=mode==="formation" ? c.doublesFormationRanking : c.doublesLeaderRanking;
  const team=mode==="random" ? c.teams![random()<.5?0:1] : mode==="configured" ? c.teams![0] : c.teams!.find(t=>t.players.includes(ranking[0]));
  if(!team) throw new Error("Impossible de déterminer l’équipe de départ.");
  return {stage:"review", config:resolveDoublesStart(c,team.id)};
}
