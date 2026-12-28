/**
 * MSS Bowling P3 – pure, deterministic ten-pin scoring.
 * Reference: USBC Playing Rules 2025–2026, Rule 2 (standard American Tenpins).
 * Only legal credited pinfall is entered. No automatic detection, no storage,
 * no account access, no UI. P10 adds optional, replayable variant rules.
 */
export type BowlingPin = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
const ALL_PINS: readonly BowlingPin[] = [1,2,3,4,5,6,7,8,9,10];
export type BowlingPlayer = Readonly<{ id: string; name: string }>;
export type BowlingRoll = Readonly<{
  /** Number of NEW, legally knocked-down pins, never cumulative rack pinfall. */
  count: number;
  /** Foul always scores zero; legally standing pins are retained for next roll. */
  foul?: boolean;
  /** Optional exact identities of the newly knocked-down pins. */
  knockedPins?: readonly BowlingPin[];
}>;
export const BOWLING_VARIANTS = ["classic","no-tap-9","no-tap-8","baker","handicap"] as const;
export type BowlingVariant = typeof BOWLING_VARIANTS[number];
export type BowlingRules =
  | {variant:"no-tap-9"|"no-tap-8"}
  | {variant:"baker";rosters:Record<string,readonly BowlingPlayer[]>}
  | {variant:"handicap";reference:number;percent:number;averages:Record<string,number>};
export function normalizeBowlingVariant(value:unknown):BowlingVariant {
  return BOWLING_VARIANTS.includes(value as BowlingVariant)?value as BowlingVariant:"classic";
}
export const bowlingVariantName=(variant:BowlingVariant)=>({"classic":"Ten-pin","no-tap-9":"No Tap 9","no-tap-8":"No Tap 8",baker:"Baker",handicap:"Handicap"}[variant]);
export function bowlingRulesText(variant:BowlingVariant,fr:boolean):string {
  const base=fr?"10 frames. Strike : 10 + les 2 lancers suivants. Spare : 10 + le lancer suivant. Bonus en frame 10. Une faute compte zéro quille.":"10 frames. Strike: 10 + next two rolls. Spare: 10 + next roll. Bonus balls in frame 10. A foul counts as zero pins.";
  if(variant==="no-tap-9"||variant==="no-tap-8"){const n=variant==="no-tap-9"?9:8;return base+(fr?" Sur rack complet, "+n+" quilles ou plus valent un strike ; les quilles réelles restent enregistrées. X* = strike accordé.":" On a full rack, "+n+" or more pins count as a strike; actual pins are recorded. X* = awarded strike.");}
  if(variant==="baker")return base+(fr?" Une ligne par équipe ; un membre joue toute la frame, puis rotation dans l’ordre choisi (2 à 5 membres). Les bonus de la 10e restent au même membre.":" One score per team; one member bowls the entire frame, rotating in selected order (2–5 members). Frame 10 bonuses stay with that member.");
  if(variant==="handicap")return base+(fr?" Compensation individuelle fixe : partie entière de max(0, référence − moyenne) × pourcentage / 100. Le classement utilise le score compensé.":" Fixed individual allowance: floor(max(0, reference − average) × percentage / 100). Ranking uses adjusted score.");
  return base+(fr?" En équipes, cumul des scores individuels.":" Teams add individual scores.");
}
export function bakerBowler(match:BowlingMatch,laneId:string,frame:number):BowlingPlayer|undefined {
  const roster=match.rules?.variant==="baker"?match.rules.rosters[laneId]:undefined;
  return roster?.[(frame-1)%roster.length];
}
export type BowlingEvent = Readonly<{ playerId: string; roll: BowlingRoll; bowlerId?:string }>;
/** Canonical match state contains input events only; scores are always derived. */
export type BowlingMatch = Readonly<{
  version: 1;
  mode: "ten-pin";
  players: readonly BowlingPlayer[];
  events: readonly BowlingEvent[];
  rules?: BowlingRules;
}>;
export type BowlingErrorCode = "INVALID_PLAYER" | "DUPLICATE_PLAYER" | "INVALID_ROLL" | "TOO_MANY_PINS" |
  "UNKNOWN_RACK" | "PIN_NOT_STANDING" | "OUT_OF_TURN" | "GAME_FINISHED" | "INVALID_STATE";
