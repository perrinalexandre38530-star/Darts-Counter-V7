import {readX01AimedDouble} from "../lib/x01AimedDouble";
import { projectX01HistoryHighlights, historyHighlightValue, type X01HistoryHighlight } from "../lib/x01HistoryHighlights";
import { readX01RecordFinishPressure, buildX01FinishPressure, type X01FinishPressureV1, type FinishCounts, type FinishLevel, type FinishStreak } from "../lib/x01FinishPressure";
import { x01RecordPlayerColors } from "../lib/x01v3/x01PlayerColors";
import { x01MatchRecordKpis } from "../lib/x01MatchRecordKpis";
import { X01MatchAchievementPanel } from "../components/X01AchievementCards";
import { mssHitStyle } from "../components/MssDartHit";

/* FINAL TENNIS TV PATCH
- underline bars only under values
- no underline under stat labels
- neon gradient bars preserved
*/

// ============================================
// src/pages/X01End.tsx
// Fin de partie “maxi-stats” (LEG/MATCH) — colonnes = joueurs
// + RESTE TON TABLEAU tel quel
// + Ajout: overlay optionnel si params.showEnd === true (reconstruit legacy depuis les métriques)
// + NOUVEAU : support X01 V3 léger via buildLegStatsFromX01V3Summary
// + NOUVEAU : Radar "TrainingX01-like" + Historique des volées
// ============================================
import React from "react";
import { History } from "../lib/history";
import EndOfLegOverlay, { type LegacyLegResult } from "../components/EndOfLegOverlay";
import { X01RoundTable, type X01RoundSide, type X01RoundVisit } from "../components/X01RoundTable";
import ProfileAvatar from "../components/ProfileAvatar";
import { historyReportPlayer, type historyMedallionProfile } from "../lib/historyAvatarPresentation";
import { quickPartyProfileLinks } from "../lib/quickParty";
import type { Store } from "../lib/types";
import {
  buildLegStatsFromX01V3Summary,
  type LegStats,
} from "../lib/stats";
import { exportSharedMatchPack } from "../lib/backup/sharedMatch";
import { shareOrDownload } from "../lib/backup/fileExport";
import { getTeamAvatarUrl } from "../assets/teamAvatars";
import { readArchivedDoubleStats, isX01Finishable, summarizeDoubleAttempts, summarizeAimedDoubles, type buildArchivedDoubleStats } from "../lib/x01FloatingStats";
import { readX01RecordedVisits, readX01HistoryTvStats, readX01RecordedImpacts, parseRecordedX01Impact, type X01TvPlayer, type X01VerifiedCore } from "../lib/x01HistoryTvStats";
import { readX01ProMatchReport } from "../lib/x01ProMatchReport";
import { recoverX01ProReports, recoverX01Archive } from "../lib/x01ProArchiveRecovery";
import X01ProReportPanel from "../components/X01ProReportPanel";
import BackDot from "../components/BackDot";
import InfoMini from "../components/InfoMini";
import RulesModal from "../components/RulesModal";
import { x01HistoryStatLabel, x01HistoryStatLegend } from "./x01HistoryStatLabels";
import { createHistoryModeTickerResolver } from "./historyModeTicker";
import { useLangOptional } from "../contexts/LangContext";
import "../components/X01ProVisual.css";
import statsCompactFr from "../assets/x01-stats-header/stats_compact_v44_fr.webp";
import statsCompactEn from "../assets/x01-stats-header/stats_compact_v44_en.webp";
import statsWideFr from "../assets/x01-stats-header/stats_wide_v43_fr.webp";
import statsWideEn from "../assets/x01-stats-header/stats_wide_v43_en.webp";
import { EndSectionNav, AvgLegChart, DoubleDonuts, type EndSection, type AvgSeries } from "./X01EndDashboard";

/* ================================
   Types basiques
================================ */
type PlayerLite = { id: string; matchColor?: string; name?: string; avatarDataUrl?: string | null; avatarUrl?: string | null; photoUrl?: string | null; imageUrl?: string | null; medallionProfile?: ReturnType<typeof historyMedallionProfile> };

type Props = {
  store?: Store;
  go: (tab: "stats" | "x01", params?: any) => void;
  params?: {
    matchId?: string;
    resumeId?: string | null;
    rec?: any;
    showEnd?: boolean;
    from?: string;
    section?: "decisive" | "checkout";
  };
};
function hydrateX01HistoryRecord(input: any): any {
  if (!input || typeof input !== "object") return input;

  // IMPORTANT : les lignes venant de l'historique peuvent arriver sous 3 formes :
  // - header léger : summary présent mais payload absent
  // - detail History.get : payload objet complet
  // - ancien/legacy : payload string JSON/compressée déjà décodée ailleurs ou non
  // Cette fonction ne doit JAMAIS transformer une string en objet {0:"..."}, sinon X01End
  // perd summary.legacy/darts et toutes les stats tombent à 0.
  const rawPayload = (input as any).payload;
  const payload = rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload) ? rawPayload : {};

  const payloadSummary = payload.summary && typeof payload.summary === "object" ? payload.summary : {};
  const ownSummary = input.summary && typeof input.summary === "object" ? input.summary : {};
  const decodedSummary = input.decoded?.summary && typeof input.decoded.summary === "object" ? input.decoded.summary : {};

  // CRITIQUE HISTORIQUE : la carte Historique transporte souvent un summary léger
  // (header IndexedDB) qui ne contient pas les buckets 60+/100+/140+/180 ni
  // visitHistory. Le payload détaillé, lui, est la source complète. Il doit donc
  // écraser le header, pas l'inverse. Sinon "Voir stats" affiche 0 alors que le
  // résumé de fin de partie live est correct.
  const pressure = readX01RecordFinishPressure(input);
  const summary = { ...ownSummary, ...decodedSummary, ...payloadSummary, ...(pressure?{proFinishPressureV1:pressure}:{}) };

  const players =
    Array.isArray(input.players) && input.players.length
      ? input.players
      : Array.isArray(payload.players) && payload.players.length
      ? payload.players
      : Array.isArray(input.decoded?.players) && input.decoded.players.length
      ? input.decoded.players
      : Array.isArray(summary.players)
      ? summary.players
      : [];

  const firstNonEmptyArray = (...arrs: any[]) => arrs.find((a) => Array.isArray(a) && a.length > 0) || [];
  let richVisitHistory = firstNonEmptyArray(
    readX01RecordedVisits({...input,payload,summary}),
    input.visitHistory,
    input.visitsHistory,
    input.__legStats?.visits,
    ownSummary.visitHistory,
    ownSummary.visitsHistory,
    ownSummary.__legStats?.visits,
    decodedSummary.visitHistory,
    decodedSummary.visitsHistory,
    payload.visitHistory,
    payload.visitsHistory,
    payload.__legStats?.visits,
    payloadSummary.visitHistory,
    payloadSummary.visitsHistory,
    payloadSummary.__legStats?.visits,
    payload?.payload?.visitHistory,
    payload?.payload?.visitsHistory,
    payload?.payload?.summary?.visitHistory,
    payload?.payload?.summary?.visitsHistory
  );

  // If the original visits are absent, reuse the existing strict archive
  // recovery (canonical replay + verified final state), without writing History.
  if (!richVisitHistory.length) {
    try {
      const recovered = recoverX01Archive({...input,payload,summary}).data;
      if (recovered) richVisitHistory = recovered.model.legs.flatMap((leg,i) => leg.visits.map(v=>({
        playerId:v.playerId,setNo:leg.set,legInSet:leg.leg,matchLegNo:i+1,
        scoreBefore:v.before,scoreAfter:v.after,score:v.score,bust:v.bust,finish:v.finish,
        scoreInputMode:v.scoreOnly?"visit_score":undefined,
        darts:v.darts.map((d,j)=>({...d,source:v.scoreOnly?"visit_score":"recovered_replay",autoFilled:v.syntheticDartIndices?.includes(j),creditedPoints:v.creditedPoints?.[j],x01DoubleIntent:v.doubleIntent?.[j],x01AimedDouble:v.aimedDouble?.[j],x01FinishIntent:v.finishIntent?.[j]})),
      })));
    } catch { /* An incomplete archive remains unchanged. */ }
  }

  return {
    ...input,
    payload: { ...payload, summary: { ...summary, visitHistory: richVisitHistory, visitsHistory: richVisitHistory, __legStats: { ...((summary as any).__legStats || {}), visits: richVisitHistory } }, visitHistory: richVisitHistory, visitsHistory: richVisitHistory, __legStats: { ...((payload as any).__legStats || {}), visits: richVisitHistory } },
    summary: { ...summary, visitHistory: richVisitHistory, visitsHistory: richVisitHistory, __legStats: { ...((summary as any).__legStats || {}), visits: richVisitHistory } },
    players,
    visitHistory: richVisitHistory,
    visitsHistory: richVisitHistory,
    __legStats: { ...((input as any).__legStats || {}), visits: richVisitHistory },
  };
}

/* ================================
   Densité / responsive
================================ */
const D = {
  fsBody: 12,
  fsHead: 12,
  padCellV: 6,
  padCellH: 10,
  cardPad: 10,
  radius: 14,
};

const THEME_ACCENT = "var(--dc-accent, var(--accent, #f6c256))";
const THEME_ACCENT_SOFT = "color-mix(in srgb, var(--dc-accent, #f6c256) 62%, white 38%)";
const THEME_PANEL =
  "radial-gradient(130% 160% at 0% 0%, color-mix(in srgb, var(--dc-accent, #f6c256) 18%, transparent), transparent 48%), linear-gradient(180deg, rgba(10,17,26,.96), rgba(7,10,15,.985))";
const THEME_PANEL_BORDER = "color-mix(in srgb, var(--dc-accent, #f6c256) 42%, rgba(255,255,255,.10))";
const resolveEndModeTicker = createHistoryModeTickerResolver(import.meta.glob(
  "../assets/tickers/**/*.{png,webp,jpg,jpeg,svg}", { eager: true, import: "default" }
) as Record<string, string>);

const mobileDenseCss = `
@media (max-width: 420px){
  .x-end h2{ font-size:16px; }
  .x-card h3{ font-size:13px; }
  .x-table{ font-size:11px; }
  .x-th, .x-td{ padding:4px 6px; }
  .x-player-avatar{ width:28px !important; height:28px !important; }
  .x-rank-badge{ transform:scale(.86); }
  .selector button{ font-size:11px; padding:4px 8px; }
}
`;

/* ================================
   Types pour historique des volées
================================ */
type VisitRow = {
  idx: number;
  legNo: number;
  setNo?: number;
  legInSet?: number;
  playerId: string;
  darts: { v: number; mult: 0 | 1 | 2 | 3; source?: string; scoreInputMode?: string; visitScoreInput?: number | string; visitScoreSource?: string; x01DoubleIntent?: boolean; x01AimedDouble?:number|null; autoFilled?: boolean; missingAsMiss?: boolean; creditedPoints?: number }[];
  scoreBefore: number;
  scoreAfter: number;
  bust: boolean;
  finish: boolean;
  score?: number;
  scoreInputMode?: string;
  visitScoreInput?: number | string;
  reconstructedRound?: boolean;
  recordedScore?: boolean;
  dartsCount?: number;
};

function isVisitScoreInputRecord(rec: any): boolean {
  const roots = [
    rec,
    rec?.summary,
    rec?.payload,
    rec?.payload?.summary,
    rec?.resume,
    rec?.resume?.config,
    rec?.payload?.config,
    rec?.config,
    rec?.payload?.payload,
    rec?.payload?.payload?.summary,
  ].filter(Boolean);

  return roots.some((root: any) => {
    const mode = String(
      root?.scoreInputMethod ??
        root?.scoreInputMode ??
        root?.scoreInputDefaultMethod ??
        root?.inputMode ??
        ""
    ).toLowerCase();
    return (
      mode === "visit_score" ||
      mode === "score_visit" ||
      mode === "visit-score" ||
      root?.isVisitScoreInput === true ||
      root?.hideSegmentStats === true ||
      root?.statsDetailAvailable === false
    );
  });
}


function x01EndTeamPlayerIds(t: any): string[] {
  const raw = Array.isArray(t?.playerIds) ? t.playerIds : Array.isArray(t?.players) ? t.players : [];
  return raw.map((p: any) => String(typeof p === "string" ? p : (p?.id || p?.playerId || p?.profileId || p?.pid || ""))).filter(Boolean);
}

function x01EndTeamLogo(t: any): string | null {
  const explicit = t?.logoDataUrl || t?.avatarUrl || t?.avatar || t?.logo || t?.imageUrl || null;
  if (explicit) return explicit;
  const key = String(t?.id || t?.name || "").toLowerCase();
  if (key.includes("pink") || key.includes("rose")) return getTeamAvatarUrl("pink");
  if (key.includes("gold") || key.includes("or")) return getTeamAvatarUrl("gold");
  if (key.includes("blue") || key.includes("bleu")) return getTeamAvatarUrl("blue");
  if (key.includes("green") || key.includes("vert")) return getTeamAvatarUrl("green");
  return null;
}


function x01EndVisitRows(rec: any): any[] {
  const pools = [
    rec?.summary?.legacy?.visitHistory,
    rec?.summary?.legacy?.visitsHistory,
    rec?.payload?.summary?.legacy?.visitHistory,
    rec?.payload?.summary?.legacy?.visitsHistory,
    rec?.visitHistory,
    rec?.visitsHistory,
    rec?.payload?.visitHistory,
    rec?.payload?.visitsHistory,
  ];
  const found = pools.find((x) => Array.isArray(x) && x.length);
  return Array.isArray(found) ? found : [];
}

function x01EndTeamExplicitMap(rec: any, key: "teamLegsWon" | "teamSetsWon"): Record<string, number> {
  const pools = [
    rec?.[key],
    rec?.state?.[key],
    rec?.summary?.[key],
    rec?.payload?.[key],
    rec?.payload?.state?.[key],
    rec?.payload?.summary?.[key],
    rec?.payload?.summary?.state?.[key],
    rec?.resume?.state?.[key],
  ];
  const found = pools.find((x) => x && typeof x === "object" && !Array.isArray(x));
  if (!found) return {};
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [String(k), Number(v) || 0]));
}

function x01EndTeamLegWins(rec: any, teams: any[]): Record<string, number> {
  const explicit = x01EndTeamExplicitMap(rec, "teamLegsWon");
  const out: Record<string, number> = {};
  teams.forEach((t: any) => { out[String(t.id || t.name)] = Number(explicit[String(t.id || t.name)] || 0) || 0; });
  if (Object.values(out).some((v) => Number(v) > 0)) return out;

  // Fallback pour les anciennes sauvegardes sans teamLegsWon :
  // on attribue chaque leg à l'équipe qui finit avec le plus petit score restant collectif.
  // Le score affiché reste donc un vrai score de match (legs gagnés), pas les points restants.
  const visits = x01EndVisitRows(rec);
  const darts = rec?.darts || rec?.payload?.darts || rec?.decoded?.darts || rec?.resume?.darts || [];
  const start = Number(rec?.startScore || rec?.summary?.game?.startScore || rec?.payload?.config?.startScore || rec?.payload?.summary?.game?.startScore || 301) || 301;
  const byPlayer = new Map<string, string>();
  teams.forEach((t: any) => (t.playerIds || []).forEach((pid: string) => byPlayer.set(String(pid), String(t.id || t.name))));

  const grouped = new Map<number, any[]>();
  const source = Array.isArray(visits) && visits.length ? visits : (Array.isArray(darts) ? darts : []);
  source.forEach((row: any) => {
    const leg = Number(row?.matchLegNo ?? row?.legNo ?? row?.currentLeg ?? row?.legIndex ?? 1) || 1;
    if (!grouped.has(leg)) grouped.set(leg, []);
    grouped.get(leg)!.push(row);
  });

  [...grouped.entries()].sort((a,b) => a[0]-b[0]).forEach(([, rows]) => {
    const remainingByPlayer: Record<string, number> = {};
    rows.forEach((r: any) => {
      const pid = String(r?.playerId || r?.pid || r?.p || r?.profileId || "");
      if (!pid) return;
      const after = Number(r?.scoreAfter ?? r?.after ?? r?.remaining ?? r?.scoreRemaining);
      if (Number.isFinite(after)) remainingByPlayer[pid] = after;
      else {
        const before = Number(r?.scoreBefore ?? r?.before ?? start) || start;
        const score = Number(r?.score ?? r?.visitScoreInput ?? r?.v ?? 0) || 0;
        remainingByPlayer[pid] = Math.max(0, before - score);
      }
    });
    const teamTotals = teams.map((t: any) => {
      const key = String(t.id || t.name);
      const sum = (t.playerIds || []).reduce((acc: number, pid: string) => acc + (Number.isFinite(remainingByPlayer[String(pid)]) ? remainingByPlayer[String(pid)] : start), 0);
      return { key, sum };
    }).sort((a: any, b: any) => a.sum - b.sum);
    if (teamTotals.length && Number.isFinite(teamTotals[0].sum)) out[teamTotals[0].key] = (out[teamTotals[0].key] || 0) + 1;
  });
  return out;
}

function x01EndTeamSetsWon(rec: any, teams: any[]): Record<string, number> {
  const explicit = x01EndTeamExplicitMap(rec, "teamSetsWon");
  const out: Record<string, number> = {};
  teams.forEach((t: any) => { out[String(t.id || t.name)] = Number(explicit[String(t.id || t.name)] || 0) || 0; });
  return out;
}

function x01EndRawTeams(rec: any): any[] {
  const pools = [
    rec?.teams,
    rec?.game?.teams,
    rec?.summary?.teams,
    rec?.summary?.game?.teams,
    rec?.summary?.config?.teams,
    rec?.payload?.teams,
    rec?.payload?.summary?.teams,
    rec?.payload?.summary?.game?.teams,
    rec?.payload?.config?.teams,
    rec?.payload?.state?.teams,
    rec?.resume?.config?.teams,
    rec?.resume?.summary?.teams,
    rec?.decoded?.config?.teams,
  ];
  const found = pools.find((x) => Array.isArray(x) && x.length >= 2);
  return Array.isArray(found) ? found.map((t: any, idx: number) => ({ ...t, _idx: idx, playerIds: x01EndTeamPlayerIds(t) })).filter((t: any) => t.playerIds.length) : [];
}

