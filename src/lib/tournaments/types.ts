// ============================================
// src/lib/tournaments/types.ts
// Types Tournois (LOCAL/ONLINE compatible)
// + viewKind (4 types)
// + repechage config
// + countryCode (drapeaux UI)
// + rôles / scores / feeders bracket
// ============================================

export type TournamentSource = "local" | "online";
export type TournamentCompetitionScope = "local" | "team" | "online";
export type TournamentLifecycleStatus = "draft" | "registration" | "running" | "paused" | "finished" | "archived";


export type TournamentAdminPermission =
  | "identity"
  | "participants"
  | "invitations"
  | "rules"
  | "schedule"
  | "results"
  | "admins";

export type TournamentEnrollmentRequest = {
  id: string;
  userId: string;
  profileId?: string | null;
  name: string;
  avatarUrl?: string | null;
  message?: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  requestedAt: number;
  respondedAt?: number | null;
  respondedBy?: string | null;
};

export type TournamentInvitation = {
  id: string;
  userId: string;
  profileId?: string | null;
  name: string;
  avatarUrl?: string | null;
  status: "pending" | "accepted" | "declined" | "revoked";
  createdAt: number;
  respondedAt?: number | null;
};


export type ChallengeCompetitionFormat = "objectives" | "duels" | "free" | "divisions";

export type ChallengeCompetitionAttempt = {
  id: string;
  playerId: string;
  objective: string;
  attemptNumber: number;
  score: number;
  tieBreak?: number;
  accuracy?: number;
  bestStreak?: number;
  historyMatchId?: string | null;
  createdAt: number;
};

export type ChallengeCompetitionRound = {
  id: string;
  cycle: number;
  round: number;
  objectives: string[];
  status: "locked" | "open" | "closed";
  openedAt?: number | null;
  closedAt?: number | null;
};

export type ChallengeCompetitionStandingSnapshot = {
  playerId: string;
  name?: string;
  division?: number;
  rank: number;
  points: number;
  cyclePoints?: number;
  wins?: number;
  podiums?: number;
  objectives?: number;
};

export type ChallengeCompetitionPlayoffResult = {
  id: string;
  playerId: string;
  side: "upper" | "lower";
  objective: string;
  attemptNumber: number;
  score: number;
  tieBreak?: number;
  historyMatchId?: string | null;
  createdAt: number;
};

export type ChallengeCompetitionPlayoff = {
  id: string;
  cycle: number;
  boundary: number;
  upperPlayerId: string;
  lowerPlayerId: string;
  upperDivision: number;
  lowerDivision: number;
  objective?: string;
  objectiveMode?: "fixed" | "random" | "multiple";
  objectivePool?: string[];
  objectives?: string[];
  attemptsPerObjective?: 1 | 2 | 3 | 4 | 5;
  results?: ChallengeCompetitionPlayoffResult[];
  objectiveResults?: Array<{
    objective: string;
    upperScore: number;
    lowerScore: number;
    upperTieBreak?: number;
    lowerTieBreak?: number;
    winner: "upper" | "lower" | "tie";
  }>;
  visits?: number;
  status?: "pending" | "playing" | "tied" | "resolved";
  upperScore?: number | null;
  lowerScore?: number | null;
  upperTieBreak?: number | null;
  lowerTieBreak?: number | null;
  upperHistoryMatchId?: string | null;
  lowerHistoryMatchId?: string | null;
  resolved?: boolean;
  winnerPlayerId?: string | null;
  resolvedAt?: number | null;
};

export type ChallengeCompetitionDivisionCycle = {
  cycle: number;
  name?: string;
  status?: "draft" | "active" | "closed";
  createdAt?: number | null;
  assignments: Record<string, number>;
  appliedAt?: number | null;
  closedAt?: number | null;
  movements?: Array<{
    id?: string;
    playerId: string;
    from: number;
    to: number;
    manual?: boolean;
    reason?: "promotion" | "relegation" | "playoff" | "manual";
    cycle?: number;
    at?: number;
    playoffId?: string | null;
    note?: string | null;
  }>;
  standingsSnapshot?: ChallengeCompetitionStandingSnapshot[];
  carryPoints?: Record<string, number>;
  pendingPlayoffs?: ChallengeCompetitionPlayoff[];
};

export type ChallengeCompetitionArchiveRecord = {
  key: string;
  label: string;
  value: number | string;
  accent?: string;
  playerId?: string | null;
  playerName?: string | null;
  extra?: string | null;
};

export type ChallengeCompetitionObjectiveArchive = {
  objective: string;
  label?: string;
  participants?: number;
  attempts?: number;
  leaderId?: string | null;
  leaderName?: string | null;
  leaderScore?: number | null;
  podium?: ChallengeCompetitionStandingSnapshot[];
};

