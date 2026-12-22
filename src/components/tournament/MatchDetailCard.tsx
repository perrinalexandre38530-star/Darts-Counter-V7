import {SCAN_METRICS,restoreScanStats} from "../../lib/matchConnect/scanStats";
import {PROVIDER_LABELS} from "../../lib/matchConnect/normalize";
import React from "react";
import HistorySectorChart from "../matchConnect/HistorySectorChart";
import {playerSectorHits,isSectorStat} from "../../lib/matchConnect/historyBridge";
import type {BridgeTournamentReport} from "../../lib/matchConnect/historyTournament";
import MatchEvidencePanel from "./MatchEvidencePanel";
import type { ScoreCaptureDraft } from "../../lib/tournaments/scoreCapture";
import { History } from "../../lib/history";
import { getTournamentPlayerMetrics } from "../../lib/tournaments/statsBridge";

type Props = {
  initialTab?: "summary" | "photos";
  tournamentId?: string;
  publicSpectatorId?: string;
  onApplyScoreCapture?: (capture:ScoreCaptureDraft)=>void;
  onImportMatchConnect?: (raw:string)=>boolean;
  match: any;
  historyMatchId?: string;
  playersById: Record<string, any>;
  allMatches: any[];
  score?: { a: number; b: number } | null;
  phaseLabel?: string;
  formatLabel?: string;
  onClose: () => void;
  onSimulate?: () => void;
  onPlay?: () => void;
  onOpenResult?: () => void;
  onEditScore?: () => void;
};

const BYE = "__BYE__";
const TBD = "__TBD__";

function isByeId(x: any) { return String(x || "") === BYE; }
function isTbdId(x: any) { return String(x || "") === TBD; }
function n(v: any, fb = 0) {
  const num = Number(v);
  return Number.isFinite(num) ? num : fb;
}
function fmt(v: any, digits = 1) {
  const num = Number(v);
  if (!Number.isFinite(num)) return "—";
  return num.toFixed(digits).replace(/\.0+$/, "");
}
function getInitials(name?: string) {
  const s = String(name || "").trim();
  if (!s) return "?";
  const parts = s.split(/\s+/).filter(Boolean);
  const a = (parts[0]?.[0] || "").toUpperCase();
  const b = (parts[1]?.[0] || parts[0]?.[1] || "").toUpperCase();
  return (a + b) || "?";
}

function AvatarCircle({ name, avatarUrl, size = 56, dim }: any) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        overflow: "hidden",
        background: "rgba(0,0,0,0.35)",
        border: "1px solid rgba(255,255,255,0.12)",
        display: "grid",
        placeItems: "center",
        flex: "0 0 auto",
        opacity: dim ? 0.65 : 1,
        boxShadow: "0 0 18px rgba(255,255,255,0.08)",
      }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <div style={{ fontWeight: 950, fontSize: Math.max(12, Math.floor(size * 0.38)) }}>{getInitials(name)}</div>
      )}
    </div>
  );
}

function pickFirstDefined(obj: any, keys: string[]) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v != null && v !== "") return v;
  }
  return null;
}

function resolveSourceMatchForTbdSide(allMatches: any[], current: any, side: "a" | "b"): any | null {
  const directKeysA = ["aFromMatchId", "fromMatchIdA", "prevMatchIdA", "sourceMatchIdA", "feederMatchIdA"];
  const directKeysB = ["bFromMatchId", "fromMatchIdB", "prevMatchIdB", "sourceMatchIdB", "feederMatchIdB"];
  const direct = pickFirstDefined(current, side === "a" ? directKeysA : directKeysB);
  if (direct) {
    const f = allMatches.find((m) => String(m?.id) === String(direct));
    if (f) return f;
  }
  const currentId = String(current?.id || "");
  if (!currentId) return null;
  const candidates = allMatches.filter((m) => {
    const next = pickFirstDefined(m, ["nextMatchId", "nextId", "winnerToMatchId", "toMatchId"]);
    if (!next) return false;
    return String(next) === currentId;
  });
  if (!candidates.length) return null;
  const bySide = candidates.find((m) => {
    const slot = pickFirstDefined(m, ["nextSlot", "toSlot", "winnerToSlot", "slot"]);
    if (!slot) return false;
    const s = String(slot).toLowerCase();
    return side === "a" ? s.includes("a") || s.includes("left") : s.includes("b") || s.includes("right");
  });
  return bySide || candidates[0] || null;
}

