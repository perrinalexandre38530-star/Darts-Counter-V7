import React from "react";
import type { TournamentMatch, TournamentPlayer } from "../../lib/tournaments/types";

type View = "general" | "players" | "records" | "charts" | "progress" | "duels" | "matches";
type Metric = "winrate" | "wins" | "played" | "diff" | "avg3" | "bestVisit" | "bestCheckout";
type Row = {
  id: string;
  name: string;
  avatar?: string;
  played: number;
  wins: number;
  losses: number;
  scored: number;
  conceded: number;
  winrate: number;
  diff: number;
  avg3: number;
  darts: number;
  visits: number;
  bestVisit: number;
  bestCheckout: number;
  fastestLeg: number;
  avgLeg: number;
  scoreHistory: number[];
  avgHistory: number[];
  visits100: number;
  visits140: number;
  visits180: number;
  visitDetailCount: number;
  checkoutAttempts: number;
  checkoutSuccesses: number;
};

type MatchSheet = {
  id: string;
  phase: string;
  updatedAt: number;
  aId: string;
  bId: string;
  aName: string;
  bName: string;
  aAvatar: string;
  bAvatar: string;
  scoreA: number;
  scoreB: number;
  winnerId: string;
  stats: Array<{ key: string; label: string; a: string | number; b: string | number; accent?: string }>;
};

const VIEWS: Array<[View, string]> = [
  ["general", "Général"],
  ["players", "Joueurs"],
  ["records", "Records"],
  ["charts", "Graphiques"],
  ["progress", "Progression"],
  ["duels", "Confrontation"],
  ["matches", "Matchs"],
];
const METRICS: Array<[Metric, string]> = [["winrate", "% victoires"], ["wins", "Victoires"], ["played", "Matchs"], ["diff", "Différence"], ["avg3", "Moyenne / 3"], ["bestVisit", "Meilleure volée"], ["bestCheckout", "Checkout"]];
const num = (v: unknown) => Number.isFinite(Number(v)) ? Number(v) : 0;
const readable = (n: number, precision = 0) => Number.isFinite(n) ? n.toFixed(precision).replace(/\.00$/, "") : "—";
const named = (v: unknown) => typeof v === "string" && v && !v.startsWith("__");
const pct = (a: number, b: number) => b > 0 ? (a / b) * 100 : 0;
const panel: React.CSSProperties = { background: "linear-gradient(180deg,rgba(18,30,46,.92),rgba(7,14,24,.94))", border: "1px solid rgba(255,255,255,.09)", borderRadius: 17, padding: 13, minWidth: 0 };
const textMuted: React.CSSProperties = { color: "#97abc0", fontSize: 11 };

function extractSummary(match: any): any {
  return match?.resultData?.summary ?? match?.resultData?.payload?.summary ?? match?.summary ?? match?.payload?.summary ?? {};
}
function fromMap(map: any, id: string) { return num(map?.[id]); }
function scoreMatch(match: any): [number, number] {
  const sa = num(match?.scoreA ?? match?.setsA ?? match?.legsA);
  const sb = num(match?.scoreB ?? match?.setsB ?? match?.legsB);
  if (sa || sb) return [sa, sb];
  const summary = extractSummary(match);
  const aId = String(match?.aPlayerId || "");
  const bId = String(match?.bPlayerId || "");
  const legs = summary?.legsWon || summary?.setsWon || summary?.wins || {};
  return [fromMap(legs, aId), fromMap(legs, bId)];
}
function visitsOf(summary: any, pid: string): number[] {
  const raw = summary?.visits?.[pid] || summary?.visitsByPlayer?.[pid] || summary?.throwScores?.[pid] || summary?.scoresByVisit?.[pid] || [];
  if (!Array.isArray(raw)) return [];
  return raw.map((entry: any) => {
    if (typeof entry === "number") return entry;
    if (Array.isArray(entry)) return entry.reduce((sum, v) => sum + num(v), 0);
    return num(entry?.score ?? entry?.value ?? entry?.points ?? entry?.total);
  }).filter((value: number) => Number.isFinite(value));
}
function avatarOf(player: any) {
  return player?.avatarDataUrl || player?.avatarUrl || player?.avatar || "";
}

