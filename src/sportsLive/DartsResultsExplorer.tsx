import {mergePublishedScores,verifiedPublishedScores} from "./publishedScoresV288";
import CompactScoreCard, { CompactCompetition } from "./CompactScoreCard";
import { hasCompleteResult, isEditorialRecord } from "./liveDataQuality";
import { sourceMatches,sourceResultsKey } from "./sourceResultsKey";
import { belongsToSport } from "./sportIsolation";
import {BottomNavIcon} from "../components/BottomNav";
import {useLiveUi} from "./liveUiHooksP7";
import {liveCountry} from "./liveUiP7";
import React from "react";
import DartsCoverageAudit from "./DartsCoverageAudit";
import DartsOrganizationDirectory from "./DartsOrganizationDirectory";
import type { SportLiveSource, SportLiveEvent, SportLiveCompetitionIndexEntry } from "./types";
import type { DartsLiveFixture } from "../dartsLive/types";
import DartsPlayerDirectory from "./DartsPlayerDirectory";
import { directoryMatchKey, type PlayerRef, type CompetitionRef } from "./dartsPlayerDirectoryModel";
import type { DartsLiveResult } from "../dartsLive/types";
import { searchDartsResults, type DartsResultsFilters, type DartsResultsPage } from "./dartsResultsSearch";
import { COUNTRY_NAME_TO_CODE } from "../lib/countryNames";

const CURRENT_YEAR = new Date().getUTCFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 1975 + 1 }, (_, i) => String(CURRENT_YEAR - i));
const COUNTRY_CODES = Array.from(new Set(Object.values(COUNTRY_NAME_TO_CODE).filter(code=>/^[A-Z]{2}$/.test(code))));
const PAGE_SIZE = 36;

function normalize(value: unknown) {
  return String(value || "").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}