function resolveSide(allMatches: any[], current: any, side: "a" | "b", playersById: Record<string, any>) {
  const pid = String(side === "a" ? current?.aPlayerId : current?.bPlayerId || "");
  if (!pid) return { label: "TBD", player: null, subtitle: "À définir", dim: true };
  if (isByeId(pid)) return { label: "BYE", player: null, subtitle: "Exempt", dim: true };
  if (!isTbdId(pid)) {
    const pl = playersById[pid] || null;
    return { label: pl?.name || "Joueur", player: pl, subtitle: "", dim: false };
  }
  const seeded = String(current?.[side + "SeedLabel"] || "").trim();
  if (seeded) return { label: seeded, player: null, subtitle: "Classement / résultat à confirmer", dim: true };
  const feeder = resolveSourceMatchForTbdSide(allMatches, current, side);
  if (!feeder) return { label: "Vainqueur match précédent", player: null, subtitle: "À définir", dim: true };
  const fa = String(feeder?.aPlayerId || "");
  const fb = String(feeder?.bPlayerId || "");
  const pa = fa && playersById[fa] ? playersById[fa] : null;
  const pb = fb && playersById[fb] ? playersById[fb] : null;
  const leftName = pa?.name || (isByeId(fa) ? "BYE" : isTbdId(fa) ? "TBD" : "Joueur");
  const rightName = pb?.name || (isByeId(fb) ? "BYE" : isTbdId(fb) ? "TBD" : "Joueur");
  return { label: "Vainqueur du match précédent", player: null, subtitle: `${leftName} vs ${rightName}`, dim: true };
}

function splitPhaseLabel(phaseLabel?: string) {
  const txt = String(phaseLabel || "").trim();
  if (!txt) return { main: "—", sub: "" };
  if (txt.includes("•")) {
    const [a, b] = txt.split("•").map((s) => s.trim());
    return { main: a || txt, sub: b || "" };
  }
  return { main: txt, sub: "" };
}

function readFromMap(map: any, pid: string) {
  if (!map || typeof map !== "object") return null;
  const v = map?.[pid];
  return Number.isFinite(Number(v)) ? Number(v) : null;
}

function extractSummary(match: any) {
  return (
    match?.resultData?.summary ||
    match?.resultData?.payload?.summary ||
    match?.payload?.summary ||
    match?.summary ||
    match?.resultData?.payload ||
    match?.payload ||
    null
  );
}

function extractLegs(match: any, summary: any) {
  const raw = summary?.legs || match?.resultData?.payload?.legs || match?.resultData?.legs || match?.payload?.legs || [];
  return Array.isArray(raw) ? raw : [];
}

function getPlayerMetrics(summary: any, pid: string) {
  const per = summary?.perPlayer?.[pid] || summary?.legacy?.perPlayer?.[pid] || {};
  return {
    avg3: n(per?.avg3 ?? summary?.avg3ByPlayer?.[pid] ?? summary?.legacy?.avg3?.[pid], 0),
    darts: n(per?.darts ?? summary?.dartsByPlayer?.[pid] ?? summary?.legacy?.darts?.[pid], 0),
    visits: n(per?.visits ?? summary?.visitsByPlayer?.[pid] ?? summary?.legacy?.visits?.[pid], 0),
    bestVisit: n(per?.bestVisit ?? summary?.bestVisitByPlayer?.[pid] ?? summary?.legacy?.bestVisit?.[pid], 0),
    bestCheckout: n(per?.bestCheckout ?? summary?.bestCheckoutByPlayer?.[pid] ?? summary?.legacy?.bestCheckout?.[pid], 0),
  };
}

function StatTile({ label, value, accent = "#ffcf57", sub }: any) {
  return (
    <div style={{ borderRadius: 14, padding: 12, border: "1px solid rgba(255,255,255,0.10)", background: "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))" }}>
      <div style={{ fontSize: 10.5, opacity: 0.68, marginBottom: 6 }}>{label}</div>
      <div style={{ fontWeight: 950, color: accent, fontSize: 13.5 }}>{value}</div>
      {sub ? <div style={{ fontSize: 10.5, opacity: 0.68, marginTop: 4 }}>{sub}</div> : null}
    </div>
  );
}

function CompareRow({ label, a, b, accentA = "#5cc8ff", accentB = "#ffb347", suffix = "" }: any) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "90px minmax(0,1fr) 72px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
      <div style={{ fontSize: 11, opacity: 0.72 }}>{label}</div>
      <div style={{ height: 10, borderRadius: 999, background: "rgba(255,255,255,0.08)", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, width: `${Math.max(8, Math.min(100, Number(a) || 0))}%`, background: `linear-gradient(90deg, ${accentA}, rgba(255,255,255,0.15))` }} />
      </div>
      <div style={{ textAlign: "center", fontWeight: 950, color: "#fff" }}>{fmt(a)}{suffix}</div>
      <div style={{ textAlign: "center", fontWeight: 950, color: accentB }}>{fmt(b)}{suffix}</div>
    </div>
  );
}

function DetailTabIcon({name}:{name:string}) {
  const common={width:21,height:21,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.9,strokeLinecap:"round" as const,strokeLinejoin:"round" as const,role:"presentation"};
  if(name==="summary") return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h7M7 17h5"/></svg>;
  if(name==="stats") return <svg {...common}><path d="M5 20V12M10 20V5M15 20v-9M20 20V8"/></svg>;
  if(name==="photos") return <svg {...common}><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M7 6l1-2h8l1 2"/><circle cx="12" cy="13" r="4"/></svg>;
  if(name==="legs") return <svg {...common}><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/></svg>;
  return <svg {...common}><path d="M3 19V5M3 19h18M6 15l4-5 4 2 5-7"/><circle cx="10" cy="10" r="1" fill="currentColor"/><circle cx="19" cy="5" r="1" fill="currentColor"/></svg>;
}

