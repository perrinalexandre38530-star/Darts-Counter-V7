import { comparableTrainingPrograms } from "../../profile/trainingProgramComparison";
import React from "react";
import HubGlyph from "../../ui/TrainingHubGlyph";
import "../../ui/trainingResponsive.css";
import { buildLivePlanSteps } from "../../stats/trainingPlayInsights";
import TrainingPlayLayout from "../../ui/TrainingPlayLayout";
import TrainingDartPad from "../../ui/TrainingDartPad";
import { standardTrainingInput } from "../../lib/adaptiveTrainingInput";
import TrainingResultModal from "../../ui/TrainingResultModal";
import TrainingCustomExercisePlay from "./TrainingCustomExercisePlay";
import { appendTrainingVisit, recordSoloTrainingResult } from "../../stats/trainingSessionRecorder";
import { getTrainingExercise, sanitizeTrainingProgramIds } from "../../catalog/trainingExerciseCatalog";
import { buildTrainingLiveAdaptation, buildTrainingLiveStepCoach, type TrainingLiveAdaptation } from "../../profile/trainingLiveCoach";
import { buildTrainingSessionReview } from "../../profile/trainingSessionReview";
import { chooseHistoryAwareNextFamily } from "../../profile/trainingSessionHistoryCoach";
import { buildTrainingCoachingEffectiveness, chooseCoachingEffectiveNextFamily } from "../../profile/trainingCoachingEffectiveness";
import { isDoubleDart, makeTrainingStats, trainingDartMatches, type TrainingDart } from "../../lib/trainingDarts";
import { clearTrainingProgramDraft, loadTrainingProgramSessions, recordTrainingProgramSession, saveTrainingProgramDraft, normalizeTrainingProgramActiveStep } from "../../profile/trainingPlanTracker";
import type { TrainingExerciseFamily } from "../../catalog/trainingExerciseCatalog";
import { buildTrainingLoadSummary } from "../../profile/trainingLoadCoach";
import { buildPostSessionCoach, saveTrainingNextRecommendation } from "../../profile/trainingWeeklyCoach";
import { loadTrainingLabPreferences } from "../../preferences/trainingLabPreferences";
import { buildTrainingCareer, trainingProgramXp } from "../../profile/trainingCareer";
import { buildTrainingProgression } from "../../coach/trainingDiagnosis";
import { getTrainingDetailedSessions } from "../../stats/trainingStatsHub";
import { clearTrainingExerciseDraft, saveTrainingExerciseDraft } from "../../profile/trainingExerciseDraft";
import { buildTrainingExercisePostSessionFeedback, getTrainingExerciseProgressionSnapshot, type TrainingExercisePostSessionFeedback } from "../../profile/trainingExerciseFeedback";
import { buildTrainingCorrectiveRoute } from "../../profile/trainingCorrectiveRoute";

type RunState = { darts: number; hits: number; points: number; progress: number; checkoutTotal: number; quickDarts: number };
type ProgramStepResult = {
  exerciseId: string;
  exerciseTitle: string;
  family: TrainingExerciseFamily;
  success: boolean;
  darts: number;
  hits: number;
  points: number;
  goal?: number;
  completionPct: number;
  accuracyPct: number;
  aggregatedDarts?: number;
  precisionUnavailable?: boolean;
  performanceScore: number;
};
const emptyRun = (): RunState => ({ darts: 0, hits: 0, points: 0, progress: 0, checkoutTotal: 0, quickDarts: 0 });