export type ChallengeCompetitionArchiveSummary = {
  title?: string;
  status?: "finished" | "archived";
  finishedAt?: number | null;
  totalParticipants?: number;
  totalObjectives?: number;
  cycleCount?: number;
  closedCycles?: number;
  movementCount?: number;
  divisionCount?: number;
  championId?: string | null;
  championName?: string | null;
  generalStandings?: ChallengeCompetitionStandingSnapshot[];
  objectiveSummaries?: ChallengeCompetitionObjectiveArchive[];
  records?: ChallengeCompetitionArchiveRecord[];
};

export type ChallengeCompetitionConfig = {
  enabled: boolean;
  format: ChallengeCompetitionFormat;
  attemptsPerObjective: 1 | 2 | 3 | 4 | 5;
  pointsPreset: "standard" | "f1" | "linear" | "custom";
  pointsTable: number[];
  countBestObjectives?: number | null;
  allowHistoryLinks?: boolean;
  attempts?: ChallengeCompetitionAttempt[];
  objectiveSettings?: Record<string, {
    visits?: number;
    attemptsPerObjective?: 1 | 2 | 3 | 4 | 5;
  }>;
  currentCycle?: number;
  divisionCycles?: ChallengeCompetitionDivisionCycle[];
  schedule?: {
    publicationMode: "all" | "round_by_round";
    objectivesPerRound: number;
    rounds: ChallengeCompetitionRound[];
  };
  cyclePoints?: {
    mode: "reset" | "carry" | "carry_percent";
    carryPercent?: number;
  };
  season?: {
    name?: string;
    status?: "draft" | "running" | "finished";
    maxCycles?: number | null;
    endsAt?: number | null;
    startedAt?: number | null;
  };
  finalizedAt?: number | null;
  finalStandings?: ChallengeCompetitionStandingSnapshot[];
  archiveSummary?: ChallengeCompetitionArchiveSummary;
  confrontation?: {
    enabled: boolean;
    entity: "players" | "teams";
  };
  divisions?: {
    enabled: boolean;
    count: number;
    promote: number;
    relegate: number;
    resetPointsEachCycle?: boolean;
    policies?: Record<string, { promote: number; relegate: number; playoff: number }>;
    playoffEnabled?: boolean;
    playoffSlots?: number;
    playoffObjective?: string;
    playoffObjectiveMode?: "fixed" | "random" | "multiple";
    playoffObjectives?: string[];
    playoffAttemptsPerObjective?: 1 | 2 | 3 | 4 | 5;
    playoffVisits?: number;
  };
};

export type TournamentMode = "x01" | "cricket" | "killer" | "clock" | "shanghai" | "babyfoot" | "petanque" | "pingpong" | "molkky" | "dicegame" | "football" | "rugby" | "basket" | "badminton" | "tennis" | string;

export type TournamentStatus = "draft" | "running" | "finished";

export type StageType = "round_robin" | "single_elim";

export type SeedingMode = "random" | "manual" | "by_rating";

export type MatchStatus = "pending" | "playing" | "done";

export type StageRole = "groups" | "ko" | "repechage" | "placement" | "classification";

// ✅ 4 types demandés
export type TournamentViewKind = "single_ko" | "double_ko" | "round_robin" | "groups_ko";

export type TournamentPlayer = {
  id: string; // profileId ou botId ou uuid local
  onlineUserId?: string | null;
  name: string;
  avatarDataUrl?: string | null;
  avatarUrl?: string | null;
  avatar?: string | null;
  isBot?: boolean;
  seed?: number | null; // tête de série (1 = meilleur)
  rating?: number | null; // indicateur de niveau, optionnel
  countryCode?: string | null; // ✅ pour drapeaux UI (FR, GB, etc.)
};

export type TournamentGameSettings = {
  mode: TournamentMode;
  rules: Record<string, any>;
};

export type TournamentRepechageConfig = {
  /** Group-stage consolation is separate from the main KO qualification. */
  format?: "single_elim" | "round_robin";
  entryMode?: "all" | "last_per_group" | "ranks";
  /** 1-based positions to admit from every group (e.g. [3,4,5]). */
  rankSelection?: number[];
  /** Individual inclusions/exclusions, always excluding main-bracket qualifiers. */
  extraPlayerIds?: string[];
  excludedPlayerIds?: string[];
  bottomPerGroup?: number;
  draw?: "random" | "by_group" | "by_rank" | "same_group";
  bestOf?: number | null;
  timeVictory?: { mode: "inherit" | "off" | "custom"; durationSeconds: number; unit?: "leg" | "set" | "match" };
  finishMode?: "inherit" | "simple" | "double";
  rounds?: 1 | 2;
  name?: string;
  enabled?: boolean; // ✅ si true => onglet Repêchage
  kind?: "losers_bracket" | "extra_round" | "custom";
  slotsToKo?: number;
  afterKoRoundIndex?: number;
  /** Optional second chance: KO opening-round losers cross consolation qualifiers. */
  reentryFromMain?: "none" | "first_round";
};

