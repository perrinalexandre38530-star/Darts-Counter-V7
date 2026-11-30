import React from "react";
import TrainingIntegrityPanel from "./TrainingIntegrityPanel";
import {
  getTrainingDetailedSessions,
  getTrainingGroupSessions,
  getTrainingParticipantStore,
  type TrainingStatsRow,
} from "../../training/stats/trainingStatsHub";
import { BottomNavIcon } from "../BottomNav";
import TrainingHistoryCompare from "../../training/ui/TrainingHistoryCompare";
import { trainingComparisonGroups, comparisonPrecision } from "../../training/stats/trainingHistoryCompare";
import "./statsTrainingModesP22.css";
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
  { id: "training_evolution", label: "Evolution", short: "Evolution" },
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

export default function StatsTrainingModesLocal({profileId}: {profileId?:string|null}) {
  const accent = "#8cffcb";
  const [modeId,setModeId]=React.useState("");
  const [view,setView]=React.useState<"summary"|"compare"|"sessions"|"groups"|"integrity"|"specific">("summary");
  const [configKey,setConfigKey]=React.useState("");
  const [page,setPage]=React.useState(0);

  const read = React.useCallback(() => {
    const pid=String(profileId||"");
    const participant=pid?getTrainingParticipantStore()[pid]:undefined;
    return {
      global: participant?.kind==='player' ? participant.global : EMPTY_ROW,
      byMode: participant?.kind==='player' ? participant.byMode : {},
      recent: pid?getTrainingDetailedSessions({participantId:pid}).filter(r=>r.participantType==='player' && r.participantId===pid):[],
      groups: pid?getTrainingGroupSessions().filter(g=>g.participants?.some(r=>r.participantId===pid)):[],
    };
  }, [profileId]);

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

  React.useEffect(()=>{setModeId("");setConfigKey("");setPage(0);setView("summary");},[profileId]);
  const modeRows=React.useMemo(()=>data.recent.filter(r=>r.modeId===modeId),[data.recent,modeId]);
  const variants=React.useMemo(()=>trainingComparisonGroups(modeRows),[modeRows]);
  const currentVariant=variants.find(g=>g.key===configKey)||variants[0];
  const comparableRows=React.useMemo(()=>currentVariant?.rows||[],[currentVariant]);
  const modeOptions=React.useMemo(()=>[...MODES,...Array.from(new Set([...Object.keys(data.byMode),...data.recent.map(r=>r.modeId)])).filter(id=>!MODES.some(m=>m.id===id)).map(id=>({id,label:id,short:id}))],[data]);
  const selectedMode=modeOptions.find(m=>m.id===modeId);
  const selectedGroups=data.groups.filter(g=>g.modeId===modeId);
  const measured=React.useMemo(()=>comparableRows.filter(r=>comparisonPrecision(r)!==null),[comparableRows]);
  const measuredDarts=measured.reduce((n,r)=>n+r.darts,0);
  const modeAggregate=data.byMode[modeId]||EMPTY_ROW;
  const sessionPageCount=Math.max(1,Math.ceil(modeRows.length/5));
  const groupPageCount=Math.max(1,Math.ceil(selectedGroups.length/5));
  const modePageCount=Math.max(1,Math.ceil(modeOptions.length/6));
  const selectMode=(id:string)=>{setModeId(id);setConfigKey("");setPage(0);setView("summary");};
  const changeView=(next:typeof view)=>{setPage(0);setView(next);};

  const challengeEvolution = React.useMemo(() => {
    return comparableRows
      .filter((session) => session.modeId === "training_challenges" && String((session.config as any)?.sourceMode || "").toLowerCase() === "challenge")
      .slice()
      .sort((a, b) => Number(a.endedAt || 0) - Number(b.endedAt || 0))
      .slice(-20);
  }, [comparableRows]);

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
    () => challengePositionStats.filter(p=>p.attempts>0).sort((a, b) => b.accuracy - a.accuracy)[0] || null,
    [challengePositionStats],
  );

  const superBullEvolution = React.useMemo(() => {
    return comparableRows
      .filter((session) => session.modeId === "training_super_bull")
      .slice()
      .sort((a, b) => Number(a.endedAt || 0) - Number(b.endedAt || 0))
      .slice(-30);
  }, [comparableRows]);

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
        const slot = Number(row?.slot) - 1;
        if (!Number.isInteger(slot) || slot < 0 || slot > 2) continue;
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

  const superBullMeasured=superBullEvolution.filter(r=>comparisonPrecision(r)!==null);
  const superBullMeasuredDarts=superBullMeasured.reduce((n,r)=>n+r.darts,0);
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
    () => superBullPositionStats.filter(p=>p.darts>0).sort((a, b) => b.precision - a.precision)[0] || null,
    [superBullPositionStats],
  );

  const shell: React.CSSProperties = {borderRadius:16,border:"1px solid #8cffcb38",background:"#151d24",padding:14};
  const pager=(count:number)=>count>1&&<nav className="mssModesP22Pager" aria-label="Pagination"><button type="button" disabled={page<=0} onClick={()=>setPage(p=>Math.max(0,p-1))}>‹</button><strong>{Math.min(page+1,count)} / {count}</strong><button type="button" disabled={page>=count-1} onClick={()=>setPage(p=>Math.min(count-1,p+1))}>›</button></nav>;
  const cards=(entries:[string,React.ReactNode][])=> <div className="mssModesP22Kpis">{entries.map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>;
  if(!profileId)return <p>Sélectionne un profil pour consulter ses entraînements.</p>;
  return <section className="mssModesP22" aria-label="Statistiques personnelles des entraînements">
    {!selectedMode ? <>
      {cards([["SÉANCES DÉTAILLÉES",data.recent.length],["FLÉCHETTES",data.recent.reduce((n,r)=>n+r.darts,0)]])}
      <nav className="mssModesP22Top"><button type="button" aria-pressed={view!=="integrity"} onClick={()=>changeView("summary")}><BottomNavIcon name="games" size={24}/> MODES</button><button type="button" aria-pressed={view==="integrity"} onClick={()=>changeView("integrity")}><BottomNavIcon name="settings" size={24}/> INTÉGRITÉ</button></nav>
      {view==="integrity"?<><small>Contrôle global du stockage de l’appareil, distinct du profil sélectionné.</small><TrainingIntegrityPanel/></>:<><div className="mssModesP22List">{modeOptions.slice(Math.min(page,modePageCount-1)*6,Math.min(page,modePageCount-1)*6+6).map(m=><button type="button" key={m.id} onClick={()=>selectMode(m.id)}><BottomNavIcon name="games" size={28}/><span><b>{m.label}</b><small>{data.recent.filter(r=>r.modeId===m.id).length} séances détaillées</small></span><b>›</b></button>)}</div>{pager(modePageCount)}</>}
    </>:<>
      <button type="button" className="mssModesP22Back" onClick={()=>selectMode("")}>‹ TOUS LES MODES</button>
      <h3>{selectedMode.label}</h3>
      <nav className="mssModesP22Top">{([['summary','BILAN','stats'],['compare','ANALYSES','games'],['sessions','SÉANCES','agenda'],['groups','GROUPES','profiles']] as const).map(([id,label,icon])=><button type="button" key={id} aria-pressed={view===id||(id==='compare'&&view==='specific')} onClick={()=>changeView(id)}><BottomNavIcon name={icon} size={24}/>{label}</button>)}</nav>
      {view==="summary"&&<>{cards([["SÉANCES DÉTAILLÉES",modeRows.length],["FLÉCHETTES",modeRows.reduce((n,r)=>n+r.darts,0)]])}<details><summary>Compteurs historiques</summary>{cards([["SÉANCES",modeAggregate.sessions||"—"],["FLÉCHETTES",modeAggregate.darts||"—"]])}<small>Les compteurs peuvent inclure des séances dont le détail n'est plus disponible.</small></details></>}
      {(view==="summary"||view==="compare"||view==="specific")&&<>{variants.length?<label className="mssModesP22Config">CONFIGURATION<select value={currentVariant?.key||""} onChange={e=>setConfigKey(e.target.value)}>{variants.map((v,i)=><option key={v.key} value={v.key}>{v.label} · {v.rows.length} séance(s) · {i+1}</option>)}</select></label>:<p>Aucune séance détaillée pour ce mode.</p>}</>}
      {view==="summary"&&comparableRows.length>0&&<>{cards([["RÉUSSITES",`${comparableRows.filter(r=>r.success===true).length}/${comparableRows.length}`],["PRÉCISION",measuredDarts?`${one(100*measured.reduce((n,r)=>n+r.hits,0)/measuredDarts)}%`:"—"]])}<small>Précision mesurée sur {measured.length} séance(s) exploitables de cette configuration.</small></>}
      {(view==="compare"||view==="specific")&&comparableRows.length>0&&<>{(modeId==="training_challenges"||modeId==="training_super_bull")&&<nav className="mssModesP22Top"><button type="button" aria-pressed={view==="compare"} onClick={()=>changeView("compare")}>COMPARER</button><button type="button" aria-pressed={view==="specific"} onClick={()=>changeView("specific")}>INDICATEURS</button></nav>}{view==="compare"&&<TrainingHistoryCompare key={currentVariant?.key} rows={comparableRows}/>}</>}
      {view==="sessions"&&<><div className="mssModesP22List">{modeRows.slice(Math.min(page,sessionPageCount-1)*5,Math.min(page,sessionPageCount-1)*5+5).map(r=><details key={r.id}><summary><span><b>{formatDate(r.endedAt)}</b><small>{trainingConfigSummary(r.modeId,r.config)}</small></span><strong>{r.success?"RÉUSSI":"TERMINÉ"}</strong></summary>{cards([["FLÉCHETTES",r.darts],["POINTS",r.points],["PRÉCISION",comparisonPrecision(r)?`${one(comparisonPrecision(r)!.value)}%`:"—"],["MATÉRIEL",r.dartSet?.name||"—"]])}</details>)}</div>{!modeRows.length&&<p>Aucune séance.</p>}{pager(sessionPageCount)}</>}
      {view==="groups"&&<><div className="mssModesP22List">{selectedGroups.slice(Math.min(page,groupPageCount-1)*5,Math.min(page,groupPageCount-1)*5+5).map(g=><details key={g.id}><summary><span><b>{formatDate(g.endedAt)}</b><small>{trainingConfigSummary(g.modeId,g.config)}</small></span><strong>{g.participantMode==="teams"?"ÉQUIPES":"JOUEURS"}</strong></summary>{g.participants.filter(r=>r.participantId===profileId).map(r=><div key={r.sessionId}>{cards([["RANG",r.rank??"—"],["FLÉCHETTES",r.darts],["POINTS",r.points],["RÉSULTAT",r.success?"Réussi":"Terminé"]])}</div>)}</details>)}</div>{!selectedGroups.length&&<p>Aucune séance collective.</p>}{pager(groupPageCount)}</>}
      {view==="specific"&&!challengeEvolution.length&&!superBullEvolution.length&&<p>Aucun indicateur spécifique disponible pour cette configuration.</p>}
      {view==="specific" && challengeEvolution.length ? (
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

      {view==="specific" && superBullEvolution.length ? (
        <section style={{ ...shell, marginTop: 10, padding: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 7 }}>
            <div style={{ fontSize: 11, fontWeight: 950, color: "#27dcff", letterSpacing: 0.7 }}>SUPER BULL — TRAINING DÉTAILLÉ</div>
            <div style={{ fontSize: 9, opacity: .55 }}>{superBullTotals.sessions} session{superBullTotals.sessions > 1 ? "s" : ""}</div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(105px,1fr))", gap: 6 }}>
            {[
              ["PRÉCISION", superBullMeasuredDarts ? `${one(100*superBullMeasured.reduce((n,r)=>n+r.hits,0)/superBullMeasuredDarts)}%` : "—"],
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
            const rows = superBullMeasured.slice(-20);
            if(!rows.length)return <p>Aucune précision mesurée exploitable.</p>;
            const width = 620, height = 170, pad = 26;
            const values = rows.map((session) => Math.max(0, Math.min(100, (comparisonPrecision(session)?.value ?? 0))));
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

    </>}
  </section>;
}
