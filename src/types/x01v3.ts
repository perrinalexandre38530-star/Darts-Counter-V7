import type { X01TimerEvent, X01TimerResult } from "../lib/x01v3/x01TimedRules";
// ===============================================
// src/types/x01v3.ts
// Types unifiés pour le moteur X01 V3
// - Solo, Multi, Teams, Online
// - Stats live + Match
// - Legs / Sets / Visits / Darts
// - Checkout suggestions
// ===============================================

/* -----------------------------------------------
   ID / Identité
----------------------------------------------- */
export type X01PlayerId = string;
export type X01TeamId = string;

/* -----------------------------------------------
   Modes de jeu
----------------------------------------------- */
export type X01InMode = "single" | "double" | "master";
export type X01OutMode = "single" | "double" | "master";

export type X01GameMode = "solo" | "multi" | "teams";

// Format de victoire X01 :
// - best_of : BO3/BO5/BO7/BO13/BO35... = objectif calculé à la majorité
// - first_to : First to 3/5/7/18... = objectif exact
export type X01MatchVictoryMode = "best_of" | "first_to";
export type X01MatchFormatUnit = "sets" | "legs";
export interface X01MatchFormatV3 {
  type: X01MatchVictoryMode | "bestOf" | "firstTo";
  target: number;
  unit?: X01MatchFormatUnit;
}

export interface X01NestedFormatV3 {
  type: X01MatchVictoryMode | "bestOf" | "firstTo";
  target: number;
  unit: X01MatchFormatUnit;
}

/* -----------------------------------------------
   Joueurs & Équipes
----------------------------------------------- */
export interface X01PlayerV3 {
  id: X01PlayerId;
  name: string;
  avatar?: string; // dataURL ou url
  avatarDataUrl?: string | null;
  profileId?: string | null;
  temporaryPlayerId?: string | null;
  isTemporary?: boolean;
  dartSetId?: string | null; // jeu de fléchettes utilisé pour ce match
}

export interface X01TeamV3 {
  id: X01TeamId;
  name: string;
  players: X01PlayerId[];
}

/* -----------------------------------------------
   Configuration du match
----------------------------------------------- */
export interface X01ConfigV3 {
  startScore: 301 | 501 | 701 | 901 | 1001;
  inMode: X01InMode;
  /** New local games only; absent on legacy games without entry enforcement. */
  entryRulesVersion?: 1;
  outMode: X01OutMode;

  gameMode: X01GameMode;

  // MULTI / FFA : comportement quand le premier joueur termine
  multiFinishMode?: "stop_on_first" | "continue_ranking";

  // multi / solo
  players: X01PlayerV3[];
  // teams
  teams?: X01TeamV3[] | null;

  matchTimerSeconds?: number;
  /** New matches restrict the global match timer to a single leg. */
  matchTimerScope?: "bo1";
  visitTimerSeconds?: number;
  /** Legacy world championship preset (only used when setTieBreak is absent). */
  decidingSetTieBreak?: boolean;
  setTieBreak?: X01SetTieBreak;
  // Format Sets / Legs
  legsPerSet: number;
  setsToWin: number;

  // Contexte statistique X01 persistant.
  // Permet de ne plus mélanger 301/501/701/901/1001 ni Solo/Duo/Multi/Team.
  x01StartScore?: 301 | 501 | 701 | 901 | 1001;
  x01Variant?: "solo" | "duo" | "multi" | "team";

  // Type de victoire du match (niveau SETS) : formats rapides BO3/BO5/BO7 ou presets pros.
  // `matchVictoryMode` / `matchFormat` restent les clés historiques de référence côté moteur / stats.
  matchVictoryMode?: X01MatchVictoryMode;
  victoryMode?: X01MatchVictoryMode; // alias legacy/backward-compat
  matchFormat?: X01MatchFormatV3;

  // Réglages indépendants Sets / Legs pour permettre :
  // - Best of 5 legs + First to 3 sets
  // - First to 3 legs + Best of 3 sets
  setVictoryMode?: X01MatchVictoryMode;
  setVictoryTarget?: number; // cible UI choisie (ex: BO3 => 3, FT3 => 3)
  legVictoryMode?: X01MatchVictoryMode;
  legVictoryTarget?: number; // cible UI choisie (ex: BO5 => 5, FT3 => 3)
  setFormat?: X01NestedFormatV3;
  legFormat?: X01NestedFormatV3;

  // Serve: random / alterné
  serveMode: "random" | "alternate" | "manual" | "bull";
  // X01 doubles only, versioned to preserve legacy matches.
  doublesOrderVersion?: 1;
  doublesFormation?: "configured" | "bull_14_23" | "bull_13_24" | "bull_12_34" | "bull_captain";
  doublesLeaderMode?: "formation" | "bull_all" | "manual" | "configured" | "random";
  doublesStartMode?: "leader_ranking" | "formation" | "bull_leaders" | "manual" | "configured" | "random";
  doublesLeaderRanking?: X01PlayerId[];
  doublesLeadersApplied?: boolean;
  doublesStartingTeamId?: X01TeamId;
  doublesStartApplied?: boolean;
  doublesStartRanking?: X01PlayerId[];
  doublesFormationApplied?: boolean;
  doublesFormationRanking?: X01PlayerId[];
  doublesFormationPartnerId?: X01PlayerId;


