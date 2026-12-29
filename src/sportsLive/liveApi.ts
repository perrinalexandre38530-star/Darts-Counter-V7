import {mergePublishedScores,verifiedPublishedScores} from "./publishedScoresV288";
import {collectTournamentScores} from "./tournamentScoreProviders";
import { scopeSportPayload } from "./sportIsolation";
import { collectPublicScores } from "./publicScoreProviders";
import { liveEndpoint } from "./liveEndpoint";
import { fixtureIdentityKey, stableFixtureMatchId, withoutFinishedFixtures } from "./fixtureIdentity";
import { cleanNews, cleanEvent, freshLive, isEditorialRecord, hasCompleteResult } from "./liveDataQuality";
import {agendaBroadcastFromRaw} from "../pages/agenda/liveAgendaVisual";
import type { SportId } from "../contexts/SportContext";
import { compressToUTF16, decompressFromUTF16 } from "lz-string";
import type { SportLiveOverview, SportLiveSportId } from "./types";

const CACHE_PREFIX = "msc_sport_live_cache_v18:";
const LEGACY_CACHE_PREFIXES = ["msc_sport_live_cache_v17:","msc_sport_live_cache_v16:", "msc_sport_live_cache_v15:", "msc_sport_live_cache_v14:", "msc_sport_live_cache_v13:", "msc_sport_live_cache_v12:", "msc_sport_live_cache_v11:", "msc_sport_live_cache_v10:", "msc_sport_live_cache_v8:"];
const CACHE_RESULT_LIMIT = 50_000;
const CACHE_FIXTURE_LIMIT = 50_000;
const CACHE_EVENT_LIMIT = 50_000;
const CACHE_NEWS_LIMIT = 50_000;
const MEMORY_CACHE = new Map<string, CachedEnvelope>();

function isSupportedSport(value: SportId): boolean {
  return ["darts", "petanque", "pingpong", "babyfoot", "molkky", "foot", "esports", "tossit", "dicegame", "running", "fit", "bowling", "axethrowing"].includes(String(value));
}

function emptyOverview(sport: SportId): SportLiveOverview {
  return {
    sport: (isSupportedSport(sport) ? sport : "darts") as SportLiveSportId,
    automaticData: false,
    configured: false,
    provider: "official_links",
    plan: null,
    dataAsOf: null,
    liveAvailable: false,
    liveReason: "Les scores automatiques ne sont pas encore connectés pour ce sport. Les sources officielles restent disponibles.",
    live: [],
    fixtures: [],
    results: [],
    events: [],
    news: [],
    intelligence: null,
    warnings: [],
  };
}

function localeCode(lang?: string) {
  return String(lang || document.documentElement.lang || "fr").toLowerCase().split(/[-_]/)[0] || "fr";
}

function cacheKey(sport: SportId, lang?: string) {
  return `${CACHE_PREFIX}${sport}:${localeCode(lang)}`;
}

function legacyCacheKeys(sport: SportId, lang?: string) {
  const locale = localeCode(lang);
  return LEGACY_CACHE_PREFIXES.flatMap((prefix) => [
    `${prefix}${sport}:${locale}`,
    `${prefix}${sport}`,
  ]);
}

type CachedEnvelope = {
  sport: SportId;
  lang?: string;
  savedAt?: number;
  data: SportLiveOverview;
};

function qualityOverview(data: SportLiveOverview): SportLiveOverview {
  data = scopeSportPayload(data,data.sport);
  const results = mergePublishedScores(data.sport,data.results || [],verifiedPublishedScores(data.sport));
  const footballIds = new Set(data.sport === "foot" ? results.filter(row=>["football-data.org","thesportsdb"].includes(String(row.sourceName||"").toLowerCase())).map(row=>`${String(row.sourceName||"").toLowerCase()}|draw-${row.id}`) : []);
  return {
    ...data,
    live: (data.live || []).filter(row => freshLive(row)),
    results,
    fixtures: withoutFinishedFixtures((data.fixtures || []).filter(row => !isEditorialRecord(row)), results, (data.live || []).filter(row => freshLive(row))),
    events: (data.events || []).filter(row => !isEditorialRecord(row) && !footballIds.has(`${String(row.sourceName||"").toLowerCase()}|${row.id}`) && (row.status !== "live" || freshLive(row))).map(cleanEvent),
    news: (data.news || []).map(cleanNews),
  };
}

