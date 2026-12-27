import { History } from "../../../lib/history";
import { spiderCoach } from "../../../stats/spiderCoach";
import { matchesTrainingExercise } from "../../catalog/trainingExerciseSearch";
import TrainingCycleArchive from "../../ui/TrainingCycleArchive";
import { loadProgramSettings, saveProgramSettings, type ProgramSettings } from "../../preferences/trainingProgramSettings";
import { summarizeExercise } from "../../stats/trainingExerciseSummary";
import TrainingProgressOverview from "../../ui/TrainingProgressOverview";
import { acceptPerformancePlan } from "../../../lib/x01PerformanceCoach";
import { compatiblePlanReplacement, trainingFamilyDifficulty } from "../../catalog/trainingPlanBalance";
import TrainingDartSetChoice, { trainingSetSnapshot, trainingSetFull } from "../../ui/TrainingDartSetChoice";
import DartSetImage from "../../../components/DartSetImage";
import cricketDartSvg from "../../../ui_assets/cricket-dart.svg";
import React from "react";
import TrainingHistoryCompare from "../../ui/TrainingHistoryCompare";
import TrainingTargetDiagnostics from "../../ui/TrainingTargetDiagnostics";
import GameDifficultyStars from "../../../components/GameDifficultyStars";
import GameDifficultyFilter from "../../../components/GameDifficultyFilter";
import type { Profile } from "../../../lib/types";
import TrainingShell from "../../shell/TrainingShell";
import TrainingHeader from "../../ui/TrainingHeader";
import "../../ui/trainingResponsive.css";
import TrainingExerciseDetail from "../../ui/TrainingExerciseDetail";
import TrainingAwenaAcademy from "../../academy/TrainingAwenaAcademy";
import TrainingSessionResultsCard from "../../ui/TrainingSessionResultsCard";
import TrainingChallengeCatalog from "../../ui/TrainingChallengeCatalog";
import HubGlyph from "../../ui/TrainingHubGlyph";
import TrainingExerciseListRow from "../../ui/TrainingExerciseListRow";
import { clearTrainingChallengeDraft, loadTrainingChallengeDraft } from "../../profile/trainingChallengeDraft";
import { clearTrainingArcadeDraft, loadTrainingArcadeDraft } from "../../profile/trainingArcadeDraft";
import { makeChallengeTrainingConfig, type ChallengeTrainingPreset, CHALLENGE_TRAINING_ALL } from "../../catalog/challengeTrainingCatalog";
import { buildTrainingSessionCards } from "../../profile/trainingSessionCards";
import { getTrainingDetailedSessions } from "../../stats/trainingStatsHub";
import { buildGoalAwareCoachPrescription, buildTrainingDiagnosis, buildTrainingGoalStatuses, buildTrainingProgression, chooseGoalPriorityFamily } from "../../coach/trainingDiagnosis";
import {
  TRAINING_EXERCISE_CATALOG,
  TRAINING_FAMILY_META,
  isTrainingTechnique,
  sanitizeTrainingProgramIds,
  type TrainingExerciseFamily,
} from "../../catalog/trainingExerciseCatalog";
import { buildTrainingTechniqueTracks, TRAINING_TECHNIQUE_ITEMS, TRAINING_TECHNIQUE_TRACK_META, type TrainingTechniqueTrack } from "../../catalog/trainingTechniqueCatalog";
import { buildCoachProgram, buildCustomProgram, TRAINING_ASSESSMENT_PROGRAM, TRAINING_PROGRAMS, type TrainingProgramDefinition } from "../../catalog/trainingProgramCatalog";
import { hasLegacyTrainingLabPreferences, importLegacyTrainingLabPreferences, loadTrainingLabPreferences, setTrainingFamilyGoal, setTrainingFamilyGoalDeadline, setTrainingWeeklySessionTarget, toggleFavoriteExercise, toggleFavoriteProgram, type TrainingLabPreferences } from "../../preferences/trainingLabPreferences";
import { buildTrainingCycleComparison, buildTrainingWeeklyPlanStats, clearTrainingProgramDraft, loadTrainingProgramDraft, loadTrainingProgramSessions } from "../../profile/trainingPlanTracker";
import { buildTrainingLoadSummary } from "../../profile/trainingLoadCoach";
import { buildTrainingWeekCoachPlan, loadTrainingNextRecommendation } from "../../profile/trainingWeeklyCoach";
import { buildTrainingCareer } from "../../profile/trainingCareer";
import { buildTrainingMissionBoard } from "../../profile/trainingMissions";
import { buildTrainingCoachHistory } from "../../profile/trainingCoachHistory";
import { buildTrainingCycleCoach } from "../../profile/trainingCycleCoach";
import { buildTrainingBlockCoach, buildTrainingCycleHistory } from "../../profile/trainingBlockCoach";
import { buildTrainingAdaptationCoach } from "../../profile/trainingAdaptationCoach";
import { buildTrainingBlockHandoff, buildTrainingBlockReviews } from "../../profile/trainingBlockReview";
import { buildTrainingActionCoach } from "../../profile/trainingActionCoach";
import { buildTrainingTargetPriorities } from "../../profile/trainingTargetCoach";
import { buildTrainingDailyPlan } from "../../profile/trainingDailyPlan";
import { buildTrainingSessionHistoryCoach } from "../../profile/trainingSessionHistoryCoach";
import { buildTrainingCoachingEffectiveness, chooseCoachingEffectiveNextFamily } from "../../profile/trainingCoachingEffectiveness";
import { buildTrainingAssessment } from "../../profile/trainingAssessment";
import { buildTrainingSkillPath } from "../../profile/trainingSkillPath";
import { buildTrainingSkillCertification } from "../../profile/trainingSkillCertification";
import { buildTrainingDiagnosticBoard } from "../../profile/trainingDiagnosticBoard";
import { buildTrainingCoachDashboard } from "../../profile/trainingCoachDashboard";
import { buildTrainingPlayerJourney } from "../../profile/trainingPlayerJourney";
import { buildTrainingQuickStart } from "../../profile/trainingQuickStart";
import { buildTrainingDailyChallenge } from "../../profile/trainingDailyChallenge";
import { clearTrainingExerciseDraft, getEffectiveDraftSeconds, hasMeaningfulTrainingExerciseDraft, loadTrainingExerciseDraft, pruneTrainingExerciseDrafts } from "../../profile/trainingExerciseDraft";
import { buildTrainingExerciseProgression } from "../../profile/trainingExerciseProgression";
import { ensureTrainingDailyQueue, loadTrainingDailyQueue, saveTrainingDailyQueue, trainingLocalDateKey, trainingSessionDateKey } from "../../profile/trainingDailyQueue";
import { buildTrainingDailyReview } from "../../profile/trainingDailyReview";
import { buildTrainingSkillTrend } from "../../profile/trainingSkillTrend";

const familyOrder: TrainingExerciseFamily[] = ["scoring", "doubles", "checkout", "precision", "bull", "regularity"];
type HubTab = "program" | "academy" | "exercises" | "sessions" | "diagnosis" | "progress";
type ProgramPanel = "today" | "week" | "cycle" | "library";
type ProgressPanel = "overview" | "skills" | "coach" | "cycles" | "history";
type ExercisePanel = "path" | "catalog" | "challenge" | "technique" | "favorites";
type CatalogProgressFilter = "all" | "new" | "in_progress" | "mastered";
type CatalogSort = "smart" | "name" | "difficulty" | "level";
type DiagnosisPanel = "overview" | "skill" | "goal";
type SkillProgressPanel = "mastery" | "badges" | "records";
type CoachPanel = "brief" | "live" | "effectiveness" | "weeks";
type HistoryPanel = "plans" | "exercises";
type TrainingViewMode = "essential" | "complete";
type TodayPanel = "plan" | "challenge" | "assessment";

const TRAINING_CENTER_MIN_HEIGHT = "0px";


// Réutilisation exacte du visuel SVG officiel de Cricket : aucune fléchette redessinée.
function SmallDartIcon({ size = 27 }: { size?: number }) {
  return <span aria-hidden="true" style={{
    display: "block", width: size, height: size,
    backgroundColor: "currentColor",
    WebkitMaskImage: `url("${cricketDartSvg}")`,
    maskImage: `url("${cricketDartSvg}")`,
    WebkitMaskSize: "contain", maskSize: "contain",
    WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
    WebkitMaskPosition: "center", maskPosition: "center",
  }} />;
}

type CompactNavItem = { id: string; label: string; icon: string; status?: string };

function CompactIconNav({ items, activeId, onChange, tone = "cyan" }: { items: CompactNavItem[]; activeId: string; onChange: (id: string) => void; tone?: "cyan" | "green" | "purple" | "gold" }) {
  const palette = tone === "green"
    ? { border: "rgba(80,255,174,.42)", bg: "rgba(80,255,174,.085)", glow: "rgba(80,255,174,.12)" }
    : tone === "purple"
      ? { border: "rgba(185,156,255,.42)", bg: "rgba(140,90,255,.085)", glow: "rgba(140,90,255,.12)" }
      : tone === "gold"
        ? { border: "rgba(255,159,139,.42)", bg: "rgba(255,159,139,.08)", glow: "rgba(255,159,139,.10)" }
        : { border: "rgba(255,142,112,.50)", bg: "rgba(255,142,112,.10)", glow: "rgba(255,142,112,.12)" };
  return <div className="mssTrainingHubCompactNav" style={{ display: "flex", alignItems: "stretch", gap: 5, marginTop: 8, padding: "5px 0" }}>
    {items.map((item) => {
      const active = item.id === activeId;
      return <button key={item.id} type="button" aria-label={item.label} aria-pressed={active} title={item.label} onClick={() => onChange(item.id)} style={{ minWidth: 0, flex: "1 1 0", minHeight: 58, padding: "6px 2px", borderRadius: 12, border: active ? `1px solid ${palette.border}` : "1px solid rgba(255,255,255,.075)", background: active ? palette.bg : "rgba(255,255,255,.022)", boxShadow: "none", color: "inherit", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexDirection:"column", gap: 4, overflow: "hidden", transition: "flex .18s ease,min-width .18s ease,background .18s ease" }}>
        <span style={{ display: "grid", placeItems: "center", flex: "0 0 auto" }}><HubGlyph name={item.icon} size={active ? 17 : 16} /></span>
        <span style={{fontSize:9,fontWeight:850,textAlign:"center",overflowWrap:"anywhere"}}>{item.label}</span>
      </button>;
    })}
  </div>;
}

function PrimaryNav({ items, activeId, onChange }: { items: CompactNavItem[]; activeId: string; onChange: (id: string) => void }) {
  return <div className="mssTrainingHubPrimaryNav" role="tablist" aria-label="Rubriques du centre d’entraînement">
    {items.map(item => {
      const active = item.id === activeId;
      return <button key={item.id} role="tab" type="button" onClick={() => onChange(item.id)}
        aria-label={item.label} aria-selected={active} aria-pressed={active} title={item.label}
        style={{ flex: active ? "1 1 auto" : "0 0 clamp(32px,8vw,46px)", minWidth: 0, minHeight: 44,
          padding: active ? "6px 9px" : "6px 2px", border: "none", borderRadius: 12,
          background: active ? "rgba(255,142,112,.11)" : "transparent",
          color: active ? "#ffb4a4" : "rgba(234,252,255,.58)", cursor: "pointer",
          display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "center",
          gap: active ? 5 : 0, whiteSpace: "nowrap", overflow: "hidden",
          boxShadow: active ? "inset 0 -2px 0 rgba(255,142,112,.78)" : "none" }}>
        <HubGlyph name={item.icon} size={21} />
        {active && <span className="mssTrainingActiveTabLabel">{item.label}</span>}
      </button>;
    })}
  </div>;
}