export type TournamentStage = {
  id: string;
  type: StageType;

  // poules (round robin)
  groups?: number; // nb de poules (si absent => 1 poule)
  qualifiersPerGroup?: number; // nb qualifiés par poule vers stage suivant
  carriedPoints?: Record<string, number>;
  carryPercent?: number;
  standingsRules?: import("./poolStandings").PoolStandingsRules; // classement/points/départage avant qualification KO
  drawMode?: "random" | "by_level" | "manual";
  groupAssignments?: string[][]; // validated before match generation
  pots?: Array<{ id: string; name: string; playerIds: string[] }>;

  // seeding / têtes de série
  seeding?: SeedingMode;
  rounds?: number; // number of complete round-robin rotations

  // meta
  name?: string; // ex: "Poules", "Finale"
  role?: StageRole;
};

export type Tournament = {
  id: string;
  source: TournamentSource;
  competitionScope?: TournamentCompetitionScope;
  sport?: string;
  kind?: "league" | "championship" | "tournament" | "cup" | string;
  onlineCompetitionId?: string | null;
  hostTeamId?: string | null;
  hostTeamName?: string | null;
  hostOrganizationId?: string | null;
  hostOrganizationName?: string | null;
  enrollment?: {
    policy?: "fixed" | "open" | "approval" | "invite";
    minParticipants?: number;
    maxParticipants?: number | null;
    startMode?: "manual" | "auto_when_full" | "scheduled";
    opensAt?: number | null;
    closesAt?: number | null;
  };
  name: string;
  status: TournamentStatus;
  lifecycleStatus?: TournamentLifecycleStatus;
  lifecycle?: {
    status: TournamentLifecycleStatus;
    registrationOpenedAt?: number | null;
    startedAt?: number | null;
    pausedAt?: number | null;
    finishedAt?: number | null;
    archivedAt?: number | null;
    finalStandings?: ChallengeCompetitionStandingSnapshot[];
    archiveSummary?: ChallengeCompetitionArchiveSummary;
  };

  createdAt: number;
  updatedAt: number;

  ownerProfileId?: string | null;
  ownerOnlineUserId?: string | null;
  adminProfileIds?: string[];
  adminPermissions?: Record<string, TournamentAdminPermission[]>;
  invitedProfileIds?: string[];
  invitations?: TournamentInvitation[];
  enrollmentRequests?: TournamentEnrollmentRequest[];
  publicView?: {
    enabled?: boolean;
    showParticipants?: boolean;
    showObjectives?: boolean;
    showStandings?: boolean;
    showStats?: boolean;
    liveRefreshSeconds?: number;
  };
  shareCode?: string | null;
  challengeCompetition?: ChallengeCompetitionConfig;

  players: TournamentPlayer[];

  // Pipeline : ex [Poules RR] -> [Finale SE]
  stages: TournamentStage[];

  game: TournamentGameSettings;
  meta?: Record<string, any>;

  // état runtime
  currentStageIndex: number;

  // ✅ UI comportement
  viewKind?: TournamentViewKind;

  // ✅ Repêchage
  repechage?: TournamentRepechageConfig;
};

export type TournamentMatch = {
  id: string;
  tournamentId: string;

  stageIndex: number; // index dans tournament.stages
  groupIndex: number; // 0..groups-1 (RR), KO/repechage => -1
  roundIndex: number; // pour single elim / RR rounds
  orderIndex: number; // tri stable d’affichage

  aPlayerId: string;
  bPlayerId: string;

  status: MatchStatus;

  winnerId?: string | null;

  // score persistant tournoi (plus de faux fallback 1-0)
  scoreA?: number | null;
  scoreB?: number | null;
  legsA?: number | null;
  legsB?: number | null;
  setsA?: number | null;
  setsB?: number | null;

  // "réservation" (multi-match en parallèle)
  sessionId?: string | null;
  startedAt?: number | null;
  startedBy?: string | null;

  // Lien vers ton History (quand on branchera auto-finish)
  historyMatchId?: string | null;

  createdAt: number;
  updatedAt: number;

  // structure bracket
  nextMatchId?: string | null;
  nextSlot?: "A" | "B" | string | null;
  aFromMatchId?: string | null;
  bFromMatchId?: string | null;
  /** Source loses into this slot, unlike aFromMatchId/bFromMatchId (winners). */
  aFromLoserMatchId?: string | null;
  bFromLoserMatchId?: string | null;
  /** 3, 5, 9… for optional classification brackets. */
  placementRank?: number | null;
  placementPhase?: "ko" | "repechage";

  // ✅ (optionnel) pour filtrer/afficher
  phase?: StageRole;
  groupId?: string | null;
};