function buildStats(players: TournamentPlayer[], matches: TournamentMatch[]) {
  const played = matches.filter((m: any) => String(m?.status || "") === "done" && named(m.aPlayerId) && named(m.bPlayerId));
  const rows = new Map<string, Row>();
  const ensure = (id: string) => {
    if (!rows.has(id)) {
      const player = players.find((entry) => entry.id === id);
      rows.set(id, {
        id,
        name: player?.name || "Joueur",
        avatar: avatarOf(player),
        played: 0,
        wins: 0,
        losses: 0,
        scored: 0,
        conceded: 0,
        winrate: 0,
        diff: 0,
        avg3: 0,
        darts: 0,
        visits: 0,
        bestVisit: 0,
        bestCheckout: 0,
        fastestLeg: 0,
        avgLeg: 0,
        scoreHistory: [],
        avgHistory: [],
        visits100: 0,
        visits140: 0,
        visits180: 0,
        visitDetailCount: 0,
        checkoutAttempts: 0,
        checkoutSuccesses: 0,
      });
    }
    return rows.get(id)!;
  };

  for (const match of played) {
    const aId = String(match.aPlayerId || "");
    const bId = String(match.bPlayerId || "");
    if (!named(aId) || !named(bId)) continue;
    const a = ensure(aId);
    const b = ensure(bId);
    const [scoreA, scoreB] = scoreMatch(match);
    a.played += 1; b.played += 1;
    a.scored += scoreA; a.conceded += scoreB;
    b.scored += scoreB; b.conceded += scoreA;
    if (String(match.winnerId || "") === aId) { a.wins += 1; b.losses += 1; a.scoreHistory.push(a.wins); b.scoreHistory.push(b.wins); }
    else if (String(match.winnerId || "") === bId) { b.wins += 1; a.losses += 1; a.scoreHistory.push(a.wins); b.scoreHistory.push(b.wins); }
    else { a.scoreHistory.push(a.wins); b.scoreHistory.push(b.wins); }

    const summary = extractSummary(match);
    const avg3Map = summary?.average3 || summary?.avg3 || summary?.threeDartAvg || summary?.averages3 || {};
    const bestVisitMap = summary?.bestVisit || summary?.bestScore || summary?.highVisit || {};
    const bestCheckoutMap = summary?.bestCheckout || summary?.highCheckout || {};
    const dartsMap = summary?.totalDarts || summary?.dartsThrown || summary?.darts || {};
    const checkoutsMap = summary?.checkouts || summary?.checkoutSuccesses || {};
    const attemptsMap = summary?.checkoutAttempts || summary?.attemptsOnCheckout || {};
    const visits100Map = summary?.visits100 || summary?.scores100 || summary?.hits100 || {};
    const visits140Map = summary?.visits140 || summary?.scores140 || summary?.hits140 || {};
    const visits180Map = summary?.visits180 || summary?.scores180 || summary?.hits180 || {};
    const fastestLegMap = summary?.fastestLeg || summary?.bestLegDarts || {};
    const avgLegMap = summary?.averagePerLeg || summary?.avgPerLeg || summary?.avgLeg || {};

    const perPlayer: Array<[string, Row]> = [[aId, a], [bId, b]];
    for (const [pid, row] of perPlayer) {
      const darts = fromMap(dartsMap, pid);
      const avg3 = fromMap(avg3Map, pid);
      const visits = visitsOf(summary, pid);
      row.darts += darts;
      row.avgHistory.push(avg3 || 0);
      row.bestVisit = Math.max(row.bestVisit, fromMap(bestVisitMap, pid), visits.length ? Math.max(...visits) : 0);
      row.bestCheckout = Math.max(row.bestCheckout, fromMap(bestCheckoutMap, pid));
      row.fastestLeg = row.fastestLeg ? Math.min(row.fastestLeg, fromMap(fastestLegMap, pid) || row.fastestLeg) : fromMap(fastestLegMap, pid);
      row.avgLeg = Math.max(row.avgLeg, fromMap(avgLegMap, pid));
      row.checkoutAttempts += fromMap(attemptsMap, pid);
      row.checkoutSuccesses += fromMap(checkoutsMap, pid);
      row.visits100 += fromMap(visits100Map, pid);
      row.visits140 += fromMap(visits140Map, pid);
      row.visits180 += fromMap(visits180Map, pid);
      row.visits += visits.length;
      row.visitDetailCount += visits.length;
      if (!fromMap(visits100Map, pid) && visits.length) row.visits100 += visits.filter((value) => value >= 100).length;
      if (!fromMap(visits140Map, pid) && visits.length) row.visits140 += visits.filter((value) => value >= 140).length;
      if (!fromMap(visits180Map, pid) && visits.length) row.visits180 += visits.filter((value) => value >= 180).length;
    }
  }

  const out = [...rows.values()].map((row) => {
    const average3 = row.avgHistory.length ? row.avgHistory.filter((value) => value > 0).reduce((sum, value) => sum + value, 0) / Math.max(1, row.avgHistory.filter((value) => value > 0).length) : 0;
    row.avg3 = Number.isFinite(average3) ? average3 : 0;
    row.winrate = row.played ? (row.wins / row.played) * 100 : 0;
    row.diff = row.scored - row.conceded;
    return row;
  });

  players.forEach((player) => {
    if (!rows.has(String(player.id || ""))) {
      out.push({
        id: String(player.id || ""),
        name: player.name || "Joueur",
        avatar: avatarOf(player),
        played: 0,
        wins: 0,
        losses: 0,
        scored: 0,
        conceded: 0,
        winrate: 0,
        diff: 0,
        avg3: 0,
        darts: 0,
        visits: 0,
        bestVisit: 0,
        bestCheckout: 0,
        fastestLeg: 0,
        avgLeg: 0,
        scoreHistory: [],
        avgHistory: [],
        visits100: 0,
        visits140: 0,
        visits180: 0,
        visitDetailCount: 0,
        checkoutAttempts: 0,
        checkoutSuccesses: 0,
      });
    }
  });

  return { rows: out, played };
}

