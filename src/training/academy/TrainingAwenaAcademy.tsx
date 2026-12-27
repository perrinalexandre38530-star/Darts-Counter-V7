import * as React from "react";
import { createPortal } from "react-dom";
import { awenaVoice } from "../../awena/AwenaVoice";
import { BottomNavIcon } from "../../components/BottomNav";
import { loadAwenaSettings } from "../../awena/AwenaSettings";
import TrainingDartPad from "../ui/TrainingDartPad";
import { academyTrainingInput } from "../lib/adaptiveTrainingInput";
import type { TrainingDart } from "../lib/trainingDarts";
import type { AcademyLesson } from "./academyLessons";
import { MSS_ACADEMY_CATALOGUE } from "./academyCatalogue";
import { getAcademyQuestions } from "./academyQuizBank";
import { makeAcademyQuizRound, quizCorrectCount, type AcademyQuizItem } from "./academyQuizMode";
import { getAcademyReviewInsights, loadAcademyReviews, makeAcademyReviewRound, saveAcademyAnswer, type AcademyAnswerOrigin, type AcademyReviewJournal } from "./academyRevision";
import { academyResultScore, applyAcademyVisit, newAcademyRun, type AcademyRun } from "./academyCore";
import {
  loadAcademyProgress, saveAcademyAttempt, saveAcademyPractice, type AcademyProgress,
  loadAcademyQuizStats, saveAcademyQuizRound, type AcademyQuizStats,
} from "./academyStore";
import "./trainingAwenaAcademy.css";
import AcademyPerfectSegmentsPanel, { type AcademyPerfectLaunch } from "./AcademyPerfectSegmentsPanel";
import type { Profile } from "../../lib/types";
import AcademyTechniqueWorkspace, { type TechniqueView, type TechniqueTab } from "./AcademyTechniqueWorkspace";
import AcademyBodyChecklist from "./AcademyBodyChecklistView";
import {beginBodyChecklist} from "./academyBodyChecklist";
import AcademyPrivateGuides from "./AcademyPrivateGuidesPanel";
import type { GuideAction } from "./academyPrivateGuides";
import { TechniqueIcon } from "./AcademyTechniqueIcons";
import { recommendAcademyLesson } from "./academyRecommendations";
import { loadFinishDoProgress, getFinishDoPriority, finishDoLessonForAim } from "../modes/finish/finishDoProgress";
import FinishDoWeeklyPanel from "../modes/finish/FinishDoWeeklyPanel";
import FinishDoTraining from "../modes/finish/FinishDoTraining";
import {
  academyCoachCompletedCount, academyCoachNextStep, completeAcademyCoachStep,
  getAcademyCoachReport, loadAcademyCoachHistory, loadOrCreateAcademyCoachPlan,
  type AcademyCoachHistory, type AcademyCoachPlan,
} from "./academyCoach";

type AcademyScreen = "learn" | "practice" | "quiz" | "review" | "progress";
type LessonPhase = "intro" | "quiz" | "practice" | "result";
const LETTERS = ["A", "B", "C"];
const LESSONS_PER_PAGE = 6;
const PROGRESS_PER_PAGE = 5;

// Academy display only: retain underlying target values and scoring rules.
// This is the shared MSS distinction used by the dart keypad.
function academyDisplayTarget(label: string): string {
  const key = label.trim().toUpperCase();
  if (key === "BULL" || key === "BULL25") return "1/2 BULL";
  if (key === "BULL50" || key === "DBULL") return "BULL";
  return label;
}
const LEVELS = ["", "DÉCOUVERTE", "FONDATIONS", "MAÎTRISE", "EXPERT"];
const FAMILIES: Record<AcademyLesson["family"], string> = {
  scoring: "Calcul mental", doubles: "Doubles", checkout: "Finishs", precision: "Précision",
};
const VOICE_PLACEHOLDER = "Awena utilise la voix MSS configurée. Le texte reste accessible si la synthèse vocale n'est pas disponible.";
const CATALOGUE = [...MSS_ACADEMY_CATALOGUE].sort((a, b) => a.level - b.level);
const SCREEN_TABS: { id: AcademyScreen; label: string; icon: React.ComponentProps<typeof BottomNavIcon>["name"] }[] = [
  { id: "learn", label: "APPRENDRE", icon: "home" },
  { id: "practice", label: "S’EXERCER", icon: "games" },
  { id: "quiz", label: "QUIZ", icon: "messages" },
  { id: "review", label: "RÉVISIONS", icon: "agenda" },
  { id: "progress", label: "PROGRÈS", icon: "stats" },
];
const FAMILY_ICONS: Record<AcademyLesson["family"], React.ComponentProps<typeof BottomNavIcon>["name"]> = {
  scoring: "stats", doubles: "tournaments", checkout: "games", precision: "profiles",
};
const COACH_ICONS: Record<"review" | "lesson" | "practice" | "quiz", React.ComponentProps<typeof BottomNavIcon>["name"]> = {
  review: "agenda", lesson: "home", practice: "games", quiz: "messages",
};
function coachForProfile(profileId: string | null | undefined, priorityFamily?: string): AcademyCoachPlan {
  const finishFocus = getFinishDoPriority(loadFinishDoProgress(profileId));
  const finishLesson = finishFocus ? finishDoLessonForAim(finishFocus.label) : null;
  return loadOrCreateAcademyCoachPlan(
    profileId, CATALOGUE, loadAcademyProgress(profileId), loadAcademyReviews(profileId), finishLesson, new Date(), priorityFamily,
  );
}


// Book-outline matching MSS BottomNav strokes and geometry.
function AcademyBookIcon({ size=22 }: { size?:number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 5.2C9.2 3.6 6.1 3.7 3 4.7v14.2c3.1-1 6.2-1.1 9 .6 2.8-1.7 5.9-1.6 9-.6V4.7c-3.1-1-6.2-1.1-9 .5Z"/>
    <path d="M12 5.2v14.3"/>
  </svg>;
}

// Fenêtre MSS : le portail évite le clipping des conteneurs Academy/BottomNav.
// Les onglets restent en place sous la fenêtre, sans sous-page supplémentaire.
function AcademyFloatingPanel({ title, icon = "home", onClose, children, technique = false }: {
  title: string;
  technique?: boolean;
  icon?: React.ComponentProps<typeof BottomNavIcon>["name"] | "book" | "technique";
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;
  React.useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Keep the five Academy tabs, underlying scrollport and bottomnav still
    // while a secondary consultation sheet is open.
    const html = document.documentElement;
    const body = document.body;
    const oldHtmlOverflow = html.style.overflow;
    const oldBodyOverflow = body.style.overflow;
    const oldBodyOverscroll = body.style.overscrollBehavior;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      } else if (event.key === "Tab" && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]'
        )).filter(el => el.getClientRects().length > 0);
        if (!items.length) { event.preventDefault(); panelRef.current.focus(); return; }
        const first = items[0]!, last = items[items.length - 1]!;
        if (event.shiftKey && (document.activeElement === first || !items.includes(document.activeElement as HTMLElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !items.includes(document.activeElement as HTMLElement))) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      html.style.overflow = oldHtmlOverflow;
      body.style.overflow = oldBodyOverflow;
      body.style.overscrollBehavior = oldBodyOverscroll;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return createPortal(
    <div className={"mssAcademyFloatingBackdrop"+(technique?" mssTechniqueBackdrop":"")} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mssAcademyFloatingSheet mssAwenaAcademy mssAcademyP15 mssAcademyP22" ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="mssAcademyFloatingHeader">
          <span className="mssAcademyFloatingIcon" aria-hidden="true">{icon === "book" ? <AcademyBookIcon size={21}/> : icon === "technique" ? <TechniqueIcon icon={icon} size={21}/> : <BottomNavIcon name={icon} size={21}/>}</span>
          <strong>{title}</strong>
          <button type="button" className="mssAcademyFloatingClose" aria-label={`Fermer ${title}`} onClick={onClose}>×</button>
        </header>
        <div className="mssAcademyFloatingBody">{children}</div>
      </div>
    </div>, document.body
  );
}

