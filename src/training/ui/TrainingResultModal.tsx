import React from "react";
import type { TrainingStats } from "../engine/trainingStats";
import { useAwenaOptional } from "../../awena/AwenaProvider";
import HubGlyph from "./TrainingHubGlyph";
import { buildTrainingTechnicalAdvice } from "../profile/trainingTechnicalCoaching";

export type TrainingResultMetric = {
  label: string;
  value: React.ReactNode;
};

export default function TrainingResultModal({
  open,
  success,
  title,
  stats,
  metrics = [],
  summaryCards,
  onClose,
  actionLabel = "RETOUR AU TRAINING",
  note = null,
  coachFocus,
  precisionAvailable = false,
  correctiveRoute,
  onStartCorrection,
}: {
  open: boolean;
  success: boolean;
  title?: string;
  stats: TrainingStats;
  metrics?: TrainingResultMetric[];
  summaryCards?: TrainingResultMetric[];
  onClose: () => void;
  actionLabel?: string;
  note?: React.ReactNode;
  coachFocus?: string;
  /** True only for individual hit data, never for aggregated visit scores. */
  precisionAvailable?: boolean;
  correctiveRoute?: { exerciseId: string; exerciseTitle: string; reason: string; actionLabel: string } | null;
  onStartCorrection?: (exerciseId: string) => void;
}) {
  const awena = useAwenaOptional();
  if (!open) return null;

  const accent = success ? "#27dcff" : "#ff5f9e";
  const safeDarts = Math.max(0, Number((stats as any)?.darts || 0));
  const safeHits = Math.max(0, Number((stats as any)?.hits || 0));
  const hitRate = Math.max(0, Number((stats as any)?.hitRate || 0));
  const score = Math.max(0, Number((stats as any)?.score || 0));
  const advice = buildTrainingTechnicalAdvice({
    focus: coachFocus || title, success, darts: safeDarts, hits: safeHits, score, precisionAvailable,
  });

  const exerciseMetric = metrics.find(m=>/^EXERCICE$/i.test(m.label));
  const mainCards = summaryCards?.length ? summaryCards.slice(0,4) : metrics.length
    ? [...metrics.filter(m => !/^(EXERCICE|DARTS|FLÉCHETTES|FLÉCHETTES UTILISÉES)$/i.test(m.label)).slice(0,3), {label:"DARTS",value:safeDarts}]
    : [{label:"SCORE",value:Math.round(score)},{label:"DARTS",value:safeDarts},{label:"HITS",value:precisionAvailable?safeHits:"—"},{label:"PRÉCISION",value:precisionAvailable&&safeDarts>0?`${Math.round(hitRate*100)}%`:"—"}];
  const secondary = metrics.filter(m => m !== exerciseMetric && !mainCards.some(c => c.label === m.label || (/^DARTS$/i.test(c.label) && /^(DARTS|FLÉCHETTES|FLÉCHETTES UTILISÉES)$/i.test(m.label))));
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 700,
        display: "grid",
        placeItems: "center",
        padding: "max(8px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom))",
        boxSizing: "border-box",
        background: "rgba(0,0,0,.82)",
        backdropFilter: "blur(7px)",
      }}
    >
      <div
        role="dialog" aria-modal="true" aria-label={title || "Bilan de l’exercice"}
        style={{
          width: "min(560px,100%)",
          boxSizing: "border-box",
          maxHeight: "min(88dvh,calc(100dvh - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom)))",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          borderRadius: 24,
          border: `1px solid ${accent}88`,
          background: "linear-gradient(160deg,rgba(7,27,41,.99),rgba(2,9,17,.99))",
          color: "#fff",
          padding: "clamp(10px,3vw,18px)",
          boxShadow: `0 28px 80px rgba(0,0,0,.78), 0 0 28px ${accent}22`,
        }}
      >
        <div className="mssTrainingResultHeadingP19" style={{
            color: accent,
            fontSize: 18,
            fontWeight: 950,
            textTransform: "uppercase",
            letterSpacing: 0.8,
          }}
        >
          <HubGlyph name={success ? "mastery" : "precision"} size={26}/>{title || (success ? "Session réussie" : "Session terminée")}
        </div>
        {exerciseMetric && <div className="mssTrainingP25ResultExercise">{exerciseMetric.value}</div>}
        <div className="mssTrainingResultBodyP19">
        <div
          className="mssTrainingResultKpis"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4,minmax(0,1fr))",
            gap: 8,
            marginTop: 14,
          }}
        >
          {mainCards.map(card => [card.label,card.value] as const).map(([label, value]) => (
            <div
              key={String(label)}
              style={{
                minWidth: 0,
                padding: "9px 6px",
                textAlign: "center",
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,.11)",
                background: "rgba(0,0,0,.30)",
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 0.7, opacity: 0.58 }}>
                {label}
              </div>
              <div
                style={{
                  marginTop: 3,
                  fontSize: 23,
                  fontWeight: 950,
                  color: accent,
                  overflow: "hidden",
                  overflowWrap: "anywhere",
                }}
              >
                {value}
              </div>
            </div>
          ))}
        </div>

        {secondary.length ? (
          <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="progress" size={22}/> DÉTAILS DU RÉSULTAT</summary><div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2,minmax(0,1fr))",
              gap: 8,
              marginTop: 10,
            }}
          >
            {secondary.map((metric, index) => (
              <div
                key={`${metric.label}-${index}`}
                style={{
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,.10)",
                  background: "rgba(255,255,255,.035)",
                  padding: "9px 10px",
                }}
              >
                <div style={{ fontSize: 9.5, opacity: 0.58, fontWeight: 900, letterSpacing: 0.55 }}>
                  {metric.label}
                </div>
                <div style={{ marginTop: 3, fontWeight: 950, fontSize: 14.5 }}>{metric.value}</div>
              </div>
            ))}
          </div></details>
        ) : null}

        {note ? <div style={{ marginTop: 10 }}>{note}</div> : null}

        <details className="mssTrainingDetailAccordionP13 mssTrainingCoachCorrection" aria-label="Conseil Awena"><summary><HubGlyph name="coach" size={24}/> CONSEIL AWENA</summary>
          <div className="mssTrainingCoachCorrectionTitle">
            <div><small>AWENA · CORRECTION TECHNIQUE</small><strong>{advice.title}</strong></div>
            <button type="button" onClick={() => { void awena?.say(`${advice.observation} ${advice.correction} ${advice.nextStep}`); }} disabled={!awena}
              aria-label="Écouter la correction technique" title="Écouter avec la voix Awena">🔊</button>
          </div>
          <p>{advice.observation}</p>
          <p><b>À travailler :</b> {advice.correction}</p>
          <div className="mssTrainingCoachNext">↻ {advice.nextStep}</div>
          {correctiveRoute && onStartCorrection && <div className="mssTrainingCorrectiveAction">
            <div><small>EXERCICE CONSEILLÉ</small><strong>{correctiveRoute.exerciseTitle}</strong><span>{correctiveRoute.reason}</span></div>
            <button type="button" onClick={() => onStartCorrection(correctiveRoute.exerciseId)}
              aria-label={`${correctiveRoute.actionLabel} : ${correctiveRoute.exerciseTitle}`}>
              ◎ {correctiveRoute.actionLabel}
            </button>
          </div>}
        </details>
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{
            width: "100%",
            flexShrink: 0,
            height: 46,
            marginTop: 16,
            borderRadius: 999,
            border: `1px solid ${accent}88`,
            background: success
              ? "linear-gradient(180deg,#39e4ff,#09afd9)"
              : "linear-gradient(180deg,#ff83b5,#ef397f)",
            color: "#071018",
            fontWeight: 950,
            cursor: "pointer",
          }}
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