export class BowlingRuleError extends Error {
  readonly code: BowlingErrorCode;
  constructor(code: BowlingErrorCode) { super(code); this.name = "BowlingRuleError"; this.code = code; }
}
function reject(code: BowlingErrorCode): never { throw new BowlingRuleError(code); }
export type BowlingFrameKind = "empty" | "in-progress" | "strike" | "spare" | "open";
export type BowlingDelivery = BowlingRoll & Readonly<{
  symbol: string;
  scoringCount?:number;
  noTap?:boolean;
  availableBefore: number;
  freshRack: boolean;
}>;
export type BowlingFrame = Readonly<{
  number: number;
  rolls: readonly BowlingDelivery[];
  kind: BowlingFrameKind;
  complete: boolean;
  /** null until all required bonus deliveries have occurred. */
  score: number | null;
  cumulative: number | null;
}>;
export type BowlingTurn = Readonly<{
  frame: number;
  delivery: number;
  maxPins: number;
  /** null means earlier count-only entry prevents exact identification. */
  standingPins: readonly BowlingPin[] | null;
  freshRack: boolean;
}>;
export type BowlingStats = Readonly<{
  rolls: number;
  creditedPinfall: number;
  fouls: number;
  /** Counts full-rack strikes including tenth-frame bonus deliveries. */
  strikes: number;
  strikeOpportunities: number;
  longestStrikeStreak: number;
  /** Frame classifications count each of the ten frames once; no extra frame. */
  strikeFrames: number;
  spareFrames: number;
  openFrames: number;
  bonusRolls: number;
}>;
export type BowlingGameView = Readonly<{
  frames: readonly BowlingFrame[];
  turn: BowlingTurn | null;
  finished: boolean;
  confirmedTotal: number;
  finalScore: number | null;
  stats: BowlingStats;
  handicap?: number;
}>;
export type BowlingPlayerView = Readonly<{ player: BowlingPlayer; game: BowlingGameView }>;
export type BowlingMatchView = Readonly<{
  players: readonly BowlingPlayerView[];
  activePlayerId: string | null;
  turn: BowlingTurn | null;
  finished: boolean;
  /** One or more winning players; ties are not broken automatically. */
  winnerIds: readonly string[];
}>;
type MutableFrame = { number: number; rolls: BowlingDelivery[]; kind: BowlingFrameKind; complete: boolean };
function newFrame(number: number): MutableFrame {
  return { number, rolls: [], kind: "empty", complete: false };
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("INVALID_STATE");
  return value as Record<string, unknown>;
}
function normalizePlayers(value: unknown): BowlingPlayer[] {
  if (!Array.isArray(value) || value.length < 1) reject("INVALID_PLAYER");
  const ids = new Set<string>();
  return Array.from(value, (raw: unknown) => {
    const row = object(raw);
    if (typeof row.id !== "string" || !row.id.trim() || typeof row.name !== "string" || !row.name.trim()) reject("INVALID_PLAYER");
    if (ids.has(row.id)) reject("DUPLICATE_PLAYER");
    ids.add(row.id);
    return { id: row.id, name: row.name };
  });
}
function normalizeRoll(raw: unknown): BowlingRoll {
  const value = object(raw);
  if (typeof value.count !== "number" || !Number.isInteger(value.count) || value.count < 0 || value.count > 10) reject("INVALID_ROLL");
  if (value.foul !== undefined && typeof value.foul !== "boolean") reject("INVALID_ROLL");
  if (value.foul === true && value.count !== 0) reject("INVALID_ROLL");
  if (value.knockedPins !== undefined) {
    if (!Array.isArray(value.knockedPins) || value.knockedPins.length !== value.count) reject("INVALID_ROLL");
    if (Array.from(value.knockedPins).some((pin: unknown) => typeof pin !== "number" || !Number.isInteger(pin) || pin < 1 || pin > 10)) reject("INVALID_ROLL");
    if (new Set(value.knockedPins).size !== value.knockedPins.length) reject("INVALID_ROLL");
    return { count: value.count, ...(value.foul === true ? { foul: true } : {}), knockedPins: [...value.knockedPins].sort((a,b) => a-b) as BowlingPin[] };
  }
  return { count: value.count, ...(value.foul === true ? { foul: true } : {}) };
}
function sum(rolls: readonly BowlingDelivery[]): number {
  return rolls.reduce((total, roll) => total + (roll.scoringCount??roll.count), 0);
}

