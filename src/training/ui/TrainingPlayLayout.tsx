import React from "react";
import { useAwenaOptional } from "../../awena/AwenaProvider";
import { summarizeDartSets } from "../../awena/AwenaCoachP19";
import { publishTrainingCoach } from "../../awena/AwenaCoachP18";
import { TRAINING_EXERCISE_CATALOG } from "../catalog/trainingExerciseCatalog";
import { buildTrainingExerciseDetail } from "../catalog/trainingExerciseDetails";
import TrainingHistoryCompare from "./TrainingHistoryCompare";
import { useTheme } from "../../contexts/ThemeContext";
import TrainingHeader from "./TrainingHeader";
import HubGlyph from "./TrainingHubGlyph";
import { BottomNavIcon } from "../../components/BottomNav";
import { getTrainingDetailedSessions } from "../stats/trainingStatsHub";
import { buildExerciseInsights, previousExerciseSessions, buildLiveVisitInsights, buildDartSetInsights, dartSetInsightKey, buildVisitRhythm, TRAINING_BOARD_ORDER, trainingBoardWedge, type LiveTrainingVisit, type TrainingPlanStep } from "../stats/trainingPlayInsights";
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
  dartsPlayed = 0, stats, coach, config, actions, statsContent, onStats, onConfig, onActions, historyExerciseId, historyParticipantId, sessionStartedAt, performance, performanceTarget, planSteps, performanceFinal, liveVisits, currentDartSet, historyModeId, children,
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
  historyModeId?: string;
  historyParticipantId?: string | null;
  sessionStartedAt?: number;
  planSteps?: TrainingPlanStep[];
  performanceFinal?: boolean;
  performance?: number | null;
  performanceTarget?: number;
  liveVisits?: readonly LiveTrainingVisit[];
  currentDartSet?: {id:string;name:string;weightGrams?:number} | null;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const awena = useAwenaOptional();
  const [panel, setPanel] = React.useState<"stats" | "performance" | "records" | "rules" | "actions" | "config" | "player" | "plan" | "compare" | null>(null);
  const panelOpen=panel!==null;
  React.useEffect(() => {
    if (!panelOpen || typeof document==="undefined") return;
    const previous=document.activeElement as HTMLElement|null;
    const dialog=document.querySelector<HTMLElement>(".mssTrainingStatsSheetP18");
    dialog?.querySelector<HTMLElement>('[aria-label="Fermer"]')?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){event.preventDefault();setPanel(null);return;}
      if(event.key!=="Tab"||!dialog)return;
      const focusable=Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex="0"]')).filter(el=>el.getClientRects().length>0);
      if(!focusable.length)return;
      const first=focusable[0],last=focusable[focusable.length-1];
      if(!dialog.contains(document.activeElement)){event.preventDefault();(event.shiftKey?last:first).focus();}
      else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    window.addEventListener("keydown",onKey);
    return ()=>{window.removeEventListener("keydown",onKey);if(previous?.isConnected)previous.focus();};
  }, [panelOpen]);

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
  // Autonomous modes keep just two relevant indicators in the play area; all others stay in STATS.
  const essentialsByMode:Record<string,string[]>={training_repeat_master:["PRÉCISION","DARTS"],training_precision_gauntlet:["ERREURS","PRÉCISION"],training_doubleio:["RÉUSSITE","SÉRIE"],training_super_bull:["DARTS","BULL50"],training_ghost:["MOY./3","GHOST SCORE"],training_time_attack:["MOY./3","BEST"],training_evolution:["FLÉCHETTES","PRÉCISION"],training_challenges:["DARTS","VOLÉES","VALIDÉS"]};
  const priority=essentialsByMode[tickerId||""]||[];
  const autonomous=!historyExerciseId && priority.length>0;
  const autonomousKpis = autonomous ? shownKpis.filter(k=>![playerScoreLabel,progress?.label,"SCORE","POINTS"].includes(k.label)).sort((a,b)=>(priority.includes(a.label)?priority.indexOf(a.label):99)-(priority.includes(b.label)?priority.indexOf(b.label):99)).slice(0,2) : [];
  const portraitName = String(participant?.name || "Joueur");
  const avatar = participant?.avatarDataUrl || participant?.avatarUrl || undefined;
  const detailStats = [...(stats || []), ...shownKpis.filter(k => !(stats || []).some(s => s.label === k.label))];
  const centerLiveKpis = shownKpis.filter(k => ![playerScoreLabel, progress?.label, "SCORE", "POINTS"].includes(k.label)).slice(0,2);
  const historyId = historyParticipantId === undefined ? participant?.id : historyParticipantId;
  const [historyRevision, bumpHistoryRevision] = React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    if(!historyId)return;
    const refresh=()=>bumpHistoryRevision();
    window.addEventListener("dc-training-history-updated",refresh);
    return ()=>window.removeEventListener("dc-training-history-updated",refresh);
  },[historyId]);
  const history = React.useMemo(() => {
    if (!historyExerciseId || !historyId) return [];
    try { return previousExerciseSessions(getTrainingDetailedSessions({modeId:"training_lab",participantId:String(historyId)}), historyExerciseId, sessionStartedAt); }
    catch { return []; }
  }, [historyExerciseId, historyId, panel, sessionStartedAt, historyRevision]);
  const historyForCompare = React.useMemo(()=> {
    if (panel!=="compare" || !historyId) return [];
    const modeId=historyModeId || (historyExerciseId?"training_lab":tickerId==="finish_do"?"training_finish_do":tickerId==="tour_horloge"?"training_clock":tickerId);
    if(!modeId)return [];
    try {return getTrainingDetailedSessions({participantId:String(historyId),modeId}).filter(row=>!historyExerciseId || String(row.metrics?.exerciseId||row.config?.exerciseId||"")===historyExerciseId); } catch {return [];}
  },[panel,historyId,historyModeId,historyExerciseId,tickerId,historyRevision]);
  const insights = React.useMemo(()=>buildExerciseInsights(history),[history]);
  const exerciseDefinition = React.useMemo(() => TRAINING_EXERCISE_CATALOG.find(e=>e.id===historyExerciseId), [historyExerciseId]);
  const exerciseDetail = React.useMemo(() => exerciseDefinition ? buildTrainingExerciseDetail(exerciseDefinition) : null, [exerciseDefinition]);
  const coachEnabled = !!exerciseDefinition && !!exerciseDetail && tickerId === "training_center" && !!awena?.settings.enabled && awena.settings.interventionMode !== "off";
  React.useLayoutEffect(() => {
    if (!coachEnabled || !exerciseDefinition || !exerciseDetail) return;
    return publishTrainingCoach(() => {
      const data = buildLiveVisitInsights(liveVisits || [], dartCount);
      const scalar = (value: React.ReactNode) => typeof value === "string" || typeof value === "number" ? String(value) : "";
      const measured = typeof performance === "number" && Number.isFinite(performance) && performance >= 0 && performance <= 100 ? Math.round(performance) : null;
      return { id: exerciseDefinition.id, title: exerciseDefinition.title, session: `${sessionStartedAt ?? "current"}-${participantIndex ?? 1}`,
        target: scalar(target), objective: exerciseDetail.objective, darts: dartCount,
        score: scalar(playerScore) ? `${playerScoreLabel} : ${scalar(playerScore)}.` : "", performance: measured,
        goal: performanceTarget, final: !!performanceFinal, rules: exerciseDetail.rules, format: exerciseDetail.format,
        next: exerciseDetail.nextObjective, previous: insights.last?.score ?? null, exact: data.known,
        misses: data.counts.MISS, unknown: data.unknown,
        compareSets: () => {
          if(!historyId || !historyExerciseId || !sessionStartedAt) return {summary:"Historique comparable indisponible.",detail:"Il faut identifier le joueur, l’exercice et le début de la séance pour exclure la séance actuelle."};
          try {
            const rows=previousExerciseSessions(getTrainingDetailedSessions({modeId:"training_lab",participantId:String(historyId)}),historyExerciseId,sessionStartedAt);
            return summarizeDartSets(buildDartSetInsights(rows),currentDartSet ? {...currentDartSet,key:dartSetInsightKey(currentDartSet)} : null);
          } catch {return {summary:"Historique indisponible.",detail:"Réessaie après le chargement des données d’entraînement."};}
        } };
    });
  });
  const bestPerformance = insights.best?.score ?? null;
  const scoreText = (value?: number | null) => value == null || !Number.isFinite(value) ? "—" : `${Math.round(value)}/100`;
  const dateText = (value?:number) => value && Number.isFinite(value) ? new Date(value).toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"}) : "Date indisponible";
  const delta = performance != null && insights.last ? Math.round(performance) - insights.last.score : null;
  const deltaText = delta == null ? "—" : `${delta > 0 ? "+" : ""}${delta} pts`;
  const live = panel === "stats" && liveVisits ? buildLiveVisitInsights(liveVisits,dartCount) : null;
  const rhythm = tickerId !== "tour_horloge" && live && !live.invalid ? buildVisitRhythm(live) : [];
  const setInsights = panel === "performance" || panel === "records" ? buildDartSetInsights(history) : [];
  const activeSet = setInsights.find(set=>set.key===dartSetInsightKey(currentDartSet));
  const recordDelta = performance != null && Number.isFinite(performance) && bestPerformance != null ? Math.round(performance)-bestPerformance : null;
  const completedSteps = planSteps?.filter(step=>step.status === "success" || step.status === "failed" || step.status === "unknown").length ?? 0;
  const panelLabels = { stats:"STATISTIQUES", performance:"PERFORMANCES", records:"RECORDS PERSONNELS", rules:"RÈGLES", actions:"ACTIONS", config:"CONFIGURATION", player:"JOUEUR ACTIF", plan:"PROGRESSION DU PLAN", compare:"COMPARER MES SÉANCES" };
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
        {!!planSteps?.length && <button type="button" className="mssTrainingPlanStrip" onClick={()=>setPanel("plan")} aria-label={`Détail du plan : ${completedSteps} étapes terminées sur ${planSteps.length}`}>
          <span><b>PLAN D’ENTRAÎNEMENT</b><small>{completedSteps}/{planSteps.length} terminées ›</small></span>
          <span className="mssTrainingPlanSegments">{planSteps.map((step,i)=><i key={i} data-status={step.status} title={`${i+1}. ${step.title}`} />)}</span>
        </button>}
        {progress && <section className="mssTrainingProgress" aria-label="Progression de l'exercice">
          <div className="mssTrainingProgressCopy"><span>{progress.label || "PROGRESSION"}</span><strong>{Math.min(safeValue, safeMax)} / {safeMax}</strong></div>
          <div className="mssTrainingProgressTrack"><div style={{ width: `${pct}%` }}/></div>
        </section>}
        {historyExerciseId ? <>
          {!!centerLiveKpis.length && <div className="mssTrainingLiveKpis mssTrainingAutonomousKpisP22" aria-label="Indicateurs en direct">{centerLiveKpis.map((item,i)=><div key={`${item.label}-${i}`}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div>}
          <div className="mssTrainingQuickInsights" aria-label="Statistiques, performances et records">
            <button type="button" onClick={()=>setPanel("performance")}><HubGlyph name="progress" size={20}/><span>PERFORMANCES</span><strong>{scoreText(performance)}</strong></button>
            <button type="button" onClick={()=>setPanel("records")}><HubGlyph name="records" size={20}/><span>RECORDS</span><strong>{scoreText(bestPerformance)}</strong></button>
          </div>
        </> : <>{!!autonomousKpis.length && <div className="mssTrainingLiveKpis mssTrainingAutonomousKpisP22" aria-label="Indicateurs essentiels">{autonomousKpis.map(k=><div key={k.label}><span>{k.label}</span><strong>{!dartCount && /PRÉCISION|RÉUSSITE|MOY\./i.test(k.label)?"—":k.value}</strong></div>)}</div>}{targetHint && (!autonomousKpis.length || !dartCount) && <div className="mssTrainingTargetHintLive">{targetHint}</div>}</>}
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
      <button type="button" onClick={()=>setPanel("stats")}><BottomNavIcon name="stats" size={22}/><span>STATS</span></button>
    </nav>
    {panel && <div className="mssTrainingStatsBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanel(null); }}>
      <section className="mssTrainingStatsSheet mssTrainingStatsSheetP18" role="dialog" aria-modal="true" aria-label={panelLabels[panel]}>
        <div className="mssTrainingModalHeaderP18"><div className="mssTrainingStatsTop"><div><small>{panelLabels[panel]}</small><h2>{eyebrow || title}</h2></div><button type="button" onClick={() => setPanel(null)} aria-label="Fermer">×</button></div>
        {(["stats","performance","records","compare"].includes(panel) && historyExerciseId) && <nav className="mssTrainingInsightTabs" aria-label="Indicateurs"><button type="button" aria-pressed={panel==="stats"} onClick={()=>setPanel("stats")}><BottomNavIcon name="stats" size={20}/>STATS</button><button type="button" aria-pressed={panel==="performance"} onClick={()=>setPanel("performance")}><HubGlyph name="progress" size={20}/>PERFORMANCES</button><button type="button" aria-pressed={panel==="records"} onClick={()=>setPanel("records")}><HubGlyph name="records" size={20}/>RECORDS</button>{historyId&&<button type="button" aria-pressed={panel==="compare"} onClick={()=>setPanel("compare")}><HubGlyph name="progress" size={20}/>ANALYSES</button>}</nav>}</div><div className="mssTrainingModalBodyP18" key={panel}>
        {panel === "compare" ? <TrainingHistoryCompare rows={historyForCompare}/> : panel === "performance" ? <>
          <div className="mssTrainingInsightHero"><small>{performanceFinal ? "PERFORMANCE FINALE" : "PERFORMANCE EN COURS · PROVISOIRE"}</small><strong>{scoreText(performance)}</strong>{performanceTarget != null && <span>Objectif Awena : {scoreText(performanceTarget)}</span>}</div>
          <div className="mssTrainingStatsGrid"><div><small>DERNIÈRE PERFORMANCE</small><strong>{scoreText(insights.last?.score)}</strong>{insights.last && <span>{dateText(insights.last.row.endedAt)}</span>}</div><div><small>ÉCART À LA DERNIÈRE</small><strong>{deltaText}</strong>{!performanceFinal && <span>Comparaison provisoire</span>}</div><div><small>MOYENNE DES 5 DERNIÈRES</small><strong>{scoreText(insights.average)}</strong><span>{insights.recent.length} séance(s) mesurée(s)</span></div><div><small>SESSIONS MESURÉES</small><strong>{insights.measuredCount}</strong></div></div>
          {insights.recent.length > 0 ? <details className="mssTrainingSectorDetails"><summary>Historique des 5 dernières performances</summary><div className="mssTrainingHistoryBars" aria-label="Cinq dernières performances">{insights.recent.map(({row,score},i)=><div key={row.id || i}><span>{dateText(row.endedAt)}</span><div><i style={{width:`${score}%`}}/></div><b>{score}/100</b></div>)}</div></details> : <p>Aucune performance précédente mesurée pour cet exercice et ce joueur.</p>}
          {performance == null && <p>La performance sera affichée dès que cet exercice fournit un résultat mesurable.</p>}
          {recordDelta != null && <div className="mssTrainingRecordCompare"><small>ÉCART AU RECORD PERSONNEL{performanceFinal ? "" : " · PROVISOIRE"}</small><strong>{`${recordDelta>0?"+":""}${recordDelta} pts`}</strong><span>{recordDelta>0 ? (performanceFinal ? "Record dépassé" : "Au-dessus du record précédent") : recordDelta===0 ? "Record égalé" : "Sous le record précédent"}</span></div>}
          {currentDartSet && <div className="mssTrainingRecordCompare"><small>DARTSET ACTUEL</small><strong>{currentDartSet.name}</strong><span>{activeSet ? `Record : ${scoreText(activeSet.best?.score)} · ${activeSet.sessions} séance(s)` : "Aucune séance précédente avec ce dartset"}</span></div>}
        </> : panel === "records" ? <>
          <div className="mssTrainingInsightHero"><HubGlyph name="records" size={28}/><small>MEILLEURE PERFORMANCE</small><strong>{scoreText(bestPerformance)}</strong>{insights.best && <span>{dateText(insights.best.row.endedAt)}</span>}</div>
          <div className="mssTrainingStatsGrid"><div><small>SÉANCES ENREGISTRÉES</small><strong>{history.length}</strong></div><div><small>OBJECTIFS VALIDÉS</small><strong>{insights.successes}/{history.length}</strong><span>{insights.successRate == null ? "—" : `${insights.successRate} % de réussite`}</span></div><div><small>SCORE BRUT MAX.</small><strong>{insights.maxPoints ?? "—"}</strong></div><div><small>MOINS DE FLÉCHETTES · RÉUSSITE</small><strong>{insights.fewestDarts ?? "—"}</strong></div></div>
          {recordDelta != null && <div className="mssTrainingRecordCompare"><small>{performanceFinal ? "RÉSULTAT ACTUEL" : "TENTATIVE EN COURS · PROVISOIRE"}</small><strong>{scoreText(performance)}</strong><span>{`${recordDelta>0?"+":""}${recordDelta} pts`} par rapport au record précédent</span></div>}
          {!!setInsights.length && <details className="mssTrainingSectorDetails"><summary>Records par dartset · {setInsights.length}</summary>{setInsights.map(set=><div className="mssTrainingSetRow" key={set.key}><span><b>{set.name}</b>{set.key===dartSetInsightKey(currentDartSet) && <small> · ACTUEL</small>}<small>{set.sessions} séance(s) · moyenne récente {scoreText(set.average)} · {set.measuredCount} mesurée(s)<br/>Réussite : {set.successRate==null?"—":`${set.successRate} %`} · minimum réussi : {set.fewestDarts??"—"} fl.</small></span><strong>{scoreText(set.best?.score)}</strong></div>)}<p>Les séances sans dartset renseigné ne sont pas attribuées à un matériel.</p></details>}
          <p>{history.length ? "Records des séances précédentes de cet exercice, pour le joueur actif. Le résultat actuel sera ajouté après la séance." : "Aucune séance précédente enregistrée pour cet exercice et ce joueur."}</p>
        </> : panel === "plan" ? <div className="mssTrainingPlanDetails">{planSteps?.map((step,i)=><div key={i} data-status={step.status}><b>{i+1}</b><span>{step.title}<small>{({success:"Réussi",failed:"À retravailler",current:"En cours",pending:"À venir",unknown:"Terminée · résultat indisponible"})[step.status]}</small></span><strong>{scoreText(step.performance)}</strong></div>)}</div> : panel === "rules" ? <div>{rules || <p>Suivez votre objectif et validez chaque volée.</p>}</div> : panel === "config" ? <div>{config || <><p>{sessionObjective || eyebrow || title}</p>{targetHint&&<p>{targetHint}</p>}{progress && <p>{progress.label || "Objectif"} : {safeMax}</p>}<p>Les paramètres de cet exercice restent fixes pendant la séance.</p></>}</div> : panel === "actions" ? <div className="mssTrainingActionList">{actions}{coachEnabled && <button type="button" onClick={()=>{setPanel(null);awena?.openPanel();}}>DEMANDER À AWENA</button>}{coach && <div><strong>AWENA</strong>{coach}</div>}<button type="button" onClick={()=>setPanel(null)}>REPRENDRE</button><button type="button" onClick={()=>{setPanel(null);onExit();}}>QUITTER L’EXERCICE</button></div> : panel === "player" ? <div className="mssTrainingPlayerDetails">{avatar && <img src={avatar} alt=""/>}<strong>{portraitName}</strong><p>{playerScoreLabel} : {playerScore ?? 0}</p>{Number(participantTotal || 1)>1 && <p>Joueur {participantIndex || 1} / {participantTotal}</p>}</div> : <>
        
        {onStats && <button className="mssTrainingUtilityButton" type="button" onClick={()=>{setPanel(null);onStats();}}>STATISTIQUES DÉTAILLÉES DU MODE</button>}
        <div className="mssTrainingStatsGrid">{detailStats.slice(0,4).map((item, i) => <div key={`${item.label}-${i}`}><small>{item.label}</small><strong>{item.value}</strong>{item.sub && <span>{item.sub}</span>}</div>)}</div>
        {detailStats.length>4&&<details className="mssTrainingSectorDetails"><summary>Autres indicateurs</summary><div className="mssTrainingStatsGrid">{detailStats.slice(4).map((item,i)=><div key={`${item.label}-${i}`}><small>{item.label}</small><strong>{item.value}</strong>{item.sub&&<span>{item.sub}</span>}</div>)}</div></details>}
        {statsContent&&<details className="mssTrainingSectorDetails"><summary>Statistiques du mode</summary>{statsContent}</details>}
        {progress && <div className="mssTrainingStatsSummary">Progression : {Math.round(pct)} % • {Math.min(safeValue, safeMax)} / {safeMax} · {progress.label || "EXERCICE"}</div>}
        {live && <section className="mssTrainingVisitSection" aria-label="Détail des impacts">
          <h3>IMPACTS <span>{live.known}/{live.total}</span></h3>
          {live.invalid ? <p>Historique incohérent : détail indisponible.</p> : <>
            <p>{live.known}/{live.total} impacts exacts renseignés{live.unknown > 0 ? ` · ${live.unknown} sans zone connue` : ""}. Les points lancés ne sont pas nécessairement le score de jeu.</p>
            <details className="mssTrainingSectorDetails"><summary>{tickerId === "tour_horloge" ? "Lancers saisis" : "Volées validées"} · {live.rows.length}</summary>{live.rows.length ? <div className="mssTrainingVisitList">{live.rows.slice().reverse().map(row=><div className="mssTrainingVisitRow" key={row.index}><b>#{row.number}</b><div className="mssTrainingVisitImpacts">{row.aggregate ? <span className="mssTrainingAggregate">Total seul · {row.darts} fl.</span> : row.labels.map((dart,i)=><span key={i} data-bed={dart.bed}>{dart.label}</span>)}</div><strong>{row.points ?? "—"}</strong></div>)}</div> : <p>Aucune volée détaillée enregistrée.</p>}</details>
            {!!live.known && <><h3>RÉPARTITION DES IMPACTS EXACTS</h3><div className="mssTrainingBedGrid">{(["S","D","T","BULL","DBULL","MISS"] as const).map(bed=><div key={bed} data-bed={bed}><small>{bed==="BULL"?"BULL25":bed==="DBULL"?"BULL50":bed}</small><strong>{live.counts[bed]}</strong></div>)}</div>
            <details className="mssTrainingSectorDetails"><summary>Cartographie des impacts · cible</summary>
              <TrainingImpactBoard live={live}/>
              <p>Intensité de couleur = nombre d’impacts saisis dans la zone. Les deux anneaux simples partagent le même total ; aucune position précise ni dispersion physique n’est déduite. MISS peut désigner un échec hors objectif.</p>
            </details>
            {!!rhythm.length && <details className="mssTrainingSectorDetails"><summary>Régularité · fléchettes 1 / 2 / 3</summary><div className="mssTrainingRhythmGrid">{rhythm.map(p=><div key={p.position}><small>FLÉCHETTE {p.position}</small><strong>{p.average==null?"—":p.average.toFixed(1)}</strong><div className="mssTrainingRhythmTrack"><i style={{width:`${(p.average??0)/60*100}%`}}/></div><span>{p.count} impact(s) · moy. pts</span><span>Écart-type : {p.deviation==null?"—":p.deviation.toFixed(1)}</span><span>MISS : {p.count?`${Math.round(p.misses/p.count*100)} %`:"—"}</span></div>)}</div><p>Volées détaillées uniquement ; un écart-type faible indique des scores plus réguliers, pas nécessairement une meilleure précision.</p></details>}
            <details className="mssTrainingSectorDetails"><summary>Statistiques par secteur · S / D / T</summary><table><thead><tr><th>Secteur</th><th>S</th><th>D</th><th>T</th><th>Total</th></tr></thead><tbody>{live.sectors.map(row=><tr key={row.sector}><th>{row.sector}</th><td>{row.S}</td><td>{row.D}</td><td>{row.T}</td><td>{row.S+row.D+row.T}</td></tr>)}</tbody></table></details></>}
          </>}
        </section>}
        </>}
        {historyId&&!historyExerciseId&&["stats","performance","records"].includes(panel)&&<button className="mssTrainingSkillLinkP18" type="button" onClick={()=>setPanel("compare")}><HubGlyph name="progress" size={24}/><span><b>COMPARER MES SÉANCES</b><small>Cartographies · précision · dartsets</small></span><span>›</span></button>}
        {panel==="compare"&&!historyExerciseId&&<button type="button" className="mssTrainingUtilityButton" onClick={()=>setPanel("stats")}>‹ RETOUR AUX STATISTIQUES</button>}
      </div></section>
    </div>}
  </div>;
}

function TrainingImpactBoard({live}:{live:ReturnType<typeof buildLiveVisitInsights>}) {
  const max=Math.max(1,live.counts.BULL,live.counts.DBULL,...live.sectors.flatMap(s=>[s.S,s.D,s.T]));
  const opacity=(n:number)=>n?0.28+0.72*n/max:0.07;
  return <div className="mssTrainingImpactBoard"><svg viewBox="0 0 300 300" role="img" aria-label="Carte des fréquences par zone ; les valeurs exactes figurent dans le tableau des secteurs">
    <circle cx="150" cy="150" r="141" fill="#111722" stroke="#65707e"/>
    {TRAINING_BOARD_ORDER.map((n,i)=>{const s=live.sectors[n-1];const angle=(i*18-90)*Math.PI/180;return <g key={n}>
      {([{bed:"S",inner:15,outer:69,color:"#c6ced8"},{bed:"T",inner:69,outer:79,color:"#d674e6"},{bed:"S",inner:79,outer:119,color:"#c6ced8"},{bed:"D",inner:119,outer:129,color:"#4dbfea"}] as const).map(r=><path key={r.inner} d={trainingBoardWedge(i,r.inner,r.outer)} fill={r.color} fillOpacity={opacity(s[r.bed])} stroke="#66707c" strokeWidth=".55"><title>{r.bed}{n} : {s[r.bed]}</title></path>)}
      <text x={150+135*Math.cos(angle)} y={150+135*Math.sin(angle)} textAnchor="middle" dominantBaseline="central" fontSize="10" fill="#e7ebf2">{n}</text>
    </g>})}
    <circle cx="150" cy="150" r="15" fill="#54d29a" fillOpacity={opacity(live.counts.BULL)} stroke="#66707c"><title>BULL25 : {live.counts.BULL}</title></circle>
    <circle cx="150" cy="150" r="6" fill="#111722"/><circle cx="150" cy="150" r="6" fill="#ef4858" fillOpacity={opacity(live.counts.DBULL)} stroke="#66707c"><title>BULL50 : {live.counts.DBULL}</title></circle>
    </svg><div className="mssTrainingMapLegend"><span data-bed="S">S</span><span data-bed="D">D</span><span data-bed="T">T</span><span data-bed="BULL">25 : {live.counts.BULL}</span><span data-bed="DBULL">50 : {live.counts.DBULL}</span><span data-bed="MISS">MISS : {live.counts.MISS}</span></div></div>;
}