  // -------------------------------------------------
  // ✅ EXTENSIONS APP (UI X01 V3)
  // -------------------------------------------------
  // Source de scoring (keypad manuel vs source externe)
  // - "manual"  : saisie classique au keypad
  // - "external": injections via bridge (Scolia-like) ou caméra assistée
  scoringSource?: "manual" | "external";

  // Provider quand scoringSource = "external"
  // - "local_events" : événements window déjà présents (debug / intégration interne)
  // - "websocket_bridge" / "bridge" : bridge réseau local ou PC/Raspberry
  // - "scolia" / "grandarts" : appareils externes via bridge compatible JSON/WebSocket
  // - "bluetooth" : périphérique Web Bluetooth compatible GATT/notifications texte JSON
  // - "phone_companion" : téléphone relié par QR code/session API
  // - "camera" / "camera_assisted" : caméra locale en mode assisté
  externalProvider?:
    | "local_events"
    | "bridge"
    | "websocket_bridge"
    | "scolia"
    | "grandarts"
    | "bluetooth"
    | "phone_companion"
    | "camera"
    | "camera_assisted";

  // Paramètres de connexion quand scoringSource = "external"
  externalDeviceMode?:
    | "local_events"
    | "websocket_bridge"
    | "scolia"
    | "grandarts"
    | "bluetooth"
    | "phone_companion"
    | "camera_assisted";
  externalBridgeUrl?: string;
  externalPollingUrl?: string;
  externalBluetoothServiceUuid?: string;
  externalBluetoothCharacteristicUuid?: string;
  externalDeviceName?: string;
  externalAutoConnect?: boolean;


  // -------------------------------------------------
  // ✅ OPTIONS UI / SAISIE (extensions app)
  // -------------------------------------------------
  // persistée dans X01ConfigV3.tsx (onglet méthodes)
  scoreInputDefaultMethod?: any;

  // saisie vocale des scores (3 fléchettes + confirmation)
  voiceScoreInputEnabled?: boolean;

  // compat legacy : flag utilisé par certains listeners
  externalScoring?: boolean;

  // id match / timestamps (optionnels)
  id?: string;
  createdAt?: number;
  matchMode?: any;

  // Audio consommé côté X01PlayV3 (optionnel)
  audio?: {
    arcadeEnabled?: boolean;
    crowdAmbienceEnabled?: boolean;
    hitEnabled?: boolean;
    voiceEnabled?: boolean;
    voiceId?: string;
    sfxVolume?: number;
  };

  // PARTIE RAPIDE : même moteur X01, identités temporaires et stats profils différées.
  quickParty?: boolean;
  partyMode?: "quick" | "arcade";
  profileStatsDeferred?: boolean;
  temporaryParticipants?: boolean;
  quickInputCanSwitchToDetailed?: boolean;
}

/* -----------------------------------------------
   Statut du match
----------------------------------------------- */
export interface X01MatchStateV3 {
  matchId: string;

  currentSet: number;
  currentLeg: number;

  activePlayer: X01PlayerId; // joueur qui tire maintenant
  throwOrder: X01PlayerId[]; // ordre complet rotation

  // Score pour chaque joueur dans la leg en cours
  scores: Record<X01PlayerId, number>;

  // Legs & sets gagnés
  legsWon: Record<X01PlayerId, number>;
  setsWon: Record<X01PlayerId, number>;

  // Équipes : score team
  teamLegsWon?: Record<X01TeamId, number>;
  teamSetsWon?: Record<X01TeamId, number>;

  // Visite en cours (peut être null entre deux legs / au boot)
  visit: X01VisitStateV3 | null;

  timerEvent?: X01TimerEvent;
  timerResult?: X01TimerResult;
  // Statut global du match
  status: "playing" | "leg_end" | "set_end" | "match_end" | "timer_bull";

  // 🔥 MULTI "Continuer" : ordre d'arrivée des joueurs
  // (NE CONTIENT QUE ceux qui ont vraiment fini à 0)
  finishOrder?: X01PlayerId[];
}

/* -----------------------------------------------
   Une visite (volée de 3 fléchettes)
----------------------------------------------- */
export interface X01VisitStateV3 {
  dartsLeft: 0 | 1 | 2 | 3; // fléchettes restantes
  startingScore: number; // score avant la volée
  currentScore: number; // score après chaque dart
  darts: X01DartV3[]; // données des fléchettes
  checkoutSuggestion: X01CheckoutSuggestionV3 | null;
}