function BarChart({ rows, metric, color = "#4fb4ff" }: { rows: Row[]; metric: Metric; color?: string }) {
  const max = Math.max(1, ...rows.map((row) => Number(row[metric] || 0)));
  if (!rows.length) return <div style={{ ...textMuted, padding: 12 }}>Aucune donnée disponible.</div>;
  return <div style={{ display: "grid", gap: 9 }}>{rows.map((row) => {
    const value = Number(row[metric] || 0);
    return <div key={row.id} style={{ display: "grid", gridTemplateColumns: "180px 1fr auto", gap: 10, alignItems: "center" }}>
      <span style={{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.name}</span>
      <div style={{ height: 12, borderRadius: 999, background: "rgba(255,255,255,.06)", overflow: "hidden" }}><div style={{ width: `${Math.max(4, (value / max) * 100)}%`, height: "100%", borderRadius: 999, background: `linear-gradient(90deg,${color},rgba(255,255,255,.95))` }} /></div>
      <strong style={{ fontSize: 11, color }}>{readable(value, metric === "avg3" || metric === "winrate" ? 1 : 0)}{metric === "winrate" ? "%" : ""}</strong>
    </div>;
  })}</div>;
}
function LineChart({ values, color = "#4fb4ff" }: { values: number[]; color?: string }) {
  const safe = values.filter((value) => Number.isFinite(value));
  if (!safe.length) return <div style={{ ...textMuted, padding: 12 }}>Aucune évolution disponible.</div>;
  const max = Math.max(1, ...safe);
  const points = safe.map((value, index) => `${(index / Math.max(1, safe.length - 1)) * 100},${100 - (value / max) * 100}`).join(" ");
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: "100%", height: 170, overflow: "visible" }}>
    <defs><linearGradient id={`line-${color.replace(/[^a-z0-9]/gi, "")}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".26" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
    <path d={`M0 100 ${points.split(" ").map((pair) => `L${pair.replace(',', ' ')}`).join(' ')} L100 100 Z`} fill={`url(#line-${color.replace(/[^a-z0-9]/gi, "")})`} />
    <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" points={points} />
    {safe.map((value, index) => <circle key={`${index}-${value}`} cx={(index / Math.max(1, safe.length - 1)) * 100} cy={100 - (value / max) * 100} r="2.8" fill="#fff" stroke={color} strokeWidth="1.2" />)}
  </svg>;
}
function Donut({ parts, title }: { parts: { label: string; value: number; color: string }[]; title: string }) {
  const valid = parts.filter((part) => part.value > 0); const total = valid.reduce((sum, part) => sum + part.value, 0);
  if (!total) return <div style={{ ...textMuted, padding: 12 }}>Aucune donnée exploitable pour ce graphique.</div>;
  let offset = 0; const circumference = 2 * Math.PI * 42;
  return <div className="mss-stats-donut-panel"><svg viewBox="0 0 124 124" role="img" aria-label={title} className="mss-stats-donut-chart">
    <circle cx="62" cy="62" r="42" stroke="#21354a" strokeWidth="16" fill="none" />
    {valid.map((part) => { const fraction = part.value / total; const start = offset; offset += fraction; return <circle key={part.label} cx="62" cy="62" r="42" fill="none" stroke={part.color} strokeWidth="16" strokeDasharray={`${fraction * circumference} ${circumference}`} strokeDashoffset={-start * circumference} transform="rotate(-90 62 62)" />; })}
    <text x="62" y="60" textAnchor="middle" fill="#fff" fontWeight="900" fontSize="21">{total}</text>
    <text x="62" y="74" textAnchor="middle" fill="#9ab4c9" fontSize="8">relevés</text>
  </svg><div className="mss-stats-donut-legend">{valid.map((part) => <div key={part.label}><span style={{ background: part.color }} /><b>{part.label}</b><strong>{part.value}</strong><small>{(part.value / total * 100).toFixed(1)}%</small></div>)}</div></div>;
}
function StatKpi({ title, value, color, sub }: { title: string; value: string | number; color: string; sub?: string }) {
  return <div style={{ ...panel, display: 'grid', gap: 5, alignContent: 'start', minHeight: 97 }}><span style={{ ...textMuted, fontWeight: 850 }}>{title}</span><strong style={{ fontSize: 24, lineHeight: 1.04, color }}>{value}</strong>{sub ? <small style={textMuted}>{sub}</small> : null}</div>;
}
function VerticalBars({ rows, label, pick, color }: { rows: Row[]; label: string; pick: (row: Row) => number; color: string }) {
  const items = rows.slice(0, 8);
  const max = Math.max(1, ...items.map(pick));
  return <section style={panel}><strong>{label}</strong><div style={{ marginTop: 16, display: "grid", gridTemplateColumns: `repeat(${Math.max(1, items.length)},minmax(0,1fr))`, gap: 10, alignItems: "end", minHeight: 220 }}>{items.map((row) => {
    const value = pick(row);
    return <div key={row.id} style={{ display: "grid", gap: 8, justifyItems: "center", alignSelf: "end" }}><div style={{ fontSize: 10, color: "#dbe8f3", fontWeight: 900 }}>{readable(value, value % 1 ? 1 : 0)}</div><div style={{ width: "100%", minHeight: 140, display: "flex", alignItems: "end" }}><div style={{ width: "100%", height: `${Math.max(8, value / max * 140)}px`, borderRadius: 12, background: `linear-gradient(180deg,${color},rgba(255,255,255,.12))`, boxShadow: `0 10px 30px ${color}33` }} /></div><div style={{ fontSize: 10, color: "#9bb0c3", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", width: "100%" }}>{row.name}</div></div>;
  })}</div></section>;
}
function RadarLite({ rows }: { rows: Row[] }) {
  const top = rows.slice(0, 2);
  if (top.length < 1) return <div style={{ ...textMuted, padding: 12 }}>Aucune donnée pour le radar.</div>;
  const dims = [
    { key: "avg3", label: "AVG/3", max: Math.max(60, ...rows.map((r) => r.avg3 || 0)) },
    { key: "bestVisit", label: "Volée", max: Math.max(100, ...rows.map((r) => r.bestVisit || 0)) },
    { key: "bestCheckout", label: "CO", max: Math.max(40, ...rows.map((r) => r.bestCheckout || 0)) },
    { key: "visits180", label: "180", max: Math.max(1, ...rows.map((r) => r.visits180 || 0)) },
    { key: "winrate", label: "V%", max: 100 },
  ] as const;
  const center = 110;
  const radius = 74;
  const polygon = (scale: number) => dims.map((_, index) => {
    const angle = (-90 + (360 / dims.length) * index) * Math.PI / 180;
    const x = center + Math.cos(angle) * radius * scale;
    const y = center + Math.sin(angle) * radius * scale;
    return `${x},${y}`;
  }).join(" ");
  const colorOf = ["#4fb4ff", "#ffcf73"];
  return <section style={panel}><strong>Radar des leaders</strong><div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 14, alignItems: "center", marginTop: 12 }}><svg viewBox="0 0 220 220" style={{ width: "100%", height: 220 }}>
    {[.25, .5, .75, 1].map((scale) => <polygon key={scale} points={polygon(scale)} fill="none" stroke="rgba(255,255,255,.09)" />)}
    {dims.map((dim, index) => {
      const angle = (-90 + (360 / dims.length) * index) * Math.PI / 180;
      const x = center + Math.cos(angle) * radius;
      const y = center + Math.sin(angle) * radius;
      return <g key={dim.key}><line x1={center} y1={center} x2={x} y2={y} stroke="rgba(255,255,255,.08)" /><text x={center + Math.cos(angle) * (radius + 24)} y={center + Math.sin(angle) * (radius + 24)} fill="#9cb0c3" fontSize="10" textAnchor="middle">{dim.label}</text></g>;
    })}
    {top.map((row, index) => {
      const points = dims.map((dim, i) => {
        const angle = (-90 + (360 / dims.length) * i) * Math.PI / 180;
        const value = Math.min(1, Math.max(0, num((row as any)[dim.key]) / dim.max));
        const x = center + Math.cos(angle) * radius * value;
        const y = center + Math.sin(angle) * radius * value;
        return `${x},${y}`;
      }).join(" ");
      return <g key={row.id}><polygon points={points} fill={colorOf[index]} fillOpacity=".14" stroke={colorOf[index]} strokeWidth="2.2" /></g>;
    })}
  </svg><div style={{ display: "grid", gap: 8 }}>{top.map((row, index) => <div key={row.id} style={{ borderRadius: 14, border: `1px solid ${colorOf[index]}44`, background: "rgba(255,255,255,.03)", padding: 10 }}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 999, background: colorOf[index] }} /><b>{row.name}</b></div><div style={{ marginTop: 6, color: "#9bb0c3", fontSize: 11 }}>AVG/3 {readable(row.avg3, 1)} · volée {row.bestVisit} · checkout {row.bestCheckout} · 180 {row.visits180} · victoires {readable(row.winrate, 1)}%</div></div>)}</div></div></section>;
}