/* ================================
   Composant principal
================================ */
export default function X01End({ go, params, store }: Props) {
  const lang = useLangOptional()?.lang ?? "fr";
  // --- Hooks toujours au même ordre ---
  const [rec, setRec] = React.useState<any | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  // cible: ne pas dépendre de rec au moment de l'initialisation
  const [chartPid, setChartPid] = React.useState<string>("");
  const [summaryTab, setSummaryTab] = React.useState<"summary" | "details">("summary");
  const [summarySection, setSummarySection] = React.useState<EndSection>((params?.section === "decisive" || params?.section === "checkout") ? "checkout" : params?.from === "history" ? "resume" : "score");

  // NEW: overlay “à la demande”
  const [overlayOpen, setOverlayOpen] = React.useState<boolean>(
    !!params?.showEnd && params?.from !== "history"
  );
  const [playersById, setPlayersById] = React.useState<
    Record<string, PlayerLite>
  >({});

  // NEW : LegStats X01 V3 reconstruit à partir du summary léger
  const [legStats, setLegStats] = React.useState<LegStats | null>(null);

  // chargement de l'enregistrement (asynchrone protégé)
  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (params?.rec) {
          const lightweight = hydrateX01HistoryRecord(params.rec);
          if (mounted) setRec(lightweight);
          const wantedFromRec =
            lightweight?.id || lightweight?.matchId || lightweight?.resumeId || params?.matchId || params?.resumeId;

          // IMPORTANT HISTORY: la carte Historique envoie souvent un header léger
          // (e) sans payload complet / visitHistory. Si on fait return ici, X01End
          // calcule depuis un objet incomplet => 60+/100+ à 0, radar vide, pas
          // d’historique des volées. On tente donc de recharger le détail IndexedDB
          // puis on fusionne : header léger + payload complet.
          if (wantedFromRec && typeof (History as any)?.get === "function") {
            try {
              const detail = await (History as any).get(wantedFromRec);
              if (detail && mounted && !(lightweight?.status === "finished" && detail?.status !== "finished")) {
                setRec(
                  hydrateX01HistoryRecord({
                    ...lightweight,
                    ...detail,
                    payload: {
                      ...(lightweight?.payload && typeof lightweight.payload === "object" ? lightweight.payload : {}),
                      ...(detail?.payload && typeof detail.payload === "object" ? detail.payload : {}),
                    },
                    summary: {
                      ...(lightweight?.summary && typeof lightweight.summary === "object" ? lightweight.summary : {}),
                      ...(detail?.summary && typeof detail.summary === "object" ? detail.summary : {}),
                      ...(detail?.payload?.summary && typeof detail.payload.summary === "object" ? detail.payload.summary : {}),
                      ...(readX01RecordFinishPressure(lightweight)?{proFinishPressureV1:readX01RecordFinishPressure(lightweight)}:{}),
                    },
                  })
                );
                return;
              }
            } catch (e) {
              console.warn("[X01End] History.get(params.rec) failed:", e);
            }
          }

          if (mounted) setRec(lightweight);
          return;
        }
        const wantedId = params?.matchId || params?.resumeId;
        if (wantedId) {
          const byId = await (History as any)?.get?.(wantedId);
          if (mounted && byId) {
            setRec(hydrateX01HistoryRecord(byId));
            return;
          }
        }
        const mem = (window as any)?.__appStore?.history as
          | any[]
          | undefined;
        if (mem?.length) {
          if (wantedId) {
            const m = mem.find((r) => r?.id === wantedId || r?.resumeId === wantedId || r?.matchId === wantedId);
            if (mounted && m) {
              setRec(hydrateX01HistoryRecord(m));
              return;
            }
          }
          const lastFin = mem.find(
            (r) => String(r?.status).toLowerCase() === "finished"
          );
          if (mounted && lastFin && !wantedId) {
            setRec(hydrateX01HistoryRecord(lastFin));
            return;
          }
        }

        // ✅ Rechargement direct / Firefox rouvert : quand X01End est restaurée
        // sans params.rec et sans mémoire runtime, il faut relire l'IndexedDB.
        // Sinon l'écran détaillé affiche un record vide / fallback à 0.
        const list = typeof (History as any)?.list === "function"
          ? await (History as any).list()
          : [];
        if (Array.isArray(list) && list.length) {
          const hit = wantedId
            ? list.find((r: any) => r?.id === wantedId || r?.resumeId === wantedId || r?.matchId === wantedId)
            : list.find((r: any) => String(r?.kind || "").toLowerCase() === "x01" && String(r?.status || "").toLowerCase() === "finished");
          if (hit) {
            const detail = hit?.id && typeof (History as any)?.get === "function"
              ? await (History as any).get(hit.id)
              : hit;
            if (mounted && detail) {
              setRec(hydrateX01HistoryRecord(detail));
              return;
            }
          }
        }

        if (mounted) setErr("Impossible de charger l'enregistrement.");
      } catch (e) {
        console.warn("[X01End] load error:", e);
        if (mounted) setErr("Erreur de chargement.");
      }
    })();

    return () => {
      mounted = false;
    };
  }, [params?.matchId, params?.rec]);

  // données dérivées — protégées quand rec est null
  const finished = normalizeStatus(rec ?? {}) === "finished";
  const when = n(rec?.updatedAt ?? rec?.createdAt ?? Date.now());
  const dateStr = new Date(when).toLocaleString();

  const players: PlayerLite[] = React.useMemo(() => {
    if (!rec) return [];
    const arr = rec.players?.length ? rec.players : rec.payload?.players || [];
    const links = { ...quickPartyProfileLinks(params?.rec), ...quickPartyProfileLinks(rec) };
    const resolved:PlayerLite[]=arr.map((p:any)=>historyReportPlayer(rec,p,store,links,params?.rec));
    const colors=x01RecordPlayerColors(rec,resolved.map(p=>p.id));
    return resolved.map(p=>({...p,matchColor:colors[p.id]}));
  }, [rec, store, params?.rec]);

  // tenir playersById synchro (évite setState dans useMemo)
  React.useEffect(() => {
    if (!players?.length) return;
    setPlayersById(Object.fromEntries(players.map((p) => [p.id, p])));
  }, [players]);

  const winnerId: string | null =
    rec?.winnerId ??
    rec?.payload?.winnerId ??
    rec?.summary?.winnerId ??
    null;
  const winnerName =
    (winnerId && (players.find((p) => p.id === winnerId)?.name || null)) ||
    null;

  // Match summary :
  // - X01 v1/v2 => kind === "x01"
  // - X01 v3 léger => kind/variant/engine === "x01_v3"
  const matchSummary = React.useMemo(
    () => normalizeX01Summary(rec?.summary, players),
    [rec?.summary, players]
  );

  const legSummary = !matchSummary ? buildSummaryFromLeg(rec) : null;

  // NEW : tentative de reconstruction LegStats X01 V3 à partir du summary léger
  React.useEffect(() => {
    if (!rec) {
      setLegStats(null);
      return;
    }

    const summary: any = rec.summary || {};
    const decoded: any = rec.decoded || rec.payload || {};

    const isX01V3 =
      summary.variant === "x01_v3" ||
      summary.engine === "x01_v3" ||
      summary.kind === "x01_v3" ||
      summary.game === "x01_v3";

    if (!isX01V3) {
      setLegStats(null);
      return;
    }

    const cfg =
      decoded.config ||
      decoded.game ||
      decoded.x01?.config ||
      decoded.x01 ||
      null;

    if (!cfg) {
      setLegStats(null);
      return;
    }

    const finalScores =
      decoded.finalScores ||
      decoded.x01?.finalScores ||
      summary.finalScores ||
      undefined;

    const leg = buildLegStatsFromX01V3Summary(summary, cfg, finalScores);
    setLegStats(leg || null);
  }, [rec]);

  const tvStats = React.useMemo(() => {
    const out = rec?.payload?.config?.outMode ?? rec?.resume?.config?.outMode ?? rec?.summary?.game?.outMode ?? rec?.summary?.outMode ?? rec?.payload?.outMode ?? rec?.config?.outMode ?? rec?.outMode;
    const knownOut = typeof out === "string" && /^(single|simple|straight|double|master)$/i.test(out);
    const mode = getX01OutMode(rec);
    return readX01HistoryTvStats(rec, players.map(p => p.id), x01EndRawTeams(rec), knownOut ? score => isX01Finishable(score, mode === "simple" ? "single" : mode) : undefined);
  }, [rec, players]);
  const recordedImpacts=React.useMemo(()=>readX01RecordedImpacts(rec),[rec]);
  const M = React.useMemo(() => {
    if (!rec) return {};
    const metrics = buildPerPlayerMetrics(rec, matchSummary || legSummary, players, legStats || undefined);
    for (const p of players) {
      const verified = tvStats.players[p.id];
      const m = metrics[p.id];
      if (!m) continue;
      if (verified?.core) { applyVerifiedX01Core(m, verified.core, false); m.first9=verified.first9Average; }
      if(recordedImpacts[p.id])applyRecordedImpacts(m,recordedImpacts[p.id]);
      if (verified?.wonLegs != null) m.legsWon = verified.wonLegs;
      else m.legsWon = archivedMatchLegTotal(rec, p.id, players.map(x=>x.id), x01EndRawTeams(rec));
      if (verified?.wonSets != null) m.setsWon = verified.wonSets;
      else m.setsWon = archivedMatchSets(rec,p.id,x01EndRawTeams(rec));
    }
    return metrics;
  }, [rec, matchSummary, legSummary, players, legStats, tvStats, recordedImpacts]);
  const has = detectAvailability(M);
  const hideDetailedHitStats = isVisitScoreInputRecord(rec) && !Object.values(recordedImpacts).some(v=>(v.observedImpacts??0)>0);

  const teamsForOverlay = React.useMemo(() => {
    const rawTeams = x01EndRawTeams(rec);
    if (rawTeams.length < 2) return null;
    const playerById = Object.fromEntries(players.map((p: any) => [String(p.id), p]));
    return rawTeams.map((t: any) => {
      const members = t.playerIds.map((pid: string) => {
        const p = playerById[pid];
        const mm = (M as any)?.[pid] || {};
        const pts = Number(mm.points || 0) || 0;
        const darts = Number(mm.darts || 0) || 0;
        const visits = Number(mm.visits || 0) || 0;
        const remaining = mm.remaining;
        return p
          ? { id: p.id, name: p.name, avatar: p.avatarDataUrl || p.avatarUrl || null, points: pts, darts, visits, remaining }
          : { id: pid, name: pid, points: pts, darts, visits, remaining };
      }).sort((a: any, b: any) => Number(b.points || 0) - Number(a.points || 0));
      const totalPoints = members.reduce((acc: number, m: any) => acc + Number(m.points || 0), 0);
      const totalDarts = members.reduce((acc: number, m: any) => acc + Number(m.darts || 0), 0);
      const totalVisits = members.reduce((acc: number, m: any) => acc + Number(m.visits || 0), 0);
      const remainingTotal = members[0]?.remaining;
      const legsWon = M[t.playerIds[0]]?.legsWon;
      const setsWon = M[t.playerIds[0]]?.setsWon;
      const avg3 = totalDarts > 0 ? (totalPoints / totalDarts) * 3 : 0;
      return { ...t, players: members, avatarUrl: x01EndTeamLogo(t), score: legsWon, matchScore: legsWon, legsWon, setsWon, totalPoints, totalDarts, totalVisits, remainingTotal, avg3 };
    }).sort((a:any,b:any)=>Number(b.legsWon||0)-Number(a.legsWon||0) || Number(a.remainingTotal||0)-Number(b.remainingTotal||0) || Number(a._idx||0)-Number(b._idx||0));
  }, [rec, players, M, winnerId, tvStats]);

  const resumeId =
    params?.resumeId ?? rec?.resumeId ?? rec?.payload?.resumeId ?? null;

  // garder chartPid cohérent avec la liste des joueurs dès qu'elle change
  React.useEffect(() => {
    if (!players.length) return;
    setChartPid((prev) =>
      players.find((p) => p.id === prev) ? prev : players[0]?.id || ""
    );
  }, [players]);

  // Read-only recap adapter. No state update here: old archives may rebuild M
  // on every render, so an effect writing state would cause a render loop.
  const overlayResult = React.useMemo(() => {
    if (!players.length || !rec) return null;

    const ids = players.map((p) => p.id);
    const zmap = () => Object.fromEntries(ids.map((id) => [id, 0]));
    const remaining = zmap();
    const darts = zmap();
    const visits = zmap();
    const avg3 = zmap();
    const bestVisit = zmap();
    const bestCheckout = zmap();
    const h60 = zmap();
    const h100 = zmap();
    const h140 = zmap();
    const h180 = zmap();
    const miss = zmap();
    const bust = zmap();
    const dbull = zmap();
    const missPct = zmap();
    const bustPct = zmap();
    const dbullPct = zmap();
    const doubles = zmap();
    const triples = zmap();
    const bulls = zmap();

    for (const id of ids) {
      const m = M[id];
      if (!m) continue;
      darts[id] = n(m.darts, 0);
      visits[id] = n(
        m.visits,
        darts[id] ? Math.ceil(darts[id] / 3) : 0
      );
      avg3[id] = Math.round(n(m.avg3, 0) * 100) / 100;
      bestVisit[id] = n(m.bestVisit, 0);
      bestCheckout[id] = n(m.bestCO, 0);

      h60[id] = n(m.t60, 0);
      h100[id] = n(m.t100, 0);
      h140[id] = n(m.t140, 0);
      h180[id] = n(m.t180, 0);

      miss[id] = n(m.misses, 0);
      bust[id] = n(m.busts, 0);
      dbull[id] = n(m.dbulls, 0);

      missPct[id] = darts[id]
        ? Math.round((miss[id] / darts[id]) * 1000) / 10
        : 0;
      bustPct[id] = visits[id]
        ? Math.round((bust[id] / visits[id]) * 1000) / 10
        : 0;
      dbullPct[id] = darts[id]
        ? Math.round((dbull[id] / darts[id]) * 1000) / 10
        : 0;

      doubles[id] = n(m.doubles, 0);
      triples[id] = n(m.triples, 0);
      bulls[id] = n(m.bulls, 0);

      // Score restant réel : seul le vainqueur finit à 0.
      // Le perdant doit garder son score final ; si un payload historique l'a écrasé à 0,
      // on recalcule depuis les points marqués (ex. 301 - 286 = 15).
      remaining[id] = m.remaining ?? 0;
    }

    const explicitOrder = readExplicitX01RankingOrder(rec, ids);
    const order = explicitOrder.length
      ? explicitOrder
      : [...ids].sort((a, b) => {
          const az = remaining[a] === 0,
            bz = remaining[b] === 0;
          if (az && !bz) return -1;
          if (!az && bz) return 1;

          // En X01, le classement de fin de manche doit suivre le score restant
          // croissant : 0, 35, 45, 91, 106...
          // L'ancien fallback triait les perdants à la moyenne, ce qui inversait
          // Ninja/Chevroute ou Jess/Jems selon les stats.
          const ar = Number.isFinite(Number(remaining[a])) ? Number(remaining[a]) : Number.POSITIVE_INFINITY;
          const br = Number.isFinite(Number(remaining[b])) ? Number(remaining[b]) : Number.POSITIVE_INFINITY;
          if (ar !== br) return ar - br;

          return (avg3[b] ?? 0) - (avg3[a] ?? 0);
        });

    return {
      legNo: 1,
      winnerId: winnerId ?? "",
      order,
      finishedAt: rec.updatedAt ?? Date.now(),
      remaining,
      darts,
      visits,
      avg3,
      bestVisit,
      bestCheckout,
      h60,
      h100,
      h140,
      h180,
      miss,
      missPct,
      bust,
      bustPct,
      dbull,
      dbullPct,
      doubles,
      triples,
      bulls,
      points: Object.fromEntries(ids.map(id=>[id,M[id]?.points ?? 0])),
      coAtt: Object.fromEntries(ids.map(id=>[id,M[id]?.coAtt ?? 0])),
      coHits: Object.fromEntries(ids.map(id=>[id,M[id]?.coHits ?? 0])),
    };
  }, [players, M, rec, winnerId]);

  // Historique des volées — priorité à legStats / __legStats
  const visits: VisitRow[] = React.useMemo(
    () =>
      buildVisitHistory(
        rec,
        players,
        legStats || rec?.payload?.__legStats || rec?.__legStats || null
      ),
    [rec, players, legStats]
  );

  const isMatchDetailsMode = React.useMemo(
    () => isX01MatchWithDetails(rec, visits),
    [rec, visits]
  );

  const legBreakdown = React.useMemo(
    () => buildLegBreakdown(rec, players, visits),
    [rec, players, visits]
  );

  React.useEffect(() => {
    if (!isMatchDetailsMode && summaryTab !== "summary") {
      setSummaryTab("summary");
    }
  }, [isMatchDetailsMode, summaryTab]);

  const shareMatchId = (params?.matchId || (rec as any)?.id || (rec as any)?.matchId) as string | undefined;

  async function handleShareMatch() {
    if (!shareMatchId) return;
    try {
      const pack = await exportSharedMatchPack(shareMatchId);
      await shareOrDownload(pack, "dc_match_share.json", "Partie Darts Counter");
    } catch (e) {
      console.warn("share match failed", e);
    }
  }

  // Recover missing PRO reports in memory only, from the hydrated archive.
  const savedProReport = readX01ProMatchReport(rec?.payload?.summary?.proMatchReportV1 ?? rec?.summary?.proMatchReportV1);
  const savedDoubles = readArchivedDoubleStats(rec?.payload?.summary?.proDoubleStatsV1 ?? rec?.summary?.proDoubleStatsV1 ?? rec?.decoded?.summary?.proDoubleStatsV1 ?? rec?.compact?.d?.xd);
  const savedPressure = readX01RecordFinishPressure(rec);
  const recoveredPro = React.useMemo(() => {
    if (!rec) return undefined;
    try { return recoverX01ProReports(rec,summarySection==="report"); }
    catch (error) { console.warn('[X01] historical PRO recovery', error); return undefined; }
  }, [rec,summarySection==="report"]);

  const highlights=React.useMemo(()=>projectX01HistoryHighlights(rec),[rec]);
  // --- Rendus (aucun hook après ceci) ---
  if (err)
    return (
      <Shell go={go} title="Fin de partie">
        <Notice>{err}</Notice>
      </Shell>
    );
  if (!rec)
    return (
      <Shell go={go}>
        <Notice>Chargement…</Notice>
      </Shell>
    );

  const chartPlayer = players.find((p) => p.id === chartPid);
  const chartMetrics = chartPlayer
    ? M[chartPlayer.id] || emptyMetrics(chartPlayer)
    : null;

  const getFinalRankTuple = (p: PlayerLite): [number, number, number, number, string] => {
    const m = M[p.id] || emptyMetrics(p);
    const remaining = m.remaining;
    const setsWon = n(m.setsWon ?? (winnerId && p.id === winnerId ? 1 : 0), 0);
    const legsWon = n(m.legsWon ?? (winnerId && p.id === winnerId ? 1 : 0), 0);
    const safeRemaining = remaining == null ? Number.MAX_SAFE_INTEGER : n(remaining, Number.MAX_SAFE_INTEGER);
    return [-setsWon, -legsWon, safeRemaining, -n(m.avg3, 0), String(p.name || "")];
  };

  const rankedPlayers = [...players].sort((a, b) => {
    if(!tvStats.teams&&winnerId&&a.id===winnerId&&b.id!==winnerId)return -1;
    if(!tvStats.teams&&winnerId&&b.id===winnerId&&a.id!==winnerId)return 1;
    const ta = getFinalRankTuple(a);
    const tb = getFinalRankTuple(b);
    for (let i = 0; i < ta.length; i++) {
      const av = ta[i] as any;
      const bv = tb[i] as any;
      if (av < bv) return -1;
      if (av > bv) return 1;
    }
    return 0;
  });

  const headerTicker = resolveEndModeTicker(rec, "darts", lang);

  const customHeader = (
    <header className="x01-end-match-header" data-mss-page-header="1">
      {headerTicker ? <img className="x01-end-header-ticker" src={headerTicker} alt="" aria-hidden="true" decoding="async" /> : null}
        <div className="x01-end-header-actions">
          <BackDot onClick={() => go("stats", { tab: "history" })} size={36} title="Retour à la page précédente" color={THEME_ACCENT} glow={`color-mix(in srgb, ${THEME_ACCENT} 55%, transparent)`} />
          {shareMatchId ? (
            <BackDot
              onClick={handleShareMatch}
              size={36}
              title="Partager la partie"
              color={THEME_ACCENT}
              glow={`color-mix(in srgb, ${THEME_ACCENT} 55%, transparent)`}
              icon={<ShareIcon width={18} height={18} focusable="false" />}
            />
          ) : null}
        </div>
      <div className="x01-end-header-players" aria-label={modeTitleFromRec(rec)}>
        {!headerTicker && <span className="x01-end-header-mode">{modeTitleFromRec(rec)}</span>}
            {rankedPlayers.map((player) => {
              const isWinner = player.id === winnerId;
              return (
                <div key={player.id} style={{ position: "relative", display: "inline-flex" }}>
                  <AvatarBubble player={player} crowned={isWinner} size={40} />
                  {isWinner ? (
                    <span
                      style={{
                        position: "absolute",
                        right: -3,
                        bottom: -3,
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: "linear-gradient(180deg,#ffe58a,#ffb300)",
                        color: "#17130a",
                        boxShadow: "0 0 10px color-mix(in srgb, var(--dc-accent, #f6c256) 32%, transparent)",
                        border: "1px solid rgba(0,0,0,.25)",
                      }}
                    >
                      <Trophy width={10} height={10} />
                    </span>
                  ) : null}
                </div>
              );
            })}
      </div>
      <div className="x01-end-header-right">
        {/* The existing AwenaOverlay portals its real launcher here. */}
        <div id="mss-x01-end-awena-slot" className="x01-end-awena-slot" />
        <time className="x01-end-header-date">{dateStr}</time>
      </div>
    </header>
  );

  /* ========= Tableaux COL-MAJOR (colonnes = joueurs) ========= */
  const cols = rankedPlayers.map((p, idx) => ({
    key: p.id,
    title: p.name || "—",
    player: p,
    rank: idx + 1,
    // Cumulative tables must not repeat the last leg's remaining score under each avatar.
    // The verified match average is displayed in the dedicated row below.
  }));

  const tv = (m: PlayerMetrics): X01TvPlayer => tvStats.players[m.id] || {};
  const tvValue = (value: number | undefined, decimals = 0) => value == null || !Number.isFinite(value) ? "—" : value.toFixed(decimals);
  const matchTvRows: RowDef[] = [
    { label: tvStats.teams ? "Legs gagnés · équipe %" : "Legs gagnés %", get: m => tv(m).winRate == null ? "—" : `${tvValue(tv(m).winRate, 1)} %` },
    { label: "Meilleure série de legs gagnés", get: m => tvValue(tv(m).longestWinStreak) },
    {label:tvStats.teams?"Série de legs actuelle · équipe":"Série de legs actuelle",get:(m:PlayerMetrics)=>{const team=teamsForOverlay?.find(t=>t.playerIds.includes(m.id));return streakValue(pressureRow(finishPressure,team?`team:${team.id}`:m.id)?.streaks?.legs,"current");},comparison:"confirmedHigh"},
    ...(!tvStats.teams && players.length === 2 ? [
      { label: "Hold · départ gagné", get: (m: PlayerMetrics) => tvValue(tv(m).holds) },
      { label: "Hold %", get: (m: PlayerMetrics) => tv(m).holdRate == null ? "—" : `${tvValue(tv(m).holdRate, 1)} %` },
      { label: "Break · départ adverse gagné", get: (m: PlayerMetrics) => tvValue(tv(m).breaks) },
      { label: "Break %", get: (m: PlayerMetrics) => tv(m).breakRate == null ? "—" : `${tvValue(tv(m).breakRate, 1)} %` },
    ] : []),
  ];
  const volumeTvRows: RowDef[] = [
    { label: "First 9 · AVG3D", get: m => tv(m).first9Average == null ? (m.first9==null?"—":tvValue(m.first9,2)+"*") : tvValue(tv(m).first9Average, 2) + (tv(m).estimatedOpening ? "*" : "") },
    { label: "Best First 9 · points", get: m => tv(m).bestFirst9 == null ? "—" : tvValue(tv(m).bestFirst9) + (tv(m).estimatedOpening ? "*" : "") },
    { label: "Legs avec First 9", comparison: "none", get: m => tvValue(tv(m).openingLegs) },
    { label: "Meilleur AVG3D · leg confirmé", get: m => tvValue(tv(m).bestLegAverage, 2) },
    { label: "AVG3D · legs perdus", get: m => tvValue(tv(m).lostLegAverage, 2) },
    { label: "AVG3D · scoring", get: m => tvValue(tv(m).scoringAverage, 2) },
    { label: "AVG3D · finition", get: m => tvValue(tv(m).finishAverage, 2) },
    ...(!tvStats.teams ? [
      { label: "Meilleure descente · fl.", comparison: "low" as const, get: (m: PlayerMetrics) => tvValue(tv(m).bestWinningDarts) },
      { label: "Moy. fl. / leg gagné", comparison: "low" as const, get: (m: PlayerMetrics) => tvValue(tv(m).averageWinningDarts, 2) },
      { label: "Legs gagnés · fl. confirmées", comparison: "none" as const, get: (m: PlayerMetrics) => tvValue(tv(m).exactWinningLegs) },
    ] : []),
  ];
  const setNumbers = [...new Set(Object.values(tvStats.players as Record<string, X01TvPlayer>).flatMap(p => Object.keys(p.first9BySet || {}).map(Number)))].sort((a,b)=>a-b);
  const legNumbers = Array.from({length:tvStats.complete ? tvStats.legs : 0}, (_,i)=>i);
  const proMatchReport = recoveredPro?.report?.report.charts?.length ? recoveredPro.report : savedProReport?.report.details?.some(d=>d.title==='DOUBLES VISÉS — TOUS') ? savedProReport : recoveredPro?.report ?? savedProReport;
  const finishPressure = recoveredPro?.pressure?.complete && (!savedPressure?.complete || !savedPressure.rows.every(r=>!!r.streaks&&!!r.doubleFinishes)) ? recoveredPro.pressure : savedPressure ?? recoveredPro?.pressure;
  const showDecisive = String(rec?.kind ?? rec?.mode ?? "x01").toLowerCase() === "x01";
  const checkoutProRows=showDecisive?finishRows(finishPressure,"checkout"):[];
  const doubleProRows=showDecisive?finishRows(finishPressure,"doubles"):[];
  const archiveDoubleStats: ReturnType<typeof buildArchivedDoubleStats> =
    savedDoubles?.players.every(p=>p.aimed) ? savedDoubles : recoveredPro?.doubles ?? savedDoubles;
  const archivedDoubles = archiveDoubleStats?.version === 1 && Array.isArray(archiveDoubleStats.players)
    ? archiveDoubleStats.players.filter(row=>row && typeof row.id === "string") : [];
  const archivedDoubleById = new Map(archivedDoubles.map(row=>[row.id,row]));
  const archivedDoubleValue = (id:string,key:'attempts'|'successes'|'unknown'|'scoreOnly'|'rate') => {
    const value = archivedDoubleById.get(id)?.[key];
    return typeof value !== "number" || !Number.isFinite(value) ? '—' : key==='rate' ? `${value.toFixed(1)} %` : String(value);
  };

  const teamAimRows = collectiveAimRows(teamsForOverlay, id=>archivedDoubleById.get(id)?.aimed, !!archiveDoubleStats?.incomplete);
  const avgSeries: AvgSeries[] = cols.map(c=>({id:c.key,name:c.title,color:c.player?.matchColor,values:tvStats.players[c.key]?.legAverages||[]}));
  const summarySections: EndSection[] = ["resume","score","volumes","power","impacts","doubles","checkout","evolution"];
  if (!hideDetailedHitStats && chartMetrics) summarySections.push("radar");
  if (proMatchReport || (rec?.kind === "x01" && rec?.status === "finished")) summarySections.push("report");
  if (visits.length) { summarySections.push("visits"); summarySections.push("rounds"); }
  const visibleSection = summarySections.includes(summarySection) ? summarySection : "score";
  // Match scoreboard: teams have one shared result, never a sum of member scores.
  const boardSides = teamsForOverlay?.length ? teamsForOverlay.map(t=>({id:String(t.id),name:t.name,color:t.color||THEME_ACCENT,ids:t.playerIds as string[],avatar:{id:String(t.id),name:t.name,avatarDataUrl:x01EndTeamLogo(t),matchColor:t.color} as PlayerLite,sets:t.setsWon,legs:t.legsWon})) : rankedPlayers.map(p=>({id:p.id,name:p.name||"—",color:p.matchColor||THEME_ACCENT,ids:[p.id],avatar:p,sets:M[p.id]?.setsWon,legs:M[p.id]?.legsWon}));
  const knownSets = tvStats.complete && tvStats.legSnapshots.every(l=>l.set!=null) ? [...new Set(tvStats.legSnapshots.map(l=>l.set!))].sort((a,b)=>a-b) : [];
  const boardRows = [
    {label:"SETS",color:"#f6c256",value:(side:typeof boardSides[number])=>tvValue(side.sets)},
    {label:"LEGS",color:"#65ddec",value:(side:typeof boardSides[number])=>tvValue(side.legs)},
    {label:"Reste moyen",color:"#c8ccd5",value:(side:typeof boardSides[number])=>tvValue(tvStats.players[side.ids[0]||""]?.remainingAverage,2)},
    ...knownSets.map(set=>({label:"Set "+set,color:"#b9bdc7",value:(side:typeof boardSides[number])=>String(tvStats.legSnapshots.filter(l=>l.set===set&&side.ids.includes(l.winnerId)).length)})),
  ];
  const matchScoreboard = <div style={{marginBottom:10,borderRadius:10,overflow:"auto",border:"1px solid rgba(255,255,255,.07)",background:"linear-gradient(180deg,rgba(28,28,32,.65),rgba(18,18,20,.65))"}}>
    <table aria-label="Scoreboard du match" style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed",minWidth:Math.max(230,90+boardSides.length*68)}}>
      <thead><tr><th style={{width:84}}/><>{boardSides.map(side=><th key={side.id} style={{padding:"9px 3px",color:side.color,fontSize:12}}><div style={{display:"grid",justifyItems:"center",gap:4}}><AvatarBubble player={side.avatar} crowned={side.ids.includes(winnerId||"")} size={36}/><span style={{maxWidth:"100%",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{side.name}</span></div></th>)}</></tr></thead>
      <tbody>{boardRows.map((row,i)=><tr key={row.label} style={{borderTop:i===3?"2px solid rgba(255,255,255,.14)":"1px solid rgba(255,255,255,.07)",background:i%2?"rgba(255,255,255,.025)":undefined}}><th scope="row" style={{padding:"7px 5px",fontSize:11,color:row.color,textAlign:"left"}}>{row.label}</th>{boardSides.map(side=><td key={side.id} style={{textAlign:"center",color:side.color,fontWeight:900,fontVariantNumeric:"tabular-nums",fontSize:i<2?19:13,padding:"6px 2px"}}>{row.value(side)}</td>)}</tr>)}</tbody>
    </table>
    {!knownSets.length&&<div style={{fontSize:11,opacity:.65,padding:"5px 8px"}}>Détail des sets indisponible.</div>}
  </div>;
  const recordsContent = visibleSection === "resume" ? <X01MatchAchievementPanel players={players} records={x01MatchRecordKpis(players.map(p=>p.id),highlights.saved,highlights,tvStats)}/> : null;

  const tableStyle: React.CSSProperties = {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: D.fsBody,
  };

  return (
    <Shell
      go={go}
      title={
        ((rec?.kind === "x01" || rec?.kind === "leg"
          ? "LEG"
          : String(rec?.kind || "Fin").toUpperCase()) +
          " — " +
          dateStr) as string
      }
      canResume={!!resumeId && !finished}
      resumeId={resumeId}
      header={customHeader}
      legendSetNumbers={setNumbers}
    >
      <style dangerouslySetInnerHTML={{ __html: mobileDenseCss }} />

      {!matchSummary && legSummary ? (
        <InfoCard>
          <b>Résumé (manche)</b> — reconstruit depuis les statistiques de la
          manche.
        </InfoCard>
      ) : null}

      {isMatchDetailsMode ? (
        <SummaryDetailsTabs value={summaryTab} onChange={setSummaryTab} />
      ) : null}

      {summaryTab === "summary" ? (
        <>
          <EndSectionNav active={visibleSection} available={summarySections} onChange={setSummarySection} />
          <section className="x01-end-section-content" key={visibleSection} aria-label="Statistiques du match">
      {visibleSection === "resume" && <>
      {overlayResult ? <EndOfLegOverlay open embedded summaryScope="match" matchColors={Object.fromEntries(players.map(p=>[p.id,p.matchColor||THEME_ACCENT]))} recordsContent={recordsContent} matchScoreboard={matchScoreboard} result={overlayResult} playersById={playersById as any} teams={teamsForOverlay as any} visitHistory={visits} onClose={() => {}} /> : <><InfoCard>Résumé indisponible.</InfoCard>{recordsContent}</>}
      </>}
      {visibleSection === "score" && <>
      

      {teamsForOverlay && teamsForOverlay.length >= 2 ? (
        <Panel title="Score collectif équipes — legs gagnés">
          <div style={{ display: "grid", gap: 8 }}>
            {teamsForOverlay.map((t: any, idx: number) => {
              const color = t.color || (Number(t.score) === 0 ? "#7fe2a9" : THEME_ACCENT);
              const logo = x01EndTeamLogo(t);
              return (
                <div key={t.id || t.name || idx} style={{ border: `1px solid ${color}66`, borderRadius: 14, padding: 8, background: Number(t.score) === 0 ? "radial-gradient(circle at 0% 0%, rgba(127,226,169,.18), rgba(255,255,255,.035))" : "rgba(255,255,255,.035)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "34px 1fr auto", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 34, height: 34, borderRadius: "50%", overflow: "hidden", border: `2px solid ${color}`, display: "grid", placeItems: "center", background: "rgba(255,255,255,.08)", fontWeight: 1000, color }}>
                      {logo ? <img src={logo} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : String(t.name || "T").slice(0,2).toUpperCase()}
                    </div>
                    <div style={{ fontWeight: 1000, color }}>{t.name || `Équipe ${idx + 1}`}</div>
                    <div style={{ fontWeight: 1000, color, fontSize: 18 }}>{f0(t.score)}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7, paddingLeft: 42 }}>
                    {(t.players || []).map((m: any) => {
                      const mm = (M as any)?.[m.id] || {};
                      const pts = Number(mm.points || 0);
                      return <span key={m.id} style={{ fontSize: 11, fontWeight: 900, color: players.find(p=>p.id===m.id)?.matchColor||color }}>{m.name} <span style={{ color:players.find(p=>p.id===m.id)?.matchColor||color }}>+{Math.round(pts)} pts</span></span>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}

      <CardTable title={teamsForOverlay && teamsForOverlay.length >= 2 ? "Stats joueurs — score restant collectif" : "Score du match"}>
        <TableColMajor
          columns={cols}
          rowGroups={[{ rows: [
            { label: "Sets remportés", get: (m) => f0(m.setsWon) },
            { label: "Legs remportées", get: (m) => f0(m.legsWon) },
            { label: "Score restant moyen", comparison: "low", get: m => tvValue(tv(m).remainingAverage, 2) },
            ...matchTvRows,
          ] }]}
          dataMap={M}
          tableStyle={tableStyle}
        />
      </CardTable>

      </>}
      {visibleSection === "volumes" && <>
      {/* ===== 1) VOLUMES (lignes) ===== */}

      <CardTable title="Volumes">
        <TableColMajor
          columns={cols}
          rowGroups={[
            {
              rows: [
                { label: "AVG3D", get: (m) => f2(m.avg3) },
                { label: "Avg/1D", get: (m) => f2(m.avg1) },
                ...volumeTvRows,
                { label: hideDetailedHitStats ? "Best score" : "Best visit", get: (m) => f0(m.bestVisit) },
                { label: "Best CO", get: (m) => f0(m.bestCO) },
                { label: "Darts", get: (m) => f0(m.darts) },
                { label: hideDetailedHitStats ? "Scores saisis" : "Visits", get: (m) => f0(m.visits) },
                { label: "Points", get: (m) => f0(m.points) },
                {
                  label: "Score/visit",
                  get: (m) =>
                    m.visits > 0
                      ? f2(m.points / m.visits)
                      : "—",
                },
                ...(has.dartsToFinish
                  ? [
                      {
                        label: "Darts→CO",
                        get: (m) =>
                          m.dartsToFinish != null
                            ? f0(m.dartsToFinish)
                            : "—",
                      },
                    ]
                  : []),
                ...(has.highestNonCO
                  ? [
                      {
                        label: "Hi non-CO",
                        get: (m) =>
                          m.highestNonCO != null
                            ? f0(m.highestNonCO)
                            : "—",
                      },
                    ]
                  : []),
                ...(!tvStats.teams ? winningLegRows(tvStats.players) : []),
              ],
            },
          ]}
          dataMap={M}
          tableStyle={tableStyle}
        />
        {setNumbers.length > 1 && <details style={{marginTop:8}}><summary style={{cursor:"pointer",color:THEME_ACCENT,fontSize:12,fontWeight:800}}>First 9 par set · départs confirmés</summary>
          <TableColMajor columns={cols} dataMap={M} tableStyle={tableStyle} rowGroups={[{rows:setNumbers.map(set=>({label:`Set ${set} · First 9`,get:m=>tvValue(tv(m).first9BySet?.[set],2)}))}]} />
        </details>}
      </CardTable>

      </>}
      {visibleSection === "power" && <>
      {/* ===== 2) POWER SCORING ===== */}
      <CardTable title="Power scoring">
        <TableColMajor
          columns={cols}
          rowGroups={[
            {
              rows: [
                { label: "60–99", get: (m) => f0(m.t60) },
                { label: "100–139 · Tons", get: (m) => f0(m.t100) },
                { label: "140–179", get: (m) => f0(m.t140) },
                { label: "180", get: (m) => f0(m.t180) },
                ...highlightRows(highlights,m=>tvStats.complete,m=>M[m.id]?.impactsComplete===true).filter(r=>r.label!=="BIG FISH · 170"),

                {
                  label: "Total 100+ (inclusif)",
                  get: m => tvValue(tv(m).total100),
                },
                { label: "Régularité · écart-type (3 fl. confirmées)", comparison: "low", get: m => tvValue(tv(m).visitDeviation, 2) },
                ...(!tvStats.teams ? ([9,12,15,18] as const).map(limit=>({label:`Legs gagnés ≤ ${limit} fl.`,get:(m:PlayerMetrics)=>tvValue(tv(m)[`legs${limit}`])})) : []),
              ],
            },
          ]}
          dataMap={M}
          tableStyle={tableStyle}
        />
      </CardTable>

      </>}
      {visibleSection === "impacts" && <>
      {/* ===== 4) DARTS / IMPACTS / RATES — bloc fusionné ===== */}
      {hideDetailedHitStats ? (
        <InfoCard>
          <b>Mode score saisi</b> — le détail par fléchette n'est pas disponible. Les colonnes S/D/T, Bull détaillé et les radars par segment sont donc masqués.
        </InfoCard>
      ) : null}
      <CardTable title="Darts / impacts / précision">
        <TableColMajor
          columns={cols}
          rowGroups={[
            {
              rows: hideDetailedHitStats
                ? [
                    { label: "Darts", get: (m) => f0(m.darts) },
                    { label: "Bust", get: (m) => f0(m.busts) },
                    { label: "Bust %", get: (m) => pct(m.visits > 0 && m.busts != null ? (m.busts / m.visits) * 100 : undefined) },
                  ]
                : [
                    { label: "Darts", get: (m) => f0(m.darts) },
                    { label: "Miss hits", get: (m) => hitCount(m,m.misses) },
                    { label: "Miss %", get: (m) => pct(m.impactsComplete!==false && m.darts > 0 && m.misses != null ? (m.misses / m.darts) * 100 : undefined) },
                    { label: "Singles hits", get: (m) => hitCount(m,m.singles) },
                    { label: "Singles %", get: (m) => pct(m.darts > 0 && m.singles != null ? (m.singles / m.darts) * 100 : undefined) },
                    { label: "Double hits", get: (m) => hitCount(m,m.doubles) },
                    { label: "Dbl %", get: (m) => pct(m.doublePct) },
                    { label: "Triples hits", get: (m) => hitCount(m,m.triples) },
                    { label: "Trpl %", get: (m) => pct(m.triplePct) },
                    { label: "Bull 25 hits", get: (m) => hitCount(m,m.bulls) },
                    { label: "Bull 25 %", get: (m) => pct(m.bullPct) },
                    { label: "DBull 50 hits", get: (m) => hitCount(m,m.dbulls) },
                    { label: "DBull 50 %", get: (m) => pct(m.dbullPct) },
                    { label: "Bust", get: (m) => f0(m.busts) },
                    { label: "Bust %", get: (m) => pct(m.visits > 0 && m.busts != null ? (m.busts / m.visits) * 100 : undefined) },
                  ],
            },
          ]}
          dataMap={M}
          tableStyle={tableStyle}
        />
      </CardTable>

      </>}
      {visibleSection === "doubles" && <>
      {/* PRO: separate from legacy checkout-opportunity aggregates. */}
      {archivedDoubles.length>0 || doubleProRows.length>0 ? <CardTable title="Doubles de finition — PRO">
        <TableColMajor columns={cols} dataMap={M} tableStyle={tableStyle} rowGroups={[{rows:[
          {label:"Tentatives doubles",comparison:"high",get:m=>archivedDoubleValue(m.id,'attempts')},
          {label:"Doubles réussis",get:m=>archivedDoubleValue(m.id,'successes')},
          {label:"Tentatives non qualifiées",comparison:"none",get:m=>archivedDoubleValue(m.id,'unknown')},
          {label:"Volées score total / saisie",comparison:"none",get:m=>archivedDoubleValue(m.id,'scoreOnly')},
          {label:"Réussite doubles",comparison:archivedDoubles.length===cols.length && archivedDoubles.every(row=>typeof row.rate==="number" && Number.isFinite(row.rate))?"high":"none",get:m=>archivedDoubleValue(m.id,'rate')},
          ...playerAimRows(id=>archivedDoubleById.get(id)?.aimed),
          ...doubleProRows,
        ]}]} />
        <button type="button" style={{...btn(),marginBottom:5}} onClick={()=>{void shareOrDownload({version:1,kind:'x01_pro_doubles',matchId:rec?.id??rec?.matchId,complete:!archiveDoubleStats?.incomplete,players:archivedDoubles.map(row=>({...row,name:cols.find(c=>c.key===row.id)?.title??row.id}))},'MSS_X01_Doubles_PRO.json','X01 — Doubles PRO').catch(err=>{console.warn('[X01] Export doubles PRO',err);window.alert('Export indisponible.');});}}>Exporter les doubles · JSON</button>
        <DoubleDonuts players={cols.map(c=>({id:c.key,name:c.title,color:c.player?.matchColor,stats:archivedDoubleById.get(c.key)}))} />
      </CardTable> : <InfoCard>Données de finition PRO indisponibles pour cette partie.</InfoCard>}
      {showDecisive&&<TeamFinishTable pressure={finishPressure} teams={teamsForOverlay} rows={[...doubleProRows,...teamAimRows]} title="Doubles · équipes" tableStyle={tableStyle}/>} 

      </>}
      {visibleSection === "checkout" && <>
      {/* ===== 3) CHECKOUT ===== */}
      

      <CardTable title="Checkout">
        <TableColMajor
          columns={cols}
          rowGroups={[
            {
              rows: [
                { label: "Best CO", get: (m) => f0(m.bestCO) },
                { label: "Checkout moyen", get: m => tvValue(tv(m).averageCheckout, 2) },
                { label: "Checkouts 100+", get: m => tvValue(tv(m).checkouts100) },
                { label: "Sorties / occasions", comparison: "none", get: m => { const t=tv(m);return t.checkoutVisits==null||t.checkoutSuccesses==null?"—":`${t.checkoutSuccesses}/${t.checkoutVisits}`; } },
                { label: "Réussite · volées de sortie", get: m => { const t=tv(m);return t.checkoutVisits&&t.checkoutSuccesses!=null?`${tvValue(100*t.checkoutSuccesses/t.checkoutVisits, 1)} %`:"—"; } },
                ...(players.length>1 ? [
                  { label: "Sorties sous pression", comparison: "none" as const, get: (m:PlayerMetrics) => {const t=tv(m);return t.pressureAttempts==null||t.pressureCheckouts==null?"—":`${t.pressureCheckouts}/${t.pressureAttempts}`;} },
                  { label: "Réussite sous pression %", get: (m:PlayerMetrics) => tv(m).pressureRate==null?"—":`${tvValue(tv(m).pressureRate,1)} %` },
                ] : []),
                { label: "CO", get: (m) => f0(m.coAtt) },
                { label: "CO hits", get: (m) => f0(m.coHits) },
                {
                  label: "CO %",
                  get: (m) => pct(m.coPct),
                },
                {
                  label: "Darts CO",
                  get: (m) => {
                    return f0(m.checkoutDartsTotal);
                  },
                },
                ...highlightRows(highlights,m=>tvStats.complete,m=>M[m.id]?.impactsComplete===true).filter(r=>r.label==="BIG FISH · 170"),
                ...checkoutProRows,
              ],
            },
          ]}
          dataMap={M}
          tableStyle={tableStyle}
        />
      </CardTable>
      {showDecisive&&<TeamFinishTable pressure={finishPressure} teams={teamsForOverlay} rows={checkoutProRows} title="Checkout · équipes" tableStyle={tableStyle}/>}

      </>}

      {visibleSection === "evolution" && <>
      <CardTable title="Évolution AVG3D par leg">
        <AvgLegChart series={avgSeries} count={legNumbers.length} />
      </CardTable>
      </>}
      {visibleSection === "radar" && <>
      {/* ===== 7) RADAR HITS "TRAINING-LIKE" ===== */}
      {!hideDetailedHitStats && chartMetrics ? (
        <>
          <Panel className="x-card">
            <h3
              style={{
                margin: "0 0 6px",
                fontSize: D.fsHead + 1,
                letterSpacing: 0.2,
                color: THEME_ACCENT,
              }}
            >
              Radar — répartition des hits
            </h3>
            <div
              className="selector"
              style={{
                display: "flex",
                gap: 6,
                flexWrap: "wrap",
                marginBottom: 8,
              }}
            >
              {players.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setChartPid(p.id)}
                  style={{
                    padding: "6px 10px",
                    borderRadius: 999,
                    border:
                      p.id === chartPid
                        ? `1px solid ${p.matchColor||THEME_ACCENT}`
                        : "1px solid rgba(255,255,255,.18)",
                    background:
                      p.id === chartPid
                        ? p.matchColor||THEME_ACCENT
                        : "transparent",
                    color:
                      p.id === chartPid ? "#141417" : p.matchColor||"#e8e8ec",
                    fontWeight: 800,
                    cursor: "pointer",
                    fontSize: 11.5,
                  }}
                >
                  {p.name || "—"}
                </button>
              ))}
            </div>
            {chartMetrics.byNumber?<HitsRadar m={chartMetrics} color={chartPlayer?.matchColor}/>:<InfoCard>Impacts non conservés pour ce joueur.</InfoCard>}
            {chartMetrics.impactsComplete===false&&chartMetrics.byNumber&&<small>Impacts confirmés uniquement (+ = minimum ; taux non certifié).</small>}
            <div
              style={{
                marginTop: 8,
                color: "#bbb",
                fontSize: 12,
              }}
            >
              Chaque numéro est pondéré par le nombre de hits :{" "}
              <b>1× Single</b>, <b>2× Double</b>, <b>3× Triple</b>.
              Le point le plus touché est le plus éloigné du centre
              (même logique que le radar Training X01).
            </div>
          </Panel>

          {/* Bloc "Hits par segments" façon X01Multi */}
          <Panel className="x-card">
            <h3
              style={{
                margin: "0 0 6px",
                fontSize: D.fsHead + 1,
                letterSpacing: 0.2,
                color: THEME_ACCENT,
              }}
            >
              Hits par segments
            </h3>
            {chartMetrics.byNumber?<HitsBySegmentBlock m={chartMetrics}/>:null}
          </Panel>
        </>
      ) : null}

      </>}
      {visibleSection === "report" && <>
      {(proMatchReport || (rec?.kind === "x01" && rec?.status === "finished")) && <CardTable title="Rapport de match — PRO">
        <X01ProReportPanel snapshot={proMatchReport} reportParticipants={[...players.map(p=>({id:p.id,name:p.name,color:p.matchColor,avatarUrl:getAvatarSrc(p),profileId:p.medallionProfile?.id,revision:p.medallionProfile?.avatarUpdatedAt,metrics:highlightRows(highlights,m=>tvStats.complete,m=>M[m.id]?.impactsComplete===true).map(r=>({label:r.label,value:String(r.get(M[p.id]||emptyMetrics(p)))}))})),...(teamsForOverlay??[]).map(t=>({id:String(t.id),name:t.name,color:t.color,avatarUrl:x01EndTeamLogo(t)}))]} accent={THEME_ACCENT} lang={lang} reconstructed={proMatchReport===recoveredPro?.report && !!recoveredPro?.report} unavailableReason={lang === "fr" ? "Archive sans replay complet et compatible : les statistiques historiques disponibles sont conservées." : "No complete compatible replay: existing historical statistics are preserved."} />
      </CardTable>}

      </>}
      {visibleSection === "visits" && <>
      {/* ===== 8) HISTORIQUE DES VOLÉES ===== */}
      {visits.length > 0 ? (
        <Panel className="x-card">
          <h3
            style={{
              margin: "0 0 6px",
              fontSize: D.fsHead + 1,
              letterSpacing: 0.2,
              color: THEME_ACCENT,
            }}
          >
            {hideDetailedHitStats ? "Historique des scores saisis" : "Historique des volées"}
          </h3>
          <VisitsList visits={visits} playersById={playersById} hideDartDetails={hideDetailedHitStats} />
        </Panel>
      ) : null}

      </>}
      {visibleSection === "rounds" && <>
      <Panel className="x-card">
        <h3 style={{ margin: "0 0 6px", fontSize: D.fsHead + 1, letterSpacing: 0.2, color: THEME_ACCENT }}>Scores par round</h3>
        <RoundScoresPanel breakdown={legBreakdown} players={players} teams={teamsForOverlay} record={rec} highlights={highlights} />
      </Panel>
      </>}
          </section>
        </>
      ) : (
        <MatchLegDetails
          breakdown={legBreakdown}
          record={rec}
          lang={lang}
          avgSeries={avgSeries}
          avgLegCount={legNumbers.length}
          players={players}
          tableStyle={tableStyle}
          hideDartDetails={hideDetailedHitStats}
          teamsForOverlay={teamsForOverlay}
        />
      )}

      {/* ===== Overlay fin (optionnel) ===== */}
      {params?.from !== "history" && overlayOpen && overlayResult && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999 }}>
          <EndOfLegOverlay
            open={overlayOpen}
            result={overlayResult}
            summaryScope="match"
            matchScoreboard={matchScoreboard}
            matchColors={Object.fromEntries(players.map(p=>[p.id,p.matchColor||THEME_ACCENT]))}
           
            playersById={playersById}
            teams={teamsForOverlay as any}
            visitHistory={visits}
            onClose={() => setOverlayOpen(false)}
            onReplay={() => setOverlayOpen(false)}
            onSave={() => setOverlayOpen(false)}
          />
        </div>
      )}
    </Shell>
  );
}

function normalizeX01Summary(
  rawSummary: any,
  players: PlayerLite[]
) {
  if (!rawSummary || typeof rawSummary !== "object") return null;

  const kind = String(
    rawSummary.kind ||
      rawSummary.variant ||
      rawSummary.engine ||
      rawSummary.game ||
      ""
  );

  const isNativeX01 =
    rawSummary.kind === "x01" ||
    rawSummary.kind === "x01_v3" ||
    rawSummary.variant === "x01_v3" ||
    rawSummary.engine === "x01_v3";

  if (isNativeX01) return rawSummary;
  if (kind !== "training_x01") return null;

  const arr = Array.isArray(rawSummary.perPlayer)
    ? rawSummary.perPlayer
    : [];
  const byPid = Object.fromEntries(
    arr
      .map((row: any) => {
        const pid = String(
          row?.profileId || row?.playerId || row?.id || ""
        );
        return pid ? [pid, row] : null;
      })
      .filter(Boolean)
  );

  const mappedPlayers: any = {};
  const detailedByPlayer: any = {};

  for (const p of players) {
    const row = byPid[p.id] || {};
    const darts = n(row.darts ?? row.dartsThrown ?? row.totalDarts, 0);
    const avg3 = n(
      row.avg3,
      rawSummary?.avg3ByPlayer?.[p.id]
    );
    const points = n(
      row.pointsScored ?? row.points,
      darts ? (avg3 / 3) * darts : 0
    );

    mappedPlayers[p.id] = {
      id: p.id,
      name: p.name || row.name || "—",
      avg3,
      bestVisit: n(row.bestVisit, rawSummary.bestVisit),
      bestCheckout: readBestCOFromRow(rawSummary, row, rawSummary.bestCheckout),
      darts,
      buckets: row.buckets || undefined,
      updatedAt: rawSummary.updatedAt || Date.now(),
      matches: 1,
      legs: 1,
      _sumPoints: points,
      _sumDarts: darts,
      _sumVisits: darts ? Math.ceil(darts / 3) : 0,
    };

    detailedByPlayer[p.id] = {
      ...row,
      playerId: p.id,
      profileId: p.id,
      dartsThrown: darts,
      pointsScored: points,
      bestCheckoutScore: readBestCOFromRow(rawSummary, row, rawSummary.bestCheckout),
      best9Score: n(row.best9Score, rawSummary.best9Score),
      hitsSingle: n(row.singles, row.hitsSingle),
      hitsDouble: n(row.doubles, row.hitsDouble),
      hitsTriple: n(row.triples, row.hitsTriple),
      hitsBull: n(row.bull25 ?? row.bulls, row.hitsBull),
      hitsDBull: n(row.bull50 ?? row.dbulls, row.hitsDBull),
      misses: n(row.miss, row.misses),
      busts: n(row.bust, row.busts),
      coAttempts: n(row.coAttempts, rawSummary.coAttempts),
      coSuccess: n(row.coSuccess, rawSummary.coSuccess),
      checkoutAttempts: n(row.coAttempts, rawSummary.coAttempts),
      checkoutHits: n(row.coSuccess, rawSummary.coSuccess),
    };
  }

  return {
    ...rawSummary,
    kind: "x01",
    isTraining: true,
    players: mappedPlayers,
    detailedByPlayer,
  };
}

/* ================================
   Fallback LEG -> summary-like
================================ */
function buildSummaryFromLeg(rec: any) {
  const leg = rec?.payload?.__legStats || rec?.__legStats;
  const per = leg?.perPlayer;
  const list = leg?.players;
  const now = Date.now();

  const make = (
    rows: Array<{ id: string; name?: string }>,
    get: (id: string) => any
  ) => {
    const players: any = {};
    for (const p of rows) {
      const s = get(p.id) || {};
      const darts = n(s.dartsThrown ?? s.darts);
      const visits = n(s.visits);
      const points = n(
        s.pointsScored,
        (n(s.avg3) / 3) * (darts || visits * 3)
      );
      const bestCO = readBestCOFromRow(rec, s);
      players[p.id] = {
        id: p.id,
        name: p.name || "—",
        avg3: n(s.avg3),
        bestVisit: n(s.bestVisit),
        bestCheckout: bestCO,
        darts: darts || (visits ? visits * 3 : 0),
        win:
          !!s.win ||
          (rec?.winnerId ? rec.winnerId === p.id : false),
        buckets:
          s.buckets && Object.keys(s.buckets).length
            ? s.buckets
            : undefined,
        updatedAt: now,
        matches: 1,
        legs: 1,
        _sumPoints: points,
        _sumDarts: darts || (visits ? visits * 3 : 0),
        _sumVisits: visits || undefined,
      };
    }
    return {
      kind: "x01",
      winnerId: rec?.winnerId ?? null,
      players,
      updatedAt: now,
    };
  };

  if (per && Array.isArray(list)) {
    return make(
      list.map((id) => ({
        id,
        name: rec.players?.find((p: any) => p.id === id)?.name,
      })),
      (id: string) => per[id] || {}
    );
  }

  const ids: string[] = Object.keys(
    rec?.payload?.avg3 || rec?.avg3 || {}
  );
  if (ids.length) {
    const rows = ids.map((id) => ({
      id,
      name: rec.players?.find((p: any) => p.id === id)?.name,
    }));
    const get = (id: string) => ({
      avg3: pick(rec, [`payload.avg3.${id}`, `avg3.${id}`]),
      bestVisit: pick(rec, [
        `payload.bestVisit.${id}`,
        `bestVisit.${id}`,
      ]),
      bestCheckout: sanitizeCOForRecord(
        rec,
        pick(rec, [
          `payload.bestCheckout.${id}`,
          `bestCheckout.${id}`,
        ])
      ),
      darts: pick(rec, [`payload.darts.${id}`, `darts.${id}`]),
      visits: pick(rec, [`payload.visits.${id}`, `visits.${id}`]),
      buckets: undefined,
    });
    return make(rows, get);
  }
  return null;
}

/* ================================
   Metrics & extraction robuste
================================ */
type ByNumber = Record<
  string,
  {
    inner?: number;
    outer?: number;
    double?: number;
    triple?: number;
    miss?: number;
    bull?: number;
    dbull?: number;
  }
>;

type PlayerMetrics = {
  id: string;
  name: string;
  darts: number;
  visits: number;
  points: number;
  avg1: number;
  avg3: number;
  bestVisit: number;
  bestCO: number;
  first9?: number;
  dartsToFinish?: number;
  highestNonCO?: number;
  avgCoDarts?: number;
  checkoutDartsTotal?: number;
  t180: number;
  t140: number;
  t100: number;
  t60: number;
  doubles: number;
  triples: number;
  bulls: number;
  dbulls: number;
  singles?: number;
  misses?: number;
  busts?: number;
  doublePct?: number;
  triplePct?: number;
  bullPct?: number;
  dbullPct?: number;
  singleRate?: number;
  bustRate?: number;
  coHits: number;
  coAtt: number;
  coPct: number;
  remaining?: number;
  setsWon?: number;
  legsWon?: number;
  segOuter?: number;
  segInner?: number;
  segDouble?: number;
  segTriple?: number;
  segMiss?: number;
  byNumber?: ByNumber;
  impactsComplete?:boolean; observedImpacts?:number;
};

function getX01OutMode(rec: any): "simple" | "double" | "master" {
  const raw =
    rec?.resume?.config?.outMode ??
    rec?.summary?.game?.outMode ??
    rec?.summary?.outMode ??
    rec?.payload?.config?.outMode ??
    rec?.payload?.game?.outMode ??
    rec?.payload?.outMode ??
    rec?.config?.outMode ??
    rec?.game?.outMode ??
    rec?.outMode ??
    "double";
  const v = String(raw).toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (v === "single" || v === "straight" || v === "simple" || v.includes("simple")) return "simple";
  if (v === "master" || v.includes("master")) return "master";
  return "double";
}

const X01_FINISH_DARTS = (() => {
  const out: Array<{ value: number; mult: 1 | 2 | 3; seg: number }> = [];
  for (let seg = 1; seg <= 20; seg += 1) {
    out.push({ seg, mult: 1, value: seg });
    out.push({ seg, mult: 2, value: seg * 2 });
    out.push({ seg, mult: 3, value: seg * 3 });
  }
  out.push({ seg: 25, mult: 1, value: 25 });
  out.push({ seg: 25, mult: 2, value: 50 });
  return out;
})();

function isX01FinishableScore(score: number, outMode: any): boolean {
  const target = Number(score);
  const mode = String(outMode || "double");
  const maxFinish = mode === "double" ? 170 : 180;
  if (!Number.isFinite(target) || target < (mode === "simple" ? 1 : 2) || target > maxFinish) return false;
  const finishers = X01_FINISH_DARTS.filter((d) => {
    if (mode === "simple") return true;
    if (mode === "master") return d.mult === 2 || d.mult === 3;
    return d.mult === 2;
  });
  for (const last of finishers) {
    if (last.value === target) return true;
    for (const a of X01_FINISH_DARTS) {
      if (a.value + last.value === target) return true;
      for (const b of X01_FINISH_DARTS) {
        if (a.value + b.value + last.value === target) return true;
      }
    }
  }
  return false;
}

function getX01StartScore(rec: any): number {
  const raw =
    rec?.resume?.config?.startScore ??
    rec?.resume?.startScore ??
    rec?.summary?.game?.startScore ??
    rec?.summary?.startScore ??
    rec?.payload?.startScore ??
    rec?.payload?.config?.startScore ??
    rec?.payload?.game?.startScore ??
    rec?.config?.startScore ??
    rec?.game?.startScore ?? rec?.startScore ?? rec?.x01StartScore;

  const val = Number(raw);
  if (Number.isFinite(val) && val > 0) return val;

  // Fallback historique : certaines cartes n'ont pas startScore mais portent
  // un libellé du type "X01 - 301". C'est nécessaire pour recalculer
  // correctement le score restant du perdant.
  const title = String(
    rec?.title ??
      rec?.label ??
      rec?.name ??
      rec?.summary?.title ??
      rec?.summary?.label ??
      rec?.payload?.title ??
      rec?.payload?.label ??
      rec?.payload?.name ??
      ""
  );
  const match = title.match(/x01\s*[-–—:]?\s*(\d{3,4})/i) || title.match(/(?:start|score|départ|depart)\D*(\d{3,4})/i);
  const parsed = match ? Number(match[1]) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 501;
}


function hasCheckoutEvidence(row: any): boolean {
  if (!row || typeof row !== "object") return false;
  return (
    n(row.checkoutHits ?? row.coHits ?? row.COHits ?? row.checkoutsMade ?? row.coSuccess, 0) > 0 ||
    row.checkout === true ||
    row.isCheckout === true ||
    row.finish === true ||
    row.isFinish === true ||
    n(row.remaining ?? row.scoreRemaining ?? row.finalScore ?? row.scoreAfter, NaN) === 0
  );
}

function sanitizeCOForRecord(rec: any, value: any, sourceRow?: any): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const r = Math.round(num);

  // Sortie simple : un checkout à 1 est valide.
  // On l'accepte uniquement s'il est explicitement confirmé par le record/row,
  // pour éviter de transformer un vieux champ bruité en Best CO global.
  if (r === 1 && (getX01OutMode(rec) === "simple" || hasCheckoutEvidence(sourceRow))) return 1;

  return sanitizeCO(r);
}

function readBestCOFromRow(rec: any, row: any, fallback?: any): number {
  if (!row || typeof row !== "object") return sanitizeCOForRecord(rec, fallback, row);
  const candidates = [
    row.bestCO,
    row.bestCo,
    row.coBest,
    row.checkoutBest,
    row.bestCheckoutScore,
    row.highestCheckout,
    row.bestCheckout,
    fallback,
  ];
  for (const c of candidates) {
    const co = sanitizeCOForRecord(rec, c, row);
    if (co > 0) return co;
  }
  return 0;
}

function emptyMetrics(p: { id: string; name?: string }): PlayerMetrics {
  return {
    id: p.id,
    name: p.name || "—",
    darts: 0,
    visits: 0,
    points: 0,
    avg1: 0,
    avg3: 0,
    bestVisit: 0,
    bestCO: 0,
    first9: undefined,
    dartsToFinish: undefined,
    highestNonCO: undefined,
    avgCoDarts: undefined,
    checkoutDartsTotal: undefined,
    t180: 0,
    t140: 0,
    t100: 0,
    t60: 0,
    doubles: 0,
    triples: 0,
    bulls: 0,
    dbulls: 0,
    singles: undefined,
    misses: undefined,
    busts: undefined,
    doublePct: undefined,
    triplePct: undefined,
    bullPct: undefined,
    dbullPct: undefined,
    singleRate: undefined,
    bustRate: undefined,
    coHits: 0,
    coAtt: 0,
    coPct: 0,
    remaining: undefined,
    setsWon: undefined,
    legsWon: undefined,
    segOuter: undefined,
    segInner: undefined,
    segDouble: undefined,
    segTriple: undefined,
    segMiss: undefined,
    byNumber: undefined,
  };
}

function getSummaryPlayerStats(summary: any, pid: string): any {
  const playersBlock = summary?.players;
  if (!playersBlock) return null;

  if (Array.isArray(playersBlock)) {
    return (
      playersBlock.find((row: any) =>
        String(row?.id ?? row?.playerId ?? row?.profileId ?? "") === String(pid)
      ) || null
    );
  }

  if (typeof playersBlock === "object") {
    return playersBlock[pid] || playersBlock[String(pid)] || null;
  }

  return null;
}

function pickFromAny(paths: string[], roots: any[], def?: any) {
  for (const root of roots) {
    if (!root || typeof root !== "object") continue;
    const hit = pick(root, paths, undefined);
    if (hit !== undefined && hit !== null) return hit;
  }
  return def;
}

function getPlayerRowFromObjectOrArray(src: any, pid: string): any {
  if (!src) return null;
  if (Array.isArray(src)) {
    return src.find((row: any) => String(row?.id ?? row?.playerId ?? row?.profileId ?? "") === String(pid)) || null;
  }
  if (typeof src === "object") return src[pid] || src[String(pid)] || null;
  return null;
}


function readExplicitX01RankingOrder(rec: any, playerIds: string[]): string[] {
  const ids = (Array.isArray(playerIds) ? playerIds : []).map(String).filter(Boolean);
  if (!ids.length) return [];
  const valid = new Set(ids);
  const roots = [
    rec?.summary,
    rec?.payload?.summary,
    rec?.payload?.state?.summary,
    rec?.payload?.state,
    rec?.resume?.state?.summary,
    rec?.payload?.resume?.state?.summary,
    rec?.resume?.summary,
  ];

  for (const root of roots) {
    if (!root || typeof root !== "object") continue;
    const list = root?.rankings || root?.ranking || root?.playersRanking || root?.standings;
    if (!Array.isArray(list) || !list.length) continue;

    const rows = list
      .map((row: any, index: number) => ({
        id: String(row?.id ?? row?.playerId ?? row?.profileId ?? row?.pid ?? ""),
        rank: Number(row?.finalRank ?? row?.rank ?? row?.position ?? row?.place ?? index + 1),
        index,
      }))
      .filter((row: any) => row.id && valid.has(row.id));

    if (!rows.length) continue;

    rows.sort((a: any, b: any) => {
      if (Number.isFinite(a.rank) && Number.isFinite(b.rank) && a.rank !== b.rank) return a.rank - b.rank;
      return a.index - b.index;
    });

    const ordered = rows.map((row: any) => row.id).filter((id: string, index: number, arr: string[]) => arr.indexOf(id) === index);
    for (const id of ids) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    return ordered;
  }

  return [];
}

function getRankingRowForPlayer(rec: any, summary: any, payloadSummary: any, pid: string): any {
  const roots = [summary, payloadSummary, rec?.summary, rec?.payload?.summary, rec?.payload?.state, rec?.state, rec?.resume?.state];
  for (const root of roots) {
    const list = root?.rankings || root?.ranking || root?.playersRanking || root?.standings;
    if (Array.isArray(list)) {
      const hit = list.find((row: any) => String(row?.id ?? row?.playerId ?? row?.profileId ?? row?.pid ?? "") === String(pid));
      if (hit) return hit;
    }
  }
  return null;
}

function readScoreMapValue(rec: any, summary: any, payloadSummary: any, pid: string, kind: "legs" | "sets"): number | undefined {
  const roots = [summary, payloadSummary, rec?.summary, rec?.payload?.summary, rec?.payload?.state, rec?.state, rec?.resume?.state];
  const paths = kind === "legs"
    ? ["legsByPlayer", "legsWon", "legsScore", "score.legs", "lw"]
    : ["setsByPlayer", "setsWon", "setsScore", "score.sets", "sw"];
  for (const root of roots) {
    if (!root || typeof root !== "object") continue;
    for (const path of paths) {
      const map = pick(root, [path], undefined);
      if (map && typeof map === "object") {
        const direct = map[pid] ?? map[String(pid)];
        if (direct !== undefined && direct !== null && Number.isFinite(Number(direct))) return Number(direct);
        const shortKey = String(pid).slice(0, 20);
        const short = map[shortKey];
        if (short !== undefined && short !== null && Number.isFinite(Number(short))) return Number(short);
      }
    }
  }
  return undefined;
}

function winnerIdFromRecord(rec: any): string | null {
  return rec?.winnerId ?? rec?.payload?.winnerId ?? rec?.summary?.winnerId ?? null;
}

function readExplicitX01FinalScore(rec: any, pid: string): number | undefined {
  const id = String(pid || "");
  if (!id) return undefined;
  const roots = [
    rec?.summary,
    rec?.payload?.summary,
    rec?.resume?.state,
    rec?.payload?.resume?.state,
    rec?.payload,
    rec,
  ].filter(Boolean);

  const maps = [
    "finalScores",
    "remainingScores",
    "scoreByPlayer",
    "scores",
  ];

  for (const root of roots) {
    for (const key of maps) {
      const map = root?.[key];
      if (!map || typeof map !== "object" || Array.isArray(map)) continue;
      const direct = map[id] ?? map[String(id)];
      if (direct !== undefined && direct !== null && Number.isFinite(Number(direct))) return Number(direct);
      const shortHit = Object.keys(map).find((k) => id.startsWith(k) || k.startsWith(id));
      if (shortHit && Number.isFinite(Number(map[shortHit]))) return Number(map[shortHit]);
    }
  }

  const playerRows = [
    rec?.players,
    rec?.payload?.players,
    rec?.summary?.players,
    rec?.payload?.summary?.players,
    rec?.resume?.config?.players,
    rec?.payload?.resume?.config?.players,
  ];
  for (const arr of playerRows) {
    if (!Array.isArray(arr)) continue;
    const row = arr.find((p: any) => String(p?.id ?? p?.playerId ?? p?.profileId ?? "") === id);
    if (!row) continue;
    const raw = row.finalScore ?? row.remainingScore ?? row.score;
    if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) return Number(raw);
  }

  const detailRows = [
    rec?.summary?.detailedByPlayer,
    rec?.payload?.summary?.detailedByPlayer,
    rec?.resume?.state?.summary?.detailedByPlayer,
    rec?.payload?.resume?.state?.summary?.detailedByPlayer,
    rec?.resume?.state?.liveStatsByPlayer,
    rec?.payload?.resume?.state?.liveStatsByPlayer,
  ];
  for (const obj of detailRows) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) continue;
    const row = obj[id] || obj[String(id)] || obj[Object.keys(obj).find((k) => id.startsWith(k) || k.startsWith(id)) || ""];
    if (!row) continue;
    const raw = row.finalScore ?? row.remainingScore ?? row.scoreRemaining ?? row.remaining;
    if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) return Number(raw);
  }
  return undefined;
}

