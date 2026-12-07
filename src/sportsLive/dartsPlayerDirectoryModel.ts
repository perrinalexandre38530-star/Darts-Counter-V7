import type { DartsLivePlayer, DartsLiveResult } from "../dartsLive/types";

export const directoryText = (value: unknown) => String(value ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g," ");
export type PlayerRef = { key:string; name:string; source:string; country:string; verifiedId:boolean };
export type PlayerMatch = { row:DartsLiveResult; player:DartsLivePlayer; opponent:PlayerRef; won:boolean };
export type DirectoryPlayer = PlayerRef & { matches:PlayerMatch[] };
const clean = (value:unknown) => String(value ?? "").trim();
const countryCode = (value:unknown) => /^[A-Z]{2}$/.test(clean(value).toUpperCase()) ? clean(value).toUpperCase() : "";
export function playerRef(player:DartsLivePlayer, sourceName?:string|null):PlayerRef|null {
  const name=clean(player?.name), source=clean(sourceName), country=countryCode(player?.countryCode), id=clean(player?.id);
  if (!name || name === "—" || name === "-" || !source) return null;
  // IDs are provider-scoped. Never infer nationality from tournament country.
  const key=JSON.stringify([directoryText(source),id ? "id" : "name",id || directoryText(name),id ? "" : country]);
  return {key,name,source,country,verifiedId:!!id};
}
export function directoryMatchKey(row:DartsLiveResult):string {
  const source=directoryText(row.sourceName), id=clean(row.id);
  if (id.startsWith("managed-") || /^(n01|pongiq|tournamentapp)-/.test(id)) return JSON.stringify([source,id]);
  // DartsAPI fallback IDs are page indices, not globally stable match IDs.
  if (id && (source === "dartconnect" && id.startsWith("dartconnect-match-") || source === "dartsapi" && !/^darts-result-\d+$/.test(id) || source === "dartup" && id.startsWith("dartup-") && !/^dartup-\d+-\d{4}-\d{2}-\d{2}/.test(id) || id.startsWith("partner-"))) return JSON.stringify([source,id]);
  return JSON.stringify([source,/^darts-result-\d+$/.test(id)||/^dartup-\d+-\d{4}-\d{2}-\d{2}/.test(id)?"":id,directoryText(row.competition),row.competitionMeta?.countryCode || "",row.playedOn || "",directoryText(row.round),playerRef(row.winner,row.sourceName)?.key,playerRef(row.loser,row.sourceName)?.key,row.winner?.score,row.loser?.score]);
}
export function buildPlayerDirectory(rows:readonly DartsLiveResult[]):DirectoryPlayer[] {
  const map=new Map<string,DirectoryPlayer>(), seen=new Set<string>();
  for(const row of rows){
    if (!row?.winner || !row?.loser) continue;
    const w=playerRef(row.winner,row.sourceName), l=playerRef(row.loser,row.sourceName);
    if (!w || !l || w.key===l.key) continue;
    const key=directoryMatchKey(row); if(seen.has(key)) continue; seen.add(key);
    for(const [ref,player,opponent,won] of [[w,row.winner,l,true],[l,row.loser,w,false]] as const){
      let entry=map.get(ref.key);
      if(!entry){entry={...ref,matches:[]};map.set(ref.key,entry);}
      entry.matches.push({row,player,opponent,won});
      if(!entry.country && ref.country) entry.country=ref.country;
    }
  }
  return [...map.values()].map(p=>({...p,matches:p.matches.sort((a,b)=>clean(b.row.playedOn).localeCompare(clean(a.row.playedOn)))})).sort((a,b)=>b.matches.length-a.matches.length || a.name.localeCompare(b.name));
}
const valid = (v:unknown,max:number,integer=false):v is number => typeof v==="number" && Number.isFinite(v) && v>=0 && v<=max && (!integer || Number.isInteger(v));
export function summarizePlayer(matches:readonly PlayerMatch[]) {
  let wins=0, avgSum=0, avgCount=0, first9Sum=0, first9Count=0, n180=0, n180Count=0, highest:number|null=null, hits=0, attempts=0, checkoutCount=0;
  const competitions=new Map<string,CompetitionRef & {matches:number;wins:number;finalWins:number}>();
  for(const m of matches){
    if(m.won) wins++;
    const s=m.player.matchStats;
    if(valid(s?.average3,180)){avgSum+=s.average3;avgCount++;}
    if(valid(s?.first9Average,180)){first9Sum+=s.first9Average;first9Count++;}
    if(valid(s?.count180,10000,true)){n180+=s.count180;n180Count++;}
    if(valid(s?.highestCheckout,170,true)) highest=Math.max(highest??0,s.highestCheckout);
    if(valid(s?.checkoutHits,10000,true)&&valid(s?.checkoutAttempts,10000,true)&&s.checkoutHits<=s.checkoutAttempts){hits+=s.checkoutHits;attempts+=s.checkoutAttempts;checkoutCount++;}
    const name=clean(m.row.competition); if(!name) continue;
    const country=countryCode(m.row.competitionMeta?.countryCode), source=clean(m.row.sourceName), season=clean(m.row.playedOn).slice(0,4);
    const k=JSON.stringify([directoryText(name),country,directoryText(source),season]);
    const c=competitions.get(k) || {key:k,name,season:/^\d{4}$/.test(season)?season:"",country,source,matches:0,wins:0,finalWins:0};
    c.matches++;if(m.won){c.wins++;if(/^(final|finale|grand final|grande finale)$/.test(directoryText(m.row.round)))c.finalWins++;}competitions.set(k,c);
  }
  return {matches:matches.length,wins,losses:matches.length-wins,winRate:matches.length?100*wins/matches.length:null,average:avgCount?avgSum/avgCount:null,avgCount,first9:first9Count?first9Sum/first9Count:null,first9Count,count180:n180Count?n180:null,n180Count,highest,checkoutRate:attempts?100*hits/attempts:null,checkoutCount,attempts,hits,competitions:[...competitions.values()]};
}
export function playerOpponents(matches:readonly PlayerMatch[]){
  const map=new Map<string,{ref:PlayerRef;wins:number;losses:number}>();
  for(const m of matches){const v=map.get(m.opponent.key)||{ref:m.opponent,wins:0,losses:0};if(m.won)v.wins++;else v.losses++;map.set(m.opponent.key,v);}
  return [...map.values()].sort((a,b)=>(b.wins+b.losses)-(a.wins+a.losses)||a.ref.name.localeCompare(b.ref.name));
}
export const FAVORITES_KEY="mss.live.darts.players.v1";
export function readPlayerFavorites(storage:Pick<Storage,"getItem">):PlayerRef[]{
  try {const raw:unknown=JSON.parse(storage.getItem(FAVORITES_KEY)||"[]"); if(!Array.isArray(raw))return [];return raw.filter((p):p is PlayerRef=>!!p&&typeof p.key==="string"&&typeof p.name==="string"&&typeof p.source==="string"&&typeof p.country==="string"&&typeof p.verifiedId==="boolean").slice(0,500);}catch{return [];}
}

export type CompetitionRef={key:string;name:string;season:string;country:string;source:string};
export const COMPETITION_FAVORITES_KEY="mss.live.darts.competitions.v1";
export function readCompetitionFavorites(storage:Pick<Storage,"getItem">):CompetitionRef[]{
  try{const raw:unknown=JSON.parse(storage.getItem(COMPETITION_FAVORITES_KEY)||"[]");if(!Array.isArray(raw))return [];return raw.filter((v):v is CompetitionRef=>!!v&&["key","name","season","country","source"].every(k=>typeof v[k]==="string")).slice(0,500);}catch{return [];}
}