function buildMatchSheets(players: TournamentPlayer[], matches: TournamentMatch[]) {
  const map = new Map(players.map((player) => [String(player.id || ""), player]));
  return matches.filter((match: any) => String(match?.status || "") === "done" && named(match.aPlayerId) && named(match.bPlayerId)).map((match: any): MatchSheet => {
    const aId = String(match.aPlayerId || "");
    const bId = String(match.bPlayerId || "");
    const a = map.get(aId);
    const b = map.get(bId);
    const [scoreA, scoreB] = scoreMatch(match);
    const summary = extractSummary(match);
    const avg3 = summary?.average3 || summary?.avg3 || summary?.threeDartAvg || {};
    const darts = summary?.totalDarts || summary?.dartsThrown || summary?.darts || {};
    const bestVisit = summary?.bestVisit || summary?.bestScore || summary?.highVisit || {};
    const bestCheckout = summary?.bestCheckout || summary?.highCheckout || {};
    const coAttempts = summary?.checkoutAttempts || summary?.attemptsOnCheckout || {};
    const coHits = summary?.checkouts || summary?.checkoutSuccesses || {};
    const v100 = summary?.visits100 || summary?.scores100 || {};
    const v140 = summary?.visits140 || summary?.scores140 || {};
    const v180 = summary?.visits180 || summary?.scores180 || {};
    const stats = [
      { key: "score", label: "Score", a: scoreA, b: scoreB, accent: "#ffcf73" },
      { key: "avg3", label: "Moyenne / 3", a: fromMap(avg3, aId) ? readable(fromMap(avg3, aId), 2) : "—", b: fromMap(avg3, bId) ? readable(fromMap(avg3, bId), 2) : "—", accent: "#4fb4ff" },
      { key: "darts", label: "Fléchettes", a: fromMap(darts, aId) || "—", b: fromMap(darts, bId) || "—", accent: "#65e6a2" },
      { key: "bestVisit", label: "Meilleure volée", a: fromMap(bestVisit, aId) || (visitsOf(summary, aId).length ? Math.max(...visitsOf(summary, aId)) : "—"), b: fromMap(bestVisit, bId) || (visitsOf(summary, bId).length ? Math.max(...visitsOf(summary, bId)) : "—"), accent: "#b89cff" },
      { key: "bestCheckout", label: "Meilleur checkout", a: fromMap(bestCheckout, aId) || "—", b: fromMap(bestCheckout, bId) || "—", accent: "#ff9e7d" },
      { key: "visits100", label: "Volées 100+", a: fromMap(v100, aId) || (visitsOf(summary, aId).filter((value) => value >= 100).length || "—"), b: fromMap(v100, bId) || (visitsOf(summary, bId).filter((value) => value >= 100).length || "—"), accent: "#79d6ff" },
      { key: "visits140", label: "Volées 140+", a: fromMap(v140, aId) || (visitsOf(summary, aId).filter((value) => value >= 140).length || "—"), b: fromMap(v140, bId) || (visitsOf(summary, bId).filter((value) => value >= 140).length || "—"), accent: "#ffc36e" },
      { key: "visits180", label: "Volées 180", a: fromMap(v180, aId) || (visitsOf(summary, aId).filter((value) => value >= 180).length || "—"), b: fromMap(v180, bId) || (visitsOf(summary, bId).filter((value) => value >= 180).length || "—"), accent: "#f39aff" },
      { key: "checkoutRate", label: "Checkout %", a: fromMap(coAttempts, aId) ? `${readable(pct(fromMap(coHits, aId), fromMap(coAttempts, aId)), 1)}%` : "—", b: fromMap(coAttempts, bId) ? `${readable(pct(fromMap(coHits, bId), fromMap(coAttempts, bId)), 1)}%` : "—", accent: "#9fe7ad" },
    ];
    return {
      id: String(match.id || ""),
      phase: String(match.phase || "groups"),
      updatedAt: num(match.updatedAt || match.createdAt),
      aId,
      bId,
      aName: a?.name || "Joueur A",
      bName: b?.name || "Joueur B",
      aAvatar: avatarOf(a),
      bAvatar: avatarOf(b),
      scoreA,
      scoreB,
      winnerId: String(match.winnerId || ""),
      stats,
    };
  }).sort((left, right) => right.updatedAt - left.updatedAt);
}