function MetricChip({ icon, label, value, tone = "cyan" }: { icon: string; label: string; value: string; tone?: "cyan" | "green" | "gold" | "purple" }) {
  const palette = tone === "green"
    ? { bg: "rgba(80,255,174,.08)", border: "rgba(80,255,174,.18)", color: "#8cffcb" }
    : tone === "gold"
      ? { bg: "rgba(255,159,139,.08)", border: "rgba(255,159,139,.18)", color: "#ff9f8b" }
      : tone === "purple"
        ? { bg: "rgba(185,156,255,.08)", border: "rgba(185,156,255,.18)", color: "#b99cff" }
        : { bg: "rgba(255,142,112,.08)", border: "rgba(255,142,112,.18)", color: "#ff9f8b" };
  return <div style={{ minWidth: 0, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 6px", borderRadius: 10, background: "transparent", border: "none" }}>
    <span style={{ display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: 999, background: "rgba(0,0,0,.16)", color: palette.color }}><HubGlyph name={icon} size={11} /></span>
    <span style={{ minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 7.6, lineHeight: 1, letterSpacing: .7, fontWeight: 900, opacity: .58 }}>{label}</span>
      <span style={{ display: "block", marginTop: 2, fontSize: 9, lineHeight: 1.1, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</span>
    </span>
  </div>;
}

function ActionTile({ icon, title, body, tone = "cyan", onClick, disabled = false }: { icon: string; title: string; body: string; tone?: "cyan" | "green" | "gold" | "purple"; onClick: () => void; disabled?: boolean }) {
  const palette = tone === "green"
    ? { border: "rgba(80,255,174,.24)", bg: "linear-gradient(160deg,rgba(80,255,174,.08),rgba(255,142,112,.03))", iconBg: "rgba(80,255,174,.10)", iconBorder: "rgba(80,255,174,.18)", color: "#8cffcb" }
    : tone === "gold"
      ? { border: "rgba(255,159,139,.20)", bg: "linear-gradient(160deg,rgba(255,159,139,.07),rgba(255,255,255,.025))", iconBg: "rgba(255,159,139,.10)", iconBorder: "rgba(255,159,139,.18)", color: "#ff9f8b" }
      : tone === "purple"
        ? { border: "rgba(185,156,255,.20)", bg: "linear-gradient(160deg,rgba(140,90,255,.08),rgba(255,255,255,.025))", iconBg: "rgba(185,156,255,.10)", iconBorder: "rgba(185,156,255,.18)", color: "#b99cff" }
        : { border: "rgba(255,142,112,.22)", bg: "linear-gradient(160deg,rgba(255,142,112,.08),rgba(255,255,255,.025))", iconBg: "rgba(255,142,112,.10)", iconBorder: "rgba(255,142,112,.18)", color: "#ff9f8b" };
  return <button type="button" disabled={disabled} onClick={onClick} style={{ minWidth: 0, padding: "12px 10px", borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.025)", color: "inherit", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? .45 : 1, textAlign: "left", display: "flex", flexDirection: "column", gap: 8 }}>
    <span style={{ width: 28, height: 28, borderRadius: 10, display: "grid", placeItems: "center", background: palette.iconBg, border: `1px solid ${palette.iconBorder}`, color: palette.color }}><HubGlyph name={icon} size={15} /></span>
    <span style={{ display: "block", minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 10.2, fontWeight: 950 }}>{title}</span>
      <span style={{ display: "block", marginTop: 3, fontSize: 8.8, lineHeight: 1.35, opacity: .56 }}>{body}</span>
    </span>
  </button>;
}

function FloatingDetailSheet({ title, eyebrow, icon = "coach", onClose, children }: { title: string; eyebrow?: string; icon?: string; onClose: () => void; children: React.ReactNode }) {
  const panelRef=React.useRef<HTMLDivElement>(null);
  const closeRef=React.useRef(onClose);
  closeRef.current=onClose;
  React.useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    const keydown=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeRef.current();return;}
      if(e.key!=="Tab" || !panelRef.current)return;
      const items=Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),input:not([disabled]),textarea:not([disabled]),a[href],summary,[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
      if(!items.length){e.preventDefault();panelRef.current.focus();return;}
      if(e.shiftKey && (document.activeElement===items[0] || !items.includes(document.activeElement as HTMLElement))){e.preventDefault();items[items.length-1].focus();}
      else if(!e.shiftKey && (document.activeElement===items[items.length-1] || !items.includes(document.activeElement as HTMLElement))){e.preventDefault();items[0].focus();}
    };
    document.addEventListener("keydown",keydown,true);
    return ()=>{document.removeEventListener("keydown",keydown,true);if(previous?.isConnected)previous.focus();};
  },[]);
  return <div role="dialog" aria-modal="true" aria-label={title} className="mssTrainingP25Overlay" style={{ position: "fixed", inset: 0, zIndex: 10000, display: "grid", placeItems: "center", padding: 12, background: "rgba(3,5,10,.72)", backdropFilter: "blur(10px)" }} onClick={onClose}>
    <div ref={panelRef} tabIndex={-1} className="mssTrainingP17Sheet" onClick={(event) => event.stopPropagation()} style={{ width: "min(620px,100%)", maxHeight: "calc(100dvh - 32px)", overflow: "hidden", padding: 14, borderRadius: 20, border: "1px solid rgba(255,142,112,.18)", background: "linear-gradient(160deg,rgba(14,18,28,.99),rgba(8,10,16,.99))", boxShadow: "0 22px 70px rgba(0,0,0,.55)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <span style={{ width: 34, height: 34, borderRadius: 11, display: "grid", placeItems: "center", background: "rgba(255,142,112,.08)", border: "1px solid rgba(255,142,112,.15)", color: "#ff9f8b" }}><HubGlyph name={icon} size={17} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>{eyebrow && <div style={{ fontSize: 8.5, fontWeight: 950, letterSpacing: .8, color: "#ff9f8b" }}>{eyebrow}</div>}<div style={{ marginTop: eyebrow ? 2 : 0, fontSize: 16, fontWeight: 950 }}>{title}</div></div>
        <button type="button" aria-label="Fermer" onClick={onClose} style={{ width: 44, height: 44, borderRadius: 10, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)", color: "inherit", fontSize: 16, cursor: "pointer" }}>×</button>
      </div>
      <div className="mssTrainingP17SheetBody" style={{ marginTop: 12 }}>{children}</div>
    </div>
  </div>;
}

function HomeTile({icon,label,sub,onClick}:{icon:string;label:string;sub?:string;onClick:()=>void}) {return <button type="button" className="mssTrainingHomeTile" onClick={onClick}><HubGlyph name={icon} size={29}/><strong>{label}</strong>{sub && <small>{sub}</small>}</button>;}
function pct(value: number) {
  return `${Math.round(Number(value) || 0)}%`;
}

export default function TrainingLabConfig({ profiles, accountProfile, x01PerformancePlan, initialDetailExerciseId, initialChallengeCatalog = false, initialAcademyPerfect = false, onOpenPerfect, onOpenPerfectStats, onOpenChallenge, onCustomizeChallenge, onStart: launchTraining, onExit }: { profiles?: Profile[]; accountProfile?: Profile | null; x01PerformancePlan?: unknown; initialDetailExerciseId?: string | null; initialChallengeCatalog?: boolean; initialAcademyPerfect?: boolean; onOpenPerfect?: (profileId:string,dartSetId:string,targets:string[])=>void; onOpenPerfectStats?: (profileId:string)=>void; onOpenChallenge?: (config: any, presetId: string, snapshot?: any) => void; onCustomizeChallenge?: (presetId: string, participantId: string) => void; onStart: (cfg: any) => void; onExit: () => void; }) {
  const accountParticipantId = accountProfile?.id ? String(accountProfile.id) : "";
  const performancePlan = acceptPerformancePlan(x01PerformancePlan, accountParticipantId);
  const [settingsState,setSettingsState] = React.useState(()=>({owner:accountParticipantId,value:loadProgramSettings(accountParticipantId)}));
  const settings = settingsState.owner===accountParticipantId ? settingsState.value : loadProgramSettings(accountParticipantId);
  React.useEffect(()=>{setSettingsState({owner:accountParticipantId,value:loadProgramSettings(accountParticipantId)});},[accountParticipantId]);
  const updateSettings = (patch:Partial<ProgramSettings>) => {
    setSettingsState({owner:accountParticipantId,value:saveProgramSettings(accountParticipantId,patch,settings)});
  };
  const dartSetId=settings.dartSetId;
  const [dartSetRevision, refreshDartSet] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const refresh = () => refreshDartSet();
    ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "storage"].forEach(event => window.addEventListener(event, refresh));
    return () => ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "storage"].forEach(event => window.removeEventListener(event, refresh));
  }, []);
  const selectedDartSet = React.useMemo(
    () => accountParticipantId ? trainingSetFull(accountParticipantId, dartSetId, profiles) : null,
    [accountParticipantId, dartSetId, profiles, dartSetRevision]
  );
  const setDartSetId=(id:string)=>updateSettings({dartSetId:id});
  const onStart = React.useCallback((cfg:any)=>launchTraining({...cfg,dartSetsByParticipant:cfg.resumeExerciseDraft ? {[accountParticipantId]:cfg.resumeExerciseDraft.dartSet ?? null} : cfg.resumeStepIndex != null ? (cfg.dartSetsByParticipant || {}) : {[accountParticipantId]:trainingSetSnapshot(accountParticipantId,dartSetId,profiles)}}),[launchTraining,accountParticipantId,dartSetId,profiles]);
  const accountParticipant = React.useMemo(() => accountParticipantId ? {
    id: accountParticipantId,
    name: String((accountProfile as any)?.name || (accountProfile as any)?.displayName || "Mon compte"),
    avatarDataUrl: (accountProfile as any)?.avatarDataUrl || null,
    avatarUrl: (accountProfile as any)?.avatarUrl || (accountProfile as any)?.avatar || null,
    teamId: null, teamName: null, teamLogo: null,
  } : null, [accountParticipantId, accountProfile]);
  const accountParticipantConfig = React.useMemo(() => ({
    participantMode: "players" as const,
    selectedPlayerIds: accountParticipant ? [accountParticipant.id] : [],
    selectedBotIds: [],
    selectedTeamIds: [],
    selectedTeamPlayerIds: {},
    teamSize: 1,
    trainingParticipants: accountParticipant ? [accountParticipant] : [],
  }), [accountParticipant]);
  const resolved = accountParticipant ? [accountParticipant] : [];
  const [preferenceState,setPreferenceState]=React.useState(()=>({owner:accountParticipantId,value:loadTrainingLabPreferences(accountParticipantId)}));
  const preferences=preferenceState.owner===accountParticipantId?preferenceState.value:loadTrainingLabPreferences(accountParticipantId);
  const setPreferences=(value:TrainingLabPreferences)=>setPreferenceState({owner:accountParticipantId,value});
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => {
    const refresh = () => setRevision((x) => x + 1);
    window.addEventListener("dc-training-stats-updated", refresh);
    window.addEventListener("dc-training-history-updated", refresh);
    window.addEventListener("dc-training-plan-updated", refresh);
    window.addEventListener("dc-training-next-recommendation-updated", refresh);
    window.addEventListener("dc-training-program-draft-updated", refresh);
    window.addEventListener("dc-training-exercise-draft-updated", refresh);
    window.addEventListener("focus", refresh);
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("dc-training-stats-updated", refresh);
      window.removeEventListener("dc-training-history-updated", refresh);
      window.removeEventListener("dc-training-plan-updated", refresh);
      window.removeEventListener("dc-training-next-recommendation-updated", refresh);
      window.removeEventListener("dc-training-program-draft-updated", refresh);
      window.removeEventListener("dc-training-exercise-draft-updated", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  React.useEffect(() => {
    pruneTrainingExerciseDrafts(accountParticipantId || null);
  }, [accountParticipantId]);
  React.useEffect(() => {
    const refreshPreferences = () => setPreferenceState({owner:accountParticipantId,value:loadTrainingLabPreferences(accountParticipantId)});
    refreshPreferences();
    window.addEventListener("dc-training-lab-preferences-updated", refreshPreferences);
    return () => window.removeEventListener("dc-training-lab-preferences-updated", refreshPreferences);
  }, [accountParticipantId]);

  const longTermSessions = React.useMemo(() => accountParticipantId ? getTrainingDetailedSessions({ participantId: accountParticipantId }) : [], [accountParticipantId, revision]);
  const sessions = React.useMemo(() => longTermSessions.slice(0,300), [longTermSessions]);
  const challengeSessions = React.useMemo(() => sessions.filter((row) => row.modeId === "training_challenges" && row.config?.trainingOrigin === "training_lab"), [sessions]);
  const launchChallengeExercise = React.useCallback((preset: ChallengeTrainingPreset) => {
    if (!onOpenChallenge || !accountParticipantId) return;
    if ((preset.minPlayers || 1) > 1 || preset.arcadeId==='dont-break-the-chain') { onCustomizeChallenge?.(preset.id, accountParticipantId); return; }
    if (preset.arcadeId) clearTrainingArcadeDraft(accountParticipantId, preset.id);
    else clearTrainingChallengeDraft(accountParticipantId, preset.id);
    onOpenChallenge({...makeChallengeTrainingConfig(preset, accountParticipantId),dartSetsByParticipant:{[accountParticipantId]:trainingSetSnapshot(accountParticipantId,dartSetId,profiles)}}, preset.id);
  }, [onOpenChallenge, onCustomizeChallenge, accountParticipantId,dartSetId,profiles]);
  const resumeChallengeExercise = React.useCallback((preset: ChallengeTrainingPreset) => {
    if (!onOpenChallenge || !accountParticipantId) return;
    if (preset.arcadeId) {
      const draft = loadTrainingArcadeDraft(accountParticipantId, preset.id);
      if (!draft) return;
      onOpenChallenge(draft.config || makeChallengeTrainingConfig(preset, accountParticipantId), preset.id, {hits:draft.hits, assignments:draft.assignments, ghost:draft.ghost, sessionId:draft.sessionId, createdAt:draft.createdAt});
    } else {
      const draft = loadTrainingChallengeDraft(accountParticipantId, preset.id);
      if (!draft) return;
      onOpenChallenge(draft.config, preset.id, {log:draft.log, bonusTargetByPlayer:draft.bonusTargetByPlayer});
    }
  }, [onOpenChallenge, accountParticipantId]);
  const customizeChallengeExercise = React.useCallback((preset: ChallengeTrainingPreset) => {
    if (!onCustomizeChallenge || !accountParticipantId) return;
    onCustomizeChallenge(preset.id, accountParticipantId);
  }, [onCustomizeChallenge, accountParticipantId]);
  const programSessions = React.useMemo(() => {
    void revision;
    return accountParticipantId ? loadTrainingProgramSessions(accountParticipantId) : [];
  }, [revision, accountParticipantId]);
  const weeklyPlan = React.useMemo(() => buildTrainingWeeklyPlanStats(programSessions, preferences.weeklySessionTarget), [programSessions, preferences.weeklySessionTarget]);
  const cycleComparison = React.useMemo(() => buildTrainingCycleComparison(programSessions, 4), [programSessions]);
  const liveCoachHistory = React.useMemo(() => buildTrainingSessionHistoryCoach(programSessions, 6), [programSessions]);
  const assessment = React.useMemo(() => buildTrainingAssessment(programSessions, sessions), [programSessions, sessions]);
  const programDraft = React.useMemo(() => { void revision; const draft = accountParticipantId ? loadTrainingProgramDraft(accountParticipantId) : null; return draft ? {...draft, exerciseIds: sanitizeTrainingProgramIds(draft.exerciseIds, draft.nextStepIndex)} : null; }, [revision, accountParticipantId]);
  const loadSummary = React.useMemo(() => buildTrainingLoadSummary(programSessions, preferences.weeklySessionTarget), [programSessions, preferences.weeklySessionTarget]);
  const diagnosis = React.useMemo(() => buildTrainingDiagnosis(sessions), [sessions]);
  const rawRecommendedFamily = React.useMemo(() => chooseGoalPriorityFamily(diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines), [diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines]);
  const cycleCoach = React.useMemo(() => buildTrainingCycleCoach(programSessions, diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines), [programSessions, diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines]);
  const cycleRecommendedFamily = cycleCoach.priority?.family || rawRecommendedFamily;
  const coachingEffectiveness = React.useMemo(() => buildTrainingCoachingEffectiveness(programSessions, 10), [programSessions]);
  const recommendedFamily = React.useMemo(() => chooseCoachingEffectiveNextFamily(cycleRecommendedFamily, coachingEffectiveness), [cycleRecommendedFamily, coachingEffectiveness]);
  const blockCoach = React.useMemo(() => buildTrainingBlockCoach(programSessions, cycleCoach), [programSessions, cycleCoach]);
  const adaptationCoach = React.useMemo(() => buildTrainingAdaptationCoach(programSessions, cycleCoach, blockCoach, loadSummary), [programSessions, cycleCoach, blockCoach, loadSummary]);
  const blockHandoff = React.useMemo(() => buildTrainingBlockHandoff(programSessions, recommendedFamily), [programSessions, recommendedFamily]);
  const blockReviews = React.useMemo(() => buildTrainingBlockReviews(programSessions, recommendedFamily, Number.MAX_SAFE_INTEGER), [programSessions, recommendedFamily]);
  const cycleHistory = React.useMemo(() => buildTrainingCycleHistory(programSessions, Number.MAX_SAFE_INTEGER), [programSessions]);
  const weekCoachPlan = React.useMemo(() => buildTrainingWeekCoachPlan(programSessions, preferences.weeklySessionTarget, recommendedFamily, loadSummary), [programSessions, preferences.weeklySessionTarget, recommendedFamily, loadSummary]);
  const actionCoach = React.useMemo(() => buildTrainingActionCoach(adaptationCoach, loadSummary, weekCoachPlan, cycleCoach, blockCoach), [adaptationCoach, loadSummary, weekCoachPlan, cycleCoach, blockCoach]);
  const targetPriorities = React.useMemo(() => buildTrainingTargetPriorities(sessions), [sessions]);
  const dailyPlan = React.useMemo(() => buildTrainingDailyPlan(actionCoach, loadSummary, new Date(), targetPriorities, sessions), [actionCoach, loadSummary, targetPriorities, sessions]);
  const nextRecommendation = React.useMemo(() => { void revision; return accountParticipantId ? loadTrainingNextRecommendation(accountParticipantId) : null; }, [revision, accountParticipantId]);
  const progression = React.useMemo(() => buildTrainingProgression(sessions), [sessions]);
  const goalStatuses = React.useMemo(() => buildTrainingGoalStatuses(diagnosis, preferences.familyGoals), [diagnosis, preferences.familyGoals]);
  const [spiderDiagnostic,setSpiderDiagnostic]=React.useState<{owner:string;rows:any[]}>({owner:'',rows:[]});
  React.useEffect(()=>{let active=true;setSpiderDiagnostic({owner:accountParticipantId,rows:[]});if(accountParticipantId)History.list().then(rows=>{if(active)setSpiderDiagnostic({owner:accountParticipantId,rows});}).catch(()=>{});return()=>{active=false;};},[accountParticipantId,revision]);
  const spiderSignals=React.useMemo(()=>spiderDiagnostic.owner===accountParticipantId&&accountProfile?(['precision','double','expert'] as const).map(id=>({id,...spiderCoach(spiderDiagnostic.rows,accountProfile,id)})).filter(r=>r.games>0):[],[spiderDiagnostic,accountParticipantId,accountProfile]);
  const diagnosticBoard = React.useMemo(() => buildTrainingDiagnosticBoard(diagnosis, goalStatuses, recommendedFamily), [diagnosis, goalStatuses, recommendedFamily]);
  const career = React.useMemo(() => buildTrainingCareer(programSessions, progression, weeklyPlan), [programSessions, progression, weeklyPlan]);
  const missionBoard = React.useMemo(() => buildTrainingMissionBoard(programSessions, progression, recommendedFamily, preferences.weeklySessionTarget, cycleComparison), [programSessions, progression, recommendedFamily, preferences.weeklySessionTarget, cycleComparison]);
  const coachHistory = React.useMemo(() => buildTrainingCoachHistory(programSessions, preferences.weeklySessionTarget, recommendedFamily), [programSessions, preferences.weeklySessionTarget, recommendedFamily]);
  const coachDashboard = React.useMemo(() => buildTrainingCoachDashboard(coachHistory, liveCoachHistory, coachingEffectiveness), [coachHistory, liveCoachHistory, coachingEffectiveness]);
  const allSkillCertifications = React.useMemo(() => familyOrder.map((familyId) => buildTrainingSkillCertification(buildTrainingSkillPath(familyId, progression, sessions), longTermSessions)), [progression, sessions, longTermSessions]);
  const playerJourney = React.useMemo(() => buildTrainingPlayerJourney({ completedPrograms: career.completedPrograms, coveredFamilies: progression.filter((row) => row.sessions > 0).length, averagePerformance: career.averagePerformance, certifiedLevels: allSkillCertifications.map((item) => item.certifiedLevel) }), [career.completedPrograms, career.averagePerformance, progression, allSkillCertifications]);
  const dailyChallenge = React.useMemo(() => buildTrainingDailyChallenge(recommendedFamily, progression, sessions), [recommendedFamily, progression, sessions]);
  const prescription = React.useMemo(() => buildGoalAwareCoachPrescription(diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines), [diagnosis, preferences.familyGoals, preferences.familyGoalDeadlines]);
  const coachProgram = React.useMemo(() => buildCoachProgram(recommendedFamily, sessions), [recommendedFamily, sessions]);
  const programs = React.useMemo(() => {
    const base = [coachProgram, ...TRAINING_PROGRAMS];
    const baseIds = new Set(base.map((program) => program.id));
    return [...base, ...preferences.favoritePrograms.filter((program) => !baseIds.has(program.id)).map(program => ({...program, exerciseIds:sanitizeTrainingProgramIds(program.exerciseIds)}))];
  }, [coachProgram, preferences.favoritePrograms]);

  const [tab, setTab] = React.useState<HubTab>(initialAcademyPerfect ? "academy" : initialChallengeCatalog ? "exercises" : "program");

  // TRAINING SAFE VIEWPORT: the same React component stays mounted while the
  // user switches Aujourd'hui / Académie / Exercices / Séances / etc.
  // Therefore a mount-only measurement becomes stale when entering Académie
  // again. Re-measure every tab transition and each geometry/viewport change.
  React.useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>(".mssTrainingShell:has(.mssTrainingHub)");
    if (!shell) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!shell.isConnected) return;
        const nav = document.querySelector<HTMLElement>(".bottom-nav");
        const top = shell.getBoundingClientRect().top;
        const navRect = nav?.getBoundingClientRect();
        // visualViewport is important on Android browser custom tabs and
        // dynamic toolbars; the fixed app bottom nav is the hard lower limit.
        const viewportBottom = window.visualViewport
          ? window.visualViewport.offsetTop + window.visualViewport.height
          : window.innerHeight;
        const navTop = navRect && navRect.height > 0 && navRect.top >= 0
          ? Math.min(navRect.top, viewportBottom)
          : viewportBottom;
        const available = Math.max(100, Math.floor(navTop - top - 4));
        const next = `${available}px`;
        if (shell.style.getPropertyValue("--mss-training-fit-height") !== next) {
          shell.style.setProperty("--mss-training-fit-height", next);
        }
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    const nav = document.querySelector<HTMLElement>(".bottom-nav");
    const header = shell.firstElementChild;
    const tabs = shell.querySelector(".mssTrainingHubPrimaryNav");
    if (nav) observer.observe(nav);
    if (header) observer.observe(header);
    if (tabs) observer.observe(tabs);
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true });
    window.visualViewport?.addEventListener("resize", measure, { passive: true });
    window.visualViewport?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("orientationchange", measure);
    window.addEventListener("pageshow", measure);
    const onVisible = () => { if (!document.hidden) measure(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
      window.removeEventListener("orientationchange", measure);
      window.removeEventListener("pageshow", measure);
      document.removeEventListener("visibilitychange", onVisible);
      // Do not wipe the measured height between tab changes: the new layout
      // effect replaces it before paint. It is only an inline style on shell.
    };
  }, [tab]);

  const [programPanel, setProgramPanel] = React.useState<ProgramPanel>("today");
  const [progressPanel, setProgressPanel] = React.useState<ProgressPanel>("overview");
  const [exercisePanel, setExercisePanel] = React.useState<ExercisePanel>(initialChallengeCatalog ? "challenge" : "catalog");
  const [techniqueTrack, setTechniqueTrack] = React.useState<TrainingTechniqueTrack>("setup");
  const [diagnosisPanel, setDiagnosisPanel] = React.useState<DiagnosisPanel>("overview");
  const [diagnosisFamily, setDiagnosisFamily] = React.useState<TrainingExerciseFamily>(recommendedFamily);
  const [skillProgressPanel, setSkillProgressPanel] = React.useState<SkillProgressPanel>("mastery");
  const [coachPanel, setCoachPanel] = React.useState<CoachPanel>("brief");
  const [badgePage,setBadgePage] = React.useState(0);
  const [badgeFilter,setBadgeFilter] = React.useState<"all"|"earned"|"pending">("all");
  const [historyPanel, setHistoryPanel] = React.useState<HistoryPanel>("plans");
  const [todayPanel, setTodayPanel] = React.useState<TodayPanel>("plan");
  const [viewMode, setViewMode] = React.useState<TrainingViewMode>("essential");
  const [sessionPage,setSessionPage] = React.useState(0);
  // One or two session summaries per screen, based on the real space above
  // the bottom navigation. Expanded statistics remain in a bounded inner view.
  const [sessionPageSize,setSessionPageSize] = React.useState(2);
  const [sessionsView,setSessionsView] = React.useState<"completed"|"paused">("completed");
  const [pausedPage,setPausedPage] = React.useState(0);
  const [catalogPage,setCatalogPage] = React.useState(0);
  // Visible items depend on the space above BottomNav: never hide page 1's
  // pagination or let the exercise cards slide behind the footer.
  const [catalogPageSize,setCatalogPageSize] = React.useState(3);

  const [favoritePage,setFavoritePage] = React.useState(0);
  React.useEffect(()=>setFavoritePage(0),[accountParticipantId]);
  const [catalogFiltersOpen,setCatalogFiltersOpen] = React.useState(false);

  const isCompleteView = () => viewMode === "complete";
  const [showQuickGuide, setShowQuickGuide] = React.useState(() => {
    return false;
  });
  const [showCoachDetails, setShowCoachDetails] = React.useState(false);
  const [showPlanDetails, setShowPlanDetails] = React.useState(false);
  const [showMissionDetails, setShowMissionDetails] = React.useState(false);
  const [showCycleDetails, setShowCycleDetails] = React.useState(false);
  const [detailSheet, setDetailSheet] = React.useState<null | "coach" | "display" | "resume" | "followup" | "plan" | "challenge" | "assessment" | "dartset" | "analytics" | "targets" | "progressOverview" | "personalRecords" | "skillDetail" | "weeklyMissions" | "weeklyLoad" | "cycleAnalysis" | "coachProgress" | "masteryProgress" | "cycleArchive">(null);
  const [difficultyFilter, setDifficultyFilter] = React.useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [catalogProgressFilter, setCatalogProgressFilter] = React.useState<CatalogProgressFilter>("all");
  const [catalogSearch, setCatalogSearch] = React.useState("");
  const [catalogSort, setCatalogSort] = React.useState<CatalogSort>("smart");
  const [dailyQueueRevision, setDailyQueueRevision] = React.useState(0);
  const [expandedTrainingSessionId, setExpandedTrainingSessionId] = React.useState<string | null>(null);
  const [exerciseDetailId, setExerciseDetailId] = React.useState<string | null>(() => initialDetailExerciseId && TRAINING_EXERCISE_CATALOG.some((e) => e.id === initialDetailExerciseId) ? initialDetailExerciseId : null);
  React.useLayoutEffect(() => {
    if (tab !== "exercises" || exercisePanel !== "catalog" || exerciseDetailId) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const hub = document.querySelector<HTMLElement>('.mssTrainingHub[data-active-tab="exercises"]');
        const root = hub?.querySelector<HTMLElement>(".mssTrainingExercisesView");
        const rows = root?.querySelector<HTMLElement>(".mssTrainingCatalogRowsP13");
        if (!root || !rows) return;
        const bounds = root.getBoundingClientRect();
        const top = rows.getBoundingClientRect().top;
        const footer = document.querySelector<HTMLElement>(".bottom-nav");
        const footerTop = footer && footer.getBoundingClientRect().height > 0
          ? footer.getBoundingClientRect().top
          : window.visualViewport?.height || window.innerHeight;
        // Reserve room for previous/next controls; density is capped so rows
        // remain comfortable to tap even on smaller phones.
        const usable = Math.max(0, Math.min(bounds.bottom, footerTop - 5) - top - 48);
        const count = Math.max(1, Math.min(5, Math.floor((usable + 6) / 67)));
        setCatalogPageSize(old => old === count ? old : count);
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    const shell = document.querySelector<HTMLElement>('.mssTrainingShell:has(.mssTrainingHub[data-active-tab="exercises"])');
    if (shell) observer.observe(shell);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [tab, exercisePanel, exerciseDetailId, catalogFiltersOpen]);
  React.useEffect(() => setCatalogPage(0), [catalogPageSize]);
  const [family, setFamily] = React.useState<TrainingExerciseFamily>(recommendedFamily);
  const firstInFamily = React.useMemo(() => TRAINING_EXERCISE_CATALOG.find((e) => e.family === family) || TRAINING_EXERCISE_CATALOG[0], [family]);
  const [exerciseId, setExerciseId] = React.useState(firstInFamily.id);
  const [programId, setProgramId] = React.useState(coachProgram.id);
  const [programSource, setProgramSource] = React.useState<"guided" | "custom" | "favorites">("guided");
  React.useEffect(()=>{setProgramSource("guided");setProgramId(coachProgram.id);},[accountParticipantId]);
  const {durationMin:customDuration,focusFamily:customFocus,intensity:customIntensity}=settings;
  const setCustomDuration=(durationMin:ProgramSettings["durationMin"])=>updateSettings({durationMin});
  const setCustomFocus=(focusFamily:ProgramSettings["focusFamily"])=>updateSettings({focusFamily});
  const setCustomIntensity=(intensity:ProgramSettings["intensity"])=>updateSettings({intensity});
  React.useEffect(() => {
    if (viewMode === "essential") {
      setProgramPanel("today");
      setTodayPanel("plan");
      if (!initialChallengeCatalog) setExercisePanel("catalog");
      setDiagnosisPanel("overview");
      setProgressPanel("overview");
    }
  }, [viewMode]);
  React.useEffect(() => { if (tab !== "exercises") setExerciseDetailId(null); }, [tab]);
  React.useEffect(()=>setCatalogPage(0),[family,catalogSearch,catalogSort,catalogProgressFilter,difficultyFilter]);
  const customProgram = React.useMemo(() => buildCustomProgram({ durationMin: customDuration, focusFamily: customFocus, intensity: customIntensity, history: sessions }), [customDuration, customFocus, customIntensity, sessions]);
  const quickStart = React.useMemo(() => buildTrainingQuickStart({
    hasDraft: Boolean(programDraft),
    assessmentAvailable: assessment.available,
    assessmentDue: assessment.due,
    hasFollowup: Boolean(nextRecommendation),
    dailyDurationMin: dailyPlan.durationMin,
    dailyFocusLabel: dailyPlan.familyLabel,
  }), [programDraft, assessment.available, assessment.due, nextRecommendation, dailyPlan.durationMin, dailyPlan.familyLabel]);

  React.useEffect(() => {
    if (!TRAINING_EXERCISE_CATALOG.some((e) => e.id === exerciseId && e.family === family)) setExerciseId(firstInFamily.id);
  }, [exerciseId, family, firstInFamily.id]);
  React.useEffect(() => {
    if (programId.startsWith("coach_")) setProgramId(coachProgram.id);
  }, [coachProgram.id]);
  React.useEffect(() => {
    if (!familyOrder.includes(diagnosisFamily)) setDiagnosisFamily(recommendedFamily);
  }, [diagnosisFamily, recommendedFamily]);

  const exercises = TRAINING_EXERCISE_CATALOG.filter((e) => e.family === family);
  const exerciseProgressionById = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildTrainingExerciseProgression>>();
    TRAINING_EXERCISE_CATALOG.forEach((exercise) => map.set(exercise.id, buildTrainingExerciseProgression(exercise, sessions)));
    return map;
  }, [sessions]);
  const unifiedCatalogItems = React.useMemo(() => (catalogSearch.trim()?TRAINING_EXERCISE_CATALOG:exercises)
    .filter((exercise) => difficultyFilter === 0 || exercise.difficulty === difficultyFilter)
    .map((exercise) => {
      const personal = exerciseProgressionById.get(exercise.id) || buildTrainingExerciseProgression(exercise, []);
      return { definition:exercise, family:exercise.family, key: `native:${exercise.id}`, title: exercise.title, subtitle: exercise.subtitle, difficulty: exercise.difficulty, playable: true, exerciseId: exercise.id, personal };
    }), [exercises, difficultyFilter, exerciseProgressionById, catalogSearch]);
  const visibleCatalogItems = React.useMemo(() => {
    const filtered = unifiedCatalogItems.filter((item) => {
      if (catalogProgressFilter === "new" && item.personal.level !== 0) return false;
      if (catalogProgressFilter === "in_progress" && !(item.personal.level > 0 && !item.personal.mastered)) return false;
      if (catalogProgressFilter === "mastered" && !item.personal.mastered) return false;
      if (!matchesTrainingExercise(item.definition,catalogSearch)) return false;
      return true;
    });
    const smartRank = (item: (typeof filtered)[number]) => {
      if (item.personal.mastered) return 500 + item.difficulty;
      if (item.personal.level > 0) return 50 - item.personal.level * 8 + item.difficulty;
      return 200 + item.difficulty;
    };
    return [...filtered].sort((a, b) => {
      if (catalogSort === "name") return a.title.localeCompare(b.title, "fr");
      if (catalogSort === "difficulty") return a.difficulty - b.difficulty || a.title.localeCompare(b.title, "fr");
      if (catalogSort === "level") return b.personal.level - a.personal.level || a.title.localeCompare(b.title, "fr");
      return smartRank(a) - smartRank(b) || a.title.localeCompare(b.title, "fr");
    });
  }, [unifiedCatalogItems, catalogProgressFilter, catalogSearch, catalogSort]);
  const focusNowItems = React.useMemo(() => {
    const ids=buildCustomProgram({durationMin:15,focusFamily:recommendedFamily,intensity:"standard",history:sessions}).exerciseIds.slice(0,3);
    return ids.flatMap(id=>{const exercise=TRAINING_EXERCISE_CATALOG.find(e=>e.id===id);return exercise?[{exercise,personal:exerciseProgressionById.get(id)||buildTrainingExerciseProgression(exercise,[])}]:[];});
  }, [exerciseProgressionById, recommendedFamily, sessions]);
  React.useEffect(() => {
    if (!focusNowItems.length) return;
    const before = loadTrainingDailyQueue(accountParticipantId || null);
    if (before.exerciseIds.length) return;
    ensureTrainingDailyQueue(accountParticipantId || null, focusNowItems.map((row) => row.exercise.id));
    setDailyQueueRevision((value) => value + 1);
  }, [accountParticipantId, focusNowItems]);
  const dailyQueue = React.useMemo(() => loadTrainingDailyQueue(accountParticipantId || null), [accountParticipantId, dailyQueueRevision, revision]);
  const todayKey = trainingLocalDateKey();
  const todayExerciseSummaries = React.useMemo(() => {
    const map = new Map<string, { attempts: number; latestScore: number; bestScore: number; latestPassed: boolean; latestAt: number }>();
    for (const row of sessions as any[]) {
      if (trainingSessionDateKey(row?.endedAt || row?.completedAt || row?.createdAt) !== todayKey) continue;
      const id = String(row?.metrics?.exerciseId || row?.config?.exerciseId || "").trim();
      if (!id) continue;
      const at = Number(row?.endedAt || row?.completedAt || row?.createdAt || 0) || 0;
      const score = Math.max(0, Math.min(100, Number(row?.metrics?.performanceScore ?? row?.metrics?.score ?? row?.score ?? 0) || 0));
      const passed = Boolean(row?.metrics?.objectivePassed ?? row?.success ?? false);
      const current = map.get(id);
      if (!current) {
        map.set(id, { attempts: 1, latestScore: score, bestScore: score, latestPassed: passed, latestAt: at });
        continue;
      }
      current.attempts += 1;
      current.bestScore = Math.max(current.bestScore, score);
      if (at >= current.latestAt) {
        current.latestAt = at;
        current.latestScore = score;
        current.latestPassed = passed;
      }
    }
    return map;
  }, [sessions, todayKey]);
  const completedExerciseIdsToday = React.useMemo(() => new Set(todayExerciseSummaries.keys()), [todayExerciseSummaries]);
  const dailyQueueItems = React.useMemo(() => dailyQueue.exerciseIds.map((id) => {
    const exercise = TRAINING_EXERCISE_CATALOG.find((row) => row.id === id);
    if (!exercise) return null;
    const personal = exerciseProgressionById.get(id) || buildTrainingExerciseProgression(exercise, []);
    const today = todayExerciseSummaries.get(id) || null;
    return { exercise, personal, done: Boolean(today), today };
  }).filter(Boolean) as Array<{ exercise: (typeof TRAINING_EXERCISE_CATALOG)[number]; personal: ReturnType<typeof buildTrainingExerciseProgression>; done: boolean; today: { attempts: number; latestScore: number; bestScore: number; latestPassed: boolean; latestAt: number } | null }>, [dailyQueue.exerciseIds, exerciseProgressionById, todayExerciseSummaries]);
  const dailyQueueSummary = React.useMemo(() => {
    const doneRows = dailyQueueItems.filter((row) => row.done && row.today);
    const total = dailyQueueItems.length;
    const done = doneRows.length;
    const averageScore = done ? Math.round(doneRows.reduce((sum, row) => sum + Number(row.today?.latestScore || 0), 0) / done) : 0;
    const bestScore = done ? Math.max(...doneRows.map((row) => Number(row.today?.bestScore || 0))) : 0;
    return { total, done, remaining: Math.max(0, total - done), progressPct: total ? Math.round((done / total) * 100) : 0, averageScore, bestScore };
  }, [dailyQueueItems]);
  const dailyReview = React.useMemo(() => buildTrainingDailyReview(sessions as any[]), [sessions]);
  const skillTrend = React.useMemo(() => buildTrainingSkillTrend(sessions as any[]), [sessions]);
  const priorityActionPlan = React.useMemo(() => {
    const priorityRow = skillTrend.rows.find((row) => row.family === skillTrend.priorityFamily);
    const ids=buildCustomProgram({durationMin:15,focusFamily:skillTrend.priorityFamily,intensity:"standard",history:sessions}).exerciseIds.slice(0,3);
    const candidates=ids.flatMap(id=>{const exercise=TRAINING_EXERCISE_CATALOG.find(e=>e.id===id);return exercise?[{exercise,personal:exerciseProgressionById.get(id)||buildTrainingExerciseProgression(exercise,[])}]:[];});
    const status = priorityRow?.status || "new";
    const headline = status === "decline"
      ? "Relancer cette compétence sans surcharger la séance"
      : status === "progress"
        ? "Transformer la progression récente en nouveau palier"
        : status === "stable"
          ? "Sortir du plateau avec trois objectifs courts"
          : "Construire une première référence solide";
    return { family: skillTrend.priorityFamily, status, headline, items: candidates };
  }, [exerciseProgressionById, skillTrend, sessions]);
  const usePriorityPlanAsDailyQueue = React.useCallback(() => {
    if (!priorityActionPlan.items.length) return;
    saveTrainingDailyQueue(accountParticipantId || null, priorityActionPlan.items.map((row) => row.exercise.id));
    setDailyQueueRevision((value) => value + 1);
  }, [accountParticipantId, priorityActionPlan]);
  const replaceDailyQueueItem = React.useCallback((exerciseId: string) => {
    const current = loadTrainingDailyQueue(accountParticipantId || null);
    const used = new Set(current.exerciseIds);
    const candidates = TRAINING_EXERCISE_CATALOG.filter(exercise => compatiblePlanReplacement(exercise,current.exerciseIds,current.exerciseIds.indexOf(exerciseId))&&exercise.difficulty<=trainingFamilyDifficulty(exercise.family,"standard",sessions)&&!current.exerciseIds.some(id=>id!==exerciseId&&TRAINING_EXERCISE_CATALOG.find(e=>e.id===id)?.family===exercise.family)).map((exercise) => ({ exercise, personal: exerciseProgressionById.get(exercise.id) || buildTrainingExerciseProgression(exercise, []) }))
      .filter((row) => !row.personal.mastered && !used.has(row.exercise.id))
      .sort((a, b) => {
        const ar = (a.exercise.family === recommendedFamily ? -20 : 0) + (a.personal.level > 0 ? 0 : 40) + a.exercise.difficulty;
        const br = (b.exercise.family === recommendedFamily ? -20 : 0) + (b.personal.level > 0 ? 0 : 40) + b.exercise.difficulty;
        return ar - br || a.exercise.title.localeCompare(b.exercise.title, "fr");
      });
    const replacement = candidates[0]?.exercise.id;
    if (!replacement) return;
    saveTrainingDailyQueue(accountParticipantId || null, current.exerciseIds.map((id) => id === exerciseId ? replacement : id));
    setDailyQueueRevision((value) => value + 1);
  }, [accountParticipantId, exerciseProgressionById, recommendedFamily, sessions]);
  const rebuildDailyQueue = React.useCallback(() => {
    saveTrainingDailyQueue(accountParticipantId || null, focusNowItems.map((row) => row.exercise.id));
    setDailyQueueRevision((value) => value + 1);
  }, [accountParticipantId, focusNowItems]);
  const techniqueItems = React.useMemo(() => TRAINING_TECHNIQUE_ITEMS, []);
  const techniqueTracks = React.useMemo(() => buildTrainingTechniqueTracks(), []);
  const selectedTechniqueTrack = techniqueTracks.find((row) => row.track === techniqueTrack) || techniqueTracks[0];
  const skillPath = React.useMemo(() => buildTrainingSkillPath(family, progression, sessions), [family, progression, sessions]);
  const skillCertification = React.useMemo(() => buildTrainingSkillCertification(skillPath, longTermSessions), [skillPath, longTermSessions]);
  const selected = TRAINING_EXERCISE_CATALOG.find((e) => e.id === exerciseId) || firstInFamily;
  const detailExercise = exerciseDetailId ? TRAINING_EXERCISE_CATALOG.find((e) => e.id === exerciseDetailId) || null : null;
  React.useEffect(() => {
    if (initialDetailExerciseId && TRAINING_EXERCISE_CATALOG.some((e) => e.id === initialDetailExerciseId)) {
      const target = TRAINING_EXERCISE_CATALOG.find((e) => e.id === initialDetailExerciseId)!;
      setFamily(target.family);
      setExerciseId(target.id);
      setExerciseDetailId(target.id);
    }
  }, [initialDetailExerciseId]);
  const detailExerciseDraft = React.useMemo(() => {
    if (!detailExercise) return null;
    return loadTrainingExerciseDraft(detailExercise.id, accountParticipantId || null);
  }, [detailExercise, accountParticipantId, revision]);
  const detailExerciseResumeAvailable = hasMeaningfulTrainingExerciseDraft(detailExerciseDraft);
  const detailExerciseResumeLabel = React.useMemo(() => {
    if (!detailExerciseDraft) return "";
    const state: any = detailExerciseDraft.state || {};
    const bits: string[] = [];
    if (Number(state.darts || 0) > 0) bits.push(`${Number(state.darts)} fléchettes`);
    if (Number(state.points || 0) !== 0) bits.push(`${Number(state.points)} pts`);
    if (Number(state.round || 0) > 0) bits.push(`tour ${Number(state.round) + 1}`);
    if (Number(state.progress || state.index || 0) > 0) bits.push(`progression ${Number(state.progress || state.index)}`);
    const seconds = getEffectiveDraftSeconds(detailExerciseDraft);
    if (seconds != null) bits.push(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} restantes`);
    return bits.length ? `Progression locale : ${bits.join(" • ")}` : "Une progression locale est disponible pour cet exercice.";
  }, [detailExerciseDraft]);

  const detailSessionSummary = React.useMemo(() => detailExercise ? summarizeExercise(longTermSessions,accountParticipantId,detailExercise.id) : null, [detailExercise,longTermSessions,accountParticipantId]);
  const detailExerciseProgression = React.useMemo(() => detailExercise ? buildTrainingExerciseProgression(detailExercise, sessions) : null, [detailExercise, sessions]);
  const openExerciseDetail = (id: string) => { const exercise = TRAINING_EXERCISE_CATALOG.find((e) => e.id === id); if (!exercise) return; setFamily(exercise.family); setExerciseId(exercise.id); setExerciseDetailId(exercise.id); };
  const selectedProgram = programs.find((p) => p.id === programId) || (programId.startsWith("custom_") ? customProgram : coachProgram);
  // Immutable program step snapshots, with legacy per-step Training stats fallback.
  // Free practice stays grouped by day and NEVER enters competitive History.
  const trainingSessionCards = React.useMemo(
    () => buildTrainingSessionCards(programSessions, longTermSessions),
    [programSessions, longTermSessions],
  );
  const pausedExerciseDrafts = React.useMemo(() => !accountParticipantId ? [] : TRAINING_EXERCISE_CATALOG
    .map((exercise) => ({ exercise, draft: loadTrainingExerciseDraft(exercise.id, accountParticipantId || null) }))
    .filter((item) => hasMeaningfulTrainingExerciseDraft(item.draft)).sort((a,b)=>(b.draft?.savedAt||0)-(a.draft?.savedAt||0)), [accountParticipantId, revision]);
  const pausedCount = pausedExerciseDrafts.length + (programDraft ? 1 : 0);
  const pausedPageCount = Math.max(1,Math.ceil(pausedExerciseDrafts.length/sessionPageSize));
  const currentPausedPage = Math.min(pausedPage,pausedPageCount-1);
  React.useEffect(() => {
    if (tab !== "sessions") return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const panel = document.querySelector<HTMLElement>(".mssTrainingHub[data-active-tab='sessions'] .mssTrainingSessionsP13");
        const tabs = panel?.querySelector<HTMLElement>(".mssTrainingP25SessionTabs");
        if (!panel || !tabs) return;
        const nav = document.querySelector<HTMLElement>(".bottom-nav");
        const floor = nav && nav.getBoundingClientRect().height > 0
          ? nav.getBoundingClientRect().top : (window.visualViewport?.height || window.innerHeight);
        const available = Math.max(0, Math.min(panel.getBoundingClientRect().bottom, floor - 5) - tabs.getBoundingClientRect().bottom - 52);
        // Keep at least one generously sized, tappable summary. Large
        // sessions never force additional cards under BottomNav.
        const count = available >= 270 ? 2 : 1;
        setSessionPageSize(old => old === count ? old : count);
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    const shell = document.querySelector<HTMLElement>(".mssTrainingShell:has(.mssTrainingHub[data-active-tab='sessions'])");
    if (shell) observer.observe(shell);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [tab]);
  React.useEffect(() => {
    setSessionPage(0);
    setPausedPage(0);
  }, [sessionPageSize, sessionsView]);

  const startExercise = () => onStart({
    exerciseId: selected.id,
    family: selected.family,
    sessionKind: "exercise",
    ...accountParticipantConfig,
  });

  const startCertification = () => {if(skillCertification.status!=="ready"||!accountParticipantId||!resolved.length)return;onStart({
    exerciseId: skillCertification.testExercise.id,
    family: skillCertification.family,
    sessionKind: "certification",
    certificationFamily: skillCertification.family,
    certificationTargetLevel: skillCertification.targetLevel,
    certificationRequiredScore: skillCertification.requiredScore,
    ...accountParticipantConfig,
  });};

  const startDailyChallenge = () => onStart({
    exerciseId: dailyChallenge.exerciseId,
    family: dailyChallenge.family,
    sessionKind: "daily_challenge",
    dailyChallengeDateKey: dailyChallenge.dateKey,
    dailyChallengeRequiredScore: dailyChallenge.requiredScore,
    ...accountParticipantConfig,
  });

  const startProgram = (program: TrainingProgramDefinition, extras: Record<string, unknown> = {}) => {
    if (!resolved.length || !program.exerciseIds.length) return;
    if (programDraft || (accountParticipantId && loadTrainingProgramDraft(accountParticipantId))) { setRevision(x=>x+1); setDetailSheet("resume"); return; }
    onStart({
    programId: program.id,
    programTitle: program.title,
    programDurationMin: program.durationMin,
    programExerciseIds: program.exerciseIds,
    exerciseId: program.exerciseIds[0],
    family: program.focusFamily && program.focusFamily !== "balanced" ? program.focusFamily : recommendedFamily,
    programFocusFamily: program.focusFamily || "balanced",
    sessionKind: "program",
    ...extras,
    ...accountParticipantConfig,
  }); };

  const favoriteExerciseIds = new Set(preferences.favoriteExerciseIds);
  const favoriteProgramIds = new Set(preferences.favoritePrograms.map((program) => program.id));
  const favoriteExercises = [...new Set(preferences.favoriteExerciseIds)]
    .map((id) => TRAINING_EXERCISE_CATALOG.find((exercise) => exercise.id === id))
    .filter(Boolean);

  const toggleExerciseFavorite = (id: string) => {
    setPreferences(toggleFavoriteExercise(preferences, id,accountParticipantId));
  };

  const toggleProgramFavorite = (program: TrainingProgramDefinition) => {
    const snapshot = program.id === customProgram.id
      ? { ...program, id: `saved_${Date.now()}`, title: `${program.title} ★` }
      : program;
    const next = toggleFavoriteProgram(preferences, snapshot,accountParticipantId);
    setPreferences(next);
    if (snapshot.id !== program.id) setProgramId(snapshot.id);
  };

  const updateGoal = (familyId: TrainingExerciseFamily, value: number) => {
    setPreferences(setTrainingFamilyGoal(preferences, familyId, value,accountParticipantId));
  };

  const updateGoalDeadline = (familyId: TrainingExerciseFamily, value: string) => {
    setPreferences(setTrainingFamilyGoalDeadline(preferences, familyId, value || null,accountParticipantId));
  };

  const updateWeeklyTarget = (value: number) => {
    setPreferences(setTrainingWeeklySessionTarget(preferences, value,accountParticipantId));
  };

  const dismissQuickGuide = () => {
    setShowQuickGuide(false);
    try { window.localStorage.setItem("dc_training_quick_guide_seen", "1"); } catch {}
  };

  function prepareRecommendedSession(duration: 15 | 30 | 45, focus: TrainingExerciseFamily | "balanced") {
    setDetailSheet(null);
    setProgramSource("custom");
    setProgramPanel("library");
    setTab("program");
    setViewMode("complete");
    updateSettings({durationMin:duration,focusFamily:focus,intensity:loadSummary.status === "high" || loadSummary.status === "recovery" ? "accessible" : "standard"});
    setProgramId(`custom_${duration}_${focus}_${loadSummary.status === "high" || loadSummary.status === "recovery" ? "accessible" : "standard"}`);
  }

  function resumeProgramDraft() {
    if (!programDraft) return;
    onStart({
      programId: programDraft.programId,
      programTitle: programDraft.programTitle,
      programDurationMin: programDraft.durationMin,
      programExerciseIds: programDraft.exerciseIds,
      exerciseId: programDraft.exerciseIds[programDraft.nextStepIndex] || programDraft.exerciseIds[0],
      family: programDraft.focusFamily !== "balanced" ? programDraft.focusFamily : recommendedFamily,
      programFocusFamily: programDraft.focusFamily,
      sessionKind: "program",
      resumeStepIndex: programDraft.nextStepIndex,
      resumeProgramResults: programDraft.completedSteps,
      resumeProgramActiveStep: programDraft.activeStep,
      resumeProgramRunId: programDraft.runId,
      dailyPlanDateKey: programDraft.dailyPlanDateKey,
      plannedProgramExerciseIds: programDraft.plannedExerciseIds,
      adaptiveDailyPlan: programDraft.adaptiveDailyPlan,
      dartSetsByParticipant: {[accountParticipantId]: programDraft.dartSet ?? null},
      ...accountParticipantConfig,
    });
  }

  function runQuickStart() {
    if (!resolved.length) return;
    dismissQuickGuide();
    if (quickStart.kind === "resume" && programDraft) { resumeProgramDraft(); return; }
    if (quickStart.kind === "assessment") { startProgram(TRAINING_ASSESSMENT_PROGRAM, { adaptiveDailyPlan: false }); return; }
    if (quickStart.kind === "followup" && nextRecommendation) { prepareRecommendedSession(nextRecommendation.durationMin, nextRecommendation.family); return; }
    startProgram(dailyPlan.program, { adaptiveDailyPlan: true });
  }

  const tabs: Array<{ id: HubTab; label: string; icon: string }> = [
    { id: "program", label: "AUJOURD’HUI", icon: "sun" },
    { id: "academy", label: "ACADÉMIE", icon: "coach" },
    { id: "exercises", label: "EXERCICES", icon: "exercises" },
    { id: "sessions", label: "SÉANCES", icon: "history" },
    { id: "diagnosis", label: "NIVEAU", icon: "diagnosis" },
    { id: "progress", label: "PROGRÈS", icon: "progress" },
  ];
  const programPanels: Array<{ id: ProgramPanel; label: string; icon: string }> = [
    { id: "today", label: "AUJOURD’HUI", icon: "today" },
    { id: "week", label: "SEMAINE", icon: "week" },
    { id: "cycle", label: "MON CAP", icon: "cycle" },
    { id: "library", label: "CHOISIR", icon: "library" },
  ];
  const progressPanels: Array<{ id: ProgressPanel; label: string; icon: string }> = [
    { id: "overview", label: "SYNTHÈSE", icon: "progress" },
    { id: "skills", label: "COMPÉTENCES", icon: "skills" },
    { id: "coach", label: "COACH", icon: "coach" },
    { id: "cycles", label: "CYCLES", icon: "cycle" },
    { id: "history", label: "HISTORIQUE", icon: "history" },
  ];
  const diagnosisPanels: Array<{ id: DiagnosisPanel; label: string; icon: string }> = [
    { id: "overview", label: "EN BREF", icon: "diagnosis" },
    { id: "skill", label: "COMPÉTENCE", icon: "skills" },
    { id: "goal", label: "MON OBJECTIF", icon: "progress" },
  ];
  const skillProgressPanels: Array<{ id: SkillProgressPanel; label: string; icon: string }> = [
    { id: "mastery", label: "MAÎTRISES", icon: "mastery" },
    { id: "badges", label: "BADGES", icon: "badges" },
    { id: "records", label: "RECORDS", icon: "records" },
  ];
  const coachPanels: Array<{ id: CoachPanel; label: string; icon: string }> = [
    { id: "brief", label: "SYNTHÈSE", icon: "coach" },
    { id: "live", label: "LIVE", icon: "live" },
    { id: "effectiveness", label: "EFFICACITÉ", icon: "effectiveness" },
    { id: "weeks", label: "SEMAINES", icon: "week" },
  ];
  const historyPanels: Array<{ id: HistoryPanel; label: string; icon: string }> = [
    { id: "plans", label: "PLANS", icon: "plans" },
    { id: "exercises", label: "EXERCICES", icon: "exercises" },
  ];
  const todayPanels: Array<{ id: TodayPanel; label: string; icon: string; status: string }> = [
    { id: "plan", label: "PLAN DU JOUR", icon: "today", status: `${dailyPlan.durationMin} MIN` },
    { id: "challenge", label: "DÉFI", icon: "badges", status: dailyChallenge.completed ? "VALIDÉ" : `${dailyChallenge.requiredScore}/100` },
    { id: "assessment", label: "BILAN", icon: "diagnosis", status: assessment.due ? "À FAIRE" : assessment.available ? `${Math.round(assessment.overallScore)}/100` : "NOUVEAU" },
  ];

  const coachMetrics = (items: Array<[string,string|number]>) => <div className="mssTrainingP27Metrics">{items.map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>;
  const coachBrief = () => <div className="mssTrainingP27Stack">
    <div className="mssTrainingP27Hero"><HubGlyph name="coach" size={34}/><small>{coachDashboard.statusLabel}</small><strong>{coachDashboard.headline}</strong><p>{coachDashboard.body}</p></div>
    <button className="mssTrainingSkillLinkP18" type="button" onClick={()=>{setDetailSheet(null);prepareRecommendedSession(loadSummary.recommendedDurationMin,recommendedFamily);}}><HubGlyph name={recommendedFamily} size={28}/><span><small>PROCHAINE PRIORITÉ</small><b>{TRAINING_FAMILY_META[recommendedFamily].label}</b></span><span>›</span></button>
    <details className="mssTrainingDetailAccordionP13"><summary>INDICATEURS DU COACH</summary>{coachMetrics(coachDashboard.signals.map(signal=>[signal.label,signal.value] as [string,string]))}<p>{coachDashboard.nextRule}</p></details>
  </div>;
  const coachWeeks = () => <div className="mssTrainingP27Stack"><div className="mssTrainingP27Hero"><small>MISSIONS DE LA SEMAINE</small><strong>{coachHistory.current.completedMissions}/{coachHistory.current.totalMissions}</strong><p>{coachHistory.recommendation}</p></div>
    {coachMetrics([["SÉANCES",coachHistory.current.sessions],["ÉVOLUTION",coachHistory.comparablePairs>=2?`${coachHistory.performanceDelta>=0?"+":""}${Math.round(coachHistory.performanceDelta)} pts`:"À mesurer"]])}
    <details className="mssTrainingDetailAccordionP13"><summary>OBJECTIFS DE LA SEMAINE</summary>{coachHistory.current.missions.map(m=><div className="mssTrainingP27Line" key={m.id}><b>{m.label}</b><strong>{Math.round(m.progress)}/{m.target}{m.suffix}</strong></div>)}</details>
    <details className="mssTrainingDetailAccordionP13"><summary>HISTORIQUE · {coachHistory.weeks.length} SEMAINES</summary>{coachHistory.weeks.map(week=><div className="mssTrainingP27Line" key={week.weekStart}><span><b>{week.label}</b><small>{week.sessions} séances</small></span><strong>{week.completedMissions}/{week.totalMissions}</strong></div>)}</details></div>;
  const coachLive = () => <div className="mssTrainingP27Stack"><div className="mssTrainingP27Hero"><small>COACH EN DIRECT</small><strong>{liveCoachHistory.headline}</strong><p>{liveCoachHistory.body}</p></div>{coachMetrics([["SÉANCES",liveCoachHistory.sampleSize],["ADAPTÉES",liveCoachHistory.adaptedSessions]])}<details className="mssTrainingDetailAccordionP13"><summary>DÉTAILS DES PLANS</summary>{coachMetrics([["STABLES",liveCoachHistory.stableSessions],["ADHÉRENCE",liveCoachHistory.sampleSize?`${Math.round(liveCoachHistory.adherenceAverage)}%`:"—"]])}</details></div>;
  const coachEffect = () => <div className="mssTrainingP27Stack"><div className="mssTrainingP27Hero"><small>{coachingEffectiveness.adaptationEffectLabel}</small><strong>{coachingEffectiveness.comparablePairs>=2?`${coachingEffectiveness.postAdaptationLift>=0?"+":""}${Math.round(coachingEffectiveness.postAdaptationLift)} pts`:"À mesurer"}</strong><p>{coachingEffectiveness.body}</p></div>{coachMetrics([["PAIRES COMPARABLES",coachingEffectiveness.comparablePairs],["PLANS ANALYSÉS",coachingEffectiveness.sampleSize]])}{coachingEffectiveness.stagnatingFamily&&<div className="mssTrainingP27Line"><span><b>{coachingEffectiveness.stagnatingFamilyLabel}</b><small>Plateau observé · {coachingEffectiveness.stagnationSamples} prescriptions comparables</small></span><strong>{coachingEffectiveness.stagnationDelta.toFixed(1)} pts</strong></div>}<details className="mssTrainingDetailAccordionP13"><summary>COMMENT COMPARONS-NOUS ?</summary><p>Les écarts ne sont calculés que sur des plans de composition identique. Un plateau exige quatre mesures sur le même exercice prescrit et le même objectif. Ce sont des observations, pas une preuve d'effet causal.</p></details></div>;
  const masteryView = () => <div className="mssTrainingP27Stack"><div className="mssTrainingP27MasteryGrid">{career.mastery.map(item=>{const cert=allSkillCertifications.find(c=>c.family===item.family);return <button key={item.family} type="button" className="mssTrainingP27Mastery" onClick={()=>{setDiagnosisFamily(item.family);setDetailSheet("skillDetail");}}><HubGlyph name={item.family} size={30}/><b>{item.label}</b><strong>{item.sessions?`${Math.round(item.score)}/100`:"À mesurer"}</strong><small>{cert && cert.validatedLevels.length?`Test validé : ${cert.certifiedLevel}/5`:"Non certifié"}</small></button>})}</div><p className="mssTrainingP27Note">Le niveau mesuré et les certifications sont indépendants. Ouvre une compétence pour consulter le parcours ou préparer son test.</p></div>;
  const badgesView = () => {const filtered=career.badges.filter(b=>badgeFilter==="all"||(badgeFilter==="earned"?b.unlocked:!b.unlocked));const pages=Math.max(1,Math.ceil(filtered.length/5));const page=Math.min(badgePage,pages-1);return <div className="mssTrainingP27Stack"><div className="mssTrainingP27Hero"><HubGlyph name="badges" size={32}/><small>BADGES OBTENUS</small><strong>{career.unlockedBadges}/{career.totalBadges}</strong></div><div className="mssTrainingP27Filters">{([['all','TOUS'],['earned','OBTENUS'],['pending','À OBTENIR']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={badgeFilter===id} onClick={()=>{setBadgeFilter(id);setBadgePage(0);}}>{label}</button>)}</div>{filtered.slice(page*5,page*5+5).map(b=><details key={b.id} className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="badges" size={24}/><b>{b.title}</b><span>{b.unlocked?"✓":`${Math.min(b.progress,b.target)}/${b.target}`}</span></summary><p>{b.description}</p></details>)}{!filtered.length&&<p>Aucun badge dans cette catégorie.</p>}{pages>1&&<div className="mssTrainingP27Filters"><button type="button" disabled={page===0} onClick={()=>setBadgePage(page-1)} aria-label="Page précédente">‹</button><span>{page+1} / {pages}</span><button type="button" disabled={page===pages-1} onClick={()=>setBadgePage(page+1)} aria-label="Page suivante">›</button></div>}</div>};

  return (
    <TrainingShell
      fullWidth
      bodyPadding={0}
      header={<TrainingHeader title="Centre d'entraînement" tickerId="training_center" onBack={onExit} rules={<><p>Le centre regroupe programmes guidés, exercices unitaires, diagnostic et progression.</p><p>Awena utilise tes résultats Training enregistrés pour déterminer le prochain axe à travailler.</p></>} />}
      body={
        <div className="mssTrainingHub" data-mobile-details="closed" data-active-tab={tab} data-view-mode={viewMode} style={{ width: "100%", boxSizing: "border-box", margin: 0, padding: "0 clamp(8px,1.3vw,18px) 28px", minHeight: TRAINING_CENTER_MIN_HEIGHT, display: "flex", flexDirection: "column" }}>
          {performancePlan && <section style={{margin:"8px 0",padding:12,borderRadius:14,border:"1px solid rgba(255,159,139,.35)",background:"rgba(255,159,139,.07)",fontSize:12}}>
            <strong style={{color:"#ff9f8b"}}>AWENA · X01 PERFORMANCE COACH</strong><p>{performancePlan.reason}</p><p>{performancePlan.goal}</p>
            <ol style={{paddingLeft:20}}>{performancePlan.program.exerciseIds.map(id=><li key={id}>{TRAINING_EXERCISE_CATALOG.find(e=>e.id===id)?.title}</li>)}</ol>
            <button className="mssTrainingPrimaryAction" type="button" disabled={!accountParticipantId || !resolved.length || Boolean(programDraft)} onClick={()=>{if(accountParticipantId && !loadTrainingProgramDraft(accountParticipantId))startProgram(performancePlan.program);}}>LANCER LE PROGRAMME X01 PRO</button>
            {programDraft&&<p>Un programme est déjà interrompu. Reprends-le ou abandonne-le explicitement avant de démarrer ce programme.</p>}
          </section>}
          {x01PerformancePlan&&!performancePlan&&<p role="status">Programme X01 PRO non disponible pour ce profil.</p>}
          {showQuickGuide && <div role="dialog" aria-modal="true" aria-label="Guide express du centre d'entraînement" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", padding: 16, background: "rgba(3,5,10,.82)", backdropFilter: "blur(12px)" }}>
            <div style={{ width: "min(620px,100%)", maxHeight: "86vh", overflow: "auto", padding: 18, borderRadius: 20, border: "1px solid rgba(255,142,112,.24)", background: "linear-gradient(160deg,rgba(14,18,28,.98),rgba(8,10,16,.98))", boxShadow: "0 24px 80px rgba(0,0,0,.45)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}>
                <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: 1.1, color: "#ff9f8b" }}>GUIDE EXPRESS</div><div style={{ marginTop: 4, fontSize: 19, fontWeight: 950 }}>Tu n'as besoin de retenir que 3 choses</div><div style={{ marginTop: 5, fontSize: 9.5, opacity: .58, lineHeight: 1.45 }}>Tout le reste est calculé automatiquement par Awena et reste disponible en mode COMPLET si tu veux creuser.</div></div>
                <button type="button" onClick={dismissQuickGuide} style={{ width: 32, height: 32, borderRadius: 10, border: "1px solid rgba(255,255,255,.09)", background: "rgba(255,255,255,.03)", color: "inherit", fontSize: 16, cursor: "pointer" }}>×</button>
              </div>
              <div className="mssTrainingQuickGuideSteps" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 15 }}>
                {[
                  ["1", "AUJOURD'HUI", "Awena te dit quoi faire maintenant. Tu peux simplement lancer le plan proposé."],
                  ["2", "S'ENTRAÎNER", "Tu veux choisir toi-même ? Parcours les compétences et lance un exercice ciblé."],
                  ["3", "MON NIVEAU", "Regarde où tu en es. Les progrès détaillés sont rangés dans MES PROGRÈS."],
                ].map(([n, title, body]) => <div key={n} style={{ padding: 12, borderRadius: 14, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.025)" }}><div style={{ width: 27, height: 27, display: "grid", placeItems: "center", borderRadius: 9, background: "rgba(255,142,112,.10)", border: "1px solid rgba(255,142,112,.18)", fontWeight: 950 }}>{n}</div><div style={{ marginTop: 8, fontSize: 9.5, fontWeight: 950 }}>{title}</div><div style={{ marginTop: 4, fontSize: 8, lineHeight: 1.45, opacity: .54 }}>{body}</div></div>)}
              </div>
              <div style={{ marginTop: 14, padding: 13, borderRadius: 15, border: "1px solid rgba(80,255,174,.20)", background: "rgba(80,255,174,.045)" }}>
                <div style={{ fontSize: 7.5, fontWeight: 950, letterSpacing: .8, color: "#8cffcb" }}>{quickStart.eyebrow}</div>
                <div style={{ marginTop: 3, fontSize: 17, fontWeight: 950 }}>{quickStart.title}</div>
                <div style={{ marginTop: 4, fontSize: 8.8, opacity: .58, lineHeight: 1.4 }}>{quickStart.body}</div>
                <button type="button" disabled={!resolved.length} onClick={runQuickStart} style={{ width: "100%", marginTop: 10, padding: "11px 12px", borderRadius: 12, border: "1px solid rgba(80,255,174,.35)", background: "rgba(80,255,174,.10)", color: "inherit", fontSize: 9, fontWeight: 950, cursor: resolved.length ? "pointer" : "not-allowed", opacity: resolved.length ? 1 : .45 }}>{resolved.length ? quickStart.cta : "COMPTE UTILISATEUR REQUIS"}</button>
              </div>
            </div>
          </div>}
          {detailSheet === "coach" && <FloatingDetailSheet title={prescription.title} eyebrow="CONSEIL AWENA" icon="coach" onClose={() => setDetailSheet(null)}>
            <div style={{ fontSize: 9, lineHeight: 1.55, opacity: .7 }}>{prescription.body}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 7, marginTop: 12 }}>
              <MetricChip icon="progress" label="ACTUEL" value={`${Math.round(prescription.current)}/100`} tone="cyan" />
              <MetricChip icon="diagnosis" label="OBJECTIF" value={`${prescription.goal}/100`} tone="purple" />
              <MetricChip icon="skills" label="ÉCART" value={prescription.gap <= 0 ? "Atteint" : `${Math.ceil(prescription.gap)} pts`} tone={prescription.gap <= 0 ? "green" : "gold"} />
            </div>
            {nextRecommendation && <button className="mssTrainingPrimaryAction" type="button" onClick={()=>setDetailSheet("followup")}>SUITE CONSEILLÉE <span>›</span></button>}
          </FloatingDetailSheet>}
          {detailSheet === "skillDetail" && (()=>{
            const row=diagnosis.find(r=>r.family===diagnosisFamily);
            if(!row)return null;
            const level=trainingFamilyDifficulty(row.family,"standard",sessions);
            const suggested=buildTrainingSkillPath(row.family, progression, sessions).recommendedExercise;
            const cert=allSkillCertifications.find(c=>c.family===row.family);
            return <FloatingDetailSheet title={row.label.toUpperCase()} icon={row.family} onClose={()=>setDetailSheet(null)}>
              <div className="mssTrainingHomeHero mssTrainingSkillHeroP18"><small>INDICE RÉCENT</small><strong className="mssTrainingBigValue">{row.sessions?`${Math.round(row.recentScore)}/100`:"À mesurer"}</strong><small>{row.sessions?`${row.sessions} séances · ${row.evidence==='established'?'Indice confirmé':'Indice provisoire'}`:"Aucune mesure disponible"}</small></div>
              <div className="mssTrainingHomeMetrics mssTrainingSkillMetricsP18">{[["RÉUSSITE",row.sessions?pct(row.successPct):"—"],["ÉVOLUTION",row.trendMeasured?`${row.trend>0?"+":""}${Math.round(row.trend)} pts`:"—"],["PALIER CONSEILLÉ",`${level}/5`]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
              {suggested&&<button type="button" className="mssTrainingSkillLinkP18" onClick={()=>{setDetailSheet(null);setTab("exercises");setViewMode("essential");setExercisePanel("catalog");openExerciseDetail(suggested.id);}}><HubGlyph name="exercises" size={26}/><span><small>EXERCICE CONSEILLÉ</small><b>{suggested.title}</b></span><span>›</span></button>}
              <button type="button" className="mssTrainingSkillLinkP18" onClick={()=>{setDetailSheet(null);prepareRecommendedSession(15,row.family);}}><HubGlyph name="today" size={26}/><span><b>PRÉPARER UN PLAN</b><small>15 min · {row.label}</small></span><span>›</span></button>
              {cert&&<button type="button" className="mssTrainingSkillLinkP18" onClick={()=>{setDetailSheet(null);setTab("exercises");setViewMode("essential");setFamily(row.family);setExercisePanel("path");}}><HubGlyph name="records" size={26}/><span><b>PARCOURS & CERTIFICATION</b><small>{cert.validatedLevels.length?`Palier ${cert.certifiedLevel} validé` : "Aucun test validé"} · {cert.statusLabel}</small></span><span>›</span></button>}
              <details className="mssTrainingDetailAccordionP13 mssTrainingP28Goal"><summary><HubGlyph name="records" size={24}/> MON OBJECTIF <span>{preferences.familyGoals[row.family]??70}/100</span></summary><label>Indice cible <span className="mssTrainingP28GoalStepper"><button type="button" aria-label="Réduire l’objectif" disabled={(preferences.familyGoals[row.family]??70)<=20} onClick={()=>updateGoal(row.family,(preferences.familyGoals[row.family]??70)-5)}>−</button><strong>{preferences.familyGoals[row.family]??70}/100</strong><button type="button" aria-label="Augmenter l’objectif" disabled={(preferences.familyGoals[row.family]??70)>=100} onClick={()=>updateGoal(row.family,(preferences.familyGoals[row.family]??70)+5)}>+</button></span></label><label>Échéance facultative<input type="date" value={preferences.familyGoalDeadlines[row.family]||""} onChange={e=>updateGoalDeadline(row.family,e.target.value)}/></label><p>{row.sessions?`Indice récent : ${Math.round(row.recentScore)}/100`:"Établis d'abord une référence."}</p></details>
              <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="diagnosis" size={22}/> COMMENT ESTIMONS-NOUS LE NIVEAU ?</summary><p>L’indice résume les performances récentes de cette compétence. L’évolution exige des exercices de configuration identique. Un palier conseillé n’est pas un niveau certifié.</p></details>
            </FloatingDetailSheet>;
          })()}
          {detailSheet === "coachProgress" && <FloatingDetailSheet title="COACH AWENA" icon="coach" onClose={()=>setDetailSheet(null)}><div className="mssTrainingP27Nav"><CompactIconNav items={coachPanels} activeId={coachPanel} onChange={id=>setCoachPanel(id as CoachPanel)}/></div>{coachPanel==="brief"?coachBrief():coachPanel==="weeks"?coachWeeks():coachPanel==="live"?coachLive():coachEffect()}</FloatingDetailSheet>}
          {detailSheet === "masteryProgress" && <FloatingDetailSheet title="COMPÉTENCES & BADGES" icon="skills" onClose={()=>setDetailSheet(null)}><div className="mssTrainingP27Nav"><CompactIconNav items={skillProgressPanels} activeId={skillProgressPanel} onChange={id=>setSkillProgressPanel(id as SkillProgressPanel)}/></div>{skillProgressPanel==="mastery"?masteryView():skillProgressPanel==="badges"?badgesView():<TrainingProgressOverview rows={longTermSessions} profileId={accountParticipantId||null} initialTab="records"/>}</FloatingDetailSheet>}
          {detailSheet === "cycleArchive" && <FloatingDetailSheet title="MES CYCLES" icon="cycle" onClose={()=>setDetailSheet(null)}><TrainingCycleArchive cycles={cycleHistory} blocks={blockReviews}/></FloatingDetailSheet>}
          {detailSheet === "targets" && <FloatingDetailSheet title="DIAGNOSTIC PAR CIBLE" icon="precision" onClose={()=>setDetailSheet(null)}><TrainingTargetDiagnostics rows={longTermSessions} onExercise={id=>{setDetailSheet(null);setTab("exercises");setExercisePanel("catalog");openExerciseDetail(id);}}/></FloatingDetailSheet>}
          {(detailSheet === "progressOverview" || detailSheet === "personalRecords") && <FloatingDetailSheet title={detailSheet === "personalRecords" ? "RECORDS PERSONNELS" : "MON ÉVOLUTION"} icon={detailSheet === "personalRecords" ? "records" : "progress"} onClose={()=>setDetailSheet(null)}><TrainingProgressOverview rows={longTermSessions} profileId={accountParticipantId || null} initialTab={detailSheet === "personalRecords" ? "records" : "progress"}/></FloatingDetailSheet>}
          {detailSheet === "analytics" && <FloatingDetailSheet title="STATISTIQUES & DARTSETS" icon="progress" onClose={()=>setDetailSheet(null)}><TrainingHistoryCompare rows={longTermSessions}/></FloatingDetailSheet>}
          {detailSheet === "display" && <FloatingDetailSheet title="Affichage du Centre" eyebrow="PRÉFÉRENCES" icon="progress" onClose={() => setDetailSheet(null)}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
              <ActionTile icon="today" tone="green" title="ESSENTIEL" body="Interface légère : seulement les actions et repères importants." onClick={() => { setViewMode("essential"); setDetailSheet(null); }} />
              <ActionTile icon="progress" tone="purple" title="COMPLET" body="Toutes les analyses, cycles, historiques et réglages avancés." onClick={() => { setViewMode("complete"); setDetailSheet(null); }} />
            </div>
            <button type="button" onClick={() => { setDetailSheet(null); setShowQuickGuide(true); }} style={{ width: "100%", marginTop: 9, padding: 9, borderRadius: 11, border: "1px solid rgba(255,142,112,.15)", background: "rgba(255,142,112,.05)", color: "inherit", fontSize: 7.5, fontWeight: 950, cursor: "pointer" }}>OUVRIR LE GUIDE EXPRESS</button>
          </FloatingDetailSheet>}
          {detailSheet === "resume" && programDraft && <FloatingDetailSheet title={programDraft.programTitle} eyebrow="PROGRAMME INTERROMPU" icon="history" onClose={() => setDetailSheet(null)}>
            <div style={{ fontSize: 9, lineHeight: 1.5, opacity: .68 }}>Étape {Math.min(programDraft.nextStepIndex + 1,programDraft.exerciseIds.length)}/{programDraft.exerciseIds.length} • {programDraft.completedSteps.length} déjà enregistrée{programDraft.completedSteps.length > 1 ? "s" : ""}.</div>
            {programDraft.activeStep&&<p className="mssTrainingP25Checkpoint">{programDraft.activeStep.state.darts} fléchettes enregistrées sur l’exercice actuel.</p>}
            <div style={{ marginTop: 4, fontSize: 12, opacity: .72 }}>Sauvegardé {new Date(programDraft.savedAt).toLocaleString()}</div>
            <div style={{ display: "flex", gap: 7, marginTop: 11 }}>
              <button type="button" disabled={!resolved.length} onClick={() => { setDetailSheet(null); resumeProgramDraft(); }} style={{ flex: 1, padding: 10, borderRadius: 11, border: "1px solid rgba(255,159,139,.32)", background: "rgba(255,159,139,.08)", color: "inherit", fontSize: 8, fontWeight: 950, cursor: "pointer" }}>REPRENDRE</button>
              <button type="button" onClick={() => { if (!window.confirm("Abandonner cette séance en cours ?")) return; clearTrainingProgramDraft(accountParticipantId || null); setDetailSheet(null); }} style={{ padding: "10px 12px", borderRadius: 11, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.025)", color: "inherit", fontSize: 8, fontWeight: 900, cursor: "pointer" }}>ABANDONNER</button>
            </div>
          </FloatingDetailSheet>}
          {detailSheet === "followup" && nextRecommendation && <FloatingDetailSheet title={nextRecommendation.headline} eyebrow="SUITE CONSEILLÉE" icon="cycle" onClose={() => setDetailSheet(null)}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><MetricChip icon="today" label="DURÉE" value={`${nextRecommendation.durationMin} min`} tone="cyan" /><MetricChip icon={nextRecommendation.family} label="FOCUS" value={nextRecommendation.familyLabel} tone="purple" /></div>
            <div style={{ marginTop: 10, fontSize: 8.8, lineHeight: 1.5, opacity: .66 }}>{nextRecommendation.body}</div>
            <button type="button" onClick={() => { setDetailSheet(null); setTab("program"); setViewMode("complete"); setProgramPanel("library"); prepareRecommendedSession(nextRecommendation.durationMin, nextRecommendation.family); }} style={{ width: "100%", marginTop: 11, padding: 10, borderRadius: 11, border: "1px solid rgba(185,156,255,.28)", background: "rgba(140,90,255,.08)", color: "inherit", fontSize: 8, fontWeight: 950, cursor: "pointer" }}>PRÉPARER CETTE SÉANCE</button>
          </FloatingDetailSheet>}
          {detailSheet === "dartset" && <FloatingDetailSheet title="MES FLÉCHETTES" eyebrow="CHOISIR MON DARTSET" icon="precision" onClose={() => setDetailSheet(null)}>
            {accountParticipantId ? <TrainingDartSetChoice profileId={accountParticipantId} value={dartSetId} onChange={(id) => { setDartSetId(id); setDetailSheet(null); }} profiles={profiles} /> : <p>Aucun profil actif.</p>}
            <p style={{marginTop:12,fontSize:11,opacity:.65}}>Le set choisi s'applique aux prochains entraînements. Tu peux aussi gérer tes sets dans Profil.</p>
          </FloatingDetailSheet>}
          {detailSheet === "plan" && <FloatingDetailSheet title="Plan du jour" eyebrow={`${dailyPlan.durationMin} MIN • ${dailyPlan.familyLabel}`} icon="today" onClose={() => setDetailSheet(null)}>
            <div style={{ fontSize: 13, lineHeight: 1.5, opacity: .72 }}>{actionCoach.body}</div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 10, marginTop: 12 }}>
              {dailyPlan.phases.map((phase) => <div key={phase.id} style={{ padding: 14, borderRadius: 12, background: "rgba(255,255,255,.025)" }}><div style={{ fontSize: 13, fontWeight: 950 }}>{phase.label}</div><div style={{ marginTop: 8, display: "grid", gap: 8 }}>{phase.exerciseIds.map((id) => { const ex = TRAINING_EXERCISE_CATALOG.find((exercise) => exercise.id === id); return <div key={id} style={{ fontSize: 14, opacity: .9 }}>{ex?.title || id}</div>; })}</div></div>)}
            </div>
          <button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length||Boolean(programDraft)} onClick={()=>{setDetailSheet(null); startProgram(dailyPlan.program,{adaptiveDailyPlan:true,dailyPlanDateKey:dailyPlan.dateKey});}}>{programDraft?"SÉANCE À REPRENDRE D’ABORD":"LANCER LE PLAN"}</button></FloatingDetailSheet>}
          {detailSheet === "challenge" && <FloatingDetailSheet title={dailyChallenge.headline} eyebrow="DÉFI DU JOUR" icon="badges" onClose={() => setDetailSheet(null)}>
            <div style={{ fontSize: 10.5, lineHeight: 1.5, opacity: .72 }}>{dailyChallenge.body}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 12 }}>
              <MetricChip icon="badges" label="MÉDAILLE" value={`${dailyChallenge.reward.icon} ${dailyChallenge.reward.label}`} tone="gold" />
              <MetricChip icon="history" label="SÉRIE" value={`${dailyChallenge.streakDays} jours`} tone="purple" />
              <MetricChip icon="progress" label="MEILLEUR" value={`${Math.round(dailyChallenge.bestScore || 0)}/100`} tone="green" />
            </div>
            <div style={{ marginTop: 12, fontSize: 9.5, opacity: .62 }}>Prochain trophée : {dailyChallenge.nextMilestoneDays ? `${dailyChallenge.nextMilestoneDays} jours • ${dailyChallenge.nextMilestoneLabel}` : dailyChallenge.nextMilestoneLabel}</div>
          <button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length||dailyChallenge.completed} onClick={()=>{setDetailSheet(null);startDailyChallenge();}}>JOUER LE DÉFI</button></FloatingDetailSheet>}
          {detailSheet === "assessment" && <FloatingDetailSheet title="Bilan de niveau" eyebrow="6 COMPÉTENCES" icon="diagnosis" onClose={() => setDetailSheet(null)}>
            <div style={{ fontSize: 10.5, lineHeight: 1.5, opacity: .72 }}>{assessment.body}</div>
            {assessment.available && <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, marginTop: 12 }}><MetricChip icon="progress" label="NIVEAU" value={`${Math.round(assessment.overallScore)}/100`} tone="purple" /><MetricChip icon="precision" label="PRÉCISION" value={`${Math.round(assessment.accuracyPct)}%`} tone="cyan" /><MetricChip icon="mastery" label="POINT FORT" value={assessment.strongestLabel} tone="green" /><MetricChip icon="skills" label="À TRAVAILLER" value={assessment.weakestLabel} tone="gold" /></div>}
          <button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length} onClick={()=>{setDetailSheet(null);startProgram(TRAINING_ASSESSMENT_PROGRAM,{adaptiveDailyPlan:false});}}>LANCER LE BILAN</button></FloatingDetailSheet>}


          <div className="mssTrainingHubNavAnchor" aria-hidden="true" />
          <PrimaryNav items={tabs} activeId={tab} onChange={(id) => { if (id === tab) return; setViewMode("essential"); setTab(id as HubTab); setSessionPage(0); setPausedPage(0); setSessionsView("completed"); setCatalogFiltersOpen(false);  }} />
          {(tab === "program" || tab === "exercises") && viewMode === "complete" && <div className="mssTrainingUtilityRow">
            
            {viewMode === "complete" && <button className="mssTrainingIconButton" type="button" onClick={()=>setViewMode("essential")}>‹ RETOUR</button>}
          </div>}
          {viewMode === "complete" && tab !== "program" && tab !== "exercises" && <button className="mssTrainingIconButton" type="button" onClick={()=>setViewMode("essential")}>‹ RETOUR</button>}
          {tab === "academy" && <TrainingAwenaAcademy key={accountParticipantId || "guest"} participantId={accountParticipantId || null} priorityFamily={recommendedFamily} perfectProfile={accountProfile} perfectProfiles={profiles} initialPerfectOpen={initialAcademyPerfect} onOpenPerfect={onOpenPerfect && accountParticipantId ? targets=>onOpenPerfect(accountParticipantId, selectedDartSet?.id || "", targets) : undefined} onOpenPerfectStats={onOpenPerfectStats && accountParticipantId ? ()=>onOpenPerfectStats(accountParticipantId) : undefined} onGuideNavigate={action=>{
            if(action.kind==="exercise"){setTab("exercises");setExercisePanel("catalog");openExerciseDetail(action.id);}
            else if(action.kind==="challenges"){setViewMode("complete");setTab("exercises");setExercisePanel("challenge");}
            else if(action.kind==="dartset"){setDetailSheet("dartset");}
            else if(action.kind==="program"){setViewMode("complete");setTab("program");setProgramPanel("library");}
            else if(action.kind==="progress"){setTab("progress");setViewMode("essential");}
            else if(action.kind==="diagnosis"){setTab("diagnosis");setViewMode("essential");setDetailSheet("targets");}
            else if(action.kind==="sessions"){setTab("sessions");setSessionsView("completed");}
          }} />}
          {tab === "program" && viewMode === "essential" && <div className="mssTrainingHomeV72">
            <div className="mssTrainingHomeHero"><div className="mssTrainingHomeIdentity">{(accountParticipant?.avatarUrl||accountParticipant?.avatarDataUrl) && <img src={String(accountParticipant.avatarUrl||accountParticipant.avatarDataUrl)} alt=""/>}<div><small>MON ENTRAÎNEMENT</small><strong>{accountParticipant?.name || "Joueur"}</strong></div><div className="mssTrainingHeroTools"><button type="button" className="mssTrainingIconButton mssTrainingDartsetHeroButton" onClick={()=>setDetailSheet("dartset")} aria-label={selectedDartSet ? `Dartset : ${selectedDartSet.name}. Changer de fléchettes` : "Choisir mon Dartset"} title={selectedDartSet?.name || "Mes fléchettes"}>{selectedDartSet ? <DartSetImage set={selectedDartSet} alt={selectedDartSet.name} preferThumb loading="eager" style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:12}} fallback={<SmallDartIcon size={28}/>} /> : <SmallDartIcon size={28}/>}</button><button type="button" className="mssTrainingIconButton mssTrainingCoachHeroButton" onClick={()=>setDetailSheet("coach")} aria-label="Conseil Awena"><HubGlyph name="coach" size={29}/></button></div></div>
              <div className="mssTrainingP25Today"><strong>{programDraft ? `${programDraft.completedSteps.length}/${programDraft.exerciseIds.length}` : pausedExerciseDrafts.length ? pausedExerciseDrafts[0].exercise.title : `${dailyPlan.durationMin} min`}</strong><small>{programDraft ? "EXERCICES TERMINÉS" : pausedExerciseDrafts.length ? "EXERCICE À REPRENDRE" : `${dailyPlan.program.exerciseIds.length} EXERCICES · ${dailyPlan.familyLabel}`}</small></div>
              <button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length} onClick={()=>programDraft?resumeProgramDraft():pausedExerciseDrafts.length?(setTab("exercises"),openExerciseDetail(pausedExerciseDrafts[0].exercise.id)):startProgram(dailyPlan.program,{adaptiveDailyPlan:true,dailyPlanDateKey:dailyPlan.dateKey})}>{programDraft?"REPRENDRE LA SÉANCE":pausedExerciseDrafts.length?"REPRENDRE L’EXERCICE":"LANCER MON PLAN"}<span>›</span></button>
              {(programDraft||pausedExerciseDrafts.length>0) && <div className="mssTrainingResumeP13"><small>{programDraft?`${programDraft.programTitle}${programDraft.activeStep?` · ${programDraft.activeStep.state.darts} darts sur l’exercice en cours`:""}`:pausedExerciseDrafts[0].exercise.title}</small>{programDraft&&<button type="button" className="mssTrainingIconButton" onClick={()=>setDetailSheet("resume")}>GÉRER</button>}</div>}
            </div>
            <div className="mssTrainingHomeTiles mssTrainingHomeActionsP13">
              <HomeTile icon="today" label="VOIR LE PLAN DU JOUR" sub={`${dailyPlan.program.exerciseIds.length} exercices · ${dailyPlan.durationMin} min`} onClick={()=>setDetailSheet("plan")}/>
              <HomeTile icon="badges" label="DÉFI DU JOUR" sub={dailyChallenge.completed?"Validé":dailyChallenge.exerciseTitle} onClick={()=>setDetailSheet("challenge")}/>
              <HomeTile icon="week" label="MA SEMAINE" sub={`${weeklyPlan.completed}/${weeklyPlan.target} séances`} onClick={()=>{setViewMode("complete");setProgramPanel("week");}}/>
              <HomeTile icon="library" label="AUTRES PROGRAMMES" onClick={()=>{setProgramSource("guided");setProgramId(coachProgram.id);setViewMode("complete");setProgramPanel("library");}}/>
            </div>
          </div>}
          {tab === "sessions" && <section className="mssTrainingSessionsP13" style={{ paddingTop: 0 }}>
            <div className="mssTrainingP25SessionTabs" aria-label="Historique des entraînements">
              <button type="button" aria-pressed={sessionsView==="completed"} onClick={()=>setSessionsView("completed")}><HubGlyph name="history" size={24}/><b>TERMINÉES</b><strong>{trainingSessionCards.length}</strong></button>
              <button type="button" aria-pressed={sessionsView==="paused"} onClick={()=>setSessionsView("paused")}><HubGlyph name="today" size={24}/><b>À REPRENDRE</b><strong>{pausedCount}</strong></button>
            </div>
            {sessionsView==="paused" && <div className="mssTrainingP25SessionList mssTrainingP25PausedSessions">
              {!pausedCount && <p className="mssTrainingP25Empty">Aucun entraînement interrompu.</p>}
            {programDraft && <div style={{ padding: 14, marginBottom: 10, borderRadius: 14, border: "1px solid rgba(255,159,139,.32)", background: "rgba(255,159,139,.06)" }}>
              <div style={{ fontSize: 9, color: "#ff9f8b", fontWeight: 950 }}>EN COURS · PROGRAMME</div>
              <div style={{ fontSize: 13, fontWeight: 900, marginTop: 5 }}>{programDraft.programTitle}</div>
              <div style={{ fontSize: 10, opacity: .75, marginTop: 5 }}>{programDraft.completedSteps.length}/{programDraft.exerciseIds.length} exercices terminés</div>
              <div style={{ height: 5, borderRadius: 8, background: "rgba(255,255,255,.1)", marginTop: 10, overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, programDraft.completedSteps.length / Math.max(1, programDraft.exerciseIds.length) * 100)}%`, background: "#ff9f8b" }} /></div>
              <button type="button" onClick={resumeProgramDraft} disabled={!resolved.length} style={{ marginTop: 12, padding: "10px 15px", borderRadius: 10, background: "rgba(255,159,139,.18)", color: "inherit", border: "1px solid rgba(255,159,139,.3)", fontWeight: 900, cursor: "pointer" }}>REPRENDRE LA SÉANCE</button>
            </div>}
            {pausedExerciseDrafts.slice(currentPausedPage*sessionPageSize,currentPausedPage*sessionPageSize+sessionPageSize).map(({ exercise, draft }) => <div key={`draft:${exercise.id}`} style={{ padding: 13, marginBottom: 8, borderRadius: 13, border: "1px solid rgba(255,159,139,.23)", background: "rgba(255,159,139,.035)" }}>
              <div style={{ fontSize: 9, color: "#ff9f8b", fontWeight: 900 }}>EN COURS · EXERCICE</div>
              <div style={{ fontWeight: 900, fontSize: 12, marginTop: 4 }}>{exercise.title}</div>
              <div style={{ fontSize: 9, opacity: .6, marginTop: 5 }}>{Number(draft?.state?.darts || 0)} fléchettes · progression conservée</div>
              <button type="button" onClick={() => { setTab("exercises"); setExercisePanel("catalog"); openExerciseDetail(exercise.id); }} style={{ marginTop: 10, padding: "9px 12px", borderRadius: 9, border: "1px solid rgba(255,159,139,.26)", background: "rgba(255,159,139,.1)", color: "inherit", fontWeight: 900, cursor: "pointer" }}>OUVRIR ET REPRENDRE</button>
            </div>)}
            {pausedPageCount>1 && <div className="mssTrainingPagerP13"><button aria-label="Page précédente" disabled={currentPausedPage===0} onClick={()=>setPausedPage(Math.max(0,currentPausedPage-1))}>‹</button><strong>{currentPausedPage+1} / {pausedPageCount}</strong><button aria-label="Page suivante" disabled={currentPausedPage>=pausedPageCount-1} onClick={()=>setPausedPage(currentPausedPage+1)}>›</button></div>}
            </div>}
            {sessionsView==="completed" && <div className="mssTrainingP25SessionList mssTrainingP25CompletedSessions">

            {!trainingSessionCards.length && <div style={{ opacity: .66, fontSize: 11, padding: 16 }}>Aucune séance terminée pour le moment.</div>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,375px),1fr))", gap: 12 }}>
              {trainingSessionCards.slice(Math.min(sessionPage,Math.max(0,Math.ceil(trainingSessionCards.length/sessionPageSize)-1))*sessionPageSize,Math.min(sessionPage,Math.max(0,Math.ceil(trainingSessionCards.length/sessionPageSize)-1))*sessionPageSize+sessionPageSize).map((card, index) => <TrainingSessionResultsCard
                key={card.id}
                card={card}
                allCards={trainingSessionCards}
                latest={card.id === trainingSessionCards[0]?.id}
                onNextAction={card.id === trainingSessionCards[0]?.id ? () => { setTab("program"); setDetailSheet(nextRecommendation ? "followup" : "coach"); } : undefined}
                onFocusExercise={card.id === trainingSessionCards[0]?.id ? (id) => { if (!TRAINING_EXERCISE_CATALOG.some((exercise) => exercise.id === id)) return; setTab("exercises"); setExercisePanel("catalog"); openExerciseDetail(id); } : undefined}
                expanded={expandedTrainingSessionId === card.id}
                onToggle={() => setExpandedTrainingSessionId((id) => id === card.id ? null : card.id)}
              />)}
            </div>
            {trainingSessionCards.length>sessionPageSize && <div className="mssTrainingPagerP13"><button aria-label="Page précédente des séances" disabled={sessionPage===0} onClick={()=>setSessionPage(p=>Math.max(0,p-1))}>‹</button><strong>{Math.min(sessionPage+1,Math.ceil(trainingSessionCards.length/sessionPageSize))} / {Math.ceil(trainingSessionCards.length/sessionPageSize)}</strong><button aria-label="Page suivante des séances" disabled={sessionPage>=Math.ceil(trainingSessionCards.length/sessionPageSize)-1} onClick={()=>setSessionPage(p=>p+1)}>›</button></div>}
            </div>}
          </section>}

          {tab === "program" && isCompleteView() && <div className="mssTrainingHubSecondary">
            {viewMode === "complete" && <CompactIconNav items={programPanels.map((item) => ({ ...item, status: item.id === "today" ? `${dailyPlan.durationMin} MIN` : item.id === "week" ? `${weeklyPlan.completed}/${weeklyPlan.target}` : item.id === "cycle" ? `${cycleCoach.completedSessions}/${cycleCoach.cycleSize}` : `${programs.length} PLANS` }))} activeId={programPanel} onChange={(id) => { if(id === "today") setViewMode("essential"); else { setDetailSheet(null); setProgramPanel(id as ProgramPanel); } }} />}

            {programPanel === "today" && <>
            {viewMode === "essential" && <CompactIconNav items={todayPanels} activeId={todayPanel} onChange={(id) => setTodayPanel(id as TodayPanel)} tone="gold" />}
            {(viewMode === "complete" || todayPanel === "challenge") && <div style={{ marginTop: 10, padding: viewMode === "essential" ? "14px 2px" : 11, borderRadius: viewMode === "essential" ? 0 : 15, border: viewMode === "essential" ? "none" : (dailyChallenge.completed ? "1px solid rgba(80,255,174,.26)" : "1px solid rgba(255,159,139,.24)"), borderBottom: viewMode === "essential" ? "1px solid rgba(255,255,255,.06)" : undefined, background: viewMode === "essential" ? "transparent" : (dailyChallenge.completed ? "linear-gradient(135deg,rgba(80,255,174,.075),rgba(255,142,112,.025))" : "linear-gradient(135deg,rgba(255,159,139,.07),rgba(140,90,255,.025))") }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 950, letterSpacing: .6, color: dailyChallenge.completed ? "#8cffcb" : "#ff9f8b" }}>{dailyChallenge.completed ? "✓ DÉFI VALIDÉ" : "★ DÉFI DU JOUR"}</div>
                  <div style={{ marginTop: 3, fontSize: 15, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{dailyChallenge.headline}</div>
                  {viewMode === "complete" && <div style={{ marginTop: 5, fontSize: 10, opacity: .62, lineHeight: 1.4 }}>{dailyChallenge.body}</div>}
                  {viewMode === "complete" && <div style={{ marginTop: 5, display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 6px", borderRadius: 999, background: dailyChallenge.rotated ? "rgba(185,156,255,.08)" : "rgba(255,142,112,.07)", border: dailyChallenge.rotated ? "1px solid rgba(185,156,255,.16)" : "1px solid rgba(255,142,112,.14)", fontSize: 8.5, fontWeight: 900, opacity: .78 }}>{dailyChallenge.rotated ? "↻" : "◎"} {dailyChallenge.rotationLabel}</div>}
                </div>
                <div style={{ flex: "0 0 auto", textAlign: "right", minWidth: 66 }}>
                  <div style={{ fontSize: 9, opacity: .55 }}>SÉRIE</div>
                  <div style={{ fontSize: 16, fontWeight: 950 }}>{dailyChallenge.streakDays} 🔥</div>
                  {viewMode === "complete" && <div style={{ marginTop: 5, padding: "4px 6px", borderRadius: 8, background: dailyChallenge.completed ? "rgba(255,159,139,.08)" : "rgba(255,255,255,.025)", border: dailyChallenge.completed ? "1px solid rgba(255,159,139,.16)" : "1px solid rgba(255,255,255,.05)" }}>
                    <div style={{ fontSize: 6.2, opacity: .48 }}>MÉDAILLE</div>
                    <div style={{ marginTop: 1, fontSize: 7.6, fontWeight: 950, color: dailyChallenge.completed ? "#ff9f8b" : "inherit" }}>{dailyChallenge.reward.icon} {dailyChallenge.reward.label}</div>
                  </div>}
                </div>
              </div>
              {viewMode === "complete" && (dailyChallenge.completed || dailyChallenge.bestScore > 0) && <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "7px 9px", borderRadius: 10, background: "rgba(255,159,139,.035)", border: "1px solid rgba(255,159,139,.08)" }}>
                <div style={{ fontSize: 7.2, fontWeight: 900, opacity: .62 }}>MEILLEUR DU JOUR <strong style={{ color: "inherit", opacity: 1 }}>{Math.round(dailyChallenge.bestScore)}/100</strong></div>
                <div style={{ fontSize: 7.2, fontWeight: 950, color: dailyChallenge.reward.nextScore ? "#ff9f8b" : "#8cffcb" }}>{dailyChallenge.reward.nextScore ? `${dailyChallenge.reward.nextLabel} À ${dailyChallenge.reward.nextScore}` : "DIAMANT DÉCROCHÉ"}</div>
              </div>}
              {viewMode === "complete" && <div style={{ marginTop: 8, padding: "8px 9px", borderRadius: 11, background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.055)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <div style={{ fontSize: 7.2, fontWeight: 900, opacity: .62 }}>PROCHAIN TROPHÉE</div>
                  <div style={{ fontSize: 7.2, fontWeight: 950, color: dailyChallenge.nextMilestoneDays ? "#ff9f8b" : "#8cffcb" }}>{dailyChallenge.nextMilestoneDays ? `${dailyChallenge.nextMilestoneDays} J · ${dailyChallenge.nextMilestoneLabel}` : dailyChallenge.nextMilestoneLabel}</div>
                </div>
                <div style={{ marginTop: 6, height: 5, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.06)" }}><div style={{ width: `${Math.max(3, dailyChallenge.milestoneProgressPct)}%`, height: "100%", background: "linear-gradient(90deg,#ff9f8b,#ffb86b)" }} /></div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 5, marginTop: 7 }}>
                  {dailyChallenge.milestones.map((milestone) => <div key={milestone.days} title={`${milestone.days} jours • ${milestone.label}`} style={{ flex: 1, minWidth: 0, textAlign: "center", padding: "5px 3px", borderRadius: 8, border: milestone.unlocked ? "1px solid rgba(255,159,139,.20)" : "1px solid rgba(255,255,255,.04)", background: milestone.unlocked ? "rgba(255,159,139,.07)" : "rgba(255,255,255,.015)", opacity: milestone.unlocked ? 1 : .42 }}>
                    <div style={{ fontSize: 10 }}>{milestone.icon}</div><div style={{ marginTop: 1, fontSize: 6.6, fontWeight: 950 }}>{milestone.days}J</div>
                  </div>)}
                </div>
              </div>}
              {viewMode === "essential" && <button type="button" onClick={() => setDetailSheet("challenge")} style={{ marginTop: 8, width: 40, height: 40, borderRadius: 12, border: "none", background: "rgba(255,159,139,.07)", color: "#ff9f8b", cursor: "pointer", display: "grid", placeItems: "center" }} title="Détails du défi"><HubGlyph name="diagnosis" size={17}/></button>}
              {!dailyChallenge.completed && <button type="button" disabled={!resolved.length} onClick={startDailyChallenge} style={{ width: "100%", marginTop: 8, padding: "9px 10px", borderRadius: 10, border: "1px solid rgba(255,159,139,.30)", background: "rgba(255,159,139,.08)", color: "inherit", fontSize: 8.3, fontWeight: 950, cursor: resolved.length ? "pointer" : "not-allowed", opacity: resolved.length ? 1 : .45 }}>RELEVER LE DÉFI · {dailyChallenge.exerciseTitle}</button>}
            </div>}
            {(viewMode === "complete" || todayPanel === "plan") && <div style={{ marginTop: 10, padding: viewMode === "essential" ? "16px 2px" : 14, borderRadius: viewMode === "essential" ? 0 : 17, border: viewMode === "essential" ? "none" : (actionCoach.tone === "amber" ? "1px solid rgba(255,184,76,.34)" : actionCoach.tone === "green" ? "1px solid rgba(80,255,174,.30)" : actionCoach.tone === "violet" ? "1px solid rgba(185,156,255,.32)" : "1px solid rgba(255,142,112,.32)"), borderBottom: viewMode === "essential" ? "1px solid rgba(255,255,255,.06)" : undefined, background: viewMode === "essential" ? "transparent" : (actionCoach.tone === "amber" ? "linear-gradient(135deg,rgba(255,184,76,.10),rgba(140,90,255,.035))" : actionCoach.tone === "green" ? "linear-gradient(135deg,rgba(80,255,174,.08),rgba(255,142,112,.035))" : actionCoach.tone === "violet" ? "linear-gradient(135deg,rgba(140,90,255,.10),rgba(255,142,112,.035))" : "linear-gradient(135deg,rgba(255,142,112,.11),rgba(140,90,255,.045))") }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 300px" }}>
                  <div style={{ fontSize: 10, fontWeight: 950, letterSpacing: .7, color: actionCoach.tone === "amber" ? "#ff9f8b" : actionCoach.tone === "green" ? "#8cffcb" : actionCoach.tone === "violet" ? "#b99cff" : "#ff9f8b" }}>{actionCoach.eyebrow}</div>
                  <div style={{ marginTop: 4, fontSize: 14, fontWeight: 950 }}>{actionCoach.title}</div>
                  {viewMode === "complete" && <div style={{ marginTop: 6, fontSize: 10.5, lineHeight: 1.45, opacity: .68 }}>{actionCoach.body}</div>}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <button type="button" disabled={!resolved.length} onClick={() => startProgram(dailyPlan.program, { adaptiveDailyPlan: true, dailyPlanDateKey: dailyPlan.dateKey })} style={{ padding: "9px 11px", borderRadius: 11, border: "1px solid rgba(255,255,255,.22)", background: "rgba(255,255,255,.10)", color: "inherit", fontSize: 8.8, fontWeight: 950, cursor: resolved.length ? "pointer" : "not-allowed", opacity: resolved.length ? 1 : .45, whiteSpace: "nowrap" }}>LANCER LE PLAN DU JOUR</button>
                  {viewMode === "complete" && <button type="button" onClick={() => prepareRecommendedSession(actionCoach.durationMin, actionCoach.family)} style={{ padding: "9px 11px", borderRadius: 11, border: "1px solid rgba(255,255,255,.10)", background: "rgba(0,0,0,.16)", color: "inherit", fontSize: 8.2, fontWeight: 900, cursor: "pointer", whiteSpace: "nowrap", opacity: .78 }}>AJUSTER</button>}
                </div>
              </div>
              {viewMode === "essential" && <button type="button" onClick={() => setDetailSheet("plan")} style={{ marginTop: 10, width: 40, height: 40, borderRadius: 12, border: "none", background: "rgba(255,142,112,.06)", color: "#ff9f8b", cursor: "pointer", display: "grid", placeItems: "center" }} title="Détails du plan"><HubGlyph name="diagnosis" size={17}/></button>}
              {viewMode === "complete" && <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 10 }}>
                {[
                  ["1", "ÉCHAUFFE-TOI", "Mets-toi en rythme"],
                  ["2", "POINT DU JOUR", dailyPlan.familyLabel],
                  ["3", "FINISH", "Termine proprement"],
                ].map(([n, title, body]) => <div key={n} style={{ padding: "9px 7px", borderRadius: 11, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.065)", textAlign: "center" }}><div style={{ width: 20, height: 20, margin: "0 auto 4px", borderRadius: 999, display: "grid", placeItems: "center", background: "rgba(255,142,112,.10)", border: "1px solid rgba(255,142,112,.20)", fontSize: 8, fontWeight: 950 }}>{n}</div><div style={{ fontSize: 7.3, fontWeight: 950 }}>{title}</div><div style={{ marginTop: 2, fontSize: 6.8, opacity: .46 }}>{body}</div></div>)}
              </div>}
              {viewMode === "complete" && <button type="button" onClick={() => setShowPlanDetails((v) => !v)} style={{ width: "100%", marginTop: 8, padding: 7, borderRadius: 9, border: "1px solid rgba(255,255,255,.08)", background: "rgba(0,0,0,.12)", color: "inherit", fontSize: 7.4, fontWeight: 900, cursor: "pointer", opacity: .78 }}>{showPlanDetails ? "MASQUER LE CONTENU DU PLAN" : `VOIR LE CONTENU DU PLAN · ${dailyPlan.program.exerciseIds.length} ÉTAPES`}</button>}
              <div style={{ display: showPlanDetails ? "grid" : "none", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 10 }}>
                {[actionCoach.weekText, actionCoach.cycleText, actionCoach.blockText].map((text, index) => <div key={index} style={{ padding: "8px 9px", borderRadius: 10, background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.06)", fontSize: 7.8, lineHeight: 1.35, opacity: .62 }}>{text}</div>)}
              </div>
              <div style={{ display: showPlanDetails ? "block" : "none", marginTop: 10, padding: 10, borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "rgba(0,0,0,.14)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                  <div style={{ fontSize: 8.2, fontWeight: 950, letterSpacing: .8, opacity: .58 }}>PLAN DU JOUR • {dailyPlan.durationMin} MIN • {dailyPlan.familyLabel}</div>
                  <div style={{ fontSize: 7.4, opacity: .42 }}>INTENSITÉ {dailyPlan.intensity.toUpperCase()}</div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, dailyPlan.phases.length)},minmax(0,1fr))`, gap: 6, marginTop: 8 }}>
                  {dailyPlan.phases.map((phase) => <div key={phase.id} style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.055)", minWidth: 0 }}>
                    <div style={{ fontSize: 7.2, fontWeight: 950, opacity: .52 }}>{phase.label}</div>
                    <div style={{ marginTop: 4, display: "flex", flexDirection: "column", gap: 3 }}>
                      {phase.exerciseIds.map((id, index) => { const ex = TRAINING_EXERCISE_CATALOG.find((exercise) => exercise.id === id); return <div key={`${phase.id}-${id}-${index}`} style={{ fontSize: 7.7, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ex?.title || id}</div>; })}
                    </div>
                  </div>)}
                </div>
              </div>
            </div>}
            {(viewMode === "complete" || todayPanel === "assessment") && <div style={{ marginTop: 10, padding: viewMode === "essential" ? "16px 2px" : 13, borderRadius: viewMode === "essential" ? 0 : 16, border: viewMode === "essential" ? "none" : (assessment.due ? "1px solid rgba(255,159,139,.30)" : "1px solid rgba(185,156,255,.20)"), borderBottom: viewMode === "essential" ? "1px solid rgba(255,255,255,.06)" : undefined, background: viewMode === "essential" ? "transparent" : (assessment.due ? "linear-gradient(135deg,rgba(255,159,139,.085),rgba(140,90,255,.035))" : "linear-gradient(135deg,rgba(140,90,255,.065),rgba(255,142,112,.035))") }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <div style={{ fontSize: 9.5, fontWeight: 950, letterSpacing: 1, color: assessment.due ? "#ff9f8b" : "#b99cff" }}>BILAN DE NIVEAU • 6 COMPÉTENCES</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{assessment.headline}</div>
                  {viewMode === "complete" && <div style={{ marginTop: 5, fontSize: 10.5, lineHeight: 1.45, opacity: .66 }}>{assessment.body}</div>}
                </div>
                <button type="button" disabled={!resolved.length} onClick={() => startProgram(TRAINING_ASSESSMENT_PROGRAM, { adaptiveDailyPlan: false })} style={{ padding: "9px 11px", borderRadius: 11, border: "1px solid rgba(255,159,139,.25)", background: "rgba(255,159,139,.08)", color: "inherit", fontSize: 10, fontWeight: 950, cursor: resolved.length ? "pointer" : "not-allowed", opacity: resolved.length ? 1 : .45, whiteSpace: "nowrap" }}>{assessment.available ? "REJOUER LE BILAN" : "LANCER LE BILAN"}</button>
              </div>
              {viewMode === "essential" && <button type="button" onClick={() => setDetailSheet("assessment")} style={{ marginTop: 9, width: 40, height: 40, borderRadius: 12, border: "none", background: "rgba(185,156,255,.07)", color: "#b99cff", cursor: "pointer", display: "grid", placeItems: "center" }} title="Détails du bilan"><HubGlyph name="diagnosis" size={17}/></button>}
              {viewMode === "complete" && assessment.available && <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10 }}>
                  <div style={{ padding: 8, borderRadius: 10, textAlign: "center", background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{Math.round(assessment.overallScore)}</b><div style={{ fontSize: 6.8, opacity: .42 }}>NIVEAU</div></div>
                  <div style={{ padding: 8, borderRadius: 10, textAlign: "center", background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{Math.round(assessment.accuracyPct)}%</b><div style={{ fontSize: 6.8, opacity: .42 }}>PRÉCISION</div></div>
                  <div style={{ padding: 8, borderRadius: 10, textAlign: "center", background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12, color: "#8cffcb" }}>{assessment.strongestLabel}</b><div style={{ fontSize: 6.8, opacity: .42 }}>POINT FORT</div></div>
                  <div style={{ padding: 8, borderRadius: 10, textAlign: "center", background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12, color: "#ff9f8b" }}>{assessment.weakestLabel}</b><div style={{ fontSize: 6.8, opacity: .42 }}>À TRAVAILLER</div></div>
                </div>
                <div style={{ marginTop: 7, fontSize: 7.8, opacity: .5 }}>{new Date(assessment.endedAt).toLocaleDateString()} • {assessment.sessionsSinceAssessment} séance{assessment.sessionsSinceAssessment > 1 ? "s" : ""} depuis le bilan{assessment.delta == null ? "" : ` • évolution ${assessment.delta >= 0 ? "+" : ""}${Math.round(assessment.delta)} pts`}</div>
              </>}
            </div>}
            </>}

            {programPanel === "week" && <><div className="mssTrainingProgramPreviewP14"><small>MA SEMAINE</small><strong>{weeklyPlan.completed}/{weeklyPlan.target}</strong><span>Séances terminées</span><button className="mssTrainingPrimaryAction" type="button" onClick={()=>prepareRecommendedSession(loadSummary.recommendedDurationMin,recommendedFamily)}>PRÉPARER UNE SÉANCE</button></div><HomeTile icon="badges" label="OBJECTIFS & MISSIONS" onClick={()=>setDetailSheet("weeklyMissions")}/>{detailSheet === "weeklyMissions" && <FloatingDetailSheet title="OBJECTIFS & MISSIONS" icon="badges" onClose={()=>setDetailSheet(null)}><div className="mssTrainingP26Advanced">
            <div style={{ marginTop: 8, padding: 13, borderRadius: 16, border: "1px solid rgba(80,255,174,.24)", background: "linear-gradient(135deg,rgba(80,255,174,.09),rgba(255,142,112,.045))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: "#8cffcb" }}>PLAN HEBDOMADAIRE</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{weeklyPlan.completed}/{weeklyPlan.target} séances complètes cette semaine</div>
                  <div style={{ marginTop: 4, fontSize: 12, opacity: .62 }}>{weeklyPlan.remaining ? `Encore ${weeklyPlan.remaining} séance${weeklyPlan.remaining > 1 ? "s" : ""} pour tenir le rythme.` : "Objectif hebdomadaire atteint. Awena peut maintenir ou augmenter progressivement la charge."}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <button type="button" onClick={() => updateWeeklyTarget(preferences.weeklySessionTarget - 1)} style={{ width: 28, height: 28, borderRadius: 9, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)", color: "inherit", cursor: "pointer" }}>−</button>
                  <b style={{ minWidth: 58, textAlign: "center", fontSize: 12 }}>{preferences.weeklySessionTarget}/SEM.</b>
                  <button type="button" onClick={() => updateWeeklyTarget(preferences.weeklySessionTarget + 1)} style={{ width: 28, height: 28, borderRadius: 9, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)", color: "inherit", cursor: "pointer" }}>+</button>
                </div>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden", marginTop: 10 }}><div style={{ width: `${Math.max(2, weeklyPlan.completionPct)}%`, height: "100%", background: "linear-gradient(90deg,#8cffcb,#ff9f8b)" }} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 7, marginTop: 9, textAlign: "center" }}>
                <div style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12 }}>{weeklyPlan.streakWeeks}</b><div style={{ fontSize: 12, opacity: .48 }}>SEMAINES DE SÉRIE</div></div>
                <div style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12 }}>{weeklyPlan.bestSession ? Math.round(weeklyPlan.bestSession.performanceScore) : 0}</b><div style={{ fontSize: 12, opacity: .48 }}>MEILLEURE SÉANCE</div></div>
                <div style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12 }}>{programSessions.length}</b><div style={{ fontSize: 12, opacity: .48 }}>SÉANCES SUIVIES</div></div>
              </div>
              <button type="button" onClick={() => { setDetailSheet(null); setProgramSource("guided"); setProgramId(coachProgram.id); setProgramPanel("library"); }} style={{ width: "100%", marginTop: 9, padding: 9, borderRadius: 10, border: "1px solid rgba(80,255,174,.28)", background: "rgba(80,255,174,.08)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>PROCHAINE SÉANCE AWENA • {coachProgram.title}</button>
            </div>

            <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: "1px solid rgba(255,159,139,.22)", background: "linear-gradient(135deg,rgba(255,159,139,.075),rgba(255,142,112,.035))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>MISSIONS AWENA</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{missionBoard.headline} • {missionBoard.completed}/{missionBoard.total}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .62 }}>{missionBoard.summary}</div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {missionBoard.nextMission && <button type="button" onClick={() => prepareRecommendedSession(missionBoard.nextMission!.recommendedDurationMin, missionBoard.nextMission!.family)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,159,139,.28)", background: "rgba(255,159,139,.08)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>MISSION SUIVANTE</button>}
                  <button type="button" onClick={() => setShowMissionDetails((v) => !v)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)", color: "inherit", fontSize: 12, fontWeight: 900, cursor: "pointer" }}>{showMissionDetails ? "MASQUER" : "VOIR TOUTES"}</button>
                </div>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden", marginTop: 10 }}><div style={{ width: `${Math.max(2, missionBoard.completionPct)}%`, height: "100%", background: "linear-gradient(90deg,#ff9f8b,#ff9f8b,#8c5aff)" }} /></div>
              <div style={{ display: showMissionDetails ? "grid" : "none", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 7, marginTop: 10 }}>
                {missionBoard.missions.map((mission) => {
                  const ratio = Math.max(0, Math.min(100, (mission.progress / Math.max(1, mission.target)) * 100));
                  return <div key={mission.id} style={{ padding: 10, borderRadius: 12, border: mission.completed ? "1px solid rgba(80,255,174,.22)" : "1px solid rgba(255,255,255,.075)", background: mission.completed ? "rgba(80,255,174,.05)" : "rgba(255,255,255,.025)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b style={{ fontSize: 12 }}>{mission.completed ? "✓ " : ""}{mission.title}</b><span style={{ fontSize: 12, color: mission.completed ? "#8cffcb" : "#ff9f8b" }}>{Math.round(mission.progress)}/{mission.target}{mission.unit === "%" ? "%" : ""}</span></div>
                    <div style={{ marginTop: 4, minHeight: 28, fontSize: 12, lineHeight: 1.35, opacity: .5 }}>{mission.description}</div>
                    <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,.06)", overflow: "hidden", marginTop: 7 }}><div style={{ width: `${Math.max(2, ratio)}%`, height: "100%", background: mission.completed ? "linear-gradient(90deg,#8cffcb,#ff9f8b)" : "linear-gradient(90deg,#ff9f8b,#8c5aff)" }} /></div>
                  </div>;
                })}
              </div>
            </div>
</div></FloatingDetailSheet>}
            </>}

            {programPanel === "cycle" && <><div className="mssTrainingProgramPreviewP14"><small>CYCLE EN COURS</small><strong>{cycleCoach.completedSessions}/{cycleCoach.cycleSize}</strong><span>{cycleCoach.priority.label} · {cycleCoach.secondary.label}</span><button className="mssTrainingPrimaryAction" type="button" onClick={()=>prepareRecommendedSession(loadSummary.recommendedDurationMin,cycleCoach.priority.family)}>PRÉPARER UNE SÉANCE</button></div><HomeTile icon="cycle" label="ANALYSES DU CYCLE" onClick={()=>setDetailSheet("cycleAnalysis")}/>{detailSheet === "cycleAnalysis" && <FloatingDetailSheet title="ANALYSES DU CYCLE" icon="cycle" onClose={()=>setDetailSheet(null)}><div className="mssTrainingP26Advanced">
            <div style={{ marginTop: 8, padding: 12, borderRadius: 15, border: cycleComparison.direction === "up" ? "1px solid rgba(80,255,174,.22)" : cycleComparison.direction === "down" ? "1px solid rgba(255,184,76,.24)" : "1px solid rgba(255,255,255,.09)", background: cycleComparison.direction === "up" ? "rgba(80,255,174,.045)" : cycleComparison.direction === "down" ? "rgba(255,184,76,.045)" : "rgba(255,255,255,.025)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, opacity: .58 }}>COMPARAISON DE CYCLES</div>
                  <div style={{ marginTop: 3, fontSize: 12, fontWeight: 950 }}>{cycleComparison.headline}</div>
                  <div style={{ marginTop: 3, fontSize: 12, opacity: .56 }}>Séances de composition identique • régularité {cycleComparison.recentSessions >= 2 ? `${Math.round(cycleComparison.consistency)}/100` : "À mesurer"}</div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,auto)", gap: 6, textAlign: "center" }}>
                  <div style={{ padding: "6px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12 }}>{cycleComparison.recentSessions ? Math.round(cycleComparison.recentAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .43 }}>ACTUEL</div></div>
                  <div style={{ padding: "6px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12 }}>{cycleComparison.previousSessions ? Math.round(cycleComparison.previousAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .43 }}>AVANT</div></div>
                  <div style={{ padding: "6px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 12, color: cycleComparison.delta > 3 ? "#8cffcb" : cycleComparison.delta < -3 ? "#ff9f8b" : "inherit" }}>{cycleComparison.previousSessions ? `${cycleComparison.delta > 0 ? "+" : ""}${Math.round(cycleComparison.delta)}` : "—"}</b><div style={{ fontSize: 12, opacity: .43 }}>DELTA</div></div>
                </div>
              </div>
            </div>
            <button type="button" onClick={() => setShowCycleDetails((v) => !v)} style={{ width: "100%", marginTop: 8, padding: 8, borderRadius: 10, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.025)", color: "inherit", fontSize: 12, fontWeight: 900, cursor: "pointer" }}>{showCycleDetails ? "MASQUER LES DÉTAILS COACH" : "VOIR LES DÉTAILS DU CAP"}</button>
            <div style={{ display: showCycleDetails ? "block" : "none" }}>

            <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: adaptationCoach.status === "progressing" ? "1px solid rgba(80,255,174,.24)" : adaptationCoach.status === "plateau" || adaptationCoach.status === "regressing" ? "1px solid rgba(255,184,76,.26)" : "1px solid rgba(255,142,112,.18)", background: adaptationCoach.status === "progressing" ? "linear-gradient(135deg,rgba(80,255,174,.06),rgba(255,142,112,.035))" : adaptationCoach.status === "plateau" || adaptationCoach.status === "regressing" ? "linear-gradient(135deg,rgba(255,184,76,.07),rgba(140,90,255,.035))" : "rgba(255,255,255,.025)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: adaptationCoach.status === "progressing" ? "#8cffcb" : adaptationCoach.status === "plateau" || adaptationCoach.status === "regressing" ? "#ff9f8b" : "#ff9f8b" }}>PILOTAGE AWENA • {adaptationCoach.label}</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{adaptationCoach.headline}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .64 }}>{adaptationCoach.summary}</div>
                </div>
                <button type="button" onClick={() => prepareRecommendedSession(adaptationCoach.recommendedDurationMin, adaptationCoach.recommendedFamily)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,142,112,.22)", background: "rgba(255,142,112,.07)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>{adaptationCoach.actionLabel} • {adaptationCoach.recommendedDurationMin} MIN</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10, textAlign: "center" }}>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{adaptationCoach.confidence !== "low" ? Math.round(adaptationCoach.recentAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>4 DERNIÈRES</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{adaptationCoach.confidence !== "low" ? Math.round(adaptationCoach.previousAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>4 AVANT</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{adaptationCoach.confidence !== "low" ? `${adaptationCoach.delta > 0 ? "+" : ""}${Math.round(adaptationCoach.delta)}` : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>DELTA</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{programSessions.length >= 4 ? Math.round(adaptationCoach.consistency) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>RÉGULARITÉ</div></div>
              </div>
              {adaptationCoach.targetRequiredAverage !== null && <div style={{ marginTop: 8, padding: 9, borderRadius: 10, background: adaptationCoach.targetFeasible ? "rgba(80,255,174,.035)" : "rgba(255,184,76,.055)", border: adaptationCoach.targetFeasible ? "1px solid rgba(80,255,174,.12)" : "1px solid rgba(255,184,76,.18)", fontSize: 12, lineHeight: 1.4, opacity: .75 }}><b>Cible du bloc :</b> il faut environ {Math.round(adaptationCoach.targetRequiredAverage)}/100 de moyenne sur les {blockCoach.remainingSessions} séance{blockCoach.remainingSessions > 1 ? "s" : ""} restante{blockCoach.remainingSessions > 1 ? "s" : ""}.{!adaptationCoach.targetFeasible ? " Awena considère la cible trop agressive : privilégie d’abord la reconstruction du niveau." : ""}</div>}
            </div>

            <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: "1px solid rgba(255,142,112,.20)", background: "linear-gradient(135deg,rgba(255,142,112,.065),rgba(140,90,255,.045))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>BLOC DE PROGRESSION AWENA • 12 SÉANCES</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{blockCoach.headline}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .64 }}>{blockCoach.summary}</div>
                </div>
                <button type="button" onClick={() => prepareRecommendedSession(loadSummary.recommendedDurationMin, blockCoach.recommendedFamily)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,142,112,.24)", background: "rgba(255,142,112,.08)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>POURSUIVRE • {blockCoach.recommendedLabel.toUpperCase()}</button>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden", marginTop: 10 }}><div style={{ width: `${Math.max(2, blockCoach.completionPct)}%`, height: "100%", background: "linear-gradient(90deg,#ff9f8b,#8c5aff,#ff9f8b)" }} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 9, textAlign: "center" }}>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockCoach.completedSessions}/{blockCoach.blockSize}</b><div style={{ fontSize: 12, opacity: .45 }}>SÉANCES</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockCoach.completedCycles}/3</b><div style={{ fontSize: 12, opacity: .45 }}>CYCLES</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockCoach.completedSessions ? Math.round(blockCoach.currentAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>MOY. / {blockCoach.targetAverage}</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockCoach.familyCoverage}/{blockCoach.familyCoverageTarget}</b><div style={{ fontSize: 12, opacity: .45 }}>COUVERTURE</div></div>
              </div>
              <div style={{ marginTop: 8, padding: 9, borderRadius: 10, background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.06)", fontSize: 12, lineHeight: 1.4, opacity: .7 }}><b>Prochain jalon :</b> {blockCoach.milestone}</div>
              {!!blockCoach.cycles.length && <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 8 }}>
                {blockCoach.cycles.map((cycle) => <div key={cycle.cycleNumber} style={{ padding: 8, borderRadius: 10, border: "1px solid rgba(255,255,255,.07)", background: "rgba(0,0,0,.12)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 12, opacity: .5 }}><span>CYCLE {cycle.cycleNumber}</span><span>{cycle.sessions}/4</span></div>
                  <div style={{ marginTop: 3, fontSize: 12, fontWeight: 950 }}>{Math.round(cycle.average)}<span style={{ fontSize: 12, opacity: .45 }}>/100</span></div>
                  <div style={{ marginTop: 2, fontSize: 12, opacity: .48 }}>{cycle.dominantLabel} • rég. {Math.round(cycle.consistency)}</div>
                </div>)}
              </div>}
            </div>

            {blockHandoff.justStartedNewBlock && blockHandoff.latest && <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: blockHandoff.latest.outcome === "rebuild" ? "1px solid rgba(255,184,76,.28)" : "1px solid rgba(80,255,174,.26)", background: blockHandoff.latest.outcome === "rebuild" ? "linear-gradient(135deg,rgba(255,184,76,.08),rgba(140,90,255,.035))" : "linear-gradient(135deg,rgba(80,255,174,.07),rgba(255,142,112,.04))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: blockHandoff.latest.outcome === "rebuild" ? "#ff9f8b" : "#8cffcb" }}>BILAN DE BLOC • {blockHandoff.latest.outcomeLabel}</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{blockHandoff.latest.headline}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .64 }}>{blockHandoff.latest.summary}</div>
                </div>
                <button type="button" onClick={() => prepareRecommendedSession(loadSummary.recommendedDurationMin, blockHandoff.recommendedFamily)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(80,255,174,.24)", background: "rgba(80,255,174,.07)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>OUVRIR LE BLOC {blockHandoff.nextBlockNumber} • {blockHandoff.recommendedLabel.toUpperCase()}</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10, textAlign: "center" }}>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{Math.round(blockHandoff.latest.average)}</b><div style={{ fontSize: 12, opacity: .45 }}>MOYENNE</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{Math.round(blockHandoff.latest.consistency)}</b><div style={{ fontSize: 12, opacity: .45 }}>RÉGULARITÉ</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockHandoff.latest.familyCoverage}/6</b><div style={{ fontSize: 12, opacity: .45 }}>COUVERTURE</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{blockHandoff.latest.bestScore ? Math.round(blockHandoff.latest.bestScore) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>MEILLEURE</div></div>
              </div>
              <div style={{ marginTop: 8, padding: 9, borderRadius: 10, background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.06)", fontSize: 12, lineHeight: 1.4, opacity: .72 }}><b>Passage au bloc {blockHandoff.nextBlockNumber} :</b> nouvelle cible {blockHandoff.targetAverage}/100 • priorité d’ouverture {blockHandoff.recommendedLabel}. Aucune donnée n’est remise à zéro : le nouveau bloc repart de la référence réellement atteinte.</div>
            </div>}

            <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: cycleCoach.onTrack ? "1px solid rgba(80,255,174,.22)" : "1px solid rgba(255,184,76,.24)", background: cycleCoach.onTrack ? "linear-gradient(135deg,rgba(80,255,174,.055),rgba(255,142,112,.035))" : "linear-gradient(135deg,rgba(255,184,76,.07),rgba(140,90,255,.035))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 250px" }}>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: cycleCoach.onTrack ? "#8cffcb" : "#ff9f8b" }}>CAP DE CYCLE AWENA • 4 SÉANCES</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{cycleCoach.headline}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .64 }}>{cycleCoach.summary}</div>
                </div>
                <button type="button" onClick={() => prepareRecommendedSession(loadSummary.recommendedDurationMin, cycleCoach.priority.family)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,142,112,.22)", background: "rgba(255,142,112,.07)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>TRAVAILLER {cycleCoach.priority.label.toUpperCase()}</button>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden", marginTop: 10 }}><div style={{ width: `${Math.max(2, cycleCoach.completionPct)}%`, height: "100%", background: "linear-gradient(90deg,#8cffcb,#ff9f8b,#8c5aff)" }} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10, textAlign: "center" }}>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{cycleCoach.completedSessions}/{cycleCoach.cycleSize}</b><div style={{ fontSize: 12, opacity: .45 }}>SÉANCES</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{cycleCoach.completedSessions ? Math.round(cycleCoach.currentAverage) : "—"}</b><div style={{ fontSize: 12, opacity: .45 }}>MOY. / {cycleCoach.targetAverage}</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{cycleCoach.focusCompleted}/{cycleCoach.focusTarget}</b><div style={{ fontSize: 12, opacity: .45 }}>FOCUS</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{cycleCoach.varietyCompleted}/{cycleCoach.varietyTarget}</b><div style={{ fontSize: 12, opacity: .45 }}>VARIÉTÉ</div></div>
              </div>
              <div style={{ marginTop: 8, display: "flex", gap: 7, flexWrap: "wrap", fontSize: 12, opacity: .56 }}>
                <span>Priorité : <b>{cycleCoach.priority.label}</b> ({cycleCoach.priority.reason})</span>
                <span>• Relais : <b>{cycleCoach.secondary.label}</b></span>
              </div>
            </div>
            </div>
</div></FloatingDetailSheet>}
            </>}

            {programPanel === "week" && <><HomeTile icon="week" label="CHARGE & CALENDRIER" onClick={()=>setDetailSheet("weeklyLoad")}/>{detailSheet === "weeklyLoad" && <FloatingDetailSheet title="CHARGE & CALENDRIER" icon="week" onClose={()=>setDetailSheet(null)}><div className="mssTrainingP26Advanced">
            <div style={{ marginTop: 8, padding: 13, borderRadius: 16, border: loadSummary.status === "recovery" || loadSummary.status === "high" ? "1px solid rgba(255,184,76,.28)" : "1px solid rgba(255,142,112,.20)", background: loadSummary.status === "recovery" || loadSummary.status === "high" ? "linear-gradient(135deg,rgba(255,184,76,.08),rgba(255,255,255,.02))" : "linear-gradient(135deg,rgba(255,142,112,.07),rgba(140,90,255,.035))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: loadSummary.status === "recovery" || loadSummary.status === "high" ? "#ff9f8b" : "#ff9f8b" }}>CHARGE & FORME</div>
                  <div style={{ marginTop: 4, fontSize: 13, fontWeight: 950 }}>{loadSummary.statusLabel}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .64 }}>{loadSummary.statusMessage} {loadSummary.recommendedAction}</div>
                </div>
                <div style={{ padding: "8px 10px", borderRadius: 11, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.035)", textAlign: "center" }}>
                  <div style={{ fontSize: 12, opacity: .5 }}>PROCHAINE DURÉE</div>
                  <b style={{ display: "block", marginTop: 2, fontSize: 17 }}>{loadSummary.recommendedDurationMin}<span style={{ fontSize: 12, opacity: .55 }}> MIN</span></b>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10, textAlign: "center" }}>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{loadSummary.last7Sessions}</b><div style={{ fontSize: 12, opacity: .45 }}>SÉANCES / 7J</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{loadSummary.last7Minutes}</b><div style={{ fontSize: 12, opacity: .45 }}>MINUTES / 7J</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12 }}>{loadSummary.activeDays7}</b><div style={{ fontSize: 12, opacity: .45 }}>JOURS ACTIFS</div></div>
                <div style={{ padding: 7, borderRadius: 9, background: "rgba(255,255,255,.03)" }}><b style={{ fontSize: 12, color: loadSummary.formDelta > 5 ? "#8cffcb" : loadSummary.formDelta < -5 ? "#ff9f8b" : "inherit" }}>{loadSummary.formSamples ? `${loadSummary.formDelta>0?"+":""}${Math.round(loadSummary.formDelta)}` : "À mesurer"}</b><div style={{ fontSize: 12, opacity: .45 }}>FORME</div></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4, marginTop: 10 }}>
                {loadSummary.calendar.map((day) => <div key={day.dayStart} title={`${day.sessions} séance(s) • ${day.minutes} min`} style={{ textAlign: "center", padding: "6px 2px", borderRadius: 8, border: day.sessions ? "1px solid rgba(255,142,112,.18)" : "1px solid rgba(255,255,255,.055)", background: day.sessions ? "rgba(255,142,112,.07)" : "rgba(255,255,255,.018)" }}>
                  <div style={{ fontSize: 12, opacity: .45 }}>{day.label}</div>
                  <div style={{ marginTop: 3, fontSize: 12, fontWeight: 950 }}>{day.sessions || "·"}</div>
                  <div style={{ marginTop: 1, fontSize: 12, opacity: .42 }}>{day.minutes ? `${day.minutes}m` : "—"}</div>
                </div>)}
              </div>
              <button type="button" onClick={() => prepareRecommendedSession(loadSummary.recommendedDurationMin, recommendedFamily)} style={{ width: "100%", marginTop: 9, padding: 9, borderRadius: 10, border: "1px solid rgba(255,142,112,.20)", background: "rgba(255,142,112,.06)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>PRÉPARER LA SÉANCE CONSEILLÉE • {loadSummary.recommendedDurationMin} MIN • {TRAINING_FAMILY_META[recommendedFamily].label.toUpperCase()}</button>
            </div>

            <div style={{ marginTop: 10, padding: 13, borderRadius: 16, border: "1px solid rgba(140,90,255,.22)", background: "linear-gradient(135deg,rgba(140,90,255,.08),rgba(255,142,112,.035))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 950, letterSpacing: 1, color: "#b99cff" }}>FIL CONDUCTEUR AWENA</div>
                  <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 950 }}>{weekCoachPlan.cadenceLabel}</div>
                  <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4, opacity: .62 }}>{weekCoachPlan.summary}</div>
                </div>
                {weekCoachPlan.nextSlot && <button type="button" onClick={() => prepareRecommendedSession(weekCoachPlan.nextSlot!.durationMin as 15 | 30 | 45, weekCoachPlan.nextSlot!.focusFamily)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(140,90,255,.28)", background: "rgba(140,90,255,.09)", color: "inherit", fontSize: 12, fontWeight: 950, cursor: "pointer" }}>PRÉPARER {weekCoachPlan.nextSlot.label}</button>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 5, marginTop: 10 }}>
                {weekCoachPlan.slots.map((slot) => <div key={slot.dayStart} title={`${slot.focusLabel}${slot.durationMin ? ` • ${slot.durationMin} min` : ""}`} style={{ minWidth: 0, padding: "7px 3px", borderRadius: 9, textAlign: "center", border: slot.state === "done" ? "1px solid rgba(80,255,174,.22)" : slot.state === "planned" ? "1px solid rgba(140,90,255,.24)" : "1px solid rgba(255,255,255,.055)", background: slot.state === "done" ? "rgba(80,255,174,.07)" : slot.state === "planned" ? "rgba(140,90,255,.07)" : "rgba(255,255,255,.018)" }}>
                  <div style={{ fontSize: 12, opacity: .48 }}>{slot.label}</div>
                  <div style={{ marginTop: 4, fontSize: 12, fontWeight: 950, color: slot.state === "done" ? "#8cffcb" : slot.state === "planned" ? "#b99cff" : "inherit" }}>{slot.state === "done" ? "✓" : slot.state === "planned" ? `${slot.durationMin}'` : "—"}</div>
                  <div style={{ marginTop: 3, fontSize: 12, opacity: .44, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{slot.state === "done" && slot.performanceScore != null ? `${Math.round(slot.performanceScore)}/100` : slot.focusLabel}</div>
                </div>)}
              </div>
            </div>
</div></FloatingDetailSheet>}
            </>}

            {programPanel === "library" && <div className="mssTrainingProgramP14">
              <div className="mssTrainingChoiceP14" role="group" aria-label="Type de programme">
                {([['guided','library','GUIDÉS'],['custom','today','SUR MESURE'],['favorites','records','FAVORIS']] as const).map(([id,icon,label])=><button type="button" key={id} aria-pressed={programSource===id} onClick={()=>{setProgramSource(id);setProgramId(id==='custom'?customProgram.id:id==='favorites'?(preferences.favoritePrograms[0]?.id||''):coachProgram.id);}}><HubGlyph name={icon} size={25}/>{label}</button>)}
              </div>
              {programSource==='custom'?<div className="mssTrainingProgramFieldsP14">
                <label>DURÉE<div className="mssTrainingChoiceP14">{([15,30,45] as const).map(n=><button type="button" key={n} aria-pressed={customDuration===n} onClick={()=>{setCustomDuration(n);setProgramId(`custom_${n}_${customFocus}_${customIntensity}`);}}>{n} min</button>)}</div></label>
                <label>COMPÉTENCE<select value={customFocus} onChange={e=>{const v=e.target.value as typeof customFocus;setCustomFocus(v);setProgramId(`custom_${customDuration}_${v}_${customIntensity}`);}}><option value="balanced">Équilibré</option>{familyOrder.map(id=><option key={id} value={id}>{TRAINING_FAMILY_META[id].label}</option>)}</select></label>
                <label>INTENSITÉ<div className="mssTrainingChoiceP14">{(['accessible','standard','intense'] as const).map(v=><button key={v} type="button" aria-pressed={customIntensity===v} onClick={()=>{setCustomIntensity(v);setProgramId(`custom_${customDuration}_${customFocus}_${v}`);}}>{v}</button>)}</div></label>
              </div>:<div className="mssTrainingProgramFieldsP14"><label>{programSource==='favorites'?'MES FAVORIS':'CHOISIR UN PROGRAMME'}<select value={programSource==='guided'?selectedProgram.id:programId} onChange={e=>setProgramId(e.target.value)}>{programSource==='favorites'&&!preferences.favoritePrograms.length&&<option value="">Aucun favori</option>}{(programSource==='favorites'?preferences.favoritePrograms:programs.filter(p=>!favoriteProgramIds.has(p.id)||p.id===coachProgram.id||TRAINING_PROGRAMS.some(x=>x.id===p.id))).map(p=><option key={p.id} value={p.id}>{p.title} · {p.durationMin} min</option>)}</select></label></div>}
              {(programSource!=='favorites'||preferences.favoritePrograms.some(p=>p.id===programId))&&(()=>{const saved=preferences.favoritePrograms.find(p=>p.id===programId);const shown=programSource==='custom'?customProgram:programSource==='favorites'&&saved?{...saved,exerciseIds:sanitizeTrainingProgramIds(saved.exerciseIds)}:selectedProgram;return <div className="mssTrainingProgramPreviewP14"><div><small>PROGRAMME SÉLECTIONNÉ</small><h2>{shown.title}</h2><span>{shown.durationMin} min · {shown.exerciseIds.length} exercices</span><small>{shown.level==='Coach'||programSource==='custom'?'Adapté au niveau':shown.level==='Évaluation'?'Test standardisé':'Parcours fixe'}</small></div><details><summary>Voir les exercices</summary><ol>{shown.exerciseIds.map((id,i)=><li key={`${id}-${i}`}>{TRAINING_EXERCISE_CATALOG.find(e=>e.id===id)?.title||id}</li>)}</ol></details><button className="mssTrainingIconButton" type="button" onClick={()=>{toggleProgramFavorite(shown);if(programSource==='custom')setProgramSource('favorites');else if(programSource==='favorites'){const next=preferences.favoritePrograms.find(p=>p.id!==shown.id);setProgramId(next?.id||'');}}}>{favoriteProgramIds.has(shown.id)?'★ RETIRER DES FAVORIS':'☆ ENREGISTRER'}</button><button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length||!shown.exerciseIds.length} onClick={()=>startProgram(shown)}>{programDraft?'GÉRER LA SÉANCE EN COURS':'LANCER LE PROGRAMME'}<span>›</span></button></div>})()}
            </div>}
          </div>}

          {tab === "exercises" && <div className="mssTrainingExercisesView" data-exercise-panel={exercisePanel} data-exercise-detail={detailExercise ? "1" : "0"} style={{ minHeight: 0 }}>
            {detailExercise ? <TrainingExerciseDetail exercise={detailExercise} summary={detailSessionSummary} progression={detailExerciseProgression || undefined} resumeAvailable={detailExerciseResumeAvailable} resumeLabel={detailExerciseResumeLabel} isFavorite={favoriteExerciseIds.has(detailExercise.id)} onToggleFavorite={() => toggleExerciseFavorite(detailExercise.id)} onBack={() => setExerciseDetailId(null)} onStart={() => onStart({ exerciseId: detailExercise.id, family: detailExercise.family, sessionKind: "exercise", returnExerciseDetailId: detailExercise.id, ...accountParticipantConfig })} onResume={() => { const draft = loadTrainingExerciseDraft(detailExercise.id, accountParticipantId || null); if (!draft) return; onStart({ exerciseId: detailExercise.id, family: detailExercise.family, sessionKind: "exercise", returnExerciseDetailId: detailExercise.id, resumeExerciseDraft: draft, ...accountParticipantConfig }); }} onRestart={() => { clearTrainingExerciseDraft(detailExercise.id, accountParticipantId || null); onStart({ exerciseId: detailExercise.id, family: detailExercise.family, sessionKind: "exercise", returnExerciseDetailId: detailExercise.id, ...accountParticipantConfig }); }} /> : <>
            <CompactIconNav items={[
              { id: "path", label: "PARCOURS", icon: "progress", status: `NIV. ${skillPath.currentLevel}/5` },
              { id: "catalog", label: "CATALOGUE", icon: "exercises", status: `${unifiedCatalogItems.length} EX.` },
              { id: "challenge", label: "CHALLENGE", icon: "bull", status: `${CHALLENGE_TRAINING_ALL.length} EX.` },
              { id: "technique", label: "TECHNIQUE", icon: "skills", status: `${techniqueItems.length}` },
              { id: "favorites", label: "FAVORIS", icon: "library", status: `${favoriteExercises.length}` },
            ]} activeId={exercisePanel} onChange={(id) => setExercisePanel(id as ExercisePanel)} />

            {(exercisePanel === "catalog" || exercisePanel === "path") && <label className="mssTrainingFamilyP13"><HubGlyph name={family} size={24}/><span>COMPÉTENCE</span><select aria-label="Compétence" value={family} onChange={e=>setFamily(e.target.value as TrainingExerciseFamily)}>{familyOrder.map(id=><option key={id} value={id}>{TRAINING_FAMILY_META[id].label}</option>)}</select></label>}
            {exercisePanel === "challenge" && <button className="mssTrainingSkillLinkP18" type="button" disabled={!accountParticipantId||!onCustomizeChallenge} onClick={()=>onCustomizeChallenge?.('spider-solo',accountParticipantId)}><span>🕷</span><span><small>CHECKOUT · COMBO</small><b>SPIDER · 3 DÉFIS SOLO</b></span><span>›</span></button>}
            {exercisePanel === "challenge" && <TrainingChallengeCatalog participantId={accountParticipantId} sessions={challengeSessions} canStart={Boolean(accountParticipantId && onOpenChallenge)} onStart={launchChallengeExercise} onResume={resumeChallengeExercise} onCustomize={customizeChallengeExercise} />}

            {exercisePanel === "path" && <div className="mssTrainingPathP19">
              <div className="mssTrainingHomeHero"><small>PALIER CONSEILLÉ · {skillPath.label}</small><strong className="mssTrainingBigValue">{skillPath.currentLevel}/5</strong><small>{skillPath.sessions ? `${skillPath.sessions} séances mesurées` : "Première référence à établir"}</small></div>
              <div className="mssTrainingPathStepsP19" aria-label="Paliers du parcours">{skillPath.steps.map(step=><button key={step.level} type="button" disabled={!step.unlocked||!step.exercise} aria-current={step.level===skillPath.currentLevel?"step":undefined} onClick={()=>step.exercise&&openExerciseDetail(step.exercise.id)}><strong>{step.level}</strong><small>{step.label}</small></button>)}</div>
              <button className="mssTrainingSkillLinkP18" type="button" onClick={()=>openExerciseDetail(skillPath.recommendedExercise.id)}><HubGlyph name={family} size={28}/><span><small>EXERCICE CONSEILLÉ</small><b>{skillPath.recommendedExercise.title}</b></span><span>›</span></button>
              <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="records" size={24}/> TEST DE NIVEAU <span>{skillCertification.statusLabel}</span></summary><p>{skillCertification.body}</p><p className="mssTrainingP27Note">Tests validés : {skillCertification.validatedLevels.length?skillCertification.validatedLevels.join(", "):"aucun"}</p><div className="mssTrainingHomeMetrics">{[["CERTIFIÉ",skillCertification.validatedLevels.length?`${skillCertification.certifiedLevel}/5`:"—"],["PROCHAIN TEST",`${skillCertification.targetLevel}/5`],["SEUIL",`${skillCertification.requiredScore}/100`]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>{skillCertification.status === "ready" && <button type="button" className="mssTrainingPrimaryAction" disabled={!resolved.length} onClick={startCertification}>LANCER LE TEST</button>}</details>
            </div>}

            {exercisePanel === "catalog" && <div className="mssTrainingCatalogP13">
              <div className="mssTrainingCatalogToolsP13"><input aria-label="Rechercher un exercice" placeholder="Toutes compétences : D16, bull…" value={catalogSearch} onChange={e=>setCatalogSearch(e.target.value)}/><button type="button" className="mssTrainingIconButton" onClick={()=>setCatalogFiltersOpen(v=>!v)} aria-expanded={catalogFiltersOpen}><HubGlyph name="skills" size={20}/> FILTRES</button></div>
              {catalogFiltersOpen && <div className="mssTrainingCatalogFiltersP13"><select aria-label="Tri" value={catalogSort} onChange={e=>setCatalogSort(e.target.value as CatalogSort)}><option value="smart">Conseillés</option><option value="name">Nom</option><option value="difficulty">Difficulté</option><option value="level">Niveau</option></select><select aria-label="Progression" value={catalogProgressFilter} onChange={e=>setCatalogProgressFilter(e.target.value as CatalogProgressFilter)}><option value="all">Tous</option><option value="new">À découvrir</option><option value="in_progress">En cours</option><option value="mastered">Maîtrisés</option></select><GameDifficultyFilter compact levels={[1,2,3,4,5]} value={difficultyFilter} onChange={v=>setDifficultyFilter(v as 0|1|2|3|4|5)} label="Difficulté"/></div>}
              <small>{visibleCatalogItems.length} exercices · {catalogSearch.trim()?"Toutes compétences":TRAINING_FAMILY_META[family].label}</small>
              <div className="mssTrainingCatalogRowsP13">{visibleCatalogItems.slice(Math.min(catalogPage,Math.max(0,Math.ceil(visibleCatalogItems.length/catalogPageSize)-1))*catalogPageSize,Math.min(catalogPage,Math.max(0,Math.ceil(visibleCatalogItems.length/catalogPageSize)-1))*catalogPageSize+catalogPageSize).map(item=><TrainingExerciseListRow key={item.key} title={item.title} description={item.subtitle} icon={item.family} level={Math.max(1,Math.min(5,Number(item.difficulty)||2)) as 1|2|3|4|5} status={item.personal.mastered?"Maîtrisé":item.personal.level>0?`Niveau ${item.personal.level}/5`:"À découvrir"} onClick={()=>openExerciseDetail(item.exerciseId)}/>)}</div>
              {!visibleCatalogItems.length && <button className="mssTrainingIconButton" onClick={()=>{setCatalogSearch("");setDifficultyFilter(0);setCatalogProgressFilter("all");}}>RÉINITIALISER LES FILTRES</button>}
              {visibleCatalogItems.length>catalogPageSize && <div className="mssTrainingPagerP13"><button aria-label="Page précédente des exercices" disabled={catalogPage===0} onClick={()=>setCatalogPage(p=>Math.max(0,p-1))}>‹</button><strong>{Math.min(catalogPage+1,Math.ceil(visibleCatalogItems.length/catalogPageSize))} / {Math.ceil(visibleCatalogItems.length/catalogPageSize)}</strong><button aria-label="Page suivante des exercices" disabled={(catalogPage+1)*catalogPageSize>=visibleCatalogItems.length} onClick={()=>setCatalogPage(p=>p+1)}>›</button></div>}
            </div>}
            {exercisePanel === "catalog" && viewMode === "complete" && <details className="mssTrainingAdvancedP14"><summary>Plan du jour et analyses avancées</summary>
              {dailyQueueItems.length && viewMode === "complete" ? <div style={{ marginTop: 10, padding: 11, borderRadius: 14, border: "1px solid rgba(255,142,112,.18)", background: "linear-gradient(145deg,rgba(255,142,112,.055),rgba(80,255,174,.02))" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: .9, color: "#ff9f8b" }}>MA SÉANCE DU JOUR</div><div style={{ marginTop: 3, fontSize: 9, opacity: .54 }}>3 exercices maximum • avance à ton rythme • reprise possible.</div></div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}><span style={{ padding: "5px 8px", borderRadius: 999, border: "1px solid rgba(80,255,174,.18)", background: "rgba(80,255,174,.055)", color: "#8cffcb", fontSize: 7.5, fontWeight: 950 }}>{dailyQueueSummary.done}/{dailyQueueSummary.total} FAITS</span><button type="button" onClick={rebuildDailyQueue} title="Reconstruire la séance" aria-label="Reconstruire la séance" style={{ width: 30, height: 30, borderRadius: 9, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.025)", color: "inherit", cursor: "pointer", fontSize: 14 }}>↻</button></div>
                </div>
                <div style={{ marginTop: 9, height: 5, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.055)" }}><div style={{ width: `${dailyQueueSummary.progressPct}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg,rgba(255,142,112,.9),rgba(80,255,174,.9))", transition: "width .18s ease" }} /></div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  <MetricChip icon="progress" label="PROGRESSION" value={`${dailyQueueSummary.progressPct}%`} tone="cyan" />
                  <MetricChip icon="skills" label="MOYENNE DU JOUR" value={dailyQueueSummary.done ? `${dailyQueueSummary.averageScore}/100` : "—"} tone="purple" />
                  <MetricChip icon="records" label="MEILLEUR DU JOUR" value={dailyQueueSummary.done ? `${dailyQueueSummary.bestScore}/100` : "—"} tone="gold" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,210px),1fr))", gap: 7, marginTop: 9 }}>
                  {dailyQueueItems.map(({ exercise, personal, done, today }, index) => <div key={exercise.id} style={{ minWidth: 0, padding: 10, borderRadius: 11, border: done ? "1px solid rgba(80,255,174,.22)" : index === 0 ? "1px solid rgba(255,142,112,.25)" : "1px solid rgba(255,255,255,.07)", background: done ? "rgba(80,255,174,.045)" : "rgba(255,255,255,.018)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 24, height: 24, borderRadius: 8, display: "grid", placeItems: "center", background: done ? "rgba(80,255,174,.10)" : "rgba(255,142,112,.08)", color: done ? "#8cffcb" : "#ff9f8b", fontSize: 10, fontWeight: 950 }}>{done ? "✓" : index + 1}</span><button type="button" onClick={() => openExerciseDetail(exercise.id)} style={{ minWidth: 0, flex: 1, border: "none", background: "transparent", color: "inherit", padding: 0, textAlign: "left", cursor: "pointer" }}><b style={{ display: "block", fontSize: 9.4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{exercise.title}</b><span style={{ display: "block", marginTop: 3, fontSize: 7.6, opacity: .5 }}>{TRAINING_FAMILY_META[exercise.family].label} • NIV. {personal.level}/5</span>{today ? <span style={{ display: "block", marginTop: 4, fontSize: 7.3, fontWeight: 900, color: today.latestPassed ? "#8cffcb" : "#ff9f8b" }}>Aujourd'hui : {Math.round(today.latestScore)}/100{today.attempts > 1 ? ` • ${today.attempts} essais` : ""}</span> : null}</button><button type="button" disabled={done} onClick={() => replaceDailyQueueItem(exercise.id)} title="Remplacer cet exercice" aria-label={`Remplacer ${exercise.title}`} style={{ width: 27, height: 27, borderRadius: 8, border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.02)", color: "inherit", opacity: done ? .25 : .55, cursor: done ? "default" : "pointer" }}>↻</button></div>
                    <button type="button" onClick={() => openExerciseDetail(exercise.id)} style={{ width: "100%", marginTop: 8, padding: "7px 8px", borderRadius: 9, border: done ? "1px solid rgba(80,255,174,.18)" : "1px solid rgba(255,142,112,.16)", background: done ? "rgba(80,255,174,.05)" : "rgba(255,142,112,.045)", color: done ? "#8cffcb" : "inherit", fontSize: 7.7, fontWeight: 950, cursor: "pointer" }}>{done ? `VOIR LE RÉSULTAT${today && today.bestScore > today.latestScore ? ` • RECORD ${Math.round(today.bestScore)}` : ""}` : "OUVRIR LA FICHE"}</button>
                  </div>)}
                </div>
              </div> : null}
              <div style={{ marginTop: 10, padding: 11, borderRadius: 14, border: "1px solid rgba(255,255,255,.075)", background: "rgba(255,255,255,.018)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: .9, color: "#ffd1c4" }}>RYTHME 7 JOURS</div><div style={{ marginTop: 3, fontSize: 8.5, opacity: .5 }}>Ta régularité récente, sans alourdir le suivi.</div></div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <MetricChip icon="week" label="JOURS ACTIFS" value={`${dailyReview.activeDays}/7`} tone="cyan" />
                    <MetricChip icon="progress" label="MOY. SEMAINE" value={dailyReview.weekAverage ? `${dailyReview.weekAverage}/100` : "—"} tone="purple" />
                    <MetricChip icon="records" label="ESSAIS" value={`${dailyReview.totalAttempts}`} tone="gold" />
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 5, marginTop: 9 }}>
                  {dailyReview.days.map((day) => {
                    const active = day.attempts > 0;
                    const isToday = day.dateKey === todayKey;
                    return <div key={day.dateKey} title={active ? `${day.exercises} exercice(s) • ${day.attempts} essai(s) • moyenne ${day.averageScore}/100` : "Aucune séance"} style={{ minWidth: 0, padding: "7px 3px", borderRadius: 9, textAlign: "center", border: isToday ? "1px solid rgba(255,142,112,.28)" : active ? "1px solid rgba(80,255,174,.16)" : "1px solid rgba(255,255,255,.05)", background: isToday ? "rgba(255,142,112,.055)" : active ? "rgba(80,255,174,.035)" : "rgba(255,255,255,.012)" }}>
                      <div style={{ fontSize: 6.8, fontWeight: 950, opacity: isToday ? .9 : .5 }}>{day.label}</div>
                      <div style={{ marginTop: 4, fontSize: 9, fontWeight: 950, color: active ? "#8cffcb" : "rgba(255,255,255,.24)" }}>{active ? day.averageScore : "—"}</div>
                      <div style={{ marginTop: 2, fontSize: 6.2, opacity: .35 }}>{active ? `${day.exercises} ex.` : "repos"}</div>
                    </div>;
                  })}
                </div>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 8, fontSize: 7.4 }}>
                  <span style={{ padding: "5px 7px", borderRadius: 8, background: "rgba(255,255,255,.025)", opacity: .72 }}>Aujourd'hui {dailyReview.today.attempts ? `${dailyReview.today.averageScore}/100` : "—"}</span>
                  <span style={{ padding: "5px 7px", borderRadius: 8, background: "rgba(255,255,255,.025)", opacity: .72 }}>Hier {dailyReview.yesterday.attempts ? `${dailyReview.yesterday.averageScore}/100` : "—"}</span>
                  <span style={{ padding: "5px 7px", borderRadius: 8, background: "rgba(255,255,255,.025)", color: dailyReview.deltaVsPreviousWeek === null ? "inherit" : dailyReview.deltaVsPreviousWeek >= 0 ? "#8cffcb" : "#ff9f8b", opacity: .82 }}>Vs semaine préc. {dailyReview.deltaVsPreviousWeek === null ? "—" : `${dailyReview.deltaVsPreviousWeek >= 0 ? "+" : ""}${dailyReview.deltaVsPreviousWeek} pts`}</span>
                  {dailyReview.deltaVsYesterday !== null ? <span style={{ padding: "5px 7px", borderRadius: 8, background: "rgba(255,255,255,.025)", color: dailyReview.deltaVsYesterday >= 0 ? "#8cffcb" : "#ff9f8b", opacity: .82 }}>Vs hier {dailyReview.deltaVsYesterday >= 0 ? "+" : ""}{dailyReview.deltaVsYesterday} pts</span> : null}
                </div>
              </div>
              <div style={{ marginTop: 10, padding: 12, borderRadius: 14, border: "1px solid rgba(80,255,174,.14)", background: "rgba(80,255,174,.025)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: .9, color: "#8cffcb" }}>TENDANCE COMPÉTENCES · 14 JOURS</div><div style={{ marginTop: 3, fontSize: 8.5, opacity: .5 }}>Repère les progrès, les plateaux et la compétence à renforcer maintenant.</div></div>
                  <span style={{ padding: "5px 8px", borderRadius: 9, border: "1px solid rgba(255,159,139,.18)", background: "rgba(255,159,139,.045)", fontSize: 7.4, fontWeight: 950, color: "#ff9f8b" }}>PRIORITÉ · {TRAINING_FAMILY_META[skillTrend.priorityFamily].label.toUpperCase()}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 6, marginTop: 9 }}>
                  {skillTrend.rows.map((row) => {
                    const meta = TRAINING_FAMILY_META[row.family];
                    const statusLabel = row.status === "progress" ? "EN PROGRÈS" : row.status === "decline" ? "À RELANCER" : row.status === "new" ? "À DÉCOUVRIR" : row.status === "insufficient" ? "À MESURER" : "STABLE";
                    const statusColor = row.status === "progress" ? "#8cffcb" : row.status === "decline" ? "#ff9f8b" : row.status === "new" ? "#ffd1c4" : "rgba(255,255,255,.55)";
                    return <button key={row.family} type="button" onClick={() => { setFamily(row.family); setCatalogProgressFilter("all"); setCatalogSearch(""); }} style={{ textAlign: "left", padding: 9, borderRadius: 10, border: row.family === skillTrend.priorityFamily ? "1px solid rgba(255,159,139,.24)" : "1px solid rgba(255,255,255,.06)", background: row.family === skillTrend.priorityFamily ? "rgba(255,159,139,.04)" : "rgba(255,255,255,.015)", color: "inherit", cursor: "pointer" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}><b style={{ fontSize: 8.5 }}>{meta.label}</b><span style={{ fontSize: 6.8, fontWeight: 950, color: statusColor }}>{statusLabel}</span></div>
                      <div style={{ marginTop: 5, display: "flex", alignItems: "baseline", gap: 5 }}><span style={{ fontSize: 13, fontWeight: 950 }}>{row.attempts ? row.currentAverage : "—"}</span><span style={{ fontSize: 6.8, opacity: .4 }}>/100</span>{row.delta !== null ? <span style={{ marginLeft: "auto", fontSize: 7.2, fontWeight: 950, color: row.delta >= 0 ? "#8cffcb" : "#ff9f8b" }}>{row.delta >= 0 ? "+" : ""}{row.delta}</span> : null}</div>
                      <div style={{ marginTop: 3, fontSize: 6.8, opacity: .38 }}>{row.attempts ? `${row.attempts} essai${row.attempts > 1 ? "s" : ""} sur 14 j` : "Pas encore de donnée récente"}</div>
                    </button>;
                  })}
                </div>
                <div style={{ marginTop: 7, fontSize: 7.2, opacity: .5 }}>Point fort actuel : <b style={{ color: "#8cffcb" }}>{TRAINING_FAMILY_META[skillTrend.strongestFamily].label}</b> · {skillTrend.activeFamilies}/6 compétences actives sur la période.</div>
              </div>
              {priorityActionPlan.items.length ? <div style={{ marginTop: 10, padding: 12, borderRadius: 14, border: "1px solid rgba(255,159,139,.18)", background: "linear-gradient(145deg,rgba(255,159,139,.05),rgba(255,184,76,.02))" }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                    <div style={{ fontSize: 8, fontWeight: 950, letterSpacing: .9, color: "#ff9f8b" }}>PLAN CIBLÉ · {TRAINING_FAMILY_META[priorityActionPlan.family].label.toUpperCase()}</div>
                    <div style={{ marginTop: 4, fontSize: 10.5, fontWeight: 950 }}>{priorityActionPlan.headline}</div>
                    <div style={{ marginTop: 3, fontSize: 8.2, opacity: .5 }}>3 étapes maximum • ouvre chaque fiche avant de jouer • le plan reste entièrement modifiable.</div>
                  </div>
                  <button type="button" onClick={usePriorityPlanAsDailyQueue} style={{ padding: "7px 9px", borderRadius: 9, border: "1px solid rgba(255,159,139,.26)", background: "rgba(255,159,139,.06)", color: "inherit", fontSize: 7.4, fontWeight: 950, cursor: "pointer" }}>UTILISER COMME SÉANCE DU JOUR</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 7, marginTop: 9 }}>
                  {priorityActionPlan.items.map(({ exercise, personal }, index) => {
                    const stepLabel = index === 0 ? "1 · REPRENDRE" : index === 1 ? "2 · CONSOLIDER" : "3 · VALIDER";
                    return <button key={exercise.id} type="button" onClick={() => openExerciseDetail(exercise.id)} style={{ minWidth: 0, textAlign: "left", padding: 10, borderRadius: 11, border: index === 0 ? "1px solid rgba(255,159,139,.24)" : "1px solid rgba(255,255,255,.07)", background: index === 0 ? "rgba(255,159,139,.045)" : "rgba(255,255,255,.016)", color: "inherit", cursor: "pointer" }}>
                      <div style={{ fontSize: 6.9, fontWeight: 950, letterSpacing: .6, color: index === 2 ? "#8cffcb" : "#ff9f8b" }}>{stepLabel}</div>
                      <div style={{ marginTop: 4, display: "flex", justifyContent: "space-between", gap: 7, alignItems: "center" }}><b style={{ minWidth: 0, fontSize: 9, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{exercise.title}</b><span style={{ flex: "0 0 auto", fontSize: 7, fontWeight: 950, color: "#b99cff" }}>NIV. {personal.level}/5</span></div>
                      <div style={{ marginTop: 4 }}><GameDifficultyStars level={exercise.difficulty} compact /></div>
                      <div style={{ marginTop: 4, fontSize: 7.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: personal.level > 0 ? "rgba(255,255,255,.62)" : "#ffd1c4" }}>{personal.level > 0 ? personal.nextObjective : "Créer une première référence"}</div>
                    </button>;
                  })}
                </div>
              </div> : null}
              <div style={{ marginTop: 10, padding: 12, borderRadius: 14, border: "1px solid rgba(185,156,255,.16)", background: "linear-gradient(180deg,rgba(140,90,255,.055),rgba(255,142,112,.025))" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: .9, color: "#b99cff" }}>À TRAVAILLER MAINTENANT</div><div style={{ marginTop: 3, fontSize: 9, opacity: .54 }}>Priorité à tes exercices en cours, à ta compétence cible et aux prochains paliers.</div></div>
                  <span style={{ padding: "5px 8px", borderRadius: 9, border: "1px solid rgba(255,142,112,.14)", background: "rgba(255,142,112,.045)", fontSize: 7.4, fontWeight: 950, color: "#ffd1c4" }}>{TRAINING_FAMILY_META[recommendedFamily].label.toUpperCase()}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 7, marginTop: 9 }}>
                  {focusNowItems.map(({ exercise, personal }, index) => <button key={exercise.id} type="button" onClick={() => openExerciseDetail(exercise.id)} style={{ minWidth: 0, textAlign: "left", padding: 10, borderRadius: 11, border: index === 0 ? "1px solid rgba(255,159,139,.28)" : "1px solid rgba(255,255,255,.07)", background: index === 0 ? "rgba(255,159,139,.055)" : "rgba(255,255,255,.018)", color: "inherit", cursor: "pointer" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}><b style={{ minWidth: 0, fontSize: 9.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{exercise.title}</b><span style={{ flex: "0 0 auto", fontSize: 7.2, fontWeight: 950, color: personal.level > 0 ? "#b99cff" : "rgba(255,255,255,.48)" }}>NIV. {personal.level}/5</span></div>
                    <div style={{ marginTop: 4, fontSize: 7.7, opacity: .52 }}>{TRAINING_FAMILY_META[exercise.family].label} <GameDifficultyStars level={exercise.difficulty} compact /></div>
                    <div style={{ marginTop: 5, fontSize: 7.5, color: index === 0 ? "#ff9f8b" : "rgba(255,255,255,.48)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{personal.level > 0 ? personal.nextObjective : "Découvrir cet exercice"}</div>
                  </button>)}
                </div>
              </div>
            </details>}

            {exercisePanel === "technique" && <>
              <div style={{ marginTop: 10, paddingBottom: 9, borderBottom: "1px solid rgba(255,255,255,.07)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                  <div><div style={{ fontSize: 12, fontWeight: 950 }}>Technique de lancer</div><div style={{ marginTop: 2, fontSize: 9.2, opacity: .5 }}>Posture, geste et routine.</div></div>
                  <MetricChip icon="coach" label="FICHES" value={`${techniqueItems.length}`} tone="green" />
                </div>
                <CompactIconNav items={techniqueTracks.map((row) => ({ id: row.track, label: row.shortLabel.toUpperCase(), icon: TRAINING_TECHNIQUE_TRACK_META[row.track].icon, status: `${row.total} fiches` }))} activeId={techniqueTrack} onChange={(id) => setTechniqueTrack(id as TrainingTechniqueTrack)} tone="green" />
              </div>
              {selectedTechniqueTrack && <div style={{ marginTop: 8, padding: 11, borderRadius: 14, border: "1px solid rgba(255,255,255,.065)", background: "rgba(255,255,255,.018)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 28, height: 28, borderRadius: 10, display: "grid", placeItems: "center", color: "#8cffcb", background: "rgba(80,255,174,.08)", border: "1px solid rgba(80,255,174,.14)" }}><HubGlyph name={selectedTechniqueTrack.icon} size={15} /></span>
                  <div style={{ minWidth: 0 }}><div style={{ fontSize: 8.3, fontWeight: 950 }}>{selectedTechniqueTrack.label}</div><div style={{ marginTop: 2, fontSize: 8.8, lineHeight: 1.35, opacity: .5 }}>{selectedTechniqueTrack.description}</div></div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 6, marginTop: 9 }}>
                  {selectedTechniqueTrack.items.map((item) => <button type="button" onClick={() => openExerciseDetail(item.id)} key={item.id} style={{ padding: 9, borderRadius: 11, border: "1px solid rgba(80,255,174,.10)", background: "rgba(255,255,255,.018)", color: "inherit", cursor: "pointer", textAlign: "left" }}>
                    <div style={{ display: "flex", gap: 7, alignItems: "center" }}><span style={{ width: 24, height: 24, borderRadius: 8, display: "grid", placeItems: "center", background: "rgba(80,255,174,.06)", color: "#8cffcb" }}><HubGlyph name="coach" size={12} /></span><b style={{ minWidth: 0, flex: 1, fontSize: 8.1, lineHeight: 1.2 }}>{item.title}</b><HubGlyph name="diagnosis" size={12}/></div>
                  </button>)}
                </div>
              </div>}
            </>}

            {exercisePanel === "favorites" && <div className="mssTrainingCatalogP13 mssTrainingP28Favorites">
              <div className="mssTrainingP28SectionTitle"><HubGlyph name="library" size={26}/><b>MES FAVORIS</b><strong>{favoriteExercises.length}</strong></div>
              {hasLegacyTrainingLabPreferences(accountParticipantId)&&<button type="button" className="mssTrainingIconButton" onClick={()=>{if(window.confirm("Importer les anciens favoris de cet appareil dans ce profil ? Leur propriétaire n’a pas été enregistré. Les objectifs existants sont conservés ; les anciens objectifs ne sont repris que si ce profil n’a pas encore de réglages."))setPreferences(importLegacyTrainingLabPreferences(accountParticipantId));}}>IMPORTER LES ANCIENS FAVORIS</button>}
              {!favoriteExercises.length?<p className="mssTrainingP28Empty">Ajoute un exercice aux favoris depuis sa fiche.</p>:<div className="mssTrainingCatalogRowsP13">{favoriteExercises.slice(Math.min(favoritePage,Math.max(0,Math.ceil(favoriteExercises.length/5)-1))*5,Math.min(favoritePage,Math.max(0,Math.ceil(favoriteExercises.length/5)-1))*5+5).map(favorite=>{if(!favorite)return null;const personal=exerciseProgressionById.get(favorite.id);return <TrainingExerciseListRow key={favorite.id} title={favorite.title} description={favorite.subtitle} icon={favorite.family} level={favorite.difficulty} status={personal?.mastered?"Maîtrisé":personal?.level?`Niveau ${personal.level}/5`:"À découvrir"} onClick={()=>openExerciseDetail(favorite.id)}/>;})}</div>}
              {favoriteExercises.length>5&&<div className="mssTrainingPagerP13"><button type="button" aria-label="Page précédente" disabled={favoritePage===0} onClick={()=>setFavoritePage(p=>Math.max(0,Math.min(p,Math.ceil(favoriteExercises.length/5)-1)-1))}>‹</button><strong>{Math.min(favoritePage+1,Math.ceil(favoriteExercises.length/5))} / {Math.ceil(favoriteExercises.length/5)}</strong><button type="button" aria-label="Page suivante" disabled={(favoritePage+1)*5>=favoriteExercises.length} onClick={()=>setFavoritePage(p=>p+1)}>›</button></div>}
              <button type="button" className="mssTrainingIconButton" onClick={()=>setExercisePanel("catalog")}>OUVRIR LE CATALOGUE</button>
            </div>}

            </>}
          </div>}

          {tab === "diagnosis" && viewMode === "essential" && <div className="mssTrainingSimplePanel"><div className="mssTrainingHomeHero"><small>INDICE DES COMPÉTENCES</small><strong className="mssTrainingBigValue">{diagnosticBoard.totalSessions ? `${Math.round(diagnosticBoard.overallScore)}/100` : "À mesurer"}</strong><small>{diagnosticBoard.coverage}% des compétences mesurées · fiabilité {diagnosticBoard.confidence.toLowerCase()}</small></div><div className="mssTrainingHomeTiles">{diagnosis.map(row=><HomeTile key={row.family} icon={row.family} label={row.label} sub={row.sessions?`${Math.round(row.recentScore)}/100${row.evidence === "provisional" ? " · provisoire" : ""}`:"Non mesuré"} onClick={()=>{setDiagnosisFamily(row.family);setDetailSheet("skillDetail");}}/>)}</div><div className="mssTrainingP16LevelActions"><button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length} onClick={()=>setDetailSheet("assessment")}><HubGlyph name="diagnosis" size={22}/> BILAN</button><button className="mssTrainingPrimaryAction" type="button" disabled={!resolved.length} onClick={()=>setDetailSheet("targets")}><HubGlyph name="precision" size={22}/> CIBLES</button></div></div>}
          {tab === "diagnosis" && isCompleteView() && <div className="mssTrainingP17Advanced" style={{ minHeight: TRAINING_CENTER_MIN_HEIGHT }}>
            {viewMode === "complete" && <CompactIconNav items={diagnosisPanels.map((item) => ({ ...item, status: item.id === "overview" ? `${Math.round(diagnosticBoard.overallScore)}/100` : item.id === "skill" ? TRAINING_FAMILY_META[diagnosisFamily].label.toUpperCase() : `${diagnosticBoard.reachedGoals}/6 ATTEINTS` }))} activeId={diagnosisPanel} onChange={(id) => setDiagnosisPanel(id as DiagnosisPanel)} />}

            {diagnosisPanel === "overview" && <>
              <div style={{ marginTop: 9, padding: 13, borderRadius: 15, border: "1px solid rgba(255,142,112,.20)", background: "linear-gradient(135deg,rgba(255,142,112,.065),rgba(140,90,255,.035))" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                  <div style={{ minWidth: 200, flex: 1 }}><div style={{ fontSize: 8.5, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>DIAGNOSTIC AWENA</div><div style={{ marginTop: 3, fontSize: 13, fontWeight: 950 }}>Priorité • {diagnosticBoard.priorityLabel}</div><div style={{ marginTop: 4, fontSize: 8.5, lineHeight: 1.4, opacity: .56 }}>{prescription.body}</div></div>
                  <button type="button" onClick={() => { prepareRecommendedSession(actionCoach.durationMin, diagnosticBoard.priorityFamily); setTab("program"); setProgramPanel("library"); }} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,142,112,.30)", background: "rgba(255,142,112,.09)", color: "inherit", fontSize: 8, fontWeight: 950, cursor: "pointer" }}>PRÉPARER LA SÉANCE</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10 }}>
                  {[
                    ["NIVEAU", Math.round(diagnosticBoard.overallScore)],
                    ["COUVERTURE", `${diagnosticBoard.coverage}%`],
                    ["OBJECTIFS", `${diagnosticBoard.reachedGoals}/6`],
                    ["FIABILITÉ", diagnosticBoard.confidence],
                  ].map(([label, value]) => <div key={String(label)} style={{ padding: 8, borderRadius: 10, textAlign: "center", background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.055)" }}><b style={{ fontSize: 11.5 }}>{value}</b><div style={{ marginTop: 2, fontSize: 6.4, opacity: .42 }}>{label}</div></div>)}
                </div>
                <div style={{ marginTop: 8, fontSize: 7.8, opacity: .5 }}>Point fort : <b style={{ color: "#8cffcb" }}>{diagnosticBoard.strongestLabel}</b>{diagnosticBoard.strongestFamily ? ` • ${Math.round(diagnosticBoard.strongestScore)}/100` : ""} • données : {diagnosticBoard.totalSessions} séances ciblées.</div>
              </div>

              <div style={{ margin: "12px 0 7px", fontSize: 9.5, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>SIGNAUX À TRAITER</div>
              {spiderSignals.length>0&&<div style={{padding:10,marginBottom:8,borderRadius:12,border:'1px solid #b65de766'}}><b style={{color:'#dc9bfc',fontSize:10}}>AWENA · SPIDER</b>{spiderSignals.map(r=><div key={r.id} style={{padding:'6px 0',fontSize:9}}><b>{r.id.toUpperCase()}</b> · {r.games} défis · BUST {Math.round(r.bustRate*100)}% · Objectifs {Math.round(r.clearRate*100)}%<div>{r.kind==='bust'?'Travailler les mises en place avant la finition.':r.kind==='advance'?'Objectifs réguliers : travailler la rapidité ou le niveau suivant.':r.kind==='double'?'Travailler les doubles et les restes pairs.':'Travailler les petits simples et les finitions exactes.'}</div></div>)}<button type="button" disabled={!onCustomizeChallenge} onClick={()=>onCustomizeChallenge?.('spider-solo',accountParticipantId)}>OUVRIR SPIDER</button></div>}
              {!diagnosticBoard.alerts.length ? <div style={{ padding: 12, borderRadius: 12, border: "1px solid rgba(80,255,174,.14)", background: "rgba(80,255,174,.035)", fontSize: 8.8, opacity: .65 }}>Aucun signal prioritaire détecté. Le plan peut rester équilibré.</div> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 6 }}>
                {diagnosticBoard.alerts.map((alert) => <button key={alert.id} type="button" onClick={() => { if (alert.family) setDiagnosisFamily(alert.family); setDiagnosisPanel("skill"); }} style={{ textAlign: "left", padding: 10, borderRadius: 12, border: alert.level === "priority" ? "1px solid rgba(255,184,76,.22)" : "1px solid rgba(255,255,255,.07)", background: alert.level === "priority" ? "rgba(255,184,76,.045)" : "rgba(255,255,255,.022)", color: "inherit", cursor: "pointer" }}><b style={{ fontSize: 8.8 }}>{alert.title}</b><div style={{ marginTop: 3, fontSize: 7.7, lineHeight: 1.35, opacity: .52 }}>{alert.body}</div></button>)}
              </div>}
            </>}

            {diagnosisPanel === "skill" && <>
              <CompactIconNav items={familyOrder.map((familyId) => { const row = diagnosis.find((item) => item.family === familyId); return { id: familyId, label: TRAINING_FAMILY_META[familyId].label.toUpperCase(), icon: familyId, status: row?.sessions ? `${Math.round(row.recentScore)}/100` : "—" }; })} activeId={diagnosisFamily} onChange={(id) => setDiagnosisFamily(id as TrainingExerciseFamily)} />
              {(() => {
                const row = diagnosis.find((item) => item.family === diagnosisFamily)!;
                const prog = progression.find((item) => item.family === diagnosisFamily);
                const mastery = career.mastery.find((item) => item.family === diagnosisFamily);
                const path = buildTrainingSkillPath(diagnosisFamily, progression, sessions);
                const trend = !row.sessions ? "—" : row.trend > 3 ? `+${Math.round(row.trend)}` : Math.round(row.trend);
                return <div style={{ marginTop: 9, padding: 13, borderRadius: 15, border: diagnosisFamily === recommendedFamily ? "1px solid rgba(255,142,112,.30)" : "1px solid rgba(255,255,255,.085)", background: "rgba(255,255,255,.025)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}><div><div style={{ fontSize: 8, opacity: .45 }}>COMPÉTENCE</div><div style={{ marginTop: 2, fontSize: 14, fontWeight: 950 }}>{row.label}{diagnosisFamily === recommendedFamily ? " ★" : ""}</div></div><div style={{ textAlign: "right" }}><b style={{ fontSize: 18 }}>{row.sessions ? Math.round(row.recentScore) : "—"}</b><div style={{ fontSize: 6.8, opacity: .42 }}>INDICE RÉCENT</div></div></div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 10, textAlign: "center" }}>
                    <div><b style={{ fontSize: 11 }}>{!row.sessions || row.precisionMeasured === false ? "—" : pct(row.accuracyPct)}</b><div style={{ fontSize: 6.4, opacity: .42 }}>PRÉCISION</div></div><div><b style={{ fontSize: 11 }}>{row.sessions ? pct(row.successPct) : "—"}</b><div style={{ fontSize: 6.4, opacity: .42 }}>RÉUSSITE</div></div><div><b style={{ fontSize: 11, color: row.trend >= 0 ? "#8cffcb" : "#ff9f8b" }}>{trend}</b><div style={{ fontSize: 6.4, opacity: .42 }}>TENDANCE</div></div><div><b style={{ fontSize: 11 }}>{mastery?.tier || "—"}</b><div style={{ fontSize: 6.4, opacity: .42 }}>MAÎTRISE</div></div>
                  </div>
                  <div style={{ marginTop: 9, padding: 9, borderRadius: 10, background: "rgba(140,90,255,.045)", border: "1px solid rgba(140,90,255,.10)", fontSize: 8.2, lineHeight: 1.4 }}>Parcours niveau <b>{path.currentLevel}/5 • {path.steps[path.currentLevel - 1]?.label}</b>. Record {prog?.sessions ? `${Math.round(prog.bestScore)}/100` : "—"} • {row.sessions} séance{row.sessions > 1 ? "s" : ""} analysée{row.sessions > 1 ? "s" : ""}.</div>
                  <button type="button" onClick={() => { setFamily(diagnosisFamily); setExerciseId(path.recommendedExercise.id); setExercisePanel("path"); setTab("exercises"); }} style={{ width: "100%", marginTop: 9, padding: 9, borderRadius: 10, border: "1px solid rgba(255,142,112,.24)", background: "rgba(255,142,112,.07)", color: "inherit", fontSize: 8, fontWeight: 950, cursor: "pointer" }}>OUVRIR LE PARCOURS {row.label.toUpperCase()}</button>
                </div>;
              })()}
            </>}

            {diagnosisPanel === "goal" && <>
              <CompactIconNav items={familyOrder.map((familyId) => { const status = goalStatuses.find((item) => item.family === familyId); return { id: familyId, label: TRAINING_FAMILY_META[familyId].label.toUpperCase(), icon: familyId, status: `${Math.round(status?.current || 0)}/${status?.goal || 0}` }; })} activeId={diagnosisFamily} onChange={(id) => setDiagnosisFamily(id as TrainingExerciseFamily)} tone="gold" />
              {(() => { const status = goalStatuses.find((item) => item.family === diagnosisFamily)!; const deadline = preferences.familyGoalDeadlines[diagnosisFamily] || ""; return <div style={{ marginTop: 9, padding: 13, borderRadius: 15, border: status.reached ? "1px solid rgba(80,255,174,.20)" : "1px solid rgba(255,159,139,.18)", background: status.reached ? "rgba(80,255,174,.035)" : "rgba(255,159,139,.03)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}><div><div style={{ fontSize: 8, opacity: .45 }}>OBJECTIF • {status.label.toUpperCase()}</div><div style={{ marginTop: 3, fontSize: 13, fontWeight: 950 }}>{status.reached ? "Objectif atteint" : `Encore ${Math.ceil(status.gap)} pts à gagner`}</div></div><b style={{ fontSize: 18, color: status.reached ? "#8cffcb" : "#ff9f8b" }}>{Math.round(status.current)}<span style={{ fontSize: 8, opacity: .45 }}>/{status.goal}</span></b></div>
                <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden", marginTop: 10 }}><div style={{ height: "100%", width: `${Math.max(2, Math.min(100, (status.current / Math.max(1, status.goal)) * 100))}%`, background: status.reached ? "linear-gradient(90deg,#8cffcb,#ff9f8b)" : "linear-gradient(90deg,#ff9f8b,#ff9f8b)" }} /></div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, marginTop: 10, alignItems: "end" }}><div><div style={{ fontSize: 7.5, opacity: .45, marginBottom: 4 }}>DATE CIBLE</div><input type="date" value={deadline} onChange={(event) => updateGoalDeadline(diagnosisFamily, event.target.value)} style={{ width: "100%", boxSizing: "border-box", padding: "7px 8px", borderRadius: 9, border: "1px solid rgba(255,255,255,.09)", background: "rgba(0,0,0,.18)", color: "inherit", fontSize: 8.5 }} /></div><div style={{ display: "flex", gap: 5 }}><button type="button" onClick={() => updateGoal(diagnosisFamily, status.goal - 5)} style={{ width: 32, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)", color: "inherit", cursor: "pointer" }}>−</button><button type="button" onClick={() => updateGoal(diagnosisFamily, status.goal + 5)} style={{ width: 32, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)", color: "inherit", cursor: "pointer" }}>+</button></div></div>
              </div>; })()}
            </>}
          </div>}
          {tab === "progress" && viewMode === "essential" && <div className="mssTrainingSimplePanel"><div className="mssTrainingHomeHero"><small>CARRIÈRE TRAINING</small><strong className="mssTrainingBigValue">Niveau {career.level.level}</strong></div><div className="mssTrainingHomeTiles"><HomeTile icon="progress" label="ÉVOLUTION" sub="7 · 30 · 90 jours" onClick={()=>setDetailSheet("progressOverview")}/><HomeTile icon="records" label="RECORDS" sub="Par compétence" onClick={()=>setDetailSheet("personalRecords")}/><HomeTile icon="precision" label="ANALYSES" sub="Cibles et dartsets" onClick={()=>setDetailSheet("analytics")}/><HomeTile icon="skills" label="COMPÉTENCES & BADGES" onClick={()=>{setSkillProgressPanel("mastery");setDetailSheet("masteryProgress");}}/><HomeTile icon="coach" label="COACH" onClick={()=>{setCoachPanel("brief");setDetailSheet("coachProgress");}}/><HomeTile icon="cycle" label="CYCLES" onClick={()=>setDetailSheet("cycleArchive")}/></div></div>}
          {tab === "progress" && isCompleteView() && <div className="mssTrainingP17Advanced" style={{ minHeight: TRAINING_CENTER_MIN_HEIGHT }}>
            {viewMode === "complete" && <CompactIconNav items={progressPanels.map((item) => ({ ...item, status: item.id === "overview" ? `NIV. ${career.level.level}` : item.id === "skills" ? `${progression.filter((row) => row.sessions > 0).length}/6` : item.id === "coach" ? `${liveCoachHistory.sampleSize} SÉANCES` : item.id === "cycles" ? `${cycleHistory.length} CYCLES` : `${programSessions.length} PLANS` }))} activeId={progressPanel} onChange={(id) => setProgressPanel(id as ProgressPanel)} />}

            {progressPanel === "coach" && <CompactIconNav items={coachPanels} activeId={coachPanel} onChange={(id) => setCoachPanel(id as CoachPanel)} tone="green" />}
            {progressPanel === "history" && <CompactIconNav items={historyPanels} activeId={historyPanel} onChange={(id) => setHistoryPanel(id as HistoryPanel)} tone="purple" />}

            {progressPanel === "skills" && <CompactIconNav items={skillProgressPanels} activeId={skillProgressPanel} onChange={(id) => setSkillProgressPanel(id as SkillProgressPanel)} tone="purple" />}

            {progressPanel === "overview" && <>
            <div style={{ marginTop: 8, padding: 12, borderRadius: 15, border: "1px solid rgba(255,142,112,.18)", background: "linear-gradient(135deg,rgba(255,142,112,.055),rgba(80,255,174,.025))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                <div><div style={{ fontSize: 7.6, fontWeight: 950, letterSpacing: .9, color: "#ff9f8b" }}>TA ROUTE JOUEUR</div><div style={{ marginTop: 3, fontSize: 12.5, fontWeight: 950 }}>{playerJourney.headline}</div></div>
                <b style={{ fontSize: 15 }}>{playerJourney.progressPct}%</b>
              </div>
              <div style={{ marginTop: 4, fontSize: 8.2, opacity: .56, lineHeight: 1.38 }}>{playerJourney.body}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4, marginTop: 9 }}>
                {playerJourney.stages.map((stage, index) => <div key={stage.id} title={stage.description} style={{ minWidth: 0, padding: "7px 2px", borderRadius: 9, textAlign: "center", border: stage.completed ? "1px solid rgba(80,255,174,.20)" : index === playerJourney.currentIndex ? "1px solid rgba(255,142,112,.28)" : "1px solid rgba(255,255,255,.06)", background: stage.completed ? "rgba(80,255,174,.05)" : index === playerJourney.currentIndex ? "rgba(255,142,112,.055)" : "rgba(255,255,255,.018)" }}><div style={{ fontSize: 10, fontWeight: 950 }}>{stage.completed ? "✓" : index + 1}</div><div style={{ marginTop: 2, fontSize: 5.8, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{stage.shortLabel}</div></div>)}
              </div>
            </div>
            <div style={{ marginTop: 8, padding: 14, borderRadius: 16, border: "1px solid rgba(255,159,139,.22)", background: "linear-gradient(135deg,rgba(255,159,139,.08),rgba(140,90,255,.055))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 8.5, fontWeight: 950, letterSpacing: 1.1, color: "#ff9f8b" }}>CARRIÈRE TRAINING</div>
                  <div style={{ marginTop: 3, fontSize: 17, fontWeight: 950 }}>Niveau {career.level.level} • {career.level.title}</div>
                  <div style={{ marginTop: 3, fontSize: 9, opacity: .56 }}>{career.xp} XP • {career.completedPrograms} programme{career.completedPrograms > 1 ? "s" : ""} • {career.unlockedBadges}/{career.totalBadges} badges</div>
                </div>
                <div style={{ textAlign: "right" }}><b style={{ fontSize: 19 }}>{Math.round(career.averagePerformance)}</b><div style={{ fontSize: 7, opacity: .45 }}>PERF. CARRIÈRE</div></div>
              </div>
              <div style={{ height: 7, marginTop: 10, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.07)" }}><div style={{ width: `${Math.max(2, career.level.progressPct)}%`, height: "100%", background: "linear-gradient(90deg,#ff9f8b,#ff9f8b,#8c5aff)" }} /></div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 7.5, opacity: .45 }}><span>{career.level.minXp} XP</span><span>{career.level.nextXp ? `PROCHAIN NIVEAU ${career.level.nextXp} XP` : "NIVEAU MAX"}</span></div>
            </div>
            </>}

            {progressPanel === "skills" && skillProgressPanel === "mastery" && masteryView()}

            {progressPanel === "skills" && skillProgressPanel === "badges" && badgesView()}

            {viewMode === "complete" && progressPanel === "overview" && <>
            <div style={{ marginTop: 10, padding: 13, borderRadius: 15, border: "1px solid rgba(255,142,112,.16)", background: "linear-gradient(135deg,rgba(255,142,112,.055),rgba(140,90,255,.035))" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 8.5, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>SYNTHÈSE DU CYCLE</div>
                  <div style={{ marginTop: 4, fontSize: 12, fontWeight: 950 }}>{missionBoard.cycleChallenge.completed ? "Défi validé" : missionBoard.cycleChallenge.title}</div>
                  <div style={{ marginTop: 3, fontSize: 8.8, lineHeight: 1.4, opacity: .56 }}>{missionBoard.cycleChallenge.description}</div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,auto)", gap: 6, textAlign: "center" }}>
                  <div style={{ padding: "7px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 11 }}>{Math.round(missionBoard.record.recentAverage)}</b><div style={{ fontSize: 6.8, opacity: .42 }}>MOY. 4</div></div>
                  <div style={{ padding: "7px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 11 }}>{Math.round(missionBoard.record.weekBest)}</b><div style={{ fontSize: 6.8, opacity: .42 }}>BEST SEM.</div></div>
                  <div style={{ padding: "7px 8px", borderRadius: 9, background: "rgba(255,255,255,.035)" }}><b style={{ fontSize: 11, color: "#ff9f8b" }}>{Math.round(missionBoard.record.careerBest)}</b><div style={{ fontSize: 6.8, opacity: .42 }}>RECORD</div></div>
                </div>
              </div>
              <div style={{ marginTop: 9, height: 6, borderRadius: 999, background: "rgba(255,255,255,.06)", overflow: "hidden" }}><div style={{ width: `${Math.max(2, Math.min(100, (missionBoard.cycleChallenge.progress / Math.max(1, missionBoard.cycleChallenge.target)) * 100))}%`, height: "100%", background: missionBoard.cycleChallenge.completed ? "linear-gradient(90deg,#8cffcb,#ff9f8b)" : "linear-gradient(90deg,#ff9f8b,#8c5aff)" }} /></div>
              <div style={{ marginTop: 7, fontSize: 8, opacity: .5 }}>PROCHAIN RECORD GLOBAL À BATTRE • {Math.round(missionBoard.record.personalBestTarget)}/100</div>
            </div>
            </>}

            {progressPanel === "coach" && coachPanel === "brief" && coachBrief()}

            {progressPanel === "coach" && coachPanel === "weeks" && coachWeeks()}



            {progressPanel === "cycles" && <TrainingCycleArchive cycles={cycleHistory} blocks={blockReviews}/>}

            {progressPanel === "skills" && skillProgressPanel === "records" && <TrainingProgressOverview rows={longTermSessions} profileId={accountParticipantId || null} initialTab="records"/>}

            {progressPanel === "overview" && <>
            <div style={{ margin: "12px 0 8px", fontSize: 11, fontWeight: 950, letterSpacing: 1, color: "#ff9f8b" }}>RÉFÉRENCE DE NIVEAU</div>
            <div style={{ padding: 12, borderRadius: 14, border: "1px solid rgba(255,159,139,.16)", background: "linear-gradient(135deg,rgba(255,159,139,.045),rgba(140,90,255,.025))" }}>
              {!assessment.available ? <div style={{ fontSize: 9, opacity: .58 }}>Aucun bilan standardisé enregistré. Lance le Bilan de niveau depuis PROGRAMME pour obtenir une référence comparable sur les 6 compétences.</div> : <>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
                  <div><b style={{ fontSize: 11 }}>{assessment.headline}</b><div style={{ marginTop: 3, fontSize: 8, opacity: .48 }}>{new Date(assessment.endedAt).toLocaleDateString()} • couverture {assessment.coverage}%</div></div>
                  <div style={{ fontSize: 18, fontWeight: 950 }}>{Math.round(assessment.overallScore)}<span style={{ fontSize: 8, opacity: .45 }}>/100</span></div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 10 }}>
                  {assessment.familyScores.map((row) => <div key={row.family} style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.055)" }}><div style={{ fontSize: 6.8, opacity: .42 }}>{row.label}</div><b style={{ display: "block", marginTop: 2, fontSize: 12 }}>{Math.round(row.score)}</b><div style={{ marginTop: 2, fontSize: 6.8, opacity: .38 }}>{Math.round(row.accuracyPct)}% précision</div></div>)}
                </div>
                <div style={{ marginTop: 8, fontSize: 7.8, opacity: .5 }}>Point fort : <b style={{ color: "#8cffcb" }}>{assessment.strongestLabel}</b> • axe prioritaire : <b style={{ color: "#ff9f8b" }}>{assessment.weakestLabel}</b>{assessment.delta == null ? "" : ` • évolution globale ${assessment.delta >= 0 ? "+" : ""}${Math.round(assessment.delta)} pts`}</div>
              </>}
            </div>
            </>}

            {progressPanel === "coach" && coachPanel === "live" && coachLive()}

            {progressPanel === "coach" && coachPanel === "effectiveness" && coachEffect()}

            {progressPanel === "history" && <div className="mssTrainingP27Stack"><div className="mssTrainingP27Hero"><small>HISTORIQUE PERSONNEL</small><strong>{historyPanel==="plans"?programSessions.length:longTermSessions.filter(row=>row.modeId==="training_lab").length}</strong><p>{historyPanel==="plans"?"Programmes enregistrés":"Exercices enregistrés"}</p></div><HomeTile icon="history" label="MES SÉANCES" onClick={()=>{setTab("sessions");setViewMode("essential");setSessionsView("completed");}}/></div>}

          </div>}
        </div>
      }
    />
  );
}
