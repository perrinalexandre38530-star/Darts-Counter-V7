import React from "react";
import { useTheme } from "../../contexts/ThemeContext";
import TrainingHeader from "./TrainingHeader";
import HubGlyph from "./TrainingHubGlyph";
import { BottomNavIcon } from "../../components/BottomNav";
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
  dartsPlayed = 0, stats, coach, config, actions, statsContent, onStats, onConfig, onActions, children,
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
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const [panel, setPanel] = React.useState<"stats" | "rules" | "actions" | "config" | "player" | null>(null);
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
        {targetHint && <div className="mssTrainingTargetHintLive">{targetHint}</div>}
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
      <section className="mssTrainingStatsSheet" role="dialog" aria-modal="true" aria-label={panel === "stats" ? "Statistiques et performances" : panel === "rules" ? "Règles" : panel === "actions" ? "Actions" : panel === "config" ? "Configuration" : "Joueur actif"}>
        <div className="mssTrainingStatsTop"><div><small>{panel === "stats" ? "STATISTIQUES / PERFORMANCES" : panel === "rules" ? "RÈGLES" : panel === "actions" ? "ACTIONS" : panel === "config" ? "CONFIGURATION" : "JOUEUR ACTIF"}</small><h2>{eyebrow || title}</h2></div><button type="button" onClick={() => setPanel(null)} aria-label="Fermer">×</button></div>
        {panel === "rules" ? <div>{rules || <p>Suivez votre objectif et validez chaque volée.</p>}</div> : panel === "config" ? <div>{config || <><p>{sessionObjective || eyebrow || title}</p>{progress && <p>{progress.label || "Objectif"} : {safeMax}</p>}<p>Les paramètres de cet exercice restent fixes pendant la séance.</p></>}</div> : panel === "actions" ? <div className="mssTrainingActionList">{actions}{coach && <div><strong>AWENA</strong>{coach}</div>}<button type="button" onClick={()=>setPanel(null)}>REPRENDRE</button><button type="button" onClick={()=>{setPanel(null);onExit();}}>QUITTER L’EXERCICE</button></div> : panel === "player" ? <div className="mssTrainingPlayerDetails">{avatar && <img src={avatar} alt=""/>}<strong>{portraitName}</strong><p>{playerScoreLabel} : {playerScore ?? 0}</p>{Number(participantTotal || 1)>1 && <p>Joueur {participantIndex || 1} / {participantTotal}</p>}</div> : <>
        {statsContent}
        <div className="mssTrainingStatsGrid">{detailStats.map((item, i) => <div key={`${item.label}-${i}`}><small>{item.label}</small><strong>{item.value}</strong>{item.sub && <span>{item.sub}</span>}</div>)}</div>
        {progress && <div className="mssTrainingStatsSummary">Progression : {Math.round(pct)} % • {Math.min(safeValue, safeMax)} / {safeMax} · {progress.label || "EXERCICE"}</div>}
        {!statsContent && <p>Les indicateurs sont calculés à partir des fléchettes effectivement enregistrées. Une volée saisie uniquement par son total ne fournit pas de précision par segment.</p>}</>}
      </section>
    </div>}
  </div>;
}