function computeX01RemainingScore(
  m: Partial<PlayerMetrics> & { id?: string },
  rec: any,
  explicitWinnerId?: string | null
): number | undefined {
  const pid = String(m?.id ?? "");
  const winner = explicitWinnerId ? String(explicitWinnerId) : null;
  const startScore = getX01StartScore(rec);

  // Source de vérité import/historique : si le record transporte explicitement
  // un score final corrigé, on le respecte avant tout recalcul depuis les volées.
  const explicitFinal = readExplicitX01FinalScore(rec, pid);
  if (explicitFinal !== undefined) return explicitFinal;

  // Le vainqueur est le seul joueur dont le score restant doit être forcé à 0.
  if ((winner && pid && winner === pid) || (!winner && n(m.bestCO, 0) > 0 && n(m.remaining, 0) === 0)) {
    return 0;
  }

  const rawRemaining = Number(m.remaining);
  if (Number.isFinite(rawRemaining) && rawRemaining > 0) {
    return rawRemaining;
  }

  // Ancien bug : plusieurs payloads historisés écrasent le score final du perdant à 0.
  // Dans ce cas, on recalcule depuis les points réellement marqués.
  const points = n(
    m.points,
    n(m.avg3, 0) > 0 && n(m.darts, 0) > 0
      ? Math.round((n(m.avg3, 0) / 3) * n(m.darts, 0))
      : 0
  );

  if (points > 0 && points < startScore) {
    return Math.max(0, startScore - points);
  }

  if (Number.isFinite(rawRemaining)) {
    return rawRemaining;
  }

  return undefined;
}

