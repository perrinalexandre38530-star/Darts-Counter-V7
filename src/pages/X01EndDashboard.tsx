import * as React from "react";
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from "recharts";

export type EndSection =
  | "resume"
  | "score"
  | "volumes"
  | "power"
  | "impacts"
  | "doubles"
  | "checkout"
  | "evolution"
  | "radar"
  | "report"
  | "visits"
  | "rounds";

const items: { key: EndSection; label: string; short: string; icon: string }[] = [
  { key: "resume", label: "Résumé", short: "Résumé", icon: "M4 6h16 M4 12h16 M4 18h10 M17 16l3 3 4-5" },
  { key: "score", label: "Score", short: "Score", icon: "M4 20V12h4v8M10 20V5h4v15M16 20V9h4v11" },
  { key: "volumes", label: "Volumes", short: "Volumes", icon: "M3 12l9-5 9 5-9 5-9-5z M3 16l9 5 9-5 M3 8l9-5 9 5" },
  { key: "power", label: "Power scoring", short: "Power", icon: "M13 2L4 14h7l-1 8 10-12h-8l1-8z" },
  { key: "impacts", label: "Darts / impacts / précision", short: "Impacts", icon: "M4 20L19 5 M15 5h4v4 M5 13l6 6 M3 17l4 4 M10 8l6 6" },
  { key: "doubles", label: "Doubles de finition — PRO", short: "Doubles", icon: "M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14z M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z M12 2v3 M12 19v3" },
  { key: "checkout", label: "Checkout", short: "Checkout", icon: "M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 12l9-9 M17 3h4v4" },
  { key: "evolution", label: "Évolution AVG3D", short: "Courbes", icon: "M3 3v18h18 M5 15l5-6 4 4 6-7 M17 6h3v3" },
  { key: "radar", label: "Radar / segments", short: "Radar", icon: "M12 2l10 7-4 12H6L2 9z M12 7l5 4-2 6H9l-2-6z M12 2v10l10-3 M12 12l6 9 M12 12L6 21 M12 12L2 9" },
  { key: "report", label: "Rapport PRO", short: "Rapport", icon: "M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8" },
  { key: "visits", label: "Historique des volées", short: "Volées", icon: "M4 5h2 M9 5h11 M4 12h2 M9 12h11 M4 19h2 M9 19h11" },
  { key: "rounds", label: "Scores par round", short: "Rounds", icon: "M5 6h14 M5 12h14 M5 18h14 M8 4v16" },
];