/** Evaluates and validates a single player's legal rolls. */
export function evaluateBowlingGame(input: readonly BowlingRoll[], threshold:8|9|10=10): BowlingGameView {
  if (!Array.isArray(input) || input.length > 21) reject("INVALID_ROLL");
  const frames = Array.from({ length: 10 }, (_, i) => newFrame(i+1));
  let index = 0;
  let maxPins = 10;
  let standing: BowlingPin[] | null = [...ALL_PINS];
  let fresh = true;
  let streak = 0;
  let longestStrikeStreak = 0;
  let strikes = 0;
  let strikeOpportunities = 0;
  let fouls = 0;
  let creditedPinfall = 0;
  let bonusRolls = 0;
  const fullRack = () => { maxPins = 10; standing = [...ALL_PINS]; fresh = true; };
  for (const raw of input) {
    const frame = frames[index];
    if (!frame) reject("GAME_FINISHED");
    const roll = normalizeRoll(raw);
    if (roll.count > maxPins) reject("TOO_MANY_PINS");
    // A prior partial count-only entry cannot prove which pins are still standing.
    if (roll.knockedPins?.length) {
      if (standing === null) reject("UNKNOWN_RACK");
      const knownStanding = standing;
      if (roll.knockedPins.some(pin => !knownStanding.includes(pin))) reject("PIN_NOT_STANDING");
    }
    const awarded = fresh && !roll.foul && roll.count >= threshold && roll.count < 10;
    const symbol = roll.foul ? "F" : fresh && roll.count >= threshold ? "X" :
      !fresh && roll.count === maxPins ? "/" : roll.count === 0 ? "-" : String(roll.count);
    if (fresh) strikeOpportunities++;
    if (symbol === "X") { strikes++; streak++; longestStrikeStreak = Math.max(longestStrikeStreak, streak); }
    else streak = 0;
    if (roll.foul) fouls++;
    creditedPinfall += roll.count;
    if (frame.number === 10 && frame.rolls.length > 0) {
      const first = frame.rolls[0]!;
      if (first.symbol === "X" || frame.rolls.length === 2) bonusRolls++;
    }
    frame.rolls.push({ ...roll, symbol, availableBefore: maxPins, freshRack: fresh, ...(awarded?{scoringCount:10,noTap:true}:{}) });
    maxPins -= roll.count;
    if (maxPins === 0) standing = [];
    else if (standing !== null && roll.knockedPins !== undefined) {
      const knocked = roll.knockedPins;
      standing = standing.filter(pin => !knocked.includes(pin));
    } else if (roll.count !== 0) standing = null;
    fresh = false;

    const first = frame.rolls[0]!;
    const second = frame.rolls[1];
    if (frame.number < 10) {
      if (first.symbol === "X") { frame.kind = "strike"; frame.complete = true; }
      else if (second) { frame.kind = first.count + second.count === 10 ? "spare" : "open"; frame.complete = true; }
      else frame.kind = "in-progress";
    } else {
      if (first.symbol === "X") {
        frame.kind = "strike";
        // Bonus deliveries: a strike resets the rack, a partial hit does not.
        if (frame.rolls.length === 1 || (frame.rolls.length === 2 && second?.symbol === "X")) fullRack();
        frame.complete = frame.rolls.length === 3;
      } else if (second) {
        frame.kind = first.count + second.count === 10 ? "spare" : "open";
        if (frame.kind === "spare" && frame.rolls.length === 2) fullRack();
        frame.complete = frame.kind === "open" || frame.rolls.length === 3;
      } else frame.kind = "in-progress";
    }
    if (frame.complete) { index++; fullRack(); }
  }

  let total = 0;
  let contiguous = true;
  const scored: BowlingFrame[] = frames.map((frame, i) => {
    let score: number | null = null;
    if (frame.complete) {
      if (i === 9 || frame.kind === "open") score = sum(frame.rolls);
      else {
        const following = frames.slice(i+1).flatMap(f => f.rolls);
        const required = frame.kind === "strike" ? 2 : 1;
        if (following.length >= required) score = 10 + sum(following.slice(0, required));
      }
    }
    if (score === null) contiguous = false;
    else if (contiguous) total += score;
    return { ...frame, score, cumulative: contiguous ? total : null };
  });
  const active = frames[index];
  const finished = index === 10;
  return {
    frames: scored,
    turn: active ? { frame: active.number, delivery: active.rolls.length+1, maxPins, standingPins: standing, freshRack: fresh } : null,
    finished,
    confirmedTotal: total,
    finalScore: finished ? total : null,
    stats: { rolls: input.length, creditedPinfall, fouls, strikes, strikeOpportunities, longestStrikeStreak,
      strikeFrames: frames.filter(f => f.kind === "strike").length, spareFrames: frames.filter(f => f.kind === "spare").length,
      openFrames: frames.filter(f => f.kind === "open").length, bonusRolls },
  };
}