function buildPerPlayerMetrics(
  rec: any,
  summary: any | null,
  players: PlayerLite[],
  legStats?: LegStats
) {
  const out: Record<string, PlayerMetrics> = {};
  const outMode = getX01OutMode(rec);

  // ---- sources "riches" possibles ----
  const rich =
    legStats ||
    rec?.payload?.__legStats ||
    rec?.__legStats ||
    {};
  const perFromRich = (rich as any).perPlayer || {};

  const summaryDetailed =
    summary?.detailedByPlayer && typeof summary.detailedByPlayer === "object"
      ? summary.detailedByPlayer
      : {};

  const payloadSummary = rec?.payload?.summary && typeof rec.payload.summary === "object" ? rec.payload.summary : {};
  const payloadDetailed =
    payloadSummary?.detailedByPlayer && typeof payloadSummary.detailedByPlayer === "object"
      ? payloadSummary.detailedByPlayer
      : {};

  const summaryPerPlayerArray = Array.isArray(summary?.perPlayer)
    ? Object.fromEntries(
        summary.perPlayer
          .map((row: any) => {
            const pid = String(
              row?.profileId || row?.playerId || row?.id || ""
            );
            return pid ? [pid, row] : null;
          })
          .filter(Boolean)
      )
    : {};

  // on merge : ce qui vient de __legStats écrase au besoin ce qui vient de detailedByPlayer
  const per: Record<string, any> = {
    ...summaryPerPlayerArray,
    ...payloadDetailed,
    ...summaryDetailed,
    ...perFromRich,
  };

  const legacy = rec?.payload || rec || {};
  const legacyRoots = [
    rec?.summary?.legacy,
    rec?.payload?.summary?.legacy,
    rec?.payload?.legacy,
    rec?.summary,
    rec?.payload,
    rec,
  ].filter(Boolean);
  const legacyHitsBySectorAll: any =
    rec?.summary?.legacy?.hitsBySector ||
    rec?.payload?.summary?.legacy?.hitsBySector ||
    rec?.payload?.legacy?.hitsBySector ||
    {};

  const derivedVisits = buildVisitHistory(
    rec,
    players,
    legStats || rec?.payload?.__legStats || rec?.__legStats || null
  );
  const derivedMaxLegNo = Math.max(
    1,
    ...derivedVisits.map((v: any) => Number(v?.legNo || 1) || 1)
  );

  const derivedByPid = derivedVisits.reduce((acc: any, v) => {
    if (v.reconstructedRound) return acc;
    const pid = String(v.playerId || "");
    if (!pid) return acc;
    const row =
      acc[pid] ||
      (acc[pid] = {
        darts: 0,
        visits: 0,
        points: 0,
        bestVisit: 0,
        bestCO: 0,
        t60: 0,
        t100: 0,
        t140: 0,
        t180: 0,
        singles: 0,
        doubles: 0,
        triples: 0,
        bulls: 0,
        dbulls: 0,
        misses: 0,
        busts: 0,
        coHits: 0,
        coAtt: 0,
        checkoutDarts: 0,
        finalScore: undefined,
        finalLegNo: 1,
        byNumber: {},
      });

    row.visits += 1;
    const visitDarts = Array.isArray(v.darts) ? v.darts : [];

    // HISTORIQUE FIX CRITIQUE : certaines cartes historiques conservent les
    // volées sous forme compacte avec seulement { score, playerId } et sans
    // détail des fléchettes. Dans ce cas l'ancien calcul donnait visitPoints=0,
    // donc 60+/100+/140+/180 restaient à 0 alors que le résumé live était bon.
    const rawVisitScore = n(
      v.score ??
        v.points ??
        v.visitScore ??
        v.visitPoints ??
        v.total ??
        v.value,
      0
    );

    const explicitDartsCount = n(
      v.dartsCount ??
        v.dartsThrown ??
        v.nbDarts ??
        v.countDarts ??
        (typeof v.darts === "number" ? v.darts : undefined),
      0
    );
    row.darts += visitDarts.length || explicitDartsCount;

    let visitPoints = visitDarts.length ? 0 : rawVisitScore;
    const isBustVisit = !!v.bust;
    visitDarts.forEach((d: any, dartIdx: number) => {
      const seg = Number(d?.v ?? d?.segment ?? d?.value ?? 0) || 0;
      const mult = Number(d?.mult ?? d?.multiplier ?? d?.m ?? 0) || 0;
      const score = seg === 25 && mult === 2 ? 50 : seg * mult;
      visitPoints += score;

      // Une fléchette de bust reste un impact réel :
      // ex. DBULL qui bust = DBULL + 1 et bust + 1.
      // BUST est une colonne séparée, pas un remplacement du hit.

      if (seg === 0 || mult <= 0) {
        row.misses += 1;
        row.byNumber.miss = (row.byNumber.miss ?? 0) + 1;
        return;
      }
      if (seg === 25 && mult === 2) {
        row.dbulls += 1;
        row.byNumber.dbull = (row.byNumber.dbull ?? 0) + 1;
        return;
      }
      if (seg === 25) {
        row.bulls += 1;
        row.byNumber.bull = (row.byNumber.bull ?? 0) + 1;
        return;
      }

      const key = String(seg);
      const slot = row.byNumber[key] || {};
      if (mult === 3) {
        row.triples += 1;
        slot.triple = (slot.triple ?? 0) + 1;
      } else if (mult === 2) {
        row.doubles += 1;
        slot.double = (slot.double ?? 0) + 1;
      } else {
        row.singles += 1;
        slot.inner = (slot.inner ?? 0) + 1;
      }
      row.byNumber[key] = slot;
    });

    if (v.bust) {
      row.busts += 1;
      visitPoints = 0;
    } else if (v.recordedScore && v.scoreBefore>=v.scoreAfter && v.scoreBefore-v.scoreAfter<=180) {
      visitPoints=v.scoreBefore-v.scoreAfter;
    }

    row.finalScore = n(v.scoreAfter, row.finalScore ?? undefined);
    row.finalLegNo = Number(v.legNo || row.finalLegNo || 1) || 1;

    row.points += visitPoints;
    row.bestVisit = Math.max(row.bestVisit, visitPoints);

    // Power scoring X01 : classes exclusives 60-99 / 100-139 / 140-179 / 180.
    if (visitPoints >= 180) row.t180 += 1;
    else if (visitPoints >= 140) row.t140 += 1;
    else if (visitPoints >= 100) row.t100 += 1;
    else if (visitPoints >= 60) row.t60 += 1;

    // Tentative de checkout : volée commencée avec un finish mathématique réel,
    // selon le mode de sortie de la partie (Double/Master/Straight Out).
    const isCheckoutAttemptVisit = isX01FinishableScore(n(v.scoreBefore, 0), outMode);
    if (isCheckoutAttemptVisit) {
      const checkoutVisitDarts = visitDarts.length || explicitDartsCount;
      row.coAtt += 1;
      row.checkoutDarts = n(row.checkoutDarts, 0) + checkoutVisitDarts;
    }

    if (v.finish) {
      row.bestCO = Math.max(row.bestCO, visitPoints);
      row.coHits += 1;
      if (!isCheckoutAttemptVisit) {
        const checkoutVisitDarts = visitDarts.length || explicitDartsCount;
        row.coAtt += 1;
        row.checkoutDarts += checkoutVisitDarts;
      }
    }

    return acc;
  }, {} as Record<string, any>);

  for (const pl of players) {
    const pid = pl.id;
    const m = emptyMetrics(pl);

    // ===== 1) summary (rapide) =====
    const s = getSummaryPlayerStats(summary, pid) || getSummaryPlayerStats(payloadSummary, pid);
    if (s) {
      m.avg3 = n(s.avg3);
      m.avg1 = m.avg3 / 3;
      m.bestVisit = n(s.bestVisit);
      m.bestCO = readBestCOFromRow(rec, s);
      m.darts = n(s.darts);
      m.visits = s._sumVisits ? n(s._sumVisits) : m.darts ? Math.ceil(m.darts / 3) : 0;
      m.points = n(s._sumPoints, (m.avg3 / 3) * m.darts);
      m.remaining = v(s.remaining ?? s.scoreRemaining ?? s.finalScore ?? s.scoreAfter);
      m.setsWon = v(s.setsWon ?? s.sets ?? s.matchSets ?? s.wonSets);
      m.legsWon = v(s.legsWon ?? s.legs ?? s.matchLegs ?? s.wonLegs);

      const sb =
        s.buckets ||
        (s.powerBuckets as any) ||
        (s.power as any) ||
        {};
      if (sb) {
        m.t180 = n(sb["180"] ?? sb["180+"] ?? sb.t180 ?? sb.h180 ?? sb._180, m.t180);
        m.t140 = n(sb["140-179"] ?? sb["140+"] ?? sb.t140 ?? sb.h140 ?? sb._140, m.t140);
        m.t100 = n(sb["100-139"] ?? sb["100+"] ?? sb.t100 ?? sb.h100 ?? sb._100, m.t100);
        m.t60 = n(sb["60-99"] ?? sb["60+"] ?? sb.t60 ?? sb.h60 ?? sb._60, m.t60);
      }

      // Historique X01 : certains records stockent les buckets et le checkout
      // directement dans summary.players[pid] et non dans buckets. Le résumé
      // rapide live les affiche bien, mais la table détaillée restait à 0.
      m.t180 = n(s.h180 ?? s.t180 ?? s["180"] ?? s["180+"], m.t180);
      m.t140 = n(s.h140 ?? s.t140 ?? s["140+"] ?? s["140-179"], m.t140);
      m.t100 = n(s.h100 ?? s.t100 ?? s["100+"] ?? s["100-139"], m.t100);
      m.t60 = n(s.h60 ?? s.t60 ?? s["60+"] ?? s["60-99"], m.t60);
      m.coHits = n(s.checkoutHits ?? s.coHits ?? s.coSuccess ?? s.hitsCheckout ?? s.hitsCO, m.coHits);
      m.coAtt = n(s.checkoutAttempts ?? s.coAtt ?? s.coAttempts ?? s.co_attempts ?? s.attemptsCheckout, m.coAtt);
      const summaryCheckoutDartsTotal = v(
        s.checkoutDartsTotal ??
          s.checkoutDartsThrown ??
          s.dartsCheckout ??
          s.checkoutDarts ??
          s.dartsCO
      );
      if (summaryCheckoutDartsTotal != null) {
        m.checkoutDartsTotal = summaryCheckoutDartsTotal;
        m.avgCoDarts = summaryCheckoutDartsTotal;
      } else if (!m.avgCoDarts) {
        m.avgCoDarts = v(s.avgCheckoutDarts);
      }
    }

    // ===== 2) perPlayer riche (V3, training, etc.) =====
    const r = per?.[pid] || getPlayerRowFromObjectOrArray(payloadSummary?.perPlayer, pid) || {};
    const imp = r.impacts || {};

    const summaryLegsMap =
      summary?.legsByPlayer ||
      summary?.legsWon ||
      summary?.legsScore ||
      payloadSummary?.legsByPlayer ||
      payloadSummary?.legsWon ||
      rec?.payload?.legsWon ||
      {};
    const summarySetsMap =
      summary?.setsByPlayer ||
      summary?.setsWon ||
      summary?.setsScore ||
      payloadSummary?.setsByPlayer ||
      payloadSummary?.setsWon ||
      rec?.payload?.setsWon ||
      {};

    const rankingRow = getRankingRowForPlayer(rec, summary, payloadSummary, pid);
    const rankedLegs = rankingRow
      ? Number(rankingRow.legsWon ?? rankingRow.lw ?? rankingRow.legs ?? rankingRow.matchLegs ?? rankingRow.wonLegs)
      : NaN;
    const rankedSets = rankingRow
      ? Number(rankingRow.setsWon ?? rankingRow.sw ?? rankingRow.sets ?? rankingRow.matchSets ?? rankingRow.wonSets)
      : NaN;
    const mappedLegs = readScoreMapValue(rec, summary, payloadSummary, pid, "legs");
    const mappedSets = readScoreMapValue(rec, summary, payloadSummary, pid, "sets");

    m.legsWon = Number.isFinite(rankedLegs)
      ? rankedLegs
      : (mappedLegs !== undefined ? mappedLegs : v(
        m.legsWon ??
          r.legsWonTotal ??
          r.legsWon ??
          r.legs ??
          r.matchLegs ??
          r.wonLegs ??
          summaryLegsMap?.[pid]
      ));
    m.setsWon = Number.isFinite(rankedSets)
      ? rankedSets
      : (mappedSets !== undefined ? mappedSets : v(
        m.setsWon ??
          r.setsWonTotal ??
          r.setsWon ??
          r.sets ??
          r.matchSets ??
          r.wonSets ??
          summarySetsMap?.[pid]
      ));

    m.first9 = v(r.first9Avg);
    m.highestNonCO = v(r.highestNonCheckout);
    m.dartsToFinish = v(r.dartsToFinish);
    const richCheckoutDartsTotal = v(
      r.checkoutDartsTotal ??
        r.checkoutDartsThrown ??
        r.dartsCheckout ??
        r.checkoutDarts ??
        r.dartsCO
    );
    if (richCheckoutDartsTotal != null) {
      m.checkoutDartsTotal = richCheckoutDartsTotal;
      m.avgCoDarts = richCheckoutDartsTotal;
    } else {
      m.avgCoDarts = v(r.avgCheckoutDarts);
    }
    m.remaining = v(r.remaining ?? r.scoreRemaining ?? r.finalScore ?? r.scoreAfter ?? m.remaining);
    if (m.setsWon === undefined) m.setsWon = v(r.setsWonTotal ?? r.setsWon ?? r.sets ?? r.matchSets ?? r.wonSets ?? summarySetsMap?.[pid]);
    if (m.legsWon === undefined) m.legsWon = v(r.legsWonTotal ?? r.legsWon ?? r.legs ?? r.matchLegs ?? r.wonLegs ?? summaryLegsMap?.[pid]);

    // NB de darts : on prend ce qu'on trouve de plus fiable
    const dartsFromDetail = n(
      r.darts ?? r.dartsThrown ?? r.totalDarts,
      0
    );
    if (!m.darts && dartsFromDetail) m.darts = dartsFromDetail;

    // volumes complémentaires (si summary ne les a pas déjà remplis)
    if (!m.points) m.points = n(r.pointsScored, 0);
    if (!m.avg3) m.avg3 = n(r.avg3, 0);
    if (!m.avg1 && m.avg3) m.avg1 = m.avg3 / 3;
    if (!m.bestVisit) m.bestVisit = n(r.bestVisit, 0);
    if (!m.bestCO)
      m.bestCO = readBestCOFromRow(rec, r);

    // ---- HITS bruts : compat X01 V3 / training ----
    // Compat historique X01 : detailedByPlayer peut stocker les hits sous
    // hits: { S, D, T, M, BULL, DBULL } au lieu de champs plats.
    const hitsBag = r.hits && typeof r.hits === "object" ? r.hits : {};

    const dblHits = n(
      r.doubles ??
        hitsBag.D ?? hitsBag.d ?? hitsBag.double ?? hitsBag.doubles ??
        r.hitsD ??
        r.hitsDouble ??
        r.hitsDoubles ??
        r.doubleHits ??
        r.doubleCount ??
        imp.doubles,
      m.doubles
    );
    const trpHits = n(
      r.triples ??
        hitsBag.T ?? hitsBag.t ?? hitsBag.triple ?? hitsBag.triples ??
        r.hitsT ??
        r.hitsTriple ??
        r.hitsTriples ??
        r.tripleHits ??
        r.tripleCount ??
        imp.triples,
      m.triples
    );
    const bulHits = n(
      r.bulls ??
        r.bull ??
        hitsBag.BULL ?? hitsBag.bull ?? hitsBag.B ?? hitsBag.b ??
        r.hitsBull ??
        r.hitsBulls ??
        r.bullHits ??
        imp.bulls,
      m.bulls
    );
    const dbuHits = n(
      r.dbulls ??
        r.dBull ??
        hitsBag.DBULL ?? hitsBag.dbull ?? hitsBag.IB ?? hitsBag.ib ??
        r.hitsDbull ??
        r.hitsDBull ??
        r.doubleBull ??
        r.doubleBullHits ??
        imp.dbulls,
      m.dbulls
    );

    m.doubles = dblHits;
    m.triples = trpHits;
    m.bulls = bulHits;
    m.dbulls = dbuHits;

    if (m.singles == null) {
      m.singles =
        r.singles ??
        hitsBag.S ?? hitsBag.s ?? hitsBag.single ?? hitsBag.singles ??
        r.hitsS ??
        r.hitsSingle ??
        r.hitsSingles ??
        imp.singles ??
        undefined;
    }

    if (m.misses == null) {
      m.misses =
        r.misses ??
        r.miss ??
        hitsBag.M ?? hitsBag.m ?? hitsBag.MISS ?? hitsBag.miss ??
        r.hitsMiss ??
        r.hitsMiss ??
        r.missCount ??
        imp.misses ??
        undefined;
    }

    if (m.busts == null) {
      m.busts =
        r.busts ??
        r.bust ??
        r.bustCount ??
        imp.busts ??
        undefined;
    }

    // checkout
    m.coHits = n(
      r.checkoutHits ??
        r.coHits ??
        r.co_success ??
        r.hitsCheckout ??
        r.hitsCO ??
        imp.coHits,
      m.coHits
    );
    m.coAtt = n(
      r.checkoutAttempts ??
        r.coAtt ??
        r.co_attempts ??
        r.coAttempts ??
        r.attemptsCheckout ??
        imp.coAtt,
      m.coAtt
    );

    // Segments agrégés (si dispo)
    if (r.segments) {
      m.segOuter = v(r.segments.outer);
      m.segInner = v(r.segments.inner);
      m.segDouble = v(r.segments.double);
      m.segTriple = v(r.segments.triple);
      m.segMiss = v(r.segments.miss);
    }

    // Power scoring depuis la partie riche, si pas déjà rempli
    const rb =
      r.buckets || r.powerBuckets || r.power || r.x01Buckets || {};
    if (rb && typeof rb === "object") {
      m.t180 = m.t180 || n(rb["180"] ?? rb["180+"] ?? rb.t180 ?? rb.h180 ?? rb._180, 0);
      m.t140 = m.t140 || n(rb["140-179"] ?? rb["140+"] ?? rb.t140 ?? rb.h140 ?? rb._140, 0);
      m.t100 = m.t100 || n(rb["100-139"] ?? rb["100+"] ?? rb.t100 ?? rb.h100 ?? rb._100, 0);
      m.t60 = m.t60 || n(rb["60-99"] ?? rb["60+"] ?? rb.t60 ?? rb.h60 ?? rb._60, 0);
    }
    // X01PlayV3 sauvegarde aussi ces valeurs en champs plats dans perPlayer.
    m.t180 = m.t180 || n(r.h180 ?? r.t180 ?? r["180"] ?? r["180+"], 0);
    m.t140 = m.t140 || n(r.h140 ?? r.t140 ?? r["140+"] ?? r["140-179"], 0);
    m.t100 = m.t100 || n(r.h100 ?? r.t100 ?? r["100+"] ?? r["100-139"], 0);
    m.t60 = m.t60 || n(r.h60 ?? r.t60 ?? r["60+"] ?? r["60-99"], 0);

    // byNumber (si structure dédiée présente)
    const byNumDirect =
      r.byNumber ||
      imp.byNumber ||
      r.target?.byNumber ||
      r.perNumber ||
      undefined;
    if (byNumDirect && typeof byNumDirect === "object") {
      m.byNumber = byNumDirect as any;
    }

    // Compat X01V3 : detailedByPlayer.segments = { S:{20:1}, D:{16:1}, T:{...} }
    // Sans cette conversion, le radar et les barres par segments restent vides même si
    // les compteurs Singles/Doubles/Triples sont bien présents.
    if (!m.byNumber && r.hitsBySegment && typeof r.hitsBySegment === "object") {
      const byNum: ByNumber = {};
      for (const [rawSeg, rawVal] of Object.entries(r.hitsBySegment)) {
        const segLabel = String(rawSeg).toUpperCase();
        const val: any = rawVal || {};
        if (segLabel === "MISS" || segLabel === "M" || segLabel === "0") {
          (byNum as any).miss = n((byNum as any).miss, 0) + n(val.M ?? val.m ?? val.miss ?? val.MISS ?? val, 0);
          continue;
        }
        if (segLabel === "BULL" || segLabel === "25") {
          (byNum as any).bull = n((byNum as any).bull, 0) + n(val.S ?? val.s ?? val.BULL ?? val.bull ?? val.outer ?? val, 0);
          (byNum as any).dbull = n((byNum as any).dbull, 0) + n(val.D ?? val.d ?? val.DBULL ?? val.dbull ?? val.inner, 0);
          continue;
        }
        const num = Number(String(rawSeg).replace(/^n/i, ""));
        if (!Number.isFinite(num) || num < 1 || num > 20) continue;
        const row: any = {};
        row.inner = n(val.S ?? val.s ?? val.single ?? val.singles ?? val.inner, 0);
        row.double = n(val.D ?? val.d ?? val.double ?? val.doubles, 0);
        row.triple = n(val.T ?? val.t ?? val.triple ?? val.triples, 0);
        if (row.inner || row.double || row.triple) byNum[String(num)] = row;
      }
      if (Object.keys(byNum).length) m.byNumber = byNum;
    }

    if (!m.byNumber) {
      const segSrc = r.segments || r.segmentHits || r.bySegment || {};
      const sMap = segSrc.S || segSrc.s || segSrc.singles || r.bySegmentS || r.hitsBySegmentS || {};
      const dMap = segSrc.D || segSrc.d || segSrc.doubles || r.bySegmentD || r.hitsBySegmentD || {};
      const tMap = segSrc.T || segSrc.t || segSrc.triples || r.bySegmentT || r.hitsBySegmentT || {};
      const byNum: ByNumber = {};
      const add = (map: any, keyName: "inner" | "double" | "triple") => {
        if (!map || typeof map !== "object") return;
        for (const [rawSeg, rawVal] of Object.entries(map)) {
          const seg = String(rawSeg).replace(/^n/i, "");
          const val = n(rawVal, 0);
          if (!val) continue;
          if (seg === "25" || seg.toUpperCase() === "BULL") {
            if (keyName === "double") (byNum as any).dbull = n((byNum as any).dbull, 0) + val;
            else (byNum as any).bull = n((byNum as any).bull, 0) + val;
            continue;
          }
          if (seg.toUpperCase() === "MISS" || seg === "0") {
            (byNum as any).miss = n((byNum as any).miss, 0) + val;
            continue;
          }
          const num = Number(seg);
          if (!Number.isFinite(num) || num < 1 || num > 20) continue;
          const row = byNum[String(num)] || {};
          (row as any)[keyName] = n((row as any)[keyName], 0) + val;
          byNum[String(num)] = row;
        }
      };
      add(sMap, "inner");
      add(dMap, "double");
      add(tMap, "triple");
      if (Object.keys(byNum).length) m.byNumber = byNum;
    }

    // ===== 3) legacy (compat avec anciens formats / v1 / v2) =====
    m.t180 = m.t180 || n(pickFromAny([`h180.${pid}`, `t180.${pid}`], legacyRoots), 0);
    m.t140 = m.t140 || n(pickFromAny([`h140.${pid}`, `t140.${pid}`], legacyRoots), 0);
    m.t100 = m.t100 || n(pickFromAny([`h100.${pid}`, `t100.${pid}`], legacyRoots), 0);
    m.t60 = m.t60 || n(pickFromAny([`h60.${pid}`, `t60.${pid}`], legacyRoots), 0);

    m.darts =
      m.darts ||
      n(pickFromAny([`darts.${pid}`, `dartsThrown.${pid}`], legacyRoots), 0);
    m.visits = m.visits || n(pickFromAny([`visits.${pid}`], legacyRoots), 0);
    m.points =
      m.points ||
      n(pickFromAny([`pointsScored.${pid}`, `points.${pid}`], legacyRoots), 0);
    m.avg3 =
      m.avg3 ||
      n(pickFromAny([`avg3.${pid}`, `avg3d.${pid}`], legacyRoots), 0);
    if (!m.avg1 && m.avg3) m.avg1 = m.avg3 / 3;
    m.bestVisit =
      m.bestVisit || n(pickFromAny([`bestVisit.${pid}`], legacyRoots), 0);
    m.bestCO =
      m.bestCO ||
      sanitizeCOForRecord(
        rec,
        pickFromAny([
          `bestCheckout.${pid}`,
          `highestCheckout.${pid}`,
          `bestCO.${pid}`,
        ], legacyRoots),
        { checkoutHits: m.coHits, coHits: m.coHits, remaining: m.remaining }
      );

    const dblC = n(
      pickFromAny([
        `doubles.${pid}`,
        `doubleCount.${pid}`,
        `dbl.${pid}`,
      ], legacyRoots),
      0
    );
    const trpC = n(
      pickFromAny([
        `triples.${pid}`,
        `tripleCount.${pid}`,
        `trp.${pid}`,
      ], legacyRoots),
      0
    );
    const bulC = n(
      pickFromAny([
        `bulls.${pid}`,
        `bullCount.${pid}`,
        `bull.${pid}`,
      ], legacyRoots),
      0
    );
    const dbuC = n(
      pickFromAny([
        `dbulls.${pid}`,
        `doubleBull.${pid}`,
        `doubleBulls.${pid}`,
        `bull50.${pid}`,
      ], legacyRoots),
      0
    );
    const sngC = pickFromAny([`singles.${pid}`, `single.${pid}`], legacyRoots);
    const misC = pickFromAny([`misses.${pid}`, `miss.${pid}`], legacyRoots);
    const bstC = pickFromAny([
      `busts.${pid}`,
      `bust.${pid}`,
      `bustCount.${pid}`,
    ], legacyRoots);

    if (!m.doubles) m.doubles = dblC || m.doubles;
    if (!m.triples) m.triples = trpC || m.triples;
    if (!m.bulls) m.bulls = bulC || m.bulls;
    if (!m.dbulls) m.dbulls = dbuC || m.dbulls;
    if (m.singles == null && sngC != null) m.singles = n(sngC, 0);
    if (m.misses == null && misC != null) m.misses = n(misC, 0);
    if (m.busts == null && bstC != null) m.busts = n(bstC, 0);

    m.coHits =
      m.coHits ||
      n(pickFromAny([`checkoutHits.${pid}`], legacyRoots), m.coHits);
    m.coAtt =
      m.coAtt ||
      n(
        pickFromAny([`checkoutAttempts.${pid}`], legacyRoots),
        m.coAtt
      );

    m.remaining = v(pickFromAny([`remaining.${pid}`, `finalScores.${pid}`, `scoreAfter.${pid}`, `scores.${pid}`], legacyRoots), m.remaining);
    if (m.setsWon === undefined) m.setsWon = v(pickFromAny([`setsWon.${pid}`, `sets.${pid}`, `score.sets.${pid}`], legacyRoots));
    if (m.legsWon === undefined) m.legsWon = v(pickFromAny([`legsWon.${pid}`, `legs.${pid}`, `score.legs.${pid}`], legacyRoots));

    // ===== 3b) source de vérité replay/volées =====
    // Pour X01, les compteurs finaux/history doivent être recalculés depuis les
    // fléchettes réellement jouées. Les maps live/legacy peuvent contenir des
    // volées padding à 3 darts, des BULL/DBULL fusionnés, ou des busts comptés
    // dans le power scoring. On remplace donc les compteurs sensibles dès que
    // le replay est disponible.
    const dv = derivedByPid[pid];
    if (dv && n(dv.visits, 0) > 0) {
      // Les buckets power-scoring sont fiables uniquement si le replay permet
      // vraiment de les recalculer. Si le replay compact ne donne que les hits
      // par segments, il peut produire 0/0/0/0 et ne doit pas écraser les
      // buckets déjà lus depuis summary.players/perPlayer/legacy.
      const dvPowerTotal = n(dv.t60, 0) + n(dv.t100, 0) + n(dv.t140, 0) + n(dv.t180, 0);
      if (dvPowerTotal > 0 || (n(m.t60, 0) + n(m.t100, 0) + n(m.t140, 0) + n(m.t180, 0)) === 0) {
        m.t60 = n(dv.t60, 0);
        m.t100 = n(dv.t100, 0);
        m.t140 = n(dv.t140, 0);
        m.t180 = n(dv.t180, 0);
      }

      // On ne remplace les métriques de volume que si le replay porte vraiment
      // assez d'information. Sinon on garde les valeurs summary déjà bonnes
      // (darts, avg, best visit) et on corrige seulement les compteurs à 0.
      if (n(dv.darts, 0) > 0) {
        m.darts = n(dv.darts, 0);
        m.visits = n(dv.visits, 0);
        m.points = n(dv.points, 0);
        m.avg3 = m.darts > 0 ? (m.points / m.darts) * 3 : 0;
        m.avg1 = m.avg3 / 3;
      } else {
        m.visits = m.visits || n(dv.visits, 0);
        m.points = m.points || n(dv.points, 0);
      }

      if (n(dv.bestVisit, 0) > 0) m.bestVisit = n(dv.bestVisit, 0);
      if (sanitizeCOForRecord(rec, dv.bestCO, dv) > 0) m.bestCO = sanitizeCOForRecord(rec, dv.bestCO, dv);

      const hitTotal = n(dv.singles, 0) + n(dv.doubles, 0) + n(dv.triples, 0) + n(dv.bulls, 0) + n(dv.dbulls, 0) + n(dv.misses, 0);
      if (hitTotal > 0) {
        m.singles = n(dv.singles, 0);
        m.doubles = n(dv.doubles, 0);
        m.triples = n(dv.triples, 0);
        m.bulls = n(dv.bulls, 0);
        m.dbulls = n(dv.dbulls, 0);
        m.misses = n(dv.misses, 0);
        if (dv.byNumber) m.byNumber = dv.byNumber;
      }
      m.busts = n(dv.busts, m.busts ?? 0);
      // Même principe pour checkout : ne pas écraser les champs sauvegardés
      // par 0 quand le replay historique n'a pas assez de contexte.
      if (n(dv.coHits, 0) > 0 || n(dv.coAtt, 0) > 0) {
        m.coHits = n(dv.coHits, m.coHits ?? 0);
        m.coAtt = n(dv.coAtt, m.coAtt ?? 0);
      }
      if (n(dv.checkoutDarts, 0) > 0) {
        m.checkoutDartsTotal = n(dv.checkoutDarts, m.checkoutDartsTotal ?? 0);
        m.avgCoDarts = m.checkoutDartsTotal;
      }

      // En multi-legs, un joueur peut ne pas relancer dans le leg décisif
      // (ex. l'adversaire check-out au premier tour). Dans ce cas son dernier
      // scoreAfter issu du replay appartient au leg précédent et ne doit pas
      // écraser finalScores/remaining déjà sauvegardé par le moteur.
      const hasExplicitRemaining =
        m.remaining != null && Number.isFinite(Number(m.remaining));
      const dvIsFinalLeg = n(dv.finalLegNo, 1) >= derivedMaxLegNo;
      if (
        dv.finalScore !== undefined &&
        (!hasExplicitRemaining || derivedMaxLegNo <= 1 || dvIsFinalLeg)
      ) {
        m.remaining = n(dv.finalScore, m.remaining ?? undefined);
      }
    }

    // Score restant final : seul le vainqueur est forcé à 0.
    // Pour les perdants, si l'historique ne porte pas de scoreAfter fiable ou
    // si un ancien payload l'a écrasé à 0, on recalcule depuis le score de départ
    // et les points marqués (ex. 301 - 286 = 15).
    const winnerPid = winnerIdFromRecord(rec);
    const startScoreForRemaining = getX01StartScore(rec);
    if (winnerPid === pid) {
      m.remaining = 0;
    } else if (m.remaining == null || m.remaining === 0) {
      const pointsForRemaining = n(m.points, 0);
      if (pointsForRemaining > 0) {
        m.remaining = Math.max(0, startScoreForRemaining - pointsForRemaining);
      }
    }

    // ===== 4) dérivés & % =====
    if (!m.points && m.avg3 && m.darts) {
      m.points = Math.round((m.avg3 / 3) * m.darts);
    }
    if (!m.visits && m.darts) {
      m.visits = Math.ceil(m.darts / 3);
    }

    // Dernier filet de sécurité : certains historiques anciens portent remaining/finalScore à 0
    // pour tous les joueurs. Après avoir stabilisé points/avg/darts, on recalcule le perdant.
    // Si un import corrigé porte finalScores/remainingScores, cette valeur gagne toujours.
    const safeRemaining = computeX01RemainingScore(m, rec, winnerIdFromRecord(rec));
    if (safeRemaining !== undefined) {
      m.remaining = safeRemaining;
    }

    // si darts encore à 0, tente un fallback minimal (hits connus)
    if (!m.darts) {
      const hitsKnown =
        n(m.singles, 0) +
        n(m.doubles, 0) +
        n(m.triples, 0) +
        n(m.bulls, 0) +
        n(m.dbulls, 0) +
        n(m.misses, 0);
      if (hitsKnown > 0) m.darts = hitsKnown;
    }

    const darts = Math.max(0, n(m.darts, 0));

    // % basés prioritairement sur attempts → sinon fallback hits/darts
    const dblAtt = n(
      r.doubleAttempts ?? imp.doubleAttempts ?? r.attemptsDouble ?? r.attemptsDoubles,
      0
    );
    const trpAtt = n(
      r.tripleAttempts ?? imp.tripleAttempts ?? r.attemptsTriple ?? r.attemptsTriples,
      0
    );
    const bulAtt = n(
      r.bullAttempts ?? imp.bullAttempts ?? r.attemptsBull ?? r.attemptsBulls,
      0
    );
    const dbuAtt = n(
      r.dbullAttempts ??
        imp.dbullAttempts ??
        r.doubleBullAttempts ??
        imp.doubleBullAttempts,
      0
    );

    const dblHit = n(
      r.doubleHits ?? imp.doubleHits ?? m.doubles,
      m.doubles
    );
    const trpHit = n(
      r.tripleHits ?? imp.tripleHits ?? m.triples,
      m.triples
    );
    const bulHit = n(
      r.bullHits ?? imp.bullHits ?? m.bulls,
      m.bulls
    );
    const dbuHit = n(
      r.dbullHits ??
        imp.dbullHits ??
        r.doubleBullHits ??
        imp.doubleBullHits ??
        m.dbulls,
      m.dbulls
    );

    m.doublePct =
      dblAtt > 0
        ? (dblHit / dblAtt) * 100
        : darts
        ? (n(m.doubles) / darts) * 100
        : undefined;

    m.triplePct =
      trpAtt > 0
        ? (trpHit / trpAtt) * 100
        : darts
        ? (n(m.triples) / darts) * 100
        : undefined;

    m.bullPct =
      bulAtt > 0
        ? (bulHit / bulAtt) * 100
        : darts
        ? (n(m.bulls) / darts) * 100
        : undefined;

    m.dbullPct =
      dbuAtt > 0
        ? (dbuHit / dbuAtt) * 100
        : darts
        ? (n(m.dbulls) / darts) * 100
        : undefined;

    // singles / bust rates
    const sngAtt = n(
      r.singleAttempts ?? imp.singleAttempts ?? r.attemptsSingle ?? r.attemptsSingles,
      0
    );
    const bstAtt = n(
      r.bustAttempts ?? imp.bustAttempts ?? r.attemptsBust ?? r.attemptsBusts,
      0
    );
    const sngHit = n(
      r.singleHits ?? imp.singleHits ?? n(m.singles, 0),
      n(m.singles, 0)
    );
    const bstHit = n(
      r.bustHits ?? imp.bustHits ?? n(m.busts, 0),
      n(m.busts, 0)
    );

    m.singleRate =
      sngAtt > 0
        ? (sngHit / sngAtt) * 100
        : darts
        ? (n(m.singles) / darts) * 100
        : undefined;

    m.bustRate =
      bstAtt > 0
        ? (bstHit / bstAtt) * 100
        : m.visits > 0
        ? (n(m.busts) / m.visits) * 100
        : undefined;

    // A best checkout proves at least one success, not the number of
    // opportunities or the number of darts aimed at a finishing double.
    if (n(m.bestCO, 0) > 0 && m.coHits <= 0) m.coHits = 1;
    if (m.coHits > 0 && m.coAtt < m.coHits) m.coAtt = NaN;

    // CO%
    if (m.coAtt > 0) {
      m.coPct = (m.coHits / m.coAtt) * 100;
    } else if (m.coHits > 0) {
      // A successful checkout alone is not evidence of a 100% rate.
      m.coPct = NaN;
    }

    // ===== 5) données cible / byNumber =====
    const singlesFallback = Math.max(
      0,
      darts -
        (n(m.doubles) +
          n(m.triples) +
          n(m.bulls) +
          n(m.dbulls) +
          n(m.misses))
    );
    if (m.singles == null) m.singles = singlesFallback;

    if (m.segOuter == null || m.segInner == null) {
      const sng = n(m.singles, 0);
      m.segOuter = n(m.segOuter, Math.round(sng * 0.55));
      m.segInner = n(m.segInner, sng - n(m.segOuter, 0));
    }
    if (m.segDouble == null) m.segDouble = n(m.doubles, 0);
    if (m.segTriple == null) m.segTriple = n(m.triples, 0);
    if (m.segMiss == null) m.segMiss = n(m.misses, 0);

    // Si on n'a toujours pas de byNumber, on reconstruit une version simple
    // à partir de legacy.hitsBySector (comptage global par numéro).
    if (!m.byNumber) {
      const legacyHits: any = legacyHitsBySectorAll?.[pid];
      if (legacyHits && typeof legacyHits === "object") {
        const byNum: ByNumber = {};
        let bullTotal = 0;
        let dbullTotal = 0;
        let missTotal = 0;

        for (const [seg, valRaw] of Object.entries(legacyHits)) {
          const val = n(valRaw, 0);
          if (!val) continue;
          const segKey = String(seg).toUpperCase();

          if (segKey === "MISS") {
            missTotal += val;
            continue;
          }
          if (segKey === "OB") {
            bullTotal += val;
            continue;
          }
          if (segKey === "IB") {
            dbullTotal += val;
            continue;
          }

          const num = Number(segKey);
          if (!Number.isFinite(num)) continue;

          const key = String(num);
          const row = byNum[key] || {};
          row.inner = (row.inner ?? 0) + val;
          byNum[key] = row;
        }

        (byNum as any).bull = bullTotal;
        (byNum as any).dbull = dbullTotal;
        (byNum as any).miss = missTotal;

        m.byNumber = byNum;
      }
    }

    out[pid] = m;
  }

  return out;
}