export default function TournamentAdvancedStats({ players, matches }: { players: TournamentPlayer[]; matches: TournamentMatch[] }) {
  const [view, setView] = React.useState<View>("general");
  const [scope, setScope] = React.useState("all");
  const [selectedPlayer, setSelectedPlayer] = React.useState("");
  const [metric, setMetric] = React.useState<Metric>("winrate");
  const groups = React.useMemo(() => Array.from(new Set(matches.filter((match) => match.phase === "groups" && match.groupIndex >= 0).map((match) => match.groupIndex))).sort((a, b) => a - b), [matches]);
  const scoped = React.useMemo(() => matches.filter((match) => scope === "all" || (scope === "ko" ? match.phase === "ko" : scope === "rep" ? match.phase === "repechage" : scope === "placement" ? match.phase === "placement" : match.phase === "groups" && match.groupIndex === Number(scope))), [matches, scope]);
  const { rows, played } = React.useMemo(() => buildStats(players, scoped), [players, scoped]);
  const matchSheets = React.useMemo(() => buildMatchSheets(players, scoped), [players, scoped]);
  const [selectedSheetId, setSelectedSheetId] = React.useState("");
  React.useEffect(() => { if (!selectedSheetId && matchSheets[0]?.id) setSelectedSheetId(matchSheets[0].id); }, [matchSheets, selectedSheetId]);
  const selectedSheet = matchSheets.find((sheet) => sheet.id === selectedSheetId) || matchSheets[0] || null;
  const sorted = React.useMemo(() => rows.slice().sort((a, b) => Number((b as any)[metric] || 0) - Number((a as any)[metric] || 0) || b.wins - a.wins || a.name.localeCompare(b.name)), [rows, metric]);
  const focused = rows.find((player) => player.id === selectedPlayer) || sorted[0];
  const recordItems: Array<[string, number, string, string]> = [
    ["Meilleure moyenne / 3", Math.max(0, ...rows.map((row) => row.avg3)), "avg3", "#49bdfa"],
    ["Meilleure moyenne / manche", Math.max(0, ...rows.map((row) => row.avgLeg)), "avgLeg", "#b4a1ff"],
    ["Meilleure volée", Math.max(0, ...rows.map((row) => row.bestVisit)), "bestVisit", "#ffcf74"],
    ["Meilleur checkout", Math.max(0, ...rows.map((row) => row.bestCheckout)), "bestCheckout", "#ff996a"],
    ["Descente la plus rapide", Math.min(...rows.map((row) => row.fastestLeg).filter((value) => value > 0), Infinity), "fastestLeg", "#66e2aa"],
    ["Meilleur taux de victoires", Math.max(0, ...rows.map((row) => row.winrate)), "winrate", "#e5a1ff"],
    ["Plus de 180", Math.max(0, ...rows.map((row) => row.visits180)), "visits180", "#65e6a2"],
    ["Plus de 140+", Math.max(0, ...rows.map((row) => row.visits140)), "visits140", "#ffcf74"],
    ["Plus de 100+", Math.max(0, ...rows.map((row) => row.visits100)), "visits100", "#4fb4ff"],
    ["Plus de fléchettes relevées", Math.max(0, ...rows.map((row) => row.darts)), "darts", "#b89cff"],
    ["Plus de matchs joués", Math.max(0, ...rows.map((row) => row.played)), "played", "#74d0ff"],
    ["Meilleure différence", Math.max(0, ...rows.map((row) => row.diff)), "diff", "#85f0c4"],
  ];
  const completed = scoped.filter((match) => match.status === "done").length;
  const recordedDarts = rows.reduce((sum, row) => sum + row.darts, 0);
  const visits100 = rows.reduce((sum, row) => sum + row.visits100, 0);
  const visits140 = rows.reduce((sum, row) => sum + row.visits140, 0);
  const visits180 = rows.reduce((sum, row) => sum + row.visits180, 0);
  const visitsRecorded = rows.reduce((sum, row) => sum + row.visitDetailCount, 0);
  const officialAttempts = rows.reduce((sum, row) => sum + row.checkoutAttempts, 0);
  const officialCheckouts = rows.reduce((sum, row) => sum + row.checkoutSuccesses, 0);
  const stageStats = [
    { label: 'Poules', value: scoped.filter((match) => match.phase === 'groups' && match.status === 'done').length, color: '#4fb4ff' },
    { label: 'Phase finale', value: scoped.filter((match) => match.phase === 'ko' && match.status === 'done').length, color: '#ffc86a' },
    { label: 'Consolante', value: scoped.filter((match) => match.phase === 'repechage' && match.status === 'done').length, color: '#fa9e69' },
    { label: 'Classement', value: scoped.filter((match) => match.phase === 'placement' && match.status === 'done').length, color: '#b89cff' },
  ];
  const visitParts = [
    { label: '0–99 points', value: Math.max(0, visitsRecorded - visits100), color: '#4fb4ff' },
    { label: '100–139 points', value: Math.max(0, visits100 - visits140), color: '#ffd076' },
    { label: '140–179 points', value: Math.max(0, visits140 - visits180), color: '#b896ff' },
    { label: '180 points', value: visits180, color: '#6ce6b5' },
  ];
  const chip = (active: boolean): React.CSSProperties => ({ borderRadius: 10, padding: "9px 12px", background: active ? "rgba(255,207,115,.20)" : "rgba(18,29,44,.95)", color: active ? "#ffcf73" : "#a7b9cd", border: `1px solid ${active ? "rgba(255,207,115,.6)" : "rgba(255,255,255,.12)"}`, fontWeight: 850, fontSize: 11, cursor: "pointer" });
  const selectStyle: React.CSSProperties = { minWidth: 140, padding: "9px 10px", borderRadius: 10, background: "#101e31", color: "#fff", border: "1px solid rgba(255,255,255,.13)" };

  return <div className="mss-stats-dashboard" style={{ display: "grid", gap: 13 }}>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="tablist" aria-label="Onglets statistiques">{VIEWS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} style={chip(view === key)} onClick={() => setView(key)}>{label}</button>)}</div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><label style={{ ...textMuted, display: "grid", gap: 5 }}>Périmètre<select value={scope} onChange={(event) => setScope(event.target.value)} style={selectStyle}><option value="all">Tournoi complet</option>{groups.map((group) => <option key={group} value={group}>Poule {String.fromCharCode(65 + group)}</option>)}<option value="ko">Phases finales</option><option value="rep">Consolante</option><option value="placement">Classement final</option></select></label>
      <label style={{ ...textMuted, display: "grid", gap: 5 }}>Classement<select value={metric} onChange={(event) => setMetric(event.target.value as Metric)} style={selectStyle}>{METRICS.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label></div>

    {view === "general" && <>
      <div className="mss-stats-kpis">
        <StatKpi title="Matchs terminés" value={completed} color="#65e6a2" sub={`${scoped.length} rencontres programmées`} />
        <StatKpi title="Joueurs actifs" value={rows.length} color="#4fb4ff" />
        <StatKpi title="Fléchettes enregistrées" value={recordedDarts} color="#ffcf73" sub="Uniquement volées détaillées" />
        <StatKpi title="Leader" value={sorted[0]?.name || "—"} color="#f2a4ff" />
      </div>
      <div className="mss-stats-kpis mss-stats-kpis--secondary">
        <StatKpi title="Volées 100+" value={visitsRecorded ? visits100 : '—'} color="#ffd076" />
        <StatKpi title="Volées 140+" value={visitsRecorded ? visits140 : '—'} color="#b89cff" />
        <StatKpi title="Volées 180" value={visitsRecorded ? visits180 : '—'} color="#65e6a2" />
        <StatKpi title="Réussite checkout" value={officialAttempts ? `${readable(officialCheckouts / officialAttempts * 100, 1)}%` : '—'} color="#ff9e7d" sub={officialAttempts ? `${officialCheckouts} réussites / ${officialAttempts} tentatives` : 'Tentatives non enregistrées'} />
      </div>
      <div className="mss-stats-comparison-grid">
        <div style={panel}><strong style={{ color: '#ffd076' }}>Performances · {METRICS.find(([key]) => key === metric)?.[1]}</strong><div style={{ marginTop: 14 }}><BarChart rows={sorted} metric={metric} /></div></div>
        <div style={panel}><strong style={{ color: '#4fb4ff' }}>Répartition des matchs joués</strong><Donut parts={stageStats} title="Répartition des matchs terminés par phase" /></div>
      </div>
    </>}

    {view === "players" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 10 }}>{sorted.map((row) => <button key={row.id} type="button" onClick={() => { setSelectedPlayer(row.id); setView("progress"); }} style={{ ...panel, color: "#fff", textAlign: "left", cursor: "pointer", display: "grid", gap: 10 }}><div style={{ display: "flex", alignItems: "center", gap: 10 }}>{row.avatar ? <img src={row.avatar} alt="" style={{ width: 42, height: 42, borderRadius: "50%", objectFit: "cover" }} /> : null}<b>{row.name}</b></div><div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span>{row.wins} vic. / {row.played} matchs</span><strong style={{ color: "#65e6a2" }}>{readable(row.winrate, 1)}%</strong></div><div style={{ display: "flex", gap: 12, color: "#9db0c5", fontSize: 11, flexWrap: "wrap" }}><span>AVG/3 : {row.avg3 ? readable(row.avg3, 2) : "—"}</span><span>Volée : {row.bestVisit || "—"}</span><span>{row.darts} fléchettes</span></div></button>)}{!rows.length && <div style={textMuted}>Aucune performance enregistrée.</div>}</div>}

    {view === "records" && <div className="mss-stats-records">{recordItems.map(([label, value, key, color]) => { const valid = Number.isFinite(value) && value > 0 && value !== Infinity; const winner = rows.find((row) => (row as any)[key] === value); return <div key={key} style={{ ...panel, minHeight: 116, background: winner?.avatar ? `linear-gradient(90deg,rgba(6,13,22,.95),rgba(6,13,22,.67)),url(${winner.avatar}) center/cover` : panel.background }}><span style={{ ...textMuted, fontWeight: 850 }}>{label}</span><strong style={{ fontSize: 27, color, display: "block", marginTop: 10 }}>{valid ? readable(value, key === "avg3" || key === "avgLeg" || key === "winrate" ? 2 : 0) : "—"}{valid && key === "winrate" ? "%" : ""}</strong><small style={textMuted}>{valid ? winner?.name || "" : "Aucune donnée de volées disponible"}</small></div>; })}</div>}

    {view === "charts" && <div style={{ display: "grid", gap: 12 }}>
      <div className="mss-stats-charts-grid">
        <section style={panel}><strong>Comparaison des joueurs</strong><div style={{ marginTop: 16 }}><BarChart rows={sorted} metric={metric} color="#4fb4ff" /></div></section>
        <section style={panel}><strong>Répartition des volées</strong><Donut parts={visitParts} title="Répartition des scores de volées" /><div style={textMuted}>Calculée uniquement à partir des volées saisies ou enregistrées.</div></section>
        <section style={panel}><strong>Taux de victoire</strong><div style={{ marginTop: 16 }}><BarChart rows={rows.slice().sort((a, b) => b.winrate - a.winrate)} metric="winrate" color="#65e6a2" /></div></section>
        <section style={panel}><strong>Phases disputées</strong><Donut parts={stageStats} title="Matchs terminés par phase" /></section>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 12 }}>
        <VerticalBars rows={rows.filter((row) => row.bestVisit > 0).sort((a, b) => b.bestVisit - a.bestVisit)} label="Meilleures volées" pick={(row) => row.bestVisit} color="#ffcf74" />
        <VerticalBars rows={rows.filter((row) => row.avg3 > 0).sort((a, b) => b.avg3 - a.avg3)} label="Moyennes sur trois fléchettes" pick={(row) => row.avg3} color="#b89cff" />
      </div>
      <RadarLite rows={rows.filter((row) => row.played > 0).sort((a, b) => b.winrate - a.winrate || b.avg3 - a.avg3)} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 12 }}>
        <section style={panel}><strong>Évolution des victoires cumulées</strong><div style={{ marginTop: 14 }}><LineChart values={focused?.scoreHistory || []} color="#4fb4ff" /></div><small style={textMuted}>Courbe cumulée du joueur actuellement ciblé.</small></section>
        <section style={panel}><strong>Évolution de la moyenne / 3</strong><div style={{ marginTop: 14 }}><LineChart values={focused?.avgHistory || []} color="#b89cff" /></div><small style={textMuted}>Courbe calculée à partir des stats détaillées.</small></section>
      </div>
    </div>}

    {view === "progress" && <div style={{ display: "grid", gap: 12 }}><div style={panel}><label style={{ ...textMuted, display: "grid", gap: 5, maxWidth: 260 }}>Joueur<select value={focused?.id || ""} onChange={(event) => setSelectedPlayer(event.target.value)} style={selectStyle}>{sorted.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <div className="mss-stats-kpis mss-stats-kpis--secondary" style={{ marginTop: 13 }}><StatKpi title="Matchs" value={focused?.played || 0} color="#4fb4ff" /><StatKpi title="Victoires" value={focused?.wins || 0} color="#65e6a2" /><StatKpi title="Fléchettes" value={focused?.darts || 0} color="#ffcf73" /><StatKpi title="AVG/3" value={focused?.avg3 ? readable(focused.avg3, 2) : '—'} color="#b89cff" /></div></div>
      <section style={panel}><strong>Évolution des victoires cumulées</strong><div style={{ marginTop: 14 }}><LineChart values={focused?.scoreHistory || []} /></div><small style={textMuted}>Chaque point correspond à une rencontre terminée.</small></section>
      <section style={panel}><strong>Évolution de la moyenne / 3</strong><div style={{ marginTop: 14 }}><LineChart values={focused?.avgHistory || []} color="#b89cff" /></div><small style={textMuted}>Uniquement les moyennes calculées à partir des fléchettes réellement relevées.</small></section>
    </div>}

    {view === "duels" && <div style={{ display: "grid", gap: 12 }}>
      <section style={{ ...panel, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div><strong style={{ color: "#ffcf73" }}>Confrontations détaillées</strong><div style={{ ...textMuted, marginTop: 4 }}>Affichage duel : valeurs des joueurs sur les côtés et intitulés des stats au centre.</div></div>
          <label style={{ ...textMuted, display: "grid", gap: 5, minWidth: 260 }}>Match<select value={selectedSheet?.id || ""} onChange={(event) => setSelectedSheetId(event.target.value)} style={selectStyle}>{matchSheets.map((sheet) => <option key={sheet.id} value={sheet.id}>{sheet.aName} vs {sheet.bName}</option>)}</select></label>
        </div>
        {selectedSheet ? <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", gap: 10, alignItems: "center" }}>
            <div style={{ ...panel, padding: 12, background: "linear-gradient(135deg,rgba(30,83,123,.32),rgba(7,14,24,.96))" }}><div style={{ display: "flex", alignItems: "center", gap: 10 }}>{selectedSheet.aAvatar ? <img src={selectedSheet.aAvatar} alt="" style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover" }} /> : null}<div><b style={{ fontSize: 16 }}>{selectedSheet.aName}</b><div style={{ ...textMuted, marginTop: 4 }}>{selectedSheet.winnerId === selectedSheet.aId ? "Vainqueur" : "Joueur A"}</div></div></div></div>
            <div style={{ textAlign: "center" }}><div style={{ color: "#ffcf73", fontWeight: 1000, fontSize: 28 }}>{selectedSheet.scoreA} – {selectedSheet.scoreB}</div><div style={{ ...textMuted, marginTop: 2 }}>Score final</div></div>
            <div style={{ ...panel, padding: 12, background: "linear-gradient(135deg,rgba(128,56,35,.28),rgba(7,14,24,.96))" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10 }}>{selectedSheet.bAvatar ? <img src={selectedSheet.bAvatar} alt="" style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover" }} /> : null}<div style={{ textAlign: "right" }}><b style={{ fontSize: 16 }}>{selectedSheet.bName}</b><div style={{ ...textMuted, marginTop: 4 }}>{selectedSheet.winnerId === selectedSheet.bId ? "Vainqueur" : "Joueur B"}</div></div></div></div>
          </div>
          <div style={{ display: "grid", gap: 8 }}>{selectedSheet.stats.map((stat) => <div key={stat.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 180px minmax(0,1fr)", gap: 10, alignItems: "center", borderRadius: 14, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.025)", padding: "10px 12px" }}><div style={{ textAlign: "left", fontWeight: 950, color: stat.accent || "#fff", fontSize: 16 }}>{stat.a}</div><div style={{ textAlign: "center", color: "#c4d2df", fontSize: 11, fontWeight: 900, letterSpacing: ".08em" }}>{stat.label.toUpperCase()}</div><div style={{ textAlign: "right", fontWeight: 950, color: stat.accent || "#fff", fontSize: 16 }}>{stat.b}</div></div>)}</div>
        </div> : <div style={textMuted}>Aucun match terminé pour cette vue.</div>}
      </section>
      <section style={{ ...panel, display: "grid", gap: 8 }}><strong>Liste des confrontations</strong>{matchSheets.length ? matchSheets.map((sheet) => <button key={sheet.id} type="button" onClick={() => setSelectedSheetId(sheet.id)} style={{ borderRadius: 14, border: `1px solid ${selectedSheet?.id === sheet.id ? "rgba(255,207,115,.42)" : "rgba(255,255,255,.10)"}`, background: selectedSheet?.id === sheet.id ? "rgba(255,207,115,.08)" : "rgba(255,255,255,.03)", padding: 10, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", gap: 10, alignItems: "center", color: "#fff", cursor: "pointer" }}><span style={{ color: sheet.winnerId === sheet.aId ? "#65e6a2" : "#d8e3ef" }}>{sheet.aName}</span><strong style={{ color: "#ffcf73" }}>{sheet.scoreA} – {sheet.scoreB}</strong><span style={{ textAlign: "right", color: sheet.winnerId === sheet.bId ? "#65e6a2" : "#d8e3ef" }}>{sheet.bName}</span></button>) : <div style={textMuted}>Aucun duel disponible.</div>}</section>
    </div>}

    {view === "matches" && <div style={{ display: "grid", gap: 6 }}>{matchSheets.map((sheet) => <div key={sheet.id} style={{ ...panel, padding: "9px 12px", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: 10, fontSize: 12 }}><span style={{ color: sheet.winnerId === sheet.aId ? "#65e6a2" : "#e89b83" }}>{sheet.aName}</span><strong style={{ color: "#ffcf73" }}>{sheet.scoreA} – {sheet.scoreB}</strong><span style={{ textAlign: "right", color: sheet.winnerId === sheet.bId ? "#65e6a2" : "#e89b83" }}>{sheet.bName}</span></div>)}{!matchSheets.length && <div style={textMuted}>Aucun match terminé.</div>}</div>}
  </div>;
}