function TrainingLabStandardPlay({ config, onExit, onStartCorrection }: { config: any; onExit: () => void; onStartCorrection?: (exerciseId: string) => void }) {
  const accountParticipantId = String(config?.activeParticipant?.id || config?.selectedPlayerIds?.[0] || "").trim() || null;
  const initialProgramIds = React.useMemo(() => {
    const ids = Array.isArray(config?.programExerciseIds) ? config.programExerciseIds.map(String).filter(Boolean) : [];
    if (ids.length > 1) {
      const rows = Array.isArray(config?.resumeProgramResults) ? config.resumeProgramResults.slice(0,ids.length) : [];
      rows.forEach((row:any,index:number)=>{if(row?.exerciseId)ids[index]=String(row.exerciseId);});
      return sanitizeTrainingProgramIds(ids,rows.length);
    }
    return ids.length ? ids : [String(config?.exerciseId || "")].filter(Boolean);
  }, [config?.exerciseId, config?.programExerciseIds, config?.resumeProgramResults]);
  const [programIds, setProgramIds] = React.useState<string[]>(initialProgramIds);
  const initialStepIndex = Math.max(0, Math.min(programIds.length - 1, Number(config?.resumeStepIndex) || 0));
  const [stepIndex, setStepIndex] = React.useState(initialStepIndex);
  const resumedComplete = programIds.length > 1 && Array.isArray(config?.resumeProgramResults) && config.resumeProgramResults.length >= programIds.length;
  const [previewTarget, setPreviewTarget] = React.useState<{step:string;target:string}|null>(null);
  const exercise = React.useMemo(() => getTrainingExercise(programIds[Math.min(stepIndex, programIds.length - 1)] || config?.exerciseId), [config?.exerciseId, programIds, stepIndex]);
  const resumeExerciseDraft = programIds.length > 1
    ? (!resumedComplete ? normalizeTrainingProgramActiveStep(config?.resumeProgramActiveStep, exercise.id, initialStepIndex, accountParticipantId) : null)
    : config?.resumeExerciseDraft && String(config.resumeExerciseDraft.exerciseId || "") === String(exercise.id) && (config.resumeExerciseDraft.participantId ?? null) === accountParticipantId ? config.resumeExerciseDraft : null;
  const startedAtRef = React.useRef(Number(resumeExerciseDraft?.startedAt) || Date.now());
  const endedRef = React.useRef(resumedComplete);
  const visitHistoryRef = React.useRef<any[]>(Array.isArray(resumeExerciseDraft?.visitHistory) ? resumeExerciseDraft.visitHistory : []);
  const stateRef = React.useRef<RunState>(resumeExerciseDraft?.state ? { ...emptyRun(), ...resumeExerciseDraft.state } : emptyRun());
  const [, force] = React.useReducer((n) => n + 1, 0);
  const [result, setResult] = React.useState<any>(null);
  const [programResults, setProgramResults] = React.useState<ProgramStepResult[]>(() => Array.isArray(config?.resumeProgramResults) ? config.resumeProgramResults : []);
  const programResultsRef = React.useRef(programResults);
  const [programSummaryOpen, setProgramSummaryOpen] = React.useState(resumedComplete);
  const [programRecordMessage, setProgramRecordMessage] = React.useState<string | null>(null);
  const [postSessionCoach, setPostSessionCoach] = React.useState<ReturnType<typeof buildPostSessionCoach> | null>(null);
  const [careerMessage, setCareerMessage] = React.useState<{ xp: number; text: string } | null>(null);
  const [liveAdaptation, setLiveAdaptation] = React.useState<TrainingLiveAdaptation | null>(null);
  const [exerciseFeedback, setExerciseFeedback] = React.useState<TrainingExercisePostSessionFeedback | null>(null);
  const programTrackedRef = React.useRef(false);
  const programRunId = React.useRef(String(config?.resumeProgramRunId || `program_run_${Date.now()}_${Math.random().toString(36).slice(2,10)}`));
  const [programSaveFailed,setProgramSaveFailed]=React.useState(false);
  const [programSaved,setProgramSaved]=React.useState(false);
  const [saveRetry,setSaveRetry]=React.useState(0);
  const plannedProgramIdsRef = React.useRef<string[]>(Array.isArray(config?.plannedProgramExerciseIds) ? config.plannedProgramExerciseIds.map(String) : initialProgramIds.slice());

  const stepKey = `${stepIndex}:${exercise.id}`;
  const activeStepRef = React.useRef(stepKey);
  activeStepRef.current = stepKey;
  const onPreviewTarget = React.useCallback((target:string|null)=>{
    setPreviewTarget(prev=>target?{step:stepKey,target}:prev?.step===stepKey?null:prev);
  },[stepKey]);
  const isProgram = programIds.length > 1;
  const totalSteps = programIds.length;
  const sequence = exercise.sequence || [];
  const liveStepCoach = React.useMemo(() => buildTrainingLiveStepCoach(exercise, stepIndex, totalSteps), [exercise, stepIndex, totalSteps]);
  const goal = exercise.engine === "target_hits" ? Math.max(1, exercise.hitsGoal || 1) : exercise.engine === "sequence" ? Math.max(1, sequence.length) : exercise.engine === "score_darts" ? Math.max(1, exercise.scoreGoal || 1) : Math.max(1, exercise.checkoutScore || 1);
  const individualExercise = !isProgram && String(config?.sessionKind || "exercise") === "exercise";
  // Checkpoint both free practice and the current step of a guided program.
  const persistIndividualDraft = React.useCallback(() => {
    if (endedRef.current || activeStepRef.current !== stepKey) return;
    if (isProgram) {
      if (!accountParticipantId) return;
      saveTrainingProgramDraft({
        runId: programRunId.current,
        programId: String(config?.programId || "program"),
        programTitle: String(config?.programTitle || "Programme Training"),
        durationMin: Math.max(0, Number(config?.programDurationMin) || 0),
        exerciseIds: programIds,
        plannedExerciseIds: plannedProgramIdsRef.current,
        adaptiveDailyPlan: !!config?.adaptiveDailyPlan,
        dailyPlanDateKey: config?.dailyPlanDateKey,
        focusFamily: (config?.programFocusFamily || config?.family || "balanced") as TrainingExerciseFamily | "balanced",
        nextStepIndex: stepIndex,
        completedSteps: programResultsRef.current.filter(Boolean),
        participantId: accountParticipantId,
        dartSet: config?.dartSetsByParticipant?.[accountParticipantId] ?? null,
        activeStep: {exerciseId:exercise.id,participantId:accountParticipantId,stepIndex,startedAt:startedAtRef.current,state:{...stateRef.current},visitHistory:[...visitHistoryRef.current]},
      });
      return;
    }
    if (!individualExercise) return;
    saveTrainingExerciseDraft({
      exerciseId: exercise.id,
      participantId: accountParticipantId,
      engine: "standard",
      dartSet: config?.dartSetsByParticipant?.[accountParticipantId || ""] ?? null,
      savedAt: Date.now(),
      startedAt: startedAtRef.current,
      state: { ...stateRef.current },
      visitHistory: [...visitHistoryRef.current],
      secondsLeft: null,
    });
  }, [accountParticipantId, exercise.id, individualExercise, isProgram, programIds, stepIndex, stepKey, config]);

  React.useEffect(() => {
    if (!individualExercise && !isProgram) return;
    const persistOnLeave = () => persistIndividualDraft();
    const persistOnHide = () => { if (document.visibilityState === "hidden") persistOnLeave(); };
    document.addEventListener("visibilitychange", persistOnHide);
    window.addEventListener("pagehide", persistOnLeave);
    window.addEventListener("orientationchange", persistOnLeave);
    return () => {
      document.removeEventListener("visibilitychange", persistOnHide);
      window.removeEventListener("pagehide", persistOnLeave);
      window.removeEventListener("orientationchange", persistOnLeave);
    };
  }, [individualExercise, isProgram, persistIndividualDraft]);

  const resetForNextExercise = React.useCallback(() => {
    stateRef.current = emptyRun();
    visitHistoryRef.current = [];
    startedAtRef.current = Date.now();
    endedRef.current = false;
    setResult(null);
    setPreviewTarget(null);
    setLiveAdaptation(null);
    force();
  }, []);

  const finish = React.useCallback((success: boolean) => {
    if (endedRef.current || activeStepRef.current !== stepKey) return;
    endedRef.current = true;
    const endedAt = Date.now();
    const s = stateRef.current;
    const completionPct = exercise.engine === "score_darts" ? Math.min(100, (s.points / goal) * 100) : exercise.engine === "checkout" ? (success ? 100 : Math.min(99, (s.checkoutTotal / goal) * 100)) : Math.min(100, (s.progress / goal) * 100);
    const preciseDarts = Math.max(0, s.darts - (s.quickDarts || 0));
    // Score-only entry doesn't reveal impacts: never compute an invented precision.
    const accuracyPct = preciseDarts ? (s.hits / preciseDarts) * 100 : null;
    const performanceScore = Math.round(accuracyPct === null ? completionPct : completionPct * .65 + accuracyPct * .35);
    const certificationMode = config?.sessionKind === "certification";
    const certificationRequiredScore = Math.max(0, Math.min(100, Math.round(Number(config?.certificationRequiredScore) || 0)));
    const certificationPassed = certificationMode ? success && performanceScore >= certificationRequiredScore : success;
    const dailyChallengeMode = config?.sessionKind === "daily_challenge";
    const dailyChallengeRequiredScore = Math.max(0, Math.min(100, Math.round(Number(config?.dailyChallengeRequiredScore) || 0)));
    const dailyChallengePassed = dailyChallengeMode ? success && performanceScore >= dailyChallengeRequiredScore : certificationPassed;
    const metrics = {
      exerciseId: exercise.id,
      exerciseTitle: exercise.title,
      family: exercise.family,
      difficulty: exercise.difficulty,
      completionPct,
      accuracyPct,
      precisionUnavailable: accuracyPct === null,
      aggregatedDarts: s.quickDarts || 0,
      aggregateVisits: visitHistoryRef.current.filter((row: any) => row?.source === "aggregate_visit").map((row: any) => ({ score: row.visitScore, darts: row.dartCount })),
      performanceScore,
      score: performanceScore,
      goal,
      maxDarts: exercise.maxDarts,
      programId: isProgram ? String(config?.programId || "program") : null,
      programTitle: isProgram ? String(config?.programTitle || "Programme") : null,
      programStep: stepIndex + 1,
      programSteps: totalSteps,
      certificationFamily: certificationMode ? String(config?.certificationFamily || exercise.family) : null,
      certificationTargetLevel: certificationMode ? Math.max(1, Math.min(5, Math.round(Number(config?.certificationTargetLevel) || 1))) : null,
      certificationRequiredScore: certificationMode ? certificationRequiredScore : null,
      certificationPassed: certificationMode ? certificationPassed : null,
      dailyChallengeDateKey: dailyChallengeMode ? String(config?.dailyChallengeDateKey || "") : null,
      dailyChallengeRequiredScore: dailyChallengeMode ? dailyChallengeRequiredScore : null,
      dailyChallengePassed: dailyChallengeMode ? dailyChallengePassed : null,
    };
    if (individualExercise) clearTrainingExerciseDraft(exercise.id, accountParticipantId);
    const stepResult: ProgramStepResult = {
      exerciseId: exercise.id,
      exerciseTitle: exercise.title,
      family: exercise.family,
      success: dailyChallengePassed,
      darts: s.darts,
      hits: s.hits,
      points: s.points,
      goal,
      completionPct,
      accuracyPct: accuracyPct ?? 0,
      aggregatedDarts: s.quickDarts || 0,
      precisionUnavailable: accuracyPct === null,
      performanceScore,
    };
    let adaptation: TrainingLiveAdaptation | null = null;
    let nextAdaptIndex = stepIndex + 1;
    if (isProgram) {
      // Find the next exercise of this skill within the core, not an unrelated target.
      const sameFamilyCore = programIds.findIndex((id,index)=>index>stepIndex&&getTrainingExercise(id).family===exercise.family&&buildTrainingLiveStepCoach(getTrainingExercise(id),index,totalSteps).phase==="core");
      if (sameFamilyCore>=0) nextAdaptIndex=sameFamilyCore;
      const nextId = programIds[nextAdaptIndex];
      const nextExercise = nextId ? getTrainingExercise(nextId) : null;
      adaptation = buildTrainingLiveAdaptation({
        exercise,
        result: { success, performanceScore, accuracyPct, completionPct },
        stepIndex,
        totalSteps,
        nextExercise,
        nextStepIndex: nextAdaptIndex,
        usedExerciseIds: programIds,
        adaptive: !!config?.adaptiveDailyPlan,
      });
      setLiveAdaptation(adaptation);
    }
    if (isProgram) {
      const adaptedProgramIds = adaptation?.replacementExerciseId && nextAdaptIndex < programIds.length
        ? programIds.map((id, index) => index === nextAdaptIndex ? adaptation!.replacementExerciseId! : id)
        : [...programIds];
      // Commit the exact exercise that supplied the objective, keypad and engine.
      // No storage write inside a React updater (which can run twice in StrictMode).
      const next = [...programResultsRef.current];
      next[stepIndex] = stepResult;
      programResultsRef.current = next;
      adaptedProgramIds[stepIndex] = exercise.id;
      setProgramIds([...adaptedProgramIds]);
      setProgramResults(next);
      saveTrainingProgramDraft({
        runId: programRunId.current,
        programId: String(config?.programId || "program"),
        programTitle: String(config?.programTitle || "Programme Training"),
        durationMin: Math.max(0, Number(config?.programDurationMin) || 0),
        exerciseIds: adaptedProgramIds,
        plannedExerciseIds: plannedProgramIdsRef.current,
        adaptiveDailyPlan: !!config?.adaptiveDailyPlan,
        dailyPlanDateKey: config?.dailyPlanDateKey,
        focusFamily: (config?.programFocusFamily || config?.family || "balanced") as TrainingExerciseFamily | "balanced",
        nextStepIndex: stepIndex + 1,
        completedSteps: next.filter(Boolean) as any,
        participantId: accountParticipantId,
        dartSet: config?.dartSetsByParticipant?.[accountParticipantId || ""] ?? null,
      });
    }

    const progressionBefore = individualExercise ? getTrainingExerciseProgressionSnapshot(exercise, accountParticipantId) : null;
    recordSoloTrainingResult({
      modeId: "training_lab",
      config: { ...config, resumeProgramActiveStep: undefined, exerciseId: exercise.id, family: exercise.family, programStep: stepIndex + 1 },
      participantIds: config?.selectedPlayerIds,
      startedAt: startedAtRef.current,
      endedAt,
      darts: s.darts,
      hits: s.hits,
      points: s.points,
      success: dailyChallengePassed,
      metrics,
      visitHistory: visitHistoryRef.current,
    });
    if (individualExercise && progressionBefore) {
      setExerciseFeedback(buildTrainingExercisePostSessionFeedback(exercise, accountParticipantId, progressionBefore, performanceScore));
    }
    setResult({ success: dailyChallengePassed, metrics, stats: makeTrainingStats({ darts: s.darts, hits: s.hits, points: s.points, startedAt: startedAtRef.current, endedAt }) });
  }, [accountParticipantId, config, exercise, goal, individualExercise, isProgram, programIds, stepIndex, stepKey, totalSteps]);

  const onVisit = React.useCallback((rawVisit: TrainingDart[]) => {
    if (endedRef.current || activeStepRef.current !== stepKey || !rawVisit.length) return;
    const s = stateRef.current;
    const allowed = Math.max(0, exercise.maxDarts - s.darts);
    const visit = rawVisit.slice(0, allowed);
    if (!visit.length) return;
    const processed: TrainingDart[] = [];
    const recordVisit = () => appendTrainingVisit(visitHistoryRef.current, processed, { roundIndex: visitHistoryRef.current.length, exerciseId: exercise.id, programStep: stepIndex + 1 });
    const finishVisit = (success: boolean) => { recordVisit(); force(); finish(success); };

    for (const dart of visit) {
      if (endedRef.current) break;
      processed.push(dart);
      s.darts += 1;
      s.points += dart.score;

      if (exercise.engine === "target_hits") {
        if (trainingDartMatches(dart, exercise.target)) { s.hits += 1; s.progress += 1; }
        if (s.progress >= goal) { finishVisit(true); return; }
      } else if (exercise.engine === "sequence") {
        const expected = sequence[s.progress];
        if (expected && trainingDartMatches(dart, expected)) { s.hits += 1; s.progress += 1; }
        if (s.progress >= goal) { finishVisit(true); return; }
      } else if (exercise.engine === "score_darts") {
        if (!dart.miss) s.hits += 1;
        if (s.points >= goal) { s.progress = goal; finishVisit(true); return; }
      } else if (exercise.engine === "checkout") {
        s.checkoutTotal += dart.score;
        if (!dart.miss) s.hits += 1;
        if (s.checkoutTotal === goal && isDoubleDart(dart)) { s.progress = goal; finishVisit(true); return; }
        if (s.checkoutTotal >= goal) { finishVisit(false); return; }
      }

      if (s.darts >= exercise.maxDarts) { finishVisit(false); return; }
    }
    recordVisit();
    persistIndividualDraft();
    force();
  }, [exercise, finish, goal, persistIndividualDraft, sequence, stepIndex, stepKey]);

  const onQuickVisit = React.useCallback((total: number, dartCount: number) => {
    // Score-only is valid exclusively for the score_darts engine.
    if (endedRef.current || activeStepRef.current !== stepKey || exercise.engine !== "score_darts") return;
    const remaining = Math.max(0, exercise.maxDarts - stateRef.current.darts);
    if (dartCount < 1 || dartCount > Math.min(3, remaining) || !Number.isInteger(total) || total < 0 || total > 60 * dartCount) return;
    const s = stateRef.current;
    s.darts += dartCount;
    s.quickDarts = (s.quickDarts || 0) + dartCount;
    s.points += total;
    // No fake S/D/T or MISS darts in visitHistory.
    visitHistoryRef.current.push({ source: "aggregate_visit", visitScore: total, dartCount, darts: [], exerciseId: exercise.id, programStep: stepIndex + 1 });
    if (s.points >= goal) { s.progress = goal; force(); finish(true); return; }
    if (s.darts >= exercise.maxDarts) { force(); finish(false); return; }
    persistIndividualDraft();
    force();
  }, [exercise, finish, goal, persistIndividualDraft, stepIndex, stepKey]);

  const handleExit = React.useCallback(() => {
    if ((isProgram && !programSummaryOpen) || (individualExercise && !result)) persistIndividualDraft();
    onExit();
  }, [accountParticipantId, config, individualExercise, isProgram, onExit, persistIndividualDraft, programIds, programResults, programSummaryOpen, result, stepIndex, totalSteps]);

  const closeResult = React.useCallback(() => {
    if (!endedRef.current || !result || activeStepRef.current !== stepKey) return;
    if (isProgram && stepIndex + 1 < totalSteps) {
      activeStepRef.current = `${stepIndex + 1}:${programIds[stepIndex + 1]}`;
      setStepIndex(stepIndex + 1);
      resetForNextExercise();
      return;
    }
    if (isProgram) {
      activeStepRef.current = "summary";
      setResult(null);
      setProgramSummaryOpen(true);
      return;
    }
    onExit();
  }, [isProgram, onExit, resetForNextExercise, result, programIds, stepIndex, stepKey, totalSteps]);

  const programSummary = React.useMemo(() => {
    const rows = programResults.filter(Boolean);
    const steps = rows.length;
    const successes = rows.filter((row) => row.success).length;
    const darts = rows.reduce((sum, row) => sum + row.darts, 0);
    const targetRows = rows.filter(row=>{const e=getTrainingExercise(row.exerciseId);return e.id===row.exerciseId&&(e.engine==="target_hits"||e.engine==="sequence")&&!row.precisionUnavailable;});
    const hits = targetRows.reduce((sum, row) => sum + row.hits, 0);
    const performance = steps ? rows.reduce((sum, row) => sum + row.performanceScore, 0) / steps : 0;
    const knownDarts = targetRows.reduce((sum, row) => sum + Math.max(0, row.darts - (row.aggregatedDarts || 0)), 0);
    const accuracy = knownDarts ? (hits / knownDarts) * 100 : 0;
    const precisionUnavailable = knownDarts === 0;
    const best = rows.reduce<ProgramStepResult | null>((winner, row) => !winner || row.performanceScore > winner.performanceScore ? row : winner, null);
    return { rows, steps, successes, darts, accuracy, precisionUnavailable, performance, best };
  }, [programResults]);

  const sessionReview = React.useMemo(() => buildTrainingSessionReview({
    plannedExerciseIds: plannedProgramIdsRef.current,
    actualExerciseIds: programSummary.rows.map(row=>row.exerciseId),
    rows: programSummary.rows as any,
  }), [programIds, programSummary.rows]);

  React.useEffect(() => {
    if (!programSummaryOpen || programTrackedRef.current || !isProgram || programSummary.steps < totalSteps) return;
    const previous = loadTrainingProgramSessions(accountParticipantId);
    const alreadySaved=previous.some(row=>row.id===programRunId.current);
    const comparablePrevious = previous.filter(row=>comparableTrainingPrograms(row,{exerciseIds:programSummary.rows.map(r=>r.exerciseId)}));
    const previousBest = comparablePrevious.reduce((best, row) => Math.max(best, row.performanceScore), 0);
    const currentRecord = recordTrainingProgramSession({
      runId: programRunId.current,
      programId: String(config?.programId || "program"),
      programTitle: String(config?.programTitle || "Programme Training"),
      durationMin: Math.max(0, Number(config?.programDurationMin) || 0),
      exerciseIds: programSummary.rows.map((row) => row.exerciseId),
      stepResults: programSummary.rows.map((row) => ({ ...row })),
      plannedExerciseIds: plannedProgramIdsRef.current,
      adaptationCount: sessionReview.adaptations.length,
      targetHitCount: sessionReview.targetMet,
      targetTotalCount: sessionReview.targetTotal,
      adherencePct: sessionReview.adherencePct,
      warmupPerformance: sessionReview.phases.find((phase) => phase.phase === "warmup")?.averagePerformance || 0,
      corePerformance: sessionReview.phases.find((phase) => phase.phase === "core")?.averagePerformance || 0,
      finishPerformance: sessionReview.phases.find((phase) => phase.phase === "finish")?.averagePerformance || 0,
      nextFamily: sessionReview.nextFamily,
      families: Array.from(new Set(programSummary.rows.map((row) => row.family))) as TrainingExerciseFamily[],
      steps: programSummary.steps,
      successes: programSummary.successes,
      darts: programSummary.darts,
      accuracyPct: programSummary.accuracy,
      performanceScore: programSummary.performance,
      participantId: accountParticipantId,
    });
    if (!currentRecord) { setProgramSaveFailed(true); return; }
    programTrackedRef.current=true;
    setProgramSaved(true);
    setProgramSaveFailed(false);
    clearTrainingProgramDraft(accountParticipantId,programRunId.current);
    if(alreadySaved)return;
    if (currentRecord) {
      const beforeProgression = buildTrainingProgression(getTrainingDetailedSessions({ participantId: accountParticipantId, limit: 300 }));
      const beforeCareer = buildTrainingCareer(previous, beforeProgression);
      const afterCareer = buildTrainingCareer([currentRecord, ...previous], beforeProgression);
      const gainedXp = trainingProgramXp(currentRecord);
      const levelUp = afterCareer.level.level > beforeCareer.level.level;
      setCareerMessage({ xp: gainedXp, text: levelUp ? `NIVEAU ${afterCareer.level.level} DÉBLOQUÉ • ${afterCareer.level.title}` : `${afterCareer.xp} XP CARRIÈRE` });
      const prefs = loadTrainingLabPreferences(accountParticipantId);
      const immediateFamily = (sessionReview.nextFamily || currentRecord.families[0] || "precision") as TrainingExerciseFamily;
      const historyAwareFamily = chooseHistoryAwareNextFamily(immediateFamily, [currentRecord, ...previous]);
      const coachingEffectiveness = buildTrainingCoachingEffectiveness([currentRecord, ...previous], 10);
      const nextFamily = chooseCoachingEffectiveNextFamily(historyAwareFamily, coachingEffectiveness);
      const loadAfter = buildTrainingLoadSummary([currentRecord, ...previous], prefs.weeklySessionTarget);
      const advice = buildPostSessionCoach(previous, currentRecord, nextFamily, loadAfter);
      setPostSessionCoach(advice);
      saveTrainingNextRecommendation(advice, accountParticipantId);
    }
    if (programSummary.performance > previousBest && programSummary.performance > 0) {
      setProgramRecordMessage(comparablePrevious.length ? `NOUVEAU RECORD DE SÉANCE • ${Math.round(programSummary.performance)}/100` : `PREMIÈRE RÉFÉRENCE • ${Math.round(programSummary.performance)}/100`);
    }
  }, [accountParticipantId, config?.programDurationMin, config?.programId, config?.programTitle, isProgram, programSummary, programSummaryOpen, sessionReview, totalSteps, saveRetry]);

  const s = stateRef.current;
  const target = exercise.engine === "target_hits" ? exercise.target || "—" : exercise.engine === "sequence" ? sequence[Math.min(s.progress, Math.max(0, sequence.length - 1))] || "—" : exercise.engine === "checkout" ? String(Math.max(0, goal - s.checkoutTotal)) : String(Math.max(0, goal - s.points));
  const progressValue = exercise.engine === "score_darts" ? Math.min(s.points, goal) : exercise.engine === "checkout" ? Math.min(s.checkoutTotal, goal) : Math.min(s.progress, goal);
  const preciseDartsLive = Math.max(0, s.darts - (s.quickDarts || 0));
  const liveAccuracy = preciseDartsLive ? s.hits / preciseDartsLive * 100 : null;
  const liveCompletion = Math.max(0, Math.min(100, progressValue / goal * 100));
  const livePerformance = s.darts ? Math.round(liveAccuracy === null ? liveCompletion : liveCompletion * .65 + liveAccuracy * .35) : null;
  const title = isProgram ? String(config?.programTitle || "Programme Training") : "Centre d'entraînement";

  return <>
    <TrainingPlayLayout
      title={title}
      tickerId="training_center"
      onExit={handleExit}
      participant={config?.activeParticipant}
      participantIndex={Number(config?.activeParticipantIndex || 0) + 1}
      participantTotal={Number(config?.activeParticipantTotal || 1)}
      historyExerciseId={exercise.id}
      historyParticipantId={accountParticipantId}
      liveVisits={visitHistoryRef.current}
      currentDartSet={config?.dartSetsByParticipant?.[accountParticipantId || ""] ?? null}
      sessionStartedAt={startedAtRef.current}
      performanceFinal={!!result}
      planSteps={isProgram ? buildLivePlanSteps(programIds.map(id=>getTrainingExercise(id).title),stepIndex,programResults) : undefined}
      performance={result?.metrics?.performanceScore ?? livePerformance}
      performanceTarget={isProgram ? liveStepCoach.targetScore : undefined}
      playerScore={s.points}
      playerScoreLabel={exercise.engine === "checkout" ? "POINTS LANCÉS" : "SCORE"}
      sessionObjective={exercise.engine === "target_hits" ? `Atteindre ${goal} impacts sur ${exercise.target}` : exercise.engine === "sequence" ? `Valider les ${goal} cibles du parcours` : exercise.engine === "score_darts" ? `Marquer ${goal} points en ${exercise.maxDarts} fléchettes maximum` : `Terminer ${goal} sur un double` }
      rules={<><p><b>{exercise.title}</b></p><p>{exercise.subtitle}</p>{isProgram && <p>Étape {stepIndex + 1} sur {totalSteps} du programme {config?.programTitle || "Training"}.</p>}</>}
      eyebrow={isProgram ? `ÉTAPE ${stepIndex + 1}/${totalSteps} • ${exercise.title}` : exercise.title}
      target={exercise.engine === "sequence" && previewTarget?.step===stepKey ? previewTarget.target : target}
      coach={isProgram ? <><strong>{liveStepCoach.phaseLabel} · {liveStepCoach.targetScore}/100</strong><p>{liveStepCoach.objective}</p><p>{liveStepCoach.cue}</p></> : undefined}
      roundLabel={Math.floor(s.darts / 3) + 1}
      dartsPlayed={s.darts}
      stats={[
        { label: "EXERCICE", value: exercise.title },
        { label: "FLÉCHETTES", value: `${s.darts}/${exercise.maxDarts}` },
        { label: "POINTS MARQUÉS", value: s.points },
        { label: "TOUCHES VALIDES", value: s.hits },
        { label: "PRÉCISION", value: s.darts > (s.quickDarts || 0) ? `${Math.round(s.hits / (s.darts - (s.quickDarts || 0)) * 100)} %` : "Non mesurée", sub: (s.quickDarts || 0) ? `${s.quickDarts} fléchettes en score total exclues` : undefined },
        { label: "PROGRESSION", value: `${Math.round(progressValue / Math.max(1,goal) * 100)} %` },
      ]}
      targetHint={`${s.darts} / ${exercise.maxDarts} fléchettes`}
      progress={{ value: progressValue, max: goal, label: exercise.engine === "sequence" ? "CIBLES VALIDÉES" : exercise.engine === "target_hits" ? "IMPACTS VALIDÉS" : "PROGRESSION" }}
      kpis={[
        { label: "FLÉCHETTES", value: `${s.darts}/${exercise.maxDarts}` },
        { label: "PRÉCISION", value: liveAccuracy === null ? "—" : `${Math.round(liveAccuracy)} %` },
        { label: "RESTANTES", value: Math.max(0, exercise.maxDarts - s.darts) },
      ]}
    >
      <TrainingDartPad key={stepKey} inputProfile={standardTrainingInput(exercise, s.progress)} onPreviewTarget={onPreviewTarget} enableMethods disabled={!!result||programSummaryOpen} onVisit={onVisit} onQuickVisit={onQuickVisit} allowQuickScore={exercise.engine === "score_darts"} maxQuickDarts={exercise.maxDarts - s.darts} maxVisitDarts={exercise.maxDarts - s.darts} storageKey={accountParticipantId || "training"} notice={<div style={{ fontSize: 10.5, textAlign: "center", opacity: .68 }}>{isProgram ? "Chaque étape est enregistrée séparément pour affiner le diagnostic Awena." : "Clavier et cible enregistrent les zones exactes. Score volée conserve le total sans inventer de précision."}</div>} />
    </TrainingPlayLayout>
    <TrainingResultModal
      open={!!result}
      success={!!result?.success}
      title={isProgram ? `${result?.success ? "Étape réussie" : "Étape terminée"} — ${stepIndex + 1}/${totalSteps}` : result?.success ? "Exercice réussi" : "Objectif non atteint"}
      coachFocus={result?.metrics?.exerciseTitle || exercise.title}
      precisionAvailable={!!result && !result.metrics?.precisionUnavailable && !Number(result.metrics?.aggregatedDarts || 0)}
      correctiveRoute={result && individualExercise && onStartCorrection ? buildTrainingCorrectiveRoute(exercise, {
        success: !!result.success,
        precisionAvailable: !result.metrics?.precisionUnavailable && !Number(result.metrics?.aggregatedDarts || 0),
      }) : null}
      onStartCorrection={individualExercise ? onStartCorrection : undefined}
      stats={result?.stats || makeTrainingStats({ darts: 0, hits: 0, points: 0, startedAt: Date.now() })}
      summaryCards={result ? [
        {label:"PERFORMANCE",value:`${result.metrics.performanceScore}/100`},
        {label:"OBJECTIF",value:`${Math.round(result.metrics.completionPct)}%`},
        {label:"DARTS",value:result.stats.darts},
        {label:"PRÉCISION",value:result.metrics.accuracyPct==null||Number(result.metrics.aggregatedDarts||0)>0?"—":`${Math.round(result.metrics.accuracyPct)}%`},
      ] : undefined}
      metrics={result ? [
        { label: "EXERCICE", value: result.metrics.exerciseTitle },
        { label: "PROGRESSION", value: `${Math.round(result.metrics.completionPct)}%` },
        { label: "PRÉCISION", value: result.metrics.accuracyPct == null || Number(result.metrics?.aggregatedDarts || 0) > 0 ? "Non comparable" : `${Math.round(result.metrics.accuracyPct)}%` },
        { label: "PERFORMANCE", value: `${result.metrics.performanceScore}/100` },
        ...(isProgram && liveAdaptation ? [{ label: "AWENA", value: liveAdaptation.headline }] : []),
      ] : []}
      note={isProgram && liveAdaptation ? <div style={{ padding: 10, borderRadius: 12, background: liveAdaptation.tone === "positive" ? "rgba(80,255,174,.07)" : liveAdaptation.tone === "caution" ? "rgba(255,184,76,.07)" : "rgba(255,142,112,.06)", border: liveAdaptation.tone === "positive" ? "1px solid rgba(80,255,174,.20)" : liveAdaptation.tone === "caution" ? "1px solid rgba(255,184,76,.20)" : "1px solid rgba(255,142,112,.18)" }}><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: 1, opacity: .58 }}>FEEDBACK AWENA</div><div style={{ marginTop: 3, fontSize: 11, fontWeight: 950 }}>{liveAdaptation.headline}</div><div style={{ marginTop: 4, fontSize: 9.5, lineHeight: 1.4, opacity: .7 }}>{liveAdaptation.body}</div><div style={{ marginTop: 6, fontSize: 8, fontWeight: 900, color: "#ff9f8b" }}>{liveAdaptation.nextLabel}</div></div> : exerciseFeedback ? <div style={{ padding: 10, borderRadius: 12, background: exerciseFeedback.levelUp ? "rgba(80,255,174,.07)" : "rgba(255,142,112,.06)", border: exerciseFeedback.levelUp ? "1px solid rgba(80,255,174,.22)" : "1px solid rgba(255,142,112,.18)" }}><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: 1, opacity: .58 }}>PROGRESSION PERSONNELLE</div><div style={{ marginTop: 4, fontSize: 12, fontWeight: 1000 }}>{exerciseFeedback.masteredNow ? "MAÎTRISE DÉBLOQUÉE" : exerciseFeedback.levelUp ? `NIVEAU ${exerciseFeedback.afterLevel}/5 DÉBLOQUÉ` : `NIVEAU ${exerciseFeedback.afterLevel}/5`}</div><div style={{ marginTop: 5, fontSize: 9.2, lineHeight: 1.42, opacity: .72 }}>{exerciseFeedback.newRecord ? `Nouveau record • ${exerciseFeedback.currentPerformance}/100. ` : ""}{exerciseFeedback.afterLevel >= 5 ? "Exercice maîtrisé." : `Prochain objectif : ${exerciseFeedback.nextObjective}`}</div></div> : null}
      actionLabel={isProgram ? (stepIndex + 1 < totalSteps ? "ÉTAPE SUIVANTE" : "VOIR LE BILAN") : "TERMINER"}
      onClose={closeResult}
    />

    {programSummaryOpen && <div className="mssTrainingSummaryBackdropP15" role="dialog" aria-modal="true" aria-label="Bilan de séance">
      <div className="mssTrainingSummarySheetP15">
        <div className="mssTrainingSummaryScrollP15">
        <div style={{ fontSize: 9.5, color: "#ff9f8b", fontWeight: 950, letterSpacing: 1.2 }}>BILAN DE SÉANCE</div>
        <div style={{ marginTop: 5, fontSize: 18, fontWeight: 950 }}>{config?.programTitle || "Programme Training"}</div>
        <div style={{ marginTop: 5, fontSize: 10.5, opacity: .62 }}>Performance du plan · exercices réellement joués</div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 7, marginTop: 14 }}>
          {[
            ["RÉUSSIES", `${programSummary.successes}/${programSummary.steps}`],
            ["PERF.", `${Math.round(programSummary.performance)}/100`],
            ["CIBLES", programSummary.precisionUnavailable ? "—" : `${Math.round(programSummary.accuracy)}%`],
            ["DARTS", programSummary.darts],
          ].map(([label, value]) => <div key={String(label)} style={{ padding: "12px 5px", borderRadius: 12, background: "rgba(255,255,255,.045)", border: "1px solid rgba(255,255,255,.07)", textAlign: "center" }}><b style={{ fontSize: 20 }}>{value}</b><div style={{ marginTop: 3, fontSize: 10, opacity: .7 }}>{label}</div></div>)}
        </div>

        {programSummary.best && <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: "rgba(255,142,112,.07)", border: "1px solid rgba(255,142,112,.16)", fontSize: 10 }}>
          <b>Meilleure étape :</b> {programSummary.best.exerciseTitle} • {programSummary.best.performanceScore}/100
        </div>}

        <details className="mssTrainingSummaryDetailP15"><summary><HubGlyph name="plans" size={20}/> PLAN & ADAPTATIONS</summary><div style={{ marginTop: 10, padding: 11, borderRadius: 13, background: "linear-gradient(135deg,rgba(255,142,112,.055),rgba(140,90,255,.045))", border: "1px solid rgba(255,142,112,.17)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <div><div style={{ fontSize: 8, fontWeight: 950, letterSpacing: 1, opacity: .55 }}>PLAN PRÉVU → RÉALISÉ</div><div style={{ marginTop: 3, fontSize: 11.5, fontWeight: 950 }}>{sessionReview.headline}</div></div>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <span style={{ padding: "4px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", fontSize: 8, fontWeight: 900 }}>STABLE • {Math.round(sessionReview.adherencePct)}%</span>
              <span style={{ padding: "4px 7px", borderRadius: 999, background: sessionReview.adaptations.length ? "rgba(255,184,76,.08)" : "rgba(80,255,174,.07)", fontSize: 8, fontWeight: 900 }}>ADAPT. • {sessionReview.adaptations.length}</span>
              <span style={{ padding: "4px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", fontSize: 8, fontWeight: 900 }}>CIBLES • {sessionReview.targetMet}/{sessionReview.targetTotal}</span>
            </div>
          </div>
          <div style={{ marginTop: 5, fontSize: 9.3, lineHeight: 1.42, opacity: .68 }}>{sessionReview.body}</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, sessionReview.phases.length)},minmax(0,1fr))`, gap: 6, marginTop: 9 }}>
            {sessionReview.phases.map((phase) => <div key={phase.phase} style={{ padding: 8, borderRadius: 10, background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.055)", textAlign: "center" }}>
              <div style={{ fontSize: 7, fontWeight: 950, opacity: .48 }}>{phase.label}</div>
              <div style={{ marginTop: 3, fontSize: 12, fontWeight: 950 }}>{Math.round(phase.averagePerformance)}<span style={{ fontSize: 7, opacity: .45 }}>/100</span></div>
              <div style={{ marginTop: 2, fontSize: 7.5, opacity: .5 }}>{phase.targetMet}/{phase.steps} cibles • {Math.round(phase.averageAccuracy)}% préc.</div>
            </div>)}
          </div>
          {sessionReview.adaptations.length > 0 && <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
            {sessionReview.adaptations.map((adaptation) => { const planned = getTrainingExercise(adaptation.plannedExerciseId); const actual = getTrainingExercise(adaptation.actualExerciseId); return <div key={`${adaptation.stepIndex}-${adaptation.actualExerciseId}`} style={{ fontSize: 8.3, opacity: .62 }}>Étape {adaptation.stepIndex + 1} • <span style={{ textDecoration: "line-through", opacity: .62 }}>{planned?.title || adaptation.plannedExerciseId}</span> → <b style={{ color: "#ffd86b" }}>{actual?.title || adaptation.actualExerciseId}</b></div>; })}
          </div>}
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.06)", fontSize: 8.7, lineHeight: 1.4, opacity: .65 }}><b style={{ color: "#ff9f8b" }}>SUITE AWENA :</b> {sessionReview.nextReason}</div>
        </div></details>

        {programRecordMessage && <div style={{ marginTop: 8, padding: 10, borderRadius: 12, background: "rgba(255,216,107,.08)", border: "1px solid rgba(255,216,107,.24)", color: "#ffd86b", fontSize: 9.5, fontWeight: 950, textAlign: "center", letterSpacing: .5 }}>{programRecordMessage}</div>}

        {careerMessage && <div style={{ marginTop: 8, padding: 10, borderRadius: 12, background: "linear-gradient(135deg,rgba(255,216,107,.075),rgba(140,90,255,.065))", border: "1px solid rgba(185,156,255,.20)", textAlign: "center" }}>
          <b style={{ fontSize: 11, color: "#ffd86b" }}>+{careerMessage.xp} XP</b><div style={{ marginTop: 3, fontSize: 8.5, fontWeight: 900, opacity: .7 }}>{careerMessage.text}</div>
        </div>}

        {postSessionCoach && <details className="mssTrainingSummaryDetailP15"><summary><HubGlyph name="coach" size={20}/> {postSessionCoach.headline}</summary><div style={{ marginTop: 10, padding: 11, borderRadius: 13, background: postSessionCoach.tone === "positive" ? "rgba(80,255,174,.07)" : postSessionCoach.tone === "caution" ? "rgba(255,184,76,.07)" : "rgba(255,142,112,.06)", border: postSessionCoach.tone === "positive" ? "1px solid rgba(80,255,174,.20)" : postSessionCoach.tone === "caution" ? "1px solid rgba(255,184,76,.20)" : "1px solid rgba(255,142,112,.18)" }}>
          <div style={{ fontSize: 8, fontWeight: 950, letterSpacing: 1, opacity: .58 }}>BILAN COACH AWENA</div>
          <div style={{ marginTop: 4, fontSize: 11.5, fontWeight: 950 }}>{postSessionCoach.headline}</div>
          <div style={{ marginTop: 4, fontSize: 9.5, lineHeight: 1.42, opacity: .68 }}>{postSessionCoach.body}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <span style={{ padding: "4px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", fontSize: 8, fontWeight: 900 }}>PROCHAINE • {postSessionCoach.nextDurationMin} MIN</span>
            <span style={{ padding: "4px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", fontSize: 8, fontWeight: 900 }}>FOCUS • {postSessionCoach.nextFamilyLabel.toUpperCase()}</span>
            {Math.abs(postSessionCoach.delta) >= 1 && <span style={{ padding: "4px 7px", borderRadius: 999, background: "rgba(255,255,255,.045)", fontSize: 8, fontWeight: 900 }}>FORME • {postSessionCoach.delta > 0 ? "+" : ""}{Math.round(postSessionCoach.delta)} PTS</span>}
          </div>
        </div></details>}

        <details className="mssTrainingSummaryDetailP15"><summary><HubGlyph name="exercises" size={20}/> EXERCICES · {programSummary.steps}</summary><div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 12 }}>
          {programSummary.rows.map((row, index) => <div key={`${row.exerciseId}-${index}`} style={{ display: "grid", gridTemplateColumns: "26px 1fr auto auto", gap: 8, alignItems: "center", padding: 9, borderRadius: 11, background: "rgba(255,255,255,.025)", border: "1px solid rgba(255,255,255,.06)" }}>
            <div style={{ width: 24, height: 24, borderRadius: 999, display: "grid", placeItems: "center", background: row.success ? "rgba(80,255,174,.13)" : "rgba(255,255,255,.06)", fontSize: 9, fontWeight: 950 }}>{index + 1}</div>
            <div><b style={{ fontSize: 14 }}>{row.exerciseTitle}</b><div style={{ marginTop: 2, fontSize: 10, opacity: .65 }}>{String(row.family || getTrainingExercise(row.exerciseId).family).toUpperCase()} • {row.darts} fléchettes</div></div>
            <div style={{ textAlign: "right" }}><b style={{ fontSize: 14 }}>{row.precisionUnavailable || row.aggregatedDarts ? "—" : `${Math.round(row.accuracyPct)}%`}</b><div style={{ fontSize: 7, opacity: .42 }}>{["target_hits","sequence"].includes(getTrainingExercise(row.exerciseId).engine) ? "CIBLES" : "TOUCHES"}</div></div>
            <div style={{ minWidth: 38, textAlign: "right" }}><b style={{ fontSize: 15, color: row.success ? "#8cffcb" : "inherit" }}>{row.performanceScore}</b><div style={{ fontSize: 7, opacity: .42 }}>PERF.</div></div>
          </div>)}
        </div></details>

        </div><footer className="mssTrainingSummaryFooterP15">{programSaveFailed&&<><p role="alert">Enregistrement impossible. Vérifie le stockage et réessaie sans quitter ce bilan.</p><button type="button" onClick={()=>setSaveRetry(n=>n+1)}>RÉESSAYER</button></>}<button type="button" disabled={!programSaved} onClick={onExit}>TERMINER LA SÉANCE</button></footer>
      </div>
    </div>}
  </>;
}


export default function TrainingLabPlay(props: { config: any; onExit: () => void; onStartCorrection?: (exerciseId: string) => void }) {
  const ids = Array.isArray(props.config?.programExerciseIds) ? props.config.programExerciseIds.map(String).filter(Boolean) : [];
  const exerciseId = ids.length ? ids[Math.max(0, Math.min(ids.length - 1, Number(props.config?.resumeStepIndex) || 0))] : String(props.config?.exerciseId || "");
  const exercise = getTrainingExercise(exerciseId);
  if (ids.length <= 1 && exercise?.engine === "custom") return <TrainingCustomExercisePlay config={props.config} onExit={props.onExit} onStartCorrection={props.onStartCorrection} exercise={exercise} />;
  return <TrainingLabStandardPlay {...props} />;
}
