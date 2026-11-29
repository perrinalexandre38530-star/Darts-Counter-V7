// ============================================
// TRAINING — Evolution
// Objectif : difficulté adaptative
// Exact S/D/T/BULL/DBULL/MISS telemetry is persisted for every dart.
// ============================================

import React, { useMemo, useState } from "react";
import TrainingPlayLayout from "../../ui/TrainingPlayLayout";
import { mssHitColor } from "../../../lib/mssVisualCharter";
import { normalizeTrainingDart, parseTrainingTarget } from "../../lib/trainingDarts";
import TrainingResultModal from "../../ui/TrainingResultModal";
import TrainingScoreInput from "../../ui/TrainingScoreInput";
import { TrainingEngine } from "../../engine/trainingEngine";
import { computeTrainingStats } from "../../engine/trainingStats";
import type { TrainingTarget } from "../../engine/trainingTypes";
import { appendTrainingVisit, recordSoloTrainingResult } from "../../stats/trainingSessionRecorder";

const LEVELS: TrainingTarget[][] = [
  [{ label: "20", value: 20 }],
  [{ label: "T20", value: 20, multiplier: 3 }],
  [{ label: "D20", value: 20, multiplier: 2 }],
  [{ label: "BULL", value: "BULL" }],
];

function exactDartFromTrainingThrow(target: TrainingTarget | null, score: number) {
  if (!target) return "MISS";
  const label = String(target.label || "").trim().toUpperCase();
  if (label) return label;
  if (target.value === "BULL") return "BULL";
  if (target.value === "DBULL") return "DBULL";
  const value = Number(target.value || 0);
  const mult = Number(target.multiplier || 1);
  if (value >= 1 && value <= 20) return `${mult === 3 ? "T" : mult === 2 ? "D" : "S"}${value}`;
  if (score === 50) return "DBULL";
  if (score === 25) return "BULL";
  return "MISS";
}

export default function EvolutionPlay({ config, onExit }: { config: any; onExit: () => void }) {
  const engine = useMemo(() => new TrainingEngine({ mode: "EVOLUTION" }), []);
  const [level, setLevel] = useState(0);
  const [ended, setEnded] = useState(false);
  const [exactOpen,setExactOpen]=useState(false);
  const startedAtRef = React.useRef(Date.now());
  const visitHistoryRef = React.useRef<any[]>([]);
  const recordedRef = React.useRef(false);

  const target = LEVELS[level][0];

  function onThrow(actualTarget: TrainingTarget | null, hit: boolean, score: number) {
    if (ended || engine.state.finished) return;
    setExactOpen(false);
    appendTrainingVisit(visitHistoryRef.current, [exactDartFromTrainingThrow(actualTarget, score)], {
      roundIndex: level,
      result: target.label,
    });

    const exactTargetHit =
      hit &&
      actualTarget?.value === target.value &&
      Number(actualTarget?.multiplier || 1) === Number(target.multiplier || 1);

    engine.throw(actualTarget, exactTargetHit, score);
    if (exactTargetHit) {
      if (level + 1 < LEVELS.length) setLevel((value) => value + 1);
      else {
        engine.finish(true);
        setEnded(true);
      }
    } else {
      engine.finish(false);
      setEnded(true);
    }
  }

  const stats = computeTrainingStats(engine.state);

  React.useEffect(() => {
    if (!ended || recordedRef.current) return;
    recordedRef.current = true;
    const endedAt = Number(engine.state.endedAt || Date.now()) || Date.now();
    recordSoloTrainingResult({
      modeId: "training_evolution",
      config,
      participantIds: Array.isArray(config?.selectedPlayerIds) ? config.selectedPlayerIds : [],
      startedAt: startedAtRef.current,
      endedAt,
      darts: Number(stats.darts || 0),
      hits: Number(stats.hits || 0),
      points: Number(stats.score || 0),
      success: engine.state.success === true,
      visitHistory: visitHistoryRef.current,
      metrics: {
        score: Number(stats.score || 0),
        accuracyPercent: stats.hitRate * 100,
        levelReached: Math.min(LEVELS.length, level + 1),
        levelsTotal: LEVELS.length,
        durationMs: Math.max(0, endedAt - startedAtRef.current),
      },
    });
  }, [config, ended, engine.state.endedAt, engine.state.success, level, stats]);

  return (
    <>
      <TrainingPlayLayout
        liveVisits={visitHistoryRef.current}
        onExit={onExit}
        title="EVOLUTION" tickerId="training_evolution"
        participant={config?.activeParticipant} playerScore={stats.score} dartsPlayed={stats.darts}
        eyebrow={`NIVEAU ${level+1}/${LEVELS.length}`} target={target.label}
        progress={{value:ended && engine.state.success ? LEVELS.length : level,max:LEVELS.length,label:"NIVEAUX VALIDÉS"}}
        kpis={[{label:"SCORE",value:stats.score},{label:"FLÉCHETTES",value:stats.darts},{label:"PRÉCISION",value:`${Math.round(stats.hitRate*100)}%`}]}
        rules={
          <>
            <p>La difficulté augmente à chaque réussite.</p>
            <p>Une erreur met fin à la session.</p>
          </>
        }
      >
        <div className="mssAdaptivePad">
          {exactOpen ? <><button className="mssAdaptiveOther" type="button" onClick={()=>setExactOpen(false)}>← Retour à la cible utile</button><TrainingScoreInput disabled={ended} onThrow={onThrow}/></> : <>
            <div className="mssAdaptiveKeys" style={{gridTemplateColumns:"repeat(2,minmax(0,1fr))"}}>
              {[parseTrainingTarget(target.label),{v:0,mult:1 as const,label:"MISS"}].filter(Boolean).map(raw=>{
                const dart=normalizeTrainingDart(raw);
                return <button key={dart.label} type="button" disabled={ended} className={dart.miss?"isMiss":""} style={{"--hit":mssHitColor(dart),color:dart.miss?"#482a0c":"#fff"} as React.CSSProperties} onClick={()=>onThrow(dart.miss?null:target,!dart.miss,dart.score)}>{dart.bull ? "BULL 25" : dart.label}</button>;
              })}
            </div>
            <button className="mssAdaptiveOther" type="button" disabled={ended} onClick={()=>setExactOpen(true)}>Autre impact · saisie exacte</button>
          </>}
        </div>
      </TrainingPlayLayout>

      <TrainingResultModal
        open={ended}
        stats={stats}
        success={engine.state.success === true}
        onClose={onExit}
      />
    </>
  );
}
