import { getX01SetTieBreak } from "./x01FlowV3";
// =============================================================
// src/components/x01v3/X01LegOverlayV3.tsx
// Overlay fin de manche / set / match pour X01 V3
// - Style néon + trophée 🏆
// - 1v1 : duel avec avatars alignés + scoreboard central
// - 3+ joueurs : classement final simple
// - Boutons : Manche suivante / Rejouer / Nouvelle partie / Résumé / Terminer la partie
// - Mini stats : vainqueur en doré / perdant en blanc
// =============================================================

import React from "react";
import { getAudioPreferences, resolveAudioVolume, subscribeAudioPreferences } from "../audioPreferences";
import type { StatsDart } from "../x01FloatingStats";
import { createX01CrowdCelebration, X01_CROWD_GAIN } from "./x01CrowdCelebration";
import X01TransitionRecap from "../../components/X01TransitionRecap";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import BackDot from "../../components/BackDot";
import trophyCup from "../../ui_assets/trophy-cup.png";

type Props = {
  open: boolean;
  status: "playing" | "leg_end" | "set_end" | "match_end" | "timer_bull";
  config: any;
  state: any;
  liveStatsByPlayer: any;

  onNextLeg: () => void;
  replayDarts?: any[];
  replayConfig?: any;
  replayAvatars?: Record<string, { avatarDataUrl?: string | null }>;
  parseReplayDart?: (dart: any) => StatsDart;
  onShowStats?: () => void;

  // Noms "anciens" (X01PlayV3 première version)
  onExitMatch?: () => void;
  onReplaySameConfig?: () => void;
  onReplayNewConfig?: () => void;

  // Noms "nouveaux" (compat patch X01PlayV3)
  onQuit?: () => void;
  onReplaySame?: () => void;
  onReplayNew?: () => void;

  onShowSummary?: (matchId: string) => void;
  onContinueMulti?: () => void;
};

