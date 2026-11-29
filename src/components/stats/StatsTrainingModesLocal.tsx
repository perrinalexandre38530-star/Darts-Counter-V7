import React from "react";
import TrainingIntegrityPanel from "./TrainingIntegrityPanel";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import {
  getTrainingDetailedSessions,
  getTrainingGroupSessions,
  getTrainingStats,
  type TrainingDetailedSession,
  type TrainingGroupSession,
  type TrainingStatsRow,
} from "../../training/stats/trainingStatsHub";
import { trainingConfigSummary } from "../../training/lib/trainingConfigSummary";

type ModeDef = { id: string; label: string; short: string };

const MODES: ModeDef[] = [
  {id:"training_lab",label:"Centre d’entraînement",short:"Centre"},
  {id:"training_finish_do",label:"Finish DO",short:"DO"},
  {id:"training_finish_challenge",label:"Challenge Finish DO",short:"Défi DO"},
  {id:"training_clock",label:"Tour de l’horloge",short:"Horloge"},
  { id: "training_x01", label: "Training X01", short: "X01" },
  { id: "training_doubleio", label: "Double In / Double Out", short: "DI / DO" },
  { id: "training_challenges", label: "Challenges", short: "Défis" },
  { id: "training_ghost", label: "Ghost Mode", short: "Ghost" },
  { id: "training_precision_gauntlet", label: "Precision Gauntlet", short: "Precision" },
  { id: "training_repeat_master", label: "Repeat Master", short: "Repeat" },
  { id: "training_super_bull", label: "Super Bull", short: "Bull" },
  { id: "training_time_attack", label: "Time Attack", short: "Chrono" },
];

const EMPTY_ROW: TrainingStatsRow = {
  sessions: 0,
  darts: 0,
  points: 0,
  hits: 0,
  misses: 0,
  successes: 0,
  durationMs: 0,
  bestPoints: 0,
  bestPerformance: 0,
  bestAccuracyPct: 0,
  lastSessionAt: 0,
};

function int(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function one(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(1) : "0.0";
}

function pct(n: number, d: number) {
  return d > 0 ? `${Math.round((n / d) * 100)}%` : "—";
}

function formatDate(ts: number) {
  if (!Number.isFinite(ts) || ts <= 0) return "Aucune session";
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "Session enregistrée";
  }
}

function lastPerformance(session?: TrainingDetailedSession | null) {
  if (!session) return "—";
  const metrics: any = session.metrics || {};
  if (typeof metrics.avg3 === "number") return `${one(metrics.avg3)} moy./3`;
  if (typeof metrics.bestStreak === "number") return `série ${int(metrics.bestStreak)}`;
  if (typeof metrics.objectiveRatePct === "number") return `${int(metrics.objectiveRatePct)}% objectifs`;
  if (typeof metrics.completionPct === "number") return `${int(metrics.completionPct)}% parcours`;
  return `${int(session.points)} pts`;
}