function normalizeRules(raw:unknown,players:readonly BowlingPlayer[]):BowlingRules|undefined {
  if(raw===undefined)return undefined;
  const r=object(raw);
  if(r.variant==="no-tap-9"||r.variant==="no-tap-8")return {variant:r.variant};
  if(r.variant==="baker"){
    if(players.length!==2)reject("INVALID_STATE");
    const source=object(r.rosters),rosters:Record<string,readonly BowlingPlayer[]>=Object.create(null);
    const ids=new Set<string>();
    for(const lane of players){
      const roster=normalizePlayers(source[lane.id]);
      if(roster.length<2||roster.length>5||roster.some(p=>ids.has(p.id)))reject("INVALID_STATE");
      roster.forEach(p=>ids.add(p.id));rosters[lane.id]=roster;
    }
    if(Object.keys(source).length!==2||rosters[players[0]!.id]!.length!==rosters[players[1]!.id]!.length)reject("INVALID_STATE");
    return {variant:"baker",rosters};
  }
  if(r.variant==="handicap"){
    const reference=r.reference,percent=r.percent;
    if(typeof reference!=="number"||!Number.isInteger(reference)||reference<1||reference>300||typeof percent!=="number"||!Number.isFinite(percent)||percent<0||percent>100)reject("INVALID_STATE");
    const source=object(r.averages),averages:Record<string,number>=Object.create(null);
    for(const p of players){const v=source[p.id];if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>300)reject("INVALID_STATE");averages[p.id]=v;}
    if(Object.keys(source).length!==players.length)reject("INVALID_STATE");
    return {variant:"handicap",reference,percent,averages};
  }
  reject("INVALID_STATE");
}
export function bowlingHandicap(rules:BowlingRules|undefined,id:string):number {
  return rules?.variant==="handicap"?Math.floor(Math.max(0,rules.reference-(rules.averages[id]??rules.reference))*rules.percent/100):0;
}
export function bowlingAdjustedScore(game:BowlingGameView):number {
  return (game.finalScore??game.confirmedTotal)+(game.handicap??0);
}
export function createBowlingMatch(players: readonly BowlingPlayer[],rules?:BowlingRules): BowlingMatch {
  const normalized=normalizePlayers(players),variant=normalizeRules(rules,normalized);
  return { version: 1, mode: "ten-pin", players: normalized, events: [], ...(variant?{rules:variant}:{}) };
}