export default function X01LegOverlayV3({
  open,
  status,
  config,
  state,
  liveStatsByPlayer,
  onNextLeg,
  replayDarts,
  replayConfig,
  replayAvatars,
  parseReplayDart,
  onExitMatch,
  onReplaySameConfig,
  onReplayNewConfig,
  onQuit,
  onReplaySame,
  onReplayNew,
  onShowSummary,
  onContinueMulti,
}: Props) {
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const celebrationKey = open && (status === "leg_end" || status === "set_end") ? `${state?.matchId}:${state?.currentSet}:${state?.currentLeg}` : null;
  const [audioPrefs, setAudioPrefs] = React.useState(getAudioPreferences);
  React.useEffect(() => subscribeAudioPreferences(setAudioPrefs), []);
  const crowdVolume = config?.audio?.arcadeEnabled === false ? 0 : resolveAudioVolume((config?.audio?.sfxVolume ?? 0.75) * X01_CROWD_GAIN, "arcade", audioPrefs);
  const crowdRef = React.useRef<ReturnType<typeof createX01CrowdCelebration> | null>(null);
  const crowdMatchId = state?.matchId;
  React.useEffect(() => {
    if (typeof Audio === "undefined") return;
    const player = createX01CrowdCelebration(() => new Audio("/sounds/x01-leg-crowd.mp3"));
    crowdRef.current = player;
    return () => { player.reset(); crowdRef.current = null; };
  }, [crowdMatchId]);
  React.useEffect(() => {
    crowdRef.current?.update(celebrationKey, crowdVolume);
  }, [celebrationKey, crowdVolume, crowdMatchId]);

  // 🔒 Comportement simple : si le parent dit open=false ou status=playing,
  // on ne rend rien.
  if (!open || status === "playing" || status === "timer_bull") return null;

  // ONLINE EXIT SAFE: pendant le retour salon, le parent peut nettoyer la config
  // avant que React ait démonté l’overlay. Tous les tableaux sont donc normalisés.
  const players = Array.isArray(config?.players) ? config.players : [];
  const scores = state?.scores && typeof state.scores === "object" ? state.scores : {};
  const legsWon = state?.legsWon && typeof state.legsWon === "object" ? state.legsWon : {};
  const setsWon = state?.setsWon && typeof state.setsWon === "object" ? state.setsWon : {};

  const isTeams = (config as any)?.gameMode === "teams" && Array.isArray((config as any)?.teams) && ((config as any)?.teams?.length ?? 0) >= 2;
  const teams = Array.isArray((config as any)?.teams) ? ((config as any).teams as any[]) : [];
  const teamLegsWon = (state as any)?.teamLegsWon && typeof (state as any).teamLegsWon === "object" ? (state as any).teamLegsWon : {};
  const teamSetsWon = (state as any)?.teamSetsWon && typeof (state as any).teamSetsWon === "object" ? (state as any).teamSetsWon : {};

  const currentSet = state?.currentSet ?? 1;
  const currentLeg = state?.currentLeg ?? 1;
  const legsPerSet = config?.legsPerSet ?? "?";
  const setsToWin = config?.setsToWin ?? "?";
  const matchId = state?.matchId;

  const accent = (theme as any)?.accent ?? "#ffc63a";

  // ------------------------------------------------------------
  // Détermination vainqueur / classement
  // ------------------------------------------------------------
  // ------------------------------------------------------------
  // Détermination vainqueur (solo/multi) / équipe gagnante (teams)
  // ------------------------------------------------------------
  const timedResult = state?.timerResult;
  const timedDraw = timedResult?.reason === "timer_draw";
  const winnerId =
    timedResult?.winnerPlayerId ||
    (state as any)?.lastLegWinnerId ||
    (state as any)?.lastWinnerId ||
    (state as any)?.lastWinningPlayerId ||
    null;

  const winner = !isTeams
    ? players.find((p: any) => p.id === winnerId) || players[0] || null
    : null;

  const opponent =
    !isTeams && winner && players.length >= 2
      ? players.find((p: any) => p.id !== winner.id)
      : null;

  const winnerSets = !isTeams && winner ? (setsWon as any)[winner.id] ?? 0 : 0;
  const winnerLegs = !isTeams && winner ? (legsWon as any)[winner.id] ?? 0 : 0;
  const opponentSets = !isTeams && opponent ? (setsWon as any)[opponent.id] ?? 0 : 0;
  const opponentLegs = !isTeams && opponent ? (legsWon as any)[opponent.id] ?? 0 : 0;

  // Teams: on déduit l'équipe gagnante via teamSetsWon/teamLegsWon (fallback: 1ère team)
  const rankedTeams = isTeams
    ? [...teams].sort((a: any, b: any) => {
        if(timedResult) return Number(b.id===timedResult.winnerSideId)-Number(a.id===timedResult.winnerSideId) || (scores[a.players?.[0]]??0)-(scores[b.players?.[0]]??0);
        const aSets = (teamSetsWon as any)[a.id] ?? 0;
        const bSets = (teamSetsWon as any)[b.id] ?? 0;
        if (bSets !== aSets) return bSets - aSets;
        const aLegs = (teamLegsWon as any)[a.id] ?? 0;
        const bLegs = (teamLegsWon as any)[b.id] ?? 0;
        if (bLegs !== aLegs) return bLegs - aLegs;

        const aRem = (a.players || []).reduce(
          (sum: number, pid: string) => sum + ((scores as any)[pid] ?? (config?.startScore ?? 0)),
          0
        );
        const bRem = (b.players || []).reduce(
          (sum: number, pid: string) => sum + ((scores as any)[pid] ?? (config?.startScore ?? 0)),
          0
        );
        return aRem - bRem;
      })
    : [];

  const winningTeam = isTeams ? rankedTeams[0] || teams[0] || null : null;

  const victoryLabel =
    timedResult ? (timedDraw?"Match nul au chrono":timedResult.reason==="timer"?"Victoire au chrono":timedResult.reason==="timer_bull"?"Victoire à la bulle":"Victoire en prolongation") : status === "match_end"
      ? t("x01.leg_overlay.victory", "Victoire")
      : status === "set_end"
      ? t("x01.leg_overlay.set_won", "Gain Set")
      : t("x01.leg_overlay.leg_won", "Gain Leg");

  const tieRule = config && state && status === "leg_end" ? getX01SetTieBreak(config, state) : null;
  const topChipLabel = timedResult ? victoryLabel : state?.timerEvent?.tied && !state.timerEvent.policy ? "Chrono · Ancienne prolongation" : tieRule?.phase === "sudden_death"
    ? "Mort subite · Manche décisive"
    : tieRule?.phase === "extension"
    ? "Tie-break · 2 manches d’écart"
    : `${t(
    "x01.leg_overlay.leg",
    "Manche"
  )} ${currentLeg}${currentLeg > Number(legsPerSet) ? "" : "/" + legsPerSet} · ${t(
    "x01.leg_overlay.set",
    "Set"
  )} ${currentSet}/${setsToWin}`;

  // CONTINUER (3+ joueurs)
  const finishedCount = (Array.isArray(players) ? players : []).filter((p: any) => scores?.[p?.id] === 0).length;
  const showContinueMulti =
    !timedResult && !(isTeams && config?.decidingSetTieBreak) &&
    players.length >= 3 &&
    finishedCount >= 1 &&
    finishedCount < players.length &&
    typeof onContinueMulti === "function";

  // ------------------------------------------------------------
  // Mini stats vainqueur & perdant
  // ------------------------------------------------------------

  function computeAvg3(stats: any | null | undefined) {
    if (!stats) return "0.0";
    const d = stats.dartsThrown ?? 0;
    const ts = stats.totalScore ?? 0;
    if (!d || !ts) return "0.0";
    return ((ts / d) * 3).toFixed(1);
  }

  const winnerStats = winner ? liveStatsByPlayer?.[winner.id] : null;
  const opponentStats =
    opponent && liveStatsByPlayer ? liveStatsByPlayer?.[opponent.id] : null;

  const wDarts = winnerStats?.dartsThrown ?? 0;
  const wTotalScore = winnerStats?.totalScore ?? 0;
  const wBestVisit = winnerStats?.bestVisit ?? 0;
  const wAvg3 = computeAvg3(winnerStats);

  const oDarts = opponentStats?.dartsThrown ?? 0;
  const oTotalScore = opponentStats?.totalScore ?? 0;
  const oBestVisit = opponentStats?.bestVisit ?? 0;
  const oAvg3 = computeAvg3(opponentStats);

  const showMiniStats =
    wDarts > 0 || wTotalScore > 0 || wBestVisit > 0 || !!opponentStats;

  // ------------------------------------------------------------
  // Classement multi (3+ joueurs)
  // ------------------------------------------------------------
  const isDuel = !isTeams && players.length === 2;
  const isMultiPlayers = !isTeams && players.length >= 3;

  const rankedPlayers = isMultiPlayers
    ? [...players].sort((a: any, b: any) => {
        if(timedResult) return Number(b.id===timedResult.winnerPlayerId)-Number(a.id===timedResult.winnerPlayerId) || (scores[a.id]??0)-(scores[b.id]??0);
        const aSets = setsWon[a.id] ?? 0;
        const bSets = setsWon[b.id] ?? 0;
        if (bSets !== aSets) return bSets - aSets;

        const aLegs = legsWon[a.id] ?? 0;
        const bLegs = legsWon[b.id] ?? 0;
        if (bLegs !== aLegs) return bLegs - aLegs;

        const aScore = scores[a.id] ?? config.startScore ?? 0;
        const bScore = scores[b.id] ?? config.startScore ?? 0;
        // plus petit score en premier (le premier à finir)
        return aScore - bScore;
      })
    : [];

  // ------------------------------------------------------------
  // Callbacks (avec compat noms anciens / nouveaux)
  // ------------------------------------------------------------

  const quitHandler = onExitMatch || onQuit;
  const replaySameHandler = onReplaySameConfig || onReplaySame;
  const replayNewHandler = onReplayNewConfig || onReplayNew;

  const nextLeg = () => {
    // ➜ Laisse le parent gérer le state (status / open)
    onNextLeg();
  };

  const quitMatch = () => {
    if (quitHandler) quitHandler();
  };

  const replaySame = () => {
    if (replaySameHandler) replaySameHandler();
  };

  const replayNew = () => {
    if (replayNewHandler) replayNewHandler();
  };

  const showSummary = () => {
    if (onShowSummary) {
      onShowSummary(matchId ?? "");
    }
  };

  const continueMulti = () => {
    if (onContinueMulti) onContinueMulti();
  };

  // ------------------------------------------------------------
  // Rendu
  // ------------------------------------------------------------

  return (
    <div
      className="x01legoverlay-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 999,
        padding: 12,
      }}
    >
      <div
        style={{
          width: status === "match_end" ? "min(92vw,520px)" : "min(96vw,800px)",
          borderRadius: 22,
          padding: status === "match_end" ? 18 : 12,
          background:
            "radial-gradient(circle at top,#141824 0%,#05060b 58%,#020308 100%)",
          position: "relative",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "0 0 32px rgba(0,0,0,0.9)",
          overflowY: "auto",
          maxHeight: "calc(100dvh - 24px)",
          boxSizing: "border-box",
        }}
      >
        {/* Halo léger */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 10% 0%,rgba(255,215,120,0.18),transparent 55%)",
            pointerEvents: "none",
          }}
        />

        <div style={{ position: "relative", zIndex: 2 }}>
          {/* Manche / Set chip */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 10px",
                borderRadius: 999,
                border: `1px solid ${accent}`,
                background:
                  "linear-gradient(135deg,rgba(0,0,0,0.9),rgba(0,0,0,0.4))",
                color: accent,
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                boxShadow: "0 0 16px rgba(0,0,0,0.7)",
                textAlign: "center",
                minWidth: 190,
                justifyContent: "center",
              }}
            >
              {topChipLabel}
            </div>
          </div>

          {/* Solo/Multijoueurs : duel ou classement joueurs — TEAMS : classement équipes */}
          {timedDraw ? (
            <div style={{textAlign:"center",padding:18,color:accent,fontWeight:900,fontSize:22}}>MATCH NUL</div>
          ) : isTeams ? (
            <TeamRankingLayout
              teams={rankedTeams}
              players={players}
              scores={scores}
              teamSetsWon={teamSetsWon}
              teamLegsWon={teamLegsWon}
              accent={accent}
              t={t}
              startScore={config?.startScore ?? 0}
              sharedScore={!!timedResult}
            />
          ) : isDuel ? (
            <DuelLayout
              winner={winner}
              opponent={opponent}
              winnerSets={winnerSets}
              winnerLegs={winnerLegs}
              opponentSets={opponentSets}
              opponentLegs={opponentLegs}
              victoryLabel={victoryLabel}
              compact={status !== "match_end" && !!replayDarts && !!parseReplayDart}
              accent={accent}
            />
          ) : (
            <RankingLayout
              players={rankedPlayers}
              scores={scores}
              setsWon={setsWon}
              legsWon={legsWon}
              accent={accent}
              t={t}
            />
          )}

          {timedResult && <div style={{marginTop:10,padding:10,border:"1px solid "+accent+"55",borderRadius:12,background:"#0b1019",color:"#e5ebf7",fontSize:12}}>
            <strong style={{color:accent}}>{timedResult.reason==="timer_sudden_death"?"Scores à l’expiration · ancienne prolongation":"Scores restants à l’expiration"}</strong>
            <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:6}}>
              {Object.entries(timedResult.remainingAtExpiry||{}).map(([id,remaining])=><span key={id} style={{padding:"4px 7px",background:"#ffffff0a",borderRadius:8}}>
                {(isTeams?teams:players).find((p:any)=>p.id===id)?.name||id} : {String(remaining)}
              </span>)}
            </div>
          </div>}
          {/* Mini stats vainqueur + perdant */}
          {status === "match_end" && !timedDraw && !isTeams && showMiniStats && (
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 12,
              }}
            >
              <Mini
                label="AVG3D"
                win={wAvg3}
                lose={opponent ? oAvg3 : "-"}
              />
              <Mini
                label="Darts"
                win={String(wDarts)}
                lose={opponent ? String(oDarts) : "-"}
              />
              <Mini
                label="Best"
                win={String(wBestVisit)}
                lose={opponent ? String(oBestVisit) : "-"}
              />
            </div>
          )}

          {status === "match_end" && (
            <RecordsPanels
              players={players}
              liveStatsByPlayer={liveStatsByPlayer}
              accent={accent}
              t={t}
            />
          )}

          {status !== "match_end" && replayDarts && parseReplayDart && (
            <X01TransitionRecap key={celebrationKey ?? "recap"} config={replayConfig ?? config} avatars={replayAvatars} state={state} raw={replayDarts} parse={parseReplayDart} accent={accent} fr={lang.toLowerCase().startsWith("fr")} setEnd={status === "set_end"} />
          )}

          {/* BOUTONS */}
          {status !== "match_end" ? (
            <div style={{ marginTop: 12, display: "flex", gap: 10, position: "sticky", bottom: -12, padding: "10px 0", background: "#080a10", zIndex: 5 }}>
              <button style={btnGold} onClick={nextLeg}>
                {status === "set_end" ? (lang === "fr" ? "SET SUIVANT" : "NEXT SET") : t("x01.leg_overlay.next_leg", "MANCHE SUIVANTE")}
              </button>

              <BackDot onClick={quitMatch} size={40} />
            </div>
          ) : (
            <div style={{ marginTop: 18 }}>
              {/* REJOUER (mêmes paramètres) */}
              {replaySameHandler && (
                <button style={btnGoldFull} onClick={replaySame}>
                  🏆{" "}
                  {t(
                    "x01.leg_overlay.replay_same",
                    "Rejouer (mêmes paramètres)"
                  )}
                </button>
              )}

              {/* Actions secondaires */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 4,
                }}
              >
                {replayNewHandler && (
                  <button style={btnGhostWide} onClick={replayNew}>
                    {t("x01.leg_overlay.new_match", "Nouvelle partie")}
                  </button>
                )}

                {onShowSummary && (
                  <button style={btnGhostWide} onClick={showSummary}>
                    {t("x01.leg_overlay.summary", "Résumé")}
                  </button>
                )}

                {showContinueMulti && (
                  <button style={btnGhostWide} onClick={continueMulti}>
                    {t("x01.leg_overlay.continue", "Continuer")}
                  </button>
                )}

                <button style={btnGhostWide} onClick={quitMatch}>
                  {t("x01.leg_overlay.finish_match", "Terminer la partie")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Layout duel 1v1 — avatars alignés, même taille, scoreboard central
// ------------------------------------------------------------
function DuelLayout({
  winner,
  opponent,
  winnerSets,
  winnerLegs,
  opponentSets,
  opponentLegs,
  victoryLabel,
  compact = false,
  accent,
}: {
  winner: any;
  opponent: any;
  winnerSets: number;
  winnerLegs: number;
  opponentSets: number;
  opponentLegs: number;
  victoryLabel: string;
  compact?: boolean;
  accent: string;
}) {
  const loserLabel = "Défaite";
  const AVATAR_SIZE = compact ? 48 : 72;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.1fr 1fr 1.1fr",
        gap: 10,
        alignItems: "center",
      }}
    >
      {/* VAINQUEUR */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          minWidth: 0,
          gap: 4,
        }}
      >
        <AvatarMedallion
          avatar={
            winner?.avatarDataUrl || winner?.avatarUrl || winner?.photoUrl
          }
          size={AVATAR_SIZE}
        />

        <div
          style={{
            marginTop: 4,
            fontWeight: 800,
            fontSize: 15,
            color: accent,
            maxWidth: 110,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {winner?.name ?? "—"}
        </div>

        <div
          style={{
            marginTop: 2,
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontWeight: 700,
            color: accent,
          }}
        >
          <img
            src={trophyCup}
            style={{
              width: 28,
              height: 28,
              objectFit: "contain",
              filter: "drop-shadow(0 0 8px rgba(255,215,120,0.7))",
            }}
          />
          <span>{victoryLabel}</span>
        </div>
      </div>

      {/* SCOREBOARD CENTRAL */}
      <div
        style={{
          padding: "8px 10px 10px",
          borderRadius: 18,
          background:
            "linear-gradient(145deg,rgba(0,0,0,0.9),rgba(0,0,0,0.4))",
          border: "1px solid rgba(255,255,255,0.16)",
          textAlign: "center",
          color: "#fff",
          minWidth: 96,
          boxShadow: "0 0 14px rgba(0,0,0,0.8)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: 1,
            opacity: 0.7,
            marginBottom: 4,
          }}
        >
          Score
        </div>

        <div style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.4 }}>
          {/* Ligne SET */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              alignItems: "center",
              marginBottom: 4,
            }}
          >
            <div style={{ textAlign: "right", color: accent }}>
              {winnerSets}
            </div>
            <div style={{ paddingInline: 6, opacity: 0.8 }}>SET</div>
            <div style={{ textAlign: "left", color: accent }}>
              {opponentSets}
            </div>
          </div>

          {/* Ligne LEG */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              alignItems: "center",
            }}
          >
            <div style={{ textAlign: "right", color: accent }}>
              {winnerLegs}
            </div>
            <div style={{ paddingInline: 6, opacity: 0.8 }}>LEG</div>
            <div style={{ textAlign: "left", color: accent }}>
              {opponentLegs}
            </div>
          </div>
        </div>
      </div>

      {/* ADVERSAIRE */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          minWidth: 0,
          gap: 4,
        }}
      >
        <AvatarMedallion
          avatar={
            opponent?.avatarDataUrl ||
            opponent?.avatarUrl ||
            opponent?.photoUrl
          }
          size={AVATAR_SIZE}
        />

        <div
          style={{
            marginTop: 4,
            fontWeight: 800,
            fontSize: 15,
            color: "#ffffff",
            maxWidth: 110,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {opponent?.name ?? "—"}
        </div>

        <div
          style={{
            marginTop: 2,
            fontSize: 12,
            fontWeight: 700,
            color: "#ff6677",
          }}
        >
          {loserLabel}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Layout classement multi (3+ joueurs)
// ------------------------------------------------------------
function RankingLayout({
  players,
  scores,
  setsWon,
  legsWon,
  accent,
  t,
}: {
  players: any[];
  scores: Record<string, number>;
  setsWon: Record<string, number>;
  legsWon: Record<string, number>;
  accent: string;
  t: (k: string, d: string) => string;
}) {
  return (
    <div style={{ marginTop: 4 }}>
      <div
        style={{
          fontSize: 13,
          fontWeight: 700,
          color: accent,
          marginBottom: 6,
        }}
      >
        {t("x01.leg_overlay.final_ranking", "Classement final")}
      </div>

      <div
        style={{
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.18)",
          background:
            "linear-gradient(145deg,rgba(0,0,0,0.9),rgba(0,0,0,0.45))",
          padding: 8,
        }}
      >
        {players.map((p: any, index: number) => {
          const rank = index + 1;
          const s = scores[p.id] ?? 0;
          const st = setsWon[p.id] ?? 0;
          const lg = legsWon[p.id] ?? 0;

          const avatar =
            p.avatarDataUrl || p.avatarUrl || p.photoUrl || null;

          return (
            <div
              key={p.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 6px",
                borderRadius: 12,
                background:
                  rank === 1
                    ? "rgba(255,215,120,0.1)"
                    : "rgba(255,255,255,0.04)",
                marginBottom: 4,
              }}
            >
              <div
                style={{
                  width: 22,
                  textAlign: "center",
                  fontWeight: 800,
                  color: rank === 1 ? accent : "#ddd",
                  fontSize: 13,
                }}
              >
                {rank}.
              </div>

              <AvatarMedallion avatar={avatar} size={32} />

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#fff",
                  }}
                >
                  {p.name}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "#cfd1d7",
                    marginTop: 2,
                  }}
                >
                  Sets {st} · Legs {lg} · Score {s}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ------------------------------------------------------------
// Layout classement TEAMS (jusqu'à 4 équipes)
// ------------------------------------------------------------
function TeamRankingLayout({
  teams,
  players,
  scores,
  teamSetsWon,
  teamLegsWon,
  startScore,
  sharedScore=false,
  accent,
  t,
}: {
  teams: any[];
  players: any[];
  scores: Record<string, number>;
  teamSetsWon: Record<string, number>;
  teamLegsWon: Record<string, number>;
  startScore: number;
  sharedScore?:boolean;
  accent: string;
  t: (k: string, d: string) => string;
}) {
  if (!teams || teams.length === 0) return null;

  const playerById: Record<string, any> = {};
  for (const p of players || []) playerById[p.id] = p;

  return (
    <div style={{ marginTop: 4 }}>
      <div
        style={{
          fontSize: 13,
          fontWeight: 700,
          color: accent,
          marginBottom: 6,
        }}
      >
        {t("x01.leg_overlay.final_ranking_teams", "Classement final (équipes)")}
      </div>

      <div
        style={{
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.18)",
          background:
            "linear-gradient(145deg,rgba(0,0,0,0.9),rgba(0,0,0,0.45))",
          padding: 8,
        }}
      >
        {teams.map((team: any, index: number) => {
          const rank = index + 1;
          const st = (teamSetsWon as any)[team.id] ?? 0;
          const lg = (teamLegsWon as any)[team.id] ?? 0;

          const memberIds: string[] = (Array.isArray(team?.players) ? team.players : []).filter(Boolean);
          const remaining = sharedScore ? ((memberIds[0] ? scores[memberIds[0]] : undefined) ?? startScore) : memberIds.reduce(
            (sum, pid) => sum + ((scores as any)[pid] ?? startScore),
            0
          );

          return (
            <div
              key={team.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 8px",
                borderRadius: 14,
                background:
                  rank === 1
                    ? "rgba(255,215,120,0.1)"
                    : "rgba(255,255,255,0.04)",
                marginBottom: 6,
              }}
            >
              <div
                style={{
                  width: 22,
                  textAlign: "center",
                  fontWeight: 900,
                  color: rank === 1 ? accent : "#ddd",
                  fontSize: 13,
                }}
              >
                {rank}.
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 850,
                      color: "#fff",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {team.name}
                  </div>

                  <div
                    style={{
                      fontSize: 11,
                      color: "#cfd1d7",
                      fontWeight: 750,
                      whiteSpace: "nowrap",
                    }}
                  >
                    Sets {st} · Legs {lg} · Score {remaining}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    marginTop: 6,
                    flexWrap: "wrap",
                  }}
                >
                  {memberIds.map((pid) => {
                    const p = playerById[pid];
                    const avatar =
                      p?.avatarDataUrl || p?.avatarUrl || p?.photoUrl || p?.avatar || null;
                    const s = (scores as any)[pid] ?? startScore;

                    return (
                      <div
                        key={pid}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "3px 6px",
                          borderRadius: 999,
                          background: "rgba(0,0,0,0.35)",
                          border: "1px solid rgba(255,255,255,0.10)",
                        }}
                      >
                        <AvatarMedallion avatar={avatar} size={22} />
                        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 750,
                              color: "#fff",
                              maxWidth: 110,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {p?.name ?? "—"}
                          </div>
                          <div style={{ fontSize: 10, color: "#cfd1d7", fontWeight: 700 }}>
                            {s}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Records (match_end) : Meilleure Visit + Best Score
// - Affiche le top joueur (avatar + valeur)
// - Mini classement en dessous
// ------------------------------------------------------------
function RecordsPanels({
  players,
  liveStatsByPlayer,
  accent,
  t,
}: {
  players: any[];
  liveStatsByPlayer: any;
  accent: string;
  t: (k: string, d: string) => string;
}) {
  const statsBy = liveStatsByPlayer || {};

  const byBestVisit = [...(players || [])]
    .map((p) => ({
      p,
      v: (statsBy?.[p.id]?.bestVisit ?? 0) as number,
    }))
    .sort((a, b) => b.v - a.v);

  const byBestScore = [...(players || [])]
    .map((p) => ({
      p,
      v: (statsBy?.[p.id]?.totalScore ?? 0) as number,
    }))
    .sort((a, b) => b.v - a.v);

  const TopK = ({
    title,
    items,
  }: {
    title: string;
    items: { p: any; v: number }[];
  }) => {
    const top = items[0];
    if (!top) return null;

    const avatar =
      top.p?.avatarDataUrl || top.p?.avatarUrl || top.p?.photoUrl || top.p?.avatar || null;

    return (
      <div
        style={{
          flex: 1,
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.18)",
          background:
            "linear-gradient(145deg,rgba(0,0,0,0.78),rgba(0,0,0,0.38))",
          padding: 10,
          minWidth: 0,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 850, color: accent, marginBottom: 8 }}>
          {title}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <AvatarMedallion avatar={avatar} size={42} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 850,
                color: "#fff",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {top.p?.name ?? "—"}
            </div>
            <div style={{ fontSize: 18, fontWeight: 950, color: accent, marginTop: 2 }}>
              {top.v}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 8 }}>
          {items.slice(0, 4).map((it, idx) => (
            <div
              key={it.p?.id ?? idx}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "4px 2px",
                borderTop: idx === 0 ? "none" : "1px solid rgba(255,255,255,0.08)",
                fontSize: 11,
                color: "#cfd1d7",
              }}
            >
              <span
                style={{
                  maxWidth: 160,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {idx + 1}. {it.p?.name ?? "—"}
              </span>
              <span style={{ fontWeight: 850, color: "#fff" }}>{it.v}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12, fontWeight: 850, color: "#cfd1d7", marginBottom: 8 }}>
        {t("x01.leg_overlay.records", "Records")}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <TopK
          title={t("x01.leg_overlay.best_visit", "Meilleure Visit")}
          items={byBestVisit}
        />
        <TopK
          title={t("x01.leg_overlay.best_score", "Best Score")}
          items={byBestScore}
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Avatar médaillon simple
// ------------------------------------------------------------
function AvatarMedallion({
  avatar,
  size = 70,
}: {
  avatar?: string | null;
  size?: number;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        background: "transparent",
        border: "none",
        boxShadow: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {avatar ? (
        <img
          src={avatar}
          style={{
            width: "105%",
            height: "105%",
            objectFit: "cover",
          }}
        />
      ) : (
        <span
          style={{
            fontWeight: 800,
            color: "#fff",
            fontSize: size * 0.35,
          }}
        >
          ?
        </span>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// MINI KPI (vainqueur + perdant)
// ------------------------------------------------------------
function Mini({
  label,
  win,
  lose,
}: {
  label: string;
  win: string | number;
  lose: string | number;
}) {
  return (
    <div
      style={{
        flex: 1,
        borderRadius: 14,
        textAlign: "center",
        padding: "6px 8px",
        background: "rgba(255,255,255,0.06)",
      }}
    >
      <div style={{ fontSize: 11, opacity: 0.7 }}>{label}</div>

      <div
        style={{
          fontWeight: 800,
          color: "#ffc63a",
          fontSize: 17,
          lineHeight: 1.1,
        }}
      >
        {win}
      </div>

      <div
        style={{
          fontWeight: 700,
          color: "#ffffff",
          fontSize: 13,
          opacity: 0.9,
          marginTop: 2,
        }}
      >
        {lose}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// STYLES BOUTONS
// ------------------------------------------------------------

const btnGold: React.CSSProperties = {
  flex: 1,
  padding: "11px 16px",
  borderRadius: 999,
  fontWeight: 800,
  background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
  color: "#000",
  border: "none",
  cursor: "pointer",
};

const btnGhost: React.CSSProperties = {
  padding: "11px 16px",
  borderRadius: 999,
  fontWeight: 700,
  background: "rgba(255,255,255,0.08)",
  border: "1px solid rgba(255,255,255,0.2)",
  color: "#fff",
  cursor: "pointer",
};

const btnGoldFull: React.CSSProperties = {
  width: "100%",
  marginBottom: 10,
  padding: "11px 16px",
  borderRadius: 999,
  fontWeight: 800,
  background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
  color: "#000",
  border: "none",
  cursor: "pointer",
};

const btnGhostWide: React.CSSProperties = {
  flex: 1,
  minWidth: 120,
  padding: "10px 12px",
  borderRadius: 999,
  fontWeight: 700,
  background: "rgba(255,255,255,0.08)",
  border: "1px solid rgba(255,255,255,0.2)",
  color: "#fff",
  cursor: "pointer",
};