function getLegsPerSetFromRecord(rec: any): number {
  const raw = pickFromAny(
    [
      "summary.game.legsPerSet",
      "payload.summary.game.legsPerSet",
      "payload.config.legsPerSet",
      "payload.game.legsPerSet",
      "config.legsPerSet",
      "game.legsPerSet",
    ],
    [rec],
    1
  );
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? val : 1;
}

function getSetsToWinFromRecord(rec: any): number {
  const raw = pickFromAny(
    [
      "summary.game.setsToWin",
      "payload.summary.game.setsToWin",
      "payload.config.setsToWin",
      "payload.game.setsToWin",
      "config.setsToWin",
      "game.setsToWin",
    ],
    [rec],
    1
  );
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? val : 1;
}

function maxMapValue(obj: any): number {
  if (!obj || typeof obj !== "object") return 0;
  return Math.max(0, ...Object.values(obj).map((x: any) => Number(x) || 0));
}

function isX01MatchWithDetails(rec: any, visits: VisitRow[]): boolean {
  if (!rec) return false;
  const legsPerSet = getLegsPerSetFromRecord(rec);
  const setsToWin = getSetsToWinFromRecord(rec);
  const distinctLegs = new Set((visits || []).map((v) => Number(v.legNo || 1))).size;

  const summary = rec?.summary || rec?.payload?.summary || {};
  const maxLegsWon = Math.max(
    maxMapValue(summary?.legsByPlayer),
    maxMapValue(summary?.legsWon),
    maxMapValue(summary?.legsScore),
    maxMapValue(rec?.payload?.legsWon)
  );
  const maxSetsWon = Math.max(
    maxMapValue(summary?.setsByPlayer),
    maxMapValue(summary?.setsWon),
    maxMapValue(summary?.setsScore),
    maxMapValue(rec?.payload?.setsWon)
  );

  return distinctLegs > 1 || legsPerSet > 1 || setsToWin > 1 || maxLegsWon > 1 || maxSetsWon > 1;
}

// Keep whole-match counters separate from live (current-set) counters. Old
// archives without proof of a total must not display a plausible but false 1-0.
function archivedMatchSets(rec:any,pid:string,teams:any[]):number|undefined {
  const t=teams.find(t=>t.playerIds?.includes(pid));
  const key=t?String(t.id||t.name):pid;
  for(const root of [rec?.payload?.summary,rec?.summary,rec?.payload,rec,rec?.payload?.state,rec?.resume?.state]){
    const value=t?root?.teamSetsWon?.[key]:root?.setsByPlayer?.[key]??root?.setsWon?.[key]??root?.detailedByPlayer?.[key]?.setsWonTotal;
    if(value!=null&&value!==""&&Number.isInteger(Number(value))&&Number(value)>=0)return Number(value);
  }
  return undefined;
}

function archivedMatchLegTotal(rec:any, pid:string, ids:string[], teams:any[]):number|undefined {
  const roots=[rec?.summary,rec?.payload?.summary,rec?.payload,rec].filter(Boolean);
  const team=teams.find(t=>t.playerIds?.includes(pid));
  const keys=team?teams.map(t=>String(t.id||t.name)):ids;
  const key=team?String(team.id||team.name):pid;
  const known=(x:any):x is number=>x!=null&&x!==""&&Number.isInteger(Number(x))&&Number(x)>=0;
  const played=roots.map(r=>r.legsPlayedByPlayer).find(m=>m&&ids.every(id=>known(m[id]))&&new Set(ids.map(id=>Number(m[id]))).size===1);
  const expected=played&&Number(played[ids[0]!])>0?Number(played[ids[0]!]):undefined;
  for(const r of roots){
    const totalMap=team?r.teamLegsWonTotal:r.legsWonTotal;
    const detailed=team?undefined:Object.fromEntries(ids.map(id=>[id,r.detailedByPlayer?.[id]?.legsWonTotal]));
    for(const map of [totalMap,detailed,team?r.teamLegsWon:r.legsByPlayer,team?undefined:r.legsWon]){
      if(!map||!keys.every(id=>known(map[id])))continue;
      const sum=keys.reduce((a,id)=>a+Number(map[id]),0);
      if(expected!==undefined&&sum===expected)return Number(map[key]);
      // A single set cannot suffer from a set-reset counter.
      if(expected===undefined&&getSetsToWinFromRecord(rec)===1&&sum>0&&roots.some(x=>Number(x.game?.setsToWin??x.config?.setsToWin)===1))return Number(map[key]);
    }
  }
  return undefined;
}

function applyRecordedImpacts(m:PlayerMetrics, core:Pick<X01VerifiedCore,"singles"|"doubles"|"triples"|"bulls"|"dbulls"|"misses"|"byNumber"|"impactsComplete"|"observedImpacts">) {
  m.impactsComplete=core.impactsComplete===true && !(Number.isFinite(m.darts)&&m.darts>0&&m.darts!==core.observedImpacts);m.observedImpacts=core.observedImpacts;
  m.byNumber=core.byNumber;
  m.singles=core.singles;m.misses=core.misses;m.doubles=core.doubles??NaN;m.triples=core.triples??NaN;m.bulls=core.bulls??NaN;m.dbulls=core.dbulls??NaN;
  m.segInner=core.singles;m.segOuter=core.singles==null?undefined:0;m.segDouble=core.doubles;m.segTriple=core.triples;m.segMiss=core.misses;
  const rate=(v:number|undefined)=>m.impactsComplete&&core.observedImpacts&&v!=null?100*v/core.observedImpacts:undefined;
  m.singleRate=rate(core.singles);m.doublePct=rate(core.doubles);m.triplePct=rate(core.triples);m.bullPct=rate(core.bulls);m.dbullPct=rate(core.dbulls);
}
function hitCount(m:PlayerMetrics,value:number|undefined){return value!=null&&Number.isFinite(value)?`${value}${m.impactsComplete===false?"+":""}`:"—";}
function applyVerifiedX01Core(m:PlayerMetrics, core:X01VerifiedCore, isolated:boolean) {
  // Copy only values established by the actual chronological replay. A leg
  // never inherits the match's averages, counters, or final score.
  Object.assign(m,core);
  if(core.darts===undefined){m.darts=NaN;}
  if(core.avg3===undefined)m.avg3=NaN;
  if(core.avg1===undefined)m.avg1=NaN;
  if(core.coAtt===undefined)m.coAtt=NaN;
  m.coPct=core.coPct??NaN;
  m.checkoutDartsTotal=core.checkoutDartsTotal;
  m.avgCoDarts=core.checkoutDartsTotal;
  if(isolated)m.dartsToFinish=core.dartsToFinish;
  m.highestNonCO=core.highestNonCO;
  const impactsKnown=core.singles!==undefined;
  // A score-only reconstructed combination is not a recorded dart impact.
  if(!impactsKnown){
    m.singles=undefined;m.misses=undefined;m.doubles=NaN;m.triples=NaN;m.bulls=NaN;m.dbulls=NaN;
    m.byNumber=undefined;m.segInner=undefined;m.segOuter=undefined;m.segDouble=undefined;m.segTriple=undefined;m.segMiss=undefined;
  }else{
    m.segInner=core.singles;m.segOuter=0;m.segDouble=core.doubles;m.segTriple=core.triples;m.segMiss=core.misses;
  }
  const rate=(hits:number|undefined)=>impactsKnown&&core.impactsComplete!==false&&core.darts&&hits!=null?100*hits/core.darts:undefined;
  m.singleRate=rate(core.singles);m.doublePct=rate(core.doubles);m.triplePct=rate(core.triples);m.bullPct=rate(core.bulls);m.dbullPct=rate(core.dbulls);
  m.bustRate=core.visits?100*core.busts/core.visits:undefined;
}

function buildLegBreakdown(
  rec: any,
  players: PlayerLite[],
  visits: VisitRow[]
): LegBreakdown[] {
  if (!rec || !players.length || !visits.length) return [];

  const legsPerSet = getLegsPerSetFromRecord(rec);
  const originalVisits=readX01RecordedVisits(rec);
  const groups = new Map<string, VisitRow[]>();

  for (const visit of visits) {
    const legNo = Math.max(1, Number(visit.legNo || 1) || 1);
    const setNo = Math.max(1, Number(visit.setNo || Math.floor((legNo - 1) / legsPerSet) + 1) || 1);
    const legInSet = Math.max(1, Number(visit.legInSet || ((legNo - 1) % legsPerSet) + 1) || 1);
    const key = `${setNo}:${legInSet}:${legNo}`;
    const normalized = { ...visit, legNo, setNo, legInSet };
    const bucket = groups.get(key) || [];
    bucket.push(normalized);
    groups.set(key, bucket);
  }

  return Array.from(groups.entries())
    .map(([key, rows]) => {
      const first = rows[0] || ({} as VisitRow);
      const legNo = Math.max(1, Number(first.legNo || 1) || 1);
      const setNo = Math.max(1, Number(first.setNo || Math.floor((legNo - 1) / legsPerSet) + 1) || 1);
      const legInSet = Math.max(1, Number(first.legInSet || ((legNo - 1) % legsPerSet) + 1) || 1);
      // Never spread rec/payload here: those objects contain full-match finalScores,
      // rankings, hits, and counters. Scope the replay to the selected leg.
      const mode=getX01OutMode(rec);
      const knownOut=[rec?.payload?.config?.outMode,rec?.resume?.config?.outMode,rec?.summary?.game?.outMode,rec?.summary?.outMode,rec?.payload?.outMode,rec?.config?.outMode,rec?.outMode].some(v=>typeof v==="string"&&/^(single|simple|straight|double|master)$/i.test(v));
      const legRows=rows.map(v=>({...originalVisits[v.idx-1],...v,
        darts:originalVisits[v.idx-1]?.darts??originalVisits[v.idx-1]?.segments??originalVisits[v.idx-1]?.hits??originalVisits[v.idx-1]?.throws??v.darts,
        setNo:1,legInSet:1,matchLegNo:1,legNo:1}));
      const recorded=rows.every(v=>v.recordedScore===true&&!v.reconstructedRound);
      const verified=recorded ? readX01HistoryTvStats({kind:"x01",status:"finished",summary:{game:{startScore:getX01StartScore(rec),outMode:mode,legsPerSet:1,setsToWin:1},visitHistory:legRows}},players.map(p=>p.id),x01EndRawTeams(rec),knownOut?score=>isX01Finishable(score,mode==="simple"?"single":mode):undefined) : null;
      const observed=readX01RecordedImpacts(rec,rows.flatMap(v=>originalVisits[v.idx-1]?[originalVisits[v.idx-1]]:[]));
      const metrics=Object.fromEntries(players.map(p=>{
        const m=emptyMetrics(p), tv=verified?.players[p.id];
        if(tv?.core){applyVerifiedX01Core(m,tv.core,true);m.first9=tv.first9Average;}
        else {
          // No confirmed leg replay: don't substitute whole-match stats or
          // invent zeros from legacy scorePerVisit reconstruction.
          Object.assign(m,{darts:NaN,visits:NaN,points:NaN,avg1:NaN,avg3:NaN,bestVisit:NaN,bestCO:NaN,t60:NaN,t100:NaN,t140:NaN,t180:NaN,coAtt:NaN,coHits:NaN,coPct:NaN,doubles:NaN,triples:NaN,bulls:NaN,dbulls:NaN});
        }
        if(observed[p.id])applyRecordedImpacts(m,observed[p.id]);
        m.remaining=verified?.legSnapshots[0]?.remaining[p.id];
        return [p.id,m];
      }));

      return {
        key,
        legNo,
        setNo,
        legInSet,
        title: `Set ${setNo} — Leg ${legInSet}`,
        winnerId: verified?.legSnapshots[0]?.winnerId ?? null,
        visits: rows,
        metrics,
        tv: verified?.players ?? {},
      } as LegBreakdown;
    })
    .sort((a, b) => a.legNo - b.legNo || a.setNo - b.setNo || a.legInSet - b.legInSet);
}


/* ================================
   Détection colonnes optionnelles
================================ */
function detectAvailability(M: Record<string, PlayerMetrics>) {
  const vals = Object.values(M);
  const any = (k: keyof PlayerMetrics) =>
    vals.some(
      (v) => v[k] != null && Number.isFinite(Number(v[k] as any)) && Number(v[k] as any) !== 0
    );
  const segAny = ["segOuter", "segInner", "segDouble", "segTriple", "segMiss"].some(
    (k) => any(k as any)
  );
  const impactsAny =
    any("doubles") ||
    any("triples") ||
    any("bulls") ||
    any("dbulls") ||
    any("doublePct") ||
    any("triplePct") ||
    any("bullPct") ||
    any("dbullPct");

  return {
    first9: any("first9"),
    dartsToFinish: any("dartsToFinish"),
    highestNonCO: any("highestNonCO"),
    avgCoDarts: any("avgCoDarts"),
    singles: any("singles"),
    misses: any("misses"),
    segments: segAny,
    rates:
      any("doublePct") ||
      any("triplePct") ||
      any("bullPct") ||
      any("dbullPct") ||
      any("coPct") ||
      any("singleRate") ||
      any("bustRate"),
    impacts: impactsAny,
  };
}

