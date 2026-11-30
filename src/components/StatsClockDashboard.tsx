import React from "react";
import { clockTargetCount } from "../training/lib/adaptiveTrainingInput";
import { analyzeClockSequence } from "../training/stats/trainingCheckoutClock";
import { BottomNavIcon } from "./BottomNav";
import "../training/ui/trainingSectorSummary.css";

type ClockMode = "classic" | "doubles" | "triples" | "sdt";

type ClockRow = {
  id: string;
  date: string;
  mode: ClockMode;
  darts: number;
  hits: number;
  targets: number;
  completed: boolean;
  elapsedMs: number;
  bestStreak: number;
  accuracy: number;
  dartSetId?: string | null;
  dartSetName?: string | null;
  dartSetWeightGrams?: number | null;
  dartLimit: number | null | undefined;
  throwLabels: string[];
};

type Props = {
  records?: any[];
  playerId?: string | null;
  playerName?: string | null;
};

const CANONICAL_KEY = "dc_training_clock_stats_v1";
const LEGACY_KEY = "dc-training-clock-v1";
const TARGET_COUNT = 21;
const PINK = "#ff40b4";
const GOLD = "#f6c256";
const GREEN = "#63ed9c";
const BLUE = "#70d8ff";

function num(value: any, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function norm(value: any) {
  return String(value ?? "").trim().toLowerCase();
}

function normId(value: any) {
  return String(value ?? "").replace(/^online:/, "").trim();
}

function isClockRecord(record: any) {
  const tag = [
    record?.kind,
    record?.mode,
    record?.payload?.kind,
    record?.payload?.mode,
    record?.payload?.gameMode,
    record?.summary?.kind,
    record?.summary?.mode,
  ]
    .map(norm)
    .join("|");
  return tag.includes("clock") || tag.includes("horloge") || tag.includes("tour_de_l_horloge") || tag.includes("tour de l");
}

function arrayFrom(value: any): any[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.entries(value).map(([id, row]: any) => ({ id, ...(row || {}) }));
  return [];
}

function playerMatches(row: any, playerId: string, playerName: string) {
  const ids = [row?.id, row?.profileId, row?.playerId, row?.userId].map(normId).filter(Boolean);
  const names = [row?.name, row?.profileName, row?.playerName, row?.displayName, row?.nickname].map(norm).filter(Boolean);
  return !!playerId && ids.includes(playerId);
}

function extractPlayer(record: any, playerId: string, playerName: string) {
  const pools = [
    record?.payload?.stats?.players,
    record?.payload?.players,
    record?.summary?.players,
    record?.summary?.perPlayer,
    record?.payload?.summary?.players,
    record?.payload?.summary?.perPlayer,
    record?.players,
  ];
  for (const pool of pools) {
    const hit = arrayFrom(pool).find((row) => playerMatches(row, playerId, playerName));
    if (hit) return hit;
  }
  return null;
}

function normalizeMode(value: any): ClockMode {
  const mode = norm(value);
  if (mode.includes("double")) return "doubles";
  if (mode.includes("triple")) return "triples";
  if (mode.includes("sdt") || mode.includes("s-d-t") || mode.includes("s · d · t")) return "sdt";
  return "classic";
}

function normalizeClockRow(source: any, fallbackId: string, fallbackDate: any): ClockRow {
  const special = source?.special || source?.stats || {};
  const session = source?.session || source?.payload?.session || {};
  const darts = num(source?.dartsThrown ?? source?.attempts ?? source?.throws ?? source?.darts?.thrown ?? session?.dartsThrown);
  const hits = num(source?.validHits ?? source?.hits ?? source?.darts?.hits ?? session?.validHits ?? session?.hits);
  const mode=normalizeMode(source?.config?.mode ?? special?.mode ?? session?.config?.mode);
  const count=clockTargetCount(mode);
  const targets = Math.max(0, Math.min(count, num(source?.targetsCompleted ?? source?.targetsHit ?? special?.targetsCompleted ?? session?.targetsCompleted ?? session?.targetsHit, mode==='sdt'?0:Math.min(count,hits))));
  const elapsedMs = num(source?.elapsedMs ?? special?.elapsedMs ?? session?.elapsedMs ?? (num(source?.totalTimeSec ?? session?.totalTimeSec) * 1000));
  const completed = Boolean(source?.completed ?? source?.win ?? session?.completed ?? targets >= count);
  const accuracy = darts > 0 ? Math.round((hits / darts) * 1000) / 10 : num(source?.accuracyPct ?? special?.accuracyPct ?? session?.accuracyPct);
  return {
    id: String(source?.id || session?.id || fallbackId),
    date: String(source?.endedAt || source?.updatedAt || source?.startedAt || source?.createdAt || fallbackDate || new Date().toISOString()),
    mode,
    dartLimit: (source?.config ?? session?.config)?.dartLimit,
    throwLabels: Array.isArray(source?.throwLabels)?source.throwLabels:Array.isArray(session?.throwLabels)?session.throwLabels:[],
    darts,
    hits,
    targets,
    completed,
    elapsedMs,
    bestStreak: num(source?.bestStreak ?? special?.bestStreak ?? session?.bestStreak),
    accuracy,
    dartSetId: source?.dartSetId != null ? String(source.dartSetId) : (special?.dartSetId != null ? String(special.dartSetId) : (session?.dartSetId != null ? String(session.dartSetId) : null)),
    dartSetWeightGrams: Number(source?.dartSetWeightGrams ?? special?.dartSetWeightGrams ?? session?.dartSetWeightGrams)>0?Number(source?.dartSetWeightGrams ?? special?.dartSetWeightGrams ?? session?.dartSetWeightGrams):null,
    dartSetName: source?.dartSetName != null ? String(source.dartSetName) : (special?.dartSetName != null ? String(special.dartSetName) : (session?.dartSetName != null ? String(session.dartSetName) : null)),
  };
}

function readLocalRows(playerId: string, playerName: string): ClockRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CANONICAL_KEY) || window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row: any) => playerMatches(row, playerId, playerName))
      .map((row: any, index: number) => normalizeClockRow(row, `local-${index}`, row?.endedAt || row?.startedAt));
  } catch {
    return [];
  }
}

