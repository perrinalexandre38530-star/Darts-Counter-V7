import { decodeCompactMatch } from "../matchCompactCodec";
import { assignJdcTeams, jdcFormatValid, jdcTeamsValid, jdcVisitScore, JDC_TOTAL_VISITS, type JdcFormat } from "./jdc";
import { deriveRace, emptyRace, validDart, type RacePlayer, type RaceRules, type RaceState } from "./jdcEngine";

export type JdcStartOrder = "manual" | "random" | "alternate";
export const jdcStartOrder = (v: unknown): JdcStartOrder => v==="manual"||v==="random"?v:"alternate";
export const jdcFormat = (v: unknown): JdcFormat => v==="multi"||v==="teams"?v:"duel";
export const jdcTurnTimer = (v: unknown): number => typeof v==="number"&&[0,30,45,60,90].includes(v)?v:0;

/** Assign teams before randomizing; keep alternating A/B seats in every new team game. */
export function orderJdcPlayers<T extends {id:string}>(input:T[],format:JdcFormat,order:JdcStartOrder,random=Math.random) {
  const players=assignJdcTeams(input,format);
  if(order!=="random")return players;
  const shuffled=players.slice();
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));
    [shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!];
  }
  if(format!=="teams")return shuffled;
  const first=shuffled[0]?.teamId;
  const a=shuffled.filter(p=>p.teamId===first),b=shuffled.filter(p=>p.teamId!==first);
  return a.length===2&&b.length===2?[a[0]!,b[0]!,a[1]!,b[1]!]:shuffled;
}

const object=(v:any):Record<string,any>=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const stringId=(v:any)=>typeof v==="string"||typeof v==="number"?String(v).trim():"";
const timestamp=(v:any,fallback:number)=>typeof v==="number"&&Number.isFinite(v)&&v>0?v:fallback;
export function getJdcSetup(params:any, freshId:()=>string, now=Date.now()) {
  const rec=params?.rec||params?.record||{};
  const decoded=decodeCompactMatch(rec.compact??rec.payload?.compact??(rec.__compact==="match.v1"?rec:null))||{};
  const resume=object(rec.resume), live=object(resume.livePayload), payload=object(rec.payload), decodedPayload=object(rec.decoded);
  const compact=object(decoded);
  const snapshot=params?.snapshot||resume.state||live.stateSnapshot||payload.stateSnapshot||rec.stateSnapshot||decodedPayload.stateSnapshot||compact.stateSnapshot;
  const raw={...object(rec.game),...object(compact.config),...object(decodedPayload.config),...object(payload.config),...object(rec.config),...object(live.config),...object(resume.config),...object(params?.config)};
  const quick=[params,raw,rec,rec.summary,payload,decodedPayload,compact,compact.summary].some(x=>x?.quickParty===true||x?.partyMode==="quick"||x?.profileStatsDeferred===true);
  const source=Array.isArray(snapshot?.players)?snapshot.players:[params?.players,raw.players,rec.players,compact.players].find(v=>Array.isArray(v)&&v.length);
  const players:RacePlayer[]=Array.isArray(source)?source.filter(p=>p&&typeof p==="object").map(p=>({...p,id:stringId(p.id),name:String(p.name||"Joueur"),isBot:!!p.isBot,profileId:quick||p.isBot?null:p.profileId??stringId(p.id),isTemporary:quick,temporaryPlayerId:quick?stringId(p.id):undefined})):[];
  const format=raw.format as JdcFormat;
  // Persisted alternate is authoritative for a resume. Older checkpoints derive it from their saved order.
  const alternate=typeof raw.alternate==="boolean"?raw.alternate:raw.startOrderMode==="alternate"&&!raw.startOrderApplied;
  const rules:RaceRules={format,rounds:JDC_TOTAL_VISITS,objective:0,alternate};
  const recorded=!!(params?.resumeId||params?.preview||rec.id||rec.matchId||rec.__compact||snapshot);
  const candidate=snapshot?.raceState;
  let state:RaceState=emptyRace();
  let valid=jdcFormatValid(format,players.length)&&(format!=="teams"||jdcTeamsValid(players))&&players.every(p=>p.id&&p.id!=="undefined"&&p.id!=="null")&&new Set(players.map(p=>p.id)).size===players.length&&players.some(p=>!p.isBot);
  if(recorded){
    valid=valid&&snapshot?.mode==="jdc"&&!!candidate&&Array.isArray(candidate.visits)&&Array.isArray(candidate.currentThrow)&&candidate.currentThrow.length<=3&&candidate.currentThrow.every(validDart)&&[1,2,3].includes(candidate.multiplier);
    if(valid){
      const own=new Map<string,number>();
      const visits:RaceState["visits"]=[];
      for(const v of candidate.visits){
        if(!v||!players.some(p=>p.id===v.playerId)||v.scoreOnly||!Array.isArray(v.darts)||v.darts.length!==3||!v.darts.every(validDart)){valid=false;break;}
        const n=own.get(v.playerId)||0;
        if(n>=JDC_TOTAL_VISITS||v.visitIndex!==n||v.roundIndex!==Math.floor(visits.length/players.length)){valid=false;break;}
        own.set(v.playerId,n+1);
        visits.push({...v,score:jdcVisitScore(v.darts,n).score});
      }
      if(valid){
        state={visits,currentThrow:candidate.currentThrow,multiplier:candidate.multiplier};
        const replay=deriveRace("jdc",rules,players,visits);
        valid=replay.consumed===visits.length&&(!replay.finished||state.currentThrow.length===0)&&(!players[replay.playerIdx]?.isBot||state.currentThrow.length===0);
      }
    }
  }
  const matchId=stringId(params?.resumeId||rec.matchId||rec.id||snapshot?.matchId||compact.id);
  if(recorded&&!matchId)valid=false;
  const config:Record<string,any>={...raw,format,turnTimerSec:jdcTurnTimer(raw.turnTimerSec)};
  return {players,rules,state:valid?state:emptyRace(),valid,quick,raw:config,id:matchId||freshId(),startedAt:timestamp(snapshot?.startedAt??rec.createdAt??compact.createdAt,now),updatedAt:timestamp(rec.updatedAt??compact.updatedAt,0)};
}