function resultKey(row: DartsLiveResult) {
  if (row.id.startsWith("managed-") || row.id.startsWith("dartconnect-match-") || /^(openfootball|opendota|sportsdb|n01|pongiq|tournamentapp)-/.test(row.id)) return row.id;
  if (normalize(row.sourceName)==="football-data.org" && /^\d+$/.test(row.id)) return `football-data:${row.id}`;
  if (normalize(row.sourceName)==="table tennis api" && row.id && !/^tt-(?:result-)?\d+$/.test(row.id)) return `table-tennis:${row.id}`;
  const names = [row.winner?.name, row.loser?.name].map(normalize).sort().join("/");
  return `${normalize(row.competition)}|${normalize(row.round)}|${String(row.playedOn || "").slice(0, 10)}|${names}|${row.winner?.score ?? ""}-${row.loser?.score ?? ""}`;
}
function uniqueRows(rows: DartsLiveResult[], darts = false) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (isEditorialRecord(row) || !hasCompleteResult(row)) return false;
    const key = darts ? directoryMatchKey(row) : resultKey(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => String(b.playedOn || "").localeCompare(String(a.playedOn || "")));
}
function dateText(date?: string | null,lang="fr") {
  if (!date) return "DATE NON PUBLIÉE";
  const parsed = new Date(date.length === 10 ? `${date}T12:00:00Z` : date);
  return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat(lang, { day:"2-digit", month:"short", year:"numeric" }).format(parsed) : date;
}
const css = `
.msc-darts-bible{display:grid;gap:10px;padding:12px;background:linear-gradient(140deg,#131b27,#080d15);border:1px solid #3b4655;border-radius:16px;color:#e8f0f8;min-width:0}
.msc-darts-bible .msc-db-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.msc-darts-bible .msc-db-head strong{font-size:14px;letter-spacing:.05em;color:#fff}
.msc-darts-bible .msc-db-head small{font-size:10px;color:#9caebe}
.msc-darts-bible .msc-db-fields{display:grid;grid-template-columns:minmax(190px,2.3fr) repeat(3,minmax(110px,1fr));gap:7px}
.msc-darts-bible .msc-db-fields input,.msc-darts-bible .msc-db-fields select{width:100%;box-sizing:border-box;min-height:40px;padding:8px 10px;border-radius:9px;border:1px solid #435366;background:#0d1520;color:#f4f7fa;font-size:12px;min-width:0}
.msc-darts-bible .msc-db-fields input:focus-visible,.msc-darts-bible select:focus-visible{outline:2px solid #e75273}
.msc-darts-bible .msc-db-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.msc-darts-bible button{cursor:pointer}
.msc-darts-bible .msc-db-search{padding:9px 16px;border-radius:9px;border:1px solid #f05270;background:linear-gradient(110deg,#a7213e,#d93e5b);color:#fff;font-weight:900;font-size:11px}
.msc-darts-bible .msc-db-reset,.msc-darts-bible .msc-db-more{padding:9px 12px;border-radius:9px;border:1px solid #405068;background:#111e2c;color:#dbe5f1;font-weight:800;font-size:11px}
.msc-darts-bible .msc-db-stat{font-size:11px;color:#a4bbcd;line-height:1.5}
.msc-darts-bible .msc-db-stat b{color:#fff}
.msc-darts-bible .msc-db-result{display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:10px;align-items:center;background:#0d151e;border:1px solid #2e3946;border-radius:10px;padding:10px}
.msc-darts-bible .msc-db-result small{font-size:10px;color:#9aacbd}
.msc-darts-bible .msc-db-names{min-width:0;display:grid;gap:3px;font-size:12px;font-weight:900;overflow-wrap:anywhere}
.msc-darts-bible .msc-db-names span{display:flex;gap:6px;justify-content:space-between;min-width:0}
.msc-darts-bible .msc-db-score{font-size:16px;color:#f5d852;font-variant-numeric:tabular-nums}
.msc-darts-bible .msc-db-comp{color:#ed96a8;font-weight:850;letter-spacing:.01em}
.msc-darts-bible .msc-db-source{font-size:10px;color:#9bc6e7;text-decoration:underline;text-underline-offset:3px}
.msc-darts-bible .msc-db-sources{display:flex;gap:6px;flex-wrap:wrap}
.msc-darts-bible .msc-db-source-pill{padding:5px 8px;border:1px solid #344557;border-radius:999px;background:#101b28;font-size:10px;color:#c9d6e4}
.msc-darts-bible .msc-db-source-pill em{font-style:normal;color:#9bb3c6}
.msc-darts-bible .msc-db-warning{font-size:10px;color:#cbb9a0;line-height:1.45}
.msc-darts-bible .msc-db-empty{padding:17px;text-align:center;background:#0d141d;border:1px dashed #445060;border-radius:9px;font-size:12px;color:#bdcbd9}
@media(max-width:800px){.msc-darts-bible .msc-db-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.msc-darts-bible .msc-db-fields input{grid-column:1/-1}.msc-darts-bible .msc-db-result{grid-template-columns:minmax(0,1fr) auto}.msc-darts-bible .msc-db-result>small{grid-column:1/-1}.msc-darts-bible .msc-db-source{grid-column:1/-1}}
@media(max-width:400px){.msc-darts-bible{padding:8px}.msc-darts-bible .msc-db-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

/** Search the server archives and DartsAPI; a source-directory item is never reported as an imported result. */
export default function DartsResultsExplorer({ localResults = [], fixtures = [], events = [], sources = [], competitionIndex = [], sport = "darts", lang = "fr",initialSource="" }: { initialSource?:string; localResults?: DartsLiveResult[]; fixtures?: DartsLiveFixture[]; events?: SportLiveEvent[]; sources?: SportLiveSource[]; competitionIndex?: SportLiveCompetitionIndexEntry[]; sport?: string; lang?: string }) {
  const {l}=useLiveUi();
  const countries=React.useMemo(()=>Array.from(new Set([...COUNTRY_CODES,...sources.map(s=>s.countryCode||"").filter(code=>/^[A-Z]{2}$/.test(code))])).map(code=>({code,name:liveCountry(lang,code)})).sort((a,b)=>a.name.localeCompare(b.name,lang)),[lang,sources]);
  const [q, setQ] = React.useState("");
  const [mode,setMode] = React.useState<"results"|"players"|"organizations"|"coverage">("results");
  const [year, setYear] = React.useState("");
  const [competition, setCompetition] = React.useState("");
  const [source, setSource] = React.useState(initialSource);
  const [country, setCountry] = React.useState("");
  const [level, setLevel] = React.useState("");
  const [query, setQuery] = React.useState<DartsResultsFilters>(()=>initialSource?{source:initialSource}:{});
  const [page, setPage] = React.useState<DartsResultsPage | null>(null);
  const [remoteResults, setRemoteResults] = React.useState<DartsLiveResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState("");
  const [viewPage, setViewPage] = React.useState(0);
  const [revision, setRevision] = React.useState(0);
  const [managedSeen,setManagedSeen]=React.useState(0);
  const [archiveSeen, setArchiveSeen] = React.useState(0);
  const requestId = React.useRef(0);
  const continuation = React.useRef<AbortController | null>(null);
  const sportLabel = ({darts:"Fléchettes",foot:"Football",pingpong:"Ping-pong",babyfoot:"Baby-foot",petanque:"Pétanque",molkky:"Mölkky"} as Record<string,string>)[sport] || sport;
  const nonDartsSources = React.useMemo(() => Array.from(new Set([...localResults,...remoteResults]
    .map(row=>String(row.sourceName || "").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b)),[localResults,remoteResults]);

  React.useEffect(() => {
    const currentId = ++requestId.current;
    const controller = new AbortController();
    setLoading(true);setLoadingMore(false);setError("");setViewPage(0);setRemoteResults([]);setPage(null);setArchiveSeen(0);setManagedSeen(0);
    void searchDartsResults({...query,lang}, controller.signal, sport).then((data) => {
      if (controller.signal.aborted || requestId.current !== currentId) return;
      setPage(data);setManagedSeen(data.managedScanned||0);setArchiveSeen(data.archiveScanned || 0);setRemoteResults(uniqueRows(data.results, sport === "darts"));
    }).catch((e: any) => {
      if (controller.signal.aborted || requestId.current !== currentId) return;
      setError(String(e?.message || e));
    }).finally(() => { if (!controller.signal.aborted && requestId.current === currentId) setLoading(false); });
    return () => { controller.abort(); continuation.current?.abort(); continuation.current=null; };
  }, [query, revision, sport, lang]);

  const matchesFilters = React.useMemo(() => {
    const q=normalize(query.q), competition=normalize(query.competition), country=normalize(query.country), level=normalize(query.level);
    return (row: DartsLiveResult) => {
    const meta = row.competitionMeta;
    if (q && !normalize(`${row.competition} ${row.winner?.name} ${row.loser?.name} ${row.round} ${row.sourceName}`).includes(q)) return false;
    if (query.year && !String(row.playedOn || "").startsWith(query.year)) return false;
    if (competition && !normalize(row.competition).includes(competition)) return false;
    if (!belongsToSport(row,sport)||!sourceMatches(row.sourceName,query.source)) return false;
    if (country && normalize(meta?.countryCode || meta?.countryName) !== country) return false;
    if (level && normalize(meta?.level) !== level) return false;
    return true;
    };
  }, [query,sport]);
  const fallback = React.useMemo(() => mergePublishedScores(sport,localResults,verifiedPublishedScores(sport)).filter(matchesFilters), [localResults, matchesFilters,sport]);
  const rows = React.useMemo(() => uniqueRows(mergePublishedScores(sport,remoteResults.filter(matchesFilters),fallback), sport === "darts"), [remoteResults, fallback, sport,matchesFilters]);
  const lastViewPage=Math.max(0,Math.ceil(rows.length/PAGE_SIZE)-1);
  const currentViewPage=Math.min(viewPage,lastViewPage);
  const visibleRows=rows.slice(currentViewPage*PAGE_SIZE,(currentViewPage+1)*PAGE_SIZE);
  const hasNextPage = !!(page?.nextManagedCursor || page?.nextProviderCursor || page?.nextArchiveCursor || (page?.nextArchiveOffset !== null && page?.nextArchiveOffset !== undefined));

  const loadMore = async () => {
    if (!page || loading || loadingMore || continuation.current) return;
    const controller=new AbortController(); continuation.current=controller;
    const currentId = requestId.current;
    setLoadingMore(true);setError("");
    try {
      const next = await searchDartsResults({ ...query, lang, archiveOffset:page.nextArchiveOffset ?? undefined,
        managedCursor:page.nextManagedCursor || undefined,skipManaged:!page.nextManagedCursor,
        archiveCursor:page.nextArchiveCursor || undefined, providerCursor:page.nextProviderCursor || undefined,
        skipProviders:!page.nextProviderCursor,skipPartnerFeeds:sport === "darts",skipV2:!page.nextArchiveCursor,skipLegacy:page.nextArchiveOffset == null }, controller.signal, sport);
      if (controller.signal.aborted || requestId.current !== currentId) return;
      setRemoteResults((previous) => uniqueRows([...previous,...next.results], sport === "darts"));
      setPage({...next,archivePartitions:next.archivePartitions || page.archivePartitions,syncStatus:next.syncStatus || page.syncStatus,providers:next.providers.length?next.providers.map(p=>(sport === "darts" && (p.id === "dartup" || p.id === "dartconnect") || p.id === "football-data" && !page.nextProviderCursor) ? page.providers.find(old=>old.id===p.id)||p : p):page.providers});setArchiveSeen((v)=>v+(next.archiveScanned || 0));setManagedSeen(v=>v+(next.managedScanned||0));
    } catch (e:any) { if (!controller.signal.aborted && requestId.current === currentId) setError(String(e?.message || e)); }
    finally { if (continuation.current===controller) continuation.current=null; if (!controller.signal.aborted && requestId.current === currentId) setLoadingMore(false); }
  };
  const runSearch = () => setQuery({q:q.trim().slice(0,100),year,competition:competition.trim().slice(0,100),country,level,source});
  const searchHistory = (p:PlayerRef) => {setMode("players");setQ(p.name);setYear("");setCompetition("");setSource(p.source);setCountry("");setLevel("");setQuery({q:p.name.slice(0,100),source:p.source});setRevision(v=>v+1);};
  const searchCompetition = (c:CompetitionRef) => {setMode("results");setQ("");setYear(c.season);setCompetition(c.name);setSource(c.source);setCountry(c.country);setLevel("");setQuery({year:c.season,competition:c.name.slice(0,100),source:c.source,country:c.country});setRevision(v=>v+1);};
  const reset = () => { setQ("");setYear("");setCompetition("");setSource("");setCountry("");setLevel("");setQuery({});setRevision((n) => n+1); };
  return <section className="msc-darts-bible" aria-label={`Recherche mondiale des résultats · ${sportLabel}`}>
    <style>{css}</style>
    <div className="msc-db-head"><strong>{l("RÉSULTATS")} · {l(sportLabel)}</strong><small>Scores structurés · Sources identifiées lorsque disponibles</small></div>
    {sport === "darts" && <div className="msc-p7-tabs">{([['results','stats','Résultats'],['players','profiles','Joueurs'],['organizations','organization_competitions','Répertoire'],['coverage','settings','Couverture']] as const).map(([id,icon,label])=><button key={id} className="msc-db-reset" type="button" aria-pressed={mode===id} onClick={()=>setMode(id)}><BottomNavIcon name={icon} size={19}/>{l(label)}</button>)}</div>}
    {sport === "darts" && mode === "coverage" ? <DartsCoverageAudit/> : <>
    {query.source&&<div className="msc-db-actions"><b>Source : {query.source}</b></div>}
    <details className="msc-cs-filter"><summary>Rechercher et filtrer les résultats</summary><form className="msc-db-fields" onSubmit={(e) => {e.preventDefault();runSearch();}}>
      <input aria-label={l('Joueur, tournoi ou score')} value={q} onChange={(e)=>setQ(e.target.value)} placeholder={l('Joueur, tournoi, ligue, club…')} />
      <select aria-label={l('Année')} value={year} onChange={(e)=>setYear(e.target.value)}><option value="">{l('Toutes les années')}</option>{YEARS.map((v)=><option value={v} key={v}>{v}</option>)}</select>
      <select aria-label={l('Source')} value={source} onChange={(e)=>setSource(e.target.value)}><option value="">{l('Toutes les sources')}</option>{Array.from(new Set([...(sport==="darts"?["DartsAPI","DartUP","DartConnect","PDC","MODUS","WDF","CDC","DartsInfo","DartsNZ","MSS"]:sport==="foot"?["football-data.org","OpenFootball"]:sport==="pingpong"?["Table Tennis API"]:sport==="esports"?["OpenDota"]:[]),...sources.filter(s=>s.sport===sport).map(sourceResultsKey),...nonDartsSources,...(source?[source]:[])])).map(name=><option key={name} value={name}>{name}</option>)}</select>
      <select aria-label={l('Niveau')} value={level} onChange={(e)=>setLevel(e.target.value)}><option value="">{l('Tous niveaux')}</option><option value="elite">Élite</option><option value="pro">Pro</option><option value="semi_pro">Semi-pro</option><option value="amateur">Amateur</option><option value="grassroots">Clubs / ligues</option><option value="mixed">Mixte</option></select>
      <input aria-label={l('Compétition')} value={competition} onChange={(e)=>setCompetition(e.target.value)} placeholder={l('Filtrer par compétition…')} />
      <select aria-label={l('Pays')} value={country} onChange={(e)=>setCountry(e.target.value)}><option value="">{l('Tous pays')}</option>{countries.map(({code,name})=><option key={code} value={code}>{name}</option>)}</select>
      <button className="msc-db-search" type="submit" disabled={loading}>⌕ RECHERCHER LES RÉSULTATS</button>
    </form>{sport==="foot"&&<small className="msc-db-stat">Archives fournisseur : indique une compétition reconnue et son pays (ex. Ligue 1 / France), puis une année. Les deux saisons chevauchant l’année sont interrogées successivement.</small>}</details>
    <div className="msc-db-actions"><button className="msc-db-reset" type="button" onClick={reset}>{l('EFFACER LES FILTRES')}</button><button className="msc-db-reset" type="button" onClick={()=>setRevision((v)=>v+1)} disabled={loading}>{l('↻ ACTUALISER')}</button><span className="msc-db-stat">{loading ? "Recherche en cours…" : <><b>{rows.length}</b> matchs affichables · <b>{page?.returned ?? 0}</b> résultats reçus sur la dernière page{page?.archivePersistent ? " · R2" : " · sans archive R2"}</>}</span></div>
    {error && <div className="msc-db-warning" role="alert">{error} · Les résultats déjà présents dans MSS restent consultables.</div>}
    <details className="msc-cs-filter"><summary>Couverture des sources · {rows.filter(hasCompleteResult).length} scores complets / {rows.length} rencontres</summary>{sport === "darts" && page && <div className="msc-db-stat" aria-live="polite">
      <b>Couverture vérifiable :</b> {page.archivePartitions || 0} archives mensuelles/source enregistrées · {archiveSeen} examinées depuis cette recherche.
      {page.syncStatus?.recent?.updatedAt ? <> · Collecte récente : {dateText(page.syncStatus.recent.updatedAt,lang)} ({page.syncStatus.recent.lastError ? "erreur" : "exécutée"})</> : " · Collecte planifiée non constatée"}.
      {page.syncStatus?.backfill?.period ? <> · Rattrapage historique : {page.syncStatus.backfill.period}</> : " · Rattrapage non démarré"}.
      Ces chiffres ne représentent pas toutes les rencontres mondiales.
    </div>}
    {page && <div className="msc-db-stat">Imports officiels : {managedSeen} lectures de fiches{page.nextManagedCursor ? " · autres fiches à parcourir" : ""}.</div>}
    {!!page?.providers?.length && <div className="msc-db-sources">{page.providers.map((provider)=><span key={provider.id} title={provider.detail} className="msc-db-source-pill">{provider.label} · <em>{provider.state === "connected" ? `${provider.count} chargés` : provider.state === "directory" ? "annuaire seul" : provider.state === "unconfigured" ? "non connecté" : provider.state === "restricted" ? "accès limité" : "indisponible"}</em></span>)}</div>}
    
    {page?.partial && <div className="msc-db-warning">Couverture partielle : les plateformes sans API, sans licence ou sans export autorisé ne sont pas indexées. Le chargement par pages ne prouve pas l’exhaustivité d’un circuit.</div>}
    {page?.warnings?.map((warning,i)=><div key={`${i}-${warning}`} className="msc-db-warning">{warning}</div>)}
    </details>{!rows.length && hasNextPage && !loading && <div className="msc-db-warning">Aucun match sur les pages consultées. D’autres fiches ou archives restent à parcourir.</div>}
    {sport === "darts" && mode === "organizations" ? <DartsOrganizationDirectory rows={rows} fixtures={fixtures} events={events} sources={sources} index={competitionIndex} loading={loading} more={hasNextPage} onCompetition={searchCompetition} onPlayer={searchHistory}/> : sport === "darts" && mode === "players" ? <DartsPlayerDirectory rows={rows} loading={loading} more={hasNextPage} onHistory={searchHistory} onCompetition={searchCompetition}/> : rows.length ? <div className="msc-p7-results" style={{display:"grid",gap:8}}>{visibleRows.map((row,i)=>{
      const groupKey=(r:DartsLiveResult)=>`${r.competitionMeta?.countryCode||""}|${r.competition||""}`;
      const first = i===0 || groupKey(row)!==groupKey(visibleRows[i-1]!);
      return <React.Fragment key={sport === "darts" ? directoryMatchKey(row) : resultKey(row)}>
        {first&&<CompactCompetition sport={sport} name={row.competition} logo={row.competitionMeta?.logoUrl} country={row.competitionMeta?.countryCode}/>}
        <CompactScoreCard sport={sport} competition={row.competition} players={[row.winner,row.loser]} status="result" date={dateText(row.playedOn,lang)} round={row.round} sourceName={row.sourceName} sourceUrl={row.sourceUrl} verifiedArchiveOn={row.verifiedArchiveOn} showCompetition={false}/>
      </React.Fragment>;
    })}</div> : !loading && !hasNextPage && <div className="msc-db-empty">Aucun score vérifié pour cette recherche. Essaie une autre année, un autre joueur ou vérifie la connexion des fournisseurs affichée ci-dessus.</div>}
    {(sport !== "darts" || mode === "results") && rows.length>PAGE_SIZE && <nav className="msc-db-actions" aria-label={l("Résultats")}>
      <button className="msc-db-more" type="button" disabled={currentViewPage===0} onClick={()=>setViewPage(currentViewPage-1)}>‹ {l("Précédent")}</button>
      <span className="msc-db-stat" aria-live="polite">{currentViewPage*PAGE_SIZE+1}–{Math.min((currentViewPage+1)*PAGE_SIZE,rows.length)} / {rows.length}</span>
      <button className="msc-db-more" type="button" disabled={currentViewPage===lastViewPage} onClick={()=>setViewPage(currentViewPage+1)}>{l("Suivant")} ›</button>
    </nav>}
    {hasNextPage && (sport === "darts" && mode !== "results" || currentViewPage===lastViewPage) && <button className="msc-db-more" type="button" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore ? "CHARGEMENT…" : "CHARGER PLUS DE RÉSULTATS"}</button>}
    </>}
  </section>;
}