type Replay = { canonical: BowlingMatch; view: BowlingMatchView };
/** Replays the complete chronological log; never trusts cached scores or turn indexes. */
function replay(value: unknown): Replay {
  const obj = object(value);
  if (obj.version !== 1 || obj.mode !== "ten-pin" || !Array.isArray(obj.events)) reject("INVALID_STATE");
  const players = normalizePlayers(obj.players);
  const rules=normalizeRules(obj.rules,players);
  const threshold=rules?.variant==="no-tap-9"?9:rules?.variant==="no-tap-8"?8:10;
  if (obj.events.length > players.length * 21) reject("INVALID_STATE");
  const inputs = players.map((): BowlingRoll[] => []);
  const games = players.map(() => evaluateBowlingGame([],threshold));
  let activeIndex = 0;
  const events: BowlingEvent[] = [];
  for (const raw of obj.events as unknown[]) {
    const event = object(raw);
    const player = players[activeIndex];
    const game = games[activeIndex];
    const rolls = inputs[activeIndex];
    if (!player || !game || !rolls || game.finished || !game.turn) reject("GAME_FINISHED");
    if (event.playerId !== player.id) reject("OUT_OF_TURN");
    const roll = normalizeRoll(event.roll);
    rolls.push(roll);
    const next = evaluateBowlingGame(rolls,threshold);
    games[activeIndex] = next;
    const bowler=rules?.variant==="baker"?rules.rosters[player.id]?.[(game.turn.frame-1)%rules.rosters[player.id]!.length]:undefined;
    if(event.bowlerId!==undefined&&event.bowlerId!==bowler?.id)reject("OUT_OF_TURN");
    events.push({ playerId: player.id, roll, ...(bowler?{bowlerId:bowler.id}:{}) });
    // The complete frame belongs to one player, including the tenth-frame fill balls.
    if (next.turn?.frame !== game.turn.frame) {
      activeIndex = (activeIndex + 1) % players.length;
      // Final round: skip finished players, stop when all ten frames are done.
      for (let i=0; i<players.length && games[activeIndex]?.finished; i++) activeIndex = (activeIndex+1)%players.length;
    }
  }
  if(rules?.variant==="handicap")games.forEach((g,i)=>{games[i]={...g,handicap:bowlingHandicap(rules,players[i]!.id)};});
  const finished = games.every(g => g.finished);
  const maxScore = finished ? games.reduce((best,g) => Math.max(best,bowlingAdjustedScore(g)), 0) : null;
  const winnerIds = finished ? players.filter((_, i) => bowlingAdjustedScore(games[i]!) === maxScore).map(p => p.id) : [];
  return {
    canonical: { version: 1, mode: "ten-pin", players, events, ...(rules?{rules}:{}) },
    view: {
      players: players.map((player,i) => ({ player, game: games[i]! })),
      activePlayerId: finished ? null : players[activeIndex]!.id,
      turn: finished ? null : games[activeIndex]!.turn,
      finished, winnerIds,
    },
  };
}
export function getBowlingMatchView(match: BowlingMatch): BowlingMatchView { return replay(match).view; }
export function restoreBowlingMatch(data: unknown): BowlingMatch { return replay(data).canonical; }
/** Explicit player ID prevents stale UI actions crediting another player. */
export function playBowlingRoll(match: BowlingMatch, event: BowlingEvent): BowlingMatch {
  const { canonical, view } = replay(match);
  if (view.finished) reject("GAME_FINISHED");
  object(event);
  if (event.playerId !== view.activePlayerId) reject("OUT_OF_TURN");
  return replay({ ...canonical, events: [...canonical.events, event] }).canonical;
}
/** Undo exactly the last delivery, even after game completion or player change. */
export function undoBowlingRoll(match: BowlingMatch): BowlingMatch {
  const { canonical } = replay(match);
  return { ...canonical, events: canonical.events.slice(0,-1) };
}