function readHistoryRows(records: any[], playerId: string, playerName: string): ClockRow[] {
  return (records || [])
    .filter(isClockRecord)
    .map((record, index) => {
      const player = extractPlayer(record, playerId, playerName);
      if (!player) return null;
      const session = record?.payload?.session || record?.summary?.session || record?.payload?.summary?.session || {};
      return normalizeClockRow(
        { ...session, ...player, id: session?.id || record?.id, session, config: session?.config || record?.payload?.config },
        String(record?.id || `history-${index}`),
        record?.updatedAt || record?.createdAt
      );
    })
    .filter(Boolean) as ClockRow[];
}

function formatDuration(ms: number) {
  if (!ms) return "—";
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function modeLabel(mode: ClockMode) {
  if (mode === "doubles") return "Doubles";
  if (mode === "triples") return "Triples";
  if (mode === "sdt") return "S · D · T";
  return "Classique";
}

function StatCard({ label, value, accent = GOLD, hint }: { label: string; value: React.ReactNode; accent?: string; hint?: string }) {
  return (
    <div style={{ borderRadius: 16, padding: 11, minHeight: 74, background: `radial-gradient(circle at 0% 0%, ${accent}22, transparent 58%), linear-gradient(180deg,#191a20,#0c0d11)`, border: `1px solid ${accent}55`, boxShadow: `0 0 16px ${accent}18`, minWidth: 0 }}>
      <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: .75, color: "rgba(255,255,255,.55)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      <div style={{ marginTop: 5, fontSize: 21, lineHeight: 1, fontWeight: 1000, color: accent, textShadow: `0 0 12px ${accent}66`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
      {hint ? <div style={{ marginTop: 5, fontSize: 9, color: "rgba(255,255,255,.42)" }}>{hint}</div> : null}
    </div>
  );
}

export default function StatsClockDashboard({ records = [], playerId, playerName }: Props) {
  const pid = normId(playerId);
  const pname = norm(playerName);
  const [storageVersion, setStorageVersion] = React.useState(0);
  const [selectedMode,setSelectedMode] = React.useState<ClockMode|null>(null);
  const [selectedLimit,setSelectedLimit] = React.useState<string|null>(null);
  const [view,setView] = React.useState<"summary"|"progress"|"sets"|"history">("summary");
  const [page,setPage] = React.useState(0);

  React.useEffect(() => {
    const refresh = () => setStorageVersion((v) => v + 1);
    window.addEventListener("storage", refresh);
    window.addEventListener("dc-history-updated", refresh as EventListener);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("dc-history-updated", refresh as EventListener);
    };
  }, []);

  const allRows = React.useMemo(() => {
    const historyRows = readHistoryRows(records, pid, pname);
    const localRows = readLocalRows(pid, pname);
    const all = [...historyRows, ...localRows];
    const dedup = new Map<string, ClockRow>();
    for (const row of all) {
      const key = String(row.id || `${row.date}-${row.mode}-${row.darts}-${row.targets}`);
      const existing = dedup.get(key);
      if (!existing || row.throwLabels.length>existing.throwLabels.length || (!existing.throwLabels.length && (row.hits + row.targets + row.darts) > (existing.hits + existing.targets + existing.darts))) dedup.set(key, row);
    }
    return [...dedup.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }, [records, pid, pname, storageVersion]);

  const mode=selectedMode??allRows[0]?.mode??'classic';
  const modeRows=React.useMemo(()=>allRows.filter(r=>r.mode===mode),[allRows,mode]);
  const limitKey=(r:ClockRow)=>r.dartLimit===undefined?'unknown':r.dartLimit===null||r.dartLimit===0?'unlimited':String(r.dartLimit);
  const limits=[...new Set(modeRows.map(limitKey))];
  const limit=selectedLimit!==null&&limits.includes(selectedLimit)?selectedLimit:limits[0];
  const rows=React.useMemo(()=>modeRows.filter(r=>limitKey(r)===limit),[modeRows,limit]);
  const sectorRows=React.useMemo(()=>{const map=new Map<string,{label:string;attempts:number;hits:number}>();let sessions=0;for(const row of rows){const a=analyzeClockSequence(mode,row.throwLabels,{darts:row.darts,hits:row.hits,targets:row.targets});if(!a||!a.darts)continue;sessions++;for(const r of a.rows){const prev=map.get(r.label)||{label:r.label,attempts:0,hits:0};prev.attempts+=r.attempts;prev.hits+=r.hits;map.set(r.label,prev);}}return {sessions,rows:[...map.values()]};},[rows,mode]);
  const agg = React.useMemo(() => {
    const sessions = rows.length;
    const completed = rows.filter((row) => row.completed).length;
    const darts = rows.reduce((sum, row) => sum + row.darts, 0);
    const hits = rows.reduce((sum, row) => sum + row.hits, 0);
    const targets = rows.reduce((sum, row) => sum + row.targets, 0);
    const totalTime = rows.reduce((sum, row) => sum + row.elapsedMs, 0);
    const finished = rows.filter((row) => row.completed);
    const timedFinished = finished.filter((row) => row.elapsedMs > 0);
    const bestTime = timedFinished.length ? Math.min(...timedFinished.map((row) => row.elapsedMs)) : 0;
    const bestDarts = finished.filter((row) => row.darts > 0).length ? Math.min(...finished.filter((row) => row.darts > 0).map((row) => row.darts)) : 0;
    const bestStreak = rows.length ? Math.max(...rows.map((row) => row.bestStreak)) : 0;
    const bestTargets = rows.length ? Math.max(...rows.map((row) => row.targets)) : 0;
    return {
      sessions,
      completed,
      completionRate: sessions ? Math.round((completed / sessions) * 1000) / 10 : 0,
      darts,
      hits,
      targets,
      accuracy: darts ? Math.round((hits / darts) * 1000) / 10 : 0,
      avgTargets: sessions ? Math.round((targets / sessions) * 10) / 10 : 0,
      avgDarts: sessions ? Math.round((darts / sessions) * 10) / 10 : 0,
      avgTime: sessions ? totalTime / sessions : 0,
      bestTime,
      bestDarts,
      bestStreak,
      bestTargets,
    };
  }, [rows]);

  const dartSets = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; sessions: number; completed: number; darts: number; hits: number; bestTargets: number; bestTime: number; }>();
    for (const row of rows) {
      const rawId = row.dartSetId ? String(row.dartSetId) : "__none__";
      const baseName = row.dartSetName || (rawId === "__none__" ? "Sans set" : "Set inconnu");
      const name = rawId === "__none__" ? baseName : `${baseName} · ${row.dartSetWeightGrams ? `${row.dartSetWeightGrams} g` : "poids inconnu"}`;
      const key = `${rawId}::${row.dartSetWeightGrams ?? "unknown"}`;
      const prev = map.get(key) || { id: rawId, name, sessions: 0, completed: 0, darts: 0, hits: 0, bestTargets: 0, bestTime: 0 };
      prev.sessions += 1;
      prev.completed += row.completed ? 1 : 0;
      prev.darts += row.darts;
      prev.hits += row.hits;
      prev.bestTargets = Math.max(prev.bestTargets, row.targets);
      if (row.completed && row.elapsedMs > 0) {
        prev.bestTime = prev.bestTime > 0 ? Math.min(prev.bestTime, row.elapsedMs) : row.elapsedMs;
      }
      map.set(key, prev);
    }
    return [...map.values()].map((row) => ({
      ...row,
      accuracy: row.darts > 0 ? Math.round((row.hits / row.darts) * 1000) / 10 : 0,
    })).sort((a, b) => {
      if (a.id === "__none__" && b.id !== "__none__") return 1;
      if (b.id === "__none__" && a.id !== "__none__") return -1;
      if (a.sessions !== b.sessions) return b.sessions - a.sessions;
      if (a.completed !== b.completed) return b.completed - a.completed;
      return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: "base", numeric: true });
    });
  }, [rows]);

  const modes = React.useMemo(() => {
    return (["classic", "doubles", "triples", "sdt"] as ClockMode[]).map((mode) => {
      const subset = rows.filter((row) => row.mode === mode);
      const completed = subset.filter((row) => row.completed).length;
      const darts = subset.reduce((sum, row) => sum + row.darts, 0);
      const hits = subset.reduce((sum, row) => sum + row.hits, 0);
      return {
        mode,
        sessions: subset.length,
        completed,
        accuracy: darts ? Math.round((hits / darts) * 1000) / 10 : 0,
        bestTargets: subset.length ? Math.max(...subset.map((row) => row.targets)) : 0,
      };
    }).filter((row) => row.sessions > 0);
  }, [rows]);

  if (!pid) return <p>Sélectionne un profil pour afficher ses statistiques.</p>;
  if (!allRows.length) return <div style={{textAlign:'center',padding:24}}><BottomNavIcon name="stats" size={36}/><h3>AUCUNE SESSION</h3></div>;
  const listCount=view==='progress'?sectorRows.rows.length:view==='sets'?dartSets.length:rows.length;
  const pages=Math.max(1,Math.ceil(listCount/5)), currentPage=Math.min(page,pages-1);
  const trend=rows.slice(0,10).reverse();
  return <div className="mssClockP21" style={{'--clock-accent':GOLD} as React.CSSProperties}>
    <div className="mssClockTabsP21">{(['classic','doubles','triples','sdt'] as const).map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>{setSelectedMode(m);setSelectedLimit(null);setPage(0);}}>{modeLabel(m)}</button>)}</div>
    {limits.length>0&&<label className="mssClockLimitP21">Limite de fléchettes<select value={limit} onChange={e=>{setSelectedLimit(e.target.value);setPage(0);}}>{limits.map(l=><option value={l} key={l}>{l==='unknown'?'Non renseignée':l==='unlimited'?'Illimitée':l}</option>)}</select></label>}
    <nav className="mssClockTabsP21" aria-label="Statistiques Horloge">{([['summary','BILAN','stats'],['progress','CIBLES','games'],['sets','DARTSETS','settings'],['history','SÉANCES','stats']] as const).map(([v,label,icon])=><button type="button" key={v} aria-pressed={view===v} onClick={()=>{setView(v);setPage(0);}}><BottomNavIcon name={icon} size={25}/>{label}</button>)}</nav>
    {!rows.length?<p>Aucune séance pour cette variante.</p>:<>
    {view==='summary'&&<><div className="mssClockKpisP21">{[['SESSIONS',`${agg.completed}/${agg.sessions}`],['PRÉCISION',agg.darts?`${agg.accuracy}%`:'—'],['RECORD CIBLES',`${agg.bestTargets}/${clockTargetCount(mode)}`],['MEILLEURE SÉRIE',agg.bestStreak]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div><details><summary>Records et moyennes</summary><div className="mssClockKpisP21" style={{marginTop:12}}>{[['MEILLEUR TEMPS',formatDuration(agg.bestTime)],['TEMPS MOYEN',formatDuration(agg.avgTime)],['MIN. FLÉCHETTES',agg.bestDarts||'—'],['FLÉCHETTES / SESSION',agg.avgDarts]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div></details><details><summary>Évolution · 10 dernières séances</summary><div className="mssClockTrendP21">{trend.map(row=><div key={row.id}><b>{row.targets}</b><span style={{height:`${Math.max(3,100*row.targets/clockTargetCount(mode))}%`,background:row.completed?GREEN:GOLD}}/><small>{new Date(row.date).toLocaleDateString(undefined,{day:'2-digit',month:'2-digit'})}</small></div>)}</div></details></>}
    {view==='progress'&&<section className="mssSectorP21"><h3>PRÉCISION PAR CIBLE</h3><small>{sectorRows.sessions}/{rows.length} séances avec impacts complets et cohérents</small>{sectorRows.rows.length?sectorRows.rows.slice(currentPage*5,currentPage*5+5).map(r=><div key={r.label} className="mssSectorRowP21"><b>{r.label}</b><div><div className="mssSectorBarP21"><span style={{width:`${100*r.hits/r.attempts}%`}}/></div><small>{r.hits}/{r.attempts}</small></div><strong>{Math.round(100*r.hits/r.attempts)}%</strong></div>):<p>Non mesuré · historique détaillé indisponible.</p>}</section>}
    {view==='sets'&&<><small>Variante et limite identiques. Poids anciens inconnus séparés.</small>{dartSets.slice(currentPage*5,currentPage*5+5).map(r=><div key={`${r.id}-${r.name}`} className="mssClockListP21"><div><b>{r.name}</b><small>{r.sessions} séances · {r.completed} terminées</small></div><strong>{r.darts?`${r.accuracy}%`:'—'}</strong></div>)}</>}
    {view==='history'&&rows.slice(currentPage*5,currentPage*5+5).map(r=><div key={r.id} className="mssClockListP21"><div><b>{new Date(r.date).toLocaleDateString()}</b><small>{r.darts} fléchettes · {formatDuration(r.elapsedMs)}</small></div><strong style={{color:r.completed?GREEN:GOLD}}>{r.targets}/{clockTargetCount(r.mode)}</strong></div>)}
    {view!=='summary'&&pages>1&&<div className="mssSectorP21"><nav><button type="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>‹</button><span>{currentPage+1}/{pages}</span><button type="button" disabled={currentPage+1===pages} onClick={()=>setPage(currentPage+1)}>›</button></nav></div>}
    {limit==='unknown'&&<small>Limite non renseignée : résultats historiques indicatifs.</small>}</>}
  </div>;
}
