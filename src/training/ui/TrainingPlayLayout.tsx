import React from "react";
import { useTheme } from "../../contexts/ThemeContext";
import TrainingHeader from "./TrainingHeader";
import HubGlyph from "./TrainingHubGlyph";
import { BottomNavIcon } from "../../components/BottomNav";
import { getTrainingDetailedSessions } from "../stats/trainingStatsHub";
import "./trainingResponsive.css";

export type TrainingKpi = {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
};

const FULLSCREEN_STYLE_ID = "dc-training-fullscreen-style";
const FULLSCREEN_CLASS = "dc-training-fullscreen-play";

export default function TrainingPlayLayout({
  title, tickerId, rules, onExit, eyebrow, target, targetHint, progress, kpis,
  participant, participantIndex, participantTotal, playerScore,
  playerScoreLabel = "POINTS", sessionObjective, roundLabel,
  dartsPlayed = 0, stats, coach, config, actions, statsContent, onStats, onConfig, onActions, historyExerciseId, performance, performanceTarget, children,
}: {
  title: string;
  tickerId?: string;
  rules?: React.ReactNode;
  onExit: () => void;
  eyebrow?: string;
  target: React.ReactNode;
  targetHint?: React.ReactNode;
  progress?: { value: number; max: number; label?: string } | null;
  kpis?: TrainingKpi[];
  participant?: any;
  participantIndex?: number;
  participantTotal?: number;
  playerScore?: React.ReactNode;
  playerScoreLabel?: string;
  sessionObjective?: React.ReactNode;
  roundLabel?: React.ReactNode;
  dartsPlayed?: number;
  stats?: TrainingKpi[];
  coach?: React.ReactNode;
  config?: React.ReactNode;
  actions?: React.ReactNode;
  statsContent?: React.ReactNode;
  onStats?: () => void;
  onConfig?: () => void;
  onActions?: () => void;
  historyExerciseId?: string;
  performance?: number | null;
  performanceTarget?: number;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const [panel, setPanel] = React.useState<"stats" | "performance" | "records" | "rules" | "actions" | "config" | "player" | null>(null);
  React.useEffect(() => {
    if (!panel) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setPanel(null); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [panel]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    try { window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior }); } catch {}
    document.body.classList.add(FULLSCREEN_CLASS);
    let style = document.getElementById(FULLSCREEN_STYLE_ID) as HTMLStyleElement | null;
    let created = false;
    if (!style) {
      style = document.createElement("style");
      style.id = FULLSCREEN_STYLE_ID;
      style.textContent = `
        body.${FULLSCREEN_CLASS} [data-mss-floating-control="awena-launcher"],
        body.${FULLSCREEN_CLASS} .bottom-nav,
        body.${FULLSCREEN_CLASS} .dc-tabbar,
        body.${FULLSCREEN_CLASS} .tabbar,
        body.${FULLSCREEN_CLASS} .bottom-tabbar {
          display:none!important;visibility:hidden!important;height:0!important;
        }
      `;
      document.head.appendChild(style);
      created = true;
    }
    return () => {
      document.body.classList.remove(FULLSCREEN_CLASS);
      if (created) style?.remove();
    };
  }, []);

  const safeMax = Math.max(1, Number(progress?.max || 1));
  const safeValue = Math.max(0, Number(progress?.value || 0));
  const pct = Math.max(0, Math.min(100, safeValue / safeMax * 100));
  const shownKpis = Array.isArray(kpis) ? kpis : [];
  const dartCount = Math.max(0, Math.floor(Number(dartsPlayed) || 0));
  const portraitName = String(participant?.name || "Joueur");
  const avatar = participant?.avatarDataUrl || participant?.avatarUrl || undefined;
  const detailStats = [...(stats || []), ...shownKpis.filter(k => !(stats || []).some(s => s.label === k.label))];
  const history = React.useMemo(() => {
    if (!historyExerciseId || !participant?.id) return [];
    try { return getTrainingDetailedSessions({modeId:"training_lab",participantId:String(participant.id)})
      .filter(row => String(row.metrics?.exerciseId || row.config?.exerciseId || "") === historyExerciseId); }
    catch { return []; }
  }, [historyExerciseId, participant?.id, panel]);
  const historicalScores = history.filter(row => row.metrics?.performanceScore != null && Number.isFinite(Number(row.metrics.performanceScore)))
    .map(row => Math.round(Math.max(0,Math.min(100,Number(row.metrics?.performanceScore)))));
  const bestPerformance = historicalScores.length ? Math.max(...historicalScores) : null;
  const recentScores = historicalScores.slice(0,5);
  const recentAverage = recentScores.length ? Math.round(recentScores.reduce((a,b)=>a+b,0)/recentScores.length) : null;
  const scoreText = (value?: number | null) => value == null ? "—" : `${Math.round(value)}/100`;
  const panelLabels = { stats:"STATISTIQUES", performance:"PERFORMANCES", records:"RECORDS PERSONNELS", rules:"RÈGLES", actions:"ACTIONS", config:"CONFIGURATION", player:"JOUEUR ACTIF" };
  const centerFamily = tickerId === "training_center" || tickerId === "finish_do";
  const accent = centerFamily ? "#ff9f8b" : "#68eaff";

  return <div className={`mssTrainingPlay${centerFamily ? " mssTrainingCenterPlay" : ""}`} style={{ background: theme.bg, color: theme.text, "--training-play-accent":accent } as React.CSSProperties}>
    <TrainingHeader title={title} tickerId={tickerId} onBack={onExit} rules={rules || <p>Suivez votre objectif et validez chaque volée.</p>} />
    <main className="mssTrainingPlayMain">
      <div className="mssTrainingPlayOverview">
        <section className="mssTrainingPlayer" aria-label="Joueur actif">
          <div className="mssTrainingPlayerIdentity">
            {avatar && <img className="mssTrainingPlayerPortrait" src={avatar} alt="" />}
            <div className="mssTrainingPlayerCopy"><span className="mssTrainingEyebrow">{Number(participantTotal || 1) > 1 ? `JOUEUR ${Number(participantIndex || 1)}/${Number(participantTotal || 1)}` : "JOUEUR ACTIF"}</span>
            <strong className="mssTrainingPlayerName" title={portraitName}>{portraitName.toUpperCase()}</strong></div>
          </div>
          <div className="mssTrainingScorePanel"><span className="mssTrainingScoreLabel">{playerScoreLabel}</span><div className="mssTrainingPlayerScore">{playerScore ?? 0}</div></div>
          <div className="mssTrainingTargetPanel">
            <span className="mssTrainingEyebrow">OBJECTIF</span>
            <strong className="mssTrainingTarget">{target}</strong>
          </div>
        </section>
        <section className="mssTrainingContext" aria-label="Exercice en cours">
          <div><strong>{eyebrow || title}</strong>{sessionObjective && <small>{sessionObjective}</small>}</div>
          <span>TOUR <b>{roundLabel ?? Math.floor(dartCount / 3) + 1}</b></span>
        </section>
        {progress && <section className="mssTrainingProgress" aria-label="Progression de l'exercice">
          <div className="mssTrainingProgressCopy"><span>{progress.label || "PROGRESSION"}</span><strong>{Math.min(safeValue, safeMax)} / {safeMax}</strong></div>
          <div className="mssTrainingProgressTrack"><div style={{ width: `${pct}%` }}/></div>
        </section>}
        {historyExerciseId ? <>
          {!!shownKpis.length && <div className="mssTrainingLiveKpis" aria-label="Indicateurs en direct">{shownKpis.slice(0,3).map((item,i)=><div key={`${item.label}-${i}`}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div>}
          <div className="mssTrainingQuickInsights" aria-label="Statistiques, performances et records">
            <button type="button" onClick={onStats || (()=>setPanel("stats"))}><BottomNavIcon name="stats" size={20}/><span>STATS</span></button>
            <button type="button" onClick={()=>setPanel("performance")}><HubGlyph name="progress" size={20}/><span>PERFORMANCES</span><strong>{scoreText(performance)}</strong></button>
            <button type="button" onClick={()=>setPanel("records")}><HubGlyph name="records" size={20}/><span>RECORDS</span><strong>{scoreText(bestPerformance)}</strong></button>
          </div>
        </> : targetHint && <div className="mssTrainingTargetHintLive">{targetHint}</div>}
      </div>
      <section className="mssTrainingInput" aria-label="Saisie des fléchettes">
        {children}
      </section>
    </main>
    <nav className="mssTrainingPlayActions" aria-label="Options de jeu">
      <button type="button" onClick={()=>setPanel("rules")}><HubGlyph name="library" size={22}/><span>RÈGLES</span></button>
      <button type="button" onClick={onConfig || (()=>setPanel("config"))}><BottomNavIcon name="settings" size={22}/><span>CONFIG</span></button>
      <button type="button" onClick={()=>setPanel("player")}><BottomNavIcon name="profiles" size={22}/><span>JOUEURS</span></button>
      <button type="button" onClick={onActions || (()=>setPanel("actions"))}><BottomNavIcon name="games" size={22}/><span>ACTIONS</span></button>
      <button type="button" onClick={onStats || (()=>setPanel("stats"))}><BottomNavIcon name="stats" size={22}/><span>STATS</span></button>
    </nav>
    {panel && <div className="mssTrainingStatsBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanel(null); }}>
      <section className="mssTrainingStatsSheet" role="dialog" aria-modal="true" aria-label={panelLabels[panel]}>
        <div className="mssTrainingStatsTop"><div><small>{panelLabels[panel]}</small><h2>{eyebrow || title}</h2></div><button type="button" onClick={() => setPanel(null)} aria-label="Fermer">×</button></div>
        {panel === "performance" ? <>
          <div className="mssTrainingStatsGrid"><div><small>PERFORMANCE EN COURS</small><strong>{scoreText(performance)}</strong></div>{performanceTarget != null && <div><small>OBJECTIF AWENA</small><strong>{scoreText(performanceTarget)}</strong></div>}<div><small>MOYENNE DES 5 DERNIÈRES</small><strong>{scoreText(recentAverage)}</strong></div><div><small>SESSIONS MESURÉES</small><strong>{historicalScores.length}</strong></div></div>
          {recentScores.length > 0 && <div className="mssTrainingHistoryBars" aria-label="Cinq dernières performances">{recentScores.map((score,i)=><div key={i}><span>{i===0?"Dernière":`−${i+1}`}</span><div><i style={{width:`${score}%`}}/></div><b>{score}/100</b></div>)}</div>}
          {performance == null && <p>La performance sera affichée dès que cet exercice fournit un résultat mesurable.</p>}
        </> : panel === "records" ? <>
          <div className="mssTrainingStatsGrid"><div><small>MEILLEURE PERFORMANCE</small><strong>{scoreText(bestPerformance)}</strong></div><div><small>SÉANCES ENREGISTRÉES</small><strong>{history.length}</strong></div><div><small>OBJECTIFS VALIDÉS</small><strong>{history.filter(row=>row.success).length}</strong></div><div><small>SCORE BRUT MAX.</small><strong>{history.length ? Math.max(...history.map(row=>row.points)) : "—"}</strong></div></div>
          <p>{history.length ? "Records personnels de cet exercice, issus des séances enregistrées du joueur actif." : "Aucune séance enregistrée pour cet exercice et ce joueur."}</p>
        </> : panel === "rules" ? <div>{rules || <p>Suivez votre objectif et validez chaque volée.</p>}</div> : panel === "config" ? <div>{config || <><p>{sessionObjective || eyebrow || title}</p>{progress && <p>{progress.label || "Objectif"} : {safeMax}</p>}<p>Les paramètres de cet exercice restent fixes pendant la séance.</p></>}</div> : panel === "actions" ? <div className="mssTrainingActionList">{actions}{coach && <div><strong>AWENA</strong>{coach}</div>}<button type="button" onClick={()=>setPanel(null)}>REPRENDRE</button><button type="button" onClick={()=>{setPanel(null);onExit();}}>QUITTER L’EXERCICE</button></div> : panel === "player" ? <div className="mssTrainingPlayerDetails">{avatar && <img src={avatar} alt=""/>}<strong>{portraitName}</strong><p>{playerScoreLabel} : {playerScore ?? 0}</p>{Number(participantTotal || 1)>1 && <p>Joueur {participantIndex || 1} / {participantTotal}</p>}</div> : <>
        {statsContent}
        <div className="mssTrainingStatsGrid">{detailStats.map((item, i) => <div key={`${item.label}-${i}`}><small>{item.label}</small><strong>{item.value}</strong>{item.sub && <span>{item.sub}</span>}</div>)}</div>
        {progress && <div className="mssTrainingStatsSummary">Progression : {Math.round(pct)} % • {Math.min(safeValue, safeMax)} / {safeMax} · {progress.label || "EXERCICE"}</div>}
        {!statsContent && <p>Les indicateurs sont calculés à partir des fléchettes effectivement enregistrées. Une volée saisie uniquement par son total ne fournit pas de précision par segment.</p>}</>}
      </section>
    </div>}
  </div>;
}