function readEnvelope(raw: string | null, sport: SportId): CachedEnvelope | null {
  if (!raw) return null;
  try {
    const json = raw.startsWith("lz:") ? (decompressFromUTF16(raw.slice(3)) || "") : raw;
    const parsed = JSON.parse(json);
    if (!parsed?.data || parsed?.sport !== sport || parsed.data.sport !== sport) return null;
    return {...parsed, data:qualityOverview(parsed.data)} as CachedEnvelope;
  } catch {
    return null;
  }
}

function readCacheEnvelope(sport: SportId, lang?: string): CachedEnvelope | null {
  const key = cacheKey(sport, lang);
  const memory = MEMORY_CACHE.get(key);
  if (memory?.data && memory.sport === sport) return memory;
  try {
    const current = readEnvelope(localStorage.getItem(key), sport);
    if (current) { MEMORY_CACHE.set(key, current); return current; }
    for (const legacyKey of legacyCacheKeys(sport, lang)) {
      const legacy = readEnvelope(localStorage.getItem(legacyKey), sport);
      if (legacy) { MEMORY_CACHE.set(key, legacy); return legacy; }
    }
    return null;
  } catch {
    return null;
  }
}

function normalizedKey(value: unknown) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 180);
}

function rowKey(row: any, fallback: string) {
  if(fallback==="result" && /^(openfootball|opendota|sportsdb|n01|pongiq|tournamentapp)-/.test(String(row?.id||""))) return JSON.stringify([row.sourceName,row.id]);
  if (fallback === "fixture") return fixtureIdentityKey(row);
  if (fallback === "result") { const stable = stableFixtureMatchId(row,"result"); if(stable) return stable; }
  const competition = normalizedKey(row?.competition || row?.sourceName || "");
  const title = normalizedKey(row?.title || "");
  const winner = normalizedKey(row?.winner?.name || "");
  const loser = normalizedKey(row?.loser?.name || "");
  const players = Array.isArray(row?.players) ? row.players.map((p: any) => normalizedKey(p?.name)).join("|") : "";
  const date = String(row?.playedOn || row?.startsAt || row?.date || row?.dateLabel || row?.publishedAt || "").slice(0, 16);

  if ((String(row?.id || "").startsWith("dartconnect-") || String(row?.id || "").startsWith("managed-")) && ["event","result","fixture"].includes(fallback)) return `id:${row.id}`;
  if (fallback === "result" && row?.id && ["football-data.org","thesportsdb"].includes(String(row.sourceName||"").toLowerCase()) && !/^(sportsdb-foot|football-data)-\d+$/.test(String(row.id))) return `id:${row.sourceName}:${row.id}`;
  // Semantic keys prevent the same story/result from being duplicated when it
  // arrives through CORE and DEEP with a different query index / generated id.
  if (fallback === "news" && title) return `news:${title}`;
  if (fallback === "event" && title) return `event:${title}|${date}|${normalizedKey(row?.status)}`;
  if (fallback === "result" && (winner || loser)) {
    const score = `${row?.winner?.score ?? ""}|${row?.loser?.score ?? ""}`;
    return JSON.stringify([normalizedKey(row?.sourceName),competition,normalizedKey(row?.round),row?.winner?.id?["id",row.winner.id]:["name",winner],row?.loser?.id?["id",row.loser.id]:["name",loser],score,date]);
  }


  const id = String(row?.id || "").trim();
  if (id) return `id:${id}`;
  return `${fallback}:${competition}|${title}|${winner}|${loser}|${players}|${date}`;
}


function newsTokens(value: unknown) {
  const stop = new Set(["the","a","an","and","or","of","to","in","on","for","with","at","from","is","are","was","were","be","this","that","as","by","de","du","des","la","le","les","un","une","et","en","sur","pour","avec","dans","au","aux","darts","dart","football","soccer","live","result","results","news"]);
  return normalizedKey(value).split(/\s+/).filter((token) => token.length >= 3 && !stop.has(token));
}