/* ================================
   UI de base
================================ */
function Shell({
  go,
  title,
  children,
  canResume,
  resumeId,
  header,
  legendSetNumbers,
}: {
  go: Props['go'];
  title?: string;
  children?: React.ReactNode;
  canResume?: boolean;
  resumeId?: string | null;
  header?: React.ReactNode;
  legendSetNumbers?: number[];
}) {
  const lang = useLangOptional()?.lang ?? "fr";
  const fr = lang.toLowerCase().startsWith("fr");
  const [legendOpen, setLegendOpen] = React.useState(false);
  const legendTitle = fr ? "Légende" : "Legend";
  return (
    <div
      className="x-end"
      style={{ padding: 12, width: "100%", maxWidth: "none", boxSizing: "border-box", margin: "0 auto" }}
    >
      {header ? (
        <div style={{ marginBottom: 10 }}>{header}</div>
      ) : (
        <>
          <button onClick={() => go("stats", { tab: "history" })} style={btn()}>
            ← Retour
          </button>
          <h2 style={{ margin: "10px 0 8px", letterSpacing: 0.3 }}>
            {title || "Fin de partie"}
          </h2>
        </>
      )}
      {children}
      <div className="x01-end-footer" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
        <button
          onClick={() => go("stats", { tab: "history" })}
          style={btn()}
        >
          ← Historique
        </button>
        {canResume && resumeId ? (
          <button
            onClick={() => go("x01", { resumeId })}
            style={btnGold()}
          >
            Reprendre
          </button>
        ) : null}
        {legendSetNumbers !== undefined && (
          <div className="x01-end-legend-trigger">
            <InfoMini size={18} title={legendTitle} content="" onOpen={() => setLegendOpen(true)} />
            <span>{legendTitle}</span>
          </div>
        )}
      </div>
      {legendSetNumbers !== undefined && legendOpen && (
        <RulesModal fixedHeader open={legendOpen} onClose={() => setLegendOpen(false)} title={fr ? "Légende des statistiques" : "Statistics legend"}>
          <dl className="x01-end-legend-list">
            {x01HistoryStatLegend(lang, legendSetNumbers).map(info => (
              <div key={info.short + info.detail}>
                <dt>{info.short}</dt><dd>{info.detail}</dd>
              </div>
            ))}
          </dl>
        </RulesModal>
      )}
    </div>
  );
}
function Panel({
  children,
  style,
  className,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <div
      className={className}
      style={{
        padding: D.cardPad,
        borderRadius: D.radius,
        border: "1px solid rgba(255,255,255,.08)",
        background:
          "radial-gradient(120% 140% at 0% 0%, rgba(255,195,26,.06), transparent 55%), linear-gradient(180deg, rgba(22,22,26,.96), rgba(14,14,16,.98))",
        boxShadow: "0 18px 46px rgba(0,0,0,.35)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
function CardTable({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Panel className="x-card" style={{ padding: D.cardPad }}>
      <h3
        style={{
          margin: "0 0 6px",
          fontSize: D.fsHead + 1,
          letterSpacing: 0.2,
          color: THEME_ACCENT,
        }}
      >
        {title}
      </h3>
      {children}
    </Panel>
  );
}
function Notice({ children }: { children: React.ReactNode }) {
  return (
    <Panel>
      <div style={{ color: "#bbb" }}>{children}</div>
    </Panel>
  );
}
function InfoCard({ children }: { children: React.ReactNode }) {
  return <Panel style={{ color: "#bbb" }}>{children}</Panel>;
}

function SummaryDetailsTabs({
  value,
  onChange,
}: {
  value: "summary" | "details";
  onChange: (value: "summary" | "details") => void;
}) {
  const tab = (key: "summary" | "details", label: string) => {
    const active = value === key;
    return (
      <button
        type="button"
        onClick={() => onChange(key)}
        style={{
          flex: 1,
          border: active ? "1px solid color-mix(in srgb, var(--dc-accent, #f6c256) 57%, transparent)" : "1px solid rgba(255,255,255,.10)",
          background: active
            ? "linear-gradient(180deg,#ffc63a,#ffaf00)"
            : "linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.03))",
          color: active ? "#141417" : "#e8e8ec",
          borderRadius: 999,
          padding: "8px 10px",
          fontSize: 12,
          fontWeight: 1000,
          cursor: "pointer",
          boxShadow: active ? "0 0 16px color-mix(in srgb, var(--dc-accent, #f6c256) 22%, transparent)" : "none",
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        margin: "0 0 10px",
        padding: 4,
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,.08)",
        background: "rgba(255,255,255,.04)",
      }}
    >
      {tab("summary", "Résumé cumulé")}
      {tab("details", "Détails legs")}
    </div>
  );
}

type LegBreakdown = {
  key: string;
  legNo: number;
  setNo: number;
  legInSet: number;
  title: string;
  winnerId: string | null;
  visits: VisitRow[];
  metrics: Record<string, PlayerMetrics>;
  tv: Record<string, X01TvPlayer>;
};

function MatchLegDetails({
  breakdown,
  record,
  lang = "fr",
  players,
  avgSeries,
  avgLegCount,
  tableStyle,
  hideDartDetails = false,
  teamsForOverlay = null,
}: {
  breakdown: LegBreakdown[];
  record: any;
  lang?: string;
  players: PlayerLite[];
  avgSeries: AvgSeries[];
  avgLegCount: number;
  tableStyle: React.CSSProperties;
  hideDartDetails?: boolean;
  teamsForOverlay?: any[] | null;
}) {
  const cols = players.map((p) => ({ key: p.id, title: p.name || "—", player: p }));
  const highlights=React.useMemo(()=>projectX01HistoryHighlights(record),[record]);

  const sets = React.useMemo(() => {
    const map = new Map<number, LegBreakdown[]>();
    for (const leg of breakdown) {
      const setNo = Math.max(1, Number(leg.setNo || 1) || 1);
      const arr = map.get(setNo) || [];
      arr.push(leg);
      map.set(setNo, arr);
    }
    return Array.from(map.entries())
      .map(([setNo, legs]) => ({
        setNo,
        legs: legs.sort((a, b) => a.legInSet - b.legInSet || a.legNo - b.legNo),
      }))
      .sort((a, b) => a.setNo - b.setNo);
  }, [breakdown]);

  const [legSection, setLegSection] = React.useState<EndSection>("score");
  const [activeSet, setActiveSet] = React.useState<number>(sets[0]?.setNo || 1);
  const activeSetObj = sets.find((s) => s.setNo === activeSet) || sets[0];
  const [activeLegKey, setActiveLegKey] = React.useState<string>(activeSetObj?.legs?.[0]?.key || "");

  React.useEffect(() => {
    const setObj = sets.find((s) => s.setNo === activeSet) || sets[0];
    if (!setObj) return;
    if (!setObj.legs.some((leg) => leg.key === activeLegKey)) {
      setActiveLegKey(setObj.legs[0]?.key || "");
    }
  }, [sets, activeSet, activeLegKey]);

  const selectedSet = sets.find((s) => s.setNo === activeSet) || sets[0];
  const selectedLeg =
    selectedSet?.legs.find((leg) => leg.key === activeLegKey) || selectedSet?.legs?.[0];

  // Use only the independently validated replay, never cumulative double totals
  // or inferred intents from the display-only visit reconstruction.
  const legProReplay = React.useMemo(() => {
    if (legSection !== "doubles" && legSection !== "checkout") return null;
    try { return recoverX01Archive(record).data; }
    catch { return null; }
  }, [record, legSection]);
  const legPro = legProReplay && selectedLeg
    ? legProReplay.model.legs.find((l: import('../lib/x01FloatingStats').StatsLeg)=>l.set===selectedLeg.setNo && l.leg===selectedLeg.legInSet)
    : undefined;
  const scopedPressure = legPro && legProReplay && selectedLeg ? buildX01FinishPressure(legProReplay.config,legProReplay.state,legProReplay.model,{set:selectedLeg.setNo,leg:selectedLeg.legInSet}):undefined;
  const legDoublePlayers = legPro && legProReplay
    ? players.map(p=>({id:p.id,name:p.name||"—",stats:{...summarizeDoubleAttempts(legPro.visits.filter((v: import('../lib/x01FloatingStats').StatsVisit)=>v.playerId===p.id),legProReplay.config.outMode),aimed:summarizeAimedDoubles(legPro.visits.filter(v=>v.playerId===p.id),legProReplay.config.outMode)}}))
    : null;

  if (!breakdown.length) {
    return (
      <InfoCard>
        Aucun détail de leg disponible pour ce match. Pour les anciennes sauvegardes, seuls le score cumulé sets/legs et les stats globales peuvent être récupérés.
      </InfoCard>
    );
  }

  const winnerName =
    selectedLeg?.winnerId && players.find((p) => p.id === selectedLeg.winnerId)?.name
      ? players.find((p) => p.id === selectedLeg.winnerId)?.name
      : null;

  // Historical leg summary: same KPI presentation as the cumulative view,
  // but never reuse match-wide achievement totals.
  const legRecords = selectedLeg && legSection === "resume" ? x01MatchRecordKpis(
    players.map(p=>p.id), undefined,
    {...highlights, saved:undefined, events:highlights.events.filter(e=>e.set===selectedLeg.setNo && e.leg===selectedLeg.legInSet)}
  ) : [];
  if (selectedLeg && legSection === "resume" && selectedLeg.winnerId) {
    const pid=selectedLeg.winnerId;
    const verified=selectedLeg.tv[pid];
    const add=(id:string,fr:string,en:string,value:number|undefined)=>{
      if(value!=null&&Number.isFinite(value)&&value>0)legRecords.push({id,playerId:pid,fr,en,value:String(value)});
    };
    add("legFinish","Finish","Checkout",verified?.core?.bestCO);
    if(!teamsForOverlay?.length)add("legDarts","Fléchettes du leg","Leg darts",verified?.bestWinningDarts);
  }
  const legSummarySides = players.map(p=>({id:p.id,name:p.name||"—",color:p.matchColor||THEME_ACCENT,ids:[p.id],avatar:p}));
  const legScoreboard = selectedLeg && legSection === "resume" && !teamsForOverlay?.length ? <div style={{marginBottom:10,borderRadius:10,overflow:"auto",border:"1px solid rgba(255,255,255,.07)",background:"linear-gradient(180deg,rgba(28,28,32,.65),rgba(18,18,20,.65))"}}>
    <table aria-label="Scoreboard de la manche" style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed",minWidth:Math.max(230,90+legSummarySides.length*68)}}>
      <thead><tr><th style={{width:84}}/>{legSummarySides.map(side=><th key={side.id} style={{padding:"9px 3px",color:side.color,fontSize:12}}><div style={{display:"grid",justifyItems:"center",gap:4}}><AvatarBubble player={side.avatar} crowned={side.ids.includes(selectedLeg.winnerId||"")} size={36}/><span style={{maxWidth:"100%",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{side.name}</span></div></th>)}</tr></thead>
      <tbody><tr style={{borderTop:"1px solid rgba(255,255,255,.07)"}}><th scope="row" style={{padding:"7px 5px",fontSize:11,color:"#65ddec",textAlign:"left"}}>LEGS</th>{legSummarySides.map(side=><td key={side.id} style={{textAlign:"center",color:side.color,fontWeight:900,fontSize:19,padding:"6px 2px"}}>{side.ids.includes(selectedLeg.winnerId||"")?1:0}</td>)}</tr>
      <tr style={{borderTop:"1px solid rgba(255,255,255,.07)"}}><th scope="row" style={{padding:"7px 5px",fontSize:11,color:"#c8ccd5",textAlign:"left"}}>Reste</th>{legSummarySides.map(side=>{const values=side.ids.map(id=>selectedLeg.metrics[id]?.remaining);const remaining=values[0];return <td key={side.id} style={{textAlign:"center",color:side.color,fontWeight:900,fontSize:16,padding:"6px 2px"}}>{remaining!=null&&Number.isFinite(remaining)&&values.every(v=>v===remaining)?remaining:"—"}</td>})}</tr></tbody>
    </table>
  </div> : null;

  const legTV=(m:PlayerMetrics):X01TvPlayer=>selectedLeg?.tv[m.id]||{};
  const legVal=(value:number|undefined,decimals=0)=>value==null||!Number.isFinite(value)?"—":value.toFixed(decimals);
  const legRows: RowDef[] = legSection === "score" ? [
                  { label: "Score restant", get: (m) => (m.remaining != null ? f0(m.remaining) : "—") },
                  { label: "AVG3D", get: (m) => f2(m.avg3) },
                  { label: "Avg/1D", get: (m) => f2(m.avg1) },
                  { label: hideDartDetails ? "Best score" : "Best visit", get: (m) => f0(m.bestVisit) },
                  { label: "Darts", get: (m) => f0(m.darts) },
                  { label: hideDartDetails ? "Scores saisis" : "Visits", get: (m) => f0(m.visits) },
                  { label: "Points", get: (m) => f0(m.points) },
                  { label: "Score/visit", get: (m) => m.visits > 0 ? f2(m.points / m.visits) : "—" },
                  { label: "Best CO", get: (m) => f0(m.bestCO) },
                  { label: "CO", get: (m) => f0(m.coAtt) },
                  { label: "CO hits", get: (m) => f0(m.coHits) },
                  { label: "CO %", get: (m) => pct(m.coPct) },
                ] : legSection === "volumes" ? [
                  { label: "AVG3D", get: (m) => f2(m.avg3) },
                  { label: "Avg/1D", get: (m) => f2(m.avg1) },
                  { label: hideDartDetails ? "Best score" : "Best visit", get: (m) => f0(m.bestVisit) },
                  { label: "First 9 · AVG3D", get: m => legTV(m).first9Average==null?"—":legVal(legTV(m).first9Average,2)+(legTV(m).estimatedOpening?"*":"") },
                  { label: "Best First 9 · points", get:m=>legTV(m).bestFirst9==null?"—":legVal(legTV(m).bestFirst9)+(legTV(m).estimatedOpening?"*":"") },
                  { label: "AVG3D · scoring", get:m=>legVal(legTV(m).scoringAverage,2) },
                  { label: "AVG3D · finition", get:m=>legVal(legTV(m).finishAverage,2) },
                  { label: "Meilleure descente · fl.", comparison:"low",get:m=>legVal(legTV(m).bestWinningDarts) },
                  { label: "Darts", get: (m) => f0(m.darts) },
                  { label: hideDartDetails ? "Scores saisis" : "Visits", get: (m) => f0(m.visits) },
                  { label: "Points", get: (m) => f0(m.points) },
                  { label: "Darts→CO", get: (m) => m.dartsToFinish != null ? f0(m.dartsToFinish) : "—" },
                  { label: "Hi non-CO", get: (m) => m.highestNonCO != null ? f0(m.highestNonCO) : "—" },
                ] : legSection === "power" ? [
                  { label: "60–99", get: (m) => f0(m.t60) },
                  { label: "100–139 · Tons", get: (m) => f0(m.t100) },
                  { label: "140–179", get: (m) => f0(m.t140) },
                  { label: "180", get: (m) => f0(m.t180) },
                  ...highlightRows(highlights,m=>!!selectedLeg?.winnerId&&!!selectedLeg?.tv[m.id]?.core,m=>selectedLeg?.metrics[m.id]?.impactsComplete===true,selectedLeg?{set:selectedLeg.setNo,leg:selectedLeg.legInSet}:undefined).filter(r=>r.label!=="BIG FISH · 170"),

                  { label: "Total 100+ (inclusif)",get:m=>legVal(legTV(m).total100) },
                  { label: "Régularité · écart-type (3 fl. confirmées)",comparison:"low",get:m=>legVal(legTV(m).visitDeviation,2) },
                ] : legSection === "checkout" ? [
                  { label: "Best CO", get: (m) => f0(m.bestCO) },
                  { label: "Sorties sous pression",comparison:"none",get:m=>legTV(m).pressureAttempts==null||legTV(m).pressureCheckouts==null?"—":`${legTV(m).pressureCheckouts}/${legTV(m).pressureAttempts}` },
                  { label: "Réussite sous pression %",get:m=>legTV(m).pressureRate==null?"—":`${legVal(legTV(m).pressureRate,1)} %` },
                  { label: "CO", get: (m) => f0(m.coAtt) },
                  { label: "CO hits", get: (m) => f0(m.coHits) },
                  { label: "CO %", get: (m) => pct(m.coPct) },
                  { label: "Darts→CO", get: (m) => m.dartsToFinish != null ? f0(m.dartsToFinish) : "—" },
                  { label: "Darts CO", get: (m) => { return f0(m.checkoutDartsTotal); } },
                  ...highlightRows(highlights,m=>!!selectedLeg?.winnerId&&!!selectedLeg?.tv[m.id]?.core,m=>selectedLeg?.metrics[m.id]?.impactsComplete===true,selectedLeg?{set:selectedLeg.setNo,leg:selectedLeg.legInSet}:undefined).filter(r=>r.label==="BIG FISH · 170"),
                  ...finishRows(scopedPressure,"checkout"),
                ] : legSection === "doubles" ? [...finishRows(scopedPressure,"doubles"),...playerAimRows(id=>legDoublePlayers?.find(p=>p.id===id)?.stats.aimed)] : legSection === "impacts" ? [
                  {label:"Darts",get:m=>f0(m.darts)},
                  {label:"Bust",get:m=>f0(m.busts)},
                  {label:"Bust %",get:(m:PlayerMetrics)=>pct(m.visits > 0 && m.busts != null ? (m.busts / m.visits) * 100 : undefined)},
                  ...(!hideDartDetails ? [
                    {label:"Miss",get:(m:PlayerMetrics)=>m.misses==null?"—":hitCount(m,m.misses)},
                    {label:"Miss %",get:(m:PlayerMetrics)=>pct(m.impactsComplete!==false && m.darts > 0 && m.misses != null ? (m.misses / m.darts) * 100 : undefined)},
                    {label:"Singles",get:(m:PlayerMetrics)=>m.singles==null?"—":hitCount(m,m.singles)},
                    {label:"Singles %",get:(m:PlayerMetrics)=>pct(m.singleRate)},
                    {label:"Doubles",get:(m:PlayerMetrics)=>hitCount(m,m.doubles)},
                    {label:"Dbl %",get:(m:PlayerMetrics)=>pct(m.doublePct)},
                    {label:"Triples",get:(m:PlayerMetrics)=>hitCount(m,m.triples)},
                    {label:"Trpl %",get:(m:PlayerMetrics)=>pct(m.triplePct)},
                    {label:"1/2 BULL",get:(m:PlayerMetrics)=>hitCount(m,m.bulls)},
                    {label:"1/2 BULL %",get:(m:PlayerMetrics)=>pct(m.bullPct)},
                    {label:"BULL",get:(m:PlayerMetrics)=>hitCount(m,m.dbulls)},
                    {label:"BULL %",get:(m:PlayerMetrics)=>pct(m.dbullPct)},
                  ]:[]),
                ] : [];

  return (
    <>
      <div className="x01-end-leg-selectors">
        <div className="x01-end-leg-selector sets"><span>SETS</span><div>{sets.map((set: {setNo: number; legs: LegBreakdown[]})=><button type="button" key={set.setNo} aria-pressed={set.setNo===selectedSet?.setNo} onClick={()=>{setActiveSet(set.setNo);setActiveLegKey(set.legs[0]?.key||"");}}>{set.setNo}</button>)}</div></div>
        <div className="x01-end-leg-selector legs"><div>{[...((selectedSet?.legs||[]))].reverse().map(leg=><button type="button" key={leg.key} aria-pressed={leg.key===selectedLeg?.key} onClick={()=>setActiveLegKey(leg.key)}>{leg.legInSet}</button>)}</div><span>LEGS</span></div>
      </div>
      <EndSectionNav active={legSection} available={["resume","score","volumes","power","impacts","doubles","checkout","evolution","radar","visits","rounds"]} onChange={setLegSection} />

      {legSection === "score" && teamsForOverlay && teamsForOverlay.length >= 2 ? (
        <Panel title="Match équipes" className="x-card" style={{ padding: D.cardPad }}>
          <div style={{ display: "grid", gap: 8 }}>
            {teamsForOverlay.map((t: any, idx: number) => {
              const color = t.color || THEME_ACCENT;
              const logo = x01EndTeamLogo(t);
              return (
                <div key={t.id || t.name || idx} style={{ display: "grid", gridTemplateColumns: "34px 1fr auto", alignItems: "center", gap: 8, border: `1px solid ${color}66`, borderRadius: 14, padding: 8, background: "rgba(255,255,255,.035)" }}>
                  <div style={{ width: 34, height: 34, borderRadius: "50%", overflow: "hidden", border: `2px solid ${color}`, display: "grid", placeItems: "center", background: "rgba(255,255,255,.08)", fontWeight: 1000, color }}>
                    {logo ? <img src={logo} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : String(t.name || "T").slice(0,2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 1000, color }}>{t.name}</div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 11, fontWeight: 900 }}>
                      {(t.players || []).map((m:any) => <span key={m.id} style={{ color:players.find(p=>p.id===m.id)?.matchColor||color }}>{m.name}</span>)}
                    </div>
                  </div>
                  <div style={{ fontWeight: 1000, color, fontSize: 18 }}>{selectedLeg?.winnerId ? (t.playerIds?.includes(selectedLeg.winnerId) ? 1 : 0) : "—"}</div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}

      {selectedLeg ? (
        <Panel key={selectedLeg.key} className="x-card" style={{ padding: D.cardPad }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 6,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: D.fsHead + 1,
                letterSpacing: 0.2,
                color: THEME_ACCENT,
              }}
            >
              Set {selectedLeg.setNo} — Leg {selectedLeg.legInSet}
            </h3>
            {winnerName ? (
              <WinnerChip player={players.find((p) => p.id === selectedLeg.winnerId) || null} label={winnerName} />
            ) : null}
          </div>

          {selectedLeg.winnerId && legSection === "resume" && <EndOfLegOverlay open embedded matchScoreboard={legScoreboard} recordsContent={<X01MatchAchievementPanel players={players} records={legRecords} compact/>} matchColors={Object.fromEntries(players.map(p=>[p.id,p.matchColor||THEME_ACCENT]))} result={legRecapResult(selectedLeg, players, record)} playersById={Object.fromEntries(players.map(p=>[p.id,p])) as any} teams={teamsForOverlay?.map(t=>({...t,score:t.playerIds?.includes(selectedLeg.winnerId)?1:0,matchScore:t.playerIds?.includes(selectedLeg.winnerId)?1:0,legsWon:t.playerIds?.includes(selectedLeg.winnerId)?1:0})) as any} visitHistory={selectedLeg.visits} onClose={() => {}} />}{legSection === "resume" && !selectedLeg.winnerId && <InfoCard>Résumé de cette manche non vérifiable.</InfoCard>}
          {legRows.length>0 && <TableColMajor
            columns={cols}
            rowGroups={[
              {
                rows: [
                  ...legRows,

                ],
              },
            ]}
            dataMap={selectedLeg.metrics}
            tableStyle={tableStyle}
          />}

          {(legSection === "doubles"||legSection === "checkout")&&<TeamFinishTable pressure={scopedPressure} teams={teamsForOverlay} rows={[...finishRows(scopedPressure,legSection),...(legSection==="doubles"?collectiveAimRows(teamsForOverlay,id=>legDoublePlayers?.find(p=>p.id===id)?.stats.aimed,false):[])]} title={legSection==="doubles"?"Doubles · équipes":"Checkout · équipes"} tableStyle={tableStyle}/>}
          {legSection === "doubles" && (legDoublePlayers ? <DoubleDonuts players={legDoublePlayers.map(p=>({...p,color:players.find(player=>player.id===p.id)?.matchColor,stats:{...p.stats,targets:p.stats.targets.filter(t=>t.attempts||t.unknown)}}))}/> : <InfoCard>Doubles de finition non vérifiables pour ce leg.</InfoCard>)}
          {legSection === "evolution" && <><h3>Évolution AVG3D — ensemble du match</h3><AvgLegChart series={avgSeries} count={avgLegCount}/></>}
          {legSection === "radar" && (hideDartDetails ? <InfoCard>Impacts indisponibles en saisie score total.</InfoCard> : <div className="x01-end-donut-grid">{players.map(p=>{const m=selectedLeg.metrics[p.id];return m?.byNumber ? <div key={p.id}><b style={{color:p.matchColor}}>{p.name}</b>{m.impactsComplete===false&&<small style={{display:"block"}}>Impacts confirmés uniquement</small>}<HitsRadar m={m} color={p.matchColor}/><HitsBySegmentBlock m={m}/></div> : <div key={p.id}>{p.name} · Impacts indisponibles</div>;})}</div>)}
          {legSection === "visits" && <div style={{ marginTop: 8 }}>
            <VisitsList
              visits={selectedLeg.visits.map((v, idx) => ({ ...v, idx: idx + 1 }))}
              playersById={Object.fromEntries(players.map((p) => [p.id, p]))}
              hideDartDetails={hideDartDetails}
            />
          </div>}
          {legSection === "rounds" && <RoundScoresPanel breakdown={[selectedLeg]} players={players} teams={teamsForOverlay} record={record} highlights={highlights} />}
        </Panel>
      ) : null}
    </>
  );
}

function Trophy(props: any) {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} {...props}>
      <path
        fill="currentColor"
        d="M6 2h12v2h3a1 1 0 0 1 1 1v1a5 5 0 0 1-5 5h-1.1A6 6 0 0 1 13 13.9V16h3v2H8v-2h3v-2.1A6 6 0 0 1 8.1 11H7A5 5 0 0 1 2 6V5a1 1 0 0 1 1-1h3V2Z"
      />
    </svg>
  );
}

function ArrowLeftIcon(props: any) {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} {...props}>
      <path
        fill="currentColor"
        d="M14.7 5.3a1 1 0 0 1 0 1.4L10.41 11H20a1 1 0 1 1 0 2h-9.59l4.3 4.3a1 1 0 1 1-1.42 1.4l-6-6a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.41 0Z"
      />
    </svg>
  );
}

function ShareIcon(props: any) {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} {...props}
      fill="none" stroke="currentColor" strokeWidth={1.35}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.4 10.7 15.6 6.5 M8.4 13.3l7.2 4.2" />
      <circle cx="6" cy="12" r="2.8" />
      <circle cx="18" cy="5" r="2.8" />
      <circle cx="18" cy="19" r="2.8" />
    </svg>
  );
}

function modeTitleFromRec(rec: any) {
  const raw =
    rec?.summary?.mode ||
    rec?.game?.mode ||
    rec?.summary?.kind ||
    rec?.kind ||
    "Fin de partie";
  const value = String(raw || "Fin de partie").replace(/_/g, " ").trim();
  if (!value) return "Fin de partie";
  return value.toUpperCase();
}

function AvatarBubble({
  player,
  crowned,
  size = 34,
}: {
  player: PlayerLite;
  crowned?: boolean;
  size?: number;
}) {
  return (
    <div
      className="x-player-avatar"
      style={{
        position: "relative",
        width: size,
        height: size,
        borderRadius: 999,
        border: player.matchColor ? `2px solid ${player.matchColor}` : crowned
          ? "2px solid color-mix(in srgb, var(--dc-accent, #f6c256) 88%, transparent)"
          : "2px solid rgba(255,255,255,.18)",
        boxShadow: crowned
          ? "0 0 16px color-mix(in srgb, var(--dc-accent, #f6c256) 28%, transparent)"
          : "0 6px 14px rgba(0,0,0,.22)",
        overflow: "hidden",
        background: "linear-gradient(180deg,#2a2a31,#121218)",
        display: "grid",
        placeItems: "center",
        color: "#fff",
        fontSize: Math.max(9, Math.round(size * 0.32)),
        fontWeight: 900,
        flex: "0 0 auto",
      }}
      title={player?.name || "Joueur"}
    >
      <ProfileAvatar profile={player.medallionProfile || player} size={Math.max(1, size - 4)} noFrame showStars={false} loading="eager" />
    </div>
  );
}

function getAvatarSrc(player?: PlayerLite | null): string | null {
  return (
    player?.avatarDataUrl ||
    player?.avatarUrl ||
    player?.photoUrl ||
    player?.imageUrl ||
    null
  );
}

function WinnerChip({ player, label }: { player: PlayerLite | null; label: string }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "3px 8px 3px 4px",
        borderRadius: 999,
        border: "1px solid color-mix(in srgb, var(--dc-accent, #f6c256) 30%, transparent)",
        background: "color-mix(in srgb, var(--dc-accent, #f6c256) 10%, transparent)",
        color: THEME_ACCENT,
        fontSize: 10.5,
        fontWeight: 1000,
        whiteSpace: "nowrap",
      }}
    >
      <div style={{ position: "relative", display: "inline-flex" }}>
        {player ? <AvatarBubble player={player} crowned size={26} /> : <div style={{ width: 26, height: 26, borderRadius: 999, background: "rgba(255,255,255,.08)" }} />}
        <span
          style={{
            position: "absolute",
            right: -3,
            bottom: -3,
            width: 14,
            height: 14,
            borderRadius: 999,
            display: "grid",
            placeItems: "center",
            background: "linear-gradient(180deg,#ffe58a,#ffb300)",
            color: "#17130a",
            boxShadow: "0 0 8px color-mix(in srgb, var(--dc-accent, #f6c256) 32%, transparent)",
            border: "1px solid rgba(0,0,0,.25)",
          }}
        >
          <Trophy width={8} height={8} />
        </span>
      </div>
      <span>{label}</span>
    </div>
  );
}

// Adapt the already reconstructed per-leg data to the existing recap component.
function legRecapResult(leg: LegBreakdown, players: PlayerLite[], record: any): LegacyLegResult {
  const map = (key: keyof PlayerMetrics) => Object.fromEntries(players.flatMap(p => {
    const value = leg.metrics[p.id]?.[key];
    return typeof value === "number" && Number.isFinite(value) ? [[p.id,value]] : [];
  }));
  const remaining = map("remaining");
  return {legNo:leg.legNo,winnerId:leg.winnerId || "",finishedAt:record?.updatedAt ?? record?.createdAt ?? 0,
    remaining,darts:map("darts"),visits:map("visits"),avg3:map("avg3"),points:map("points"),
    bestVisit:map("bestVisit"),bestCheckout:map("bestCO"),h60:map("t60"),h100:map("t100"),h140:map("t140"),h180:map("t180"),
    coAtt:map("coAtt"),coHits:map("coHits"),doubles:map("doubles"),triples:map("triples"),bulls:map("bulls"),dbull:map("dbulls"),miss:map("misses"),bust:map("busts")};
}

// Show the remaining score only when the archived before/after pair is reliable.
function archivedRoundRemaining(v: Pick<VisitRow,"recordedScore"|"reconstructedRound"|"scoreBefore"|"scoreAfter"|"score"|"bust"|"finish">): number | null {
  if(v.recordedScore!==true||v.reconstructedRound) return null;
  const before=v.scoreBefore, after=v.scoreAfter;
  if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after)||before<0||after<0||after>before) return null;
  if(v.bust) return !v.finish&&after===before?after:null;
  if(before-after>180||(v.score!=null&&v.score!==before-after)||(v.finish&&after!==0)||(!v.finish&&after===0)) return null;
  return after;
}

function RoundScoresPanel({ breakdown, players, teams, record, highlights }: { breakdown: LegBreakdown[]; players: PlayerLite[]; teams?: any[] | null; record:any; highlights:ReturnType<typeof projectX01HistoryHighlights> }) {
  const [legKey,setLegKey] = React.useState("");
  const [page,setPage] = React.useState(0);
  const leg = breakdown.find(l=>l.key===legKey) || breakdown[0];
  if (!leg) return <div className="x01-end-empty">Aucune manche archivée pour cette partie.</div>;
  const byId = Object.fromEntries(players.map(p=>[p.id,p]));
  const colors=x01RecordPlayerColors(record,players.map(p=>p.id));
  const grouped = new Set<string>();
  const groups = (teams || []).flatMap(t=>{
    const members: string[] = (t.playerIds || []).filter((id:string)=>byId[id]&&!grouped.has(id));
    members.forEach(id=>grouped.add(id));
    return members.length ? [{id:`team:${t.id || t.name}`,name:String(t.name || "Équipe"),members,avatar:x01EndTeamLogo(t) || getAvatarSrc(byId[members[0]!])}] : [];
  });
  for(const p of players) if(!grouped.has(p.id)) groups.push({id:`player:${p.id}`,name:p.name || "—",members:[p.id],avatar:getAvatarSrc(p)});
  const sides: X01RoundSide[] = groups.map(g=>{
    const visits = leg.visits.filter(v=>g.members.includes(v.playerId));
    const last = visits.at(-1);
    const known = g.members.flatMap(id=>{const metric=leg.metrics[id];return metric?[metric]:[];});
    const darts = known.reduce((n,m)=>n+m.darts,0);
    const points = known.reduce((n,m)=>n+m.points,0);
    const avg = g.members.length===1 ? known[0]?.avg3 : darts>0 ? points/darts*3 : null;
    return {...g,color:colors[g.members[0]],remaining:known[0]?.remaining ?? null,average:typeof avg==='number'&&Number.isFinite(avg)&&darts>0?avg.toFixed(2):"—"};
  });
  const perSide: X01RoundVisit[][] = groups.map(g=>leg.visits.filter(v=>g.members.includes(v.playerId)).map((v,i)=>({
    id:i,playerName:byId[v.playerId]?.name || "—",color:colors[v.playerId],verified:v.recordedScore===true&&!v.reconstructedRound,nine:highlights.events.some(e=>e.visitId===v.idx&&e.playerId===v.playerId&&e.id==="nine"),bigFish:highlights.events.some(e=>e.visitId===v.idx&&e.playerId===v.playerId&&e.id==="bigFish"),score:v.bust?0:typeof v.score==="number"&&Number.isFinite(v.score)?v.score:Number.isFinite(v.scoreBefore)&&Number.isFinite(v.scoreAfter)?Math.max(0,v.scoreBefore-v.scoreAfter):null,bust:v.bust,finish:v.finish,after:archivedRoundRemaining(v),
  })));
  const count = Math.max(0,...perSide.map(v=>v.length));
  const pageSize=8, pages=Math.max(1,Math.ceil(count/pageSize)), current=Math.min(page,pages-1);
  const index=breakdown.indexOf(leg);
  const select=(key:string)=>{setLegKey(key);setPage(0);};
  return <div className="x01-end-archived-rounds" style={{"--xfs-accent":THEME_ACCENT} as React.CSSProperties}>
    {breakdown.length>1 && <div className="xfs-leg-nav">
      <button type="button" disabled={index<=0} onClick={()=>breakdown[index-1] && select(breakdown[index-1]!.key)} aria-label="Manche précédente">‹</button>
      <label className="xfs-leg-select-shell"><span className="xfs-leg-select-label">Navigation</span><select aria-label="Manche sélectionnée" value={leg.key} onChange={e=>select(e.target.value)}>{breakdown.map(l=><option key={l.key} value={l.key}>Set {l.setNo} · Leg {l.legInSet}</option>)}</select></label>
      <button type="button" disabled={index>=breakdown.length-1} onClick={()=>breakdown[index+1] && select(breakdown[index+1]!.key)} aria-label="Manche suivante">›</button>
    </div>}
    {pages>1 && <div className="x01-end-visit-pages"><button type="button" aria-label="Page précédente" disabled={current===0} onClick={()=>setPage(current-1)}>‹</button><span>Page {current+1} / {pages}</span><button type="button" aria-label="Page suivante" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>›</button></div>}
    {leg.visits.some(v=>v.reconstructedRound) && <div className="x01-end-empty">Rounds reconstitués à partir des scores archivés : ordre et manches non certifiés.</div>}
    <X01RoundTable sides={sides} perSide={perSide.map(v=>v.slice(current*pageSize,(current+1)*pageSize))} offset={current*pageSize} labels={{title:"Scores par round",remaining:"RESTE",average:"Moy. 3D",bust:"BUST"}} />
    {!count && <div className="x01-end-empty">Aucune volée disponible.</div>}
  </div>;
}

/* ================================
   Table COL-MAJOR (lignes = stats)
================================ */
type Col = {
  key: string;
  title: string;
  player?: PlayerLite;
  rank?: number;
  remaining?: number | null;
};
type RowDef = { label: string; get: (m: PlayerMetrics) => string | number; comparison?: "none" | "high" | "low" | "confirmedHigh" };