export function EndSectionNav({
  active,
  available,
  onChange,
}: {
  active: EndSection;
  available: EndSection[];
  onChange: (key: EndSection) => void;
}) {
  return (
    <nav className="x01-end-sections" aria-label="Rubriques statistiques">
      {items.filter((item) => available.includes(item.key)).map((item) => (
        <button
          type="button"
          key={item.key}
          aria-pressed={active === item.key}
          aria-label={item.label}
          title={item.label}
          onClick={() => onChange(item.key)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={item.icon} /></svg>
          {active === item.key && <span>{item.short}</span>}
        </button>
      ))}
    </nav>
  );
}

const colors = ["#ffc452", "#38deef", "#f078c9", "#8de6a0", "#a69bff", "#ff9369", "#65a8ff", "#c2da6d"];
export type AvgSeries = { id: string; name: string; color?:string; values: readonly (number | undefined | null)[] };

export function chartRows(series: AvgSeries[], count: number) {
  return Array.from({ length: count }, (_, i) =>
    Object.assign(
      { leg: `Leg ${i + 1}` },
      Object.fromEntries(
        series.map((s, j) => {
          const v = s.values[i];
          return [`p${j}`, typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null];
        })
      )
    )
  );
}

export function AvgLegChart({ series, count }: { series: AvgSeries[]; count: number }) {
  const data = chartRows(series, count);
  if (!data.some((row) => Object.entries(row).some(([k, v]) => k !== "leg" && typeof v === "number"))) {
    return <div className="x01-end-empty">Moyennes par leg indisponibles pour cette partie.</div>;
  }
  return (
    <div className="x01-end-avg-chart" aria-label="Évolution des moyennes à trois fléchettes par leg">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="#ffffff19" strokeDasharray="3 4" />
          <XAxis dataKey="leg" stroke="#9caabb" tick={{ fontSize: 11 }} minTickGap={18} />
          <YAxis stroke="#9caabb" tick={{ fontSize: 11 }} width={36} domain={[0, "auto"]} />
          <Tooltip
            contentStyle={{ background: "#101722", border: "1px solid #536274", borderRadius: 8, color: "#fff" }}
            labelStyle={{ color: "#fff" }}
            formatter={(value: any) => (typeof value === "number" ? value.toFixed(2) : "—")}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {series.map((s, i) => (
            <Line
              key={s.id}
              dataKey={`p${i}`}
              name={s.name}
              type="monotone"
              stroke={s.color||colors[i % colors.length]}
              strokeWidth={2.5}
              dot={{ r: count > 45 ? 1 : 3, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export type DoubleTarget = { target: number; attempts: number; successes: number; unknown: number; rate: number | null };
export type DoubleStats = { aimed?:import("../lib/x01FloatingStats").X01AllDoubleStats; attempts: number; successes: number; unknown: number; scoreOnly: number; rate: number | null; targets: DoubleTarget[] };
export function doubleSlices(stats: DoubleStats) {
  return [
    { label: "Réussis", value: stats.successes, color: "#31dba0" },
    { label: "Manqués confirmés", value: Math.max(0, stats.attempts - stats.successes), color: "#ff647c" },
    { label: "Non qualifiés", value: stats.unknown, color: "#e8b44e" },
  ];
}

export function DoubleDonuts({ players }: { players: { id: string; name: string; color?:string; stats?: DoubleStats }[] }) {
  return (
    <div className="x01-end-donut-grid">
      {players.map(({ id, name, color, stats }) => {
        const slices = stats ? doubleSlices(stats) : [];
        const total = slices.reduce((n, s) => n + s.value, 0);
        let offset = 0;
        const segments = slices
          .filter((s) => s.value > 0)
          .map((s) => {
            const start = offset;
            offset += (s.value / total) * 100;
            return `${s.color} ${start}% ${offset}%`;
          });
        const gradient = total ? `conic-gradient(${segments.join(",")})` : "#28313d";
        return (
          <article className="x01-end-donut-card" key={id}>
            <b style={{color}}>{name}</b>
            {stats ? (
              <>
                <div className="x01-end-donut-body">
                  <div className="x01-end-donut" style={{ background: gradient }} role="img" aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(", ")}>
                    <div>
                      <small>Réussite</small>
                      <strong>{typeof stats.rate === "number" && Number.isFinite(stats.rate) ? `${stats.rate.toFixed(1)} %` : "—"}</strong>
                    </div>
                  </div>
                  <div className="x01-end-donut-legend">
                    {slices.map((s) => (
                      <div key={s.label}><i style={{ background: s.color }} /><span>{s.label}</span><b>{s.value}</b></div>
                    ))}
                    <small>Tentatives confirmées : {stats.attempts}</small>
                    {stats.scoreOnly > 0 && <small>Volées score total : {stats.scoreOnly}</small>}
                  </div>
                </div>
                {stats.aimed && (stats.aimed.preparation.attempts>0 || !stats.targets.length && stats.aimed.attempts>0) && <div className="x01-end-targets"><small style={{color}}>Tous les doubles visés · préparation incluse</small><table style={{color}}><thead><tr><th>Double</th><th>Tent.</th><th>OK</th><th>%</th></tr></thead><tbody>{stats.aimed.targets.filter(t=>t.attempts).map(t=><tr key={t.target}><th>{t.target===25?"BULL50":`D${t.target}`}</th><td>{t.attempts}</td><td>{t.successes}</td><td>{t.rate==null?"—":`${t.rate.toFixed(1)} %`}</td></tr>)}</tbody></table><small>Non qualifiées : {stats.aimed.unknown}</small></div>}
                {stats.targets.length > 0 && (
                  <div className="x01-end-targets">
                    <table style={{color}}>
                      <thead><tr><th>Double</th><th>Tent.</th><th>OK</th><th>?</th><th>%</th></tr></thead>
                      <tbody>
                        {stats.targets.map((t) => (
                          <tr key={t.target}>
                            <th>{t.target === 25 ? "BULL50" : `D${t.target}`}</th>
                            <td>{t.attempts}</td>
                            <td>{t.successes}</td>
                            <td>{t.unknown}</td>
                            <td>{typeof t.rate === "number" && Number.isFinite(t.rate) ? `${t.rate.toFixed(1)} %` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <span className="x01-end-empty">Données indisponibles</span>
            )}
          </article>
        );
      })}
    </div>
  );
}