function newsSimilarity(a: any, b: any) {
  const aTokens = newsTokens(a?.title);
  const bTokens = newsTokens(b?.title);
  if (!aTokens.length || !bTokens.length) return 0;
  const aa = new Set(aTokens);
  const bb = new Set(bTokens);
  let common = 0;
  aa.forEach((token) => { if (bb.has(token)) common += 1; });
  return common / Math.max(1, Math.min(aa.size, bb.size));
}

function newsDay(value: any) {
  const raw = String(value?.publishedAt || value?.date || "");
  return raw.slice(0, 10);
}

function isDuplicateNews(candidate: any, accepted: any[]) {
  return accepted.some((current) => {
    const exact = rowKey(candidate, "news") === rowKey(current, "news");
    if (exact) return true;
    const sameDay = !newsDay(candidate) || !newsDay(current) || newsDay(candidate) === newsDay(current);
    if (!sameDay) return false;
    const similarity = newsSimilarity(candidate, current);
    if (similarity >= 0.82) return true;
    const candidateSource = normalizedKey(candidate?.sourceName || "");
    const currentSource = normalizedKey(current?.sourceName || "");
    return !!candidateSource && candidateSource === currentSource && similarity >= 0.68;
  });
}

function mergeRows<T>(fresh: T[] | undefined, previous: T[] | undefined, limit: number, kind: string): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const row of [...(fresh || []), ...(previous || [])]) {
    const key = rowKey(row, kind);
    if (seen.has(key)) continue;
    if (kind === "news" && isDuplicateNews(row, out as any[])) continue;
    seen.add(key);
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

function uniqWarnings(next: string[] | undefined, previous: string[] | undefined) {
  return Array.from(new Set([...(next || []), ...(previous || [])].filter(Boolean))).slice(0, 24);
}

/**
 * Merge progressive LIVE SPORTS payloads without erasing useful cached content.
 * Fresh rows always win. Results/news are intentionally retained across refreshes
 * to provide a deeper daily-sports history even when a provider only returns its
 * latest page. LIVE rows remain authoritative and are never accumulated.
 */
export function mergeSportLiveOverview(previous: SportLiveOverview | null | undefined, incoming: SportLiveOverview, phase: "fast" | "full" | "deep" | "archive" | "calendar" = "full"): SportLiveOverview {
  incoming = qualityOverview(incoming);
  if (!previous || previous.sport !== incoming.sport) return incoming;
  previous = qualityOverview(previous);
  const results = mergePublishedScores(incoming.sport,[...incoming.results,...previous.results]).slice(0,CACHE_RESULT_LIMIT);
  const live = phase === "fast" ? (Array.isArray(incoming.live) ? incoming.live : []) : ((incoming.live || []).length ? incoming.live : previous.live);
  return {
    ...previous,
    ...incoming,
    configured: !!incoming.configured || !!previous.configured,
    automaticData: !!incoming.automaticData || !!previous.automaticData,
    provider: phase === "full" && previous.configured ? previous.provider : (incoming.provider || previous.provider),
    plan: phase === "full" && previous.plan ? previous.plan : (incoming.plan ?? previous.plan ?? null),
    dataAsOf: incoming.dataAsOf || previous.dataAsOf || null,
    liveAvailable: phase === "fast" ? !!incoming.liveAvailable : (!!incoming.liveAvailable || !!previous.liveAvailable),
    liveReason: phase === "fast" ? (incoming.liveReason ?? previous.liveReason ?? null) : (incoming.liveAvailable ? incoming.liveReason : previous.liveReason ?? incoming.liveReason ?? null),
    live,
    fixtures: withoutFinishedFixtures(mergeRows(incoming.fixtures, previous.fixtures, CACHE_FIXTURE_LIMIT, "fixture"), results, (live || []).filter(row=>freshLive(row))),
    results,
    events: mergeRows(incoming.events, previous.events?.filter(row=>row.status!=="live" || phase==="full" || phase==="archive" || phase==="calendar"), CACHE_EVENT_LIMIT, "event"),
    news: mergeRows(incoming.news, previous.news, CACHE_NEWS_LIMIT, "news"),
    intelligence: incoming.intelligence ?? previous.intelligence ?? null,
    scoreDiagnostics: incoming.scoreDiagnostics ?? previous.scoreDiagnostics,
    transportError: phase === "fast" ? incoming.transportError : incoming.transportError || previous.transportError,
    warnings: uniqWarnings(incoming.warnings, previous.warnings),
  };
}

function cacheSafeOverview(data: SportLiveOverview): SportLiveOverview {
  const stripRaw = <T,>(rows: T[] | undefined): T[] => (rows || []).map((row: any) => {
    if (!row || typeof row !== "object" || !("raw" in row)) return row;
    const { raw: _raw, ...rest } = row;
    const broadcast=rest.broadcast||agendaBroadcastFromRaw(_raw);
    return (broadcast?{...rest,broadcast}:rest) as T;
  });
  return {
    ...data,
    live: stripRaw(data.live),
    fixtures: stripRaw(data.fixtures),
    results: stripRaw(data.results),
  };
}

function writeCache(sport: SportId, lang: string | undefined, incoming: SportLiveOverview, phase: "fast" | "full" | "deep" | "archive" | "calendar") {
  const previous = readCacheEnvelope(sport, lang)?.data || null;
  const data = mergeSportLiveOverview(previous, incoming, phase);
  const envelope: CachedEnvelope = { sport, lang: localeCode(lang), savedAt: Date.now(), data: cacheSafeOverview(data) };
  const key = cacheKey(sport, lang);
  MEMORY_CACHE.set(key, envelope);
  try {
    const json = JSON.stringify(envelope);
    localStorage.setItem(key, `lz:${compressToUTF16(json)}`);
  } catch {
    // Full 50k datasets may exceed the browser storage quota; the complete
    // dataset remains available in memory for the current session.
  }
  return data;
}

export function getCachedSportLiveOverview(sport: SportId, lang?: string): SportLiveOverview | null {
  const cached = readCacheEnvelope(sport, lang)?.data;
  if(cached)return qualityOverview(cached);
  const archive=verifiedPublishedScores(sport);
  return archive.length?{...emptyOverview(sport),results:archive,liveReason:"Archive vérifiée embarquée ; aucun direct garanti."}:null;
}

export function getCachedSportLiveOverviewSavedAt(sport: SportId, lang?: string): number | null {
  const value = Number(readCacheEnvelope(sport, lang)?.savedAt || 0);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export type SportLiveFetchPhase = "fast" | "full" | "deep" | "archive" | "calendar";

export async function fetchSportLiveOverview(sport: SportId, signal?: AbortSignal, lang?: string, phase: SportLiveFetchPhase = "fast"): Promise<SportLiveOverview> {
  if (!isSupportedSport(sport)) return emptyOverview(sport);

  try {
    const locale = localeCode(lang);
    const path=`/api/sports-live/${encodeURIComponent(sport)}/overview?lang=${encodeURIComponent(locale)}&phase=${encodeURIComponent(phase === "full" ? "journal" : phase)}&v=288`;
    const endpoint=liveEndpoint(path), canonical="https://multisports-scoring.pages.dev"+path;
    const timeout=phase==="fast"?14000:45000;
    const read=async(url:string)=>{
      const response=await timedClientFetch(url,{method:"GET",headers:{Accept:"application/json"},cache:"no-store",signal},timeout);
      const body=await response.json().catch(()=>null);
      if(!response.ok||!body||body.sport!==sport||!Array.isArray(body.results)||!Array.isArray(body.live))throw new Error(`LIVE SPORTS : réponse API invalide (HTTP ${response.status})`);
      return body;
    };
    let body:any;
    const sameCanonical=endpoint===canonical || (typeof window!=="undefined"&&window.location.origin==="https://multisports-scoring.pages.dev");
    try{body=await read(endpoint);}catch(error){if(sameCanonical||signal?.aborted)throw error;body=await read(canonical);}
    if(phase==="fast"&&!sameCanonical&&!body.results.length&&!signal?.aborted){
      try{const rescue=await read(canonical);if(rescue.results.length||rescue.live.length)body=rescue;}catch{}
    }
    const overview: SportLiveOverview = {
      ...emptyOverview(sport),
      ...(body || {}),
      transportError: null,
      sport,
      automaticData: !!body?.automaticData,
      configured: !!body?.configured,
      live: Array.isArray(body?.live) ? body.live : [],
      fixtures: Array.isArray(body?.fixtures) ? body.fixtures : [],
      results: Array.isArray(body?.results) ? body.results : [],
      events: Array.isArray(body?.events) ? body.events : [],
      news: Array.isArray(body?.news) ? body.news : [],
      intelligence: body?.intelligence && typeof body.intelligence === "object" ? body.intelligence : null,
      warnings: Array.isArray(body?.warnings) ? body.warnings : [],
    };
    // Public, credential-free sources can also serve the browser if Cloudflare is empty.
    if (phase === "fast" && (!(overview.results||[]).some(row=>!row.verifiedArchiveOn&&hasCompleteResult(row)) || (["darts","pingpong"].includes(sport)&&Number(body.engineRevision||0)<288)) && !overview.scoreDiagnostics?.some(d=>d.id==="OpenDota"&&/429/.test(d.detail))) {
      const fallback = await publicFallback(sport,signal);
      if (fallback.results.length) {overview.results=mergePublishedScores(sport,overview.results,fallback.results); overview.configured=true;overview.automaticData=true;overview.scoreDiagnostics=[...(overview.scoreDiagnostics||[]),...fallback.diagnostics];}
    }
    return writeCache(sport, lang, overview, phase);
  } catch (error) {
    const cached = getCachedSportLiveOverview(sport, lang);
    if (signal?.aborted) throw error;
    if (phase === "fast") {
      const fallback = await publicFallback(sport,signal);
      if (signal?.aborted) throw error;
      if (fallback.results.length) return writeCache(sport,lang,{...emptyOverview(sport),configured:true,automaticData:true,provider:"public_direct",dataAsOf:new Date().toISOString(),results:fallback.results,scoreDiagnostics:fallback.diagnostics,transportError:"Serveur MSS indisponible · résultats publics de secours",warnings:[]},phase);
    }
    if (cached) {
      return {
        ...cached,
        live: [], liveAvailable:false,
        transportError: error instanceof Error?error.message:"Réseau indisponible",
        warnings: uniqWarnings([`Connexion LIVE SPORTS impossible : ${error instanceof Error?error.message:"réseau indisponible"}. Dernières données en cache.`], cached.warnings),
      };
    }
    throw error;
  }
}

// Only sources explicitly supported by the public adapter. No secret in the client.
async function publicFallback(sport:string,signal?:AbortSignal){
  if(!["foot","esports","darts","pingpong"].includes(sport)||signal?.aborted)return {results:[],diagnostics:[]};
  try {const get:import("./publicScoreProviders").ScoreFetch=async (url,init)=>{
    const controller=new AbortController();const abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});
    const timer=setTimeout(abort,8000);try {if(signal?.aborted)abort();return await fetch(url,{...init,signal:controller.signal,headers:{Accept:"application/json"}});}finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);}
  };return ["darts","pingpong"].includes(sport)?await collectTournamentScores(sport,{},get):await collectPublicScores(sport,{},get);}catch{return {results:[],diagnostics:[]};}
}

async function timedClientFetch(url:string,init:RequestInit,ms:number){
  const controller=new AbortController();const abort=()=>controller.abort();const signal=init.signal;
  signal?.addEventListener("abort",abort,{once:true});const timer=setTimeout(abort,ms);
  try {if(signal?.aborted)abort();return await fetch(url,{...init,signal:controller.signal});}
  finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);}
}

/** Independent revision check; never uses the overview cache. */
export async function fetchSportLiveRevision(sport:SportId,signal?:AbortSignal):Promise<number|null>{
 const path=`/api/sports-live/${sport}/health?v=288&check=${Date.now()}`;
 for(const url of new Set([liveEndpoint(path),"https://multisports-scoring.pages.dev"+path])){
  try{const response=await timedClientFetch(url,{signal,cache:"no-store",headers:{Accept:"application/json"}},5000);if(!response.ok)continue;const data=await response.json();if(data.service==="mss-sports-live"&&data.sport===sport&&Number.isInteger(data.revision))return data.revision;}catch{if(signal?.aborted)return null;}
 }return null;
}