export default function TrainingAwenaAcademy({ participantId, priorityFamily, perfectProfile, perfectProfiles, initialPerfectOpen, onOpenPerfect, onOpenPerfectStats, onGuideNavigate }: { participantId?: string | null; priorityFamily?: string; perfectProfile?:Profile|null; perfectProfiles?:Profile[]; initialPerfectOpen?:boolean; onOpenPerfect?:AcademyPerfectLaunch; onOpenPerfectStats?:()=>void; onGuideNavigate?:(action:GuideAction)=>void }) {
  const [screen, setScreen] = React.useState<AcademyScreen>("learn");
  const [progressView,setProgressView]=React.useState<"summary"|"lessons"|"coach"|"finish">("summary");
  const [showLibrary,setShowLibrary]=React.useState(false);
  const [progressSummaryOpen,setProgressSummaryOpen] = React.useState(false);
  const [floatingPanel, setFloatingPanel] = React.useState<null | "catalog" | "week" | "finish-tip" | "technique" | "perfect" | "guides">(initialPerfectOpen ? "perfect" : null);
  const [guideTechnique,setGuideTechnique]=React.useState<TechniqueTab|undefined>(undefined);
  const [techniqueView,setTechniqueView] = React.useState<TechniqueView>("guide");
  const [filtersOpen,setFiltersOpen]=React.useState(false);
  const [finishPracticeTarget, setFinishPracticeTarget] = React.useState<string | null>(null);
  const [lesson, setLesson] = React.useState<AcademyLesson | null>(null);
  const [phase, setPhase] = React.useState<LessonPhase>("intro");
  const [quizIndex, setQuizIndex] = React.useState(0);
  const [quizAnswers, setQuizAnswers] = React.useState<number[]>([]);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [checked, setChecked] = React.useState(false);
  const [voiceEnabled, setVoiceEnabled] = React.useState(true);
  const [voiceNotice, setVoiceNotice] = React.useState("");
  const [progress, setProgress] = React.useState<AcademyProgress>(() => loadAcademyProgress(participantId));
  const [quizStats, setQuizStats] = React.useState<AcademyQuizStats>(() => loadAcademyQuizStats(participantId));
  const [reviewJournal, setReviewJournal] = React.useState<AcademyReviewJournal>(() => loadAcademyReviews(participantId));
  const [roundMode, setRoundMode] = React.useState<"express" | "review">("express");
  const [run, setRun] = React.useState<AcademyRun>(() => newAcademyRun(CATALOGUE[0]!.practice));
  const [savedScore, setSavedScore] = React.useState<number | null>(null);
  const [levelFilter, setLevelFilter] = React.useState("all");
  const [familyFilter, setFamilyFilter] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [lessonPage, setLessonPage] = React.useState(0);
  const [progressPage, setProgressPage] = React.useState(0);
  const [finishOnly, setFinishOnly] = React.useState(false);
  const [finishProgress, setFinishProgress] = React.useState(() => loadFinishDoProgress(participantId));
  const [coachPlan, setCoachPlan] = React.useState<AcademyCoachPlan>(() => coachForProfile(participantId, priorityFamily));
  const [coachHistory, setCoachHistory] = React.useState<AcademyCoachHistory>(() => loadAcademyCoachHistory(participantId));
  const [coachSelectedIndex, setCoachSelectedIndex] = React.useState(() => academyCoachNextStep(coachForProfile(participantId, priorityFamily)));
  const [coachActiveStep, setCoachActiveStep] = React.useState<number | null>(null);
  const [round, setRound] = React.useState<AcademyQuizItem[]>([]);
  const [roundIndex, setRoundIndex] = React.useState(0);
  const [roundAnswers, setRoundAnswers] = React.useState<number[]>([]);
  const [roundChoice, setRoundChoice] = React.useState<number | null>(null);
  const [roundChecked, setRoundChecked] = React.useState(false);
  const [roundFinished, setRoundFinished] = React.useState(false);
  const runRef = React.useRef(run);
  const answerLock = React.useRef("");
  const roundSaved = React.useRef(false);
  const voiceSeq = React.useRef(0);

  React.useEffect(() => {
    setProgress(loadAcademyProgress(participantId));
    setFinishProgress(loadFinishDoProgress(participantId));
    setQuizStats(loadAcademyQuizStats(participantId));
    setReviewJournal(loadAcademyReviews(participantId));
    setLesson(null);
    setFinishPracticeTarget(null);
    setPhase("intro");
    setRound([]);
    setRoundFinished(false);
    const freshCoach = coachForProfile(participantId, priorityFamily);
    setCoachPlan(freshCoach);
    setCoachHistory(loadAcademyCoachHistory(participantId));
    setCoachSelectedIndex(academyCoachNextStep(freshCoach));
    setCoachActiveStep(null);
  }, [participantId]);
  React.useEffect(() => {
    const refresh = () => {
      setProgress(loadAcademyProgress(participantId));
      setQuizStats(loadAcademyQuizStats(participantId));
      setReviewJournal(loadAcademyReviews(participantId));
    };
    window.addEventListener("mss-training-account-synced",refresh);
    return () => window.removeEventListener("mss-training-account-synced",refresh);
  }, [participantId]);
  React.useEffect(() => () => { voiceSeq.current += 1; void awenaVoice.stop(); }, []);

  const speak = React.useCallback((text: string) => {
    if (!voiceEnabled || !text) return;
    const settings = loadAwenaSettings();
    if (!settings.enabled || !settings.voiceEnabled) {
      setVoiceNotice("La voix d'Awena est désactivée dans les réglages MSS.");
      return;
    }
    setVoiceNotice("");
    const seq = ++voiceSeq.current;
    // The lessons are authored in French until localization is delivered.
    void awenaVoice.speakNarration(text, settings, "fr").then(ok => {
      if (!ok && seq === voiceSeq.current) setVoiceNotice("Voix indisponible sur cet appareil. Le texte reste accessible.");
    });
  }, [voiceEnabled]);

  const reviewInsights = React.useMemo(() => getAcademyReviewInsights(CATALOGUE, reviewJournal), [reviewJournal, screen]);
  const recommended = React.useMemo(()=>recommendAcademyLesson(CATALOGUE,progress,reviewJournal,priorityFamily)||CATALOGUE[0]!,[progress,reviewJournal,priorityFamily,screen]);
  React.useEffect(() => {
    const refresh = () => setFinishProgress(loadFinishDoProgress(participantId));
    window.addEventListener("mss-finish-do-progress", refresh);
    return () => window.removeEventListener("mss-finish-do-progress", refresh);
  }, [participantId]);
  const finishPriority = getFinishDoPriority(finishProgress);
  const finishSuggestedLesson = finishPriority ? CATALOGUE.find(item => item.id === finishDoLessonForAim(finishPriority.label)) : null;
  const mastered = CATALOGUE.filter(item => (progress[item.id]?.best || 0) >= 80).length;
  const attempted = CATALOGUE.filter(item => (progress[item.id]?.attempts || 0) > 0).length;
  const attempts = CATALOGUE.reduce((total, item) => total + (progress[item.id]?.attempts || 0), 0);
  const questions = React.useMemo(() => lesson ? getAcademyQuestions(lesson) : [], [lesson]);
  const activeQuestion = questions[quizIndex];
  const quizEarned = quizCorrectCount(questions, quizAnswers);
  const filteredLessons = CATALOGUE.filter(item =>
    (levelFilter === "all" || item.level === Number(levelFilter)) &&
    (familyFilter === "all" || item.family === familyFilter) &&
    (!finishOnly || (item.family === "checkout" && item.id.startsWith("finish-do-"))) &&
    (!search.trim() || `${item.title} ${item.intro} ${item.mission}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr").trim())));
  const lessonPageCount = Math.max(1, Math.ceil(filteredLessons.length / LESSONS_PER_PAGE));
  const visibleLessons = filteredLessons.slice(lessonPage * LESSONS_PER_PAGE, (lessonPage + 1) * LESSONS_PER_PAGE);
  const progressPageCount = Math.max(1, Math.ceil(CATALOGUE.length / PROGRESS_PER_PAGE));
  const visibleProgress = CATALOGUE.slice(progressPage * PROGRESS_PER_PAGE, (progressPage + 1) * PROGRESS_PER_PAGE);
  const questionTotal = React.useMemo(() => CATALOGUE.reduce((total, item) => total + getAcademyQuestions(item).length, 0), []);
  const coachDone = academyCoachCompletedCount(coachPlan);
  const coachReport = React.useMemo(() => getAcademyCoachReport(coachPlan, coachHistory), [coachPlan, coachHistory]);
  const coachSummary = `${coachReport.completedSessions} séances réalisées sur les huit dernières semaines. ` +
    `${coachReport.completedWeeks} semaine${coachReport.completedWeeks > 1 ? "s" : ""} complète${coachReport.completedWeeks > 1 ? "s" : ""}. ` +
    (coachReport.streak ? `${coachReport.streak} semaine${coachReport.streak > 1 ? "s" : ""} complète${coachReport.streak > 1 ? "s" : ""} consécutive${coachReport.streak > 1 ? "s" : ""}.` :
      "Le plus important est de garder un rythme régulier, même avec une seule séance.");
  const coachSelected = coachPlan.steps[coachSelectedIndex] || coachPlan.steps[0];
  React.useEffect(() => {
    // Refresh a new local Monday plan when the player returns to the academy.
    const fresh = coachForProfile(participantId, priorityFamily);
    if (fresh.week !== coachPlan.week) {
      setCoachPlan(fresh);
      setCoachHistory(loadAcademyCoachHistory(participantId));
      setCoachSelectedIndex(academyCoachNextStep(fresh));
      setCoachActiveStep(null);
    }
  }, [participantId, screen, coachPlan.week, priorityFamily]);

  const markCoachCompleted = (index: number | null) => {
    if (index === null || !coachPlan.steps[index]) return;
    const fresh = completeAcademyCoachStep(participantId, coachPlan, index);
    setCoachPlan(fresh);
    setCoachSelectedIndex(academyCoachNextStep(fresh));
    setCoachActiveStep(null);
  };

  const openFinishCourse = (practice = false) => {
    setShowLibrary(false);
    setFloatingPanel("catalog");
    void awenaVoice.stop(); voiceSeq.current += 1;
    setLesson(null);
    setFamilyFilter("checkout");
    setLevelFilter("all");
    setSearch("");
    setFinishOnly(true);
    setLessonPage(0);
    setScreen(practice ? "practice" : "learn");
  };

  const noteAnswer = (questionId: string, isCorrect: boolean, origin: AcademyAnswerOrigin) => {
    setReviewJournal(saveAcademyAnswer(participantId, questionId, isCorrect, origin));
  };
  const beginLesson = (next: AcademyLesson, skipTheory = false, coachStep: number | null = null) => {
    beginBodyChecklist(participantId);
    setFloatingPanel(null);
    setProgressSummaryOpen(false);
    setProgressView("summary");
    void awenaVoice.stop(); voiceSeq.current += 1;
    setCoachActiveStep(coachStep);
    const fresh = newAcademyRun(next.practice);
    runRef.current = fresh;
    setRun(fresh); setLesson(next); setQuizIndex(0); setQuizAnswers([]);
    setChoice(null); setChecked(false); setSavedScore(null); answerLock.current="";
    setPhase(skipTheory ? "practice" : "intro");
    setScreen(skipTheory ? "practice" : "learn");
    speak(skipTheory ? `${next.title}. ${next.mission}` : `Bienvenue dans ${next.title}. ${next.intro}. ${next.insight}`);
  };
  const closeLesson = () => {
    if(lesson && phase!=="result" && (runRef.current.darts>0 || quizAnswers.length>0) && !window.confirm("Quitter la leçon ? Les réponses validées restent enregistrées, mais la mission en cours sera interrompue."))return;
    setShowLibrary(false);
    setFloatingPanel("catalog");
    void awenaVoice.stop(); voiceSeq.current += 1;
    setLesson(null); setSavedScore(null); setPhase("intro"); setCoachActiveStep(null);
  };
  const submitLessonAnswer = () => {
    if (!activeQuestion || choice === null || checked || answerLock.current === `lesson:${quizIndex}`) return;
    answerLock.current = `lesson:${quizIndex}`;
    setQuizAnswers(prev => [...prev.slice(0, quizIndex), choice]);
    noteAnswer(`${lesson!.id}:${quizIndex}`, choice === activeQuestion.correct, "lesson");
    setChecked(true);
    speak(`${choice === activeQuestion.correct ? "Bonne réponse !" : "On corrige ensemble."} ${activeQuestion.explanation}`);
  };
  const nextLessonQuestion = () => {
    if (quizIndex >= questions.length - 1) { startPractice(); return; }
    const next = quizIndex + 1;
    setQuizIndex(next); setChoice(null); setChecked(false);
    speak(questions[next]!.question);
  };
  const startPractice = () => {
    if (!lesson) return;
    if(phase === "result") { setQuizAnswers([]); beginBodyChecklist(participantId); }
    const fresh = newAcademyRun(lesson.practice);
    runRef.current = fresh;
    setRun(fresh); setSavedScore(null);
    setPhase("practice"); setScreen("practice");
    speak(`Passons à la cible. ${lesson.mission}`);
  };
  const onVisit = (visit: TrainingDart[]) => {
    if (!lesson || runRef.current.ended) return;
    const next = applyAcademyVisit(lesson.practice, runRef.current, visit);
    runRef.current = next; setRun(next);
    speak(next.lastMessage);
    if (next.ended) {
      const theoryRatio = questions.length ? quizEarned / questions.length : 0;
      const score = academyResultScore(theoryRatio, next, lesson.practice);
      const completeTheory = questions.length > 0 && quizAnswers.length === questions.length;
      if(completeTheory) setProgress(saveAcademyAttempt(participantId, lesson.id, {
        score, quizCorrect: questions.length > 0 && quizEarned === questions.length,
        quizCorrectCount: quizEarned, quizQuestionCount: quizAnswers.length,
        practiceWon: next.won, darts: next.darts, busts: next.busts,
      }));
      else setProgress(saveAcademyPractice(participantId,lesson.id,next.won,next.darts));
      setSavedScore(completeTheory?score:null); setPhase("result");
      markCoachCompleted(coachActiveStep);
    }
  };
  const switchScreen = (next: AcademyScreen) => {
    setProgressSummaryOpen(false);
    setShowLibrary(false);
    setFloatingPanel(null); setProgressView("summary");
    void awenaVoice.stop(); voiceSeq.current += 1;
    setCoachActiveStep(null);
    setScreen(next); setLesson(null); setPhase("intro");
    setRound([]); setRoundIndex(0); setRoundAnswers([]); setRoundChoice(null);
    setRoundChecked(false); setRoundFinished(false);
    setRoundMode(next === "review" ? "review" : "express");
  };
  const startQuizRound = (coachStep: number | null = null) => {
    setFloatingPanel(null);
    setCoachActiveStep(coachStep); answerLock.current=""; roundSaved.current=false;
    const items = makeAcademyQuizRound(CATALOGUE, 10, quizStats.rounds + 1);
    setRoundMode("express");
    setRound(items); setRoundIndex(0); setRoundAnswers([]);
    setRoundChoice(null); setRoundChecked(false); setRoundFinished(false);
    setScreen("quiz"); setLesson(null);
    if (items[0]) speak(`Quiz express MSS ! Dix questions pour entraîner tes réflexes. Première question. ${items[0].question}`);
  };
  const newQuizRound = () => startQuizRound(null);
  const startReviewRound = (coachStep: number | null = null) => {
    setFloatingPanel(null);
    setCoachActiveStep(coachStep); answerLock.current=""; roundSaved.current=false;
    const items = makeAcademyReviewRound(CATALOGUE, reviewJournal, 10);
    setRoundMode("review"); setRound(items); setRoundIndex(0); setRoundAnswers([]);
    setRoundChoice(null); setRoundChecked(false); setRoundFinished(false);
    setScreen("review"); setLesson(null);
    if (items[0]) speak(`Révisions personnalisées. ${items.length} questions choisies à partir de tes erreurs. Première question : ${items[0].question}`);
  };
  const newReviewRound = () => startReviewRound(null);
  const startCoachSession = (index: number) => {
    const step = coachPlan.steps[index];
    if (!step) return;
    const target = step.lessonId ? CATALOGUE.find(item => item.id === step.lessonId) : null;
    setCoachSelectedIndex(index);
    if (step.action === "quiz") { startQuizRound(index); return; }
    if (step.action === "review" && reviewInsights.due > 0) { startReviewRound(index); return; }
    // If all revisions were resolved elsewhere, the original lesson is still useful.
    if (target) beginLesson(target, step.action === "practice", index);
  };
  const verifyRoundAnswer = () => {
    const item = round[roundIndex];
    if (!item || roundChoice === null || roundChecked || answerLock.current===`round:${roundIndex}`) return;
    answerLock.current=`round:${roundIndex}`;
    setRoundAnswers(prev => [...prev.slice(0, roundIndex), roundChoice]);
    noteAnswer(item.id, roundChoice === item.correct, roundMode === "review" ? "review" : "express");
    setRoundChecked(true);
    speak(`${roundChoice === item.correct ? "Bravo !" : "Voici l'explication."} ${item.explanation}`);
  };
  const nextRoundQuestion = () => {
    if (!roundChecked || roundSaved.current) return;
    if (roundIndex === round.length - 1) {
      roundSaved.current=true;
      const count = quizCorrectCount(round, roundAnswers);
      if (roundMode === "express") setQuizStats(saveAcademyQuizRound(participantId, count, round.length));
      setRoundFinished(true);
      markCoachCompleted(coachActiveStep);
      speak(`${roundMode === "review" ? "Révision terminée" : "Quiz terminé"} ! Tu as ${count} bonnes réponses sur ${round.length}. ${roundMode === "review" ? "Les points à revoir ont été actualisés." : ""}`);
      return;
    }
    const next = roundIndex + 1;
    setRoundIndex(next); setRoundChoice(null); setRoundChecked(false);
    speak(round[next]!.question);
  };

  const renderList = (freePractice: boolean) => <>
    <div className="mssAcademyCourseSwitch" role="group" aria-label="Parcours pédagogique">
      <button type="button" className={!finishOnly ? "active" : ""} aria-pressed={!finishOnly} onClick={() => { setFinishOnly(false); setFamilyFilter("all"); setLessonPage(0); }}>TOUTES LES LEÇONS</button>
      <button type="button" className={finishOnly ? "active" : ""} aria-pressed={finishOnly} onClick={() => openFinishCourse(freePractice)}><BottomNavIcon name="games" size={17} /> FINISH DO <span>{CATALOGUE.filter(item => item.family === "checkout" && item.id.startsWith("finish-do-")).length}</span></button>
    </div>
    <button type="button" className="mssAcademyLibraryButton mssAcademyFilterP15" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}><BottomNavIcon name="stats" size={19}/> FILTRES · {filteredLessons.length} leçons</button>
    {filtersOpen && <div className="mssAcademyFilters">
      <label>RECHERCHE <input type="search" placeholder="Rechercher une leçon" value={search} onChange={e => { setSearch(e.target.value); setLessonPage(0); }} /></label>
      <label>NIVEAU <select value={levelFilter} onChange={e => { setLevelFilter(e.target.value); setLessonPage(0); }}>
        <option value="all">Tous les niveaux</option>{[1,2,3,4].map(level => <option key={level} value={level}>{LEVELS[level]}</option>)}
      </select></label>
      <label>THÈME <select value={familyFilter} onChange={e => { setFamilyFilter(e.target.value); setLessonPage(0); }}>
        <option value="all">Tous les thèmes</option>{Object.entries(FAMILIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <span className="mssAcademyCount" aria-live="polite">{filteredLessons.length} résultats</span>
    </div>}
    <div className="mssAcademyLessonGrid">
      {visibleLessons.map(item => {
        const row = progress[item.id];
        const isSuggested = recommended.id === item.id;
        const index = CATALOGUE.indexOf(item);
        return <button type="button" key={item.id} className="mssAcademyLessonTile" onClick={() => beginLesson(item, freePractice)}>
          <span className="mssAcademyLessonRail">
            <span className="mssAcademyLessonNumber">{String(index + 1).padStart(2, "0")}</span>
            <span className="mssAcademyLessonIcon" aria-hidden="true"><BottomNavIcon name={FAMILY_ICONS[item.family]} size={16} /></span>
          </span>
          <span className="mssAcademyLessonInfo">
            <small>{FAMILIES[item.family]} · {item.minutes} MIN · Niv. {item.level}</small>
            <strong>{item.title}</strong>

            <span className="mssAcademyLessonMeta">
              {isSuggested && <em>CONSEILLÉE</em>}
              <i>{row?.attempts ? `${row.best}/100 · ${row.attempts} essai${row.attempts > 1 ? "s" : ""}` : row?.practiceAttempts ? `${row.practiceSuccesses||0}/${row.practiceAttempts} missions` : "À découvrir"}</i>
            </span>
          </span>
          <span className="mssAcademyLessonArrow" aria-hidden="true">›</span>
        </button>;
      })}
    </div>
    {!filteredLessons.length && <p className="mssAcademyEmpty">Aucune leçon ne correspond aux filtres. Modifie la recherche ou le niveau.</p>}
    {filteredLessons.length > LESSONS_PER_PAGE && <nav className="mssAcademyPager" aria-label="Pages du catalogue">
      <button type="button" onClick={() => setLessonPage(page => Math.max(0, page - 1))} disabled={lessonPage === 0} aria-label="Page précédente du catalogue">‹</button>
      <span>Page {lessonPage + 1} / {lessonPageCount}</span>
      <button type="button" onClick={() => setLessonPage(page => Math.min(lessonPageCount - 1, page + 1))} disabled={lessonPage >= lessonPageCount - 1} aria-label="Page suivante du catalogue">›</button>
    </nav>}
  </>;

  const currentRoundQuestion = round[roundIndex];
  return finishPracticeTarget ? <FinishDoTraining
    key={`${participantId || "guest"}-${finishPracticeTarget}`}
    participantId={participantId}
    initialTarget={finishPracticeTarget}
    onExit={() => {
      setFinishPracticeTarget(null);
      setFloatingPanel(null);
      setFinishProgress(loadFinishDoProgress(participantId));
      setScreen("progress"); setProgressView("finish");
    }}
  /> : <section data-academy-screen={screen} data-academy-progress-view={screen === "progress" ? "summary" : undefined} data-academy-live={Boolean(lesson || (round.length && !roundFinished))} className={`mssAwenaAcademy mssAcademyP15 mssAcademyP22 ${!lesson && !showLibrary && (!round.length || roundFinished) && (screen === "learn" || screen === "practice") ? "mssAcademyLanding" : ""} ${!lesson && !showLibrary && (screen === "practice" || (screen === "quiz" && (!round.length || roundFinished)) || (screen === "review" && (!round.length || roundFinished)) || screen === "progress") ? "mssAcademyDashboard" : ""}`} aria-label="Académie Awena, leçons et quiz de fléchettes MSS">
    <div className="mssAcademyHero">
      <img src="/awena/awena-bot-medallion.webp" alt="Awena, coach MSS" loading="lazy" />
      <div className="mssAcademyHeroText">
        
        <h2>ACADÉMIE AWENA</h2>
        
      </div>
      <button type="button" className="mssAcademyVoice" aria-pressed={voiceEnabled} title={voiceEnabled ? "Couper la narration" : "Activer la narration"} aria-label={voiceEnabled ? "Couper la narration" : "Activer la narration"}
        onClick={() => { if (voiceEnabled) { void awenaVoice.stop(); voiceSeq.current++; } setVoiceEnabled(v => !v); }}>
        <span aria-hidden="true"><BottomNavIcon name="live" size={18} /></span><span>{voiceEnabled ? "VOIX ON" : "VOIX OFF"}</span>
      </button>
    </div>
    {voiceNotice && <div className="mssAcademyVoiceNotice" role="status">{voiceNotice}</div>}
    {floatingPanel!=="guides" && !lesson && (!round.length || roundFinished) && <div className="mssAcademyTabs" role="group" aria-label="Parcours Académie Awena">
      {SCREEN_TABS.map(({ id, label, icon }) =>
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={screen === id} className={screen === id ? "active" : ""} onClick={() => switchScreen(id)}>
          <span className="mssAcademyTabIcon" aria-hidden="true"><BottomNavIcon name={icon} size={20} /></span>
          <span className="mssAcademyTabLabel" >{label}</span>
        </button>)}
    </div>}

    <div key={screen} className={"mssAcademyContent"+(floatingPanel==="guides"?" mssAcademyGuidesContent":"")} role="region" aria-label="Contenu de la rubrique Académie" tabIndex={0} data-academy-workspace={lesson ? "lesson" : round.length && !roundFinished ? "quiz" : "overview"}>
    {floatingPanel === "guides" ? <div className="mssAcademyGuidesPage"><AcademyPrivateGuides onBack={()=>setFloatingPanel(null)} participantId={participantId} onAction={action=>{
      if(action.kind==="technique"){setGuideTechnique(action.tab);setTechniqueView("guide");setFloatingPanel("technique");return;}
      if(action.kind==="perfect"){setFloatingPanel("perfect");return;}
      if(action.kind==="finish"){openFinishCourse(false);return;}
      setFloatingPanel(null);onGuideNavigate?.(action);
    }}/></div> : <>
    {floatingPanel === "technique" && <AcademyFloatingPanel technique title="TECHNIQUE" icon="technique" onClose={()=>{setFloatingPanel(null);void awenaVoice.stop();voiceSeq.current++;}}><AcademyTechniqueWorkspace key={participantId || "guest"} participantId={participantId} speak={speak} initialView={techniqueView} initialTab={guideTechnique} onTabChange={()=>{void awenaVoice.stop();voiceSeq.current++;}}/></AcademyFloatingPanel>}

    {floatingPanel === "perfect" && <AcademyFloatingPanel title="PERFECT SEGMENTS · AWENA" icon="games" onClose={()=>{setFloatingPanel(null);void awenaVoice.stop();voiceSeq.current++;}}><AcademyPerfectSegmentsPanel key={participantId || "guest"} profile={perfectProfile} profiles={perfectProfiles} onLaunch={onOpenPerfect} onStats={onOpenPerfectStats} speak={speak}/></AcademyFloatingPanel>}
    {!lesson && (screen === "learn" || screen === "practice") && <>
      {!showLibrary && <div className={`mssAcademyBanner ${screen === "practice" ? "mssAcademyPracticeBanner" : ""}`}>
        <div className="mssAcademyBannerIcon" aria-hidden="true"><BottomNavIcon name={screen === "practice" ? "games" : "home"} size={22} /></div>
        <div><small>{screen === "practice" ? "ENTRAÎNEMENT CONSEILLÉ" : "REPRENDRE MON PARCOURS"} · {attempted}/{CATALOGUE.length}</small><strong>{recommended.title}</strong>
          
          {reviewInsights.due > 0 && <span className="mssAcademyReminder">{reviewInsights.due} question{reviewInsights.due > 1 ? "s" : ""} à revoir avec Awena</span>}</div>
        <button type="button" onClick={() => beginLesson(recommended, screen === "practice")}>{screen === "practice" ? "LANCER ›" : "COMMENCER ›"}</button>
      </div>
      }
      {screen === "learn" && !showLibrary && <button type="button" className="mssAcademyCoach mssAcademyWeekP13 mssAcademyWeekLaunch" aria-haspopup="dialog" aria-expanded={floatingPanel === "week"} onClick={() => setFloatingPanel("week")}><BottomNavIcon name="agenda" size={22}/> <span>PROGRAMME DE LA SEMAINE</span><strong>{coachDone}/3</strong></button>}
      {floatingPanel === "week" && <AcademyFloatingPanel title="PROGRAMME DE LA SEMAINE" icon="agenda" onClose={() => setFloatingPanel(null)}><div className="mssAcademyCoach mssAcademyWeekP13 mssAcademyWeekModal"><div className="mssAcademyWeekHeading"><BottomNavIcon name="agenda" size={22}/> PROGRAMME DE LA SEMAINE <strong>{coachDone}/3</strong></div>
        <div className="mssAcademyCoachHeading" hidden>
          <span className="mssAcademyCoachLogo" aria-hidden="true"><BottomNavIcon name="stats" size={21} /></span>
          <div><small>AWENA · COACH PERSONNEL</small><strong>MON PROGRAMME DE LA SEMAINE</strong><span>3 séances courtes · parcours ajusté à ton profil</span></div>
          <div className="mssAcademyCoachCount"><strong>{coachDone}/3</strong><small>RÉALISÉES</small></div>
        </div>
        <div className="mssAcademyCoachTrack" role="progressbar" aria-label="Avancement du programme hebdomadaire" aria-valuemin={0} aria-valuemax={3} aria-valuenow={coachDone}>
          <span style={{ width: `${coachDone / 3 * 100}%` }} />
        </div>
        <div className="mssAcademyCoachSteps mssAcademyWeekCalendar" role="group" aria-label="Agenda des trois séances conseillées cette semaine">
          {coachPlan.steps.map((step, index) => <button key={step.id} type="button" onClick={() => setCoachSelectedIndex(index)}
            className={`${index === coachSelectedIndex ? "active" : ""} ${step.completedAt !== null ? "done" : ""}`}
            aria-label={`Séance ${index + 1} : ${step.title}${step.completedAt !== null ? ", réalisée" : ""}`} aria-pressed={index === coachSelectedIndex}>
            <span aria-hidden="true"><BottomNavIcon name={COACH_ICONS[step.action]} size={18} /></span>
            <span className="mssAcademyWeekDay">{["LUN","MER","VEN"][index] || "JOUR"}</span>
            <strong className="mssAcademyWeekDayNumber">{(() => {
              const today = new Date();
              const monday = new Date(today);
              monday.setDate(today.getDate() - ((today.getDay()+6)%7) + index*2);
              return String(monday.getDate()).padStart(2,"0");
            })()}</strong>
            <span className="mssAcademyWeekSession">SÉANCE {index + 1}</span>
            <b aria-hidden="true">{step.completedAt !== null ? "✓" : index === coachSelectedIndex ? "•" : ""}</b>
          </button>)}
        </div>
        <AcademyBodyChecklist participantId={participantId}/>
        <div className="mssAcademyCoachDetail">
          <div><small>{coachSelected?.completedAt !== null ? "SÉANCE TERMINÉE" : `SÉANCE ${coachSelectedIndex + 1} · ${coachSelected?.minutes || 4} MIN ENV.`}</small>
            <strong>{coachSelected?.title}</strong><p>{coachSelected?.detail}</p></div>
          <div className="mssAcademyCoachActions">
            <button type="button" className="voice" aria-label="Écouter le programme avec Awena" onClick={() => speak(`Cette semaine, je te propose trois séances adaptées à ton entraînement. Séance ${coachSelectedIndex + 1} : ${coachSelected?.title}. ${coachSelected?.detail}`)}>
              <BottomNavIcon name="live" size={18} />
            </button>
            <button type="button" className="primary" onClick={() => startCoachSession(coachSelectedIndex)}>{coachSelected?.completedAt !== null ? "REFAIRE" : "LANCER"} ›</button>
          </div>
        </div>
        {coachDone === 3 && <p className="mssAcademyCoachComplete">Programme terminé ! Les trois séances sont enregistrées pour cette semaine. Tu peux refaire un exercice ou continuer librement.</p>}
      </div></AcademyFloatingPanel>}
      {!showLibrary && <div className="mssAcademyFinishSpotlight">
        <div className="mssAcademyFinishIcon"><BottomNavIcon name="games" size={22} /></div>
        <div><strong>FINISH DO</strong><span>Combinaisons et plans B</span></div>
        <button type="button" onClick={() => openFinishCourse(screen === "practice")}>DÉCOUVRIR ›</button>
      </div>
      }
      {!showLibrary && screen === "learn" && finishPriority && finishSuggestedLesson && <button type="button" className="mssAcademyCoach mssAcademyWeekP13 mssAcademyWeekLaunch" aria-haspopup="dialog" aria-expanded={floatingPanel === "finish-tip"} onClick={()=>setFloatingPanel("finish-tip")}><BottomNavIcon name="stats" size={22}/> CONSEIL FINISH DO <span className="mssAcademyWeekChevron">›</span></button>}
      {floatingPanel === "finish-tip" && finishPriority && finishSuggestedLesson && <AcademyFloatingPanel title="CONSEIL FINISH DO" icon="games" onClose={()=>setFloatingPanel(null)}><p className="mssAcademyFloatingDescription">{finishPriority.label} · {finishPriority.hits}/{finishPriority.attempts} touches</p><button type="button" className="mssAcademyLibraryButton" onClick={()=>beginLesson(finishSuggestedLesson,screen==="practice")}>{finishSuggestedLesson.title} ›</button></AcademyFloatingPanel>}
      <div className="mssAcademyLibraryButton mssStanceEntryRail mssTechniqueEntryRail mssAcademyPerfectRail">
        <button type="button" className="mssAcademyLibraryButton" aria-haspopup="dialog" aria-expanded={floatingPanel === "perfect"} onClick={()=>setFloatingPanel("perfect")}><BottomNavIcon name="games" size={23}/><span>PERFECT SEGMENTS</span></button>
        <button type="button" className="mssAcademyLibraryButton" aria-haspopup="dialog" aria-expanded={floatingPanel === "technique"} onClick={()=>{setGuideTechnique(undefined);setTechniqueView(screen==="practice"?"practice":"guide");setFloatingPanel("technique");}}><TechniqueIcon icon="technique" size={23}/><span>TECHNIQUE</span></button>
        <button className="mssAcademyLibraryButton" type="button" aria-haspopup="dialog" aria-expanded={floatingPanel === "catalog"} onClick={()=>{
        setFinishOnly(false);setFamilyFilter("all");setLevelFilter("all");setSearch("");
        setLessonPage(0);setFiltersOpen(false);setFloatingPanel("catalog");
      } }><AcademyBookIcon size={23}/><span>CATALOGUE</span></button>
        <button type="button" className="mssAcademyLibraryButton mssPrivateGuideEntry" aria-expanded={floatingPanel === "guides"} onClick={()=>setFloatingPanel("guides")}><AcademyBookIcon size={23}/><span>GUIDES</span></button>
      </div>
      {floatingPanel === "catalog" && <AcademyFloatingPanel title={finishOnly ? "FINISH DO" : "CATALOGUE DES LEÇONS"} icon="book" onClose={()=>{setFloatingPanel(null);setFiltersOpen(false);}}>
        {renderList(screen === "practice")}
      </AcademyFloatingPanel>}
    </>}

    {lesson && <div className="mssAcademyPlayer">
      <div className="mssAcademyPlayerHead">
        <button type="button" onClick={closeLesson} aria-label="Retour au catalogue">‹ RETOUR</button>
        <div><small>{LEVELS[lesson.level]} · {FAMILIES[lesson.family]} · {lesson.minutes} MIN</small><h3>{lesson.title}</h3></div>
        <span>{phase === "intro" ? "1 / 3" : phase === "quiz" ? "2 / 3" : "3 / 3"}</span>
      </div>
      {phase === "intro" && <div className="mssAcademyStory">
        <small>AWENA T’EXPLIQUE</small><p>{lesson.intro}</p>
        <div className="mssAcademyInsight">{lesson.insight}</div>
        <div className="mssAcademyActions">
          <button type="button" onClick={() => speak(`${lesson.intro}. ${lesson.insight}`)}>🔊 RÉÉCOUTER AWENA</button>
          <button type="button" className="primary" onClick={() => { setPhase("quiz"); speak(questions[0]!.question); }}>J’AI COMPRIS ›</button>
        </div>
      </div>}
      {phase === "quiz" && activeQuestion && <div className="mssAcademyStory">
        <small>LES QUESTIONS D’AWENA · {quizIndex + 1} / {questions.length}</small>
        <div className="mssAcademyQuizTrack"><span style={{ width: `${(quizIndex + (checked ? 1 : 0)) / questions.length * 100}%` }}/></div>
        <p>{activeQuestion.question}</p>
        <div className="mssAcademyAnswers">{activeQuestion.answers.map((answer, index) =>
          <button key={`${index}:${answer}`} type="button" disabled={checked} onClick={() => setChoice(index)}
            aria-pressed={choice === index} className={`${choice === index ? "chosen" : ""} ${checked && index === activeQuestion.correct ? "correct" : ""} ${checked && choice === index && choice !== activeQuestion.correct ? "incorrect" : ""}`}>
            <span>{LETTERS[index]}</span>{academyDisplayTarget(answer)}</button>)}</div>
        {checked && <div role="status" className="mssAcademyInsight">
          {choice === activeQuestion.correct ? "✓ Bien joué ! " : "↻ Awena t’explique : "}{activeQuestion.explanation}
        </div>}
        <div className="mssAcademyActions">
          <button type="button" onClick={() => speak(checked ? activeQuestion.explanation : activeQuestion.question)}>🔊 {checked ? "RÉÉCOUTER" : "RÉPÉTER"}</button>
          {checked ? <button type="button" className="primary" onClick={nextLessonQuestion}>{quizIndex === questions.length - 1 ? "PASSER AUX FLÉCHETTES ›" : "QUESTION SUIVANTE ›"}</button>
            : <button type="button" className="primary" disabled={choice === null} onClick={submitLessonAnswer}>VÉRIFIER</button>}
        </div>
        <div className="mssAcademyMiniScore">{quizEarned} bonne{quizEarned > 1 ? "s" : ""} réponse{quizEarned > 1 ? "s" : ""} pour le moment</div>
      </div>}
      {(phase === "practice" || phase === "result") && <div className="mssAcademyPractice">
        <AcademyBodyChecklist participantId={participantId}/>
        <div className="mssAcademyMission"><small>EXERCICE RÉEL · SAISIE MSS</small><strong>{lesson.mission}</strong></div>
        <div className="mssAcademyScoreboard">
          {lesson.practice.kind === "checkout" ? <div><small>RESTANT</small><strong>{run.remaining}</strong></div> :
            <div><small>{lesson.practice.kind === "target" ? "CIBLE À TOUCHER" : "POINTS"}</small><strong>{lesson.practice.kind === "target" ? (lesson.practice.target ? academyDisplayTarget(lesson.practice.target) : "—") : run.points}</strong></div>}
          <div><small>FLÉCHETTES JOUÉES</small><strong>{run.darts} / {lesson.practice.maxDarts}</strong></div>
          {lesson.practice.kind === "checkout" ? <div><small>BUST</small><strong>{run.busts}</strong></div> : <div><small>QUIZ</small><strong>{quizAnswers.length ? `${quizEarned}/${questions.length}` : "—"}</strong></div>}
        </div>
        {run.lastMessage && <div className="mssAcademyFeedback" role="status">{run.lastMessage} {run.lastVisit.length ? `(${run.lastVisit.map(academyDisplayTarget).join(" · ")})` : ""}</div>}
        {phase === "practice" && <>
          
          <div className={`mssAcademyPad ${lesson.practice.kind === "target" ? "isAdaptive" : ""}`}><TrainingDartPad key={lesson.id} onVisit={onVisit} inputProfile={academyTrainingInput(lesson.practice)} enableMethods={false} allowQuickScore={false}
            storageKey="awena_academy" maxVisitDarts={lesson.practice.maxDarts - run.darts} /></div>
        </>}
        {phase === "result" && <div className="mssAcademyResult">
          <small>{run.won ? "MISSION RÉUSSIE" : "ENTRAÎNEMENT TERMINÉ"}</small>
          <h3>{savedScore === null ? (run.won ? "RÉUSSIE" : "À REFAIRE") : `${savedScore} / 100`}</h3>
          <p>{savedScore!==null?`Quiz : ${quizEarned}/${quizAnswers.length} · `:""} {run.darts} fléchette{run.darts > 1 ? "s" : ""} · {run.busts} BUST. {run.won ? "La réussite est enregistrée !" : "Continue : chaque tentative compte."}</p>
          <div className="mssAcademyActions">
            <button type="button" onClick={() => speak(run.won ? `Bravo pour cette mission ! ${savedScore===null?"Mission réussie.":`Résultat ${savedScore} sur 100.`}` : `Tu progresses avec chaque essai. ${savedScore===null?"Mission à refaire.":`Résultat ${savedScore} sur 100.`}`)}>🔊 AWENA</button>
            <button type="button" onClick={startPractice}>RECOMMENCER L’EXERCICE</button>
            <button type="button" className="primary" onClick={closeLesson}>AUTRES LEÇONS ›</button>
          </div>
        </div>}
      </div>}
    </div>}

    {screen === "review" && !lesson && !round.length && <div className="mssAcademyReviewDashboard">
      <div className="mssAcademyQuizHeader">
        <div><small>AWENA SE SOUVIENT DE TES DIFFICULTÉS</small><h3>MES RÉVISIONS PERSONNALISÉES</h3>
          <details className="mssAcademyReviewExplanation"><summary>COMMENT FONCTIONNENT LES RÉVISIONS ?</summary><p>Les erreurs aux leçons et aux Quiz express deviennent de petites séances de rattrapage. Chaque réussite espace la prochaine révision : 1, 3 puis 7 jours.</p></details></div>
        {!round.length && <button type="button" disabled={reviewInsights.due === 0} onClick={newReviewRound}>{reviewInsights.due ? `RÉVISER ${Math.min(10, reviewInsights.due)} QUESTION${Math.min(10, reviewInsights.due) > 1 ? "S" : ""} ›` : "AUCUNE RÉVISION DUE"}</button>}
      </div>
      <div className="mssAcademyStats mssAcademyReviewStats">
        <div><small>À REVOIR MAINTENANT</small><strong>{reviewInsights.due}</strong></div>
        <div><small>EN CONSOLIDATION</small><strong>{reviewInsights.toConsolidate}</strong></div>
        <div><small>MAÎTRISÉES APRÈS ERREUR</small><strong>{reviewInsights.mastered}</strong></div>
      </div>
      {!round.length && <div className="mssAcademyReviewAdvice">
        {reviewInsights.due ? <>Awena a repéré les notions à renforcer. Lance une session courte, puis essaie les exercices réels pour consolider ta précision.</> :
          reviewInsights.toConsolidate ? <>Toutes tes révisions sont à jour. Prochain rappel à partir du {new Date(reviewInsights.nextDueAt!).toLocaleDateString("fr-FR", { day:"numeric", month:"long" })}. Tu peux continuer les leçons et Quiz express.</> :
          <>Aucune erreur enregistrée pour ce profil. Fais quelques leçons ou un Quiz express : Awena repérera automatiquement les réponses à travailler.</>}
      </div>}
      {!!reviewInsights.focusLessonId && !round.length && <button type="button" className="mssAcademyReviewFocus" onClick={() => beginLesson(CATALOGUE.find(item => item.id === reviewInsights.focusLessonId)!)}>
        <span className="mssAcademyReviewFocusIcon" aria-hidden="true"><BottomNavIcon name="games" size={18} /></span>
        <span><small>LEÇON RECOMMANDÉE PAR AWENA</small><strong>{CATALOGUE.find(item => item.id === reviewInsights.focusLessonId)?.title}</strong><span>Revoir l'explication et s'entraîner sur la cible MSS</span></span><b>›</b>
      </button>}
    </div>}
    {(screen === "quiz" || screen === "review") && !lesson && (screen === "quiz" || !!round.length) && <div className="mssAcademyQuizPanel">
      <div className="mssAcademyQuizHeader">
        <div><h3>{roundMode === "review" ? `RÉVISION CIBLÉE · ${round.length} QUESTIONS` : "QUIZ EXPRESS · 10 QUESTIONS"}</h3>
          {!round.length && <p>Calcul, doubles et finishs. Aucun lancer nécessaire.</p>}</div>
        {!round.length && screen !== "quiz" && <button type="button" onClick={newQuizRound}>COMMENCER ›</button>}
        {!!round.length && !roundFinished && <button type="button" onClick={()=>{if(window.confirm("Quitter ce quiz ? Les réponses déjà validées restent enregistrées."))switchScreen(screen);}}>QUITTER</button>}
      </div>
      {!round.length && screen === "quiz" && <div className="mssAcademyQuizShow">
        <div className="mssAcademyQuizPresenter">
          <img src="/awena/awena-bot-medallion.webp" alt="Awena, présentatrice du Quiz Express" loading="lazy" />
          <div><small>AWENA PRÉSENTE</small><strong>LE GRAND QUIZ MSS</strong>
            <span>Calcul, doubles et finishs · {questionTotal} questions disponibles</span></div>
        </div>
        <button type="button" className="mssAcademyQuizBuzzer" onClick={newQuizRound} aria-label="Appuyer sur le buzzer pour commencer le Quiz Express"><span className="mssAcademyBuzzerLight" aria-hidden="true">●</span><strong>BUZZER</strong><small>COMMENCER LES 10 QUESTIONS</small></button>
        <div className="mssAcademyQuizKpis">
          <div><small>QUIZ JOUÉS</small><strong>{quizStats.rounds}</strong></div>
          <div><small>RECORD</small><strong>{quizStats.rounds ? quizStats.best + "%" : "—"}</strong></div>
          <div><small>DERNIER</small><strong>{quizStats.rounds ? quizStats.latest + "%" : "—"}</strong></div>
          <div><small>RÉUSSITES</small><strong>{quizStats.correct}/{quizStats.questions}</strong></div>
        </div>
      </div>}
      {!!round.length && !roundFinished && currentRoundQuestion && <div className="mssAcademyStory">
        <small>{LEVELS[currentRoundQuestion.level]} · {currentRoundQuestion.lessonTitle} · QUESTION {roundIndex + 1} / {round.length}</small>
        <div className="mssAcademyQuizTrack"><span style={{width:`${(roundIndex + (roundChecked ? 1 : 0))/round.length*100}%`}} /></div>
        <p>{currentRoundQuestion.question}</p>
        <div className="mssAcademyAnswers">{currentRoundQuestion.answers.map((answer,index) =>
          <button type="button" key={`${index}:${answer}`} aria-pressed={roundChoice === index} disabled={roundChecked}
            className={`${roundChoice === index ? "chosen" : ""} ${roundChecked && currentRoundQuestion.correct === index ? "correct" : ""} ${roundChecked && roundChoice === index && roundChoice !== currentRoundQuestion.correct ? "incorrect" : ""}`}
            onClick={() => setRoundChoice(index)}><span>{LETTERS[index]}</span>{academyDisplayTarget(answer)}</button>)}</div>
        {roundChecked && <div className="mssAcademyInsight" role="status">
          {roundChoice === currentRoundQuestion.correct ? "✓ Bonne réponse ! " : "↻ Correction d'Awena : "}{currentRoundQuestion.explanation}
        </div>}
        <div className="mssAcademyActions">
          <button type="button" onClick={() => speak(roundChecked ? currentRoundQuestion.explanation : currentRoundQuestion.question)}>🔊 RÉÉCOUTER</button>
          {roundChecked ? <button type="button" className="primary" onClick={nextRoundQuestion}>{roundIndex === round.length - 1 ? "VOIR MON SCORE ›" : "QUESTION SUIVANTE ›"}</button>
            : <button type="button" className="primary" disabled={roundChoice === null} onClick={verifyRoundAnswer}>VALIDER</button>}
        </div>
        <div className="mssAcademyMiniScore">{quizCorrectCount(round, roundAnswers)} / {roundAnswers.length} réponses correctes</div>
      </div>}
      {roundFinished && <div className="mssAcademyResult">
        <small>{roundMode === "review" ? "RÉVISION TERMINÉE" : "QUIZ TERMINÉ"}</small><h3>{quizCorrectCount(round, roundAnswers)} / {round.length}</h3>
        <p>{roundMode === "review" ? `Awena a mis à jour tes rappels. ${reviewInsights.due ? `${reviewInsights.due} question${reviewInsights.due > 1 ? "s" : ""} encore à revoir.` : "Toutes les questions dues sont révisées !"}` : quizCorrectCount(round, roundAnswers) >= 8 ? "Excellent ! Awena te propose de garder ces bons réflexes." : "Bien joué pour cet entraînement. Recommence pour consolider les réponses difficiles."}</p>
        <div className="mssAcademyActions"><button type="button" onClick={() => speak(`Tu as ${quizCorrectCount(round, roundAnswers)} bonnes réponses sur ${round.length}.`)}>🔊 AWENA</button>
          {roundMode === "review" && reviewInsights.focusLessonId && <button type="button" onClick={() => {
            const target = CATALOGUE.find(item => item.id === reviewInsights.focusLessonId);
            if (target) beginLesson(target, true);
          }}>🎯 EXERCICE SUR LA CIBLE</button>}
          {roundMode === "express" && reviewInsights.due > 0 && <button type="button" onClick={() => switchScreen("review")}>RÉVISER MES ERREURS ({reviewInsights.due})</button>}
          <button type="button" className="primary" disabled={roundMode === "review" && reviewInsights.due === 0} onClick={roundMode === "review" ? newReviewRound : newQuizRound}>{roundMode === "review" ? "RÉVISION SUIVANTE ›" : "NOUVEAU QUIZ ›"}</button></div>
      </div>}
      {(roundFinished || screen === "review" && !round.length) && <div className="mssAcademyMiniScore">{roundMode === "review" ? `Réponses travaillées : ${reviewInsights.reviewed} · Questions encore dues : ${reviewInsights.due}` : `Quiz joués : ${quizStats.rounds} · Meilleur score : ${quizStats.rounds?`${quizStats.best} %`:"—"} · Dernier : ${quizStats.rounds?`${quizStats.latest} %`:"—"}`}</div>}
    </div>}

    {screen === "progress" && !lesson && <div className="mssAcademyProgress">
      <nav className="mssAcademyP22ProgressNav mssAcademyProgressIconRail" aria-label="Tableau de bord et détails">{([['summary','BILAN','stats'],['lessons','LEÇONS','book'],['coach','COACH','agenda'],['finish','FINISH DO','games']] as const).map(([id,label,icon])=><button key={id} type="button" title={label} aria-label={label} aria-pressed={id === "summary" ? progressSummaryOpen : progressView === id} onClick={() => id === "summary" ? (setProgressView("summary"),setProgressSummaryOpen(true)) : (setProgressSummaryOpen(false),setProgressView(id))} aria-haspopup="dialog" aria-expanded={id === "summary" ? progressSummaryOpen : progressView === id}>{icon === "book" ? <AcademyBookIcon size={24}/> : <BottomNavIcon name={icon} size={24}/>}<span>{label}</span></button>)}</nav>
      {progressView==='coach' && <AcademyFloatingPanel title="COACH AWENA" icon="agenda" onClose={()=>setProgressView('summary')}>
      <button type="button" className="mssAcademyCoachProgress" onClick={() => { switchScreen("learn"); setCoachSelectedIndex(academyCoachNextStep(coachPlan)); }}>
        <span className="mssAcademyCoachLogo" aria-hidden="true"><BottomNavIcon name="stats" size={20} /></span>
        <span><small>MON PROGRAMME AWENA</small><strong>{coachDone} / 3 séances réalisées cette semaine</strong></span>
        <span aria-hidden="true">›</span>
      </button>
      <section className="mssAcademyCoachReport" aria-label="Bilan du Coach Awena sur huit semaines">
        <div className="mssAcademyCoachReportHead">
          <span className="mssAcademyCoachLogo" aria-hidden="true"><BottomNavIcon name="stats" size={20} /></span>
          <div><small>AWENA · SUIVI DE RÉGULARITÉ</small><strong>MON BILAN · 8 SEMAINES</strong></div>
          <button type="button" aria-label="Écouter le bilan d'Awena" title="Awena lit mon bilan" onClick={() => speak(coachSummary)}>
            <BottomNavIcon name="live" size={18} /> <span>AWENA</span>
          </button>
        </div>
        <div className="mssAcademyCoachReportNumbers">
          <div><strong>{coachReport.completedSessions}</strong><small>SÉANCES</small></div>
          <div><strong>{coachReport.completedWeeks}</strong><small>SEMAINES COMPLÈTES</small></div>
          <div><strong>{coachReport.streak}</strong><small>SÉRIE EN COURS</small></div>
        </div>
        <div className="mssAcademyCoachReportWeeks" aria-label="Séances validées chaque semaine">
          {coachReport.weeks.map((entry, index) => <div key={entry.week} className="mssAcademyCoachReportWeek"
            title={`Semaine du ${new Date(`${entry.week}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} : ${entry.completed} séance(s) sur 3`}>
            <div className="mssAcademyCoachReportBar" aria-label={`${entry.completed} séance(s) validée(s) sur 3`}>
              <span style={{ height: `${entry.completed / 3 * 100}%` }} />
            </div>
            <small>{index === coachReport.weeks.length - 1 ? "ACT." : new Date(`${entry.week}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>
          </div>)}
        </div>
        <p>{coachSummary}</p>
        <small className="mssAcademyCoachReportNote">Les semaines précédentes sont conservées à partir de cette mise à jour, sur cet appareil et pour ce profil. Seules les séances terminées sont comptées.</small>
      </section>
      </AcademyFloatingPanel>}
      {progressView==='finish' && <AcademyFloatingPanel title="FINISH DO · MON SUIVI" icon="games" onClose={()=>setProgressView('summary')}>
        <FinishDoWeeklyPanel progress={finishProgress} academyProgress={progress} participantId={participantId} onPractice={(target) => setFinishPracticeTarget(target)} onReview={(aim) => {
        const selected = CATALOGUE.find(item => item.id === finishDoLessonForAim(aim));
        if (selected) beginLesson(selected);
      }} />
      </AcademyFloatingPanel>}
      <>
      <div className="mssAcademyProgressTeaser">
        <div><small>PARCOURS ACADÉMIE</small><strong>{attempted}/{CATALOGUE.length}</strong><span>leçons explorées</span></div>
        <div><small>MEILLEUR QUIZ</small><strong>{quizStats.rounds ? quizStats.best + "%" : "—"}</strong><span>{quizStats.rounds} quiz joués</span></div>
      </div>
      {progressSummaryOpen && <AcademyFloatingPanel title="BILAN ACADÉMIE" icon="stats" onClose={()=>setProgressSummaryOpen(false)}>
              <div className="mssAcademyStats mssAcademyStatsSix">
        <div><small>LEÇONS EXPLORÉES</small><strong>{attempted}/{CATALOGUE.length}</strong></div>
        <div><small>MAÎTRISÉES (80+)</small><strong>{mastered}</strong></div>
        <div><small>LEÇONS JOUÉES</small><strong>{attempts}</strong></div>
        <div><small>QUIZ EXPRESS</small><strong>{quizStats.rounds}</strong></div>
        <div><small>MEILLEUR QUIZ</small><strong>{quizStats.best}%</strong></div>
        <div><small>RÉPONSES JUSTES</small><strong>{quizStats.correct}/{quizStats.questions}</strong></div>
      </div>

        <button type="button" className="mssAcademyLibraryButton" onClick={()=>{setProgressSummaryOpen(false);setGuideTechnique(undefined);setTechniqueView("history");setFloatingPanel("technique");}}><TechniqueIcon icon="technique" size={20}/> TECHNIQUE · MON BILAN ›</button>
        <p className="mssAcademyFloatingDescription">Statistiques enregistrées pour ton profil, issues des leçons, quiz et séances terminées.</p>
      </AcademyFloatingPanel>}
      <button type="button" className="mssAcademyReviewFocus" onClick={() => switchScreen("review")}>
        <span className="mssAcademyReviewFocusIcon" aria-hidden="true"><BottomNavIcon name="agenda" size={18} /></span>
        <span><small>RÉVISIONS ADAPTATIVES</small><strong>{reviewInsights.due} question{reviewInsights.due > 1 ? "s" : ""} à revoir maintenant</strong><span>{reviewInsights.mastered} question{reviewInsights.mastered > 1 ? "s" : ""} consolidée{reviewInsights.mastered > 1 ? "s" : ""} après trois réussites</span></span><b>›</b>
      </button>
      <details><summary>À propos des données</summary><p>Les résultats sont conservés sur cet appareil pour ce profil. Les missions libres ne valident pas la théorie.</p></details>
      </>
      {progressView==='lessons' && <AcademyFloatingPanel title="PROGRESSION PAR LEÇON" icon="home" onClose={()=>setProgressView('summary')}>
      <div className="mssAcademyProgressTitle"><strong>Parcours par leçon</strong><span>{CATALOGUE.length} leçons · page {progressPage + 1}/{progressPageCount}</span></div>
      {visibleProgress.map(item => {
        const row = progress[item.id];
        return <button type="button" className="mssAcademyProgressRow" key={item.id} onClick={() => beginLesson(item)}>
          <span className="mssAcademyProgressIcon" aria-hidden="true"><BottomNavIcon name={FAMILY_ICONS[item.family]} size={18} /></span>
          <strong>{item.title}</strong><span>{row?.attempts ? `${row.best}/100 · ${row.attempts} essai${row.attempts > 1 ? "s" : ""}` : "À découvrir"}{row?.practiceAttempts ? ` · ${row.practiceSuccesses||0}/${row.practiceAttempts} missions` : ""}</span>
          <div className="mssAcademyProgressTrack"><span style={{ width: `${row?.best || 0}%` }}/></div>
        </button>;
      })}
      {CATALOGUE.length > PROGRESS_PER_PAGE && <nav className="mssAcademyPager" aria-label="Pages de progression">
        <button type="button" onClick={() => setProgressPage(page => Math.max(0, page - 1))} disabled={progressPage === 0} aria-label="Page précédente de progression">‹</button>
        <span>Page {progressPage + 1} / {progressPageCount}</span>
        <button type="button" onClick={() => setProgressPage(page => Math.min(progressPageCount - 1, page + 1))} disabled={progressPage >= progressPageCount - 1} aria-label="Page suivante de progression">›</button>
      </nav>}
      </AcademyFloatingPanel>}
    </div>}

    </>}
    </div>
  </section>;
}