function sideTitle(side: any) {
  return side?.label || "Joueur";
}

export default function MatchDetailCard({
  match,
  initialTab,
  tournamentId,
  publicSpectatorId,
  onApplyScoreCapture,
  onImportMatchConnect,
  historyMatchId,
  playersById,
  allMatches,
  score,
  phaseLabel,
  formatLabel,
  onClose,
  onSimulate,
  onPlay,
  onOpenResult,
  onEditScore,
}: Props) {
  const [detailTab, setDetailTab] = React.useState<"summary" | "stats" | "legs" | "charts" | "photos">("summary");
  const [storedHistory, setStoredHistory] = React.useState<any>(null);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    setDetailTab(initialTab || "summary");
    setStoredHistory(null);
    if (!historyMatchId) return () => { alive = false; };
    setHistoryLoading(true);
    void (History as any).get(String(historyMatchId)).then((record: any) => {
      if (alive) setStoredHistory(record || null);
    }).catch((e:any) => {
      if (alive) console.warn("[MatchDetailCard] Historique indisponible",e);
    }).finally(() => { if (alive) setHistoryLoading(false); });
    return () => { alive = false; };
  }, [historyMatchId, match?.id, initialTab]);
  if (!match) return null;

  const status = String(match?.status || "pending");
  const playable = status === "pending" && !!match?.aPlayerId && !!match?.bPlayerId && !isByeId(match?.aPlayerId) && !isByeId(match?.bPlayerId) && !isTbdId(match?.aPlayerId) && !isTbdId(match?.bPlayerId);
  const running = status === "running" || status === "playing";
  const done = status === "done";
  const sideA = resolveSide(allMatches || [], match, "a", playersById || {});
  const sideB = resolveSide(allMatches || [], match, "b", playersById || {});
  const winnerId = String(match?.winnerId || "");
  const aId = String(match?.aPlayerId || "");
  const bId = String(match?.bPlayerId || "");
  const winnerA = !!winnerId && winnerId === aId;
  const winnerB = !!winnerId && winnerId === bId;
  const badgeColor = done ? "#7fe2a9" : running ? "#4fb4ff" : playable ? "#ffcf57" : "rgba(255,255,255,0.65)";
  const badgeLabel = done ? "TERMINÉ" : running ? "EN COURS" : playable ? "À JOUER" : "ATTENTE";
  const phaseSplit = splitPhaseLabel(phaseLabel);

  const summary = storedHistory?.summary || storedHistory?.payload?.summary || extractSummary(match);
  const legs = extractLegs(storedHistory || match, summary);
  const report=restoreScanStats(summary?.matchScanReport,aId,bId);
  const bridgeReport=(match?.resultData?.meta?.matchConnect?.bridgeReport||summary?.bridgeArchiveReport) as BridgeTournamentReport|undefined;
  const bridgeValid=bridgeReport?.playerIds?.[0]===aId&&bridgeReport?.playerIds?.[1]===bId&&bridgeReport?.score?.[0]===score?.a&&bridgeReport?.score?.[1]===score?.b&&Array.isArray(bridgeReport.players)&&bridgeReport.players.length===2;
  const setsWonA = readFromMap(summary?.setsWon, aId);
  const setsWonB = readFromMap(summary?.setsWon, bId);
  const legsWonA = readFromMap(summary?.legsWon, aId) ?? score?.a ?? null;
  const legsWonB = readFromMap(summary?.legsWon, bId) ?? score?.b ?? null;
  const metricsA = getPlayerMetrics(summary, aId);
  const metricsB = getPlayerMetrics(summary, bId);
  const descentA = getTournamentPlayerMetrics(summary, aId);
  const descentB = getTournamentPlayerMetrics(summary, bId);
  const bestCompletedLeg = [descentA.fastestLeg, descentB.fastestLeg].filter((value): value is number => value != null && value > 0);
  const fastestLegDarts = bestCompletedLeg.length ? Math.min(...bestCompletedLeg) : null;
  const bestRun = Math.max(descentA.bestThreeVisits || 0, descentB.bestThreeVisits || 0);
  const groupedLegs = legs.reduce((acc: Record<string, any[]>, leg: any, idx: number) => {
    const key = String(leg?.setNo ?? 1);
    if (!acc[key]) acc[key] = [];
    acc[key].push({ ...leg, __idx: idx });
    return acc;
  }, {});
  const groupKeys = Object.keys(groupedLegs).sort((a, b) => n(a, 1) - n(b, 1));
  const hasRealSetBreakdown = legs.some((leg:any) => leg?.setNo != null) && groupKeys.length > 1;
  const scoreBySet = groupKeys.map(key => {
    const group = groupedLegs[key] || [];
    return {key, a: group.filter((leg:any)=>String(leg.winnerId)===aId).length, b:group.filter((leg:any)=>String(leg.winnerId)===bId).length};
  });
  const perLegAvgs = legs.map((leg:any,idx:number)=>({index:idx+1,a:Number(leg?.summary?.perPlayer?.[aId]?.avg3||leg?.summary?.avg3ByPlayer?.[aId]||0),b:Number(leg?.summary?.perPlayer?.[bId]?.avg3||leg?.summary?.avg3ByPlayer?.[bId]||0)}));
  const historyAvailable = !!summary && !!legs.length;
  const reportOnly = !!report && Object.keys(report.rows).length>0 && !historyAvailable;
  const reportValue=(key:"avg3"|"darts"|"bestVisit"|"bestCheckout",side:number)=>report?.rows[key]?.[side]??null;

  const graphValues = perLegAvgs.map(v=>[v.a,v.b]).flat();
  const graphMax = Math.max(100, ...graphValues);
  const graphCoords = (key:"a"|"b") => perLegAvgs.map((r,i)=>`${30+(i*580/Math.max(1,perLegAvgs.length-1))},${166-(r[key]/graphMax)*140}`).join(" ");
  const allVisitsA = summary?.visitsHistoryByPlayer?.[aId] || summary?.perPlayer?.[aId]?.visitsHistory || [];
  const allVisitsB = summary?.visitsHistoryByPlayer?.[bId] || summary?.perPlayer?.[bId]?.visitsHistory || [];

  const centerScore = score ? `${score?.a ?? 0} - ${score?.b ?? 0}` : "VS";
  const updatedLabel = match?.updatedAt ? `Dernière activité • ${new Date(match.updatedAt).toLocaleDateString("fr-FR")} ${new Date(match.updatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "Match du tournoi";

  return (
    <div className="mss-comp-match-detail-overlay" style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.76)", display: "grid", placeItems: "center", padding: 16 }} onMouseDown={onClose}>
      <div
        className="mss-comp-match-detail-panel"
        style={{
          width: "min(1220px, 98vw)",
          maxHeight: "94vh",
          overflow: "auto",
          borderRadius: 24,
          border: "1px solid rgba(255,255,255,0.12)",
          backgroundColor: "#090e18",
          boxShadow: "0 32px 100px rgba(0,0,0,0.72)",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "16px 18px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 1000, fontSize: 18, color: "#ffcf57", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{phaseLabel || "Match"}</div>
            <div style={{ fontSize: 12, opacity: 0.76, marginTop: 4 }}>{updatedLabel}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ borderRadius: 999, padding: "7px 11px", border: `1px solid ${badgeColor}55`, background: `linear-gradient(180deg, ${badgeColor}22, rgba(255,255,255,0.04))`, color: badgeColor, fontWeight: 950, fontSize: 11.5, whiteSpace: "nowrap" }}>{badgeLabel}</div>
            <button type="button" onClick={onClose} style={{ width: 36, height: 36, borderRadius: 999, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.9)", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>✕</button>
          </div>
        </div>

        <div style={{ padding: 18, display: "grid", gap: 16 }}>
          <div className="mss-comp-detail-hero" style={{ borderRadius: 22, overflow: "hidden", border: "1px solid rgba(255,255,255,0.10)", background: "linear-gradient(90deg, rgba(14,80,160,0.55) 0%, rgba(15,32,58,0.22) 42%, rgba(84,24,18,0.22) 58%, rgba(177,64,30,0.55) 100%)", padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
              <div style={{ fontSize: 11, fontWeight: 1000, letterSpacing: 0.6, color: "#ffd572" }}>{phaseSplit.main}{phaseSplit.sub ? ` · ${phaseSplit.sub}` : ""} · {formatLabel?.includes("Set") ? formatLabel : `${formatLabel || "BO1"} ${hasRealSetBreakdown ? "sets" : "legs"}`}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {formatLabel ? <span style={{ padding: "5px 9px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.28)", fontSize: 10.5, fontWeight: 900 }}>{formatLabel}</span> : null}
                {setsWonA != null || setsWonB != null ? <span style={{ padding: "5px 9px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(0,0,0,0.28)", fontSize: 10.5, fontWeight: 900 }}>Sets {setsWonA ?? 0} - {setsWonB ?? 0}</span> : null}

              </div>
            </div>
            <div className="mss-comp-detail-hero-row" style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 16, alignItems: "center" }}>
              <div style={{ display: "grid", justifyItems: "center", gap: 10, textAlign: "center" }}>
                <AvatarCircle name={sideA?.label} avatarUrl={sideA?.player?.avatar || sideA?.player?.avatarDataUrl || sideA?.player?.avatarUrl} dim={sideA?.dim} size={96} />
                <div>
                  <div className="mss-comp-detail-hero-name" style={{ fontWeight: 1000, fontSize: 22, lineHeight: 1.1, color: done ? winnerA ? "#75f3ac" : "#ff9887" : "#fff" }}>{sideTitle(sideA)}</div>
                  {sideA?.subtitle ? <div style={{ marginTop: 4, fontSize: 12, opacity: 0.72 }}>{sideA.subtitle}</div> : null}
                </div>
              </div>
              <div className="mss-comp-detail-hero-center" style={{ minWidth: 140, textAlign: "center" }}>
                <div className="mss-comp-detail-hero-score" style={{ fontSize: 52, lineHeight: 1, fontWeight: 1000, color: done ? "#ffcc6a" : "#ffb347", textShadow: "0 4px 22px rgba(255,140,0,0.42)" }}>{centerScore}</div>
                {hasRealSetBreakdown ? <div className="mss-comp-detail-setscore">{scoreBySet.map(s=><span key={s.key}>Set {s.key} : {s.a}–{s.b}</span>)}</div> : null}
                <div style={{ marginTop: 8, fontSize: 12, fontWeight: 900, letterSpacing: 1.2, color: "rgba(255,255,255,0.72)" }}>{done ? "SCORE FINAL" : "VS"}</div>
              </div>
              <div style={{ display: "grid", justifyItems: "center", gap: 10, textAlign: "center" }}>
                <AvatarCircle name={sideB?.label} avatarUrl={sideB?.player?.avatar || sideB?.player?.avatarDataUrl || sideB?.player?.avatarUrl} dim={sideB?.dim} size={96} />
                <div>
                  <div className="mss-comp-detail-hero-name" style={{ fontWeight: 1000, fontSize: 22, lineHeight: 1.1, color: done ? winnerB ? "#75f3ac" : "#ff9887" : "#fff" }}>{sideTitle(sideB)}</div>
                  {sideB?.subtitle ? <div style={{ marginTop: 4, fontSize: 12, opacity: 0.72 }}>{sideB.subtitle}</div> : null}
                </div>
              </div>
            </div>
          </div>

          <div className="mss-comp-detail-player-stats">
            {([{
              side:sideA,metrics:metricsA,winner:winnerA,color:"#52c9ff",
            },{
              side:sideB,metrics:metricsB,winner:winnerB,color:"#ffb25a",
            }] as any[]).map((player, index) => {
              const portrait=player.side?.player?.avatarDataUrl || player.side?.player?.avatar || player.side?.player?.avatarUrl;
              return <div key={index} className="mss-comp-detail-player-panel" style={{borderColor:done ? player.winner?"rgba(117,243,172,.48)":"rgba(255,145,112,.38)" : `${player.color}44`}}>
                {portrait ? <img className="mss-comp-detail-zoom-avatar" src={portrait} alt=""/> : null}
                <div className="mss-comp-detail-player-panel-content">
                  <span className="mss-comp-detail-player-panel-label" style={{color:done?player.winner?"#75f3ac":"#ff9887":player.color}}>{done?player.winner?"VAINQUEUR":"FINALISTE":`JOUEUR ${index+1}`}</span>
                  <strong className="mss-comp-detail-player-panel-name">{player.side.label}</strong>
                  <div className="mss-comp-detail-big-values">
                    <div><small>AVG/3</small><strong style={{color:player.color}}>{historyAvailable ? fmt(player.metrics.avg3,2) : reportValue("avg3",index) != null ? fmt(reportValue("avg3",index),2) : "—"}</strong></div>
                    <div><small>FLÉCHETTES</small><strong style={{color:player.color}}>{historyAvailable ? player.metrics.darts : reportValue("darts",index) ?? "—"}</strong></div>
                    <div><small>MEILLEURE VOLÉE</small><strong style={{color:player.color}}>{historyAvailable ? player.metrics.bestVisit : reportValue("bestVisit",index) ?? "—"}</strong></div>
                    <div><small>CHECKOUT</small><strong style={{color:player.color}}>{historyAvailable ? player.metrics.bestCheckout || "—" : reportValue("bestCheckout",index) ?? "—"}</strong></div>
                  </div>
                </div>
              </div>;
            })}
          </div>
          {reportOnly?<small style={{color:"#ef70b5"}}>Valeurs du rapport externe déclaré · détail des volées indisponible.</small>:null}
          <nav className="mss-comp-detail-tabs" aria-label="Rubriques du match">
            {([["summary","Résumé","home"],["stats","Statistiques","stats"],["legs","Sets / Legs","matches"],["charts","Graphiques","standings"],["photos","Photos / Scan","camera"]] as any[]).map(([key,label,icon])=>
              <button type="button" className={detailTab===key?"active":""} key={key} onClick={()=>setDetailTab(key)} aria-pressed={detailTab===key}>
                <DetailTabIcon name={key}/><b>{label}</b>
              </button>
            )}
          </nav>
          {historyLoading ? <div className="mss-comp-detail-loading">Chargement des données détaillées…</div> : null}
          {detailTab==="summary" ? <div className="mss-comp-detail-summary-grid">
            <StatTile label="Statut" value={badgeLabel} accent={badgeColor}/>
            <StatTile label="Vainqueur" value={done ? playersById?.[winnerId]?.name || "—" : "À venir"} accent="#75f3ac"/>
            <StatTile label="Plus belle descente" value={fastestLegDarts !== null ? `${fastestLegDarts} fléchettes` : "—"} accent="#ffb347" sub="Leg terminé · moins de fléchettes"/>
            <StatTile label="Meilleure série (3 volées)" value={bestRun ? `${bestRun} pts` : "—"} accent="#ffcf73" sub="3 volées consécutives dans un même leg"/>
            <StatTile label="Meilleure volée" value={historyAvailable ? Math.max(metricsA.bestVisit,metricsB.bestVisit) : "—"} accent="#5cc8ff"/>
            <StatTile label="Manches jouées" value={reportOnly && done && score && /legs/i.test(formatLabel||"") ? score.a+score.b : historyAvailable ? legs.length : "—"}/>
            <StatTile label="Sets joués" value={historyAvailable && hasRealSetBreakdown ? groupKeys.length : "—"}/>
            <StatTile label="Fléchettes totales" value={historyAvailable ? metricsA.darts+metricsB.darts : "—"}/>
            <StatTile label="Moyenne des joueurs" value={historyAvailable ? fmt((metricsA.avg3+metricsB.avg3)/2,2) : "—"}/>
          </div> : null}
          {detailTab==="stats" && !reportOnly ? <div className="mss-comp-detail-stats-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 14 }}>
            <div style={{ borderRadius: 18, border: winnerA ? "1px solid rgba(127,226,169,0.40)" : "1px solid rgba(255,255,255,0.10)", background: "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))", padding: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <AvatarCircle name={sideA?.label} avatarUrl={sideA?.player?.avatar || sideA?.player?.avatarDataUrl || sideA?.player?.avatarUrl} size={46} />
                <div><div style={{ fontWeight: 1000 }}>{sideTitle(sideA)}</div><div style={{ fontSize: 11, opacity: 0.7 }}>{winnerA ? "Vainqueur" : "Statistiques joueur"}</div></div>
              </div>
              <div style={{ display: "grid", gap: 10 }}>
                <CompareRow label="AVG/3" a={metricsA.avg3} b={metricsB.avg3} />
                <CompareRow label="Darts" a={metricsA.darts} b={metricsB.darts} />
                <CompareRow label="Visites" a={metricsA.visits} b={metricsB.visits} />
                <CompareRow label="Best visit" a={metricsA.bestVisit} b={metricsB.bestVisit} />
                <CompareRow label="Checkout" a={metricsA.bestCheckout} b={metricsB.bestCheckout} />
                <div style={{fontSize:11,color:"#a6bdd1",marginTop:6}}>Descente (fléchettes) : {descentA.fastestLeg ?? "—"} / {descentB.fastestLeg ?? "—"}</div>
                <div style={{fontSize:11,color:"#a6bdd1"}}>Série de 3 volées : {descentA.bestThreeVisits ?? "—"} / {descentB.bestThreeVisits ?? "—"}</div>
              </div>
            </div>
            <div style={{ borderRadius: 18, border: winnerB ? "1px solid rgba(127,226,169,0.40)" : "1px solid rgba(255,255,255,0.10)", background: "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))", padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 1000, letterSpacing: 0.6, color: "#ffcf57", marginBottom: 8 }}>RÉSUMÉ MATCH</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
                <StatTile label="Manches jouées" value={legs.length || 0} accent="#d8d8ff" />
                <StatTile label="Sets joués" value={groupKeys.length || 1} accent="#b2e3ff" />
                <StatTile label="Darts totaux" value={metricsA.darts + metricsB.darts || "—"} accent="#ffcf57" />
                <StatTile label="Moyenne cumulée" value={metricsA.avg3 || metricsB.avg3 ? `${fmt((metricsA.avg3 + metricsB.avg3) / 2)}` : "—"} accent="#7fe2a9" />
              </div>
              <div style={{ marginTop: 12, fontSize: 12, opacity: 0.78, lineHeight: 1.5 }}>
                {done ? "Tous les détails disponibles ci-dessous : sets, manches, darts et principaux records par joueur." : "Le détail complet s’enrichira une fois le match lancé ou terminé."}
              </div>
            </div>
          </div> : null}

          {(detailTab==="stats"||detailTab==="summary")&&bridgeValid&&bridgeReport?<section style={{borderRadius:18,border:"1px solid rgba(239,112,181,.35)",padding:12,marginTop:10}}>
            <b style={{color:"#ef70b5"}}>RAPPORT IMPORTÉ · Compteur de fléchettes</b><div>{bridgeReport.date} · {bridgeReport.rules}</div><small>Valeurs déclarées, aucun lancer individuel reconstitué.</small>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>{bridgeReport.players.map((p,i)=><div key={i} style={{minWidth:0}}><b>{p.name}</b>{Object.entries(p.stats||{}).filter(([k])=>!isSectorStat(k)).map(([k,v])=><div key={k}><small>{SCAN_METRICS.find(m=>m.key===k)?.label||k} : {v}</small></div>)}<HistorySectorChart hits={playerSectorHits({name:p.name,stats:p.stats||{},sets:0,currentLegs:0,remaining:0})}/></div>)}</div>
          </section>:null}
          {(detailTab==="stats"||(detailTab==="summary"&&reportOnly))&&report&&Object.keys(report.rows).length?<section style={{borderRadius:18,border:"1px solid rgba(239,112,181,.35)",padding:12,marginTop:10}}>
            <div style={{color:"#ef70b5",fontWeight:900}}>RAPPORT EXTERNE · {report.provider==="unknown"?"Source non identifiée":PROVIDER_LABELS[report.provider]||"Autre"}</div>
            <small>Statistiques déclarées, validées manuellement · non cumulées avec les volées.</small>
            <div style={{display:"grid",gridTemplateColumns:"minmax(0,1.4fr) repeat(2,minmax(0,1fr))",gap:7,marginTop:8,textAlign:"center"}}><small>Indicateur</small><small>{sideTitle(sideA)}</small><small>{sideTitle(sideB)}</small>{SCAN_METRICS.filter(m=>report.rows[m.key]).map(m=><React.Fragment key={m.key}><span style={{fontSize:12,textAlign:"left"}}>{m.label}</span>{report.rows[m.key]!.map((v,i)=><strong key={i}>{v==null?"—":v.toLocaleString("fr-FR")+(m.key==="checkoutPct"?" %":"")}</strong>)}</React.Fragment>)}</div>
          </section>:null}
          {detailTab==="legs" ? <div style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,0.10)", background: "linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.02))", padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 1000, letterSpacing: 0.6, color: "#ffcf57" }}>DÉROULÉ DU MATCH</div>
                <div style={{ fontSize: 12, opacity: 0.72, marginTop: 2 }}>Résultats set par set, manche par manche, avec volume de jeu et gagnant.</div>
              </div>
            </div>
            {!groupKeys.length ? <div style={{ fontSize: 12, opacity: 0.74 }}>Aucune manche détaillée disponible pour ce match pour le moment.</div> : <div style={{ display: "grid", gap: 12 }}>
              {groupKeys.map((setKey) => {
                const setLegs = groupedLegs[setKey] || [];
                return (
                  <div key={setKey} style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(0,0,0,0.18)", overflow: "hidden" }}>
                    <div style={{ padding: "10px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                      <b style={{ color: "#d8d8ff" }}>Set {setKey}</b>
                      <span style={{ fontSize: 11, opacity: 0.7 }}>{setLegs.length} manche{setLegs.length > 1 ? "s" : ""}</span>
                    </div>
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                            {["Leg", "Vainqueur", "Score", `Darts ${getInitials(sideTitle(sideA))}`, `Darts ${getInitials(sideTitle(sideB))}`, `Avg ${getInitials(sideTitle(sideA))}`, `Avg ${getInitials(sideTitle(sideB))}`, "Best CO", "Best Visit"].map((head) => (
                              <th key={head} style={{ padding: "9px 8px", textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.72)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>{head}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {setLegs.map((leg: any, idx: number) => {
                            const legSummary = leg?.summary || {};
                            const perA = legSummary?.perPlayer?.[aId] || {};
                            const perB = legSummary?.perPlayer?.[bId] || {};
                            const legWinnerName = playersById?.[String(leg?.winnerId || "")]?.name || (String(leg?.winnerId || "") === aId ? sideTitle(sideA) : String(leg?.winnerId || "") === bId ? sideTitle(sideB) : "—");
                            const legScoreA = n(leg?.scoreA, idx);
                            const legScoreB = n(leg?.scoreB, idx);
                            return (
                              <tr key={String(leg?.id || `${setKey}-${idx}`)} style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}>
                                <td style={{ padding: 8, textAlign: "center", fontWeight: 900, color: "#ffcf57" }}>{leg?.label || `Leg ${idx + 1}`}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{legWinnerName}</td>
                                <td style={{ padding: 8, textAlign: "center", fontWeight: 900 }}>{legScoreA} - {legScoreB}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{n(perA?.darts, 0) || "—"}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{n(perB?.darts, 0) || "—"}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{n(perA?.avg3, 0) ? fmt(perA?.avg3) : "—"}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{n(perB?.avg3, 0) ? fmt(perB?.avg3) : "—"}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{Math.max(n(perA?.bestCheckout, 0), n(perB?.bestCheckout, 0)) || "—"}</td>
                                <td style={{ padding: 8, textAlign: "center" }}>{Math.max(n(perA?.bestVisit, 0), n(perB?.bestVisit, 0)) || "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>}
          </div> : null}

          {detailTab==="charts" ? <div className="mss-comp-detail-chart-panel">
            <h3>Évolution AVG/3 par leg</h3>
            {perLegAvgs.length ? <svg viewBox="0 0 640 190" width="100%" role="img" aria-label="Courbes des moyennes des deux joueurs par manche">
              {[0,1,2,3,4].map(t=><g key={t}><line x1="30" x2="610" y1={166-t*35} y2={166-t*35} stroke="rgba(255,255,255,.14)" strokeDasharray="4 5"/><text x="4" y={169-t*35} fill="#b9cddd" fontSize="11">{Math.round(graphMax*t/4)}</text></g>)}
              <polyline fill="none" stroke="#52c9ff" strokeWidth="3" strokeLinejoin="round" points={graphCoords("a")}/>
              <polyline fill="none" stroke="#ffb25a" strokeWidth="3" strokeLinejoin="round" points={graphCoords("b")}/>
              {perLegAvgs.map((r,i)=><g key={i}><circle cx={30+i*580/Math.max(1,perLegAvgs.length-1)} cy={166-(r.a/graphMax)*140} r="4" fill="#52c9ff"/><circle cx={30+i*580/Math.max(1,perLegAvgs.length-1)} cy={166-(r.b/graphMax)*140} r="4" fill="#ffb25a"/></g>)}
            </svg> : <p>Aucune moyenne de leg enregistrée.</p>}
            <div className="mss-comp-chart-legend"><span style={{color:"#52c9ff"}}>● {sideA.label}</span><span style={{color:"#ffb25a"}}>● {sideB.label}</span></div>
            <h3>Comparaison des performances</h3>
            {[ ["Moyenne / 3",metricsA.avg3,metricsB.avg3], ["Fléchettes",metricsA.darts,metricsB.darts], ["Visites",metricsA.visits,metricsB.visits], ["Meilleure volée",metricsA.bestVisit,metricsB.bestVisit], ["Checkout",metricsA.bestCheckout,metricsB.bestCheckout] ].map(([label,a,b]:any)=><div key={label} className="mss-comp-compare-bars"><span>{label}</span><div><i style={{width:`${Math.round((a / Math.max(1,a,b))*100)}%`,background:"#52c9ff"}}/><i style={{width:`${Math.round((b / Math.max(1,a,b))*100)}%`,background:"#ffb25a"}}/></div><b>{historyAvailable ? `${fmt(a)} / ${fmt(b)}` : "—"}</b></div>)}
            <h3>Historique des volées</h3>
            <div className="mss-comp-detail-visit-grids">{[[sideA.label,allVisitsA],[sideB.label,allVisitsB]].map(([name,visits]:any)=><div key={name}><b>{name}</b>{Array.isArray(visits)&&visits.length?visits.map((visit:any,i:number)=><div key={i}><span>Volée {i+1}</span><strong>{String(visit?.score ?? visit?.total ?? "—")}</strong><small>{Array.isArray(visit?.darts)?visit.darts.map((d:any)=>typeof d==="string"?d:d?.label||"—").join(" · "):""}</small></div>):<p>Aucune volée enregistrée.</p>}</div>)}</div>
          </div> : null}

          {detailTab === "photos" && tournamentId ? <MatchEvidencePanel
            key={String(match.id || "")}
            tournamentId={tournamentId}
            publicSpectatorId={publicSpectatorId}
            matchId={String(match.id || "")}
            canManage={Boolean(onEditScore)}
            onApply={onApplyScoreCapture}
            onMatchConnectImport={onImportMatchConnect}
          /> : null}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={done ? onOpenResult : onPlay}
              disabled={done ? !onOpenResult : !running && !playable}
              style={{ borderRadius: 14, padding: "12px 16px", border: "none", background: running ? "linear-gradient(180deg,#4fb4ff,#1c78d5)" : done ? "linear-gradient(180deg,#7fe2a9,#2da36a)" : playable ? "linear-gradient(180deg,#ffc63a,#ffaf00)" : "linear-gradient(180deg,#454545,#2a2a2a)", color: done || running || playable ? "#140f08" : "rgba(255,255,255,0.65)", fontWeight: 1000, cursor: done || running || playable ? "pointer" : "default", minWidth: 180 }}
            >
              {done ? (onOpenResult ? (onEditScore ? "Corriger le résultat" : "Voir le résultat") : "Résultat enregistré") : running ? "Reprendre le match" : playable ? "Jouer ce match" : "Match indisponible"}
            </button>
            {onEditScore ? <button type="button" onClick={onEditScore} style={{borderRadius:14,padding:"12px 16px",border:"1px solid rgba(255,207,87,.45)",background:"rgba(88,56,11,.48)",color:"#ffda88",fontWeight:1000,cursor:"pointer"}}>✎ {done ? "Modifier score et volées" : "Saisir score et volées"}</button> : null}
            <button type="button" onClick={onSimulate} disabled={!playable || !onSimulate} style={{ borderRadius: 14, padding: "12px 16px", border: "1px solid rgba(255,255,255,0.12)", background: playable ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.03)", color: playable ? "#ffcf57" : "rgba(255,255,255,0.45)", fontWeight: 950, cursor: playable ? "pointer" : "default", minWidth: 140 }}>⚡ Simuler</button>
            <button type="button" onClick={onClose} style={{ borderRadius: 14, padding: "12px 16px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.92)", fontWeight: 950, cursor: "pointer", minWidth: 110 }}>Fermer</button>
          </div>
        </div>
      </div>
    </div>
  );
}