export default function StatsTrainingModesLocal() {
  const { theme } = useTheme();
  const { t } = useLang();
  const accent = "#27dcff";

  const read = React.useCallback(() => {
    const stats = getTrainingStats();
    return {
      global: (stats?.global || EMPTY_ROW) as TrainingStatsRow,
      byMode: (stats?.byMode || {}) as Record<string, TrainingStatsRow>,
      recent: getTrainingDetailedSessions({ limit: 160 }),
      groups: getTrainingGroupSessions({ limit: 80 }),
    };
  }, []);

  const [data, setData] = React.useState(read);

  React.useEffect(() => {
    const refresh = () => setData(read());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("dc-training-stats-updated", refresh as EventListener);
    window.addEventListener("dc-training-history-updated", refresh as EventListener);
    window.addEventListener("dc-training-group-history-updated", refresh as EventListener);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("dc-training-stats-updated", refresh as EventListener);
      window.removeEventListener("dc-training-history-updated", refresh as EventListener);
      window.removeEventListener("dc-training-group-history-updated", refresh as EventListener);
    };
  }, [read]);

  const lastByMode = React.useMemo(() => {
    const map = new Map<string, TrainingDetailedSession>();
    for (const session of data.recent || []) {
      if (!session?.modeId || map.has(session.modeId)) continue;
      map.set(session.modeId, session);
    }
    return map;
  }, [data.recent]);

  const variants = React.useMemo(() => {
    const map = new Map<string, any>();
    for (const session of data.recent || []) {
      const summary = trainingConfigSummary(session.modeId, session.config);
      const key = `${session.modeId}::${summary}`;
      const current = map.get(key) || {
        key,
        modeId: session.modeId,
        summary,
        sessions: 0,
        darts: 0,
        hits: 0,
        points: 0,
        successes: 0,
        lastAt: 0,
      };
      current.sessions += 1;
      current.darts += Number(session.darts || 0);
      current.hits += Number(session.hits || 0);
      current.points += Number(session.points || 0);
      current.successes += session.success ? 1 : 0;
      current.lastAt = Math.max(current.lastAt, Number(session.endedAt || 0));
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a: any, b: any) => b.lastAt - a.lastAt);
  }, [data.recent]);

  const challengeEvolution = React.useMemo(() => {
    return (data.recent || [])
      .filter((session) => session.modeId === "training_challenges" && String((session.config as any)?.sourceMode || "").toLowerCase() === "challenge")
      .slice()
      .sort((a, b) => Number(a.endedAt || 0) - Number(b.endedAt || 0))
      .slice(-20);
  }, [data.recent]);

  const challengePositionStats = React.useMemo(() => {
    return [1, 2, 3].map((position) => {
      const attempts = challengeEvolution.reduce((sum, session) => sum + Number((session.metrics as any)?.[`dart${position}Attempts`] || 0), 0);
      const successful = challengeEvolution.reduce((sum, session) => sum + Number((session.metrics as any)?.[`dart${position}Successful`] || 0), 0);
      const rings = ["S", "D", "T", "B25", "B50", "MISS"].map((ring) => ({
        ring,
        count: challengeEvolution.reduce((sum, session) => sum + Number((session.metrics as any)?.[`dart${position}${ring}`] || 0), 0),
      }));
      return {
        position,
        attempts,
        successful,
        accuracy: attempts > 0 ? (successful / attempts) * 100 : 0,
        rings,
      };
    });
  }, [challengeEvolution]);

  const challengeBestPosition = React.useMemo(
    () => challengePositionStats.slice().sort((a, b) => b.accuracy - a.accuracy)[0] || null,
    [challengePositionStats],
  );

  const superBullEvolution = React.useMemo(() => {
    return (data.recent || [])
      .filter((session) => session.modeId === "training_super_bull")
      .slice()
      .sort((a, b) => Number(a.endedAt || 0) - Number(b.endedAt || 0))
      .slice(-30);
  }, [data.recent]);

  const superBullTotals = React.useMemo(() => {
    const totals = {
      sessions: superBullEvolution.length,
      darts: 0,
      points: 0,
      hits: 0,
      bulls: 0,
      dbulls: 0,
      misses: 0,
      successes: 0,
      perfectVisits: 0,
      bestStreak: 0,
      bestVisit: 0,
      dartsToTarget: [] as number[],
      positions: [1, 2, 3].map((slot) => ({ slot, darts: 0, b25: 0, b50: 0, misses: 0, points: 0 })),
    };

    for (const session of superBullEvolution) {
      const metrics: any = session.metrics || {};
      totals.darts += Math.max(0, Number(session.darts || 0));
      totals.points += Math.max(0, Number(session.points || 0));
      totals.hits += Math.max(0, Number(session.hits || 0));
      totals.bulls += Math.max(0, Number(metrics.bulls || 0));
      totals.dbulls += Math.max(0, Number(metrics.dbulls || 0));
      totals.misses += Math.max(0, Number(metrics.misses ?? session.misses ?? 0));
      totals.successes += session.success ? 1 : 0;
      totals.perfectVisits += Math.max(0, Number(metrics.perfectVisits || 0));
      totals.bestStreak = Math.max(totals.bestStreak, Math.max(0, Number(metrics.bestStreak || 0)));
      totals.bestVisit = Math.max(totals.bestVisit, Math.max(0, Number(metrics.bestVisit || 0)));
      if (Number.isFinite(Number(metrics.dartsToTarget)) && Number(metrics.dartsToTarget) > 0) {
        totals.dartsToTarget.push(Number(metrics.dartsToTarget));
      }

      const positions = Array.isArray(metrics.positionStats) ? metrics.positionStats : [];
      for (const row of positions) {
        const slot = Math.max(1, Math.min(3, Number(row?.slot || 0))) - 1;
        if (slot < 0 || slot > 2) continue;
        const target = totals.positions[slot];
        target.darts += Math.max(0, Number(row?.darts || 0));
        target.b25 += Math.max(0, Number(row?.b25 || 0));
        target.b50 += Math.max(0, Number(row?.b50 || 0));
        target.misses += Math.max(0, Number(row?.misses || 0));
        target.points += Math.max(0, Number(row?.points || 0));
      }
    }
    return totals;
  }, [superBullEvolution]);

  const superBullPositionStats = React.useMemo(() => superBullTotals.positions.map((row) => {
    const hits = row.b25 + row.b50;
    return {
      ...row,
      hits,
      precision: row.darts > 0 ? (hits / row.darts) * 100 : 0,
      dbullRate: row.darts > 0 ? (row.b50 / row.darts) * 100 : 0,
      pointsPerDart: row.darts > 0 ? row.points / row.darts : 0,
    };
  }), [superBullTotals]);

  const superBullBestPosition = React.useMemo(
    () => superBullPositionStats.slice().sort((a, b) => b.precision - a.precision)[0] || null,
    [superBullPositionStats],
  );

  const global = data.global || EMPTY_ROW;
  const globalAccuracy = pct(int(global.hits), int(global.darts));
  const successRate = pct(int(global.successes), int(global.sessions));
  const avg3 = global.darts > 0 ? (Number(global.points || 0) / Number(global.darts || 1)) * 3 : 0;

  const shell: React.CSSProperties = {
    borderRadius: 20,
    border: "1px solid rgba(39,220,255,.28)",
    background: "linear-gradient(145deg,rgba(5,24,37,.88),rgba(2,11,20,.92))",
    boxShadow: "0 14px 34px rgba(0,0,0,.28)",
  };

  return (
    <div style={{ marginTop: 14 }}>
      <TrainingIntegrityPanel />
      <div
        style={{
          fontWeight: 950,
          letterSpacing: 0.9,
          textTransform: "uppercase",
          color: accent,
          marginBottom: 9,
        }}
      >
        {t("stats.training.custom.title", "Training — modes dédiés")}
      </div>

      <section style={{ ...shell, padding: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <div style={{ fontWeight: 950, fontSize: 13 }}>VUE GLOBALE TRAINING</div>
          <div style={{ fontSize: 11, opacity: 0.64 }}>{int(global.sessions)} session{int(global.sessions) > 1 ? "s" : ""}</div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4,minmax(0,1fr))",
            gap: 7,
            marginTop: 10,
          }}
        >
          {[
            ["FLÉCHETTES", int(global.darts)],
            ["MOY./3", one(avg3)],
            ["PRÉCISION", globalAccuracy],
            ["RÉUSSITE", successRate],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              style={{
                minWidth: 0,
                borderRadius: 13,
                border: `1px solid ${theme.borderSoft}`,
                background: "rgba(0,0,0,.26)",
                padding: "8px 4px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 8.5, fontWeight: 950, letterSpacing: 0.5, opacity: 0.55 }}>{label}</div>
              <div style={{ marginTop: 2, fontSize: 16, fontWeight: 950, color: accent }}>{value}</div>
            </div>
          ))}
        </div>
      </section>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))",
          gap: 9,
          marginTop: 9,
        }}
      >
        {MODES.map((mode) => {
          const row = data.byMode?.[mode.id] || EMPTY_ROW;
          const darts = int(row.darts);
          const hits = int(row.hits);
          const sessions = int(row.sessions);
          const successes = int(row.successes);
          const modeAvg3 = darts > 0 ? (Number(row.points || 0) / darts) * 3 : 0;
          const last = lastByMode.get(mode.id) || null;

          return (
            <section key={mode.id} style={{ ...shell, padding: 11 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 950, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {mode.label}
                  </div>
                  <div style={{ marginTop: 2, fontSize: 9.5, opacity: 0.52 }}>{formatDate(Number(row.lastSessionAt || last?.endedAt || 0))}</div>
                </div>
                <div
                  style={{
                    flex: "0 0 auto",
                    borderRadius: 999,
                    border: "1px solid rgba(39,220,255,.28)",
                    background: "rgba(39,220,255,.08)",
                    padding: "3px 7px",
                    fontSize: 9,
                    fontWeight: 950,
                    color: accent,
                  }}
                >
                  {sessions}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6, marginTop: 9 }}>
                {[
                  ["Précision", pct(hits, darts)],
                  ["Réussite", pct(successes, sessions)],
                  ["Moy./3", one(modeAvg3)],
                  ["Best perf.", int(row.bestPerformance ?? row.bestPoints)],
                ].map(([label, value]) => (
                  <div key={String(label)} style={{ borderRadius: 11, background: "rgba(0,0,0,.24)", padding: "6px 7px" }}>
                    <div style={{ fontSize: 8.5, opacity: 0.5, fontWeight: 900 }}>{label}</div>
                    <div style={{ marginTop: 1, fontSize: 13, fontWeight: 950, color: accent }}>{value}</div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  marginTop: 7,
                  borderTop: "1px solid rgba(255,255,255,.07)",
                  paddingTop: 6,
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 9.5,
                  opacity: 0.62,
                }}
              >
                <span>{darts} fléchettes</span>
                <span>{lastPerformance(last)}</span>
              </div>
            </section>
          );
        })}
      </div>

      {challengeEvolution.length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 7 }}>
            <div style={{ fontSize: 11, fontWeight: 950, color: "#ff5a61", letterSpacing: 0.7 }}>CHALLENGE — ÉVOLUTION SOLO</div>
            <div style={{ fontSize: 9, opacity: .55 }}>{challengeEvolution.length} session{challengeEvolution.length > 1 ? "s" : ""}</div>
          </div>
          {(() => {
            const width = 620, height = 180, pad = 26;
            const values = challengeEvolution.map((session) => Number(session.points || 0));
            const max = Math.max(1, ...values);
            const points = challengeEvolution.map((session, index) => {
              const x = challengeEvolution.length <= 1 ? width / 2 : pad + (index / (challengeEvolution.length - 1)) * (width - pad * 2);
              const y = height - pad - (Number(session.points || 0) / max) * (height - pad * 2);
              return { x, y, session };
            });
            const line = points.map((point) => `${point.x},${point.y}`).join(" ");
            return <>
              <svg viewBox={`0 0 ${width} ${height}`} style={{ display: "block", width: "100%", minHeight: 150 }} role="img" aria-label="Évolution des scores Challenge en training">
                {[0,.25,.5,.75,1].map((ratio) => { const y = pad + ratio * (height - pad * 2); const value = Math.round(max * (1-ratio)); return <g key={ratio}><line x1={pad} y1={y} x2={width-pad} y2={y} stroke="rgba(255,255,255,.08)"/><text x="3" y={y+4} fontSize="9" fill="rgba(255,255,255,.42)">{value}</text></g>; })}
                <polyline points={line} fill="none" stroke="#ff5a61" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                {points.map((point,index)=><g key={point.session.id}><circle cx={point.x} cy={point.y} r="4.5" fill="#ff5a61" stroke="#fff" strokeWidth="1.2"/><title>{`Session ${index+1} · ${point.session.points} pts · ${trainingConfigSummary(point.session.modeId, point.session.config)}`}</title></g>)}
              </svg>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(110px,1fr))", gap: 6, marginTop: 4 }}>
                <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>BEST SCORE</div><b style={{ color: "#ff5a61" }}>{Math.max(...values)}</b></div>
                <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>SCORE MOYEN</div><b style={{ color: "#ff5a61" }}>{one(values.reduce((a,b)=>a+b,0)/Math.max(1,values.length))}</b></div>
                <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>DERNIÈRE CIBLE</div><b style={{ color: "#ff5a61" }}>{String((challengeEvolution[challengeEvolution.length-1]?.config as any)?.challengeTarget || "—").toUpperCase()}</b></div>
              </div>
              <div style={{ marginTop: 10, fontSize: 9, fontWeight: 950, letterSpacing: .65, color: "#ff7a80" }}>
                PRÉCISION PAR FLÉCHETTE {challengeBestPosition && challengeBestPosition.attempts ? `• meilleure : #${challengeBestPosition.position} (${one(challengeBestPosition.accuracy)}%)` : ""}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 6 }}>
                {challengePositionStats.map((pos) => (
                  <div key={pos.position} style={{ borderRadius: 11, border: "1px solid rgba(255,90,97,.23)", background: "rgba(0,0,0,.23)", padding: 7, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 6 }}>
                      <b style={{ fontSize: 9 }}>FLÉCHETTE {pos.position}</b>
                      <strong style={{ color: "#ff5a61", fontSize: 14 }}>{pos.attempts ? `${one(pos.accuracy)}%` : "—"}</strong>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", marginTop: 6, overflow: "hidden" }}>
                      <i style={{ display: "block", width: `${Math.min(100, pos.accuracy)}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg,#ff5a61,#ffb23f)" }} />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 3, marginTop: 6 }}>
                      {pos.rings.map((ring) => (
                        <span key={ring.ring} style={{ minWidth: 0, borderRadius: 7, background: "rgba(255,255,255,.035)", padding: "4px 5px", display: "flex", justifyContent: "space-between", gap: 4, fontSize: 7.5 }}>
                          <b>{ring.ring === "B25" ? "25" : ring.ring === "B50" ? "50" : ring.ring}</b>
                          <em style={{ fontStyle: "normal", opacity: .7 }}>{pos.attempts ? `${one((ring.count / pos.attempts) * 100)}%` : "0.0%"}</em>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>;
          })()}
        </section>
      ) : null}

      {superBullEvolution.length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 7 }}>
            <div style={{ fontSize: 11, fontWeight: 950, color: "#27dcff", letterSpacing: 0.7 }}>SUPER BULL — TRAINING DÉTAILLÉ</div>
            <div style={{ fontSize: 9, opacity: .55 }}>{superBullTotals.sessions} session{superBullTotals.sessions > 1 ? "s" : ""}</div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(105px,1fr))", gap: 6 }}>
            {[
              ["PRÉCISION", superBullTotals.darts ? `${one((superBullTotals.hits / superBullTotals.darts) * 100)}%` : "—"],
              ["BULL25", int(superBullTotals.bulls)],
              ["BULL50", int(superBullTotals.dbulls)],
              ["MISS", int(superBullTotals.misses)],
              ["BEST SÉRIE", int(superBullTotals.bestStreak)],
              ["BEST VOLÉE", `${int(superBullTotals.bestVisit)} pts`],
              ["VOLÉES 100%", int(superBullTotals.perfectVisits)],
              ["RÉUSSITE", pct(superBullTotals.successes, superBullTotals.sessions)],
            ].map(([label, value]) => (
              <div key={String(label)} style={{ borderRadius: 11, border: "1px solid rgba(39,220,255,.16)", background: "rgba(0,0,0,.23)", padding: 7 }}>
                <div style={{ fontSize: 8, opacity: .5, fontWeight: 900 }}>{label}</div>
                <b style={{ display: "block", marginTop: 2, color: "#27dcff", fontSize: 13 }}>{value}</b>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 10, fontSize: 9, fontWeight: 950, letterSpacing: .65, color: "#7feaff" }}>
            PRÉCISION PAR FLÉCHETTE {superBullBestPosition && superBullBestPosition.darts ? `• meilleure : D${superBullBestPosition.slot} (${one(superBullBestPosition.precision)}%)` : ""}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 6 }}>
            {superBullPositionStats.map((pos) => (
              <div key={pos.slot} style={{ borderRadius: 11, border: "1px solid rgba(39,220,255,.22)", background: "rgba(0,0,0,.23)", padding: 7, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "baseline" }}>
                  <b style={{ fontSize: 9 }}>D{pos.slot}</b>
                  <strong style={{ color: "#27dcff", fontSize: 14 }}>{pos.darts ? `${one(pos.precision)}%` : "—"}</strong>
                </div>
                <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", marginTop: 6, overflow: "hidden" }}>
                  <i style={{ display: "block", width: `${Math.min(100, pos.precision)}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg,#27dcff,#32ffb2)" }} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 3, marginTop: 6 }}>
                  {[
                    ["B25", pos.b25],
                    ["B50", pos.b50],
                    ["MISS", pos.misses],
                    ["PTS/D", one(pos.pointsPerDart)],
                  ].map(([label, value]) => (
                    <span key={String(label)} style={{ minWidth: 0, borderRadius: 7, background: "rgba(255,255,255,.035)", padding: "4px 5px", display: "flex", justifyContent: "space-between", gap: 4, fontSize: 7.5 }}>
                      <b>{label}</b><em style={{ fontStyle: "normal", opacity: .72 }}>{value}</em>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {(() => {
            const rows = superBullEvolution.slice(-20);
            const width = 620, height = 170, pad = 26;
            const values = rows.map((session) => Math.max(0, Math.min(100, Number(session.accuracyPct || 0))));
            const points = rows.map((session, index) => {
              const x = rows.length <= 1 ? width / 2 : pad + (index / (rows.length - 1)) * (width - pad * 2);
              const y = height - pad - (values[index] / 100) * (height - pad * 2);
              return { x, y, session, value: values[index] };
            });
            return (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                  <div style={{ fontSize: 9, fontWeight: 950, color: "#7feaff", letterSpacing: .6 }}>ÉVOLUTION PRÉCISION CENTRE</div>
                  <div style={{ fontSize: 8.5, opacity: .5 }}>20 dernières max.</div>
                </div>
                <svg viewBox={`0 0 ${width} ${height}`} style={{ display: "block", width: "100%", minHeight: 135, marginTop: 3 }} role="img" aria-label="Évolution de la précision Super Bull en Training">
                  {[0,25,50,75,100].map((value) => { const y = height - pad - (value / 100) * (height - pad * 2); return <g key={value}><line x1={pad} y1={y} x2={width-pad} y2={y} stroke="rgba(255,255,255,.08)"/><text x="2" y={y+4} fontSize="9" fill="rgba(255,255,255,.42)">{value}%</text></g>; })}
                  <polyline points={points.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke="#27dcff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                  {points.map((point, index) => <g key={point.session.id}><circle cx={point.x} cy={point.y} r="4.5" fill="#27dcff" stroke="#fff" strokeWidth="1.2"/><title>{`Session ${index + 1} · ${one(point.value)}% · ${point.session.points} pts`}</title></g>)}
                </svg>
              </div>
            );
          })()}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 6, marginTop: 2 }}>
            <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>POINTS / FLÉCHETTE</div><b style={{ color: "#27dcff" }}>{superBullTotals.darts ? one(superBullTotals.points / superBullTotals.darts) : "—"}</b></div>
            <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>TAUX BULL50</div><b style={{ color: "#27dcff" }}>{superBullTotals.darts ? `${one((superBullTotals.dbulls / superBullTotals.darts) * 100)}%` : "—"}</b></div>
            <div style={{ borderRadius: 10, background: "rgba(0,0,0,.23)", padding: 7 }}><div style={{ fontSize: 8, opacity: .5 }}>DARTS MOY. POUR OBJECTIF</div><b style={{ color: "#27dcff" }}>{superBullTotals.dartsToTarget.length ? one(superBullTotals.dartsToTarget.reduce((a,b)=>a+b,0) / superBullTotals.dartsToTarget.length) : "—"}</b></div>
          </div>
        </section>
      ) : null}

      {variants.length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ fontSize: 11, fontWeight: 950, color: accent, letterSpacing: 0.7, marginBottom: 7 }}>
            STATS PAR CONFIGURATION
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: 7 }}>
            {variants.slice(0, 16).map((variant: any) => {
              const mode = MODES.find((item) => item.id === variant.modeId);
              const accuracy = variant.darts > 0 ? `${Math.round((variant.hits / variant.darts) * 100)}%` : "—";
              const avg3Variant = variant.darts > 0 ? (variant.points / variant.darts) * 3 : 0;
              return (
                <div key={variant.key} style={{ borderRadius: 12, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.20)", padding: 8 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 950 }}>{mode?.short || mode?.label || variant.modeId}</div>
                  <div style={{ marginTop: 2, fontSize: 9.2, color: "#9aa2bc", lineHeight: 1.3 }}>{variant.summary}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 4, marginTop: 6 }}>
                    <div><div style={{ fontSize: 7.8, opacity: .45 }}>SESSIONS</div><b style={{ color: accent, fontSize: 11 }}>{variant.sessions}</b></div>
                    <div><div style={{ fontSize: 7.8, opacity: .45 }}>PRÉCISION</div><b style={{ color: accent, fontSize: 11 }}>{accuracy}</b></div>
                    <div><div style={{ fontSize: 7.8, opacity: .45 }}>MOY./3</div><b style={{ color: accent, fontSize: 11 }}>{one(avg3Variant)}</b></div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {(data.groups || []).length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ fontSize: 11, fontWeight: 950, color: accent, letterSpacing: 0.7, marginBottom: 7 }}>
            HISTORIQUE DES SESSIONS TRAINING
          </div>
          <div style={{ display: "grid", gap: 7 }}>
            {(data.groups || []).slice(0, 10).map((group: TrainingGroupSession) => {
              const mode = MODES.find((item) => item.id === group.modeId);
              const winner = Array.isArray(group.participants) ? group.participants[0] : null;
              return (
                <div
                  key={group.id}
                  style={{
                    borderRadius: 13,
                    border: "1px solid rgba(255,255,255,.08)",
                    background: "rgba(0,0,0,.22)",
                    padding: "8px 9px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                    <div style={{ minWidth: 0, fontSize: 11, fontWeight: 950, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {mode?.label || group.modeId}
                    </div>
                    <div style={{ flex: "0 0 auto", fontSize: 9, color: accent, fontWeight: 950 }}>
                      {group.participantMode === "teams" ? "ÉQUIPES" : (group.participants?.length || 0) > 1 ? "MULTI" : "SOLO"}
                    </div>
                  </div>
                  <div style={{ marginTop: 3, fontSize: 9.5, color: "#9aa2bc", lineHeight: 1.35 }}>
                    {trainingConfigSummary(group.modeId, group.config)}
                  </div>
                  <div style={{ marginTop: 4, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8.8, opacity: .55 }}>
                    <span>{formatDate(group.endedAt)} • {group.participants?.length || 0} participant{(group.participants?.length || 0) > 1 ? "s" : ""}</span>
                    <span>{winner?.participantName ? `#1 ${winner.participantName}` : "Session enregistrée"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {(data.recent || []).length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ fontSize: 11, fontWeight: 950, color: accent, letterSpacing: 0.7, marginBottom: 7 }}>
            DERNIÈRES SESSIONS TRAINING
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            {(data.recent || []).slice(0, 8).map((session) => {
              const mode = MODES.find((item) => item.id === session.modeId);
              return (
                <div
                  key={session.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0,1fr) auto",
                    gap: 8,
                    alignItems: "center",
                    borderRadius: 11,
                    border: "1px solid rgba(255,255,255,.07)",
                    background: "rgba(0,0,0,.20)",
                    padding: "7px 8px",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {mode?.short || mode?.label || session.modeId}
                    </div>
                    <div style={{ marginTop: 1, fontSize: 8.5, opacity: 0.48 }}>
                      {formatDate(session.endedAt)} • {trainingConfigSummary(session.modeId, session.config)} • {session.darts} fléchettes • précision {Math.round(session.accuracyPct || 0)}%
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 10.5, fontWeight: 950, color: session.success ? accent : "#ff6d98" }}>
                      {session.success ? "RÉUSSI" : "TERMINÉ"}
                    </div>
                    <div style={{ marginTop: 1, fontSize: 8.5, opacity: 0.52 }}>{lastPerformance(session)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div style={{ marginTop: 9, fontSize: 10.5, lineHeight: 1.4, opacity: 0.55 }}>
        {t(
          "stats.training.custom.note",
          "Ces données sont réservées au Training : elles ne sont pas mélangées aux statistiques de matchs classiques."
        )}
      </div>
    </div>
  );
}
