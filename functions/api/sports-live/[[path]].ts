import {mergePublishedScores,verifiedPublishedScores} from "../../../src/sportsLive/publishedScoresV288";
import {collectPublishedScores} from "../../../src/sportsLive/publishedCollectorsV288";
import { belongsToSport, scopeSportPayload } from "../../../src/sportsLive/sportIsolation";
import { sourceMatches } from "../../../src/sportsLive/sourceResultsKey";
import { collectTournamentScores, tournamentAppConfigured, type TournamentScoreEnv } from "../../../src/sportsLive/tournamentScoreProviders";
import { collectPublicScores, collectOpenFootballHistory, type ScoreDiagnostic } from "../../../src/sportsLive/publicScoreProviders";
import { fixtureIdentityKey, withoutFinishedFixtures } from "../../../src/sportsLive/fixtureIdentity";
import { footballSearchPlan, footballFinalRows, footballProviderCountry } from "../../../src/sportsLive/footballHistorySearch";
import { readManagedOverview, searchManagedResults, projectManagedFeedRows } from "../../../src/sportsLive/managedOverview";
import { cleanNews, cleanEvent, freshLive, isEditorialRecord, hasCompleteResult } from "../../../src/sportsLive/liveDataQuality";
import { safeLiveLogoUrl, shareCompetitionLogos } from "../../../src/sportsLive/liveLogoBank";
import { logoAssetKey, logoContentType, fetchLogoAsset } from "../../../src/sportsLive/liveLogoCache";
import { normalizeDartsOrganizations, directoryHttps, type DartsOrganizationRef } from "../../../src/sportsLive/dartsOrganizationMetadata";
import type { DartsMatchStats, LiveBroadcast } from "../../../src/dartsLive/types";
import { footballCompetitionCode, projectFootballStandings } from "../../../src/sportsLive/officialStandings";
import { managedCompetitionKey, managedFeedMatches, parseManagedCompetitionFeed } from "../../../src/sportsLive/officialCompetitionFeed";
import type { ManagedCompetitionResponse } from "../../../src/sportsLive/officialCompetitionFeed";
import { normalizeVerifiedMatch, projectFootballCompetitionMatches } from "../../../src/sportsLive/officialCompetitionMatches";
import { dartsCompetitionIdentity, projectDartsCompetitionMatches, tableTennisEventIdentity, projectTableTennisCompetitionMatches, providerNoData } from "../../../src/sportsLive/specialistCompetitionMatches";
import { officialPlayerId, distinctOfficialPlayers, appendDartsArchiveBatch, appendDartsArchiveMonth, loadDartsSyncJob, monthQueryRange, previousArchiveMonth, saveDartsSyncJob, searchDartsV2Archive, readDartsCoverage, saveDartsCoverageRun, type CoverageRun } from "../../../src/sportsLive/dartsArchiveV254";
type Env = TournamentScoreEnv & {
  USER_DATA_BUCKET?: R2Bucket;
  DARTS_API_KEY?: string;
  LIVE_DARTS_BACKFILL_FROM_YEAR?: string;
  DARTCONNECT_API_KEY?: string;
  /** Licensed partner export only; not a public DartConnect endpoint. */
  DARTCONNECT_PARTNER_FEED_URL?: string;
  DARTCONNECT_PARTNER_FEED_TOKEN?: string;
  DARTCONNECT_PARTNER_HISTORY_URL?: string;
  /** Only an explicit, licensed DartUP partner JSON endpoint; never the public HTML site. */
  DARTUP_PARTNER_FEED_URL?: string;
  DARTUP_PARTNER_FEED_TOKEN?: string;
  DARTUP_PARTNER_HISTORY_URL?: string;
  TABLE_TENNIS_API_KEY?: string;
  SPORTSDB_API_KEY?: string;
  OPENDOTA_API_KEY?: string;
  /** Authorized score relay using the existing official competition JSON schema. */
  LIVE_MULTISPORT_FEED_URL?: string;
  LIVE_MULTISPORT_FEED_TOKEN?: string;
  LIVE_MULTISPORT_FEED_SPORTS?: string;
  /** Secret JSON list of authorized independent partner endpoints (V284). */
  LIVE_MULTISPORT_FEEDS_JSON?: string;
  OPENAI_API_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  LIVE_OFFICIAL_BUCKET?: R2Bucket;
  LIVE_OFFICIAL_INGEST_TOKEN?: string;
  LIVE_INTELLIGENCE_MODEL?: string;
};

type CompetitionMeta = {
  organizations?: DartsOrganizationRef[];
  continent?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  family?: "national_teams" | "continental" | "domestic_league" | "domestic_cup" | "regional" | "amateur" | "youth" | "women" | "world" | "other" | null;
  level?: "elite" | "pro" | "semi_pro" | "amateur" | "grassroots" | "mixed" | null;
  tier?: string | null;
  gender?: "men" | "women" | "mixed" | null;
  age?: string | null;
  regionLabel?: string | null;
  logoUrl?: string | null;
  logoPageUrl?: string | null;
};
type NormalPlayer = { organizations?: DartsOrganizationRef[]; matchStats?: DartsMatchStats; id?: string | null; name: string; score?: number | null; countryCode?: string | null; photoUrl?: string | null; logoUrl?: string | null };
type NormalMatch = {
  broadcast?: LiveBroadcast;
  id: string;
  liveAsOf?: string | null;
  competition?: string | null;
  round?: string | null;
  competitionMeta?: CompetitionMeta | null;
  startsAt?: string | null;
  date?: string | null;
  players: NormalPlayer[];
  raw?: unknown;
  sourceName?: string | null;
  sourceUrl?: string | null;
};
type NormalResult = {
  id: string;
  verifiedArchiveOn?: string;
  playedOn?: string | null;
  competition?: string | null;
  round?: string | null;
  competitionMeta?: CompetitionMeta | null;
  winner: NormalPlayer;
  loser: NormalPlayer;
  raw?: unknown;
  sourceName?: string | null;
  sourceUrl?: string | null;
};

const DARTS_BASE = "https://api.dartsapi.com/v1";
const TT_BASE = "https://api.tabletennisapi.com/v1";
const METHODS = "GET, OPTIONS, POST";
const COMPETITION_LOGO_AI_CACHE = new Map<string, { logoUrl: string; logoPageUrl?: string | null }>();

function json(payload: unknown, status = 200, cacheSeconds = 60) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cacheSeconds<=0 ? "no-store, max-age=0" : `public, max-age=${Math.min(cacheSeconds, 60)}, s-maxage=${cacheSeconds}, stale-while-revalidate=${Math.max(cacheSeconds, 120)}`,
      "access-control-allow-origin": "*",
      "access-control-allow-methods": METHODS,
      "access-control-allow-headers": "content-type,authorization",
    },
  });
}

function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

function num(v: unknown): number | null {
  if (typeof v !== "number" && (typeof v !== "string" || !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function arr(v: unknown): any[] {
  return Array.isArray(v) ? v : [];
}

function normalizeText(value: unknown): string {
  return str(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function competitionSlug(value: unknown): string {
  return normalizeText(value).replace(/\s+/g, " ").trim();
}

function isDirectImageUrl(value: unknown): value is string {
  const url = str(value).trim();
  if (!/^https?:\/\//i.test(url)) return false;
  return /\.(?:svg|png|webp|jpg|jpeg)(?:[?#].*)?$/i.test(url) || /(?:logo|badge|emblem|crest|brand)/i.test(url);
}

function logoHint(logoUrl: string | null | undefined, logoPageUrl?: string | null) {
  return logoUrl ? { logoUrl, logoPageUrl: logoPageUrl || null } : null;
}

const KNOWN_COMPETITION_LOGOS: Array<{ sports?: string[]; pattern: RegExp; logoUrl: string; logoPageUrl?: string | null }> = [
  { sports: ["darts"], pattern: /pdc qualifying school|q school/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2022-12/PDC_QSchool_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/q-school" },
  { sports: ["darts"], pattern: /players championship/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/Players_Championship_Logo.png", logoPageUrl: "https://www.pdc.tv/tournaments/players-championship" },
  { sports: ["darts"], pattern: /european darts championship/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/European_Championship_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/european-championship" },
  { sports: ["darts"], pattern: /dutch darts championship/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/European_Tour_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/dutch-darts-championship" },
  { sports: ["darts"], pattern: /australian darts masters/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Series_of_Darts_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/world-series-darts" },
  { sports: ["darts"], pattern: /new zealand darts masters/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Series_of_Darts_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/world-series-darts" },
  { sports: ["darts"], pattern: /world series of darts/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Series_of_Darts_Logo.png", logoPageUrl: "https://www.pdc.tv/tournaments/world-series-darts" },
  { sports: ["darts"], pattern: /world grand prix/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Grand_Prix_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/world-grand-prix" },
  { sports: ["darts"], pattern: /world matchplay/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Matchplay_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/betfred-world-matchplay" },
  { sports: ["darts"], pattern: /uk open/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/UK_Open_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/uk-open" },
  { sports: ["darts"], pattern: /world championship|pdc world championship/, logoUrl: "https://www.pdc.tv/sites/default/files/styles/square_medium/public/2024-01/World_Championship_Logo.png", logoPageUrl: "https://www.pdc.tv/tournament/world-darts-championship" },
  { sports: ["darts"], pattern: /wdf world masters|world masters/, logoUrl: "https://dartswdf.com/wp-content/uploads/2023/10/WDF-logo.png", logoPageUrl: "https://dartswdf.com/" },
  { sports: ["darts"], pattern: /wdf|world darts federation/, logoUrl: "https://dartswdf.com/wp-content/uploads/2023/10/WDF-logo.png", logoPageUrl: "https://dartswdf.com/" },
  { sports: ["darts"], pattern: /modus/, logoUrl: "https://dartsatlas.com/assets/images/pages/modus-logo.png", logoPageUrl: "https://www.modussuperseries.com/" },
  { sports: ["darts"], pattern: /cdc|championship darts corporation/, logoUrl: "https://champdarts.com/wp-content/uploads/2021/09/cdc-logo.png", logoPageUrl: "https://champdarts.com/" },
  { sports: ["darts"], pattern: /darts new zealand|dnz/, logoUrl: "https://www.dartsnz.com/wp-content/uploads/2021/08/DartsNZ-Logo.png", logoPageUrl: "https://www.dartsnz.com/" },
  { sports: ["foot"], pattern: /premier league/, logoUrl: "https://brandlogos.net/wp-content/uploads/2022/10/premier-league-logo_brandlogos.net_xvxcc.png", logoPageUrl: "https://www.premierleague.com/" },
  { sports: ["foot"], pattern: /ligue 1/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/c/c7/Ligue1.png", logoPageUrl: "https://ligue1.com/" },
  { sports: ["foot"], pattern: /ligue 2/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/1/19/Ligue_2_BKT.png", logoPageUrl: "https://ligue2.fr/" },
  { sports: ["foot"], pattern: /champions league/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/b/bf/UEFA_Champions_League_logo_2.svg", logoPageUrl: "https://www.uefa.com/uefachampionsleague/" },
  { sports: ["foot"], pattern: /europa league/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/9/92/UEFA_Europa_League_logo_%282024%29.svg", logoPageUrl: "https://www.uefa.com/uefaeuropaleague/" },
  { sports: ["foot"], pattern: /conference league/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/0/0a/UEFA_Europa_Conference_League_logo.svg", logoPageUrl: "https://www.uefa.com/uefaconferenceleague/" },
  { sports: ["foot"], pattern: /bundesliga/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/d/df/Bundesliga_logo_%282017%29.svg", logoPageUrl: "https://www.bundesliga.com/" },
  { sports: ["foot"], pattern: /laliga/, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/1/13/LaLiga.svg", logoPageUrl: "https://www.laliga.com/" },
  { sports: ["foot"], pattern: /serie a/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/e/e1/Serie_A_logo_%282019%29.svg", logoPageUrl: "https://www.legaseriea.it/" },
  { sports: ["basket"], pattern: /nba/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/0/03/National_Basketball_Association_logo.svg", logoPageUrl: "https://www.nba.com/" },
  { sports: ["basket"], pattern: /euroleague/, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/7/75/EuroLeague_basketball_logo.svg", logoPageUrl: "https://www.euroleaguebasketball.net/euroleague/" },
  { sports: ["rugby"], pattern: /top 14/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/4/48/Top14logo.png", logoPageUrl: "https://top14.lnr.fr/" },
  { sports: ["tennis"], pattern: /wimbledon/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/b/bd/The_Championships_Wimbledon_logo.svg", logoPageUrl: "https://www.wimbledon.com/" },
  { sports: ["tennis"], pattern: /roland garros|french open/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/7/74/Roland_Garros_logo.svg", logoPageUrl: "https://www.rolandgarros.com/" },
  { sports: ["tennis"], pattern: /us open/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/6/67/US_Open_%28tennis%29_logo.svg", logoPageUrl: "https://www.usopen.org/" },
  { sports: ["tennis"], pattern: /australian open/, logoUrl: "https://upload.wikimedia.org/wikipedia/en/8/8f/Australian_Open_logo.svg", logoPageUrl: "https://ausopen.com/" },
  { sports: ["esports"], pattern: /counter strike|cs2|major/, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/2/24/Counter-Strike_2_logo.svg", logoPageUrl: "https://www.hltv.org/" },
  { sports: ["esports"], pattern: /valorant/, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/f/fc/Valorant_logo_-_pink_color_version.svg", logoPageUrl: "https://www.vlr.gg/" },
];

function knownCompetitionLogoFor(sport: string, competition?: string | null, sourceName?: string | null, sourceUrl?: string | null) {
  if (sport === "darts") return null; // legacy name-only mappings can confuse PDC/WDF/local competitions
  const raw = `${competition || ""}`;
  const slug = competitionSlug(raw);
  for (const rule of KNOWN_COMPETITION_LOGOS) {
    if (rule.sports?.length && !rule.sports.includes(String(sport || "").toLowerCase())) continue;
    if (rule.pattern.test(slug)) return logoHint(rule.logoUrl, rule.logoPageUrl || null);
  }
  return null;
}

function mergeCompetitionLogoMeta(meta: CompetitionMeta, sport: string, competition?: string | null, sourceName?: string | null, sourceUrl?: string | null): CompetitionMeta {
  if (meta.logoUrl) return meta;
  const known = knownCompetitionLogoFor(sport, competition, sourceName, sourceUrl);
  if (!known) return meta;
  return { ...meta, logoUrl: known.logoUrl, logoPageUrl: known.logoPageUrl || null };
}

function absoluteAssetUrl(value: string, pageUrl: string): string | null {
  try { return new URL(value, pageUrl).toString(); } catch { return null; }
}

function imageCandidateScore(src: string, alt: string, cls: string, competition: string) {
  const hay = normalizeText(`${src} ${alt} ${cls}`);
  const terms = competitionSlug(competition).split(/\s+/).filter((x) => x.length >= 4 && !["darts","championship","tournament","open","masters","series","stage","final"].includes(x));
  let score = 0;
  if (/logo|badge|emblem|crest|brand/.test(hay)) score += 18;
  if (/header|hero|banner|poster/.test(hay)) score += 2;
  for (const term of terms) if (hay.includes(term)) score += 4;
  if (/favicon|avatar|player|sponsor|advert|social/.test(hay)) score -= 12;
  return score;
}

async function discoverCompetitionLogoFromPage(pageUrl: string, competition: string): Promise<string | null> {
  if (!/^https?:\/\//i.test(pageUrl)) return null;
  try {
    const response = await timedFetch(pageUrl, { headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0" } }, 4500);
    if (!response.ok) return null;
    const html = await response.text();
    const candidates: Array<{ url: string; score: number }> = [];
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      const tag = match[0];
      const src = (tag.match(/(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i)?.[1] || "").trim();
      if (!src) continue;
      const alt = tag.match(/alt=["']([^"']*)["']/i)?.[1] || "";
      const cls = `${tag.match(/class=["']([^"']*)["']/i)?.[1] || ""} ${tag.match(/title=["']([^"']*)["']/i)?.[1] || ""}`;
      const url = absoluteAssetUrl(src, pageUrl);
      if (!url || !/^https?:\/\//i.test(url)) continue;
      candidates.push({ url, score: imageCandidateScore(url, alt, cls, competition) });
    }
    const og = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i)?.[1];
    if (og) {
      const url = absoluteAssetUrl(og, pageUrl);
      if (url) candidates.push({ url, score: 8 });
    }
    candidates.sort((a,b) => b.score-a.score);
    return candidates.find((item) => item.score >= 6)?.url || candidates[0]?.url || null;
  } catch { return null; }
}

function safeExternalImageUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return null;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return null;
    return u.toString();
  } catch { return null; }
}

async function openAiCompetitionLogos(env: Env, sport: string, competitions: string[]): Promise<Record<string, { logoUrl: string; logoPageUrl?: string | null }>> {
  const key = str(env?.OPENAI_API_KEY).trim();
  const unique = Array.from(new Set(competitions.map((value) => String(value || "").trim()).filter(Boolean)));
  const unresolved = unique.filter((name) => !COMPETITION_LOGO_AI_CACHE.has(`${sport}::${competitionSlug(name)}`));
  if (!key || !unresolved.length) {
    return Object.fromEntries(unique.map((name) => {
      const hit = COMPETITION_LOGO_AI_CACHE.get(`${sport}::${competitionSlug(name)}`);
      return hit ? [name, hit] : [];
    }).filter((entry) => entry.length) as any);
  }
  const batch = unresolved.slice(0, 32);
  const model = str(env?.LIVE_INTELLIGENCE_MODEL).trim() || "gpt-6-luna";
  const prompt = `For the sport "${sport}", identify the official page for each named competition and, only when clearly verified, its direct competition-logo image URL. Do not substitute a generic federation logo, player photo, article hero image, tournament venue photo or sponsor logo. Prefer official tournament pages; stable Wikimedia-hosted competition logos are acceptable only when official pages do not expose a usable logo. Return ONLY valid JSON: {"items":[{"competition":"exact input","pageUrl":"https://official competition page or null","logoUrl":"https://direct verified competition logo or null"}]}. Never invent URLs. Competitions: ${batch.map((name, index) => `${index + 1}. ${name}`).join(" | ")}`;
  const response = await timedFetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      reasoning: { effort: "low" },
      tools: [{ type: "web_search", search_context_size: "low" }],
      tool_choice: "auto",
      input: prompt,
    }),
  }, 9000);
  if (!response.ok) throw new Error(`OpenAI competition logos HTTP ${response.status}`);
  const body = await response.json().catch(() => null) as any;
  const parsed = parseAiJson(extractOpenAIText(body));
  const out: Record<string, { logoUrl: string; logoPageUrl?: string | null }> = {};
  for (const item of arr(parsed?.items)) {
    const competition = str(item?.competition).trim();
    const pageUrl = safeExternalImageUrl(str(item?.pageUrl).trim()) || ( /^https?:\/\//i.test(str(item?.pageUrl).trim()) ? str(item?.pageUrl).trim() : null );
    let logoUrl = safeExternalImageUrl(str(item?.logoUrl).trim());
    if (!competition) continue;
    if (!logoUrl && pageUrl) logoUrl = await discoverCompetitionLogoFromPage(pageUrl, competition);
    if (!logoUrl) continue;
    const keyName = `${sport}::${competitionSlug(competition)}`;
    const value = { logoUrl, logoPageUrl: pageUrl || null };
    COMPETITION_LOGO_AI_CACHE.set(keyName, value);
    out[competition] = value;
  }
  for (const name of unique) {
    const hit = COMPETITION_LOGO_AI_CACHE.get(`${sport}::${competitionSlug(name)}`);
    if (hit) out[name] = hit;
  }
  return out;
}

async function enrichCompetitionLogosInPayload(env: Env, sport: string, payload: any, deep = false) {
  if (sport === "darts") {
    const keys = (["results","fixtures","live","events"] as const).filter(key=>Array.isArray(payload?.[key]));
    if (!keys.length) return payload;
    const groups = keys.map(key=>arr(payload?.[key]));
    const shared = shareCompetitionLogos(groups.flat());
    let offset=0; const out={...payload};
    for(let i=0;i<keys.length;i++){out[keys[i]]=shared.slice(offset,offset+groups[i].length);offset+=groups[i].length;}
    return out;
  }
  const rows = [
    ...arr(payload?.results),
    ...arr(payload?.fixtures),
    ...arr(payload?.live),
  ];
  const uniqueCompetitions = Array.from(new Set(rows.map((row: any) => str(row?.competition).trim()).filter(Boolean)));
  if (!uniqueCompetitions.length) return payload;

  const resolvedMap: Record<string, { logoUrl: string; logoPageUrl?: string | null }> = {};
  if (deep) {
    const pageCandidates = uniqueCompetitions.slice(0, 40).map((competition) => {
      const row = rows.find((item: any) => competitionSlug(item?.competition) === competitionSlug(competition));
      const existing = row?.competitionMeta || competitionMetaFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
      const known = knownCompetitionLogoFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
      const pageUrl = str(existing?.logoPageUrl || known?.logoPageUrl || row?.sourceUrl).trim();
      return { competition, pageUrl };
    }).filter((item) => /^https?:\/\//i.test(item.pageUrl));
    const settled = await Promise.allSettled(pageCandidates.map(async ({ competition, pageUrl }) => {
      const logoUrl = await discoverCompetitionLogoFromPage(pageUrl, competition);
      return logoUrl ? { competition, logoUrl, logoPageUrl: pageUrl } : null;
    }));
    for (const item of settled) {
      if (item.status !== "fulfilled" || !item.value) continue;
      resolvedMap[item.value.competition] = { logoUrl: item.value.logoUrl, logoPageUrl: item.value.logoPageUrl };
      COMPETITION_LOGO_AI_CACHE.set(`${sport}::${competitionSlug(item.value.competition)}`, resolvedMap[item.value.competition]);
    }
  }

  const missing = uniqueCompetitions.filter((competition) => {
    if (resolvedMap[competition]) return false;
    const row = rows.find((item: any) => competitionSlug(item?.competition) === competitionSlug(competition));
    const existing = row?.competitionMeta || competitionMetaFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
    const known = knownCompetitionLogoFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
    return !str(existing?.logoUrl || known?.logoUrl).trim();
  });

  let aiMap: Record<string, { logoUrl: string; logoPageUrl?: string | null }> = {};
  if (deep && missing.length && str(env?.OPENAI_API_KEY).trim()) {
    try { aiMap = await openAiCompetitionLogos(env, sport, missing); } catch {}
  }

  const applyRows = (items: any[]) => items.map((row) => {
    const competition = str(row?.competition).trim();
    if (!competition) return row;
    const existing = row?.competitionMeta || competitionMetaFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
    const known = knownCompetitionLogoFor(sport, row?.competition, row?.sourceName, row?.sourceUrl);
    const direct = resolvedMap[competition] || resolvedMap[uniqueCompetitions.find((name) => competitionSlug(name) === competitionSlug(competition)) || ""] || null;
    const ai = aiMap[competition] || aiMap[uniqueCompetitions.find((name) => competitionSlug(name) === competitionSlug(competition)) || ""] || null;
    const cached = COMPETITION_LOGO_AI_CACHE.get(`${sport}::${competitionSlug(competition)}`) || null;
    const logo = direct || cached || ai || (existing?.logoUrl ? { logoUrl: existing.logoUrl, logoPageUrl: existing.logoPageUrl || null } : null) || known || null;
    if (!logo?.logoUrl) return { ...row, competitionMeta: existing };
    return { ...row, competitionMeta: { ...existing, logoUrl: logo.logoUrl, logoPageUrl: logo.logoPageUrl || existing?.logoPageUrl || null } };
  });

  return {
    ...payload,
    results: applyRows(arr(payload?.results)),
    fixtures: applyRows(arr(payload?.fixtures)),
    live: applyRows(arr(payload?.live)),
  };
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

const EN_MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4,
  jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const FR_MONTHS: Record<string, number> = {
  janv: 0, janvier: 0, fevr: 1, fevrier: 1, févr: 1, février: 1, mars: 2, avr: 3, avril: 3, mai: 4,
  juin: 5, juil: 6, juillet: 6, aout: 7, août: 7, sept: 8, septembre: 8, oct: 9, octobre: 9,
  nov: 10, novembre: 10, dec: 11, déc: 11, decembre: 11, décembre: 11,
};

function dayUtc(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day, 12, 0, 0));
}

function inferYear(month: number, explicitYear?: number | null) {
  if (explicitYear && explicitYear >= 2000) return explicitYear;
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();
  // Calendars that omit the year generally mean the nearest season occurrence.
  if (month + 5 < currentMonth) return currentYear + 1;
  return currentYear;
}

function classifyDates(start: Date | null, end: Date | null): "live" | "upcoming" | "info" {
  if (!start) return "info";
  const today = dayUtc(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()).getTime();
  const from = dayUtc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()).getTime();
  const untilDate = end || start;
  const until = dayUtc(untilDate.getUTCFullYear(), untilDate.getUTCMonth(), untilDate.getUTCDate()).getTime();
  if (today >= from && today <= until) return "live";
  if (today < from) return "upcoming";
  return "info";
}

function parseEnglishDateRange(label: string): { start: Date | null; end: Date | null } {
  const raw = String(label || "").replace(/[–—]/g, "-").trim();
  // 20-22 February 2026 / 14 - 18 Oct '26 / 14 Oct 2026
  let m = raw.match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s+([A-Za-z]+)(?:\s+(?:'?(\d{2})|(20\d{2})))?$/i);
  if (!m) return { start: null, end: null };
  const month = EN_MONTHS[m[3].toLowerCase().replace(/\.$/, "")];
  if (month === undefined) return { start: null, end: null };
  const explicit = m[5] ? Number(m[5]) : m[4] ? 2000 + Number(m[4]) : null;
  const year = inferYear(month, explicit);
  const d1 = Number(m[1]);
  const d2 = Number(m[2] || m[1]);
  return { start: dayUtc(year, month, d1), end: dayUtc(year, month, d2) };
}

function parseFrenchDate(label: string): { start: Date | null; end: Date | null } {
  const raw = String(label || "").toLowerCase().replace(/\./g, "").replace(/[–—]/g, "-").trim();
  const m = raw.match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s+([a-zàâäéèêëîïôöùûüç]+)\s+(20\d{2})$/i);
  if (!m) return { start: null, end: null };
  const key = m[3].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const month = FR_MONTHS[m[3]] ?? FR_MONTHS[key];
  if (month === undefined) return { start: null, end: null };
  const year = Number(m[4]);
  return { start: dayUtc(year, month, Number(m[1])), end: dayUtc(year, month, Number(m[2] || m[1])) };
}

async function timedFetch(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(500, timeoutMs));
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function apiFetch(base: string, key: string, path: string) {
  const response = await timedFetch(`${base}${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${key}`,
    },
  }, 5000);
  const body = await response.json().catch(() => ({ error: "invalid_json", message: `HTTP ${response.status}` })) as any;
  return { ok: response.ok, status: response.status, body };
}

function dartPlayer(v: any): NormalPlayer {
  const countryRaw = str(v?.country_code || v?.countryCode || v?.country?.code || v?.nationality_code || v?.nation_code).trim().toUpperCase();
  const photoUrl = str(v?.photo_url || v?.photoUrl || v?.image_url || v?.image || v?.avatar_url || v?.headshot).trim();
  return {
    id: officialPlayerId(v?.player_id ?? v?.id),
    name: str(v?.name || v?.player_name) || "—",
    score: num(v?.score ?? v?.legs ?? v?.sets),
    countryCode: /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : null,
    photoUrl: /^https?:\/\//i.test(photoUrl) ? photoUrl : null,
  };
}

function dartPlayers(v: any): NormalPlayer[] {
  const direct = arr(v?.players).map(dartPlayer).filter((p) => p.name !== "—");
  if (direct.length) return direct.slice(0, 2);
  const candidates = [v?.home, v?.away, v?.home_player, v?.away_player, v?.player1, v?.player2, v?.player_1, v?.player_2].filter(Boolean);
  if (candidates.length) return candidates.map(dartPlayer).filter((p) => p.name !== "—").slice(0, 2);
  return [
    dartPlayer({ id: v?.home_player_id, name: v?.home_player_name, score: v?.home_score }),
    dartPlayer({ id: v?.away_player_id, name: v?.away_player_name, score: v?.away_score }),
  ].filter((p) => p.name !== "—").slice(0, 2);
}

function normalizeDartMatch(v: any, i: number): NormalMatch {
  return {
    id: str(v?.match_id || v?.fixture_id || v?.id) || `darts-${i}`,
    competition: str(v?.event?.name || v?.competition?.name || v?.competition || v?.event_name) || null,
    round: str(v?.round?.name || v?.round) || null,
    startsAt: str(v?.starts_at || v?.start_time || v?.scheduled_at) || null,
    date: str(v?.date) || null,
    players: dartPlayers(v),
    raw: v,
    sourceName: "DartsAPI",
    sourceUrl: "https://dartsapi.com/",
  };
}

function normalizeDartResult(v: any, i: number): NormalResult {
  const players = dartPlayers(v);
  const resolveSide = (value:any, fallback:NormalPlayer|undefined):NormalPlayer => {
    if (!value) return fallback || {name:"—",score:null};
    const side = dartPlayer(value);
    const sameName = players.filter(p=>side.name !== "—" && p.name.toLowerCase() === side.name.toLowerCase());
    const matched = side.id ? players.find(p=>p.id===side.id) : sameName.length===1 ? sameName[0] : undefined;
    return {...matched,...side,id:side.id,score:side.score ?? matched?.score ?? null};
  };
  return {
    id: str(v?.match_id || v?.id) || `darts-result-${i}`,
    playedOn: str(v?.played_on || v?.date || v?.finished_at) || null,
    competition: str(v?.event?.name || v?.competition?.name || v?.competition || v?.event_name) || null,
    round: str(v?.round?.name || v?.round) || null,
    winner: resolveSide(v?.winner,players[0]),
    loser: resolveSide(v?.loser,players[1]),
    raw: v,
    sourceName: "DartsAPI",
    sourceUrl: "https://dartsapi.com/",
  };
}

function ttSideName(side: any): string {
  if (!side) return "—";
  const direct = str(side?.name || side?.display_name || side?.team_name).trim();
  if (direct) return direct;
  const players = arr(side?.players).map((p) => str(p?.name || p?.full_name || p?.display_name).trim()).filter(Boolean);
  if (players.length) return players.join(" / ");
  const person = str(side?.player?.name || side?.player?.full_name).trim();
  return person || "—";
}

function ttSideId(side: any): string | null {
  return str(side?.id || side?.player_id || side?.player?.id || (arr(side?.players).length===1 ? side.players[0]?.id : null)) || null;
}

function ttScorePair(v: any): [number | null, number | null] {
  const score = v?.score;
  if (Array.isArray(score)) return [num(score[0]), num(score[1])];
  if (score && typeof score === "object") {
    const a = num(score?.home ?? score?.a ?? score?.side1 ?? score?.left ?? score?.[0]);
    const b = num(score?.away ?? score?.b ?? score?.side2 ?? score?.right ?? score?.[1]);
    if (a !== null || b !== null) return [a, b];
  }
  return [num(v?.score1 ?? v?.home_score ?? v?.side1_score), num(v?.score2 ?? v?.away_score ?? v?.side2_score)];
}

function ttPlayers(v: any): NormalPlayer[] {
  const rawSides = arr(v?.sides);
  const aSide=rawSides.find(side=>side?.side==="a"), bSide=rawSides.find(side=>side?.side==="b");
  const sides = aSide&&bSide?[aSide,bSide]:rawSides;
  const [aScore, bScore] = ttScorePair(v);
  if (sides.length >= 2) {
    return [
      { id: ttSideId(sides[0]), name: ttSideName(sides[0]), score: aScore },
      { id: ttSideId(sides[1]), name: ttSideName(sides[1]), score: bScore },
    ];
  }
  return [
    { id: null, name: str(v?.player1?.name || v?.home?.name || v?.side1_name) || "—", score: aScore },
    { id: null, name: str(v?.player2?.name || v?.away?.name || v?.side2_name) || "—", score: bScore },
  ];
}

function ttCompetition(v: any): string | null {
  return str(v?.event?.name || v?.event_name || v?.competition?.name || v?.competition || v?.event) || null;
}

function ttRound(v: any): string | null {
  return str(v?.round_name || v?.round?.name || v?.round || v?.discipline) || null;
}

function normalizeTtMatch(v: any, i: number): NormalMatch {
  const date = str(v?.date) || null;
  const start = str(v?.start_time || v?.starts_at || v?.scheduled_at) || null;
  return {
    id: str(v?.id || v?.match_id) || `tt-${i}`,
    competition: ttCompetition(v),
    round: ttRound(v),
    startsAt: start,
    date,
    players: ttPlayers(v),
    raw: v,
  };
}

function normalizeTtResult(v: any, i: number): NormalResult {
  const players = ttPlayers(v);
  const winnerToken = str(v?.winner?.id || v?.winner_id || v?.winner || "").toLowerCase();
  let winner = players[0] || { name: "—", score: null };
  let loser = players[1] || { name: "—", score: null };
  if (winnerToken) {
    const secondMatches = winnerToken === "b" || [loser.id, loser.name].some((x) => str(x).toLowerCase() === winnerToken);
    if (secondMatches) [winner, loser] = [loser, winner];
  } else if ((winner.score ?? -1) < (loser.score ?? -1)) {
    [winner, loser] = [loser, winner];
  }
  return {
    id: str(v?.id || v?.match_id) || `tt-result-${i}`,
    playedOn: str(v?.date || v?.finished_at) || null,
    competition: ttCompetition(v),
    round: ttRound(v),
    winner,
    loser,
    raw: v,
  };
}

function payloadRows(body: any, keys: string[] = []): any[] {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  for (const key of keys) { if (Array.isArray(body?.[key])) return body[key]; if (Array.isArray(body?.data?.[key])) return body.data[key]; }
  return [];
}

/** Read at most a bounded number of cursor pages: no claims of full world coverage. */
async function dartsApiMorePages(key: string, endpoint: "results" | "fixtures", first: any, count: number, filters = ""): Promise<any[]> {
  if (!first.ok) return [];
  const rows = [...payloadRows(first.body, [endpoint, "matches"])];
  let cursor = str(first.body?.meta?.next_cursor);
  const seen = new Set<string>();
  for (let page = 1; page < count && cursor && !seen.has(cursor); page++) {
    seen.add(cursor);
    const response = await apiFetch(DARTS_BASE, key, `/${endpoint}?${filters ? `${filters}&` : ""}limit=200&cursor=${encodeURIComponent(cursor)}`);
    if (!response.ok) break;
    rows.push(...payloadRows(response.body, [endpoint, "matches"]));
    cursor = str(response.body?.meta?.next_cursor);
  }
  return rows;
}

async function dartsOverview(key: string, depth: "fast" | "deep" = "fast") {
  const usage = await apiFetch(DARTS_BASE, key, "/usage");
  if (!usage.ok) return officialDartsFallbackOverview(`DartsAPI indisponible (HTTP ${usage.status}) : fallback PDC officiel activé.`);
  const plan = str(usage.body?.data?.plan?.key || usage.body?.meta?.plan || "free").toLowerCase();
  const hasLive = plan !== "free" && plan !== "archive";
  const now = new Date();
  const future = new Date(now.getTime() + 21 * 86400000);
  const [fixtures, results, yesterday] = await Promise.all([
    apiFetch(DARTS_BASE, key, `/fixtures?from=${isoDate(now)}&to=${isoDate(future)}&limit=200`),
    apiFetch(DARTS_BASE, key, "/results?limit=200"),
    // The provider documents this exceptional fresh endpoint even on a free key.
    plan === "free" ? apiFetch(DARTS_BASE, key, "/results/yesterday") : Promise.resolve(null),
  ]);
  const [fixtureRows, resultRows, live] = await Promise.all([
    depth === "deep" ? dartsApiMorePages(key, "fixtures", fixtures, 2, `from=${isoDate(now)}&to=${isoDate(future)}`) : Promise.resolve(fixtures.ok ? payloadRows(fixtures.body, ["fixtures", "matches"]) : []),
    depth === "deep" ? dartsApiMorePages(key, "results", results, 4) : Promise.resolve(results.ok ? payloadRows(results.body, ["results", "matches"]) : []),
    hasLive ? apiFetch(DARTS_BASE, key, "/live") : Promise.resolve({ ok: false, status: 402, body: { data: [] } }),
  ]);
  const warnings: string[] = [];
  if (!fixtures.ok) warnings.push(`Fixtures Darts indisponibles (${fixtures.status}).`);
  if (!results.ok) warnings.push(`Résultats Darts indisponibles (${results.status}).`);
  if (yesterday && !yesterday.ok) warnings.push(`Résultats Darts d'hier indisponibles (${yesterday.status}).`);
  if (!hasLive) warnings.push("Le plan DartsAPI actuel ne fournit pas de direct chiffré ; les résultats affichés dépendent des fenêtres et des accès du fournisseur.");
  const combined = [...(yesterday?.ok ? payloadRows(yesterday.body, ["results", "matches"]) : []), ...resultRows];
  const cleanResults = uniqNormalResults(combined.map(normalizeDartResult).filter(row => row.winner.name !== "—" && row.loser.name !== "—"));
  return {
    status: 200,
    ttl: hasLive ? 120 : 900,
    payload: {
      sport: "darts", configured: true, automaticData: true, provider: "dartsapi", plan,
      dataAsOf: str(live.body?.meta?.data_as_of || yesterday?.body?.meta?.data_as_of || fixtures.body?.meta?.data_as_of || results.body?.meta?.data_as_of) || null,
      liveAvailable: !!live.ok,
      liveReason: live.ok ? null : "Le direct Darts nécessite un plan DartsAPI compatible LIVE.",
      live: live.ok ? payloadRows(live.body, ["matches", "live"]).map(normalizeDartMatch) : [],
      fixtures: fixtureRows.map(normalizeDartMatch),
      results: cleanResults,
      warnings,
    },
  };
}

type DartsSupplement = {
  live: NormalMatch[]; fixtures: NormalMatch[]; results: NormalResult[]; events: NormalEvent[]; warnings: string[]; structures?: ManagedCompetitionResponse[];
};
const emptyDartsSupplement = (): DartsSupplement => ({ live: [], fixtures: [], results: [], events: [], warnings: [] });
const partnerText = (v: unknown, max = 140): string => str(v).trim().slice(0, max);
const isDartUpHost = (host: string) => host === "dartup.fr" || host.endsWith(".dartup.fr");
function safeDartUpLink(value: unknown): string {
  try { const url = new URL(str(value)); if (url.protocol === "https:" && isDartUpHost(url.hostname)) return url.toString().slice(0, 600); }
  catch {}
  return "https://www.dartup.fr/public";
}
function validDartsPartnerDate(value: unknown): string | null {
  const v = partnerText(value, 30);
  if (!/^\d{4}-\d{2}-\d{2}(?:T[\d:.+-]+Z?)?$/.test(v) || !Number.isFinite(Date.parse(v))) return null;
  return v;
}
function validPartnerScore(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value.trim()))) return null;
  const n = num(value);
  return n !== null && Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
}
/**
 * DartUP's CGU prohibit automated extraction. Only fetch a purpose-made,
 * authenticated partner export explicitly configured after obtaining consent.
 * This is an MSS JSON export contract (v1), NOT an undocumented DartUP API.
 */
async function authorizedDartUpFeed(env: Env, supplied?: any): Promise<DartsSupplement> {
  const out = emptyDartsSupplement();
  const feedUrl = str(env.DARTUP_PARTNER_FEED_URL).trim();
  const token = str(env.DARTUP_PARTNER_FEED_TOKEN).trim();
  if (supplied === undefined && (!feedUrl || !token)) return out;
  try {
    let body = supplied;
    if (supplied === undefined) {
    const url = new URL(feedUrl);
    if (url.protocol !== "https:" || url.username || url.password || !isDartUpHost(url.hostname)) {
      out.warnings.push("Flux partenaire DartUP refusé : URL HTTPS DartUP officielle requise.");
      return out;
    }
    const response = await timedFetch(url.toString(), { headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, redirect:"error" }, 5000);
    if (!response.ok) { out.warnings.push(`DartUP partenaire indisponible (HTTP ${response.status}).`); return out; }
    body = await response.json().catch(() => null);
    }
    if (body?.source !== "dartup" || body?.schemaVersion !== 1) {
      out.warnings.push("DartUP partenaire : format d'export non reconnu (source=dartup, schemaVersion=1 attendu).");
      return out;
    }
    for (const [field,limit] of [["results",1200],["fixtures",900],["live",200],["events",500]] as const) if (arr(body[field]).length>limit) out.warnings.push(`DartUP : export ${field} tronqué à ${limit}; reprise historique nécessaire.`);
    const generatedAt=dartConnectDate(body.generatedAt);
    const fresh=!!generatedAt && generatedAt.includes("T") && Date.now()-Date.parse(generatedAt)<=300000 && Date.parse(generatedAt)<=Date.now()+60000;
    if (!fresh && arr(body.live).length) out.warnings.push("DartUP : direct périmé ou non horodaté, masqué.");
    const meta: CompetitionMeta = { countryCode: "FR", countryName: "France", family: "amateur", level: "grassroots", regionLabel: "France · ligues et clubs" };
    const orgUrl = (v:unknown) => {const u=directoryHttps(v);return u && isDartUpHost(new URL(u).hostname) ? u : undefined;};
    const rowMeta = (row:any):CompetitionMeta => ({...meta,regionLabel:partnerText(row?.competitionMeta?.regionLabel)||meta.regionLabel,logoUrl:orgUrl(row?.competitionMeta?.logoUrl),logoPageUrl:orgUrl(row?.competitionMeta?.logoPageUrl),organizations:normalizeDartsOrganizations(row?.competitionMeta?.organizations,orgUrl)});
    const clubRefs = (p:any) => normalizeDartsOrganizations(p?.organizations,orgUrl).filter(o=>o.kind==="club");
    const playerMetadata=(p:any)=>({logoUrl:orgUrl(p?.logoUrl),photoUrl:orgUrl(p?.photoUrl),id:officialPlayerId(p?.id),countryCode:/^[A-Z]{2}$/.test(str(p?.countryCode))?p.countryCode:null,matchStats:dartConnectMatchStats(p?.matchStats),organizations:clubRefs(p)});
    for (const [i, row] of arr(body?.results).slice(0, 1200).entries()) {
      const competition = partnerText(row?.competition);
      const date = dartConnectDate(row?.playedOn);
      const wn = partnerText(row?.winner?.name);
      const ln = partnerText(row?.loser?.name);
      const ws = validPartnerScore(row?.winner?.score);
      const ls = validPartnerScore(row?.loser?.score);
      // Scores, identity, date and a declared winner must be present in source.
      if (!competition || !date || date.slice(0,10)>isoDate(new Date()) || !wn || !ln || !distinctOfficialPlayers({id:row?.winner?.id,name:wn},{id:row?.loser?.id,name:ln}) || ws === null || ls === null || ws <= ls) continue;
      out.results.push({
        id: `dartup-${partnerText(row?.id, 100) || `${i}-${date}`}`,
        competition, round: partnerText(row?.round) || null, playedOn: date, competitionMeta: rowMeta(row),
        winner: { name: wn, score: ws, ...playerMetadata(row.winner) }, loser: { name: ln, score: ls, ...playerMetadata(row.loser) },
        sourceName: "DartUP", sourceUrl: safeDartUpLink(row?.sourceUrl),
      });
    }
    const readMatch = (row: any, i: number, live: boolean): NormalMatch | null => {
      const competition = partnerText(row?.competition);
      const startsAt = validDartsPartnerDate(row?.startsAt);
      const players = arr(row?.players).map((p: any) => ({ name: partnerText(p?.name), score: validPartnerScore(p?.score), ...playerMetadata(p) }));
      if (!competition || !startsAt || players.length !== 2 || players.some(p => !p.name) || !distinctOfficialPlayers(players[0],players[1]) || /^(cancelled|canceled|postponed|finished|completed|abandoned)$/i.test(str(row?.status).trim())) return null;
      if (live && players.some(p => p.score === null)) return null;
      return { id: `dartup-${live ? "live" : "fixture"}-${partnerText(row?.id, 100) || i}`, liveAsOf:live?generatedAt:null,
        competition, round: partnerText(row?.round) || null, startsAt, date: startsAt.slice(0, 10), players,
        competitionMeta: rowMeta(row), broadcast: explicitBroadcast(row?.broadcast), sourceName: "DartUP", sourceUrl: safeDartUpLink(row?.sourceUrl) };
    };
    for (const [i, row] of arr(body?.fixtures).slice(0, 900).entries()) {
      const match = readMatch(row, i, false); if (match) out.fixtures.push(match);
    }
    for (const [i, row] of arr(body?.live).slice(0, 200).entries()) {
      const match = fresh ? readMatch(row, i, true) : null; if (match) out.live.push(match);
    }
    for (const [i, row] of arr(body?.events).slice(0, 500).entries()) {
      const title = partnerText(row?.title);
      const startsAt = validDartsPartnerDate(row?.startsAt);
      if (!title || !startsAt) continue;
      out.events.push({ id: `dartup-event-${partnerText(row?.id, 100) || i}`, title, startsAt,
        status: row?.status === "result" || row?.status === "upcoming" || (row?.status === "live" && fresh) ? row.status : "info", liveAsOf:row?.status==="live"&&fresh?generatedAt:null,
        competitionMeta: rowMeta(row), broadcast: explicitBroadcast(row?.broadcast), sourceName: "DartUP", sourceUrl: safeDartUpLink(row?.sourceUrl) });
    }
  } catch { out.warnings.push("Flux DartUP partenaire non joignable (aucun score inventé)."); }
  return out;
}

/** The partner export is an MSS contract, not a documented DartConnect scores API. */
function safeDartConnectLink(value: unknown): string | null {
  try { const url = new URL(str(value)); if (url.protocol === "https:" && !url.username && !url.password && (url.hostname === "dartconnect.com" || url.hostname.endsWith(".dartconnect.com"))) return url.toString().slice(0, 600); } catch {}
  return null;
}
function dartConnectDate(value: unknown): string | null {
  const v = str(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(v)) return null;
  const day = new Date(v.slice(0,10) + "T00:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== v.slice(0,10) || !Number.isFinite(Date.parse(v))) return null;
  return v.length === 10 ? v : new Date(v).toISOString();
}
function dartConnectMeta(row: any): CompetitionMeta {
  const raw = row?.competitionMeta || {};
  const cc = partnerText(raw.countryCode || row?.country_code, 8).toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(cc) ? cc : null;
  let countryName = partnerText(raw.countryName) || null;
  if (!countryName && countryCode) try { countryName = new Intl.DisplayNames(["fr"], {type:"region"}).of(countryCode) || null; } catch {}
  const family = ["national_teams","continental","domestic_league","domestic_cup","regional","amateur","youth","women","world","other"].includes(raw.family) ? raw.family : "other";
  const level = ["elite","pro","semi_pro","amateur","grassroots","mixed"].includes(raw.level) ? raw.level : "mixed";
  const geography: Record<string,string> = {"Europe":"AL AD AT BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO SM RS SK SI ES SE CH TR UA GB VA BY RU", "Amérique du Nord":"US CA MX BM GL AG BS BB BZ CR CU DM DO SV GD GT HT HN JM KN LC NI PA PR TT VC", "Amérique du Sud":"AR BO BR CL CO EC FK GF GY PY PE SR UY VE", "Asie":"AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TM AE UZ VN YE", "Océanie":"AU NZ FJ NC PG SB VU WS TO KI MH FM NR PW TV GU AS CK NU PF", "Afrique":"DZ AO BJ BW BF BI CM CV CF TD KM CG CD DJ EG GQ ER SZ ET GA GM GH GN GW CI KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW"};
  const continent = Object.entries(geography).find(([,codes])=>!!countryCode && codes.split(" ").includes(countryCode))?.[0] || null;
  return {countryCode,countryName,continent,family,level,regionLabel:partnerText(raw.regionLabel || row?.city) || null,tier:partnerText(raw.tier) || null,logoUrl:safeDartConnectLink(raw.logoUrl),logoPageUrl:safeDartConnectLink(raw.logoPageUrl),organizations:normalizeDartsOrganizations(raw.organizations,v=>safeDartConnectLink(v)||undefined)};
}
const dartConnectConfigured = (env: Env) => !!(str(env.DARTCONNECT_PARTNER_FEED_URL).trim() && str(env.DARTCONNECT_PARTNER_FEED_TOKEN).trim());
/** MSS partner extension: retain only numeric, bounded, published statistics. */
function dartConnectMatchStats(raw: any): DartsMatchStats | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const result: DartsMatchStats = {};
  const fields = {average3:180,first9Average:180,count180:10000,highestCheckout:170,checkoutHits:10000,checkoutAttempts:10000,legsWon:10000,setsWon:10000} as const;
  for (const key of Object.keys(fields) as (keyof DartsMatchStats)[]) {
    const n = raw[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= fields[key] && (key === "average3" || key === "first9Average" || Number.isInteger(n))) result[key] = n;
  }
  if (result.checkoutHits !== undefined && result.checkoutAttempts !== undefined && result.checkoutHits > result.checkoutAttempts) {
    delete result.checkoutHits; delete result.checkoutAttempts;
  }
  return Object.keys(result).length ? result : undefined;
}
function explicitBroadcast(value:any):LiveBroadcast|undefined {
  const name=typeof value?.name==="string"?value.name.trim().slice(0,80):"";
  if(!name||/^(n\/a|unknown|tbd|tbc|none|no)$/i.test(name))return;
  return {name,logoUrl:safeLiveLogoUrl(value.logoUrl),watchUrl:safeLiveLogoUrl(value.watchUrl)};
}
async function authorizedDartConnectScores(env: Env, supplied?: any): Promise<DartsSupplement> {
  const out = emptyDartsSupplement();
  if (supplied === undefined && !dartConnectConfigured(env)) return out;
  const url = safeDartConnectLink(env.DARTCONNECT_PARTNER_FEED_URL);
  if (supplied === undefined && !url) {out.warnings.push("DartConnect : URL partenaire HTTPS officielle requise.");return out;}
  try {
    let body=supplied;
    if (supplied === undefined) {
    const response = await timedFetch(url!,{headers:{Accept:"application/json",Authorization:`Bearer ${str(env.DARTCONNECT_PARTNER_FEED_TOKEN).trim()}`},redirect:"error"},5000);
    if (!response.ok) {out.warnings.push(`DartConnect partenaire HTTP ${response.status}.`);return out;}
    body = await response.json().catch(()=>null);
    }
    if (body?.source !== "dartconnect" || body?.schemaVersion !== 1) {out.warnings.push("DartConnect : format partenaire MSS v1 non reconnu.");return out;}
    const generatedAt = dartConnectDate(body.generatedAt);
    const fresh = !!generatedAt && generatedAt.includes("T") && Date.now()-Date.parse(generatedAt) <= 5*60000 && Date.parse(generatedAt) <= Date.now()+60000;
    const link = (row:any) => safeDartConnectLink(row?.sourceUrl) || "https://tv.dartconnect.com/";
    const identifier = (row:any) => partnerText(row?.id,120);
    const player = (row:any) => ({logoUrl:safeDartConnectLink(row?.logoUrl),photoUrl:safeDartConnectLink(row?.photoUrl),organizations:normalizeDartsOrganizations(row?.organizations,v=>safeDartConnectLink(v)||undefined).filter(o=>o.kind==="club"),matchStats:dartConnectMatchStats(row?.matchStats),id:officialPlayerId(row?.id),name:partnerText(row?.name),score:typeof row?.score === "number" ? validPartnerScore(row.score) : null,countryCode:/^[A-Z]{2}$/.test(str(row?.countryCode)) ? row.countryCode : null});
    const ids = new Set<string>();
    const add = (kind:string,id:string) => {const k=kind+":"+id;if(!id || ids.has(k))return false;ids.add(k);return true;};
    // Snapshot limits are explicit; historical batches can use results-import.
    for (const [field,limit] of [["results",5000],["fixtures",1500],["live",500],["events",1500]] as const) if (arr(body[field]).length>limit) out.warnings.push(`DartConnect : export ${field} tronqué à ${limit}; importer le reste par lots.`);
    for (const row of arr(body.results).slice(0,5000)) {
      const id=identifier(row),competition=partnerText(row?.competition),playedOn=dartConnectDate(row?.playedOn),winner=player(row?.winner),loser=player(row?.loser);
      if(!id || !competition || !playedOn || playedOn.slice(0,10)>isoDate(new Date()) || !winner.name || !loser.name || !distinctOfficialPlayers(winner,loser) || winner.score===null || loser.score===null || winner.score<=loser.score || !add("match",id)) continue;
      out.results.push({id:`dartconnect-match-${id}`,competition,playedOn,winner,loser,round:partnerText(row.round)||null,competitionMeta:dartConnectMeta(row),sourceName:"DartConnect",sourceUrl:link(row)});
    }
    for (const field of ["live","fixtures"] as const) {
      if(field==="live" && !fresh) {if(arr(body.live).length)out.warnings.push("DartConnect : direct périmé ou non horodaté, masqué.");continue;}
      for(const row of arr(body[field]).slice(0,field==="live"?500:1500)) {
        const id=identifier(row),competition=partnerText(row?.competition),startsAt=dartConnectDate(row?.startsAt),players=arr(row?.players).map(player);
        if(!id || !competition || !startsAt || players.length!==2 || players.some(p=>!p.name || (field==="live" && p.score===null)) || !distinctOfficialPlayers(players[0],players[1]) || /^(cancelled|canceled|postponed|finished|completed|abandoned)$/i.test(str(row?.status).trim()) || !add("match",id))continue;
        out[field].push({id:`dartconnect-match-${id}`,liveAsOf:field==="live" ? generatedAt : null,competition,startsAt,date:startsAt.slice(0,10),players,round:partnerText(row.round)||null,competitionMeta:dartConnectMeta(row),broadcast:explicitBroadcast(row?.broadcast),sourceName:"DartConnect",sourceUrl:link(row)});
      }
    }
    // Optional official tables/draws, using the existing authorized MSS format.
    // Explicit country + edition required; no inferred season or live bracket score.
    out.structures = [];
    const structureIds = new Set<string>();
    if (arr(body.structures).length > 100) out.warnings.push("DartConnect : structures limitées à 100 par export.");
    for (const row of arr(body.structures).slice(0,100)) {
      if (!/^[A-Z]{2}$/.test(str(row?.country)) || !/^(?:19[7-9]\d|20\d{2})$/.test(str(row?.season))) continue;
      const sourceUrl = safeDartConnectLink(row?.sourceUrl);
      if (!sourceUrl || !generatedAt || !generatedAt.includes("T") || Date.parse(generatedAt)>Date.now()+60000) continue;
      const parsed = parseManagedCompetitionFeed({...row,sport:"darts",sourceName:"DartConnect",sourceUrl,matches:[]},"darts");
      if (!parsed || (!parsed.tables.length && !parsed.bracket.length)) continue;
      const identity = managedCompetitionKey("darts",parsed.country,parsed.competition,parsed.season!);
      if (!identity || structureIds.has(identity)) continue;
      structureIds.add(identity);
      // Bracket live scores are not archived or presented as real-time; match feed is authoritative.
      for (const round of parsed.bracket) for (const match of round.matches) {
        if (match.status === "live") match.status = "unknown";
        if (match.status !== "finished" || !Number.isInteger(match.scoreA) || !Number.isInteger(match.scoreB) || Number(match.scoreA)<0 || Number(match.scoreB)<0) {match.scoreA = null; match.scoreB = null;}
      }
      parsed.updatedAt = generatedAt;
      out.structures.push(parsed);
    }
    for (const row of arr(body.events).slice(0,1500)) {
      const id=identifier(row),title=partnerText(row?.title),startsAt=dartConnectDate(row?.startsAt);
      if(!id || !title || !startsAt || !add("event",id))continue;
      const status=row.status==="live" && fresh ? "live" : row.status==="result" ? "result" : row.status==="upcoming" && startsAt.slice(0,10)>=isoDate(new Date()) ? "upcoming" : "info";
      out.events.push({id:`dartconnect-${id}`,title,startsAt,status,liveAsOf:status==="live"?generatedAt:null,subtitle:partnerText(row.subtitle)||null,dateLabel:partnerText(row.dateLabel)||startsAt.slice(0,10),competitionMeta:dartConnectMeta(row),broadcast:explicitBroadcast(row?.broadcast),sourceName:"DartConnect",sourceUrl:link(row),watchUrl:safeDartConnectLink(row.watchUrl),resultLabel:status==="result" ? partnerText(row.resultLabel)||null : null});
    }
  } catch {out.warnings.push("DartConnect : export partenaire indisponible.");}
  return out;
}
/** Official API: only tournament metadata and UKDA fixtures, never live scores. */
async function authorizedDartConnectCalendar(env: Env): Promise<DartsSupplement> {
  const out = emptyDartsSupplement();
  const key = str(env.DARTCONNECT_API_KEY).trim();
  if (!key) return out;
  const headers = { Accept: "application/json", Authorization: `Bearer ${key}` };
  const today = isoDate(new Date());
  const since = isoDate(new Date(Date.now() - 30 * 86400000));
  const until = isoDate(new Date(Date.now() + 90 * 86400000));
  async function pages(endpoint:string, filters:Record<string,string>, read:(row:any)=>void) {
    for(let page=1;page<=5;page++) {
      const query=new URLSearchParams({...filters,"page[number]":String(page),"page[size]":"100"});
      try {
        const response=await timedFetch(`https://public-api.dartconnect.com/api/v1/${endpoint}?${query}`,{headers,redirect:"error"},5000);
        if(!response.ok){out.warnings.push(`DartConnect ${endpoint} HTTP ${response.status}.`);return;}
        const body=await response.json() as any;
        if(!Array.isArray(body?.data)){out.warnings.push(`DartConnect ${endpoint} : réponse invalide.`);return;}
        body.data.forEach(read);
        if(body.data.length<100)return;
        if(page===5)out.warnings.push(`DartConnect ${endpoint} : limite de 500 entrées par collecte atteinte.`);
      } catch {out.warnings.push(`DartConnect ${endpoint} indisponible.`);return;}
    }
  }
  const events=new Set<string>(),fixtures=new Set<string>();
  const readTournament=(row:any)=>{
    const id=partnerText(row?.id,120),title=partnerText(row?.dctv_title),startsAt=dartConnectDate(row?.start_date),end=dartConnectDate(row?.expiration_date);
    if(!id || !title || !startsAt || events.has(id))return;events.add(id);
    out.events.push({id:`dartconnect-${id}`,title,startsAt:startsAt.slice(0,10),dateLabel:startsAt.slice(0,10)+(end && end.slice(0,10)!==startsAt.slice(0,10)?` – ${end.slice(0,10)}`:""),subtitle:partnerText(row.city)||null,
      status:row.closed!=="Y" && startsAt.slice(0,10)>today ? "upcoming" : "info",sourceName:"DartConnect",sourceUrl:"https://tv.dartconnect.com/",competitionMeta:dartConnectMeta(row)});
  };
  await Promise.all([
    pages("tournaments",{"filter[starts_after]":since,"filter[starts_before]":until,sort:"start_date"},readTournament),
    pages("tournaments",{"filter[active_on]":today,sort:"-start_date"},readTournament),
    pages("ukda-matches",{},row=>{
      const id=partnerText(row?.id,100),startsAt=dartConnectDate(row?.start_date),left=partnerText(row?.home_team),right=partnerText(row?.away_team);
      if(!id || !startsAt || !left || !right || startsAt.slice(0,10)<today || fixtures.has(id))return;fixtures.add(id);
      out.fixtures.push({id:`dartconnect-ukda-${id}`,competition:"UKDA · County Darts",startsAt,date:startsAt.slice(0,10),players:[{name:left},{name:right}],sourceName:"DartConnect UKDA",sourceUrl:"https://public-api.dartconnect.com/ukda-matches",competitionMeta:{countryCode:"GB",countryName:"Royaume-Uni",level:"amateur",family:"regional"}});
    })
  ]);
  return out;
}

async function extendDartsWithPartners(env: Env, base: { status: number; ttl: number; payload: any }) {
  const [dartup, dartconnect, scores] = await Promise.all([authorizedDartUpFeed(env), authorizedDartConnectCalendar(env), authorizedDartConnectScores(env)]);
  const supplements = [scores, dartup, dartconnect];
  const live = supplements.flatMap(item => item.live);
  const fixtures = supplements.flatMap(item => item.fixtures);
  const results = supplements.flatMap(item => item.results);
  const scoreEventIds = new Set(scores.events.map(event=>event.id));
  const events = supplements.flatMap(item => item === dartconnect ? item.events.filter(event=>!scoreEventIds.has(event.id)) : item.events);
  return {
    ...base,
    status: live.length || fixtures.length || results.length || events.length ? 200 : base.status,
    payload: {
      ...base.payload,
      configured: !!base.payload?.configured || !!live.length || !!fixtures.length || !!results.length || !!events.length,
      automaticData: !!base.payload?.automaticData || !!live.length || !!fixtures.length || !!results.length || !!events.length,
      liveAvailable: !!base.payload?.liveAvailable || !!live.length,
      liveReason: live.length ? null : (base.payload?.liveReason ?? null),
      live: [...live, ...arr(base.payload?.live)],
      fixtures: [...fixtures, ...arr(base.payload?.fixtures)],
      results: uniqNormalResults([...results, ...arr(base.payload?.results)]),
      events: uniqEvents([...events, ...arr(base.payload?.events)]),
      warnings: [...arr(base.payload?.warnings), ...supplements.flatMap(item => item.warnings)],
    },
  };
}

/** Table Tennis API pages are capped at 50 (even if per_page=200). Keep successful pages on partial failure. */
async function ttPaged(key:string,path:string,keys:string[],maxPages:number){
  const rows:any[]=[];let status=200,ok=false,partial=false, pages=0;
  let cursor="";const seen=new Set<string>();
  for(let i=1;i<=maxPages;i++){
    const separator=path.includes("?")?"&":"?";
    const url=i===1?path:`${path}${separator}${cursor?`cursor=${encodeURIComponent(cursor)}`:`page=${i}`}`;
    try{
      const page=await apiFetch(TT_BASE,key,url);status=page.status;
      if(!page.ok){partial=ok;break;}
      if(!Array.isArray(page.body?.data)&&!Array.isArray(page.body)&&!keys.some(k=>Array.isArray(page.body?.[k])||Array.isArray(page.body?.data?.[k]))){status=502;partial=ok;break;}
      ok=true;pages++;rows.push(...payloadRows(page.body,keys));
      const meta=page.body?.meta||{};
      const next=Number(meta.next_page)>i||Number(meta.total_pages)>i ? "" : str(meta.next_cursor);
      const more=!!next||Number(meta.next_page)>i||Number(meta.total_pages)>i;
      if(!more)break;
      if(i===maxPages){partial=true;break;}
      if(next&&seen.has(next)){partial=true;break;}
      if(next)seen.add(next);cursor=next;
    }catch{status=503;partial=ok;break;}
  }
  return {ok,status,rows,partial,pages};
}

async function tableTennisOverview(key: string, depth: "fast" | "deep" = "fast") {
  const usage = await apiFetch(TT_BASE, key, "/usage").catch(()=>({ok:false,status:503,body:{}}));
  if (!usage.ok && [401,403,429].includes(usage.status)) {
    return {
      status: usage.status,
      ttl: 300,
      payload: { sport:"pingpong", plan:"free", dataAsOf:new Date().toISOString(), configured: false, automaticData: false, provider: "tabletennisapi", liveAvailable: false, liveReason: "Clé Table Tennis API invalide ou indisponible.", live: [], fixtures: [], results: [], warnings: [`Table Tennis API usage HTTP ${usage.status}`] },
    };
  }
  const plan = str(usage.body?.data?.plan?.key || usage.body?.data?.plan || usage.body?.meta?.plan || "free").toLowerCase();
  const hasLive = plan === "live" || plan === "complete";
  const todayDate = new Date();
  const today = isoDate(todayDate);

  const [todayMatches, yesterday] = await Promise.all([
    ttPaged(key, `/matches?date=${today}&per_page=50`, ["matches"], hasLive?4:2),
    ttPaged(key, "/results/yesterday?per_page=50", ["results","matches"], hasLive?8:4),
  ]);
  const live = hasLive ? await apiFetch(TT_BASE, key, "/live").catch(()=>({ok:false,status:503,body:{data:[]}})) : { ok: false, status: 403, body: { data: [] } };

  let extraRows: any[] = [];
  let extraFailures = 0;
  if (depth === "deep") {
    const offsets = [-6, -5, -4, -3, -2, 1, 2, 3, 4, 5, 6, 7];
    const settled = await Promise.allSettled(offsets.map(async (offset) => {
      const d = new Date(todayDate);
      d.setUTCDate(d.getUTCDate() + offset);
      const response = await apiFetch(TT_BASE, key, `/matches?date=${isoDate(d)}&per_page=200`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return payloadRows(response.body, ["matches"]);
    }));
    extraRows = settled.flatMap((item) => item.status === "fulfilled" ? item.value : []);
    extraFailures = settled.filter((item) => item.status === "rejected").length;
  }

  const todayRows = todayMatches.rows;
  const allRowsRaw = [...todayRows, ...extraRows];
  const seen = new Set<string>();
  const allRows = allRowsRaw.filter((row, index) => {
    const keyValue = str(row?.id || row?.match_id) || `${ttCompetition(row)}|${str(row?.date)}|${ttPlayers(row).map((p) => p.name).join("|")}|${index}`;
    if (seen.has(keyValue)) return false;
    seen.add(keyValue);
    return true;
  });
  const liveRows = live.ok ? payloadRows(live.body, ["matches", "live"]) : allRows.filter((row) => str(row?.status).toLowerCase() === "live");
  const fixtureRows = allRows.filter((row) => ["scheduled", "upcoming", "not_started"].includes(str(row?.status).toLowerCase()));
  const finishedRows = allRows.filter((row) => str(row?.status).toLowerCase() === "finished");
  const yesterdayRows = yesterday.rows;
  const resultRows = [...finishedRows, ...yesterdayRows].filter(row=>str(row?.status).toLowerCase()==="finished" && !!str(row?.id||row?.match_id) && !!ttCompetition(row) && !!str(row?.date||row?.finished_at));
  const normalizedResults=Array.from(new Map(resultRows.map((row,i)=>{const r=normalizeTtResult(row,i);return [r.id,r] as const;})).values())
    .filter(r=>hasCompleteResult(r)&&Number.isInteger(r.winner.score)&&Number.isInteger(r.loser.score)&&Number(r.winner.score)>Number(r.loser.score)&&r.winner.name!=="—"&&r.loser.name!=="—");

  const warnings: string[] = [];
  if (!usage.ok) warnings.push(`Diagnostic de forfait Ping-Pong indisponible (${usage.status}) ; collecte des matchs maintenue.`);
  if (todayMatches.partial || yesterday.partial) warnings.push(`Pagination Ping-Pong partielle : ${todayMatches.pages} page(s) aujourd’hui, ${yesterday.pages} page(s) hier ; plafond de quota ou erreur fournisseur.`);
  if (!todayMatches.ok) warnings.push(`Matchs Ping-Pong indisponibles (${todayMatches.status}).`);
  if (!yesterday.ok) warnings.push(`Résultats Ping-Pong indisponibles (${yesterday.status}).`);
  if (extraFailures) warnings.push(`${extraFailures} journée(s) Ping-Pong profonde(s) indisponible(s), les autres restent chargées.`);
  if (!hasLive) warnings.push("La clé gratuite charge les vrais matchs/résultats ; le flux /live à ~10 s nécessite le plan Live/Complete.");

  return {
    status: 200,
    ttl: hasLive ? 20 : depth === "deep" ? 1800 : 900,
    payload: {
      sport: "pingpong",
      configured: true,
      automaticData: true,
      provider: "tabletennisapi",
      plan,
      dataAsOf: new Date().toISOString(),
      liveAvailable: !!live.ok,
      liveReason: live.ok ? null : "Le direct Ping-Pong à haute fréquence nécessite un plan Table Tennis API Live/Complete.",
      live: liveRows.map(normalizeTtMatch).map(row=>({...row,sourceName:"Table Tennis API",sourceUrl:"https://tabletennisapi.com/"})).slice(0, 80),
      fixtures: fixtureRows.map(normalizeTtMatch).map(row=>({...row,sourceName:"Table Tennis API",sourceUrl:"https://tabletennisapi.com/"})).slice(0, depth === "deep" ? 240 : 100),
      results: normalizedResults.map(row=>({...row,sourceName:"Table Tennis API",sourceUrl:"https://tabletennisapi.com/"})),
      warnings,
    },
  };
}


// Quota-safe snapshot shared by the fast, calendar, archive and deep phases.
// Free: up to 7 requests per snapshot every 4 hours (42/day in steady state).
// Manual history queries and simultaneous edge misses can still consume additional quota.
type TtSnapshotPage={status:number;ttl:number;payload:any};
let ttSnapshotInFlight:Promise<TtSnapshotPage>|null=null;
let ttLocalSnapshot:{savedAt:number;page:TtSnapshotPage;revision?:number}|null=null;
async function cachedTableTennisOverview(env:Env,key:string) {
  const storageKey="sports-live-provider/v282/tabletennis-overview.json";
  const fresh=(snapshot:any)=>snapshot?.revision===284 && snapshot?.page?.payload?.sport==="pingpong" && Date.now()-Number(snapshot.savedAt)>=0 && Date.now()-Number(snapshot.savedAt)<(snapshot.page.payload.plan==="live"||snapshot.page.payload.plan==="complete"?120_000:4*60*60_000);
  if(fresh(ttLocalSnapshot))return ttLocalSnapshot!.page;
  if(ttSnapshotInFlight)return ttSnapshotInFlight;
  ttSnapshotInFlight=(async()=>{
    let previous=ttLocalSnapshot;
    try{const hit=await env.USER_DATA_BUCKET?.get(storageKey);if(hit){const snapshot=JSON.parse(await hit.text());if(fresh(snapshot)){ttLocalSnapshot=snapshot;return snapshot.page;}if(snapshot?.page?.payload?.sport==="pingpong")previous=snapshot;}}catch{}
    const page=await tableTennisOverview(key,"fast").catch(()=>({status:503,ttl:120,payload:{sport:"pingpong",configured:false,automaticData:false,provider:"tabletennisapi",plan:"free",dataAsOf:new Date().toISOString(),liveAvailable:false,liveReason:"Table Tennis API inaccessible.",live:[],fixtures:[],results:[],warnings:["Table Tennis API indisponible."]}}));
    const observed=arr(page.payload.results).filter(hasCompleteResult);
    const results=mergeCentralResults(observed,arr(previous?.page.payload.results).filter(r=>hasCompleteResult(r)&&Number(r.winner.score)>Number(r.loser.score))).slice(0,2000);
    const merged={...page,payload:{...page.payload, sport:"pingpong",results,providerScoreCount:observed.length,providerScoreAt:page.payload.dataAsOf||new Date().toISOString(),configured:!!page.payload.configured||results.length>0,live:arr(page.payload.live).map(row=>({...row,liveAsOf:page.payload.dataAsOf})),warnings:page.payload.warnings||[]}};
    const snapshot={savedAt:Date.now(),page:merged,revision:284};ttLocalSnapshot=snapshot;
    try{await env.USER_DATA_BUCKET?.put(storageKey,JSON.stringify(snapshot),{httpMetadata:{contentType:"application/json"}});}catch{}
    return merged;
  })();
  try{return await ttSnapshotInFlight;}finally{ttSnapshotInFlight=null;}
}


const PDC_EUROPEAN_TOUR = "https://www.pdc.tv/tournament/european-darts-open-et10?page=33";

function parsePdcOfficialEvents(html: string): NormalEvent[] {
  const lines = htmlLines(html);
  const out: NormalEvent[] = [];
  const dateRe = /^(\d{1,2}(?:-\d{1,2})?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d{2})$/i;

  for (let i = 0; i < lines.length && out.length < 36; i += 1) {
    const line = lines[i];
    if (!dateRe.test(line)) continue;
    let title = "";
    for (let k = i - 1; k >= Math.max(0, i - 4); k -= 1) {
      const candidate = lines[k];
      if (candidate.length >= 5 && candidate.length <= 100 && !looksLikeNoise(candidate) && !dateRe.test(candidate)) {
        title = candidate;
        break;
      }
    }
    if (!title) continue;
    const lowered = title.toLowerCase();
    if (!/(darts|trophy|open|grand prix|championship|masters|tour)/i.test(title)) continue;
    const range = parseEnglishDateRange(line);
    out.push({
      id: `pdc-${out.length}-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 44)}`,
      title,
      subtitle: "Professional Darts Corporation",
      startsAt: range.start?.toISOString() || null,
      dateLabel: line,
      status: classifyDates(range.start, range.end),
      sourceName: "PDC",
      sourceUrl: PDC_EUROPEAN_TOUR,
      watchUrl: "https://video.pdc.tv/",
    });
  }

  // Calendar events are not results. Headlines belong to the news journal.

  return uniqEvents(out).slice(0, 48);
}

async function officialDartsFallbackOverview(reason: string) {
  try {
    const html = await fetchOfficialHtml(PDC_EUROPEAN_TOUR);
    const events = parsePdcOfficialEvents(html);
    return {
      status: 200,
      ttl: 1800,
      payload: {
        sport: "darts",
        configured: true,
        automaticData: true,
        provider: "pdc_official",
        plan: "public",
        dataAsOf: new Date().toISOString(),
        liveAvailable: false,
        liveReason: reason,
        live: [], fixtures: [], results: [], events,
        warnings: [
          reason,
          events.length ? "Fallback PDC officiel actif : calendrier et résultats/actus publiques chargés automatiquement." : "PDC accessible mais aucune donnée structurée exploitable détectée."
        ],
      },
    };
  } catch (error: any) {
    return {
      status: 200, ttl: 300,
      payload: {
        sport: "darts", configured: false, automaticData: false, provider: "pdc_official", plan: "public",
        dataAsOf: null, liveAvailable: false, liveReason: reason, live: [], fixtures: [], results: [], events: [],
        warnings: [reason, `Fallback PDC indisponible : ${str(error?.message || error)}`],
      },
    };
  }
}

const ITSF_HOME = "https://www.tablesoccer.org/";
const MOLKKY_CALENDAR = "https://www.molkky.world/fr/tournois/";
const MOLKKY_WORLDS = "https://www.international-molkky.org/world-championships";
const FIPJP_HOME = "https://fipjp.org/en/";

type NormalEvent = {
  broadcast?: LiveBroadcast;
  id: string;
  liveAsOf?: string | null;
  title: string;
  subtitle?: string | null;
  startsAt?: string | null;
  dateLabel?: string | null;
  status: "live" | "upcoming" | "result" | "info";
  sourceName?: string | null;
  sourceUrl?: string | null;
  watchUrl?: string | null;
  resultLabel?: string | null;
  competitionMeta?: CompetitionMeta | null;
};

function decodeHtml(input: string) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&eacute;/gi, "é")
    .replace(/&egrave;/gi, "è")
    .replace(/&agrave;/gi, "à")
    .replace(/&ocirc;/gi, "ô")
    .replace(/&ouml;/gi, "ö")
    .replace(/&uuml;/gi, "ü")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32));
}

function htmlLines(html: string): string[] {
  const normalized = decodeHtml(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:div|p|li|h1|h2|h3|h4|h5|section|article|tr|td|a)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  );
  return normalized
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 1);
}

async function fetchOfficialHtml(url: string) {
  const response = await timedFetch(url, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0 (+https://multisports-scoring.pages.dev)",
    },
  }, 3200);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return response.text();
}

function uniqEvents(rows: NormalEvent[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = str(row.id).startsWith("dartconnect-") ? row.id : `${row.status}|${row.title}|${row.dateLabel || ""}|${row.resultLabel || ""}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type CentralLiveArchive = {
  version: 1;
  sport: string;
  lang: string;
  updatedAt: string;
  calendarCollectedAt?: string;
  results: NormalResult[];
  fixtures: NormalMatch[];
  events: NormalEvent[];
};

type CentralCompetitionIndexEntry = {
  key: string;
  name: string;
  continent?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  family?: CompetitionMeta["family"];
  level?: CompetitionMeta["level"];
  tier?: string | null;
  logoUrl?: string | null;
  logoPageUrl?: string | null;
  seasons: string[];
  resultCount: number;
  fixtureCount: number;
  eventCount: number;
  firstSeen?: string | null;
  lastSeen?: string | null;
};

type CentralCompetitionIndex = {
  version: 1;
  sport: string;
  lang: string;
  updatedAt: string;
  competitions: CentralCompetitionIndexEntry[];
};

const CENTRAL_ARCHIVE_LIMIT = 50_000;
const CENTRAL_ARCHIVE_PREFIX = "sports-live-public/v1";
const CENTRAL_ARCHIVE_FRESH_MS = 12 * 60 * 60 * 1000;
const CENTRAL_CALENDAR_FRESH_MS = 3 * 60 * 60 * 1000;

function safeArchiveSegment(value: string) {
  return String(value || "unknown").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function shortStableHash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}


function centralArchiveKey(sport: string, lang: string) {
  return `${CENTRAL_ARCHIVE_PREFIX}/${safeArchiveSegment(sport)}/${safeArchiveSegment(lang || "fr")}.json`;
}

function centralCompetitionIndexKey(sport: string, lang: string) {
  return `${CENTRAL_ARCHIVE_PREFIX}/${safeArchiveSegment(sport)}/${safeArchiveSegment(lang || "fr")}.competitions.json`;
}

function archiveIsFresh(archive: CentralLiveArchive | null, maxAgeMs: number) {
  if (!archive?.updatedAt) return false;
  const ts = Date.parse(archive.updatedAt);
  return Number.isFinite(ts) && Date.now() - ts <= maxAgeMs;
}

function seasonLabelFromDate(value?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return "UNKNOWN";
  const m = raw.match(/(19|20)\d{2}/);
  return m ? m[0] : "UNKNOWN";
}

function buildCentralCompetitionIndex(sport: string, lang: string, results: NormalResult[], fixtures: NormalMatch[], events: NormalEvent[]): CentralCompetitionIndex {
  const map = new Map<string, CentralCompetitionIndexEntry>();
  const touch = (name: string, meta: CompetitionMeta | null | undefined, kind: "result" | "fixture" | "event", dateValue?: string | null) => {
    const cleanName = String(name || "Compétition").replace(/\s+/g, " ").trim() || "Compétition";
    // Identical competition names in different countries must never share an R2 index entry.
    // This is metadata indexing only: archived result IDs and paths remain unchanged.
    const countryToken = String(meta?.countryCode || meta?.countryName || "").trim();
    const key = `${competitionSlug(cleanName) || safeArchiveSegment(cleanName)}${countryToken ? `--${safeArchiveSegment(countryToken)}` : ""}`;
    const entry = map.get(key) || {
      key,
      name: cleanName,
      continent: meta?.continent || null,
      countryCode: meta?.countryCode || null,
      countryName: meta?.countryName || null,
      family: meta?.family || null,
      level: meta?.level || null,
      tier: meta?.tier || null,
      logoUrl: meta?.logoUrl || null,
      logoPageUrl: meta?.logoPageUrl || null,
      seasons: [],
      resultCount: 0,
      fixtureCount: 0,
      eventCount: 0,
      firstSeen: null,
      lastSeen: null,
    } satisfies CentralCompetitionIndexEntry;
    if ((!entry.logoUrl || !entry.logoPageUrl) && meta) {
      entry.logoUrl = entry.logoUrl || meta.logoUrl || null;
      entry.logoPageUrl = entry.logoPageUrl || meta.logoPageUrl || null;
    }
    entry.continent = entry.continent || meta?.continent || null;
    entry.countryCode = entry.countryCode || meta?.countryCode || null;
    entry.countryName = entry.countryName || meta?.countryName || null;
    entry.family = entry.family || meta?.family || null;
    entry.level = entry.level || meta?.level || null;
    entry.tier = entry.tier || meta?.tier || null;
    if (kind === "result") entry.resultCount += 1;
    else if (kind === "fixture") entry.fixtureCount += 1;
    else entry.eventCount += 1;
    const season = seasonLabelFromDate(dateValue);
    if (!entry.seasons.includes(season)) entry.seasons.push(season);
    const day = String(dateValue || "").slice(0, 10) || null;
    if (day) {
      if (!entry.firstSeen || day < entry.firstSeen) entry.firstSeen = day;
      if (!entry.lastSeen || day > entry.lastSeen) entry.lastSeen = day;
    }
    map.set(key, entry);
  };
  for (const row of results) touch(String(row.competition || row.sourceName || "Résultats"), row.competitionMeta, "result", row.playedOn);
  for (const row of fixtures) touch(String(row.competition || row.sourceName || "À venir"), row.competitionMeta, "fixture", row.startsAt || row.date);
  for (const row of events) touch(String(row.subtitle || row.sourceName || row.title || "Événement"), row.competitionMeta, "event", row.startsAt || row.dateLabel);
  const competitions = Array.from(map.values()).map((entry) => ({ ...entry, seasons: entry.seasons.sort((a,b) => b.localeCompare(a)) }))
    .sort((a,b) => (b.resultCount + b.fixtureCount + b.eventCount) - (a.resultCount + a.fixtureCount + a.eventCount) || a.name.localeCompare(b.name));
  return { version:1, sport, lang, updatedAt:new Date().toISOString(), competitions };
}

function stableDartsResultKey(row: NormalResult): string | null {
  const source = str(row.sourceName).trim().toLowerCase(), id = str(row.id);
  if (!id) return null;
  if (id.startsWith("managed-")) return id;
  if ((["football-data.org","thesportsdb","table tennis api"].includes(source) && !/^(sportsdb-foot|football-data|tt-result)-\d+$/.test(id))) return JSON.stringify([source,id]);
  if ((source === "dartconnect" && id.startsWith("dartconnect-match-")) ||
      (source === "dartsapi" && !/^darts-result-\d+$/.test(id)) ||
      (source === "dartup" && id.startsWith("dartup-") && !/^dartup-\d+-\d{4}-\d{2}-\d{2}/.test(id)) || id.startsWith("partner-")) return JSON.stringify([source,id]);
  return null;
}

function resultParticipantKey(row:NormalResult) {
  const source=str(row.sourceName).trim().toLowerCase();
  const ids=[officialPlayerId(row.winner?.id),officialPlayerId(row.loser?.id)];
  if(["dartconnect","dartup","dartsapi"].includes(source)&&ids.every(Boolean))return JSON.stringify([source,...ids.sort()]);
  return [row.winner?.name,row.loser?.name].map(v=>normalizeHeadlineKey(String(v||""))).sort().join("|");
}
function centralResultKey(row: NormalResult) {
  const names = resultParticipantKey(row);
  const scores = [row.winner?.score, row.loser?.score].map((v) => v == null ? "" : String(v)).sort().join("|");
  return `${normalizeHeadlineKey(String(row.competition || ""))}|${normalizeHeadlineKey(String(row.round || ""))}|${String(row.playedOn || "").slice(0,10)}|${names}|${scores}`;
}

function centralFixtureKey(row: NormalMatch) { return fixtureIdentityKey(row); }

function mergeCentralResults(fresh: NormalResult[], previous: NormalResult[]) {
  const out: NormalResult[] = [];
  const seen = new Set<string>();
  for (const row of [...fresh, ...previous]) {
    const key = /^(openfootball|opendota|sportsdb|n01|pongiq|tournamentapp)-/.test(row.id||"")?JSON.stringify([row.sourceName,row.id]):stableDartsResultKey(row) || centralResultKey(row);
    if (!key || seen.has(key)) continue;
    seen.add(key); out.push(row);
    if (out.length >= CENTRAL_ARCHIVE_LIMIT) break;
  }
  return out;
}

function mergeCentralFixtures(fresh: NormalMatch[], previous: NormalMatch[]) {
  const out: NormalMatch[] = [];
  const seen = new Set<string>();
  for (const row of [...fresh, ...previous]) {
    const key = centralFixtureKey(row);
    if (!key || seen.has(key)) continue;
    seen.add(key); out.push(row);
    if (out.length >= CENTRAL_ARCHIVE_LIMIT) break;
  }
  return out;
}

function mergeCentralEvents(fresh: NormalEvent[], previous: NormalEvent[]) {
  return uniqEvents([...fresh, ...previous]).filter(row=>!isEditorialRecord(row) && row.status!=="live").map(cleanEvent).slice(0, CENTRAL_ARCHIVE_LIMIT);
}

async function readCentralLiveArchive(env: Env, sport: string, lang: string): Promise<CentralLiveArchive | null> {
  const bucket = env?.USER_DATA_BUCKET;
  if (!bucket) return null;
  try {
    const object = await bucket.get(centralArchiveKey(sport, lang));
    if (!object) return null;
    const parsed = JSON.parse(await object.text()) as CentralLiveArchive;
    if (!parsed || parsed.version !== 1 || parsed.sport !== sport) return null;
    return {...scopeSportPayload(parsed,sport), results:(parsed.results || []).filter(row=>belongsToSport(row,sport)&&!isEditorialRecord(row)),
      fixtures:withoutFinishedFixtures((parsed.fixtures || []).filter(row=>belongsToSport(row,sport)&&!isEditorialRecord(row)), parsed.results || []),
      events:(parsed.events || []).filter(row=>belongsToSport(row,sport)&&!isEditorialRecord(row) && row.status!=="live").map(cleanEvent)};
  } catch { return null; }
}

async function readCentralCompetitionIndex(env: Env, sport: string, lang: string): Promise<CentralCompetitionIndex | null> {
  const bucket = env?.USER_DATA_BUCKET;
  if (!bucket) return null;
  try {
    const object = await bucket.get(centralCompetitionIndexKey(sport, lang));
    if (!object) return null;
    const parsed = JSON.parse(await object.text()) as CentralCompetitionIndex;
    return parsed?.version === 1 && parsed?.sport === sport ? parsed : null;
  } catch { return null; }
}

async function persistCentralCompetitionIndex(env: Env, sport: string, lang: string, results: NormalResult[], fixtures: NormalMatch[], events: NormalEvent[]) {
  const bucket = env?.USER_DATA_BUCKET;
  if (!bucket) return null;
  const index = buildCentralCompetitionIndex(sport, lang, results, fixtures, events);
  try {
    await bucket.put(centralCompetitionIndexKey(sport, lang), JSON.stringify(index), {
      httpMetadata:{ contentType:"application/json; charset=utf-8", cacheControl:"public, max-age=900" },
      customMetadata:{ kind:"sports-live-competition-index", sport, lang, version:"1" },
    });
    return index;
  } catch { return null; }
}

async function persistAndMergeCentralArchive(env: Env, sport: string, lang: string, payload: any) {
  const bucket = env?.USER_DATA_BUCKET;
  if (!bucket) return { ...payload, archiveStorage: { enabled:false, persistent:false, reason:"R2 binding unavailable" } };
  const previous = await readCentralLiveArchive(env, sport, lang);
  const minimizeDarts = (rows: NormalResult[]) => sport === "darts" ? rows.map(({raw: _raw,...row})=>row) : rows;
  const results = mergeCentralResults(minimizeDarts(arr(payload?.results) as NormalResult[]).filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r)), minimizeDarts(previous?.results || []).filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r)));
  const fixtures = withoutFinishedFixtures(mergeCentralFixtures((arr(payload?.fixtures) as NormalMatch[]).filter(r=>belongsToSport(r,sport)), previous?.fixtures || []), results);
  const events = mergeCentralEvents((arr(payload?.events) as NormalEvent[]).filter(r=>belongsToSport(r,sport)), previous?.events || []);
  const doc: CentralLiveArchive = { version:1, sport, lang, updatedAt:new Date().toISOString(), calendarCollectedAt:payload.plan==="calendar" && (arr(payload.fixtures).length||arr(payload.events).length) ? new Date().toISOString() : previous?.calendarCollectedAt, results, fixtures, events };
  try {
    await bucket.put(centralArchiveKey(sport, lang), JSON.stringify(doc), {
      httpMetadata:{ contentType:"application/json; charset=utf-8", cacheControl:"public, max-age=300" },
      customMetadata:{ kind:"sports-live-public", sport, lang, version:"1" },
    });
    const competitionIndex = await persistCentralCompetitionIndex(env, sport, lang, results, fixtures, events);
    return { ...payload, results, fixtures, events, competitionIndex:competitionIndex?.competitions || [], archiveStorage:{ enabled:true, persistent:true, updatedAt:doc.updatedAt, results:results.length, fixtures:fixtures.length, events:events.length, competitions:competitionIndex?.competitions.length || 0 } };
  } catch (error:any) {
    return { ...payload, results, fixtures, events, archiveStorage:{ enabled:true, persistent:false, reason:str(error?.message || error || "R2 write failed") } };
  }
}

function looksLikeNoise(line: string) {
  return /^(image|view all|home|partners|rankings|singles|doubles|live-streams|upcoming tournaments|tournaments in progress|latest results|latest albums)$/i.test(line.trim());
}

function parseItsfEvents(html: string): NormalEvent[] {
  const lines = htmlLines(html);
  const out: NormalEvent[] = [];
  const dateRe = /^(\d{1,2}(?:\s*-\s*\d{1,2})?\s+[A-Za-z]{3,9}(?:\s*'\s*\d{2}|\s+\d{4})?)$/;
  const progressIndex = lines.findIndex((line) => /tournaments in progress/i.test(line));
  const upcomingIndex = lines.findIndex((line) => /upcoming tournaments/i.test(line));
  const latestIndexBoundary = lines.findIndex((line) => /latest results/i.test(line));

  for (let i = 0; i < lines.length - 1 && out.length < 30; i += 1) {
    const line = lines[i];
    if (!dateRe.test(line)) continue;
    let title = "";
    for (let j = i + 1; j < Math.min(lines.length, i + 5); j += 1) {
      const candidate = lines[j];
      if (dateRe.test(candidate)) break;
      if (!looksLikeNoise(candidate) && candidate.length >= 4 && candidate.length <= 120) {
        title = candidate;
        break;
      }
    }
    if (!title) continue;
    const range = parseEnglishDateRange(line);
    const inProgressSection = progressIndex >= 0 && i > progressIndex && (upcomingIndex < 0 || i < upcomingIndex);
    const inUpcomingSection = upcomingIndex >= 0 && i > upcomingIndex && (latestIndexBoundary < 0 || i < latestIndexBoundary);
    const dateStatus = classifyDates(range.start, range.end);
    const status: NormalEvent["status"] = inProgressSection ? "live" : inUpcomingSection ? "upcoming" : dateStatus;
    out.push({
      id: `itsf-${out.length}-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 48)}`,
      title,
      subtitle: inProgressSection ? "Tournoi ITSF / Coral · en cours" : "Tournoi ITSF / Coral",
      startsAt: range.start?.toISOString() || null,
      dateLabel: line,
      status,
      sourceName: "ITSF / Coral",
      sourceUrl: ITSF_HOME,
    });
  }

  const latestIndex = lines.findIndex((line) => /latest results/i.test(line));
  if (latestIndex >= 0) {
    const slice = lines.slice(latestIndex + 1, latestIndex + 80);
    for (let i = 1; i < slice.length && out.filter((row) => row.status === "result").length < 16; i += 1) {
      if (!/winner$/i.test(slice[i])) continue;
      const winnerName = slice[i - 1];
      if (!winnerName || looksLikeNoise(winnerName) || /winner$/i.test(winnerName)) continue;
      let competition = "Dernier résultat ITSF";
      for (let k = i - 2; k >= 0 && k >= i - 10; k -= 1) {
        const candidate = slice[k];
        if (candidate.length > 8 && !looksLikeNoise(candidate) && !/^(PT|ES|FR|DE|US|GB|AT|SK|CZ)$/i.test(candidate)) {
          competition = candidate;
          break;
        }
      }
      out.push({
        id: `itsf-result-${out.length}-${winnerName.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 36)}`,
        title: winnerName,
        subtitle: competition,
        status: "result",
        sourceName: "ITSF / Coral",
        sourceUrl: ITSF_HOME,
        resultLabel: slice[i],
      });
    }
  }

  return uniqEvents(out).slice(0, 48);
}

function parseMolkkyEvents(calendarHtml: string, worldsHtml: string): NormalEvent[] {
  const lines = htmlLines(calendarHtml);
  const out: NormalEvent[] = [];
  const frDate = /(\d{1,2}\s+(?:janv(?:ier)?|févr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|août|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|déc(?:embre)?)\.?\s+20\d{2})/i;

  for (let i = 0; i < lines.length && out.length < 36; i += 1) {
    const line = lines[i];
    const match = line.match(frDate);
    if (!match) continue;
    const dateLabel = match[1];
    let title = line.slice(0, match.index || 0).replace(/^[-•\s]+/, "").trim();
    if (!title && i > 0 && !looksLikeNoise(lines[i - 1])) title = lines[i - 1];
    if (!title || title.length < 3 || title.length > 120) continue;
    const country = line.slice((match.index || 0) + dateLabel.length).replace(/^\s*[|·-]\s*/, "").trim();
    const range = parseFrenchDate(dateLabel);
    out.push({
      id: `molkky-${out.length}-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 42)}`,
      title,
      subtitle: country || "Tournoi Mölkky",
      startsAt: range.start?.toISOString() || null,
      dateLabel,
      status: classifyDates(range.start, range.end),
      sourceName: "Mölkky World",
      sourceUrl: MOLKKY_CALENDAR,
    });
  }

  const worldLines = htmlLines(worldsHtml);
  const championship = worldLines.findIndex((line) => /21\.\s*Mölkky World Championships/i.test(line));
  if (championship >= 0) {
    const slice = worldLines.slice(championship, championship + 45);
    const first = slice.find((line) => /^1\.\s+/.test(line));
    const dateLine = slice.find((line) => /August 2026/i.test(line));
    if (first) {
      out.unshift({
        id: "molkky-worlds-2026-result",
        title: "Mölkky World Championships 2026",
        subtitle: dateLine || "Helsinki · Finlande",
        dateLabel: dateLine || "14 - 16 August 2026",
        status: "result",
        sourceName: "International Mölkky Organisation",
        sourceUrl: MOLKKY_WORLDS,
        resultLabel: first.replace(/^1\.\s*/, "Champion : "),
      });
    }
  }

  return uniqEvents(out).slice(0, 48);
}

function parseFipjpEvents(html: string): NormalEvent[] {
  const text = htmlLines(html).join(" \n ");
  const out: NormalEvent[] = [];
  const worldMatch = text.match(/Men.?s Triples and Precision Shooting World Pétanque Championships live[\s\S]{0,220}?from\s+(\d{1,2})\s+to\s+(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})/i);
  if (worldMatch) {
    const dateLabel = `${worldMatch[1]}-${worldMatch[2]} ${worldMatch[3]} ${worldMatch[4]}`;
    const range = parseEnglishDateRange(dateLabel);
    out.push({
      id: `fipjp-worlds-${worldMatch[4]}`,
      title: "Men’s Triples & Precision Shooting World Championships",
      subtitle: "FIPJP · Khon Kaen, Thailand",
      startsAt: range.start?.toISOString() || null,
      dateLabel,
      status: classifyDates(range.start, range.end),
      sourceName: "FIPJP",
      sourceUrl: FIPJP_HOME,
      watchUrl: "https://www.youtube.com/@FIPJP",
    });
  }
  if (/new official YouTube channel/i.test(text)) {
    out.push({
      id: "fipjp-youtube-live",
      title: "World Pétanque · chaîne officielle",
      subtitle: "Directs et replays FIPJP",
      status: "info",
      sourceName: "FIPJP",
      sourceUrl: FIPJP_HOME,
      watchUrl: "https://www.youtube.com/@FIPJP",
    });
  }
  return uniqEvents(out);
}

async function officialEventOverview(sport: "babyfoot" | "molkky" | "petanque") {
  try {
    if (sport === "babyfoot") {
      const html = await fetchOfficialHtml(ITSF_HOME);
      const events = parseItsfEvents(html);
      return {
        status: 200,
        ttl: 900,
        payload: {
          sport,
          configured: true,
          automaticData: true,
          provider: "itsf_official",
          plan: "public",
          dataAsOf: new Date().toISOString(),
          liveAvailable: false,
          liveReason: "Le flux public ITSF/Coral fournit automatiquement événements et derniers résultats ; les scores point par point restent dans Coral.",
          live: [], fixtures: [], results: [], events,
          warnings: events.length ? [] : ["ITSF accessible mais aucun événement structuré n’a été détecté dans cette réponse."],
        },
      };
    }

    if (sport === "molkky") {
      const [calendarHtml, worldsHtml] = await Promise.all([
        fetchOfficialHtml(MOLKKY_CALENDAR),
        fetchOfficialHtml(MOLKKY_WORLDS),
      ]);
      const events = parseMolkkyEvents(calendarHtml, worldsHtml);
      return {
        status: 200,
        ttl: 1800,
        payload: {
          sport,
          configured: true,
          automaticData: true,
          provider: "molkky_world",
          plan: "public",
          dataAsOf: new Date().toISOString(),
          liveAvailable: false,
          liveReason: "Calendrier Mölkky World et résultats internationaux chargés automatiquement ; le score lancer par lancer n’est pas publié dans un flux public stable.",
          live: [], fixtures: [], results: [], events,
          warnings: events.length ? [] : ["Aucun événement Mölkky structuré détecté dans la réponse officielle."],
        },
      };
    }

    const html = await fetchOfficialHtml(FIPJP_HOME);
    const events = parseFipjpEvents(html);
    return {
      status: 200,
      ttl: 1800,
      payload: {
        sport,
        configured: true,
        automaticData: true,
        provider: "fipjp_official",
        plan: "public",
        dataAsOf: new Date().toISOString(),
        liveAvailable: false,
        liveReason: "Événements et diffusions FIPJP chargés automatiquement ; aucun flux public de score match structuré suffisamment stable n’est exposé actuellement.",
        live: [], fixtures: [], results: [], events,
        warnings: events.length ? [] : ["FIPJP accessible mais aucun événement structuré n’a été détecté dans cette réponse."],
      },
    };
  } catch (error: any) {
    return {
      status: 200,
      ttl: 300,
      payload: {
        sport,
        configured: false,
        automaticData: false,
        provider: sport === "babyfoot" ? "itsf_official" : sport === "molkky" ? "molkky_world" : "fipjp_official",
        plan: "public",
        dataAsOf: null,
        liveAvailable: false,
        liveReason: "Source officielle temporairement indisponible.",
        live: [], fixtures: [], results: [], events: [],
        warnings: [`Source officielle ${sport} indisponible : ${str(error?.message || error)}`],
      },
    };
  }
}



type IntelligenceKind = "news" | "result" | "live" | "upcoming";
type IntelligenceScope = "local" | "regional" | "world";
type IntelligenceNews = {
  id: string;
  title: string;
  summary?: string | null;
  publishedAt?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  imageUrl?: string | null;
  kind: IntelligenceKind;
  resultLabel?: string | null;
  scope?: IntelligenceScope;
  scopeLabel?: string | null;
};

const INTELLIGENCE_SPECS: Record<string, { label: string; query: string; domains: string[] }> = {
  darts: {
    label: "darts / fléchettes",
    query: "darts PDC WDF results scores tournament",
    domains: ["pdc.tv", "dartswdf.com", "dartconnect.com", "modussuperseries.com", "ffdarts.fr"],
  },
  pingpong: {
    label: "table tennis / ping-pong",
    query: "table tennis WTT ITTF results scores",
    domains: ["worldtabletennis.com", "ittf.com", "fftt.com"],
  },
  petanque: {
    label: "pétanque",
    query: "petanque pétanque FIPJP results championnat résultats",
    domains: ["fipjp.org", "ffpjp.org"],
  },
  babyfoot: {
    label: "table soccer / baby-foot",
    query: "table soccer ITSF results foosball tournament",
    domains: ["tablesoccer.org"],
  },
  molkky: {
    label: "Mölkky",
    query: "Molkky Mölkky tournament results world championship",
    domains: ["molkky.world", "international-molkky.org"],
  },
  foot: {
    label: "football / soccer",
    query: "football soccer results scores fixtures championships",
    domains: ["fifa.com", "uefa.com", "lequipe.fr", "bbc.com", "skysports.com", "espn.com", "football-data.org", "thesportsdb.com"],
  },
  padel: {
    label: "padel",
    query: "padel FIP Premier Padel results scores tournament",
    domains: ["padelfip.com", "premierpadel.com", "fft.fr"],
  },
  badminton: {
    label: "badminton",
    query: "badminton BWF results scores tournament",
    domains: ["bwfbadminton.com", "ffbad.org"],
  },
  cornhole: {
    label: "cornhole",
    query: "cornhole ACL ACO results scores tournament",
    domains: ["iplayacl.com", "americancornhole.com", "ofch.fr"],
  },
  axethrowing: { label:"axe throwing / lancer de haches", query:"axe throwing sport WATL IATF championship", domains:["worldaxethrowingleague.com","internationalaxethrowingfederation.com"] },
  running: { label:"running / athlétisme", query:"running marathon athletics trail running", domains:["worldathletics.org","athle.fr"] },
  fit: { label:"fitness / fitness fonctionnel", query:"fitness crossfit hyrox competition", domains:["if3.fit","hyrox.com"] },
  tossit: { label:"TOSSIT", query:"TOSSIT game tournament compétition", domains:["tossit.game"] },
  dicegame: { label:"dice games / jeux de dés", query:"dice game tournament Yahtzee jeux de dés", domains:[] },
  bowling: {
    label: "bowling",
    query: "bowling IBF PBA results scores tournament",
    domains: ["bowling.sport", "pba.com", "ffbsq.fr"],
  },
  archery: { label:"archery / tir à l'arc", query:"archery results scores tournament World Archery Ianseo", domains:["worldarchery.sport","ianseo.net","ffta.fr"] },
  pickleball: { label:"pickleball", query:"pickleball PPA APP results scores tournament amateur", domains:["ppatour.com","theapp.global","usapickleball.org"] },
  frisbee: { label:"ultimate frisbee / flying disc", query:"ultimate frisbee WFDF results scores tournament", domains:["wfdf.sport","usaultimate.org"] },
  billiards: { label:"billiards / pool / carom", query:"billiards pool WPA UMB results scores tournament", domains:["wpapool.com","umb-carom.org","matchroompool.com"] },
  basket: { label:"basketball", query:"basketball FIBA NBA EuroLeague results scores amateur", domains:["fiba.basketball","nba.com","euroleaguebasketball.net","ffbb.com"] },
  rugby: { label:"rugby", query:"rugby World Rugby Six Nations Top 14 results scores amateur", domains:["world.rugby","sixnationsrugby.com","epcrugby.com","lnr.fr"] },
  volleyball: { label:"volleyball", query:"volleyball FIVB CEV results scores amateur", domains:["volleyballworld.com","cev.eu","ffvolley.org"] },
  tennis: { label:"tennis", query:"tennis ATP WTA ITF results scores tournament amateur clubs", domains:["atptour.com","wtatennis.com","itftennis.com","fft.fr","tenup.fft.fr"] },
  chess: { label:"chess / échecs", query:"chess FIDE results tournament pairings amateur", domains:["fide.com","chess-results.com","lichess.org"] },
  esports: { label:"esports", query:"esports results matches tournament ESL Liquipedia", domains:["esl.com","liquipedia.net"] },
};


const SPORT_SOURCE_DOMAINS: Record<string, string[]> = {
  darts: ["pdc.tv", "dartswdf.com", "modussuperseries.com", "dartconnect.com", "leaderboard.dartconnect.com", "dartsdatabase.co.uk", "idarts.nl", "mastercaller.com", "allthingsdarts.dartscores.co.uk", "dartsinfo.co.uk", "dartsnews.com", "live-darts.com", "flechettes.info", "ffdarts.fr", "ddv-online.de", "ndbdarts.nl", "dartsbelgium.be", "champdarts.com", "adodarts.com", "dartscanada.com", "dartsaustralia.com", "dartsnz.nz", "pdcnordic.tv", "bedarts.be", "jsfd.or.jp", "japan-darts.com", "darts.or.jp"],
  pingpong: ["ittf.com", "worldtabletennis.com", "ettu.org", "fftt.com", "tabletennisengland.co.uk", "tournamentsoftware.com", "tabletennis-tournaments.com", "ttwrating.com", "mysetmatch.com"],
  petanque: ["fipjp.org", "ffpjp.org", "compet.ffpjp.org", "boulistenaute.com", "petanqueland.com", "cep-petanque.com", "loeildubouliste.fr"],
  babyfoot: ["tablesoccer.org", "ffbabyfoot.fr", "foosball.com", "foos-app.com", "lets-foos.com"],
  molkky: ["molkky.world", "international-molkky.org", "ff-molkky.fr", "molkkify.app", "molkky-hub.com", "molkky.jp", "molkky.cz", "moelkky.de"],
  foot: ["fifa.com", "uefa.com", "conmebol.com", "concacaf.com", "the-afc.com", "cafonline.com", "oceaniafootball.com", "ligue1.com", "fff.fr", "premierleague.com", "efl.com", "thenationalleague.org.uk", "fulltime.thefa.com", "spfl.co.uk", "slfl.co.uk", "knvb.nl", "rbfa.be", "fpf.pt", "laliga.com", "rfef.es", "marcadores.rfef.es", "bundesliga.com", "dfb.de", "fussball.de", "legaseriea.it", "lnd.it", "tuttocampo.it", "fai.ie", "aleagues.com.au", "footballaustralia.com.au", "ussoccer.com", "uslsoccer.com", "canadasoccer.com", "cbf.com.br", "ligaprofesional.ar", "afa.com.ar", "jleague.co", "kleague.com", "indiansuperleague.com", "the-aiff.com", "spl.com.sa", "trsuperlig.com", "psl.co.za", "soccerway.com", "sofascore.com", "flashscore.com", "transfermarkt.com", "worldfootball.net", "espn.com", "skysports.com", "lequipe.fr", "kicker.de", "marca.com", "gazzetta.it", "liguesdefoot.fr", "rsssf.org"],
  archery:["worldarchery.sport","ianseo.net","ffta.fr","wam.mx"],
  pickleball:["ppatour.com","theapp.global","usapickleball.org","pickleball.com","gpapickleball.org"],
  frisbee:["wfdf.sport","usaultimate.org","ultimatefederation.eu","ultimatestats.org"],
  billiards:["wpapool.com","umb-carom.org","matchroompool.com"],
  basket:["fiba.basketball","nba.com","euroleaguebasketball.net","ffbb.com","feuille-de-match.fr"],
  rugby:["world.rugby","sixnationsrugby.com","epcrugby.com","lnr.fr","rugbyamateur.fr"],
  volleyball:["volleyballworld.com","cev.eu","ffvolley.org"],
  tennis:["atptour.com","wtatennis.com","itftennis.com","tenup.fft.fr"],
  chess:["fide.com","chess-results.com","lichess.org"],
  esports:["esl.com","liquipedia.net"],
  padel: ["padelfip.com", "premierpadel.com", "fft.fr", "padelmagazine.fr", "padelmanager.com", "padelscore.org", "tournamentsoftware.com", "padelmatchs.fr", "mypadel-home.com", "pista.cloud", "padellisting.com", "padeli.com"],
  badminton: ["bwfbadminton.com", "bwf.tournamentsoftware.com", "tournamentsoftware.com", "badmintoneurope.com", "ffbad.org", "ffbad.tournamentsoftware.com", "badmintonengland.co.uk"],
  cornhole: ["iplayacl.com", "americancornhole.com", "scoreholio.com", "cornholeplayers.com", "ofch.fr"],
  bowling: ["pba.com", "bowling.sport", "etbf.eu", "bowl.com", "lanetalk.com", "bowlingresults.info", "leaguesecretary.com", "ffbsq.org", "ffbsq.fr"],
  running: ["worldathletics.org", "athle.fr"],
  fit: ["if3.fit", "federationfitnessfonctionnel.fr"],
  tossit: ["tossit.game"],
  dicegame: ["multisports-scoring.pages.dev"],

};

SPORT_SOURCE_DOMAINS.esports.push("hltv.org","vlr.gg","faceit.com","challengermode.com","start.gg","battlefy.com","toornament.com","gosugamers.net");
SPORT_SOURCE_DOMAINS.basket.push("championsleague.basketball","lnb.fr","ncaa.com","eurobasket.com");
SPORT_SOURCE_DOMAINS.rugby.push("unitedrugby.com","premiershiprugby.com","rugbyeurope.eu","competitions.ffr.fr","super.rugby","majorleague.rugby","sarugby.co.za");
SPORT_SOURCE_DOMAINS.volleyball.push("legavolley.it","plusliga.pl","svleague.jp","volleybox.net");
SPORT_SOURCE_DOMAINS.tennis.push("tenniseurope.org","usta.com","competitions.lta.org.uk","tennis.com.au");
SPORT_SOURCE_DOMAINS.chess.push("chess.com","chessmanager.com");
SPORT_SOURCE_DOMAINS.billiards.push("epbf.com","azbilliards.com","kozoom.com","ultimatepoolgroup.com");
SPORT_SOURCE_DOMAINS.archery.push("archerygb.org","usarchery.org","archeryeurope.org");
SPORT_SOURCE_DOMAINS.pickleball.push("dupr.com","pickleballbrackets.com");
SPORT_SOURCE_DOMAINS.frisbee.push("ukultimate.com","ultiworld.com");

function competitionMetaFor(sport: string, competition?: string | null, sourceName?: string | null, sourceUrl?: string | null): CompetitionMeta {
  const raw = `${competition || ""} ${sourceName || ""} ${sourceUrl || ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, " ");
  const meta: CompetitionMeta = { family:"other", level:"mixed" };
  const countryPatterns: Array<[RegExp,string,string,string]> = [
    [/france|ligue 1|ligue 2|fff|national 2|national 3|\br1\b|\br2\b|\br3\b|laurafoot/,"FR","France","Europe"],
    [/england|premier league|championship|league one|league two|fa full|national league|thefa/,"GB","Angleterre","Europe"],
    [/scotland|spfl|highland|lowland/,"GB","Écosse","Europe"], [/wales|cymru/,"GB","Pays de Galles","Europe"],
    [/ireland|fai\b|league of ireland/,"IE","Irlande","Europe"], [/spain|laliga|rfef|primera federacion|segunda federacion/,"ES","Espagne","Europe"],
    [/germany|bundesliga|dfb|fussball|regionalliga|oberliga/,"DE","Allemagne","Europe"], [/italy|serie a|serie b|serie c|serie d|lnd|eccellenza|promozione/,"IT","Italie","Europe"],
    [/portugal|liga portugal|fpf|campeonato de portugal/,"PT","Portugal","Europe"], [/netherlands|eredivisie|knvb|voetbal/,"NL","Pays-Bas","Europe"],
    [/belgium|belgie|belgique|rbfa|jupiler/,"BE","Belgique","Europe"], [/brazil|brasil|brasileirao|cbf/,"BR","Brésil","Amérique du Sud"],
    [/argentina|afa\b|primera nacional/,"AR","Argentine","Amérique du Sud"], [/usa|united states|mls|usl|npsl|ussoccer/,"US","États-Unis","Amérique du Nord"],
    [/canada|cpl|league1 canada|ndfc/,"CA","Canada","Amérique du Nord"], [/japan|j league|jfl|jda|jdo|jsfd|darts\.or\.jp|japan-darts/,"JP","Japon","Asie"], [/korea|k league/,"KR","Corée du Sud","Asie"],
    [/philippines|ndfp/,"PH","Philippines","Asie"], [/india|darts federation of india/,"IN","Inde","Asie"],
    [/south africa|saodc|onlinedarts\.co\.za/,"ZA","Afrique du Sud","Afrique"], [/brazil|brasil|obdardos|organiza.*brasileira/,"BR","Brésil","Amérique du Sud"],
    [/american darts organization|adodarts|\bado\b/,"US","États-Unis","Amérique du Nord"],
    [/australia|a league|npl/,"AU","Australie","Océanie"], [/new zealand|nz football|dartsnz/,"NZ","Nouvelle-Zélande","Océanie"],
  ];
  for (const [re, code, name, continent] of countryPatterns) if (re.test(raw)) { meta.countryCode=code; meta.countryName=name; meta.continent=continent; meta.regionLabel=name; break; }
  if (/world cup|world championship|fifa|wdf world|world masters/.test(raw)) { meta.family="world"; meta.level="elite"; meta.regionLabel="Monde"; meta.continent="Monde"; }
  if (/uefa|champions league|europa league|conference league|euro\b|conmebol|libertadores|sudamericana|concacaf|afc|caf|ofc|asian cup|copa america|six nations|cev|euroleague/.test(raw)) { meta.family="continental"; meta.level="elite"; if (!meta.regionLabel) meta.regionLabel=/afc|asian/.test(raw)?"Asie":/caf/.test(raw)?"Afrique":/ofc/.test(raw)?"Océanie":/conmebol|libertadores|sudamericana|copa america/.test(raw)?"Amérique du Sud":/concacaf/.test(raw)?"Amérique du Nord / Caraïbes":"Europe"; }
  if (/national team|nations league|euro\b|world cup|copa america|gold cup|asian cup|can\b|qualif/.test(raw)) meta.family="national_teams";
  if (/cup|coupe|copa del rey|fa cup|dfb pokal|coppa|open cup/.test(raw) && meta.family === "other") meta.family="domestic_cup";
  if (/women|women's|feminin|feminine|femminile|frauen|dam|wsl|liga f/.test(raw)) meta.gender="women";
  else if (/mixed|mixte/.test(raw)) meta.gender="mixed";
  if (/u(?:1[3-9]|2[0-3])|under[- ]?(?:1[3-9]|2[0-3])|youth|junior|jeunes|juvenil/.test(raw)) { const m=raw.match(/u(?:1[3-9]|2[0-3])|under[- ]?(?:1[3-9]|2[0-3])/); meta.age=m?.[0]?.toUpperCase() || "Jeunes"; meta.family="youth"; }
  if (sport === "darts") {
    // Professional and grassroots events must not all be labelled "mixed".
    if (/dartup|open de comite|championnat departemental|ligue amateur|club tournament/.test(raw)) {
      // Club competitions can be held in any country.
      meta.family = "amateur"; meta.level = "grassroots";
    } else if (/adc\b|vault|darts atlas/.test(raw)) {
      meta.family = "amateur"; meta.level = "grassroots"; meta.tier = "ADC / VAULT";
    } else if (/ukda|county darts|county championship/.test(raw)) {
      meta.family = "regional"; meta.level = "amateur";
      meta.regionLabel = "Royaume-Uni · counties";
    } else if (/pdc asian tour|pdc asia|asian tour/.test(raw)) {
      meta.family = "continental"; meta.level = "semi_pro"; meta.regionLabel = "Asie";
    } else if (/pdc nordic|nordic.*baltic|cdc|championship darts corporation/.test(raw)) {
      meta.family = "regional"; meta.level = "semi_pro";
    } else if (/challenge tour|development tour|women.?s series|q school|qualif/.test(raw)) {
      meta.family = "regional"; meta.level = "semi_pro"; meta.tier = "PDC · circuits secondaires";
    } else if (/modus super series/.test(raw)) {
      meta.family = "regional"; meta.level = "semi_pro"; meta.tier = "MODUS";
    } else if (/wdf (silver|bronze)|wdf.*(youth|junior)/.test(raw)) {
      meta.family = "regional"; meta.level = "amateur";
    } else if (/wdf (platinum|gold)|players championship|european tour|pdc pro tour|premier league darts/.test(raw)) {
      meta.family = "continental"; meta.level = "pro";
    }
    if (/women|feminine|feminin/.test(raw)) meta.gender = "women";
    if (/junior|youth|under.?2[13]|\bu(?:18|21|23)\b/.test(raw)) { meta.family = "youth"; meta.age = "Jeunes"; }
  }
  if (sport === "foot") {
    if (/ligue 1|premier league|laliga|bundesliga|serie a|eredivisie|primeira liga|j1|k league 1|a league/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D1"; }
    else if (/ligue 2|championship|serie b|2 bundesliga|segunda division|j2|k league 2/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D2"; }
    else if (/national 1|national\b|league one|serie c|3 liga|primera federacion|j3/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="D3"; }
    else if (/national 2|league two|serie d|regionalliga|segunda federacion/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="D4"; }
    else if (/national 3|oberliga|tercera federacion/.test(raw)) { meta.family="domestic_league"; meta.level="amateur"; meta.tier="D5"; }
    else if (/\br1\b|regional 1|regional 1|eccellenza|verbandsliga/.test(raw)) { meta.family="regional"; meta.level="amateur"; meta.tier="R1"; }
    else if (/\br2\b|regional 2|promozione|landesliga/.test(raw)) { meta.family="regional"; meta.level="amateur"; meta.tier="R2"; }
    else if (/\br3\b|regional 3|bezirksliga/.test(raw)) { meta.family="regional"; meta.level="amateur"; meta.tier="R3"; }
    else if (/district|county|kreis|grassroots|sunday league|provincial|departemental|departmental/.test(raw)) { meta.family="amateur"; meta.level="grassroots"; meta.tier="District / Local"; }
    else if (meta.family === "other") meta.family="domestic_league";
  }
  if (sport === "rugby") {
    if (/top 14/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D1"; }
    else if (/pro d2/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D2"; }
    else if (/nationale 2/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="D4"; }
    else if (/nationale\b/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="D3"; }
    else if (/federale 1|fédérale 1/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="Fédérale 1"; }
    else if (/federale 2|fédérale 2/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="Fédérale 2"; }
    else if (/federale 3|fédérale 3/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="Fédérale 3"; }
    else if (/regionale|régionale/.test(raw)) { meta.family="regional"; meta.level="grassroots"; meta.tier=(raw.match(/(?:regionale|régionale)\s*([123])/i)?.[1] ? `R${raw.match(/(?:regionale|régionale)\s*([123])/i)?.[1]}` : "Régional"); }
  }
  if (sport === "basket") {
    if (/nba|euroleague/.test(raw)) { meta.family="domestic_league"; meta.level="elite"; meta.tier=/nba/.test(raw)?"NBA":"EuroLeague"; }
    else if (/betclic elite|pro a/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D1"; }
    else if (/pro b/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D2"; }
    else if (/nm1|nationale masculine 1/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="NM1"; }
    else if (/nm2|nationale masculine 2/.test(raw)) { meta.family="domestic_league"; meta.level="amateur"; meta.tier="NM2"; }
    else if (/nm3|nationale masculine 3/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="NM3"; }
    else if (/regional|régional|departemental|départemental/.test(raw)) { meta.family="regional"; meta.level="grassroots"; meta.tier=/depart/.test(raw)?"Départemental":"Régional"; }
  }
  if (sport === "volleyball") {
    if (/ligue a|spikeleague/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D1"; }
    else if (/ligue b/.test(raw)) { meta.family="domestic_league"; meta.level="pro"; meta.tier="D2"; }
    else if (/elite/.test(raw)) { meta.family="domestic_league"; meta.level="semi_pro"; meta.tier="Élite"; }
    else if (/nationale 2/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="N2"; }
    else if (/nationale 3/.test(raw)) { meta.family="amateur"; meta.level="amateur"; meta.tier="N3"; }
    else if (/regional|régional/.test(raw)) { meta.family="regional"; meta.level="grassroots"; meta.tier="Régional"; }
  }
  if (["tennis","padel","badminton","pingpong","archery","pickleball","frisbee","chess"].includes(sport)) {
    if (/world|masters|grand slam|world tour|world cup|championship/.test(raw) && meta.level === "mixed") meta.level="elite";
    if (/challenger|future|futures|itf|bronze|silver|semi-pro|semi pro/.test(raw)) meta.level="semi_pro";
    if (/club|regional|régional|departemental|départemental|amateur|local/.test(raw)) { meta.level="amateur"; if (meta.family === "other") meta.family="amateur"; }
  }
  return mergeCompetitionLogoMeta(meta, sport, competition, sourceName, sourceUrl);
}

function applyCompetitionMeta<T extends { competition?: string | null; sourceName?: string | null; sourceUrl?: string | null; competitionMeta?: CompetitionMeta | null }>(sport: string, rows: T[]): T[] {
  return rows.map((row) => ({ ...row, competitionMeta: row.competitionMeta || competitionMetaFor(sport, row.competition, row.sourceName, row.sourceUrl) }));
}

const MEDIA_DOMAINS_BY_LANG: Record<string, string[]> = {
  fr: ["lequipe.fr", "eurosport.fr", "rmcsport.bfmtv.com"],
  en: ["espn.com", "skysports.com", "sports.yahoo.com"],
  es: ["marca.com", "as.com", "mundodeportivo.com"],
  de: ["sport1.de", "eurosport.de", "kicker.de"],
  it: ["gazzetta.it", "eurosport.it", "corrieredellosport.it"],
  nl: ["nos.nl", "sportnieuws.nl", "ad.nl"],
  pt: ["abola.pt", "record.pt", "ojogo.pt"],
  pl: ["sport.pl", "przegladsportowy.onet.pl", "tvpsport.pl"],
  da: ["dr.dk", "tv2.dk", "bold.dk"],
  no: ["nrk.no", "tv2.no", "vg.no"],
  sv: ["svt.se", "aftonbladet.se", "expressen.se"],
  is: ["visir.is", "mbl.is"],
  cs: ["sport.cz", "idnes.cz", "ceskatelevize.cz"],
  ro: ["gsp.ro", "digisport.ro", "prosport.ro"],
  sr: ["sportklub.n1info.rs", "mozzartsport.com"],
  hr: ["sportske.jutarnji.hr", "gol.dnevnik.hr"],
  ru: ["championat.com", "sports.ru"],
  tr: ["ntvspor.net", "fanatik.com.tr", "trtspor.com.tr"],
  ar: ["kooora.com", "beinsports.com", "alarabiya.net"],
  hi: ["sportsstar.thehindu.com", "timesofindia.indiatimes.com"],
  ja: ["sports.yahoo.co.jp", "number.bunshun.jp", "nikkansports.com"],
  zh: ["sports.sina.com.cn", "sports.qq.com", "163.com"],
};

const DIRECT_EDITORIAL_PAGES: Record<string, Array<{ url: string; sourceName: string; scope: IntelligenceScope; scopeLabel: string }>> = {
  darts: [
    { url: "https://www.pdc.tv/news", sourceName: "PDC", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.pdc.tv/calendar/", sourceName: "PDC Calendar", scope: "world", scopeLabel: "Monde" },
    { url: "https://dartswdf.com/news", sourceName: "WDF", scope: "world", scopeLabel: "Monde" },
    { url: "https://dartswdf.com/calendar", sourceName: "WDF Calendar", scope: "world", scopeLabel: "Monde" },
    { url: "https://modussuperseries.com/results", sourceName: "MODUS", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.dartconnect.com/fans/", sourceName: "DartConnect", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.dartsnews.com/", sourceName: "DartsNews", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.live-darts.com/", sourceName: "Live Darts", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.flechettes.info/", sourceName: "Flechettes.info", scope: "local", scopeLabel: "FR" },
    { url: "https://dartsinfo.co.uk/", sourceName: "DartsInfo", scope: "regional", scopeLabel: "UK & Europe" },
    { url: "https://dartsnz.nz/results/", sourceName: "Darts New Zealand", scope: "regional", scopeLabel: "Océanie" },
    { url: "https://www.dartsaustralia.com/", sourceName: "Darts Australia", scope: "regional", scopeLabel: "Océanie" },
    { url: "https://www.ffdarts.fr/category/resultat/", sourceName: "FFDarts Résultats", scope: "local", scopeLabel: "France" },
    { url: "https://champdarts.com/news/", sourceName: "CDC", scope: "regional", scopeLabel: "Amérique du Nord / Caraïbes" },
    { url: "https://champdarts.com/blog/blog-single-author-full/", sourceName: "CDC Résultats", scope: "regional", scopeLabel: "Amérique du Nord / Caraïbes" },
    { url: "https://leaderboard.dartconnect.com/", sourceName: "DartConnect Leaderboards", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.live-darts.com/pdc-darts-news/", sourceName: "LiveDarts PDC", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.live-darts.com/pdc-darts-news/european-tour/", sourceName: "LiveDarts European Tour", scope: "regional", scopeLabel: "Europe" },
    { url: "https://pdc-nordic.tv/", sourceName: "PDC Nordic & Baltic", scope: "regional", scopeLabel: "Nordique / Baltique" },
    { url: "https://bedarts.be/startpagina/nieuws/", sourceName: "BeDarts", scope: "regional", scopeLabel: "Benelux" },
    { url: "https://jsfd.or.jp/", sourceName: "JSFD", scope: "regional", scopeLabel: "Japon / Asie" },
    { url: "https://japan-darts.com/", sourceName: "JDO", scope: "regional", scopeLabel: "Japon / Asie" },
    { url: "https://www.darts.or.jp/news/?page=0", sourceName: "Japan Darts Association", scope: "regional", scopeLabel: "Japon / Asie" },
    { url: "https://allthingsdarts.dartscores.co.uk/results", sourceName: "All Things Darts", scope: "world", scopeLabel: "PDC / Monde" },
    { url: "https://allthingsdarts.dartscores.co.uk/past-tournaments", sourceName: "All Things Darts Archive", scope: "world", scopeLabel: "PDC / Monde" },
    { url: "https://www.dartsdatabase.co.uk/", sourceName: "The Darts Database", scope: "world", scopeLabel: "PDC / WDF / Monde" },
    { url: "https://www.englanddarts.co.uk/darts/", sourceName: "England Darts", scope: "regional", scopeLabel: "Angleterre" },
    { url: "https://www.sdadarts.com/", sourceName: "Scottish Darts Association", scope: "regional", scopeLabel: "Écosse" },
    { url: "https://welshdarts.wales/", sourceName: "Welsh Darts Organisation", scope: "regional", scopeLabel: "Pays de Galles" },
    { url: "https://www.ndfc.ca/", sourceName: "NDFC Canada", scope: "regional", scopeLabel: "Canada" },
    { url: "https://www.ndbdarts.nl/", sourceName: "Nederlandse Darts Bond", scope: "regional", scopeLabel: "Pays-Bas / Benelux" },
    { url: "https://ddv-online.de/", sourceName: "Deutscher Dart-Verband", scope: "regional", scopeLabel: "Allemagne / DACH" },
    { url: "https://stats.idarts.nl/Dashboard/Home", sourceName: "iDarts", scope: "world", scopeLabel: "Monde / database" },
    { url: "https://mastercaller.com/", sourceName: "Mastercaller", scope: "world", scopeLabel: "Monde / database" },
    { url: "https://www.adodarts.com/ado-results/", sourceName: "American Darts Organization", scope: "regional", scopeLabel: "USA / national / amateur" },
    { url: "https://www.adodarts.com/calendar/", sourceName: "ADO Calendar", scope: "regional", scopeLabel: "USA / qualifiers / amateur" },
    { url: "https://www.dartsatlas.com/tournaments/search", sourceName: "Darts Atlas", scope: "world", scopeLabel: "Monde / ADC / amateur" },
    { url: "https://www.dartsrec.com/tournaments?year=2026", sourceName: "DartsRec", scope: "world", scopeLabel: "PDC / archive" },
    { url: "https://www.darts.or.jp/sokuhou/", sourceName: "Japan Darts Association", scope: "regional", scopeLabel: "Japon / national / régional" },
    { url: "https://ndfpdarts.com/", sourceName: "NDFP Philippines", scope: "regional", scopeLabel: "Philippines / national / régional" },
    { url: "https://dartsfederationofindia.com/tournaments-hub/", sourceName: "Darts Federation of India", scope: "regional", scopeLabel: "Inde / national / États" },
    { url: "https://www.obdardos.com.br/", sourceName: "OBD Brasil", scope: "regional", scopeLabel: "Brésil / national / divisions" },
    { url: "https://www.saodc.co.za/", sourceName: "SAODC", scope: "regional", scopeLabel: "Afrique du Sud / divisions" },
    { url: "https://www.onlinedarts.co.za/", sourceName: "Online Darts ZA", scope: "world", scopeLabel: "Online / Afrique / amateur" },
    { url: "https://www.darts.fi/", sourceName: "Suomen Dartsliitto", scope: "regional", scopeLabel: "Finlande / national" },
    { url: "https://dart.se/", sourceName: "Svenska Dartförbundet", scope: "regional", scopeLabel: "Suède / national" },
    { url: "https://darts.ch/", sourceName: "Swiss Darts Association", scope: "regional", scopeLabel: "Suisse / national" },
    { url: "https://www.darts.ee/", sourceName: "Estonian Darts Federation", scope: "regional", scopeLabel: "Estonie / national" },
    { url: "https://dartfo.com/", sourceName: "Faroe Islands Darts", scope: "regional", scopeLabel: "Îles Féroé / national" },
  ],
  pingpong: [
    { url: "https://www.ittf.com/news/", sourceName: "ITTF", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.ittf.com/2026-events-calendar/", sourceName: "ITTF Calendar", scope: "world", scopeLabel: "Monde" },
    { url: "https://worldtabletennis.com/", sourceName: "World Table Tennis", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.ettu.org/en/n/news/", sourceName: "ETTU", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.ettu.org/en/events/", sourceName: "ETTU Events", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.fftt.com/actualites/", sourceName: "FFTT", scope: "local", scopeLabel: "FR" },
    { url: "https://www.fftt.com/competition/", sourceName: "FFTT Compétitions", scope: "local", scopeLabel: "FR" },
    { url: "https://www.tabletennisengland.co.uk/news/", sourceName: "Table Tennis England", scope: "regional", scopeLabel: "UK" },
    { url: "https://www.tabletennisengland.co.uk/leagues-and-counties/tt-leagues/", sourceName: "TT Leagues", scope: "regional", scopeLabel: "UK / clubs" },
    { url: "https://tabletennis-tournaments.com/tournaments/", sourceName: "TT Tournaments", scope: "regional", scopeLabel: "Europe / amateur" },
    { url: "https://ttwrating.com/en", sourceName: "TTWRating", scope: "regional", scopeLabel: "Europe de l’Est / amateur" },
    { url: "https://mysetmatch.com/", sourceName: "MySetMatch", scope: "world", scopeLabel: "Clubs / amateur" },
    { url: "https://www.tournamentsoftware.com/", sourceName: "Tournament Software", scope: "world", scopeLabel: "Tournois / Monde" },
  ],
  petanque: [
    { url: "https://fipjp.org/index.php/fr/", sourceName: "FIPJP", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.cep-petanque.com/", sourceName: "CEP Pétanque", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.ffpjp.org/", sourceName: "FFPJP", scope: "local", scopeLabel: "FR" },
    { url: "https://compet.ffpjp.org/", sourceName: "FFPJP Compétitions", scope: "local", scopeLabel: "FR" },
    { url: "https://www.petanqueland.fr/officiels-petanque/", sourceName: "PetanqueLand", scope: "local", scopeLabel: "Francophonie" },
    { url: "https://www.loeildubouliste.fr/competitions", sourceName: "L’Œil du Bouliste", scope: "local", scopeLabel: "Francophonie" },
    { url: "https://www.boulistenaute.com/", sourceName: "Boulistenaute", scope: "local", scopeLabel: "Francophonie" },
    { url: "https://www.petanqueland.fr/", sourceName: "PétanqueLand", scope: "local", scopeLabel: "France / clubs" },
  ],
  babyfoot: [
    { url: "https://www.tablesoccer.org/", sourceName: "ITSF", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.ffbabyfoot.fr/", sourceName: "FFBabyFoot", scope: "local", scopeLabel: "FR" },
    { url: "https://www.foosball.com/", sourceName: "Foosball USA", scope: "regional", scopeLabel: "Amérique du Nord" },
    { url: "https://www.foos-app.com/tournaments", sourceName: "Foos App", scope: "world", scopeLabel: "Clubs / amateur" },
    { url: "https://lets-foos.com/", sourceName: "Lets Foos", scope: "regional", scopeLabel: "Europe / clubs" },
  ],
  molkky: [
    { url: "https://www.molkky.world/fr", sourceName: "Mölkky World", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.molkky.world/fr/tournois/", sourceName: "Mölkky World", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.international-molkky.org/world-championships", sourceName: "International Mölkky", scope: "world", scopeLabel: "Monde" },
    { url: "https://ac.molkkify.app/results", sourceName: "Molkkify Results", scope: "world", scopeLabel: "Monde" },
    { url: "https://ff-molkky.fr/partout-dans-le-monde/", sourceName: "FF Mölkky International", scope: "regional", scopeLabel: "Europe / Monde" },
    { url: "https://www.ff-molkky.fr/", sourceName: "FF Mölkky", scope: "local", scopeLabel: "FR" },
    { url: "https://molkky-hub.com/event/tournament", sourceName: "Mölkky Hub", scope: "regional", scopeLabel: "Japon / clubs" },
    { url: "https://molkky.jp/tournament/", sourceName: "Japan Mölkky Association", scope: "regional", scopeLabel: "Japon" },
    { url: "https://www.molkky.cz/", sourceName: "Mölkky Czech", scope: "regional", scopeLabel: "Tchéquie" },
    { url: "https://www.moelkky.de/turniere", sourceName: "Mölkky Deutschland", scope: "regional", scopeLabel: "Allemagne" },
  ],
  foot: [
    { url: "https://www.liguesdefoot.fr/championnats/", sourceName: "LiguesDeFoot", scope: "local", scopeLabel: "France / régional / district" },
    { url: "https://www.rsssf.org/results-eur.html", sourceName: "RSSSF Europe", scope: "world", scopeLabel: "Europe / lower leagues" },
    { url: "https://www.uefa.com/uefachampionsleague/fixtures-results/", sourceName: "UEFA Champions League", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.uefa.com/uefaeuropaleague/fixtures-results/", sourceName: "UEFA Europa League", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.fifa.com/en/tournaments", sourceName: "FIFA", scope: "world", scopeLabel: "Monde" },
    { url: "https://ligue1.com/", sourceName: "Ligue 1", scope: "local", scopeLabel: "France" },
    { url: "https://www.fff.fr/competition", sourceName: "FFF Compétitions", scope: "local", scopeLabel: "France / fédéral" },
    { url: "https://laurafoot.fff.fr/competitions/", sourceName: "LAuRAFoot", scope: "local", scopeLabel: "France / régional" },
    { url: "https://fulltime.thefa.com/", sourceName: "FA Full-Time", scope: "regional", scopeLabel: "Angleterre / grassroots" },
    { url: "https://www.thefa.com/competitions/grassroots", sourceName: "The FA Grassroots", scope: "regional", scopeLabel: "Angleterre / grassroots" },
    { url: "https://www.fussball.de/homepage", sourceName: "FUSSBALL.DE", scope: "regional", scopeLabel: "Allemagne / amateur" },
    { url: "https://www.tuttocampo.it/Italia/Dilettanti", sourceName: "Tuttocampo Dilettanti", scope: "regional", scopeLabel: "Italie / amateur" },
    { url: "https://www.lnd.it/", sourceName: "LND", scope: "regional", scopeLabel: "Italie / amateur" },
    { url: "https://rfef.es/", sourceName: "RFEF", scope: "regional", scopeLabel: "Espagne" },
    { url: "https://www.futbol-regional.es/", sourceName: "Fútbol Regional", scope: "regional", scopeLabel: "Espagne / amateur" },
    { url: "https://www.soccerway.com/matches/", sourceName: "Soccerway", scope: "world", scopeLabel: "Monde / divisions" },
    { url: "https://www.sofascore.com/football", sourceName: "Sofascore", scope: "world", scopeLabel: "Monde / divisions" },
    { url: "https://www.flashscore.com/football/", sourceName: "Flashscore", scope: "world", scopeLabel: "Monde / live" },
    { url: "https://www.uslleaguetwo.com/", sourceName: "USL League Two", scope: "regional", scopeLabel: "USA / semi-pro" },
    { url: "https://www.npsl.com/", sourceName: "NPSL", scope: "regional", scopeLabel: "USA / semi-pro" },
    { url: "https://league1canada.ca/", sourceName: "League1 Canada", scope: "regional", scopeLabel: "Canada / semi-pro" },
    { url: "https://www.mlsnextpro.com/schedule/", sourceName: "MLS NEXT Pro", scope: "regional", scopeLabel: "USA / développement" },
    { url: "https://www.jfl.or.jp/", sourceName: "JFL", scope: "regional", scopeLabel: "Japon / semi-pro" },
    { url: "https://www.indiansuperleague.com/schedule-fixtures", sourceName: "Indian Super League", scope: "regional", scopeLabel: "Inde / D1" },
    { url: "https://www.the-aiff.com/competitions/isl", sourceName: "AIFF / ISL", scope: "regional", scopeLabel: "Inde / fédéral" },
    { url: "https://www.spl.com.sa/en/fixtures-results", sourceName: "Saudi Pro League", scope: "regional", scopeLabel: "Arabie saoudite / D1" },
    { url: "https://www.trsuperlig.com/en", sourceName: "Türkiye Süper Lig", scope: "regional", scopeLabel: "Turquie / D1" },
    { url: "https://www.cbf.com.br/futebol-brasileiro/tabelas/campeonato-brasileiro/serie-a/2026", sourceName: "CBF Brasileirão", scope: "regional", scopeLabel: "Brésil / Série A" },
    { url: "https://www.ligaprofesional.ar/torneo-clausura-mercado-libre-2026/", sourceName: "Liga Profesional Argentina", scope: "regional", scopeLabel: "Argentine / D1" },
    { url: "https://www.ligaprofesional.ar/septima-2026/", sourceName: "Liga Profesional Juveniles", scope: "regional", scopeLabel: "Argentine / jeunes" },
    { url: "https://www.psl.co.za/", sourceName: "South Africa PSL", scope: "regional", scopeLabel: "Afrique du Sud" },
    { url: "https://www.espn.com/soccer/scoreboard", sourceName: "ESPN Soccer", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.uefa.com/uefaconferenceleague/fixtures-results/", sourceName: "UEFA Conference League", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.uefa.com/uefanationsleague/fixtures-results/", sourceName: "UEFA Nations League", scope: "regional", scopeLabel: "Europe / sélections" },
    { url: "https://www.conmebol.com/", sourceName: "CONMEBOL", scope: "regional", scopeLabel: "Amérique du Sud" },
    { url: "https://www.concacaf.com/", sourceName: "Concacaf", scope: "regional", scopeLabel: "Amérique du Nord / Caraïbes" },
    { url: "https://www.the-afc.com/", sourceName: "AFC", scope: "regional", scopeLabel: "Asie" },
    { url: "https://www.cafonline.com/", sourceName: "CAF", scope: "regional", scopeLabel: "Afrique" },
    { url: "https://www.oceaniafootball.com/", sourceName: "OFC", scope: "regional", scopeLabel: "Océanie" },
    { url: "https://www.efl.com/", sourceName: "EFL", scope: "regional", scopeLabel: "Angleterre / D2-D4" },
    { url: "https://www.thenationalleague.org.uk/", sourceName: "National League", scope: "regional", scopeLabel: "Angleterre / D5-D6" },
    { url: "https://spfl.co.uk/", sourceName: "SPFL", scope: "regional", scopeLabel: "Écosse" },
    { url: "https://slfl.co.uk/", sourceName: "Lowland League", scope: "regional", scopeLabel: "Écosse / semi-pro" },
    { url: "https://www.knvb.nl/competities", sourceName: "KNVB", scope: "regional", scopeLabel: "Pays-Bas / pro + amateur" },
    { url: "https://www.rbfa.be/", sourceName: "RBFA", scope: "regional", scopeLabel: "Belgique / national + provincial" },
    { url: "https://www.fpf.pt/Competições", sourceName: "FPF", scope: "regional", scopeLabel: "Portugal / fédéral" },
    { url: "https://marcadores.rfef.es/", sourceName: "Marcadores RFEF", scope: "regional", scopeLabel: "Espagne / fédéral" },
    { url: "https://www.dfb.de/", sourceName: "DFB", scope: "regional", scopeLabel: "Allemagne / fédéral" },
    { url: "https://lnd.it/seried/", sourceName: "LND Serie D", scope: "regional", scopeLabel: "Italie / D4" },
    { url: "https://www.fai.ie/competitions/", sourceName: "FAI", scope: "regional", scopeLabel: "Irlande / pro + grassroots" },
    { url: "https://aleagues.com.au/", sourceName: "A-Leagues", scope: "regional", scopeLabel: "Australie / NZ" },
    { url: "https://www.footballaustralia.com.au/", sourceName: "Football Australia", scope: "regional", scopeLabel: "Australie / NPL" },
    { url: "https://www.uslsoccer.com/", sourceName: "USL", scope: "regional", scopeLabel: "USA / D2-D4" },
    { url: "https://www.ussoccer.com/", sourceName: "U.S. Soccer", scope: "regional", scopeLabel: "USA / fédéral" },
    { url: "https://canadasoccer.com/", sourceName: "Canada Soccer", scope: "regional", scopeLabel: "Canada" },
    { url: "https://www.cbf.com.br/", sourceName: "CBF", scope: "regional", scopeLabel: "Brésil / A-D" },
    { url: "https://www.afa.com.ar/", sourceName: "AFA", scope: "regional", scopeLabel: "Argentine / pro + ascenso" },
    { url: "https://www.jleague.co/", sourceName: "J.League", scope: "regional", scopeLabel: "Japon / J1-J3" },
    { url: "https://www.kleague.com/", sourceName: "K League", scope: "regional", scopeLabel: "Corée du Sud" },
  ],
  padel: [
    { url: "https://www.padelmatchs.fr/", sourceName: "PadelMatchs", scope: "local", scopeLabel: "Francophonie / clubs" },
    { url: "https://www.padelfip.com/news/", sourceName: "FIP Padel", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.padelfip.com/titles-and-finals/", sourceName: "FIP Padel", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.padelfip.com/events/", sourceName: "FIP Events", scope: "world", scopeLabel: "Monde" },
    { url: "https://premierpadel.com/en/tournaments", sourceName: "Premier Padel", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.padelscore.org/calendario", sourceName: "PadelScore", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.fft.fr/nos-sports/padel", sourceName: "FFT Padel", scope: "local", scopeLabel: "FR" },
    { url: "https://padelmagazine.fr/", sourceName: "Padel Magazine", scope: "local", scopeLabel: "Francophonie" },
    { url: "https://padelmanager.com/", sourceName: "Padel Manager", scope: "regional", scopeLabel: "Espagne / clubs" },
    { url: "https://www.mypadel-home.com/", sourceName: "MyPadel", scope: "local", scopeLabel: "France / clubs" },
    { url: "https://pista.cloud/explore", sourceName: "Pista", scope: "world", scopeLabel: "Pro + amateur" },
    { url: "https://padellisting.com/", sourceName: "PadelListing", scope: "world", scopeLabel: "Monde / clubs" },
    { url: "https://padeli.com/tournaments/", sourceName: "Padeli", scope: "world", scopeLabel: "Monde / tournois" },
    { url: "https://www.tournamentsoftware.com/", sourceName: "Tournament Software Padel", scope: "world", scopeLabel: "Tournois / Monde" },
  ],
  badminton: [
    { url: "https://ffbad.tournamentsoftware.com/tournaments", sourceName: "FFBaD TournamentSoftware", scope: "local", scopeLabel: "France / clubs" },
    { url: "https://bwfbadminton.com/", sourceName: "BWF", scope: "world", scopeLabel: "Monde" },
    { url: "https://bwfbadminton.com/calendar/", sourceName: "BWF Calendar", scope: "world", scopeLabel: "Monde" },
    { url: "https://bwf.tournamentsoftware.com/", sourceName: "BWF Tournament Software", scope: "world", scopeLabel: "Monde" },
    { url: "https://badmintoneurope.com/web/corporate/news", sourceName: "Badminton Europe", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.ffbad.org/", sourceName: "FFBaD", scope: "local", scopeLabel: "FR" },
    { url: "https://www.badmintonengland.co.uk/", sourceName: "Badminton England", scope: "regional", scopeLabel: "UK / clubs" },
    { url: "https://www.tournamentsoftware.com/", sourceName: "Tournament Software", scope: "world", scopeLabel: "Tournois / Monde" },
  ],
  cornhole: [
    { url: "https://www.iplayacl.com/about/acl-information/acl-news", sourceName: "ACL", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.iplayacl.com/", sourceName: "ACL", scope: "regional", scopeLabel: "Amérique du Nord" },
    { url: "https://americancornhole.com/results/", sourceName: "ACO", scope: "regional", scopeLabel: "Amérique du Nord" },
    { url: "https://www.ofch.fr/evenements/", sourceName: "OFCH", scope: "local", scopeLabel: "FR" },
    { url: "https://scoreholio.com/", sourceName: "Scoreholio", scope: "regional", scopeLabel: "Amérique du Nord / amateur" },
    { url: "https://cornholeplayers.com/", sourceName: "Cornhole Players", scope: "regional", scopeLabel: "ACO / amateur" },
  ],
  bowling: [
    { url: "https://www.pba.com/press-media-gallery/news", sourceName: "PBA", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.pba.com/schedule/pba-tour", sourceName: "PBA Tour", scope: "regional", scopeLabel: "Amérique du Nord" },
    { url: "https://bowling.sport/", sourceName: "IBF", scope: "world", scopeLabel: "Monde" },
    { url: "https://etbf.eu/", sourceName: "ETBF", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.ffbsq.fr/", sourceName: "FFBSQ", scope: "local", scopeLabel: "FR" },
    { url: "https://bowl.com/tournaments", sourceName: "USBC", scope: "regional", scopeLabel: "USA / amateur" },
    { url: "https://www.lanetalk.com/", sourceName: "Lanetalk", scope: "world", scopeLabel: "Clubs / Monde" },
    { url: "https://www.bowlingresults.info/", sourceName: "Bowling Results", scope: "world", scopeLabel: "Tournois / Monde" },
    { url: "https://www.leaguesecretary.com/", sourceName: "LeagueSecretary", scope: "world", scopeLabel: "Ligues / clubs" },
    { url: "https://www.leaguesecretary.com/tournaments", sourceName: "LeagueSecretary Tournaments", scope: "regional", scopeLabel: "USA / amateur" },
  ],
  basket: [
    { url: "https://competitions.ffbb.com/", sourceName: "FFBB Compétitions", scope: "local", scopeLabel: "France / national → départemental" },
    { url: "https://www.feuille-de-match.fr/", sourceName: "Feuille de Match", scope: "local", scopeLabel: "France / amateur" },
    { url: "https://www.fiba.basketball/", sourceName: "FIBA", scope: "world", scopeLabel: "Monde" },
  ],
  rugby: [
    { url: "https://rugbyamateur.fr/resultats/", sourceName: "Rugby Amateur", scope: "local", scopeLabel: "France / Fédérale / Régionale" },
    { url: "https://rugbyamateur.fr/calendrier-resultats/", sourceName: "Rugby Amateur Archives", scope: "local", scopeLabel: "France / régional" },
    { url: "https://www.world.rugby/", sourceName: "World Rugby", scope: "world", scopeLabel: "Monde" },
  ],
  archery: [
    { url: "https://www.ianseo.net/", sourceName: "Ianseo", scope: "world", scopeLabel: "Monde / clubs / amateur" },
    { url: "https://wam.mx/", sourceName: "World Archery México", scope: "regional", scopeLabel: "Amérique latine" },
  ],
  pickleball: [
    { url: "https://pickleball.com/results", sourceName: "Pickleball.com", scope: "world", scopeLabel: "Monde / tournois" },
    { url: "https://www.gpapickleball.org/tournaments", sourceName: "GPA", scope: "world", scopeLabel: "Monde" },
  ],
  frisbee: [
    { url: "https://emucc-schedule.ultimatefederation.eu/", sourceName: "Ultimate Federation Live", scope: "regional", scopeLabel: "Europe / live" },
    { url: "https://archive.ultimatestats.org/", sourceName: "Ultimate Results Archive", scope: "world", scopeLabel: "Monde / archives" },
  ],
  billiards: [
    { url: "https://wpapool.com/", sourceName: "WPA", scope: "world", scopeLabel: "Pool / Monde" },
    { url: "https://matchroompool.com/", sourceName: "Matchroom Pool", scope: "world", scopeLabel: "Pro / Monde" },
    { url: "https://www.umb-carom.org/", sourceName: "UMB", scope: "world", scopeLabel: "Carambole / Monde" },
  ],
  volleyball: [
    { url: "https://en.volleyballworld.com/", sourceName: "Volleyball World", scope: "world", scopeLabel: "Monde" },
    { url: "https://www.cev.eu/", sourceName: "CEV", scope: "regional", scopeLabel: "Europe" },
    { url: "https://www.ffvolley.org/", sourceName: "FFVolley", scope: "local", scopeLabel: "France / amateur" },
  ],
  tennis: [
    { url: "https://www.atptour.com/en/scores", sourceName: "ATP", scope: "world", scopeLabel: "ATP" },
    { url: "https://www.wtatennis.com/scores", sourceName: "WTA", scope: "world", scopeLabel: "WTA" },
    { url: "https://www.itftennis.com/en/tournament-calendar/", sourceName: "ITF", scope: "world", scopeLabel: "ITF / semi-pro" },
    { url: "https://tenup.fft.fr/", sourceName: "FFT Ten'Up", scope: "local", scopeLabel: "France / clubs" },
  ],
  chess: [
    { url: "https://www.fide.com/", sourceName: "FIDE", scope: "world", scopeLabel: "Monde" },
    { url: "https://chess-results.com/", sourceName: "Chess-Results", scope: "world", scopeLabel: "Tournois / amateur" },
  ],
  esports: [
    { url: "https://esl.com/", sourceName: "ESL", scope: "world", scopeLabel: "Monde" },
    { url: "https://liquipedia.net/", sourceName: "Liquipedia", scope: "world", scopeLabel: "Multi-jeux" },
  ],

};

// V232 — additional result-bearing sources for active and future LIVE sports.
// These are deliberately page-level collectors: when a page exposes an explicit
// score/table row, directEditorialIntelligence can promote it to structured results.
DIRECT_EDITORIAL_PAGES.running = [
  { url: "https://worldathletics.org/competition/calendar-results", sourceName: "World Athletics", scope: "world", scopeLabel: "Monde" },
  { url: "https://www.athle.fr/", sourceName: "FFA", scope: "local", scopeLabel: "France" },
];
DIRECT_EDITORIAL_PAGES.fit = [
  { url: "https://www.if3.fit/championships", sourceName: "iF3", scope: "world", scopeLabel: "Monde" },
  { url: "https://federationfitnessfonctionnel.fr/", sourceName: "F3", scope: "local", scopeLabel: "France" },
];
DIRECT_EDITORIAL_PAGES.tossit = [
  { url: "https://tossit.game/", sourceName: "TOSSIT", scope: "world", scopeLabel: "Monde" },
];
DIRECT_EDITORIAL_PAGES.dicegame = [];

DIRECT_EDITORIAL_PAGES.esports.push(
  { url:"https://www.hltv.org/results", sourceName:"HLTV", scope:"world", scopeLabel:"CS2 / Monde" },
  { url:"https://www.hltv.org/matches", sourceName:"HLTV Matches", scope:"world", scopeLabel:"CS2 / Monde" },
  { url:"https://www.vlr.gg/matches/results", sourceName:"VLR", scope:"world", scopeLabel:"VALORANT / Monde" },
  { url:"https://www.vlr.gg/matches", sourceName:"VLR Matches", scope:"world", scopeLabel:"VALORANT / Monde" },
  { url:"https://www.start.gg/search/tournaments", sourceName:"start.gg", scope:"world", scopeLabel:"Fighting / Smash / communauté" },
  { url:"https://www.toornament.com/en_US/tournaments", sourceName:"Toornament", scope:"world", scopeLabel:"Multi-jeux / communauté" },
  { url:"https://www.gosugamers.net/matches", sourceName:"GosuGamers", scope:"world", scopeLabel:"Multi-jeux / Monde" }
);
DIRECT_EDITORIAL_PAGES.basket.push(
  { url:"https://www.championsleague.basketball/games", sourceName:"Basketball Champions League", scope:"regional", scopeLabel:"Europe" },
  { url:"https://www.euroleaguebasketball.net/eurocup/game-center/", sourceName:"EuroCup", scope:"regional", scopeLabel:"Europe" },
  { url:"https://www.lnb.fr/elite/calendrier-resultats/", sourceName:"LNB", scope:"local", scopeLabel:"France / D1" },
  { url:"https://www.ncaa.com/scoreboard/basketball-men/d1", sourceName:"NCAA", scope:"regional", scopeLabel:"USA / universitaire" },
  { url:"https://www.eurobasket.com/", sourceName:"Eurobasket", scope:"world", scopeLabel:"Monde / divisions" }
);
DIRECT_EDITORIAL_PAGES.rugby.push(
  { url:"https://www.unitedrugby.com/fixtures-results", sourceName:"URC", scope:"regional", scopeLabel:"Europe / Afrique" },
  { url:"https://www.premiershiprugby.com/fixtures-results", sourceName:"Premiership Rugby", scope:"regional", scopeLabel:"Angleterre / D1" },
  { url:"https://www.rugbyeurope.eu/competitions/", sourceName:"Rugby Europe", scope:"regional", scopeLabel:"Europe / sélections" },
  { url:"https://competitions.ffr.fr/", sourceName:"FFR Compétitions", scope:"local", scopeLabel:"France / fédéral / amateur" },
  { url:"https://super.rugby/superrugby/fixtures/", sourceName:"Super Rugby Pacific", scope:"regional", scopeLabel:"Océanie" },
  { url:"https://www.majorleague.rugby/schedules/", sourceName:"Major League Rugby", scope:"regional", scopeLabel:"Amérique du Nord" },
  { url:"https://www.sarugby.co.za/tournaments/", sourceName:"SA Rugby", scope:"regional", scopeLabel:"Afrique du Sud" }
);
DIRECT_EDITORIAL_PAGES.volleyball.push(
  { url:"https://www.legavolley.it/match/", sourceName:"LegaVolley", scope:"regional", scopeLabel:"Italie / D1-D3" },
  { url:"https://www.plusliga.pl/games.html", sourceName:"PlusLiga", scope:"regional", scopeLabel:"Pologne / D1" },
  { url:"https://www.svleague.jp/en/schedule/", sourceName:"SV League", scope:"regional", scopeLabel:"Japon / pro" },
  { url:"https://volleybox.net/matches", sourceName:"Volleybox", scope:"world", scopeLabel:"Monde / clubs" }
);
DIRECT_EDITORIAL_PAGES.tennis.push(
  { url:"https://www.tenniseurope.org/calendarevent/", sourceName:"Tennis Europe", scope:"regional", scopeLabel:"Europe / juniors" },
  { url:"https://playtennis.usta.com/tournaments", sourceName:"USTA", scope:"regional", scopeLabel:"USA / clubs / juniors" },
  { url:"https://competitions.lta.org.uk/", sourceName:"LTA Competitions", scope:"regional", scopeLabel:"UK / clubs" },
  { url:"https://tournaments.tennis.com.au/", sourceName:"Tennis Australia", scope:"regional", scopeLabel:"Australie / tournois" }
);
DIRECT_EDITORIAL_PAGES.chess.push(
  { url:"https://www.chess.com/events", sourceName:"Chess.com Events", scope:"world", scopeLabel:"Monde" },
  { url:"https://lichess.org/broadcast", sourceName:"Lichess Broadcasts", scope:"world", scopeLabel:"Monde / tournois" },
  { url:"https://www.chessmanager.com/", sourceName:"ChessManager", scope:"world", scopeLabel:"Clubs / amateur" }
);
DIRECT_EDITORIAL_PAGES.billiards.push(
  { url:"https://www.epbf.com/tournaments/", sourceName:"EPBF", scope:"regional", scopeLabel:"Europe / pool" },
  { url:"https://www.azbilliards.com/tours_and_events/", sourceName:"AZBilliards", scope:"world", scopeLabel:"Pool / Monde" },
  { url:"https://www.kozoom.com/en/billiard-carom/results", sourceName:"Kozoom", scope:"world", scopeLabel:"Carambole / Monde" },
  { url:"https://www.ultimatepoolgroup.com/results", sourceName:"Ultimate Pool", scope:"regional", scopeLabel:"UK / Europe / pro-am" }
);
DIRECT_EDITORIAL_PAGES.archery.push(
  { url:"https://archerygb.org/competitions", sourceName:"Archery GB", scope:"regional", scopeLabel:"UK / clubs" },
  { url:"https://www.usarchery.org/events", sourceName:"USA Archery", scope:"regional", scopeLabel:"USA / clubs / youth" },
  { url:"https://www.archeryeurope.org/competition/", sourceName:"World Archery Europe", scope:"regional", scopeLabel:"Europe" }
);
DIRECT_EDITORIAL_PAGES.pickleball.push(
  { url:"https://pickleballbrackets.com/", sourceName:"PickleballBrackets", scope:"world", scopeLabel:"Monde / amateur" },
  { url:"https://www.dupr.com/", sourceName:"DUPR", scope:"world", scopeLabel:"Monde / clubs / ratings" }
);
DIRECT_EDITORIAL_PAGES.frisbee.push(
  { url:"https://www.ultimatefederation.eu/", sourceName:"European Ultimate Federation", scope:"regional", scopeLabel:"Europe" },
  { url:"https://www.ukultimate.com/events", sourceName:"UK Ultimate", scope:"regional", scopeLabel:"UK / clubs" },
  { url:"https://ultiworld.com/scoreboard/", sourceName:"Ultiworld Scoreboard", scope:"world", scopeLabel:"Monde / scoreboard" }
);


// Expanded *editorial* discovery for secondary pro, semi-pro and amateur circuits.
// No automated harvesting of DartUP or Darts Atlas scores: their reuse needs consent.
DIRECT_EDITORIAL_PAGES.darts.push(
  { url: "https://www.pdc.tv/tournaments", sourceName: "PDC · secondary tours", scope: "world", scopeLabel: "Challenge / Development / Women / Q School" },
  { url: "https://www.pdc-asia.tv/", sourceName: "PDC Asian Tour", scope: "regional", scopeLabel: "Asie / qualification / semi-pro" },
  { url: "https://www.pdc-asia.tv/index.php?a=Index&c=Index&cid=94&m=category&mid=1", sourceName: "PDC Asia Results", scope: "regional", scopeLabel: "Asie / tournois" },
  { url: "https://dartscircuit.com/", sourceName: "ADC Amateur Darts Circuit", scope: "regional", scopeLabel: "Europe / Amériques / amateur" },
  { url: "https://dartscircuit.com/vault/", sourceName: "ADC VAULT", scope: "regional", scopeLabel: "Tournois hebdomadaires amateurs" },
  { url: "https://www.dartsrankings.com/", sourceName: "PDC Live Order of Merit", scope: "world", scopeLabel: "PDC / classements" },
  { url: "https://www.dartsrankings.com/eurotour", sourceName: "European Tour Rankings", scope: "regional", scopeLabel: "Europe / semi-pro" },
);

// V243 — dedicated archive and calendar layers. These are intentionally separate
// from the normal journal feed so historical depth never delays the home screen.
const DIRECT_ARCHIVE_PAGES: Record<string, Array<{ url:string; sourceName:string; scope:IntelligenceScope; scopeLabel:string }>> = {
  darts: [
    { url:"https://www.adodarts.com/ado-results/", sourceName:"ADO Past Tournaments", scope:"regional", scopeLabel:"USA / amateur / historique" },
    { url:"https://dartswdf.com/", sourceName:"WDF", scope:"world", scopeLabel:"Monde / fédérations" },
    { url:"https://www.dartconnect.com/leagues/", sourceName:"DartConnect Leagues", scope:"world", scopeLabel:"Ligues / historique complet" },
    { url:"https://www.dartsatlas.com/tournaments/search", sourceName:"Darts Atlas", scope:"world", scopeLabel:"Clubs / amateur / tournois" },
    { url:"https://www.dartsnz.com/", sourceName:"Darts New Zealand", scope:"regional", scopeLabel:"Nouvelle-Zélande" },
    { url:"https://www.darts.or.jp/sokuhou/", sourceName:"Japan Darts Association", scope:"regional", scopeLabel:"Japon / historique" },
    { url:"https://ndfpdarts.com/", sourceName:"NDFP Philippines", scope:"regional", scopeLabel:"Philippines" },
    { url:"https://dartsfederationofindia.com/tournaments-hub/", sourceName:"Darts Federation of India", scope:"regional", scopeLabel:"Inde" },
    { url:"https://www.obdardos.com.br/", sourceName:"OBD Brasil", scope:"regional", scopeLabel:"Brésil" },
    { url:"https://www.saodc.co.za/", sourceName:"SAODC", scope:"regional", scopeLabel:"Afrique du Sud" },
  ],
  petanque: [
    { url:"https://compet.ffpjp.org/", sourceName:"FFPJP Compétitions", scope:"local", scopeLabel:"France / fédéral" },
    { url:"https://www.ffpjp.org/", sourceName:"FFPJP", scope:"local", scopeLabel:"France / archives" },
    { url:"https://fipjp.org/", sourceName:"FIPJP", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.boulistenaute.com/", sourceName:"Boulistenaute", scope:"regional", scopeLabel:"Francophonie / historique" },
  ],
  pingpong: [
    { url:"https://www.ittf.com/tournament-results/", sourceName:"ITTF Results", scope:"world", scopeLabel:"Monde / historique" },
    { url:"https://worldtabletennis.com/eventslist", sourceName:"WTT", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.fftt.com/site/competition", sourceName:"FFTT Compétitions", scope:"local", scopeLabel:"France / clubs" },
    { url:"https://www.tabletennisengland.co.uk/leagues-and-counties/tt-leagues/", sourceName:"TT Leagues", scope:"regional", scopeLabel:"Angleterre / clubs" },
  ],
  babyfoot: [
    { url:"https://www.tablesoccer.org/page/results", sourceName:"ITSF Results", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.foos-app.com/tournaments", sourceName:"Foos App", scope:"world", scopeLabel:"Clubs / amateur" },
  ],
  molkky: [
    { url:"https://ac.molkkify.app/results", sourceName:"Molkkify Results", scope:"world", scopeLabel:"Mondiaux / matchs complets" },
    { url:"https://www.international-molkky.org/world-championships", sourceName:"International Mölkky", scope:"world", scopeLabel:"Mondiaux / historique" },
    { url:"https://www.molkky.world/fr/tournois/", sourceName:"Mölkky World", scope:"world", scopeLabel:"Tournois / historique" },
  ],
  foot: [
    { url:"https://www.rsssf.org/", sourceName:"RSSSF", scope:"world", scopeLabel:"Monde / historique profond" },
    { url:"https://www.worldfootball.net/alltime_table/", sourceName:"WorldFootball.net", scope:"world", scopeLabel:"Monde / archives" },
    { url:"https://fulltime.thefa.com/", sourceName:"FA Full-Time", scope:"regional", scopeLabel:"Angleterre / grassroots / saisons" },
    { url:"https://www.fussball.de/homepage", sourceName:"FUSSBALL.DE", scope:"regional", scopeLabel:"Allemagne / amateur / saisons" },
    { url:"https://www.tuttocampo.it/Italia/Dilettanti", sourceName:"Tuttocampo", scope:"regional", scopeLabel:"Italie / amateur / historique" },
    { url:"https://www.liguesdefoot.fr/championnats/", sourceName:"LiguesDeFoot", scope:"local", scopeLabel:"France / régional / district" },
    { url:"https://marcadores.rfef.es/", sourceName:"Marcadores RFEF", scope:"regional", scopeLabel:"Espagne / fédéral" },
  ],
  padel: [
    { url:"https://www.padelfip.com/titles-and-finals/", sourceName:"FIP Titles & Finals", scope:"world", scopeLabel:"Monde / historique depuis 2006" },
    { url:"https://www.padelfip.com/events/", sourceName:"FIP Events", scope:"world", scopeLabel:"Monde / tableaux" },
    { url:"https://www.padelscore.org/", sourceName:"PadelScore", scope:"world", scopeLabel:"Clubs / tournois" },
  ],
  badminton: [
    { url:"https://bwfbadminton.com/results/", sourceName:"BWF Results", scope:"world", scopeLabel:"Monde / historique" },
    { url:"https://bwf.tournamentsoftware.com/", sourceName:"BWF TournamentSoftware", scope:"world", scopeLabel:"Monde / tableaux" },
    { url:"https://ffbad.tournamentsoftware.com/", sourceName:"FFBaD TournamentSoftware", scope:"local", scopeLabel:"France / clubs" },
  ],
  cornhole: [
    { url:"https://www.iplayacl.com/", sourceName:"ACL", scope:"world", scopeLabel:"Pro + amateur" },
    { url:"https://scoreholio.com/", sourceName:"Scoreholio", scope:"world", scopeLabel:"Ligues / tournois amateurs" },
  ],
  bowling: [
    { url:"https://bowl.com/tournaments/open-championships/past-results-and-history", sourceName:"USBC Open History", scope:"regional", scopeLabel:"USA / historique" },
    { url:"https://bowl.com/tournaments/usbc-masters/past-results", sourceName:"USBC Masters History", scope:"regional", scopeLabel:"USA / historique" },
    { url:"https://bowl.com/tournaments/u-s-open/past-results", sourceName:"US Open History", scope:"regional", scopeLabel:"USA / historique" },
    { url:"https://www.leaguesecretary.com/", sourceName:"LeagueSecretary", scope:"world", scopeLabel:"Ligues locales / historique" },
  ],
  archery: [
    { url:"https://www.worldarchery.sport/competition", sourceName:"World Archery", scope:"world", scopeLabel:"Monde / historique" },
    { url:"https://www.ianseo.net/", sourceName:"Ianseo", scope:"world", scopeLabel:"Tournois / clubs / historique" },
  ],
  pickleball: [
    { url:"https://pickleballbrackets.com/", sourceName:"PickleballBrackets", scope:"world", scopeLabel:"Tournois / amateur / historique" },
    { url:"https://www.ppatour.com/tournaments/", sourceName:"PPA Tour", scope:"world", scopeLabel:"Pro" },
  ],
  frisbee: [
    { url:"https://results.wfdf.sport/", sourceName:"WFDF Results", scope:"world", scopeLabel:"Monde / historique" },
    { url:"https://play.usaultimate.org/events/tournament/?ViewAll=true", sourceName:"USA Ultimate", scope:"regional", scopeLabel:"USA / clubs / historique" },
  ],
  billiards: [
    { url:"https://www.azbilliards.com/tours_and_events/", sourceName:"AZBilliards", scope:"world", scopeLabel:"Pool / archives" },
    { url:"https://www.kozoom.com/en/billiard-carom/results", sourceName:"Kozoom", scope:"world", scopeLabel:"Carambole / historique" },
  ],
  basket: [
    { url:"https://www.fiba.basketball/en/events", sourceName:"FIBA", scope:"world", scopeLabel:"Monde / compétitions" },
    { url:"https://competitions.ffbb.com/", sourceName:"FFBB Compétitions", scope:"local", scopeLabel:"France / national à départemental" },
    { url:"https://www.eurobasket.com/", sourceName:"Eurobasket", scope:"world", scopeLabel:"Monde / divisions" },
  ],
  rugby: [
    { url:"https://www.world.rugby/tournaments", sourceName:"World Rugby", scope:"world", scopeLabel:"Monde" },
    { url:"https://competitions.ffr.fr/", sourceName:"FFR Compétitions", scope:"local", scopeLabel:"France / fédéral / amateur" },
    { url:"https://www.rugbyeurope.eu/competitions/", sourceName:"Rugby Europe", scope:"regional", scopeLabel:"Europe / historique" },
  ],
  volleyball: [
    { url:"https://en.volleyballworld.com/volleyball/competitions/", sourceName:"Volleyball World", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.cev.eu/club/", sourceName:"CEV", scope:"regional", scopeLabel:"Europe / clubs" },
    { url:"https://volleybox.net/matches", sourceName:"Volleybox", scope:"world", scopeLabel:"Monde / clubs / historique" },
  ],
  tennis: [
    { url:"https://www.atptour.com/en/scores/results-archive", sourceName:"ATP Archive", scope:"world", scopeLabel:"ATP / historique" },
    { url:"https://www.wtatennis.com/tournaments", sourceName:"WTA Tournaments", scope:"world", scopeLabel:"WTA / historique" },
    { url:"https://www.itftennis.com/en/tournament-calendar/", sourceName:"ITF", scope:"world", scopeLabel:"ITF / historique / semi-pro" },
  ],
  chess: [
    { url:"https://chess-results.com/", sourceName:"Chess-Results", scope:"world", scopeLabel:"Tournois / historique" },
    { url:"https://lichess.org/broadcast", sourceName:"Lichess Broadcasts", scope:"world", scopeLabel:"Tournois / archives" },
  ],
  esports: [
    { url:"https://liquipedia.net/", sourceName:"Liquipedia", scope:"world", scopeLabel:"Multi-jeux / archives" },
    { url:"https://www.hltv.org/results", sourceName:"HLTV Results", scope:"world", scopeLabel:"CS2 / historique" },
    { url:"https://www.vlr.gg/matches/results", sourceName:"VLR Results", scope:"world", scopeLabel:"VALORANT / historique" },
  ],
};

// New competition circuits are available to the archive discovery pipeline, not
// just to the UI source directory. These are public landing pages, not APIs.
DIRECT_ARCHIVE_PAGES.running = [
  { url:"https://worldathletics.org/competition/calendar-results", sourceName:"World Athletics", scope:"world", scopeLabel:"Calendrier et résultats" },
  { url:"https://www.athle.fr/", sourceName:"FFA", scope:"local", scopeLabel:"France" },
];
DIRECT_ARCHIVE_PAGES.fit = [
  { url:"https://www.if3.fit/championships", sourceName:"iF3 Championships", scope:"world", scopeLabel:"Championnats et archives" },
  { url:"https://federationfitnessfonctionnel.fr/", sourceName:"F3", scope:"local", scopeLabel:"France" },
];

DIRECT_ARCHIVE_PAGES.darts.push(
  { url: "https://www.pdc-asia.tv/", sourceName: "PDC Asian Tour", scope: "regional", scopeLabel: "Asie / archives" },
  { url: "https://dartscircuit.com/vault/", sourceName: "ADC VAULT", scope: "regional", scopeLabel: "Amateur / classement / archives" },
  { url: "https://www.dartsrankings.com/", sourceName: "PDC Rankings", scope: "world", scopeLabel: "PDC / historique des classements" },
);

const DIRECT_CALENDAR_PAGES: Record<string, Array<{ url:string; sourceName:string; scope:IntelligenceScope; scopeLabel:string }>> = {
  darts: [
    { url:"https://www.adodarts.com/calendar/", sourceName:"ADO Calendar", scope:"regional", scopeLabel:"USA / tournois / qualifiers" },
    { url:"https://dartswdf.com/calendar", sourceName:"WDF Calendar", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.pdc.tv/tournaments/calendar", sourceName:"PDC Calendar", scope:"world", scopeLabel:"PDC" },
    { url:"https://www.dartsatlas.com/tournaments/search", sourceName:"Darts Atlas", scope:"world", scopeLabel:"Clubs / amateur" },
  ],
  petanque: [
    { url:"https://fipjp.org/", sourceName:"FIPJP", scope:"world", scopeLabel:"Monde" },
    { url:"https://compet.ffpjp.org/", sourceName:"FFPJP Compétitions", scope:"local", scopeLabel:"France" },
  ],
  pingpong: [
    { url:"https://www.ittf.com/tournament-calendar/", sourceName:"ITTF Calendar", scope:"world", scopeLabel:"Monde" },
    { url:"https://worldtabletennis.com/eventslist", sourceName:"WTT Events", scope:"world", scopeLabel:"Monde" },
  ],
  babyfoot: [
    { url:"https://www.tablesoccer.org/page/calendar", sourceName:"ITSF Calendar", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.foos-app.com/tournaments", sourceName:"Foos App", scope:"world", scopeLabel:"Clubs / amateur" },
  ],
  molkky: [
    { url:"https://www.molkky.world/fr/tournois/", sourceName:"Mölkky World", scope:"world", scopeLabel:"Tournois" },
    { url:"https://www.international-molkky.org/", sourceName:"International Mölkky", scope:"world", scopeLabel:"Monde" },
  ],
  foot: [
    { url:"https://www.fifa.com/en/tournaments", sourceName:"FIFA", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.uefa.com/fixtures-results/", sourceName:"UEFA", scope:"regional", scopeLabel:"Europe" },
    { url:"https://www.fff.fr/competition", sourceName:"FFF", scope:"local", scopeLabel:"France / fédéral" },
    { url:"https://fulltime.thefa.com/", sourceName:"FA Full-Time", scope:"regional", scopeLabel:"Angleterre / grassroots" },
  ],
  padel: [
    { url:"https://www.padelfip.com/events/", sourceName:"FIP Events", scope:"world", scopeLabel:"Monde" },
    { url:"https://premierpadel.com/en/tournaments", sourceName:"Premier Padel", scope:"world", scopeLabel:"Monde" },
  ],
  badminton: [
    { url:"https://bwfbadminton.com/calendar/", sourceName:"BWF Calendar", scope:"world", scopeLabel:"Monde" },
    { url:"https://bwf.tournamentsoftware.com/", sourceName:"BWF TournamentSoftware", scope:"world", scopeLabel:"Monde" },
  ],
  cornhole: [
    { url:"https://www.iplayacl.com/", sourceName:"ACL", scope:"world", scopeLabel:"Pro + amateur" },
    { url:"https://scoreholio.com/", sourceName:"Scoreholio", scope:"world", scopeLabel:"Ligues / tournois" },
  ],
  bowling: [
    { url:"https://bowl.com/tournaments", sourceName:"USBC Tournaments", scope:"regional", scopeLabel:"USA" },
    { url:"https://www.pba.com/tournaments", sourceName:"PBA", scope:"world", scopeLabel:"Pro" },
  ],
  archery: [
    { url:"https://www.worldarchery.sport/competition", sourceName:"World Archery", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.ianseo.net/", sourceName:"Ianseo", scope:"world", scopeLabel:"Clubs / tournois" },
  ],
  pickleball: [
    { url:"https://www.ppatour.com/tournaments/", sourceName:"PPA Tour", scope:"world", scopeLabel:"Pro" },
    { url:"https://pickleballbrackets.com/", sourceName:"PickleballBrackets", scope:"world", scopeLabel:"Amateur" },
  ],
  frisbee: [
    { url:"https://wfdf.sport/events/", sourceName:"WFDF", scope:"world", scopeLabel:"Monde" },
    { url:"https://play.usaultimate.org/events/tournament/?ViewAll=true", sourceName:"USA Ultimate", scope:"regional", scopeLabel:"USA" },
  ],
  billiards: [
    { url:"https://wpapool.com/events/", sourceName:"WPA", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.umb-carom.org/", sourceName:"UMB", scope:"world", scopeLabel:"Carambole" },
  ],
  basket: [
    { url:"https://www.fiba.basketball/en/events", sourceName:"FIBA Events", scope:"world", scopeLabel:"Monde" },
    { url:"https://competitions.ffbb.com/", sourceName:"FFBB", scope:"local", scopeLabel:"France" },
  ],
  rugby: [
    { url:"https://www.world.rugby/tournaments", sourceName:"World Rugby", scope:"world", scopeLabel:"Monde" },
    { url:"https://competitions.ffr.fr/", sourceName:"FFR", scope:"local", scopeLabel:"France / amateur" },
  ],
  volleyball: [
    { url:"https://en.volleyballworld.com/volleyball/competitions/", sourceName:"Volleyball World", scope:"world", scopeLabel:"Monde" },
    { url:"https://www.cev.eu/", sourceName:"CEV", scope:"regional", scopeLabel:"Europe" },
  ],
  tennis: [
    { url:"https://www.atptour.com/en/tournaments", sourceName:"ATP Calendar", scope:"world", scopeLabel:"ATP" },
    { url:"https://www.wtatennis.com/tournaments", sourceName:"WTA Calendar", scope:"world", scopeLabel:"WTA" },
    { url:"https://www.itftennis.com/en/tournament-calendar/", sourceName:"ITF Calendar", scope:"world", scopeLabel:"ITF / semi-pro" },
  ],
  chess: [
    { url:"https://www.fide.com/calendar/", sourceName:"FIDE Calendar", scope:"world", scopeLabel:"Monde" },
    { url:"https://chess-results.com/", sourceName:"Chess-Results", scope:"world", scopeLabel:"Tournois" },
  ],
  esports: [
    { url:"https://liquipedia.net/", sourceName:"Liquipedia", scope:"world", scopeLabel:"Multi-jeux" },
    { url:"https://www.hltv.org/matches", sourceName:"HLTV Matches", scope:"world", scopeLabel:"CS2" },
    { url:"https://www.vlr.gg/matches", sourceName:"VLR Matches", scope:"world", scopeLabel:"VALORANT" },
  ],
};
DIRECT_CALENDAR_PAGES.running = [
  { url:"https://worldathletics.org/competition/calendar-results", sourceName:"World Athletics", scope:"world", scopeLabel:"Calendrier courses" },
  { url:"https://www.athle.fr/", sourceName:"FFA", scope:"local", scopeLabel:"France" },
];
DIRECT_CALENDAR_PAGES.fit = [
  { url:"https://www.if3.fit/championships", sourceName:"iF3", scope:"world", scopeLabel:"Calendrier compétitions" },
  { url:"https://federationfitnessfonctionnel.fr/", sourceName:"F3", scope:"local", scopeLabel:"France" },
];


const DARTS_LOCALE_QUERY_PACKS: Record<string, string[]> = {
  fr: [
    "fléchettes résultats France FFDarts WDF",
    "darts PDC WDF MODUS résultats scores",
    "fléchettes Belgique Suisse Canada résultats darts",
  ],
  en: [
    "darts results England Scotland Wales Ireland PDC WDF",
    "darts results USA Canada CDC",
    "darts results Australia New Zealand",
  ],
  es: ["dardos resultados España WDF", "darts resultados Latinoamérica Caribe CDLC"],
  de: ["Darts Ergebnisse Deutschland DDV PDC", "Darts Ergebnisse Österreich Schweiz"],
  it: ["freccette risultati Italia steel darts", "darts risultati Italia WDF"],
  nl: ["darts uitslagen Nederland NDB", "darts uitslagen België"],
  pt: ["dardos resultados Portugal", "darts resultados Brasil Portugal"],
  pl: ["dart wyniki Polska PDO", "darts wyniki Polska WDF"],
  da: ["dart resultater Danmark DDU", "PDC Nordic Baltic resultater"],
  no: ["dart resultater Norge", "PDC Nordic Baltic results"],
  sv: ["dart resultat Sverige", "PDC Nordic Baltic results"],
  is: ["dart úrslit Ísland", "PDC Nordic Baltic results"],
  cs: ["šipky výsledky Česko", "darts Czech results WDF"],
  ro: ["darts rezultate România", "WDF darts Eastern Europe results"],
  sr: ["pikado rezultati Srbija", "WDF darts Balkans results"],
  hr: ["pikado rezultati Hrvatska", "WDF darts Balkans results"],
  ru: ["дартс результаты WDF", "darts Eastern Europe results"],
  tr: ["dart sonuçları Türkiye", "WDF darts Turkey results"],
  ar: ["نتائج الدارتس", "darts Middle East results"],
  hi: ["darts results India", "WDF Asia darts results"],
  ja: ["ダーツ 結果 PDC WDF", "Japan darts results"],
  zh: ["飞镖 比赛 结果 PDC WDF", "China darts results"],

};


const FOOT_LOCALE_QUERY_PACKS: Record<string, string[]> = {
  fr: ["football France résultats Ligue 1 Ligue 2 National", "FFF compétitions résultats National 2 National 3", "football amateur résultats R1 R2 R3 district France", "Coupe de France résultats clubs amateurs", "football féminin jeunes U19 U17 résultats France", "football Europe résultats Premier League Championship Bundesliga 2 Bundesliga Serie A B C D LaLiga Segunda", "Champions League Europa League Conference League résultats", "football Afrique Asie Amérique du Sud CONMEBOL Libertadores AFC CAF résultats"],
  en: ["Premier League Championship League One League Two results", "FA Full-Time grassroots football results county league", "non league football results National League Northern Premier Southern Isthmian", "Scotland Wales Ireland football lower league results", "USA Canada Australia semi pro amateur soccer results", "UEFA Champions League Europa Conference League results", "CONMEBOL Libertadores Sudamericana results", "AFC CAF Concacaf OFC football results", "women youth reserve academy football results worldwide"],
  es: ["fútbol España LaLiga Segunda Primera Federación resultados", "fútbol regional amateur España resultados", "fútbol Latinoamérica ligas regionales resultados"],
  de: ["Fußball Deutschland Bundesliga 2 Bundesliga 3 Liga Ergebnisse", "FUSSBALL.DE Amateur Regionalliga Oberliga Ergebnisse", "Fußball Österreich Schweiz untere Ligen Ergebnisse"],
  it: ["calcio Serie A B C risultati", "calcio dilettanti Serie D Eccellenza Promozione risultati", "Tuttocampo risultati calcio regionale giovanile femminile"],
  nl: ["voetbal Nederland Eredivisie Eerste Divisie Tweede Divisie uitslagen", "amateurvoetbal uitslagen Nederland België"],
  pt: ["futebol Portugal Liga 2 Liga 3 resultados", "futebol distrital amador Portugal resultados", "futebol Brasil estaduais séries inferiores resultados"],
  pl: ["piłka nożna Polska Ekstraklasa I liga II liga wyniki", "piłka nożna regionalna amatorska Polska wyniki"],
  da: ["fodbold Danmark Superliga 1 division 2 division resultater", "dansk serie amatør fodbold resultater"],
  no: ["fotball Norge Eliteserien OBOS PostNord Norsk Tipping liga resultater", "breddefotball resultater Norge"],
  sv: ["fotboll Sverige Allsvenskan Superettan Ettan Division 2 resultat", "breddfotboll resultat Sverige"],
  is: ["fótbolti Ísland úrslit deildir", "Iceland lower league football results"],
  cs: ["fotbal Česko liga FNL ČFL MSFL výsledky", "amatérský regionální fotbal výsledky"],
  ro: ["fotbal România Liga 1 Liga 2 Liga 3 rezultate", "fotbal județean rezultate"],
  sr: ["fudbal Srbija SuperLiga Prva Liga Srpska liga rezultati", "amaterski fudbal rezultati"],
  hr: ["nogomet Hrvatska HNL Prva NL Druga NL rezultati", "županijski amaterski nogomet rezultati"],
  ru: ["футбол результаты низшие лиги региональные", "football Eastern Europe lower league results"],
  tr: ["futbol Türkiye Süper Lig 1 Lig 2 Lig 3 Lig sonuçları", "amatör futbol sonuçları Türkiye"],
  ar: ["نتائج كرة القدم الدوريات المحلية والهواة", "football Middle East lower league results"],
  hi: ["football India ISL I League I League 2 results", "India state league amateur football results"],
  ja: ["サッカー Jリーグ JFL 地域リーグ 結果", "日本 サッカー アマチュア 地域 結果"],
  zh: ["足球 中国 中超 中甲 中乙 结果", "中国 足球 地方 联赛 业余 结果"],
};


const LOCALE_REGION_TERMS: Record<string, string> = {
  fr: "France francophonie Europe",
  en: "UK Ireland USA Canada Australia New Zealand",
  es: "España Latinoamérica Caribe",
  de: "Deutschland Österreich Schweiz DACH",
  it: "Italia Europa",
  nl: "Nederland België Benelux",
  pt: "Portugal Brasil lusófono",
  pl: "Polska Europa",
  da: "Danmark Nordic Baltic",
  no: "Norge Nordic Baltic",
  sv: "Sverige Nordic Baltic",
  is: "Ísland Nordic",
  cs: "Česko Slovensko Europe",
  ro: "România Eastern Europe",
  sr: "Srbija Balkan",
  hr: "Hrvatska Balkan",
  ru: "Eastern Europe",
  tr: "Türkiye Europe Middle East",
  ar: "Middle East Arab",
  hi: "India South Asia",
  ja: "Japan Asia",
  zh: "China Asia",
};



type NewsEdition = {
  hl: string;
  gl: string;
  ceid: string;
  label: string;
};

type IntelligenceFeedPlan = {
  query: string;
  edition: NewsEdition;
  scope: IntelligenceScope;
  scopeLabel: string;
  recencyDays: number;
};

const WORLD_NEWS_EDITIONS: NewsEdition[] = [
  { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Monde" },
  { hl: "en-US", gl: "US", ceid: "US:en", label: "Monde" },
];

const REGIONAL_SCOPE_BY_LANG: Record<string, { label: string; edition: NewsEdition; queries: string[] }> = {
  fr: {
    label: "Europe",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Europe" },
    queries: ["darts Europe PDC WDF European Tour results scores", "darts Europe tournament results"],
  },
  en: {
    label: "Anglophone",
    edition: { hl: "en-US", gl: "US", ceid: "US:en", label: "Anglophone" },
    queries: ["darts UK Ireland USA Canada Australia New Zealand results", "darts CDC Australia New Zealand WDF results"],
  },
  es: {
    label: "Espagne + Amérique latine",
    edition: { hl: "es-419", gl: "MX", ceid: "MX:es-419", label: "Espagne + Amérique latine" },
    queries: ["dardos España Latinoamérica Caribe resultados", "darts CDLC Latin America Caribbean results"],
  },
  de: {
    label: "Europe DACH",
    edition: { hl: "de", gl: "DE", ceid: "DE:de", label: "Europe DACH" },
    queries: ["Darts Europa Deutschland Österreich Schweiz Ergebnisse", "PDC Europe WDF Ergebnisse"],
  },
  it: {
    label: "Europe",
    edition: { hl: "it", gl: "IT", ceid: "IT:it", label: "Europe" },
    queries: ["darts Europa risultati PDC WDF", "freccette Europa risultati"],
  },
  nl: {
    label: "Benelux + Europe",
    edition: { hl: "nl", gl: "NL", ceid: "NL:nl", label: "Benelux + Europe" },
    queries: ["darts Benelux Europa uitslagen PDC WDF", "darts België Nederland uitslagen"],
  },
  pt: {
    label: "Portugal + Brésil",
    edition: { hl: "pt-BR", gl: "BR", ceid: "BR:pt-419", label: "Portugal + Brésil" },
    queries: ["dardos Portugal Brasil resultados", "darts resultados Europa Brasil"],
  },
  pl: {
    label: "Europe",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Europe" },
    queries: ["darts Poland Europe WDF results", "PDC Europe darts results"],
  },
  da: {
    label: "Nordique + Baltique",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Nordique + Baltique" },
    queries: ["PDC Nordic Baltic darts results", "Denmark Sweden Norway Finland darts results"],
  },
  no: {
    label: "Nordique + Baltique",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Nordique + Baltique" },
    queries: ["PDC Nordic Baltic darts results", "Norway Sweden Denmark darts results"],
  },
  sv: {
    label: "Nordique + Baltique",
    edition: { hl: "sv", gl: "SE", ceid: "SE:sv", label: "Nordique + Baltique" },
    queries: ["PDC Nordic Baltic dart resultat", "Sverige Norge Danmark dart resultat"],
  },
  is: {
    label: "Nordique + Baltique",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Nordique + Baltique" },
    queries: ["PDC Nordic Baltic darts results", "Iceland Nordic darts results"],
  },
  cs: {
    label: "Europe centrale",
    edition: { hl: "cs", gl: "CZ", ceid: "CZ:cs", label: "Europe centrale" },
    queries: ["šipky Česko Slovensko Evropa výsledky", "WDF Central Europe darts results"],
  },
  ro: {
    label: "Europe de l’Est",
    edition: { hl: "ro", gl: "RO", ceid: "RO:ro", label: "Europe de l’Est" },
    queries: ["darts România Europa rezultate", "WDF Eastern Europe darts results"],
  },
  sr: {
    label: "Balkans + Europe",
    edition: { hl: "sr", gl: "RS", ceid: "RS:sr", label: "Balkans + Europe" },
    queries: ["pikado Srbija Balkan rezultati", "WDF Balkans darts results"],
  },
  hr: {
    label: "Balkans + Europe",
    edition: { hl: "hr", gl: "HR", ceid: "HR:hr", label: "Balkans + Europe" },
    queries: ["pikado Hrvatska Balkan rezultati", "WDF Balkans darts results"],
  },
  ru: {
    label: "Europe de l’Est",
    edition: { hl: "en-GB", gl: "GB", ceid: "GB:en", label: "Europe de l’Est" },
    queries: ["darts Eastern Europe WDF results", "darts Europe results"],
  },
  tr: {
    label: "Europe + Moyen-Orient",
    edition: { hl: "tr", gl: "TR", ceid: "TR:tr", label: "Europe + Moyen-Orient" },
    queries: ["dart Türkiye Avrupa sonuçları", "darts Middle East Europe results"],
  },
  ar: {
    label: "Moyen-Orient",
    edition: { hl: "ar", gl: "AE", ceid: "AE:ar", label: "Moyen-Orient" },
    queries: ["الدارتس الشرق الأوسط نتائج", "darts Middle East Arab results"],
  },
  hi: {
    label: "Asie",
    edition: { hl: "en-IN", gl: "IN", ceid: "IN:en", label: "Asie" },
    queries: ["darts Asia India WDF results", "PDC Asian Tour darts results"],
  },
  ja: {
    label: "Asie",
    edition: { hl: "ja", gl: "JP", ceid: "JP:ja", label: "Asie" },
    queries: ["ダーツ アジア 結果 PDC WDF", "PDC Asian Tour darts results"],
  },
  zh: {
    label: "Asie",
    edition: { hl: "en-SG", gl: "SG", ceid: "SG:en", label: "Asie" },
    queries: ["darts China Asia PDC WDF results", "PDC Asian Tour darts results"],
  },
};

const FOOTBALL_COMPETITION_QUERY_PACKS = [
  "UEFA Champions League Europa League Conference League Nations League results scores",
  "Premier League Championship League One League Two National League results scores",
  "Ligue 1 Ligue 2 National National 2 National 3 R1 R2 R3 France results scores",
  "LaLiga Segunda Primera Federacion Segunda Federacion Tercera Federacion results scores",
  "Bundesliga 2 Bundesliga 3 Liga Regionalliga Oberliga results scores",
  "Serie A Serie B Serie C Serie D Eccellenza Promozione results scores",
  "Brasileirao Serie A Serie B Serie C Serie D Brazil results scores",
  "Argentina Liga Profesional Primera Nacional Federal A Primera B results scores",
  "MLS USL Championship League One League Two NPSL League1 Canada results scores",
  "J League J1 J2 J3 JFL K League 1 K League 2 results scores",
  "Indian Super League I League I League 2 state league India results scores",
  "Saudi Pro League Turkey Super Lig South Africa PSL CAF club competitions results scores",
  "AFC Champions League Elite AFC Champions League Two Asian leagues results scores",
  "CONMEBOL Libertadores Sudamericana domestic South America results scores",
  "OFC Champions League Australia A League NPL New Zealand football results scores",
  "women youth reserve academy football results scores worldwide",
  "grassroots amateur regional district county provincial football results scores",
];

const DARTS_P9_DISCOVERY_QUERIES = ["site:adatbank.magyardarts.hu Magyar Darts Liga eredmények", "site:slovaksteeldarts.sk výsledky šípky", "site:latviadarts.com darts sacensības rezultāti", "site:dartsfederacija.lt smiginis varžybos rezultatai", "site:mdaarena.com darts results", "site:nda.com.cy darts league results", "site:kenyadarts.co.ke darts results", "site:dartssa.org darts results", "site:dartory.com HKDA darts league results", "site:midoofficial.org darts tournament", "site:dardosargentina.com.ar dardos resultados liga", "site:ndadarts.com darts tournament results", "site:darts.org.nz darts results Canterbury", "site:idfdarts.org competition results", "site:darts-theworld.com soft darts results"];

function globalQueriesFor(sport: string) {
  const spec = INTELLIGENCE_SPECS[sport];
  if (!spec) return [];
  const domains = SPORT_SOURCE_DOMAINS[sport] || spec.domains || [];
  const out = [
    `${spec.query} worldwide results scores`,
    `${spec.label} amateur semi pro regional league club tournament results scores`,
    `${spec.label} national regional local championship results brackets draws`,
    `${spec.query} world live fixtures`,
    `${spec.label} latest news results rankings performance`,
    ...domains.slice(0, 14).map((domain) => `site:${domain} ${spec.label} results news`),
  ];
  if (sport === "darts") out.splice(5, 0, ...DARTS_P9_DISCOVERY_QUERIES, "darts PDC WDF MODUS worldwide results scores", "PDC European Tour Players Championship results");
  if (sport === "foot") out.push("football FIFA UEFA worldwide results scores", "Champions League Europa Conference League results", "football lower divisions semi pro amateur grassroots results worldwide", "football regional county state provincial league results", "women youth reserve academy football results", "FA Full-Time grassroots results", "FUSSBALL.DE amateur results", "Tuttocampo dilettanti results", "FFF regional district football results", ...FOOTBALL_COMPETITION_QUERY_PACKS);
  if (sport === "padel") out.push("Premier Padel FIP Tour results finals rankings", "padel world cup results FIP");
  if (sport === "pingpong") out.push("WTT ITTF results champions rankings", "table tennis Europe Asia results");
  if (sport === "badminton") out.push("BWF World Tour results winners rankings", "Badminton Europe results", "BWF tournamentsoftware scores draws results");
  if (sport === "petanque") out.push("FIPJP CEP petanque world european championship results", "petanque national tour results France Europe world");
  if (sport === "molkky") out.push("Molkky world championship results Molkkify", "Molkky European championship results");
  if (sport === "babyfoot") out.push("ITSF World Series table soccer results rankings", "foosball world cup results ITSF");
  if (sport === "cornhole") out.push("ACL cornhole results brackets rankings", "ACO cornhole world championship results");
  if (sport === "bowling") out.push("PBA IBF ETBF bowling results standings", "bowling world championships results");
  return Array.from(new Set(out)).slice(0, sport === "foot" ? 48 : 30);
}

function localQueriesFor(sport: string, lang: string) {
  const spec = INTELLIGENCE_SPECS[sport];
  if (!spec) return [];
  const code = String(lang || "fr").toLowerCase().split(/[-_]/)[0];
  const base: string[] = [];
  if (sport === "darts") base.push(...(DARTS_LOCALE_QUERY_PACKS[code] || DARTS_LOCALE_QUERY_PACKS.en || []));
  else if (sport === "foot") base.push(...(FOOT_LOCALE_QUERY_PACKS[code] || FOOT_LOCALE_QUERY_PACKS.en || []));
  else {
    const localTerms = LOCALE_REGION_TERMS[code] || LOCALE_REGION_TERMS.en;
    base.push(
      `${spec.query} ${localTerms} results scores`,
      `${spec.label} ${localTerms} latest news performance rankings`,
      `${spec.label} ${localTerms} calendar fixtures championship tournament`,
    );
  }

  const mediaDomains = MEDIA_DOMAINS_BY_LANG[code] || MEDIA_DOMAINS_BY_LANG.en || [];
  for (const domain of mediaDomains.slice(0, 3)) {
    base.push(`site:${domain} ${spec.label} results news`);
  }
  return Array.from(new Set(base)).slice(0, 11);
}

function intelligenceFeedPlansFor(sport: string, lang: string): IntelligenceFeedPlan[] {
  const code = String(lang || "fr").toLowerCase().split(/[-_]/)[0];
  const localEdition = { ...localeForNews(lang), label: "Local" };
  const regional = REGIONAL_SCOPE_BY_LANG[code] || REGIONAL_SCOPE_BY_LANG.en;
  const plans: IntelligenceFeedPlan[] = [];

  localQueriesFor(sport, lang).forEach((query) => {
    plans.push({ query, edition: localEdition, scope: "local", scopeLabel: code.toUpperCase(), recencyDays: 120 });
  });

  const regionalQueries = sport === "darts"
    ? regional.queries
    : [
        `${INTELLIGENCE_SPECS[sport]?.query || sport} ${regional.label} results`,
        `${INTELLIGENCE_SPECS[sport]?.query || sport} ${regional.label} latest news`,
        `${INTELLIGENCE_SPECS[sport]?.label || sport} Europe Asia Americas results rankings`,
      ];
  regionalQueries.slice(0, 3).forEach((query) => {
    plans.push({ query, edition: regional.edition, scope: "regional", scopeLabel: regional.label, recencyDays: 90 });
  });

  globalQueriesFor(sport).forEach((query, index) => {
    plans.push({
      query,
      edition: WORLD_NEWS_EDITIONS[index % WORLD_NEWS_EDITIONS.length],
      scope: "world",
      scopeLabel: "Monde",
      recencyDays: 90,
    });
  });

  const seen = new Set<string>();
  return plans.filter((plan) => {
    const key = `${plan.scope}|${plan.edition.gl}|${plan.query.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 60);
}

function coreIntelligenceFeedPlansFor(sport: string, lang: string): IntelligenceFeedPlan[] {
  const all = intelligenceFeedPlansFor(sport, lang);
  const local = all.filter((plan) => plan.scope === "local").slice(0, 5);
  const regional = all.filter((plan) => plan.scope === "regional").slice(0, 5);
  const worldPlans = all.filter((plan) => plan.scope === "world");
  const targets = sport === "darts" ? worldPlans.filter(p => DARTS_P9_DISCOVERY_QUERIES.includes(p.query)) : [];
  const start = targets.length ? (Math.floor(Date.now()/86400000)*2)%targets.length : 0;
  const world = targets.length ? [...worldPlans.slice(0,5),targets[start],targets[(start+1)%targets.length]] : worldPlans.slice(0,7);
  return [...local, ...regional, ...world];
}

// Kept for diagnostics / AI prompt metadata.
function intelligenceQueriesFor(sport: string, lang: string) {
  return intelligenceFeedPlansFor(sport, lang).map((plan) => plan.query);
}

function stripTags(value: string) {
  return decodeHtml(String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function xmlTag(block: string, tag: string) {
  const m = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? stripTags(m[1]) : "";
}

function xmlSource(block: string) {
  const m = block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
  return m ? stripTags(m[1]) : "";
}

function absoluteHttpUrl(value: string, base?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const url = base ? new URL(raw, base) : new URL(raw);
    return /^https?:$/i.test(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function xmlImage(block: string) {
  const media = block.match(/<(?:media:content|media:thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (media) return absoluteHttpUrl(decodeHtml(media[1]));
  const enclosure = block.match(/<enclosure\b[^>]*\burl=["']([^"']+)["'][^>]*\btype=["']image\/[^"']+["'][^>]*>/i);
  if (enclosure) return absoluteHttpUrl(decodeHtml(enclosure[1]));
  const description = block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] || "";
  const img = description.match(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
  return img ? absoluteHttpUrl(decodeHtml(img[1])) : null;
}

function ogImageFromHtml(html: string, pageUrl: string) {
  const head = String(html || "").slice(0, 220_000);
  const patterns = [
    /<meta\b[^>]*property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["'][^>]*>/i,
    /<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image(?::secure_url)?["'][^>]*>/i,
    /<meta\b[^>]*name=["']twitter:image(?::src)?["'][^>]*content=["']([^"']+)["'][^>]*>/i,
    /<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image(?::src)?["'][^>]*>/i,
  ];
  for (const pattern of patterns) {
    const match = head.match(pattern);
    if (match?.[1]) {
      const url = absoluteHttpUrl(decodeHtml(match[1]), pageUrl);
      if (url) return url;
    }
  }
  return null;
}

async function fetchNewsImage(sourceUrl: string | null | undefined) {
  const url = absoluteHttpUrl(String(sourceUrl || ""));
  if (!url) return null;
  try {
    const response = await timedFetch(url, {
      redirect: "follow",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0",
      },
    }, 2200);
    if (!response.ok) return null;
    const type = String(response.headers.get("content-type") || "").toLowerCase();
    if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) return null;
    const html = await response.text();
    return ogImageFromHtml(html, response.url || url);
  } catch {
    return null;
  }
}

async function enrichNewsImages(rows: IntelligenceNews[]) {
  // Media enrichment is DEEP-only. Enrich a useful newspaper-sized front page,
  // but cap concurrency so a slow publisher can never stall the whole response.
  const limit = Math.min(24, rows.length);
  const enriched = rows.slice();
  for (let start = 0; start < limit; start += 6) {
    const batch = rows.slice(start, Math.min(start + 6, limit));
    const resolved = await Promise.all(batch.map(async (row) => {
      if (row.imageUrl) return row;
      const imageUrl = await fetchNewsImage(row.sourceUrl);
      return imageUrl ? { ...row, imageUrl } : row;
    }));
    resolved.forEach((row, index) => { enriched[start + index] = row; });
  }
  return enriched;
}

function classifyHeadline(title: string, summary = ""): IntelligenceKind {
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(live|en direct|direct live|livescore|live score)\b/.test(text)) return "live";
  if (/\b(result|results|résultat|résultats|wins?|winner|champion|beats?|defeats?|claims?|clinches?|edges?|victory|final score|score final|s'impose|remporte|vainqueur)\b/.test(text)) return "result";
  if (/\b(schedule|calendar|fixture|upcoming|draw|programme|calendrier|à venir|prochain|next tournament|entries)\b/.test(text)) return "upcoming";
  return "news";
}

function normalizeHeadlineKey(value: string) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().slice(0, 120);
}

function explicitScoreFromText(value: string): string | null {
  const text = String(value || "");
  const match = text.match(/(?:^|\s|\()([0-9]{1,3})\s*(?:[-–:]|v(?:s\.?)?)\s*([0-9]{1,3})(?=\s|\)|$)/i);
  if (!match) return null;
  return `${match[1]}-${match[2]}`;
}

function uniqNews(rows: IntelligenceNews[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = normalizeHeadlineKey(row.title);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function diversifyNews(rows: IntelligenceNews[], max: number) {
  const unique = uniqNews(rows);
  const buckets = new Map<string, IntelligenceNews[]>();
  unique.forEach((row) => {
    const key = `${row.scope || "world"}|${String(row.sourceName || "WEB").toLowerCase()}`;
    const bucket = buckets.get(key) || []; bucket.push(row); buckets.set(key, bucket);
  });
  const keys = Array.from(buckets.keys());
  const out: IntelligenceNews[] = [];
  let index = 0;
  while (out.length < max && keys.some((key) => index < (buckets.get(key)?.length || 0))) {
    for (const key of keys) {
      const row = buckets.get(key)?.[index];
      if (row) out.push(row);
      if (out.length >= max) break;
    }
    index += 1;
  }
  return out;
}


function directScoreTitleFromBlock(blockHtml: string): string | null {
  const raw = stripTags(blockHtml).replace(/\s+/g, " ").trim();
  if (raw.length < 7 || raw.length > 180) return null;
  const normalized = raw.replace(/\b(\d{1,3})\s+v(?:s\.?)?\s+(\d{1,3})\b/gi, "$1-$2");
  const score = explicitScoreFromText(normalized);
  if (!score) return null;
  const scoreAt = normalized.search(/\b\d{1,3}\s*[-–:]\s*\d{1,3}\b/);
  if (scoreAt < 2) return null;
  const before = normalized.slice(0, scoreAt).trim();
  const after = normalized.slice(scoreAt).replace(/^\d{1,3}\s*[-–:]\s*\d{1,3}/, "").trim();
  if (!/[A-Za-zÀ-ÿ]/.test(before) || !/[A-Za-zÀ-ÿ]/.test(after)) return null;
  if (/^(table|standings|classification|classement|points|pts|matchday|round)\b/i.test(before) && before.split(/\s+/).length < 3) return null;
  return normalized;
}

async function directEditorialIntelligence(
  sport: string,
  maxPages = 6,
  pagesOverride?: Array<{ url: string; sourceName: string; scope: IntelligenceScope; scopeLabel: string }>,
): Promise<IntelligenceNews[]> {
  const pages = (pagesOverride || DIRECT_EDITORIAL_PAGES[sport] || []).slice(0, Math.max(1, maxPages));
  if (!pages.length) return [];
  const settled = await Promise.allSettled(pages.map(async (page, pageIndex) => {
    const response = await timedFetch(page.url, {
      redirect: "follow",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0 (+https://multisports-scoring.pages.dev)",
      },
    }, 3200);
    if (!response.ok) throw new Error(`${page.sourceName} HTTP ${response.status}`);
    const html = await response.text();
    const rows: IntelligenceNews[] = [];
    const seen = new Set<string>();
    const anchorRx = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = anchorRx.exec(html)) && rows.length < 28) {
      const href = absoluteHttpUrl(decodeHtml(match[1]), response.url || page.url);
      const anchorHtml = match[2];
      const title = stripTags(anchorHtml);
      const explicitScore = explicitScoreFromText(title);
      const key = normalizeHeadlineKey(title);
      const minTitleLength = sport === "foot" && explicitScore ? 8 : 28;
      if (!href || title.length < minTitleLength || title.length > 220 || !key || seen.has(key)) continue;
      if (/^(home|news|results|resultats|calendar|calendrier|ranking|rankings|read more|voir plus|view all|menu|contact|login|sign in)$/i.test(title)) continue;
      if (/privacy|cookie|terms|newsletter|facebook|instagram|youtube|twitter|linkedin/i.test(title)) continue;
      seen.add(key);
      const kind = explicitScore ? "result" as IntelligenceKind : classifyHeadline(title, "");
      rows.push({
        id: `direct-${sport}-${pageIndex}-${rows.length}-${key.replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: `${page.sourceName} · publication officielle`,
        publishedAt: null,
        sourceName: page.sourceName,
        sourceUrl: href,
        imageUrl: (() => {
          const img = anchorHtml.match(/<img\b[^>]*(?:src|data-src)=["']([^"']+)["'][^>]*>/i)?.[1];
          return img ? absoluteHttpUrl(decodeHtml(img), response.url || page.url) : null;
        })(),
        kind,
        resultLabel: kind === "result" ? (explicitScore ? `Score ${explicitScore}` : "Résultat publié") : null,
        scope: page.scope,
        scopeLabel: page.scopeLabel,
      });
    }
    const blockRx = /<(?:tr|li|article|section|div)\b[^>]*>([\s\S]*?)<\/(?:tr|li|article|section|div)>/gi;
    let blockMatch: RegExpExecArray | null;
    let scoreRows = 0;
    while ((blockMatch = blockRx.exec(html)) && scoreRows < 42 && rows.length < 70) {
      const title = directScoreTitleFromBlock(blockMatch[1]);
      if (!title) continue;
      const key = normalizeHeadlineKey(title);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const explicitScore = explicitScoreFromText(title);
      rows.push({
        id: `direct-score-${sport}-${pageIndex}-${scoreRows}-${key.replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: `${page.sourceName} · résultat publié`,
        publishedAt: null,
        sourceName: page.sourceName,
        sourceUrl: page.url,
        imageUrl: null,
        kind: "result",
        resultLabel: explicitScore ? `Score ${explicitScore}` : "Résultat publié",
        scope: page.scope,
        scopeLabel: page.scopeLabel,
      });
      scoreRows += 1;
    }
    return rows;
  }));
  return uniqNews(settled.flatMap((item) => item.status === "fulfilled" ? item.value : [])).slice(0, sport === "foot" ? 220 : 160);
}


async function genericRssIntelligence(url: string, sourceName: string, scope: IntelligenceScope, scopeLabel: string, sport: string, limit = 36): Promise<IntelligenceNews[]> {
  try {
    const response = await timedFetch(url, {
      redirect: "follow",
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0" },
    }, 2800);
    if (!response.ok) return [];
    const xml = await response.text();
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, limit);
    return items.map((match, index) => {
      const block = match[1];
      const title = xmlTag(block, "title");
      const summary = xmlTag(block, "description");
      const publishedRaw = xmlTag(block, "pubDate");
      const parsed = new Date(publishedRaw);
      const publishedAt = Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
      const sourceUrl = xmlTag(block, "link") || null;
      const imageUrl = xmlImage(block);
      const kind = classifyHeadline(title, summary);
      const explicitScore = explicitScoreFromText(`${title} ${summary}`);
      return {
        id: `rss-${sport}-${sourceName}-${index}-${normalizeHeadlineKey(title).replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: summary && summary !== title ? summary.slice(0, 320) : null,
        publishedAt,
        sourceName,
        sourceUrl,
        imageUrl,
        kind,
        resultLabel: kind === "result" ? (explicitScore ? `Score ${explicitScore}` : "Résultat publié") : null,
        scope,
        scopeLabel,
      } satisfies IntelligenceNews;
    }).filter((row) => row.title.length >= 8);
  } catch {
    return [];
  }
}

async function directDartsNewsFeeds(): Promise<IntelligenceNews[]> {
  const feeds = await Promise.allSettled([
    genericRssIntelligence("https://dartsnews.com/sitemap/news.xml", "DartsNews", "world", "Monde", "darts", 72),
    genericRssIntelligence("https://www.live-darts.com/feed/", "LiveDarts", "world", "Monde", "darts", 56),
    genericRssIntelligence("https://champdarts.com/feed/", "CDC", "regional", "Amérique du Nord / Caraïbes", "darts", 48),
    genericRssIntelligence("https://www.ffdarts.fr/feed/", "FFDarts", "local", "France", "darts", 40),
    genericRssIntelligence("https://www.thesun.co.uk/sport/darts/feed/", "The Sun Darts", "world", "Monde", "darts", 28),
  ]);
  return uniqNews(feeds.flatMap((row) => row.status === "fulfilled" ? row.value : []))
    .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")))
    .slice(0, 120);
}

async function padelFipFinalEvents(): Promise<NormalEvent[]> {
  try {
    const url = "https://www.padelfip.com/titles-and-finals/";
    const html = await fetchOfficialHtml(url);
    const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(0, 90);
    const events: NormalEvent[] = [];
    for (let i = 0; i < rows.length; i++) {
      const text = stripTags(rows[i][1]);
      const score = text.match(/\b\d{1,2}\s*-\s*\d{1,2}(?:\s*\/\s*\d{1,2}\s*-\s*\d{1,2})+/)?.[0]?.replace(/\s+/g, "") || null;
      if (!score || text.length < 20) continue;
      events.push({
        id: `padel-fip-final-${i}-${normalizeHeadlineKey(text).slice(0, 36)}`,
        title: text.slice(0, 210),
        subtitle: "FIP · Titles & Finals",
        startsAt: null,
        dateLabel: null,
        status: "result",
        sourceName: "FIP Padel",
        sourceUrl: url,
        resultLabel: score,
      });
      if (events.length >= 36) break;
    }
    return events;
  } catch {
    return [];
  }
}

function localeForNews(lang: string) {
  const code = String(lang || "fr").toLowerCase().split(/[-_]/)[0];
  const map: Record<string, { hl: string; gl: string; ceid: string }> = {
    fr: { hl: "fr", gl: "FR", ceid: "FR:fr" },
    en: { hl: "en-GB", gl: "GB", ceid: "GB:en" },
    es: { hl: "es", gl: "ES", ceid: "ES:es" },
    de: { hl: "de", gl: "DE", ceid: "DE:de" },
    it: { hl: "it", gl: "IT", ceid: "IT:it" },
    nl: { hl: "nl", gl: "NL", ceid: "NL:nl" },
    pt: { hl: "pt-PT", gl: "PT", ceid: "PT:pt-150" },
    pl: { hl: "pl", gl: "PL", ceid: "PL:pl" },
    da: { hl: "da", gl: "DK", ceid: "DK:da" },
    no: { hl: "no", gl: "NO", ceid: "NO:no" },
    sv: { hl: "sv", gl: "SE", ceid: "SE:sv" },
    cs: { hl: "cs", gl: "CZ", ceid: "CZ:cs" },
    tr: { hl: "tr", gl: "TR", ceid: "TR:tr" },
    ru: { hl: "ru", gl: "RU", ceid: "RU:ru" },
    ja: { hl: "ja", gl: "JP", ceid: "JP:ja" },
    zh: { hl: "zh-CN", gl: "CN", ceid: "CN:zh-Hans" },
    ro: { hl: "ro", gl: "RO", ceid: "RO:ro" },
    sr: { hl: "sr", gl: "RS", ceid: "RS:sr" },
    hr: { hl: "hr", gl: "HR", ceid: "HR:hr" },
    ar: { hl: "ar", gl: "AE", ceid: "AE:ar" },
    hi: { hl: "hi", gl: "IN", ceid: "IN:hi" },
    is: { hl: "is", gl: "IS", ceid: "IS:is" },
  };
  return map[code] || map.en;
}


async function googleNewsIntelligence(sport: string, lang: string, depth: "core" | "deep" = "deep"): Promise<IntelligenceNews[]> {
  const spec = INTELLIGENCE_SPECS[sport];
  if (!spec) return [];
  const plans = depth === "core" ? coreIntelligenceFeedPlansFor(sport, lang) : intelligenceFeedPlansFor(sport, lang);

  const feeds = await Promise.allSettled(plans.map(async (plan, qIndex) => {
    const recencyQuery = `${plan.query} when:${plan.recencyDays}d`;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(recencyQuery)}&hl=${encodeURIComponent(plan.edition.hl)}&gl=${encodeURIComponent(plan.edition.gl)}&ceid=${encodeURIComponent(plan.edition.ceid)}`;
    const response = await timedFetch(url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0" },
    }, 3500);
    if (!response.ok) throw new Error(`News RSS HTTP ${response.status}`);
    const xml = await response.text();
    const perFeedLimit = plan.scope === "local" ? 22 : plan.scope === "regional" ? 18 : 16;
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, perFeedLimit);
    return items.map((match, index) => {
      const block = match[1];
      let title = xmlTag(block, "title");
      const sourceName = xmlSource(block) || "Actualité web";
      const suffix = ` - ${sourceName}`;
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
      const summary = xmlTag(block, "description");
      const publishedRaw = xmlTag(block, "pubDate");
      const parsed = new Date(publishedRaw);
      const publishedAt = Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
      const sourceUrl = xmlTag(block, "link") || null;
      const imageUrl = xmlImage(block);
      const kind = DARTS_P9_DISCOVERY_QUERIES.includes(plan.query) ? "news" as const : classifyHeadline(title, summary);
      const explicitScore = explicitScoreFromText(`${title} ${summary}`);
      return {
        id: `news-${sport}-${plan.scope}-${qIndex}-${index}-${normalizeHeadlineKey(title).replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: summary && summary !== title ? summary.slice(0, 320) : null,
        publishedAt,
        sourceName,
        sourceUrl,
        imageUrl,
        kind,
        resultLabel: kind === "result" ? (explicitScore ? `Score ${explicitScore}` : "Résultat publié") : null,
        scope: plan.scope,
        scopeLabel: plan.scopeLabel,
      } satisfies IntelligenceNews;
    }).filter((row) => row.title.length >= 8);
  }));

  const rows = feeds.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const unique = uniqNews(rows)
    .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")));

  // Guarantee visibility of LOCAL + REGIONAL + WORLD before filling with the newest remaining stories.
  const balanced: IntelligenceNews[] = [];
  const used = new Set<string>();
  for (const scope of ["local", "regional", "world"] as IntelligenceScope[]) {
    unique.filter((row) => row.scope === scope).slice(0, 8).forEach((row) => {
      if (!used.has(row.id)) {
        used.add(row.id);
        balanced.push(row);
      }
    });
  }
  unique.forEach((row) => {
    if (!used.has(row.id)) {
      used.add(row.id);
      balanced.push(row);
    }
  });

  return balanced.slice(0, 180);
}


function bingRealUrl(raw: string) {
  try {
    const url = new URL(raw);
    const real = url.searchParams.get("url");
    return absoluteHttpUrl(real ? decodeURIComponent(real) : raw) || absoluteHttpUrl(raw);
  } catch {
    return absoluteHttpUrl(raw);
  }
}

function bingMarket(edition: NewsEdition) {
  const hl = String(edition.hl || "en-US");
  if (hl.includes("-")) return hl;
  return `${hl}-${edition.gl || "US"}`;
}

async function bingNewsIntelligence(sport: string, lang: string, depth: "core" | "deep" = "deep"): Promise<IntelligenceNews[]> {
  const spec = INTELLIGENCE_SPECS[sport];
  if (!spec) return [];
  const plans = (depth === "core" ? coreIntelligenceFeedPlansFor(sport, lang) : intelligenceFeedPlansFor(sport, lang)).slice(0, depth === "core" ? 7 : 18);
  const feeds = await Promise.allSettled(plans.map(async (plan, qIndex) => {
    const url = `https://www.bing.com/news/search?q=${encodeURIComponent(plan.query)}&format=rss&setmkt=${encodeURIComponent(bingMarket(plan.edition))}`;
    const response = await timedFetch(url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0" },
    }, 3200);
    if (!response.ok) throw new Error(`Bing News RSS HTTP ${response.status}`);
    const xml = await response.text();
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 12);
    return items.map((match, index) => {
      const block = match[1];
      const title = xmlTag(block, "title");
      const summary = xmlTag(block, "description");
      const publishedRaw = xmlTag(block, "pubDate");
      const parsed = new Date(publishedRaw);
      const publishedAt = Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
      const rawLink = xmlTag(block, "link");
      const sourceUrl = bingRealUrl(rawLink);
      const sourceName = xmlSource(block) || "Bing News";
      const imageUrl = xmlImage(block);
      const kind = DARTS_P9_DISCOVERY_QUERIES.includes(plan.query) ? "news" as const : classifyHeadline(title, summary);
      const explicitScore = explicitScoreFromText(`${title} ${summary}`);
      return {
        id: `bing-${sport}-${plan.scope}-${qIndex}-${index}-${normalizeHeadlineKey(title).replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: summary && summary !== title ? summary.slice(0, 320) : null,
        publishedAt,
        sourceName,
        sourceUrl,
        imageUrl,
        kind,
        resultLabel: kind === "result" ? (explicitScore ? `Score ${explicitScore}` : "Résultat publié") : null,
        scope: plan.scope,
        scopeLabel: plan.scopeLabel,
      } satisfies IntelligenceNews;
    }).filter((row) => row.title.length >= 8);
  }));
  return uniqNews(feeds.flatMap((result) => result.status === "fulfilled" ? result.value : []))
    .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")))
    .slice(0, 100);
}

async function yahooSoccerNews(lang: string): Promise<IntelligenceNews[]> {
  try {
    const response = await timedFetch("https://sports.yahoo.com/soccer/rss/", {
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "MULTISPORTS-SCORING-LIVE/1.0" },
    }, 3200);
    if (!response.ok) return [];
    const xml = await response.text();
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 28);
    return items.map((match, index) => {
      const block = match[1];
      const title = xmlTag(block, "title");
      const summary = xmlTag(block, "description");
      const publishedRaw = xmlTag(block, "pubDate");
      const parsed = new Date(publishedRaw);
      const publishedAt = Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
      const sourceUrl = absoluteHttpUrl(xmlTag(block, "link"));
      const imageUrl = xmlImage(block);
      const kind = classifyHeadline(title, summary);
      const explicitScore = explicitScoreFromText(`${title} ${summary}`);
      return {
        id: `yahoo-foot-${index}-${normalizeHeadlineKey(title).replace(/\s+/g, "-").slice(0, 42)}`,
        title,
        summary: summary && summary !== title ? summary.slice(0, 320) : null,
        publishedAt,
        sourceName: "Yahoo Sports",
        sourceUrl,
        imageUrl,
        kind,
        resultLabel: kind === "result" ? (explicitScore ? `Score ${explicitScore}` : "Résultat publié") : null,
        scope: "world" as IntelligenceScope,
        scopeLabel: "Monde",
      } satisfies IntelligenceNews;
    }).filter((row) => row.title.length >= 8);
  } catch {
    return [];
  }
}

function extractOpenAIText(body: any): string {
  if (typeof body?.output_text === "string" && body.output_text.trim()) return body.output_text.trim();
  for (const item of arr(body?.output)) {
    if (item?.type !== "message") continue;
    for (const content of arr(item?.content)) {
      if ((content?.type === "output_text" || content?.type === "text") && typeof content?.text === "string") return content.text.trim();
    }
  }
  return "";
}

function parseAiJson(text: string): any {
  const clean = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(clean.slice(start, end + 1)); } catch { return null; }
}

async function openAiWebIntelligence(env: Env, sport: string, lang: string): Promise<IntelligenceNews[]> {
  const key = str(env?.OPENAI_API_KEY).trim();
  const spec = INTELLIGENCE_SPECS[sport];
  if (!key || !spec) return [];
  const model = str(env?.LIVE_INTELLIGENCE_MODEL).trim() || "gpt-6-luna";
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Today is ${today}. Search the web broadly for the latest verified ${spec.label} competition news, explicit match results and scores, current live events, rankings/performances and upcoming events from the last 60 days and the next 45 days. Include professional, semi-professional, national federation, regional, county/state/provincial, club, grassroots and amateur tournaments whenever public results exist. Cover the user-language area AND Europe/continental circuits AND the rest of the world; never let one country or one federation dominate. For darts explicitly include PDC (majors, ProTour, Players Championship, Challenge Tour, Development Tour, Women’s Series, Asian Tour, Nordic & Baltic, European Tour, World Series and qualifiers), WDF ranking events and member federations, MODUS, DartConnect/DCTV leagues and tournaments, CDC North America/Latin America, ADO USA national/area/qualifier events, Canada, France, Benelux/DACH, Spain, Italy, Poland, Czechia and the Balkans, Japan (JDA/JDO/JSFD), Philippines NDFP, India, Brazil OBD, South Africa, Australia, New Zealand, Middle East and other Asian/African federations whenever public results exist. Do not let UK/PDC events crowd out national, regional or amateur events from other countries. Prioritize official federation/tour/league/club result pages, tournament platforms, brackets and reputable specialist sports media. Search beyond top-tier professional circuits: lower divisions, qualifiers, youth, women, veterans, county/state/provincial, regional and amateur events are all valuable when verifiable. Return ONLY valid JSON with this exact shape: {"items":[{"title":"...","summary":"...","publishedAt":"ISO date or null","sourceName":"...","sourceUrl":"https://...","imageUrl":"https://... or null","kind":"news|result|live|upcoming","resultLabel":"explicit published score/result or null","scope":"local|regional|world","scopeLabel":"country/region/world label"}]}. Maximum 100 items. Prefer concrete result items with explicit scores and competition/round names over generic previews. ALWAYS cover three mandatory scopes: (1) local sources relevant to the requested language/country, (2) regional/continental sources, and (3) worldwide sources and major international circuits. The selected language is a priority, never a geographic filter. For example fr must include France/francophone + Europe + World; zh must include China + Asia + World; ja must include Japan + Asia + World; en must include UK/Ireland + North America + Oceania + World. IMPORTANT: never invent a score, winner, date or live status. resultLabel may contain a numeric score ONLY when a searched source explicitly states that score. Language for title/summary: ${lang || "fr"}.`;
  const response = await timedFetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      reasoning: { effort: "low" },
      tools: [{ type: "web_search", search_context_size: "low" }],
      tool_choice: "auto",
      include: ["web_search_call.action.sources"],
      input: prompt,
    }),
  }, 7500);
  if (!response.ok) throw new Error(`OpenAI web search HTTP ${response.status}`);
  const body = await response.json().catch(() => null) as any;
  const parsed = parseAiJson(extractOpenAIText(body));
  const rows = arr(parsed?.items).map((item, index): IntelligenceNews | null => {
    const title = str(item?.title).trim();
    const sourceUrl = str(item?.sourceUrl).trim();
    if (!title || !/^https:\/\//i.test(sourceUrl)) return null;
    const requested = str(item?.kind).toLowerCase();
    const kind: IntelligenceKind = (["news", "result", "live", "upcoming"] as string[]).includes(requested) ? requested as IntelligenceKind : classifyHeadline(title, str(item?.summary));
    const date = new Date(str(item?.publishedAt));
    return {
      id: `ai-${sport}-${index}-${normalizeHeadlineKey(title).replace(/\s+/g, "-").slice(0, 42)}`,
      title,
      summary: str(item?.summary).trim().slice(0, 320) || null,
      publishedAt: Number.isFinite(date.getTime()) ? date.toISOString() : null,
      sourceName: str(item?.sourceName).trim() || "Web",
      sourceUrl,
      imageUrl: absoluteHttpUrl(str(item?.imageUrl)) || null,
      kind,
      resultLabel: kind === "result" ? (str(item?.resultLabel).trim().slice(0, 120) || "Résultat publié") : null,
      scope: (["local", "regional", "world"] as string[]).includes(str(item?.scope).toLowerCase()) ? str(item?.scope).toLowerCase() as IntelligenceScope : "world",
      scopeLabel: str(item?.scopeLabel).trim().slice(0, 80) || "Monde",
    };
  }).filter(Boolean) as IntelligenceNews[];
  return uniqNews(rows).slice(0, sport === "foot" ? 80 : sport === "darts" ? 100 : 64);
}


async function openAiFocusedHistory(env: Env, sport: string, lang: string, mode: "archive" | "calendar", rangeLabel?: string, geographyLabel?: string): Promise<IntelligenceNews[]> {
  const key = str(env?.OPENAI_API_KEY).trim();
  const spec = INTELLIGENCE_SPECS[sport];
  if (!key || !spec) return [];
  const model = str(env?.LIVE_INTELLIGENCE_MODEL).trim() || "gpt-6-luna";
  const today = new Date();
  const currentYear = today.getUTCFullYear();
  const todayIso = today.toISOString().slice(0,10);
  const geoFocus = geographyLabel ? ` Geographic focus for this pass: ${geographyLabel}. Still include cross-border/international competitions relevant to that geography.` : "";
  const focus = mode === "archive"
    ? `Search verified historical results for ${spec.label}. ${rangeLabel ? `Concentrate specifically on seasons/years ${rangeLabel}.` : "Cover the current season and historical archives."}${geoFocus} Include official international competitions, every national federation/league you can verify, lower divisions, regional/county/state/provincial leagues, club competitions, qualifiers, youth, women, veterans and amateur tournaments. Prefer explicit match scores, final standings, winners/finalists and official archive pages. Do not focus only on elite competitions or English-language countries.`
    : `Search verified upcoming ${spec.label} events from ${todayIso} through the next 18 months.${geoFocus} Cover official world/continental tours, national federations, regional/county/state/provincial calendars, club leagues, qualifiers, youth, women, veterans and amateur tournaments. Prefer official calendar/event pages and provide event dates whenever stated.`;
  const prompt = `${focus} The app language is ${lang || "fr"}, but geography must remain worldwide. Return ONLY valid JSON with shape {"items":[{"title":"...","summary":"...","publishedAt":"ISO date or null","sourceName":"...","sourceUrl":"https://...","imageUrl":"https://... or null","kind":"news|result|live|upcoming","resultLabel":"explicit published score/result/date or null","scope":"local|regional|world","scopeLabel":"country/region/competition label"}]}. Maximum 300 items. Never invent a score, winner, date, competition or URL. For archive mode, result items are strongly preferred. For calendar mode, upcoming items are strongly preferred. Current year: ${currentYear}.`;
  const response = await timedFetch("https://api.openai.com/v1/responses", {
    method:"POST",
    headers:{"content-type":"application/json", Authorization:`Bearer ${key}`},
    body: JSON.stringify({ model, reasoning:{effort:"low"}, tools:[{type:"web_search",search_context_size:"medium"}], tool_choice:"auto", input:prompt }),
  }, 12000);
  if (!response.ok) throw new Error(`OpenAI ${mode} HTTP ${response.status}`);
  const body = await response.json().catch(() => null) as any;
  const parsed = parseAiJson(extractOpenAIText(body));
  const rows = arr(parsed?.items).map((item,index): IntelligenceNews | null => {
    const title=str(item?.title).trim();
    const sourceUrl=str(item?.sourceUrl).trim();
    if (!title || !/^https:\/\//i.test(sourceUrl)) return null;
    const requested=str(item?.kind).toLowerCase();
    const kind: IntelligenceKind=(['news','result','live','upcoming'] as string[]).includes(requested) ? requested as IntelligenceKind : classifyHeadline(title,str(item?.summary));
    const date=new Date(str(item?.publishedAt));
    return {
      id:`ai-${mode}-${sport}-${normalizeHeadlineKey(geographyLabel || rangeLabel || "global").replace(/\s+/g,'-').slice(0,18)}-${index}-${normalizeHeadlineKey(title).replace(/\s+/g,'-').slice(0,42)}`,
      title,
      summary:str(item?.summary).trim().slice(0,320)||null,
      publishedAt:Number.isFinite(date.getTime())?date.toISOString():null,
      sourceName:str(item?.sourceName).trim()||"Web",
      sourceUrl,
      imageUrl:absoluteHttpUrl(str(item?.imageUrl))||null,
      kind,
      resultLabel:str(item?.resultLabel).trim().slice(0,140)||null,
      scope:(["local","regional","world"] as string[]).includes(str(item?.scope).toLowerCase()) ? str(item?.scope).toLowerCase() as IntelligenceScope : "world",
      scopeLabel:str(item?.scopeLabel).trim().slice(0,100)||"Monde",
    };
  }).filter(Boolean) as IntelligenceNews[];
  return uniqNews(rows).slice(0,300);
}

const ARCHIVE_GEOGRAPHY_SWEEPS = [
  "Europe: all national federations, domestic leagues, regional/county structures and amateur tournaments, not only UK",
  "Americas: North America, Central America, Caribbean and South America, including national federations and local/amateur circuits",
  "Asia and Middle East: East Asia, South Asia, Southeast Asia, Central Asia and Middle East national/regional competitions",
  "Africa: national federations, continental competitions, regional leagues and amateur tournaments",
  "Oceania: Australia, New Zealand and Pacific national/regional/amateur competitions",
];

const CALENDAR_GEOGRAPHY_SWEEPS = [
  "Europe and all European national federations / regional circuits",
  "Americas including North, Central, Caribbean and South America",
  "Asia, Middle East and Africa",
  "Oceania including Australia, New Zealand and Pacific nations",
];

DIRECT_CALENDAR_PAGES.darts.push(
  { url: "https://www.pdc-asia.tv/", sourceName: "PDC Asian Tour", scope: "regional", scopeLabel: "Asie / calendrier" },
  { url: "https://dartscircuit.com/vault/", sourceName: "ADC VAULT", scope: "regional", scopeLabel: "Tournois amateurs" },
  { url: "https://www.dartconnect.com/fans/", sourceName: "DartConnect", scope: "world", scopeLabel: "Tournois / calendrier public" },
);

async function archiveOverview(env: Env, sport: string, lang: string) {
  const central = await readCentralLiveArchive(env, sport, lang);
  if (archiveIsFresh(central, CENTRAL_ARCHIVE_FRESH_MS) && !!central?.results?.some(hasCompleteResult)) {
    const index = await readCentralCompetitionIndex(env, sport, lang);
    return { status:200, ttl:3600, payload:{
      sport, configured:true, automaticData:true, provider:"official_links", plan:"archive-central",
      dataAsOf:central!.updatedAt, liveAvailable:false, liveReason:"Archives centrales R2 réutilisées sans nouvelle collecte web.",
      live:[], fixtures:central!.fixtures || [], results:central!.results || [], events:central!.events || [], news:[],
      competitionIndex:index?.competitions || [],
      archiveStorage:{ enabled:true, persistent:true, reused:true, updatedAt:central!.updatedAt, results:central!.results.length, fixtures:central!.fixtures.length, events:central!.events.length, competitions:index?.competitions.length || 0 },
      warnings:[],
    } };
  }
  const base = await fastOverview(env,sport,lang);
  let providerHistory: NormalResult[] = [];
  if (sport === "darts") {
    const direct = await directDartsResults(lang,"deep").catch(()=>({results:[] as NormalResult[],fixtures:[] as NormalMatch[],events:[] as NormalEvent[]}));
    providerHistory.push(...direct.results);
    if (str(env.DARTS_API_KEY).trim()) {
      try {
        const first = await apiFetch(DARTS_BASE,str(env.DARTS_API_KEY).trim(),"/results?limit=200");
        if (first.ok) providerHistory.push(...(await dartsApiMorePages(str(env.DARTS_API_KEY).trim(),"results",first,8)).map(normalizeDartResult).map(addDartsApiSearchMeta));
      } catch {}
    }
  }
  const results = applyCompetitionMeta(sport,uniqNormalResults([...arr(base.payload?.results),...providerHistory])).slice(0,50_000);
  const payload = await persistAndMergeCentralArchive(env,sport,lang,{...base.payload,plan:"archive",live:[],liveAvailable:false,news:[],
    results,configured:results.length>0||!!base.payload?.configured,automaticData:results.length>0||!!base.payload?.configured});
  return {status:200,ttl:3600,payload};
}

async function calendarOverview(env: Env, sport: string, lang: string) {
  const central = await readCentralLiveArchive(env, sport, lang);
  if (central?.calendarCollectedAt && archiveIsFresh({...central,updatedAt:central.calendarCollectedAt}, CENTRAL_CALENDAR_FRESH_MS) && (central?.fixtures?.length || central?.events?.length)) {
    const index = await readCentralCompetitionIndex(env, sport, lang);
    return { status:200, ttl:900, payload:{
      sport, configured:true, automaticData:true, provider:"official_links", plan:"calendar-central",
      dataAsOf:central!.updatedAt, liveAvailable:false, liveReason:"Calendrier central R2 réutilisé sans nouvelle collecte web.",
      live:[], fixtures:central!.fixtures || [], results:[], events:(central!.events || []).filter((row) => row.status === "upcoming" || row.status === "live" || row.status === "info"), news:[],
      competitionIndex:index?.competitions || [],
      archiveStorage:{ enabled:true, persistent:true, reused:true, updatedAt:central!.updatedAt, results:central!.results.length, fixtures:central!.fixtures.length, events:central!.events.length, competitions:index?.competitions.length || 0 },
      warnings:[],
    } };
  }
  const base = await fastOverview(env,sport,lang,true);
  const events = (arr(base.payload?.events) as NormalEvent[]).filter(row=>row.status==="upcoming"&&!isEditorialRecord(row));
  const fixtures = withoutFinishedFixtures(arr(base.payload?.fixtures) as NormalMatch[], arr(base.payload?.results), arr(base.payload?.live).filter(row=>freshLive(row)));
  const payload = await persistAndMergeCentralArchive(env,sport,lang,{...base.payload,plan:"calendar",live:[],liveAvailable:false,
    results:arr(base.payload?.results),news:[],fixtures,events,configured:fixtures.length>0||events.length>0,automaticData:fixtures.length>0||events.length>0});
  return {status:200,ttl:900,payload};
}

function parseLeadingScoreName(line: string) {
  const m = String(line || "").trim().match(/^(\d{1,2})\s+(.{2,90})$/);
  if (!m) return null;
  const score = Number(m[1]);
  const name = m[2].trim();
  if (!Number.isFinite(score) || !name || /^match\b/i.test(name)) return null;
  return { score, name };
}

function parseTrailingScoreName(line: string) {
  const m = String(line || "").trim().match(/^(.{2,100}?)\s+(\d{1,2})$/);
  if (!m) return null;
  const score = Number(m[2]);
  const name = m[1].trim();
  if (!Number.isFinite(score) || !name || /^match\b/i.test(name)) return null;
  return { score, name };
}


function cleanDartsInfoName(value: string) {
  return String(value || "")
    .replace(/[🏴🇦-🇿]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:Latest results|Event Results|All results|Recently finished)\s*/i, "")
    .trim()
    .slice(0, 90);
}

function parseDartsInfoResults(html: string): NormalResult[] {
  const lines = htmlLines(html);
  const out: NormalResult[] = [];
  let competition = "DartsInfo · résultats récents";
  for (let i = 0; i < lines.length && out.length < 80; i += 1) {
    const line = lines[i];
    const eventLabel = line.match(/^Latest results\s+(.{4,100})$/i);
    if (eventLabel) {
      competition = eventLabel[1].trim();
      continue;
    }
    const score = line.match(/(\d{1,2})\s*[–—-]\s*(\d{1,2})/);
    if (!score || score.index == null) continue;
    const left = cleanDartsInfoName(line.slice(0, score.index));
    let tail = line.slice(score.index + score[0].length).trim();
    tail = tail.split(/(?:→|·\s*(?:Final|Semi|Quarter|Last|Round|Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b)/i)[0];
    const right = cleanDartsInfoName(tail);
    if (left.length < 2 || right.length < 2 || left.length > 90 || right.length > 90) continue;
    const aScore = Number(score[1]);
    const bScore = Number(score[2]);
    if (!Number.isFinite(aScore) || !Number.isFinite(bScore) || aScore === bScore) continue;
    const winner = aScore > bScore ? { name: left, score: aScore } : { name: right, score: bScore };
    const loser = aScore > bScore ? { name: right, score: bScore } : { name: left, score: aScore };
    out.push({
      id: `dartsinfo-${i}-${winner.name}-${loser.name}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 120),
      playedOn: null,
      competition,
      round: null,
      winner,
      loser,
      raw: { source: "DartsInfo", sourceUrl: "https://dartsinfo.co.uk/" },
      sourceName: "DartsInfo", sourceUrl: "https://dartsinfo.co.uk/",
    });
  }
  return out;
}

function cleanScoreSide(value: string) {
  return String(value || "")
    .replace(/\(\d{1,3}\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:Quarterfinals?|Semifinals?|Final|Round of \d+|Last \d+)\s*/i, "")
    .trim()
    .slice(0, 100);
}

function parseGenericDartsScoreLines(html: string, sourceName: string, sourceUrl: string, competition: string, limit = 90): NormalResult[] {
  const lines = htmlLines(html);
  const out: NormalResult[] = [];
  let round: string | null = null;
  for (let i = 0; i < lines.length && out.length < limit; i += 1) {
    const line = lines[i];
    if (/^(quarter-?finals?|semi-?finals?|final|round (?:of )?\d+|last \d+)$/i.test(line)) { round = line; continue; }
    const match = line.match(/^(.{2,100}?)\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+(.{2,100})$/);
    if (!match) continue;
    const left = cleanScoreSide(match[1]);
    const right = cleanScoreSide(match[4]);
    const aScore = Number(match[2]);
    const bScore = Number(match[3]);
    if (!left || !right || left === right || aScore === bScore || /^(october|september|august|july|june|may|april|march|february|january)\b/i.test(left)) continue;
    const winner = aScore > bScore ? { name: left, score: aScore } : { name: right, score: bScore };
    const loser = aScore > bScore ? { name: right, score: bScore } : { name: left, score: aScore };
    out.push({
      id: `${sourceName}-${i}-${winner.name}-${loser.name}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 120),
      playedOn: null, competition, round, winner, loser,
      raw: { source: sourceName, sourceUrl }, sourceName, sourceUrl,
    });
  }
  return out;
}

function parseDartsNzResults(html: string): NormalResult[] {
  const lines = htmlLines(html);
  const out: NormalResult[] = [];
  let section = "Darts New Zealand";
  let round: string | null = null;
  let pending: { score: number; name: string; index: number } | null = null;
  const roundRx = /^(Last\s+\d+|Quarter-?finals?|Semi-?finals?|Final)$/i;
  const sectionRx = /^(Mens|Ladies|Mixed|Open|Youth|Junior|Pairs|Teams?).{0,70}$/i;
  for (let i = 0; i < lines.length && out.length < 180; i += 1) {
    const line = lines[i];
    if (sectionRx.test(line) && !roundRx.test(line)) {
      section = line.slice(0, 90);
      pending = null;
      continue;
    }
    if (roundRx.test(line)) {
      round = line.replace(/^Quarterfinals$/i, "Quarter-finals").replace(/^Semifinals$/i, "Semi-finals");
      pending = null;
      continue;
    }
    if (/^Winner$/i.test(line)) { pending = null; continue; }
    if (!round) continue;
    const candidate = parseTrailingScoreName(line);
    if (!candidate) continue;
    if (!pending) { pending = { ...candidate, index: i }; continue; }
    const a = pending;
    const b = candidate;
    pending = null;
    if (a.name === b.name || a.score === b.score) continue;
    const winner = a.score > b.score ? a : b;
    const loser = a.score > b.score ? b : a;
    out.push({
      id: `dartsnz-${section}-${round}-${a.index}-${winner.name}-${loser.name}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 150),
      playedOn: null,
      competition: `Darts New Zealand · ${section}`,
      round,
      winner: { name: winner.name, score: winner.score, countryCode: "NZ" },
      loser: { name: loser.name, score: loser.score, countryCode: "NZ" },
      raw: { source: "Darts New Zealand", sourceUrl: "https://dartsnz.nz/results/" },
      sourceName: "Darts New Zealand", sourceUrl: "https://dartsnz.nz/results/",
    });
  }
  return uniqNormalResults(out);
}

const DARTS_COUNTRY_CODES: Record<string, string> = {
  "england":"GB", "scotland":"GB", "wales":"GB", "northern ireland":"GB", "ireland":"IE",
  "netherlands":"NL", "germany":"DE", "belgium":"BE", "australia":"AU", "new zealand":"NZ",
  "canada":"CA", "usa":"US", "united states":"US", "czechia":"CZ", "czech republic":"CZ", "poland":"PL",
  "austria":"AT", "sweden":"SE", "denmark":"DK", "norway":"NO", "finland":"FI", "france":"FR",
  "spain":"ES", "italy":"IT", "portugal":"PT", "japan":"JP", "china":"CN"
};
const DARTS_COUNTRY_WORDS = new Set(Object.keys(DARTS_COUNTRY_CODES));
function parseAllThingsPlayerLine(line: string): NormalPlayer | null {
  let value = String(line || "").replace(/\s+/g, " ").trim();
  if (!value) return null;
  for (const country of Object.keys(DARTS_COUNTRY_CODES).sort((a, b) => b.length - a.length)) {
    const rx = new RegExp(`\\s+${country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    if (rx.test(value)) return { name: value.replace(rx, "").trim(), countryCode: DARTS_COUNTRY_CODES[country] };
  }
  return { name: value };
}
function plausibleDartsPlayerLine(line: string) {
  const value = String(line || "").trim();
  if (value.length < 3 || value.length > 80) return false;
  if (DARTS_COUNTRY_WORDS.has(value.toLowerCase())) return false;
  if (/^(final|result|semi|quarter|round|best of|match report|leg-by-leg|more match|archive|past pdc|completed|pdc match|today|yesterday|tomorrow|results)$/i.test(value)) return false;
  if (/^\d+(?:\.\d+)?%?$/.test(value) || /^\d{1,2}\s+\d{1,2}$/.test(value) || /^[A-Z]{1,3}$/.test(value)) return false;
  if (/(3-dart avg|180s|checkout|100\+|140\+|highest checkout)/i.test(value)) return false;
  return /[a-zÀ-ÿ]/i.test(value);
}

function parseAllThingsDartsResultPage(html: string, sourceUrl: string, fallbackCompetition = "PDC · résultats récents"): NormalResult[] {
  const lines = htmlLines(html);
  const out: NormalResult[] = [];
  for (let i = 0; i < lines.length && out.length < 180; i += 1) {
    const score = lines[i].match(/^(\d{1,2})\s+(\d{1,2})$/);
    if (!score || Number(score[1]) === Number(score[2])) continue;
    let left: NormalPlayer | null = null;
    let right: NormalPlayer | null = null;
    let competition = fallbackCompetition;
    let round: string | null = null;
    for (let j = i - 1; j >= Math.max(0, i - 7); j -= 1) {
      if (!left && plausibleDartsPlayerLine(lines[j])) left = parseAllThingsPlayerLine(lines[j]);
      if (/(championship|trophy|masters|grand prix|open|matchplay|world series|premier league)/i.test(lines[j])) {
        competition = lines[j].replace(/\s+(Final|Semi-finals?|Quarter-finals?|Round of \d+)$/i, "").trim().slice(0, 100) || fallbackCompetition;
        const rm = lines[j].match(/(Final|Semi-finals?|Quarter-finals?|Round of \d+)$/i);
        if (rm) round = rm[1];
        break;
      }
    }
    for (let j = i + 1; j <= Math.min(lines.length - 1, i + 7); j += 1) {
      if (plausibleDartsPlayerLine(lines[j])) { right = parseAllThingsPlayerLine(lines[j]); break; }
    }
    if (!left || !right || left.name === right.name) continue;
    const aScore = Number(score[1]);
    const bScore = Number(score[2]);
    const leftScored: NormalPlayer = { ...left, score: aScore };
    const rightScored: NormalPlayer = { ...right, score: bScore };
    const winner = aScore > bScore ? leftScored : rightScored;
    const loser = aScore > bScore ? rightScored : leftScored;
    out.push({
      id: `allthings-${competition}-${round || "match"}-${i}-${winner.name}-${loser.name}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 150),
      playedOn: null, competition, round, winner, loser,
      raw: { source: "All Things Darts", sourceUrl }, sourceName: "All Things Darts", sourceUrl,
    });
  }
  return uniqNormalResults(out);
}

async function allThingsDartsStructuredResults(): Promise<NormalResult[]> {
  const hub = "https://allthingsdarts.dartscores.co.uk/past-tournaments";
  try {
    const html = await fetchOfficialHtml(hub);
    const links: Array<{ url: string; title: string }> = [{ url: "https://allthingsdarts.dartscores.co.uk/results", title: "PDC · résultats récents" }];
    const seen = new Set(links.map((row) => row.url));
    const rx = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(html)) && links.length < 8) {
      const title = stripTags(m[2]).replace(/\s+/g, " ").trim();
      if (!/(players championship|championship|trophy|masters|grand prix|open|matchplay|world series)/i.test(title)) continue;
      const url = absoluteHttpUrl(decodeHtml(m[1]), hub);
      if (!url || seen.has(url) || !/allthingsdarts\.dartscores\.co\.uk/i.test(url)) continue;
      seen.add(url);
      links.push({ url, title: title.slice(0, 100) });
    }
    const settled = await Promise.allSettled(links.map(async ({ url, title }) => parseAllThingsDartsResultPage(await fetchOfficialHtml(url), url, title)));
    return uniqNormalResults(settled.flatMap((row) => row.status === "fulfilled" ? row.value : [])).slice(0, 300);
  } catch { return []; }
}

async function liveDartsStructuredResults(): Promise<NormalResult[]> {
  const hub = "https://www.live-darts.com/pdc-darts-news/";
  try {
    const html = await fetchOfficialHtml(hub);
    const links: Array<{ url: string; title: string }> = [];
    const seen = new Set<string>();
    const rx = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(html)) && links.length < 7) {
      const title = stripTags(m[2]);
      if (!/(results|live scores|schedule of play|draw)/i.test(title) || !/2026|darts/i.test(title)) continue;
      const url = absoluteHttpUrl(decodeHtml(m[1]), hub);
      if (!url || seen.has(url) || !/live-darts\.com/i.test(url)) continue;
      seen.add(url); links.push({ url, title });
    }
    const settled = await Promise.allSettled(links.map(async ({ url, title }) => {
      const page = await fetchOfficialHtml(url);
      return parseGenericDartsScoreLines(page, "LiveDarts", url, title.replace(/\s*\|.*$/, "").slice(0, 90), 70);
    }));
    return uniqNormalResults(settled.flatMap((row) => row.status === "fulfilled" ? row.value : [])).slice(0, 160);
  } catch { return []; }
}

function resultSourceKey(row: NormalResult) {
  return String(row.sourceName || (row.raw as any)?.source || "OTHER").toUpperCase();
}

function diversifyDartsResults(rows: NormalResult[], max = 180) {
  const unique = uniqNormalResults(rows);
  const buckets = new Map<string, NormalResult[]>();
  unique.forEach((row) => {
    const key = resultSourceKey(row);
    const bucket = buckets.get(key) || []; bucket.push(row); buckets.set(key, bucket);
  });
  const keys = Array.from(buckets.keys());
  const out: NormalResult[] = [];
  let index = 0;
  while (out.length < max && keys.some((key) => index < (buckets.get(key)?.length || 0))) {
    for (const key of keys) {
      const row = buckets.get(key)?.[index];
      if (row) out.push(row);
      if (out.length >= max) break;
    }
    index += 1;
  }
  return out;
}

async function directDartsResults(lang: string, depth: "fast" | "deep" = "deep"): Promise<{ results: NormalResult[]; fixtures: NormalMatch[]; events: NormalEvent[] }> {
  const results: NormalResult[] = [];
  const fixtures: NormalMatch[] = [];
  const events: NormalEvent[] = [];

  const [modusReq, nzReq, dartsInfoReq, modusHomeReq, cdcReq, liveDartsReq, allThingsReq] = await Promise.allSettled([
    fetchOfficialHtml("https://modussuperseries.com/results"),
    depth === "deep" ? fetchOfficialHtml("https://dartsnz.nz/results/") : Promise.resolve(""),
    depth === "deep" ? fetchOfficialHtml("https://dartsinfo.co.uk/") : Promise.resolve(""),
    fetchOfficialHtml("https://modussuperseries.com/"),
    depth === "deep" ? fetchOfficialHtml("https://champdarts.com/blog/blog-single-author-full/") : Promise.resolve(""),
    depth === "deep" ? liveDartsStructuredResults() : Promise.resolve([] as NormalResult[]),
    depth === "deep" ? allThingsDartsStructuredResults() : Promise.resolve([] as NormalResult[]),
  ]);

  if (modusReq.status === "fulfilled") {
    const lines = htmlLines(modusReq.value);
    for (let i = 0; i < lines.length - 2 && results.length < 70; i += 1) {
      if (!/^Match\s+\d+$/i.test(lines[i])) continue;
      const a = parseLeadingScoreName(lines[i + 1]);
      const b = parseLeadingScoreName(lines[i + 2]);
      if (!a || !b || (a.score === 0 && b.score === 0)) continue;
      const winner = a.score >= b.score ? a : b;
      const loser = a.score >= b.score ? b : a;
      results.push({
        id: `modus-${i}-${winner.name}-${loser.name}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 120),
        playedOn: null,
        competition: "MODUS Super Series",
        round: lines[i],
        winner: { name: winner.name, score: winner.score },
        loser: { name: loser.name, score: loser.score },
        raw: { source: "MODUS", sourceUrl: "https://modussuperseries.com/results" }, sourceName: "MODUS", sourceUrl: "https://modussuperseries.com/results",
      });
    }
  }

  if (nzReq.status === "fulfilled" && nzReq.value) {
    results.push(...parseDartsNzResults(nzReq.value));
  }

  if (dartsInfoReq.status === "fulfilled") {
    results.push(...parseDartsInfoResults(dartsInfoReq.value));
  }

  if (cdcReq.status === "fulfilled" && cdcReq.value) {
    results.push(...parseGenericDartsScoreLines(cdcReq.value, "CDC", "https://champdarts.com/blog/blog-single-author-full/", "CDC · North America / Latin America", 110));
  }
  if (liveDartsReq.status === "fulfilled") results.push(...liveDartsReq.value);
  if (allThingsReq.status === "fulfilled") results.push(...allThingsReq.value);

  if (modusHomeReq.status === "fulfilled") {
    const lines = htmlLines(modusHomeReq.value);
    const start = lines.findIndex((line) => /Upcoming Fixtures/i.test(line));
    const slice = start >= 0 ? lines.slice(start + 1, start + 90) : lines;
    for (let i = 0; i < slice.length - 2 && fixtures.length < 36; i += 1) {
      const time = slice[i].match(/^(\d{1,2}:\d{2})$/)?.[1];
      if (!time) continue;
      const a = slice[i + 1];
      const b = slice[i + 2];
      if (!a || !b || /watch live/i.test(a) || /watch live/i.test(b) || a.length > 80 || b.length > 80) continue;
      const now = new Date();
      const [hh, mm] = time.split(":").map(Number);
      const starts = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hh, mm));
      if (starts.getTime() < now.getTime() - 2 * 3600_000) starts.setUTCDate(starts.getUTCDate() + 1);
      fixtures.push({
        id: `modus-fixture-${i}-${a}-${b}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 120),
        competition: "MODUS Super Series",
        round: "Upcoming fixture",
        startsAt: starts.toISOString(),
        date: starts.toISOString().slice(0, 10),
        players: [{ name: a }, { name: b }],
        raw: { source: "MODUS", sourceUrl: "https://modussuperseries.com/" }, sourceName: "MODUS", sourceUrl: "https://modussuperseries.com/",
      });
    }
  }

  return { results: diversifyDartsResults(results, depth === "deep" ? 50_000 : 100), fixtures: fixtures.slice(0, depth === "deep" ? 50_000 : 64), events: events.slice(0, depth === "deep" ? 50_000 : 500) };
}

const FOOTBALL_DATA_BASE = "https://api.football-data.org/v4";

// Authorized data only. The authenticated provider is queried lazily, when the
// user opens a competition's standings, and cached at the Cloudflare edge.
async function footballOfficialStandings(env: Env, request: URL) {
  const competition = str(request.searchParams.get("competition")).trim().slice(0, 140);
  const country = str(request.searchParams.get("country")).trim().slice(0, 100);
  const code = footballCompetitionCode(competition, country);
  const unavailable = (reason: string, ttl = 600) => ({status:200,ttl,payload:{
    available:false, sport:"foot", competition, season:null, sourceName:null,
    sourceUrl:null, updatedAt:null, tables:[], reason,
  }});
  if (!code) return unavailable("Compétition non identifiée de façon certaine dans le fournisseur.");
  const key = str(env?.FOOTBALL_DATA_API_KEY).trim();
  if (!key) return unavailable("FOOTBALL_DATA_API_KEY non configurée côté Cloudflare.");
  const season = str(request.searchParams.get("season")).trim();
  if (season && !/^(19[7-9]\d|20\d{2})$/.test(season)) return unavailable("Saison non reconnue.");
  const address = `${FOOTBALL_DATA_BASE}/competitions/${code}/standings${season ? `?season=${season}` : ""}`;
  try {
    const upstream = await timedFetch(address, {headers:{Accept:"application/json", "X-Auth-Token":key}}, 5000);
    if (upstream.status === 429) return unavailable("Limite temporaire du fournisseur atteinte.", 60);
    if (!upstream.ok) return unavailable(`Classement indisponible auprès du fournisseur (${upstream.status}).`, 180);
    const body = await upstream.json().catch(() => null);
    if (!body || typeof body !== "object") return unavailable("Réponse du fournisseur invalide.", 120);
    const result = projectFootballStandings(body, competition);
    return {status:200, ttl:1200, payload:result};
  } catch {
    return unavailable("Connexion au fournisseur momentanément indisponible.", 60);
  }
}


// Football-data's competition matches subresource returns all verified rounds,
// scheduled fixtures and scores for one season. Run on demand, behind the
// existing Cloudflare edge cache; never expose the API key to the client.
async function footballCompetitionMatches(env: Env, request: URL) {
  const competition = str(request.searchParams.get("competition")).trim().slice(0, 140);
  const country = str(request.searchParams.get("country")).trim().slice(0, 100);
  const season = str(request.searchParams.get("season")).trim();
  const unavailable = (reason: string, ttl = 600) => ({status:200,ttl,payload:{
    available:false,sport:"foot",competition,season:season || null,sourceName:null,sourceUrl:null,
    updatedAt:null,matches:[],reason,
  }});
  const code = footballCompetitionCode(competition, country);
  if (!code) return unavailable("Compétition non identifiée sans ambiguïté.");
  if (season && !/^(19[7-9]\d|20\d{2})$/.test(season)) return unavailable("Saison non reconnue.");
  const token = str(env?.FOOTBALL_DATA_API_KEY).trim();
  if (!token) return unavailable("FOOTBALL_DATA_API_KEY non configurée.");
  const endpoint = `${FOOTBALL_DATA_BASE}/competitions/${code}/matches${season ? `?season=${season}` : ""}`;
  try {
    const upstream = await timedFetch(endpoint, {headers:{Accept:"application/json","X-Auth-Token":token}}, 6000);
    if (upstream.status === 429) return unavailable("Quota du fournisseur momentanément atteint.",60);
    if (!upstream.ok) return unavailable(`Rencontres indisponibles chez le fournisseur (${upstream.status}).`,180);
    const raw = await upstream.json().catch(() => null);
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.matches)) return unavailable("Réponse du fournisseur invalide.",120);
    return {status:200,ttl:900,payload:projectFootballCompetitionMatches(raw,competition,season || null)};
  } catch { return unavailable("Connexion au fournisseur momentanément indisponible.",60); }
}


// Verified provider feeds are separate from personal backups and existing LIVE
// archives. A federation/authorized collector can upload a bounded JSON record
// via the bearer-token-protected POST route; all sports use the same schema.
function managedBucket(env: Env): R2Bucket | undefined {
  return env.LIVE_OFFICIAL_BUCKET || env.USER_DATA_BUCKET;
}
async function managedOfficialStandings(env: Env, request: URL, sport: string): Promise<ManagedCompetitionResponse | null> {
  const competition = str(request.searchParams.get("competition")).trim();
  const country = str(request.searchParams.get("country")).trim();
  const season = str(request.searchParams.get("season") || "current").trim();
  const key = managedCompetitionKey(sport, country, competition, season);
  const bucket = managedBucket(env);
  if (!key || !bucket) return null;
  try {
    const object = await bucket.get(key);
    if (!object) return null;
    const raw = await object.json();
    const parsed = parseManagedCompetitionFeed(raw, sport);
    return parsed && managedFeedMatches(parsed, sport, country, competition, season) ? {...parsed,updatedAt: typeof (raw as any)?.updatedAt === "string" ? (raw as any).updatedAt : null} : null;
  } catch { return null; }
}

function dartConnectStructureKey(country:string, competition:string, season:string) {
  const key = managedCompetitionKey("darts",country,competition,season);
  return key ? `dartconnect-partner/${key}` : null;
}
async function dartConnectOfficialStructure(env:Env, request:URL) {
  const country = str(request.searchParams.get("countryCode") || request.searchParams.get("country")).trim().toUpperCase();
  const competition = str(request.searchParams.get("competition")).trim();
  const season = str(request.searchParams.get("season")).trim();
  if (!/^[A-Z]{2}$/.test(country) || !/^(?:19[7-9]\d|20\d{2})$/.test(season)) return null;
  const key = dartConnectStructureKey(country,competition,season);
  if (!key) return null;
  if (dartConnectConfigured(env)) {
    const feed = await authorizedDartConnectScores(env);
    const found = feed.structures?.find(row=>managedFeedMatches(row,"darts",country,competition,season));
    if (found) return found;
  }
  try {
    const stored = await env.USER_DATA_BUCKET?.get(key);
    const raw = await stored?.json() as any;
    const parsed = parseManagedCompetitionFeed(raw,"darts");
    if (parsed && managedFeedMatches(parsed,"darts",country,competition,season)) return {...parsed,updatedAt:raw.updatedAt || null};
  } catch {}
  return null;
}

/** Export contract for authorised federation, club or data-partner result feeds.
 * A link in SOURCES is not a feed; MSS never scrapes DartUP or private DCTV pages. */
async function importAuthorizedDartsResults(env: Env, body: any) {
  const sourceName = partnerText(body?.sourceName, 90);
  const sourceUrl = partnerText(body?.sourceUrl, 600);
  const sourceId = typeof body?.sourceId === "string" ? body.sourceId.trim() : "";
  const items = arr(body?.results);
  const origin = (() => { try { const u = new URL(sourceUrl); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; } })();
  if (body?.schemaVersion !== 1 || body?.rightsConfirmed !== true || !sourceId || !/^[a-z0-9_-]{2,56}$/i.test(sourceId) || !sourceName || !origin || !items.length || items.length > 1000)
    return { error: "invalid_results_feed", message: "schemaVersion=1, rightsConfirmed=true, sourceId (2–56 chars), sourceName, HTTPS sourceUrl and 1-1000 authorised results required." };
  const accepted: NormalResult[] = [];
  const orgUrl = (v:unknown) => {const u=directoryHttps(v);return u && new URL(u).hostname===new URL(sourceUrl).hostname ? u : undefined;};
  for (const item of items) {
    const competition = partnerText(item?.competition);
    const playedOn = validDartsPartnerDate(item?.playedOn);
    const matchId = typeof item?.id === "string" ? item.id.trim() : "";
    if (!matchId || matchId.length > 120 || !playedOn || !/^(19[7-9]\d|20\d{2})-/.test(playedOn) || !Number.isFinite(Date.parse(playedOn.slice(0,10)+"T00:00:00Z")) || new Date(playedOn.slice(0,10)+"T00:00:00Z").toISOString().slice(0,10)!==playedOn.slice(0,10) || playedOn.slice(0,10)>new Date().toISOString().slice(0,10)) continue;
    const winnerName = partnerText(item?.winner?.name, 100);
    const loserName = partnerText(item?.loser?.name, 100);
    const winnerScore = validPartnerScore(item?.winner?.score);
    const loserScore = validPartnerScore(item?.loser?.score);
    if (!competition || !playedOn || !winnerName || !loserName || winnerScore === null || loserScore === null || winnerScore <= loserScore || !distinctOfficialPlayers({id:item?.winner?.id,name:winnerName},{id:item?.loser?.id,name:loserName})) continue;
    const countryCode = partnerText(item?.countryCode || body.countryCode, 2).toUpperCase();
    const level = partnerText(item?.level || body.level, 30);
    const allowedLevels: CompetitionMeta["level"][] = ["elite","pro","semi_pro","amateur","grassroots","mixed"];
    const meta: CompetitionMeta = {
      countryCode: /^[A-Z]{2}$/.test(countryCode) ? countryCode : null,
      countryName: partnerText(item?.countryName || body.countryName, 100) || null,
      regionLabel: partnerText(item?.regionLabel || item?.competitionMeta?.regionLabel, 100) || null,
      level: allowedLevels.includes(level as CompetitionMeta["level"]) ? (level as CompetitionMeta["level"]) : "mixed",
      family: level === "grassroots" || level === "amateur" ? "amateur" : "other",
      organizations:normalizeDartsOrganizations(item?.competitionMeta?.organizations,orgUrl),
    };
    const exactUrl = partnerText(item?.sourceUrl, 600);
    let finalUrl = sourceUrl;
    try { if (exactUrl && directoryHttps(exactUrl)) finalUrl = exactUrl; } catch {}
    accepted.push({id:`partner-${sourceId}-${matchId}-${playedOn}`,playedOn,competition,
      round:partnerText(item?.round,100) || null,winner:{id:officialPlayerId(item?.winner?.id),name:winnerName,score:winnerScore,matchStats:dartConnectMatchStats(item?.winner?.matchStats),organizations:normalizeDartsOrganizations(item?.winner?.organizations,orgUrl).filter(o=>o.kind==="club")},loser:{id:officialPlayerId(item?.loser?.id),name:loserName,score:loserScore,matchStats:dartConnectMatchStats(item?.loser?.matchStats),organizations:normalizeDartsOrganizations(item?.loser?.organizations,orgUrl).filter(o=>o.kind==="club")},
      sourceName,sourceUrl:finalUrl,competitionMeta:meta});
  }
  if (!accepted.length) return { error:"no_valid_result", message:"No completed match with a stable ID, a valid past date, two names and a non-tied score." };
  // The source-partitioned V2 archive is authoritative for new authorized imports;
  // legacy V1 is updated for compatibility but its 50k-row cap does not constrain V2.
  const bucket=env.USER_DATA_BUCKET;
  if (!bucket) return {error:"archive_storage_unavailable"};
  let partitions;
  try { partitions=await appendDartsArchiveBatch(bucket,`partner-${sourceId.toLowerCase()}`.slice(0,64),accepted); }
  catch(e:any) { return {error:"archive_import_failed",message:str(e?.message || e)}; }
  const payload = await persistAndMergeCentralArchive(env, "darts", "fr", {results:accepted, fixtures:[],events:[]});
  return {ok:true,imported:accepted.length,monthlyPartitions:partitions.length,archiveResults:payload.archiveStorage?.results || 0,
    persistent:true,rejected:items.length-accepted.length,legacyPersistent:!!payload.archiveStorage?.persistent};
}

function searchValue(value: unknown) {
  return str(value).toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
function searchResultMatches(row: NormalResult, filters: {q:string;year:string;competition:string;country:string;level:string;source:string;playerId?:string}) {
  if (!row?.winner?.name || !row?.loser?.name || !row?.competition || isEditorialRecord(row) || !hasCompleteResult(row)) return false;
  if (filters.playerId && (searchValue(row.sourceName)!==searchValue(filters.source)||![row.winner.id,row.loser.id].includes(filters.playerId))) return false;
  if (filters.year && !str(row.playedOn).startsWith(filters.year)) return false;
  if (filters.q && !searchValue(`${row.winner.name} ${row.loser.name} ${row.competition} ${row.round || ""} ${row.sourceName || ""}`).includes(searchValue(filters.q))) return false;
  if (filters.competition && !searchValue(row.competition).includes(searchValue(filters.competition))) return false;
  if (filters.country && filters.country !== str(row.competitionMeta?.countryCode).toUpperCase()) return false;
  if (filters.level && filters.level !== str(row.competitionMeta?.level)) return false;
  if (filters.source && !sourceMatches(row.sourceName,filters.source)) return false;
  return true;
}
function addDartsApiSearchMeta(row: NormalResult): NormalResult {
  const raw = row.raw as any;
  const meta = competitionMetaFor("darts",row.competition,row.sourceName,row.sourceUrl);
  const country = str(raw?.event?.country_code || raw?.event?.country?.code).toUpperCase();
  if (/^[A-Z]{2}$/.test(country)) meta.countryCode = country;
  const tier = str(raw?.event?.tier || raw?.competition?.tier);
  if (tier) {
    meta.tier = tier;
    if (/wdf|challenge|development|youth|county|asian|nordic|vault/i.test(tier)) meta.level = "semi_pro";
    else if (/major|world|pro|players_championship/i.test(tier)) meta.level = "pro";
  }
  return {...row,competitionMeta:meta,raw:undefined};
}

async function dartsApiSearchResults(key: string, filters: {q:string;year:string;competition:string;country:string;level:string;source:string;playerId?:string}, cursor: string) {
  const out: {results:NormalResult[]; nextCursor:string|null; state:"connected"|"restricted"|"unavailable"; detail:string; warnings:string[]; partial:boolean} = {
    results:[],nextCursor:null,state:"connected",detail:"API disponible",warnings:[],partial:false,
  };
  const dateFilter = filters.year ? `from=${filters.year}-01-01&to=${filters.year}-12-31` : "";
  const q = filters.q.trim();
  const competitionQ = (filters.competition || "").trim();
  // A free-text query is resolved against actual provider player/competition IDs,
  // never passed as an unsupported /results?q= parameter.
  const lookup = async (kind:"players"|"competitions", term:string) => {
    const resp = await apiFetch(DARTS_BASE,key,`/${kind}?q=${encodeURIComponent(term)}&limit=20`);
    return resp.ok ? payloadRows(resp.body,[kind]) : [];
  };
  let targets:Array<{key:"player_id"|"competition_id";value:string}> = [];
  if (filters.playerId) targets=[{key:"player_id",value:filters.playerId}];
  else if (q || competitionQ) {
    const [players, competitions] = await Promise.all([
      q && !competitionQ ? lookup("players",q) : Promise.resolve([]),
      competitionQ || q ? lookup("competitions",competitionQ || q) : Promise.resolve([]),
    ]);
    const term = searchValue(competitionQ || q);
    for (const row of competitions) {
      const name = searchValue(row?.name || row?.competition?.name);
      const id = str(row?.competition_id || row?.id);
      if (id && name.includes(term)) targets.push({key:"competition_id",value:id});
      if (targets.length >= 3) break;
    }
    if (!competitionQ) for (const row of players) {
      const name = searchValue(row?.name || row?.full_name);
      const id = str(row?.player_id || row?.id);
      if (id && name.includes(searchValue(q))) targets.push({key:"player_id",value:id});
      if (targets.length >= 6) break;
    }
    out.partial = true; // only a bounded number of matching IDs are queried
    if (!targets.length) {
      out.detail = "Aucun joueur ou tournoi identifié dans DartsAPI pour cette recherche";
      return out;
    }
  } else targets = [{key:"competition_id",value:""}];
  const requests = targets.map(async (target) => {
    const query = [dateFilter, target.value ? `${target.key}=${encodeURIComponent(target.value)}` : "", `limit=200`, (cursor && targets.length===1 ? `cursor=${encodeURIComponent(cursor)}` : "")].filter(Boolean).join("&");
    return apiFetch(DARTS_BASE,key,`/results?${query}`);
  });
  const responses = await Promise.allSettled(requests);
  let hasSuccess = false;
  let firstError = 0;
  for (const settled of responses) {
    if (settled.status !== "fulfilled") { firstError ||= 503;continue; }
    const response = settled.value;
    if (!response.ok) { firstError ||= response.status;continue; }
    hasSuccess = true;
    out.results.push(...payloadRows(response.body,["results","matches"]).map(normalizeDartResult).map(addDartsApiSearchMeta));
    if (targets.length === 1) out.nextCursor = str(response.body?.meta?.next_cursor) || null;
  }
  out.results = uniqNormalResults(out.results);
  if (!hasSuccess && firstError) {
    out.state = firstError === 402 || firstError === 429 ? "restricted" : "unavailable";
    out.detail = `Accès DartsAPI ${firstError} (${firstError===402 ? "fenêtre du forfait" : firstError===429 ? "quota dépassé" : "erreur fournisseur"})`;
    out.warnings.push(`DartsAPI : ${out.detail}.`);
  }
  return out;
}

/** Authenticated run invoked by the separate Cron Worker, never from the browser.
 * Each successful DartsAPI page is persisted before its cursor is advanced.
 * No supplier is claimed as synced unless it has yielded actual match rows. */
/** P8: optional, explicitly licensed historical export. Not a documented vendor API.
 * One page per authorized call. Only the configured HTTPS host is contacted.
 */
async function repairDartsPartnerMonth(env:Env, payload:any) {
  const source=payload?.source, period=str(payload?.period), cursor=payload?.cursor ?? null;
  const reply=(status:number,body:Record<string,unknown>)=>({status,payload:body});
  if ((source!=="dartconnect" && source!=="dartup") || !/^(19[7-9]\d|20\d{2})-(0[1-9]|1[0-2])$/.test(period) || period>new Date().toISOString().slice(0,7) || (cursor!==null && (typeof cursor!=="string" || !cursor.length || cursor.length>2048))) return reply(400,{ok:false,error:"invalid_partner_repair"});
  const bucket=env.USER_DATA_BUCKET;
  if (!bucket) return reply(503,{ok:false,error:"archive_storage_unavailable"});
  const dc=source==="dartconnect", endpoint=dc?env.DARTCONNECT_PARTNER_HISTORY_URL:env.DARTUP_PARTNER_HISTORY_URL, token=str(dc?env.DARTCONNECT_PARTNER_FEED_TOKEN:env.DARTUP_PARTNER_FEED_TOKEN).trim();
  let url:URL;
  try {url=new URL(str(endpoint));if(url.protocol!=="https:" || url.username || url.password || url.hash || !(dc?safeDartConnectLink(url.toString()):isDartUpHost(url.hostname)) || !token)throw new Error();}
  catch{return reply(503,{ok:false,error:"partner_history_not_configured"});}
  const range=monthQueryRange(period);url.searchParams.set("from",range.from);url.searchParams.set("to",range.to<isoDate(new Date())?range.to:isoDate(new Date()));url.searchParams.set("limit","1000");url.searchParams.delete("cursor");if(cursor)url.searchParams.set("cursor",cursor);
  const audit=async(state:CoverageRun["state"],accepted:number,complete:boolean)=>{try{await saveDartsCoverageRun(bucket,{source,mode:"repair",state,accepted,periods:[{period,pages:state==="error"?0:1,complete}],updatedAt:new Date().toISOString()});}catch{/* no secrets or cursor in public telemetry */}};
  const fail=async(error:string)=>{await audit("error",0,false);return reply(502,{ok:false,error});};
  try {
    const response=await timedFetch(url,{headers:{Accept:"application/json",Authorization:`Bearer ${token}`},redirect:"error"},8000);
    if(!response.ok)return fail(`partner_history_http_${response.status}`);
    const body=await response.json().catch(()=>null);
    if(body?.source!==source || body?.schemaVersion!==1 || body?.period!==period || !Array.isArray(body.results) || body.results.length>1000 || !Object.prototype.hasOwnProperty.call(body,"nextCursor"))return fail("invalid_partner_history_page");
    const next=body.nextCursor;
    if(next!==null && (typeof next!=="string" || !next.length || next.length>2048 || next===cursor))return fail("invalid_partner_history_cursor");
    const ids=new Set<string>();
    for(const row of body.results){const id=typeof row?.id==="string"?row.id.trim():"";if(!id || id.length>(dc?120:100) || ids.has(id) || !dartConnectDate(row.playedOn)?.startsWith(period))return fail("invalid_partner_history_row");ids.add(id);}
    const supplied={source,schemaVersion:1,results:body.results};
    const parsed=dc?await authorizedDartConnectScores(env,supplied):await authorizedDartUpFeed(env,supplied);
    if(parsed.warnings.length || parsed.results.length!==body.results.length)return fail("invalid_partner_history_scores");
    const saved=await appendDartsArchiveMonth(bucket,period,source,parsed.results);
    if(saved.accepted!==parsed.results.length)return fail("partner_history_archive_rejected");
    await audit(next!==null?"partial":saved.accepted?"ok":"empty",saved.accepted,next===null);
    return reply(200,{ok:true,mode:"partner-repair",source,period,accepted:saved.accepted,stored:saved.stored,completed:next===null,nextCursor:next});
  }catch{return fail("partner_history_unavailable");}
}

async function syncDartsArchiveV254(env: Env, payload: any) {
  if(payload?.mode === "partner-repair") return repairDartsPartnerMonth(env,payload);
  const bucket = env.USER_DATA_BUCKET;
  if (!bucket) return {status:503,payload:{ok:false,error:"R2_USER_DATA_BUCKET_missing"}};
  const key = str(env.DARTS_API_KEY).trim();
  const repair = payload?.mode === "repair";
  const repairPeriod = str(payload?.period);
  const repairCursor = str(payload?.cursor);
  if (repair && (!/^(19[7-9]\d|20\d\d)-(0[1-9]|1[0-2])$/.test(repairPeriod) || repairPeriod > new Date().toISOString().slice(0,7) || repairCursor.length > 2048)) return {status:400,payload:{ok:false,error:"invalid_repair_period_or_cursor"}};
  const mode:"recent"|"backfill" = repair || payload?.mode === "backfill" ? "backfill" : "recent";
  const partnerConfigured=!!(env.DARTUP_PARTNER_FEED_URL && env.DARTUP_PARTNER_FEED_TOKEN);
  const dcConfigured=dartConnectConfigured(env);
  if (!key && (mode === "backfill" || (!partnerConfigured && !dcConfigured))) return {status:503,payload:{ok:false,error:"DARTS_API_KEY_missing",message:"Une clé DartsAPI est nécessaire pour ce rattrapage; les flux DartUP et DartConnect autorisés peuvent fonctionner seuls pour les résultats récents."}};
  const current = new Date().toISOString().slice(0,7);
  const previous = previousArchiveMonth(current);
  const saved = repair ? null : await loadDartsSyncJob(bucket,mode);
  const startPeriod = repair ? repairPeriod : mode === "recent" ? current : saved?.period || previous;
  const floorYear = Math.max(1975,Math.min(new Date().getUTCFullYear(),Number(str(env.LIVE_DARTS_BACKFILL_FROM_YEAR) || "1994") || 1994));
  if (!repair && mode === "backfill" && Number(startPeriod.slice(0,4)) < floorYear)
    return {status:200,payload:{ok:true,mode,done:true,beforeYear:floorYear,message:"Limite de reprise historique atteinte."}};
  const periods = mode === "recent" ? [current,previous] : [startPeriod];
  let providerPlan = "unknown";
  if (key) {
    try {
      const usage=await apiFetch(DARTS_BASE,key,"/usage");
      if (usage.ok) providerPlan=str(usage.body?.data?.plan?.key || usage.body?.meta?.plan || "unknown").toLowerCase();
    } catch { /* If usage is unavailable the actual result endpoint decides access. */ }
  }
  const maxProviderDate = (() => {
    const now=new Date();
    if (providerPlan === "free") now.setUTCDate(now.getUTCDate()-7);
    return now.toISOString().slice(0,10);
  })();
  const runs:Array<{period:string;pages:number;received:number;stored:number;completed:boolean;nextCursor:string|null}> = [];
  let providerError:string|null = null;
  let apiAccepted=0;
  const telemetryWarnings:string[]=[];
  const recordRun=async(run:Omit<CoverageRun,"updatedAt">)=>{try{await saveDartsCoverageRun(bucket,{...run,updatedAt:new Date().toISOString()});}catch{telemetryWarnings.push(`Audit ${run.source} non enregistré`);}};
  for (const period of (key ? periods : [])) {
    const range = monthQueryRange(period);
    // Never request future results or dates newer than a free-plan delay.
    range.to = range.to < maxProviderDate ? range.to : maxProviderDate;
    if (range.to < range.from) {
      runs.push({period,pages:0,received:0,stored:0,completed:false,nextCursor:null});
      continue;
    }
    let cursor = repair ? repairCursor || null : mode === "backfill" && saved?.period === period ? saved.nextCursor : null;
    let received = 0;let pages = 0;let stored = 0;let complete = false;
    const pageLimit = mode === "backfill" ? 3 : 2;
    for (let page = 0;page < pageLimit;page++) {
      const qs = new URLSearchParams({from:range.from,to:range.to,limit:"200"});
      if(cursor) qs.set("cursor",cursor);
      let response:Awaited<ReturnType<typeof apiFetch>>;
      try { response = await apiFetch(DARTS_BASE,key,`/results?${qs.toString()}`); }
      catch(e:any) { providerError = `DartsAPI indisponible : ${str(e?.message || e)}`;break; }
      if (!response.ok) { providerError = `DartsAPI HTTP ${response.status} (${response.status === 402 ? "fenêtre du forfait incompatible" : response.status === 429 ? "quota atteint" : "erreur fournisseur"})`;break; }
      const rawRows=payloadRows(response.body,["results","matches"]);
      const normalized=rawRows.map(normalizeDartResult).map(addDartsApiSearchMeta)
        .filter(row => !!row.playedOn && !!row.competition && row.winner?.name !== "—" && row.loser?.name !== "—");
      // Do not advance the cursor on any failed R2 write.
      try {
        const result = await appendDartsArchiveMonth(bucket,period,"dartsapi",normalized.map(({raw: _raw,...row})=>row));
        stored = result.stored;apiAccepted += result.accepted;
      } catch(e:any) { providerError = `R2 indisponible : ${str(e?.message || e)}`;break; }
      received += normalized.length;pages++;
      const nextCursor=str(response.body?.meta?.next_cursor) || null;
      complete = !nextCursor;
      const checkpoint = {mode,period,nextCursor,completed:complete,totalFetched:(saved?.period===period ? saved.totalFetched : 0)+received,
        updatedAt:new Date().toISOString(),lastError:null};
      if (!repair && mode === "backfill") await saveDartsSyncJob(bucket,checkpoint);
      cursor = nextCursor;
      if (complete) break;
    }
    runs.push({period,pages,received,stored,completed:complete,nextCursor:cursor});
    if (!repair && mode === "backfill" && !providerError && complete) {
      const nextPeriod=previousArchiveMonth(period);
      await saveDartsSyncJob(bucket,{mode,period:nextPeriod,nextCursor:null,completed:false,totalFetched:0,updatedAt:new Date().toISOString(),lastError:null});
    }
    if (providerError) break;
  }
  if (key) await recordRun({source:"dartsapi",mode:repair?"repair":mode,state:providerError?"error":runs.some(r=>!r.completed)?"partial":apiAccepted?"ok":"empty",accepted:apiAccepted,periods:runs.map(r=>({period:r.period,pages:r.pages,complete:r.completed}))});
  let partnerImported=0;
  let partnerError:string|null=null;
  if (mode === "recent" && partnerConfigured) {
    try {
      const partner=await authorizedDartUpFeed(env);
      if (partner.warnings.length) partnerError=partner.warnings.join(" · ");
      if (partner?.results?.length) {
        const parts=await appendDartsArchiveBatch(bucket,"dartup",partner.results.map(({raw: _raw,...row})=>row),24);
        partnerImported=parts.reduce((sum,part)=>sum+part.accepted,0);
      }
    } catch(e:any) { partnerError=`Flux partenaire DartUP inaccessible : ${str(e?.message || e)}`; }
  }
  if (mode === "recent" && partnerConfigured) await recordRun({source:"dartup",mode,state:partnerError?(partnerImported?"partial":"error"):partnerImported?"ok":"empty",accepted:partnerImported,periods:[]});
  let dartConnectImported=0;
  let dartConnectWarning:string|null=null;
  if (mode === "recent" && dcConfigured) {
    try {
      const partner=await authorizedDartConnectScores(env);
      const parts=await appendDartsArchiveBatch(bucket,"dartconnect",partner.results,24);
      dartConnectImported=parts.reduce((sum,part)=>sum+part.accepted,0);
      for (const structure of partner.structures || []) {
        const key = dartConnectStructureKey(structure.country,structure.competition,structure.season || "");
        if (!key || !structure.updatedAt) continue;
        const previous = await bucket.get(key);
        const stored = previous ? await previous.json() as any : null;
        if (stored?.updatedAt && Date.parse(stored.updatedAt)>Date.parse(structure.updatedAt)) continue;
        const written = await bucket.put(key,JSON.stringify(structure),{onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:"*"},httpMetadata:{contentType:"application/json"}});
        if (!written) partner.warnings.push("DartConnect : écriture concurrente du tableau, prochaine synchronisation nécessaire.");
      }
      dartConnectWarning=partner.warnings.join(" · ") || null;
    } catch {dartConnectWarning="DartConnect : écriture R2 impossible, relancer la collecte.";}
  }
  if (mode === "recent" && dcConfigured) await recordRun({source:"dartconnect",mode,state:dartConnectWarning?(dartConnectImported?"partial":"error"):dartConnectImported?"ok":"empty",accepted:dartConnectImported,periods:[]});
  if (!key && !partnerImported && !dartConnectImported) providerError=partnerError || dartConnectWarning || "Flux partenaires sans résultat valide et DartsAPI non configuré";
  if (mode === "recent") await saveDartsSyncJob(bucket,{mode,period:current,nextCursor:null,completed:!providerError && !partnerError && !dartConnectWarning && runs.every(r=>r.completed),totalFetched:runs.reduce((a,b)=>a+b.received,0),updatedAt:new Date().toISOString(),lastError:providerError});
  else if (!repair && providerError) {
    const latestCheckpoint=await loadDartsSyncJob(bucket,"backfill");
    await saveDartsSyncJob(bucket,{mode,period:startPeriod,nextCursor:latestCheckpoint?.period===startPeriod ? latestCheckpoint.nextCursor : saved?.nextCursor || null,
      completed:false,totalFetched:latestCheckpoint?.period===startPeriod ? latestCheckpoint.totalFetched : saved?.totalFetched || 0,
      updatedAt:new Date().toISOString(),lastError:providerError});
  }
  return {status:providerError ? 503 : 200,payload:{ok:!providerError,mode:repair?"repair":mode,runs,telemetryWarnings,partnerImported,dartConnectImported,dartConnectWarning,error:providerError,partnerWarning:partnerError,updatedAt:new Date().toISOString()}};
}

async function dartsResultsSearch(env: Env, request: URL, waitUntil?: (promise: Promise<unknown>) => void) {
  const sp = request.searchParams;
  const filters = {
    q:partnerText(sp.get("q"),100).trim(),
    year:partnerText(sp.get("year"),8).trim(),
    competition:partnerText(sp.get("competition"),100).trim(),
    country:partnerText(sp.get("country"),8).toUpperCase(),
    level:partnerText(sp.get("level"),20).trim(),
    source:partnerText(sp.get("source"),70).trim(),
    playerId:sp.get("playerId")||"",
  };
  if (filters.playerId && (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/.test(filters.playerId)||!["dartconnect","dartup","dartsapi"].includes(filters.source))) return {status:400,ttl:0,payload:{error:"invalid_player_id"}};
  if (filters.year && !/^(19[7-9]\d|20\d{2})$/.test(filters.year)) return {status:400,ttl:0,payload:{error:"invalid_year"}};
  if (filters.country && !/^[A-Z]{2}$/.test(filters.country)) return {status:400,ttl:0,payload:{error:"invalid_country"}};
  if (filters.level && !["elite","pro","semi_pro","amateur","grassroots","mixed"].includes(filters.level)) return {status:400,ttl:0,payload:{error:"invalid_level"}};
  const offset = Math.min(50_000,Math.max(0,Math.floor(Number(sp.get("offset") || 0) || 0)));
  const cursor = partnerText(sp.get("cursor"),800);
  const archiveCursor = partnerText(sp.get("archiveCursor"),40);
  const skipProviders = sp.get("skipProviders") === "1";
  const skipPartnerFeeds = sp.get("skipPartnerFeeds") === "1";
  const skipLegacy = sp.get("skipLegacy") === "1";
  const skipV2 = sp.get("skipV2") === "1";
  const wantDartsApi = !skipProviders && (!filters.source || searchValue(filters.source)==="dartsapi");
  const wantDartUp = !skipProviders && !skipPartnerFeeds && (!filters.source || searchValue(filters.source)==="dartup");
  const warnings:string[] = [];
  const key = str(env.DARTS_API_KEY).trim();
  const dartUpConfigured = !!(env.DARTUP_PARTNER_FEED_URL && env.DARTUP_PARTNER_FEED_TOKEN);
  const dcConfigured=dartConnectConfigured(env);
  const wantDc=!skipProviders && !skipPartnerFeeds && (!filters.source || searchValue(filters.source)==="dartconnect");
  const firstPage = !skipProviders && !skipPartnerFeeds && !cursor && !offset && !archiveCursor && !sp.get("managedCursor");
  const wantPublic = firstPage && !filters.playerId && (!filters.source || !["dartsapi","dartup","dartconnect","n01","n01darts","tournament app","tournamentapp","kickertool"].includes(searchValue(filters.source)));
  const tournamentCursor = /^n01:/.test(cursor);
  const wantTournament = !filters.playerId && !skipProviders && (firstPage || tournamentCursor && sourceMatches("n01",filters.source));
  const [managed, stored, apiResult, dartUpFeed, dcFeed, v2, recentJob, backfillJob, publicFeed, relayFeed, tournamentFeed,publishedFeed] = await Promise.all([
    searchManagedResults(managedBucket(env),"darts", row=>searchResultMatches(row,filters),sp.get("managedCursor")||"",sp.get("skipManaged")==="1"),
    readCentralLiveArchive(env,"darts","fr"),
    key && wantDartsApi && !tournamentCursor ? dartsApiSearchResults(key,filters,cursor).catch(()=>({results:[] as NormalResult[],nextCursor:null,state:"unavailable" as const,detail:"Fournisseur momentanément inaccessible",warnings:["DartsAPI inaccessible"],partial:true})) : Promise.resolve(null),
    wantDartUp && dartUpConfigured ? authorizedDartUpFeed(env) : Promise.resolve(null),
    wantDc && dcConfigured ? authorizedDartConnectScores(env) : Promise.resolve(null),
    searchDartsV2Archive(skipV2 ? null : env.USER_DATA_BUCKET,filters,archiveCursor).catch(()=>({
      results:[] as NormalResult[],nextCursor:null,archivePartitions:0,partitionsScanned:0,archivePartial:true,
      latestPartition:null,earliestPartition:null,
    })),
    env.USER_DATA_BUCKET ? loadDartsSyncJob(env.USER_DATA_BUCKET,"recent").catch(()=>null) : Promise.resolve(null),
    env.USER_DATA_BUCKET ? loadDartsSyncJob(env.USER_DATA_BUCKET,"backfill").catch(()=>null) : Promise.resolve(null),
    wantPublic ? directDartsResults("fr","deep").catch(()=>null) : Promise.resolve(null),
    firstPage ? multisportRelay(env,"darts").catch(()=>null) : Promise.resolve(null),
    wantTournament ? collectTournamentScores("darts",env,(url,init)=>timedFetch(url,init,4500),filters,Date.now(),tournamentCursor?cursor:"").catch(()=>null) : Promise.resolve(null),
    firstPage ? collectPublishedScores("darts",(url,init)=>timedFetch(url,init,4500),filters).catch(()=>null):Promise.resolve(null),
  ]);
  const archived = (skipLegacy ? [] : stored?.results || []).filter((row)=>searchResultMatches(row,filters)).sort((a,b)=>str(b.playedOn).localeCompare(str(a.playedOn)));
  const archiveResults = skipLegacy ? [] : archived.slice(offset,offset+80);
  const rawDartApi = apiResult?.results || [];
  // Provider results are filtered by the same conditions used for R2 data.
  const apiRows = rawDartApi.filter((row)=>searchResultMatches(row,filters));
  const partnerResults = (dartUpFeed?.results || []).filter((row)=>searchResultMatches(row,filters));
  // Persist real supplier responses even when found through a specific player or year search.
  // This grows the shared searchable archive without publishing the private API key.
  const dcResults=(dcFeed?.results || []).filter(row=>searchResultMatches(row,filters));
  const publicResults = applyCompetitionMeta("darts",publicFeed?.results||[]).filter(row=>belongsToSport(row,"darts")&&searchResultMatches(row,filters));
  const relayResults = (relayFeed?.results||[]).filter(row=>belongsToSport(row,"darts")&&searchResultMatches(row,filters));
  const tournamentRows=(tournamentFeed?.results||[]).filter(row=>belongsToSport(row,"darts")&&hasCompleteResult(row)&&searchResultMatches(row,filters));
  const collected = [...dcResults,...apiRows,...partnerResults,...publicResults,...relayResults,...tournamentRows,...(publishedFeed?.results||[])];
  if (env.USER_DATA_BUCKET && waitUntil) {
    const bucket=env.USER_DATA_BUCKET;
    for (const [source,found] of [["dartconnect",dcFeed?.results || []],["dartup",dartUpFeed?.results || []],["dartsapi",rawDartApi]] as const) {
      if (found.length) waitUntil(appendDartsArchiveBatch(bucket,source,found.map(({raw: _raw,...row})=>row),24).catch(()=>undefined));
    }
  }
  if (collected.length && env.USER_DATA_BUCKET && waitUntil) {
    waitUntil(persistAndMergeCentralArchive(env,"darts","fr",{results:collected.map(({raw: _raw,...row})=>row),fixtures:[],events:[]}).then(()=>undefined).catch(()=>undefined));
  }
  const rows = mergePublishedScores("darts",mergeCentralResults([...managed.results,...apiRows,...partnerResults,...dcResults,...publicResults,...relayResults,...tournamentRows,...(publishedFeed?.results||[]),...(v2.results as NormalResult[]),...archiveResults],[]),firstPage?verifiedPublishedScores("darts",filters):[]).filter(row=>belongsToSport(row,"darts")&&searchResultMatches(row,filters)).sort((a,b)=>str(b.playedOn).localeCompare(str(a.playedOn)));
  const nextArchiveOffset = !skipLegacy && offset+80 < archived.length ? offset+80 : null;
  warnings.push(...managed.warnings,...(apiResult?.warnings || []),...(dartUpFeed?.warnings || []),...(dcFeed?.warnings || []));
  if (!stored && !v2.archivePartitions && !key && !dartUpConfigured && !dcConfigured && !managed.results.length && !managed.nextCursor && !collected.length) warnings.push("Aucune archive ni résultat fournisseur reçu pour cette recherche ; voir les diagnostics des flux publics et partenaires.");
  return {status:200,ttl:180,payload:{results:rows,returned:rows.length,archiveMatches:archiveResults.length+v2.results.length,archivePersistent:!!stored || v2.archivePartitions>0 || managed.results.length>0,
    nextManagedCursor:managed.nextCursor,managedScanned:managed.scanned,
    archiveMatchesExact:false,archivePartitions:v2.archivePartitions,archiveScanned:v2.partitionsScanned,archivePartial:v2.archivePartial,
    nextArchiveCursor:v2.nextCursor,nextArchiveOffset,nextProviderCursor:apiResult?.nextCursor || (sourceMatches("n01",filters.source)&&(!filters.source ? !key : true) ? tournamentFeed?.nextCursor : null) || null,
    syncStatus:{recent:recentJob,backfill:backfillJob},updatedAt:recentJob?.updatedAt || stored?.updatedAt || new Date().toISOString(),
    partial:!!apiResult?.partial || !!warnings.length || !key || !dartUpConfigured || !dcConfigured || v2.archivePartial,
    providers:[
      {id:"r2",label:"Archives MSS",state:(stored || v2.archivePartitions>0) ? "connected" : "unconfigured",count:v2.results.length+archiveResults.length,detail:v2.archivePartitions ? `${v2.archivePartitions} partitions mensuelles indexées; ${v2.partitionsScanned} consultées sur cette page` : stored ? `Ancienne archive R2 du ${stored.updatedAt}` : "Stockage R2 non alimenté ou indisponible"},
      {id:"dartsapi",label:"DartsAPI",state:!key ? "unconfigured" : (apiResult?.state || "directory"),count:apiRows.length,detail:!key ? "Clé DARTS_API_KEY absente" : (apiResult?.detail || "Pas de nouvel appel fournisseur sur cette page")},
      {id:"dartup",label:"DartUP",state:!dartUpConfigured ? "unconfigured" : !dartUpFeed ? "directory" : dartUpFeed.warnings.length ? "unavailable" : "connected",count:partnerResults.length,detail:dartUpConfigured ? "Export partenaire autorisé" : "Accord et export partenaire requis ; extraction automatisée interdite"},
      {id:"dartconnect",label:"DartConnect",state:dcFeed ? (dcFeed.warnings.length ? "restricted" : "connected") : dcConfigured ? "directory" : env.DARTCONNECT_API_KEY ? "restricted" : "unconfigured",count:rows.filter(row=>searchValue(row.sourceName)==="dartconnect").length,detail:dcConfigured ? "Export partenaire autorisé MSS v1 ; historique R2" : "API calendrier seule ; accord et export de scores requis"},
      {id:"managed",label:"Imports officiels",state:managed.skipped ? "directory" : !managed.configured ? "unconfigured" : managed.warnings.length ? "unavailable" : managed.scanned ? "connected" : "directory",count:managed.results.length,detail:`${managed.scanned} fiches consultées sur cette page`},
      ...([...(tournamentFeed?.diagnostics||[]),...(publishedFeed?.diagnostics||[])]).map(d=>({id:d.id,label:d.id,state:d.state==="connected"?"connected":d.state==="unconfigured"?"unconfigured":d.state==="unavailable"?"unavailable":"directory",count:d.count,detail:d.detail})),
      ...(relayFeed?.diagnostics||[]).map(d=>({id:d.id,label:d.id,state:d.state==="connected"?"connected":d.state==="unconfigured"?"unconfigured":d.state==="unavailable"?"unavailable":"directory",count:d.count,detail:d.detail})),
      {id:"public-darts",label:"Collecteurs publics darts",state:publicResults.length?"connected":wantPublic&&!publicFeed?"unavailable":"directory",count:publicResults.length,detail:"Scores publics correspondant à la recherche ; couverture partielle."},
      {id:"other",label:"Autres fédérations",state:stored ? "connected" : "directory",count:archiveResults.filter(row=>!(/dartsapi|dartup|dartconnect/i.test(str(row.sourceName)))).length,detail:"Seuls les scores effectivement collectés ou importés sont recherchables"},
    ],warnings}};
}

/** Searchable match archive for other supported sports. A directory entry is
 * never treated as a score. Actual coverage depends on the connected provider. */
// On-demand structured football history: the archive is not the only search source.
async function footballHistoryProvider(env:Env, filters:Parameters<typeof searchResultMatches>[1], cursor:string, skip:boolean) {
  const out={results:[] as NormalResult[],nextCursor:null as string|null,state:"directory",detail:"Sélectionne une compétition et son pays pour une année historique.",warnings:[] as string[]};
  if(skip || (filters.source&&!searchValue("football-data.org").includes(searchValue(filters.source))))return {...out,detail:"Fournisseur non demandé sur cette page."};
  const key=str(env.FOOTBALL_DATA_API_KEY).trim();
  if(!key)return {...out,state:"unconfigured",detail:"FOOTBALL_DATA_API_KEY non configurée."};
  const plan=footballSearchPlan(filters,cursor);
  if(!plan)return out;
  try {
    const response=await timedFetch(`${FOOTBALL_DATA_BASE}${plan.path}`,{headers:{Accept:"application/json","X-Auth-Token":key}},6000);
    if(!response.ok){
      const restricted=response.status===403||response.status===401;
      return {...out,state:restricted?"restricted":"unavailable",nextCursor:restricted?plan.nextCursor:(cursor||null),detail:`football-data.org HTTP ${response.status}`,warnings:[`Football : ${response.status===429?"quota temporairement atteint":restricted?"édition non accessible avec cet abonnement":"fournisseur indisponible"}.`]};
    }
    const body=await response.json();
    const rows=footballFinalRows(body,plan);
    const results:NormalResult[]=rows.map((row:any)=>{
      const [home,away]=footballDataPlayers(row);const reverse=Number(away.score)>Number(home.score);
      const competition=str(row.competition?.name||body.competition?.name||filters.competition)||"Football";
      const country=footballProviderCountry(row,plan.code);
      const meta=footballDataCompetitionMeta({...row,competition:row.competition||body.competition},competition);
      if(country)meta.countryCode=country;else if(!/^[A-Z]{2}$/.test(str(meta.countryCode)))meta.countryCode=null;
      return {id:str(row.id),playedOn:row.utcDate,competition:filters.competition||competition,round:[str(row.stage),row.matchday?`Journée ${row.matchday}`:"",str(row.group)].filter(Boolean).join(" · ")||null,winner:reverse?away:home,loser:reverse?home:away,sourceName:"football-data.org",sourceUrl:"https://www.football-data.org/",competitionMeta:meta};
    }).filter(row=>searchResultMatches(row,filters));
    return {...out,results,nextCursor:plan.nextCursor,state:"connected",detail:`${rows.length} scores finaux reçus · ${results.length} correspondant aux filtres${plan.season?` · saison ${plan.season}`:" · période récente"}`};
  } catch {return {...out,state:"unavailable",nextCursor:cursor||null,detail:"Réponse football-data.org indisponible ou incohérente.",warnings:["Le fournisseur football n’a pas pu répondre à cette recherche."]};}
}

// Historical ping-pong search uses the existing authorized event catalog and exact event resolver.
async function pingpongHistoryProvider(env:Env,filters:Parameters<typeof searchResultMatches>[1],cursor:string,skip:boolean) {
  const out={results:[] as NormalResult[],nextCursor:null as string|null,state:"directory",detail:"Sélectionne le nom exact d’une compétition de ping-pong et son année.",warnings:[] as string[]};
  if(skip||cursor||(filters.source&&!searchValue("Table Tennis API").includes(searchValue(filters.source))))return out;
  if(!str(env.TABLE_TENNIS_API_KEY).trim())return {...out,state:"unconfigured",detail:"TABLE_TENNIS_API_KEY non configurée."};
  if(!filters.competition||!filters.year)return out;
  try {
    const url=new URL("https://mss.invalid/");url.searchParams.set("competition",filters.competition);url.searchParams.set("season",filters.year);
    const {payload}=await tableTennisCompetitionMatches(env,url);
    if(!payload.available)return {...out,state:"restricted",detail:payload.reason||"Aucun match accessible pour cette édition."};
    const results:NormalResult[]=(payload.matches as import("../../../src/sportsLive/officialCompetitionMatches").VerifiedCompetitionMatch[]).filter(m=>m.status==="finished"&&Number.isInteger(m.scoreA)&&Number.isInteger(m.scoreB)&&m.scoreA!>=0&&m.scoreB!>=0&&m.scoreA!==m.scoreB&&m.participantA!=="À confirmer"&&m.participantB!=="À confirmer"&&(m.startsAt||m.dateOnly)).map(m=>{
      const a={name:m.participantA,score:m.scoreA},b={name:m.participantB,score:m.scoreB};
      return {id:m.id,playedOn:m.startsAt||m.dateOnly,competition:payload.competition,round:m.stage,winner:m.scoreA!>m.scoreB!?a:b,loser:m.scoreA!>m.scoreB!?b:a,sourceName:"Table Tennis API",sourceUrl:"https://tabletennisapi.com/"};
    }).filter(row=>searchResultMatches(row,filters));
    return {...out,state:"connected",results,detail:`${results.length} scores finaux correspondant aux filtres (pays/niveau non déduits ; couverture partielle).`,warnings:payload.archivePartial?["Historique ping-pong partiel : pagination limitée ou fournisseur interrompu."]:[]};
  }catch{return {...out,state:"unavailable",detail:"Table Tennis API momentanément indisponible.",warnings:["Historique ping-pong inaccessible."]};}
}

async function genericSportsResultsSearch(env: Env, sport: string, request: URL, waitUntil?: (promise: Promise<unknown>)=>void) {
  if (!/^[a-z][a-z0-9]{1,24}$/.test(sport)) return {status:400,ttl:0,payload:{error:"invalid_sport"}};
  const sp = request.searchParams;
  const filters = {
    q:partnerText(sp.get("q"),100).trim(),
    year:partnerText(sp.get("year"),8).trim(),
    competition:partnerText(sp.get("competition"),100).trim(),
    country:partnerText(sp.get("country"),8).toUpperCase(),
    level:partnerText(sp.get("level"),20).trim(),
    source:partnerText(sp.get("source"),70).trim(),
  };
  if (filters.year && !/^(19[7-9]\d|20\d{2})$/.test(filters.year)) return {status:400,ttl:0,payload:{error:"invalid_year"}};
  if (filters.country && !/^[A-Z]{2}$/.test(filters.country)) return {status:400,ttl:0,payload:{error:"invalid_country"}};
  if (filters.level && !["elite","pro","semi_pro","amateur","grassroots","mixed"].includes(filters.level)) return {status:400,ttl:0,payload:{error:"invalid_level"}};
  const offset = Math.min(50_000, Math.max(0, Math.floor(Number(sp.get("offset") || 0) || 0)));
  const lang = partnerText(sp.get("lang"),8).toLowerCase();
  const archiveLanguage = /^[a-z]{2}(-[a-z]{2})?$/.test(lang) ? lang : "fr";
  const providerCursor=sp.get("cursor")||"";
  const skipProviders=sp.get("skipProviders")==="1";
  const firstPage = !skipProviders && !offset && !providerCursor && !sp.get("managedCursor");
  const [stored,managed,football,pingpong,relay,tournamentFeed,publishedFeed] = await Promise.all([
    readCentralLiveArchive(env,sport,archiveLanguage).then(async value=>value || (archiveLanguage !== "fr" ? await readCentralLiveArchive(env,sport,"fr") : null)),
    searchManagedResults(managedBucket(env),sport,row=>searchResultMatches(row,filters),sp.get("managedCursor")||"",sp.get("skipManaged")==="1"),
    sport==="foot"&&!providerCursor.startsWith("of:")?footballHistoryProvider(env,filters,providerCursor,skipProviders):Promise.resolve(null),
    sport==="pingpong"?pingpongHistoryProvider(env,filters,sp.get("cursor")||"",sp.get("skipProviders")==="1"):Promise.resolve(null),
    firstPage ? multisportRelay(env,sport).catch(()=>null) : Promise.resolve(null),
    firstPage ? collectTournamentScores(sport,env,(url,init)=>timedFetch(url,init,4500),filters).catch(()=>null) : Promise.resolve(null),
    firstPage?collectPublishedScores(sport,(url,init)=>timedFetch(url,init,4500),filters).catch(()=>null):Promise.resolve(null),
  ]);
  const openFootball=sport==="foot"&&!skipProviders&&(!filters.source||searchValue("OpenFootball").includes(searchValue(filters.source)))&&(providerCursor.startsWith("of:")||!providerCursor&&!football?.results.length&&(!football?.nextCursor||football?.state==="restricted"||football?.state==="unavailable"))
    ?await collectOpenFootballHistory(filters,providerCursor,(url)=>timedFetch(url,{headers:{Accept:"application/json"}},4500)).catch(()=>null):null;
  const openRows=arr(openFootball?.results).filter(hasCompleteResult).filter(row=>searchResultMatches(row,filters)) as NormalResult[];
  const archived = (stored?.results || []).filter((row)=>hasCompleteResult(row)&&searchResultMatches(row,filters))
    .sort((a,b)=>str(b.playedOn).localeCompare(str(a.playedOn)));
  const skipLegacy=sp.get("skipLegacy")==="1";
  const legacy=skipLegacy?[]:archived.slice(offset,offset+80);
  const relayRows=(relay?.results||[]).filter(row=>belongsToSport(row,sport)&&searchResultMatches(row,filters));
  const tournamentRows=(tournamentFeed?.results||[]).filter(row=>belongsToSport(row,sport)&&hasCompleteResult(row)&&searchResultMatches(row,filters));
  if(tournamentRows.length&&env.USER_DATA_BUCKET&&waitUntil)waitUntil(persistAndMergeCentralArchive(env,sport,archiveLanguage,{results:tournamentRows,fixtures:[],events:[]}).then(()=>undefined).catch(()=>undefined));
  const cold=(firstPage&&!skipLegacy&&!(filters.source&&tournamentFeed?.diagnostics.length)&&!tournamentRows.length&&!football?.results.some(hasCompleteResult)&&!pingpong?.results.some(hasCompleteResult)&&!openRows.length&&!relayRows.length&&(!!filters.source||!managed.results.some(hasCompleteResult)))
    ?await fastOverview(env,sport,archiveLanguage).catch(()=>null):null;
  const coldRows=arr(cold?.payload?.results).filter(hasCompleteResult).filter(row=>searchResultMatches(row,filters));
  const results=mergePublishedScores(sport,mergeCentralResults([...managed.results,...(football?.results||[]),...(pingpong?.results||[]),...openRows,...legacy,...coldRows,...relayRows,...tournamentRows,...(publishedFeed?.results||[])],[]),firstPage?verifiedPublishedScores(sport,filters):[]).filter(row=>belongsToSport(row,sport)&&searchResultMatches(row,filters)).sort((a,b)=>str(b.playedOn).localeCompare(str(a.playedOn)));
  const sources = Array.from(new Set((stored?.results || []).map(row=>str(row.sourceName).trim()).filter(Boolean))).slice(0,100);
  return {status:200,ttl:120,payload:{results,returned:results.length,archiveMatches:archived.length,
    archivePersistent:!!stored||managed.results.length>0,nextArchiveOffset:!skipLegacy&&offset+80<archived.length?offset+80:null,nextProviderCursor:openFootball?openFootball.nextCursor:football?.nextCursor||pingpong?.nextCursor||null,
    nextManagedCursor:managed.nextCursor,managedScanned:managed.scanned,
    partial:true,updatedAt:stored?.updatedAt || new Date().toISOString(),
    providers:[
      ...([...(tournamentFeed?.diagnostics||[]),...(publishedFeed?.diagnostics||[])]).map(d=>({id:d.id,label:d.id,state:d.state==="connected"?"connected":d.state==="unconfigured"?"unconfigured":d.state==="unavailable"?"unavailable":"directory",count:d.count,detail:d.detail})),
      ...(relay?.diagnostics||[]).map(d=>({id:d.id,label:d.id,state:d.state==="connected"?"connected":d.state==="unconfigured"?"unconfigured":d.state==="unavailable"?"unavailable":"directory",count:d.count,detail:d.detail})),
      ...((cold?.payload?.scoreDiagnostics||[]) as ScoreDiagnostic[]).map(d=>({id:d.id,label:d.id,state:d.state==="connected"?"connected":d.state==="unconfigured"?"unconfigured":d.state==="unavailable"?"unavailable":"directory",count:d.count,detail:d.detail})),
      ...(pingpong?[{id:"tabletennisapi",label:"Table Tennis API",state:pingpong.state,count:pingpong.results.length,detail:pingpong.detail}]:[]),
      ...(football?[{id:"football-data",label:"football-data.org",state:football.state,count:football.results.length,detail:football.detail}]:[]),
      ...(openFootball?[{id:"openfootball",label:"OpenFootball",state:openFootball.state,count:openRows.length,detail:openFootball.detail}]:[]),
      {id:"r2",label:"Archives MSS",state:stored ? "connected" : "unconfigured",count:legacy.length,detail:stored ? `Archive ${sport} sauvegardée ${stored.updatedAt}` : "Aucune archive persistante pour ce sport"},
      {id:"managed",label:"Imports officiels",state:managed.skipped ? "directory" : !managed.configured ? "unconfigured" : managed.warnings.length ? "unavailable" : managed.scanned ? "connected" : "directory",count:managed.results.length,detail:`${managed.scanned} fiches consultées sur cette page`},
      {id:"sources",label:"Sources indexées",state:sources.length ? "connected" : "directory",count:sources.length,detail:sources.length ? sources.join(", ") : "Les annuaires ne garantissent pas des scores directement interrogeables"},
    ],warnings:[...managed.warnings,...(football?.warnings||[]),...(pingpong?.warnings||[]),...(openFootball?.warnings||[]),...(!stored&&!managed.results.length&&!managed.nextCursor&&!football?.results.length&&!pingpong?.results.length&&!coldRows.length&&!openRows.length&&!tournamentRows.length&&!relayRows.length?["Aucune archive de matchs trouvée sur cette page pour ce sport."]:[])]}};
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const raw = context.params?.path;
  const path = Array.isArray(raw) ? raw : String(raw || "").split("/").filter(Boolean);
  const sport = str(path[0]).toLowerCase();
  const action = str(path[1]).toLowerCase();
  if (action !== "official" && !(sport === "darts" && (action === "results-import" || action === "results-sync"))) return json({error:"not_found"},404,0);
  const token = str(context.env?.LIVE_OFFICIAL_INGEST_TOKEN).trim();
  const submitted = str(context.request.headers.get("Authorization"));
  if (!token || submitted !== `Bearer ${token}`) return json({error:"unauthorized"},401,0);
  const bucket = managedBucket(context.env);
  if (!bucket) return json({error:"official_bucket_not_configured"},503,0);
  const declaredSize = Number(context.request.headers.get("Content-Length") || 0);
  if (declaredSize > 512_000) return json({error:"payload_too_large"},413,0);
  const bodyText = await context.request.text();
  if (bodyText.length > 512_000) return json({error:"payload_too_large"},413,0);
  let body: unknown;
  try { body = JSON.parse(bodyText); } catch { return json({error:"invalid_json"},400,0); }
  if (sport === "darts" && action === "results-sync") {
    const result = await syncDartsArchiveV254(context.env,body);
    return json(result.payload,result.status,0);
  }
  if (sport === "darts" && action === "results-import") {
    const result = await importAuthorizedDartsResults(context.env,body);
    return json(result,result.ok ? 200 : (result.error === "archive_storage_unavailable" ? 503 : 422),0);
  }
  const parsed = parseManagedCompetitionFeed(body, sport);
  if (!parsed) return json({error:"invalid_official_feed",message:"Competition, country, season, HTTPS source and bounded standings/bracket are required."},422,0);
  const key = managedCompetitionKey(sport, parsed.country, parsed.competition, parsed.season || "current");
  if (!key) return json({error:"invalid_identity"},422,0);
  try {
    await bucket.put(key, JSON.stringify(parsed), {httpMetadata:{contentType:"application/json"},
      customMetadata:{kind:"sports-live-managed-official",sport,source:parsed.sourceName || "unknown"}});
    return json({ok:true,sport,competition:parsed.competition,country:parsed.country,season:parsed.season,
      tables:parsed.tables.length,bracketRounds:parsed.bracket.length,matches:parsed.matches?.length || 0,updatedAt:parsed.updatedAt},200,0);
  } catch { return json({error:"storage_unavailable"},503,0); }
};


function dateOffsetIso(offsetDays: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function sportsDbPlayers(row: any): NormalPlayer[] {
  return [
    { id: str(row?.idHomeTeam) || null, name: str(row?.strHomeTeam) || "—", score: num(row?.intHomeScore), logoUrl: /^https:\/\//i.test(str(row?.strHomeTeamBadge || row?.strHomeBadge)) ? str(row?.strHomeTeamBadge || row?.strHomeBadge) : null },
    { id: str(row?.idAwayTeam) || null, name: str(row?.strAwayTeam) || "—", score: num(row?.intAwayScore), logoUrl: /^https:\/\//i.test(str(row?.strAwayTeamBadge || row?.strAwayBadge)) ? str(row?.strAwayTeamBadge || row?.strAwayBadge) : null },
  ];
}

function sportsDbStartsAt(row: any) {
  const date = str(row?.dateEvent);
  const time = str(row?.strTime || row?.strTimestamp);
  if (str(row?.strTimestamp)) return str(row?.strTimestamp);
  if (!date) return null;
  if (!time) return null;
  const iso = `${date}T${time}Z`;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toISOString() : date;
}

// Explicit competition-page provider adapters. Never forward a key to the browser.
// Lookup must resolve exactly one competition/event: a fuzzy search is NOT
// sufficient proof that two competitions from different places are the same.
async function dartsCompetitionMatches(env: Env, url: URL) {
  const name = str(url.searchParams.get("competition")).trim().slice(0, 140);
  const season = str(url.searchParams.get("season")).trim();
  const year = /^(?:19[7-9]\d|20\d{2})$/.test(season) ? season : null;
  if (!name || (season && !year)) return {status:200,ttl:300,payload:providerNoData("darts",name,year,"Compétition ou saison non reconnue.")};
  if (dartConnectConfigured(env) || env.USER_DATA_BUCKET) {
    const partner = dartConnectConfigured(env) ? await authorizedDartConnectScores(env) : emptyDartsSupplement();
    const requestedCountry = str(url.searchParams.get("countryCode") || url.searchParams.get("country")).trim();
    const same = (row:NormalMatch|NormalResult) => searchValue(row.competition)===searchValue(name) && (!requestedCountry || [row.competitionMeta?.countryCode,row.competitionMeta?.countryName].some(c=>searchValue(c)===searchValue(requestedCountry))) && (!year || str("playedOn" in row ? row.playedOn : (row as NormalMatch).startsAt).startsWith(year));
    const results=partner.results.filter(same), fixtures=partner.fixtures.filter(same), live=partner.live.filter(same);
    let archivePartial = false;
    // Exact ISO country/year prevents pulling in similarly named foreign competitions.
    if (year && /^[A-Z]{2}$/i.test(requestedCountry) && env.USER_DATA_BUCKET) {
      try {
        const page = await searchDartsV2Archive(env.USER_DATA_BUCKET,{q:"",year,competition:name,country:requestedCountry.toUpperCase(),level:"",source:"DartConnect"},"",5000,12);
        archivePartial = page.archivePartial;
        const seen = new Set(results.map(row=>row.id));
        for (const row of page.results as NormalResult[]) if (same(row) && !seen.has(row.id)) {results.push(row);seen.add(row.id);}
      } catch { archivePartial = true; }
    }
    const countries=new Set([...results,...fixtures,...live].map(row=>row.competitionMeta?.countryCode || ""));
    const finishedIds = new Set(results.map(row=>row.id));
    if (countries.size===1 && (results.length || fixtures.length || live.length)) {
      const project=(row:NormalMatch|NormalResult,status:"scheduled"|"finished"|"live")=>{
        const r=row as NormalResult, m=row as NormalMatch, sides=status==="finished"?[r.winner,r.loser]:m.players;
        const date=str(status==="finished"?r.playedOn:m.startsAt);
        return {id:row.id,participantA:sides[0].name,participantB:sides[1].name,statsA:status==="finished"?sides[0].matchStats:undefined,statsB:status==="finished"?sides[1].matchStats:undefined,sourceUrl:row.sourceUrl,scoreA:status==="scheduled"?null:sides[0].score??null,scoreB:status==="scheduled"?null:sides[1].score??null,status,startsAt:date.includes("T")?date:null,dateOnly:date.slice(0,10),stage:row.round||null,group:null,matchday:null};
      };
      return {status:200,ttl:60,payload:{available:true,sport:"darts",competition:name,season:year,sourceName:"DartConnect",sourceUrl:[...results,...live,...fixtures][0].sourceUrl,archivePartial,updatedAt:new Date().toISOString(),matches:[...results.map(row=>project(row,"finished")),...live.filter(row=>!finishedIds.has(row.id)).map(row=>project(row,"live")),...fixtures.filter(row=>!finishedIds.has(row.id)).map(row=>project(row,"scheduled"))]}};
    }
  }
  const key = str(env.DARTS_API_KEY).trim();
  if (!key) return {status:200,ttl:300,payload:providerNoData("darts",name,year,"Configure DARTS_API_KEY dans Cloudflare pour les rencontres vérifiées.")};
  try {
    const lookupName = name.replace(/\b(?:19[7-9]\d|20\d{2})\b/g, " ").replace(/\s+/g, " ").trim();
    const list = await apiFetch(DARTS_BASE,key,`/competitions?q=${encodeURIComponent(lookupName)}&limit=100`);
    if (!list.ok) return {status:200,ttl:180,payload:providerNoData("darts",name,year,`DartsAPI indisponible (HTTP ${list.status}).`)};
    const id = dartsCompetitionIdentity(list.body,name);
    if (!id) return {status:200,ttl:900,payload:providerNoData("darts",name,year,"Compétition introuvable ou ambiguë dans DartsAPI.")};
    const range = year ? `&from=${year}-01-01&to=${year}-12-31` : "";
    // Results are limited by the subscription and paginated; never imply
    // that this is the whole historical archive when next_cursor is present.
    const load = async (type: "results" | "fixtures", max: number) => {
      const out: any[] = [];
      let cursor = "";
      for (let page = 0; page < 3 && out.length < max; page++) {
        const query = `/${type}?competition_id=${encodeURIComponent(id)}${range}&limit=${type === "results" ? 200 : 200}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
        const response = await apiFetch(DARTS_BASE,key,query);
        if (!response.ok) { if (!out.length) throw new Error(`DartsAPI ${type}: HTTP ${response.status}`); break; }
        out.push(...payloadRows(response.body,[type,"matches"]));
        const next = str(response.body?.meta?.next_cursor);
        if (!next || next === cursor) break;
        cursor = next;
      }
      return out.slice(0,max);
    };
    const [results, fixtures] = await Promise.allSettled([load("results",600),load("fixtures",400)]);
    if (results.status === "rejected" && fixtures.status === "rejected")
      return {status:200,ttl:180,payload:providerNoData("darts",name,year,"DartsAPI ne fournit aucune rencontre accessible avec ce forfait.")};
    const payload = projectDartsCompetitionMatches(results.status === "fulfilled" ? results.value : [],
      fixtures.status === "fulfilled" ? fixtures.value : [],id,name,year);
    return {status:200,ttl:900,payload};
  } catch { return {status:200,ttl:180,payload:providerNoData("darts",name,year,"Connexion DartsAPI momentanément indisponible.")}; }
}

async function tableTennisCompetitionMatches(env: Env, url: URL) {
  const name = str(url.searchParams.get("competition")).trim().slice(0,140);
  const season = str(url.searchParams.get("season")).trim();
  const year = /^(?:19[7-9]\d|20\d{2})$/.test(season) ? season : null;
  if (!name || (season && !year)) return {status:200,ttl:300,payload:providerNoData("pingpong",name,year,"Compétition ou saison non reconnue.")};
  const key = str(env.TABLE_TENNIS_API_KEY).trim();
  if (!key) return {status:200,ttl:300,payload:providerNoData("pingpong",name,year,"Configure TABLE_TENNIS_API_KEY dans Cloudflare pour les matchs structurés.")};
  try {
    const today = new Date();
    const from = year ? `${year}-01-01` : isoDate(new Date(today.getTime()-90*86400000));
    const to = year ? `${year}-12-31` : isoDate(new Date(today.getTime()+120*86400000));
    const catalog = await ttPaged(key,`/events?from=${from}&to=${to}&per_page=50`,["events"],4);
    if (!catalog.ok) return {status:200,ttl:180,payload:providerNoData("pingpong",name,year,`Table Tennis API indisponible (HTTP ${catalog.status}).`)};
    if(catalog.partial) return {status:200,ttl:180,payload:providerNoData("pingpong",name,year,"Catalogue incomplet : identification unique de la compétition impossible.")};
    const id = tableTennisEventIdentity({data:catalog.rows},name,year);
    if (!id) return {status:200,ttl:900,payload:providerNoData("pingpong",name,year,"Événement introuvable ou ambigu dans Table Tennis API.")};
    const response = await ttPaged(key,`/events/${encodeURIComponent(id)}/matches?per_page=50`,["matches"],6);
    if (!response.ok) return {status:200,ttl:180,payload:providerNoData("pingpong",name,year,`Matchs indisponibles pour cette édition (HTTP ${response.status}).`)};
    return {status:200,ttl:900,payload:{...projectTableTennisCompetitionMatches({data:response.rows},id,name,year),archivePartial:response.partial}};
  } catch { return {status:200,ttl:180,payload:providerNoData("pingpong",name,year,"Connexion Table Tennis API momentanément indisponible.")}; }
}


function footballDataPlayers(row: any): NormalPlayer[] {
  const score = row?.score?.fullTime || {};
  return [
    { id: str(row?.homeTeam?.id) || null, name: str(row?.homeTeam?.name || row?.homeTeam?.shortName) || "—", score: num(score?.home), logoUrl: /^https:\/\//i.test(str(row?.homeTeam?.crest)) ? str(row?.homeTeam?.crest) : null },
    { id: str(row?.awayTeam?.id) || null, name: str(row?.awayTeam?.name || row?.awayTeam?.shortName) || "—", score: num(score?.away), logoUrl: /^https:\/\//i.test(str(row?.awayTeam?.crest)) ? str(row?.awayTeam?.crest) : null },
  ];
}

function footballDataCompetitionMeta(row: any, competition: string): CompetitionMeta {
  const base = competitionMetaFor("foot", competition, "football-data.org", "https://www.football-data.org/") || {};
  const area = row?.competition?.area || {};
  const name = str(area?.name).trim();
  const code = str(area?.code).trim().toUpperCase();
  const emblem = str(row?.competition?.emblem).trim();
  return {
    ...base,
    ...(name ? {countryName:name} : {}),
    ...(code ? {countryCode:code} : {}),
    ...(isDirectImageUrl(emblem) ? {logoUrl:emblem,logoPageUrl:"https://www.football-data.org/"} : {}),
  };
}

async function footballDataOverview(key: string, depth: "fast" | "deep" = "fast") {
  const dateFrom = dateOffsetIso(depth === "deep" ? -7 : -1);
  const dateTo = dateOffsetIso(depth === "deep" ? 7 : 3);
  const response = await timedFetch(`${FOOTBALL_DATA_BASE}/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`, {
    headers: { Accept: "application/json", "X-Auth-Token": key },
  }, 4500);
  if (!response.ok) throw new Error(`football-data.org HTTP ${response.status}`);
  const body = await response.json().catch(() => ({})) as any;
  const rows = arr(body?.matches);
  const live: NormalMatch[] = [];
  const fixtures: NormalMatch[] = [];
  const results: NormalResult[] = [];
  const events: NormalEvent[] = [];
  rows.forEach((row, index) => {
    const id = str(row?.id) || `football-data-${index}`;
    const players = footballDataPlayers(row);
    const [home, away] = players;
    const competition = str(row?.competition?.name) || "Football";
    const competitionMeta = footballDataCompetitionMeta(row, competition);
    const stage = str(row?.stage).toUpperCase();
    const group = str(row?.group).toUpperCase();
    const stageNames: Record<string, string> = {
      FINAL:"Finale", SEMI_FINALS:"Demi-finales", QUARTER_FINALS:"Quarts de finale",
      LAST_16:"Huitièmes de finale", LAST_32:"Seizièmes de finale", LAST_64:"Trente-deuxièmes de finale",
    };
    const round = /^GROUP_[A-Z]$/.test(group) ? `Groupe ${group.slice(-1)}`
      : stageNames[stage] || (row?.matchday ? `Journée ${row.matchday}` : stage.replace(/_/g, " ") || null);
    const startsAt = str(row?.utcDate) || null;
    const date = startsAt ? startsAt.slice(0, 10) : null;
    const status = str(row?.status).toUpperCase();
    const match: NormalMatch = { id, competition, round, startsAt, date, players, raw: row, sourceName: "football-data.org", sourceUrl: "https://www.football-data.org/", competitionMeta };
    if (home.name==="—" || away.name==="—") return;
    if (["IN_PLAY", "PAUSED", "LIVE"].includes(status)) { live.push(match); return; }
    if (["FINISHED","AWARDED"].includes(status)) {
      const complete = home.score != null && away.score != null;
      const isDraw = complete && Number(home.score) === Number(away.score);
      const reverse = complete && Number(away.score)>Number(home.score);
      const winner = reverse?away:home;
      const loser = reverse?home:away;
      results.push({ id, playedOn: startsAt||date, competition, round, winner, loser, raw: isDraw ? { ...row, draw: true } : row, sourceName: "football-data.org", sourceUrl: "https://www.football-data.org/", competitionMeta });
      return;
    }
    if (["SCHEDULED","TIMED"].includes(status)) fixtures.push({...match,players:players.map(p=>({...p,score:null}))});
  });
  return { live: live.slice(0, 60), fixtures: fixtures.slice(0, depth === "deep" ? 220 : 90), results: results.slice(0, depth === "deep" ? 240 : 90), events: events.slice(0, depth === "deep" ? 120 : 40) };
}

async function footballOverview(env: Env, depth: "fast" | "deep" = "fast") {
  const warnings: string[] = [];
  let provider = "football_data";
  let data = { live: [] as NormalMatch[], fixtures: [] as NormalMatch[], results: [] as NormalResult[], events: [] as NormalEvent[] };
  const footballDataKey = str(env?.FOOTBALL_DATA_API_KEY).trim();
  if (footballDataKey) {
    try {
      data = await footballDataOverview(footballDataKey, depth);
      provider = "football_data";
    } catch (error: any) {
      warnings.push(`football-data.org indisponible : ${str(error?.message || error)}. Collecte de secours activée.`);
    }
  }
  // Independent score fallback is executed by fastOverview, even if fixtures exist.
  if (!footballDataKey) warnings.push("FOOTBALL_DATA_API_KEY absente ; collecte OpenFootball sans clé activée.");
  return {
    status: 200,
    ttl: data.live.length ? 60 : 600,
    payload: {
      sport: "foot",
      configured: data.live.length + data.fixtures.length + data.results.length + data.events.length > 0,
      automaticData: true,
      provider,
      plan: provider === "football_data" ? "api" : "free",
      dataAsOf: new Date().toISOString(),
      liveAvailable: data.live.length > 0,
      liveReason: data.live.length ? null : "Aucun match live détecté dans les flux football actuels.",
      live: applyCompetitionMeta("foot", data.live),
      fixtures: applyCompetitionMeta("foot", data.fixtures),
      results: applyCompetitionMeta("foot", data.results),
      events: data.events,
      warnings,
    },
  };
}

function uniqNormalResults(rows: NormalResult[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const names = resultParticipantKey(row);
    const scores = [row.winner?.score, row.loser?.score].map((v) => v == null ? "" : String(v)).sort().join("|");
    const date = String(row.playedOn || "").slice(0, 10);
    const round = normalizeHeadlineKey(String(row.round || ""));
    const key = /^(openfootball|opendota|sportsdb|n01|pongiq|tournamentapp)-/.test(row.id||"")?JSON.stringify([row.sourceName,row.id]):stableDartsResultKey(row) || `${normalizeHeadlineKey(String(row.competition || ""))}|${date}|${round}|${names}|${scores}`;
    if (!names || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}


async function enrichWithLiveIntelligence(
  env: Env,
  sport: string,
  lang: string,
  base: { status: number; ttl: number; payload: any },
  depth: "core" | "deep" = "core",
) {
  const deep = depth === "deep";
  const warnings = arr(base.payload?.warnings).map(str).filter(Boolean);
  let google: IntelligenceNews[] = [];
  let bing: IntelligenceNews[] = [];
  let yahoo: IntelligenceNews[] = [];
  let directEditorial: IntelligenceNews[] = [];
  let directRss: IntelligenceNews[] = [];
  let ai: IntelligenceNews[] = [];

  // CORE is intentionally bounded so the journal appears quickly after the
  // structured feed. DEEP runs later from the frontend and can fan out widely.
  const directPageBudget = deep ? (sport === "darts" ? 96 : sport === "foot" ? 120 : sport === "esports" ? 72 : 64) : (sport === "darts" ? 14 : sport === "foot" ? 32 : 18);
  const newsSettled = await Promise.allSettled([
    googleNewsIntelligence(sport, lang, deep ? "deep" : "core"),
    deep ? bingNewsIntelligence(sport, lang, "deep") : Promise.resolve([] as IntelligenceNews[]),
    sport === "foot" ? yahooSoccerNews(lang) : Promise.resolve([] as IntelligenceNews[]),
    directEditorialIntelligence(sport, directPageBudget),
    sport === "darts" ? directDartsNewsFeeds() : Promise.resolve([] as IntelligenceNews[]),
  ]);
  if (newsSettled[0].status === "fulfilled") google = newsSettled[0].value;
  else warnings.push(`Google News indisponible : ${str(newsSettled[0].reason?.message || newsSettled[0].reason)}`);
  if (newsSettled[1].status === "fulfilled") bing = newsSettled[1].value;
  else if (deep) warnings.push(`Bing News indisponible : ${str(newsSettled[1].reason?.message || newsSettled[1].reason)}`);
  if (newsSettled[2].status === "fulfilled") yahoo = newsSettled[2].value;
  if (newsSettled[3].status === "fulfilled") directEditorial = newsSettled[3].value;
  else warnings.push(`Sources éditoriales directes indisponibles : ${str(newsSettled[3].reason?.message || newsSettled[3].reason)}`);
  if (newsSettled[4].status === "fulfilled") directRss = newsSettled[4].value;

  // AI web and page-image crawling are deliberately DEEP-only. They can never
  // delay the first structured result cards nor the normal news layer.
  if (deep && str(env?.OPENAI_API_KEY).trim()) {
    try {
      ai = await openAiWebIntelligence(env, sport, lang);
    } catch (error: any) {
      warnings.push(`LIVE Intelligence IA indisponible : ${str(error?.message || error)}`);
    }
  }

  const chronologicalNews = uniqNews([...ai, ...directRss, ...google, ...bing, ...yahoo, ...directEditorial])
    .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")));
  const mergedNews = diversifyNews(chronologicalNews, deep ? (sport === "foot" ? 460 : sport === "darts" ? 560 : sport === "esports" ? 420 : 360) : (sport === "foot" ? 210 : sport === "darts" ? 210 : 170));
  const scopedNews = mergedNews.filter(row=>belongsToSport(row,sport,true));
  const news = (deep ? await enrichNewsImages(scopedNews) : scopedNews).map(cleanNews);
  const intelligenceEvents: NormalEvent[] = [];
  const intelligenceResults: NormalResult[] = [];

  let direct = { results: [] as NormalResult[], fixtures: [] as NormalMatch[], events: [] as NormalEvent[] };
  if (deep && sport === "darts") {
    try { direct = await directDartsResults(lang, "deep"); } catch {}
  }
  const extraStructuredEvents = deep && sport === "padel" ? await padelFipFinalEvents() : [];
  const mergedEvents = uniqEvents([
    ...(arr(base.payload?.events) as NormalEvent[]),
    ...direct.events,
    ...extraStructuredEvents,
    ...intelligenceEvents,
  ]).slice(0, deep ? 50_000 : 140);
  const provider = ai.length ? "openai_web" : (google.length || bing.length || yahoo.length || directEditorial.length || directRss.length) ? "news_rss" : "none";
  const selectedPlans = deep ? intelligenceFeedPlansFor(sport, lang) : coreIntelligenceFeedPlansFor(sport, lang);

  const enrichedPayload = await enrichCompetitionLogosInPayload(env, sport, {
    ...base.payload,
    configured: !!base.payload?.configured || direct.results.length > 0,
    automaticData: !!base.payload?.automaticData || direct.results.length > 0,
    results: applyCompetitionMeta(sport, sport === "darts" ? diversifyDartsResults([...(arr(base.payload?.results) as NormalResult[]), ...direct.results, ...intelligenceResults], deep ? 50_000 : 220) : uniqNormalResults([...direct.results, ...intelligenceResults, ...(arr(base.payload?.results) as NormalResult[])]).slice(0, deep ? 50_000 : (sport === "foot" ? 340 : 220))),
    fixtures: applyCompetitionMeta(sport, [...direct.fixtures, ...(arr(base.payload?.fixtures) as NormalMatch[])].slice(0, deep ? 50_000 : (sport === "foot" ? 160 : 110))),
    live: applyCompetitionMeta(sport, arr(base.payload?.live) as NormalMatch[]),
    events: mergedEvents,
    news,
    intelligence: {
      enabled: news.length > 0,
      provider,
      aiEnabled: deep && !!str(env?.OPENAI_API_KEY).trim(),
      count: news.length,
      localCount: news.filter((item) => item.scope === "local").length,
      regionalCount: news.filter((item) => item.scope === "regional").length,
      worldCount: news.filter((item) => item.scope === "world" || !item.scope).length,
      queryCount: selectedPlans.length + (deep ? Math.min(12, selectedPlans.length) : 0) + (sport === "foot" ? 1 : 0) + Math.min(directPageBudget, DIRECT_EDITORIAL_PAGES[sport]?.length || 0) + (sport === "darts" ? 2 : 0),
      directResultCount: direct.results.length + intelligenceResults.length + extraStructuredEvents.length,
      updatedAt: new Date().toISOString(),
    },
    warnings,
  }, deep);

  return {
    ...base,
    ttl: Math.min(base.ttl || 1800, deep ? 1800 : 600),
    payload: enrichedPayload,
  };
}

async function providerFastOverview(env: Env, sport: string, lang: string, calendar = false) {
  if (sport === "darts") {
    const key = str(env?.DARTS_API_KEY).trim();
    const basePromise = key
      ? dartsOverview(key)
      : Promise.resolve({
          status: 200,
          ttl: 120,
          payload: {
            sport: "darts", configured: false, automaticData: true, provider: "official_links", plan: "fast",
            dataAsOf: new Date().toISOString(), liveAvailable: false,
            liveReason: "Chargement rapide des résultats publics ; enrichissement complet en cours.",
            live: [], fixtures: [], results: [], events: [], news: [], warnings: [],
          },
        });
    const [rawBase, direct] = await Promise.all([
      basePromise,
      directDartsResults(lang, "fast").catch(() => ({ results: [] as NormalResult[], fixtures: [] as NormalMatch[], events: [] as NormalEvent[] })),
    ]);
    const base = await extendDartsWithPartners(env, rawBase);
    return {
      ...base,
      ttl: 120,
      payload: {
        ...base.payload,
        configured: !!base.payload?.configured || direct.results.length > 0 || direct.fixtures.length > 0,
        automaticData: true,
        results: diversifyDartsResults([...(arr(base.payload?.results) as NormalResult[]), ...direct.results], calendar ? CENTRAL_ARCHIVE_LIMIT : 120),
        fixtures: calendar ? [...(arr(base.payload?.fixtures) as NormalMatch[]), ...direct.fixtures].slice(0, CENTRAL_ARCHIVE_LIMIT) : [...direct.fixtures, ...(arr(base.payload?.fixtures) as NormalMatch[])].slice(0, 60),
        events: uniqEvents([...(arr(base.payload?.events) as NormalEvent[]), ...direct.events]).slice(0, 60),
        news: arr(base.payload?.news),
        intelligence: {
          enabled: false,
          provider: "fast_structured",
          aiEnabled: false,
          count: 0,
          localCount: 0,
          regionalCount: 0,
          worldCount: 0,
          queryCount: 0,
          directResultCount: direct.results.length,
          updatedAt: new Date().toISOString(),
        },
      },
    };
  }

  if (sport === "pingpong") {
    const key = str(env?.TABLE_TENNIS_API_KEY).trim();
    if (key) return cachedTableTennisOverview(env,key);
    return { status: 200, ttl: 180, payload: { sport, configured: false, automaticData: false, provider: "official_links", plan: "fast", dataAsOf: new Date().toISOString(), liveAvailable: false, liveReason: "TABLE_TENNIS_API_KEY absente côté Cloudflare.", live: [], fixtures: [], results: [], events: [], news: [], warnings: ["TABLE_TENNIS_API_KEY absente côté Cloudflare."] } };
  }

  if (sport === "foot") return footballOverview(env);
  if (sport === "babyfoot" || sport === "molkky" || sport === "petanque") return officialEventOverview(sport);
  return { status: 200, ttl: 180, payload: { sport, configured: false, automaticData: false, provider: "official_links", plan: "fast", dataAsOf: new Date().toISOString(), liveAvailable: false, liveReason: "Enrichissement complet en cours.", live: [], fixtures: [], results: [], events: [], news: [], warnings: [] } };
}

// A single authorized relay can deliver scores for every selectable discipline.
// This adapter is dormant until an operator configures a real provider and token.
type RelayConfig={id:string;url:string;token:string;sport:string};
function configuredScoreRelays(env:Env,sport:string):{feeds:RelayConfig[];invalid:boolean}{
  const feeds:RelayConfig[]=[];let invalid=false;
  const allowed=str(env.LIVE_MULTISPORT_FEED_SPORTS).split(",").map(x=>x.trim());
  if(allowed.includes(sport)&&str(env.LIVE_MULTISPORT_FEED_URL).trim()&&str(env.LIVE_MULTISPORT_FEED_TOKEN).trim())feeds.push({id:"Relais fédérations/partenaires",sport,url:str(env.LIVE_MULTISPORT_FEED_URL).trim(),token:str(env.LIVE_MULTISPORT_FEED_TOKEN).trim()});
  const raw=str(env.LIVE_MULTISPORT_FEEDS_JSON).trim();
  if(raw)try{
    if(raw.length>32000)throw Error();
    const entries=JSON.parse(raw);if(!Array.isArray(entries)||entries.length>44)throw Error();
    for(const entry of entries){
      if(entry?.sport!==sport)continue;
      const id=str(entry.id).trim(),url=str(entry.url).trim(),token=str(entry.token).trim();
      if(!/^[a-zA-Z0-9 _.-]{1,60}$/.test(id)||!url||!token||token.length>4096||feeds.some(f=>f.id===id)||feeds.length>=4){invalid=true;continue;}
      feeds.push({id,sport,url,token});
    }
  }catch{invalid=true;}
  return {feeds,invalid};
}
async function readScoreRelay(config:RelayConfig){
  const {id,sport}=config;
  const live:NormalMatch[]=[], fixtures:NormalMatch[]=[], results:NormalResult[]=[];
  const out=(state:ScoreDiagnostic["state"],detail:string)=>({live,fixtures,results,diagnostic:{id,state,count:results.length,detail} as ScoreDiagnostic});
  try{
    const url=new URL(config.url);if(url.protocol!=="https:"||url.username||url.password||url.port) return out("unavailable","Configuration HTTPS invalide.");
    url.searchParams.set("sport",sport);
    const response=await timedFetch(url,{redirect:"error",headers:{Accept:"application/json",Authorization:`Bearer ${config.token}`}},4500);
    if(!response.ok)return out("unavailable",`HTTP ${response.status}`);
    if(Number(response.headers.get("content-length"))>2_000_000)return out("unavailable","Réponse trop volumineuse.");
    const raw=await response.text();if(raw.length>2_000_000)return out("unavailable","Réponse trop volumineuse.");
    const body=JSON.parse(raw);if(body?.sport!==sport||!Array.isArray(body.competitions)||body.competitions.length>24)return out("unavailable","Format ou discipline invalide.");
    let invalid=0;
    for(const entry of body.competitions){
      try{const parsed=parseManagedCompetitionFeed(entry,sport);if(!parsed)throw Error();
        const key=managedCompetitionKey(sport,parsed.country,parsed.competition,parsed.season||"current");if(!key)throw Error();
        const rows=projectManagedFeedRows(entry,sport,key);
        const scoped=<T extends {id:string}>(row:T):T=>id==="Relais fédérations/partenaires"?row:{...row,id:`managed-relay-${encodeURIComponent(id)}-${row.id.slice(8)}`};
        live.push(...rows.live.map(scoped));fixtures.push(...rows.fixtures.map(scoped));results.push(...rows.results.filter(hasCompleteResult).map(scoped));
      }catch{invalid++;}
    }
    return out(results.length?"connected":invalid?"unavailable":"empty",`${body.competitions.length-invalid} fiche(s) valide(s) ; ${invalid} rejetée(s).`);
  }catch{return out("unavailable","Relais inaccessible ou réponse invalide.");}
}
async function multisportRelay(env:Env,sport:string){
  const {feeds,invalid}=configuredScoreRelays(env,sport);
  const pages=await Promise.all(feeds.map(readScoreRelay));
  const diagnostics=pages.map(p=>p.diagnostic);
  if(!feeds.length)diagnostics.push({id:"Relais fédérations/partenaires",state:"unconfigured",count:0,detail:"Aucun relais autorisé configuré pour cette discipline."});
  if(invalid)diagnostics.push({id:"Configuration des relais",state:"unavailable",count:0,detail:"Configuration JSON invalide, identifiant en double ou plafond de quatre relais atteint."});
  return {live:pages.flatMap(p=>p.live),fixtures:pages.flatMap(p=>p.fixtures),results:pages.flatMap(p=>p.results),diagnostics};
}

async function fastOverview(env: Env, sport: string, lang: string, calendar = false) {
  const [base, imported, stored, relay, tournamentFeed,publishedFeed] = await Promise.all([
    providerFastOverview(env,sport,lang,calendar).catch(()=>({status:200,ttl:120,payload:{sport,configured:false,automaticData:false,provider:"official_links",liveAvailable:false,liveReason:"Collecteur principal indisponible.",live:[],fixtures:[],results:[],events:[],warnings:["Collecteur principal indisponible."]}})),
    readManagedOverview(managedBucket(env),sport),
    readCentralLiveArchive(env,sport,lang).then(value=>value || (lang!=="fr"?readCentralLiveArchive(env,sport,"fr"):null)),
    multisportRelay(env,sport),
    calendar ? Promise.resolve({results:[],diagnostics:[]}) : collectTournamentScores(sport,env,(url,init)=>timedFetch(url,init,4500)).catch(()=>({results:[],diagnostics:[]})),
    calendar?Promise.resolve({results:[],diagnostics:[]}):collectPublishedScores(sport,(url,init)=>timedFetch(url,init,4500)).catch(()=>({results:[],diagnostics:[]})),
  ]);
  const data = base.payload;
  const primary=arr(data.results).filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r));
  const incomplete=arr(data.results).length-primary.length+imported.results.filter(r=>!hasCompleteResult(r)).length+arr(stored?.results).filter(r=>!hasCompleteResult(r)).length;
  const official=imported.results.filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r));
  const archived=arr(stored?.results).filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r));
  const additional=calendar?{results:[],diagnostics:[]} : await collectPublicScores(sport,env,(url,init)=>timedFetch(url,{...init,headers:{Accept:"application/json"}},4500),Date.now(),primary.length);
  const current=uniqNormalResults([...official,...relay.results,...primary,...additional.results,...tournamentFeed.results,...publishedFeed.results]).filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r));
  const results=mergePublishedScores(sport,mergeCentralResults(current,archived),verifiedPublishedScores(sport)).sort((a,b)=>str(b.playedOn).localeCompare(str(a.playedOn)));
  const observedCount=typeof (data as any).providerScoreCount==="number"?(data as any).providerScoreCount:primary.length;
  const primaryDiagnostic:ScoreDiagnostic={id:sport==="pingpong"?"Table Tennis API":sport==="foot"?"football-data.org":str(data.provider)||"Collecteur principal",state:observedCount?"connected":base.status>=400||arr(data.warnings).some(w=>/HTTP [45]\d\d|indisponible/i.test(str(w)))?"unavailable":(sport==="pingpong"&&!str(env.TABLE_TENNIS_API_KEY).trim()||sport==="foot"&&!str(env.FOOTBALL_DATA_API_KEY).trim())?"unconfigured":data.configured?"empty":"unsupported",count:observedCount,detail:observedCount?`Scores reçus lors du dernier relevé fournisseur${(data as any).providerScoreAt?" : "+(data as any).providerScoreAt:""}. ${arr(data.warnings).map(str).join(" · ").slice(0,500)}`:arr(data.warnings).map(str).join(" · ").slice(0,600)||"Aucun score complet reçu du collecteur principal."};
  const scoreDiagnostics:ScoreDiagnostic[]=[primaryDiagnostic,...additional.diagnostics,...tournamentFeed.diagnostics,...publishedFeed.diagnostics,...relay.diagnostics,{id:"Imports officiels",state:official.length?"connected":imported.warnings.length?"unavailable":"empty",count:official.length,detail:`${imported.read} fiche(s) consultée(s).`},{id:"Archives MSS R2",state:archived.length?"connected":env.USER_DATA_BUCKET?"empty":"unconfigured",count:archived.length,detail:archived.length?`Dernier archivage : ${stored?.updatedAt}`:"Aucun score archivé accessible."}];
  const hasMatches = results.filter(r=>!r.verifiedArchiveOn).length + imported.live.length + imported.fixtures.length + relay.live.length + relay.fixtures.length + arr(data.live).length + arr(data.fixtures).length > 0;
  return {...base,ttl:current.length?120:60,status:200,payload:{...data,sport,
    configured:!!data.configured||hasMatches,automaticData:!!data.automaticData||hasMatches,
    liveAvailable:!!data.liveAvailable||imported.live.length>0||relay.live.length>0,
    liveReason:imported.live.length||relay.live.length?null:data.liveReason,
    live:[...imported.live,...relay.live,...arr(data.live)],fixtures:withoutFinishedFixtures([...imported.fixtures,...relay.fixtures,...arr(data.fixtures)],results),
    results:applyCompetitionMeta(sport,results),
    warnings:[...arr(data.warnings),...imported.warnings,...(incomplete?[`${incomplete} résultat(s) incomplet(s) écarté(s) de cet aperçu.`]:[]),...(!results.length?["Aucun score complet disponible : voir le diagnostic des fournisseurs."]:[])],
    scoreDiagnostics,scoreCollectedAt:new Date().toISOString(),
    managedCoverage:{read:imported.read,partial:imported.partial,asOf:new Date().toISOString()},
  }};
}

async function cachedResponse(context: any, loader: () => Promise<{ status: number; ttl: number; payload: any }>) {
  const cache = (caches as any).default;
  const versioned = new URL(context.request.url); versioned.searchParams.set("_engine","288");
  const cacheKey = new Request(versioned, { method: "GET" });
  const hit = await cache?.match(cacheKey).catch(()=>null);
  if (hit) return hit;
  const out = await loader().catch(()=>({status:503,ttl:0,payload:{error:"score_collection_unavailable",message:"Collecte LIVE SPORTS indisponible ; réessayer."}}));
  const sport = String((Array.isArray(context.params?.path)?context.params.path[0]:null) || new URL(context.request.url).pathname.split("/").filter(Boolean)[2] || "").toLowerCase();
  const rawPayload = out.payload; // logos are already present when supplied; never delay the score response
  const payload = scopeSportPayload(rawPayload,sport);
  if(Array.isArray(payload?.results)){payload.results=payload.results.filter((row:NormalResult)=>!isEditorialRecord(row)&&hasCompleteResult(row));payload.engineRevision=288;payload.sport=sport;if(typeof payload.returned==="number")payload.returned=payload.results.length;}
  if (Array.isArray(payload?.live) && Array.isArray(payload?.results)) {
    const now = new Date().toISOString();
    payload.live = payload.live.filter((row:NormalMatch)=>!isEditorialRecord(row))
      .map((row:NormalMatch)=>({...row,liveAsOf:row.liveAsOf || now})).filter((row:NormalMatch)=>freshLive(row));
    payload.results = payload.results.filter((row:NormalResult)=>!isEditorialRecord(row) && hasCompleteResult(row));
    payload.fixtures = arr(payload.fixtures).filter((row:any)=>!isEditorialRecord(row));
    // Official tournament events are not individual matches. Require a provider timestamp for LIVE.
    payload.events = arr(payload.events).filter((row:any)=>!isEditorialRecord(row) && (row.status!=="live" || freshLive(row))).map(cleanEvent);
    payload.news = arr(payload.news).map(cleanNews);
  }
  const response = json(payload, out.status, Array.isArray(payload?.results) && !payload.results.some(hasCompleteResult) ? Math.min(out.ttl,60) : Array.isArray(payload?.live) && payload.live.length ? Math.min(out.ttl,60) : out.ttl);
  if (out.status >= 200 && out.status < 300 && cache) context.waitUntil(cache.put(cacheKey, response.clone()).catch(()=>undefined));
  return response;
}

export const onRequestOptions: PagesFunction<Env> = async () =>
  new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": METHODS,
      "access-control-allow-headers": "content-type,authorization",
      "access-control-max-age": "86400",
    },
  });

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const raw = context.params?.path;
  const fallbackPath = new URL(context.request.url).pathname.split("/").filter(Boolean).slice(2);
  const path = Array.isArray(raw) && raw.length ? raw : typeof raw==="string" && raw ? raw.split("/").filter(Boolean) : fallbackPath;
  const sport = str(path[0] || "").toLowerCase();
  if (!["darts","petanque","pingpong","babyfoot","molkky","foot","esports","tossit","dicegame","running","fit","bowling","axethrowing"].includes(sport)) return json({error:"unsupported_sport"},400,0);
  const action = str(path[1] || "overview").toLowerCase();
  const requestUrl = new URL(context.request.url);
  const lang = str(requestUrl.searchParams.get("lang") || "fr").toLowerCase();
  const phase = str(requestUrl.searchParams.get("phase") || "fast").toLowerCase();
  if (action === "home-news") {
    return cachedResponse(context, async () => {
      const feed = await Promise.allSettled([googleNewsIntelligence(sport,lang,"core"),bingNewsIntelligence(sport,lang,"core")]);
      const rows = uniqNews(feed.flatMap(item=>item.status==="fulfilled"?item.value:[]))
        .filter(row=>belongsToSport(row,sport,true) && !!row.sourceUrl && !!row.publishedAt)
        .sort((a,b)=>String(b.publishedAt).localeCompare(String(a.publishedAt))).slice(0,8);
      const news = await enrichNewsImages(rows);
      return {status:200,ttl:900,payload:{sport,news}};
    });
  }
  if (action === "health") {
    const env=context.env;
    const configured={
      dartsApi:!!str(env.DARTS_API_KEY).trim(),
      dartConnect:dartConnectConfigured(env),
      dartUp:!!(str(env.DARTUP_PARTNER_FEED_URL).trim()&&str(env.DARTUP_PARTNER_FEED_TOKEN).trim()),
      tableTennis:!!str(env.TABLE_TENNIS_API_KEY).trim(),
      footballData:!!str(env.FOOTBALL_DATA_API_KEY).trim(),
      sportsDb:!!str(env.SPORTSDB_API_KEY).trim(),
      relay:configuredScoreRelays(env,sport).feeds.length>0,
      relayCount:configuredScoreRelays(env,sport).feeds.length,
      archive:!!env.USER_DATA_BUCKET,
      n01Public:sport==="darts",
      pongIqPublic:sport==="pingpong",
      tournamentApp:tournamentAppConfigured(env,sport),
    };
    return json({service:"mss-sports-live",revision:288,sport,configured,checkedAt:new Date().toISOString()},200,0);
  }
  if (sport === "darts" && action === "coverage") {
    const period=requestUrl.searchParams.get("period") || new Date().toISOString().slice(0,7);
    const cursor=requestUrl.searchParams.get("cursor") || "";
    if (!/^(19[7-9]\d|20\d\d)-(0[1-9]|1[0-2])$/.test(period) || period>new Date().toISOString().slice(0,7) || cursor.length>4096) return json({error:"invalid_coverage_query"},400,0);
    return cachedResponse(context,async()=>{
      try {
        const env=context.env;
        const payload=await readDartsCoverage(env.USER_DATA_BUCKET,period,cursor,[
          {id:"dartsapi",configured:!!str(env.DARTS_API_KEY).trim()},
          {id:"dartup",configured:!!(str(env.DARTUP_PARTNER_FEED_URL).trim() && str(env.DARTUP_PARTNER_FEED_TOKEN).trim()),historyConfigured:!!(str(env.DARTUP_PARTNER_HISTORY_URL).trim() && str(env.DARTUP_PARTNER_FEED_TOKEN).trim())},
          {id:"dartconnect",configured:dartConnectConfigured(env),calendarOnly:!!str(env.DARTCONNECT_API_KEY).trim() && !dartConnectConfigured(env),historyConfigured:!!(str(env.DARTCONNECT_PARTNER_HISTORY_URL).trim() && str(env.DARTCONNECT_PARTNER_FEED_TOKEN).trim())},
        ]);
        return {status:200,ttl:180,payload};
      } catch {return {status:503,ttl:0,payload:{error:"coverage_storage_unavailable"}};}
    });
  }
  if (action === "results-search") return cachedResponse(context,async () => sport === "darts" ? dartsResultsSearch(context.env,requestUrl,context.waitUntil.bind(context)) : genericSportsResultsSearch(context.env,sport,requestUrl,context.waitUntil.bind(context)));
  if (action === "matches") {
    const managed = await managedOfficialStandings(context.env,requestUrl,sport);
    if (managed) {
      const matches=[...(managed.matches||[])];
      const ids=new Set(matches.map(m=>m.id));
      for(const round of managed.bracket) for(const m of round.matches) if(!ids.has(m.id)) {
        const projected=normalizeVerifiedMatch({...m,stage:round.name});
        if(projected) {matches.push(projected);ids.add(m.id);}
      }
      if(matches.length) return json({available:true,sport,competition:managed.competition,season:managed.season,
        sourceName:managed.sourceName,sourceUrl:managed.sourceUrl,updatedAt:managed.updatedAt,
        matches},200,60);
    }
    if (sport === "foot") return cachedResponse(context,async () => footballCompetitionMatches(context.env,requestUrl));
    if (sport === "darts") return cachedResponse(context,async () => dartsCompetitionMatches(context.env,requestUrl));
    if (sport === "pingpong") return cachedResponse(context,async () => tableTennisCompetitionMatches(context.env,requestUrl));
    return json({available:false,sport,competition:str(requestUrl.searchParams.get("competition")),
      season:null,sourceName:null,sourceUrl:null,updatedAt:null,matches:[],
      reason:"Aucune rencontre structurée autorisée pour cette compétition."},200,120);
  }
  if (action === "standings") {
    // Always check the managed R2 feed BEFORE the edge cache. A federation
    // import must not remain hidden behind an older cached "unavailable" answer.
    const managed = await managedOfficialStandings(context.env, requestUrl, sport);
    if (managed) return json(managed,200,60);
    if (sport === "darts") { const partner = await dartConnectOfficialStructure(context.env,requestUrl); if (partner) return json(partner,200,60); }
    if (sport === "foot") return cachedResponse(context, async () => footballOfficialStandings(context.env, requestUrl));
    return json({available:false,sport,competition:str(requestUrl.searchParams.get("competition")),
      season:null,sourceName:null,sourceUrl:null,updatedAt:null,tables:[],bracket:[],
      reason:"Aucun classement ou tableau structuré fourni pour cette compétition."},200,120);
  }
  if (action === "logo") {
    const external = safeLiveLogoUrl(requestUrl.searchParams.get("url"));
    if (!external) return json({error:"invalid_logo_url"},400,0);
    const bucket = context.env?.USER_DATA_BUCKET;
    const logoKey = await logoAssetKey(external);
    const response = (body:ArrayBuffer,type:string,cache:string)=>new Response(body,{headers:{
      "content-type":type,"cache-control":"public, max-age=604800, s-maxage=2592000, stale-while-revalidate=7776000",
      "x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; sandbox",
      "access-control-allow-origin":"*","x-live-logo-cache":cache}});
    if(bucket){try{const hit=await bucket.get(logoKey);if(hit&&hit.size<=5_000_000){const bytes=await hit.arrayBuffer();const type=logoContentType(bytes);if(type&&hit.customMetadata?.sourceUrl===external)return response(bytes,type,"r2-hit");}}catch{}}
    try{
      const {body,type}=await fetchLogoAsset(external);
      let stored=false;if(bucket){try{await bucket.put(logoKey,body,{httpMetadata:{contentType:type},customMetadata:{kind:"sports-live-logo-v2",sourceUrl:external,contentType:type}});stored=true;}catch{}}
      return response(body,type,stored?"r2-store":"origin");
    }catch(e){const error=e instanceof Error?e.message:"logo_fetch_failed";return json({error},error==="logo_too_large"?413:error==="not_a_supported_image"?415:502,300);}
  }
  if (action !== "overview") return json({ error: "not_found", message: "Unknown LIVE SPORTS endpoint." }, 404, 60);
  if (phase === "archive") {
    return cachedResponse(context, async () => archiveOverview(context.env, sport, lang));
  }

  if (phase === "calendar") {
    return cachedResponse(context, async () => calendarOverview(context.env, sport, lang));
  }

  if (phase === "fast" || phase === "full") {
    if (sport === "darts") return cachedResponse(context,async () => {
      const page = await fastOverview(context.env,sport,lang);
      if (arr(page.payload?.results).length || arr(page.payload?.fixtures).length) context.waitUntil(persistAndMergeCentralArchive(context.env,"darts","fr",page.payload).then(()=>undefined).catch(()=>undefined));
      return page;
    });
    return cachedResponse(context, async () => {
      const page = await fastOverview(context.env,sport,lang);
      if (arr(page.payload?.results).length || arr(page.payload?.fixtures).length || arr(page.payload?.events).some(row=>row.status!=="live")) {
        context.waitUntil(persistAndMergeCentralArchive(context.env,sport,lang,page.payload).then(()=>undefined).catch(()=>undefined));
      }
      return page;
    });
  }

  const isDeep = phase === "deep";
  if (sport === "tossit" || sport === "dicegame") return cachedResponse(context,()=>fastOverview(context.env,sport,lang));

  // FULL is the fast journal layer. Structured scores were already requested by
  // phase=fast, so do not fetch the same slow federation/API pages twice before
  // returning news. The frontend merges both phases and keeps the structured rows.
  if (!isDeep) {
    const provider = sport === "pingpong" ? "tabletennisapi" : sport === "darts" ? "pdc_official" : "official_links";
    const base = {
      status: 200,
      ttl: 600,
      payload: {
        sport,
        configured: false,
        automaticData: false,
        provider,
        plan: "journal-core",
        dataAsOf: new Date().toISOString(),
        liveAvailable: false,
        liveReason: "Données structurées chargées séparément par le flux rapide.",
        live: [], fixtures: [], results: [], events: [], news: [], warnings: [],
      },
    };
    return cachedResponse(context, async () => enrichWithLiveIntelligence(context.env, sport, lang, base, "core"));
  }

  // DEEP runs after the page is usable. It can afford broader official sources,
  // deeper result history, Bing, optional OpenAI web search and media enrichment.
  if (sport === "darts") {
    const key = str(context.env?.DARTS_API_KEY).trim();
    return cachedResponse(context, async () => {
      const original = key
        ? await dartsOverview(key, "deep")
        : await officialDartsFallbackOverview("DARTS_API_KEY absente : collecteurs publics PDC/MODUS/WDF/DartConnect utilisés ; le score LIVE chiffré nécessite un provider compatible LIVE.");
      const base = await extendDartsWithPartners(context.env, original);
      const enriched = await enrichWithLiveIntelligence(context.env, sport, lang, base, "deep");
      if (arr(enriched.payload?.results).length) context.waitUntil(persistAndMergeCentralArchive(context.env,"darts","fr",enriched.payload).then(()=>undefined).catch(()=>undefined));
      return enriched;
    });
  }

  if (sport === "pingpong") {
    const key = str(context.env?.TABLE_TENNIS_API_KEY).trim();
    return cachedResponse(context, async () => {
      const base = key
        ? await cachedTableTennisOverview(context.env,key)
        : { status: 200, ttl: 900, payload: { sport, configured: false, automaticData: false, provider: "tabletennisapi", plan: "deep", dataAsOf: null, liveAvailable: false, liveReason: "TABLE_TENNIS_API_KEY non configurée côté Cloudflare.", live: [], fixtures: [], results: [], events: [], warnings: ["LIVE Intelligence charge quand même l'actualité Ping-Pong ; ajoute TABLE_TENNIS_API_KEY pour les scores structurés."] } };
      return enrichWithLiveIntelligence(context.env, sport, lang, base, "deep");
    });
  }

  if (sport === "foot") {
    return cachedResponse(context, async () => enrichWithLiveIntelligence(context.env, sport, lang, await fastOverview(context.env,sport,lang), "deep"));
  }

  if (sport === "babyfoot" || sport === "molkky" || sport === "petanque") {
    return cachedResponse(context, async () => enrichWithLiveIntelligence(context.env, sport, lang, await fastOverview(context.env,sport,lang), "deep"));
  }

  return cachedResponse(context, async () => enrichWithLiveIntelligence(context.env, sport, lang, {
    status: 200,
    ttl: 900,
    payload: {
      sport,
      configured: false,
      automaticData: false,
      provider: "official_links",
      plan: "deep",
      dataAsOf: new Date().toISOString(),
      liveAvailable: false,
      liveReason: "Collecteurs directs, calendriers officiels et LIVE Intelligence utilisés pour ce sport.",
      live: [], fixtures: [], results: [], events: [], warnings: [],
    },
  }, "deep"));
};