function winningLegRows(players:Record<string,X01TvPlayer>):RowDef[]{
  const entries=Object.values(players).flatMap(p=>p.winningLegDetails??[]);
  const key=(l:typeof entries[number])=>l.set&&l.within?`S${l.set} / L${l.within}`:`L${l.global??"?"}`;
  const keys=[...new Set(entries.map(key))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  return keys.map((k):RowDef=>({label:`Fl. · ${k}`,comparison:"none",get:m=>players[m.id]?.winningLegDetails?.find(l=>key(l)===k)?.darts??"—"}));
}
function highlightRows(projection:ReturnType<typeof projectX01HistoryHighlights>,scoresKnown:(m:PlayerMetrics)=>boolean,dartsKnown:(m:PlayerMetrics)=>boolean,scope?:{set:number;leg:number}):RowDef[]{
  const labels:[string,X01HistoryHighlight][]=[["BIG FISH · 170","bigFish"],["9-DARTER","nine"],["9-DARTER manqués","nineMiss"]];
  return labels.filter(([,id])=>id==="bigFish"||(Number(projection.rules.startScore)===501&&projection.rules.outMode==="double"&&!["team","teams"].includes(String(projection.rules.gameMode))&&!(Array.isArray(projection.rules.teams)&&projection.rules.teams.length))).map(([label,id]):RowDef=>({label,comparison:id==="nineMiss"?"low":"confirmedHigh",get:m=>historyHighlightValue(projection,m.id,id,scoresKnown(m)&&(id==="bigFish"||dartsKnown(m)),scope)}));
}

function pressureRow(pressure:X01FinishPressureV1|undefined,id:string){
  return pressure?.complete?pressure.rows.find(r=>r.id===id||r.id===`player:${id}`):undefined;
}
function streakValue(s:FinishStreak|undefined,key:"best"|"current"){
  return s?`${s[key]}${s.uncertain?"+":""}`:"—";
}
function finishRows(pressure:X01FinishPressureV1|undefined,section:"checkout"|"doubles"):RowDef[]{
  if(!pressure?.complete)return [];
  const rows:RowDef[]=[];
  const row=(m:PlayerMetrics)=>pressureRow(pressure,m.id);
  const number=(v:number|null|undefined)=>v==null?"—":String(v);
  const percent=(c:FinishCounts|undefined)=>c?.rate==null?"—":`${c.rate.toFixed(1)} %`;
  const levels:FinishLevel[]=["leg","set","match"];
  for(const k of levels){
    const c=(m:PlayerMetrics)=>section==="doubles"?row(m)?.doubleFinishes?.[k]:row(m)?.level[k];
    const label=section==="doubles"?`Doubles ${k}`:`Fl. ${k}`;
    rows.push({label:`${label} tentées`,comparison:"confirmedHigh",get:m=>{const x=c(m);return x?`${x.attempts}${x.unknown||x.unobservedVisits?"+":""}`:"—";}},
      {label:`${label} réussies`,comparison:"high",get:m=>number(c(m)?.successes)},
      {label:`${label} %`,get:m=>percent(c(m))});
    if(section==="doubles")rows.push({label:`Série doubles ${k} max`,comparison:"confirmedHigh",get:m=>streakValue(row(m)?.streaks?.doubles[k],"best")});
  }
  if(section==="doubles")rows.push({label:"Série doubles actuelle",comparison:"confirmedHigh",get:m=>streakValue(row(m)?.streaks?.doubles.leg,"current")});
  else {
    for(const [label,key] of [["Fl. sous pression","pressure"],["Adversaire sur finish","againstCheckout"],["Première fl. de finish","firstDart"]] as const){
      rows.push({label:`${label} (R/T)`,comparison:"none",get:m=>{const c=row(m)?.[key];return c?`${c.successes}/${c.attempts}${c.unknown||c.unobservedVisits?"+":""}`:"—";}},
        {label:`${label} %`,get:m=>percent(row(m)?.[key])});
    }
    for(const k of [1,2,3])rows.push({label:`Finish en ${k} fl.`,get:m=>number(row(m)?.finishLengths[k-1])});
    rows.push({label:"Bust sur finish possible",comparison:"low",get:m=>number(row(m)?.checkoutBusts)},
      {label:"Max checkout sous pression",get:m=>number(row(m)?.maxPressureCheckout)});
  }
  return rows;
}
function playerAimRows(read:(id:string)=>import("../lib/x01FloatingStats").X01AllDoubleStats|undefined):RowDef[]{
  const ratio=(id:string,key:"all"|"preparation"|"finishing")=>{const a=read(id);if(!a)return "—";const r=key==="all"?a:a[key];return `${r.successes}/${r.attempts}${r.unknown||a.scoreOnly||a.syntheticDarts?"+":""}`;};
  return [
    {label:"Tous doubles visés · R/T",comparison:"none",get:m=>ratio(m.id,"all")},
    {label:"Précision doubles",get:m=>pct(read(m.id)?.rate??undefined)},
    {label:"Préparation · R/T",comparison:"none",get:m=>ratio(m.id,"preparation")},
    {label:"Préparation %",get:m=>pct(read(m.id)?.preparation.rate??undefined)},
    {label:"Fl. non qualifiées",comparison:"none",get:m=>read(m.id)?.unknown??"—"},
  ];
}
function collectiveAimRows(teams:any[]|null|undefined,read:(id:string)=>import("../lib/x01FloatingStats").X01AllDoubleStats|undefined,incomplete:boolean):RowDef[]{
  if(!teams?.length)return [];
  const sum=(m:PlayerMetrics,key:"all"|"preparation"|"finishing")=>{
    const t=teams.find(t=>`team:${t.id}`===m.id);if(!t)return null;
    const items=(t.playerIds as string[]).map(read);if(items.some(a=>!a))return null;
    const values=items.map(a=>key==="all"?a!:a![key]);
    const attempts=values.reduce((n,a)=>n+a.attempts,0),successes=values.reduce((n,a)=>n+a.successes,0);
    const partial=incomplete||items.some(a=>!!(a!.scoreOnly||a!.syntheticDarts))||values.some(a=>a.unknown>0);
    return {ratio:`${successes}/${attempts}${partial?"+":""}`,rate:!partial&&attempts?100*successes/attempts:undefined};
  };
  return (["all","preparation","finishing"] as const).flatMap((key,i)=>[
    {label:["Tous doubles · R/T","Préparation · R/T","Doubles finish · R/T"][i],get:(m:PlayerMetrics)=>sum(m,key)?.ratio??"—",comparison:"none" as const},
    {label:["Précision doubles","Préparation %","Doubles finish %"][i],get:(m:PlayerMetrics)=>pct(sum(m,key)?.rate)}
  ]);
}
function TeamFinishTable({pressure,teams,rows,title,tableStyle}:{pressure?:X01FinishPressureV1;teams?:any[]|null;rows:RowDef[];title:string;tableStyle:React.CSSProperties}){
  if(!pressure?.complete||!teams||teams.length<2||!rows.length)return null;
  const columns:Col[]=teams.flatMap(t=>{
    const id=`team:${t.id}`;
    if(!pressureRow(pressure,id))return [];
    return [{key:id,title:t.name,player:{id,name:t.name,avatarUrl:x01EndTeamLogo(t),matchColor:t.color}}];
  });
  return columns.length>=2?<CardTable title={title}><TableColMajor columns={columns} dataMap={Object.fromEntries(columns.map(c=>[c.key,emptyMetrics({id:c.key,name:c.title})]))} rowGroups={[{rows}]} tableStyle={tableStyle}/></CardTable>:null;
}

type CellTone = "best" | "neutral";

// Keep the full metric key for comparison logic; abbreviate only the rendered label.
function HistoryStatLabel({ label, lang }: { label: string; lang: string }) {
  const info = x01HistoryStatLabel(label, lang);
  return <span className="x01-end-stat-short" title={info.detail || info.title}>
    <span className="x01-end-stat-short-text">{info.short}</span>
  </span>;
}

// Separate component: the language hook is unconditional, even when the parent switches views.
function DuelStatsHeaderArt() {
  const lang = useLangOptional()?.lang ?? "fr";
  const fr = lang.toLowerCase().startsWith("fr");
  const label = fr ? "Statistiques" : "Statistics";
  const artStyle: React.CSSProperties = {
    position: "absolute", inset: 0, width: "100%", height: "100%",
    objectFit: "contain", objectPosition: "center",
    // Blend only the artwork edges into the shared anthracite header surface.
    maskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
    WebkitMaskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
    pointerEvents: "none", userSelect: "none", maxWidth: "none", maxHeight: "none",
  };
  return (
    <div className="x-th x01-stats-cell-v42" data-mss-stats-art="v44"
      role="img" aria-label={label}
      style={{ ...thStyle(false), position: "relative", top: "auto", padding: 0,
        minWidth: 0, minHeight: 76, alignSelf: "stretch", overflow: "hidden",
        containerType: "size", containerName: "x01-stats-v42",
        background: "transparent" }}>
      <img className="x01-stats-compact-v42" src={fr ? statsCompactFr : statsCompactEn}
        alt="" aria-hidden="true" decoding="async" style={{ ...artStyle, display: "block" }} />
      <img className="x01-stats-wide-v42" src={fr ? statsWideFr : statsWideEn}
        alt="" aria-hidden="true" decoding="async" style={{ ...artStyle, display: "none" }} />
    </div>
  );
}

function TableColMajor({
  columns,
  rowGroups,
  dataMap,
  tableStyle,
}: {
  columns: Col[];
  rowGroups: { rows: RowDef[] }[];
  dataMap: Record<string, PlayerMetrics>;
  tableStyle?: React.CSSProperties;
}) {
  const lang = useLangOptional()?.lang ?? "fr";
  const rows = rowGroups.flatMap((g) => g.rows);
  const isDuel = columns.length === 2;

  const rankForRow = (row: RowDef): Record<string, CellTone> => {
    if (row.comparison === "none" || ["Darts","Visits","Scores saisis","CO","Darts CO"].includes(row.label)) return {};
    const vals = columns
      .map((c) => ({ key: c.key, value: parseStatNumber(row.get(dataMap[c.key] || emptyMetrics({ id: c.key })),row.comparison==="confirmedHigh") }))
      .filter((x) => Number.isFinite(x.value));
    if (vals.length < 2 || vals.length !== columns.length) return {};
    const sorted = [...vals].sort((a, b) =>
      (row.comparison === "low" || (row.comparison !== "high" && isLowBetterRow(row.label))) ? a.value - b.value : b.value - a.value
    );
    const best = sorted[0]?.value;
    if (!Number.isFinite(best)) return {};

    // IMPORTANT VISUEL : on ne colore QUE le meilleur unique.
    // S'il y a égalité sur la meilleure valeur, on ne colore rien.
    const bestCount = vals.filter((x) => x.value === best).length;
    if (bestCount !== 1) return {};

    return Object.fromEntries(
      vals.map((x) => [x.key, x.value === best ? "best" : "neutral"])
    ) as Record<string, CellTone>;
  };

  if (isDuel) {
    const left = columns[0];
    const right = columns[1];
    const leftM = dataMap[left.key] || emptyMetrics({ id: left.key });
    const rightM = dataMap[right.key] || emptyMetrics({ id: right.key });

    return (
      <>
      <div className="x-table x-table-duel" style={{ ...tableWrapStyle(), overflow: "hidden" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(94px,1.15fr) minmax(0,1fr)",
            alignItems: "stretch",
            background: "#181b21",
            borderBottom: "1px solid rgba(255,255,255,.06)",
          }}
        >
          <div className="x-th x01-end-duel-player left" style={{ ...thStyle(false), textAlign: "left", position: "relative", top: "auto", background: "transparent" }}>
            <DuelPlayerHeader col={left} align="left" />
          </div>
          <DuelStatsHeaderArt />
          <div className="x-th x01-end-duel-player right" style={{ ...thStyle(false), textAlign: "right", position: "relative", top: "auto", background: "transparent" }}>
            <DuelPlayerHeader col={right} align="right" />
          </div>
        </div>

        {rows.map((r, ri) => {
          const tones = rankForRow(r);
          const leftBest = tones[left.key] === "best";
          const rightBest = tones[right.key] === "best";
          return (
            <DuelStatRow
              key={`duel-r-${ri}`}
              label={r.label}
              lang={lang}
              leftValue={r.get(leftM)}
              rightValue={r.get(rightM)}
              leftBest={leftBest}
              rightBest={rightBest}
              leftColor={left.player?.matchColor}
              rightColor={right.player?.matchColor}
            />
          );
        })}
      </div>
      </>
    );
  }

  return (
    <>
    <div className="x-table" style={tableWrapStyle()}>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th className="x-th" style={thStyle(true)}>Stat</th>
            {columns.map((c) => (
              <th key={c.key} className="x-th" style={thStyle(false)}>
                <PlayerColHeader col={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => {
            const tones = rankForRow(r);
            return (
              <tr key={`r-${ri}`}>
                <td className="x-td" style={tdStyle(true)}><HistoryStatLabel label={r.label} lang={lang} /></td>
                {columns.map((c) => {
                  const m = dataMap[c.key] || emptyMetrics({ id: c.key });
                  return (
                    <td key={c.key} className="x-td" style={{ ...tdStyle(false), ...valueToneStyle(tones[c.key],c.player?.matchColor) }}>
                      {r.get(m)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

function DuelStatRow({
  label,
  lang,
  leftValue,
  rightValue,
  leftBest,
  rightBest,
  leftColor=THEME_ACCENT,
  rightColor=THEME_ACCENT,
}: {
  label: string;
  lang: string;
  leftValue: string | number;
  rightValue: string | number;
  leftBest: boolean;
  rightBest: boolean;
  leftColor?:string;
  rightColor?:string;
}) {
  const strong=(color:string)=>`color-mix(in srgb, ${color} 96%, transparent)`;
  const soft=(color:string)=>`color-mix(in srgb, ${color} 44%, transparent)`;
  const whiteStrong = "rgba(255,255,255,.72)";
  const whiteSoft = "rgba(255,255,255,.18)";

  // V32 : le fondu part des valeurs et se termine vers le libellé central.
  const leftLine = leftBest
    ? `linear-gradient(270deg, rgba(255,255,255,0) 0%, ${soft(leftColor)} 54%, ${strong(leftColor)} 100%)`
    : `linear-gradient(270deg, rgba(255,255,255,0) 0%, ${whiteSoft} 54%, ${whiteStrong} 100%)`;
  const rightLine = rightBest
    ? `linear-gradient(270deg, ${strong(rightColor)} 0%, ${soft(rightColor)} 46%, rgba(255,255,255,0) 100%)`
    : `linear-gradient(270deg, ${whiteStrong} 0%, ${whiteSoft} 46%, rgba(255,255,255,0) 100%)`;

  const valueBase: React.CSSProperties = {
    position: "relative",
    padding: `${D.padCellV}px ${D.padCellH}px 7px`,
    color: "#e8e8ec",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    fontVariantNumeric: "tabular-nums",
    borderTop: "1px solid rgba(255,255,255,.05)",
    fontSize: D.fsBody,
    fontWeight: 760,
    lineHeight: 1.15,
    minWidth: 0,
  };

  const lineBase: React.CSSProperties = {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 2,
    height: 2,
    borderRadius: 999,
    opacity: .95,
    pointerEvents: "none",
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0,1fr) minmax(94px,1.15fr) minmax(0,1fr)",
        alignItems: "stretch",
      }}
    >
      <div className="x01-end-duel-value" style={{ ...valueBase, textAlign: "left", ...valueToneStyle(leftBest ? "best" : "neutral",leftColor) }}>
        {leftValue}
        <span
          aria-hidden="true"
          style={{
            ...lineBase,
            background: leftLine,
            boxShadow: leftBest ? `0 0 9px color-mix(in srgb, ${leftColor} 48%, transparent)` : "none",
          }}
        />
      </div>
      <div className="x01-end-duel-label"
        style={{
          ...valueBase,
          textAlign: "center",
          color: "rgba(255,255,255,.90)",
          fontSize: D.fsBody,
          fontWeight: 800,
          textTransform: "none",
          letterSpacing: 0,
          paddingInline: 3,
        }}
      >
        <HistoryStatLabel label={label} lang={lang} />
      </div>
      <div className="x01-end-duel-value" style={{ ...valueBase, textAlign: "right", ...valueToneStyle(rightBest ? "best" : "neutral",rightColor) }}>
        {rightValue}
        <span
          aria-hidden="true"
          style={{
            ...lineBase,
            background: rightLine,
            boxShadow: rightBest ? `0 0 9px color-mix(in srgb, ${rightColor} 48%, transparent)` : "none",
          }}
        />
      </div>
    </div>
  );
}

function tableWrapStyle(): React.CSSProperties {
  return {
    overflowX: "auto",
    border: "1px solid rgba(255,255,255,.08)",
    borderRadius: D.radius,
    background: "linear-gradient(90deg, rgba(255,255,255,.025), rgba(255,255,255,.01))",
  };
}

function DuelPlayerHeader({ col, align }: { col: Col; align: "left" | "right" }) {
  const player: PlayerLite = col.player || { id: col.key, name: col.title };
  const remainingTone = player.matchColor||THEME_ACCENT;
  const avatarNode = (
    <div style={{ position: "relative", display: "inline-flex", flex: "0 0 auto" }}>
      <AvatarBubble player={player} crowned={col.rank === 1} size={30} />
      {col.rank ? <RankBadge rank={col.rank} /> : null}
    </div>
  );
  const textNode = (
    <div style={{ display: "grid", gap: 2, minWidth: 0, justifyItems: align === "left" ? "start" : "end" }}>
      <span className="x01-end-duel-name" style={{color:remainingTone}}>{col.title}</span>
      {col.remaining != null ? (
        <span
          style={{
            fontSize: 10,
            lineHeight: 1,
            fontWeight: 1000,
            color: remainingTone,
            textShadow: col.rank === 1 ? `0 0 10px color-mix(in srgb, ${player.matchColor||THEME_ACCENT} 28%, transparent)` : "none",
          }}
        >
          {f0(col.remaining)}
        </span>
      ) : null}
    </div>
  );
  return (
    <>
      <div className="x01-end-duel-avatar" aria-hidden="true">
        <ProfileAvatar profile={player.medallionProfile || player} size={165} noFrame showStars={false} showDartOverlay={false} fallbackMode="local" loading="eager" />
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: align === "left" ? "flex-start" : "flex-end", gap: 8, minWidth: 0 }}>
        {align === "right" ? <>{textNode}{avatarNode}</> : <>{avatarNode}{textNode}</>}
      </div>
    </>
  );
}

function PlayerColHeader({ col, align = "center" }: { col: Col; align?: "left" | "center" | "right" }) {
  const player: PlayerLite = col.player || { id: col.key, name: col.title };
  return (
    <div
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center",
        justifyContent: "center",
        gap: 3,
        minWidth: 42,
      }}
      title={col.title}
    >
      <div style={{ position: "relative", display: "inline-flex" }}>
        <AvatarBubble player={player} crowned={col.rank === 1} size={30} />
        {col.rank ? <RankBadge rank={col.rank} /> : null}
      </div>
      <span style={{color:player.matchColor||THEME_ACCENT,fontWeight:850}}>{col.title}</span>
      {col.remaining != null ? (
        <span
          style={{
            fontSize: 10,
            lineHeight: 1,
            fontWeight: 1000,
            color: player.matchColor||THEME_ACCENT,
            textShadow: col.rank === 1 ? `0 0 10px color-mix(in srgb, ${player.matchColor||THEME_ACCENT} 28%, transparent)` : "none",
          }}
        >
          {f0(col.remaining)}
        </span>
      ) : null}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className="x-rank-badge"
      style={{
        position: "absolute",
        top: -7,
        right: -7,
        width: 16,
        height: 16,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        fontSize: 9,
        fontWeight: 1000,
        color: rank === 1 ? "#15110a" : "#101116",
        background: rank === 1 ? THEME_ACCENT : "rgba(255,255,255,.82)",
        border: "1px solid rgba(0,0,0,.38)",
        boxShadow: rank === 1 ? "0 0 12px color-mix(in srgb, var(--dc-accent, #f6c256) 34%, transparent)" : "0 2px 8px rgba(0,0,0,.35)",
      }}
    >
      {rank}
    </span>
  );
}

function parseStatNumber(value: string | number,confirmed=false): number {
  if (typeof value === "number") return value;
  if(String(value).includes("/")||(!confirmed&&String(value).includes("+")))return Number.NaN;
  const cleaned = String(value ?? "")
    .replace(/%/g, "")
    .replace(/,/g, ".")
    .replace(/[^0-9.\-]/g, "")
    .trim();
  if (!cleaned) return Number.NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function isLowBetterRow(label: string): boolean {
  const l = String(label || "").toLowerCase();
  return (
    l.includes("score restant") ||
    l === "darts" ||
    l.includes("darts→") ||
    l.includes("bust") ||
    l.includes("miss")
  );
}

function valueToneStyle(tone?: CellTone,color=THEME_ACCENT): React.CSSProperties {
  if (tone === "best") {
    return {
      color,
      fontWeight: 1000,
      textShadow: `0 0 10px color-mix(in srgb, ${color} 34%, transparent)`,
    };
  }
  return { fontWeight: 760 };
}

function thStyle(isRowHeader: boolean): React.CSSProperties {
  return {
    textAlign: isRowHeader ? "left" : "right",
    padding: `${D.padCellV}px ${D.padCellH}px`,
    color: THEME_ACCENT,
    fontWeight: 800,
    background: "rgba(255,255,255,.04)",
    position: "sticky",
    top: 0,
    whiteSpace: "nowrap",
  };
}
function tdStyle(isRowHeader: boolean): React.CSSProperties {
  return {
    textAlign: isRowHeader ? "left" : "right",
    padding: `${D.padCellV}px ${D.padCellH}px`,
    color: "#e8e8ec",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    fontVariantNumeric: "tabular-nums",
    borderTop: "1px solid rgba(255,255,255,.05)",
  };
}

/* ================================
   Radar hits type "cible X01"
   - 20 numéros, ordre officiel
   - score(num) = 1×Singles + 2×Doubles + 3×Triples
   - Bulls / Miss sortent dans BullMissBars (bloc séparé)
================================ */
function HitsRadar({ m,color=THEME_ACCENT }: { m: PlayerMetrics;color?:string }) {
  const BY = (m.byNumber || {}) as ByNumber | any;

  const numbers = [
    20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
    3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
  ];

  const values: number[] = [];

  for (const nu of numbers) {
    const key = String(nu);
    const row =
      (BY[key] as any) ||
      (BY[`n${key}`] as any) ||
      (BY[`s${key}`] as any) ||
      {};

    // Singles = tous les simples pour ce numéro
    const singles = n(
      row.singles ??
        row.single ??
        row.s ??
        row.inner ??
        row.outer,
      0
    );
    // Doubles / triples
    const doubles = n(
      row.doubles ??
        row.double ??
        row.d ??
        row.hitsD ??
        row.D,
      0
    );
    const triples = n(
      row.triples ??
        row.triple ??
        row.t ??
        row.hitsT ??
        row.T,
      0
    );

    const score =
      Math.max(0, singles) +
      2 * Math.max(0, doubles) +
      3 * Math.max(0, triples);

    values.push(score);
  }

  const maxVal = Math.max(1, ...values);

  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const R = 115;
  const step = (Math.PI * 2) / numbers.length;

  const toXY = (value: number, idx: number) => {
    const ratio = maxVal > 0 ? value / maxVal : 0;
    const r = R * ratio;
    const theta = -Math.PI / 2 + idx * step; // 20 en haut
    return {
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
    };
  };

  const polyPoints = values
    .map((val, i) => {
      const { x, y } = toXY(val, i);
      return `${x},${y}`;
    })
    .concat(
      values.length
        ? (() => {
            const { x, y } = toXY(values[0], 0);
            return `${x},${y}`;
          })()
        : []
    )
    .join(" ");

  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <svg
        width="100%"
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ maxWidth: 380 }}
      >
        {/* Fond */}
        <defs>
          <radialGradient id="x01end-radar-bg2" cx="50%" cy="40%">
            <stop offset="0%" stopColor="#26262b" />
            <stop offset="100%" stopColor="#151519" />
          </radialGradient>
        </defs>
        <rect
          x={0}
          y={0}
          width={size}
          height={size}
          fill="url(#x01end-radar-bg2)"
          rx={18}
        />

        {/* Cercles guides */}
        {[0.25, 0.5, 0.75, 1].map((t, i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={R * t}
            fill="none"
            stroke="rgba(255,255,255,.06)"
            strokeWidth={1}
          />
        ))}

        {/* Axes + labels numéros */}
        {numbers.map((nu, i) => {
          const end = toXY(maxVal, i);
          const labelR = R + 16;
          const theta = -Math.PI / 2 + i * step;
          const lx = cx + labelR * Math.cos(theta);
          const ly = cy + labelR * Math.sin(theta);

          return (
            <g key={nu}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="rgba(255,255,255,.10)"
                strokeWidth={1}
              />
              <text
                x={lx}
                y={ly}
                fontSize={11}
                textAnchor="middle"
                alignmentBaseline="middle"
                fill="#e8e8ec"
                style={{ fontWeight: 800 }}
              >
                {nu}
              </text>
            </g>
          );
        })}

        {/* Polygone pondéré */}
        {values.length > 0 && (
          <>
            <polyline
              points={polyPoints}
              fill={`color-mix(in srgb, ${color} 18%, transparent)`}
              stroke={color}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {values.map((val, i) => {
              const { x, y } = toXY(val, i);
              return (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={3}
                  fill={color}
                />
              );
            })}
          </>
        )}

        {/* Nom joueur au centre */}
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          alignmentBaseline="middle"
          fontSize={13}
          fill={color}
          style={{ fontWeight: 900 }}
        >
          {m.name}
        </text>
      </svg>
    </div>
  );
}

/* ================================
   Hits par segments (2 lignes, centré)
   - Colonnes : MISS, 1..20, BULL
   - 11 colonnes par ligne
================================ */
function HitsBySegmentBlock({ m }: { m: PlayerMetrics }) {
  const BY = (m.byNumber || {}) as ByNumber | any;

  const nums = Array.from({ length: 20 }, (_, i) => i + 1);

  type SegHit = { num: number; s: number; d: number; t: number; total: number };

  // -------- 1) hits par numéro 1..20 --------
  let segments: SegHit[] = nums.map((nu) => {
    const key = String(nu);
    const row =
      (BY[key] as any) ||
      (BY[`n${key}`] as any) ||
      (BY[`s${key}`] as any) ||
      {};

    const s = Math.max(
      0,
      n(
        row.singles ??
          row.single ??
          row.s ??
          row.inner ??
          row.outer,
        0
      )
    );
    const d = Math.max(
      0,
      n(
        row.doubles ??
          row.double ??
          row.d ??
          row.hitsD ??
          row.D,
        0
      )
    );
    const t = Math.max(
      0,
      n(
        row.triples ??
          row.triple ??
          row.t ??
          row.hitsT ??
          row.T,
        0
      )
    );

    return { num: nu, s, d, t, total: s + d + t };
  });

  // -------- 2) fallback si aucun D/T : on répartit les D/T globaux --------
  const sumSingles = segments.reduce((acc, s) => acc + s.s, 0);
  const totalDoubles = Math.max(0, n(m.doubles, 0));
  const totalTriples = Math.max(0, n(m.triples, 0));

  const hasAnyD = segments.some((s) => s.d > 0);
  const hasAnyT = segments.some((s) => s.t > 0);

  const spread = (kind: "d" | "t", total: number) => {
    if (total <= 0 || sumSingles <= 0) return;
    let remaining = total;
    segments = segments.map((seg, idx) => {
      if (seg.s <= 0) return seg;
      const raw = (seg.s / sumSingles) * total;
      const val =
        idx === segments.length - 1 ? remaining : Math.round(raw);
      remaining -= val;
      const next = { ...seg };
      if (kind === "d") next.d += val;
      if (kind === "t") next.t += val;
      next.total = next.s + next.d + next.t;
      return next;
    });
  };

  if (!hasAnyD && totalDoubles > 0) spread("d", totalDoubles);
  if (!hasAnyT && totalTriples > 0) spread("t", totalTriples);

  // -------- 3) BULL / DBULL / MISS intégrés comme colonnes --------
  const bullHits = Math.max(0, n((BY as any).bull, 0) + n(m.bulls, 0));
  const dbullHits = Math.max(0, n((BY as any).dbull, 0) + n(m.dbulls, 0));
  const missHits = Math.max(0, n((BY as any).miss, 0) + n(m.misses, 0));

  type Col = { label: string; s: number; d: number; t: number };

  const cols: Col[] = [];

  // MISS (ex-0)
  cols.push({
    label: "MISS",
    s: missHits,
    d: 0,
    t: 0,
  });

  // 1..20
  for (const seg of segments) {
    cols.push({
      label: String(seg.num),
      s: seg.s,
      d: seg.d,
      t: seg.t,
    });
  }

  // BULL = single 25 / double 25 empilé
  cols.push({
    label: "BULL",
    s: bullHits,
    d: dbullHits,
    t: 0,
  });

  const totals = cols.map((c) => c.s + c.d + c.t);
  const maxTotal = Math.max(1, ...totals);

  const barHeight = 52;
  const firstRow = cols.slice(0, 11); // MISS + 1..10
  const secondRow = cols.slice(11);   // 11..20 + BULL

  const renderRow = (rowCols: Col[]) => (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        gap: 10,
        width: "100%",
      }}
    >
      {rowCols.map((c, idx) => {
        const total = c.s + c.d + c.t;
        const ratio = total > 0 ? total / maxTotal : 0;
        const hTotal = barHeight * ratio || 0;

        const hS = total > 0 ? (c.s / total) * hTotal : 0;
        const hD = total > 0 ? (c.d / total) * hTotal : 0;
        const hT = total > 0 ? (c.t / total) * hTotal : 0;

        const isMiss = c.label === "MISS";
        const isBull = c.label === "BULL";

        return (
          <div
            key={`${c.label}-${idx}`}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: 10,
              color: "#ddd",
            }}
          >
            <div
              style={{
                position: "relative",
                width: 14,
                height: barHeight,
                borderRadius: 999,
                background: "rgba(255,255,255,.03)",
                overflow: "hidden",
                boxShadow:
                  total > 0 ? "0 0 6px rgba(0,0,0,.6)" : "none",
              }}
            >
              {/* Singles (ou MISS si label MISS) */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: hS,
                  background: isMiss
                    ? "linear-gradient(180deg,#fecaca,#f97373)"
                    : "linear-gradient(180deg,#8bc5ff,#3ba9ff)",
                }}
              />
              {/* Doubles (inclut DBULL pour la colonne BULL) */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: hS,
                  height: hD,
                  background: isBull
                    ? "linear-gradient(180deg,#bbf7d0,#4ade80)"
                    : "linear-gradient(180deg,#7fe2a9,#3dd68c)",
                }}
              />
              {/* Triples */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: hS + hD,
                  height: hT,
                  background:
                    "linear-gradient(180deg,#fca5ff,#f973cf)",
                }}
              />
            </div>
            <div style={{ marginTop: 2 }}>{c.label}</div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        marginTop: 4,
      }}
    >
      <div style={{ width: "100%" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          {/* Ligne 1 : MISS,1..10 */}
          {renderRow(firstRow)}
          {/* Ligne 2 : 11..20,BULL */}
          {renderRow(secondRow)}
        </div>
      </div>

      {/* Légende S / D / T (sans MISS) */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 12,
          fontSize: 10,
          color: "#ccc",
          marginTop: 2,
        }}
      >
        <LegendDot
          label="Singles"
          gradient="linear-gradient(180deg,#8bc5ff,#3ba9ff)"
        />
        <LegendDot
          label="Doubles"
          gradient="linear-gradient(180deg,#7fe2a9,#3dd68c)"
        />
        <LegendDot
          label="Triples"
          gradient="linear-gradient(180deg,#fca5ff,#f973cf)"
        />
      </div>
    </div>
  );
}

/* Petit composant pour la légende S / D / T */
function LegendDot({
  label,
  gradient,
}: {
  label: string;
  gradient: string;
}) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: 999,
          background: gradient,
        }}
      />
      <span>{label}</span>
    </div>
  );
}