/* -----------------------------------------------
   Un lancer de fléchette (état moteur)
----------------------------------------------- */
export interface X01DartV3 {
  x01AimedDouble?: number | null;
  x01DoubleIntent?: boolean;
  x01FinishIntent?: boolean;
  creditedPoints?: number;
  source?: string;
  autoFilled?: boolean;
  missingAsMiss?: boolean;
  scoreInputMode?: string;
  segment: number | 25; // 1-20 ou 25 pour bull
  multiplier: 0 | 1 | 2 | 3; // 0=miss, 1=S, 2=D, 3=T
  score: number; // segment * multiplier
}

/* -----------------------------------------------
   Input fléchette (UI → moteur)
   (on laisse large pour compatibilité)
----------------------------------------------- */
export interface X01DartInputV3 {
  /** Actual double sector (1–20 or 25); null explicitly none; absent unknown. */
  x01AimedDouble?: number | null;
  x01DoubleIntent?: boolean;
  x01FinishIntent?: boolean;
  segment?: number | 25;
  multiplier?: 0 | 1 | 2 | 3;
  score?: number;

  // Compat anciens formats
  value?: number;
  mult?: 0 | 1 | 2 | 3;
  type?: "S" | "D" | "T" | "MISS";
}

/* -----------------------------------------------
   Checkout Suggestion (UNE SEULE LIGNE)
----------------------------------------------- */
export interface X01CheckoutSuggestionV3 {
  darts: X01CheckoutDartV3[];
  total: number;
}

export interface X01CheckoutDartV3 {
  segment: number | 25;
  multiplier: 1 | 2 | 3; // jamais 0 dans suggestion
}

/* -----------------------------------------------
   Stats LIVE (par leg)
----------------------------------------------- */

// Hits S/D/T pour un segment donné
export interface X01SegmentHits {
  S: number; // simple
  D: number; // double
  T: number; // triple
}

export interface X01StatsLiveV3 {
  // -------- Stats classiques --------
  dartsThrown: number;
  visits: number;
  totalScore: number;
  bestVisit: number;

  // (peut être calculé à partir de dartsThrown + totalScore)
  avg3?: number;

  // Miss + bust (toutes flèches confondues)
  miss: number;
  bust: number;

  // Résumé global des hits (ancienne structure)
  hits: {
    S: number;
    D: number;
    T: number;
    Bull: number;
    DBull: number;
  };

  // Ancienne structure par segment (toujours utile pour compat)
  bySegment: Record<string, { S: number; D: number; T: number }>;

  // -------- PATCH STATS COMPLETES (RADAR + HITS DÉTAILLÉS) --------

  // Hits par segment 1..20 + 25 (bull)
  hitsBySegment?: Record<number, X01SegmentHits>;

  // Nombre de coups simples / doubles / triples
  hitsSingle?: number;
  hitsDouble?: number;
  hitsTriple?: number;

  // Pourcentages (calculés lors du finalize)
  pctMiss?: number; // % de miss sur l'ensemble des darts
  pctS?: number; // % des hits qui sont des simples
  pctD?: number; // % des hits qui sont des doubles
  pctT?: number; // % des hits qui sont des triples

  // Détail complet des darts : [{ v, m }]
  dartsDetail?: Array<{ v: number; m: number }>;

  // Score total par visite (pour graph "score per visit")
  scorePerVisit?: number[];
}

/* -----------------------------------------------
   Stats d’un match complet
----------------------------------------------- */
export interface X01MatchStatsV3 {
  players: Record<
    X01PlayerId,
    {
      legsWon: number;
      setsWon: number;
      avg3: number;
      dartsThrown: number;
      visits: number;
      bestVisit: number;

      miss: number;
      bust: number;

      hits: {
        S: number;
        D: number;
        T: number;
        Bull: number;
        DBull: number;
      };

      bySegment: Record<string, { S: number; D: number; T: number }>;

      // Score total cumulé du match
      totalScore: number;
    }
  >;

  winnerPlayerId?: X01PlayerId;
  winnerTeamId?: X01TeamId;
}

/* -----------------------------------------------
   Événements envoyés au moteur UI
----------------------------------------------- */
export interface X01EngineEventsV3 {
  onScoreChange?: (playerId: X01PlayerId, score: number) => void;

  onNextPlayer?: (playerId: X01PlayerId) => void;

  onLegWin?: (playerIdOrTeamId: string) => void;
  onSetWin?: (playerIdOrTeamId: string) => void;
  onMatchWin?: (playerIdOrTeamId: string) => void;

  onVisitChange?: (visit: X01VisitStateV3 | null) => void;
}

/* -----------------------------------------------
   Commandes de moteur (local + online)
----------------------------------------------- */
export type X01CommandV3 =
  | { type: "throw"; dart: X01DartInputV3 }
  | { type: "undo" }
  | { type: "next" }
  | { type: "force_next_player" }
  | { type: "sync_state"; state: X01MatchStateV3 };

/** "all" is accepted only for older saved settings and interpreted as "deciding". */
export type X01SetTieBreak = { scope: "off" | "deciding" | "all"; extraPairs: number };
