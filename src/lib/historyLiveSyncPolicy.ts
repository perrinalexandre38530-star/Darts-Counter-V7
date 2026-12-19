import { P12_LIVE_KINDS, validP12Resume, validP12Arcade } from "./consolidatedResumePolicy";
import { DARTS_WAVE_61 } from "../games/dartsWave61";
import { recoverTop10, recoverMorpion } from "./recoverTop10Morpion";
// P8 bis: a live checkpoint is a whole game snapshot, never a finished match.
export const LIVE_HISTORY_DOCUMENT = "history_resume_p8b";
export const LIVE_HISTORY_EVENT = "mss:history-live-checkpoint";
export const LIVE_MAX_BYTES = 640 * 1024;
export function stableLiveJSON(value: any): string {
  const clean = (v: any): any => {
    if (typeof v === "string") {
      if (/^\s*data:image\//i.test(v)) return null;
      return v.replace(/\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,"\uFFFD");
    }
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined && !["__proto__", "constructor", "prototype"].includes(k) && !/(^|_)(password|passwd|secret|access_token|refresh_token|authorization|pkce|code_verifier)($|_)/i.test(k)).map(k => [k, clean(v[k])]));
    return v;
  };
  return JSON.stringify(clean(value));
}
const WAVE_LIVE = new Set(DARTS_WAVE_61.map(m=>m.id));
const LEGACY_LIVE = new Set(["x01", "killer", "killer_progressive", "gros_6"]);
const STATE_LIVE = new Set(["castle","gotcha","hare_hounds","pendu","menteur","crados","fifty_one_by_five","looper","call_three","steeplechase","ptit_hun","bss_king","darts_poker","football","ocean_control","cargo","darts_firefighter","loterie","super_bull","game_170","happy_mille","jdc","challenge"]);
const obj = (v:any) => !!v && typeof v === "object" && !Array.isArray(v);
export function isGlobalLiveCandidate(row:any):boolean {
  const kind=String(row?.kind||"");
  return P12_LIVE_KINDS.has(kind)||LEGACY_LIVE.has(kind)||STATE_LIVE.has(kind)||kind==="top_10"||kind==="tic_tac_toe"||(row?.resume?.mode==="wave61"&&WAVE_LIVE.has(kind));
}
function validGlobalState(row:any):boolean {
  const r=row.resume, kind=String(row.kind), s=r.state;
  if(!obj(r.config))return false;
  if(P12_LIVE_KINDS.has(kind))return validP12Resume(row);
  if(kind==="challenge"&&r.config.exerciseType==="arcade")return validP12Arcade(row);
  if(kind==="top_10")return !!recoverTop10(row);
  if(kind==="tic_tac_toe")return !!recoverMorpion(row);
  if(!obj(s)||!Object.keys(s).length||s.phase==="finished"||s.finished===true||s.finishedAt||s.winnerId&&s.phase!=="round_result")return false;
  if(r.mode==="wave61")return WAVE_LIVE.has(kind)&&r.route==="wave61_play"&&r.modeId===kind&&s.mode==="wave61"&&s.modeId===kind&&Array.isArray(s.players)&&s.players.length>0&&Array.isArray(s.visits)&&Number.isInteger(s.activePlayerIndex)&&s.activePlayerIndex>=0&&s.activePlayerIndex<s.players.length;
  if(!STATE_LIVE.has(kind))return false;
  // Distinguish the arcade challenge engine, which has a different launch path.
  if(kind==="challenge")return !r.config.catalogChallengeId && r.config.exerciseType!=="arcade" && row.summary?.exerciseType!=="arcade" && Array.isArray(s.log);
  if(kind==="game_170"||kind==="happy_mille"||kind==="jdc")return r.route===kind+"_play"&&s.mode===kind&&Array.isArray(s.players)&&s.players.length>=2&&s.players.length<=4&&Array.isArray(s.raceState?.visits)&&Array.isArray(s.raceState?.currentThrow)&&Number.isInteger(s.playerIdx)&&Number.isInteger(s.roundIdx);
  if(kind==="super_bull")return r.route==="super_bull_play"&&Array.isArray(s.scores)&&Number.isInteger(s.playerIdx)&&Number.isInteger(s.roundIdx);
  if(kind==="loterie")return Array.isArray(s.players)&&s.players.length>0&&Number.isInteger(s.activeIndex)&&s.activeIndex>=0&&s.activeIndex<s.players.length&&Array.isArray(s.darts)&&Array.isArray(s.events)&&s.seed!=null&&s.multiplier!=null;
  return s.mode===kind&&Array.isArray(s.players)&&s.players.length>0;
}
export function liveRecord(row: any, critical?: any): any | null {
  if (!row || row.status !== "in_progress" || row.deleted || row.winnerId || row.finishedAt || row.summary?.finished || row.summary?.result?.finished || row.resume?.state?.finished || row.conflictOf) return null;
  const id = String(row.id || ""), kind = String(row.kind || "");
  if (!id || id.length > 180 || !isGlobalLiveCandidate(row)) return null;
  const resume = kind==="molkky"&&row.resume?.state?.config&&!row.resume?.route ? {...row.resume,config:row.resume.state.config,route:"molkky_play"} : row.resume;
  if ((row.matchId && String(row.matchId)!==id) || !obj(resume)) return null;
  const record: any = { ...row, id, matchId: id, resume: { ...resume } };
  for (const k of ["payload", "payloadCompressed", "canonicalHistory", "schemaVersion", "__mssLiveImportedAt", "decoded", "compact", "compactBytes"]) delete record[k];
  if (kind === "x01") {
    const useCritical = critical?.matchId === id && Number(critical.updatedAt) >= Number(row.updatedAt) && Number(critical.updatedAt) > Number(row.__mssLiveImportedAt || 0) && Array.isArray(critical.darts) && critical.config;
    const darts = useCritical ? critical.darts : resume.livePayload?.darts;
    const config = useCritical ? critical.config : resume.config || resume.livePayload?.config;
    // Never use the bounded resume.darts tail as a complete log.
    if (!Array.isArray(darts) || !config || (!useCritical && Number(resume.totalDarts || 0) > darts.length)) return null;
    record.updatedAt = useCritical ? Number(critical.updatedAt) : Number(row.updatedAt);
    record.resume = { ...resume, config, darts, totalDarts: darts.length, livePayload: { ...resume.livePayload, config, darts } };
    record.summary = { ...record.summary, darts: darts.length };
  } else if (LEGACY_LIVE.has(kind)) {
    if (!resume.config || !resume.state || typeof resume.state !== "object") return null;
  } else if(!validGlobalState(record)) return null;
  // Remote records must only target their audited route. Wave61 uses a shared route.
  const expectedRoute=kind==="cricket"?"cricket":resume.mode==="wave61"?"wave61_play":kind==="challenge"?"challenge_play":`${kind}_play`;
  if(!LEGACY_LIVE.has(kind)&&resume.route&&resume.route!==expectedRoute)return null;
  if (!Number.isFinite(Number(record.updatedAt)) || Number(record.updatedAt) <= 0) return null;
  return JSON.parse(stableLiveJSON(record));
}
export function liveDecision(local: string|null, remote: string|null, ack: string|null, localDigest: string, remoteDigest: string): "none"|"push"|"pull"|"conflict" {
  if (local === remote) return "none";
  if (local === null) return "pull";
  if (remote === null) return ack ? "conflict" : "push";
  if (ack && localDigest === ack) return "pull";
  if (ack && remoteDigest === ack) return "push";
  return "conflict";
}
