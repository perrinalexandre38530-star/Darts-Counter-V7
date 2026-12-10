// ============================================
// src/hooks/useCricketStatsRecorder.ts
// Enregistreur de stats Cricket par fléchette
// - logDart(...) à appeler à chaque fléchette validée
// - computeLegStatsForPlayer(...) en fin de manche
// ============================================

import React from "react";
import {
  type CricketDartEvent,
  type CricketLegStats,
  type CricketPlayerId,
  type CricketSegmentId,
  type CricketRing,
  computeCricketLegStats,
} from "../lib/cricketStats";

type LogDartArgs = {
  matchId?: string;
  setId?: string;
  legId: string;

  playerId: CricketPlayerId;
  visitIndex: number;
  dartIndex: 0 | 1 | 2;

  segment: CricketSegmentId | "MISS";
  ring: CricketRing;

  marks: number;
  goalCredits?: CricketDartEvent["goalCredits"];
  rawScore: number;
  scoredPoints: number;
  inflictedPoints?: number;

  beforeMarksOnSegment: number;
  afterMarksOnSegment: number;
  closedSegmentNow: boolean;

  leadingBeforeThrow?: boolean;
  winningThrow?: boolean;
};

type ComputeOptions = {
  scoringVariant?: "points" | "no-points" | "cut-throat";
  variantId?: string;
  cutThroat?: boolean;
  mode?: "solo" | "teams";
  teamId?: string;
  teamName?: string;
  won?: boolean;
  opponentTotalPoints?: number;
  opponentLabel?: string;
};

export function useCricketStatsRecorder(initialLegId: string, initialEvents: CricketDartEvent[] = [], initialStartedAt?: number) {
  const eventsRef = React.useRef<CricketDartEvent[]>(initialEvents);
  const legIdRef = React.useRef<string>(initialLegId);
  const startedAtRef = React.useRef<number>(initialStartedAt || Date.now());

  // À appeler quand tu démarres une NOUVELLE manche
  const resetLeg = (newLegId: string) => {
    legIdRef.current = newLegId;
    eventsRef.current = [];
    startedAtRef.current = Date.now();
  };

  // À appeler à CHAQUE fléchette validée
  const logDart = (args: LogDartArgs) => {
    const now = Date.now();

    const evt: CricketDartEvent = {
      legId: args.legId,
      setId: args.setId,
      matchId: args.matchId,
      playerId: args.playerId,
      visitIndex: args.visitIndex,
      dartIndex: args.dartIndex,
      segment: args.segment,
      ring: args.ring,
      marks: args.marks,
      goalCredits: args.goalCredits,
      rawScore: args.rawScore,
      scoredPoints: args.scoredPoints,
      inflictedPoints: args.inflictedPoints,
      beforeMarksOnSegment: args.beforeMarksOnSegment,
      afterMarksOnSegment: args.afterMarksOnSegment,
      closedSegmentNow: args.closedSegmentNow,
      leadingBeforeThrow: args.leadingBeforeThrow,
      winningThrow: args.winningThrow,
      timestamp: now,
    };

    const last = eventsRef.current[eventsRef.current.length - 1];
    if (last && last.legId === evt.legId && last.playerId === evt.playerId &&
        last.visitIndex === evt.visitIndex && last.dartIndex === evt.dartIndex) {
      eventsRef.current[eventsRef.current.length - 1] = evt;
    } else {
      eventsRef.current.push(evt);
    }
  };

  // À utiliser en fin de manche pour UN joueur
  const computeLegStatsForPlayer = (
    playerId: CricketPlayerId,
    options?: ComputeOptions
  ): CricketLegStats => {
    const legId = legIdRef.current;
    const events = eventsRef.current;
    const endedAt =
      events.length > 0 ? events[events.length - 1].timestamp : Date.now();

    return computeCricketLegStats(legId, playerId, events, {
      mode: options?.mode,
      teamId: options?.teamId,
      teamName: options?.teamName,
      won: options?.won,
      opponentTotalPoints: options?.opponentTotalPoints,
      opponentLabel: options?.opponentLabel,
      startedAt: startedAtRef.current,
      endedAt,
      scoringVariant: options?.scoringVariant,
      variantId: options?.variantId,
      cutThroat: options?.cutThroat,
    });
  };

  return {
    eventsRef,
    logDart,
    computeLegStatsForPlayer,
    resetLeg,
  };
}