/* ================================
   Historique des volées
================================ */
function dartToString(v: number, mult: 0 | 1 | 2 | 3) {
  if (!v) return "MISS";
  if (v === 25) return mult === 2 ? "BULL50" : "BULL25";
  const prefix = mult === 3 ? "T" : mult === 2 ? "D" : "S";
  return `${prefix}${v}`;
}


function parseHistoryDart(r: any): { v: number; mult: 0 | 1 | 2 | 3 } {
  const explicit=parseRecordedX01Impact(r);
  if(explicit)return {v:explicit.seg,mult:explicit.mult as 0|1|2|3};
  const rawLabel = String(r?.label ?? r?.segmentLabel ?? r?.dart ?? r?.hit ?? r?.code ?? r?.text ?? r?.name ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  let seg = Number.NaN;
  let mult = Number(r?.multiplier ?? r?.mult ?? r?.m ?? r?.multi ?? r?.coef ?? r?.factor);

  if (rawLabel) {
    if (rawLabel === "MISS" || rawLabel === "M" || rawLabel === "0") { seg = 0; mult = 0; }
    else if (rawLabel === "BULL" || rawLabel === "SBULL" || rawLabel === "OB") { seg = 25; mult = 1; }
    else if (rawLabel === "DBULL" || rawLabel === "D-BULL" || rawLabel === "DOUBLEBULL" || rawLabel === "IB") { seg = 25; mult = 2; }
    else {
      const m = rawLabel.match(/^([SDT])?(\d{1,2})$/);
      if (m) { seg = Number(m[2]) || 0; mult = m[1] === "T" ? 3 : m[1] === "D" ? 2 : 1; }
    }
  }

  if (!Number.isFinite(seg)) seg = Number(r?.segment ?? r?.v ?? r?.num ?? r?.number ?? r?.target ?? 0);
  if (!Number.isFinite(seg) || seg < 0 || seg > 25) {
    const rawScore = Number(r?.score ?? r?.points ?? r?.total ?? r?.value);
    if (rawScore === 50) { seg = 25; mult = 2; }
    else if (rawScore === 25) { seg = 25; mult = 1; }
    else seg = 0;
  }
  if (!Number.isFinite(mult) || mult <= 0) {
    if (rawLabel.startsWith("T")) mult = 3;
    else if (rawLabel.startsWith("D") && rawLabel !== "DBULL") mult = 2;
    else mult = seg > 0 ? 1 : 0;
  }
  if (seg === 25 && mult > 2) mult = 2;
  if (![0, 1, 2, 3].includes(mult)) mult = seg > 0 ? 1 : 0;
  return { v: seg, mult: mult as 0 | 1 | 2 | 3 };
}

function buildVisitHistory(
  rec: any,
  players: PlayerLite[],
  legLike: any
): VisitRow[] {
  if (!players.length) return [];


  const buildSyntheticVisitsFromScorePerVisit = (): VisitRow[] => {
    const detailedSources = [
      rec?.summary?.detailedByPlayer,
      rec?.payload?.summary?.detailedByPlayer,
      rec?.resume?.summary?.detailedByPlayer,
      rec?.compact?.d?.summary?.detailedbyplayer,
    ].filter((x) => x && typeof x === "object");

    const detailed: Record<string, any> = {};
    for (const source of detailedSources) {
      for (const p of players) {
        const shortId = String(p.id || "").slice(0, 20);
        const row = source?.[p.id] || source?.[shortId];
        if (row && !detailed[p.id]) detailed[p.id] = row;
      }
    }

    const scoreLists: Record<string, number[]> = {};
    for (const p of players) {
      const row = detailed[p.id] || {};
      const list = row.scorePerVisit || row.scorepervisit || row.visitsScores || row.visitScores;
      if (Array.isArray(list) && list.length) {
        scoreLists[p.id] = list.map((x: any) => Math.max(0, Number(x) || 0));
      }
    }
    if (!Object.keys(scoreLists).length) return [];

    const order: string[] = (
      Array.isArray(rec?.payload?.state?.throwOrder) && rec.payload.state.throwOrder.length
        ? rec.payload.state.throwOrder
        : Array.isArray(rec?.resume?.state?.throwOrder) && rec.resume.state.throwOrder.length
        ? rec.resume.state.throwOrder
        : Array.isArray(rec?.summary?.throwOrder) && rec.summary.throwOrder.length
        ? rec.summary.throwOrder
        : players.map((p) => p.id)
    ).map((x: any) => String(x));
    const finalOrder = order.filter((id) => players.some((p) => p.id === id));
    if (!finalOrder.length) finalOrder.push(...players.map((p) => p.id));

    const startScore = Number(getX01StartScore(rec) || 501) || 501;
    const legsPerSet = getLegsPerSetFromRecord(rec);
    const scores: Record<string, number> = {};
    const indexes: Record<string, number> = {};
    finalOrder.forEach((pid) => { scores[pid] = startScore; indexes[pid] = 0; });

    const resetScores = () => finalOrder.forEach((pid) => { scores[pid] = startScore; });
    const visitsOut: VisitRow[] = [];
    let legNo = 1;
    let done = false;

    while (!done) {
      let consumedInRound = false;
      for (const pid of finalOrder) {
        const arr = scoreLists[pid] || [];
        const idx = indexes[pid] || 0;
        if (idx >= arr.length) continue;
        consumedInRound = true;
        indexes[pid] = idx + 1;

        const before = scores[pid] ?? startScore;
        const points = Math.max(0, Number(arr[idx]) || 0);
        const afterCandidate = before - points;
        const finish = points > 0 && afterCandidate === 0;
        const bust = points === 0 && before > 0;
        const after = finish ? 0 : points > 0 && afterCandidate > 1 ? afterCandidate : before;
        const setNo = Math.floor((legNo - 1) / legsPerSet) + 1;
        const legInSet = ((legNo - 1) % legsPerSet) + 1;

        visitsOut.push({
          idx: visitsOut.length + 1,
          legNo,
          setNo,
          legInSet,
          playerId: pid,
          darts: [],
          dartsCount: finish ? 1 : 3,
          scoreBefore: before,
          scoreAfter: after,
          bust,
          finish,
          score: finish || !bust ? points : 0,
          scoreInputMode: isVisitScoreInputRecord(rec) ? "visit_score" : undefined,
          visitScoreInput: points,
          reconstructedRound: true,
        } as any);

        scores[pid] = after;
        if (finish) {
          legNo += 1;
          resetScores();
          break;
        }
      }
      done = !consumedInRound || Object.entries(scoreLists).every(([pid, arr]) => (indexes[pid] || 0) >= arr.length);
    }

    return visitsOut;
  };

  // 1) Si legStats / __legStats possède déjà les visits : on les utilise.
  // IMPORTANT : ne jamais s'arrêter sur un tableau vide. C'était la cause du bug
  // Historique : legStats reconstruit depuis un summary léger fournissait visits=[],
  // ce qui empêchait de retomber sur rec.visitHistory / payload.visitHistory.
  const firstNonEmptyArray = (...candidates: any[]): any[] => {
    for (const c of candidates) {
      if (Array.isArray(c) && c.length > 0) return c;
    }
    return [];
  };

  let rawVisits: any[] = firstNonEmptyArray(
    readX01RecordedVisits(rec),
    legLike?.visits,
    rec?.visitHistory,
    rec?.visitsHistory,
    rec?.__legStats?.visits,
    rec?.summary?.visitHistory,
    rec?.summary?.visitsHistory,
    rec?.summary?.__legStats?.visits,
    rec?.summary?.legacy?.visitHistory,
    rec?.summary?.legacy?.visitsHistory,
    rec?.payload?.visitHistory,
    rec?.payload?.visitsHistory,
    rec?.payload?.__legStats?.visits,
    rec?.payload?.legacy?.visitHistory,
    rec?.payload?.legacy?.visitsHistory,
    rec?.payload?.summary?.visitHistory,
    rec?.payload?.summary?.visitsHistory,
    rec?.payload?.summary?.__legStats?.visits,
    rec?.payload?.summary?.legacy?.visitHistory,
    rec?.payload?.summary?.legacy?.visitsHistory,
    rec?.payload?.payload?.visitHistory,
    rec?.payload?.payload?.visitsHistory,
    rec?.payload?.payload?.summary?.visitHistory,
    rec?.payload?.payload?.summary?.visitsHistory,
    rec?.resume?.visitHistory,
    rec?.resume?.visitsHistory,
    rec?.resume?.__legStats?.visits
  );

  if (!rawVisits.length) {
    const dp = rec?.summary?.detailedByPlayer || rec?.payload?.summary?.detailedByPlayer || rec?.summary?.players || rec?.payload?.summary?.players || {};
    const rebuilt: any[] = [];
    for (const p of players) {
      const row = dp?.[p.id] || {};
      const pv = Array.isArray(row.visitHistory) ? row.visitHistory : Array.isArray(row.visitsHistory) ? row.visitsHistory : Array.isArray(row.visitsList) ? row.visitsList : [];
      pv.forEach((v: any) => rebuilt.push({ ...v, playerId: v?.playerId ?? v?.pid ?? p.id, reconstructedRound:true }));
    }
    rawVisits = rebuilt;
  }

  if (!rawVisits.length) {
    rawVisits = buildSyntheticVisitsFromScorePerVisit();
  }

  if (rawVisits.length) {
    const globallyScoreOnly=isVisitScoreInputRecord(rec)&&!rawVisits.some(v=>v.source==="visit_score"||v.scoreInputMode==="visit_score"||v.visitScoreInput!=null||(v.darts||[]).some?.((d:any)=>d?.source==="visit_score"||d?.scoreInputMode==="visit_score"));
    const legsPerSet = getLegsPerSetFromRecord(rec);
    let inferredLegNo = 1;
    let previousWasFinish = false;

    return rawVisits.map((v, idx) => {
      const dartsSrc: any[] =
        Array.isArray(v.darts)
          ? v.darts
          : Array.isArray(v.segments)
          ? v.segments
          : Array.isArray(v.hits)
          ? v.hits
          : Array.isArray(v.throw)
          ? v.throw
          : Array.isArray(v.throws)
          ? v.throws
          : [];
      const darts = dartsSrc.map((d) => ({
        ...parseHistoryDart(d),
        source: d?.source,
        scoreInputMode: d?.scoreInputMode,
        visitScoreInput: d?.visitScoreInput,
        visitScoreSource: d?.visitScoreSource,
        x01DoubleIntent: typeof d?.x01DoubleIntent === "boolean" ? d.x01DoubleIntent : undefined,
        x01AimedDouble:readX01AimedDouble(d?.x01AimedDouble),
        autoFilled: d?.autoFilled, missingAsMiss: d?.missingAsMiss, creditedPoints: d?.creditedPoints,
      }));
      const visitScoreMode =
        v?.scoreInputMode === "visit_score" ||
        v?.source === "visit_score" ||
        dartsSrc.some((d: any) => d?.source === "visit_score" || d?.scoreInputMode === "visit_score") ||
        globallyScoreOnly;
      const before = n(
        v.scoreBefore ?? v.before ?? v.startScore ?? v.scoreStart ?? v.remainingBefore,
        0
      );
      const after = n(
        v.scoreAfter ?? v.after ?? v.endScore ?? v.scoreEnd ?? v.remainingAfter,
        0
      );
      const bust = !!(v.bust ?? v.isBust);

      const strongLeg = Number(v.matchLegNo ?? v.legIndex ?? (Number(v.legNo) > 1 ? v.legNo : undefined));
      if (Number.isFinite(strongLeg) && strongLeg > 0) {
        inferredLegNo = strongLeg;
      } else if (idx > 0 && previousWasFinish) {
        inferredLegNo += 1;
      }

      const setNoRaw = Number(v.setNo ?? v.setIndex ?? v.currentSet);
      const legInSetRaw = Number(v.legInSet ?? v.currentLeg);
      const setNo = Number.isFinite(setNoRaw) && setNoRaw > 0
        ? setNoRaw
        : Math.floor((inferredLegNo - 1) / legsPerSet) + 1;
      const legInSet = Number.isFinite(legInSetRaw) && legInSetRaw > 0
        ? legInSetRaw
        : ((inferredLegNo - 1) % legsPerSet) + 1;

      const finish =
        !!(v.finish ?? v.isFinish ?? v.isCheckout) || (!bust && after === 0 && before > 0);
      const compactScore = n(
        v.score ?? v.points ?? v.visitScore ?? v.visitPoints ?? v.total ?? v.value,
        darts.reduce((sum: number, d: any) => sum + (d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult), 0)
      );
      previousWasFinish = finish && !bust;

      return {
        idx: idx + 1,
        legNo: inferredLegNo,
        setNo,
        legInSet,
        playerId: String(v.playerId ?? v.pid ?? v.p ?? v.profileId ?? players[idx % players.length]?.id ?? ""),
        darts,
        scoreBefore: before,
        scoreAfter: after,
        bust,
        finish,
        score: bust ? 0 : (v.scoreBefore ?? v.before ?? v.startScore ?? v.scoreStart ?? v.remainingBefore)!=null && (v.scoreAfter ?? v.after ?? v.endScore ?? v.scoreEnd ?? v.remainingAfter)!=null && before>=after && before-after<=180 ? before-after : compactScore,
        recordedScore: !v.reconstructedRound && (v.scoreBefore ?? v.before ?? v.startScore ?? v.scoreStart ?? v.remainingBefore)!=null && (v.scoreAfter ?? v.after ?? v.endScore ?? v.scoreEnd ?? v.remainingAfter)!=null && Number.isFinite(Number(v.scoreBefore ?? v.before ?? v.startScore ?? v.scoreStart ?? v.remainingBefore)) && Number.isFinite(Number(v.scoreAfter ?? v.after ?? v.endScore ?? v.scoreEnd ?? v.remainingAfter)) && !!(v.playerId ?? v.pid ?? v.p ?? v.profileId) && !v.reconstructedRound,
        reconstructedRound: v.reconstructedRound,
        dartsCount: v.dartsCount ?? v.dartsThrown ?? v.nbDarts ?? v.countDarts,
        scoreInputMode: visitScoreMode ? "visit_score" : v?.scoreInputMode,
        visitScoreInput: v?.visitScoreInput ?? (visitScoreMode ? compactScore : undefined),
      };
    });
  }

  // 2) Fallback : on reconstruit depuis une liste linéaire de darts.
  // IMPORTANT : les replayDarts X01V3 récents portent playerId/pid/profileId.
  // L'ancienne reconstruction par ordre de jeu uniquement cassait les stats détaillées
  // depuis l'historique si une volée ne faisait pas exactement 3 darts ou si un checkout
  // terminait avant la 3e fléchette.
  const rawDarts: any[] =
    rec?.resume?.darts ||
    rec?.resume?.throws ||
    rec?.payload?.darts ||
    rec?.payload?.allDarts ||
    rec?.payload?.replayDarts ||
    rec?.summary?.dartsReplay ||
    rec?.darts ||
    [];

  if (!Array.isArray(rawDarts) || !rawDarts.length) return [];

  const order: string[] =
    (Array.isArray(rec?.summary?.throwOrder) && rec.summary.throwOrder.length
      ? rec.summary.throwOrder
      : Array.isArray(rec?.payload?.summary?.throwOrder) && rec.payload.summary.throwOrder.length
      ? rec.payload.summary.throwOrder
      : Array.isArray(rec?.payload?.config?.players) && rec.payload.config.players.length
      ? rec.payload.config.players.map((p: any) => String(p?.id || "")).filter(Boolean)
      : players.map((p) => p.id)) || [];

  if (!order.length) return [];

  const startScore =
    rec?.resume?.config?.startScore ??
    rec?.resume?.startScore ??
    rec?.summary?.game?.startScore ??
    rec?.summary?.startScore ??
    rec?.payload?.startScore ??
    rec?.payload?.config?.startScore ??
    rec?.payload?.game?.startScore ??
    501;

  const parseDart = (r: any) => parseHistoryDart(r);

  const dartPid = (r: any): string => String(r?.playerId ?? r?.pid ?? r?.p ?? r?.profileId ?? "").trim();
  const hasTaggedPlayers = rawDarts.some((d) => dartPid(d));

  const scores: Record<string, number> = {};
  order.forEach((pid) => { scores[pid] = Number(startScore) || 501; });

  const visits: VisitRow[] = [];

  // 2a) Replay tagué : groupe par joueur + maximum 3 darts par volée.
  if (hasTaggedPlayers) {
    const legsPerSet = getLegsPerSetFromRecord(rec);
    const resetScores = () => order.forEach((pid) => { scores[pid] = Number(startScore) || 501; });
    const rawLegNo = (raw: any): number | null => {
      const val = Number(raw?.matchLegNo ?? raw?.legNo ?? raw?.legIndex);
      return Number.isFinite(val) && val > 0 ? val : null;
    };
    const rawSetNo = (raw: any): number | null => {
      const val = Number(raw?.setNo ?? raw?.setIndex ?? raw?.currentSet);
      return Number.isFinite(val) && val > 0 ? val : null;
    };
    const rawLegInSet = (raw: any): number | null => {
      const val = Number(raw?.legInSet ?? raw?.currentLeg);
      return Number.isFinite(val) && val > 0 ? val : null;
    };

    let current: any = null;
    let currentLegNo = rawLegNo(rawDarts[0]) || 1;
    let currentSetNo = rawSetNo(rawDarts[0]) || 1;
    let currentLegInSet = rawLegInSet(rawDarts[0]) || currentLegNo;
    let pendingNewLeg = false;

    const openNextLegIfNeeded = (raw?: any) => {
      const explicit = raw ? rawLegNo(raw) : null;
      const setExplicit = raw ? rawSetNo(raw) : null;
      const legInSetExplicit = raw ? rawLegInSet(raw) : null;

      if (explicit && explicit !== currentLegNo) {
        currentLegNo = explicit;
        currentSetNo = setExplicit || currentSetNo;
        currentLegInSet = legInSetExplicit || ((currentLegNo - 1) % legsPerSet) + 1;
        resetScores();
        pendingNewLeg = false;
        return;
      }

      if (pendingNewLeg) {
        currentLegNo += 1;
        currentSetNo = setExplicit || Math.floor((currentLegNo - 1) / legsPerSet) + 1;
        currentLegInSet = legInSetExplicit || ((currentLegNo - 1) % legsPerSet) + 1;
        resetScores();
        pendingNewLeg = false;
      }
    };

    const flush = () => {
      if (!current || !current.darts?.length) return;
      const before = n(current.scoreBefore, scores[current.playerId] ?? startScore);
      let after = before;
      let bust = false;
      let finish = false;
      for (const d of current.darts) {
        const value = d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult;
        const tentative = after - value;
        if (tentative < 0 || tentative === 1) {
          bust = true;
          after = before;
          break;
        }
        after = tentative;
        if (after === 0) { finish = true; break; }
      }
      const explicitAfter = current.scoreAfter;
      if (explicitAfter != null && Number.isFinite(Number(explicitAfter))) after = Number(explicitAfter);
      if (after === 0) finish = true;
      visits.push({
        idx: visits.length + 1,
        legNo: Number(current.legNo ?? currentLegNo) || 1,
        setNo: Number(current.setNo ?? currentSetNo) || 1,
        legInSet: Number(current.legInSet ?? currentLegInSet) || Number(current.legNo ?? currentLegNo) || 1,
        playerId: current.playerId,
        darts: current.darts,
        scoreBefore: before,
        scoreAfter: after,
        bust: !!(current.bust || bust),
        finish: !!(current.finish || finish),
        score: !!(current.bust || bust) ? 0 : Math.max(0, before - after),
        scoreInputMode: current.scoreInputMode,
        visitScoreInput: current.visitScoreInput,
      });
      scores[current.playerId] = after;
      if (finish && !(current.bust || bust)) pendingNewLeg = true;
      current = null;
    };

    for (const raw of rawDarts) {
      const pid = dartPid(raw) || order[0];
      const d = parseDart(raw);
      const explicitLeg = rawLegNo(raw);
      if (explicitLeg && explicitLeg !== currentLegNo) {
        flush();
        openNextLegIfNeeded(raw);
      } else if (pendingNewLeg) {
        flush();
        openNextLegIfNeeded(raw);
      }
      if (!current || current.playerId !== pid || current.darts.length >= 3) {
        flush();
        if (pendingNewLeg) openNextLegIfNeeded(raw);
        current = {
          playerId: pid,
          darts: [],
          scoreBefore: raw?.scoreBefore ?? raw?.before ?? raw?.startScore ?? scores[pid] ?? startScore,
          scoreAfter: raw?.scoreAfter ?? raw?.after ?? raw?.endScore,
          bust: raw?.bust ?? raw?.isBust,
          finish: raw?.finish ?? raw?.isFinish,
          scoreInputMode: raw?.source === "visit_score" || raw?.scoreInputMode === "visit_score" ? "visit_score" : raw?.scoreInputMode,
          visitScoreInput: raw?.visitScoreInput,
          legNo: rawLegNo(raw) || currentLegNo,
          setNo: rawSetNo(raw) || currentSetNo,
          legInSet: rawLegInSet(raw) || currentLegInSet,
        };
      }
      current.darts.push({
        ...d,
        source: raw?.source,
        scoreInputMode: raw?.scoreInputMode,
        visitScoreInput: raw?.visitScoreInput,
        visitScoreSource: raw?.visitScoreSource,
      });
      if (raw?.source === "visit_score" || raw?.scoreInputMode === "visit_score") {
        current.scoreInputMode = "visit_score";
        current.visitScoreInput = raw?.visitScoreInput ?? current.visitScoreInput;
      }
      if (raw?.scoreAfter != null || raw?.after != null || raw?.endScore != null) {
        current.scoreAfter = raw?.scoreAfter ?? raw?.after ?? raw?.endScore;
      }
      if (raw?.bust || raw?.isBust) current.bust = true;
      if (raw?.finish || raw?.isFinish) current.finish = true;
    }
    flush();
    return visits;
  }

  // 2b) Ancien replay non tagué : fallback par ordre de jeu.
  let legNo = 1;
  let throwerIndex = 0;
  let i = 0;

  while (i < rawDarts.length) {
    const pid = order[throwerIndex % order.length];
    const scoreBefore = scores[pid] ?? startScore;

    const darts: { v: number; mult: 1 | 2 | 3 }[] = [];
    let scoreAfter = scoreBefore;
    let bust = false;
    let finish = false;

    for (let consumed = 0; consumed < 3 && i < rawDarts.length; consumed += 1, i += 1) {
      const d = parseDart(rawDarts[i] || {});
      darts.push(d);

      const value = d.v === 25 && d.mult === 2 ? 50 : d.v * d.mult;
      const tentative = scoreAfter - value;

      if (tentative < 0 || tentative === 1) {
        bust = true;
        scoreAfter = scoreBefore;
        break;
      }

      scoreAfter = tentative;

      if (scoreAfter === 0) {
        finish = true;
        break;
      }
    }

    visits.push({
      idx: visits.length + 1,
      legNo,
      playerId: pid,
      darts,
      scoreBefore,
      scoreAfter,
      bust,
      finish,
    });

    scores[pid] = scoreAfter;
    if (finish) break;
    throwerIndex += 1;
  }

  return visits;
}

function VisitsList({
  visits,
  playersById,
  hideDartDetails = false,
}: {
  visits: VisitRow[];
  playersById: Record<string, PlayerLite>;
  hideDartDetails?: boolean;
}) {
  const [page, setPage] = React.useState(0);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(visits.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  if (!visits.length) return null;

  return (
    <div style={{ marginTop: 4 }}>
      <div className="x01-end-visit-pages"><button type="button" aria-label="Page précédente" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>‹</button><span>Page {currentPage+1} / {pageCount}</span><button type="button" aria-label="Page suivante" disabled={currentPage>=pageCount-1} onClick={()=>setPage(currentPage+1)}>›</button></div>
      {visits.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((v) => {
        const p = playersById[v.playerId];
        const name = p?.name || "—";
        const color=p?.matchColor||THEME_ACCENT;
        const visitTotal = v.bust ? 0 : Math.max(0, Number(v.scoreBefore || 0) - Number(v.scoreAfter || 0));
        const visitScoreMode = hideDartDetails || v.scoreInputMode === "visit_score" || (v.darts || []).some((d: any) => d?.source === "visit_score" || d?.scoreInputMode === "visit_score");

        return (
          <div
            key={v.idx}
            style={{
              display: "grid",
              gap: 8,
              padding: "8px 10px",
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,.08)",
              background: "linear-gradient(180deg, rgba(255,255,255,.04), rgba(255,255,255,.02))",
              boxShadow: "0 10px 24px rgba(0,0,0,.22)",
              marginBottom: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, fontWeight: 900, color: THEME_ACCENT }}>#{v.idx}</span>
                {p ? <AvatarBubble player={p} size={28} /> : null}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 900, color }}>{name}</div>
                  <div style={{ fontSize: 10, color: "#9aa3af", fontWeight: 700 }}>Leg {v.legNo}</div>
                </div>
                <div style={{ color, fontSize: 12, fontWeight: 900 }}>+{visitTotal}</div>
                {v.finish && !v.bust ? <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 10, fontWeight: 900, color: "#0f1411", background: "linear-gradient(180deg,#86efac,#22c55e)", boxShadow: "0 0 12px rgba(34,197,94,.35)" }}>FINISH</span> : null}
                {v.bust ? <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 10, fontWeight: 900, color: "#190f10", background: "linear-gradient(180deg,#fca5a5,#ef4444)", boxShadow: "0 0 12px rgba(239,68,68,.35)" }}>BUST</span> : null}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end", minWidth: 112 }}>
                <div style={scoreBoxStyle(false)}>{v.scoreBefore}</div>
                <div style={{ color: "#8f8f99", fontWeight: 900, fontSize: 12 }}>→</div>
                <div style={scoreBoxStyle(true,color)}>{v.scoreAfter}</div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {visitScoreMode ? (
                <div style={{ padding: "7px 10px", borderRadius: 12, border: "1px solid color-mix(in srgb, var(--dc-accent, #f6c256) 22%, transparent)", color: THEME_ACCENT, fontSize: 11, fontWeight: 900, background: "linear-gradient(180deg, color-mix(in srgb, var(--dc-accent, #f6c256) 12%, transparent), rgba(255,255,255,.03))" }}>
                  SCORE SAISI
                </div>
              ) : v.darts?.length ? (
                v.darts.map((d, i) => (
                  <div key={`${v.idx}-${i}`} style={dartBadgeStyle(d.v, d.mult)}>
                    {dartToString(d.v, d.mult)}
                  </div>
                ))
              ) : (
                <div style={{ padding: "7px 10px", borderRadius: 12, border: "1px solid rgba(255,255,255,.10)", color: "#9a9aa3", fontSize: 11 }}>—</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function dartBadgeStyle(v: number, mult: 0 | 1 | 2 | 3): React.CSSProperties {
  return {display:"inline-flex",alignItems:"center",justifyContent:"center",padding:"7px 10px",minWidth:52,borderRadius:12,fontSize:11,fontWeight:900,...mssHitStyle({v,mult})};
}

function scoreBoxStyle(isAfter: boolean,color=THEME_ACCENT): React.CSSProperties {
  return {
    minWidth: 42,
    textAlign: "center",
    padding: "7px 8px",
    borderRadius: 12,
    border: isAfter
      ? "1px solid color-mix(in srgb, var(--dc-accent, #f6c256) 24%, transparent)"
      : "1px solid rgba(255,255,255,.10)",
    background: isAfter
      ? "linear-gradient(180deg, color-mix(in srgb, var(--dc-accent, #f6c256) 16%, transparent), color-mix(in srgb, var(--dc-accent, #f6c256) 6%, transparent))"
      : "linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.03))",
    color: isAfter ? color : "#f3f3f7",
    fontWeight: 900,
    fontSize: 12,
    boxShadow: isAfter
      ? "0 0 10px color-mix(in srgb, var(--dc-accent, #f6c256) 12%, transparent)"
      : "none",
  };
}


/* ================================
   Utils
================================ */
function normalizeStatus(
  rec: any
): "finished" | "in_progress" {
  const raw = String(
    rec?.status ?? rec?.payload?.status ?? ""
  ).toLowerCase();
  if (raw === "finished") return "finished";
  if (raw === "inprogress" || raw === "in_progress")
    return "in_progress";
  const sum = rec?.summary ?? rec?.payload ?? {};
  if (sum?.finished === true || sum?.result?.finished === true)
    return "finished";
  return "in_progress";
}

function sanitizeCO(v: any): number {
  const num = Number(v);
  if (!Number.isFinite(num)) return 0;
  const r = Math.round(num);
  if (r === 50) return 50;
  if (r >= 2 && r <= 170) return r;
  return 0;
}

function btn(): React.CSSProperties {
  return {
    borderRadius: 10,
    padding: "6px 10px",
    border: "1px solid rgba(255,255,255,.12)",
    background: "transparent",
    color: "#e8e8ec",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 12,
  };
}

function btnGold(): React.CSSProperties {
  return {
    borderRadius: 10,
    padding: "6px 10px",
    border: "1px solid rgba(255,180,0,.3)",
    background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
    color: "#141417",
    fontWeight: 900,
    boxShadow: "0 10px 22px rgba(255,170,0,.28)",
    fontSize: 12,
  };
}

function n(x: any, d = 0) {
  const v = Number(x);
  return Number.isFinite(v) ? v : d;
}
function v(x: any) {
  const vv = Number(x);
  return Number.isFinite(vv) && vv !== 0 ? vv : undefined;
}
function f2(x: any) {
  const v = Number(x);
  return x != null && Number.isFinite(v) ? v.toFixed(2) : "—";
}
function f0(x: any) {
  const v = Number(x);
  return x != null && Number.isFinite(v) ? Math.trunc(v) : "—";
}
function pct(x?: number) {
  const v = Number(x);
  return x != null && Number.isFinite(v) && v>=0 && v<=100
    ? `${Math.round(v)}%`
    : "—";
}

function pick(obj: any, paths: string[], def?: any) {
  for (const p of paths) {
    try {
      const segs = p.split(".");
      let cur: any = obj;
      let ok = true;
      for (const s of segs) {
        if (cur == null) {
          ok = false;
          break;
        }
        if (s in cur) {
          cur = cur[s];
        } else {
          ok = false;
          break;
        }
      }
      if (ok) return cur;
    } catch {
      /* ignore */
    }
  }
  return def;
}
